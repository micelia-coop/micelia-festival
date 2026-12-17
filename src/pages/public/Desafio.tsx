import { useEffect, useState, type FormEvent } from 'react'
import { Alerta, Button, Card, Field, Input, Select, Titulo } from '../../components/ui'
import { BotonRed, IconoInstagram, urlInstagram } from '../../components/Iconos'
import { useConfig } from '../../lib/config'
import { diaLocal, fechaCorta } from '../../lib/format'
import { rpc } from '../../lib/supabase'

type Dia = { dia: number; fecha: string; habilitado: boolean; titulo: string | null; descripcion: string | null; youtube_url: string | null }


export default function Desafio() {
  const { config } = useConfig()
  const d = config.desafio
  const [dias, setDias] = useState<Dia[]>([])
  // Videos bonus: un renglón por video, "Título | link" (o solo el link).
  const bonus = (d.bonus ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const url = l.match(/https?:\/\/\S+/)?.[0]
    const titulo = l.replace(url ?? '', '').replace(/[|·\-–:\s]+$/, '').trim()
    return url ? { url, titulo: titulo || `Video bonus${i ? ' ' + (i + 1) : ''}` } : null
  }).filter((b): b is { url: string; titulo: string } => !!b)

  useEffect(() => { rpc<Dia[]>('desafio_grilla').then(setDias).catch(() => {}) }, [])
  // Si llega desde el mail (#dias), vamos directo a la grilla de videos.
  useEffect(() => {
    if (dias.length && window.location.hash === '#dias') document.getElementById('dias')?.scrollIntoView({ behavior: 'smooth' })
  }, [dias.length])

  return (
    <div className="space-y-8">
      <div>
        <Titulo acento="var(--color-lavanda)" bajada={d.bajada}>{d.titulo ?? 'Desafío de Gratitud · 21 días'}</Titulo>
        {urlInstagram(d.instagram_respira) && (
          <div className="-mt-3 flex items-center gap-3">
            <BotonRed href={urlInstagram(d.instagram_respira)!} etiqueta={`Instagram de ${d.gestiona ?? 'Respira y Transfórmate'}`}><IconoInstagram /></BotonRed>
            <span className="text-sm font-semibold text-bosque/80">Con {d.gestiona ?? 'Respira y Transfórmate'}</span>
          </div>
        )}
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <Inscripcion consentimiento={d.consentimiento} gestiona={d.gestiona}
          canalUrl={d.canal_url ?? 'https://t.me/miceliacomunidad/85'} canalTexto={d.canal_texto ?? 'Sumate al Canal de Respira y Transfórmate'} />
        <section id="dias" className="scroll-mt-24">
          <h2 className="mb-3 text-2xl font-bold">Los 21 días</h2>
          <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {dias.map((x) => (
              <li key={x.dia}>
                {x.habilitado && x.youtube_url ? (
                  <a href={x.youtube_url} target="_blank" rel="noreferrer" aria-label={`Día ${x.dia}: ver el video en YouTube`}
                    className="block w-full rounded-2xl bg-lavanda p-3 text-left text-bosque">
                    <span className="block font-display text-2xl font-bold">{x.dia}</span>
                    <span className="text-xs font-bold">▶ Ver</span>
                  </a>
                ) : (
                  <div className="w-full rounded-2xl bg-white/60 p-3 text-bosque/60 ring-1 ring-secundario"
                    aria-label={x.habilitado ? `Día ${x.dia}: el video se carga muy pronto` : `Día ${x.dia}: se habilita el ${fechaCorta(diaLocal(x.fecha))}`}>
                    <span className="block font-display text-2xl font-bold">{x.dia}</span>
                    <span className="text-xs font-bold">{x.habilitado ? 'Muy pronto' : `🔒 ${fechaCorta(diaLocal(x.fecha))}`}</span>
                  </div>
                )}
              </li>
            ))}
          </ol>
          {bonus.length > 0 && (
            <div className="mt-5 space-y-2">
              <h3 className="text-xl font-bold">🎁 Bonus</h3>
              {bonus.map((b, i) => (
                <a key={i} href={b.url} target="_blank" rel="noreferrer"
                  className="flex items-center justify-between gap-3 rounded-2xl bg-amor p-4 font-bold text-white">
                  <span>{b.titulo}</span><span className="shrink-0 text-sm">▶ Ver</span>
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Inscripcion({ consentimiento, gestiona, canalUrl, canalTexto }: { consentimiento?: string; gestiona?: string; canalUrl?: string; canalTexto?: string }) {
  const [estado, setEstado] = useState<'form' | 'enviando' | 'ok' | 'ya'>('form')
  const [error, setError] = useState('')
  const [como, setComo] = useState('')

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setEstado('enviando'); setError('')
    try {
      const r = await rpc<{ ya_inscripta: boolean }>('inscribir_desafio', {
        p_nombre: f.get('nombre'), p_email: f.get('email'), p_whatsapp: f.get('whatsapp'),
        p_ciudad: f.get('ciudad'),
        p_como_se_entero: como === 'Otro' ? `Otro: ${String(f.get('como_otro') ?? '').trim()}` : como, p_acepta: f.get('acepta') === 'on',
        p_instagram: f.get('instagram'),
      })
      setEstado(r.ya_inscripta ? 'ya' : 'ok')
    } catch (err) { setError((err as Error).message); setEstado('form') }
  }

  if (estado === 'ok' || estado === 'ya') return (
    <Card acento="var(--color-lavanda)">
      <h2 className="text-2xl font-bold">{estado === 'ok' ? '¡Ya sos parte! 💜' : 'Ya estabas inscripta 💜'}</h2>
      <p className="mt-2">Cada día se habilita un video nuevo en esta página. Te vamos a ir avisando por Telegram y email.</p>
      {canalUrl && (
        <a href={canalUrl} target="_blank" rel="noreferrer"
          className="mt-4 inline-flex items-center justify-center rounded-2xl bg-lavanda px-5 py-3 font-bold text-bosque">
          {canalTexto} →
        </a>
      )}
    </Card>
  )

  return (
    <Card acento="var(--color-lavanda)">
      <h2 className="mb-1 text-2xl font-bold">Inscribite gratis</h2>
      <p className="mb-4 text-sm text-bosque/80">Lo gestiona {gestiona ?? 'Respira y Transfórmate'} junto con Micelia.</p>
      <form onSubmit={enviar} className="space-y-3">
        <Field label="Nombre"><Input name="nombre" required autoComplete="name" /></Field>
        <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="WhatsApp" hint="Con código de área, ej. 261 555 1234"><Input name="whatsapp" type="tel" required autoComplete="tel" /></Field>
        <Field label="Usuario de Instagram (opcional)"><Input name="instagram" placeholder="@tuusuario" autoCapitalize="none" autoCorrect="off" /></Field>
        <Field label="Ciudad (opcional)"><Input name="ciudad" /></Field>
        <Field label="¿Cómo te enteraste? (opcional)">
          <Select name="como" value={como} onChange={(e) => setComo(e.target.value)}>
            <option value="">Elegí una opción</option>
            <option>Instagram</option><option>Telegram</option><option>WhatsApp</option>
            <option>Una amiga</option><option>Respira y Transfórmate</option><option>Otro</option>
          </Select>
        </Field>
        {como === 'Otro' && (
          <Field label="¿Cuál?"><Input name="como_otro" required autoFocus placeholder="Contanos cómo te enteraste" maxLength={120} /></Field>
        )}
        <label className="flex gap-3 text-sm">
          <input type="checkbox" name="acepta" required className="mt-1 size-5 shrink-0 accent-bosque" />
          <span>{consentimiento}</span>
        </label>
        {error && <Alerta tipo="error">{error}</Alerta>}
        <Button grande disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Quiero sumarme'}</Button>
      </form>
    </Card>
  )
}
