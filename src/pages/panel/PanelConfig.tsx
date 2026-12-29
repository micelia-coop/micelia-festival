import { useEffect, useState, type ChangeEvent } from 'react'
import { Alerta, Button, Card, Field, Input, Textarea } from '../../components/ui'
import { useConfig } from '../../lib/config'
import { clubCompleto } from '../../lib/club'
import { COLORES, LINKS, recorrido, type Tarjeta } from '../../lib/recorrido'
import { supabase, urlPublica } from '../../lib/supabase'

type Campo = { k: string; label: string; tipo?: 'texto' | 'largo' | 'bool' | 'fecha' | 'fechahora' | 'imagen'; hint?: string }

const SECCIONES: { clave: string; titulo: string; campos: Campo[] }[] = [
  { clave: 'sitio', titulo: 'Sitio público: qué se ve', campos: [
    { k: 'teaser', label: 'Modo "Próximamente" en el inicio (solo fecha, contador y botón al desafío)', tipo: 'bool' },
    { k: 'mostrar_entradas', label: 'Mostrar Entradas', tipo: 'bool' },
    { k: 'mostrar_bolsa', label: 'Mostrar Bolsa Celestial', tipo: 'bool' },
    { k: 'mostrar_marcas', label: 'Mostrar las fichas de las marcas (dentro de "Marcas aliadas" y en /marcas)', tipo: 'bool' },
    { k: 'mostrar_propuesta', label: 'Mostrar "Marcas aliadas" (propuesta, niveles y formulario de postulación)', tipo: 'bool' },
    { k: 'mostrar_postulacion', label: 'Mostrar "Sumá tu marca" en el inicio completo', tipo: 'bool' },
    { k: 'mostrar_club', label: 'Mostrar Universa Club (página y link en el menú)', tipo: 'bool' },
    { k: 'mostrar_info', label: 'Mostrar Info y FAQ', tipo: 'bool' },
    { k: 'mostrar_recorrido', label: 'Mostrar "El recorrido" en el inicio completo', tipo: 'bool' },
    { k: 'teaser_kicker', label: 'Próximamente · línea de arriba' }, { k: 'teaser_titulo', label: 'Próximamente · título grande' },
    { k: 'teaser_bajada', label: 'Próximamente · bajada' }, { k: 'teaser_fecha_label', label: 'Próximamente · texto sobre la fecha' },
    { k: 'teaser_fecha', label: 'Próximamente · fecha' },
    { k: 'cuenta_hasta', label: 'Cuenta regresiva hasta', tipo: 'fechahora', hint: 'Hora de Mendoza' },
    { k: 'teaser_img_movil', label: 'Imagen del banner del inicio · celular', tipo: 'imagen', hint: 'Vertical, 1080 × 1800 px, JPG o WebP de menos de 500 KB' },
    { k: 'teaser_img_desktop', label: 'Imagen del banner del inicio · computadora', tipo: 'imagen', hint: 'Horizontal, 1920 × 1080 px, JPG o WebP de menos de 500 KB' },
    { k: 'teaser_velo', label: 'Velo verde sobre la imagen (para que se lean los textos)', tipo: 'bool' },
  ] },
  { clave: 'ventas', titulo: 'Ventas', campos: [
    { k: 'entradas_abiertas', label: 'Venta de entradas abierta', tipo: 'bool' },
    { k: 'bolsas_abiertas', label: 'Venta de Bolsa Celestial abierta', tipo: 'bool' },
    { k: 'mercadopago', label: 'Ofrecer pago con Mercado Pago (además de transferencia)', tipo: 'bool' },
    { k: 'mensaje_cerrado', label: 'Mensaje cuando la venta está cerrada', tipo: 'largo' },
  ] },
  { clave: 'pago', titulo: 'Datos para transferir', campos: [
    { k: 'billetera', label: 'Billetera / banco' }, { k: 'alias', label: 'Alias' }, { k: 'cvu', label: 'CVU' }, { k: 'titular', label: 'Titular' },
  ] },
  { clave: 'festival', titulo: 'Festival', campos: [
    { k: 'nombre', label: 'Nombre' }, { k: 'organiza', label: 'Organiza' }, { k: 'fecha', label: 'Fecha', tipo: 'fecha' },
    { k: 'bajada', label: 'Bajada del inicio', tipo: 'largo' },
    { k: 'lugar', label: 'Lugar', hint: 'Vacío = "a confirmar"' }, { k: 'lugar_direccion', label: 'Dirección' }, { k: 'lugar_maps_url', label: 'Link de Google Maps' },
    { k: 'instagram_url', label: 'Instagram de Micelia', hint: 'Usuario (@micelia...) o link completo' },
    { k: 'telegram_url', label: 'Link de la comunidad de Telegram', hint: 'Vacío = https://t.me/miceliacomunidad' },
    { k: 'whatsapp_contacto', label: 'WhatsApp de contacto', hint: 'Para consultas del público' },
  ] },
  { clave: 'desafio', titulo: 'Textos del Desafío', campos: [
    { k: 'titulo', label: 'Título' }, { k: 'bajada', label: 'Bajada', tipo: 'largo' }, { k: 'gestiona', label: 'Lo gestiona' },
    { k: 'instagram_respira', label: 'Instagram de quien lo gestiona', hint: 'Ej: @respiraytransformate (se muestra como ícono)' },
    { k: 'consentimiento', label: 'Texto de consentimiento', tipo: 'largo' },
    { k: 'canal_texto', label: 'Botón después de inscribirse · texto', hint: 'Ej: Sumate al Canal de Respira y Transfórmate' },
    { k: 'canal_url', label: 'Botón después de inscribirse · link', hint: 'Ej: https://t.me/miceliacomunidad/85' },
    { k: 'bonus', label: '🎁 Videos bonus', tipo: 'largo', hint: 'Un video por renglón: Título | link de YouTube. Ej: Meditación de solsticio | https://youtu.be/xxxx. Aparecen debajo de los 21 días' },
  ] },
  { clave: 'bolsa', titulo: 'Página de la Bolsa', campos: [
    { k: 'titulo', label: 'Título de la página', hint: 'Vacío = Bolsa Celestial' },
    { k: 'bajada', label: 'Texto debajo del título', tipo: 'largo' },
    { k: 'direccion_petruca', label: 'Texto del punto de retiro en Petruca' },
    { k: 'descuento_entrada_pct', label: '% de descuento en la bolsa con entrada general o de la puerta', hint: 'Solo el número, ej: 10. Las entradas con código de comunidad tienen canje del 100%' },
  ] },
  { clave: 'club', titulo: 'Universa Club', campos: [
    { k: 'reservas_abiertas', label: 'Reservas abiertas (hace falta el alias de abajo)', tipo: 'bool' },
    { k: 'precio', label: 'Valor de la reserva', hint: 'En pesos, ej: 8888. Cambia solo las reservas nuevas' },
    { k: 'alias', label: 'Alias donde se cobra', hint: 'La cuenta del club. No se usa la del festival' },
    { k: 'cvu', label: 'CVU (opcional)' }, { k: 'titular', label: 'Titular' }, { k: 'billetera', label: 'Billetera / banco' },
    { k: 'titulo', label: 'Título' }, { k: 'bajada', label: 'Bajada' },
    { k: 'que_hacemos', label: 'Qué hacemos', tipo: 'largo' }, { k: 'por_que', label: 'Por qué lo hacemos', tipo: 'largo' },
    { k: 'que_es', label: 'Qué es Universa Club', tipo: 'largo' }, { k: 'por_que_te_invitamos', label: 'Por qué te invitamos', tipo: 'largo' },
    { k: 'texto_reserva', label: 'Condiciones · qué pasa con el valor de la reserva', tipo: 'largo' },
    { k: 'texto_devolucion', label: 'Condiciones · devolución', tipo: 'largo' },
    { k: 'boton', label: 'Texto del botón' },
    { k: 'texto_consentimiento', label: 'Texto de la casilla de aceptación', tipo: 'largo', hint: 'Si dejás un texto vacío, vuelve el original' },
  ] },
  { clave: 'canje', titulo: 'Franja de canje (día del festival)', campos: [
    { k: 'fecha', label: 'Fecha', tipo: 'fecha' }, { k: 'desde', label: 'Desde (HH:MM)' }, { k: 'hasta', label: 'Hasta (HH:MM)' },
  ] },
]

