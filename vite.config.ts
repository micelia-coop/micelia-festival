import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Vista previa propia para links que se comparten (WhatsApp, Instagram…).
 * Los previsualizadores no ejecutan JavaScript: leen las etiquetas og: del HTML.
 * Por eso generamos una copia de index.html con otras etiquetas para esas rutas.
 * Cloudflare Pages sirve /bolsa-celestial desde bolsa-celestial.html.
 */
const SITIO = 'https://festival-micelia.pages.dev'
const PREVIAS: { ruta: string; titulo: string; descripcion: string; imagen: string; alt: string }[] = [
  {
    ruta: 'bolsa-celestial',
    titulo: 'Bolsa Celestial · Micelia Cooperativa',
    descripcion: 'Una bolsita brujil armada con cuidado y amor, con productos de marcas emprendedoras. Para autoregalarte o regalar.',
    imagen: 'og-bolsa.jpg',
    alt: 'Bolsa Celestial de Micelia Cooperativa',
  },
  {
    ruta: 'universa-club',
    titulo: 'Universa Club · Micelia Cooperativa',
    descripcion: 'Crecer en red, mes a mes. Reservá tu lugar en el club de Micelia.',
    imagen: 'og-universa.jpg',
    alt: 'Universa Club, el club de Micelia Cooperativa',
  },
]

function previasParaCompartir(): Plugin {
  return {
    name: 'previas-para-compartir',
    apply: 'build',
    closeBundle() {
      const dist = resolve(__dirname, 'dist')
      const base = readFileSync(resolve(dist, 'index.html'), 'utf8')
      for (const p of PREVIAS) {
        if (!existsSync(resolve(dist, p.imagen))) continue   // sin foto, queda la vista previa general
        const img = `${SITIO}/${p.imagen}?v=1`
        const html = base
          .replace(/(<meta property="og:title" content=")[^"]*/, `$1${p.titulo}`)
          .replace(/(<meta property="og:description" content=")[^"]*/, `$1${p.descripcion}`)
          .replace(/(<meta name="description" content=")[^"]*/, `$1${p.descripcion}`)
          .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITIO}/${p.ruta}`)
          .replace(/(<meta property="og:image" content=")[^"]*/, `$1${img}`)
          .replace(/(<meta property="og:image:secure_url" content=")[^"]*/, `$1${img}`)
          .replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${p.alt}`)
          .replace(/<title>[^<]*<\/title>/, `<title>${p.titulo}</title>`)
        writeFileSync(resolve(dist, `${p.ruta}.html`), html)
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), previasParaCompartir()],
})
