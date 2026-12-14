"""RepoPractise hosted web server (Python standard library only)."""
import json
import mimetypes
import sys
import tempfile
import threading
import time
import traceback
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

from . import ai, auth, coach, config, db, runner, sandbox, store

STATIC = Path(__file__).resolve().parent / "static"
MAX_BODY = 1_000_000
USER_LOCKS = {}
USER_LOCKS_GUARD = threading.Lock()


def user_lock(uid):
    with USER_LOCKS_GUARD:
        return USER_LOCKS.setdefault(uid, threading.Lock())


def log(msg):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), msg, file=sys.stderr, flush=True)


class Limited(Exception):
    pass


class HintBudgetUsed(Exception):
    pass


# ------------------------------------------------------------ views
def challenge_summary(c, e):
    return {
        "id": c["id"], "title": c["title"], "stack": c["stack"], "framework": c["framework"],
        "difficulty": c["difficulty"], "time_limit_min": c["time_limit_min"],
        "language": c.get("language", c["stack"]), "track": c.get("track", "Backend"),
        "summary": c.get("summary", ""), "skills": c.get("skills", []),
        "ticket_count": len(c["tickets"]),
        "started": bool(e.get("started_at")),
        "tickets_fixed": e.get("tickets_fixed", 0),
        "best_score": e.get("best_score"),
        "solved": e.get("solved", False),
        "revealed": e.get("revealed", False),
    }


def challenge_detail(uid, c):
    e = store.get_entry(uid, c["id"])
    return {
        **challenge_summary(c, e),
        "scenario": c["scenario"], "setup": c["setup"], "run_command": c["run_command"],
        "protected": c["protected"],
        "tickets": [{k: t[k] for k in ("id", "title", "severity", "body")} for t in c["tickets"]],
        "started_at": e.get("started_at"), "submitted_at": e.get("submitted_at"),
        "hint_points_used": e.get("hint_points_used", 0), "hint_budget": coach.attempt_settings(e)[1],
        "coach_mode": coach.attempt_settings(e)[0],
        "last_run": store.get_last_run(uid, c["id"]), "last_grade": e.get("last_grade"),
        "attempts": e.get("attempts", 0),
    }


def grade(uid, c):
    cid = c["id"]
    vault = store.open_vault(cid) or {"hidden": {}}
    known = store.known_test_names(c)
    changed = store.changed_protected(uid, cid, c["protected"])
    with tempfile.TemporaryDirectory(prefix="rp-grade-") as tmp:
        dest = store.copy_tree(store.workspace_dir(uid, cid), Path(tmp) / "repo")
        store.restore_protected(cid, dest, c["protected"])
        for name, content in vault["hidden"].items():
            target = dest / c["hidden_dir"] / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8")
        result = runner.run_tests(c["runner"], dest, known)
    tests = result.get("tests", [])
    seen = {t["base"] for t in tests}
    for name in sorted(known - seen):                 # tests that never reported count as failed
        tests.append({"name": name, "base": name, "id": name, "status": "failed"})
    is_hidden = lambda t: t["base"].startswith(("test_hidden", "hidden:")) or "zz_hidden" in t["id"]
    hidden = [t for t in tests if is_hidden(t)]
    visible = [t for t in tests if not is_hidden(t)]
    tickets = runner.ticket_status(c["tickets"], visible)
    e = store.get_entry(uid, cid)
    elapsed = max(0, store.now() - e.get("started_at", store.now()))
    limit = c["time_limit_min"] * 60
    time_factor = 1.0 if elapsed <= limit else max(0.0, 1 - (elapsed - limit) / limit)
    used = e.get("hint_points_used", 0)
    hint_factor = max(0.0, 1 - used / coach.HINT_BUDGET)   # fixed reference, whatever limit was chosen
    total = len(tests)
    passed = sum(t["status"] == "passed" for t in tests)
    ratio = passed / total if total else 0.0
    solved = total > 0 and passed == total and not result.get("error")
    score = round(70 * ratio + 15 * time_factor + 15 * hint_factor) if total else 0
    if not solved:
        score = min(score, 69)
    vis_fail = [t["name"] for t in visible if t["status"] != "passed"]
    hid_fail = [t["name"] for t in hidden if t["status"] != "passed"]
    if result.get("error"):
        verdict = "The grading run failed: " + result["error"]
    elif solved:
        verdict = "Solved. Every visible and hidden check passes."
    elif not vis_fail:
        verdict = (f"The visible tests pass, but {len(hid_fail)} hidden check(s) fail. "
                   "Your fix may be too narrow (only handles the exact case in the test).")
    else:
        verdict = f"{len(vis_fail)} visible test(s) still fail."
    report = {
        "verdict": verdict, "solved": solved, "score": score,
        "breakdown": {"correctness": round(70 * ratio), "time": round(15 * time_factor),
                      "independence": round(15 * hint_factor)},
        "passed": passed, "total": total,
        "visible": {"passed": len(visible) - len(vis_fail), "total": len(visible), "failing": vis_fail},
        "hidden": {"passed": len(hidden) - len(hid_fail), "total": len(hidden), "failing": hid_fail},
        "tickets": tickets, "elapsed_s": elapsed, "time_limit_s": limit,
        "hint_points_used": used, "tests_restored": changed,
        "coach_mode": coach.attempt_settings(e)[0], "hint_budget": coach.attempt_settings(e)[1],
        "revealed": e.get("revealed", False),
    }

    def upd(en):
        en["attempts"] = en.get("attempts", 0) + 1
        en["submitted_at"] = store.now()
        en["last_grade"] = report
        en["tickets_fixed"] = sum(t["fixed"] for t in tickets)
        if solved:
            en["solved"] = True
        if not en.get("revealed") and (en.get("best_score") is None or score > en["best_score"]):
            en["best_score"] = score
    store.update_progress(uid, cid, upd)
    return report


