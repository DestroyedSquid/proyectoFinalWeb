"use strict";

const { obtenerBD } = require("../bd.js");
const bd = obtenerBD();

const COLUMNAS_PERMITIDAS_PRODUCTO = new Set([
  "nombre",
  "descripcion",
  "precio_centavos",
  "imagen",
  "stock",
  "activo"
]);

/**
 * Consulta el catálogo público de productos activos.
 * @returns {Array<object>}
 */
function obtenerCatalogoPublico() {
  const consulta = bd.prepare(`
    SELECT id, nombre, descripcion, precio_centavos, imagen, stock, activo, creado_en
    FROM productos
    WHERE activo = 1
    ORDER BY id ASC
  `);
  return consulta.all();
}

/**
 * Consulta todos los productos (incluyendo inactivos) para el panel de administración.
 * @returns {Array<object>}
 */
function obtenerTodosLosProductos() {
  const consulta = bd.prepare(`
    SELECT id, nombre, descripcion, precio_centavos, imagen, stock, activo, creado_en, actualizado_en
    FROM productos
    ORDER BY id ASC
  `);
  return consulta.all();
}

/**
 * Obtiene un producto por su identificador primario.
 * @param {number} id
 * @returns {object|null}
 */
function obtenerProductoPorId(id) {
  const consulta = bd.prepare("SELECT * FROM productos WHERE id = ?");
  const producto = consulta.get(id);
  return producto || null;
}

/**
 * Registra un nuevo producto en el catálogo.
 * @param {object} datos
 * @returns {object} Producto recién creado
 */
function crearProducto(datos) {
  const sentencia = bd.prepare(`
    INSERT INTO productos (nombre, descripcion, precio_centavos, imagen, stock, activo)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const activo = datos.activo !== undefined ? datos.activo : 1;
  const resultado = sentencia.run(
    datos.nombre,
    datos.descripcion,
    datos.precio_centavos,
    datos.imagen,
    datos.stock,
    activo
  );

  return obtenerProductoPorId(Number(resultado.lastInsertRowid));
}

/**
 * Reemplaza completamente un producto existente (PUT).
 * @param {number} id
 * @param {object} datos
 * @returns {object|null}
 */
function reemplazarProducto(id, datos) {
  const productoExistente = obtenerProductoPorId(id);
  if (!productoExistente) {
    return null;
  }

  const activo = datos.activo !== undefined ? datos.activo : productoExistente.activo;
  const sentencia = bd.prepare(`
    UPDATE productos
    SET nombre = ?, descripcion = ?, precio_centavos = ?, imagen = ?, stock = ?, activo = ?, actualizado_en = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  sentencia.run(
    datos.nombre,
    datos.descripcion,
    datos.precio_centavos,
    datos.imagen,
    datos.stock,
    activo,
    id
  );

  return obtenerProductoPorId(id);
}

/**
 * Actualiza parcialmente un producto existente (PATCH) filtrando contra lista blanca.
 * @param {number} id
 * @param {object} campos
 * @returns {object|null}
 */
function actualizarProductoParcial(id, campos) {
  const productoExistente = obtenerProductoPorId(id);
  if (!productoExistente) {
    return null;
  }

  const claves = Object.keys(campos).filter(clave => COLUMNAS_PERMITIDAS_PRODUCTO.has(clave));
  if (claves.length === 0) {
    return productoExistente;
  }

  const asignaciones = claves.map(clave => `${clave} = ?`).join(", ");
  const valores = claves.map(clave => campos[clave]);
  valores.push(id);

  const sql = `UPDATE productos SET ${asignaciones}, actualizado_en = CURRENT_TIMESTAMP WHERE id = ?`;
  const sentencia = bd.prepare(sql);
  sentencia.run(...valores);

  return obtenerProductoPorId(id);
}

/**
 * Ejecuta una baja lógica de producto (activo = 0) para preservar integridad referencial.
 * @param {number} id
 * @returns {boolean} True si se desactivó, false si no existía
 */
function desactivarProducto(id) {
  const productoExistente = obtenerProductoPorId(id);
  if (!productoExistente) {
    return false;
  }

  const sentencia = bd.prepare(`
    UPDATE productos
    SET activo = 0, actualizado_en = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  const resultado = sentencia.run(id);
  return resultado.changes > 0;
}

module.exports = {
  obtenerCatalogoPublico,
  obtenerTodosLosProductos,
  obtenerProductoPorId,
  crearProducto,
  reemplazarProducto,
  actualizarProductoParcial,
  desactivarProducto
};