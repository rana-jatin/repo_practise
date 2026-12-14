# Deploying RepoPractise (hosted version)

This guide takes you from the zip to a live site your friends can sign up on.
Read "Pick a home" first, then follow one option top to bottom.

## Pick a home

| Option | Cost | Isolation of learners' code | Data kept? | Best for |
|---|---|---|---|---|
| **A. Small VPS + Docker** (recommended) | About $5–12 a month, or free with student credit | Strong: a fresh container per run, **no internet** | Yes | A batch of friends, a college group |
| **B. Railway** | Free tier ($5 usage a month, 0.5 GB RAM), Hobby $5 a month | Weaker: throwaway Linux users, **internet stays open** | Yes, with a volume | A quick demo for people you trust |
| **C. Your own laptop** | Free | Not isolated | Yes | Trying it before you deploy |

What the server needs:

- **RAM:** about 1 GB for every test run that happens at the same time. A 2 GB server handles 2 runs at once, which is plenty for 10–30 people practising.
- **Disk:** 10 GB is more than enough (the Docker images are about 1 GB).
- **CPU:** 1–2 vCPUs.

Free and student options (checked December 2026, prices change):

- **GitHub Student Developer Pack** lists **Azure for Students** with $100 credit (you must be 18+). A B1ms or B2s Ubuntu VM fits Option A.
- **Railway Free:** $5 of usage a month, no card, 0.5 GB RAM, 0.5 GB volume. Tight but works for a few people with the low-memory settings below.
- **Render Free:** sleeps after 15 idle minutes and has **no persistent disk**, so every account and score is wiped on restart. Only use Render with a paid plan and a disk.

---

## Option A: VPS with Docker (recommended)

You get automatic HTTPS from Caddy, and every test run happens in a locked container with no internet, 512 MB of memory, 1 CPU and a 90-second limit.

### 1. Create the server

1. Create an **Ubuntu 24.04** VM with **2 GB RAM** at any provider (Azure, Hetzner, DigitalOcean, Linode, AWS Lightsail…).
2. Use an **SSH key** to log in, not a password.
3. In the provider's firewall (on Azure: "Network security group"), allow inbound ports **22, 80 and 443**.
4. Note the server's public IP, for example `203.0.113.10`.

### 2. Install Docker

SSH in, then:

```bash
sudo apt update && sudo apt -y upgrade
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit
```

Log in again so the group change applies, then check: `docker run --rm hello-world`.

### 3. Put the code on the server

Either push the folder to a **private** GitHub repo and `git clone` it on the server, or copy the zip from your laptop:

```bash
# on your laptop
scp repo-practise-hosted.zip ubuntu@203.0.113.10:~
# on the server
sudo apt -y install unzip && unzip repo-practise-hosted.zip && cd repo-practise-hosted
```

### 4. Configure

```bash
cp .env.example .env
nano .env
```

- **No domain?** Use sslip.io, which turns your IP into a name for free. For IP `203.0.113.10`:
  `SITE_ADDRESS=repopractise.203-0-113-10.sslip.io` and the same value for `ALLOWED_HOSTS`.
- **Own domain?** Point an A record at the IP, then put the domain in both lines.
- Set `INVITE_CODE` to a word you share with your batch, so strangers can't sign up. Leave it empty only if you really want open sign-up.
- On a 1 GB server, set `MAX_CONCURRENT_RUNS=1`.

### 5. Start it

```bash
docker compose up -d --build
docker compose ps          # app and caddy should be "running" or "healthy"
docker compose logs app    # first lines show the sandbox and sign-up mode
```

The first build takes a few minutes. Open `https://<your SITE_ADDRESS>`. Caddy gets the HTTPS certificate on the first visit, so the first load can take 10–20 seconds.

### 6. Make yourself an account

Sign up on the site, or from the server:

```bash
docker compose exec app python admin.py create-user jatin
```

Other admin commands: `list-users`, `reset-password <name>`, `delete-user <name>`.

### Day-to-day

- **Update after changing the code:** copy or `git pull` the new code, then `docker compose up -d --build`.
- **Back up accounts and progress:**
  `docker run --rm -v repo-practise-hosted_appdata:/data -v $PWD:/out alpine tar czf /out/backup.tgz -C /data .`
  (check the volume name with `docker volume ls`).
