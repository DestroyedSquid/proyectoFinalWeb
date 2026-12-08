"use strict";

const LIMITE_MAXIMO_BYTES = 16384; // 16 KB

/**
 * Lee el cuerpo de una petición HTTP validando tipo de contenido, tamaño máximo y formato JSON.
 * @param {import("node:http").IncomingMessage} peticion
 * @returns {Promise<object>} Objeto JSON parseado
 */
async function leerCuerpoJSON(peticion) {
  const tipoContenido = peticion.headers["content-type"] || "";

  if (!tipoContenido.toLowerCase().includes("application/json")) {
    const error = new Error("Tipo de contenido no soportado. Se requiere Content-Type: application/json");
    error.codigo = 415;
    throw error;
  }

  const fragmentos = [];
  let totalBytes = 0;

  for await (const fragmento of peticion) {
    const buf = Buffer.isBuffer(fragmento) ? fragmento : Buffer.from(fragmento);
    totalBytes += buf.length;
    if (totalBytes > LIMITE_MAXIMO_BYTES) {
      const error = new Error(`El cuerpo de la petición excede el límite permitido de ${LIMITE_MAXIMO_BYTES} bytes.`);
      error.codigo = 413;
      throw error;
    }
    fragmentos.push(buf);
  }

  const acumulador = Buffer.concat(fragmentos).toString("utf8");

  if (!acumulador.trim()) {
    const error = new Error("El cuerpo de la petición JSON no puede estar vacío.");
    error.codigo = 400;
    throw error;
  }

  let datos;
  try {
    datos = JSON.parse(acumulador);
  } catch (err) {
    const error = new Error("Cuerpo de petición con formato JSON inválido o malformado.");
    error.codigo = 400;
    throw error;
  }

  if (typeof datos !== "object" || datos === null || Array.isArray(datos)) {
    const error = new Error("El cuerpo de la petición debe ser un objeto JSON válido.");
    error.codigo = 400;
    throw error;
  }

  return datos;
}

/**
 * Valida y sanitiza los campos de un producto para creación, reemplazo o actualización parcial.
 * @param {object} datos
 * @param {boolean} esParcial Si es true (PATCH), los campos son opcionales
 * @returns {object} Objeto con los campos validados en centavos enteros
 */
function validarProducto(datos, esParcial = false) {
  if (typeof datos !== "object" || datos === null || Array.isArray(datos)) {
    const error = new Error("Los datos del producto deben ser un objeto JSON.");
    error.codigo = 400;
    throw error;
  }

  const camposPermitidos = new Set(["nombre", "descripcion", "precio_centavos", "precio", "imagen", "stock", "activo"]);
  for (const clave of Object.keys(datos)) {
    if (!camposPermitidos.has(clave)) {
      const error = new Error(`Propiedad inesperada o no permitida: '${clave}'.`);
      error.codigo = 400;
      throw error;
    }
  }

  const productoSanitizado = {};

  if (datos.nombre !== undefined) {
    if (typeof datos.nombre !== "string" || datos.nombre.trim().length < 2 || datos.nombre.trim().length > 100) {
      const error = new Error("El campo 'nombre' debe ser una cadena de texto entre 2 y 100 caracteres.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.nombre = datos.nombre.trim();
  } else if (!esParcial) {
    const error = new Error("El campo 'nombre' es obligatorio.");
    error.codigo = 400;
    throw error;
  }

  if (datos.descripcion !== undefined) {
    if (typeof datos.descripcion !== "string" || datos.descripcion.trim().length < 5 || datos.descripcion.trim().length > 500) {
      const error = new Error("El campo 'descripcion' debe ser una cadena de texto entre 5 y 500 caracteres.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.descripcion = datos.descripcion.trim();
  } else if (!esParcial) {
    const error = new Error("El campo 'descripcion' es obligatorio.");
    error.codigo = 400;
    throw error;
  }

  if (datos.precio_centavos !== undefined) {
    if (!Number.isInteger(datos.precio_centavos) || datos.precio_centavos <= 0) {
      const error = new Error("El campo 'precio_centavos' debe ser un número entero mayor que cero.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.precio_centavos = datos.precio_centavos;
  } else if (datos.precio !== undefined) {
    if (typeof datos.precio !== "number" || !Number.isFinite(datos.precio) || datos.precio <= 0) {
      const error = new Error("El campo 'precio' debe ser un número positivo finito.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.precio_centavos = Math.round(datos.precio * 100);
  } else if (!esParcial) {
    const error = new Error("El campo 'precio_centavos' o 'precio' es obligatorio.");
    error.codigo = 400;
    throw error;
  }

  if (datos.imagen !== undefined) {
    if (typeof datos.imagen !== "string") {
      const error = new Error("El campo 'imagen' debe ser una cadena de texto.");
      error.codigo = 400;
      throw error;
    }
    const imgLimpia = datos.imagen.trim();
    const esRutaValida = imgLimpia.startsWith("/") || /^https?:\/\//i.test(imgLimpia);
    if (!esRutaValida || imgLimpia.length > 255) {
      const error = new Error("El campo 'imagen' debe ser una ruta relativa ('/...') o URL http(s) de máximo 255 caracteres.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.imagen = imgLimpia;
  } else if (!esParcial) {
    const error = new Error("El campo 'imagen' es obligatorio.");
    error.codigo = 400;
    throw error;
  }

  if (datos.stock !== undefined) {
    if (!Number.isInteger(datos.stock) || datos.stock < 0) {
      const error = new Error("El campo 'stock' debe ser un número entero mayor o igual a cero.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.stock = datos.stock;
  } else if (!esParcial) {
    const error = new Error("El campo 'stock' es obligatorio.");
    error.codigo = 400;
    throw error;
  }

  if (datos.activo !== undefined) {
    if (datos.activo !== 0 && datos.activo !== 1) {
      const error = new Error("El campo 'activo' debe ser 1 o 0.");
      error.codigo = 400;
      throw error;
    }
    productoSanitizado.activo = datos.activo;
  }

  if (esParcial && Object.keys(productoSanitizado).length === 0) {
    const error = new Error("Debe proporcionar al menos un campo para actualizar.");
    error.codigo = 400;
    throw error;
  }

  return productoSanitizado;
}

module.exports = {
  LIMITE_MAXIMO_BYTES,
  leerCuerpoJSON,
  validarProducto
};