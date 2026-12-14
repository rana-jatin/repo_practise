"""Run learners' code somewhere it can't hurt the server or other learners.

Three backends, picked with the SANDBOX environment variable:

docker   (recommended) A fresh container per run: no network, read-only image,
         code in a small in-memory folder, memory / CPU / process caps, no
         Linux capabilities, unprivileged user, removed afterwards. The code
         goes in through stdin as a tar stream, so the container never sees
         any folder of the server. Needs Docker on the host (a VPS).

uidpool  For hosts that can't run Docker inside your app (Railway, Render).
         Each run gets a throwaway Linux user from a pool, its own private
         folder, a clean environment with no secrets, resource limits, and
         every process of that user is killed afterwards. If the host allows
         network namespaces, the run also gets no network. Weaker than docker:
         it shares the kernel and filesystem view with the server.

local    Plain subprocess, for trying the app on your own laptop only.
"""
import ctypes
import fcntl
import io
import os
import queue
import resource
import secrets
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tarfile
import threading
import time
from pathlib import Path

from . import config

MAX_OUTPUT = 200_000            # bytes kept from a run's output
MAX_UPLOAD = 20_000_000         # bytes of code sent into a sandbox


class Busy(Exception):
    pass


class SandboxError(Exception):
    pass


def command_for(kind, python="python", node="node"):
    if kind == "pytest":
        return [python, "-m", "pytest", "-rA", "-q", "-p", "no:cacheprovider", "--color=no"]
    if kind == "django":
        return [python, "manage.py", "test", "-v", "2", "--noinput"]
    if kind == "node":
        return [node, "--test", "--test-reporter=tap"]
    raise ValueError(f"unknown runner {kind}")


RUN_ENV = {"PYTHONDONTWRITEBYTECODE": "1", "PYTHONUNBUFFERED": "1", "NO_COLOR": "1", "FORCE_COLOR": "0",
           "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8"}


def _collect(proc, data, timeout, on_timeout):
    """Feed stdin, read at most MAX_OUTPUT bytes of stdout, enforce the timeout."""
    chunks, size = [], [0]

    def reader():
        while True:
            b = proc.stdout.read(65536)
            if not b:
                break
            if size[0] < MAX_OUTPUT:
                chunks.append(b[:MAX_OUTPUT - size[0]])
            size[0] += len(b)

    def writer():
        try:
            if data:
                proc.stdin.write(data)
            proc.stdin.close()
        except (BrokenPipeError, OSError):
            pass

    rt = threading.Thread(target=reader, daemon=True)
    rt.start()
    if proc.stdin:
        threading.Thread(target=writer, daemon=True).start()
    timed_out = False
    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        timed_out = True
        on_timeout()
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
    rt.join(timeout=5)
    out = b"".join(chunks).decode("utf-8", errors="replace")
    if size[0] > MAX_OUTPUT:
        out += f"\n... output cut off ({size[0]:,} bytes printed) ..."
    return out, proc.returncode, timed_out


