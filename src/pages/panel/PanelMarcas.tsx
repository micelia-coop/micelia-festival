import { useEffect, useState, type ChangeEvent } from 'react'
import { Alerta, Button, Card, Field, Input, Select, Spinner, Textarea } from '../../components/ui'
import { fechaHora, pesos } from '../../lib/format'
import { rpc, supabase, urlPublica, urlDescarga } from '../../lib/supabase'
import { linkWa, origen } from '../../lib/whatsapp'
import { copiarTexto } from '../../lib/copiar'
import { useConfig } from '../../lib/config'
import { lineas, montoNivel, propuestaCompleta, type NivelTxt, type PropuestaTxt } from '../../lib/propuesta'
import type { Marca, Producto } from '../../lib/types'
import Seguimiento, { COMOS, ESTADOS_SEG, ROLES } from './Seguimiento'

const TIPOS = ['guardiana', 'feriante', 'invitada', 'micelia', 'gastronomia', 'alianza']
const ESTADOS = ['postulada', 'confirmada', 'rechazada'] as const

async function subirImagen(bucket: string, carpeta: string, file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${carpeta}/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || undefined })
  if (error) throw new Error('No se pudo subir la imagen: ' + error.message)
  return path
}

export default function PanelMarcas() {
  const [marcas, setMarcas] = useState<Marca[] | null>(null)
  const [filtro, setFiltro] = useState<(typeof ESTADOS)[number]>('confirmada')
  const [vista, setVista] = useState<'seguimiento' | 'fichas'>('seguimiento')
  const [sel, setSel] = useState<Marca | null>(null)
  const [invitada, setInvitada] = useState<Marca | null>(null)

  const cargar = () => supabase.from('marcas').select('*').order('orden').order('nombre').then(({ data }) => setMarcas((data as Marca[]) ?? []))
  useEffect(() => { cargar() }, [])

  if (sel) return <EditorMarca marca={sel} onVolver={() => { setSel(null); cargar() }} />
  if (invitada) return <InvitacionLista m={invitada} onVolver={() => { setInvitada(null); cargar() }} />
  const conteo = (e: string) => (marcas ?? []).filter((m) => m.estado === e).length

  async function nueva(conRegistro = false) {
    const nombre = prompt(conRegistro ? 'Nombre de la marca a invitar (después ella completa el resto):' : 'Nombre de la marca:')
    if (!nombre) return
    const slug = nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-3)
    const { data, error } = await supabase.from('marcas').insert({ nombre, slug, estado: 'confirmada', participa_festival: true }).select('*').single()
    if (error) { alert(error.message); return }
    const marca = data as Marca
    if (conRegistro) {
      try { setInvitada({ ...marca, registro_token: await rpc<string>('registro_generar', { p_marca_id: marca.id }), registro_abierto: true }) }
      catch (e) { alert((e as Error).message); cargar() }
      return
    }
    setSel(marca)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Marcas aliadas</h1>
        <div className="flex flex-wrap gap-2"><Button onClick={() => nueva(true)}>+ Invitar marca a registrarse</Button><Button variante="suave" onClick={() => nueva(false)}>+ Cargarla yo</Button></div></div>
      <p className="text-sm text-bosque/70"><strong>Invitar:</strong> ponés solo el nombre y le mandás un link privado para que la marca complete sus datos, logo y productos. <strong>Cargarla yo:</strong> completás vos toda la ficha.</p>
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secundario/50 p-1" role="tablist">
        {([['seguimiento', '📋 Seguimiento'], ['fichas', '🗂️ Fichas y herramientas']] as const).map(([v, t]) => (
          <button key={v} role="tab" aria-selected={vista === v} onClick={() => setVista(v)} className={`rounded-xl py-2 font-bold ${vista === v ? 'bg-bosque text-white' : ''}`}>{t}</button>
        ))}
      </div>
      {vista === 'seguimiento' && marcas && (
        <Seguimiento marcas={marcas} onAbrir={setSel} onCambio={(id, c) => setMarcas((ms) => ms && ms.map((x) => (x.id === id ? { ...x, ...c } : x)))} />
      )}
      {vista === 'fichas' && <>
      <InvitarSponsor />
      <FormulariosNivel />
      <ReporteCodigos />
      <EditorPropuesta />
      <div className="flex gap-2">
        {ESTADOS.map((e) => (
          <button key={e} onClick={() => setFiltro(e)} aria-pressed={filtro === e}
            className={`rounded-full px-4 py-2 text-sm font-bold capitalize ${filtro === e ? 'bg-bosque text-white' : 'bg-secundario/60'}`}>
            {{ postulada: 'Postuladas', confirmada: 'Confirmadas', rechazada: 'Rechazadas' }[e]} ({conteo(e)})
          </button>
        ))}
      </div>
      {!marcas ? <Spinner /> : (
        <ul className="grid gap-2 md:grid-cols-2">
          {marcas.filter((m) => m.estado === filtro).map((m) => (
            <li key={m.id}><button className="w-full text-left" onClick={() => setSel(m)}>
              <Card className="!p-4">
                <p className="text-lg font-bold">{m.nombre} <span className="text-sm font-semibold text-bosque/60">· {m.tipo}</span></p>
                <p className="text-sm">{m.rubro ?? 'Sin rubro'} {m.en_guia_regalos && '· 🎁 guía'} {m.participa_festival && '· 🌿 festival'}</p>
                {m.registro_token && <p className="mt-1 text-xs font-bold">{m.registro_completado_at ? '✅ Registro completo' : '⏳ Registro pendiente'}{!m.registro_abierto && ' · link cerrado'}</p>}
                {m.estado === 'postulada' && <p className="mt-1 text-xs text-bosque/70">Postulada {m.created_at ? fechaHora(m.created_at) : ''} · {m.contacto_interno}</p>}
                {m.notas_internas?.match(/^Nivel: (.+)$/m) && <p className="mt-1 text-xs font-bold">Nivel: {m.notas_internas.match(/^Nivel: (.+)$/m)![1]}</p>}
              </Card>
            </button></li>
          ))}
        </ul>
      )}
      </>}
    </div>
  )
}

