import { Link } from 'react-router-dom'
import Avisos from '../../components/Avisos'
import { BotonRed, IconoInstagram, IconoTelegram, urlInstagram } from '../../components/Iconos'
import { clubCompleto } from '../../lib/club'
import { useConfig } from '../../lib/config'
import { inicioCompleto } from '../../lib/inicio'
import { lineas } from '../../lib/propuesta'

const COLORES = ['arcilla', 'lavanda', 'amor', 'bosque', 'tierra'].map((c) => `var(--color-${c})`)

export default function Inicio() {
  const { config } = useConfig()
  const t = inicioCompleto(config.inicio)
  const s = config.sitio
  const instagram = urlInstagram(config.festival.instagram_url)
  const telegram = config.festival.telegram_url || 'https://t.me/miceliacomunidad'
  // Cada tarjeta aparece solo si su sección está visible en Configuración → Sitio público.
  const proyectos = [
    { ver: s.mostrar_club, to: '/universa-club', titulo: 'Universa Club', texto: clubCompleto(config.club).bajada, color: 'var(--color-arcilla)' },
    { ver: s.mostrar_propuesta, to: '/marcas-aliadas', titulo: 'Marcas aliadas', texto: 'Los proyectos que tejen esta red con nosotras.', color: 'var(--color-bosque)' },
    { ver: s.mostrar_bolsa, to: '/bolsa-celestial', titulo: 'Bolsa Celestial', texto: 'Productos de marcas emprendedoras, para regalar o autoregalarte.', color: 'var(--color-amor)' },
    { ver: true, to: '/desafio', titulo: 'Desafío de Gratitud', texto: '21 días, un video corto por día. Online y gratis.', color: 'var(--color-lavanda)' },
  ].filter((p) => p.ver)

  return (
    <div className="space-y-12">
      <section className="relative -mx-4 -mt-6 overflow-hidden bg-bosque px-4 py-16 text-center text-crema sm:rounded-b-[2.5rem] sm:py-24">
        <Red />
        <div className="relative mx-auto max-w-3xl space-y-5">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-tierra">Cooperativa</p>
          <h1 className="text-6xl font-bold leading-none sm:text-8xl">{t.titulo}</h1>
          <p className="mx-auto max-w-xl font-display text-xl text-crema/90 sm:text-2xl">{t.bajada}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
            <a href={telegram} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-2xl bg-crema px-6 py-4 text-lg font-bold text-bosque hover:bg-tierra">
              <IconoTelegram /> Sumarme a la comunidad
            </a>
            {instagram && <BotonRed claro href={instagram} etiqueta="Instagram de Micelia"><IconoInstagram /></BotonRed>}
          </div>
        </div>
      </section>

      <Avisos />

      <section className="mx-auto max-w-2xl">
        <h2 className="text-3xl font-bold">{t.quienes_titulo}</h2>
        <p className="mt-3 whitespace-pre-line text-lg leading-relaxed">{t.quienes}</p>
      </section>

      <section className="space-y-3 rounded-3xl bg-secundario/50 px-6 py-10 text-center">
        {lineas(t.frases).map((f) => <p key={f} className="font-display text-2xl font-bold sm:text-3xl">{f}</p>)}
      </section>

      <section>
        <h2 className="text-3xl font-bold">{t.principios_titulo}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {lineas(t.principios).map((l, i) => {
            const [nombre, ...resto] = l.split('|')
            return (
              <li key={l} className="rounded-3xl bg-superficie p-5 shadow-sm ring-1 ring-secundario/60" style={{ borderTop: `6px solid ${COLORES[i % COLORES.length]}` }}>
                <h3 className="text-xl font-bold">{nombre.trim()}</h3>
                {resto.length > 0 && <p className="mt-1 text-bosque/80">{resto.join('|').trim()}</p>}
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <h2 className="text-3xl font-bold">{t.proyectos_titulo}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {proyectos.map((p) => (
            <Link key={p.to} to={p.to} className="block rounded-3xl bg-superficie p-5 shadow-sm ring-1 ring-secundario/60 transition hover:-translate-y-0.5" style={{ borderLeft: `8px solid ${p.color}` }}>
              <h3 className="text-xl font-bold">{p.titulo}</h3>
              <p className="mt-1 text-bosque/80">{p.texto}</p>
              <p className="mt-3 font-bold underline decoration-2 underline-offset-4">Ver más →</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-bosque px-6 py-10 text-center text-crema">
        <h2 className="text-3xl font-bold">{t.sumate_titulo}</h2>
        <p className="mx-auto mt-2 max-w-lg text-lg text-crema/90">{t.sumate_texto}</p>
        <a href={telegram} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-crema px-6 py-4 text-lg font-bold text-bosque hover:bg-tierra">
          <IconoTelegram /> Entrar a Telegram
        </a>
      </section>
    </div>
  )
}

/** Hilos de micelio de fondo. */
function Red() {
  const hilos = 'M0 560C90 540 130 480 210 500S330 590 420 640M210 500C200 430 120 400 60 330M130 512C100 470 40 460 0 465M300 545C330 500 400 520 440 560M60 330C30 300 20 270 0 260'
  return (
    <svg viewBox="0 0 1200 630" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full text-tierra opacity-30" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d={hilos} /><path d={hilos} transform="rotate(180 600 315)" />
    </svg>
  )
}
