// Code blocks with the language "mermaid" show as a diagram. The source stays a normal code block in the document, so
// saving, undo and Ask AI work as for any other text; it is visible only while the cursor is in it.
// The diagram is a picture (<img> with a data: URL). A picture runs no scripts, loads nothing and opens no links, so
// nothing written in a diagram can reach the page.
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

const key = new PluginKey('diagrams')
const isDiagram = (node) => node.type.name === 'codeBlock' && /^mermaid$/i.test(node.attrs.language || '')

// ---- the library, loaded on first use from next to editor.js, with the page's script nonce (VS Code needs it)
const SELF = document.currentScript
let library = null
function loadLibrary() {
  if (!library) {
    library = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = new URL('mermaid.js', SELF.src).href
      if (SELF.nonce) s.nonce = SELF.nonce
      s.onload = () => resolve(window.MdMermaid)
      s.onerror = () => { library = null; s.remove(); reject(new Error('The diagram library could not be loaded.')) }
      document.head.appendChild(s)
    })
  }
  return library
}

// ---- colours: the ones of the page, so a diagram fits every skin and every VS Code theme
const COLORS = {
  background: '--panel', primaryColor: '--tint', secondaryColor: '--mark', tertiaryColor: '--rail',
  primaryBorderColor: '--ink-soft', lineColor: '--ink-soft', primaryTextColor: '--ink', textColor: '--ink',
  plot1: '--clay', plot2: '--ink-soft', // bars and lines in charts
}
function pageTheme() {
  const probe = document.body.appendChild(document.createElement('span'))
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const paint = (name) => { probe.style.color = `var(${name})`; ctx.fillStyle = getComputedStyle(probe).color; ctx.fillRect(0, 0, 1, 1) }
  const vars = {}
  let back
  for (const [k, name] of Object.entries(COLORS)) {
    paint('--panel') // under half-transparent colours, which VS Code themes use
    paint(name)
    const rgb = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
    if (k === 'background') back = rgb
    vars[k] = '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
  }
  probe.remove()
  vars.plotColorArray = [vars.plot1, vars.plot2]
  delete vars.plot1
  delete vars.plot2
  vars.darkMode = back[0] * 0.3 + back[1] * 0.59 + back[2] * 0.11 < 128
  // A picture cannot use the page's own fonts, only installed ones.
  vars.fontFamily = '"Segoe UI", system-ui, sans-serif'
  return vars
}

async function draw(source, themeVariables) {
  const mermaid = await loadLibrary()
  // The same id for all: each one is a picture of its own, so ids cannot clash.
  // cssVariables: false writes plain colours, which every browser engine reads.
  const r = await mermaid.render('diagram', source, {
    config: { startOnLoad: false, theme: 'base', themeVariables, output: { cssVariables: false } },
  })
  return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg), width: Math.ceil(r.width), type: r.diagramType }
}

function button(label, title, run) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.title = title
  b.addEventListener('mousedown', (e) => e.preventDefault()) // keeps the cursor in the text
  b.addEventListener('click', run)
  return b
}
const div = (cls, ...children) => {
  const d = document.createElement('div')
  d.className = cls
  d.append(...children)
  return d
}

