import { SKETCHES } from './sketches'

// Each sketch lives at its own URL (#/<sketch id>) and gets a fresh page load,
// so the studio's outliner only ever holds the one sheet being worked on:
// Theatre keeps every sheet it has created listed until the page reloads.
export const sketch = SKETCHES.find((s) => `#/${s.id}` === location.hash) ?? SKETCHES[0]
if (location.hash !== `#/${sketch.id}`) history.replaceState(null, '', `#/${sketch.id}`)
window.addEventListener('hashchange', () => location.reload())