function EditorMarca({ marca, onVolver }: { marca: Marca; onVolver: () => void }) {
  const [m, setM] = useState<Marca>(marca)
  const [prods, setProds] = useState<Producto[]>([])
  const [msg, setMsg] = useState<{ tipo: 'exito' | 'error'; t: string } | null>(null)
  const set = <K extends keyof Marca>(k: K, v: Marca[K]) => setM((x) => ({ ...x, [k]: v }))

  const cargarProds = () => supabase.from('productos').select('*').eq('marca_id', marca.id).order('orden').then(({ data }) => setProds((data as Producto[]) ?? []))
  useEffect(() => { cargarProds() }, [])

  async function guardar() {
    const { id: _id, created_at: _c, registro_token: _t, registro_abierto: _a, registro_completado_at: _rc, registro_extra: _re, ...campos } = m
    const { error } = await supabase.from('marcas').update(campos).eq('id', m.id)
    setMsg(error ? { tipo: 'error', t: error.message } : { tipo: 'exito', t: 'Marca guardada ✓' })
  }

  async function logo(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    try { const p = await subirImagen('marcas', m.slug, f); set('logo_path', p); await supabase.from('marcas').update({ logo_path: p }).eq('id', m.id) }
    catch (err) { setMsg({ tipo: 'error', t: (err as Error).message }) }
  }

  const [borrar, setBorrar] = useState<'' | 'confirmar' | 'borrando' | string>('')
  async function eliminar() {
    setBorrar('borrando')
    const { data, error } = await supabase.from('marcas').delete().eq('id', m.id).select('id')
    if (error) { setBorrar('Error: ' + error.message); return }
    if (!data || data.length === 0) { setBorrar('Error: no se borró ninguna marca (¿tenés el rol Alianzas o Admin?).'); return }
    onVolver()
  }

  async function nuevoProducto() {
    await supabase.from('productos').insert({ marca_id: m.id, nombre: 'Producto nuevo', orden: prods.length + 1 }); cargarProds()
  }

  return (
    <div className="space-y-5">
      <button onClick={onVolver} className="font-bold underline">← Volver a marcas aliadas</button>
      <h1 className="text-3xl font-bold">{m.nombre}</h1>
      <div className="flex flex-wrap gap-2">
        {ESTADOS.map((e) => (
          <Button key={e} variante={m.estado === e ? 'primario' : 'suave'} onClick={() => set('estado', e)} className="capitalize">{e === 'confirmada' ? '✓ Confirmar' : e === 'rechazada' ? 'Rechazar' : 'Postulada'}</Button>
        ))}
      </div>
      <Card className="grid gap-3 md:grid-cols-2">
        <Field label="Nombre"><Input value={m.nombre} onChange={(e) => set('nombre', e.target.value)} /></Field>
        <Field label="Link (slug)" hint={`/marcas/${m.slug}`}><Input value={m.slug} onChange={(e) => set('slug', e.target.value)} /></Field>
        <Field label="Tipo"><Select value={m.tipo} onChange={(e) => set('tipo', e.target.value)}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Rubro"><Input value={m.rubro ?? ''} onChange={(e) => set('rubro', e.target.value)} /></Field>
        <div className="md:col-span-2"><Field label="Descripción pública"><Textarea value={m.descripcion ?? ''} onChange={(e) => set('descripcion', e.target.value)} /></Field></div>
        <Field label="Instagram"><Input value={m.instagram ?? ''} onChange={(e) => set('instagram', e.target.value)} /></Field>
        <Field label="WhatsApp para pedidos"><Input value={m.whatsapp ?? ''} onChange={(e) => set('whatsapp', e.target.value)} /></Field>
        <Field label="Web"><Input value={m.web ?? ''} onChange={(e) => set('web', e.target.value)} /></Field>
        <Field label="Orden en la guía"><Input type="number" value={m.orden} onChange={(e) => set('orden', Number(e.target.value))} /></Field>
        <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="size-5 accent-bosque" checked={m.en_guia_regalos} onChange={(e) => set('en_guia_regalos', e.target.checked)} /> Aparece en la Guía de regalos</label>
        <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="size-5 accent-bosque" checked={m.participa_festival} onChange={(e) => set('participa_festival', e.target.checked)} /> Participa del festival</label>
        <Field label="Contacto interno (no se publica)"><Input value={m.contacto_interno ?? ''} onChange={(e) => set('contacto_interno', e.target.value)} /></Field>
        <div className="md:col-span-2 mt-2 border-t border-secundario pt-3"><p className="font-bold">Seguimiento de la convocatoria</p></div>
        <Field label="Contacto (nombre)"><Input value={m.contacto_nombre ?? ''} onChange={(e) => set('contacto_nombre', e.target.value || null)} /></Field>
        <Field label="Instagram, WhatsApp o mail"><Input value={m.contacto_via ?? ''} onChange={(e) => set('contacto_via', e.target.value || null)} /></Field>
        <Field label="Rol"><Select value={m.rol ?? ''} onChange={(e) => set('rol', e.target.value || null)}><option value="">—</option>{[...new Set([...ROLES, ...(m.rol ? [m.rol] : [])])].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Nivel sugerido"><Input value={m.nivel_sugerido ?? ''} onChange={(e) => set('nivel_sugerido', e.target.value || null)} /></Field>
        <Field label="Quién la contacta"><Input list="lista-responsables-ed" value={m.responsable ?? ''} onChange={(e) => set('responsable', e.target.value || null)} />
          <datalist id="lista-responsables-ed">{['Vane', 'Jess', 'Estefi', 'Ludmi', 'Den'].map((p) => <option key={p} value={p} />)}</datalist></Field>
        <Field label="Cómo"><Select value={m.como ?? ''} onChange={(e) => set('como', e.target.value || null)}><option value="">—</option>{[...new Set([...COMOS, ...(m.como ? [m.como] : [])])].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Fecha del 1.er contacto"><Input type="date" value={m.primer_contacto ?? ''} onChange={(e) => set('primer_contacto', e.target.value || null)} /></Field>
        <Field label="Estado"><Select value={m.seguimiento_estado ?? 'Por contactar'} onChange={(e) => set('seguimiento_estado', e.target.value)}>{[...new Set([...ESTADOS_SEG, ...(m.seguimiento_estado ? [m.seguimiento_estado] : [])])].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Próximo paso"><Textarea rows={2} value={m.proximo_paso ?? ''} onChange={(e) => set('proximo_paso', e.target.value || null)} /></Field>
        <Field label="Fecha de seguimiento"><Input type="date" value={m.seguimiento_fecha ?? ''} onChange={(e) => set('seguimiento_fecha', e.target.value || null)} /></Field>
        <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="size-5 accent-bosque" checked={!!m.pago} onChange={(e) => set('pago', e.target.checked)} /> Pagó (Semilla: rindió las 3 entradas)</label>
        <Field label="Notas internas"><Textarea value={m.notas_internas ?? ''} onChange={(e) => set('notas_internas', e.target.value)} /></Field>
        <div className="flex items-center gap-3">
          {m.logo_path && <img src={urlPublica('marcas', m.logo_path)} alt="" className="size-16 rounded-2xl bg-white object-contain p-1 ring-1 ring-secundario" />}
          <label className="cursor-pointer rounded-2xl bg-secundario/60 px-4 py-3 font-bold">{m.logo_path ? 'Cambiar logo' : 'Subir logo'}<input type="file" accept="image/*" className="sr-only" onChange={logo} /></label>
          {m.logo_path && <a href={urlDescarga('marcas', m.logo_path, m.nombre)} download className="rounded-2xl bg-bosque px-4 py-3 font-bold text-white">⬇️ Descargar logo</a>}
        </div>
      </Card>
      <ConfirmarLugar m={m} onCambio={(c) => setM((x) => ({ ...x, ...c }))} />
      <RegistroPrivado m={m} onCambio={(c) => setM((x) => ({ ...x, ...c }))} />
      <CodigosMarca marcaId={m.id} nombre={m.nombre} />
      {msg && <Alerta tipo={msg.tipo}>{msg.t}</Alerta>}
      <Button grande onClick={guardar}>Guardar marca</Button>

      <Card className="space-y-2 ring-error/40">
        <h2 className="text-lg font-bold">Eliminar marca</h2>
        <p className="text-sm">Borra la marca y todos sus productos. No se puede deshacer. Si solo no va a participar, podés marcarla como <strong>Rechazada</strong>.</p>
        {borrar === '' && <Button variante="peligro" onClick={() => setBorrar('confirmar')}>Eliminar {m.nombre}</Button>}
        {borrar === 'confirmar' && (
          <div className="space-y-2 rounded-2xl bg-error/10 p-3">
            <p className="font-bold">¿Seguro? Se borra “{m.nombre}” con todos sus productos.</p>
            <div className="flex flex-wrap gap-2">
              <Button variante="peligro" onClick={eliminar}>Sí, eliminar</Button>
              <Button variante="borde" onClick={() => setBorrar('')}>Cancelar</Button>
            </div>
          </div>
        )}
        {borrar === 'borrando' && <p className="font-bold">Eliminando…</p>}
        {borrar.startsWith('Error') && (
          <div className="space-y-2"><Alerta tipo="error">{borrar}</Alerta><Button variante="borde" onClick={() => setBorrar('')}>Volver a intentar</Button></div>
        )}
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-2xl font-bold">Productos</h2><Button variante="suave" onClick={nuevoProducto}>+ Producto</Button></div>
        {prods.map((p) => <EditorProducto key={p.id} p={p} slug={m.slug} onCambio={cargarProds} />)}
      </section>
    </div>
  )
}

function EditorProducto({ p: inicial, slug, onCambio }: { p: Producto; slug: string; onCambio: () => void }) {
  const [p, setP] = useState(inicial)
  const [ok, setOk] = useState('')
  const set = <K extends keyof Producto>(k: K, v: Producto[K]) => setP((x) => ({ ...x, [k]: v }))
  async function guardar() {
    const { id: _id, marca_id: _m, ...c } = p
    const { error } = await supabase.from('productos').update(c).eq('id', p.id)
    setOk(error ? error.message : 'Guardado ✓'); setTimeout(() => setOk(''), 2000)
  }
  async function foto(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    const path = await subirImagen('productos', slug, f); set('foto_path', path)
    await supabase.from('productos').update({ foto_path: path }).eq('id', p.id)
  }
  async function borrar() { if (confirm(`¿Borrar "${p.nombre}"?`)) { await supabase.from('productos').delete().eq('id', p.id); onCambio() } }
  const chk = (k: 'disp_previa' | 'disp_festival' | 'disp_post' | 'agregable_a_bolsa' | 'activo', t: string) => (
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-bosque" checked={p[k]} onChange={(e) => set(k, e.target.checked)} /> {t}</label>
  )
  return (
    <Card className="!p-4 space-y-2">
      <div className="grid gap-2 md:grid-cols-[2fr_1fr]">
        <Input value={p.nombre} onChange={(e) => set('nombre', e.target.value)} aria-label="Nombre del producto" />
        <Input type="number" placeholder="Precio" value={p.precio ?? ''} onChange={(e) => set('precio', e.target.value === '' ? null : Number(e.target.value))} aria-label="Precio" />
      </div>
      <Textarea rows={2} placeholder="Descripción" value={p.descripcion ?? ''} onChange={(e) => set('descripcion', e.target.value)} />
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {chk('disp_previa', 'Antes')}{chk('disp_festival', 'En el festival')}{chk('disp_post', 'Después')}
        {chk('agregable_a_bolsa', 'Extra de la Bolsa Celestial')}{chk('activo', 'Visible')}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {p.foto_path && <img src={urlPublica('productos', p.foto_path)} alt="" className="size-12 rounded-xl object-cover" />}
        <label className="cursor-pointer rounded-2xl bg-secundario/60 px-3 py-2 text-sm font-bold">Foto<input type="file" accept="image/*" className="sr-only" onChange={foto} /></label>
        <Button onClick={guardar} className="!py-2">Guardar</Button>
        <Button variante="borde" onClick={borrar} className="!py-2">Borrar</Button>
        <span className="text-sm font-bold">{ok}</span>
        {p.precio != null && <span className="ml-auto text-sm">{pesos(p.precio)}</span>}
      </div>
    </Card>
  )
}

const EXTRA_TXT: Record<string, string> = {
  contacto_nombre: 'Contacto', contacto_whatsapp: 'WhatsApp de contacto', contacto_email: 'Email de contacto',
  canje_oferta: 'Ofrece para el canje', medios_pago: 'Medios de pago', necesidades: 'Necesita para el puesto', comentarios: 'Comentarios',
}

function RegistroPrivado({ m, onCambio }: { m: Marca; onCambio: (c: Partial<Marca>) => void }) {
  const [msg, setMsg] = useState('')
  const url = m.registro_token ? `${origen()}/registro/${m.registro_token}` : ''
  const contacto = m.registro_extra?.contacto_whatsapp || m.whatsapp
  const texto = textoInvitacion(m.nombre, url)

  async function generar() {
    try { onCambio({ registro_token: await rpc<string>('registro_generar', { p_marca_id: m.id }), registro_abierto: true }) }
    catch (e) { setMsg((e as Error).message) }
  }
  async function cerrar() {
    if (!confirm('¿Cerrar el link? La marca ya no va a poder editar sus datos (lo podés volver a abrir).')) return
    try { await rpc('registro_cerrar', { p_marca_id: m.id }); onCambio({ registro_abierto: false }) } catch (e) { setMsg((e as Error).message) }
  }
  const copiar = async () => { setMsg(await copiarTexto(url) ? 'Link copiado ✓ Ya lo podés pegar.' : 'Tu navegador no dejó copiar: tocá el link de arriba, seleccionalo y copialo a mano.'); setTimeout(() => setMsg(''), 4000) }

  return (
    <Card className="space-y-3" acento="var(--color-arcilla)">
      <h2 className="text-xl font-bold">Link de registro para la marca</h2>
      {!m.registro_token || !m.registro_abierto ? (
        <>
          <p className="text-sm">{m.registro_token ? 'El link está cerrado: la marca no puede editar.' : 'Generá un link para que la marca complete sus datos, logo y productos.'}</p>
          <Button onClick={generar}>{m.registro_token ? 'Reabrir link' : 'Generar link de registro'}</Button>
        </>
      ) : (
        <>
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()}
          aria-label="Link de registro" className="w-full rounded-xl bg-fondo p-3 font-mono text-xs" />
          <div className="flex flex-wrap gap-2">
            <a href={linkWa(contacto, texto)} target="_blank" rel="noreferrer" className="rounded-2xl bg-exito px-4 py-3 font-bold text-white">📲 Enviar por WhatsApp</a>
            <Button variante="suave" onClick={copiar}>Copiar link</Button>
            <Button variante="borde" onClick={cerrar}>Cerrar link</Button>
          </div>
        </>
      )}
      <p className="text-sm font-bold">{m.registro_completado_at ? `✅ Completado el ${fechaHora(m.registro_completado_at)}` : m.registro_token ? '⏳ Todavía no lo completó' : ''}</p>
      {m.registro_extra && Object.keys(m.registro_extra).length > 0 && (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {Object.entries(m.registro_extra).map(([k, v]) => (
            <div key={k} className="rounded-xl bg-fondo p-3"><dt className="font-bold">{EXTRA_TXT[k] ?? k}</dt><dd className="whitespace-pre-line">{v}</dd></div>
          ))}
        </dl>
      )}
      {msg && <p className="text-sm font-bold">{msg}</p>}
    </Card>
  )
}

const textoInvitacion = (nombre: string, url: string) =>
  `¡Hola! 🌿 Te compartimos el link para completar el registro de ${nombre} en el Festival de Solsticio de Micelia: ${url}\n\nAhí podés cargar tus datos, logo y productos. Podés volver a entrar y editarlo cuando quieras.`

function InvitacionLista({ m, onVolver }: { m: Marca; onVolver: () => void }) {
  const [copiado, setCopiado] = useState<'' | 'si' | 'no'>('')
  const url = `${origen()}/registro/${m.registro_token}`
  const copiar = async () => { setCopiado(await copiarTexto(url) ? 'si' : 'no'); setTimeout(() => setCopiado(''), 4000) }
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <button onClick={onVolver} className="font-bold underline">← Volver a marcas aliadas</button>
      <Card className="space-y-4" acento="var(--color-arcilla)">
        <h1 className="text-2xl font-bold">Link listo para {m.nombre} 🌿</h1>
        <p>Mandáselo a la marca: con ese link completa sus datos, logo y productos. Cuando lo complete, te llega un aviso por mail y la ves como <strong>✅ Registro completo</strong>.</p>
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()}
          aria-label="Link de registro" className="w-full rounded-xl bg-fondo p-3 font-mono text-xs" />
        <div className="flex flex-col gap-2 sm:flex-row">
          <a href={linkWa(null, textoInvitacion(m.nombre, url))} target="_blank" rel="noreferrer"
            className="rounded-2xl bg-exito px-5 py-3 text-center font-bold text-white">📲 Enviar por WhatsApp</a>
          <Button variante="suave" onClick={copiar}>{copiado === 'si' ? '¡Copiado!' : 'Copiar link'}</Button>
        </div>
        {copiado === 'si' && <p className="text-sm font-bold text-exito">Link copiado ✓ Ya lo podés pegar en WhatsApp.</p>}
        {copiado === 'no' && <p className="text-sm font-bold text-error">Tu navegador no dejó copiar: tocá el link de arriba, seleccionalo y copialo a mano.</p>}
        <p className="text-sm text-bosque/70">Si lo necesitás de nuevo, entrá a la marca en la lista: el link queda guardado ahí.</p>
      </Card>
      <Button variante="borde" onClick={onVolver}>Listo, volver a la lista</Button>
    </div>
  )
}

