"""Pack a challenge's answers into app/vault/<id>.vault.

Usage:
    python tools/build_vault.py <challenge-id> <authoring-dir>

<authoring-dir> must contain:
    fixed/       the repo with every bug fixed (used to make the solution diff)
    hidden/      extra test files copied into the repo's hidden_dir at grading time
    notes.json   {"TICKET-ID": {"where": ..., "cause": ..., "fix": ..., "lesson": ...}}

The vault is zlib + base64. That keeps answers out of casual view while you
practise; it is not encryption.
"""
import base64
import difflib
import json
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"__pycache__", ".pytest_cache", "node_modules", "db.sqlite3", ".DS_Store"}


def files(base: Path):
    out = {}
    for p in sorted(base.rglob("*")):
        if p.is_file() and not any(part in SKIP for part in p.relative_to(base).parts):
            out[p.relative_to(base).as_posix()] = p.read_text(encoding="utf-8")
    return out


def make_patch(old: dict, new: dict) -> str:
    chunks = []
    for name in sorted(set(old) | set(new)):
        a, b = old.get(name, ""), new.get(name, "")
        if a == b:
            continue
        chunks.extend(difflib.unified_diff(
            a.splitlines(keepends=True), b.splitlines(keepends=True),
            fromfile=f"a/{name}", tofile=f"b/{name}", n=2))
    return "".join(chunks)


def pack(payload: dict) -> str:
    raw = json.dumps(payload).encode("utf-8")
    return "RPV1\n" + base64.b64encode(zlib.compress(raw, 9)).decode("ascii")


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    cid, src = sys.argv[1], Path(sys.argv[2]).resolve()
    repo = ROOT / "challenges" / cid / "repo"
    if not repo.is_dir():
        sys.exit(f"no challenge repo at {repo}")
    payload = {
        "patch": make_patch(files(repo), files(src / "fixed")),
        "hidden": files(src / "hidden"),
        "notes": json.loads((src / "notes.json").read_text(encoding="utf-8")),
    }
    out = ROOT / "app" / "vault" / f"{cid}.vault"
    out.write_text(pack(payload), encoding="ascii")
    print(f"wrote {out.relative_to(ROOT)}: {len(payload['hidden'])} hidden test file(s), "
          f"{payload['patch'].count('+++ ')} file(s) in the solution diff")


if __name__ == "__main__":
    main()
