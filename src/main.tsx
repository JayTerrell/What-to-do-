import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/sora/latin-300.css'
import '@fontsource/sora/latin-400.css'
import '@fontsource/sora/latin-500.css'
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import './styles.css'
import App from './App.tsx'
import { db } from './db'

// Dev builds only: lets tests and agents inspect the on-device database from the console.
if (import.meta.env.MODE !== 'production') Object.assign(window, { lifeos: { db } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