function InvitarSponsor() {
  const { config } = useConfig()
  const [nombre, setNombre] = useState('')
  const [proyecto, setProyecto] = useState('')
  const [copiado, setCopiado] = useState<'' | 'si' | 'no'>('')
  const url = `${origen()}/marcas-aliadas`
  const mensaje = propuestaCompleta(config.propuesta).mensaje_invitacion
    .replace(/\{nombre\}/g, nombre.trim()).replace(/Hola \./, 'Hola.')
    .replace(/\{proyecto\}/g, proyecto.trim() || 'tu proyecto')
    .replace(/\{link\}/g, url)
  const copiar = async () => { setCopiado(await copiarTexto(mensaje) ? 'si' : 'no'); setTimeout(() => setCopiado(''), 4000) }
  return (
    <details className="rounded-3xl bg-superficie p-4 ring-1 ring-secundario/60">
      <summary className="cursor-pointer text-lg font-bold">💌 Invitar a ser sponsor (mensaje + propuesta)</summary>
      <div className="mt-3 space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Nombre de la persona" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre de la persona" />
          <Input placeholder="Su proyecto o marca" value={proyecto} onChange={(e) => setProyecto(e.target.value)} aria-label="Proyecto o marca" />
        </div>
        <Textarea rows={8} readOnly value={mensaje} aria-label="Mensaje" onFocus={(e) => e.currentTarget.select()} />
        <div className="flex flex-wrap gap-2">
          <a href={linkWa(null, mensaje)} target="_blank" rel="noreferrer" className="rounded-2xl bg-exito px-4 py-3 font-bold text-white">📲 Enviar por WhatsApp</a>
          <Button variante="suave" onClick={copiar}>{copiado === 'si' ? '¡Copiado!' : 'Copiar mensaje'}</Button>
          <a href="/marcas-aliadas" target="_blank" rel="noreferrer" className="self-center text-sm font-bold underline">Ver la propuesta ↗</a>
        </div>
        {copiado === 'no' && <p className="text-sm font-bold text-error">Tu navegador no dejó copiar: tocá el mensaje, seleccionalo y copialo a mano.</p>}
      </div>
    </details>
  )
}

