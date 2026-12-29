import hashlib, json, os, shutil, subprocess, sys, time, urllib.parse, urllib.request, urllib.error, re, http.client

ROOT = "/tmp/mdtest/work"
env = {**os.environ, "PATH": "/tmp/mdtest/bin:" + os.environ["PATH"],
       "GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "url./tmp/mdtest/remotes/.insteadOf", "GIT_CONFIG_VALUE_0": "https://github.com/",
       "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t",
       "CLAUDE_CONFIG_DIR": "/tmp/mdtest/cfg", "MDE_CONFIG_DIR": "/tmp/mdtest/config"}
env.pop("PYTHONUNBUFFERED", None)  # the start-up URL must show even when output is a pipe (Git Bash)
srv = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","md_editor.py"), ROOT, "--port", "8890", "--no-browser"],
                       stdout=subprocess.PIPE, text=True, env=env)
url = None
for line in srv.stdout:
    if line.startswith("Open:"):
        url = line.split("Open:")[1].strip(); break
tok = url.split("t=")[1]
BASE = "http://127.0.0.1:8890"
fails = []

opened = [None]
def call(path, body=None, token=tok, host=None):
    """One repo or folder is open at a time: open the one this call is about first."""
    m = re.search(r"[?&]repo=(\w+)", path); want = m.group(1) if m else (body or {}).get("repo")
    if want in ("alpha", "beta", "notes", "gamma") and want != opened[0] and token == tok and host is None:
        s, j = send("/api/open", {"project": want})
        if s == 200: opened[0] = want
    return send(path, body, token, host)

def send(path, body=None, token=tok, host=None):
    h = {"X-Token": token} if token else {}
    if body is not None: h["Content-Type"] = "application/json"
    if host: h["Host"] = host
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read())
        except Exception: return e.code, {}

def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" " + str(extra) if not cond else ""))
    if not cond: fails.append(name)

def git(repo, *a): return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, env=env).stdout.strip()

