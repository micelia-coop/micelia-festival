import { useMemo, useState } from 'react'
import { Card, Input, Select } from '../../components/ui'
import { useConfig } from '../../lib/config'
import { pesos } from '../../lib/format'
import { montoNivel, propuestaCompleta } from '../../lib/propuesta'
import { supabase, urlDescarga } from '../../lib/supabase'
import type { Marca } from '../../lib/types'

export const ESTADOS_SEG = ['Por contactar', 'Contactada', 'Respondió', 'Interesada', 'Confirmada', 'Pagó', 'No puede', 'Sin respuesta']
export const ROLES = ['Guardiana', 'Stand', 'Sponsor', 'Actividad', 'Artista', 'Comida']
export const RESPONSABLES = ['Vane', 'Jess', 'Estefi', 'Ludmi', 'Den']
export const COMOS = ['WhatsApp', 'Instagram', 'Mail', 'En persona', 'Web']
const CERRADOS = ['Confirmada', 'Pagó', 'No puede']

export const nivelElegido = (m: Marca) => m.notas_internas?.match(/^Nivel: (.+)$/m)?.[1] ?? null
export const postuloWeb = (m: Marca) => !!nivelElegido(m) || !!m.registro_completado_at
const hoy = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
export const vencido = (m: Marca) => !!m.seguimiento_fecha && m.seguimiento_fecha <= hoy() && !CERRADOS.includes(m.seguimiento_estado ?? '')