type CampoP = { k: keyof PropuestaTxt; label: string; largo?: boolean; hint?: string }
const CAMPOS_P: { titulo: string; campos: CampoP[] }[] = [
  { titulo: 'Encabezado', campos: [
    { k: 'kicker', label: 'Línea chica de arriba' }, { k: 'titulo', label: 'Título' }, { k: 'subtitulo', label: 'Fecha y lugar' },
  ] },
  { titulo: 'Presentación', campos: [
    { k: 'intro', label: 'Texto de presentación', largo: true, hint: 'Para negrita: **así**' },
    { k: 'manana_titulo', label: 'Tarjeta 1 · título' }, { k: 'manana_texto', label: 'Tarjeta 1 · texto' },
    { k: 'tarde_titulo', label: 'Tarjeta 2 · título' }, { k: 'tarde_texto', label: 'Tarjeta 2 · texto' },
    { k: 'invitacion', label: 'Texto antes de los niveles', largo: true },
    { k: 'niveles_titulo', label: 'Título de los niveles' },
  ] },
  { titulo: 'Stand y lo que brinda Micelia', campos: [
    { k: 'stand_titulo', label: 'Título de la lista del stand' }, { k: 'stand_traer', label: 'Qué traer', largo: true, hint: 'Un ítem por renglón' },
    { k: 'brinda_titulo', label: 'Título de lo que brinda Micelia' }, { k: 'brinda', label: 'Lo que brinda Micelia', largo: true, hint: 'Un ítem por renglón' },
    { k: 'lluvia', label: 'Aviso (lluvia)', hint: 'Vacío = no se muestra' }, { k: 'marcas_titulo', label: 'Título sobre las fichas de marcas' },
  ] },
  { titulo: 'Cierre', campos: [
    { k: 'cta_titulo', label: 'Título' }, { k: 'cta_texto', label: 'Texto', largo: true }, { k: 'cta_boton', label: 'Botón' }, { k: 'cta_dudas', label: 'Texto sobre los íconos' },
  ] },
  { titulo: 'Pago de los niveles (Raíz y Copa)', campos: [
    { k: 'pago_alias', label: 'Alias para transferir', hint: 'Ej: miceliacoop.mp' }, { k: 'pago_plazo', label: 'Plazo para pagar', hint: 'Ej: 24 hs' },
    { k: 'pago_texto', label: 'Indicaciones', largo: true },
  ] },
  { titulo: '📜 "Lo más importante para nosotras" (mail de confirmación, igual para todos)', campos: [
    { k: 'acuerdo', label: 'Puntos del acuerdo', largo: true, hint: 'Un punto por renglón. Escribí {codigo} donde va el código de descuento de cada marca: se completa solo. Los bloques de cada nivel se editan más abajo, en Niveles → "Para el mail".' },
  ] },
  { titulo: 'Mensaje de invitación (WhatsApp)', campos: [
    { k: 'mensaje_invitacion', label: 'Mensaje', largo: true, hint: 'Usá {nombre}, {proyecto} y {link}: se reemplazan solos' },
  ] },
]

