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
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":1300,"height":800}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: m.type=="error" and errs.append(m.text))
    pg.on("dialog",lambda d:d.accept())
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
    ys=pg.evaluate("()=>({save:document.getElementById('save').getBoundingClientRect().top,files:document.getElementById('files').getBoundingClientRect().top,repo:document.getElementById('repo').getBoundingClientRect().top,branch:document.getElementById('branch').getBoundingClientRect().top})")
    check("one section on top, files below", ys["repo"]<ys["branch"]<ys["save"]<ys["files"], ys)
    groups=pg.eval_on_selector_all("#branch optgroup","els=>els.map(e=>e.label+': '+[...e.querySelectorAll('option')].map(o=>o.value).join(','))")
    check("branch groups local + GitHub-only", groups==["Local branches: main,feature/local","On GitHub, not checked out: feature/remote"] or groups==["Local branches: feature/local,main","On GitHub, not checked out: feature/remote"], groups)
    # branch switching
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor h1")).to_have_text("Alpha readme")
    pg.select_option("#branch","feature/local"); expect(pg.locator("#status")).to_contain_text("Switched to feature/local")
    check("switch clears open file, branch shown", pg.locator("#path").inner_text()=="No file open" and pg.locator("#branch").input_value()=="feature/local" and "warn" not in (pg.locator("#branch").get_attribute("class") or ""))
    pg.select_option("#branch","feature/remote"); expect(pg.locator("#status")).to_contain_text("Switched to feature/remote")
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor")).to_contain_text("Remote branch text.")
    check("remote-only branch checked out, now local", "feature/remote" in pg.eval_on_selector_all("#branch optgroup:first-child option","o=>o.map(x=>x.value)") and pg.locator("#branch optgroup").count()==1)
    pg.select_option("#branch","main"); expect(pg.locator("#status")).to_contain_text("Switched to main")
    pg.click("#fetch"); expect(pg.locator("#status")).to_contain_text("Branch list updated")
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
    pg.select_option("#repo","alpha"); expect(pg.locator("#save")).to_have_text("Save and push"); expect(pg.locator("#files li",has_text="README.md")).to_be_visible()
    check("Git repo: Git controls back", pg.locator("#branch").is_visible() and pg.locator("#local-note").is_hidden() and pg.locator("#save").inner_text()=="Save and push")
    pg.locator("#files li",has_text="README.md").click(); expect(pg.locator("#editor h1")).to_have_text("Alpha readme")
    check("render: em, list, no front matter", pg.locator("#editor em").inner_text()=="text" and pg.locator("#editor li").count()==2 and "title: Hello" not in pg.locator("#editor").inner_text())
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
    # --- save from sidebar, new branch
    pg.fill("#newbranch","ui/edit"); pg.fill("#message","UI edit")
    pg.click("#save"); expect(pg.locator("#status")).to_contain_text("pushed to ui/edit")
    readme=git("alpha","show","ui/edit:README.md")
    check("commit has heading, table, front matter", "## New section" in readme and "| --- |" in readme and readme.startswith("---\ntitle: Hello\ntags: [a]\n---\n# Alpha readme"), readme)
    check("new branch appears in picker and is selected", pg.locator("#branch").input_value()=="ui/edit" and "warn" not in (pg.locator("#branch").get_attribute("class") or ""))
    # --- html file: opens formatted, HTML shown as raw text and saved byte for byte
    pg.locator("#files li",has_text="html.md").click(); expect(pg.locator("#editor h1")).to_have_text("Html page")
    check("html file -> formatted mode, html kept as raw boxes", pg.locator("#source").is_hidden() and pg.locator("#editor .md-html").count()==2 and "keep me" in pg.locator("#editor .md-html").first.inner_text() and pg.locator("#editor .md-html-inline").count()==2 and pg.locator("#editor .md-image").count()==1, pg.locator("#editor").inner_html())
    check("html is not rendered", pg.locator("#editor div[align]").count()==0 and pg.locator("#editor kbd").count()==0 and pg.locator("#editor img:not(.ProseMirror-separator)").count()==0)
    check("no restyle notice on open", pg.locator("#notice").is_hidden(), pg.locator("#notice").inner_text())
    orig=git("alpha","show","HEAD:docs/html.md")
    pg.locator("#editor p",has_text="Press").click(); pg.keyboard.press("End"); pg.keyboard.press("Enter"); pg.keyboard.type("Added line."); pg.keyboard.press("Control+s"); expect(pg.locator("#status")).to_contain_text("Committed")
    h=git("alpha","show","HEAD:docs/html.md"); check("html comment, div, inline tag, image and relative link intact", "<!-- keep me -->" in h and '<div align="center">hi</div>' in h and "Press <kbd>Ctrl</kbd> **now**" in h and "![logo](img/logo.png)" in h and "[guide](docs/guide.md)" in h and "Added line." in h, h)
    check("unchanged blocks kept byte for byte", h==orig.replace("(docs/guide.md).\n\n","(docs/guide.md).\n\nAdded line.\n\n"), h)
    # edited blocks are written by the serializer: bold must survive there
    pg.locator("#editor td",has_text="x").click(); pg.keyboard.press("End"); pg.keyboard.type("y")
    pg.locator("#editor li",has_text="Text").click(); pg.keyboard.press("End"); pg.keyboard.type("!")
    pg.locator("#editor p",has_text="Download").click(); pg.keyboard.press("Home"); pg.keyboard.type("Now ")
    pg.keyboard.press("Control+s"); expect(pg.locator("#status")).to_contain_text("Committed")
    h=git("alpha","show","HEAD:docs/html.md")
    check("bold kept in edited blocks: table cell start, around code, before a line break", "| **Look** | xy |" in h and "**Rule** `x` **here.** Text!" in h and "Download:** [Win](w.exe)" in h, h)
    # --- Claude threads in the right panel
    pg.locator("#files li",has_text="guide.md").click(); expect(pg.locator("#editor h1")).to_have_text("Guide")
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
    held[0].continue_(); expect(pg.locator(".thread.on .error")).to_contain_text("changed while Claude")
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
    pg.fill("#message","Guide edits"); pg.click("#save"); expect(pg.locator("#status")).to_contain_text("Committed")
    raw=subprocess.run(["git","-C",f"{ROOT}/alpha","show","HEAD:docs/guide.md"],capture_output=True).stdout
    check("CRLF kept in commit", raw.count(b"\r\n")==raw.count(b"\n") and b"Rewritten" in raw, raw)
    # --- repo switch + filter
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
    pg.locator("#files li").first.click(); expect(pg.locator("#editor")).not_to_be_empty()
    n=len(asks); pg.click("#ask-btn"); pg.keyboard.type("x"); pg.keyboard.press("Enter")
    expect(pg.locator(".thread.on .msg.from-claude:not(.thinking)")).to_have_count(1)
    check("personal off is sent", len(asks)>n and asks[-1].get("personal") is False, asks[-1:])
    pg.screenshot(path=os.path.join(os.environ.get("TMPDIR","/tmp"),"mde_skin.png"))
    other=[e for e in errs if "status of 400" not in e and "status of 409" not in e]
    check("no console/page errors (intended: one 400 for the refused clone URL, one 409 for the outside change)",
          not other and sum("status of 400" in e for e in errs)==1 and sum("status of 409" in e for e in errs)==1, errs)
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
    b.close()
finally:
  srv.terminate()
print("\nFAILED:" if fails else "\nALL PASSED", fails)
