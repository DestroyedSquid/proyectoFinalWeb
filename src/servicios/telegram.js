"use strict";

/**
 * Servicio de integración con la API oficial de Telegram Bot.
 * Envía notificaciones de compras y consultas desde el backend sin exponer
 * el token del bot ni el chat_id en el navegador del cliente.
 */

const TIMEOUT_TELEGRAM_MS = 8000;

/**
 * Formatea centavos enteros a pesos mexicanos ($X,XXX.XX MXN).
 * @param {number} centavos
 * @returns {string}
 */
function formatearPesos(centavos) {
  const pesos = (Number(centavos) || 0) / 100;
  return `$${pesos.toFixed(2)} MXN`;
}

/**
 * Verifica si las credenciales de Telegram están configuradas en las variables de entorno.
 * @returns {boolean}
 */
function estaConfiguradoTelegram() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  return token.length > 0 && chatId.length > 0;
}

/**
 * Construye el texto formateado para compartir o consultar un producto en Telegram.
 * @param {object} producto Registro del producto obtenido desde SQLite
 * @param {string} [nota] Nota opcional escrita por el visitante
 * @returns {string}
 */
function construirMensajeProducto(producto, nota = "") {
  const lineas = [
    "🛒 Producto consultado en Tienda en Línea",
    `• Nombre: ${producto.nombre}`,
    `• Precio: ${formatearPesos(producto.precio_centavos)}`,
    `• Stock disponible: ${producto.stock} unidades`,
    `• Descripción: ${producto.descripcion}`,
    `• ID de catálogo: ${producto.id}`
  ];

  const notaLimpia = (nota || "").trim();
  if (notaLimpia) {
    lineas.push(`• Comentario: ${notaLimpia}`);
  }

  return lineas.join("\n");
}

/**
 * Construye el texto formateado para un mensaje de contacto desde la tienda.
 * @param {object} datos
 * @param {string} datos.nombre
 * @param {string} [datos.correo]
 * @param {string} datos.mensaje
 * @returns {string}
 */
function construirMensajeContacto({ nombre, correo = "", mensaje }) {
  const lineas = [
    "Nuevo mensaje de contacto - Tienda en Línea",
    `• Remitente: ${nombre}`
  ];

  const correoLimpio = (correo || "").trim();
  if (correoLimpio) {
    lineas.push(`• Correo: ${correoLimpio}`);
  }

  lineas.push(`• Mensaje: ${mensaje}`);
  return lineas.join("\n");
}

/**
 * Construye la notificación automática de un pedido pagado o que requiere revisión.
 * @param {object} datosPedido
 * @returns {string}
 */
function construirMensajePedido(datosPedido) {
  const esPagado = datosPedido.estado === "pagado";
  const encabezado = esPagado
    ? "Nuevo Pedido Pagado - Tienda en Línea"
    : "Pedido en Revisión - Tienda en Línea";

  const lineas = [
    encabezado,
    `• Folio: ${datosPedido.identificador_operacion}`,
    `• Estado: ${datosPedido.estado}`,
    `• Cliente: ${datosPedido.cliente.nombre} (${datosPedido.cliente.correo})`,
    `• Total: ${formatearPesos(datosPedido.total_centavos)}`
  ];

  if (datosPedido.id_transaccion) {
    lineas.push(`• Transacción Openpay: ${datosPedido.id_transaccion}`);
  }
  if (datosPedido.autorizacion) {
    lineas.push(`• Autorización: ${datosPedido.autorizacion}`);
  }
  if (Array.isArray(datosPedido.partidas) && datosPedido.partidas.length > 0) {
    lineas.push("• Artículos:");
    for (const p of datosPedido.partidas) {
      lineas.push(`  - ${p.cantidad}x ${p.nombre_producto} (${formatearPesos(p.subtotal_centavos)})`);
    }
  }
  if (!esPagado && datosPedido.mensaje_resultado) {
    lineas.push(`• Detalle: ${datosPedido.mensaje_resultado}`);
  }

  return lineas.join("\n");
}

/**
 * Construye un ticket electrónico completo de compra con desglose de tienda,
 * folio, autorización bancaria y partidas adquiridas.
 * @param {object} pedido Registro de la tabla pedidos (o equivalente)
 * @param {Array<object>} partidas Partidas de elementos_pedido
 * @returns {string}
 */
