"use strict";

const { enviarJSON, enviarError } = require("../utilidades/respuestas.js");
const { leerCuerpoJSON } = require("../utilidades/validaciones.js");
const { verificarClaveAdmin } = require("../utilidades/autenticacion.js");
const { obtenerIPCliente } = require("../utilidades/red.js");
const { procesarPago, liberarReservasAbandonadas } = require("../servicios/pagos.js");

const REGEX_CORREO_BASICO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Enrutador para la API de pagos (/api/pagos).
 * @param {import("node:http").IncomingMessage} peticion
 * @param {import("node:http").ServerResponse} respuesta
 * @param {URL} direccion URL parseada de la petición
 * @returns {Promise<boolean>} True si la ruta fue manejada
 */
async function manejarRutaPagos(peticion, respuesta, direccion) {
  const ruta = direccion.pathname;
  const metodo = peticion.method;

  if (ruta === "/api/pagos/procesar") {
    if (metodo !== "POST") {
      enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "POST" });
      return true;
    }

    try {
      const cuerpo = await leerCuerpoJSON(peticion);

      // Validaciones de esquema para el proceso de compra
      if (!cuerpo.identificador_operacion || typeof cuerpo.identificador_operacion !== "string" || cuerpo.identificador_operacion.trim().length < 8 || cuerpo.identificador_operacion.trim().length > 100) {
        enviarError(respuesta, 400, "El campo 'identificador_operacion' (UUID) es obligatorio y debe ser válido.");
        return true;
      }

      if (!cuerpo.token_id || typeof cuerpo.token_id !== "string" || cuerpo.token_id.trim() === "") {
        enviarError(respuesta, 400, "El campo 'token_id' proporcionado por OpenPay es obligatorio.");
        return true;
      }

      if (!cuerpo.device_session_id || typeof cuerpo.device_session_id !== "string" || cuerpo.device_session_id.trim() === "") {
        enviarError(respuesta, 400, "El campo 'device_session_id' antifraude de OpenPay es obligatorio.");
        return true;
      }

      if (!cuerpo.cliente || typeof cuerpo.cliente !== "object" || typeof cuerpo.cliente.nombre !== "string" || typeof cuerpo.cliente.correo !== "string") {
        enviarError(respuesta, 400, "Los datos del cliente ('nombre' y 'correo') son obligatorios.");
        return true;
      }

      const nombreCliente = cuerpo.cliente.nombre.trim();
      const correoCliente = cuerpo.cliente.correo.trim();
      const telefonoCliente = (cuerpo.cliente.telefono || "").toString().trim();

      if (nombreCliente.length < 2 || nombreCliente.length > 100) {
        enviarError(respuesta, 400, "El nombre del cliente debe tener entre 2 y 100 caracteres.");
        return true;
      }

      if (correoCliente.length > 120 || !REGEX_CORREO_BASICO.test(correoCliente)) {
        enviarError(respuesta, 400, "El correo electrónico del cliente no es válido.");
        return true;
      }

      if (telefonoCliente.length > 20) {
        enviarError(respuesta, 400, "El teléfono del cliente no puede superar los 20 caracteres.");
        return true;
      }

      if (!Array.isArray(cuerpo.elementos) || cuerpo.elementos.length === 0) {
        enviarError(respuesta, 400, "El carrito de compras no puede estar vacío.");
        return true;
      }

      for (const item of cuerpo.elementos) {
        if (!item || typeof item !== "object" || !Number.isInteger(item.id_producto) || !Number.isInteger(item.cantidad) || item.cantidad <= 0) {
          enviarError(respuesta, 400, "Cada elemento del pedido debe contener 'id_producto' y 'cantidad' entera positiva.");
          return true;
        }
      }

      const ipCliente = obtenerIPCliente(peticion);

      const resultado = await procesarPago({
        identificador_operacion: cuerpo.identificador_operacion.trim(),
        token_id: cuerpo.token_id.trim(),
        device_session_id: cuerpo.device_session_id.trim(),
        cliente: {
          nombre: nombreCliente,
          correo: correoCliente,
          telefono: telefonoCliente
        },
        elementos: cuerpo.elementos,
        ipCliente
      });

      if (resultado.exito) {
        enviarJSON(respuesta, 200, resultado);
      } else if (resultado.estado === "rechazado") {
        enviarJSON(respuesta, 402, resultado);
      } else {
        enviarJSON(respuesta, 202, resultado);
      }
      return true;
    } catch (err) {
      const estado = err.codigo || 500;
      enviarError(respuesta, estado, err.message || "Error al procesar el pago.");
      return true;
    }
  }

  // Ruta para mantenimiento de reservas abandonadas (protegida)
  if (ruta === "/api/pagos/limpiar-abandonadas") {
    if (metodo !== "POST") {
      enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "POST" });
      return true;
    }

    if (!verificarClaveAdmin(peticion)) {
      enviarError(respuesta, 401, "No autorizado. Se requiere clave administrativa para ejecutar limpieza.");
      return true;
    }

    try {
      const cantidadLiberada = liberarReservasAbandonadas();
      enviarJSON(respuesta, 200, {
        exito: true,
        mensaje: `Se liberaron ${cantidadLiberada} reservas abandonadas sin cobro iniciado.`
      });
      return true;
    } catch (err) {
      enviarError(respuesta, 500, "Error al ejecutar la rutina de liberación de reservas.");
      return true;
    }
  }

  return false;
}

module.exports = {
  manejarRutaPagos
};