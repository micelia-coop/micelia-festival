import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alerta, Button, Card, Field, Input, Titulo } from '../../components/ui'
import { clubCompleto, motivoCerrado, pesosClub, precioClub } from '../../lib/club'
import { useConfig } from '../../lib/config'
import { rpc } from '../../lib/supabase'

export default function UniversaClub() {
  const { config } = useConfig()
  const c = clubCompleto(config.club)
  const cerrado = motivoCerrado(c)
  const secciones = [
    { t: 'Qué hacemos', x: c.que_hacemos, color: 'var(--color-bosque)' },
    { t: 'Por qué lo hacemos', x: c.por_que, color: 'var(--color-lavanda)' },
    { t: 'Qué es Universa Club', x: c.que_es, color: 'var(--color-arcilla)' },
    { t: 'Por qué te invitamos', x: c.por_que_te_invitamos, color: 'var(--color-amor)' },
  ]

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-3xl bg-bosque px-6 py-10 text-center text-crema sm:py-14">
        <p className="text-sm font-bold uppercase tracking-widest text-tierra">Micelia Cooperativa</p>
        <h1 className="mt-3 text-4xl font-bold sm:text-6xl">{c.titulo}</h1>
        <p className="mt-3 text-lg text-crema/90 sm:text-xl">{c.bajada}</p>
        <a href="#reservar" className="mt-6 inline-flex rounded-2xl bg-crema px-6 py-4 text-lg font-bold text-bosque hover:bg-tierra">{c.boton}</a>
      </section>

      {secciones.map((s) => (
        <Card key={s.t} acento={s.color}>
          <h2 className="text-2xl font-bold">{s.t}</h2>
          <p className="mt-2 whitespace-pre-line text-lg leading-relaxed">{s.x}</p>
        </Card>
      ))}

      <section id="reservar" className="scroll-mt-24 pt-4">
        <Titulo>Reservá tu lugar con {pesosClub(precioClub(c.precio))}</Titulo>
        <div className="mb-5 space-y-2 whitespace-pre-line text-lg">
          <p>{c.texto_reserva}</p>
          <p>{c.texto_devolucion}</p>
        </div>
        <Card>
          {cerrado && <div className="mb-4"><Alerta>{cerrado}</Alerta></div>}
          <Formulario cerrado={!!cerrado} boton={c.boton} consentimiento={c.texto_consentimiento} />
        </Card>
      </section>
    </div>
  )
}

function Formulario({ cerrado, boton, consentimiento }: { cerrado: boolean; boton: string; consentimiento: string }) {
  const ir = useNavigate()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (cerrado || enviando) return
    const f = new FormData(e.currentTarget)
    setEnviando(true); setError('')
    try {
      const r = await rpc<{ token: string }>('crear_reserva_club', {
        p_nombre: f.get('nombre'), p_email: f.get('email'), p_whatsapp: f.get('whatsapp'),
        p_acepta: f.get('acepta') === 'on', p_trampa: f.get('dejar_vacio'),
      })
      ir(`/universa-club/reserva/${r.token}`)
    } catch (err) { setError((err as Error).message); setEnviando(false) }
  }

  return (
    <form onSubmit={enviar}>
      <fieldset disabled={cerrado || enviando} className={`min-w-0 space-y-4 ${cerrado ? 'opacity-60' : ''}`}>
        <Field label="Nombre y apellido"><Input name="nombre" required minLength={3} maxLength={120} autoComplete="name" /></Field>
        <Field label="Email"><Input name="email" type="email" required maxLength={200} autoComplete="email" /></Field>
        <Field label="WhatsApp" hint="Con código de área. Ej: 261 555 1234"><Input name="whatsapp" type="tel" required maxLength={40} autoComplete="tel" /></Field>
        {/* Trampa para bots: las personas no la ven ni llegan con el teclado. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>Dejá este campo vacío<input name="dejar_vacio" type="text" tabIndex={-1} autoComplete="off" /></label>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input name="acepta" type="checkbox" required className="mt-0.5 size-6 shrink-0 accent-bosque" />
          <span>{consentimiento}</span>
        </label>
        {error && <Alerta tipo="error">{error}</Alerta>}
        <Button grande type="submit">{enviando ? 'Guardando…' : boton}</Button>
      </fieldset>
    </form>
  )
}
