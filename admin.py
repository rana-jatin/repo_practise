#!/usr/bin/env python3
"""Small admin tool for the hosted server. Run it where the server runs (same DATA_DIR).

    python admin.py list-users
    python admin.py create-user <username>          # asks for a password
    python admin.py reset-password <username>       # asks for a new password, logs them out everywhere
    python admin.py delete-user <username>          # removes the account, progress and code

With Docker Compose:  docker compose exec app python admin.py list-users
"""
import getpass
import sys
import time

from app import auth, config, db


def find(name):
    row = db.one("SELECT id FROM users WHERE username=?", (auth.normalise_username(name),))
    if not row:
        sys.exit(f"No user called {name}.")
    return row["id"]


def ask_password():
    pw = getpass.getpass("New password: ")
    if pw != getpass.getpass("Again: "):
        sys.exit("The passwords don't match.")
    return pw


def main(argv):
    try:
        db.init()
    except db.DatabaseError as e:
        sys.exit(str(e))
    if len(argv) < 2:
        sys.exit(__doc__)
    cmd = argv[1]
    if cmd == "list-users":
        rows = db.all_rows("SELECT u.id, u.username, u.created_at, u.last_login, "
                           "(SELECT COUNT(*) FROM progress p WHERE p.user_id=u.id) AS started FROM users u ORDER BY u.id")
        fmt = lambda t: time.strftime("%Y-%m-%d %H:%M", time.localtime(t)) if t else "-"
        print(f"{'id':>4}  {'username':<24} {'joined':<17} {'last login':<17} challenges")
        for r in rows:
            print(f"{r['id']:>4}  {r['username']:<24} {fmt(r['created_at']):<17} {fmt(r['last_login']):<17} {r['started']}")
        print(f"{len(rows)} user(s). Accounts: {db.describe()}. Workspaces: {config.DATA_DIR}")
    elif cmd == "create-user" and len(argv) == 3:
        config.ALLOW_SIGNUP = True
        config.INVITE_CODE = ""
        try:
            uid = auth.create_user(argv[2], ask_password())
        except auth.AuthError as e:
            sys.exit(str(e))
        print(f"Created {argv[2]} (id {uid}).")
    elif cmd == "reset-password" and len(argv) == 3:
        try:
            auth.set_password(find(argv[2]), ask_password())
        except auth.AuthError as e:
            sys.exit(str(e))
        print("Password changed. They are logged out everywhere.")
    elif cmd == "delete-user" and len(argv) == 3:
        uid = find(argv[2])
        if input(f"Type the username again to delete {argv[2]} and all their work: ").strip().lower() != argv[2].lower():
            sys.exit("Not deleted.")
        auth.delete_user(uid)
        print("Deleted.")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv)
