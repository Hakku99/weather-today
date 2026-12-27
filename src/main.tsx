import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
// Only the needed subsets: the Korean one also claims the space character, so it would always download.
import '@fontsource/fusion-pixel-12px-proportional-sc/extra.css'
import '@fontsource/fusion-pixel-12px-proportional-sc/latin.css'

const root = document.getElementById('root')
if (!root) throw new Error('Application root is missing.')

// The Latin font is 4 KB. Waiting for it briefly avoids moving the page under the visitor's finger.
await Promise.race([
  document.fonts.load('16px "Fusion Pixel 12px Proportional SC"').catch(() => {}),
  new Promise(resolve => setTimeout(resolve, 300)),
])

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
