import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { sketch } from './route'
import { isStatic } from './tools/sketch'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// Theatre is only loaded for the sketches that use it
if (isStatic(sketch)) {
  const { default: StaticApp } = await import('./StaticApp')
  root.render(
    <StrictMode>
      <StaticApp sketch={sketch} />
    </StrictMode>,
  )
} else {
  const [{ default: studio }, { default: App }] = await Promise.all([import('@theatre/studio'), import('./App')])
  // The studio is the keyframe / curve editor. Alt+\ hides or shows it.
  studio.initialize()
  root.render(
    <StrictMode>
      <App sketch={sketch} />
    </StrictMode>,
  )
}
