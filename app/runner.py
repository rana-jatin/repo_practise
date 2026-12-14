"""Run a challenge's test suite in the sandbox and turn the output into per-test results."""
import re
from pathlib import Path

from . import config, sandbox

MAX_OUTPUT = 60_000

PYTEST_LINE = re.compile(r"^(PASSED|FAILED|ERROR|SKIPPED|XFAIL|XPASS)\s+(\S+::\S+)")
DJANGO_LINE = re.compile(r"^(test\w*) \(([\w.]+)\)(?:\s*\n.*?)?\s*\.\.\.\s*(ok|FAIL|ERROR|skipped|expected failure|unexpected success)",
                         re.M)
TAP_LINE = re.compile(r"^(\s*)(not ok|ok) \d+ - (.*?)(?:\s+#\s+(SKIP|TODO).*)?$")


def _status(word: str) -> str:
    word = word.lower()
    if word in ("passed", "ok", "xfail", "expected failure"):
        return "passed"
    if word.startswith("skip"):
        return "skipped"
    return "failed"


def parse_pytest(out: str):
    tests = {}
    for line in out.splitlines():
        m = PYTEST_LINE.match(line)
        if not m:
            continue
        node = m.group(2)
        name = node.split("::")[-1] if "::" in node else node
        tests[node] = {"name": name, "base": name.split("[")[0], "id": node, "status": _status(m.group(1))}
    return list(tests.values())


def parse_django(out: str):
    tests = {}
    for m in DJANGO_LINE.finditer(out):
        name, dotted, word = m.groups()
        tests[dotted + "." + name] = {"name": name, "base": name, "id": dotted, "status": _status(word)}
    return list(tests.values())


def parse_tap(out: str):
    tests = {}
    for line in out.splitlines():
        m = TAP_LINE.match(line)
        if not m:
            continue
        indent, word, name, directive = m.groups()
        name = name.strip().replace("\\#", "#")
        if name.endswith((".js", ".mjs", ".cjs", ".ts", ".mts", ".cts")):
            continue  # file wrapper on older Node versions
        status = "skipped" if directive else ("passed" if word == "ok" else "failed")
        if name in tests and tests[name]["status"] == "failed":
            continue   # a printed fake "ok" can't overwrite a real failure
        tests[name] = {"name": name, "base": name, "id": name, "status": status}
    return list(tests.values())


PARSERS = {"pytest": parse_pytest, "django": parse_django, "node": parse_tap}


def run_tests(kind: str, workdir: Path, known_names=None) -> dict:
    raw = sandbox.run(kind, workdir)
    out = raw.get("output", "")
    tests = PARSERS[kind](out)
    if known_names is not None:
        tests = [t for t in tests if t["base"] in known_names]
    if len(out) > MAX_OUTPUT:
        out = out[:MAX_OUTPUT // 3] + "\n\n... output trimmed ...\n\n" + out[-2 * MAX_OUTPUT // 3:]
    result = {
        "tests": tests,
        "output": out,
        "exit_code": raw.get("exit_code"),
        "duration_s": raw.get("duration_s"),
        "passed": sum(t["status"] == "passed" for t in tests),
        "failed": sum(t["status"] == "failed" for t in tests),
        "total": len(tests),
    }
    if raw.get("timed_out"):
        result["error"] = (f"Tests were stopped after {config.RUN_TIMEOUT_S} seconds. "
                           "Look for an infinite loop or a promise that never settles.")
    elif raw.get("error"):
        result["error"] = raw["error"]
    elif not tests and raw.get("exit_code") not in (0, None):
        result["error"] = ("The test run crashed before any test finished (import error, syntax error, "
                           "or missing dependency). Read the output below.")
    return result


def ticket_status(tickets, tests):
    """A ticket is fixed when every test it lists ran and passed."""
    by_base = {}
    for t in tests:
        by_base.setdefault(t["base"], []).append(t["status"])
    out = []
    for tk in tickets:
        statuses = [s for name in tk["tests"] for s in by_base.get(name, ["missing"])]
        fixed = bool(statuses) and all(s == "passed" for s in statuses)
        out.append({"id": tk["id"], "fixed": fixed})
    return out
