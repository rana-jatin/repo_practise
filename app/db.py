"""SQLite storage: users, sessions, progress, last test runs, rate-limit events."""
import sqlite3
import threading
import time

from . import config

_local = threading.local()
write_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    pw_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_login INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    challenge_id TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (user_id, challenge_id)
);
CREATE TABLE IF NOT EXISTS last_runs (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    challenge_id TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (user_id, challenge_id)
);
CREATE TABLE IF NOT EXISTS events (
    subject TEXT NOT NULL,
    kind TEXT NOT NULL,
    at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_lookup ON events(subject, kind, at);
"""


def path():
    return config.DATA_DIR / "repopractise.sqlite3"


def conn():
    c = getattr(_local, "conn", None)
    if c is None:
        c = sqlite3.connect(str(path()), timeout=30, isolation_level=None)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys = ON")
        c.execute("PRAGMA busy_timeout = 30000")
        _local.conn = c
    return c


def init():
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        config.DATA_DIR.chmod(0o700)
    except OSError:
        pass
    c = conn()
    c.execute("PRAGMA journal_mode = WAL")
    c.executescript(SCHEMA)


def one(sql, args=()):
    return conn().execute(sql, args).fetchone()


def all_rows(sql, args=()):
    return conn().execute(sql, args).fetchall()


def run(sql, args=()):
    with write_lock:
        return conn().execute(sql, args)


def now():
    return int(time.time())


# ------------------------------------------------------------ rate limits
def hit(subject, kind, limit, window_s=3600):
    """Record one event; return False (and record nothing) if the limit is already reached."""
    with write_lock:
        c = conn()
        since = now() - window_s
        n = c.execute("SELECT COUNT(*) FROM events WHERE subject=? AND kind=? AND at>?",
                      (subject, kind, since)).fetchone()[0]
        if n >= limit:
            return False
        c.execute("INSERT INTO events(subject, kind, at) VALUES (?,?,?)", (subject, kind, now()))
        return True


def cleanup():
    with write_lock:
        c = conn()
        c.execute("DELETE FROM events WHERE at < ?", (now() - 2 * 86400,))
        c.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
