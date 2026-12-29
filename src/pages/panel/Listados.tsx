import { useEffect, useMemo, useState } from 'react'
import { Alerta, Button, Card, Input, Select, Spinner } from '../../components/ui'
import { eraRetiroFestival } from '../../lib/entrega'
import { fechaHora, pesos } from '../../lib/format'
import { rpc } from '../../lib/supabase'

type Ent = { pedido: string; fecha: string; estado: string; metodo: string; canal: string; comprador: string; email: string | null; whatsapp: string | null
  titular: string; tipo: string; numero: number | null; codigo: string | null; ingreso: boolean }
type Bol = { pedido: string; fecha: string; estado: string; metodo: string; comprador: string; email: string | null; whatsapp: string | null
  total: number; entrega: string | null; entregado: boolean; regalo: string | null; detalle: string | null }
type Mar = { nombre: string; nivel: string | null; estado: string | null; pago: boolean; pago_fecha: string | null; contacto: string | null; via: string | null
  responsable: string | null; codigos: string | null; entradas_codigo: number }
type Datos = { entradas: Ent[]; bolsas: Bol[]; marcas: Mar[] }

const ESTADO: Record<string, string> = { pagado: '✅ Pagado', pendiente: '⏳ Pendiente', comprobante_enviado: '📎 Comprobante', rechazado: '❌ Rechazado' }
const METODO: Record<string, string> = { transferencia: 'Transferencia', mercadopago: 'Mercado Pago', efectivo: 'Efectivo' }
const th = 'px-2 py-2 whitespace-nowrap'
const td = 'px-2 py-2 align-top'

