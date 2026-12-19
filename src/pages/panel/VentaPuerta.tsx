import { useEffect, useState, type FormEvent } from 'react'
import { Alerta, Button, Card, Field, Input, Select } from '../../components/ui'
import { pesos } from '../../lib/format'
import { rpc } from '../../lib/supabase'
import { linkWa, origen } from '../../lib/whatsapp'

type Tipo = { id: string; nombre: string; precio: number; cobra_otra: boolean; restantes: number | null }
type Venta = { codigo: string; total: number; descuento: number; metodo: string; entradas: { numero: number; token: string; codigo_corto: string }[] }

const METODOS = [['efectivo', '💵 Efectivo'], ['transferencia', '📲 Transferencia'], ['mercadopago', '📱 QR Mercado Pago']] as const

/** Venta de entradas en la puerta: queda pagada, ingresada y con su número de sorteo. */
export default function VentaPuerta({ onVendida }: { onVendida?: () => void }) {
  const [tipos, setTipos] = useState<Tipo[]>([])
  const [tipo, setTipo] = useState('')
  const [cant, setCant] = useState(1)
  const [metodo, setMetodo] = useState<(typeof METODOS)[number][0]>('efectivo')
  const [codigo, setCodigo] = useState('')
  const [nombre, setNombre] = useState('')
  const [wa, setWa] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [venta, setVenta] = useState<Venta | null>(null)

  const cargar = () => rpc<Tipo[]>('puerta_tipos').then((t) => {
    setTipos(t)
    // Por defecto, la entrada que cobra Micelia (la de la tarde).
    setTipo((x) => x || t.find((y) => !y.cobra_otra)?.id || t[0]?.id || '')
  }).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [])

  const t = tipos.find((x) => x.id === tipo)
  const subtotal = t ? t.precio * cant : 0

  async function vender(e: FormEvent) {
    e.preventDefault()
    if (!t) return
    setEnviando(true); setError('')
    try {
      const v = await rpc<Venta>('vender_en_puerta', { p_tipo: t.id, p_cantidad: cant, p_metodo: metodo,
        p_nombre: nombre.trim() || null, p_whatsapp: wa.trim() || null, p_codigo: codigo.trim() || null })
      setVenta(v); onVendida?.(); cargar()
    } catch (err) { setError((err as Error).message) }
    setEnviando(false)
  }

  function otra() { setVenta(null); setCant(1); setCodigo(''); setNombre(''); setWa(''); setMetodo('efectivo') }

  if (venta) {
    const links = venta.entradas.map((x) => `${origen()}/e/${x.token}`).join('\n')
    return (
      <div className="space-y-4">
        <div className="space-y-2 rounded-3xl bg-exito p-6 text-center text-white" role="status">
          <p className="text-3xl font-bold">✅ Venta registrada</p>
          <p className="text-xl">Cobrar <strong className="text-3xl">{pesos(venta.total)}</strong></p>
          {venta.descuento > 0 && <p>Con descuento de {pesos(venta.descuento)}</p>}
          <p className="text-lg font-bold">N° de sorteo: {venta.entradas.map((x) => String(x.numero).padStart(3, '0')).join(' · ')}</p>
          <p className="text-sm opacity-90">Decile su número para el sorteo. Ya figura como ingresada.</p>
        </div>
        {wa.trim() && (
          <a href={linkWa(wa, `¡Gracias por venir al Festival de Solsticio! 🌿 ${venta.entradas.length > 1 ? 'Tus entradas' : 'Tu entrada'} (N° de sorteo ${venta.entradas.map((x) => x.numero).join(', ')}):\n${links}`)}
            target="_blank" rel="noreferrer" className="block rounded-2xl bg-bosque px-4 py-3 text-center font-bold text-white">💬 Mandarle su entrada por WhatsApp</a>
        )}
        <Button grande onClick={otra}>+ Nueva venta</Button>
      </div>
    )
  }

  return (
    <Card>
      <form onSubmit={vender} className="space-y-3">
        <h2 className="text-xl font-bold">🎟️ Vender entrada en la puerta</h2>
        <Field label="Entrada">
          <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {pesos(x.precio)}{x.restantes != null ? ` (quedan ${x.restantes})` : ''}</option>)}
          </Select>
        </Field>
        <div className="flex items-center gap-3" role="group" aria-label="Cantidad">
          <span className="font-bold">Cantidad</span>
          <Button type="button" variante="suave" onClick={() => setCant((c) => Math.max(1, c - 1))} aria-label="Una menos">−</Button>
          <span className="w-8 text-center text-2xl font-bold">{cant}</span>
          <Button type="button" variante="suave" onClick={() => setCant((c) => Math.min(10, c + 1))} aria-label="Una más">+</Button>
        </div>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Forma de pago">
          {METODOS.map(([m, l]) => (
            <button key={m} type="button" onClick={() => setMetodo(m)} aria-pressed={metodo === m}
              className={`rounded-xl px-1 py-3 text-sm font-bold ${metodo === m ? 'bg-bosque text-white' : 'bg-secundario/60'}`}>{l}</button>
          ))}
        </div>
        {!t?.cobra_otra && (
          <Field label="Código de comunidad (opcional)" hint="Si trae el código de una marca aliada, se descuenta solo">
            <Input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} className="font-mono" />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Nombre (opcional)"><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></Field>
          <Field label="WhatsApp (opcional)" hint="Para mandarle la entrada"><Input inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} /></Field>
        </div>
        <p className="text-lg">Total: <strong>{pesos(subtotal)}</strong>{codigo.trim() && !t?.cobra_otra && <span className="text-sm"> (menos el descuento del código)</span>}</p>
        {error && <Alerta tipo="error">{error}</Alerta>}
        <Button grande disabled={enviando || !t}>{enviando ? 'Registrando…' : 'Registrar venta'}</Button>
      </form>
    </Card>
  )
}
