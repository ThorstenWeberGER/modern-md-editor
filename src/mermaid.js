// Diagram library, a bundle of its own. Build: npm run build (writes static/mermaid.js).
// src/diagrams.js loads it when a file holds the first diagram, so other files open as fast as before.
import mermaid from 'mermaid'

window.MdMermaid = mermaid
