/** Universa Club: textos, precio y cuenta de cobro. Se guardan en config 'club'; esto es el valor por defecto. */
export type ClubCfg = {
  titulo: string; bajada: string
  que_hacemos: string; por_que: string; que_es: string; por_que_te_invitamos: string
  texto_reserva: string; texto_devolucion: string; boton: string; texto_consentimiento: string
  precio: number | string; reservas_abiertas: boolean
  alias?: string | null; cvu?: string | null; titular?: string | null; billetera?: string | null
}

export const CLUB_DEFAULT: ClubCfg = {
  titulo: 'Universa Club',
  bajada: 'Crecer en red, mes a mes.',
  que_hacemos: 'Somos Micelia, una cooperativa que cultiva redes de personas que eligen crecer juntas. Creamos experiencias, encuentros y proyectos que integran bienestar, propósito y prosperidad.',
  por_que: 'Porque el verdadero crecimiento ocurre en comunidad. Como en el bosque, cada vínculo fortalece a toda la red.',
  que_es: 'Es el club de Micelia: un espacio para nutrirte y sostener tu crecimiento durante todo el año. Cada mes vas a recibir recursos digitales y físicos. Abre el 20 de marzo de 2027, con el año nuevo astrológico.',
  por_que_te_invitamos: 'Porque el club se está gestando ahora, y queremos que estés desde la semilla. Quienes reservan hoy entran primero.',
  texto_reserva: 'Ese valor queda completo a favor del precio definitivo. Cuando compartamos el precio y todo lo que incluye, elegís si entrás.',
  texto_devolucion: 'Si preferís no seguir, te devolvemos lo que pagaste por la reserva.',
  boton: 'Quiero reservar mi lugar',
  texto_consentimiento: 'Leí las condiciones de la reserva y acepto que Micelia use mis datos para gestionarla y contarme novedades de Universa Club.',
  precio: 8888,
  reservas_abiertas: false,
  alias: null, cvu: null, titular: null, billetera: null,
}

/** Mezcla lo guardado con los valores por defecto (un campo vacío vuelve al texto original). */
export function clubCompleto(v: unknown): ClubCfg {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return { ...CLUB_DEFAULT, ...Object.fromEntries(Object.entries(g).filter(([, x]) => x != null && x !== '')) }
}

/** Precio como número. Acepta 8888, "8.888" o "$ 8.888,00" (igual que la base). */
export function precioClub(p: number | string): number {
  return Number(String(p).replace(/,\d*\s*$/, '').replace(/\D/g, '')) || 0
}

/** "$8.888" */
export const pesosClub = (n: number) => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.')

/** Por qué no se puede reservar ahora, o null si está abierto. La base controla lo mismo. */
export function motivoCerrado(c: ClubCfg): string | null {
  if (c.reservas_abiertas !== true) return 'Las reservas todavía no están abiertas. Muy pronto vas a poder reservar tu lugar desde acá.'
  if (!c.alias?.trim() || !precioClub(c.precio)) return 'Las reservas están cerradas por ahora: estamos terminando de cargar los datos para el pago.'
  return null
}

export type ClubEstado = 'pendiente' | 'comprobante_enviado' | 'pagada' | 'rechazada' | 'devolucion_pedida' | 'devuelta'

export const CLUB_ESTADO: Record<ClubEstado, { t: string; c: string }> = {
  pendiente: { t: 'Pendiente de pago', c: 'var(--color-arcilla)' },
  comprobante_enviado: { t: 'Comprobante en revisión', c: 'var(--color-amor)' },
  pagada: { t: 'Pagada ✓', c: 'var(--color-exito)' },
  rechazada: { t: 'Pago rechazado', c: 'var(--color-error)' },
  devolucion_pedida: { t: 'Devolución pedida', c: 'var(--color-error)' },
  devuelta: { t: 'Devuelta', c: 'var(--color-bosque)' },
}

export type ReservaPublica = {
  codigo: string; token: string; nombre: string; monto: number; estado: ClubEstado
  tiene_comprobante: boolean; created_at: string; devolucion_pedida_at: string | null
  pago: { alias?: string | null; cvu?: string | null; titular?: string | null; billetera?: string | null }
}
