"""API keys are stored only encrypted, in the system's own key store. Runs on Windows (DPAPI), macOS (Keychain)
and Linux (Secret Service). On Linux run it inside an unlocked keyring, for example:
    dbus-run-session -- sh -c 'echo x | gnome-keyring-daemon --unlock --components=secrets >/dev/null; python tests/test_keystore.py'
Uses a temporary settings folder and its own provider entries, and removes them at the end."""
import json, os, sys, tempfile
from pathlib import Path
os.environ["MDE_CONFIG_DIR"] = tempfile.mkdtemp(prefix="mde-ks-")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import md_editor as m

fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  {extra}")); cond or fails.append(name)

KEY = "sk-test-Ab3.Zz_9~+/=:-keystore"
try:
    out = m.api_settings_save({"openrouter": {"key": KEY, "model": "vendor/m"}})
    check("key saved in " + m.key_store_name(), out["openrouter"]["key"] == "settings" and out["key_store_error"] is None, out)
    raw = Path(os.environ["MDE_CONFIG_DIR"], "config.json").read_text(encoding="utf-8")
    check("settings file holds no plain key", KEY not in raw and "sk-test" not in raw, raw)
    if os.name == "nt":
        check("Windows: settings file holds DPAPI ciphertext", "protected" in json.loads(raw), raw)
    check("key read back decrypted", m.load_config()["openrouter"]["key"] == KEY)
    out = m.api_settings_save({"openrouter": {"key": KEY + "2"}})
    check("key replaced", m.load_config()["openrouter"]["key"] == KEY + "2")
    out = m.api_settings_save({"openrouter": {"clear_key": True}})
    check("key removed from the store", out["openrouter"]["key"] is None and m.load_config()["openrouter"]["key"] == "")
    try:
        m.api_settings_save({"openrouter": {"key": 'bad"key;rm -rf'}}); refused = False
    except m.ApiError as e:
        refused = e.status == 400
    check("key with quotes or spaces refused", refused)
finally:
    try: m.key_delete(m.load_config(), "openrouter")
    except Exception: pass
print("\nFAILED:" if fails else "\nALL PASSED", fails)
sys.exit(1 if fails else 0)
