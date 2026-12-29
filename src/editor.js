// Editor bundle entry. Build: npm run build  (writes static/editor.js)
import { Editor, Extension, Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableHeader from '@tiptap/extension-table-header'
import TableCell from '@tiptap/extension-table-cell'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Markdown } from 'tiptap-markdown'
import { MarkdownSerializerState } from '@tiptap/pm/markdown'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Diagrams, quietLoad } from './diagrams.js'

const anchorKey = new PluginKey('threadAnchors')
const slashKey = new PluginKey('slashMenu')

// Thread anchors: one highlighted range per Claude thread, carried along through every edit.
// A range spanning several blocks is stored in pieces; its extent is min(from)..max(to) of its pieces.
function anchorDeco(id, from, to, on) {
  return Decoration.inline(from, to, { class: 'ask-target' + (on ? ' on' : ''), 'data-thread': id },
    { thread: id, inclusiveStart: false, inclusiveEnd: false })
}
function anchorPieces(state, id) {
  return anchorKey.getState(state).set.find(undefined, undefined, (spec) => spec.thread === id)
}
const Anchors = (cb) => Extension.create({
  name: 'threadAnchors',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: anchorKey,
      state: {
        init: () => ({ set: DecorationSet.empty, active: null }),
        apply(tr, v) {
          let set = v.set.map(tr.mapping, tr.doc)
          let active = v.active
          const m = tr.getMeta(anchorKey)
          if (m) {
            const drop = (id) => { set = set.remove(set.find(undefined, undefined, (s) => s.thread === id)) }
            if (m.remove !== undefined) drop(m.remove)
            if (m.clear) set = DecorationSet.empty
            if (m.add) { drop(m.add.id); set = set.add(tr.doc, [anchorDeco(m.add.id, m.add.from, m.add.to, m.add.id === active)]) }
            if (m.active !== undefined) {
              active = m.active
              const all = set.find()
              set = DecorationSet.create(tr.doc, all.map((d) => anchorDeco(d.spec.thread, d.from, d.to, d.spec.thread === active)))
            }
          }
          return { set, active }
        },
      },
      props: {
        decorations(state) { return anchorKey.getState(state).set },
        handleClick(view, pos) {
          const hit = anchorKey.getState(view.state).set.find(pos, pos)
          if (hit.length && cb.onAnchorClick) cb.onAnchorClick(hit[0].spec.thread)
          return false
        },
      },
    })]
  },
})

// "/" typed alone in a paragraph opens the block menu.
function slashInfo(state) {
  const { $from, empty } = state.selection
  if (!empty || $from.parent.type.name !== 'paragraph') return null
  const m = /^\/([A-Za-z0-9 ]*)$/.exec($from.parent.textContent)
  return m ? { query: m[1], from: $from.start(), to: $from.end() } : null
}
function Slash(cb) {
  return Extension.create({
    name: 'slashMenu',
    addProseMirrorPlugins() {
      return [new Plugin({
        key: slashKey,
        view: () => ({
          update: (view) => {
            const s = slashInfo(view.state)
            cb.onSlash && cb.onSlash(s ? { ...s, rect: view.coordsAtPos(s.to) } : null)
          },
        }),
        props: {
          handleKeyDown(view, e) {
            const s = slashInfo(view.state)
            return s && cb.onSlashKey ? !!cb.onSlashKey(e, s) : false
          },
        },
      })]
    },
  })
}