function construirTicketElectronico(pedido, partidas = []) {
  const nombreTienda = process.env.TIENDA_NOMBRE || "Tienda en Línea (Tiendas 3B)";
  const direccionTienda = process.env.TIENDA_DIRECCION || "3B, Jacobo de Lieja, Agrícola Metropolitana, Tláhuac, CDMX";
  const fechaTexto = pedido.creado_en || new Date().toISOString();

  const lineas = [
    "TICKET ELECTRÓNICO DE COMPRA",
    "================================",
    `${nombreTienda}`,
    `${direccionTienda}`,
    "--------------------------------",
    `• Folio: ${pedido.identificador_operacion}`,
    `• Fecha: ${fechaTexto}`,
    `• Estado: ${(pedido.estado || "pagado").toUpperCase()}`,
    `• Cliente: ${pedido.cliente_nombre}`,
    `• Correo: ${pedido.cliente_correo}`
  ];

  if (pedido.id_transaccion_openpay) {
    lineas.push(`• Transacción Openpay: ${pedido.id_transaccion_openpay}`);
  }
  if (pedido.codigo_autorizacion) {
    lineas.push(`• Autorización Bancaria: ${pedido.codigo_autorizacion}`);
  }

  lineas.push("--------------------------------");
  lineas.push("ARTÍCULOS:");

  if (Array.isArray(partidas) && partidas.length > 0) {
    for (const item of partidas) {
      const unitario = formatearPesos(item.precio_unitario_centavos);
      const subtotal = formatearPesos(item.subtotal_centavos);
      lineas.push(`• ${item.cantidad} x ${item.nombre_producto}`);
      lineas.push(`  (${unitario} c/u) -> ${subtotal}`);
    }
  } else {
    lineas.push("• Sin desglose de artículos");
  }

  lineas.push("--------------------------------");
  lineas.push(`TOTAL PAGADO: ${formatearPesos(pedido.total_centavos)}`);
  lineas.push("================================");
  lineas.push("¡Gracias por tu compra! Conserva este ticket para aclaraciones.");

  return lineas.join("\n");
}

/**
 * Envía un mensaje de texto plano a la API de Telegram Bot (sendMessage).
 * @param {string} texto Contenido del mensaje
 * @param {object} [opciones]
 * @param {typeof fetch} [opciones.fetchFn] Inyección opcional para pruebas unitarias
 * @returns {Promise<{enviado: boolean, message_id?: number, codigo_http?: number, error?: string}>}
 */
async function enviarMensajeTelegram(texto, opciones = {}) {
  if (!estaConfiguradoTelegram()) {
    return {
      enviado: false,
      codigo_http: 503,
      error: "La integración con Telegram no está configurada en el servidor (.env)."
    };
  }

  const token = process.env.TELEGRAM_BOT_TOKEN.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID.trim();
  const urlTelegram = `https://api.telegram.org/bot${token}/sendMessage`;
  const fetchFn = opciones.fetchFn || fetch;

  const controladorAbort = new AbortController();
  const temporizador = setTimeout(() => controladorAbort.abort(), TIMEOUT_TELEGRAM_MS);

  try {
    const respuesta = await fetchFn(urlTelegram, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: texto
      }),
      signal: controladorAbort.signal
    });

    clearTimeout(temporizador);
    const datos = await respuesta.json();

    if (!respuesta.ok || !datos.ok) {
      return {
        enviado: false,
        codigo_http: 502,
        error: (datos && datos.description) || `Error HTTP ${respuesta.status} de Telegram.`
      };
    }

    return {
      enviado: true,
      message_id: datos.result ? datos.result.message_id : undefined
    };
  } catch (err) {
    clearTimeout(temporizador);
    return {
      enviado: false,
      codigo_http: 502,
      error: err.name === "AbortError"
        ? "Tiempo de espera agotado al conectar con la API de Telegram."
        : "Error de red al conectar con la API de Telegram."
    };
  }
}

module.exports = {
  estaConfiguradoTelegram,
  construirMensajeProducto,
  construirMensajeContacto,
  construirMensajePedido,
  construirTicketElectronico,
  enviarMensajeTelegram
};
