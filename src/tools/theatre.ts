import { getProject } from '@theatre/core'

// Animations live in the browser's localStorage while you work. To keep them
// in git, use "Export" on the project in the studio and save the file as
// src/theatre-state.json; it is loaded automatically when present.
const saved = import.meta.glob('../theatre-state.json', { eager: true, import: 'default' })
const state = Object.values(saved)[0]

export const project = getProject('Pen plotter', state ? { state } : undefined)
