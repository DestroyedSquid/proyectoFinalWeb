"use strict";

const { enviarJSON, enviarError } = require("../utilidades/respuestas.js");
const { leerCuerpoJSON } = require("../utilidades/validaciones.js");
const { obtenerProductoPorId } = require("../servicios/productos.js");
const { obtenerPedidoConPartidas } = require("../servicios/pagos.js");
const {
  construirMensajeProducto,
  construirMensajeContacto,
  construirTicketElectronico,
  enviarMensajeTelegram
} = require("../servicios/telegram.js");

/**
 * Enrutador para la API de Telegram (/api/telegram).
 * @param {import("node:http").IncomingMessage} peticion
 * @param {import("node:http").ServerResponse} respuesta
 * @param {URL} direccion URL parseada de la petición
 * @returns {Promise<boolean>} True si la ruta fue manejada
 */
async function manejarRutaTelegram(peticion, respuesta, direccion) {
  const ruta = direccion.pathname;

  if (ruta === "/api/telegram/enviar") {
    if (peticion.method !== "POST") {
      enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "POST" });
      return true;
    }

    try {
      const cuerpo = await leerCuerpoJSON(peticion);
      const tipo = typeof cuerpo.tipo === "string" ? cuerpo.tipo.trim() : "";

      let textoAEnviar = "";

      if (tipo === "producto") {
        if (!Number.isInteger(cuerpo.id_producto) || cuerpo.id_producto <= 0) {
          enviarError(respuesta, 400, "El campo 'id_producto' debe ser un entero positivo.");
          return true;
        }

        const producto = obtenerProductoPorId(cuerpo.id_producto);
        if (!producto || producto.activo !== 1) {
          enviarError(respuesta, 404, `Producto con ID ${cuerpo.id_producto} no encontrado o inactivo.`);
          return true;
        }

        const nota = typeof cuerpo.nota === "string" ? cuerpo.nota.trim() : "";
        if (nota.length > 300) {
          enviarError(respuesta, 400, "El comentario opcional no puede superar los 300 caracteres.");
          return true;
        }

        textoAEnviar = construirMensajeProducto(producto, nota);
      } else if (tipo === "contacto") {
        const nombre = typeof cuerpo.nombre === "string" ? cuerpo.nombre.trim() : "";
        const correo = typeof cuerpo.correo === "string" ? cuerpo.correo.trim() : "";
        const mensaje = typeof cuerpo.mensaje === "string" ? cuerpo.mensaje.trim() : "";

        if (nombre.length < 2 || nombre.length > 100) {
          enviarError(respuesta, 400, "El campo 'nombre' debe tener entre 2 y 100 caracteres.");
          return true;
        }

        if (correo.length > 120) {
          enviarError(respuesta, 400, "El campo 'correo' no puede superar los 120 caracteres.");
          return true;
        }

        if (mensaje.length < 3 || mensaje.length > 500) {
          enviarError(respuesta, 400, "El campo 'mensaje' debe tener entre 3 y 500 caracteres.");
          return true;
        }

        textoAEnviar = construirMensajeContacto({ nombre, correo, mensaje });
      } else if (tipo === "ticket") {
        const identificador = typeof cuerpo.identificador_operacion === "string"
          ? cuerpo.identificador_operacion.trim()
          : "";

        if (identificador.length < 8) {
          enviarError(respuesta, 400, "El campo 'identificador_operacion' del pedido es obligatorio.");
          return true;
        }

        const registro = obtenerPedidoConPartidas(identificador);
        if (!registro) {
          enviarError(respuesta, 404, `No se encontró ningún pedido con folio '${identificador}'.`);
          return true;
        }

        if (registro.pedido.estado !== "pagado") {
          enviarError(respuesta, 400, `Solo se puede enviar ticket electrónico de pedidos pagados (estado actual: ${registro.pedido.estado}).`);
          return true;
        }

        textoAEnviar = construirTicketElectronico(registro.pedido, registro.partidas);
      } else {
        enviarError(respuesta, 400, "El campo 'tipo' debe ser 'producto', 'contacto' o 'ticket'.");
        return true;
      }

      const resultado = await enviarMensajeTelegram(textoAEnviar);
      if (!resultado.enviado) {
        enviarError(respuesta, resultado.codigo_http || 502, resultado.error || "No fue posible enviar el mensaje a Telegram.");
        return true;
      }

      enviarJSON(respuesta, 200, {
        exito: true,
        mensaje: "Información enviada a Telegram exitosamente.",
        message_id: resultado.message_id
      });
      return true;
    } catch (err) {
      const estado = err.codigo || 500;
      enviarError(respuesta, estado, err.message || "Error al procesar el envío a Telegram.");
      return true;
    }
  }

  return false;
}

module.exports = {
  manejarRutaTelegram
};