export default function PanelConfig() {
  const { config, recargar } = useConfig()
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Configuración</h1>
      {SECCIONES.map((s) => <SeccionCfg key={s.clave} {...s} valor={s.clave === 'club' ? clubCompleto(config.club) : (config as unknown as Record<string, Record<string, unknown>>)[s.clave] ?? {}} onGuardado={recargar} />)}
      <TiposEntrada />
      <Card><h2 className="text-xl font-bold">Bolsas</h2><p className="mt-1">La bolsa, lo que trae, los adicionales y las fotos ahora se editan en la pestaña <strong>Bolsa</strong> del panel.</p></Card>
      <RecorridoEditor valor={config.recorrido} onGuardado={recargar} />
      <FaqEditor faq={config.faq ?? []} onGuardado={recargar} />
    </div>
  )
}

function SeccionCfg({ clave, titulo, campos, valor, onGuardado }: { clave: string; titulo: string; campos: Campo[]; valor: Record<string, unknown>; onGuardado: () => void }) {
  const [v, setV] = useState(valor)
  const [msg, setMsg] = useState('')
  useEffect(() => setV(valor), [valor])
  async function guardar() {
    const limpio = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' && x.trim() === '' ? null : x]))
    const { error } = await supabase.from('config').upsert({ clave, valor: limpio })
    setMsg(error ? 'Error: ' + error.message : 'Guardado ✓'); if (!error) onGuardado(); setTimeout(() => setMsg(''), 2500)
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-bold">{titulo}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {campos.map((c) => c.tipo === 'imagen' ? (
          <div key={c.k} className="md:col-span-2">
            <CampoImagen label={c.label} hint={c.hint} valor={(v[c.k] as string) || null} onChange={(path) => setV({ ...v, [c.k]: path })} />
          </div>
        ) : c.tipo === 'bool' ? (
          <label key={c.k} className="flex items-center gap-2 font-bold md:col-span-2">
            <input type="checkbox" className="size-6 accent-bosque" checked={v[c.k] === true} onChange={(e) => setV({ ...v, [c.k]: e.target.checked })} /> {c.label}
          </label>
        ) : (
          <div key={c.k} className={c.tipo === 'largo' ? 'md:col-span-2' : ''}>
            <Field label={c.label} hint={c.hint}>
              {c.tipo === 'largo'
                ? <Textarea value={String(v[c.k] ?? '')} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
                : <Input type={c.tipo === 'fecha' ? 'date' : c.tipo === 'fechahora' ? 'datetime-local' : 'text'} value={String(v[c.k] ?? '')} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />}
            </Field>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3"><Button onClick={guardar}>Guardar</Button><span className="font-bold">{msg}</span></div>
    </Card>
  )
}