/** Descarga una tabla como CSV (se abre con Excel o Google Sheets). */
function descargar(nombre: string, filas: Record<string, unknown>[]) {
  if (!filas.length) return
  const cols = Object.keys(filas[0])
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '\ufeff' + [cols.join(';'), ...filas.map((f) => cols.map((c) => esc(f[c])).join(';'))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `${nombre}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
}

export default function Listados() {
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [vista, setVista] = useState<'entradas' | 'bolsas' | 'marcas'>('entradas')
  const [buscar, setBuscar] = useState('')
  const [soloPagadas, setSoloPagadas] = useState(true)
  const [tipo, setTipo] = useState('')

  useEffect(() => { rpc<Datos>('panel_listados').then(setD).catch((e) => setError(e.message)) }, [])

  const q = buscar.trim().toLowerCase()
  const coincide = (...v: (string | null | undefined)[]) => !q || v.some((x) => (x ?? '').toLowerCase().includes(q))

  const entradas = useMemo(() => (d?.entradas ?? []).filter((e) =>
    (!soloPagadas || e.estado === 'pagado') && (!tipo || e.tipo === tipo) && coincide(e.comprador, e.titular, e.email, e.whatsapp, e.pedido, e.codigo)), [d, soloPagadas, tipo, q])
  const bolsas = useMemo(() => (d?.bolsas ?? []).filter((b) =>
    (!soloPagadas || b.estado === 'pagado') && coincide(b.comprador, b.email, b.whatsapp, b.pedido)), [d, soloPagadas, q])
  const marcas = useMemo(() => (d?.marcas ?? []).filter((m) => coincide(m.nombre, m.contacto, m.codigos, m.nivel)), [d, q])
  const tipos = [...new Set((d?.entradas ?? []).map((e) => e.tipo))]

  if (error) return <Alerta tipo="error">{error}</Alerta>
  if (!d) return <Spinner />

  return (
    <Card className="space-y-4">
      <h2 className="text-2xl font-bold">📋 Listados</h2>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secundario/50 p-1" role="tablist">
        {([['entradas', `🎟️ Entradas (${d.entradas.filter((e) => e.estado === 'pagado').length})`], ['bolsas', `🎁 Bolsas (${d.bolsas.filter((b) => b.estado === 'pagado').length})`],
          ['marcas', `🌿 Marcas (${d.marcas.filter((m) => m.pago).length}/${d.marcas.length} pagaron)`]] as const).map(([v, t]) => (
          <button key={v} role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
            className={`rounded-xl px-1 py-2 text-sm font-bold ${vista === v ? 'bg-bosque text-white' : ''}`}>{t}</button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input className="!w-auto flex-1" placeholder="Buscar por nombre, email, WhatsApp, código…" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar" />
        {vista === 'entradas' && (
          <Select className="!w-auto" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo de entrada">
            <option value="">Todos los tipos</option>{tipos.map((t) => <option key={t}>{t}</option>)}
          </Select>
        )}
        {vista !== 'marcas' && (
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" className="size-5 accent-bosque" checked={soloPagadas} onChange={(e) => setSoloPagadas(e.target.checked)} /> Solo pagadas
          </label>
        )}
        <Button variante="suave" className="!py-2 text-sm" onClick={() => descargar(vista, (vista === 'entradas' ? entradas : vista === 'bolsas' ? bolsas : marcas) as unknown as Record<string, unknown>[])}>
          ⬇️ Descargar (Excel)
        </Button>
      </div>

      <div className="overflow-x-auto">
        {vista === 'entradas' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-fondo text-xs uppercase"><tr>{['N°', 'Titular', 'Tipo', 'Compró', 'Contacto', 'Código', 'Pago', 'Pedido', 'Ingresó'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {entradas.map((e, i) => (
                <tr key={i} className="border-t border-secundario/50">
                  <td className={td}>{e.numero ?? '—'}</td>
                  <td className={`${td} font-bold`}>{e.titular}</td>
                  <td className={td}>{e.tipo}</td>
                  <td className={td}>{e.comprador}</td>
                  <td className={td}>{e.whatsapp}<br /><span className="text-xs text-bosque/70">{e.email}</span></td>
                  <td className={`${td} font-mono`}>{e.codigo ?? '—'}</td>
                  <td className={td}>{ESTADO[e.estado] ?? e.estado}<br /><span className="text-xs text-bosque/70">{METODO[e.metodo] ?? e.metodo}{e.canal !== 'online' ? ` · ${e.canal}` : ''}</span></td>
                  <td className={td}>{e.pedido}<br /><span className="text-xs text-bosque/70">{fechaHora(e.fecha)}</span></td>
                  <td className={td}>{e.ingreso ? '✅' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {vista === 'bolsas' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-fondo text-xs uppercase"><tr>{['Compró', 'Contacto', 'Qué', 'Total', 'Pago', 'Retiro', 'Entregada', 'Pedido'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {bolsas.map((b, i) => (
                <tr key={i} className="border-t border-secundario/50">
                  <td className={`${td} font-bold`}>{b.comprador}{b.regalo && <p className="text-xs font-normal">🎁 Para {b.regalo}</p>}</td>
                  <td className={td}>{b.whatsapp}<br /><span className="text-xs text-bosque/70">{b.email}</span></td>
                  <td className={td}>{b.detalle}</td>
                  <td className={`${td} whitespace-nowrap`}>{pesos(b.total)}</td>
                  <td className={td}>{ESTADO[b.estado] ?? b.estado}<br /><span className="text-xs text-bosque/70">{METODO[b.metodo] ?? b.metodo}</span></td>
                  <td className={td}>{b.entrega === 'retiro_petruca' ? 'Petruca' : b.entrega !== 'retiro_festival' ? '—' : eraRetiroFestival(b.entrega, b.fecha) ? 'Festival' : 'Coordinar'}</td>
                  <td className={td}>{b.entregado ? '✅' : '—'}</td>
                  <td className={td}>{b.pedido}<br /><span className="text-xs text-bosque/70">{fechaHora(b.fecha)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {vista === 'marcas' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-fondo text-xs uppercase"><tr>{['Marca', 'Nivel', 'Estado', 'Pagó', 'Código', 'Entradas con su código', 'Contacto', 'Quién la contacta'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {marcas.map((m, i) => (
                <tr key={i} className="border-t border-secundario/50">
                  <td className={`${td} font-bold`}>{m.nombre}</td>
                  <td className={td}>{m.nivel ?? '—'}</td>
                  <td className={td}>{m.estado ?? '—'}</td>
                  <td className={td}>{m.pago ? `✅${m.pago_fecha ? ' ' + m.pago_fecha.split('-').reverse().slice(0, 2).join('/') : ''}` : '❌'}</td>
                  <td className={`${td} font-mono`}>{m.codigos ?? '—'}</td>
                  <td className={`${td} text-center font-bold`}>{m.entradas_codigo}</td>
                  <td className={td}>{m.contacto}{m.via && <><br /><span className="text-xs text-bosque/70">{m.via}</span></>}</td>
                  <td className={td}>{m.responsable ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {((vista === 'entradas' && !entradas.length) || (vista === 'bolsas' && !bolsas.length) || (vista === 'marcas' && !marcas.length)) &&
          <p className="py-4 text-center text-sm text-bosque/70">No hay nada para mostrar con estos filtros.</p>}
      </div>
      <p className="text-xs text-bosque/70">Marcas: se listan las confirmadas o que ya pagaron. "Pagó" es la casilla del Seguimiento (en Semilla: rindió las 3 entradas).</p>
    </Card>
  )
}
