set -e
rm -rf /tmp/mdtest/remotes /tmp/mdtest/work /tmp/mdtest/gamma-seed /tmp/mdtest/picked /tmp/mdtest/empty; mkdir -p /tmp/mdtest/remotes /tmp/mdtest/work
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
cd /tmp/mdtest
for r in alpha beta; do git init -q --bare remotes/$r.git; git clone -q remotes/$r.git work/$r 2>/dev/null; done
cd work/alpha && git checkout -q -b main 2>/dev/null
printf -- '---\ntitle: Hello\ntags: [a]\n---\n# Alpha readme\n\nSome *text* here.\n\n- one\n- two\n' > README.md
mkdir docs && printf '# Guide\r\n\r\nWindows line endings.\r\n\r\nSecond paragraph.\r\n' > docs/guide.md
printf '# Html page\n\n<!-- keep me -->\n\n<div align="center">hi</div>\n\nPress <kbd>Ctrl</kbd> **now**, see [guide](docs/guide.md).\n\n![logo](img/logo.png)\n\n| A | B |\n|---|---|\n| **Look** | x |\n\n- **Rule `x` here.** Text\n\n**Download:**\n[Win](w.exe)\n' > docs/html.md
git add README.md docs && git commit -qm init && git push -q -u origin main 2>/dev/null; echo untracked > untracked.md; echo "not markdown" > notes.txt
cd ../beta && git checkout -q -b main 2>/dev/null; printf '# Beta\n\nHello beta.\n' > beta.md; git add . && git commit -qm init && git push -q -u origin main 2>/dev/null
# local folder without Git: notes/ (and a folder without markdown, which is not listed)
mkdir -p /tmp/mdtest/work/notes/sub /tmp/mdtest/work/notes/.hidden /tmp/mdtest/work/notes/node_modules /tmp/mdtest/work/pics
printf '# Plan\r\n\r\nLocal text.\r\n' > /tmp/mdtest/work/notes/plan.md
printf '# Idea\n\nSub folder.\n' > /tmp/mdtest/work/notes/sub/idea.md
echo hidden > /tmp/mdtest/work/notes/.hidden/x.md; echo dep > /tmp/mdtest/work/notes/node_modules/y.md
echo "not markdown" > /tmp/mdtest/work/notes/todo.txt; echo img > /tmp/mdtest/work/pics/a.png
ln -s ../alpha/README.md /tmp/mdtest/work/notes/link.md
echo repos ready
# clone fixture: remotes/o/gamma.git (owner "o"), reachable as https://github.com/o/gamma via insteadOf
mkdir -p /tmp/mdtest/remotes/o && git init -q --bare /tmp/mdtest/remotes/o/gamma.git && git --git-dir=/tmp/mdtest/remotes/o/gamma.git symbolic-ref HEAD refs/heads/main
git clone -q /tmp/mdtest/remotes/o/gamma.git /tmp/mdtest/gamma-seed 2>/dev/null; cd /tmp/mdtest/gamma-seed && git checkout -q -b main 2>/dev/null; printf '# Gamma\n\nHello gamma.\n' > gamma.md; git add . && git commit -qm init && git push -q -u origin main 2>/dev/null
# branches on alpha: local "feature/local", remote-only "feature/remote"
cd /tmp/mdtest/work/alpha && git branch feature/local && git checkout -q -b feature/remote && printf -- '---\ntitle: Hello\ntags: [a]\n---\n# Alpha readme\n\nRemote branch text.\n' > README.md && git commit -qam "remote branch" && git push -q origin feature/remote 2>/dev/null && git checkout -q main && git branch -q -D feature/remote
echo fixtures ready

# fake claude CLI for tests: saves the prompt, prints a fixed answer
mkdir -p /tmp/mdtest/bin
cat > /tmp/mdtest/bin/claude <<'EOS'
#!/bin/sh
echo "$@" > /tmp/mdtest/last_args.txt
cat > /tmp/mdtest/last_prompt.txt
# answer like the real thing: options while discussing, a <replace> block when the latest message asks to apply
last=$(awk '/<message from="author">/{buf="";cap=1;next} /<\/message>/{if(cap)last=buf;cap=0;next} cap{buf=buf $0 "\n"} END{printf "%s", last}' /tmp/mdtest/last_prompt.txt)
case "$last" in
  *apply*|*"use B"*) printf 'I used option B.\n<replace>\n**Rewritten** by fake claude\n</replace>\n'
    # with personal rules the real CLI may add a closing line after the block
    case "$*" in *--append-system-prompt-file*) printf 'Should I also shorten the next one?\n' ;; esac ;;
  *) printf 'Two options:\nA. **Short** version\nB. A `formal` version\nWhich one should I use?' ;;
esac
EOS
chmod +x /tmp/mdtest/bin/claude
# personal Claude instructions for the personal-rules tests (CLAUDE_CONFIG_DIR points here)
rm -rf /tmp/mdtest/config; mkdir -p /tmp/mdtest/cfg
printf 'End every reply with a question.\n' > /tmp/mdtest/cfg/CLAUDE.md
echo fake claude ready
