/** Textos de la página "Marcas aliadas" (propuesta). Se guardan en config 'propuesta'; esto es el valor por defecto. */
export type NivelTxt = { nombre: string; para: string; aportas: string; recibis: string; nota: string; monto?: string
  /** Textos SOLO para el mail de acuerdo (más detallados que la web). Vacío = se usan los de la web. */
  mail_compromiso?: string; mail_recibis?: string }
export type PropuestaTxt = {
  kicker: string; titulo: string; subtitulo: string; intro: string
  manana_titulo: string; manana_texto: string; tarde_titulo: string; tarde_texto: string
  invitacion: string; niveles_titulo: string; niveles: NivelTxt[]
  stand_titulo: string; stand_traer: string; brinda_titulo: string; brinda: string; lluvia: string
  marcas_titulo: string; cta_titulo: string; cta_texto: string; cta_boton: string; cta_dudas: string
  mensaje_invitacion: string
  pago_alias: string; pago_plazo: string; pago_texto: string
  acuerdo: string
  /** 'cerrada' = la página muestra solo las marcas (sin la propuesta ni el botón de postularse). */
  convocatoria: 'abierta' | 'cerrada'; cerrada_texto: string
}

export const PROPUESTA_DEFAULT: PropuestaTxt = {
  kicker: 'Marcas aliadas',
  titulo: 'Sé parte del Festival de Solsticio',
  subtitulo: 'Sábado 19 de diciembre · Una casona con parque en Guaymallén, Mendoza',
  intro: '**Micelia** es una cooperativa de trabajo de mujeres. Estamos armando el **Festival de Solsticio**: un día de arte, música, juegos, magia, comiditas ricas y marcas con sentido.',
  manana_titulo: 'Por la mañana', manana_texto: 'Yoga y cierre consciente de solsticio',
  tarde_titulo: 'Por la tarde', tarde_texto: 'El festival, con cierre artístico',
  invitacion: 'Nos encantaría que tu proyecto sea parte. Estos son los niveles para sumarte:',
  niveles_titulo: 'Niveles para ser parte',
  niveles: [
    { nombre: 'Semilla', monto: '',
      mail_compromiso: 'Aportar un premio o regalo para el sorteo\nVender 3 entradas con tu cupón de comunidad (quedan a $6.555 con descuento)',
      mail_recibis: 'Publicidad en redes de Micelia y de nuestras 5 marcas\nEspacio en la Guía de Regalos de la web de Micelia por el período de 1 (un) año', para: 'Solo para sponsors', aportas: 'Un premio o regalo para el sorteo\nVenta de 3 entradas', recibis: 'Publicidad en redes de Micelia y de nuestras 5 marcas', nota: '' },
    { nombre: 'Raíz', monto: '10000',
      mail_compromiso: 'Abonar $10.000 dentro de las 24 hs de recibido este email\nAceptar 1 posteo en Instagram (carrusel) en colaboración con Micelia\nDifundir las historias en las que te etiquetemos\nVender 3 entradas con tu cupón de comunidad (quedan a $6.555 con descuento) hasta el 18/12\nOpcional: un regalo para el sorteo',
      mail_recibis: 'Mención y difusión en redes (historias + carrusel)\nPresencia en el banner impreso del festival\nDifusión en Telegram (comunidad exclusiva)\nEspacio en la Guía de Regalos de la web de Micelia por el período de 1 (un) año\nOpcional: espacio y tiempo de hasta 1 hora para brindar tus servicios en el festival', para: 'Para sponsors y para quien quiera brindar una actividad', aportas: '$ 10.000\n1 posteo en redes en colaboración con Micelia\nOpcional: un regalo para el sorteo', recibis: 'Mención en redes\nMención en el banner general\nDifusión en el Telegram de Micelia\n1 actividad o taller (1 hora máximo)', nota: '' },
    { nombre: 'Copa', monto: '15000',
      mail_compromiso: 'Abonar $15.000 dentro de las 24 hs de recibido este email\nAceptar 1 posteo exclusivo para tu marca en Instagram, en colaboración con Micelia\nDifundir las historias en las que te etiquetemos\nVender 3 entradas con tu cupón de comunidad (quedan a $6.555 con descuento) hasta el 18/12\nEstar presente en la feria de 12 a 20 hs\nOpcional: un regalo para el sorteo',
      mail_recibis: 'Lugar para feriar en el festival\nMención y difusión en redes (historias + posteo)\nPresencia en el banner impreso del festival\nDifusión en Telegram (comunidad exclusiva)\nEspacio en la Guía de Regalos de la web de Micelia hasta marzo 2027', para: 'Con stand en el festival', aportas: '$ 15.000\n1 posteo en redes en colaboración con Micelia\nOpcional: un regalo para el sorteo', recibis: 'Stand en el festival\nMención en redes\nMención en el banner general\nDifusión en el Telegram de Micelia', nota: 'Se solicita presencia en el stand de 12 a 20 hs.' },
  ],
  stand_titulo: '🌳 Si tenés stand (nivel Copa), traé:',
  stand_traer: 'Gazebo\nMesa o perchero (lo que necesites para exhibir)\nMantel\nSilla o banquito\nLuminaria (opcional)\nDecoración (opcional)\nMercadería con precio\nCartelería con alias y medios de pago\nLogo de la marca visible en el stand',
  brinda_titulo: 'Micelia te brinda',
  brinda: 'Agua caliente (para el mate 🧉)\nAgua fría\nBaños',
  lluvia: '☔ El festival no se suspende por lluvia.',
  marcas_titulo: 'Nuestras marcas aliadas',
  cta_titulo: '¿Querés ser parte?',
  cta_texto: 'Contanos sobre tu marca o proyecto y qué nivel te interesa. El equipo de Alianzas te escribe. 🌿',
  cta_boton: 'Postularme',
  cta_dudas: '¿Dudas? Escribinos:',
  pago_alias: 'miceliacoop.mp',
  pago_plazo: '24 hs',
  pago_texto: 'En el concepto de la transferencia poné el nombre de tu marca. Después mandanos el comprobante respondiendo el mail de confirmación.',
  convocatoria: 'cerrada',
  cerrada_texto: 'Estas son las marcas que nos acompañan en el Festival de Solsticio. ¡Gracias por tejer esta red micelar con nosotras! 🌿',
  acuerdo: 'Compartí tu código de descuento {codigo} en tus redes y con tu comunidad. Es lo que más nos ayuda a que el festival llegue a más gente.\nAceptá las etiquetas y colaboraciones que te enviemos, y difundí las historias donde te etiquetemos.\nLas entradas con tu código se pueden vender hasta el viernes 18/12.',
  mensaje_invitacion: 'Hola {nombre}. Con Micelia, una cooperativa de trabajo de mujeres, estamos armando el Festival de Solsticio el sábado 19/12 en una casona con parque en Guaymallén. Va a ser un día de arte, música, juegos, magia, comiditas ricas y marcas con sentido, con yoga y cierre consciente de solsticio por la mañana, y el festival con cierre artístico por la tarde.\n\nNos encantaría que {proyecto} sea parte como sponsor. Acá te cuento qué recibe tu comunidad y cómo sumarte, con los niveles Semilla, Raíz y Copa: {link}\n\n¿Te parece que lo conversemos esta semana?',
}