try:
    # a folder with several projects: nothing opens yet, the page lists them to pick one
    s, j = send("/api/workspace"); check("start: repos and local folders to pick from", s == 200 and j["root"] is None and j["base"] == ROOT and j["canOpen"] is False and [(p["id"], p["local"]) for p in j["projects"]] == [("alpha", False), ("beta", False), ("notes", True)], j)
    s, j = send("/api/repos"); check("nothing open yet: no repo", s == 200 and j == [], j)
    s, j = send("/api/files?repo=alpha"); check("nothing open yet: files refused", s == 409, (s, j))
    for bad in ["../outside", "/etc", ".", "", None, ["alpha"], "gone"]:
        s, j = send("/api/open", {"project": bad}); check(f"open refused: {bad!r}", s == 404, (s, j))
    s, j = send("/api/open", {"project": "alpha"}); check("open one repo", s == 200, (s, j)); opened[0] = "alpha"
    s, j = send("/api/repos"); check("only the open repo is listed", s == 200 and [(r["name"], r["local"], r["branch"]) for r in j] == [("alpha", False, "main")], j)
    s, j = send("/api/files?repo=beta"); check("a tab that still shows another folder is refused", s == 404 and "no longer open" in j["error"], (s, j))
    s, j = send("/api/save", {"repo": "beta", "path": "beta.md", "content": "x", "version": "x"}); check("and cannot save there", s == 404 and open(f"{ROOT}/beta/beta.md").read() != "x", (s, j))
    for back, text in [("red", "#000000"), ("#000", "#000000"), ("#000000", None), ("#000000\n", "#000000")]:
        s, j = send("/api/title-bar", {"back": back, "text": text}); check(f"title bar: bad colour refused {back!r} {text!r}", s == 400, (s, j))
    s, j = send("/api/title-bar", {"back": "#f4f3ee", "text": "#3b3a36"}); check("title bar: nothing to do in the browser", s == 200 and j == {}, (s, j))
    s, j = call("/api/files?repo=alpha"); check("only tracked md", j.get("files") == ["README.md", "docs/guide.md", "docs/html.md"], j)
    s, j = call("/api/file?repo=alpha&path=docs/guide.md"); check("crlf normalised to lf", "\r" not in j["content"] and j["content"].startswith("# Guide\n"), j)
    s, j = call("/api/file?repo=alpha&path=README.md"); check("front matter kept in content", j["content"].startswith("---\ntitle: Hello"), j)
    # images: any image file inside the repo or folder comes back as a data: URL; everything else is refused
    import base64 as _b64
    PNG = _b64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")
    os.makedirs(f"{ROOT}/alpha/docs/img", exist_ok=True); open(f"{ROOT}/alpha/docs/img/logo.png", "wb").write(PNG)
    os.makedirs(f"{ROOT}/alpha/.hidden", exist_ok=True); open(f"{ROOT}/alpha/.hidden/x.png", "wb").write(PNG)
    open(f"{ROOT}/notes/sub/pic.gif", "wb").write(b"GIF89a")
    open("/tmp/mdtest/outside.png", "wb").write(PNG)
    if os.path.lexists(f"{ROOT}/alpha/docs/link.png"): os.remove(f"{ROOT}/alpha/docs/link.png")
    os.symlink("/tmp/mdtest/outside.png", f"{ROOT}/alpha/docs/link.png")
    with open(f"{ROOT}/alpha/docs/img/big.png", "wb") as fh: fh.truncate(10 * 1024 * 1024 + 1)
    s, j = call("/api/image?repo=alpha&path=docs/img/logo.png")
    check("image: untracked png in the repo comes back as a data: URL", s == 200 and j.get("url") == "data:image/png;base64," + _b64.b64encode(PNG).decode(), (s, str(j)[:80]))
    s, j = call("/api/image?repo=notes&path=sub/pic.gif"); check("image: local folder, gif type", s == 200 and j.get("url", "").startswith("data:image/gif;base64,"), (s, str(j)[:80]))
    for path, code, why in [("../beta/beta.md", 403, "outside the repo"), ("docs/../../outside.png", 403, "dot-dot out"), ("/tmp/mdtest/outside.png", 403, "absolute path"),
                            ("docs/link.png", 403, "link leading out"), (".hidden/x.png", 403, "hidden folder"), (".git/HEAD", 403, "the .git folder"),
                            ("README.md", 415, "markdown file"), ("notes.txt", 415, "text file"), ("docs/img/nope.png", 404, "missing file"),
                            ("docs/img/big.png", 413, "over 10 MB"), ("", 404, "empty path")]:
        s, j = call("/api/image?repo=alpha&path=" + urllib.parse.quote(path)); check(f"image refused: {why}", s == code and "url" not in j, (path, s, j))
    wrong_tok = "x" * 8; s, j = call("/api/image?repo=alpha&path=docs/img/logo.png", None, wrong_tok); check("image: bad token refused", s in (401, 403) and "url" not in j, s)
    s, j = call("/api/images?repo=alpha"); check("image list: images only, no hidden folders, no links", s == 200 and j.get("files") == ["docs/img/big.png", "docs/img/logo.png"], (s, j))
    s, j = call("/api/images?repo=nope"); check("image list: unknown repo refused", s == 404 and "files" not in j, s)
    s, j = call("/api/images?repo=alpha", None, wrong_tok); check("image list: bad token refused", s in (401, 403) and "files" not in j, s)
    s, j = call("/api/image?repo=nope&path=x.png"); check("image: unknown repo refused", s == 404, s)
    for p in (f"{ROOT}/alpha/docs/img/big.png", f"{ROOT}/alpha/docs/link.png", f"{ROOT}/alpha/.hidden/x.png"): os.remove(p)
    os.rmdir(f"{ROOT}/alpha/.hidden")
    s, j = call("/api/repos", None, "bad"); check("bad token refused", s == 403)
    s, j = call("/api/repos", None, ""); check("no token refused", s == 403)
    s, j = call("/api/repos", host="evil.example.com"); check("foreign Host refused", s == 403)
    for p in ["../beta/beta.md", "untracked.md", "notes.txt", "/etc/passwd", "docs/../README.md"]:
        s, j = call("/api/file?repo=alpha&path=" + urllib.request.quote(p)); check("path refused: " + p, s == 404, (s, j))
    s, j = call("/api/files?repo=../beta"); check("repo name refused", s == 404)
    c = http.client.HTTPConnection("127.0.0.1", 8890); c.request("GET", "/"); r = c.getresponse(); check("index needs token", r.status == 403); r.read()
    c.request("GET", "/?t=" + tok); r = c.getresponse(); r.read(); check("/ sends the page's address", r.status == 302 and r.getheader("Location") == "/static/index.html?t=" + tok, r.status)
    c.request("GET", "/static/index.html"); r = c.getresponse(); r.read(); check("page needs token", r.status == 403)
    c.request("GET", "/static/index.html?t=" + tok); r = c.getresponse(); html = r.read().decode(); check("index served with CSP", r.status == 200 and "Content-Security-Policy" in dict(r.getheaders()) and "Modern MD Editor" in html)
    c.request("GET", "/static/desktop-shim.js"); r = c.getresponse(); r.read(); check("desktop shim served", r.status == 200)
    c.request("GET", "/static/mermaid.js"); r = c.getresponse(); r.read(); check("diagram library served", r.status == 200)
    c.request("GET", "/static/../md_editor.py"); r = c.getresponse(); check("static traversal refused", r.status == 404); r.read()

    # local folder without Git
    s, j = call("/api/files?repo=notes"); check("local folder: md files only, no hidden, tool folders or links", j == {"files": ["plan.md", "sub/idea.md"], "local": True}, j)
    for p in ["link.md", ".hidden/x.md", "node_modules/y.md", "todo.txt", "../alpha/README.md", "sub/../plan.md"]:
        s, j = call("/api/file?repo=notes&path=" + urllib.request.quote(p)); check("local path refused: " + p, s == 404, (s, j))
    s, j = call("/api/files?repo=pics"); check("folder without markdown is not listed", s == 404, (s, j))
    s, j = call("/api/branches?repo=notes"); check("no branches for a local folder", s == 400, (s, j))
    s, j = call("/api/file?repo=notes&path=plan.md"); ver = j.get("version")
    check("local file opens, no branch", s == 200 and j["content"] == "# Plan\n\nLocal text.\n" and j.get("local") is True and "branch" not in j and ver, j)
    s, j = call("/api/save", {"repo": "notes", "path": "plan.md", "content": "# Plan\n\nChanged.\n", "version": ver})
    raw = open(f"{ROOT}/notes/plan.md", "rb").read()
    check("local save writes the file, keeps CRLF", s == 200 and j.get("saved") is True and raw == b"# Plan\r\n\r\nChanged.\r\n", (s, j, raw))
    check("local save leaves no temp file and no git", not any(n.endswith(".mde-tmp") for n in os.listdir(f"{ROOT}/notes")) and not os.path.exists(f"{ROOT}/notes/.git"))
    s2, j2 = call("/api/save", {"repo": "notes", "path": "plan.md", "content": "# Plan\n\nOld view.\n", "version": ver})
    check("local save refused when the file changed since opening", s2 == 409 and open(f"{ROOT}/notes/plan.md", "rb").read() == raw, (s2, j2))
    s2, j2 = call("/api/save", {"repo": "notes", "path": "plan.md", "content": "# Plan\n\nAgain.\n", "version": j.get("version")})
    check("local save with the new version works", s2 == 200 and j2.get("saved") is True, (s2, j2))

    # branches, checkout, clone
    s, j = call("/api/branches?repo=alpha&fetch=1")
    check("branches: current, local, remote-only", s == 200 and j["current"] == "main" and set(j["local"]) == {"main", "feature/local"} and j["remote_only"] == ["feature/remote"] and "fetch_error" not in j, j)
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "feature/local"}); check("checkout local branch", s == 200 and j["branch"] == "feature/local", (s, j))
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "main"}); check("checkout back to main", s == 200 and j["branch"] == "main")
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "feature/remote"})
    check("checkout remote-only branch creates tracking branch", s == 200 and j["branch"] == "feature/remote" and "tracking" in git(f"{ROOT}/alpha", "status", "-sb") or "origin/feature/remote" in git(f"{ROOT}/alpha", "status", "-sb"), (s, j))
    s, j = call("/api/file?repo=alpha&path=README.md"); check("files come from the checked-out branch", "Remote branch text." in j["content"], j)
    s, j = call("/api/branches?repo=alpha"); check("remote branch no longer remote-only", j["remote_only"] == [] and "feature/remote" in j["local"], j)
    open(f"{ROOT}/alpha/README.md", "a").write("dirty\n")
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "main"}); check("checkout refused with uncommitted changes", s == 400 and "uncommitted" in j.get("error", ""), (s, j))
    git(f"{ROOT}/alpha", "checkout", "--", "README.md")
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "main"}); check("checkout main after cleanup", s == 200 and j["branch"] == "main", (s, j))
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "nope"}); check("unknown branch 404", s == 404)
    for bad in ["-x", "bad..name", ""]:
        s, j = call("/api/checkout", {"repo": "alpha", "branch": bad}); check("invalid branch refused: %r" % bad, s == 400, (s, j))
    s, j = call("/api/clone", {"url": "o/gamma"}); check("clone owner/name", s == 200 and j["name"] == "gamma", (s, j))
    s, j = send("/api/repos"); check("cloned repo is now the open one", [r["name"] for r in j] == ["gamma"], j); opened[0] = "gamma"
    s, j = call("/api/files?repo=gamma"); check("cloned repo files", j.get("files") == ["gamma.md"], j)
    s, j = call("/api/clone", {"url": "https://github.com/o/gamma"}); check("clone into existing folder refused", s == 400 and "already exists" in j["error"], (s, j))
    for bad in ["https://evil.example.com/o/x", "/etc/passwd", "-oProxyCommand=x/y", "./x/y", "file:///tmp/x", "o/missing-repo"]:
        s, j = call("/api/clone", {"url": bad}); check("clone refused: " + bad, s == 400, (s, j))
    check("failed clone leaves no folder", not os.path.exists(f"{ROOT}/missing-repo"))
    check("ssh form accepted by validator", call("/api/clone", {"url": "git@github.com:o/nope"})[0] == 400)  # fails at git, not at validation

    # save writes the file only, in repos too; Source Control commits the checked files; sync pulls (ff only) and pushes
    A = f"{ROOT}/alpha"; GUIDE = A + "/docs/guide.md"; BARE = "/tmp/mdtest/remotes/alpha.git"
    raw = lambda f: open(f, "rb").read()
    bare = lambda *a: subprocess.run(["git", "--git-dir", BARE, *a], capture_output=True, env=env).stdout
    open(A + "/tracked.txt", "w").write("t\n"); git(A, "add", "tracked.txt"); git(A, "commit", "-qm", "txt"); git(A, "push", "-q", "origin", "main")
    head0 = git(A, "rev-parse", "HEAD")
    s, j = call("/api/file?repo=alpha&path=docs/guide.md"); ver = j["version"]
    new = j["content"].replace("Second paragraph.", "Edited paragraph.")
    s, j = call("/api/save", {"repo": "alpha", "path": "docs/guide.md", "content": new, "version": ver})
    check("repo save writes the file only: no commit, CRLF kept", s == 200 and j.get("saved") is True and j.get("local") is False
          and git(A, "rev-parse", "HEAD") == head0 and raw(GUIDE) == b"# Guide\r\n\r\nWindows line endings.\r\n\r\nEdited paragraph.\r\n", (s, j, raw(GUIDE)))
    check("repo save returns the new version", j.get("version") == hashlib.sha256(raw(GUIDE)).hexdigest(), j)
    gver = j.get("version")
    s, j = call("/api/save", {"repo": "alpha", "path": "docs/guide.md", "content": new + "Stale.\n", "version": ver})
    check("repo save refused (409) when the file changed since it was opened", s == 409 and b"Stale" not in raw(GUIDE), (s, j))
    s, j = call("/api/save", {"repo": "alpha", "path": "docs/guide.md", "content": new, "version": gver})
    check("unchanged save is a no-op", s == 200 and j.get("saved") is False, j)
    s, j = call("/api/save", {"repo": "alpha", "path": "untracked.md", "content": "x"}); check("save to untracked path refused", s == 404)
    check("refused saves left the file alone", raw(GUIDE).endswith(b"Edited paragraph.\r\n"))
    s, j = call("/api/file?repo=alpha&path=README.md")
    call("/api/save", {"repo": "alpha", "path": "README.md", "content": j["content"] + "\nMore.\n", "version": j["version"]})
    open(A + "/tracked.txt", "a").write("changed\n")
    s, st = call("/api/status?repo=alpha")
    check("status: branch, upstream, counts, only changed files from the list", s == 200 and st == {"branch": "main", "upstream": "origin/main", "ahead": 0, "behind": 0, "problem": None,
          "changes": [{"path": "README.md", "state": "M"}, {"path": "docs/guide.md", "state": "M"}]}, st)
    s, j = call("/api/status?repo=notes"); check("no status for a local folder", s == 400, (s, j))
    for bad, code in ((["tracked.txt"], 404), (["untracked.md"], 404), (["../beta/beta.md"], 404), (["docs/../README.md"], 404),
                      ([], 400), ("README.md", 400), ([1], 400), (["README.md", "/etc/passwd"], 404)):
        s, j = call("/api/commit", {"repo": "alpha", "paths": bad}); check(f"commit refused: {bad!r}", s == code, (s, j))
    s, j = call("/api/commit", {"repo": "notes", "paths": ["plan.md"]}); check("no commit in a local folder", s == 400, (s, j))
    for bad, why in (("feature/local", "already exists"), ("main", "already exists"), ("bad name..x", "valid"), ("-x", "valid"), ("", "valid"), (None, "valid"), (["x"], "valid")):
        s, j = call("/api/new-branch", {"repo": "alpha", "name": bad}); check(f"new branch refused: {bad!r}", s == 400 and why in j.get("error", ""), (s, j))
    s, j = call("/api/new-branch", {"repo": "notes", "name": "x"}); check("no new branch in a local folder", s == 400, (s, j))
    check("refused commits changed nothing", git(A, "rev-parse", "HEAD") == head0 and git(A, "rev-parse", "--abbrev-ref", "HEAD") == "main")
    # a commit that fails says that the files are saved, not committed
    hook = A + "/.git/hooks/pre-commit"; open(hook, "w").write("#!/bin/sh\necho hook says no >&2\nexit 1\n"); os.chmod(hook, 0o755)
    call("/api/new-branch", {"repo": "alpha", "name": "hook/x"}); s, j = call("/api/commit", {"repo": "alpha", "paths": ["docs/guide.md"]})
    check("failed commit says the file is saved, not committed", s == 400
          and "saved on disk, not committed" in j["error"] and "hook says no" in j["error"], (s, j))
    check("after a failed commit the change is still on disk", b"Edited paragraph." in raw(GUIDE) and git(A, "rev-parse", "--abbrev-ref", "HEAD") == "hook/x")
    os.remove(hook); git(A, "checkout", "-q", "main"); git(A, "branch", "-q", "-D", "hook/x")
    dirty = git(A, "status", "--porcelain"); s, j = call("/api/new-branch", {"repo": "alpha", "name": " edit/guide "})
    check("new branch: switched to it, changed files kept", s == 200 and j == {"branch": "edit/guide"} and git(A, "rev-parse", "HEAD") == head0 and dirty and git(A, "status", "--porcelain") == dirty, (s, j))
    s, j = call("/api/commit", {"repo": "alpha", "paths": ["docs/guide.md"], "message": "Edit guide"})
    check("commit on a new branch", s == 200 and j.get("committed") and j["branch"] == "edit/guide" and git(A, "rev-parse", "--abbrev-ref", "HEAD") == "edit/guide", (s, j))
    check("commit message used", git(A, "log", "-1", "--format=%s") == "Edit guide")
    check("only the checked file committed", git(A, "show", "--name-only", "--format=", "HEAD") == "docs/guide.md", git(A, "show", "--name-only", "--format=", "HEAD"))
    check("unchecked files stay changed", j["status"]["changes"] == [{"path": "README.md", "state": "M"}] and "tracked.txt" in git(A, "status", "--porcelain"), j)
    check("commit does not push", j["status"]["upstream"] is None and not bare("branch", "--list", "edit/guide").strip(), j)
    check("untracked file untouched", open(f"{ROOT}/alpha/untracked.md").read() == "untracked\n")
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync publishes a new branch (-u)", s == 200 and j["pushed"] and j["status"]["upstream"] == "origin/edit/guide" and j["status"]["ahead"] == 0, (s, j))
    check("remote has CRLF + edit", b"Edited paragraph.\r\n" in bare("show", "edit/guide:docs/guide.md") and b"Second" not in bare("show", "edit/guide:docs/guide.md"))
    s, j = call("/api/commit", {"repo": "alpha", "paths": ["README.md"]})
    check("commit on the current branch, default message, ahead 1", s == 200 and j["branch"] == "edit/guide" and git(A, "log", "-1", "--format=%s") == "Update README.md"
          and j["status"]["ahead"] == 1 and j["status"]["changes"] == [], (s, j))
    s, j = call("/api/commit", {"repo": "alpha", "paths": ["README.md"]}); check("commit of an unchanged file refused", s == 400 and "No changes" in j.get("error", ""), (s, j))
    s, j = call("/api/sync", {"repo": "alpha"}); check("sync pushes the commit", s == 200 and j["pushed"] and j["pulled"] == 0 and j["status"]["ahead"] == 0, (s, j))
    check("only the current branch was pushed", bare("rev-parse", "main").decode().strip() == head0)
    # behind: a commit from elsewhere arrives; sync pulls it, fast-forward only
    other = "/tmp/mdtest/other"; shutil.rmtree(other, ignore_errors=True)
    subprocess.run(["git", "clone", "-q", "-b", "edit/guide", BARE, other], env=env, capture_output=True)
    open(other + "/README.md", "a").write("From GitHub.\n"); git(other, "commit", "-qam", "remote edit"); git(other, "push", "-q")
    call("/api/branches?repo=alpha&fetch=1"); s, st = call("/api/status?repo=alpha")
    check("fetch shows behind", st.get("behind") == 1 and st.get("ahead") == 0, st)
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync pulls fast-forward when behind", s == 200 and j["pulled"] == 1 and not j["pushed"] and "From GitHub." in open(A + "/README.md").read() and j["status"]["behind"] == 0, (s, j))
    # diverged: never merges, changes nothing
    open(other + "/README.md", "a").write("Other side.\n"); git(other, "commit", "-qam", "other side"); git(other, "push", "-q")
    s, j = call("/api/file?repo=alpha&path=docs/guide.md")
    call("/api/save", {"repo": "alpha", "path": "docs/guide.md", "content": j["content"] + "\nLocal side.\n", "version": j["version"]})
    call("/api/commit", {"repo": "alpha", "paths": ["docs/guide.md"]}); head1 = git(A, "rev-parse", "HEAD")
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync refuses to merge when both sides changed", s == 409 and "both changed" in j.get("error", "") and git(A, "rev-parse", "HEAD") == head1
          and "Other side." not in open(A + "/README.md").read(), (s, j))
    s, st = call("/api/status?repo=alpha"); check("diverged: ahead and behind shown", st["ahead"] == 1 and st["behind"] == 1, st)
    s, j = call("/api/checkout", {"repo": "alpha", "branch": "main"})
    check("checkout refused while saved changes are not committed", s == 400 and "uncommitted" in j.get("error", "") and "changed" in open(A + "/tracked.txt").read(), (s, j))
    git(A, "checkout", "--", "tracked.txt")
    # push failure: the commit stays, ahead stays, git's message is shown
    hook = "/tmp/mdtest/remotes/beta.git/hooks/pre-receive"; open(hook, "w").write("#!/bin/sh\necho remote says no >&2\nexit 1\n"); os.chmod(hook, 0o755)
    s, j = call("/api/file?repo=beta&path=beta.md")
    call("/api/save", {"repo": "beta", "path": "beta.md", "content": "# Beta\n\nChanged.\n", "version": j["version"]})
    s, j = call("/api/commit", {"repo": "beta", "paths": ["beta.md"]}); check("beta commit", s == 200 and j["status"]["ahead"] == 1, (s, j))
    s, j = call("/api/sync", {"repo": "beta"})
    check("push failure reported, commit and ahead kept", s == 200 and j["pushed"] is False and "remote says no" in j.get("push_error", "") and j["status"]["ahead"] == 1, (s, j))
    check("commit exists locally after failed push", git(f"{ROOT}/beta", "log", "-1", "--format=%s") == "Update beta.md")
    os.remove(hook)
    # detached HEAD: commit needs a new branch, sync is refused
    git(f"{ROOT}/beta", "checkout", "-q", "--detach")
    s, j = call("/api/file?repo=beta&path=beta.md")
    call("/api/save", {"repo": "beta", "path": "beta.md", "content": "# Beta\n\nDetached.\n", "version": j["version"]})
    s, j = call("/api/commit", {"repo": "beta", "paths": ["beta.md"]}); check("detached HEAD: commit needs a new branch", s == 400 and "Detached" in j.get("error", ""), (s, j))
    s, j = call("/api/sync", {"repo": "beta"}); check("detached HEAD: sync refused", s == 400, (s, j))
    call("/api/new-branch", {"repo": "beta", "name": "from-detached"}); s, j = call("/api/commit", {"repo": "beta", "paths": ["beta.md"]}); check("detached HEAD: commit on a new branch", s == 200 and j["branch"] == "from-detached", (s, j))
    # save needs the version it was opened with
    for v in (None, "", 5):
        s, j = call("/api/save", {"repo": "alpha", "path": "README.md", "content": "x", **({} if v is None else {"version": v})})
        check(f"save without a version refused: {v!r}", s == 400 and "version" in j.get("error", ""), (s, j))
    def edit(repo, path, extra):  # save a change through the app
        s, j = call(f"/api/file?repo={repo}&path={path}")
        return call("/api/save", {"repo": repo, "path": path, "content": j["content"] + extra, "version": j["version"]})
    # a file staged outside the app is never part of a commit and stays staged
    open(GUIDE, "ab").write(b"Staged elsewhere.\r\n"); git(A, "add", "docs/guide.md")
    edit("alpha", "README.md", "\nOwn change.\n")
    s, j = call("/api/commit", {"repo": "alpha", "paths": ["README.md"]})
    check("commit leaves a file staged outside the app alone", s == 200 and git(A, "show", "--name-only", "--format=", "HEAD") == "README.md"
          and git(A, "diff", "--cached", "--name-only") == "docs/guide.md", (s, j, git(A, "diff", "--cached", "--name-only")))
    git(A, "reset", "-q", "--", "docs/guide.md"); git(A, "checkout", "--", "docs/guide.md")
    # Sync pushes a branch only under its own name
    main_remote = bare("rev-parse", "main").decode().strip()
    git(A, "checkout", "-q", "-b", "trk", "--track", "origin/main")
    edit("alpha", "README.md", "\nTracking main.\n"); call("/api/commit", {"repo": "alpha", "paths": ["README.md"]})
    s, st = call("/api/status?repo=alpha"); check("status: branch following another name has a problem", "follows origin/main" in (st.get("problem") or ""), st)
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync refused for a branch that follows another name", s == 409 and "own name" in j.get("error", "") and bare("rev-parse", "main").decode().strip() == main_remote, (s, j))
    local_main = git(A, "rev-parse", "main")
    git(A, "checkout", "-q", "-b", "topic", "main"); git(A, "branch", "-q", "--set-upstream-to=main")
    edit("alpha", "README.md", "\nTopic.\n"); call("/api/commit", {"repo": "alpha", "paths": ["README.md"]})
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync refused for a branch that follows a local branch", s == 409 and "local branch" in j.get("error", "") and git(A, "rev-parse", "main") == local_main, (s, j))
    # the branch on GitHub was deleted (pull request merged, pruned): no Publish, no re-creating it
    git(A, "checkout", "-q", "-b", "gone", "main"); s, j = call("/api/sync", {"repo": "alpha"}); check("gone: published first", s == 200 and j["pushed"], (s, j))
    bare("branch", "-D", "gone"); call("/api/branches?repo=alpha&fetch=1")
    s, st = call("/api/status?repo=alpha"); check("status: deleted on GitHub", st.get("upstream") is None and "deleted on GitHub" in (st.get("problem") or ""), st)
    s, j = call("/api/sync", {"repo": "alpha"})
    check("sync does not re-create a branch deleted on GitHub", s == 409 and not bare("branch", "--list", "gone").strip(), (s, j))
    # a new branch name that exists only on GitHub is refused too
    git(other, "push", "-q", "origin", "HEAD:refs/heads/only-remote"); call("/api/branches?repo=alpha&fetch=1")
    edit("alpha", "README.md", "\nNew.\n")
    s, j = call("/api/new-branch", {"repo": "alpha", "name": "only-remote"})
    check("new branch: name that exists only on GitHub refused", s == 400 and "already exists" in j.get("error", "") and git(A, "rev-parse", "--abbrev-ref", "HEAD") == "gone", (s, j))
    git(A, "checkout", "--", "README.md"); git(A, "checkout", "-q", "main")

    # ask: one thread turn via the CLI backend
    U = lambda t: {"role": "user", "text": t}
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [U("how could this read better?")], "selection": "Changed.", "document": "# Alpha\n\nChanged."})
    prompt = open("/tmp/mdtest/last_prompt.txt").read()
    args = open("/tmp/mdtest/last_args.txt").read().split()
    check("CLI runs without personal settings", args == ["-p", "--setting-sources", "project,local"], args)
    check("discussion: reply, no replacement", s == 200 and "Which one" in j["text"] and j["replacement"] is None, (s, j))
    check("prompt has passage, document, conversation", "<passage>\nChanged." in prompt and "<document>" in prompt and '<message from="author">\nhow could' in prompt)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "selection": "Changed.", "document": "# Alpha\n\nChanged.",
                             "messages": [U("how could this read better?"), {"role": "claude", "text": "A or B?"}, U("use B")]})
    check("apply: reply and replacement split", s == 200 and j["text"] == "I used option B." and j["replacement"] == "**Rewritten** by fake claude", (s, j))
    check("history sent in order", '<message from="assistant">\nA or B?' in open("/tmp/mdtest/last_prompt.txt").read())
    # personal Claude instructions: only the CLAUDE.md file, never hooks or MCP servers
    apply_body = {"repo": "alpha", "path": "README.md", "selection": "Changed.", "document": "# Alpha\n\nChanged.",
                  "messages": [U("how could this read better?"), {"role": "claude", "text": "A or B?"}, U("use B")]}
    s, j = call("/api/ask", {**apply_body, "personal": True})
    args = open("/tmp/mdtest/last_args.txt").read().split()
    check("personal: CLAUDE.md appended, settings still limited",
          args == ["-p", "--setting-sources", "project,local", "--append-system-prompt-file", "/tmp/mdtest/cfg/CLAUDE.md"], args)
    check("personal: closing line after the block kept in the reply",
          s == 200 and j["text"] == "I used option B.\n\nShould I also shorten the next one?" and j["replacement"] == "**Rewritten** by fake claude", (s, j))
    s, j = call("/api/ask", {**apply_body, "personal": "yes"})
    check("personal must be exactly true", open("/tmp/mdtest/last_args.txt").read().split() == ["-p", "--setting-sources", "project,local"])
    # settings: the CLI is found and answers the connection test
    s, v = call("/api/settings")
    check("settings: CLI found", s == 200 and v["cli"]["found"] is True and v["backend"] == "auto", v)
    s, r = call("/api/settings/test", {"backend": "cli"})
    check("test connection: CLI answers", s == 200 and r["ok"] is True and "Two options" in r["reply"], r)
    # the preview and the VS Code plugin build the same prompt as the server
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    import md_editor as m
    msgs = [{"role": "user", "text": "Make it short"}, {"role": "claude", "text": "A or B?"}, {"role": "user", "text": "use B"}]
    js = subprocess.run(["node", "-e", "const p=require(process.argv[1]);const m=JSON.parse(process.argv[2]);"
                         "console.log(JSON.stringify([p.buildPrompt('docs/a.md',m,'Sel','Doc\\nbody'),p.buildPrompt('docs/a.md',m,'','Doc'),p.splitReply('Used B.\\n<replace>\\nNew\\n</replace>\\nNext?')]))",
                         os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shared", "prompt.js"), json.dumps(msgs)], capture_output=True, text=True)
    jsout = json.loads(js.stdout)
    check("shared/prompt.js matches the server", jsout[0] == m.build_prompt("docs/a.md", msgs, "Sel", "Doc\nbody") and jsout[1] == m.build_prompt("docs/a.md", msgs, "", "Doc")
          and jsout[2] == dict(zip(("text", "replacement"), m.split_reply("Used B.\n<replace>\nNew\n</replace>\nNext?"))), js.stderr or jsout)
    # fonts: bundled files only
    for path, want in (("/static/fonts/literata-latin-wght-normal.woff2", 200), ("/static/fonts/missing.woff2", 404),
                       ("/static/fonts/OFL-literata.txt", 404), ("/static/fonts/../app.css", 404), ("/static/fonts/x/../../md_editor.woff2", 404)):
        conn = http.client.HTTPConnection("127.0.0.1", 8890); conn.request("GET", path); r = conn.getresponse(); r.read()
        check(f"font route {path} -> {want}", r.status == want and (want != 200 or r.getheader("Content-Type") == "font/woff2"), r.status)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [U("x")], "document": "# A"})
    check("whole-file thread has no passage", s == 200 and "<passage>" not in open("/tmp/mdtest/last_prompt.txt").read() and "the whole document" in open("/tmp/mdtest/last_prompt.txt").read())
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [{"role": "claude", "text": "x"}]}); check("last message must be the user's", s == 400)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [{"role": "system", "text": "x"}]}); check("bad role refused", s == 400)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [U("  ")]}); check("empty message refused", s == 400)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "instruction": "old style"}); check("old request shape refused", s == 400)
    s, j = call("/api/ask", {"repo": "alpha", "path": "nope.md", "messages": [U("x")]}); check("ask on unknown file refused", s == 404)
    s, j = call("/api/ask", {"repo": "alpha", "path": "README.md", "messages": [U("x")], "document": "a" * 200000}); check("oversize ask refused", s == 413)

    # ssh never waits for a passphrase; the user's own ssh command is kept
    saved = {k: os.environ.pop(k, None) for k in ("GIT_SSH", "GIT_SSH_COMMAND")}
    # desktop window: same calls without HTTP, only for the app's own page
    from pathlib import Path as P
    ALPHA = P(ROOT).resolve() / "alpha"
    m.STATE["root"] = ALPHA
    page = (m.STATIC / "index.html").resolve().as_uri()
    class FakeWindow:
        url = page
        def get_current_url(self): return self.url
    api = m.DesktopApi(page)
    r = api.request("/api/repos"); check("desktop: refused before the window exists", r["ok"] is False, r)
    win = FakeWindow(); api._window = win
    r = api.request("/api/files?repo=alpha"); check("desktop: GET answered", r["ok"] and r["data"]["files"] == ["README.md", "docs/guide.md", "docs/html.md"], r)
    r = api.request("/api/file?repo=alpha&path=../beta/beta.md"); check("desktop: path check applies", r["ok"] is False and r["status"] == 404, r)
    r = api.request("/api/checkout", {"repo": "alpha", "branch": "-x"}); check("desktop: POST answered with the error", r["ok"] is False and r["status"] == 400, r)
    r = api.request("/api/save", "not an object"); check("desktop: body must be an object", r["ok"] is False, r)
    r = api.request("/api/nope"); check("desktop: unknown call", r["ok"] is False and r["status"] == 404, r)
    win.url = page + "#x"; r = api.request("/api/repos"); check("desktop: own page with a #part", r["ok"], r)
    for other in ("https://evil.example.com/", "file:///tmp/other.html", "", None):
        win.url = other; r = api.request("/api/repos"); check(f"desktop: refused on {other!r}", r["ok"] is False and "Refused" in r["error"], r)
    check("desktop: API shows only request()", [n for n in dir(api) if not n.startswith("_")] == ["request"])
    win.url = page; m.SAVE_LOCK.acquire()
    try:
        r = api.request("/api/status?repo=alpha"); check("status does not wait behind a long push", r["ok"] and r["data"] == {"busy": True}, r)
    finally:
        m.SAVE_LOCK.release()
    # start screen: open a folder from a dialog (a stand-in here), clone into a picked folder, recent folders
    os.environ["MDE_CONFIG_DIR"] = "/tmp/mdtest/config"  # never the user's own settings
    win.url = page
    r = api.request("/api/open", {}); check("open folder: refused without a folder dialog (browser mode)", r["ok"] is False and r["status"] == 400, r)
    r = api.request("/api/clone", {"url": "o/gamma", "pick": True}); check("clone with pick: refused without a dialog", r["ok"] is False and r["status"] == 400, r)
    r = api.request("/api/workspace"); check("workspace: browser-like host cannot open folders", r["ok"] and r["data"]["canOpen"] is False and r["data"]["recent"] == [], r)
    m.STATE["root"] = None
    r = api.request("/api/repos"); check("start screen: no repos before a folder is open", r["ok"] and r["data"] == [], r)
    r = api.request("/api/files?repo=alpha"); check("start screen: files refused before a folder is open", r["ok"] is False and r["status"] == 409, r)
    r = api.request("/api/clone", {"url": "o/gamma"}); check("start screen: plain clone needs an open folder", r["ok"] is False and r["status"] == 409, r)
    picks = []
    answer = {"v": None}
    m.STATE["pick_folder"] = lambda title, start: (picks.append(start), answer["v"])[1]
    titles = []; m.STATE["on_open"] = titles.append
    r = api.request("/api/workspace"); check("workspace: nothing open yet", r["ok"] and r["data"]["root"] is None and r["data"]["canOpen"] is True, r)
    r = api.request("/api/open", {}); check("open folder: cancel changes nothing", r["ok"] and r["data"] == {"cancelled": True} and m.STATE["root"] is None, r)
    os.makedirs("/tmp/mdtest/empty", exist_ok=True)
    answer["v"] = "/tmp/mdtest/empty"
    r = api.request("/api/open", {}); check("open folder: one without repos or markdown refused", r["ok"] is False and "No Git repos" in r["error"] and m.STATE["root"] is None, r)
    answer["v"] = ROOT
    r = api.request("/api/open", {}); check("open folder: one with several projects asks which", r["ok"] and r["data"] == {"choose": str(P(ROOT).resolve())} and m.STATE["root"] is None and titles == [], r)
    r = api.request("/api/workspace"); check("open folder: its projects listed", r["ok"] and "alpha" in [p["id"] for p in r["data"]["projects"]], r)
    r = api.request("/api/open", {"project": "alpha"}); check("open folder: the picked project opens", r["ok"] and m.STATE["root"] == ALPHA and titles == [ALPHA], r)
    check("window title names the folder first", m.window_title(ALPHA) == "alpha - Modern MD Editor" and m.window_title() == "Modern MD Editor")
    bars = []; m.STATE["title_bar"] = lambda *a: bars.append(a)
    r = api.request("/api/title-bar", {"back": "#f4f3ee", "text": "#3b3a36"}); check("title bar: colours reach the window", r["ok"] and bars == [("#f4f3ee", "#3b3a36")], (r, bars)); m.STATE["title_bar"] = None
    r = api.request("/api/repos"); check("open folder: only the open one listed", r["ok"] and ["alpha"] == [x["name"] for x in r["data"]], r)
    cfg = json.load(open("/tmp/mdtest/config/config.json"))
    check("recent: saved in the settings file", cfg.get("recent") == [str(ALPHA)], cfg)
    # clone into a picked folder: that folder opens with the new repo
    os.makedirs("/tmp/mdtest/picked", exist_ok=True)
    saved_git = dict(m.GIT_ENV); m.GIT_ENV.update({k: env[k] for k in env if k.startswith("GIT_CONFIG_")})
    answer["v"] = "/tmp/mdtest/picked"
    r = api.request("/api/clone", {"url": "o/gamma", "pick": True})
    check("clone with pick: cloned and opened", r["ok"] and r["data"]["name"] == "gamma" and m.STATE["root"] == P("/tmp/mdtest/picked/gamma").resolve(), r)
    check("clone with pick: dialog started at the last folder", picks[-1] == str(ALPHA), picks)
    r = api.request("/api/clone", {"url": "o/gamma", "pick": True}); check("clone with pick: existing folder refused", r["ok"] is False and "already exists" in r["error"], r)
    answer["v"] = None
    r = api.request("/api/clone", {"url": "o/gamma", "pick": True}); check("clone with pick: cancel", r["ok"] and r["data"] == {"cancelled": True}, r)
    n = len(picks); r = api.request("/api/clone", {"url": "gitlab.com/o/x", "pick": True})
    check("clone with pick: bad URL refused before the dialog", r["ok"] is False and r["status"] == 400 and len(picks) == n, (r, picks))
    m.GIT_ENV.clear(); m.GIT_ENV.update(saved_git)
    r = api.request("/api/workspace")
    check("recent: newest first", r["ok"] and r["data"]["recent"] == [str(P("/tmp/mdtest/picked/gamma").resolve()), str(ALPHA)], r)
    r = api.request("/api/open", {"recent": str(ALPHA)}); check("recent: reopens a folder", r["ok"] and m.STATE["root"] == ALPHA, r)
    r = api.request("/api/open", {"recent": "/tmp/mdtest/empty"}); check("recent: other folders refused", r["ok"] is False and r["status"] == 404 and m.STATE["root"] == ALPHA, r)
    r = api.request("/api/open", {"recent": ["x"]}); check("recent: bad value refused", r["ok"] is False, r)
    # start without a folder: the folder opened last opens directly; none opened yet, or now empty: start screen
    m.STATE["root"] = None
    check("start: last folder reopens", m.open_at_start(None) is None and m.STATE["root"] == ALPHA, m.STATE["root"])
    m.STATE["root"] = None
    check("start: a folder given wins", m.open_at_start("/tmp/mdtest/picked") is None and m.STATE["root"] == P("/tmp/mdtest/picked/gamma").resolve() and m.load_config()["recent"][0] == str(m.STATE["root"]), m.STATE["root"])
    m.STATE["root"] = None
    cfg = json.load(open("/tmp/mdtest/config/config.json"))
    json.dump({**cfg, "recent": ["/tmp/mdtest/empty"]}, open("/tmp/mdtest/config/config.json", "w"))
    msg = m.open_at_start(None); check("start: last folder now empty shows the start screen with why", m.STATE["root"] is None and "No Git repos" in (msg or ""), msg)
    json.dump({**cfg, "recent": []}, open("/tmp/mdtest/config/config.json", "w"))
    check("start: first start shows the start screen", m.open_at_start(None) is None and m.STATE["root"] is None)
    json.dump(cfg, open("/tmp/mdtest/config/config.json", "w"))
    m.STATE["pick_folder"] = m.STATE["on_open"] = None
    m.STATE["root"] = ALPHA
    json.dump({"backend": "auto", "folder": ROOT}, open("/tmp/mdtest/config/config.json", "w"))
    check("recent: the one folder saved by 0.7 carries over", m.load_config()["recent"] == [ROOT], m.load_config()["recent"])
    # the claude CLI is found outside PATH too (installed after the app started)
    import tempfile as _t
    home = _t.mkdtemp(); os.makedirs(home + "/.local/bin"); open(home + "/.local/bin/claude", "w").close(); os.chmod(home + "/.local/bin/claude", 0o755)
    saved_env = {k: os.environ.get(k) for k in ("PATH", "HOME")}
    os.environ["PATH"] = "/nonexistent"; os.environ["HOME"] = home
    check("CLI found in ~/.local/bin", m.find_cli() == home + "/.local/bin/claude", m.find_cli())
    os.remove(home + "/.local/bin/claude")
    if m.find_cli() is None:
        check("missing CLI says where it looked", "not found on PATH or in " in m.call_cli("x")[1] and ".local/bin" in m.call_cli("x")[1])
    for k, v in saved_env.items():
        os.environ[k] = v

    m.setup_ssh_batch_mode(ROOT)
    check("ssh batch mode by default", m.GIT_ENV.get("GIT_SSH_COMMAND") == "ssh -o BatchMode=yes", m.GIT_ENV.get("GIT_SSH_COMMAND"))
    subprocess.run(["git", "-C", f"{ROOT}/alpha", "config", "core.sshCommand", "C:/Windows/System32/OpenSSH/ssh.exe"])
    m.setup_ssh_batch_mode(f"{ROOT}/alpha")
    check("own core.sshCommand kept", m.GIT_ENV.get("GIT_SSH_COMMAND") == "C:/Windows/System32/OpenSSH/ssh.exe -o BatchMode=yes", m.GIT_ENV.get("GIT_SSH_COMMAND"))
    subprocess.run(["git", "-C", f"{ROOT}/alpha", "config", "--unset", "core.sshCommand"])
    import ast
    calls = [n for n in ast.walk(ast.parse(open(m.__file__, encoding="utf-8").read()))
             if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in ("run", "Popen")
             and getattr(n.func.value, "id", "") == "subprocess"]
    bare = [n.lineno for n in calls if not any(k.arg is None and getattr(k.value, "id", "") == "NO_WINDOW" for k in n.keywords)]
    check("every program start hides its console window (Windows app)", len(calls) >= 5 and not bare, bare)
    for k, v in saved.items():
        if v is not None: os.environ[k] = v
finally:
    srv.terminate()
print("\nFAILED:" if fails else "\nALL PASSED", fails)
