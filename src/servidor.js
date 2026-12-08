"use strict";

const { createServer } = require("node:http");
const { obtenerBD } = require("./bd");
const { enviarError } = require("./utilidades/respuestas");
const { servirArchivoEstatico } = require("./utilidades/archivos");
const { manejarRutaConfiguracion } = require("./rutas/configuracion");
const { manejarRutasAdministradores } = require("./rutas/administradores");
const { manejarRutaProductos } = require("./rutas/productos");
const { manejarRutaPagos } = require("./rutas/pagos");
const { manejarRutaTelegram } = require("./rutas/telegram");
const { liberarReservasAbandonadas } = require("./servicios/pagos");

const PUERTO = Number.parseInt(process.env.PORT || "3000", 10);
const HOST = process.env.HOST || "127.0.0.1";

obtenerBD();

const intervaloLimpieza = setInterval(() => {
  try {
    liberarReservasAbandonadas();
  } catch (error) {
    console.error("[Limpieza de reservas] Error al liberar pedidos expirados:", error.message);
  }
}, 120000);
intervaloLimpieza.unref();

async function despachadorPrincipal(peticion, respuesta) {
  try {
    const urlObj = new URL(peticion.url || "/", `http://${peticion.headers.host || "localhost"}`);
    const ruta = urlObj.pathname;

    if (ruta.startsWith("/api/")) {
      if (await manejarRutaConfiguracion(peticion, respuesta, urlObj)) return;
      if (await manejarRutasAdministradores(peticion, respuesta, urlObj)) return;
      if (await manejarRutaProductos(peticion, respuesta, urlObj)) return;
      if (await manejarRutaPagos(peticion, respuesta, urlObj)) return;
      if (await manejarRutaTelegram(peticion, respuesta, urlObj)) return;

      enviarError(respuesta, 404, "Endpoint de API no encontrado.");
      return;
    }

    const entregado = await servirArchivoEstatico(peticion, respuesta, ruta);
    if (!entregado) {
      enviarError(respuesta, 404, "Recurso no encontrado.");
    }
  } catch (error) {
    console.error("[Servidor] Error no controlado:", error);
    if (!respuesta.headersSent) {
      enviarError(respuesta, 500, "Error interno del servidor.");
    }
  }
}

const servidor = createServer(despachadorPrincipal);

servidor.listen(PUERTO, HOST, () => {
  console.log(`Servidor de tienda en línea activo en http://${HOST}:${PUERTO}`);
  console.log(`CV principal: http://${HOST}:${PUERTO}/`);
  console.log(`Tienda:       http://${HOST}:${PUERTO}/tienda`);
});