- **See who is using it:** `docker compose logs --tail 100 app`. The log has one line per request with the user id, never passwords, code or AI keys.
- **Stop everything:** `docker compose down` (your data stays in the volume).
- **Stronger isolation (optional):** install gVisor on the VPS and set `DOCKER_RUNTIME=runsc` in `.env`.

---

## Option B: Railway

Railway runs one container, so it can't start a container per test run. The app instead runs each submission as a throwaway Linux user with memory, CPU, process and time limits. That keeps users apart from each other and from the answers, **but their code can still reach the internet**, because Railway doesn't let the app cut off networking. Use an invite code and only invite people you trust.

1. Push this folder to a **private** GitHub repo.
2. On railway.com: **New Project → Deploy from GitHub repo** and pick it. Railway finds the `Dockerfile` itself.
3. Open the service → **Settings → Volumes → Add volume**, mount path `/data`.
4. **Variables:** add these.

   ```
   SANDBOX=uidpool
   UIDPOOL_ALLOW_NETWORK=1
   DATA_DIR=/data
   TRUST_PROXY=1
   COOKIE_SECURE=1
   INVITE_CODE=pick-a-word
   MAX_CONCURRENT_RUNS=1
   RUN_MEMORY_MB=256
   ```

   On the free plan, keep `MAX_CONCURRENT_RUNS=1` and `RUN_MEMORY_MB=256`. Hobby can use 2 and 512.
5. **Settings → Networking → Generate Domain.** Copy the name (like `repopractise-production.up.railway.app`) and add the variable `ALLOWED_HOSTS=<that name>`. Railway redeploys.
6. Open the domain and sign up. To run admin commands, use Railway's shell on the service: `python admin.py list-users`.

If the logs say the app refused to start, read the line under it. It names the missing setting.

---

## Option C: Try it on your laptop

Needs Python 3.10+, and Node 18+ for the JS challenges.

```bash
python -m pip install pytest django flask
RP_DEV=1 python serve.py            # Windows PowerShell: $env:RP_DEV=1; python serve.py
```

Open http://127.0.0.1:8000. Dev mode runs code without a sandbox, so only use it yourself.

---

## What protects the site

- **Accounts:** passwords hashed with scrypt; login cookie is HttpOnly and Secure; every change needs a CSRF token; repeated wrong passwords and mass sign-ups are slowed down.
- **Each user is separate:** own workspace, progress and code; nobody can open another person's files.
- **Hidden checks stay hidden:** the answers and hidden tests live only on the server, in files learners' code can't read, and are added to a temporary copy only while grading. The grade shows which checks passed, never their code or output. They are packed, not encrypted, so keep your GitHub repo **private**: a public repo gives the answers away.
- **Test files can't be faked:** edited test files are put back before every run, and only real test names count.
- **Limits:** per-user hourly limits on runs and AI chats; a queue so the server never runs more than `MAX_CONCURRENT_RUNS` at once.
- **AI keys:** the browser sends the key with each request over HTTPS; the server passes it to the provider and never saves or logs it. "Remember key" keeps it only in that browser. A custom AI URL must be public HTTPS, so nobody can use the server to reach private addresses.

## What was tested, and what wasn't

Tested here:

- All ten challenges end to end (also in a Render-like container: SANDBOX=uidpool, 512 MB) (sign-up, start, edit, run, submit), with a perfect score after the fixes and the hidden checks working.
- Separation between two users, tampered tests, path tricks, cross-site requests, logout.
- Hostile code in the Docker sandbox: no internet or DNS, can't find the answers or the database, can't write outside its folder, and a fork bomb, memory hog, infinite loop and output flood were all stopped without hurting the server.
- The full Docker Compose stack behind Caddy (on plain HTTP).
- The Railway-style sandbox inside an unprivileged container (internet open, as stated above).

Not tested:

- A real deployment on a VPS, Railway or Render, and a real HTTPS certificate.
- Clicking through the site in a real browser.
- The AI coach with a real API key.
