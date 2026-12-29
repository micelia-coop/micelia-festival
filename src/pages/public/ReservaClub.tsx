import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import PagoTransferencia from '../../components/PagoTransferencia'
import { Alerta, Button, Card, LinkButton, Spinner } from '../../components/ui'
import { CLUB_ESTADO, pesosClub, type ReservaPublica } from '../../lib/club'
import { useConfig } from '../../lib/config'
import { fechaHora } from '../../lib/format'
import { rpc } from '../../lib/supabase'
import { linkWa, origen } from '../../lib/whatsapp'

export default function ReservaClub() {
  const { token = '' } = useParams()
  const { config } = useConfig()
  const [r, setR] = useState<ReservaPublica | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [errBaja, setErrBaja] = useState('')

  const cargar = useCallback(() => rpc<ReservaPublica | null>('ver_reserva_club', { p_token: token })
    .then((x) => { setR(x); setError('') }).catch((e) => setError(e.message)), [token])
  useEffect(() => { cargar() }, [cargar])

  async function arrepentirme() {
    setEnviando(true); setErrBaja('')
    try { await rpc('pedir_devolucion_club', { p_token: token }); setConfirmando(false); await cargar(); window.scrollTo(0, 0) }
    catch (e) { setErrBaja((e as Error).message) }
    setEnviando(false)
  }

  if (error) return <Alerta tipo="error">{error}</Alerta>
  if (r === undefined) return <Spinner />
  if (r === null) return <Alerta tipo="error">No encontramos esta reserva. Revisá el link.</Alerta>

  const contacto = config.festival.whatsapp_contacto
  const estado = CLUB_ESTADO[r.estado]
  const puedePagar = ['pendiente', 'comprobante_enviado', 'rechazada'].includes(r.estado)
  const baja = r.estado === 'devolucion_pedida' || r.estado === 'devuelta'

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <header className="space-y-2">
        <p className="font-bold text-bosque/70">Universa Club · Reserva {r.codigo}</p>
        <h1 className="text-3xl font-bold">{baja ? `Hola, ${r.nombre.split(' ')[0]}` : `¡Gracias, ${r.nombre.split(' ')[0]}!`}</h1>
        <span className="inline-block rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: estado.c }}>{estado.t}</span>
      </header>

      {r.estado === 'pagada' && (
        <Card acento="var(--color-exito)">
          <h2 className="text-2xl font-bold">Tu lugar está reservado 🌿</h2>
          <p className="mt-2">Recibimos tu pago de {pesosClub(r.monto)}. Tu código es <strong>{r.codigo}</strong>.</p>
        </Card>
      )}
      {r.estado === 'devolucion_pedida' && (
        <Card acento="var(--color-arcilla)">
          <h2 className="text-2xl font-bold">Registramos tu pedido</h2>
          <p className="mt-2">Tu constancia es el código <strong>{r.codigo}</strong>.</p>
          {r.devolucion_pedida_at && <p className="text-sm text-bosque/70">Fecha del pedido: {fechaHora(r.devolucion_pedida_at)}</p>}
          <p className="mt-2">Si ya habías transferido, te escribimos por WhatsApp para coordinar la devolución.</p>
        </Card>
      )}
      {r.estado === 'devuelta' && <Alerta tipo="exito">Ya cerramos esta reserva y su devolución. Código {r.codigo}.</Alerta>}

      {!baja && <Alerta>📌 Guardá este link: acá vas a ver el estado de tu reserva.</Alerta>}

      {puedePagar && (
        <Card>
          {r.estado === 'rechazada' && <div className="mb-3"><Alerta tipo="error">No pudimos validar el pago. Revisá el comprobante y subilo de nuevo, o escribinos.</Alerta></div>}
          <PagoTransferencia token={r.token} codigo={r.codigo} total={r.monto} pago={r.pago} yaSubido={r.estado === 'comprobante_enviado'}
            onSubido={cargar} funcionRegistro="registrar_comprobante_club" />
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <LinkButton variante="suave" to={linkWa(null, `Mi reserva de Universa Club: ${origen()}/universa-club/reserva/${r.token}`)}>Guardar link en WhatsApp</LinkButton>
        {contacto && <LinkButton variante="borde" to={linkWa(contacto, `¡Hola! Tengo una consulta sobre mi reserva ${r.codigo} de Universa Club`)}>Consultar</LinkButton>}
      </div>

      {!baja && (
        <Card className="space-y-3">
          {!confirmando
            ? <Button variante="borde" className="w-full" onClick={() => setConfirmando(true)}>Arrepentirme de la reserva</Button>
            : <>
                <h2 className="text-xl font-bold">¿Querés dejar tu reserva?</h2>
                <p>Vamos a registrar tu pedido con el código {r.codigo}. Si después cambiás de idea, vas a tener que reservar de nuevo.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variante="peligro" disabled={enviando} onClick={arrepentirme}>{enviando ? 'Registrando…' : 'Sí, dejar mi reserva'}</Button>
                  <Button variante="suave" disabled={enviando} onClick={() => setConfirmando(false)}>Volver</Button>
                </div>
              </>}
          {errBaja && <Alerta tipo="error">{errBaja}</Alerta>}
        </Card>
      )}
    </div>
  )
}
