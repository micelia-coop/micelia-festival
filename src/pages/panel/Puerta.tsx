import { useEffect, useState } from 'react'
import Escaner from '../../components/Escaner'
import { Button, Card } from '../../components/ui'
import { hora, pesos } from '../../lib/format'
import { pctDescuentoBolsa, useConfig } from '../../lib/config'
import { rpc, supabase } from '../../lib/supabase'
import VentaPuerta from './VentaPuerta'

type Res = {
  resultado: 'ok' | 'ya_ingreso' | 'no_valida' | 'temprano' | 'disponible' | 'marcado' | 'usado' | 'no_aplica'
  mensaje?: string; titular?: string; tipo?: string; numero?: number; codigo?: string; ingreso_at?: string; pct?: number; forzado?: boolean
  beneficio?: { tipo: 'canje' | 'pct'; monto?: number; pct?: number }
}
const COLOR: Record<Res['resultado'], string> = {
  ok: 'var(--color-exito)', marcado: 'var(--color-exito)', disponible: 'var(--color-exito)',
  ya_ingreso: 'var(--color-alerta)', temprano: 'var(--color-alerta)', usado: 'var(--color-alerta)',
  no_valida: 'var(--color-error)', no_aplica: 'var(--color-error)',
}

export default function Puerta() {
  const [modo, setModo] = useState<'ingreso' | 'venta' | 'bolsa'>('ingreso')
  const { config } = useConfig()
  const pctTaquilla = pctDescuentoBolsa(config)
  const [res, setRes] = useState<Res | null>(null)
  const [ultimo, setUltimo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [adentro, setAdentro] = useState<number | null>(null)

  const [bolsas, setBolsas] = useState<{ id: string; nombre: string; precio_base: number }[]>([])
  useEffect(() => { supabase.from('bolsas').select('id,nombre,precio_base').eq('activo', true).order('orden').then(({ data }) => setBolsas(data ?? [])) }, [])

  const contar = () => rpc<{ participantes: number }>('sorteo_estado').then((d) => setAdentro(d.participantes)).catch(() => {})
  useEffect(() => { contar() }, [])

  async function leer(codigo: string, opciones: { forzar?: boolean; marcar?: boolean } = {}) {
    setOcupado(true); setError(''); setUltimo(codigo)
    try {
      const r = modo === 'ingreso'
        ? await rpc<Res>('registrar_ingreso', { p_codigo: codigo, p_forzar: !!opciones.forzar })
        : await rpc<Res>('descuento_bolsa_festival', { p_codigo: codigo, p_marcar: !!opciones.marcar })
      setRes(r)
      if (r.resultado === 'ok') { navigator.vibrate?.(120); contar() }
    } catch (e) { setError((e as Error).message) }
    setOcupado(false)
  }

  const titulo = (r: Res) => ({
    ok: `Bienvenida${r.titular ? ', ' + r.titular.split(' ')[0] : ''} 🌿`, ya_ingreso: 'Ya ingresó', no_valida: 'Entrada no válida',
    temprano: 'Todavía no es su horario',
    disponible: r.beneficio?.tipo === 'canje' ? `Canje disponible: ${pesos(r.beneficio.monto ?? 0)}` : `Descuento disponible: ${r.pct}%`,
    marcado: r.beneficio?.tipo === 'canje' ? `Canje aplicado: ${pesos(r.beneficio.monto ?? 0)} ✓` : `Descuento aplicado: ${r.pct}% ✓`,
    usado: 'Ya usó su descuento', no_aplica: 'Sin descuento',
  }[r.resultado])

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secundario/50 p-1" role="tablist">
        {([['ingreso', '🚪 Ingreso'], ['venta', '🎟️ Vender'], ['bolsa', '🎁 Bolsa']] as const).map(([m, t]) => (
          <button key={m} role="tab" aria-selected={modo === m} onClick={() => { setModo(m); setRes(null) }}
            className={`rounded-xl py-3 font-bold ${modo === m ? 'bg-bosque text-white' : ''}`}>{t}</button>
        ))}
      </div>
      {modo === 'ingreso' && adentro != null && <p className="text-center font-bold">Ingresaron: {adentro}</p>}

      {modo === 'venta' && <VentaPuerta onVendida={contar} />}

      {modo !== 'venta' && res && (
        <div className="space-y-3 rounded-3xl p-6 text-center text-white" style={{ background: COLOR[res.resultado] }} role="status" aria-live="assertive">
          <p className="text-3xl font-bold">{titulo(res)}</p>
          {res.titular && <p className="text-xl">{res.titular}</p>}
          {(res.tipo || res.numero) && <p className="text-lg font-bold">{res.tipo}{res.numero ? ` · N° ${String(res.numero).padStart(3, '0')}` : ''}</p>}
          {res.resultado === 'ya_ingreso' && res.ingreso_at && <p className="text-lg">Ingresó a las {hora(res.ingreso_at)}</p>}
          {res.mensaje && <p className="text-lg">{res.mensaje}</p>}
          {res.resultado === 'temprano' && <Button variante="borde" className="!border-white !text-white" onClick={() => leer(ultimo, { forzar: true })}>Dejar pasar igual</Button>}
          {(res.resultado === 'disponible' || res.resultado === 'marcado') && res.beneficio && bolsas.length > 0 && (
            <div className="space-y-1 rounded-2xl bg-white/15 p-3 text-left">
              {bolsas.map((b) => {
                const desc = res.beneficio!.tipo === 'canje' ? Math.min(res.beneficio!.monto ?? 0, b.precio_base) : Math.round(b.precio_base * (res.beneficio!.pct ?? 0) / 100)
                return (
                  <p key={b.id} className="text-lg">
                    {b.nombre}: <span className="line-through opacity-80">{pesos(b.precio_base)}</span> → <strong className="text-2xl">Cobrar {pesos(b.precio_base - desc)}</strong>
                  </p>
                )
              })}
              <p className="text-sm opacity-90">El beneficio es para una bolsa. Cobrá con el QR de Mercado Pago, transferencia a miceliacoop.mp o efectivo.</p>
            </div>
          )}
          {res.resultado === 'disponible' && <Button grande variante="borde" className="!border-white !bg-white !text-bosque" onClick={() => leer(ultimo, { marcar: true })}>Marcar descuento como usado</Button>}
        </div>
      )}
      {error && <p className="rounded-2xl bg-error px-4 py-3 font-bold text-white">{error}</p>}

      {modo !== 'venta' && <Card><Escaner onLeer={(t) => leer(t)} ocupado={ocupado} /></Card>}
      {modo === 'bolsa' && pctTaquilla && bolsas.length > 0 && (
        <Card className="space-y-1 text-sm">
          <p className="font-bold">🎟️ Entrada comprada en la puerta (sin QR): {pctTaquilla}% de descuento</p>
          {bolsas.map((b) => <p key={b.id}>{b.nombre}: <strong>Cobrar {pesos(b.precio_base - Math.round(b.precio_base * pctTaquilla / 100))}</strong></p>)}
        </Card>
      )}
      <p className="text-center text-sm text-bosque/70">
        {modo === 'venta' ? 'La venta queda pagada y como ingresada, con su número de sorteo. No manda mail.' : modo === 'ingreso' ? 'La entrada de la mañana entra a la mañana y a la tarde. La de la tarde, desde su horario.' : 'Solo la entrada de la tarde tiene descuento en la bolsa. Se usa una sola vez.'}
      </p>
    </div>
  )
}
