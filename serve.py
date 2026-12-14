#!/usr/bin/env python3
"""Start the hosted RepoPractise server.

    RP_DEV=1 python serve.py                  # try it on your laptop (http://127.0.0.1:8000)
    SANDBOX=docker python serve.py            # on a server (see DEPLOY.md)
"""
import sys

if sys.version_info < (3, 10):
    sys.exit("RepoPractise hosted needs Python 3.10 or newer.")

from app import db, sandbox, server  # noqa: E402


def main():
    try:
        httpd = server.serve()
    except sandbox.SandboxError as e:
        sys.exit(f"Can't start the sandbox: {e}")
    except db.DatabaseError as e:
        sys.exit(f"Can't start: {e}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
