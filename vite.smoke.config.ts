import { defineConfig } from 'vite'

// Used by `pnpm smoke`: bundle the Theatre packages so node doesn't trip over their CommonJS exports.
export default defineConfig({
  ssr: { noExternal: ['@theatre/core', '@theatre/studio'] },
})