// Raw HTML (blocks, tags inside a line, comments) is kept byte for byte. markdown-it hands it over as
// html_block / html_inline tokens; we turn each into an empty placeholder element carrying the raw text,
// so the HTML itself never reaches the DOM; safeHtml() below decides what may be shown.
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const isTask = (t) => /^task-list-item\b/.test(t.attrGet('class') || '')
const dropClass = (t) => { if (t.attrs) t.attrs = t.attrs.filter(([k]) => k !== 'class') }
function markTasks(tokens) {
  tokens.forEach((list, i) => {
    if (list.type !== 'bullet_list_open' && list.type !== 'ordered_list_open') return
    const items = []
    for (let j = i + 1; tokens[j].level > list.level; j++) if (tokens[j].type === 'list_item_open' && tokens[j].level === list.level + 1) items.push(j)
    const real = list.type === 'bullet_list_open' && items.every((j) => isTask(tokens[j]))
    for (const j of items.filter((j) => isTask(tokens[j]))) {
      const box = tokens[j + 2].children[0]
      if (real) { box.meta = { task: true }; continue }
      box.content = / checked=/.test(box.content) ? '[x]' : '[ ]'
      dropClass(tokens[j])
    }
    if (!real) dropClass(list)
  })
}
function rawHtmlSetup(md) {
  // A line break inside a paragraph is a space. tiptap-markdown deletes a "\n" that follows an inline element
  // ("**Download:**\n[Windows]" became "**Download:**[Windows]"), so emit the space ourselves.
  md.renderer.rules.softbreak = () => ' '
  md.renderer.rules.html_block = (tokens, i) => `<div data-md-html="${escAttr(tokens[i].content.replace(/\n+$/, ''))}"></div>`
  // The task list plugin puts its own <input> in front of "- [ ] item", also as html_inline. That one is not the
  // author's HTML: mark it and let it through, tiptap-markdown turns it into the checkbox of a task item.
  // Only lists where every item has a checkbox and a "-" become task lists. In numbered or mixed lists, which the
  // editor has no node for, the "[ ]" stays as written.
  if (!md.mdeTaskMark) { // setup runs on every parse, the rule is needed once
    md.mdeTaskMark = true
    md.core.ruler.push('mde-task-mark', (state) => markTasks(state.tokens))
  }
  md.renderer.rules.html_inline = (tokens, i) => tokens[i].meta && tokens[i].meta.task ? tokens[i].content : `<span data-md-html-inline="${escAttr(tokens[i].content)}"></span>`
}
// Shows raw HTML safely. The text is parsed into an inert document (no scripts, nothing loads), then new elements are
// built from it: only the tags and attributes listed here, never innerHTML. No link target, class, id, style or event
// attribute is taken over. Any other tag, or a tag without its partner: null, and the caller shows the raw text.
const HTML_TAGS = new Set(('a abbr b blockquote br center cite code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img ins kbd li ' +
  'mark ol p pre q s samp small span strong sub summary sup table tbody td tfoot th thead tr u ul var').split(' '))