# ------------------------------------------------------------------ local
class LocalBackend:
    name = "local"
    description = "local subprocess (development only, no isolation)"

    def check(self):
        if config.HOST not in ("127.0.0.1", "localhost", "::1"):
            raise SandboxError("SANDBOX=local runs code with no isolation. It is only allowed with HOST=127.0.0.1 "
                               "(RP_DEV=1). Use SANDBOX=docker on a server.")

    def run(self, kind, workdir: Path):
        node = shutil.which("node") or "node"
        cmd = command_for(kind, sys.executable, node)
        env = {"PATH": os.environ.get("PATH", ""), "HOME": str(workdir), **RUN_ENV}
        try:
            proc = subprocess.Popen(cmd, cwd=str(workdir), env=env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        except FileNotFoundError:
            return {"output": "", "exit_code": None, "timed_out": False,
                    "error": "Node.js was not found on the server." if kind == "node" else "Runner not found."}

        def kill():
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        out, code, timed_out = _collect(proc, None, config.RUN_TIMEOUT_S, kill)
        kill()
        return {"output": out, "exit_code": code, "timed_out": timed_out}


# ------------------------------------------------------------------ docker
def _tar_dir(workdir: Path) -> bytes:
    buf = io.BytesIO()
    total = 0
    with tarfile.open(fileobj=buf, mode="w") as tar:
        for p in sorted(workdir.rglob("*")):
            if p.is_symlink():
                continue
            rel = p.relative_to(workdir).as_posix()
            info = tarfile.TarInfo(rel)
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            info.mtime = int(time.time())
            if p.is_dir():
                info.type, info.mode = tarfile.DIRTYPE, 0o755
                tar.addfile(info)
            elif p.is_file():
                data = p.read_bytes()
                total += len(data)
                if total > MAX_UPLOAD:
                    raise SandboxError("The workspace is too big to run.")
                info.size, info.mode = len(data), 0o644
                tar.addfile(info, io.BytesIO(data))
    return buf.getvalue()


class DockerBackend:
    name = "docker"

    @property
    def description(self):
        rt = f", runtime {config.DOCKER_RUNTIME}" if config.DOCKER_RUNTIME else ""
        return (f"docker container per run (image {config.SANDBOX_IMAGE}, no network, "
                f"{config.RUN_MEMORY_MB} MB, {config.RUN_CPUS} CPU{rt})")

    def check(self):
        if not shutil.which("docker"):
            raise SandboxError("SANDBOX=docker but the docker command is missing.")
        r = subprocess.run(["docker", "image", "inspect", config.SANDBOX_IMAGE], capture_output=True, text=True)
        if r.returncode != 0:
            msg = (r.stderr or "").strip().splitlines()[-1:] or ["unknown error"]
            raise SandboxError(f"Docker can't find the sandbox image {config.SANDBOX_IMAGE}. Build it with "
                               f"'docker build -t {config.SANDBOX_IMAGE} runner'. Docker said: {msg[0]}")

    def args(self, name, kind):
        mem = f"{config.RUN_MEMORY_MB}m"
        a = ["docker", "run", "--rm", "-i", "--name", name,
             "--network", "none",
             "--read-only",
             "--tmpfs", "/work:rw,exec,nosuid,nodev,size=64m,mode=1777",
             "--tmpfs", "/tmp:rw,nosuid,nodev,size=64m,mode=1777",
             "--memory", mem, "--memory-swap", mem,
             "--cpus", config.RUN_CPUS,
             "--pids-limit", "128",
             "--cap-drop", "ALL",
             "--security-opt", "no-new-privileges",
             "--user", "65534:65534",
             "--ulimit", "nofile=512:512",
             "--ulimit", "fsize=20000000:20000000",
             "--workdir", "/work",
             "--label", "repopractise.run=1",
             "--env", "HOME=/tmp"]
        for k, v in RUN_ENV.items():
            a += ["--env", f"{k}={v}"]
        if config.DOCKER_RUNTIME:
            a += ["--runtime", config.DOCKER_RUNTIME]
        a += [config.SANDBOX_IMAGE, "sh", "-c", 'tar -xf - && exec "$@"', "sandbox"]
        return a + command_for(kind)

    def run(self, kind, workdir: Path):
        data = _tar_dir(workdir)
        name = "rp-run-" + secrets.token_hex(8)
        proc = subprocess.Popen(self.args(name, kind), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT)

        def kill():
            subprocess.run(["docker", "kill", name], capture_output=True, timeout=30)
        out, code, timed_out = _collect(proc, data, config.RUN_TIMEOUT_S, kill)
        result = {"output": out, "exit_code": code, "timed_out": timed_out}
        if not timed_out and code == 125:
            result["error"] = "The sandbox could not start. Tell the person who runs this server."
        elif not timed_out and code == 137:
            result["error"] = (f"The run was stopped: it used more than {config.RUN_MEMORY_MB} MB of memory "
                               "or too many processes.")
        return result


# ------------------------------------------------------------------ uid pool
CLONE_NEWNET = 0x40000000
SIOCGIFFLAGS, SIOCSIFFLAGS, IFF_UP = 0x8913, 0x8914, 0x1


def _lo_up():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        ifr = struct.pack("16sH14s", b"lo", 0, b"\0" * 14)
        flags = struct.unpack("16sH14s", fcntl.ioctl(s.fileno(), SIOCGIFFLAGS, ifr))[1]
        fcntl.ioctl(s.fileno(), SIOCSIFFLAGS, struct.pack("16sH14s", b"lo", flags | IFF_UP, b"\0" * 14))
    finally:
        s.close()


def _unshare_net():
    if hasattr(os, "unshare"):
        os.unshare(CLONE_NEWNET)
    else:
        libc = ctypes.CDLL(None, use_errno=True)
        if libc.unshare(CLONE_NEWNET) != 0:
            raise OSError(ctypes.get_errno(), "unshare failed")
    _lo_up()


def _probe_netns():
    try:
        r = subprocess.run([sys.executable, "-c", "pass"], preexec_fn=_unshare_net, capture_output=True, timeout=20)
        return r.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


class UidPoolBackend:
    name = "uidpool"

    def __init__(self):
        self.netns = False
        self.free = queue.Queue()
        for i in range(config.MAX_CONCURRENT_RUNS):
            self.free.put(config.UIDPOOL_FIRST_UID + i)

    @property
    def description(self):
        net = "no network (own network namespace)" if self.netns else "NETWORK OPEN (host blocks namespaces)"
        return f"throwaway user per run, rlimits, {net}"

    def check(self):
        if os.geteuid() != 0:
            raise SandboxError("SANDBOX=uidpool must start as root so it can drop each run to a throwaway user.")
        self.netns = _probe_netns()
        if not self.netns and not config.UIDPOOL_ALLOW_NETWORK:
            raise SandboxError("This host does not allow network namespaces, so runs would have internet access. "
                               "Set UIDPOOL_ALLOW_NETWORK=1 to accept that, or use SANDBOX=docker on a VPS.")
        config.SANDBOX_ROOT.mkdir(parents=True, exist_ok=True)
        os.chmod(config.SANDBOX_ROOT, 0o711)
        # keep server data and answers away from the throwaway users
        for p in (config.DATA_DIR, Path(__file__).resolve().parent / "vault"):
            os.chmod(p, 0o700)
        for f in (Path(__file__).resolve().parent / "vault").glob("*.vault"):
            os.chmod(f, 0o600)

    def run(self, kind, workdir: Path):
        try:
            uid = self.free.get(timeout=config.QUEUE_WAIT_S)
        except queue.Empty:
            raise Busy("The server is busy. Try again in a few seconds.")
        rundir = config.SANDBOX_ROOT / secrets.token_hex(8)
        try:
            shutil.copytree(workdir, rundir, symlinks=False)
            os.chmod(rundir, 0o700)
            for root, dirs, files in os.walk(rundir):
                os.chown(root, uid, uid)
                for f in files:
                    os.chown(os.path.join(root, f), uid, uid)
            return self._run_as(uid, kind, rundir)
        finally:
            self._kill_uid(uid)
            shutil.rmtree(rundir, ignore_errors=True)
            self._clean_tmp(uid)
            self.free.put(uid)

    def _run_as(self, uid, kind, rundir):
        node = shutil.which("node") or "node"
        cmd = command_for(kind, sys.executable, node)
        env = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(rundir), "TMPDIR": str(rundir), **RUN_ENV}
        mem = config.RUN_MEMORY_MB * 2 * 1024 * 1024     # data segment; RLIMIT_AS would break Node's Wasm
        netns = self.netns

        def pre():
            os.setsid()
            if netns:
                _unshare_net()
            resource.setrlimit(resource.RLIMIT_DATA, (mem, mem))
            resource.setrlimit(resource.RLIMIT_CPU, (config.RUN_TIMEOUT_S, config.RUN_TIMEOUT_S + 5))
            resource.setrlimit(resource.RLIMIT_NPROC, (64, 64))
            resource.setrlimit(resource.RLIMIT_NOFILE, (512, 512))
            resource.setrlimit(resource.RLIMIT_FSIZE, (20_000_000, 20_000_000))
            resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
            os.setgroups([])
            os.setgid(uid)
            os.setuid(uid)
            os.umask(0o077)

        try:
            proc = subprocess.Popen(cmd, cwd=str(rundir), env=env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, preexec_fn=pre,
                                    close_fds=True)
        except (OSError, subprocess.SubprocessError) as e:
            return {"output": "", "exit_code": None, "timed_out": False, "error": f"Could not start the run: {e}"}
        out, code, timed_out = _collect(proc, None, config.RUN_TIMEOUT_S, lambda: self._kill_uid(uid))
        return {"output": out, "exit_code": code, "timed_out": timed_out}

    @staticmethod
    def _kill_uid(uid):
        """Kill every process of the slot user, then reap the ones that were re-parented to us.

        When the server is PID 1 in its container (Railway, Render), orphaned
        processes from a run become our children; without reaping they would
        stay as zombies and use up the slot user's process limit.
        """
        me = os.getpid()
        for _ in range(20):
            alive = False
            for pid in os.listdir("/proc"):
                if not pid.isdigit():
                    continue
                try:
                    if os.stat(f"/proc/{pid}").st_uid != uid:
                        continue
                    with open(f"/proc/{pid}/stat") as f:
                        fields = f.read().rsplit(")", 1)[1].split()
                    state, ppid = fields[0], int(fields[1])
                    if state != "Z":
                        os.kill(int(pid), signal.SIGKILL)
                        alive = True
                    elif ppid == me:
                        os.waitpid(int(pid), os.WNOHANG)
                    else:
                        alive = True        # a zombie someone else must reap; wait a moment
                except (FileNotFoundError, ProcessLookupError, PermissionError, ChildProcessError, IndexError, ValueError):
                    pass
            if not alive:
                return
            time.sleep(0.1)

    @staticmethod
    def _clean_tmp(uid):
        for d in ("/tmp", "/var/tmp", "/dev/shm"):
            try:
                for e in os.scandir(d):
                    try:
                        if e.stat(follow_symlinks=False).st_uid == uid:
                            if e.is_dir(follow_symlinks=False):
                                shutil.rmtree(e.path, ignore_errors=True)
                            else:
                                os.unlink(e.path)
                    except OSError:
                        pass
            except OSError:
                pass


# ------------------------------------------------------------------ front door
BACKENDS = {"local": LocalBackend, "docker": DockerBackend, "uidpool": UidPoolBackend}
_backend = None
_slots = None


def init():
    global _backend, _slots
    if config.SANDBOX not in BACKENDS:
        raise SandboxError(f"Unknown SANDBOX={config.SANDBOX}. Use docker, uidpool or local.")
    _backend = BACKENDS[config.SANDBOX]()
    _backend.check()
    _slots = threading.BoundedSemaphore(config.MAX_CONCURRENT_RUNS)
    return _backend.description


def run(kind, workdir: Path):
    """Run the test suite in workdir. Returns output, exit code, timing and maybe an error."""
    if not _slots.acquire(timeout=config.QUEUE_WAIT_S):
        raise Busy("The server is busy running other people's tests. Try again in a few seconds.")
    started = time.time()
    try:
        result = _backend.run(kind, workdir)
    finally:
        _slots.release()
    result["duration_s"] = round(time.time() - started, 2)
    return result


def describe():
    return _backend.description if _backend else "not started"

