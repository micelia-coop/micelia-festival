/**
 * Entrega de la bolsa. La base guarda dos valores: 'retiro_petruca' y 'retiro_festival'.
 * El festival fue el 19/12/2026: desde el 20/12, el segundo significa "Coordinar particular".
 * Así no hace falta una migración y los pedidos viejos conservan lo que eligieron.
 */
export const eraRetiroFestival = (entrega: string | null, fecha: string) =>
  entrega === 'retiro_festival' && new Date(fecha) < new Date('2026-12-20T00:00:00-03:00')
