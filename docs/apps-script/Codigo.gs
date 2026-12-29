/**
 * Festival de Solsticio · Micelia Cooperativa
 * Envío de mails desde el Gmail de Micelia.
 *
 * La base de datos (Supabase) llama a este script cada vez que pasa algo
 * (inscripción al desafío, registro de marca, pedido, pago validado...).
 * El script manda el mail a la persona y un aviso a la casilla de Micelia.
 * Todo queda en "Enviados" del Gmail de Micelia.
 *
 * CONFIGURACIÓN (Configuración del proyecto ⚙️ → Propiedades de la secuencia de comandos):
 *   SECRETO      → la clave que te da Supabase (obligatoria)
 *   AVISO_EMAIL  → a dónde llegan los avisos (opcional; si no está, va a esta misma cuenta)
 *
 * Para cambiar un texto: editá la sección TEXTOS de abajo y después
 * Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión → Implementar.
 */

const SITIO = 'https://festival-micelia.pages.dev';
const FIRMA = 'Micelia Cooperativa';
const CANAL_TELEGRAM = 'https://t.me/miceliacomunidad/85';
// Base de datos (la clave publicable es pública; la seguridad la da el SECRETO)
const SUPABASE_URL = 'https://yaarirnpxdvzmyzjtjws.supabase.co';
const SUPABASE_KEY = 'sb_publishable_d41nHH3n1IOn2iAQFWNAXQ_V4Kodm0Z';
const ALERTA_INSCRIPTAS = 70;

// ============================== TEXTOS ==============================

