"""AI backends without the CLI: Anthropic API, OpenRouter, saved settings and the connection test.
Fake API servers stand in for api.anthropic.com and openrouter.ai. Keys go to the real system keyring, so on Linux run it
inside one: dbus-run-session -- sh -c 'echo x | gnome-keyring-daemon --unlock --components=secrets >/dev/null; python tests/test_api_key.py'"""
import json, os, stat, subprocess, sys, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

seen = []
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        seen.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": body})
        if self.path == "/v1/messages":
            out = {"content": [{"type": "text", "text": "From the API"}]}
        elif self.path == "/or/chat/completions":
            if body.get("model") == "bad/model":
                self.send_response(400); self.end_headers(); self.wfile.write(b'{"error":"unknown model"}'); return
            out = {"choices": [{"message": {"content": "From OpenRouter\n<replace>\nNew text\n</replace>"}}]}
        else:
            self.send_response(404); self.end_headers(); return
        data = json.dumps(out).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)

fs = HTTPServer(("127.0.0.1", 8893), Fake); threading.Thread(target=fs.serve_forever, daemon=True).start()
CFG = "/tmp/mdtest/config"
env = {**os.environ, "ANTHROPIC_API_KEY": "k-test", "ANTHROPIC_BASE_URL": "http://127.0.0.1:8893",
       "OPENROUTER_BASE_URL": "http://127.0.0.1:8893/or", "CLAUDE_CONFIG_DIR": "/tmp/mdtest/cfg", "MDE_CONFIG_DIR": CFG}
env.pop("OPENROUTER_API_KEY", None)
# no claude CLI on PATH for these tests (neither the fake one nor a real install)
env["PATH"] = os.pathsep.join(d for d in env["PATH"].split(os.pathsep) if d and not os.path.exists(os.path.join(d, "claude")))
srv = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "md_editor.py"), "/tmp/mdtest/work", "--port", "8894", "--no-browser"], stdout=subprocess.PIPE, text=True, env=env)
url = next(l for l in srv.stdout if l.startswith("Open:")).split("Open:")[1].strip(); tok = url.split("t=")[1]
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  {extra}")); cond or fails.append(name)
def call(path, body=None):
    req = urllib.request.Request("http://127.0.0.1:8894" + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"X-Token": tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
call("/api/open", {"project": "alpha"})
ASK = {"repo": "alpha", "path": "README.md", "messages": [{"role": "user", "text": "x"}], "selection": "", "document": "# d"}
try:
    s, j = call("/api/ask", {**ASK, "personal": True})
    check("auto: no CLI, Anthropic key from the environment", s == 200 and j["text"] == "From the API", (s, j))
    b = seen[-1]
    check("Anthropic request: key, version, model, rules as system", b["headers"].get("x-api-key") == "k-test" and b["headers"].get("anthropic-version") == "2023-06-01"
          and b["body"]["model"] == "claude-sonnet-5-5" and b["body"].get("system") == "End every reply with a question.\n", b)
    s, v = call("/api/settings")
    check("settings view: CLI missing, key sources", s == 200 and v["backend"] == "auto" and v["cli"]["found"] is False
          and v["anthropic"]["key"] == "environment" and v["openrouter"]["key"] is None and v["config_file"].startswith(CFG), v)
    s, v = call("/api/settings", {"backend": "openrouter", "openrouter": {"key": "or-test-key-123456", "model": "vendor/model-1"}})
    check("save OpenRouter key and model", s == 200 and v["backend"] == "openrouter" and v["openrouter"]["key"] == "settings" and v["openrouter"]["model"] == "vendor/model-1", v)
    check("key never sent back to the page", "or-test-key-123456" not in json.dumps(v) and "or-test-key-123456" not in json.dumps(call("/api/settings")[1]))
    f = os.path.join(CFG, "config.json")
    check("no key in the settings file (it is in the keyring)", "or-test-key" not in open(f).read() and stat.S_IMODE(os.stat(f).st_mode) == 0o600, open(f).read())
    check("settings name the encrypted store", "keyring" in v["key_store"] and v["key_store_error"] is None, v)
    s, j = call("/api/ask", {**ASK, "selection": "d", "personal": True})
    b = seen[-1]
    check("OpenRouter answers the thread", s == 200 and j["text"] == "From OpenRouter" and j["replacement"] == "New text", (s, j))
    check("OpenRouter request: bearer key, model, rules as system message", b["path"] == "/or/chat/completions" and b["headers"].get("authorization") == "Bearer or-test-key-123456"
          and b["body"]["model"] == "vendor/model-1" and b["body"]["messages"][0] == {"role": "system", "content": "End every reply with a question.\n"}, b)
    s, r = call("/api/settings/test", {"backend": "openrouter"})
    check("test connection: OpenRouter works", s == 200 and r["ok"] is True and "From OpenRouter" in r["reply"], r)
    s, r = call("/api/settings/test", {"backend": "anthropic"})
    check("test connection: Anthropic works", s == 200 and r["ok"] is True and r["reply"] == "From the API", r)
    s, r = call("/api/settings/test", {"backend": "cli"})
    check("test connection: missing CLI is reported", s == 200 and r["ok"] is False and "not found" in r["error"], r)
    call("/api/settings", {"openrouter": {"model": "bad/model"}})
    s, r = call("/api/settings/test", {"backend": "openrouter"})
    check("test connection: provider error is shown", r["ok"] is False and "OpenRouter error 400" in r["error"], r)
    s, j = call("/api/settings", {"openrouter": {"key": "has a space"}}); check("bad key refused", s == 400, (s, j))
    s, j = call("/api/settings", {"openrouter": {"key": 'x"; rm -rf /'}}); check("key with shell characters refused", s == 400, (s, j))
    s, j = call("/api/settings", {"openrouter": {"model": "x y"}}); check("bad model refused", s == 400, (s, j))
    s, j = call("/api/settings", {"backend": "gpt"}); check("unknown backend refused", s == 400, (s, j))
    s, v = call("/api/settings", {"openrouter": {"clear_key": True, "model": ""}})
    check("remove key, model back to default", s == 200 and v["openrouter"]["key"] is None and v["openrouter"]["model"] == v["openrouter"]["default_model"], v)
    s, j = call("/api/ask", ASK); check("chosen backend without key: clear message", s == 503 and "no API key" in j["error"], (s, j))
    s, v = call("/api/settings", {"backend": "cli"})
    s, j = call("/api/ask", ASK); check("Claude CLI chosen but missing: clear message", s == 503 and "Claude CLI" in j["error"], (s, j))
    req = urllib.request.Request("http://127.0.0.1:8894/api/settings", headers={"X-Token": "wrong"})
    try: urllib.request.urlopen(req); code = 200
    except urllib.error.HTTPError as e: code = e.code
    check("settings need the token", code == 403)
finally:
    srv.terminate()
print("\nFAILED:" if fails else "\nALL PASSED", fails)