type Tipo = { id: string; nombre: string; descripcion: string | null; precio: number; cupo: number | null; valor_canje: number; incluye_almuerzo: boolean; incluye_festival: boolean; pregunta_mat: boolean; descuento_bolsa: boolean; venta_online: boolean;
  pago_alias: string | null; pago_titular: string | null; pago_cvu: string | null; pago_nombre: string | null; valida_rol: string; permite_mp: boolean; pago_aviso_email?: string | null; activo: boolean; orden: number
  promo_texto?: string | null; promo_hasta?: string | null; pago_whatsapp?: string | null }

function TiposEntrada() {
  const [tipos, setTipos] = useState<Tipo[]>([])
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('tipos_entrada').select('*').order('orden').then(({ data }) => setTipos((data as Tipo[]) ?? [])) }, [])
  const set = (id: string, k: keyof Tipo, val: unknown) => setTipos((ts) => ts.map((t) => (t.id === id ? { ...t, [k]: val } : t)))
  async function guardar(t: Tipo) {
    const { id, ...c } = t
    const { error } = await supabase.from('tipos_entrada').update(c).eq('id', id)
    setMsg(error ? 'Error: ' + error.message : `${t.nombre} guardado ✓`); setTimeout(() => setMsg(''), 2500)
  }
  const num = (v: string) => (v === '' ? null : Number(v))
  return (
    <Card className="space-y-4">
      <h2 className="text-xl font-bold">Tipos de entrada</h2>
      {msg && <Alerta tipo={msg.startsWith('Error') ? 'error' : 'exito'}>{msg}</Alerta>}
      {tipos.map((t) => (
        <div key={t.id} className="space-y-2 rounded-2xl bg-fondo p-4">
          <Input value={t.nombre} onChange={(e) => set(t.id, 'nombre', e.target.value)} aria-label="Nombre" className="font-bold" />
          <Textarea rows={2} value={t.descripcion ?? ''} onChange={(e) => set(t.id, 'descripcion', e.target.value)} aria-label="Descripción" />
          <div className="grid grid-cols-3 gap-2">
            <Field label="Precio"><Input type="number" value={t.precio} onChange={(e) => set(t.id, 'precio', Number(e.target.value))} /></Field>
            <Field label="Cupo" hint="Vacío = sin tope"><Input type="number" value={t.cupo ?? ''} onChange={(e) => set(t.id, 'cupo', num(e.target.value))} /></Field>
            <Field label="Valor de canje" hint="0 = no canjeable"><Input type="number" value={t.valor_canje} onChange={(e) => set(t.id, 'valor_canje', Number(e.target.value))} /></Field>
          </div>
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
            <Field label="🏷️ Cartelito de promoción" hint="Ej: Hasta el 14/12 · 20% de descuento. Vacío = sin cartelito">
              <Input value={t.promo_texto ?? ''} onChange={(e) => set(t.id, 'promo_texto', e.target.value || null)} /></Field>
            <Field label="Mostrar hasta el" hint="Vacío = siempre. Ese día todavía se ve">
              <Input type="date" value={t.promo_hasta ?? ''} onChange={(e) => set(t.id, 'promo_hasta', e.target.value || null)} /></Field>
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            {(['incluye_almuerzo', 'incluye_festival', 'pregunta_mat', 'descuento_bolsa', 'permite_mp', 'venta_online', 'activo'] as const).map((k) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-bosque" checked={t[k]} onChange={(e) => set(t.id, k, e.target.checked)} />
                {{ incluye_almuerzo: 'Incluye almuerzo', incluye_festival: 'Incluye festival', pregunta_mat: 'Pregunta si trae mat', descuento_bolsa: 'Da descuento en la Bolsa', permite_mp: 'Se puede pagar con Mercado Pago', venta_online: 'Se vende online', activo: 'Activo' }[k]}</label>
            ))}
          </div>
          <details className="rounded-xl bg-white p-3">
            <summary className="cursor-pointer text-sm font-bold">Cobro por otra cuenta (vacío = cobra Micelia)</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Field label="Quién cobra" hint="Ej: Respira y Transfórmate"><Input value={t.pago_nombre ?? ''} onChange={(e) => set(t.id, 'pago_nombre', e.target.value || null)} /></Field>
              <Field label="Alias"><Input value={t.pago_alias ?? ''} onChange={(e) => set(t.id, 'pago_alias', e.target.value.trim() || null)} /></Field>
              <Field label="Titular de la cuenta"><Input value={t.pago_titular ?? ''} onChange={(e) => set(t.id, 'pago_titular', e.target.value || null)} /></Field>
              <Field label="Email para avisos de pedidos" hint="Le llegan los pedidos nuevos y comprobantes de este tipo"><Input type="email" value={t.pago_aviso_email ?? ''} onChange={(e) => set(t.id, 'pago_aviso_email', e.target.value.trim() || null)} /></Field>
              <Field label="WhatsApp para coordinar la venta" hint="Si lo cargás, al comprar se abre un WhatsApp con esta persona (ej: 261 555 1234) y ella marca el pago en el panel">
                <Input inputMode="tel" value={t.pago_whatsapp ?? ''} onChange={(e) => set(t.id, 'pago_whatsapp', e.target.value.trim() || null)} /></Field>
              <Field label="CVU (opcional)"><Input value={t.pago_cvu ?? ''} onChange={(e) => set(t.id, 'pago_cvu', e.target.value.trim() || null)} /></Field>
              <Field label="Valida estos pagos" hint="Además de las admin">
                <select className="w-full rounded-xl border-2 border-secundario bg-white px-3 py-2" value={t.valida_rol} onChange={(e) => set(t.id, 'valida_rol', e.target.value)}>
                  <option value="admin">Solo admin</option><option value="desafio">Rol Desafío (Den)</option><option value="alianzas">Rol Alianzas</option><option value="puerta">Rol Puerta</option>
                </select>
              </Field>
            </div>
          </details>
          <Button onClick={() => guardar(t)}>Guardar</Button>
        </div>
      ))}
    </Card>
  )
}

