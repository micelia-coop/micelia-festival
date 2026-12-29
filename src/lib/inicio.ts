/** Inicio de la web: información general de Micelia. Se guarda en config 'inicio'; esto es el valor por defecto.
 *  Los textos salen del documento de cultura y comunicación validado por el Consejo (11/9/2026). */
export const INICIO_DEFAULT = {
  titulo: 'Micelia',
  bajada: 'Una cooperativa que cultiva redes de personas que eligen crecer juntas.',
  quienes_titulo: 'Quiénes somos',
  quienes: 'Somos como un bosque, donde cada talento encuentra tierra fértil y cada vínculo fortalece a toda la red.\n\nDiseñamos y ponemos al servicio de la comunidad experiencias, encuentros y proyectos que integran bienestar, propósito y prosperidad.\n\nCreemos que el verdadero crecimiento ocurre en comunidad. Y damos fe de que un mundo mejor es posible.',
  frases: 'Cultivamos una red que sostiene.\nElegimos compartir tierra fértil.\nCrecemos a nuestro tiempo. Como el bosque.',
  principios_titulo: 'Nuestros principios',
  principios: 'Cuidado | Amor, respeto y responsabilidad\nConfianza | Honestidad, compromiso y confianza\nPresencia | Escucha activa y comunicación consciente\nColaboración | Colaboración y cooperación\nBienestar | Calma, suavidad, liviandad, gozo y diversión',
  proyectos_titulo: 'Lo que estamos cultivando',
  sumate_titulo: 'Sumate a la comunidad',
  sumate_texto: 'Nuestra comunidad vive en Telegram. Ahí compartimos primero las novedades y los encuentros.',
}
export type InicioTxt = typeof INICIO_DEFAULT

/** Mezcla lo guardado con los valores por defecto (un campo vacío vuelve al texto original). */
export function inicioCompleto(v: unknown): InicioTxt {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return { ...INICIO_DEFAULT, ...Object.fromEntries(Object.entries(g).filter(([, x]) => x != null && x !== '')) }
}