function EditorPropuesta() {
  const { config, recargar } = useConfig()
  const [t, setT] = useState<PropuestaTxt>(() => propuestaCompleta(config.propuesta))
  const [msg, setMsg] = useState<{ tipo: 'exito' | 'error'; t: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => { setT(propuestaCompleta(config.propuesta)) }, [config.propuesta])
  const set = (k: keyof PropuestaTxt, v: string) => setT((x) => ({ ...x, [k]: v }))
  const setNivel = (i: number, k: keyof NivelTxt, v: string) => setT((x) => ({ ...x, niveles: x.niveles.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }))

  async function guardar() {
    setGuardando(true); setMsg(null)
    const { error } = await supabase.from('config').upsert({ clave: 'propuesta', valor: t, publico: true })
    setGuardando(false)
    if (error) setMsg({ tipo: 'error', t: /row-level|permission/i.test(error.message) ? 'No tenés permiso para guardar estos textos todavía (falta un paso en Supabase).' : error.message })
    else { setMsg({ tipo: 'exito', t: 'Guardado ✓ Ya se ve en la web.' }); recargar() }
  }

  return (
    <details className="rounded-3xl bg-superficie p-4 ring-1 ring-secundario/60">
      <summary className="cursor-pointer text-lg font-bold">✏️ Textos de la propuesta (página "Marcas aliadas")</summary>
      <div className="mt-4 space-y-5">
        <a href="/marcas-aliadas" target="_blank" rel="noreferrer" className="text-sm font-bold underline">Ver la página ↗</a>
        <fieldset className="space-y-3 rounded-2xl bg-fondo p-4">
          <legend className="px-1 font-bold">Estado de la convocatoria</legend>
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" className="size-5 accent-bosque" checked={t.convocatoria === 'cerrada'}
              onChange={(e) => setT((x) => ({ ...x, convocatoria: e.target.checked ? 'cerrada' : 'abierta' }))} />
            Convocatoria cerrada: la página muestra solo las marcas aliadas
          </label>
          <Field label="Texto debajo del título (con la convocatoria cerrada)">
            <Textarea rows={2} value={t.cerrada_texto} onChange={(e) => set('cerrada_texto', e.target.value)} /></Field>
        </fieldset>
        {CAMPOS_P.map((g) => (
          <fieldset key={g.titulo} className="space-y-3 rounded-2xl bg-fondo p-4">
            <legend className="px-1 font-bold">{g.titulo}</legend>
            {g.campos.map((c) => (
              <Field key={c.k} label={c.label} hint={c.hint}>
                {c.largo ? <Textarea rows={c.k === 'mensaje_invitacion' ? 7 : 4} value={String(t[c.k] ?? '')} onChange={(e) => set(c.k, e.target.value)} />
                  : <Input value={String(t[c.k] ?? '')} onChange={(e) => set(c.k, e.target.value)} />}
              </Field>
            ))}
          </fieldset>
        ))}
        <fieldset className="space-y-3 rounded-2xl bg-fondo p-4">
          <legend className="px-1 font-bold">Niveles</legend>
          {t.niveles.map((n, i) => (
            <div key={i} className="space-y-2 rounded-2xl bg-white p-3">
              <p className="font-bold">{['🌱', '🌿', '🌳'][i]} Nivel {i + 1}</p>
              <Field label="Nombre"><Input value={n.nombre} onChange={(e) => setNivel(i, 'nombre', e.target.value)} /></Field>
              <Field label="Monto a pagar ($)" hint="Solo el número, ej: 15000. Vacío = este nivel no paga (no se piden datos de pago)"><Input inputMode="numeric" value={n.monto ?? ''} onChange={(e) => setNivel(i, 'monto', e.target.value.replace(/\D/g, ''))} /></Field>
              <Field label="Para quién es"><Input value={n.para} onChange={(e) => setNivel(i, 'para', e.target.value)} /></Field>
              <Field label="Aportás" hint="Un ítem por renglón"><Textarea rows={3} value={n.aportas} onChange={(e) => setNivel(i, 'aportas', e.target.value)} /></Field>
              <Field label="Recibís de Micelia" hint="Un ítem por renglón"><Textarea rows={4} value={n.recibis} onChange={(e) => setNivel(i, 'recibis', e.target.value)} /></Field>
              <Field label="Nota (opcional)" hint="Ej: horario de presencia"><Input value={n.nota} onChange={(e) => setNivel(i, 'nota', e.target.value)} /></Field>
              <p className="pt-2 text-sm font-bold">📩 Para el mail de acuerdo (no se ve en la web)</p>
              <Field label="Te comprometés a" hint="Un ítem por renglón"><Textarea rows={5} value={n.mail_compromiso ?? ''} onChange={(e) => setNivel(i, 'mail_compromiso', e.target.value)} /></Field>
              <Field label="Recibís de Micelia (mail)" hint="Un ítem por renglón"><Textarea rows={5} value={n.mail_recibis ?? ''} onChange={(e) => setNivel(i, 'mail_recibis', e.target.value)} /></Field>
            </div>
          ))}
        </fieldset>
        {msg && <Alerta tipo={msg.tipo}>{msg.t}</Alerta>}
        <div className="sticky bottom-3"><Button grande disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar textos de la propuesta'}</Button></div>
      </div>
    </details>
  )
}

