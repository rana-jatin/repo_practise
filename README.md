# RepoPractise (hosted)

The multi-user, online version of RepoPractise: practise the repo-debugging round from placement drives in a browser.
Ten buggy codebases across Python, JavaScript and TypeScript (Django, Flask, SQLite, asyncio, algorithms, Node APIs, frontend state logic),
each with five bug tickets, visible tests and hidden checks. Learners filter by language, track and difficulty. There is
also an optional AI coach that gives hints only, using each learner's own API key.

Before each attempt, learners pick a coach mode and a hint limit (0 to 30 points, 0 turns the coach off). Both stay fixed
until they reset as a fresh attempt, and the server enforces them:

- **Easy:** fuller hints (Nudge, Locate, Explain), 20 points by default.
- **Medium:** the classic coach, shorter replies, 12 points by default.
- **Hard:** only syntax and error-message help, plus at most which file to open (Syntax, File levels), 6 points by default.

No mode ever names the bug or writes the fix.

What's new compared with the local version:

- **Accounts:** sign-up and login, optional invite code, change password, delete account. Stored in SQLite, or in Supabase/PostgreSQL when `DATABASE_URL` is set, so they survive restarts on hosts with no disk.
- **Separate workspaces:** every learner has their own code, timer, scores and AI chat.
- **Sandboxed runs:** every Run or Submit happens in a fresh, locked-down container with no internet, memory, CPU and time limits.
- **Download my code:** learners can grab their workspace as a zip.
- **Admin tool:** `python admin.py list-users | create-user | reset-password | delete-user`.

## Deploy

See **[DEPLOY.md](DEPLOY.md)**. Short version for a VPS with Docker:

```bash
cp .env.example .env      # set SITE_ADDRESS, ALLOWED_HOSTS, INVITE_CODE
docker compose up -d --build
```

## Try it locally

```bash
python -m pip install pytest django flask
RP_DEV=1 python serve.py   # http://127.0.0.1:8000, no sandbox, for your own use only
```

## Layout

```
app/            web server, accounts, sandbox, grading, AI coach, web pages
challenges/     the buggy codebases and their visible tests
app/vault/      answers and hidden checks (server only)
runner/         the sandbox image (Python, pytest, Django, Node; no app code)
deploy/         Caddy config for automatic HTTPS
serve.py        start the server
admin.py        manage accounts
```

Settings are environment variables; `.env.example` lists the ones you'll want and `app/config.py` has all of them.
