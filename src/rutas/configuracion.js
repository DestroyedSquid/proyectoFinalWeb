"use strict";

const { enviarJSON } = require("../utilidades/respuestas.js");

/**
 * Enrutador para exponer de forma segura configuraciones públicas al navegador.
 * Aísla completamente la llave privada y la clave de administración.
 * @param {import("node:http").IncomingMessage} peticion 
 * @param {import("node:http").ServerResponse} respuesta 
 * @param {URL} direccion URL parseada de la petición
 * @returns {Promise<boolean>} True si la ruta fue manejada
 */
async function manejarRutaConfiguracion(peticion, respuesta, direccion) {
  const ruta = direccion.pathname;

  if (ruta === "/api/configuracion") {
    if (peticion.method !== "GET") {
      enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "GET" });
      return true;
    }

    const configuracionPublica = {
      openpay_id: process.env.OPENPAY_ID || "",
      openpay_llave_publica: process.env.OPENPAY_LLAVE_PUBLICA || "",
      sandbox: process.env.OPENPAY_SANDBOX !== "false",
      tienda: {
        nombre: process.env.TIENDA_NOMBRE || "Tiendas 3B (Agrícola Metropolitana)",
        direccion: process.env.TIENDA_DIRECCION || "3B, Jacobo de Lieja, Agrícola Metropolitana, Tláhuac, 13280 Ciudad de México, CDMX",
        latitud: parseFloat(process.env.TIENDA_LATITUD || "19.290895225415923"),
        longitud: parseFloat(process.env.TIENDA_LONGITUD || "-99.0538204795106"),
        imagen: process.env.TIENDA_IMAGEN || "/imagenes/tienda.png",
        horario: process.env.TIENDA_HORARIO || "Lunes a Domingo, 07:00 a 22:00 hrs"
      }
    };

    enviarJSON(respuesta, 200, configuracionPublica);
    return true;
  }

  return false;
}

module.exports = {
  manejarRutaConfiguracion
};
