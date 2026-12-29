import { useEffect, useMemo, useState } from 'react'
import { Alerta, Badge, Button, Card, Input, Select, Spinner } from '../../components/ui'
import { CLUB_ESTADO, clubCompleto, motivoCerrado, pesosClub, type ClubEstado } from '../../lib/club'
import { useConfig } from '../../lib/config'
import { descargarCsv } from '../../lib/csv'
import { fechaHora } from '../../lib/format'
import { mensajeError, rpc, supabase } from '../../lib/supabase'
import { linkWa } from '../../lib/whatsapp'

type Reserva = {
  id: string; codigo: string; token: string; nombre: string; email: string; whatsapp: string; monto: number; estado: ClubEstado
  comprobante_path: string | null; comprobante_at: string | null; consentimiento_texto: string; consentimiento_at: string
  notas: string | null; validado_por: string | null; validado_at: string | null; devolucion_pedida_at: string | null; created_at: string
}

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Evita que la planilla lea un dato escrito por el público como fórmula. */
const seguro = (v: unknown) => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s }
const waPagada = (r: Reserva) => linkWa(r.whatsapp,
  `¡Hola ${r.nombre.split(' ')[0]}! 🌿 Recibimos tu pago. Tu lugar en Universa Club está reservado. Tu código es ${r.codigo}.`)