function FormulariosNivel() {
  const { config } = useConfig()
  const p = propuestaCompleta(config.propuesta)
  const [nombre, setNombre] = useState('')
  const [copiado, setCopiado] = useState('')
  const slugs = ['semilla', 'raiz', 'copa']
  return (
    <details className="rounded-3xl bg-superficie p-4 ring-1 ring-secundario/60">
      <summary className="cursor-pointer text-lg font-bold">📝 Formularios por nivel (para marcas con las que ya hablaste)</summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm text-bosque/80">Cada link abre un formulario solo para ese nivel. Lo que completen llega a <strong>Postuladas</strong> con el nivel y sus respuestas, y te llega el aviso por mail.</p>
        <Input placeholder="Nombre de la persona (para el mensaje, opcional)" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre de la persona" />
        {p.niveles.map((n, i) => {
          const url = `${origen()}/postular/${slugs[i]}`
          const msj = `¡Hola${nombre.trim() ? ' ' + nombre.trim() : ''}! 🌿 Como charlamos, te paso el formulario para sumarte al Festival de Solsticio como nivel ${n.nombre}: ${url}\n\nCualquier duda me escribís.`
          return (
            <div key={i} className="space-y-2 rounded-2xl bg-fondo p-3">
              <p className="font-bold">{['🌱', '🌿', '🌳'][i]} Nivel {n.nombre}</p>
              <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={`Link nivel ${n.nombre}`} className="w-full rounded-xl bg-white p-2 font-mono text-xs" />
              <div className="flex flex-wrap gap-2">
                <a href={linkWa(null, msj)} target="_blank" rel="noreferrer" className="rounded-2xl bg-exito px-4 py-2 text-sm font-bold text-white">📲 Enviar por WhatsApp</a>
                <Button variante="suave" className="!py-2 text-sm" onClick={async () => { setCopiado(await copiarTexto(url) ? slugs[i] : 'error'); setTimeout(() => setCopiado(''), 3000) }}>
                  {copiado === slugs[i] ? '¡Copiado!' : 'Copiar link'}
                </Button>
                <a href={`/postular/${slugs[i]}`} target="_blank" rel="noreferrer" className="self-center text-sm font-bold underline">Ver ↗</a>
              </div>
            </div>
          )
        })}
        {copiado === 'error' && <p className="text-sm font-bold text-error">Tu navegador no dejó copiar: tocá el link, seleccionalo y copialo a mano.</p>}
      </div>
    </details>
  )
}

