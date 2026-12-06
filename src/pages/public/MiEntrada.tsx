import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import QrCode from '../../components/QrCode'
import { Alerta, Spinner } from '../../components/ui'
import { pctDescuentoBolsa, useConfig } from '../../lib/config'
import { diaLocal, fechaLarga, hora, pesos } from '../../lib/format'
import { rpc } from '../../lib/supabase'
import type { EntradaPublica } from '../../lib/types'
import { origen } from '../../lib/whatsapp'

export default function MiEntrada() {
  const { token = '' } = useParams()
  const { config } = useConfig()
  const [e, setE] = useState<EntradaPublica | null | undefined>(undefined)

  useEffect(() => { rpc<EntradaPublica | null>('ver_entrada', { p_token: token }).then(setE).catch(() => setE(null)) }, [token])

  if (e === undefined) return <Spinner />
  if (e === null) return <Alerta tipo="error">No encontramos esta entrada. Revisá el link.</Alerta>

  const anulada = ['cancelado', 'rechazado', 'vencido'].includes(e.pedido.estado)
  const estados: string[] = []
  if (anulada) estados.push('Entrada anulada')
  else if (!e.activa) estados.push('Pendiente de pago')
  else estados.push('Pagada ✓')
  if (e.ingreso_at) estados.push(`Ingresó ${hora(e.ingreso_at)}`)
  if (e.tipo.incluye_almuerzo) estados.push(e.almuerzo_at ? `Almuerzo retirado ${hora(e.almuerzo_at)}` : 'Almuerzo disponible')
  if (e.tipo.pregunta_mat && e.trae_mat != null) estados.push(e.trae_mat ? '🧘 Trae su mat' : '🧘 Le prestamos mat')
  const pct = pctDescuentoBolsa(config)
  const ben = e.beneficio_bolsa
  const txtBen = ben?.tipo === 'canje' ? `100% canjeable en la Bolsa (${pesos(ben.monto ?? 0)})` : ben?.tipo === 'pct' ? `${ben.pct}% off en la Bolsa` : pct ? `${pct}% off en la Bolsa` : null
  if (e.tipo.descuento_bolsa && txtBen) estados.push(e.descuento_bolsa_usado ? '🎁 Beneficio en la bolsa usado' : `🎁 ${txtBen}`)
  if (e.canje) estados.push(`Canjeada en ${e.canje.puesto} · ${hora(e.canje.at)}`)

  return (
    <div className="mx-auto max-w-md space-y-5 text-center">
      <div className="rounded-[2rem] bg-bosque p-6 text-crema">
        <p className="font-bold uppercase tracking-widest text-tierra">{config.festival.nombre}</p>
        <p className="first-letter:uppercase">{fechaLarga(diaLocal(config.festival.fecha))}</p>
        <h1 className="mt-2 text-3xl font-bold">{e.titular_nombre}</h1>
        <p className="text-lg font-bold text-tierra">{e.tipo.nombre}</p>
        {e.numero != null && <p className="mt-1 inline-block rounded-full bg-white/10 px-4 py-1 font-bold">🎟️ N° de sorteo {String(e.numero).padStart(3, '0')}</p>}
        <div className="mt-4 flex justify-center"><QrCode valor={`${origen()}/e/${e.token}`} apagado={!e.activa || anulada} /></div>
        <p className="mt-3 font-mono text-3xl font-bold tracking-widest">{e.codigo_corto}</p>
        <p className="text-xs text-crema/70">Si la cámara falla, dictá este código</p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {estados.map((s) => <span key={s} className="rounded-full bg-secundario px-3 py-1 text-sm font-bold">{s}</span>)}
      </div>

      {!e.activa && !anulada && <Alerta tipo="alerta">Tu entrada se activa cuando validemos el pago (pedido {e.pedido.codigo}).</Alerta>}

      <div className="space-y-2 rounded-3xl bg-superficie p-5 text-left ring-1 ring-secundario/60">
        <h2 className="text-lg font-bold">Cómo usarla</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Mostrá este QR en la puerta para registrar tu ingreso. Así participás del <strong>sorteo de premios</strong> al final del festival con tu número.</li>
          {e.tipo.incluye_almuerzo && <li>En La Tregua, mostralo para retirar tu almuerzo (bebida + tapeo).</li>}
          {e.tipo.descuento_bolsa && txtBen && !e.descuento_bolsa_usado && <li>Tu entrada tiene un beneficio en la Bolsa Celestial: <strong>{txtBen}</strong>. Usalo online ingresando el código <strong>{e.codigo_corto}</strong> al comprarla, o en el festival mostrando este QR. Se usa una sola vez.</li>}
          <li>Subí el brillo de la pantalla para que se lea mejor. 🌞</li>
        </ul>
      </div>
    </div>
  )
}