class DiagramView {
  constructor(node, view, getPos, views) {
    Object.assign(this, { node, view, getPos, views, theme: '', width: 0, run: 0, timer: null })
    this.contentDOM = document.createElement('code')
    this.contentDOM.className = 'language-mermaid'
    this.contentDOM.spellcheck = false
    const pre = document.createElement('pre')
    pre.append(this.contentDOM)
    this.img = document.createElement('img')
    this.img.draggable = false
    this.img.hidden = true
    this.note = div('diagram-note')
    this.note.hidden = true
    this.edit = button('Edit', 'Show the text of the diagram', () => this.open())
    this.done = button('Done', 'Show only the diagram (Escape)', () => close(this.view))
    this.size = button('Full size', 'Show the diagram in its full size, or fit it to the page', () => {
      this.size.textContent = this.dom.classList.toggle('full') ? 'Fit to page' : 'Full size'
    })
    this.edit.className = 'diagram-edit'
    this.done.className = 'diagram-done'
    this.picture = div('diagram-picture', this.img)
    this.shell = div('diagram-view', div('diagram-bar', this.size, this.edit, this.done), this.picture, this.note)
    this.shell.contentEditable = 'false'
    this.picture.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.offsetY > this.picture.clientHeight) return // not on the scroll bar
      e.preventDefault()
      this.open()
    })
    this.dom = div('diagram pending', pre, this.shell)
    // The button for the full size shows only when the page is too narrow for the diagram.
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(this.dom)
    views.add(this)
    this.render()
  }
  fit() { this.size.hidden = this.img.hidden || this.width <= this.picture.clientWidth }
  open() {
    const { state } = this.view
    this.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, this.getPos() + 1)))
    this.view.focus()
    this.dom.scrollIntoView({ block: 'nearest' })
  }
  async render() {
    const run = ++this.run
    const vars = pageTheme()
    this.theme = JSON.stringify(vars)
    let result = null, error = ''
    try { result = await draw(this.node.textContent, vars) } catch (e) { error = (e && e.message) || 'Unknown error' }
    if (run !== this.run) return // changed or removed meanwhile
    if (result) {
      this.width = result.width
      this.img.style.width = result.width + 'px'
      this.img.alt = `Diagram (${result.type})`
      this.img.src = result.url
      this.img.hidden = false
    }
    this.note.textContent = error && 'This diagram cannot be drawn. ' + error
    this.note.hidden = !error
    this.dom.classList.remove('pending')
    this.dom.classList.toggle('failed', !!error) // the text shows, and the last good picture stays, paler
    this.fit()
  }
  recolor() { if (JSON.stringify(pageTheme()) !== this.theme) this.render() }
  update(node) {
    if (node.type !== this.node.type || !isDiagram(node)) return false
    const changed = node.textContent !== this.node.textContent
    this.node = node
    if (changed) {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.render(), 250)
    }
    return true
  }
  ignoreMutation(m) { return m.type !== 'selection' && !this.contentDOM.contains(m.target) }
  stopEvent(e) { return this.shell.contains(e.target) && e.type !== 'contextmenu' }
  destroy() {
    this.run++
    clearTimeout(this.timer)
    this.resize.disconnect()
    this.views.delete(this)
  }
}

function plainCodeBlock(node) {
  const dom = document.createElement('pre')
  const contentDOM = dom.appendChild(document.createElement('code'))
  if (node.attrs.language) contentDOM.className = 'language-' + node.attrs.language
  return { dom, contentDOM, update: (next) => next.type === node.type && next.attrs.language === node.attrs.language && !isDiagram(next) }
}

function close(view) { view.dispatch(view.state.tr.setMeta(key, 'close')) }
const current = ({ selection: { $head } }) => (isDiagram($head.parent) ? $head : null)

// Loading a file puts the cursor at its start; that alone does not open a diagram there.
export const quietLoad = (tr) => tr.setMeta(key, 'close')

export const Diagrams = Extension.create({
  name: 'diagrams',
  priority: 1000, // Escape closes a diagram's text before anything else sees it
  addKeyboardShortcuts() {
    return {
      Escape: () => {
        const { view } = this.editor
        if (!current(view.state) || !key.getState(view.state)) return false
        close(view)
        return true
      },
    }
  },
  addProseMirrorPlugins() {
    const views = new Set()
    return [new Plugin({
      key,
      // true: the diagram with the cursor shows its text
      state: {
        init: () => false,
        apply: (tr, open) => (tr.getMeta(key) === 'close' ? false : tr.selectionSet || tr.docChanged ? true : open),
      },
      props: {
        nodeViews: { codeBlock: (node, view, getPos) => (isDiagram(node) ? new DiagramView(node, view, getPos, views) : plainCodeBlock(node)) },
        decorations(state) {
          const $head = key.getState(state) && current(state)
          return $head ? DecorationSet.create(state.doc, [Decoration.node($head.before(), $head.after(), { class: 'editing' })]) : null
        },
      },
      view() {
        // A new skin changes data-skin; a new VS Code theme changes the style of <html> and the class of <body>.
        const watch = new MutationObserver(() => views.forEach((v) => v.recolor()))
        watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-skin', 'style', 'class'] })
        watch.observe(document.body, { attributes: true, attributeFilter: ['class'] })
        return { destroy: () => watch.disconnect() }
      },
    })]
  },
})
