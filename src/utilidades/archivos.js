"use strict";

const { readFile, stat } = require("node:fs/promises");
const { resolve, extname, sep } = require("node:path");

const DIRECTORIO_PUBLICO = resolve(__dirname, "..", "..", "publico");
const PREFIJO_PUBLICO = DIRECTORIO_PUBLICO.endsWith(sep)
  ? DIRECTORIO_PUBLICO
  : DIRECTORIO_PUBLICO + sep;

const TIPOS_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

/**
 * Sirve un archivo estático de forma segura desde el directorio público.
 * Previene ataques de directory traversal y configura cabeceras de seguridad.
 * @param {import("node:http").IncomingMessage} peticion
 * @param {import("node:http").ServerResponse} respuesta
 * @param {string} rutaRelativa Ruta relativa solicitada
 * @returns {Promise<boolean>} True si el archivo fue servido, false si no se encontró
 */
async function servirArchivoEstatico(peticion, respuesta, rutaRelativa) {
  if (peticion.method !== "GET" && peticion.method !== "HEAD") {
    return false;
  }

  let rutaLimpia = rutaRelativa;
  if (!rutaLimpia || rutaLimpia === "/" || rutaLimpia === "") {
    rutaLimpia = "cv.html";
  }

  if (rutaLimpia.startsWith("/")) {
    rutaLimpia = rutaLimpia.slice(1);
  }

  const rutaAbsoluta = resolve(DIRECTORIO_PUBLICO, rutaLimpia);

  // Protección estricta contra Path Traversal incluyendo el separador de directorio
  if (rutaAbsoluta !== DIRECTORIO_PUBLICO && !rutaAbsoluta.startsWith(PREFIJO_PUBLICO)) {
    respuesta.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    respuesta.end("403 Prohibido: Acceso no autorizado fuera del directorio público");
    return true;
  }

  let rutaDestino = rutaAbsoluta;

  try {
    let estadoArchivo;
    try {
      estadoArchivo = await stat(rutaDestino);
    } catch (err) {
      if (err.code === "ENOENT" && !extname(rutaDestino)) {
        const rutaConHtml = rutaDestino + ".html";
        estadoArchivo = await stat(rutaConHtml);
        rutaDestino = rutaConHtml;
      } else {
        throw err;
      }
    }

    if (!estadoArchivo.isFile()) {
      return false;
    }

    const extension = extname(rutaDestino).toLowerCase();
    const tipoMime = TIPOS_MIME[extension] || "application/octet-stream";

    const contenido = await readFile(rutaDestino);
    respuesta.writeHead(200, {
      "Content-Type": tipoMime,
      "Content-Length": contenido.length,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=20"
    });

    if (peticion.method === "HEAD") {
      respuesta.end();
    } else {
      respuesta.end(contenido);
    }
    return true;
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") {
      return false;
    }
    respuesta.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    respuesta.end("500 Error interno al leer archivo estático");
    return true;
  }
}

module.exports = {
  DIRECTORIO_PUBLICO,
  servirArchivoEstatico
};