function FaqEditor({ faq, onGuardado }: { faq: { p: string; r: string }[]; onGuardado: () => void }) {
  const [lista, setLista] = useState(faq)
  const [msg, setMsg] = useState('')
  useEffect(() => setLista(faq), [faq])
  const set = (i: number, k: 'p' | 'r', v: string) => setLista((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  async function guardar() {
    const { error } = await supabase.from('config').upsert({ clave: 'faq', valor: lista.filter((x) => x.p.trim()) })
    setMsg(error ? 'Error: ' + error.message : 'Guardado ✓'); if (!error) onGuardado(); setTimeout(() => setMsg(''), 2500)
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-bold">Preguntas frecuentes</h2>
      {lista.map((q, i) => (
        <div key={i} className="space-y-1 rounded-2xl bg-fondo p-3">
          <Input value={q.p} onChange={(e) => set(i, 'p', e.target.value)} placeholder="Pregunta" className="font-bold" />
          <Textarea value={q.r} onChange={(e) => set(i, 'r', e.target.value)} placeholder="Respuesta" />
          <button className="text-sm font-bold text-error underline" onClick={() => setLista(lista.filter((_, j) => j !== i))}>Quitar</button>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button variante="suave" onClick={() => setLista([...lista, { p: '', r: '' }])}>+ Pregunta</Button>
        <Button onClick={guardar}>Guardar FAQ</Button><span className="font-bold">{msg}</span>
      </div>
    </Card>
  )
}

function CampoImagen({ label, hint, valor, onChange }: { label: string; hint?: string; valor: string | null; onChange: (p: string | null) => void }) {
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState('')
  async function subir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    if (f.size > 3 * 1024 * 1024) { setError('La imagen pesa más de 3 MB: exportala más liviana.'); return }
    setSubiendo(true); setError('')
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
    const path = `inicio/${Date.now()}.${ext}`
    const { error: err } = await supabase.storage.from('festival').upload(path, f, { contentType: f.type || undefined })
    setSubiendo(false)
    if (err) { setError('No se pudo subir: ' + err.message); return }
    onChange(path)
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-bold">{label}</p>
      {hint && <p className="text-xs text-bosque/70">{hint}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {valor && <img src={urlPublica('festival', valor)} alt="" className="h-24 rounded-xl object-cover ring-1 ring-secundario" />}
        <label className="cursor-pointer rounded-2xl bg-secundario/60 px-4 py-2 font-bold">
          {subiendo ? 'Subiendo…' : valor ? 'Cambiar imagen' : 'Subir imagen'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={subir} />
        </label>
        {valor && <button type="button" className="text-sm font-bold text-error underline" onClick={() => onChange(null)}>Quitar</button>}
      </div>
      {error && <p className="text-sm font-bold text-error">{error}</p>}
      {valor && <p className="text-xs text-bosque/70">Tocá <strong>Guardar</strong> abajo para que se vea en la web.</p>}
    </div>
  )
}

function RecorridoEditor({ valor, onGuardado }: { valor: unknown; onGuardado: () => void }) {
  const [lista, setLista] = useState<Tarjeta[]>(() => recorrido(valor))
  const [msg, setMsg] = useState('')
  useEffect(() => setLista(recorrido(valor)), [valor])
  const set = (i: number, k: keyof Tarjeta, v: unknown) => setLista((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const mover = (i: number, d: number) => setLista((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })
  async function guardar() {
    const { error } = await supabase.from('config').upsert({ clave: 'recorrido', valor: lista.filter((t) => t.titulo.trim()), publico: true })
    setMsg(error ? 'Error: ' + error.message : 'Guardado ✓'); if (!error) onGuardado(); setTimeout(() => setMsg(''), 2500)
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-bold">"El recorrido" (tarjetas del inicio)</h2>
      <p className="text-sm text-bosque/70">Se ven en el inicio completo (sin modo Próximamente) si está tildado "Mostrar El recorrido" en Sitio público.</p>
      {lista.map((t, i) => (
        <div key={i} className="space-y-2 rounded-2xl bg-fondo p-3" style={{ borderLeft: `8px solid var(--color-${t.color || 'arcilla'})` }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">Tarjeta {i + 1}</p>
            <div className="flex gap-2 text-sm font-bold">
              <button type="button" className="underline" onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
              <button type="button" className="underline" onClick={() => mover(i, 1)} aria-label="Bajar">↓</button>
              <label className="flex items-center gap-1"><input type="checkbox" className="size-4 accent-bosque" checked={t.visible !== false} onChange={(e) => set(i, 'visible', e.target.checked)} /> Visible</label>
              <button type="button" className="text-error underline" onClick={() => setLista(lista.filter((_, j) => j !== i))}>Quitar</button>
            </div>
          </div>
          <Field label="Línea chica (fecha, horario…)"><Input value={t.etiqueta} onChange={(e) => set(i, 'etiqueta', e.target.value)} /></Field>
          <Field label="Título"><Input value={t.titulo} onChange={(e) => set(i, 'titulo', e.target.value)} /></Field>
          <Field label="Texto"><Textarea rows={2} value={t.texto} onChange={(e) => set(i, 'texto', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Lleva a"><select className="w-full rounded-xl border-2 border-secundario bg-white px-3 py-2" value={t.link} onChange={(e) => set(i, 'link', e.target.value)}>
              {LINKS.map((l) => <option key={l.valor} value={l.valor}>{l.nombre}</option>)}</select></Field>
            <Field label="Color"><select className="w-full rounded-xl border-2 border-secundario bg-white px-3 py-2" value={t.color} onChange={(e) => set(i, 'color', e.target.value)}>
              {COLORES.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}</select></Field>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button variante="suave" onClick={() => setLista([...lista, { etiqueta: '', titulo: '', texto: '', link: '', color: 'arcilla' }])}>+ Tarjeta</Button>
        <Button onClick={guardar}>Guardar recorrido</Button><span className="font-bold">{msg}</span>
      </div>
    </Card>
  )
}
