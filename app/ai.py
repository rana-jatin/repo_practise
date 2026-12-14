"""Bring-your-own-key AI coach.

The key comes from the browser with each request, is used for that one
upstream call, and is never written to disk or logged.
"""
import ipaddress
import json
import re
import socket
import urllib.error
import urllib.parse
import urllib.request

from . import config

TIMEOUT_S = 90
UA = "RepoPractise/1.0"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None          # never follow a redirect: it could point at a private address


_OPENER = urllib.request.build_opener(_NoRedirect)

# kind: how to talk to it.  base: API root.  key: whether a key is required.
PROVIDERS = {
    "openai":     {"label": "OpenAI",          "kind": "openai",    "base": "https://api.openai.com/v1",                 "key": True,
                   "key_hint": "sk-...", "keys_url": "https://platform.openai.com/api-keys"},
    "anthropic":  {"label": "Anthropic (Claude)", "kind": "anthropic", "base": "https://api.anthropic.com/v1",          "key": True,
                   "key_hint": "sk-ant-...", "keys_url": "https://console.anthropic.com/settings/keys"},
    "gemini":     {"label": "Google Gemini",   "kind": "gemini",    "base": "https://generativelanguage.googleapis.com/v1beta", "key": True,
                   "key_hint": "AIza...", "keys_url": "https://aistudio.google.com/apikey"},
    "groq":       {"label": "Groq",            "kind": "openai",    "base": "https://api.groq.com/openai/v1",            "key": True,
                   "key_hint": "gsk_...", "keys_url": "https://console.groq.com/keys"},
    "openrouter": {"label": "OpenRouter",      "kind": "openai",    "base": "https://openrouter.ai/api/v1",              "key": True,
                   "key_hint": "sk-or-...", "keys_url": "https://openrouter.ai/keys"},
    "mistral":    {"label": "Mistral",         "kind": "openai",    "base": "https://api.mistral.ai/v1",                 "key": True,
                   "key_hint": "", "keys_url": "https://console.mistral.ai/api-keys"},
    "deepseek":   {"label": "DeepSeek",        "kind": "openai",    "base": "https://api.deepseek.com",                  "key": True,
                   "key_hint": "sk-...", "keys_url": "https://platform.deepseek.com/api_keys"},
    "together":   {"label": "Together AI",     "kind": "openai",    "base": "https://api.together.xyz/v1",               "key": True,
                   "key_hint": "", "keys_url": "https://api.together.xyz/settings/api-keys"},
    "xai":        {"label": "xAI (Grok)",      "kind": "openai",    "base": "https://api.x.ai/v1",                       "key": True,
                   "key_hint": "xai-...", "keys_url": "https://console.x.ai"},
    "ollama":     {"label": "Ollama (local, no key)", "kind": "openai", "base": "http://localhost:11434/v1",            "key": False,
                   "key_hint": "not needed", "keys_url": "https://ollama.com"},
    "custom":     {"label": "Other OpenAI-compatible API", "kind": "openai", "base": "",                                 "key": False,
                   "key_hint": "if your server needs one", "keys_url": ""},
}

NON_CHAT = re.compile(r"embed|whisper|tts|dall-e|davinci|babbage|moderation|image|audio|realtime|transcri|"
                      r"search|computer-use|rerank|guard|vision-preview|sora|codex-mini-latest", re.I)


class AIError(Exception):
    pass


def _visible(pid):
    return pid != "ollama" or config.ALLOW_PRIVATE_AI_URLS


def public_providers():
    return [{"id": k, "label": v["label"], "needs_key": v["key"], "key_hint": v["key_hint"],
             "keys_url": v["keys_url"], "needs_base_url": k == "custom",
             "default_base_url": v["base"]} for k, v in PROVIDERS.items() if _visible(k)]


# ------------------------------------------------------------------ http
def _scrub(text: str, key: str) -> str:
    if key:
        text = text.replace(key, "[your key]")
    return text[:600]


