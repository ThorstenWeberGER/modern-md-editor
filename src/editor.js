// Editor bundle entry. Build: npm run build  (writes static/editor.js)
import { Editor, Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableHeader from '@tiptap/extension-table-header'
import TableCell from '@tiptap/extension-table-cell'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Markdown } from 'tiptap-markdown'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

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

function create(el, opts) {
  opts = opts || {}
  const editor = new Editor({
    element: el,
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Table, TableRow, TableHeader, TableCell,
      TaskList, TaskItem.configure({ nested: true }),
      Markdown.configure({ html: false, bulletListMarker: '-', tightLists: true, linkify: false }),
      Anchors(opts),
      Slash(opts),
    ],
    content: '',
    onUpdate: () => opts.onChange && opts.onChange(),
    onSelectionUpdate: () => opts.onSelection && opts.onSelection(),
    onFocus: () => opts.onSelection && opts.onSelection(),
    onBlur: () => opts.onBlur && opts.onBlur(),
  })
  const md = () => editor.storage.markdown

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
    table: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    hr: (c) => c.setHorizontalRule(),
  }

  return {
    // Loading a file must not be undoable: undo would empty the editor.
    setMarkdown(text) { editor.chain().setMeta('addToHistory', false).setContent(text, false).run() },
    getMarkdown() { return md().getMarkdown() },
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
      const node = el.nodeType === 1 ? el : el.parentElement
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
