"""Challenges on disk, each user's workspaces and progress, and the answer vault."""
import base64
import io
import json
import re
import shutil
import time
import zipfile
import zlib
from pathlib import Path

from . import config, db

ROOT = config.ROOT
CHALLENGES = ROOT / "challenges"
VAULT = Path(__file__).resolve().parent / "vault"
JUNK = {"__pycache__", ".pytest_cache", "node_modules", ".git", "db.sqlite3", ".DS_Store"}
TEXT_LIMIT = 400_000
WORKSPACE_LIMIT = 5_000_000          # bytes per challenge workspace

_known_names = {}


def load_challenges():
    out = []
    for f in sorted(CHALLENGES.glob("*/challenge.json")):
        out.append(json.loads(f.read_text(encoding="utf-8")))
    out.sort(key=lambda c: c.get("order", 99))
    return {c["id"]: c for c in out}


def template_dir(cid):
    return CHALLENGES / cid / "repo"


def user_dir(uid):
    return config.DATA_DIR / "users" / str(int(uid))


def workspace_dir(uid, cid):
    return user_dir(uid) / "workspace" / cid


def _ignore(_dir, names):
    return [n for n in names if n in JUNK]


def ensure_workspace(uid, cid):
    ws = workspace_dir(uid, cid)
    if not ws.exists():
        ws.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(template_dir(cid), ws, ignore=_ignore)
    return ws


def reset_workspace(uid, cid):
    ws = workspace_dir(uid, cid)
    if ws.exists():
        shutil.rmtree(ws)
    return ensure_workspace(uid, cid)


def copy_tree(src: Path, dest: Path):
    shutil.copytree(src, dest, ignore=_ignore)
    return dest


def list_files(base: Path):
    files = []
    for p in sorted(base.rglob("*")):
        rel = p.relative_to(base)
        if any(part in JUNK for part in rel.parts) or not p.is_file() or p.is_symlink():
            continue
        files.append(rel.as_posix())
    return files


def workspace_size(base: Path):
    return sum(p.stat().st_size for p in base.rglob("*") if p.is_file() and not p.is_symlink())


def safe_path(base: Path, rel: str) -> Path:
    if not isinstance(rel, str) or not rel or rel.startswith(("/", "\\")) or "\x00" in rel:
        raise ValueError("bad path")
    target = (base / rel).resolve()
    base = base.resolve()
    if target != base and base not in target.parents:
        raise ValueError("path is outside the workspace")
    if any(part in JUNK for part in target.relative_to(base).parts):
        raise ValueError("that path is not editable")
    return target


def read_text(path: Path):
    data = path.read_bytes()
    if len(data) > TEXT_LIMIT:
        raise ValueError("file is too large to open here")
    if b"\x00" in data[:4096]:
        raise ValueError("binary file")
    return data.decode("utf-8", errors="replace")


def zip_workspace(ws: Path, prefix: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in list_files(ws):
            z.write(ws / rel, f"{prefix}/{rel}")
    return buf.getvalue()


def changed_protected(uid, cid, protected):
    """Protected files (tests) that differ from the original repo."""
    tpl, ws = template_dir(cid), workspace_dir(uid, cid)
    changed = []
    for prefix in protected:
        names = {f for f in list_files(tpl) if f.startswith(prefix)} | \
                {f for f in list_files(ws) if f.startswith(prefix)}
        for f in sorted(names):
            a, b = tpl / f, ws / f
            if not a.exists() or not b.exists() or a.read_bytes() != b.read_bytes():
                changed.append(f)
    return changed


def restore_protected(cid, dest: Path, protected):
    tpl = template_dir(cid)
    for prefix in protected:
        target = dest / prefix
        if target.is_dir():
            shutil.rmtree(target)
        elif target.exists():
            target.unlink()
        src = tpl / prefix
        if src.is_dir():
            shutil.copytree(src, target, ignore=_ignore)
        elif src.exists():
            shutil.copy2(src, target)


# ------------------------------------------------------------ vault
def open_vault(cid):
    f = VAULT / f"{cid}.vault"
    if not f.exists():
        return None
    text = f.read_text(encoding="ascii")
    if not text.startswith("RPV1\n"):
        raise ValueError("unknown vault format")
    return json.loads(zlib.decompress(base64.b64decode(text[5:])).decode("utf-8"))


PY_TEST = re.compile(r"^\s*(?:async\s+)?def\s+(test\w*)\s*\(", re.M)
JS_TEST = re.compile(r"""(?<![.\w$])(?:test|it)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1""")


def known_test_names(c):
    """Every test name that exists in the visible and hidden test files.

    Grading only counts results for these names, so code that prints fake
    'PASSED ...' lines cannot add or fake tests.
    """
    cid = c["id"]
    if cid in _known_names:
        return _known_names[cid]
    sources = []
    tpl = template_dir(cid)
    for prefix in c["protected"]:
        for rel in list_files(tpl):
            if rel.startswith(prefix):
                sources.append(read_text(tpl / rel))
    vault = open_vault(cid) or {"hidden": {}}
    sources += list(vault["hidden"].values())
    names = set()
    for s in sources:
        names.update(PY_TEST.findall(s))
        names.update(m[1].replace("\\'", "'").replace('\\"', '"') for m in JS_TEST.findall(s))
    _known_names[cid] = names
    return names


# ------------------------------------------------------------ progress (per user)
def get_entry(uid, cid):
    row = db.one("SELECT data FROM progress WHERE user_id=? AND challenge_id=?", (uid, cid))
    return json.loads(row["data"]) if row else {}


def all_entries(uid):
    return {r["challenge_id"]: json.loads(r["data"])
            for r in db.all_rows("SELECT challenge_id, data FROM progress WHERE user_id=?", (uid,))}


def update_progress(uid, cid, fn):
    with db.write_lock:
        c = db.conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            row = c.execute("SELECT data FROM progress WHERE user_id=? AND challenge_id=?",
                            (uid, cid)).fetchone()
            entry = json.loads(row["data"]) if row else {}
            fn(entry)
            c.execute("INSERT INTO progress(user_id, challenge_id, data) VALUES (?,?,?) "
                      "ON CONFLICT(user_id, challenge_id) DO UPDATE SET data=excluded.data",
                      (uid, cid, json.dumps(entry)))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
    return entry


def get_last_run(uid, cid):
    row = db.one("SELECT data FROM last_runs WHERE user_id=? AND challenge_id=?", (uid, cid))
    return json.loads(row["data"]) if row else None


def set_last_run(uid, cid, result):
    if result is None:
        db.run("DELETE FROM last_runs WHERE user_id=? AND challenge_id=?", (uid, cid))
        return
    db.run("INSERT INTO last_runs(user_id, challenge_id, data) VALUES (?,?,?) "
           "ON CONFLICT(user_id, challenge_id) DO UPDATE SET data=excluded.data",
           (uid, cid, json.dumps(result)))


def now():
    return int(time.time())