/** Mezcla lo guardado con los valores por defecto (para que nunca falte un texto). */
export function propuestaCompleta(v: unknown): PropuestaTxt {
  const g = (v && typeof v === 'object' ? v : {}) as Partial<PropuestaTxt>
  const niveles = PROPUESTA_DEFAULT.niveles.map((n, i) => {
    const guardado: Partial<NivelTxt> = g.niveles?.[i] ?? {}
    // Niveles guardados antes de existir el campo "monto": usar el valor por defecto de ese nivel.
    return { ...n, ...guardado, monto: guardado.monto !== undefined ? guardado.monto : n.monto,
      // Textos del mail: si quedaron vacíos, van los de por defecto.
      mail_compromiso: guardado.mail_compromiso?.trim() ? guardado.mail_compromiso : n.mail_compromiso,
      mail_recibis: guardado.mail_recibis?.trim() ? guardado.mail_recibis : n.mail_recibis }
  })
  return { ...PROPUESTA_DEFAULT, ...g, niveles, acuerdo: g.acuerdo?.trim() ? g.acuerdo : PROPUESTA_DEFAULT.acuerdo }
}

export const lineas = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean)

/**
 * Monto a pagar de un nivel (ej. "$ 15.000"), o null si ese nivel no paga.
 * Sale del campo "Monto a pagar" del nivel; NO se deduce del texto de "Aportás".
 */
export function montoNivel(n: NivelTxt): string | null {
  const num = Number(String(n.monto ?? '').replace(/\D/g, ''))
  return num > 0 ? '$ ' + num.toLocaleString('es-AR') : null
}