const HTML_INLINE = new Set('a abbr b cite code del em i ins kbd mark q s samp small span strong sub sup u var'.split(' '))
const HTML_ATTRS = {
  align: [/^(left|right|center|justify)$/i, /^(div|p|h[1-6]|table|tr|td|th)$/],
  colspan: [/^\d{1,2}$/, /^t[dh]$/],
  rowspan: [/^\d{1,2}$/, /^t[dh]$/],
  start: [/^\d{1,6}$/, /^ol$/],
  open: [/^/, /^details$/],
  title: [/^/, /^abbr$/],
}
function htmlComplete(raw) {
  const open = []
  let ok = true
  const rest = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<(\/?)([a-z][a-z0-9]*)((?:\s(?:"[^"]*"|'[^']*'|[^'">])*)?\/?)>/gi, (_, close, name) => {
    name = name.toLowerCase()
    if (!HTML_TAGS.has(name)) ok = false
    else if (/^(br|hr|img)$/.test(name)) return ''
    else if (!close) open.push(name)
    else if (open.pop() !== name) ok = false
    return ''
  })
  return ok && !open.length && !/<[a-z/!?]/i.test(rest)
}
function copyHtml(from, to, imageUrl, depth) {
  if (depth > 40) return false
  for (const n of from.childNodes) {
    if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.data)); continue }
    if (n.nodeType !== 1) continue // comments
    const name = n.localName
    if (n.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !HTML_TAGS.has(name)) return false
    if (name === 'img') {
      to.appendChild(imageDom({ src: n.getAttribute('src'), alt: n.getAttribute('alt'), title: n.getAttribute('title') }, imageUrl,
        { width: n.getAttribute('width'), height: n.getAttribute('height') }))
      continue
    }
    const el = document.createElement(name === 'center' ? 'div' : name)
    if (name === 'center') el.setAttribute('align', 'center')
    for (const [key, [value, tags]] of Object.entries(HTML_ATTRS)) {
      const v = n.getAttribute(key)
      if (v !== null && tags.test(name) && value.test(v)) el.setAttribute(key, v)
    }
    if (name === 'a' && n.getAttribute('href')) el.title = n.getAttribute('href') // shown, never opened
    if (!copyHtml(n, el, imageUrl, depth + 1)) return false
    to.appendChild(el)
  }
  return true
}
function safeHtml(raw, imageUrl) {
  if (!htmlComplete(raw)) return null
  const out = document.createDocumentFragment()
  if (!copyHtml(new DOMParser().parseFromString(raw, 'text/html').body, out, imageUrl, 0)) return null
  return out.textContent.trim() || out.querySelector('hr, .md-img-wrap, .md-image') ? out : null // a lone comment stays visible as raw text
}
const RAW_TITLE = 'HTML, kept as written. Edit it in Markdown mode.'
const makeHtmlBlock = (imageUrl) => Node.create({
  name: 'htmlBlock',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() { return { html: { default: '', parseHTML: (el) => el.getAttribute('data-md-html') || '', renderHTML: () => ({}) } } },
  parseHTML() { return [{ tag: 'div[data-md-html]' }] },
  renderHTML({ node }) { return ['div', { class: 'md-html', 'data-md-html': node.attrs.html, contenteditable: 'false', title: RAW_TITLE }, node.attrs.html] },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div')
      const shown = safeHtml(node.attrs.html, imageUrl)
      dom.className = shown ? 'md-html-view' : 'md-html'
      dom.contentEditable = 'false'
      dom.title = RAW_TITLE
      dom.append(shown || node.attrs.html)
      return { dom, ignoreMutation: () => true, stopEvent: (e) => !!(e.target.closest && e.target.closest('summary')) } // a click on it opens <details>
    }
  },
  addStorage() {
    return {
      markdown: {
        serialize(state, node) { state.text(node.attrs.html, false); state.closeBlock(node) },
        parse: { setup: rawHtmlSetup },
      },
    }
  },
})
// Tags inside a line are one node each ("<kbd>", "</kbd>"). A pair is shown by styling the text between the two and
// hiding both; the text stays editable. When one of the two is deleted, the other shows as raw text again.
function inlineHtmlDeco(doc) {
  const out = []
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true
    const open = []
    block.forEach((n, off) => {
      if (n.type.name !== 'htmlInline') return
      const m = /^<(\/?)([a-z][a-z0-9]*)(\s[\s\S]*)?>$/i.exec(n.attrs.html)
      if (!m) return
      const from = pos + 1 + off, to = from + n.nodeSize, name = m[2].toLowerCase()
      if (name === 'br') { out.push(Decoration.node(from, to, { class: 'md-tag-br' })); return }
      if (!HTML_INLINE.has(name)) return
      if (!m[1]) { open.push({ name, from, to, html: n.attrs.html }); return }
      const o = open.length && open[open.length - 1].name === name ? open.pop() : null
      if (!o || o.to === from) return
      const attrs = { nodeName: name, class: 'md-tag' }
      const href = name === 'a' && /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(o.html)
      if (href) attrs.title = href[1] || href[2] || ''
      out.push(Decoration.node(o.from, o.to, { class: 'md-tag-off' }), Decoration.inline(o.to, from, attrs), Decoration.node(from, to, { class: 'md-tag-off' }))
    })
    return false
  })
  return DecorationSet.create(doc, out)
}
const makeHtmlInline = (imageUrl) => Node.create({
  name: 'htmlInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() { return { html: { default: '', parseHTML: (el) => el.getAttribute('data-md-html-inline') || '', renderHTML: () => ({}) } } },
  parseHTML() { return [{ tag: 'span[data-md-html-inline]' }] },
  renderHTML({ node }) { return ['span', { class: 'md-html-inline', 'data-md-html-inline': node.attrs.html, contenteditable: 'false', title: 'HTML, kept as written' }, node.attrs.html] },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span')
      const img = /^<img\s/i.test(node.attrs.html) && safeHtml(node.attrs.html, imageUrl)
      if (!img) dom.className = 'md-html-inline'
      dom.contentEditable = 'false'
      dom.title = 'HTML, kept as written'
      dom.append(img || node.attrs.html)
      return { dom, ignoreMutation: () => true }
    }
  },
  addProseMirrorPlugins() {
    const key = new PluginKey('inlineHtml')
    return [new Plugin({
      key,
      state: { init: (_, state) => inlineHtmlDeco(state.doc), apply: (tr, v) => (tr.docChanged ? inlineHtmlDeco(tr.doc) : v) },
      props: { decorations(state) { return key.getState(state) } },
    })]
  },
  addStorage() {
    return { markdown: { serialize(state, node) { state.text(node.attrs.html, false) }, parse: {} } }
  },
})
// Images keep their markdown src. A host may show them (opts.imageUrl turns a src into a loadable URL, a Promise of one,
// or null);
// otherwise, and when the file does not load, the alt text shows. Copy and paste carry the original src.
// size: width and height of an <img> in HTML, in pixels or percent.
function imageDom(attrs, imageUrl, size) {
  const altBox = () => {
    const s = document.createElement('span')
    s.className = 'md-image'
    s.title = attrs.src || ''
    s.textContent = attrs.alt || attrs.src || 'image'
    return s
  }
  let url = null
  try { url = imageUrl && attrs.src ? imageUrl(attrs.src) : null } catch (e) { url = null }
  if (!url) return altBox()
  const dom = document.createElement('span')
  dom.className = 'md-img-wrap'
  const show = (u) => {
    if (!u) return dom.replaceChildren(altBox())
    const img = document.createElement('img')
    img.className = 'md-img'
    img.alt = attrs.alt || ''
    img.title = attrs.title || attrs.alt || attrs.src
    img.draggable = false
    const len = (v) => (/^\d{1,4}(px|%)?$/.test(v || '') ? (/\d$/.test(v) ? v + 'px' : v) : '')
    const width = size && len(size.width), height = size && len(size.height)
    if (width) { dom.style.width = width; img.style.width = '100%' } else if (height && !/%/.test(height)) img.style.height = height
    img.addEventListener('error', () => { dom.style.width = ''; dom.replaceChildren(altBox()) })
    img.src = u
    dom.replaceChildren(img)
  }
  // A host may answer later (a Promise, e.g. a data: URL from Python): the alt text shows until then.
  if (typeof url.then === 'function') {
    dom.appendChild(altBox())
    url.then(show, () => show(null))
  } else show(url)
  return dom
}
function makeImage(imageUrl) {
  return Node.create({
    name: 'image',
    group: 'inline',
    inline: true,
    atom: true,
    draggable: true,
    addAttributes() {
      return {
        src: { default: null, parseHTML: (el) => el.getAttribute('data-md-src') || el.getAttribute('src') },
        alt: { default: null, parseHTML: (el) => el.getAttribute('data-md-alt') || el.getAttribute('alt') },
        title: { default: null },
      }
    },
    parseHTML() { return [{ tag: 'span[data-md-src]' }, { tag: 'img[src]' }] },
    renderHTML({ node }) {
      return ['span', { class: 'md-image', 'data-md-src': node.attrs.src || '', 'data-md-alt': node.attrs.alt || '', title: node.attrs.src || '' }, node.attrs.alt || node.attrs.src || 'image']
    },
    addNodeView() { return ({ node }) => ({ dom: imageDom(node.attrs, imageUrl), ignoreMutation: () => true }) },
  })
}