type Codigo = { id: string; codigo: string; marca: string | null; pct: number; activo: boolean; pedidos_pagados: number; entradas: number; total_vendido: number; total_descontado: number }

function ReporteCodigos() {
  const [lista, setLista] = useState<Codigo[] | null>(null)
  const cargar = () => rpc<Codigo[]>('reporte_codigos').then(setLista).catch(() => setLista([]))
  return (
    <details className="rounded-3xl bg-superficie p-4 ring-1 ring-secundario/60" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) cargar() }}>
      <summary className="cursor-pointer text-lg font-bold">📊 Ventas por código de descuento</summary>
      <div className="mt-3 overflow-x-auto">
        {!lista ? <Spinner /> : lista.length === 0 ? <p className="text-sm">Todavía no hay códigos. Se crean adentro de cada marca.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-secundario"><th className="py-2 pr-2">Código</th><th className="pr-2">Marca</th><th className="pr-2">%</th><th className="pr-2">Entradas</th><th className="pr-2">Vendido</th><th>Descontado</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className={`border-b border-secundario/50 ${c.activo ? '' : 'opacity-50'}`}>
                  <td className="py-2 pr-2 font-mono font-bold">{c.codigo}</td><td className="pr-2">{c.marca ?? '—'}</td><td className="pr-2">{Number(c.pct)}%</td>
                  <td className="pr-2">{c.entradas}</td><td className="pr-2">{pesos(Number(c.total_vendido))}</td><td>{pesos(Number(c.total_descontado))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-bosque/70">Cuenta solo pedidos pagados.</p>
      </div>
    </details>
  )
}

