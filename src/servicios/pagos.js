"use strict";
const { obtenerBD } = require("../bd.js");
const bd = obtenerBD();
const {
  construirMensajePedido,
  construirTicketElectronico,
  enviarMensajeTelegram
} = require("./telegram.js");

/**
 * Envía notificación o ticket electrónico a Telegram en segundo plano sin bloquear ni afectar el flujo de cobro.
 * @param {object} datosPedido
 */
function notificarTelegramSegundoPlano(datosPedido) {
  if (process.env.TELEGRAM_SILENCIOSO_PRUEBAS === "1") {
    return;
  }
  try {
    let texto;
    if (datosPedido.estado === "pagado") {
      texto = construirTicketElectronico(
        {
          identificador_operacion: datosPedido.identificador_operacion,
          estado: "pagado",
          cliente_nombre: datosPedido.cliente.nombre,
          cliente_correo: datosPedido.cliente.correo,
          total_centavos: datosPedido.total_centavos,
          id_transaccion_openpay: datosPedido.id_transaccion,
          codigo_autorizacion: datosPedido.autorizacion,
          creado_en: datosPedido.creado_en || new Date().toLocaleString("es-MX")
        },
        datosPedido.partidas
      );
    } else {
      texto = construirMensajePedido(datosPedido);
    }
    void enviarMensajeTelegram(texto).catch(() => {});
  } catch {
    // Nunca interrumpir el flujo principal de pagos por un fallo en notificaciones
  }
}

/**
 * Consulta un pedido y sus partidas originales en SQLite por su folio UUID.
 * @param {string} identificadorOperacion
 * @returns {{pedido: object, partidas: Array<object>}|null}
 */
function obtenerPedidoConPartidas(identificadorOperacion) {
  const pedido = bd.prepare("SELECT * FROM pedidos WHERE identificador_operacion = ?").get(identificadorOperacion);
  if (!pedido) {
    return null;
  }

  const partidas = bd.prepare(`
    SELECT id_producto, nombre_producto, cantidad, precio_unitario_centavos, subtotal_centavos
    FROM elementos_pedido
    WHERE id_pedido = ?
    ORDER BY id ASC
  `).all(pedido.id);

  return { pedido, partidas };
}

// Códigos de error de Openpay que representan rechazos bancarios definitivos
const CODIGOS_RECHAZO_DEFINITIVO = new Set([
  3001, // La tarjeta fue declinada por el banco emisor
  3002, // La tarjeta ha expirado
  3003, // La tarjeta no tiene fondos suficientes
  3004, // La tarjeta fue reportada como robada o perdida
  3005, // La tarjeta tiene sospecha de fraude
  3006, // La operación no está permitida para este tipo de tarjeta
  3009, // La tarjeta fue reportada como perdida
  3010, // El banco emisor restringió la tarjeta
  3011, // El banco requiere que el cliente llame
  3012, // Se requiere solicitud de autenticación bancaria
  1001  // Formato inválido en campos de tarjeta / token inexistente
]);

/**
 * Traduce códigos y descripciones de Openpay a mensajes amigables en español.
 * @param {number|string} codigo
 * @param {string} descripcionOriginal
 * @returns {string}
 */
function traducirErrorOpenpay(codigo, descripcionOriginal) {
  const numCodigo = Number(codigo);
  switch (numCodigo) {
    case 3001:
      return "La tarjeta fue declinada por el banco emisor. Por favor contacte a su banco o intente con otra tarjeta.";
    case 3002:
      return "La tarjeta ha expirado. Por favor verifique la fecha de vencimiento.";
    case 3003:
      return "Fondos insuficientes para completar la transacción.";
    case 3004:
    case 3009:
      return "La tarjeta tiene un reporte de robo o extravío.";
    case 3005:
      return "La transacción fue rechazada por las reglas de seguridad bancarias.";
    default:
      return descripcionOriginal || "El pago no pudo ser procesado por el procesador bancario.";
  }
}

/**
 * Procesa la compra completa: reserva de stock atómica, cobro en Openpay Sandbox y resolución idempotente.
 * @param {object} parametros
 * @returns {Promise<object>}
 */
