"use strict";

/**
 * Módulo de respuestas HTTP estandarizadas para la API REST.
 */

/**
 * Envía una respuesta HTTP con cuerpo JSON.
 * @param {import("node:http").ServerResponse} respuesta 
 * @param {number} estado Código de estado HTTP
 * @param {object|null} datos Objeto con los datos a serializar
 * @param {object} encabezadosAdicionales Cabeceras HTTP extra
 */
function enviarJSON(respuesta, estado, datos = null, encabezadosAdicionales = {}) {
  const encabezados = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    ...encabezadosAdicionales
  };

  if (estado === 204) {
    respuesta.writeHead(204, encabezados);
    respuesta.end();
    return;
  }

  respuesta.writeHead(estado, encabezados);
  respuesta.end(JSON.stringify(datos));
}

/**
 * Envía una respuesta de error consistente en formato JSON.
 * @param {import("node:http").ServerResponse} respuesta 
 * @param {number} estado Código de estado HTTP
 * @param {string} mensaje Descripción del error en español
 * @param {object|null} detalles Información adicional sin exponer datos sensibles
 */
function enviarError(respuesta, estado, mensaje, detalles = null) {
  const cuerpo = {
    exito: false,
    error: mensaje
  };

  if (detalles && typeof detalles === "object") {
    cuerpo.detalles = detalles;
  }

  enviarJSON(respuesta, estado, cuerpo);
}

module.exports = {
  enviarJSON,
  enviarError
};
