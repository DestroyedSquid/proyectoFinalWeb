"use strict";

const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const { obtenerBD } = require("../bd");

function generarHashClave(clavePlana) {
  const sal = randomBytes(16).toString("hex");
  const hash = scryptSync(clavePlana, sal, 64).toString("hex");
  return { hash, sal };
}

function verificarHashClave(clavePlana, hashGuardado, sal) {
  if (typeof clavePlana !== "string" || !hashGuardado || !sal) {
    return false;
  }
  const bufferCalculado = scryptSync(clavePlana, sal, 64);
  const bufferGuardado = Buffer.from(hashGuardado, "hex");

  if (bufferCalculado.length !== bufferGuardado.length) {
    return false;
  }
  return timingSafeEqual(bufferCalculado, bufferGuardado);
}

function validarCredencialesDirectas(usuario, clave) {
  if (typeof usuario !== "string" || typeof clave !== "string") {
    return null;
  }
  const usuarioLimpio = usuario.trim();
  if (!usuarioLimpio || !clave.trim()) {
    return null;
  }

  const bd = obtenerBD();
  const admin = bd
    .prepare("SELECT id, usuario, clave_hash, sal FROM administradores WHERE usuario = ?")
    .get(usuarioLimpio);

  if (!admin) {
    return null;
  }

  const esValida = verificarHashClave(clave.trim(), admin.clave_hash, admin.sal);
  return esValida ? { id: admin.id, usuario: admin.usuario } : null;
}

function verificarClaveAdmin(peticion) {
  const usuario = peticion.headers["x-admin-usuario"];
  const clave = peticion.headers["x-admin-clave"];
  return Boolean(validarCredencialesDirectas(usuario, clave));
}

module.exports = {
  generarHashClave,
  validarCredencialesDirectas,
  verificarClaveAdmin
};