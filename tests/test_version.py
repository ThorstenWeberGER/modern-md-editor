"""One version everywhere: md_editor.py, the VS Code plugin, the changelog and (in a release) the git tag.
Usage: python tests/test_version.py [TAG]   e.g. python tests/test_version.py v0.5.0"""
import json, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
app = re.search(r'^__version__ = "([^"]+)"', (ROOT / "md_editor.py").read_text(encoding="utf-8"), re.M).group(1)
plugin = json.loads((ROOT / "vscode" / "package.json").read_text(encoding="utf-8"))["version"]
log = re.search(r"^## (\S+)", (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), re.M).group(1)
problems = []
if not re.fullmatch(r"\d+\.\d+\.\d+", app):
    problems.append(f"md_editor.py version {app} is not MAJOR.MINOR.PATCH")
if plugin != app:
    problems.append(f"vscode/package.json has {plugin}, md_editor.py has {app}")
if log != app:
    problems.append(f"CHANGELOG.md starts with {log}, md_editor.py has {app}")
if len(sys.argv) > 1 and sys.argv[1] != "v" + app:
    problems.append(f"tag {sys.argv[1]} does not match version v{app}")
print("\n".join(problems) if problems else f"Version {app} matches everywhere")
sys.exit(1 if problems else 0)