const TEXTOS = {

  desafio_inscripcion: (d) => ({
    asunto: '¡Bienvenida al Desafío de Gratitud! 💜',
    cuerpo: `
      <p>¡Hola ${nombre(d.nombre)}!</p>
      <p>Ya sos parte del <b>Desafío de Gratitud de 21 días</b> que preparamos junto a
      <b>Respira y Transfórmate</b>. Gracias por sumarte a este camino 🌿</p>
      <p>Cada día se habilita un video nuevo, cortito, para practicar la gratitud a tu ritmo.
      Los vas a encontrar acá:</p>
      ${boton(SITIO + '/desafio', 'Ir al desafío')}
      <p>Te recomendamos guardar ese link y elegir un momento del día para tu práctica.</p>
      <p>Y guardá esta fecha: el <b>sábado 19 de diciembre</b> cerramos el ciclo celebrando
      en comunidad en el <b>Festival de Solsticio</b>. Muy pronto te contamos más.</p>
      <p>Te dejamos a mano el acceso a Telegram:</p>
      ${boton(CANAL_TELEGRAM, 'Canal de Respira y Transfórmate en Telegram')}
      <p>Con gratitud,<br><b>RyT &amp; Micelia</b></p>`,
    aviso: `Nueva inscripta al desafío: ${d.nombre}`,
    avisoCuerpo: lista({ Nombre: d.nombre, Email: d.email, WhatsApp: d.whatsapp, Instagram: ig(d.instagram),
      Ciudad: d.ciudad, '¿Cómo se enteró?': d.como_se_entero, 'Total de inscriptas': d.total_inscriptas }),
  }),

  marca_postulacion: (d) => {
    const nivel = campo(d.mensaje, 'Nivel');
    const pago = campo(d.mensaje, 'Pago');
    const deFormNivel = /formulario de nivel/i.test(d.mensaje || '');
    const aliasM = (pago || '').match(/alias\s+(\S+)/i);
    const montoM = (pago || '').match(/\$\s?[\d.]+/);
    const plazoM = (pago || '').match(/\(([^)]+)\)\s*$/);
    return {
    para: emailDe(d.contacto),
    asunto: deFormNivel && nivel && nivel !== 'a definir' ? `¡Gracias por sumarte como ${nivel} al Festival de Solsticio! 🌿` : 'Recibimos tu postulación al Festival de Solsticio 🌿',
    cuerpo: `
      <p>¡Hola ${nombre(d.contacto)}!</p>
      <p>Recibimos los datos de <b>${esc(d.nombre)}</b>${deFormNivel && nivel ? ` para sumarse como <b>nivel ${esc(nivel)}</b>` : ''}
      al <b>Festival de Solsticio</b> del sábado 19 de diciembre. ¡Gracias!</p>
      ${pago ? `
        <p><b>Para confirmar tu lugar</b>, transferí <b>${montoM ? montoM[0] : ''}</b> al alias
        <b>${aliasM ? esc(aliasM[1]) : ''}</b> (Mercado Pago de Micelia) dentro de las <b>${plazoM ? esc(plazoM[1]) : '24 hs'}</b>.</p>
        <p>En el concepto poné el nombre de tu marca, y mandanos el comprobante <b>respondiendo este mail</b>.</p>`
      : `<p>El equipo de Alianzas de Micelia te va a escribir para coordinar los próximos pasos.</p>`}
      <p>Mientras tanto podés releer la propuesta completa acá:</p>
      ${boton(SITIO + '/marcas-aliadas', 'Ver la propuesta')}
      <p>Con gratitud,<br>${FIRMA}</p>`,
    aviso: `Nueva postulación${nivel ? ' (' + nivel + ')' : ''}: ${d.nombre}`,
    avisoCuerpo: lista({ Marca: d.nombre, Rubro: d.rubro, Instagram: ig(d.instagram), WhatsApp: d.whatsapp,
      Contacto: d.contacto, Descripción: d.descripcion, Mensaje: d.mensaje }) + boton(SITIO + '/panel/marcas', 'Ver en el panel'),
    };
  },

  marca_registro: (d) => ({
    // A la marca solo le escribimos la primera vez que completa el registro
    asunto: d.primera_vez ? `Recibimos el registro de ${d.nombre} 🌿` : null,
    cuerpo: `
      <p>¡Hola ${nombre(d.contacto_nombre)}!</p>
      <p>Recibimos el registro de <b>${esc(d.nombre)}</b> para el <b>Festival de Solsticio</b>
      del sábado 19 de diciembre. ¡Gracias por ser parte!</p>
      <p>Si necesitás cambiar algo (datos, logo o productos), podés volver a entrar con tu link personal:</p>
      ${boton(SITIO + '/' + d.registro_url, 'Editar mi registro')}
      <p>Ese link es solo para tu marca: no lo compartas.</p>
      <p>Cualquier duda, escribinos. Nos vemos en el bosque,<br>${FIRMA}</p>`,
    aviso: d.primera_vez ? `Marca registrada: ${d.nombre}` : `${d.nombre} actualizó su registro`,
    avisoCuerpo: lista({ Marca: d.nombre, Rubro: d.rubro, Instagram: ig(d.instagram), Contacto: d.contacto_nombre,
      WhatsApp: d.contacto_whatsapp, Email: d.contacto_email, 'Ofrece para el canje': d.canje_oferta,
      'Necesita para el puesto': d.necesidades, Productos: d.productos }) + boton(SITIO + '/panel/marcas', 'Ver en el panel'),
  }),

  // Lo manda Alianzas desde el panel (ficha de la marca → "Confirmar lugar y enviar mail")
  marca_confirmada: (d) => ({
    asunto: 'Tu lugar en el Festival de Micelia 🌿 acuerdo y próximos pasos',
    cuerpo: `
      <p>Hola${d.contacto_nombre ? ' ' + nombre(d.contacto_nombre) : ''}:</p>
      <p>¡Gracias por sumarte como marca aliada al <b>Festival de Micelia</b> del <b>sábado 19/12</b> en <b>Eviterna (Guaymallén)</b>!
      Te dejamos por escrito lo que acordamos, para que quede todo claro.</p>
      ${d.personal ? `<p>${esc(d.personal).replace(/\n/g, '<br>')}</p>` : ''}
      <p style="font-size:17px">Tu nivel: <b>${esc(String(d.nivel || '').toUpperCase())}</b>${d.monto ? ` (aporte: ${esc(d.monto)})` : ''}</p>
      ${ul('Te comprometés a:', d.aportas)}
      ${ul('Recibís de Micelia:', d.recibis)}
      ${(d.acuerdo || []).length ? `<div style="background:#f4f1fa;border-radius:12px;padding:12px 16px;margin:16px 0">
        <p style="margin-top:0"><b>Lo más importante para nosotras:</b></p><ul>${d.acuerdo.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${confirmarPresencia(d)}
      ${ul(d.stand_titulo, d.stand_traer)}
      ${ul(d.brinda_titulo, d.brinda)}
      ${d.lluvia ? `<p>${esc(d.lluvia)}</p>` : ''}
      ${d.tiene_logo ? '' : `<p>🎨 Si todavía no pudiste cargar el logo de tu marca en la web de Micelia,
        <b>adjuntalo en la respuesta a este mail</b> así armamos las piezas de difusión.</p>`}
      <p>Si algo de lo acordado no te cierra o tenés dudas, escribinos hoy mismo y lo charlamos.</p>
      ${boton(SITIO + '/marcas-aliadas', 'Ver la propuesta')}
      <p>¡Gracias por tejer esta red micelar con nosotras!<br>${FIRMA}</p>`,
    aviso: `Lugar confirmado: ${d.nombre} (${d.nivel})`,
    avisoCuerpo: lista({ Marca: d.nombre, Nivel: d.nivel, Email: d.email, Código: d.codigo, 'Monto a pagar': d.monto || 'Sin pago (responde OK)' }),
  }),

  // Automático: 36 hs después de la confirmación, solo Raíz y Copa (las que pagan), si en el panel no está tildado "Pagó".
  marca_recordatorio: (d) => ({
    asunto: `Recordatorio: tu lugar en el Festival de Micelia 🌿`,
    cuerpo: `
      <p>Hola${d.contacto_nombre ? ' ' + nombre(d.contacto_nombre) : ''}:</p>
      <p>Hace poco te mandamos el acuerdo de <b>${esc(d.nombre)}</b> (nivel <b>${esc(d.nivel)}</b>) para el
      <b>Festival de Micelia</b> del sábado 19/12, y todavía no nos llegó el comprobante de pago.</p>
      <p><b>Para confirmar tu lugar</b>, abonás <b>${esc(d.monto)}</b> al alias <b>${esc(d.alias)}</b> (Mercado Pago de Micelia),
      con el nombre de tu marca en el concepto, y nos <b>enviás el comprobante respondiendo este email</b>.</p>
      <p>Si ya lo hiciste, ¡gracias! Ignorá este mensaje. Y si algo no te cierra, escribinos y lo charlamos.</p>
      <p>¡Gracias por tejer esta red micelar con nosotras!<br>${FIRMA}</p>`,
  }),

  pedido_nuevo: (d) => {
    const esEntrada = d.tipo === 'entrada';
    const que = esEntrada ? 'tu reserva de entradas' : 'tu pedido de la Bolsa Celestial';
    let pago;
    const wa = d.pago && d.pago.whatsapp;
    if (d.metodo_pago === 'transferencia' && wa) {
      // Venta coordinada por WhatsApp (ej. la Mañana, que vende Den)
      const num = String(wa).replace(/\D/g, '').replace(/^0/, '');
      const intl = num.indexOf('54') === 0 ? num : '549' + num;
      const quien = esc(d.pago.cobra || 'quien vende');
      const texto = encodeURIComponent(`¡Hola! 🌿 Quiero comprar entradas para el Festival de Solsticio. Mi reserva es ${d.codigo}, a nombre de ${d.nombre}. ¿Me pasás los datos para pagar y las promos vigentes?`);
      pago = `
        <p><b>Para completar la compra</b>, escribile por WhatsApp a <b>${quien}</b>: te pasa los datos para pagar y las promos vigentes.
        Cuando reciba tu pago, <b>te llega otro mail con tus entradas</b> (con el QR para mostrar en la puerta).</p>
        ${boton('https://wa.me/' + intl + '?text=' + texto, 'Escribir por WhatsApp')}
        ${boton(SITIO + '/p/' + d.token, 'Ver mi pedido')}`;
    } else if (d.metodo_pago === 'transferencia') {
      pago = `
        <p><b>Para completar la compra:</b></p>
        <ol>
          <li>Transferí <b>${pesos(d.total)}</b> ${d.pago && d.pago.alias ? `al alias <b>${esc(d.pago.alias)}</b>` : 'al alias de Micelia'}
              ${d.pago && d.pago.titular ? `(titular: ${esc(d.pago.titular)})` : ''}, poniendo el código <b>${d.codigo}</b> en el concepto.</li>
          <li>Subí el comprobante en tu pedido:</li>
        </ol>
        ${boton(SITIO + '/p/' + d.token, 'Ver mi pedido y subir el comprobante')}
        <p>La reserva se mantiene 48 hs hasta que subas el comprobante.</p>`;
    } else {
      pago = `
        <p>Elegiste pagar <b>en efectivo</b>: abonás <b>${pesos(d.total)}</b> a una guardiana${esEntrada ? ' o en la puerta del festival' : ''},
        mencionando el código <b>${d.codigo}</b>. La reserva vence a las 48 hs si no se paga.</p>
        ${boton(SITIO + '/p/' + d.token, 'Ver mi pedido')}`;
    }
    return {
      asunto: `Recibimos ${que} · ${d.codigo}`,
      cuerpo: `
        <p>¡Hola ${nombre(d.nombre)}!</p>
        <p>Recibimos ${que} para el <b>Festival de Solsticio</b> 🌿</p>
        ${wa && d.metodo_pago === 'transferencia'
          ? detalle(d).replace('<p><b>Total:', '<p><b>Precio de lista:') + '<p>💜 Si te corresponde una promo, el monto final te lo confirma por WhatsApp.</p>'
          : detalle(d)}
        ${pago}
        <p>Gracias por acompañar a las marcas emprendedoras,<br>${FIRMA}</p>`,
      aviso: `Nuevo pedido ${d.codigo}: ${d.nombre} · ${pesos(d.total)} · ${d.metodo_pago}`,
      avisoCuerpo: lista({ Código: d.codigo, Tipo: d.tipo, Nombre: d.nombre, WhatsApp: d.whatsapp, Email: d.email,
        Instagram: ig(d.instagram), Total: pesos(d.total), 'Forma de pago': d.metodo_pago, Canal: d.canal,
        Retiro: d.entrega, 'Para regalar': d.es_regalo ? `Sí, a ${d.regalo_para || '—'}` : null }) + detalle(d),
    };
  },

  pedido_comprobante_enviado: (d) => ({
    asunto: `Recibimos tu comprobante · ${d.codigo}`,
    cuerpo: `
      <p>¡Hola ${nombre(d.nombre)}!</p>
      <p>Recibimos el comprobante de tu pedido <b>${d.codigo}</b>. En cuanto lo validemos te avisamos
      ${d.tipo === 'entrada' ? 'y se activan tus entradas' : ''}.</p>
      ${boton(SITIO + '/p/' + d.token, 'Ver mi pedido')}
      <p>${FIRMA}</p>`,
    aviso: `💸 Comprobante para validar: ${d.codigo} · ${d.nombre} · ${pesos(d.total)}`,
    avisoCuerpo: lista({ Código: d.codigo, Nombre: d.nombre, Total: pesos(d.total) }) + boton(SITIO + '/panel/pagos', 'Validar en el panel'),
  }),

  pedido_pagado: (d) => {
    if (d.tipo === 'entrada') {
      const entradas = (d.entradas || []).map((e) =>
        `<li><b>${esc(e.titular_nombre)}</b> · ${esc(e.tipo)} · <a href="${SITIO}/e/${e.token}">Ver entrada (QR)</a></li>`).join('');
      return {
        asunto: '¡Tu entrada para el Festival de Solsticio está confirmada! 🎟️',
        cuerpo: `
          <p>¡Hola ${nombre(d.nombre)}!</p>
          <p>Confirmamos tu pago. ${(d.entradas || []).length > 1 ? 'Estas son tus entradas' : 'Esta es tu entrada'}:</p>
          <ul>${entradas}</ul>
          <p>El día del festival mostrá el QR desde tu celular (es un festival cero papel 🌱).
          Si compraste para otras personas, reenviales su link.</p>
          <p><b>Sábado 19 de diciembre</b>. ¡Nos vemos en el bosque!<br>${FIRMA}</p>`,
      };
    }
    return {
      asunto: `Confirmamos tu Bolsa Celestial · ${d.codigo} 🎁`,
      cuerpo: `
        <p>¡Hola ${nombre(d.nombre)}!</p>
        <p>Confirmamos el pago de tu <b>Bolsa Celestial</b>.</p>
        ${detalle(d)}
        <p>${d.entrega === 'retiro_petruca' ? 'Retiro: <b>en el local de Petruca (calle Espejo, Ciudad de Mendoza)</b>. Te avisamos cuando esté lista.' : 'Entrega: <b>a coordinar</b>. Te escribimos por WhatsApp para acordarla.'}</p>
        ${boton(SITIO + '/p/' + d.token, 'Ver mi pedido')}
        <p>Gracias por regalar consciente 🌿<br>${FIRMA}</p>`,
    };
  },

  pedido_rechazado: (d) => ({
    asunto: `No pudimos validar tu pago · ${d.codigo}`,
    cuerpo: `
      <p>¡Hola ${nombre(d.nombre)}!</p>
      <p>No pudimos validar el pago de tu pedido <b>${d.codigo}</b>. Puede que el comprobante no se vea bien
      o que el monto no coincida. ¿Nos lo mandás de nuevo?</p>
      ${boton(SITIO + '/p/' + d.token, 'Subir el comprobante otra vez')}
      <p>Si ya transferiste y creés que es un error, respondé este mail y lo revisamos.<br>${FIRMA}</p>`,
  }),

  // Mail diario del Desafío (lo manda enviarDesafioDiario a las 6 am)
  desafio_dia: (dia, nombrePersona) => ({
    asunto: `🌿 Día ${dia.dia} del Desafío de Gratitud: ya está disponible`,
    cuerpo: `
      <p>¡Buen día!</p>
      <p>Ya podés ver el video del <b>Día ${dia.dia}</b>${dia.titulo && !/^d[ií]a \d+$/i.test(dia.titulo) ? `: <b>${esc(dia.titulo)}</b>` : ''}.</p>
      ${dia.descripcion ? `<p>${esc(dia.descripcion)}</p>` : ''}
      ${boton(dia.youtube_url || (SITIO + '/desafio#dias'), 'Ver el video de hoy')}
      <p style="font-size:13px"><a href="${SITIO}/desafio#dias" style="color:#2A4030">Ver todos los días del desafío</a></p>
      <p>Elegí un momento tranquilo del día para tu práctica 💜</p>
      ${boton(CANAL_TELEGRAM, 'Canal de Respira y Transfórmate en Telegram')}
      <p>Con gratitud,<br><b>Den</b><br>Respira y Transfórmate</p>
      <p style="font-size:13px">Acompaña<br><b>${FIRMA}</b></p>
      <p style="font-size:12px;color:#888">Si no querés recibir más estos mails, respondé con la palabra BAJA.</p>`,
  }),

  prueba: () => ({
    aviso: '✅ Prueba de mails del Festival de Solsticio',
    avisoCuerpo: '<p>Si te llegó este mail, la conexión entre Supabase y el Gmail de Micelia funciona.</p>',
  }),
};

// ============================== MOTOR ==============================

/** Etiqueta de Gmail según el tipo de mail. */
function etiquetaDe(evento) { return /^desafio/.test(evento) ? 'Desafío' : 'Festival'; }

function doPost(e) {
  try {
    const pedido = JSON.parse(e.postData.contents);
    const secreto = PropertiesService.getScriptProperties().getProperty('SECRETO');
    if (!secreto || pedido.secreto !== secreto) return respuesta('no autorizado');
    const plantilla = TEXTOS[pedido.evento];
    if (!plantilla) return respuesta('evento desconocido');
    const d = pedido.datos || {};
    const t = plantilla(d);
    const destinatario = t.para || d.email || d.contacto_email;
    const etiqueta = etiquetaDe(pedido.evento);
    // 1) El mail a la persona (inscripta, marca, compradora) sale siempre.
    if (t.asunto && destinatario) { enviar(destinatario, t.asunto, t.cuerpo, etiqueta, false); contarEnvio(); }
    // 2) Los avisos internos tienen MENOS prioridad que el mail diario del desafío:
    //    solo salen si sobra cupo de Gmail (todo se ve igual en el panel).
    //    Las nuevas inscriptas al desafío ya no generan aviso (se ven en Panel → Desafío).
    //    Si no hay lugar, el aviso NO se pierde: queda guardado y llega después en un solo mail resumen.
    if (t.aviso && !d.reenvio && pedido.evento !== 'desafio_inscripcion') {   // en un reenvío no avisamos de nuevo
      avisar(casillaAvisos(), '[' + etiqueta + '] ' + t.aviso, t.avisoCuerpo || '', etiqueta, true);
    }
    // Si el pedido lo cobra otra cuenta (ej. la Mañana → Respira y Transfórmate), le avisamos también a esa persona.
    const avisoExtra = d.pago && d.pago.aviso_email;
    if (t.aviso && avisoExtra && avisoExtra !== casillaAvisos() && /^pedido_(nuevo|comprobante_enviado)$/.test(pedido.evento)) {
      avisar(avisoExtra, '[Festival · Mañana] ' + t.aviso,
        (t.avisoCuerpo || '') + boton(SITIO + '/panel/pagos', 'Ver y validar en el panel'), etiqueta, false);
    }
    return respuesta('ok');
  } catch (err) {
    console.error(err);
    return respuesta('error: ' + err);
  }
}

// ======================= PRIORIDAD DEL CUPO DE GMAIL =======================
// Gmail deja ~100 destinatarios cada 24 hs. El mail diario del desafío va primero:
// le reservamos un lugar por cada inscripta (+5 de margen) y el resto queda para lo demás.

function claveHoy(prefijo) {
  return prefijo + Utilities.formatDate(new Date(), 'America/Argentina/Mendoza', 'yyyyMMdd');
}

/** Cuenta los mails que NO son del desafío diario mandados hoy. */
function contarEnvio() {
  const props = PropertiesService.getScriptProperties();
  const k = claveHoy('ENVIOS_');
  props.setProperty(k, String(Number(props.getProperty(k) || 0) + 1));
}

/** ¿Queda lugar para un aviso interno sin quitarle cupo al desafío de mañana? */
function hayLugarParaAvisos() {
  const props = PropertiesService.getScriptProperties();
  const usados = Number(props.getProperty(claveHoy('ENVIOS_')) || 0);
  const inscriptas = Number(props.getProperty('INSCRIPTAS') || 80);
  const libres = Math.max(100 - inscriptas - 5, 0);
  return usados < libres && MailApp.getRemainingDailyQuota() > 5;
}

/** Manda un aviso interno si hay cupo; si no, lo guarda para el resumen. */
function avisar(para, asunto, cuerpo, etiqueta, conEtiqueta) {
  if (hayLugarParaAvisos()) {
    enviar(para, asunto, cuerpo, etiqueta, conEtiqueta);
    contarEnvio();
    return;
  }
  const clave = 'COLA_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
  const hora = Utilities.formatDate(new Date(), 'America/Argentina/Mendoza', 'dd/MM HH:mm');
  PropertiesService.getScriptProperties().setProperty(clave, JSON.stringify({
    para, asunto, hora, etiqueta, conEtiqueta, cuerpo: String(cuerpo).slice(0, 7000),
  }));
}

/**
 * Manda los avisos guardados: UN solo mail por destinatario con todos juntos
 * (así gasta 1 lugar del cupo aunque sean muchos). Se llama cuando el desafío del día ya salió completo.
 */
function enviarAvisosPendientes() {
  const props = PropertiesService.getScriptProperties();
  const todas = props.getProperties();
  const claves = Object.keys(todas).filter((k) => k.indexOf('COLA_') === 0).sort();
  if (!claves.length) return;
  const porPara = {};
  claves.forEach((k) => {
    try { const a = JSON.parse(todas[k]); a.clave = k; (porPara[a.para] = porPara[a.para] || []).push(a); }
    catch (err) { props.deleteProperty(k); }
  });
  Object.keys(porPara).forEach((para) => {
    if (MailApp.getRemainingDailyQuota() <= 3) return;   // siempre dejamos un mínimo de margen
    const lista = porPara[para];
    const html = '<p>Estos avisos quedaron guardados porque el cupo de Gmail estaba reservado para el mail del desafío:</p>'
      + lista.map((a) => `<hr><p><b>${esc(a.asunto)}</b><br><small>${esc(a.hora)}</small></p>${a.cuerpo}`).join('');
    const etiqueta = lista.some((a) => a.etiqueta === 'Festival') ? 'Festival' : 'Desafío';
    try {
      enviar(para, `[Resumen] ${lista.length} aviso${lista.length === 1 ? '' : 's'} pendiente${lista.length === 1 ? '' : 's'}`,
        html, etiqueta, lista.some((a) => a.conEtiqueta));
      contarEnvio();
      lista.forEach((a) => props.deleteProperty(a.clave));
    } catch (err) { console.error('No se pudo mandar el resumen a ' + para, err); }
  });
}

function doGet() { return respuesta('Mails del Festival de Solsticio: funcionando 🌿'); }

// ======================= MAIL DIARIO DEL DESAFÍO =======================

/** Lo ejecuta el activador todos los días a las 6 am. */
function enviarDesafioDiario() {
  const secreto = PropertiesService.getScriptProperties().getProperty('SECRETO');
  const datos = llamarSupabase('desafio_pendientes_hoy', { p_secreto: secreto, p_limite: 90 });
  avisarSiHayMuchas(datos.total_inscriptas);
  if (datos.total_inscriptas) PropertiesService.getScriptProperties().setProperty('INSCRIPTAS', String(datos.total_inscriptas));
  if (!datos.dia) { console.log('Hoy no hay día publicado con video.'); enviarAvisosPendientes(); return; }
  const cupo = Math.max(MailApp.getRemainingDailyQuota() - 3, 0);   // el desafío tiene prioridad: casi todo el cupo es para él
  const enviados = [];
  for (const p of datos.pendientes.slice(0, cupo)) {
    try {
      const t = TEXTOS.desafio_dia(datos.dia, p.nombre);
      enviar(p.email, t.asunto, t.cuerpo, 'Desafío', false);
      enviados.push(p.id);
    } catch (err) { console.error('No se pudo enviar a ' + p.email, err); }
  }
  if (enviados.length) llamarSupabase('desafio_marcar_enviados', { p_secreto: secreto, p_dia: datos.dia.dia, p_ids: enviados });
  const faltan = datos.pendientes.length - enviados.length;
  console.log(`Día ${datos.dia.dia}: enviados ${enviados.length}, sin enviar ${faltan}`);
  if (faltan === 0) enviarAvisosPendientes();   // con el desafío del día completo, mandamos los avisos guardados
  const hoyClave = 'ALERTA_CUPO_' + Utilities.formatDate(new Date(), 'America/Argentina/Mendoza', 'yyyyMMdd');
  const yaAvisado = PropertiesService.getScriptProperties().getProperty(hoyClave);
  if (faltan > 0 && !yaAvisado) PropertiesService.getScriptProperties().setProperty(hoyClave, 'si');
  if (faltan > 0 && !yaAvisado) enviar(casillaAvisos(), `[Desafío] ⚠️ Mail del día: faltaron ${faltan} por el límite diario de Gmail`,
    `<p>Hoy no alcanzó el cupo de Gmail para mandar el mail del desafío a todas (faltan ${faltan}).</p>
     <p>No hace falta hacer nada: cada hora (7 a 22 hs) el sistema vuelve a intentar y les manda a las que faltan a medida que Gmail libera cupo.</p>
     <p>Si es urgente, se puede mandar a mano con CCO y después marcarlas como enviadas.</p>`, 'Desafío', true);
}

/**
 * Ejecutar UNA sola vez: programa
 *  - el envío diario a las 6 am (hora de Mendoza), y
 *  - una revisión cada hora (7 a 22 hs) por si el video del día se publicó más tarde
 *    o se inscribió alguien nuevo: les manda solo a las que todavía no lo recibieron.
 */
function instalarEnvioDiario() {
  ScriptApp.getProjectTriggers()
    .filter((t) => ['enviarDesafioDiario', 'revisarDesafioCadaHora'].includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('enviarDesafioDiario').timeBased().everyDays(1).atHour(6).nearMinute(0)
    .inTimezone('America/Argentina/Mendoza').create();
  ScriptApp.newTrigger('revisarDesafioCadaHora').timeBased().everyHours(1).create();
  console.log('Listo: el mail del desafío sale a las 6 am, y cada hora (7 a 22 hs) se revisa si falta mandarlo.');
}

/** Lo ejecuta el activador cada hora: solo actúa entre las 7 y las 22 (hora de Mendoza). */
function revisarDesafioCadaHora() {
  const hora = Number(Utilities.formatDate(new Date(), 'America/Argentina/Mendoza', 'H'));
  if (hora < 7 || hora > 22) return;
  enviarDesafioDiario();
  try { recordarMarcas(); } catch (err) { console.error('Recordatorio de marcas', err); }
}

/** Recordatorio a las marcas confirmadas hace 36 hs que todavía no figuran como "Pagó" (solo Raíz y Copa). Corre cada hora. */
function recordarMarcas() {
  const secreto = PropertiesService.getScriptProperties().getProperty('SECRETO');
  const marcas = llamarSupabase('marcas_recordatorio_pendientes', { p_secreto: secreto }) || [];
  const hechas = [];
  for (const d of marcas) {
    if (MailApp.getRemainingDailyQuota() <= 3) break;   // si no hay cupo, queda para la próxima hora
    try {
      const t = TEXTOS.marca_recordatorio(d);
      enviar(d.email, t.asunto, t.cuerpo, 'Festival', false);
      contarEnvio();
      hechas.push(d.id);
    } catch (err) { console.error('No se pudo recordar a ' + d.email, err); }
  }
  if (hechas.length) llamarSupabase('marcas_marcar_recordadas', { p_secreto: secreto, p_ids: hechas });
  console.log('Recordatorios a marcas: ' + hechas.length);
}

/** Para ver cómo queda: manda el mail del día de hoy SOLO a la casilla de avisos (no a las inscriptas). */
function probarDesafioDiario() {
  const secreto = PropertiesService.getScriptProperties().getProperty('SECRETO');
  const datos = llamarSupabase('desafio_pendientes_hoy', { p_secreto: secreto, p_limite: 0 });
  const dia = datos.dia || { dia: 1, titulo: 'Ejemplo', descripcion: 'Hoy no hay un día publicado con video: esto es un ejemplo.' };
  const t = TEXTOS.desafio_dia(dia, 'Micelia');
  enviar(casillaAvisos(), '[PRUEBA] ' + t.asunto, t.cuerpo, 'Desafío', false);
  console.log('Inscriptas: ' + datos.total_inscriptas + ' · Día de hoy: ' + (datos.dia ? datos.dia.dia : 'ninguno publicado'));
}

function avisarSiHayMuchas(total) {
  const props = PropertiesService.getScriptProperties();
  if (total >= ALERTA_INSCRIPTAS && !props.getProperty('ALERTA_ENVIADA')) {
    enviar(casillaAvisos(), `[Desafío] 📣 Ya hay ${total} inscriptas`,
      `<p>Llegaron a ${total} inscriptas. El Gmail de Micelia manda unos 100 mails por día: conviene ver cómo seguimos con el mail diario.</p>`, 'Desafío', true);
    props.setProperty('ALERTA_ENVIADA', 'si');
  }
}

function llamarSupabase(funcion, args) {
  const r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/' + funcion, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(args), muteHttpExceptions: true,
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
  });
  if (r.getResponseCode() >= 300) throw new Error(funcion + ': ' + r.getResponseCode() + ' ' + r.getContentText());
  return JSON.parse(r.getContentText());
}

/** Para probar desde el editor: Ejecutar → probar */
function probar() {
  const t = TEXTOS.prueba();
  enviar(casillaAvisos(), '[Festival] ' + t.aviso, t.avisoCuerpo, 'Festival', false);
}

/**
 * estilo: 'Desafío' o 'Festival' (encabezado del mail).
 * conEtiqueta: true solo para los avisos internos, así en Gmail cada etiqueta muestra únicamente esos avisos.
 */
function enviar(para, asunto, html, estilo, conEtiqueta) {
  if (!para || !/@/.test(para)) return;
  // MailApp (y no GmailApp) porque respeta los emojis del asunto y del texto.
  MailApp.sendEmail({
    to: para, subject: asunto, name: FIRMA,
    body: html.replace(/<[^>]+>/g, '').replace(/\n\s+/g, '\n').trim(),
    htmlBody: envoltorio(html, estilo),
  });
  if (estilo && conEtiqueta) etiquetar(para, asunto, estilo);
}

/** Pone la etiqueta (Desafío / Festival) al mail recién enviado. Si falla, no frena el envío. */
function etiquetar(para, asunto, nombreEtiqueta) {
  try {
    const etiqueta = GmailApp.getUserLabelByName(nombreEtiqueta) || GmailApp.createLabel(nombreEtiqueta);
    const q = 'in:sent to:' + para + ' subject:"' + asunto.replace(/"/g, '') + '" newer_than:1d';
    const hilos = GmailApp.search(q, 0, 1);
    if (hilos.length) hilos[0].addLabel(etiqueta);
  } catch (err) { console.error('etiquetar', err); }
}

function casillaAvisos() {
  return PropertiesService.getScriptProperties().getProperty('AVISO_EMAIL') || Session.getEffectiveUser().getEmail();
}

function respuesta(t) { return ContentService.createTextOutput(t); }

// ---------- ayudas de formato ----------
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
/** Valor de una línea "Clave: valor" dentro de un texto. */
function campo(texto, clave) {
  const m = String(texto || '').match(new RegExp('^' + clave + ':\\s*(.+)$', 'mi'));
  return m ? m[1].trim() : null;
}
function emailDe(texto) {
  const m = String(texto || '').match(/[^\s@·]+@[^\s@·]+\.[^\s@·]+/);
  return m ? m[0] : null;
}
function nombre(s) { return esc(String(s || '').trim().split(/[\s·]+/)[0] || ''); }
function pesos(n) { return n == null ? '—' : '$ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function ig(u) { return u ? '@' + u + ' (instagram.com/' + u + ')' : null; }
function boton(url, texto) {
  return `<p style="margin:20px 0"><a href="${url}" style="background:#2A4030;color:#ffffff;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:bold;display:inline-block">${esc(texto)}</a></p>`;
}
function ul(titulo, items) {
  return titulo && (items || []).length ? `<p><b>${esc(titulo)}</b></p><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
}
/** Cómo confirma la marca: con el comprobante (si paga) o respondiendo OK (Semilla). */
function confirmarPresencia(d) {
  return d.monto
    ? `<p><b>Para confirmar tu lugar:</b> abonar <b>${esc(d.monto)}</b> dentro de las <b>${esc(d.plazo || '24 hs')}</b> de recibido este email.</p>
       <p><b>Datos para el pago:</b> alias <b>${esc(d.alias)}</b> (Mercado Pago de Micelia). En el concepto poné el nombre de tu marca.
       Una vez abonado, <b>enviános el comprobante respondiendo este email</b>. Al responder, das tu conformidad con lo acordado.</p>`
    : `<p><b>Para confirmar tu lugar:</b> respondé este email con un <b>OK</b> (así nos das tu conformidad con lo acordado)
       y tené vendidas las <b>3 entradas</b> con tu código <b>hasta el 18/12</b>.</p>`;
}
function lista(obj) {
  return '<table style="border-collapse:collapse">' + Object.keys(obj).filter((k) => obj[k] != null && obj[k] !== '')
    .map((k) => `<tr><td style="padding:4px 12px 4px 0;color:#2A4030;font-weight:bold;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(obj[k])}</td></tr>`).join('') + '</table>';
}
function detalle(d) {
  const items = (d.items || []).map((i) => `<li>${i.cantidad} × ${esc(i.nombre)} · ${pesos(i.cantidad * i.precio_unit)}</li>`).join('');
  return items ? `<ul>${items}</ul><p><b>Total: ${pesos(d.total)}</b></p>` : '';
}
function envoltorio(html, etiqueta) {
  const desafio = etiqueta === 'Desafío';
  const color = desafio ? '#7E6E9A' : '#C38065';
  const titulo = desafio ? 'Desafío de Gratitud · por Respira y Transfórmate' : 'Festival de Solsticio · Micelia';
  return `<div style="background:#F5F0EA;padding:24px;font-family:Arial,sans-serif;color:#2A4030;line-height:1.5">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px;border-top:8px solid ${desafio ? '#A497BB' : color}">
      <p style="margin:0 0 16px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${color};font-weight:bold">${titulo}</p>
      ${html}
    </div></div>`;
}