export default function PanelClub() {
  const { config } = useConfig()
  const [lista, setLista] = useState<Reserva[] | null>(null)
  const [equipo, setEquipo] = useState<Record<string, string>>({})
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<ClubEstado | ''>('')
  const [ocupado, setOcupado] = useState('')
  const [msg, setMsg] = useState<{ tipo: 'exito' | 'error'; t: string; wa?: string } | null>(null)

  async function cargar() {
    const { data, error } = await supabase.from('club_reservas').select('*').order('created_at', { ascending: false })
    if (error) { setMsg({ tipo: 'error', t: 'No se pudo cargar la lista: ' + mensajeError(error.message) }); setLista((l) => l ?? []); return }
    const filas = data as Reserva[]
    setLista(filas)
    const paths = filas.flatMap((r) => (r.comprobante_path ? [r.comprobante_path] : []))
    if (paths.length) {
      const { data: firmadas } = await supabase.storage.from('comprobantes').createSignedUrls(paths, 3600)
      setUrls(Object.fromEntries((firmadas ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl]] : []))))
    }
  }
  useEffect(() => {
    cargar()
    supabase.from('perfiles').select('user_id,nombre').then(({ data }) =>
      setEquipo(Object.fromEntries((data ?? []).map((p) => [p.user_id, p.nombre]))))
  }, [])

  const repetidos = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of lista ?? []) n[r.email] = (n[r.email] ?? 0) + 1
    return n
  }, [lista])

  if (!lista) return <Spinner />

  const contar = (e: ClubEstado) => lista.filter((r) => r.estado === e).length
  const totales = [
    { t: 'Reservas', n: lista.length }, { t: 'Pagadas', n: contar('pagada') },
    { t: 'Para validar', n: contar('comprobante_enviado') }, { t: 'Devoluciones pedidas', n: contar('devolucion_pedida') },
  ]
  const q = normal(busca.trim())
  const visibles = lista.filter((r) => (!filtro || r.estado === filtro)
    && (!q || normal(`${r.nombre} ${r.email} ${r.whatsapp} ${r.codigo}`).includes(q)))
  const cerrado = motivoCerrado(clubCompleto(config.club))

  async function cambiar(r: Reserva, estado: ClubEstado, nota: string | null, exito: string) {
    setOcupado(r.id); setMsg(null)
    try {
      await rpc('club_cambiar_estado', { p_id: r.id, p_estado: estado, p_nota: nota })
      setMsg({ tipo: 'exito', t: exito, wa: estado === 'pagada' ? waPagada(r) : undefined })
    } catch (e) { setMsg({ tipo: 'error', t: (e as Error).message }) }
    await cargar(); setOcupado('')
  }

  function validar(r: Reserva) {
    if (confirm(`¿Confirmás que recibiste ${pesosClub(r.monto)} de ${r.nombre} (${r.codigo})?`)) cambiar(r, 'pagada', null, `Pago de ${r.nombre} validado.`)
  }
  function rechazar(r: Reserva) {
    const motivo = prompt(`Motivo del rechazo de ${r.codigo} (se guarda en las notas, no lo ve la persona):`)
    if (motivo !== null) cambiar(r, 'rechazada', motivo.trim() ? `Rechazada: ${motivo.trim()}` : null, `Pago de ${r.nombre} rechazado.`)
  }
  function devolver(r: Reserva) {
    if (confirm(`¿Ya le devolviste ${pesosClub(r.monto)} a ${r.nombre} (${r.codigo}), o no había pagado?`)) cambiar(r, 'devuelta', null, `${r.codigo} quedó como devuelta.`)
  }
  async function borrar(r: Reserva) {
    if (!confirm(`¿Borrar la reserva de ${r.nombre} (${r.codigo}) y sus comprobantes? No se puede deshacer.`)) return
    setOcupado(r.id); setMsg(null)
    try {
      // Primero los archivos: sin la reserva, ya no habría permiso para borrarlos.
      const bucket = supabase.storage.from('comprobantes')
      const { data: archivos, error: e1 } = await bucket.list(r.token)
      if (e1) throw e1
      if (archivos.length) {
        const { data: borrados, error: e2 } = await bucket.remove(archivos.map((a) => `${r.token}/${a.name}`))
        if (e2) throw e2
        if (borrados.length < archivos.length) throw new Error('no se pudieron borrar los comprobantes')
      }
      const { data, error: e3 } = await supabase.from('club_reservas').delete().eq('id', r.id).select('id')
      if (e3) throw e3
      if (!data.length) throw new Error('la reserva ya no estaba')
      setMsg({ tipo: 'exito', t: `Reserva ${r.codigo} borrada.` })
    } catch (e) { setMsg({ tipo: 'error', t: 'No se pudo borrar: ' + (e as Error).message }) }
    await cargar(); setOcupado('')
  }

  const descargar = () => descargarCsv('universa-club-reservas.csv', visibles.map((r) => Object.fromEntries(Object.entries({
    codigo: r.codigo, nombre: r.nombre, email: r.email, whatsapp: r.whatsapp, monto: r.monto, estado: CLUB_ESTADO[r.estado].t,
    email_repetido: repetidos[r.email] > 1 ? 'sí' : '', reservada: fechaHora(r.created_at),
    comprobante: r.comprobante_at ? fechaHora(r.comprobante_at) : '', validada: r.validado_at ? fechaHora(r.validado_at) : '',
    validada_por: r.validado_por ? equipo[r.validado_por] ?? '' : '',
    devolucion_pedida: r.devolucion_pedida_at ? fechaHora(r.devolucion_pedida_at) : '', notas: r.notas,
    acepto_el: fechaHora(r.consentimiento_at), texto_aceptado: r.consentimiento_texto,
  }).map(([k, v]) => [k, seguro(v)]))))

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">Universa Club</h1>
      {cerrado && <Alerta tipo="alerta">Las reservas están cerradas. Para abrirlas: Configuración → Universa Club, cargá el alias y tildá "Reservas abiertas".</Alerta>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {totales.map((x) => <Card key={x.t} className="!p-4"><p className="font-display text-3xl font-bold">{x.n}</p><p className="text-sm font-bold text-bosque/70">{x.t}</p></Card>)}
      </div>

      {msg && (
        <div className="space-y-2">
          <Alerta tipo={msg.tipo}>{msg.t}</Alerta>
          {msg.wa && <a href={msg.wa} target="_blank" rel="noreferrer" className="inline-block rounded-2xl bg-exito px-5 py-3 font-bold text-white">📲 Enviar por WhatsApp</a>}
        </div>
      )}

      <div className="grid gap-2 md:grid-cols-[2fr_1fr_auto]">
        <Input placeholder="Buscar por nombre, email, WhatsApp o código" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Select aria-label="Filtrar por estado" value={filtro} onChange={(e) => setFiltro(e.target.value as ClubEstado | '')}>
          <option value="">Todos los estados</option>
          {(Object.keys(CLUB_ESTADO) as ClubEstado[]).map((e) => <option key={e} value={e}>{CLUB_ESTADO[e].t}</option>)}
        </Select>
        <Button variante="suave" disabled={!visibles.length} onClick={descargar}>Descargar CSV ({visibles.length})</Button>
      </div>

      {!visibles.length && <p>{lista.length ? 'No hay reservas con esa búsqueda.' : 'Todavía no hay reservas.'}</p>}
      {visibles.map((r) => {
        const url = r.comprobante_path ? urls[r.comprobante_path] : undefined
        const bloqueado = ocupado === r.id
        return (
          <Card key={r.id} className="!p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-lg font-bold">{r.nombre} <span className="font-mono text-sm text-bosque/70">{r.codigo}</span></p>
                <p className="break-all text-sm">{r.email} · {r.whatsapp}</p>
                <p className="text-xs text-bosque/70">{pesosClub(r.monto)} · reservó el {fechaHora(r.created_at)}
                  {r.validado_at ? ` · validó ${(r.validado_por && equipo[r.validado_por]) || 'el equipo'} el ${fechaHora(r.validado_at)}` : ''}</p>
                {r.devolucion_pedida_at && <p className="text-sm font-bold text-error">Pidió la devolución el {fechaHora(r.devolucion_pedida_at)}{r.validado_at ? '' : r.comprobante_path ? ' · había subido comprobante, sin validar' : ' · sin pago registrado'}</p>}
                {r.notas && <p className="mt-1 whitespace-pre-line text-sm">📝 {r.notas}</p>}
              </div>
              <div className="flex flex-wrap gap-1">
                {repetidos[r.email] > 1 && <Badge color="var(--color-alerta)">Email repetido</Badge>}
                <Badge color={CLUB_ESTADO[r.estado].c}>{CLUB_ESTADO[r.estado].t}</Badge>
              </div>
            </div>
            {r.comprobante_path && <Comprobante key={r.comprobante_path} path={r.comprobante_path} url={url} />}
            <div className="mt-3 flex flex-wrap gap-2">
              {['pendiente', 'comprobante_enviado', 'rechazada'].includes(r.estado) && <Button variante="exito" disabled={bloqueado} onClick={() => validar(r)}>Validar pago</Button>}
              {['pendiente', 'comprobante_enviado', 'pagada'].includes(r.estado) && <Button variante="borde" disabled={bloqueado} onClick={() => rechazar(r)}>Rechazar</Button>}
              {['devolucion_pedida', 'pagada'].includes(r.estado) && <Button variante="suave" disabled={bloqueado} onClick={() => devolver(r)}>Marcar como devuelta</Button>}
              {r.estado === 'pagada'
                ? <a href={waPagada(r)} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-2xl bg-exito px-5 py-3 font-bold text-white">📲 Confirmar por WhatsApp</a>
                : <a href={linkWa(r.whatsapp, `¡Hola ${r.nombre.split(' ')[0]}! 🌿 Te escribimos de Micelia por tu reserva ${r.codigo} de Universa Club.`)} target="_blank" rel="noreferrer" className="self-center px-2 text-sm font-bold underline">Escribirle</a>}
              <a className="self-center px-2 text-sm font-bold underline" href={`/universa-club/reserva/${r.token}`} target="_blank" rel="noreferrer">Ver reserva</a>
              <button type="button" className="self-center px-2 text-sm font-bold text-error underline disabled:opacity-50" disabled={bloqueado} onClick={() => borrar(r)}>Borrar</button>
            </div>
          </Card>
        )
      })}
    </div>
  )
}

function Comprobante({ path, url }: { path: string; url?: string }) {
  const [sinImagen, setSinImagen] = useState(/\.pdf$/i.test(path))
  if (!url) return <p className="mt-3 text-sm text-bosque/70">Cargando comprobante…</p>
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold underline">
      {!sinImagen && <img src={url} alt="Comprobante" loading="lazy" onError={() => setSinImagen(true)} className="mb-1 max-h-56 max-w-full rounded-xl ring-1 ring-secundario" />}
      {sinImagen ? '📎 Abrir comprobante' : 'Ver en grande'}
    </a>
  )
}
