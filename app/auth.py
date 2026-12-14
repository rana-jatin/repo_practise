"""Accounts and login sessions.

Passwords: scrypt with a random salt (Python standard library).
Sessions: a random token in an HttpOnly cookie; only its SHA-256 is stored.
Every state-changing API call also needs the session's CSRF token in a header.
"""
import base64
import hashlib
import hmac
import re
import secrets
import shutil
import threading
import time

from . import config, db

USERNAME_RE = re.compile(r"^[a-z0-9_]{3,24}$")
MIN_PASSWORD = 8
MAX_PASSWORD = 200
COOKIE = "rp_session"

# login throttling (memory only): key -> [failure timestamps]
_fail = {}
_fail_lock = threading.Lock()
FAIL_LIMIT = 10
FAIL_WINDOW = 15 * 60


class AuthError(Exception):
    """Shown to the user as is."""


# ------------------------------------------------------------ passwords
def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode("utf-8"), salt=salt, n=2 ** 14, r=8, p=1, dklen=32)
    return "scrypt$16384$8$1$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()


def check_password(pw: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, dk = stored.split("$")
        if algo != "scrypt":
            return False
        got = hashlib.scrypt(pw.encode("utf-8"), salt=base64.b64decode(salt), n=int(n), r=int(r),
                             p=int(p), dklen=32)
        return hmac.compare_digest(got, base64.b64decode(dk))
    except (ValueError, TypeError):
        return False


_DUMMY = hash_password(secrets.token_hex(8))      # equalises timing for unknown usernames


def _check_new_password(pw):
    if not isinstance(pw, str) or len(pw) < MIN_PASSWORD:
        raise AuthError(f"Use a password of at least {MIN_PASSWORD} characters.")
    if len(pw) > MAX_PASSWORD:
        raise AuthError("That password is too long.")


def normalise_username(name) -> str:
    return (name or "").strip().lower() if isinstance(name, str) else ""


# ------------------------------------------------------------ throttling
def _throttled(keys):
    t = time.time()
    with _fail_lock:
        for k in keys:
            recent = [x for x in _fail.get(k, []) if t - x < FAIL_WINDOW]
            _fail[k] = recent
            if len(recent) >= FAIL_LIMIT:
                return True
    return False


def _record_failure(keys):
    t = time.time()
    with _fail_lock:
        for k in keys:
            _fail.setdefault(k, []).append(t)
        if len(_fail) > 50_000:            # keep memory bounded
            _fail.clear()


# ------------------------------------------------------------ users
def create_user(username, password, invite_code="", ip=""):
    if not config.ALLOW_SIGNUP:
        raise AuthError("New sign-ups are closed on this server.")
    if config.INVITE_CODE and not hmac.compare_digest(str(invite_code or "").strip(), config.INVITE_CODE):
        raise AuthError("That invite code is not right.")
    name = normalise_username(username)
    if not USERNAME_RE.match(name):
        raise AuthError("Usernames are 3 to 24 characters: lowercase letters, digits and _.")
    _check_new_password(password)
    if ip and not db.hit("ip:" + ip, "signup", config.SIGNUPS_PER_IP_PER_HOUR):
        raise AuthError("Too many new accounts from this network. Try again in an hour.")
    pw_hash = hash_password(password)
    try:
        with db.transaction() as tx:
            if tx.one("SELECT 1 AS x FROM users WHERE username=?", (name,)):
                raise AuthError("That username is taken.")
            uid = tx.one("INSERT INTO users(username, pw_hash, created_at) VALUES (?,?,?) RETURNING id",
                         (name, pw_hash, db.now()))["id"]
    except db.IntegrityError:           # someone took the name in the same instant
        raise AuthError("That username is taken.") from None
    # A brand-new account starts with empty workspaces, even if an old folder with this id
    # was left on disk (for example after switching databases).
    shutil.rmtree(config.DATA_DIR / "users" / str(int(uid)), ignore_errors=True)
    return uid


def authenticate(username, password, ip=""):
    name = normalise_username(username)
    keys = ["u:" + name] + (["ip:" + ip] if ip else [])
    if _throttled(keys):
        raise AuthError("Too many failed logins. Wait 15 minutes and try again.")
    row = db.one("SELECT id, pw_hash FROM users WHERE username=?", (name,))
    ok = check_password(password if isinstance(password, str) else "", row["pw_hash"] if row else _DUMMY)
    if not row or not ok:
        _record_failure(keys)
        raise AuthError("Wrong username or password.")
    db.run("UPDATE users SET last_login=? WHERE id=?", (db.now(), row["id"]))
    return row["id"]


def set_password(user_id, password):
    _check_new_password(password)
    pw_hash = hash_password(password)
    with db.transaction() as tx:
        tx.run("UPDATE users SET pw_hash=? WHERE id=?", (pw_hash, user_id))
        tx.run("DELETE FROM sessions WHERE user_id=?", (user_id,))


def change_password(user_id, current, new):
    row = db.one("SELECT pw_hash FROM users WHERE id=?", (user_id,))
    if not row or not check_password(current if isinstance(current, str) else "", row["pw_hash"]):
        raise AuthError("Your current password is not right.")
    set_password(user_id, new)


def delete_user(user_id, password=None):
    if password is not None:
        row = db.one("SELECT pw_hash FROM users WHERE id=?", (user_id,))
        if not row or not check_password(password if isinstance(password, str) else "", row["pw_hash"]):
            raise AuthError("Your password is not right.")
    db.run("DELETE FROM users WHERE id=?", (user_id,))
    shutil.rmtree(config.DATA_DIR / "users" / str(int(user_id)), ignore_errors=True)


def get_user(user_id):
    return db.one("SELECT id, username, created_at FROM users WHERE id=?", (user_id,))


# ------------------------------------------------------------ sessions
def _digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id):
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(24)
    t = db.now()
    db.run("INSERT INTO sessions(token_hash, user_id, csrf, created_at, expires_at) VALUES (?,?,?,?,?)",
           (_digest(token), user_id, csrf, t, t + config.SESSION_DAYS * 86400))
    return token


def session_for(token):
    if not token or len(token) > 100:
        return None
    row = db.one("SELECT s.user_id, s.csrf, s.expires_at, u.username FROM sessions s "
                 "JOIN users u ON u.id = s.user_id WHERE s.token_hash=?", (_digest(token),))
    if not row or row["expires_at"] < db.now():
        return None
    return {"user_id": row["user_id"], "csrf": row["csrf"], "username": row["username"]}


def end_session(token):
    if token:
        db.run("DELETE FROM sessions WHERE token_hash=?", (_digest(token),))


def cookie_header(token, max_age=None):
    parts = [f"{COOKIE}={token}", "Path=/", "HttpOnly", "SameSite=Lax"]
    if config.COOKIE_SECURE:
        parts.append("Secure")
    parts.append(f"Max-Age={config.SESSION_DAYS * 86400 if max_age is None else max_age}")
    return "; ".join(parts)