export default function Seguimiento({ marcas, onAbrir, onCambio }: { marcas: Marca[]; onAbrir: (m: Marca) => void; onCambio: (id: string, c: Partial<Marca>) => void }) {
  const { config } = useConfig()
  const [fEstado, setFEstado] = useState('')
  const [fResp, setFResp] = useState('')
  const [fRol, setFRol] = useState('')
  const [busca, setBusca] = useState('')
  const [error, setError] = useState('')

  const lista = useMemo(() => marcas
    .filter((m) => m.estado !== 'rechazada' || m.seguimiento_estado)
    .filter((m) => !fEstado || (fEstado === 'vencidos' ? vencido(m) : m.seguimiento_estado === fEstado))
    .filter((m) => !fResp || (fResp === '—' ? !m.responsable : m.responsable?.toLowerCase() === fResp.toLowerCase()))
    .filter((m) => !fRol || m.rol === fRol)
    .filter((m) => !busca || (m.nombre + ' ' + (m.contacto_nombre ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => Number(vencido(b)) - Number(vencido(a)) || a.nombre.localeCompare(b.nombre)), [marcas, fEstado, fResp, fRol, busca])

  async function guardar(m: Marca, c: Partial<Marca>) {
    setError('')
    onCambio(m.id, c)
    const { error } = await supabase.from('marcas').update(c).eq('id', m.id)
    if (error) setError(`No se pudo guardar ${m.nombre}: ${error.message}`)
  }

  // ---------- Resumen ----------
  const r = useMemo(() => {
    const total = marcas.length
    const porEstado = Object.fromEntries(ESTADOS_SEG.map((e) => [e, marcas.filter((m) => m.seguimiento_estado === e).length]))
    const contactadas = marcas.filter((m) => m.seguimiento_estado && m.seguimiento_estado !== 'Por contactar').length
    const niveles = propuestaCompleta(config.propuesta).niveles
    const aporte = niveles.map((n) => {
      const elegidas = marcas.filter((m) => (nivelElegido(m) ?? '').toLowerCase() === n.nombre.toLowerCase()).length
      const monto = Number((montoNivel(n) ?? '0').replace(/\D/g, '')) || 0
      return { nombre: n.nombre, sugeridas: marcas.filter((m) => (m.nivel_sugerido ?? '').toLowerCase().includes(n.nombre.toLowerCase())).length, elegidas, monto, total: elegidas * monto }
    })
    const responsables = Array.from(new Set([...RESPONSABLES, ...marcas.map((m) => m.responsable).filter(Boolean) as string[]]))
    return {
      total, contactadas, faltan: porEstado['Por contactar'] ?? 0, web: marcas.filter(postuloWeb).length,
      confirmadas: (porEstado['Confirmada'] ?? 0) + (porEstado['Pagó'] ?? 0), pagaron: marcas.filter((m) => m.pago).length,
      vencidos: marcas.filter(vencido).length, porEstado, aporte, responsables,
      porResp: responsables.map((p) => {
        const mias = marcas.filter((m) => m.responsable?.toLowerCase() === p.toLowerCase())
        return { p, asignadas: mias.length, contactadas: mias.filter((m) => m.seguimiento_estado !== 'Por contactar').length, confirmadas: mias.filter((m) => ['Confirmada', 'Pagó'].includes(m.seguimiento_estado ?? '')).length }
      }).filter((x) => x.asignadas > 0),
      sinAsignar: marcas.filter((m) => !m.responsable).length,
      porRol: ROLES.map((x) => ({ x, n: marcas.filter((m) => m.rol === x).length })).filter((x) => x.n > 0),
    }
  }, [marcas, config.propuesta])

  const Num = ({ n, l, rojo }: { n: number | string; l: string; rojo?: boolean }) => (
    <div className={`rounded-2xl p-3 ${rojo ? 'bg-error text-white' : 'bg-fondo'}`}><p className="font-display text-3xl font-bold">{n}</p><p className="text-xs font-bold">{l}</p></div>
  )
  const sel = 'rounded-lg border border-secundario bg-white px-2 py-1 text-sm'

  return (
    <section className="space-y-4">
      <details open className="rounded-3xl bg-superficie p-4 ring-1 ring-secundario/60">
        <summary className="cursor-pointer text-lg font-bold">📊 Cómo vamos con la convocatoria</summary>
        <div className="mt-3 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Num n={r.total} l="En la lista" /><Num n={r.contactadas} l="Contactadas o más" /><Num n={r.faltan} l="Faltan contactar" />
            <Num n={r.web} l="Se postularon en la web" /><Num n={r.confirmadas} l="Confirmadas o pagaron" /><Num n={r.pagaron} l="Pago recibido" />
            <Num n={r.vencidos} l="Seguimientos vencidos" rojo={r.vencidos > 0} /><Num n={r.sinAsignar} l="Sin responsable" />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <Card className="!p-3 text-sm"><p className="mb-1 font-bold">Por estado</p>
              {ESTADOS_SEG.map((e) => <p key={e} className="flex justify-between"><span>{e}</span><strong>{r.porEstado[e]}</strong></p>)}</Card>
            <Card className="!p-3 text-sm"><p className="mb-1 font-bold">Por responsable (asignadas · contactadas · confirmadas)</p>
              {r.porResp.map((x) => <p key={x.p} className="flex justify-between"><span>{x.p}</span><strong>{x.asignadas} · {x.contactadas} · {x.confirmadas}</strong></p>)}
              <p className="flex justify-between"><span>Sin asignar</span><strong>{r.sinAsignar}</strong></p></Card>
            <Card className="!p-3 text-sm"><p className="mb-1 font-bold">Por rol</p>
              {r.porRol.map((x) => <p key={x.x} className="flex justify-between"><span>{x.x}</span><strong>{x.n}</strong></p>)}</Card>
          </div>
          <Card className="!p-3 text-sm overflow-x-auto"><p className="mb-1 font-bold">Niveles y aporte estimado</p>
            <table className="w-full text-left"><thead><tr><th>Nivel</th><th>Sugeridas</th><th>Elegidas en la web</th><th>Aporte</th><th>Estimado</th></tr></thead>
              <tbody>{r.aporte.map((a) => <tr key={a.nombre}><td>{a.nombre}</td><td>{a.sugeridas}</td><td>{a.elegidas}</td><td>{a.monto ? pesos(a.monto) : '—'}</td><td>{a.total ? pesos(a.total) : '—'}</td></tr>)}
                <tr className="font-bold"><td>Total</td><td /><td>{r.aporte.reduce((s, a) => s + a.elegidas, 0)}</td><td /><td>{pesos(r.aporte.reduce((s, a) => s + a.total, 0))}</td></tr></tbody></table></Card>
        </div>
      </details>

      <div className="flex flex-wrap gap-2">
        <Input placeholder="Buscar marca o contacto" value={busca} onChange={(e) => setBusca(e.target.value)} className="!w-auto flex-1 !py-2" aria-label="Buscar" />
        <Select value={fEstado} onChange={(e) => setFEstado(e.target.value)} className="!w-auto !py-2" aria-label="Filtrar por estado">
          <option value="">Todos los estados</option><option value="vencidos">⚠️ Seguimiento vencido</option>{ESTADOS_SEG.map((e) => <option key={e}>{e}</option>)}
        </Select>
        <Select value={fResp} onChange={(e) => setFResp(e.target.value)} className="!w-auto !py-2" aria-label="Filtrar por responsable">
          <option value="">Todas las responsables</option>{r.responsables.map((p) => <option key={p}>{p}</option>)}<option value="—">Sin responsable</option>
        </Select>
        <Select value={fRol} onChange={(e) => setFRol(e.target.value)} className="!w-auto !py-2" aria-label="Filtrar por rol">
          <option value="">Todos los roles</option>{ROLES.map((x) => <option key={x}>{x}</option>)}
        </Select>
      </div>
      {error && <p className="rounded-xl bg-error px-3 py-2 text-sm font-bold text-white">{error}</p>}
      <p className="text-xs text-bosque/70">Los cambios se guardan solos. {lista.length} de {marcas.length}.</p>

      <datalist id="lista-responsables">{r.responsables.map((p) => <option key={p} value={p} />)}</datalist>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-secundario/60">
        <table className="w-full min-w-[1100px] bg-superficie text-left text-sm">
          <thead className="bg-fondo text-xs uppercase">
            <tr>{['Marca o persona', 'Rol', 'Nivel sug.', 'Quién contacta', 'Cómo', 'Estado', 'Próximo paso', 'Seguimiento', 'Web', 'Logo', 'Info', 'Pagó'].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id} className={`border-t border-secundario/50 align-top ${vencido(m) ? 'bg-error/10' : ''}`}>
                <td className="px-2 py-2"><button className="text-left font-bold underline" onClick={() => onAbrir(m)}>{m.nombre}</button>
                  {(m.contacto_nombre || m.contacto_via) && <p className="text-xs text-bosque/70">{[m.contacto_nombre, m.contacto_via].filter(Boolean).join(' · ')}</p>}</td>
                <td className="px-2 py-2"><select className={sel} value={m.rol ?? ''} onChange={(e) => guardar(m, { rol: e.target.value || null })}>
                  <option value="">—</option>{[...new Set([...ROLES, ...(m.rol ? [m.rol] : [])])].map((x) => <option key={x}>{x}</option>)}</select></td>
                <td className="px-2 py-2"><input className={`${sel} w-24`} defaultValue={m.nivel_sugerido ?? ''} onBlur={(e) => e.target.value !== (m.nivel_sugerido ?? '') && guardar(m, { nivel_sugerido: e.target.value.trim() || null })} /></td>
                <td className="px-2 py-2"><input list="lista-responsables" className={`${sel} w-24`} defaultValue={m.responsable ?? ''} onBlur={(e) => e.target.value !== (m.responsable ?? '') && guardar(m, { responsable: e.target.value.trim() || null })} /></td>
                <td className="px-2 py-2"><select className={sel} value={m.como ?? ''} onChange={(e) => guardar(m, { como: e.target.value || null })}>
                  <option value="">—</option>{[...new Set([...COMOS, ...(m.como ? [m.como] : [])])].map((x) => <option key={x}>{x}</option>)}</select></td>
                <td className="px-2 py-2"><select className={`${sel} font-bold`} value={m.seguimiento_estado ?? 'Por contactar'}
                  onChange={(e) => guardar(m, { seguimiento_estado: e.target.value, ...(e.target.value !== 'Por contactar' && !m.primer_contacto ? { primer_contacto: new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) } : {}) })}>
                  {[...new Set([...ESTADOS_SEG, ...(m.seguimiento_estado ? [m.seguimiento_estado] : [])])].map((x) => <option key={x}>{x}</option>)}</select>
                  {m.primer_contacto && <p className="mt-1 text-xs text-bosque/60">1.er contacto {m.primer_contacto.split('-').reverse().slice(0, 2).join('/')}</p>}</td>
                <td className="px-2 py-2"><textarea rows={2} className={`${sel} w-48`} defaultValue={m.proximo_paso ?? ''} onBlur={(e) => e.target.value !== (m.proximo_paso ?? '') && guardar(m, { proximo_paso: e.target.value.trim() || null })} /></td>
                <td className="px-2 py-2"><input type="date" className={sel} defaultValue={m.seguimiento_fecha ?? ''} onChange={(e) => guardar(m, { seguimiento_fecha: e.target.value || null })} />
                  {vencido(m) && <p className="text-xs font-bold text-error">⚠️ vencido</p>}</td>
                <td className="px-2 py-2 text-center">{postuloWeb(m) ? <span title="Se postuló o completó el registro">✅ {nivelElegido(m) ?? ''}</span> : '—'}</td>
                <td className="px-2 py-2 text-center">{m.logo_path
                  ? <a href={urlDescarga('marcas', m.logo_path, m.nombre)} download title={`Descargar el logo de ${m.nombre}`} className="font-bold underline">✅ ⬇️</a> : '—'}</td>
                <td className="px-2 py-2 text-center">{m.registro_completado_at || m.descripcion ? '✅' : '—'}</td>
                <td className="px-2 py-2 text-center"><input type="checkbox" className="size-5 accent-bosque" checked={!!m.pago} aria-label={`Pago de ${m.nombre}`}
                  onChange={(e) => guardar(m, { pago: e.target.checked, pago_fecha: e.target.checked ? new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) : null })} />
                  {m.pago && m.pago_fecha && <p className="text-xs text-bosque/60">{m.pago_fecha.split('-').reverse().slice(0, 2).join('/')}</p>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