# ------------------------------------------------------------ HTTP
class Handler(BaseHTTPRequestHandler):
    server_version = "RepoPractise"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    challenges = {}

    def log_message(self, fmt, *args):
        pass   # we log our own line per request (never bodies: they can hold API keys or passwords)

    # ------------------------------------------------------------ helpers
    def _send(self, status, payload=None, ctype="application/json; charset=utf-8", raw=None, headers=None):
        body = raw if raw is not None else json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        if config.COOKIE_SECURE:
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        if ctype.startswith("text/html"):
            self.send_header("Content-Security-Policy",
                             "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                             "connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)
        uid = getattr(self, "_uid", None)
        log(f"{self._ip()} {self.command} {urlparse(self.path).path} {int(status)} user={uid or '-'}")

    def _error(self, status, message, headers=None):
        self._send(status, {"error": message}, headers=headers)

    def _ip(self):
        if config.TRUST_PROXY:
            fwd = self.headers.get("X-Forwarded-For", "")
            if fwd:
                return fwd.split(",")[-1].strip()[:64]
        return self.client_address[0]

    def _host_ok(self):
        if not config.ALLOWED_HOSTS:
            return True
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
        return host in config.ALLOWED_HOSTS

    def _same_origin(self):
        origin = self.headers.get("Origin")
        if not origin:
            return True
        host = (self.headers.get("X-Forwarded-Host") if config.TRUST_PROXY else None) or self.headers.get("Host", "")
        return urlparse(origin).netloc.lower() == host.lower()

    def _read_raw(self):
        """Read the whole request body up front, so leftover bytes can never be
        taken as the start of the next request on a kept-alive connection."""
        self._raw, self._raw_error = b"", None
        if self.headers.get("Transfer-Encoding"):
            self.close_connection = True
            self._raw_error = "chunked request bodies are not supported"
            return
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0 or n > MAX_BODY:
            self.close_connection = True
            self._raw_error = "request too large" if n > MAX_BODY else "bad Content-Length"
            return
        self._raw = self.rfile.read(n) if n else b""

    def _body(self):
        if self._raw_error:
            raise ValueError(self._raw_error)
        data = json.loads(self._raw.decode("utf-8") or "{}")
        if not isinstance(data, dict):
            raise ValueError("expected a JSON object")
        return data

    def _cookie_token(self):
        try:
            c = SimpleCookie(self.headers.get("Cookie", ""))
        except CookieError:
            return None
        m = c.get(auth.COOKIE)
        return m.value if m else None

    def _challenge(self, cid):
        c = self.challenges.get(cid)
        if not c:
            raise LookupError("no such challenge")
        return c

    def _limit(self, uid, kind, n):
        if not db.hit(f"user:{uid}", kind, n):
            raise Limited(f"You've reached the limit of {n} per hour for this. Take a short break and try again.")

    # ------------------------------------------------------------ routing
    def do_GET(self):
        self._dispatch("GET")

    def do_HEAD(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def _dispatch(self, method):
        self._uid = None
        self._read_raw()
        url = urlparse(self.path)
        try:
            if url.path == "/healthz":
                return self._send(200, {"ok": True})
            if not self._host_ok():
                return self._error(HTTPStatus.BAD_REQUEST, "unknown host")
            if not url.path.startswith("/api/"):
                if method != "GET":
                    return self._error(405, "method not allowed")
                return self._static(url.path)
            if method != "GET" and not self._same_origin():
                return self._error(HTTPStatus.FORBIDDEN, "cross-site request blocked")
            if url.path.startswith("/api/auth/") or url.path == "/api/config":
                return self._auth_api(method, url.path)
            token = self._cookie_token()
            sess = auth.session_for(token)
            if not sess:
                return self._error(HTTPStatus.UNAUTHORIZED, "Please log in.")
            self._uid = sess["user_id"]
            if method != "GET" and self.headers.get("X-CSRF-Token") != sess["csrf"]:
                return self._error(HTTPStatus.FORBIDDEN, "Reload the page (security token missing or old).")
            return self._api(method, url.path, parse_qs(url.query), sess, token)
        except auth.AuthError as e:
            self._error(400, str(e))
        except Limited as e:
            self._error(429, str(e))
        except sandbox.Busy as e:
            self._error(503, str(e), headers={"Retry-After": "10"})
        except LookupError as e:
            self._error(404, str(e))
        except ai.AIError as e:
            self._error(502, str(e))
        except ValueError as e:
            self._error(400, str(e))
        except Exception:   # noqa: BLE001
            traceback.print_exc()
            self._error(500, "Something went wrong on the server. Try again; if it keeps happening, tell the admin.")

    def _static(self, path):
        if path in ("/", "/index.html"):
            return self._send(200, raw=(STATIC / "index.html").read_bytes(), ctype="text/html; charset=utf-8")
        name = path.lstrip("/")
        if name.startswith("static/"):
            target = (STATIC / name[len("static/"):]).resolve()
            if STATIC.resolve() in target.parents and target.is_file():
                ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
                if ctype.startswith("text/") or ctype.endswith("javascript"):
                    ctype += "; charset=utf-8"
                return self._send(200, raw=target.read_bytes(), ctype=ctype)
        self._error(404, "not found")

    # ------------------------------------------------------------ accounts
    def _auth_api(self, method, path):
        if path == "/api/config" and method == "GET":
            return self._send(200, {"signup_open": config.ALLOW_SIGNUP, "invite_required": bool(config.INVITE_CODE)})
        if method != "POST":
            raise LookupError("unknown endpoint")
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._error(415, "send JSON")
        b = self._body()
        if path == "/api/auth/signup":
            uid = auth.create_user(b.get("username"), b.get("password"), b.get("invite_code", ""), self._ip())
            return self._login_response(uid)
        if path == "/api/auth/login":
            uid = auth.authenticate(b.get("username"), b.get("password"), self._ip())
            return self._login_response(uid)
        if path == "/api/auth/logout":
            auth.end_session(self._cookie_token())
            return self._send(200, {"ok": True}, headers={"Set-Cookie": auth.cookie_header("", max_age=0)})
        raise LookupError("unknown endpoint")

    def _login_response(self, uid):
        self._uid = uid
        token = auth.create_session(uid)
        return self._send(200, {"ok": True}, headers={"Set-Cookie": auth.cookie_header(token)})

    # ------------------------------------------------------------ app
    def _api(self, method, path, query, sess, token):
        uid = sess["user_id"]
        parts = [p for p in path.split("/") if p][1:]      # drop "api"
        if parts == ["me"] and method == "GET":
            return self._send(200, {"username": sess["username"], "csrf": sess["csrf"],
                                    "hint_budget": coach.HINT_BUDGET})
        if parts == ["account", "password"] and method == "POST":
            b = self._body()
            auth.change_password(uid, b.get("current"), b.get("new"))
            new = auth.create_session(uid)                  # other devices are logged out
            return self._send(200, {"ok": True}, headers={"Set-Cookie": auth.cookie_header(new)})
        if parts == ["account", "delete"] and method == "POST":
            b = self._body()
            auth.delete_user(uid, b.get("password"))
            return self._send(200, {"ok": True}, headers={"Set-Cookie": auth.cookie_header("", max_age=0)})
        if parts == ["challenges"] and method == "GET":
            entries = store.all_entries(uid)
            return self._send(200, {"challenges": [challenge_summary(c, entries.get(c["id"], {}))
                                                   for c in self.challenges.values()]})
        if parts == ["ai", "providers"] and method == "GET":
            return self._send(200, {"providers": ai.public_providers(), "hint_budget": coach.HINT_BUDGET,
                                    "levels": coach.LEVEL_COST, "modes": coach.public_modes(),
                                    "default_mode": coach.DEFAULT_MODE,
                                    "budget_min": coach.BUDGET_MIN, "budget_max": coach.BUDGET_MAX})
        if parts == ["ai", "models"] and method == "POST":
            self._limit(uid, "models", config.MODEL_LISTS_PER_HOUR)
            b = self._body()
            models = ai.list_models(b.get("provider", ""), b.get("api_key", ""), b.get("base_url", ""))
            return self._send(200, {"models": models})
        if parts == ["ai", "chat"] and method == "POST":
            return self._chat(uid, self._body())
        if len(parts) >= 2 and parts[0] == "challenges":
            c = self._challenge(parts[1])
            action = parts[2] if len(parts) > 2 else ""
            return self._challenge_api(uid, method, c, action, query)
        raise LookupError("unknown endpoint")

    def _challenge_api(self, uid, method, c, action, query):
        cid = c["id"]
        ws = store.workspace_dir(uid, cid)
        if action == "" and method == "GET":
            return self._send(200, challenge_detail(uid, c))
        if action == "start" and method == "POST":
            b = self._body()
            choice = coach.parse_settings(b) if b else None
            store.ensure_workspace(uid, cid)

            def begin(e):
                if not e.get("started_at"):            # coach mode and hint limit are fixed once started
                    e["started_at"] = store.now()
                    e.update(choice or coach.parse_settings({}))
            store.update_progress(uid, cid, begin)
            return self._send(200, challenge_detail(uid, c))
        if action == "reset" and method == "POST":
            b = self._body()
            fresh = None
            if b.get("restart_timer"):              # validate the new attempt's choices before touching files
                mode, budget = coach.attempt_settings(store.get_entry(uid, cid))
                fresh = coach.parse_settings(b, {"coach_mode": mode, "hint_budget": budget})
            with user_lock(uid):
                store.reset_workspace(uid, cid)
            store.set_last_run(uid, cid, None)

            def upd(e):
                if fresh:                           # a fresh attempt: new clock, hint points back, new choices
                    e["started_at"] = store.now()
                    e["hint_points_used"] = 0
                    e.update(fresh)
                else:
                    e.setdefault("started_at", store.now())
            store.update_progress(uid, cid, upd)
            return self._send(200, challenge_detail(uid, c))
        if not ws.exists():
            raise ValueError("Start the challenge first.")
        if action == "files" and method == "GET":
            return self._send(200, {"files": store.list_files(ws)})
        if action == "download" and method == "GET":
            data = store.zip_workspace(ws, cid)
            return self._send(200, raw=data, ctype="application/zip",
                              headers={"Content-Disposition": f"attachment; filename=\"{quote(cid)}.zip\""})
        if action == "file" and method == "GET":
            rel = (query.get("path") or [""])[0]
            target = store.safe_path(ws, rel)
            if not target.is_file():
                raise LookupError("file not found")
            protected = any(rel.startswith(p) for p in c["protected"])
            return self._send(200, {"path": rel, "content": store.read_text(target), "protected": protected})
        if action == "file" and method == "PUT":
            b = self._body()
            rel, content = b.get("path", ""), b.get("content")
            if not isinstance(content, str):
                raise ValueError("content must be text")
            if len(content.encode("utf-8")) > store.TEXT_LIMIT:
                raise ValueError("That file is too large.")
            target = store.safe_path(ws, rel)
            if not target.is_file():
                raise LookupError("only existing files can be edited")
            if store.workspace_size(ws) - target.stat().st_size + len(content.encode("utf-8")) > store.WORKSPACE_LIMIT:
                raise ValueError("Your workspace for this challenge is full.")
            target.write_text(content, encoding="utf-8", newline="")
            return self._send(200, {"saved": rel})
        if action in ("run", "submit") and method == "POST":
            lock = user_lock(uid)
            if not lock.acquire(blocking=False):
                raise ValueError("Your tests are already running. Wait for them to finish.")
            try:
                self._limit(uid, "runs", config.RUNS_PER_HOUR)
                if action == "submit":
                    return self._send(200, grade(uid, c))
                with tempfile.TemporaryDirectory(prefix="rp-run-") as tmp:
                    dest = store.copy_tree(ws, Path(tmp) / "repo")
                    result = runner.run_tests(c["runner"], dest)
            finally:
                lock.release()
            result["tickets"] = runner.ticket_status(c["tickets"], result.get("tests", []))
            result["tests_changed"] = store.changed_protected(uid, cid, c["protected"])
            store.set_last_run(uid, cid, result)
            fixed = sum(t["fixed"] for t in result["tickets"])
            store.update_progress(uid, cid, lambda e: e.update(tickets_fixed=fixed))
            return self._send(200, result)
        if action == "reveal" and method == "POST":
            if not self._body().get("confirm"):
                raise ValueError("confirm is required")
            vault = store.open_vault(cid)
            if not vault:
                raise LookupError("no solution is packed for this challenge")
            store.update_progress(uid, cid, lambda e: e.update(revealed=True))
            notes = [{"ticket": t["id"], "title": t["title"], **vault["notes"].get(t["id"], {})}
                     for t in c["tickets"]]
            return self._send(200, {"notes": notes, "patch": vault["patch"]})
        raise LookupError("unknown endpoint")

    def _chat(self, uid, b):
        c = self._challenge(b.get("challenge_id", ""))
        cid = c["id"]
        mode, budget = coach.attempt_settings(store.get_entry(uid, cid))
        allowed = coach.MODES[mode]["levels"]
        try:
            level = int(b.get("level") or 1)
        except (TypeError, ValueError):
            level = 0
        if level not in allowed:
            names = ", ".join(f"{n} ({allowed[n][0]})" for n in allowed)
            raise ValueError(f"{coach.MODES[mode]['label']} mode allows hint levels {names}.")
        question = (b.get("question") or "").strip() if isinstance(b.get("question"), str) else ""
        if not question:
            raise ValueError("Type a question first.")
        if len(question) > 4000:
            raise ValueError("Keep the question under 4000 characters.")
        if budget == 0:
            return self._error(409, "You turned the coach off for this attempt (hint limit 0). "
                                    "Reset as a fresh attempt to pick a new limit.")
        cost = coach.LEVEL_COST[level]
        self._limit(uid, "chats", config.CHATS_PER_HOUR)

        # take the points first, in one step, so two quick questions can't both squeeze in
        def reserve(e):
            used = e.get("hint_points_used", 0)
            if used + cost > budget:
                raise HintBudgetUsed(f"Not enough hint points left ({used}/{budget} used, this hint costs {cost}). "
                                     "Reset as a fresh attempt to start again with new points.")
            e["hint_points_used"] = used + cost
        try:
            store.update_progress(uid, cid, reserve)
        except HintBudgetUsed as e:
            return self._error(409, str(e))
        try:
            ws = store.ensure_workspace(uid, cid)
            open_file = None
            if b.get("share_file") and b.get("open_path"):
                target = store.safe_path(ws, b["open_path"])
                if target.is_file():
                    open_file = {"path": b["open_path"], "content": store.read_text(target)}
            history = b.get("history") if isinstance(b.get("history"), list) else []
            history = [m for m in history[-12:] if isinstance(m, dict) and isinstance(m.get("content"), str)]
            context = coach.build_context(c, store.list_files(ws), store.get_last_run(uid, cid), open_file, level, mode)
            messages = coach.compose_messages(context, history, question)
            text = ai.chat(b.get("provider", ""), b.get("api_key", ""), b.get("model", ""),
                           coach.system_prompt(mode), messages, b.get("base_url", ""))
        except Exception:
            # no reply, no charge
            store.update_progress(uid, cid, lambda e: e.update(hint_points_used=max(0, e.get("hint_points_used", 0) - cost)))
            raise
        reply = coach.limit_reply(text, mode)
        used = store.get_entry(uid, cid).get("hint_points_used", 0)
        return self._send(200, {"reply": reply, "hint_points_used": used, "hint_budget": budget, "coach_mode": mode})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64


def _housekeeping():
    while True:
        time.sleep(3600)
        try:
            db.cleanup()
        except Exception:   # noqa: BLE001
            traceback.print_exc()


def serve():
    db.init()
    desc = sandbox.init()
    Handler.challenges = store.load_challenges()
    for c in Handler.challenges.values():
        store.known_test_names(c)
    db.cleanup()
    threading.Thread(target=_housekeeping, daemon=True).start()
    httpd = Server((config.HOST, config.PORT), Handler)
    log(f"RepoPractise hosted is listening on http://{config.HOST}:{config.PORT}")
    log(f"sandbox: {desc}")
    log(f"sign-ups: {'open' if config.ALLOW_SIGNUP else 'closed'}"
        f"{' (invite code required)' if config.INVITE_CODE else ''}; workspaces in {config.DATA_DIR}")
    log(f"accounts and progress: {db.describe()}")
    return httpd