function CodigosMarca({ marcaId, nombre }: { marcaId: string; nombre: string }) {
  const [codigos, setCodigos] = useState<{ id: string; codigo: string; pct: number; activo: boolean }[]>([])
  const [nuevo, setNuevo] = useState(nombre.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '').slice(0, 14))
  const [pct, setPct] = useState('0')
  const [msg, setMsg] = useState('')
  const cargar = () => supabase.from('codigos_descuento').select('id,codigo,pct,activo').eq('marca_id', marcaId).order('created_at').then(({ data }) => setCodigos((data as typeof codigos) ?? []))
  useEffect(() => { cargar() }, [marcaId])

  async function crear() {
    const c = nuevo.trim().toUpperCase().replace(/\s+/g, '')
    if (!/^[A-Z0-9_-]{3,20}$/.test(c)) { setMsg('El código tiene que tener entre 3 y 20 letras o números, sin espacios.'); return }
    const { error } = await supabase.from('codigos_descuento').insert({ codigo: c, marca_id: marcaId, pct: Number(pct.replace(',', '.')) || 0 })
    setMsg(error ? (/duplicate|unique/i.test(error.message) ? 'Ese código ya existe: elegí otro.' : error.message) : 'Código creado ✓')
    if (!error) cargar()
  }
  const cambiar = async (id: string, c: Record<string, unknown>) => { await supabase.from('codigos_descuento').update(c).eq('id', id); cargar() }

  return (
    <Card className="space-y-3" acento="var(--color-lavanda)">
      <h2 className="text-xl font-bold">Códigos de descuento para entradas</h2>
      <p className="text-sm text-bosque/80">La marca lo comparte con su comunidad; quien compra entradas lo ingresa al pagar. Con 0% sirve igual para saber cuánto vendió cada marca.</p>
      {codigos.map((c) => (
        <div key={c.id} className={`flex flex-wrap items-center gap-2 rounded-2xl bg-fondo p-3 ${c.activo ? '' : 'opacity-60'}`}>
          <span className="font-mono text-lg font-bold">{c.codigo}</span>
          <label className="flex items-center gap-1 text-sm">%
            <input type="number" min={0} max={100} defaultValue={Number(c.pct)} className="w-20 rounded-lg border-2 border-secundario px-2 py-1"
              onBlur={(e) => Number(e.target.value) !== Number(c.pct) && cambiar(c.id, { pct: Number(e.target.value) || 0 })} aria-label={`Porcentaje de ${c.codigo}`} />
          </label>
          <Button variante={c.activo ? 'suave' : 'exito'} className="!py-1 text-sm" onClick={() => cambiar(c.id, { activo: !c.activo })}>{c.activo ? 'Desactivar' : 'Activar'}</Button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Código nuevo"><Input value={nuevo} onChange={(e) => setNuevo(e.target.value.toUpperCase())} className="font-mono" /></Field>
        <Field label="% descuento"><Input type="number" min={0} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className="!w-24" /></Field>
        <Button onClick={crear}>Crear código</Button>
      </div>
      {msg && <p className="text-sm font-bold">{msg}</p>}
    </Card>
  )
}

function ConfirmarLugar({ m, onCambio }: { m: Marca; onCambio: (c: Partial<Marca>) => void }) {
  const { config } = useConfig()
  const p = propuestaCompleta(config.propuesta)
  const sugerido = p.niveles.find((n) => (m.nivel_sugerido ?? '').toLowerCase().includes(n.nombre.toLowerCase()))?.nombre ?? p.niveles[2]?.nombre ?? ''
  const emailConocido = m.registro_extra?.contacto_email
    || [m.contacto_via, m.contacto_interno].map((x) => x?.match(/[^\s@·]+@[^\s@·]+\.[^\s@·]+/)?.[0]).find(Boolean) || ''
  const [nivel, setNivel] = useState(sugerido)
  const [email, setEmail] = useState(emailConocido)
  const [personal, setPersonal] = useState('')
  const [codigos, setCodigos] = useState<string[] | null>(null)
  useEffect(() => {
    supabase.from('codigos_descuento').select('codigo').eq('marca_id', m.id).eq('activo', true).order('created_at')
      .then(({ data }) => setCodigos((data ?? []).map((x: { codigo: string }) => x.codigo)))
  }, [m.id])
  const [estado, setEstado] = useState<'' | 'enviando' | string>('')
  const n = p.niveles.find((x) => x.nombre === nivel)
  const monto = n ? montoNivel(n) : null

  async function enviar() {
    if (!n) return
    setEstado('enviando')
    const conStand = /stand/i.test(n.recibis)
    const codigo = codigos?.[0] ?? null
    const acuerdo = lineas(p.acuerdo ?? '').map((x) => x.replace(/\s*\{codigo\}/g, codigo ? ' ' + codigo : ''))
    const datos = { nivel: n.nombre, aportas: lineas(n.mail_compromiso || n.aportas), recibis: lineas(n.mail_recibis || n.recibis), nota: n.nota || null,
      monto, alias: p.pago_alias, plazo: p.pago_plazo, acuerdo, codigo,
      ...(conStand ? { stand_titulo: p.stand_titulo, stand_traer: lineas(p.stand_traer), brinda_titulo: p.brinda_titulo, brinda: lineas(p.brinda) } : {}),
      lluvia: p.lluvia || null, tiene_logo: !!m.logo_path, personal: personal.trim() || null }
    const { error } = await supabase.rpc('confirmar_marca', { p_marca: m.id, p_email: email.trim(), p_datos: datos })
    if (error) { setEstado('Error: ' + error.message); return }
    onCambio({ seguimiento_estado: 'Confirmada', estado: 'confirmada', participa_festival: true, nivel_sugerido: m.nivel_sugerido || n.nombre,
      confirmada_at: new Date().toISOString(), recordatorio_at: null })
    setEstado(`Listo ✓ Le enviamos el mail a ${email.trim()} y quedó como Confirmada.`)
  }

  return (
    <Card className="space-y-3" acento="var(--color-exito)">
      <h2 className="text-xl font-bold">✅ Confirmar lugar y enviar mail</h2>
      <p className="text-sm text-bosque/80">Le llega el mail <strong>"Tu lugar en el Festival de Micelia 🌿 acuerdo y próximos pasos"</strong>: su nivel, lo que se compromete y recibe, lo más importante (con su código), cómo confirmar y, si tiene stand, qué traer. La marca queda como <strong>Confirmada</strong>.</p>
      <p className="text-sm text-bosque/80">💳 Raíz y Copa confirman pagando (alias {p.pago_alias}, {p.pago_plazo}) y mandando el comprobante; si a las 36 hs no tiene tildado <strong>Pagó</strong>, le llega un recordatorio automático (una sola vez). 🌱 Semilla confirma respondiendo OK y vendiendo las 3 entradas hasta el 18/12.</p>
      {codigos && <p className={`text-sm font-bold ${codigos.length ? '' : 'text-error'}`}>{codigos.length ? `🎟️ Código que va en el mail: ${codigos[0]}` : '⚠️ Esta marca no tiene código de descuento: crealo abajo antes de mandar el mail.'}</p>}
      {m.confirmada_at && <p className="text-sm">📩 Mail enviado el {fechaHora(m.confirmada_at)}{m.recordatorio_at ? ` · recordatorio enviado el ${fechaHora(m.recordatorio_at)}` : m.pago ? ' · ya figura Pagó ✓' : ''}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nivel"><Select value={nivel} onChange={(e) => setNivel(e.target.value)}>{p.niveles.map((x) => <option key={x.nombre}>{x.nombre}</option>)}</Select></Field>
        <Field label="Email de la marca"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="marca@mail.com" /></Field>
      </div>
      <Field label="Mensaje personal para esta marca (opcional)" hint="Aparece al principio del mail, después del saludo. Ej: un agradecimiento, un acuerdo puntual, el horario de su actividad…">
        <Textarea rows={3} value={personal} onChange={(e) => setPersonal(e.target.value)} placeholder="Vacío = el mail va con el texto de siempre" /></Field>
      {n && <p className="text-sm"><strong>Aporte:</strong> {lineas(n.aportas).join(' · ')}{monto ? <> · <strong>a pagar {monto}</strong></> : ' · sin pago'}</p>}
      <Button disabled={estado === 'enviando' || !email.trim()} onClick={enviar}>{estado === 'enviando' ? 'Enviando…' : '📩 Confirmar lugar y enviar mail'}</Button>
      {estado && estado !== 'enviando' && <p className={`text-sm font-bold ${estado.startsWith('Error') ? 'text-error' : 'text-exito'}`}>{estado}</p>}
      <p className="text-xs text-bosque/70">Cuando llegue el comprobante (o, si es Semilla, cuando vendió las 3 entradas), tildá <strong>Pagó</strong> acá o en Seguimiento.</p>
    </Card>
  )
}
