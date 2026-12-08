"use strict";

const { enviarJSON, enviarError } = require("../utilidades/respuestas.js");
const { leerCuerpoJSON, validarProducto } = require("../utilidades/validaciones.js");
const { verificarClaveAdmin } = require("../utilidades/autenticacion.js");
const {
  obtenerCatalogoPublico,
  obtenerTodosLosProductos,
  obtenerProductoPorId,
  crearProducto,
  reemplazarProducto,
  actualizarProductoParcial,
  desactivarProducto
} = require("../servicios/productos.js");

const REGEX_PRODUCTO_ID = /^\/api\/productos\/([0-9]+)$/;

/**
 * Enrutador para la API REST de productos (/api/productos).
 * @param {import("node:http").IncomingMessage} peticion 
 * @param {import("node:http").ServerResponse} respuesta 
 * @param {URL} direccion URL parseada de la petición
 * @returns {Promise<boolean>} True si la ruta fue manejada
 */
async function manejarRutaProductos(peticion, respuesta, direccion) {
  const ruta = direccion.pathname;
  const metodo = peticion.method;

  // Ruta base: /api/productos
  if (ruta === "/api/productos" || ruta === "/api/productos/") {
    if (metodo === "GET") {
      try {
        const pideAdmin = direccion.searchParams.get("admin") === "1";
        if (pideAdmin && !verificarClaveAdmin(peticion)) {
          enviarError(respuesta, 401, "Clave incorrecta.");
          return true;
        }
        const productos = pideAdmin ? obtenerTodosLosProductos() : obtenerCatalogoPublico();
        enviarJSON(respuesta, 200, productos);
        return true;
      } catch (err) {
        enviarError(respuesta, 500, "Error interno al consultar el catálogo de productos.");
        return true;
      }
    }

    if (metodo === "POST") {
      // Verificar autorización de administración
      if (!verificarClaveAdmin(peticion)) {
        enviarError(respuesta, 401, "No autorizado. Se requiere cabecera X-Clave-Admin válida para registrar productos.");
        return true;
      }

      try {
        const cuerpo = await leerCuerpoJSON(peticion);
        const datosValidados = validarProducto(cuerpo, false);
        const productoCreado = crearProducto(datosValidados);
        enviarJSON(respuesta, 201, productoCreado, {
          "Location": `/api/productos/${productoCreado.id}`
        });
        return true;
      } catch (err) {
        const estado = err.codigo || 500;
        enviarError(respuesta, estado, err.message || "Error al registrar el producto.");
        return true;
      }
    }

    // Método no permitido en /api/productos
    enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "GET, POST" });
    return true;
  }

  // Rutas con ID: /api/productos/:id
  const coincidencia = ruta.match(REGEX_PRODUCTO_ID);
  if (coincidencia) {
    const id = parseInt(coincidencia[1], 10);

    if (metodo === "GET") {
      try {
        const producto = obtenerProductoPorId(id);
        if (!producto || (producto.activo !== 1 && !verificarClaveAdmin(peticion))) {
          enviarError(respuesta, 404, `Producto con identificador ${id} no encontrado.`);
          return true;
        }
        enviarJSON(respuesta, 200, producto);
        return true;
      } catch (err) {
        enviarError(respuesta, 500, "Error interno al consultar el producto.");
        return true;
      }
    }

    // Las operaciones PUT, PATCH y DELETE requieren autorización administrativa
    if (metodo === "PUT" || metodo === "PATCH" || metodo === "DELETE") {
      if (!verificarClaveAdmin(peticion)) {
        enviarError(respuesta, 401, "No autorizado. Se requiere cabecera X-Clave-Admin válida para modificar o eliminar productos.");
        return true;
      }

      const productoExistente = obtenerProductoPorId(id);
      if (!productoExistente) {
        enviarError(respuesta, 404, `Producto con identificador ${id} no encontrado.`);
        return true;
      }

      if (metodo === "PUT") {
        try {
          const cuerpo = await leerCuerpoJSON(peticion);
          const datosValidados = validarProducto(cuerpo, false);
          const productoActualizado = reemplazarProducto(id, datosValidados);
          enviarJSON(respuesta, 200, productoActualizado);
          return true;
        } catch (err) {
          const estado = err.codigo || 500;
          enviarError(respuesta, estado, err.message || "Error al reemplazar el producto.");
          return true;
        }
      }

      if (metodo === "PATCH") {
        try {
          const cuerpo = await leerCuerpoJSON(peticion);
          const camposValidados = validarProducto(cuerpo, true);
          const productoActualizado = actualizarProductoParcial(id, camposValidados);
          enviarJSON(respuesta, 200, productoActualizado);
          return true;
        } catch (err) {
          const estado = err.codigo || 500;
          enviarError(respuesta, estado, err.message || "Error al actualizar parcialmente el producto.");
          return true;
        }
      }

      if (metodo === "DELETE") {
        try {
          // Baja lógica (activo = 0) para preservar integridad con elementos_pedido
          const desactivado = desactivarProducto(id);
          if (desactivado) {
            enviarJSON(respuesta, 204, null);
          } else {
            enviarError(respuesta, 404, `Producto con identificador ${id} no encontrado.`);
          }
          return true;
        } catch (err) {
          enviarError(respuesta, 500, "Error interno al dar de baja el producto.");
          return true;
        }
      }
    }

    // Método no permitido en /api/productos/:id
    enviarJSON(respuesta, 405, { error: "Método no permitido" }, { "Allow": "GET, PUT, PATCH, DELETE" });
    return true;
  }

  return false;
}

module.exports = {
  manejarRutaProductos
};
