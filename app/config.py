"""Settings for the hosted server, all read from environment variables.

See .env.example for what each one does.
"""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def env(name, default=""):
    return os.environ.get(name, default).strip()


def env_bool(name, default=False):
    v = os.environ.get(name)
    if v is None or not v.strip():
        return default
    return v.strip().lower() in ("1", "true", "yes", "on")


def env_int(name, default):
    try:
        return int(os.environ.get(name, "").strip() or default)
    except ValueError:
        return default


DEV = env_bool("RP_DEV")                         # local testing on 127.0.0.1 only
HOST = env("HOST", "127.0.0.1" if DEV else "0.0.0.0")
PORT = env_int("PORT", 8000)
DATA_DIR = Path(env("DATA_DIR", str(ROOT / "data"))).resolve()

# Accounts and progress database. Empty: SQLite file in DATA_DIR. Set: PostgreSQL, e.g. Supabase
# (postgresql://user:password@host:5432/postgres). Never commit the real value.
DATABASE_URL = env("DATABASE_URL")
DB_POOL_SIZE = env_int("DB_POOL_SIZE", 5)        # most database connections the app keeps open

# Sandbox: docker (strong, needs Docker on the host), uidpool (for PaaS hosts), local (dev only)
SANDBOX = env("SANDBOX", "local" if DEV else "docker").lower()
SANDBOX_IMAGE = env("SANDBOX_IMAGE", "repopractise-runner:latest")
DOCKER_RUNTIME = env("DOCKER_RUNTIME", "")       # optional, e.g. runsc (gVisor)
SANDBOX_ROOT = Path(env("SANDBOX_ROOT", "/tmp/rp-sandbox"))
UIDPOOL_FIRST_UID = env_int("UIDPOOL_FIRST_UID", 61000)
UIDPOOL_ALLOW_NETWORK = env_bool("UIDPOOL_ALLOW_NETWORK")
MAX_CONCURRENT_RUNS = max(1, env_int("MAX_CONCURRENT_RUNS", 2))
RUN_TIMEOUT_S = env_int("RUN_TIMEOUT_S", 90)
RUN_MEMORY_MB = env_int("RUN_MEMORY_MB", 512)
RUN_CPUS = env("RUN_CPUS", "1")
QUEUE_WAIT_S = env_int("QUEUE_WAIT_S", 60)

# Accounts
ALLOW_SIGNUP = env_bool("ALLOW_SIGNUP", True)
INVITE_CODE = env("INVITE_CODE")
SESSION_DAYS = env_int("SESSION_DAYS", 14)
COOKIE_SECURE = env_bool("COOKIE_SECURE", not DEV)
TRUST_PROXY = env_bool("TRUST_PROXY", not DEV)
ALLOWED_HOSTS = [h.strip().lower() for h in env("ALLOWED_HOSTS").split(",") if h.strip()]

# Abuse limits (per user, per rolling hour)
RUNS_PER_HOUR = env_int("RUNS_PER_HOUR", 120)
CHATS_PER_HOUR = env_int("CHATS_PER_HOUR", 40)
MODEL_LISTS_PER_HOUR = env_int("MODEL_LISTS_PER_HOUR", 30)
SIGNUPS_PER_IP_PER_HOUR = env_int("SIGNUPS_PER_IP_PER_HOUR", 5)

# AI coach: on a public server, block base URLs that point at private networks
ALLOW_PRIVATE_AI_URLS = env_bool("ALLOW_PRIVATE_AI_URLS", DEV)