def _request(method, url, key, headers=None, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("User-Agent", UA)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with _OPENER.open(req, timeout=TIMEOUT_S) as resp:
            return json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        detail = raw
        try:
            j = json.loads(raw)
            err = j.get("error", j) if isinstance(j, dict) else j
            if isinstance(err, list) and err:
                err = err[0].get("error", err[0]) if isinstance(err[0], dict) else err[0]
            detail = err.get("message", raw) if isinstance(err, dict) else str(err)
        except ValueError:
            pass
        detail = _scrub(str(detail), key)
        if e.code in (401, 403) or (e.code == 400 and "api key" in detail.lower()):
            raise AIError(f"The provider rejected the key ({e.code}). Check the key and the provider you picked. {detail}")
        if e.code == 404:
            raise AIError(f"Not found (404). The model name may be wrong for this provider. {detail}")
        if e.code == 429:
            raise AIError(f"Rate limited or out of credit (429). {detail}")
        raise AIError(f"Provider error {e.code}: {detail}")
    except urllib.error.URLError as e:
        raise AIError(f"Could not reach the provider: {_scrub(str(e.reason), key)}")
    except TimeoutError:
        raise AIError("The provider took too long to answer.")
    except ValueError:
        raise AIError("The provider sent a reply that isn't JSON.")


def _base(provider: str, base_url: str) -> str:
    p = PROVIDERS[provider]
    base = (base_url or "").strip() if provider in ("custom", "ollama") and base_url else p["base"]
    if not base:
        raise AIError("Enter the base URL of your OpenAI-compatible server, for example http://localhost:1234/v1")
    if not re.match(r"^https?://", base):
        raise AIError("The base URL must start with http:// or https://")
    if provider in ("custom", "ollama") and not config.ALLOW_PRIVATE_AI_URLS:
        _check_public_url(base)
    return base.rstrip("/")


def _check_public_url(url):
    """On a public server, only allow https URLs that resolve to public internet addresses."""
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https":
        raise AIError("On this server the base URL must start with https://")
    host = parts.hostname or ""
    if not host or parts.username or parts.password:
        raise AIError("That base URL is not valid.")
    try:
        infos = socket.getaddrinfo(host, parts.port or 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise AIError("Could not find that server. Check the base URL.")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global or ip.is_multicast:
            raise AIError("That base URL points to a private or local address, which this server does not allow. "
                          "Run RepoPractise on your own computer to use a local model.")


def _check(provider, key):
    if provider not in PROVIDERS or not _visible(provider):
        raise AIError("Unknown provider.")
    if PROVIDERS[provider]["key"] and not (key or "").strip():
        raise AIError("Paste your API key first.")


# ------------------------------------------------------------------ models
def list_models(provider: str, key: str, base_url: str = ""):
    _check(provider, key)
    kind = PROVIDERS[provider]["kind"]
    key = (key or "").strip()
    if kind == "anthropic":
        models, after = [], None
        for _ in range(10):
            q = "?limit=1000" + (f"&after_id={urllib.parse.quote(after)}" if after else "")
            j = _request("GET", PROVIDERS[provider]["base"] + "/models" + q, key,
                         {"x-api-key": key, "anthropic-version": "2023-06-01"})
            models += [{"id": m["id"], "label": m.get("display_name") or m["id"]} for m in j.get("data", [])]
            if not j.get("has_more"):
                break
            after = j.get("last_id")
        return models
    if kind == "gemini":
        models, token = [], None
        for _ in range(10):
            q = "?pageSize=1000" + (f"&pageToken={urllib.parse.quote(token)}" if token else "")
            j = _request("GET", PROVIDERS[provider]["base"] + "/models" + q, key, {"x-goog-api-key": key})
            for m in j.get("models", []):
                if "generateContent" not in m.get("supportedGenerationMethods", []):
                    continue
                mid = m["name"].split("/", 1)[-1]
                if NON_CHAT.search(mid):
                    continue
                models.append({"id": mid, "label": m.get("displayName") or mid})
            token = j.get("nextPageToken")
            if not token:
                break
        return models
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    j = _request("GET", _base(provider, base_url) + "/models", key, headers)
    items = j if isinstance(j, list) else j.get("data", j.get("models", []))
    models = []
    for m in items:
        mid = m.get("id") or m.get("name") if isinstance(m, dict) else str(m)
        if not mid:
            continue
        if provider in ("openai", "groq", "mistral", "together", "xai") and NON_CHAT.search(mid):
            continue
        if provider == "together" and isinstance(m, dict) and m.get("type") not in (None, "chat", "language", "code"):
            continue
        label = (m.get("name") if provider == "openrouter" and isinstance(m, dict) else None) or mid
        models.append({"id": mid, "label": label})
    models.sort(key=lambda m: m["id"])
    return models


# ------------------------------------------------------------------ chat
def chat(provider: str, key: str, model: str, system: str, messages, base_url: str = "") -> str:
    """messages: [{"role": "user"|"assistant", "content": str}] ending with a user turn."""
    _check(provider, key)
    if not (model or "").strip():
        raise AIError("Pick a model first.")
    key, model = (key or "").strip(), model.strip()
    kind = PROVIDERS[provider]["kind"]

    if kind == "anthropic":
        j = _request("POST", PROVIDERS[provider]["base"] + "/messages", key,
                     {"x-api-key": key, "anthropic-version": "2023-06-01"},
                     {"model": model, "max_tokens": 4096, "system": system, "messages": messages})
        if j.get("stop_reason") == "refusal":
            return "The model declined to answer this one. Try asking in a different way."
        text = "".join(b.get("text", "") for b in j.get("content", []) if b.get("type") == "text")
        return text.strip() or "(The model sent an empty reply. Try again or pick another model.)"

    if kind == "gemini":
        contents = [{"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                    for m in messages]
        url = PROVIDERS[provider]["base"] + f"/models/{urllib.parse.quote(model, safe='-._')}:generateContent"
        j = _request("POST", url, key, {"x-goog-api-key": key}, {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "generationConfig": {"maxOutputTokens": 4096},
        })
        cands = j.get("candidates") or []
        if not cands:
            reason = (j.get("promptFeedback") or {}).get("blockReason", "no answer")
            return f"The model gave no answer ({reason}). Try rephrasing."
        parts = (cands[0].get("content") or {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        return text.strip() or "(The model sent an empty reply. Try again or pick another model.)"

    body = {"model": model, "messages": [{"role": "system", "content": system}] + list(messages)}
    if provider == "openai":
        body["max_completion_tokens"] = 4096   # newer OpenAI models reject max_tokens
    else:
        body["max_tokens"] = 1500
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    if provider == "openrouter":
        headers.update({"X-Title": "RepoPractise"})
    j = _request("POST", _base(provider, base_url) + "/chat/completions", key, headers, body)
    choices = j.get("choices") or []
    if not choices:
        raise AIError("The provider returned no answer.")
    content = (choices[0].get("message") or {}).get("content") or ""
    if isinstance(content, list):
        content = "".join(c.get("text", "") for c in content if isinstance(c, dict))
    content = re.sub(r"<think>.*?</think>", "", content, flags=re.S).strip()
    return content or "(The model sent an empty reply. Try again or pick another model.)"
