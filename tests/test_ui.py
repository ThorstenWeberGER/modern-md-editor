import os, subprocess, sys
from playwright.sync_api import sync_playwright, expect
ROOT="/tmp/mdtest/work"
env={**os.environ,"GIT_CONFIG_COUNT":"1","GIT_CONFIG_KEY_0":"url./tmp/mdtest/remotes/.insteadOf","GIT_CONFIG_VALUE_0":"https://github.com/","PATH":"/tmp/mdtest/bin:"+os.environ["PATH"],"GIT_AUTHOR_NAME":"t","GIT_AUTHOR_EMAIL":"t@t","GIT_COMMITTER_NAME":"t","GIT_COMMITTER_EMAIL":"t@t","MDE_CONFIG_DIR":"/tmp/mdtest/config"}
env.pop("PYTHONUNBUFFERED",None)
srv=subprocess.Popen([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","md_editor.py"),ROOT,"--port","8891","--no-browser"],stdout=subprocess.PIPE,text=True,env=env)
url=next(l for l in srv.stdout if l.startswith("Open:")).split("Open:")[1].strip()
fails=[]
def check(n,c,x=""):
    print(("PASS " if c else "FAIL ")+n+("" if c else " "+str(x)));  c or fails.append(n)
def git(repo,*a): return subprocess.run(["git","-C",f"{ROOT}/{repo}",*a],capture_output=True,text=True,env=env).stdout
def sel_para(pg,text):
    pg.locator("#editor p",has_text=text).first.click(click_count=3)
def save_commit(pg):  # Save writes the file; Source Control commits it
    pg.click("#save"); expect(pg.locator("#status")).to_contain_text("Saved")
    pg.click("#sc-commit"); expect(pg.locator("#git-status")).to_contain_text("Committed")
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":1300,"height":800}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: m.type=="error" and errs.append(m.text))
    dlg={"dismiss":False,"seen":[]}
    pg.on("dialog",lambda d:(dlg["seen"].append(d.message),d.dismiss() if dlg["dismiss"] else d.accept()))
    asks=[]; pg.on("request",lambda r: r.url.endswith("/api/ask") and asks.append(r.post_data_json))
    pg.goto(url); expect(pg.locator("#files li").first).to_be_visible()
    expect(pg.locator("#folder-row")).to_be_visible()
    check("folder header: name, full path and how to switch as tooltip", pg.locator("#folder-text").inner_text()=="work"
          and pg.locator("#folder-name").get_attribute("title").startswith(ROOT+"\n") and "start the app again" in pg.locator("#folder-name").get_attribute("title"), pg.locator("#folder-name").get_attribute("title"))
    check("folder header sits on top of the sidebar, above the repo picker", pg.evaluate("()=>document.getElementById('folder-row').getBoundingClientRect().bottom<=document.getElementById('repo').getBoundingClientRect().top"))
    check("no saved place: first repo, no file open", pg.locator("#repo").input_value()=="alpha" and pg.locator("#path").inner_text()=="No file open" and pg.locator("#files-msg").is_hidden())
    pg.click("#open-folder"); expect(pg.locator("#status")).to_contain_text("start it again with that folder")
    check("browser mode: folder button explains the restart, no start screen", pg.locator("#welcome").is_hidden() and ROOT in pg.locator("#status").inner_text())
    check("git panel lives in sidebar", pg.locator(".side #save").count()==1 and pg.locator(".side #branch").count()==1 and pg.locator(".side #newbranch").count()==1 and pg.locator(".side #message").count()==1)
    expect(pg.locator("#branch")).to_have_value("main")
    check("branch select: main + warn", pg.locator("#branch").input_value()=="main" and "warn" in pg.locator("#branch").get_attribute("class"))
    check("the yellow warning is explained", pg.locator("#branch-warn").is_visible() and "go straight to the shared branch" in pg.locator("#branch-warn").inner_text())
    expect(pg.locator("#sc")).to_be_visible(); expect(pg.locator("#sc-branch")).to_have_text("main")
    check("Source Control below the file list, one line when nothing to do", pg.locator(".side #sc").is_visible() and "collapsed" in pg.locator("#sc").get_attribute("class")
          and pg.locator("#sc-body").is_hidden() and pg.locator("#sc-sync").is_hidden() and pg.locator("#sc-branch").inner_text()=="main"
          and pg.evaluate("()=>document.getElementById('sc').getBoundingClientRect().top>document.getElementById('files').getBoundingClientRect().top"),
          [pg.locator("#sc").get_attribute("class"), pg.locator("#sc-sync").is_hidden(), pg.locator("#sc-body").is_hidden(), pg.locator("#sc-branch").inner_text()])
    check("Fetch is labelled", "Fetch" in pg.locator("#fetch").inner_text() and "↑↓" in pg.locator("#fetch").get_attribute("title"))
    ys=pg.evaluate("()=>({save:document.getElementById('save').getBoundingClientRect().top,files:document.getElementById('files').getBoundingClientRect().top,repo:document.getElementById('repo').getBoundingClientRect().top,branch:document.getElementById('branch').getBoundingClientRect().top})")
    check("one section on top, files below", ys["repo"]<ys["branch"]<ys["save"]<ys["files"], ys)
    groups=pg.eval_on_selector_all("#branch optgroup","els=>els.map(e=>e.label+': '+[...e.querySelectorAll('option')].map(o=>o.value).join(','))")
    check("branch groups local + GitHub-only", groups==["Local branches: main,feature/local","On GitHub, not checked out: feature/remote"] or groups==["Local branches: feature/local,main","On GitHub, not checked out: feature/remote"], groups)
    # branch switching
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor h1")).to_have_text("Alpha readme")
    pg.select_option("#branch","feature/local"); expect(pg.locator("#git-status")).to_contain_text("Switched to feature/local")
    check("switch clears open file, branch shown", pg.locator("#path").inner_text()=="No file open" and pg.locator("#branch").input_value()=="feature/local" and "warn" not in (pg.locator("#branch").get_attribute("class") or ""))
    pg.select_option("#branch","feature/remote"); expect(pg.locator("#git-status")).to_contain_text("Switched to feature/remote")
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor")).to_contain_text("Remote branch text.")
    check("remote-only branch checked out, now local", "feature/remote" in pg.eval_on_selector_all("#branch optgroup:first-child option","o=>o.map(x=>x.value)") and pg.locator("#branch optgroup").count()==1)
    pg.select_option("#branch","main"); expect(pg.locator("#git-status")).to_contain_text("Switched to main")
    pg.click("#fetch"); expect(pg.locator("#git-status")).to_contain_text("Branch list and ↑↓ counts updated")
    # add repo by cloning
    pg.click("#add-repo"); expect(pg.locator("#clone-url")).to_be_visible(); pg.fill("#clone-url","o/gamma"); pg.click("#clone-go")
    expect(pg.locator("#status")).to_contain_text("Cloned gamma"); check("cloned repo selected, its file listed", pg.locator("#repo").input_value()=="gamma" and pg.locator("#files li").all_inner_texts()==["gamma.md"])
    pg.click("#add-repo"); pg.fill("#clone-url","https://evil.example.com/a/b"); pg.click("#clone-go"); expect(pg.locator("#status")).to_contain_text("Use owner/name")
    pg.fill("#clone-url",""); pg.click("#add-repo"); check("add row toggles closed", pg.locator("#add-row").is_hidden())
    # --- local folder without Git
    groups=pg.eval_on_selector_all("#repo optgroup","els=>els.map(e=>e.label)")
    check("repo list groups Git repos and local folders", groups==["Git repos","Local folders"], groups)
    pg.select_option("#repo","notes"); expect(pg.locator("#save")).to_have_text("Save"); expect(pg.locator("#files li")).to_have_count(2)
    check("local folder: Git controls hidden, plain Save", pg.locator("#branch").is_hidden() and pg.locator("#message").is_hidden() and pg.locator("#local-note").is_visible() and pg.locator("#save").inner_text()=="Save")
    pg.locator("#files li",has_text="plan.md").click(); expect(pg.locator("#editor h1")).to_have_text("Plan")
    pg.locator("#editor p").first.click(); pg.keyboard.press("End"); pg.keyboard.type(" Added.")
    expect(pg.locator("#state")).to_have_text("Unsaved changes"); pg.click("#save"); expect(pg.locator("#status")).to_have_text("Saved.")
    check("local save wrote the file with CRLF", open(f"{ROOT}/notes/plan.md","rb").read().endswith(b"Local text. Added.\r\n"), open(f"{ROOT}/notes/plan.md","rb").read())
    pg.locator("#editor p").first.click(); pg.keyboard.press("End"); pg.keyboard.type(" Second."); pg.click("#save"); expect(pg.locator("#status")).to_have_text("Saved.")
    check("second local save works (version updated)", b"Added. Second." in open(f"{ROOT}/notes/plan.md","rb").read())
    open(f"{ROOT}/notes/plan.md","ab").write(b"\r\nOther program.\r\n")
    pg.locator("#editor p").first.click(); pg.keyboard.press("End"); pg.keyboard.type(" Third."); pg.click("#save"); expect(pg.locator("#status")).to_contain_text("changed by another program")
    check("outside change not overwritten", b"Other program." in open(f"{ROOT}/notes/plan.md","rb").read() and b"Third." not in open(f"{ROOT}/notes/plan.md","rb").read())
    check("local folder: no Source Control", pg.locator("#sc").is_hidden())
    pg.select_option("#repo","alpha"); expect(pg.locator("#sc")).to_be_visible(); expect(pg.locator("#files li",has_text="README.md")).to_be_visible()
    check("Git repo: Git controls back, Save only saves", pg.locator("#branch").is_visible() and pg.locator("#local-note").is_hidden() and pg.locator("#save").inner_text()=="Save")
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor h1")).to_have_text("Alpha readme")
    check("render: em, list, no front matter", pg.locator("#editor em").inner_text()=="text" and pg.locator("#editor li").count()==2 and "title: Hello" not in pg.locator("#editor").inner_text())
    fs=pg.evaluate("()=>{const f=s=>getComputedStyle(document.querySelector(s)).fontSize;return {vscode:document.documentElement.classList.contains('vscode'),body:f('body'),doc:f('.ProseMirror'),src:f('#source'),path:f('#path')}}")
    check("own text sizes outside VS Code", fs=={"vscode":False,"body":"14px","doc":"17px","src":"13.5px","path":"13px"}, fs)
    # --- selection toolbar
    check("no toolbar without selection", pg.locator("#bubble").is_hidden())
    sel_para(pg,"Some"); expect(pg.locator("#bubble")).to_be_visible()
    pg.click("[data-cmd=bold]"); expect(pg.locator("#editor p strong")).to_have_count(1)
    check("bold applied, dirty", pg.locator("#editor p strong").inner_text().startswith("Some") ); expect(pg.locator("#state")).to_have_text("Unsaved changes")
    check("bold button shows active", "on" in pg.locator("[data-cmd=bold]").get_attribute("class"))
    pg.click("[data-cmd=bold]"); expect(pg.locator("#editor p strong")).to_have_count(0)
    pg.click("[data-cmd=h2]"); expect(pg.locator("#editor h2",has_text="Some")).to_be_visible(); pg.click("[data-cmd=h2]")
    pg.click("#b-link"); expect(pg.locator("#link-url")).to_be_visible(); pg.fill("#link-url","https://example.com"); pg.keyboard.press("Enter")
    expect(pg.locator("#editor a[href='https://example.com']")).to_have_count(1); check("link applied", True)
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_shot4.png"))
    # undo all formatting so README content stays simple
    pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z")
    check("undo cannot erase the loaded file", pg.locator("#editor h1").count()==1 and pg.locator("#editor li").count()==2)
    # --- slash menu
    pg.locator("#editor li").last.click(); pg.keyboard.press("End"); pg.keyboard.press("Enter"); pg.keyboard.press("Enter")
    pg.keyboard.type("/head"); expect(pg.locator("#slash")).to_be_visible()
    items=pg.locator("#slash div").all_inner_texts(); check("slash filters to headings", items==["Heading 1","Heading 2","Heading 3"], items)
    pg.keyboard.press("ArrowDown"); pg.keyboard.press("Enter")
    expect(pg.locator("#editor h2")).to_have_count(1); check("slash inserted heading 2, text removed", "/head" not in pg.locator("#editor").inner_text())
    pg.keyboard.type("New section"); pg.keyboard.press("Enter"); pg.keyboard.type("/table"); pg.keyboard.press("Enter")
    expect(pg.locator("#editor table")).to_have_count(1); check("slash inserted table", pg.locator("#editor th").count()==3)
    pg.keyboard.press("Escape")
    # --- Save writes the file only; Source Control commits it on a new branch, then publishes it
    head=git("alpha","rev-parse","HEAD")
    pg.click("#save"); expect(pg.locator("#status")).to_contain_text("Saved. Not committed yet")
    check("save wrote the file, no commit", "## New section" in open(f"{ROOT}/alpha/README.md").read() and git("alpha","rev-parse","HEAD")==head)
    expect(pg.locator("#sc-files li")).to_have_count(1)
    check("changed file listed and checked", pg.locator("#sc-files li").inner_text().startswith("README.md") and pg.locator("#sc-files input").is_checked() and "collapsed" not in pg.locator("#sc").get_attribute("class"))
    pg.fill("#newbranch","ui/edit"); pg.fill("#message","UI edit")
    pg.click("#sc-commit"); expect(pg.locator("#git-status")).to_contain_text("Committed")
    check("commit message says branch and next step", "on ui/edit" in pg.locator("#git-status").inner_text() and "Publish" in pg.locator("#git-status").inner_text(), pg.locator("#git-status").inner_text())
    readme=git("alpha","show","ui/edit:README.md")
    check("commit has heading, table, front matter", "## New section" in readme and "| --- |" in readme and readme.startswith("---\ntitle: Hello\ntags: [a]\n---\n# Alpha readme"), readme)
    expect(pg.locator("#branch")).to_have_value("ui/edit")
    check("new branch appears in picker and is selected", pg.locator("#branch").input_value()=="ui/edit" and "warn" not in (pg.locator("#branch").get_attribute("class") or "") and pg.locator("#branch-warn").is_hidden())
    check("not pushed by the commit", subprocess.run(["git","--git-dir","/tmp/mdtest/remotes/alpha.git","rev-parse","-q","--verify","ui/edit"],capture_output=True).returncode!=0)
    expect(pg.locator("#sc-sync")).to_have_text("Publish"); pg.click("#sc-sync"); expect(pg.locator("#git-status")).to_contain_text("Pushed ui/edit")
    check("published to the remote", "## New section" in subprocess.run(["git","--git-dir","/tmp/mdtest/remotes/alpha.git","show","ui/edit:README.md"],capture_output=True,text=True).stdout)
    expect(pg.locator("#sc")).to_have_class("sc collapsed"); check("nothing left: one line, counts level", pg.locator("#sc-counts").inner_text()=="✓" and pg.locator("#sc-sync").is_hidden())
    # --- file tree: folders first and closed, open with click or keys, indented
    rows=lambda: pg.eval_on_selector_all("#files li","els=>els.map(e=>(e.dataset.dir?'D:':'F:')+e.dataset.path)")
    check("tree: folder first, closed", rows()==["D:docs","F:README.md"] and pg.locator("#files li.folder").get_attribute("aria-expanded")=="false", rows())
    pg.locator("#files li.folder",has_text="docs").click(); expect(pg.locator("#files li[data-path='docs/guide.md']")).to_be_visible()
    pad=lambda p_: float(pg.locator(f"#files li[data-path='{p_}']").evaluate("e=>parseFloat(getComputedStyle(e).paddingLeft)"))
    check("tree: folder opens, its files sorted and indented", rows()==["D:docs","F:docs/guide.md","F:docs/html.md","F:README.md"] and pad("docs/guide.md")>pad("README.md"), rows())
    check("tree: clicked folder has focus", pg.evaluate("()=>document.activeElement.dataset.path")=="docs")
    pg.keyboard.press("Enter"); expect(pg.locator("#files li")).to_have_count(2)
    check("tree: Enter closes the folder", pg.locator("#files li.folder").get_attribute("aria-expanded")=="false")
    pg.keyboard.press("ArrowRight"); expect(pg.locator("#files li")).to_have_count(4)
    pg.keyboard.press("ArrowDown"); check("tree: ArrowRight opens, ArrowDown moves", pg.evaluate("()=>document.activeElement.dataset.path")=="docs/guide.md")
    pg.keyboard.press("ArrowLeft"); check("tree: ArrowLeft goes to the parent folder", pg.evaluate("()=>document.activeElement.dataset.path")=="docs")
    check("tree: one row in the Tab order", pg.locator("#files li[tabindex='0']").count()==1)
    check("tree: open file highlighted", pg.locator("#files li.on").count()==1 and pg.locator("#files li.on").get_attribute("data-path")=="README.md")
    # --- html file: opens formatted, HTML shown as raw text and saved byte for byte
    pg.locator("#files li",has_text="html.md").click(); expect(pg.locator("#editor h1")).to_have_text("Html page")
    check("html file -> formatted mode: comment as raw box, harmless tags shown", pg.locator("#source").is_hidden() and pg.locator("#editor .md-html").count()==1 and "keep me" in pg.locator("#editor .md-html").inner_text() and pg.locator("#editor .md-html-view div[align=center]").inner_text()=="hi" and pg.locator("#editor kbd").inner_text()=="Ctrl" and pg.locator("#editor .md-image").count()==1, pg.locator("#editor").inner_html())
    check("no restyle notice on open", pg.locator("#notice").is_hidden(), pg.locator("#notice").inner_text())
    # images: missing -> alt text box; once the file exists in the repo, the picture shows (Python sends a data: URL)
    check("missing image shows its alt text", pg.locator("#editor .md-image").inner_text()=="logo" and pg.locator("#editor img.md-img").count()==0)
    import base64 as _b64; os.makedirs(f"{ROOT}/alpha/docs/img", exist_ok=True)
    open(f"{ROOT}/alpha/docs/img/logo.png","wb").write(_b64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="))
    pg.locator("#files li",has_text="guide.md").click(); expect(pg.locator("#path")).to_have_text("docs/guide.md")
    pg.locator("#files li",has_text="html.md").click(); expect(pg.locator("#editor img.md-img")).to_have_count(1)
    pg.wait_for_function("()=>{const i=document.querySelector('#editor img.md-img');return i&&i.complete&&i.naturalWidth>0}", timeout=5000)
    check("image in the repo shows as the picture", pg.locator("#editor img.md-img").get_attribute("alt")=="logo" and pg.locator("#editor img.md-img").get_attribute("src").startswith("data:image/png;base64,") and pg.locator("#editor .md-image").count()==0)
    orig=git("alpha","show","HEAD:docs/html.md")
    pg.locator("#editor p",has_text="Press").click(); pg.keyboard.press("End"); pg.keyboard.press("Enter"); pg.keyboard.type("Added line."); pg.keyboard.press("Control+s"); expect(pg.locator("#status")).to_contain_text("Saved")
    expect(pg.locator("#sc-files li")).to_have_count(1); pg.click("#sc-commit"); expect(pg.locator("#git-status")).to_contain_text("Committed")
    check("Ctrl+S saves, Commit commits", git("alpha","log","-1","--format=%s").strip()=="Update docs/html.md" and pg.locator("#sc-sync").inner_text()=="Push" and pg.locator("#sc-counts").inner_text()=="↑1")
    h=git("alpha","show","HEAD:docs/html.md"); check("html comment, div, inline tag, image and relative link intact", "<!-- keep me -->" in h and '<div align="center">hi</div>' in h and "Press <kbd>Ctrl</kbd> **now**" in h and "![logo](img/logo.png)" in h and "[guide](docs/guide.md)" in h and "Added line." in h, h)
    check("unchanged blocks kept byte for byte", h==orig.replace("(docs/guide.md).\n\n","(docs/guide.md).\n\nAdded line.\n\n"), h)
    # edited blocks are written by the serializer: bold must survive there
    pg.locator("#editor td",has_text="x").click(); pg.keyboard.press("End"); pg.keyboard.type("y")
    pg.locator("#editor li",has_text="Text").click(); pg.keyboard.press("End"); pg.keyboard.type("!")
    pg.locator("#editor p",has_text="Download").click(); pg.keyboard.press("Home"); pg.keyboard.type("Now ")
    pg.keyboard.press("Control+s"); expect(pg.locator("#status")).to_contain_text("Saved"); expect(pg.locator("#sc-files li")).to_have_count(1)
    pg.click("#sc-commit"); expect(pg.locator("#git-status")).to_contain_text("Committed")
    h=git("alpha","show","HEAD:docs/html.md")
    check("bold kept in edited blocks: table cell start, around code, before a line break", "| **Look** | xy |" in h and "**Rule** `x` **here.** Text!" in h and "Download:** [Win](w.exe)" in h, h)
    # --- Claude threads in the right panel
    pg.locator("#files li",has_text="guide.md").click(); expect(pg.locator("#editor h1")).to_have_text("Guide")
    check("git message stays while opening another file", "Committed" in pg.locator("#git-status").inner_text())
    pg.click("#git-status-x"); check("git message can be dismissed", pg.locator("#git-status").is_hidden())
    check("panel empty state", pg.locator("#claude-empty").is_visible() and pg.locator("#threads .thread").count()==0)
    sel_para(pg,"Second paragraph"); pg.click("#b-ask"); expect(pg.locator("#threads .thread.on")).to_be_visible()
    check("thread opened: quote, highlight, toolbar hidden", "Second paragraph" in pg.locator(".thread.on .t-quote").inner_text() and pg.locator("#editor .ask-target.on").count()>=1 and pg.locator("#bubble").is_hidden())
    check("composer focused", pg.evaluate("()=>!!document.activeElement.closest('.thread.on .composer')"))
    before=pg.locator("#editor").inner_text()
    pg.keyboard.type("How could this read better?"); pg.keyboard.press("Enter")
    expect(pg.locator(".thread.on .msg.from-claude")).to_contain_text("Which one")
    check("personal instructions on by default", asks and asks[0].get("personal") is True, asks[:1])
    check("discussion leaves text unchanged", pg.locator("#editor").inner_text()==before and pg.locator(".thread.on .change").count()==0)
    check("reply shows bold and code, no raw markup", pg.locator(".thread.on .msg.from-claude strong").inner_text()=="Short" and pg.locator(".thread.on .msg.from-claude code").count()==1 and "**" not in pg.locator(".thread.on .msg.from-claude").inner_text())
    pr=open("/tmp/mdtest/last_prompt.txt").read(); check("prompt: passage + document", "<passage>\nSecond paragraph." in pr and "Windows line endings" in pr)
    pg.fill(".thread.on textarea","use B"); pg.keyboard.press("Enter")
    expect(pg.locator("#editor strong")).to_have_text("Rewritten")
    check("applied in place with diff, rest intact", pg.locator(".thread.on .change ins").count()>=1 and pg.locator(".thread.on .change del").count()>=1 and "Windows line endings." in pg.locator("#editor").inner_text())
    check("passage still highlighted after change", "Rewritten" in " ".join(pg.locator("#editor .ask-target").all_inner_texts()))
    expect(pg.locator("#state")).to_have_text("Unsaved changes")
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_shot5.png"))
    pg.click(".thread.on .undo"); expect(pg.locator("#editor strong")).to_have_count(0)
    check("undo restores the passage", "Second paragraph." in pg.locator("#editor").inner_text() and pg.locator(".thread.on .change.undone").count()==1)
    # --- second thread, quick button applies
    sel_para(pg,"Windows"); pg.click("#b-ask"); expect(pg.locator("#threads .thread")).to_have_count(2)
    pg.click(".thread.on .chips button:has-text('Shorter')"); expect(pg.locator("#editor strong")).to_have_text("Rewritten")
    check("quick button asks to apply", "shorter" in open("/tmp/mdtest/last_prompt.txt").read().lower() and "Windows" not in pg.locator("#editor").inner_text())
    pg.locator("#threads .thread:not(.on)").click(); check("click inactive thread activates it", "Second paragraph" in pg.locator(".thread.on .t-quote").inner_text())
    # --- stale guard: the passage is edited while Claude is answering
    held=[]; pg.route("**/api/ask", lambda r: held.append(r))
    pg.fill(".thread.on textarea","apply it"); pg.keyboard.press("Enter")
    for _ in range(50):
        if held: break
        pg.wait_for_timeout(50)
    pg.locator("#editor p",has_text="Second").click(); pg.keyboard.press("Home"); pg.keyboard.press("ArrowRight"); pg.keyboard.press("ArrowRight"); pg.keyboard.type("!")
    held[0].continue_(); expect(pg.locator(".thread.on .error")).to_contain_text("changed while the assistant")
    pg.unroute("**/api/ask")
    check("stale reply changes nothing, shows it as not applied", " ".join(pg.locator("#editor .ask-target.on").all_inner_texts())=="Se!cond paragraph." and pg.locator(".thread.on .change.orphan").count()==1, pg.locator("#editor").inner_text())
    pg.locator(".thread.on .t-close").click(); expect(pg.locator("#threads .thread")).to_have_count(1)
    check("closing removes its highlight", pg.locator("#editor .ask-target").count()==0 or "Second" not in " ".join(pg.locator("#editor .ask-target").all_inner_texts()))
    # --- markdown mode: switching closes threads; offsets follow typing
    pg.click("#mode-md"); expect(pg.locator("#source")).to_be_visible()
    check("mode switch closed threads", pg.locator("#threads .thread").count()==0)
    pg.evaluate("()=>{const t=document.getElementById('source');const i=t.value.indexOf('Guide');t.focus();t.setSelectionRange(i,i+5)}")
    pg.click("#ask-btn"); check("md thread quotes selection", pg.locator(".thread.on .t-quote").inner_text()=="Guide")
    pg.locator("#source").click(); pg.keyboard.press("Control+Home"); pg.keyboard.type("Intro line.\n\n")
    pg.fill(".thread.on textarea","use B"); pg.keyboard.press("Enter"); expect(pg.locator(".thread.on .change")).to_be_visible()
    src=pg.input_value("#source"); check("md passage replaced after typing above it", src.startswith("Intro line.\n\n# **Rewritten** by fake claude") and "Guide" not in src, src[:80])
    pg.click(".thread.on .undo"); check("md undo", pg.input_value("#source").startswith("Intro line.\n\n# Guide"), pg.input_value("#source")[:40])
    pg.fill(".thread.on textarea","use B"); pg.keyboard.press("Enter"); expect(pg.locator(".thread.on .change:not(.undone)")).to_have_count(1)
    # --- whole file thread in formatted mode
    pg.click("#mode-fmt"); expect(pg.locator("#editor h1")).to_be_visible(); pg.locator("#editor h1").click(); pg.keyboard.press("End")
    pg.click("#ask-btn"); check("no selection = whole file", pg.locator(".thread.on .t-quote").inner_text()=="Whole file")
    before=pg.locator("#editor").inner_text()
    pg.fill(".thread.on textarea","what is this file about?"); pg.keyboard.press("Enter"); expect(pg.locator(".thread.on .msg.from-claude:not(.thinking)")).to_be_visible()
    check("whole-file question changes nothing", pg.locator("#editor").inner_text()==before and "<passage>" not in open("/tmp/mdtest/last_prompt.txt").read())
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_shot6.png"))
    open(f"{ROOT}/alpha/README.md","a").write("Outside edit.\n")  # another program changes a file
    pg.click("#save"); expect(pg.locator("#status")).to_contain_text("Saved"); expect(pg.locator("#sc-files li")).to_have_count(2)
    pg.locator("#sc-files li",has_text="README.md").locator("input").uncheck(); expect(pg.locator("#sc-commit")).to_have_text("Commit")
    pg.fill("#message","Guide edits"); pg.click("#sc-commit"); expect(pg.locator("#git-status")).to_contain_text("Committed")
    raw=subprocess.run(["git","-C",f"{ROOT}/alpha","show","HEAD:docs/guide.md"],capture_output=True).stdout
    check("CRLF kept in commit", raw.count(b"\r\n")==raw.count(b"\n") and b"Rewritten" in raw, raw)
    check("only the checked file committed, the other stays listed", git("alpha","show","--name-only","--format=","HEAD").strip()=="docs/guide.md"
          and pg.locator("#sc-files li").all_inner_texts()[0].startswith("README.md") and pg.locator("#sc-files li").count()==1, git("alpha","show","--name-only","--format=","HEAD"))
    pg.click("#sc-sync"); expect(pg.locator("#git-status")).to_contain_text("Pushed ui/edit")
    check("push sent all three commits", subprocess.run(["git","--git-dir","/tmp/mdtest/remotes/alpha.git","log","-1","--format=%s","ui/edit"],capture_output=True,text=True).stdout.strip()=="Guide edits")
    subprocess.run(["git","-C",f"{ROOT}/alpha","checkout","--","README.md"])
    # --- pull: a teammate's commit arrives; a clean open file reloads, a dirty one keeps the user's text
    oth="/tmp/mdtest/other-ui"; subprocess.run(["rm","-rf",oth]); subprocess.run(["git","clone","-q","-b","ui/edit","/tmp/mdtest/remotes/alpha.git",oth],env=env)
    def remote_edit(text):
        open(f"{oth}/docs/guide.md","ab").write(text); subprocess.run(["git","-C",oth,"commit","-qam","teammate"],env=env); subprocess.run(["git","-C",oth,"push","-q"],env=env,capture_output=True)
    remote_edit(b"\r\nFrom a teammate.\r\n")
    pg.click("#fetch"); expect(pg.locator("#sc-sync")).to_have_text("Pull"); expect(pg.locator("#sc-counts")).to_have_text("↓1")
    pg.click("#sc-sync"); expect(pg.locator("#git-status")).to_contain_text("Pulled 1 commit")
    expect(pg.locator("#editor")).to_contain_text("From a teammate.")
    check("pull reloads the clean open file", pg.locator("#state").inner_text()=="Saved" and pg.locator("#sc-sync").is_hidden())
    remote_edit(b"\r\nSecond remote.\r\n")
    pg.click("#fetch"); expect(pg.locator("#sc-sync")).to_have_text("Pull")
    pg.locator("#editor p",has_text="From a teammate").click(); pg.keyboard.press("End"); pg.keyboard.type(" Mine.")
    pg.click("#sc-sync")  # at once: within the 150 ms before the dirty check runs
    expect(pg.locator("#git-status")).to_contain_text("Pulled 1 commit"); expect(pg.locator("#notice")).to_contain_text("changed on disk")
    check("pull keeps the user's unsaved text", "Mine." in pg.locator("#editor").inner_text() and "Second remote." not in pg.locator("#editor").inner_text()
          and "Second remote." in open(f"{ROOT}/alpha/docs/guide.md").read())
    # --- repo switch + filter
    pg.select_option("#repo","beta"); expect(pg.locator("#files li").first).to_have_text("beta.md")
    check("repo switch clears the git message", pg.locator("#git-status").is_hidden())
    # a failed push leaves a visible Push retry
    hook="/tmp/mdtest/remotes/beta.git/hooks/pre-receive"; open(hook,"w").write("#!/bin/sh\necho remote says no >&2\nexit 1\n"); os.chmod(hook,0o755)
    pg.locator("#files li",has_text="beta.md").click(); expect(pg.locator("#editor h1")).to_have_text("Beta")
    pg.locator("#editor p").first.click(); pg.keyboard.press("End"); pg.keyboard.type(" More.")
    save_commit(pg); pg.click("#sc-sync"); expect(pg.locator("#git-status")).to_contain_text("Push failed")
    check("failed push: message, Push retry, ahead kept", "remote says no" in pg.locator("#git-status").inner_text() and pg.locator("#sc-sync").inner_text()=="Push" and pg.locator("#sc-counts").inner_text()=="↑1", pg.locator("#git-status").inner_text())
    os.remove(hook); pg.click("#sc-sync"); expect(pg.locator("#git-status")).to_contain_text("Pushed main")
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_sc.png"))
    # --- Go to file (Ctrl+P) across repos; opening a file opens its folders
    pg.evaluate("()=>localStorage.setItem('mde.tree.alpha','[]')")
    pg.keyboard.press("Control+p"); expect(pg.locator("#quick")).to_be_visible()
    check("Ctrl+P: dialog with focus in its field", pg.evaluate("()=>document.activeElement.id")=="quick-input")
    pg.keyboard.type("bta"); expect(pg.locator("#quick-list li .name").first).to_have_text("beta.md")
    pg.keyboard.press("Escape"); check("Ctrl+P: Escape closes", pg.locator("#quick").is_hidden())
    pg.keyboard.press("Control+p"); pg.keyboard.type("docs guide")
    expect(pg.locator("#quick-list li").first).to_contain_text("alpha/docs/")
    check("Ctrl+P: words match repo/path, one result", pg.locator("#quick-list li").count()==1 and pg.locator("#quick-list li.on .name").inner_text()=="guide.md")
    pg.keyboard.press("Enter"); expect(pg.locator("#path")).to_have_text("docs/guide.md")
    check("Ctrl+P: opens the file in the other repo", pg.locator("#repo").input_value()=="alpha" and pg.locator("#path").inner_text()=="docs/guide.md" and pg.locator("#quick").is_hidden())
    check("tree: the open file's folder opens, file highlighted", pg.locator("#files li.folder").get_attribute("aria-expanded")=="true" and pg.locator("#files li.on").get_attribute("data-path")=="docs/guide.md")
    pg.keyboard.press("Control+p"); pg.mouse.click(700,500); check("Ctrl+P: click outside closes", pg.locator("#quick").is_hidden())
    # Ctrl+P is the app's (no print dialog); a second Ctrl+P keeps the text
    pg.evaluate("()=>{window.__pp=null;addEventListener('keydown',e=>{if(e.code==='KeyP')window.__pp=e.defaultPrevented})}")
    pg.locator("#editor p").first.click(); pg.keyboard.press("Control+p"); pg.keyboard.type("gui"); pg.keyboard.press("Control+p")
    check("Ctrl+P: default prevented, second press keeps text and focus", pg.evaluate("window.__pp") is True and pg.input_value("#quick-input")=="gui" and pg.evaluate("()=>document.activeElement.id")=="quick-input" and pg.locator("#quick").is_visible())
    pg.keyboard.press("Escape"); check("Ctrl+P: Escape gives focus back to the editor", pg.evaluate("()=>!!document.activeElement.closest('#editor')"))
    # unsaved changes: switching repo from Go to file asks first; Cancel keeps file and text
    pg.keyboard.type("Q"); expect(pg.locator("#state")).to_have_text("Unsaved changes")
    dlg["dismiss"]=True; n=len(dlg["seen"])
    pg.keyboard.press("Control+p"); pg.keyboard.type("bta"); expect(pg.locator("#quick-list li .name").first).to_have_text("beta.md"); pg.keyboard.press("Enter")
    expect(pg.locator("#quick")).to_be_hidden(); dlg["dismiss"]=False
    check("Ctrl+P: other repo with unsaved changes asks, Cancel keeps file, text and focus", len(dlg["seen"])==n+1 and "unsaved" in dlg["seen"][-1] and pg.locator("#repo").input_value()=="alpha"
          and pg.locator("#path").inner_text()=="docs/guide.md" and pg.locator("#state").inner_text()=="Unsaved changes" and "Q" in pg.locator("#editor").inner_text() and pg.evaluate("()=>!!document.activeElement.closest('#editor')"), dlg["seen"][n:])
    pg.keyboard.press("Control+z"); expect(pg.locator("#state")).to_have_text("Saved")
    # a file name with HTML is shown as text and runs nothing (the server list is stubbed in the page)
    pg.route("**/api/files?repo=beta", lambda r: r.fulfill(json={"files":["beta.md","<img src=x onerror=window.__x=1>.md"],"branch":"main"}))
    pg.keyboard.press("Control+p"); pg.keyboard.type("onerror"); expect(pg.locator("#quick-list li")).to_have_count(1)
    check("HTML in a file name: text in Go to file, nothing runs", pg.locator("#quick-list img").count()==0 and "<img" in pg.locator("#quick-list li .name").inner_text() and pg.evaluate("window.__x") is None)
    pg.keyboard.press("Escape"); pg.select_option("#repo","beta"); expect(pg.locator("#files li")).to_have_count(2)
    check("HTML in a file name: text in the tree, nothing runs", pg.locator("#files img").count()==0 and any("<img" in t for t in pg.locator("#files li").all_inner_texts()) and pg.evaluate("window.__x") is None)
    pg.unroute("**/api/files?repo=beta"); pg.select_option("#repo","alpha"); expect(pg.locator("#files li[data-path='docs/guide.md']")).to_be_visible()
    # --- filter: flat list of matches with their folder, tree back when cleared
    pg.fill("#filter","guide")
    check("filter: flat list with folder path", rows()==["F:docs/guide.md"] and pg.locator("#files li .dir").inner_text()=="docs" and pg.locator("#files li.folder").count()==0, rows())
    pg.fill("#filter",""); check("filter cleared: tree back", rows()[0]=="D:docs", rows())
    pg.select_option("#repo","beta"); expect(pg.locator("#files li").first).to_have_text("beta.md")
    pg.locator("#files li",has_text="beta.md").click(); expect(pg.locator("#editor h1")).to_have_text("Beta")
    pg.fill("#filter","zzz"); check("filter hides files", pg.locator("#files li").count()==0)
    # --- settings: skins and personal instructions, kept after reload
    check("settings closed at start", pg.locator("#settings").is_hidden() and pg.locator("#settings-btn").get_attribute("aria-expanded")=="false")
    pg.click("#settings-btn"); expect(pg.locator("#settings")).to_be_visible()
    check("eight skins, Quiet checked", pg.locator("#skins input[name=skin]").count()==8 and pg.locator("#skins input[value=quiet]").is_checked())
    bg0=pg.evaluate("()=>getComputedStyle(document.body).backgroundColor")
    pg.locator(".skin-opt",has_text="Departure board").click()
    check("skin applies at once", pg.evaluate("()=>document.documentElement.dataset.skin")=="departure" and pg.evaluate("()=>getComputedStyle(document.body).backgroundColor")!=bg0)
    pg.uncheck("#personal")
    pg.keyboard.press("Escape"); check("Escape closes settings", pg.locator("#settings").is_hidden())
    pg.reload(); expect(pg.locator("#files li").first).to_be_visible()
    expect(pg.locator("#path")).to_have_text("beta.md")
    check("reload reopens the last repo and file in this folder", pg.locator("#repo").input_value()=="beta" and pg.locator("#editor h1").text_content()=="Beta", [pg.locator("#repo").input_value(), pg.locator("#editor h1").text_content()])
    check("skin kept after reload", pg.evaluate("()=>document.documentElement.dataset.skin")=="departure")
    pg.click("#settings-btn")
    check("choices shown after reload", pg.locator("#skins input[value=departure]").is_checked() and not pg.locator("#personal").is_checked())
    fonts=pg.evaluate("async()=>{await document.fonts.ready;return [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family.replace(/\"/g,''))}")
    check("skin font loaded", "Archivo" in fonts, fonts)
    expect(pg.locator("#backend")).to_have_value("auto")
    import re as _re; _v=_re.search(r'^__version__ = "([^"]+)"', open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","md_editor.py")).read(), _re.M).group(1)
    check("Settings shows the version", pg.locator("#version").inner_text()=="Modern MD Editor "+_v, pg.locator("#version").inner_text())
    check("AI backend: CLI found, three providers listed", "Found the claude command" in pg.locator('.prov[data-p="cli"]').inner_text() and pg.locator(".prov").count()==3)
    pg.locator('.prov[data-p="cli"] .test').click()
    expect(pg.locator('.prov[data-p="cli"] .ai-result')).to_contain_text("Works")
    pg.select_option("#backend","openrouter"); expect(pg.locator(".prov")).to_have_count(1)
    pg.fill("#key-openrouter","or-ui-test-key-1"); pg.locator('.prov[data-p="openrouter"] button',has_text="Save").click()
    expect(pg.locator('.prov[data-p="openrouter"]')).to_contain_text("API key saved.")
    check("key field empty after save, Remove offered", pg.locator("#key-openrouter").input_value()=="" and pg.locator('.prov[data-p="openrouter"] button',has_text="Remove key").count()==1)
    pg.locator('.prov[data-p="openrouter"] button',has_text="Remove key").click(); expect(pg.locator('.prov[data-p="openrouter"]')).to_contain_text("No API key yet.")
    pg.select_option("#backend","auto"); expect(pg.locator(".prov")).to_have_count(3)
    pg.mouse.click(700,500); check("click outside closes settings", pg.locator("#settings").is_hidden())
    if pg.locator("#repo").input_value()!="alpha": pg.select_option("#repo","alpha")
    expect(pg.locator("#files li[data-path='docs/guide.md']")).to_be_visible(); check("tree: open folders kept after reload", pg.locator("#files li.folder").get_attribute("aria-expanded")=="true")
    pg.locator("#files li.file").first.click(); expect(pg.locator("#editor")).not_to_be_empty()
    n=len(asks); pg.click("#ask-btn"); pg.keyboard.type("x"); pg.keyboard.press("Enter")
    expect(pg.locator(".thread.on .msg.from-claude:not(.thinking)")).to_have_count(1)
    check("personal off is sent", len(asks)>n and asks[-1].get("personal") is False, asks[-1:])
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_skin.png"))
    other=[e for e in errs if "status of 400" not in e and "status of 409" not in e and "status of 404" not in e]
    check("no console/page errors (intended: one 400 for the refused clone URL, one 409 for the outside change, one 404 for the missing image)",
          not other and sum("status of 400" in e for e in errs)==1 and sum("status of 409" in e for e in errs)==1 and sum("status of 404" in e for e in errs)==1, errs)
    # a saved place that no longer exists falls back: the repo without the file, or the first repo
    pg.evaluate("()=>localStorage.setItem('mde.last:'+%r, JSON.stringify({repo:'beta',file:'gone.md'}))" % ROOT)
    pg.reload(); expect(pg.locator("#files li").first).to_have_text("beta.md")
    check("saved file gone: its repo opens, no file", pg.locator("#repo").input_value()=="beta" and pg.locator("#path").inner_text()=="No file open")
    pg.evaluate("()=>localStorage.setItem('mde.last:'+%r, JSON.stringify({repo:'gone',file:'x.md'}))" % ROOT)
    pg.reload(); expect(pg.locator("#files li").first).to_be_visible()
    check("saved repo gone: first repo, no file", pg.locator("#repo").input_value()=="alpha" and pg.locator("#path").inner_text()=="No file open")
    # --- start screen (desktop window): a stand-in host plays Python's folder dialog, the rest goes to the server
    w=b.new_page(viewport={"width":1300,"height":800}); werrs=[]
    w.on("pageerror",lambda e:werrs.append(str(e))); w.on("console",lambda m: m.type=="error" and werrs.append(m.text))
    w.add_init_script("""(() => {
      const token = new URLSearchParams(location.search).get('t'); let root = null; const calls = window.__calls = [];
      window.MDE_HOST = { desktop: true, async api(url, body) {
        calls.push([url, body || null]);
        if (url.startsWith('/api/files') && window.__hold) { const h = window.__hold; window.__hold = null; await h; }
        if (url.startsWith('/api/files') && window.__fail) throw new Error(window.__fail);
        if (url === '/api/workspace') return { root, name: root ? 'work' : null, recent: root ? ['/tmp/mdtest/work'] : ['/tmp/mdtest/work', '/tmp/mdtest/gone'], canOpen: true };
        if (url === '/api/open') {
          if (window.__answer === 'cancel') return { cancelled: true };
          if (window.__answer === 'empty') throw new Error('No Git repos or markdown files found in /tmp/mdtest/empty');
          root = '/tmp/mdtest/work'; return { root };
        }
        if (url === '/api/clone' && body && body.pick) { root = '/tmp/mdtest/work'; return { name: 'beta', root }; }
        const r = await fetch(url, body ? { method: 'POST', headers: { 'X-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { 'X-Token': token } });
        const j = await r.json(); if (!r.ok) throw new Error(j.error); return j;
      } };
    })();""")
    w.goto(url+"&msg=No%20Git%20repos%20or%20markdown%20files%20found%20in%20C%3A%5Cx"); expect(w.locator("#welcome")).to_be_visible()
    check("start screen: shows first, with the reason a start folder failed", w.locator("#w-status").inner_text().startswith("No Git repos") and w.locator("#w-back").is_hidden())
    check("start screen: two actions and the recent folders", w.locator(".w-action").count()==2 and w.locator("#w-recent li").count()==2
          and w.locator("#w-recent li").first.inner_text().startswith("work"), w.locator("#w-recent").inner_text())
    w.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_welcome.png"))
    w.evaluate("window.__answer='cancel'"); w.click("#w-open"); expect(w.locator("#w-status")).to_have_text("")
    check("start screen: cancel in the dialog stays", w.locator("#welcome").is_visible())
    w.evaluate("window.__answer='empty'"); w.click("#w-open"); expect(w.locator("#w-status")).to_contain_text("No Git repos")
    w.keyboard.press("Control+p"); check("start screen: Ctrl+P does nothing there", w.locator("#quick").is_hidden())
    w.evaluate("()=>{window.__answer=''; window.__hold=new Promise((r)=>{window.__release=r})}"); w.locator("#w-recent button").first.click()
    expect(w.locator("#files-msg")).to_have_text("Loading…")
    check("loading: the file list says Loading… while files load", w.locator("#files li").count()==0 and w.locator("#welcome").is_hidden())
    w.evaluate("()=>{window.__release()}")
    expect(w.locator("#welcome")).to_be_hidden(); expect(w.locator("#files li").first).to_be_visible()
    check("loading: message gone once files show", w.locator("#files-msg").is_hidden())
    check("desktop: folder header shows the folder, full path as tooltip", w.locator("#folder-text").inner_text()=="work" and w.locator("#folder-name").get_attribute("title")=="/tmp/mdtest/work")
    check("start screen: recent folder opens, Open folder button shown", w.locator("#open-folder").is_visible() and ["/api/open",{"recent":"/tmp/mdtest/work"}] in w.evaluate("window.__calls"))
    w.click("#open-folder"); expect(w.locator("#welcome")).to_be_visible(); expect(w.locator("#w-back")).to_have_text("Back to work")
    w.keyboard.press("Escape"); expect(w.locator("#welcome")).to_be_hidden()
    w.evaluate("window.__fail='Disk on fire'"); w.select_option("#repo","beta"); expect(w.locator("#files-msg")).to_have_text("Disk on fire")
    check("loading error replaces the message", "bad" in w.locator("#files-msg").get_attribute("class") and w.locator("#files li").count()==0)
    w.evaluate("window.__fail=''")
    # a slow folder load must not overwrite a repo the user picked meanwhile
    w.evaluate("()=>{localStorage.setItem('mde.last:/tmp/mdtest/work', JSON.stringify({repo:'alpha',file:'README.md'})); window.__hold=new Promise((r)=>{window.__release=r})}")
    w.click("#open-folder"); w.locator("#w-recent button").first.click()
    w.wait_for_function("()=>window.__calls.some((c)=>c[0]==='/api/files?repo=alpha') && window.__hold===null"); expect(w.locator("#files-msg")).to_have_text("Loading…")
    w.select_option("#repo","beta"); expect(w.locator("#files li")).to_have_text(["beta.md"])
    w.evaluate("()=>{window.__release()}"); w.wait_for_timeout(500)
    check("late answer for the old repo is dropped: picker, files, open file and saved place stay on the new repo",
          w.locator("#repo").input_value()=="beta" and w.locator("#files li").all_inner_texts()==["beta.md"] and w.locator("#path").inner_text()=="No file open"
          and w.locator("#files-msg").is_hidden() and w.evaluate("()=>localStorage.getItem('mde.last:/tmp/mdtest/work')")=='{"repo":"beta","file":""}',
          [w.locator("#repo").input_value(), w.locator("#files li").all_inner_texts(), w.locator("#path").inner_text(), w.evaluate("()=>localStorage.getItem('mde.last:/tmp/mdtest/work')")])
    w.click("#open-folder"); w.click("#w-clone"); w.fill("#w-clone-url","o/beta"); w.click("#w-clone-go")
    expect(w.locator("#welcome")).to_be_hidden(); expect(w.locator("#status")).to_contain_text("Cloned beta")
    check("start screen: clone asks Python with pick and selects the new repo", w.locator("#repo").input_value()=="beta" and ["/api/clone",{"url":"o/beta","pick":True}] in w.evaluate("window.__calls"))
    check("start screen: no console/page errors", not werrs, werrs)
    # --- a page of its own on the local folder: safe HTML, right click, image and table button
    open(f"{ROOT}/notes/pic one.png","wb").write(_b64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="))
    os.makedirs(f"{ROOT}/notes/sub",exist_ok=True); open(f"{ROOT}/notes/sub/pic.gif","wb").write(b"GIF89a")
    SHOWN="""# Shown

<details>
<summary>More</summary>
<p align="center">Hidden <b>bold</b> text</p>
</details>

<p align="center"><img src="pic%20one.png" width="40" alt="Pic"></p>

<table><tr><td colspan="2">cell</td></tr></table>

H<sub>2</sub>O and <kbd>Ctrl</kbd> and one<br>two <span onclick="window.__bad=1" style="position:fixed">span</span>.

Text.
"""
    BAD="""# Hostile

<script>window.__bad=1</script>

<img src="x" onerror="window.__bad=1">

<svg onload="window.__bad=1"><circle/></svg>

<iframe src="https://example.com"></iframe>

<div><style>body{display:none}</style>styled</div>

<p onclick="window.__bad=1" style="position:fixed" id="save" class="bubble">para</p>

<p><a href="javascript:window.__bad=1">link</a></p>

<form action="https://example.com"><input name="q"></form>

<p>unclosed <b>bold

<img src="https://example.com/t.png" alt="web">

<math><mi//xlink:href="data:x,<script>window.__bad=1</script>">

Inline <script>window.__bad=1</script> and <a href="javascript:window.__bad=1">ilink</a> and <img src=x onerror=window.__bad=1> end.

Text.
"""
    open(f"{ROOT}/notes/shown.md","w").write(SHOWN); open(f"{ROOT}/notes/hostile.md","w").write(BAD); open(f"{ROOT}/notes/sub/new.md","w").write("# New\n\nFirst.\n\nLast.\n")
    q=b.new_page(viewport={"width":1300,"height":800}); qerrs=[]; reqs=[]
    q.on("pageerror",lambda e:qerrs.append(str(e))); q.on("console",lambda m:m.type=="error" and qerrs.append(m.text)); q.on("dialog",lambda d:d.accept())
    q.on("request",lambda r:reqs.append(r.url))
    q.goto(url); q.select_option("#repo","notes"); expect(q.locator("#files li",has_text="shown.md")).to_be_visible()
    def openf(name):
        if name.startswith("sub/") and q.locator("#files li[data-path='sub/new.md']").count()==0: q.locator("#files li.folder",has_text="sub").click()
        q.locator(f"#files li[data-path='{name}']").click(); expect(q.locator("#path")).to_have_text(name)
    def saved(name):
        q.keyboard.press("Control+s"); expect(q.locator("#status")).to_contain_text("Saved"); return open(f"{ROOT}/notes/{name}").read()
    openf("shown.md"); E=q.locator("#editor")
    expect(E.locator("img.md-img")).to_have_count(1)
    check("html shown: details, centred picture with its width, table", E.locator("details summary").inner_text()=="More" and E.locator("p[align=center] .md-img-wrap").evaluate("(e)=>e.style.width")=="40px" and E.locator("td[colspan='2']").inner_text()=="cell" and E.locator(".md-html").count()==0, E.inner_html())
    check("details closed, opens with a click", not E.locator("details p").is_visible()); E.locator("summary").click(); expect(E.locator("details p")).to_be_visible()
    check("inline html shown: sub, kbd, br, span without its attributes", E.locator("sub").inner_text()=="2" and E.locator("kbd").inner_text()=="Ctrl" and E.locator(".md-tag-br").count()==1 and E.locator("span.md-tag").inner_text()=="span" and E.locator("[onclick],[style*=fixed]").count()==0, E.inner_html())
    E.locator("kbd").click(); q.keyboard.press("End"); E.locator("p",has_text="Text.").last.click(); q.keyboard.press("End"); q.keyboard.type(" More.")
    h=saved("shown.md"); check("shown html saved byte for byte", h==SHOWN.replace("Text.\n","Text. More.\n"), h)
    E.locator("kbd").dblclick(); q.keyboard.type("Alt"); h=saved("shown.md")
    check("text between inline tags can be edited, tags stay", "H<sub>2</sub>O and <kbd>Alt</kbd> and one<br>two <span onclick=" in h, h)
    openf("hostile.md"); q.wait_for_timeout(400)
    check("hostile html: nothing runs", q.evaluate("()=>window.__bad===undefined"))
    check("hostile html: no script, frame, form, svg, style, link target or event attribute in the page",
          E.locator("script,iframe,form,input,svg,math,style,[onclick],[onload],[onerror],#save,.bubble,.md-html-view [style*=fixed],[href^='javascript']").count()==0 and E.locator(".md-html-view a[href], a.md-tag[href]").count()==0, E.inner_html())
    raws=E.locator(".md-html, .md-html-inline").all_inner_texts(); check("hostile html: other tags and unclosed html show as raw text", all(any(t in r for r in raws) for t in ["<script>","<svg","<iframe","<style>","<form","unclosed","<math"]), raws)
    check("hostile html: a harmless paragraph shows, a web image shows its alt text", E.locator(".md-html-view p",has_text="para").count()==1 and "web" in E.locator(".md-image").all_inner_texts(), E.locator(".md-image").all_inner_texts())
    check("html loads nothing from outside", all(r.startswith("http://127.0.0.1") for r in reqs), [r for r in reqs if not r.startswith("http://127.0.0.1")])
    E.locator("p",has_text="Text.").last.click(); q.keyboard.press("End"); q.keyboard.type("!"); h=saved("hostile.md"); check("hostile html saved byte for byte", h==BAD.replace("Text.\n","Text.!\n"), h)
    # right click
    openf("sub/new.md"); E.locator("p",has_text="First.").click(button="right"); expect(q.locator("#bubble")).to_be_visible()
    check("right click opens the toolbar without a selection", q.evaluate("()=>getSelection().isCollapsed") and q.locator("#b-image").is_visible() and q.locator("#b-table").is_visible())
    q.keyboard.press("Escape"); expect(q.locator("#bubble")).to_be_hidden()
    E.locator("p",has_text="First.").click(button="right"); q.locator("#path").click(); expect(q.locator("#bubble")).to_be_hidden(); check("Escape and a click elsewhere close it", True)
    sel_para(q,"First."); E.locator("p",has_text="First.").click(button="right",position={"x":15,"y":10}); check("right click on a selection keeps it", q.evaluate("()=>getSelection().toString()")=="First.")
    q.keyboard.press("Escape")
    # image button
    E.locator("p",has_text="First.").click(); q.keyboard.press("End"); E.locator("p",has_text="First.").click(button="right",position={"x":300,"y":10}); q.click("#b-image")
    expect(q.locator("#img-list li")).to_have_text(["sub/","pic one.png"]); check("image list: folders first, then images", True)
    q.fill("#img-path","PIC"); expect(q.locator("#img-list li")).to_have_text(["pic one.png","sub/pic.gif"]); check("image list: finds images in other folders by name", True)
    q.fill("#img-path",""); q.keyboard.press("ArrowDown"); q.keyboard.press("Tab"); expect(q.locator("#img-list li")).to_have_text(["sub/pic.gif"]); check("Tab opens the folder", q.locator("#img-path").input_value()=="sub/")
    q.keyboard.press("ArrowDown"); q.keyboard.press("Enter"); expect(q.locator("#bubble")).to_be_hidden()
    h=saved("sub/new.md"); check("image inserted at the cursor, path from the open file", h=="# New\n\nFirst.![pic](pic.gif)\n\nLast.\n", h)
    E.locator("p",has_text="Last.").click(); q.keyboard.press("End"); E.locator("p",has_text="Last.").click(button="right",position={"x":300,"y":10}); q.click("#b-image"); expect(q.locator("#img-list li")).to_have_count(2)
    q.fill("#img-alt","My picture"); q.locator("#img-list li",has_text="pic one").click(); expect(E.locator("img.md-img[alt='My picture']")).to_have_count(1)
    h=saved("sub/new.md"); check("image in a parent folder with a space: encoded, described and shown", "Last.![My picture](../pic%20one.png)" in h, h)
    q.keyboard.press("End"); sel_para(q,"Last."); q.click("#b-image"); q.fill("#img-path","later/shot.png"); q.keyboard.press("Enter")
    h=saved("sub/new.md"); check("image not there yet: path as typed, selection kept", "![shot](later/shot.png)" in h and "Last." in h, h)
    # table button
    open(f"{ROOT}/notes/sub/new.md","w").write("# New\n\n- item\n\nLast.\n"); openf("shown.md"); openf("sub/new.md")
    E.locator("li").click(button="right"); q.click("#b-table"); expect(E.locator("table")).to_have_count(1)
    T="| x | x | x |\n| --- | --- | --- |\n| x | x | x |\n| x | x | x |"
    q.keyboard.type("Name"); h=saved("sub/new.md"); check("table 3 x 3 filled with x, below the list, first cell ready to type over", h=="# New\n\n- item\n\n"+T.replace("x","Name",1)+"\n\nLast.\n", h)
    E.locator("p",has_text="Last.").click(); q.keyboard.press("End"); q.keyboard.press("Enter"); E.locator("p").last.click(button="right"); q.click("#b-table"); h=saved("sub/new.md")
    check("table takes the place of an empty line", h.endswith("Last.\n\n"+T+"\n"), h)
    q.keyboard.press("Control+z"); expect(E.locator("table")).to_have_count(1); check("table: one undo removes it", True)
    check("safe html, right click, image and table: no console/page errors (intended: 415 for src=x, 404 for the missing image)", len(qerrs)==2 and "415" in qerrs[0] and "404" in qerrs[1], qerrs)
    b.close()
finally:
  srv.terminate()
print("\nFAILED:" if fails else "\nALL PASSED", fails)