async function procesarPago({
  identificador_operacion,
  token_id,
  device_session_id,
  cliente,
  elementos,
  ipCliente
}) {
  // 0. Validar credenciales de Openpay antes de tocar inventario
  const openpayId = (process.env.OPENPAY_ID || "").trim();
  const llavePrivada = (process.env.OPENPAY_LLAVE_PRIVADA || "").trim();
  if (!openpayId || !llavePrivada) {
    const error = new Error("La pasarela de pagos Openpay no está configurada en el servidor.");
    error.codigo = 503;
    throw error;
  }

  // 1. Verificación previa de idempotencia en SQLite
  const pedidoExistente = bd.prepare("SELECT * FROM pedidos WHERE identificador_operacion = ?").get(identificador_operacion);

  if (pedidoExistente) {
    const partidasExistentes = bd.prepare("SELECT id_producto, cantidad FROM elementos_pedido WHERE id_pedido = ? ORDER BY id_producto ASC").all(pedidoExistente.id);

    const elementosNormalizados = [...elementos].sort((a, b) => a.id_producto - b.id_producto);
    const coincide = partidasExistentes.length === elementosNormalizados.length &&
      partidasExistentes.every((p, idx) => p.id_producto === elementosNormalizados[idx].id_producto && p.cantidad === elementosNormalizados[idx].cantidad);

    if (!coincide) {
      const error = new Error("Conflicto de idempotencia: el identificador de operación ya fue utilizado para una compra con diferente contenido o importe.");
      error.codigo = 409;
      throw error;
    }

    return {
      exito: pedidoExistente.estado === "pagado",
      idempotente: true,
      id_pedido: pedidoExistente.id,
      identificador_operacion: pedidoExistente.identificador_operacion,
      estado: pedidoExistente.estado,
      total_centavos: pedidoExistente.total_centavos,
      autorizacion: pedidoExistente.codigo_autorizacion,
      mensaje: pedidoExistente.estado === "pagado"
        ? "La compra ya fue pagada exitosamente con anterioridad."
        : `La compra se encuentra actualmente en estado: ${pedidoExistente.estado}`
    };
  }

  // 2. FASE 1: Verificación de productos, cálculo estricto en backend y reserva atómica de inventario
  let totalCentavos = 0;
  const partidasValidadas = [];

  for (const item of elementos) {
    const prod = bd.prepare("SELECT id, nombre, precio_centavos, stock, activo FROM productos WHERE id = ?").get(item.id_producto);
    if (!prod || prod.activo !== 1) {
      const error = new Error(`El producto con ID ${item.id_producto} no existe o no está activo.`);
      error.codigo = 400;
      throw error;
    }
    if (!Number.isInteger(item.cantidad) || item.cantidad <= 0) {
      const error = new Error(`Cantidad inválida para el producto '${prod.nombre}'. Debe ser un entero positivo.`);
      error.codigo = 400;
      throw error;
    }
    if (prod.stock < item.cantidad) {
      const error = new Error(`Existencias insuficientes para '${prod.nombre}'. Disponibles: ${prod.stock}, Solicitadas: ${item.cantidad}.`);
      error.codigo = 400;
      throw error;
    }

    const subtotalCentavos = prod.precio_centavos * item.cantidad;
    totalCentavos += subtotalCentavos;

    partidasValidadas.push({
      id_producto: prod.id,
      nombre_producto: prod.nombre,
      precio_unitario_centavos: prod.precio_centavos,
      cantidad: item.cantidad,
      subtotal_centavos: subtotalCentavos
    });
  }

  // Transacción atómica cerrada en SQLite para reservar stock y crear pedido en 'pendiente'
  let idPedidoNuevo = null;
  bd.exec("BEGIN TRANSACTION;");
  try {
    for (const partida of partidasValidadas) {
      const resStock = bd.prepare(`
        UPDATE productos
        SET stock = stock - ?, actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ? AND stock >= ? AND activo = 1
      `).run(partida.cantidad, partida.id_producto, partida.cantidad);

      if (resStock.changes !== 1) {
        throw new Error(`No fue posible reservar existencias para '${partida.nombre_producto}'.`);
      }
    }

    const resPedido = bd.prepare(`
      INSERT INTO pedidos (
        identificador_operacion, estado, cliente_nombre, cliente_correo,
        total_centavos, expira_reserva_en, creado_en
      ) VALUES (?, 'pendiente', ?, ?, ?, datetime('now', '+15 minutes'), CURRENT_TIMESTAMP)
    `).run(identificador_operacion, cliente.nombre, cliente.correo, totalCentavos);

    idPedidoNuevo = Number(resPedido.lastInsertRowid);

    const insElemento = bd.prepare(`
      INSERT INTO elementos_pedido (
        id_pedido, id_producto, nombre_producto, cantidad, precio_unitario_centavos, subtotal_centavos
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const partida of partidasValidadas) {
      insElemento.run(
        idPedidoNuevo,
        partida.id_producto,
        partida.nombre_producto,
        partida.cantidad,
        partida.precio_unitario_centavos,
        partida.subtotal_centavos
      );
    }

    bd.prepare(`
      INSERT INTO registros_transacciones (identificador_operacion, paso, datos_detalle)
      VALUES (?, 'RESERVA_INVENTARIO_PENDIENTE', ?)
    `).run(identificador_operacion, JSON.stringify({ id_pedido: idPedidoNuevo, total_centavos: totalCentavos }));

    bd.exec("COMMIT;");
  } catch (errReserva) {
    bd.exec("ROLLBACK;");
    if (errReserva.message && errReserva.message.includes("UNIQUE constraint failed: pedidos.identificador_operacion")) {
      return procesarPago({
        identificador_operacion,
        token_id,
        device_session_id,
        cliente,
        elementos,
        ipCliente
      });
    }
    const error = new Error(`Error al reservar inventario: ${errReserva.message}`);
    error.codigo = 400;
    throw error;
  }

  // 3. Registrar marca temporal de cobro iniciado antes de contactar a Openpay
  bd.prepare(`
    UPDATE pedidos
    SET cobro_iniciado_en = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(idPedidoNuevo);

  // 4. FASE 2: Llamada externa a la API de Openpay Sandbox con timeout y cabeceras de seguridad
  const urlBase = process.env.OPENPAY_URL_BASE || "https://sandbox-api.openpay.mx/v1/";
  const urlCargo = `${urlBase.endsWith("/") ? urlBase : urlBase + "/"}${openpayId}/charges`;

  const cuerpoCargo = {
    source_id: token_id,
    method: "card",
    amount: Number((totalCentavos / 100).toFixed(2)),
    currency: "MXN",
    description: `Compra en Tienda en Línea - Orden ${identificador_operacion}`,
    order_id: identificador_operacion,
    device_session_id: device_session_id,
    customer: {
      name: cliente.nombre,
      email: cliente.correo,
      phone_number: cliente.telefono || ""
    }
  };

  const credencialBase64 = Buffer.from(`${llavePrivada}:`).toString("base64");
  const controladorAbort = new AbortController();
  const temporizador = setTimeout(() => controladorAbort.abort(), 20000);

  let respuestaOpenpay = null;
  let datosOpenpay = null;
  let huboFalloRed = false;
  let mensajeFalloRed = "";

  try {
    respuestaOpenpay = await fetch(urlCargo, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${credencialBase64}`,
        "Content-Type": "application/json",
        "X-Forwarded-For": ipCliente || "127.0.0.1"
      },
      body: JSON.stringify(cuerpoCargo),
      signal: controladorAbort.signal
    });

    clearTimeout(temporizador);
    const textoCrudo = await respuestaOpenpay.text();
    try {
      datosOpenpay = textoCrudo ? JSON.parse(textoCrudo) : null;
    } catch {
      datosOpenpay = { description: textoCrudo.slice(0, 200) };
    }
  } catch (errFetch) {
    clearTimeout(temporizador);
    huboFalloRed = true;
    mensajeFalloRed = errFetch.name === "AbortError"
      ? "Timeout en la comunicación con la pasarela Openpay."
      : `Error de red al conectar con Openpay: ${errFetch.message}`;
  }

  // 5. FASE 3: Clasificación e Idempotencia en la resolución del pedido

  // CASO C: Falla de red, timeout o respuesta HTTP 5xx del servidor de Openpay (Resultado incierto)
  if (huboFalloRed || (respuestaOpenpay && respuestaOpenpay.status >= 500)) {
    const detalleError = mensajeFalloRed || `Error HTTP ${respuestaOpenpay.status} de pasarela`;

    bd.prepare(`
      UPDATE pedidos
      SET estado = 'requiere_revision', mensaje_resultado = ?, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = ? AND estado = 'pendiente'
    `).run(detalleError, idPedidoNuevo);

    bd.prepare(`
      INSERT INTO registros_transacciones (identificador_operacion, paso, datos_detalle)
      VALUES (?, 'ERROR_INCIERTO_REQUIERE_REVISION', ?)
    `).run(identificador_operacion, JSON.stringify({ error: detalleError }));

    notificarTelegramSegundoPlano({
      estado: "requiere_revision",
      identificador_operacion,
      cliente,
      partidas: partidasValidadas,
      total_centavos: totalCentavos,
      mensaje_resultado: detalleError
    });

    return {
      exito: false,
      estado: "requiere_revision",
      id_pedido: idPedidoNuevo,
      identificador_operacion,
      mensaje: "El resultado del pago fue incierto debido a una contingencia de red. La orden se encuentra en revisión para conciliación y no se realizó un cobro duplicado."
    };
  }

  // CASO A: Cobro Aprobado por Openpay (status === 'completed')
  if (respuestaOpenpay && respuestaOpenpay.ok && datosOpenpay && datosOpenpay.status === "completed") {
    const idTransaccion = datosOpenpay.id;
    const autorizacion = datosOpenpay.authorization;

    bd.exec("BEGIN TRANSACTION;");
    try {
      const resUpdate = bd.prepare(`
        UPDATE pedidos
        SET estado = 'pagado', id_transaccion_openpay = ?, codigo_autorizacion = ?,
            mensaje_resultado = 'Pago aprobado exitosamente', actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ? AND estado = 'pendiente'
      `).run(idTransaccion, autorizacion, idPedidoNuevo);

      if (resUpdate.changes === 1) {
        bd.prepare(`
          INSERT INTO registros_transacciones (identificador_operacion, paso, datos_detalle)
          VALUES (?, 'PAGO_COMPLETADO', ?)
        `).run(identificador_operacion, JSON.stringify({ id_transaccion: idTransaccion, autorizacion }));
      }

      bd.exec("COMMIT;");

      notificarTelegramSegundoPlano({
        estado: "pagado",
        identificador_operacion,
        cliente,
        partidas: partidasValidadas,
        total_centavos: totalCentavos,
        id_transaccion: idTransaccion,
        autorizacion
      });

      return {
        exito: true,
        estado: "pagado",
        id_pedido: idPedidoNuevo,
        identificador_operacion,
        id_transaccion: idTransaccion,
        autorizacion: autorizacion,
        total_centavos: totalCentavos,
        mensaje: "Pago aprobado exitosamente por Openpay."
      };
    } catch (errConfirmacion) {
      bd.exec("ROLLBACK;");

      bd.prepare(`
        UPDATE pedidos
        SET estado = 'requiere_revision', id_transaccion_openpay = ?,
            mensaje_resultado = 'Cobro exitoso en Openpay pero ocurrió un fallo local de confirmación', actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(idTransaccion, idPedidoNuevo);

      notificarTelegramSegundoPlano({
        estado: "requiere_revision",
        identificador_operacion,
        cliente,
        partidas: partidasValidadas,
        total_centavos: totalCentavos,
        id_transaccion: idTransaccion,
        mensaje_resultado: "Cobro exitoso en Openpay pero ocurrió un fallo local de confirmación"
      });

      return {
        exito: false,
        estado: "requiere_revision",
        id_pedido: idPedidoNuevo,
        id_transaccion: idTransaccion,
        mensaje: "El cobro fue aprobado en la pasarela pero se presentó una contingencia local. Su pedido está registrado bajo revisión."
      };
    }
  }

  // CASO B: Rechazo Definitivo de Openpay (códigos 3001, 3002, 3003, etc.)
  const codigoError = datosOpenpay ? datosOpenpay.error_code : 0;
  const esRechazoDefinitivo = CODIGOS_RECHAZO_DEFINITIVO.has(Number(codigoError)) || (respuestaOpenpay && (respuestaOpenpay.status === 400 || respuestaOpenpay.status === 402));

  if (esRechazoDefinitivo) {
    const descripcion = datosOpenpay ? (datosOpenpay.description || "") : "Cargo declinado";
    const mensajeAmigable = traducirErrorOpenpay(codigoError, descripcion);

    bd.exec("BEGIN TRANSACTION;");
    try {
      const resRechazo = bd.prepare(`
        UPDATE pedidos
        SET estado = 'rechazado', mensaje_resultado = ?, actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ? AND estado = 'pendiente'
      `).run(mensajeAmigable, idPedidoNuevo);

      if (resRechazo.changes === 1) {
        const partidasParaLiberar = bd.prepare("SELECT id_producto, cantidad FROM elementos_pedido WHERE id_pedido = ?").all(idPedidoNuevo);
        for (const item of partidasParaLiberar) {
          bd.prepare("UPDATE productos SET stock = stock + ? WHERE id = ?").run(item.cantidad, item.id_producto);
        }

        bd.prepare(`
          INSERT INTO registros_transacciones (identificador_operacion, paso, datos_detalle)
          VALUES (?, 'PAGO_RECHAZADO_STOCK_LIBERADO', ?)
        `).run(identificador_operacion, JSON.stringify({ codigo_error: codigoError, motivo: mensajeAmigable }));
      }

      bd.exec("COMMIT;");

      return {
        exito: false,
        estado: "rechazado",
        id_pedido: idPedidoNuevo,
        codigo_error: codigoError,
        mensaje: mensajeAmigable
      };
    } catch (errLiberacion) {
      bd.exec("ROLLBACK;");
      throw errLiberacion;
    }
  }

  // Caso no contemplado: pasar a requiere_revision conservando inventario
  bd.prepare(`
    UPDATE pedidos
    SET estado = 'requiere_revision', mensaje_resultado = ?, actualizado_en = CURRENT_TIMESTAMP
    WHERE id = ? AND estado = 'pendiente'
  `).run(JSON.stringify(datosOpenpay || {}), idPedidoNuevo);

  return {
    exito: false,
    estado: "requiere_revision",
    id_pedido: idPedidoNuevo,
    mensaje: "Respuesta no concluyente de la pasarela. La orden está retenida en revisión."
  };
}

/**
 * Rutina para liberar reservas vencidas cuyo cobro no haya sido iniciado (cobro_iniciado_en IS NULL).
 * @returns {number} Cantidad de pedidos liberados
 */
function liberarReservasAbandonadas() {
  const pedidosVencidos = bd.prepare(`
    SELECT id, identificador_operacion
    FROM pedidos
    WHERE estado = 'pendiente'
      AND expira_reserva_en < CURRENT_TIMESTAMP
      AND cobro_iniciado_en IS NULL
  `).all();

  let liberados = 0;

  for (const ped of pedidosVencidos) {
    bd.exec("BEGIN TRANSACTION;");
    try {
      const res = bd.prepare(`
        UPDATE pedidos
        SET estado = 'expirado', mensaje_resultado = 'Reserva expirada por abandono', actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ? AND estado = 'pendiente' AND cobro_iniciado_en IS NULL
      `).run(ped.id);

      if (res.changes === 1) {
        const partidas = bd.prepare("SELECT id_producto, cantidad FROM elementos_pedido WHERE id_pedido = ?").all(ped.id);
        for (const item of partidas) {
          bd.prepare("UPDATE productos SET stock = stock + ? WHERE id = ?").run(item.cantidad, item.id_producto);
        }
        bd.prepare(`
          INSERT INTO registros_transacciones (identificador_operacion, paso, datos_detalle)
          VALUES (?, 'RESERVA_ABANDONADA_LIBERADA', ?)
        `).run(ped.identificador_operacion, JSON.stringify({ identificador_operacion: ped.identificador_operacion }));
        liberados++;
      }
      bd.exec("COMMIT;");
    } catch (err) {
      bd.exec("ROLLBACK;");
    }
  }

  return liberados;
}

/**
 * Consulta el estado de un cargo en Openpay para fines de conciliación.
 * @param {string} orderId
 * @returns {Promise<object>}
 */
async function consultarTransaccionOpenpay(orderId) {
  const openpayId = process.env.OPENPAY_ID;
  const llavePrivada = process.env.OPENPAY_LLAVE_PRIVADA;
  const urlBase = process.env.OPENPAY_URL_BASE || "https://sandbox-api.openpay.mx/v1/";
  const urlConsulta = `${urlBase.endsWith("/") ? urlBase : urlBase + "/"}${openpayId}/charges?order_id=${encodeURIComponent(orderId)}`;

  const credencialBase64 = Buffer.from(`${llavePrivada}:`).toString("base64");
  const respuesta = await fetch(urlConsulta, {
    method: "GET",
    headers: {
      "Authorization": `Basic ${credencialBase64}`
    }
  });

  if (!respuesta.ok) {
    throw new Error(`Error HTTP ${respuesta.status} al consultar transacción en Openpay.`);
  }

  return await respuesta.json();
}

module.exports = {
  CODIGOS_RECHAZO_DEFINITIVO,
  traducirErrorOpenpay,
  procesarPago,
  liberarReservasAbandonadas,
  consultarTransaccionOpenpay,
  obtenerPedidoConPartidas
};