// Task lists keep their spacing like the other lists do (tiptap-markdown's tightLists covers only those two).
const TightTaskList = TaskList.extend({
  addAttributes() {
    return { tight: { default: true, parseHTML: (el) => el.getAttribute('data-tight') === 'true' || !el.querySelector('p'), renderHTML: (a) => (a.tight ? { 'data-tight': 'true' } : {}) } }
  },
})

function create(el, opts) {
  opts = opts || {}
  const editor = new Editor({
    element: el,
    extensions: [
      StarterKit,
      // The Link extension's own check rejects relative links with a folder ("docs/x.md": its "\-" in a template
      // string turns into a range without "/"). Allow every link except script-like schemes.
      Link.configure({ openOnClick: false, isAllowedUri: (url) => !/^(?:javascript|vbscript|data):/i.test((url || '').replace(/[\u0000-\u0020\u00a0\u1680\u180e\u2000-\u2029\u205f\u3000]/g, '')) }),
      Table, TableRow, TableHeader, TableCell,
      TightTaskList, TaskItem.configure({ nested: true }),
      makeHtmlBlock(opts.imageUrl), makeHtmlInline(opts.imageUrl), makeImage(opts.imageUrl),
      // html: true lets markdown-it recognise HTML; our two HTML nodes keep it as raw text.
      Markdown.configure({ html: true, bulletListMarker: '-', tightLists: true, linkify: false }),
      Diagrams,
      Anchors(opts),
      Slash(opts),
    ],
    content: '',
    onUpdate: () => opts.onChange && opts.onChange(),
    onSelectionUpdate: () => opts.onSelection && opts.onSelection(),
    onFocus: () => opts.onSelection && opts.onSelection(),
    onBlur: () => opts.onBlur && opts.onBlur(),
  })
  // tiptap-markdown 0.8 patches bold/italic delimiters by counting characters in the output. prosemirror-markdown
  // 1.14 buffers those delimiters and places them correctly itself, so the patch cuts "**" away (bold at the start
  // of a table cell, bold around `code`). Serialize with the plain prosemirror-markdown state instead.
  const ser = editor.storage.markdown.serializer
  ser.serialize = (content) => {
    const state = new MarkdownSerializerState(ser.nodes, ser.marks, { hardBreakNodeName: 'hardBreak' })
    state.renderContent(content)
    return state.out
  }
  const md = () => editor.storage.markdown

  // Keep the file as written. On load we cut the source into its top-level blocks (markdown-it line maps) and pair
  // block i with top-level node i. On save, a node whose markdown is unchanged gets its original source text back,
  // with the original blank lines around it; only new or edited blocks are written by the serializer.
  let orig = null
  const serNode = (node) => ser.serialize(editor.schema.topNodeType.create(null, [node])).replace(/\n+$/, "")
  function sourceBlocks(text) {
    let tokens
    try { tokens = md().parser.md.parse(text, {}) } catch (e) { return null }
    const starts = [0]
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1)
    const lineEnd = (b) => (b + 1 < starts.length ? starts[b + 1] - 1 : text.length)
    const blocks = []
    for (const t of tokens) {
      if (t.level !== 0 || t.nesting === -1 || !t.map) continue
      const from = starts[t.map[0]]
      let to = lineEnd(t.map[1] - 1)
      while (to > from && /\s/.test(text[to - 1])) to--
      if (blocks.length && from < blocks[blocks.length - 1].to) return null
      blocks.push({ from, to, src: text.slice(from, to) })
    }
    return blocks
  }
  function remember(text) {
    orig = null
    const blocks = sourceBlocks(text)
    const doc = editor.state.doc
    if (!blocks || !blocks.length || blocks.length !== doc.childCount) return
    doc.forEach((node, _, i) => { blocks[i].ser = serNode(node) })
    blocks.forEach((b, i) => { b.gap = i + 1 < blocks.length ? text.slice(b.to, blocks[i + 1].from) : '' })
    orig = { blocks, lead: text.slice(0, blocks[0].from), tail: text.slice(blocks[blocks.length - 1].to) }
  }
  // Pair current nodes with original blocks: same prefix, same suffix, longest common subsequence in between.
  function pairs(a, b) {
    const n = a.length, m = b.length, out = new Array(m).fill(-1)
    let s = 0
    while (s < n && s < m && a[s] === b[s]) { out[s] = s; s++ }
    let e = 0
    while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) { out[m - 1 - e] = n - 1 - e; e++ }
    const A = a.slice(s, n - e), B = b.slice(s, m - e), N = A.length, M = B.length
    if (!N || !M || N * M > 4e6) return out
    const w = M + 1, dp = new Uint32Array((N + 1) * w)
    for (let i = N - 1; i >= 0; i--) for (let j = M - 1; j >= 0; j--) {
      dp[i * w + j] = A[i] === B[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1])
    }
    let i = 0, j = 0
    while (i < N && j < M) {
      if (A[i] === B[j]) { out[s + j] = s + i; i++; j++ }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++
      else j++
    }
    return out
  }
  function markdown() {
    if (!orig) return md().getMarkdown()
    const nodes = []
    editor.state.doc.forEach((node) => nodes.push(serNode(node)))
    const ob = orig.blocks
    const map = pairs(ob.map((b) => b.ser), nodes)
    const used = new Set()
    let out = orig.lead
    nodes.forEach((s, j) => {
      const k = map[j]
      if (j > 0) {
        const pk = map[j - 1]
        if (k >= 0 && pk === k - 1) { out += ob[pk].gap; used.add(pk) } else out += '\n\n'
      }
      out += k >= 0 ? ob[k].src : s
    })
    // Text between blocks that is not a block itself (link reference definitions) is kept even when its neighbours changed.
    ob.forEach((b, i) => { if (!used.has(i) && b.gap.trim()) out += '\n\n' + b.gap.trim() })
    return out + orig.tail
  }

  const COMMANDS = {
    bold: (c) => c.toggleBold(),
    italic: (c) => c.toggleItalic(),
    strike: (c) => c.toggleStrike(),
    code: (c) => c.toggleCode(),
    h1: (c) => c.toggleHeading({ level: 1 }),
    h2: (c) => c.toggleHeading({ level: 2 }),
    h3: (c) => c.toggleHeading({ level: 3 }),
    bullet: (c) => c.toggleBulletList(),
    ordered: (c) => c.toggleOrderedList(),
    task: (c) => c.toggleTaskList(),
    quote: (c) => c.toggleBlockquote(),
    codeblock: (c) => c.toggleCodeBlock(),
    diagram: (c) => c.insertContent({ type: 'codeBlock', attrs: { language: 'mermaid' }, content: [{ type: 'text', text: 'flowchart LR\n  A[Start] --> B{Choice}\n  B -->|yes| C[Do it]\n  B -->|no| D[Stop]' }] }),
    table: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    hr: (c) => c.setHorizontalRule(),
  }

  return {
    // Loading a file must not be undoable: undo would empty the editor.
    setMarkdown(text) { editor.chain().setMeta('addToHistory', false).setContent(text, false).command(({ tr }) => { quietLoad(tr); return true }).run(); remember(text) },
    getMarkdown() { return markdown() },
    // Current selection as markdown plus its positions and screen rectangle, or null if empty.
    getSelection() {
      const sel = editor.state.selection
      if (sel.empty) return null
      const doc = editor.schema.topNodeType.createAndFill(null, sel.content().content)
      const a = editor.view.coordsAtPos(sel.from), b = editor.view.coordsAtPos(sel.to)
      return {
        from: sel.from, to: sel.to,
        text: editor.state.doc.textBetween(sel.from, sel.to, '\n'),
        markdown: md().serializer.serialize(doc).trim(),
        rect: { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) },
      }
    },
    // ---- thread anchors
    addAnchor(id, from, to) { editor.view.dispatch(editor.state.tr.setMeta(anchorKey, { add: { id, from, to } }).setMeta('addToHistory', false)) },
    removeAnchor(id) { editor.view.dispatch(editor.state.tr.setMeta(anchorKey, { remove: id }).setMeta('addToHistory', false)) },
    clearAnchors() { editor.view.dispatch(editor.state.tr.setMeta(anchorKey, { clear: true, active: null }).setMeta('addToHistory', false)) },
    setActiveAnchor(id) { editor.view.dispatch(editor.state.tr.setMeta(anchorKey, { active: id }).setMeta('addToHistory', false)) },
    // Current range of a thread's passage as markdown, or null when the passage was deleted.
    getAnchor(id) {
      const p = anchorPieces(editor.state, id)
      if (!p.length) return null
      const from = Math.min(...p.map((d) => d.from)), to = Math.max(...p.map((d) => d.to))
      const doc = editor.schema.topNodeType.createAndFill(null, editor.state.doc.slice(from, to, true).content)
      return { from, to, markdown: md().serializer.serialize(doc).trim(), text: editor.state.doc.textBetween(from, to, '\n') }
    },
    // Replace a thread's passage, only if it is still what Claude saw. Keeps the anchor on the new text.
    replaceAnchor(id, markdown, expectMarkdown) {
      const a = this.getAnchor(id)
      if (!a || a.markdown !== expectMarkdown) return false
      const $from = editor.state.doc.resolve(a.from)
      if ($from.parent.type.spec.code && a.to <= $from.end()) {
        // Inside a code block (a diagram's text too) the answer is code. Its fences belong to the block that is there.
        const fenced = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n?\1$/.exec(markdown.trim())
        const whole = a.from === $from.start() && a.to === $from.end()
        if (fenced || !whole) {
          const code = fenced ? fenced[2] : markdown
          const tr = editor.state.tr
          if (code) tr.replaceWith(a.from, a.to, editor.schema.text(code)); else tr.delete(a.from, a.to)
          editor.view.dispatch(tr)
          if (code) this.addAnchor(id, a.from, a.from + code.length)
          return true
        }
        a.from = $from.before(); a.to = $from.after() // text instead of code: it takes the place of the block
      }
      const before = editor.state.doc.content.size
      // Plain text is inserted with the marks found at the cut; clear them so a bold passage does not make its replacement bold.
      const ok = editor.chain().command(({ tr }) => { tr.setStoredMarks([]); return true })
        .insertContentAt({ from: a.from, to: a.to }, markdown).run()
      if (!ok) return false
      const to = Math.min(a.to + editor.state.doc.content.size - before, editor.state.doc.content.size)
      if (to > a.from) this.addAnchor(id, a.from, to)
      return true
    },
    scrollToAnchor(id) {
      const a = this.getAnchor(id)
      if (!a) return
      const el = editor.view.domAtPos(a.from).node
      let node = el.nodeType === 1 ? el : el.parentElement
      node = (node && node.closest('.diagram')) || node // the text of a diagram may be hidden
      if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center', behavior: 'smooth' })
    },
    cmd(name) { const f = COMMANDS[name]; return f ? f(editor.chain().focus()).run() : false },
    // Run a block command after removing the "/query" text.
    slashRun(info, name) {
      const f = COMMANDS[name]
      if (!f) return false
      return f(editor.chain().focus().deleteRange({ from: info.from, to: info.to })).run()
    },
    setLink(url) {
      const c = editor.chain().focus()
      return (url ? c.extendMarkRange('link').setLink({ href: url }) : c.extendMarkRange('link').unsetLink()).run()
    },
    // Right click: put the cursor there, unless the click is inside the selection.
    cursorAt(x, y) {
      const hit = editor.view.posAtCoords({ left: x, top: y })
      if (!hit) return
      const { state } = editor, { from, to, empty } = state.selection
      if (empty || hit.pos < from || hit.pos > to) editor.view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(hit.pos))))
      editor.view.focus()
    },
    // Behind the selection, which stays. In a code block, which holds no images, in a new paragraph below it.
    insertImage(src, alt) {
      const { $to } = editor.state.selection
      const node = { type: 'image', attrs: { src, alt } }
      const inline = $to.parent.inlineContent && $to.parent.type.spec.code !== true
      return editor.chain().focus().insertContentAt(inline ? $to.pos : $to.after(1), inline ? node : { type: 'paragraph', content: [node] }).run()
    },
    // 3 x 3 with "x" in every cell, below the current top-level block (markdown has no tables inside tables or lists),
    // or in place of an empty line. The first cell is selected, ready to type over.
    insertTable() {
      const { schema, doc, selection, tr } = editor.state
      const { table, tableRow, tableHeader, tableCell, paragraph } = schema.nodes
      const row = (cell) => tableRow.create(null, [0, 1, 2].map(() => cell.create(null, paragraph.create(null, schema.text('x')))))
      const i = selection.$to.index(0), block = doc.child(Math.min(i, doc.childCount - 1))
      const end = selection.$to.depth ? selection.$to.after(1) : selection.to
      const start = block.type === paragraph && !block.content.size ? end - block.nodeSize : end
      tr.replaceWith(start, end, table.create(null, [row(tableHeader), row(tableCell), row(tableCell)]))
      tr.setSelection(TextSelection.create(tr.doc, start + 4, start + 5)).scrollIntoView()
      editor.view.dispatch(tr)
      editor.view.focus()
    },
    linkHref() { return editor.getAttributes('link').href || '' },
    active() {
      const names = ['bold', 'italic', 'strike', 'code', 'link', 'bulletList', 'orderedList', 'blockquote']
      const out = {}
      names.forEach((n) => { out[n] = editor.isActive(n) })
      out.h1 = editor.isActive('heading', { level: 1 })
      out.h2 = editor.isActive('heading', { level: 2 })
      return out
    },
    focus() { editor.commands.focus() },
    destroy() { editor.destroy() },
  }
}

window.MdEditor = { create }
