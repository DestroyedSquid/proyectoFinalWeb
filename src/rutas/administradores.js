"use strict";

const { obtenerBD } = require("../bd");
const { enviarJSON, enviarError } = require("../utilidades/respuestas");
const { leerCuerpoJSON } = require("../utilidades/validaciones");
const {
  generarHashClave,
  validarCredencialesDirectas,
  verificarClaveAdmin
} = require("../utilidades/autenticacion");

async function manejarRutasAdministradores(peticion, respuesta, urlObj) {
  const ruta = urlObj.pathname;
  const metodo = peticion.method;

  if (ruta === "/api/admin/login") {
    if (metodo !== "POST") {
      enviarJSON(respuesta, 405, { error: "Método no permitido." }, { Allow: "POST" });
      return true;
    }

    try {
      const cuerpo = await leerCuerpoJSON(peticion);
      const admin = validarCredencialesDirectas(cuerpo.usuario, cuerpo.clave);

      if (!admin) {
        enviarError(respuesta, 401, "Usuario o contraseña incorrectos.");
        return true;
      }

      enviarJSON(respuesta, 200, {
        autenticado: true,
        administrador: admin
      });
    } catch (error) {
      enviarError(respuesta, error.codigo || 400, error.message);
    }
    return true;
  }

  if (ruta === "/api/administradores") {
    if (!verificarClaveAdmin(peticion)) {
      enviarError(respuesta, 401, "No autorizado. Se requieren credenciales de administrador válidas.");
      return true;
    }

    const bd = obtenerBD();

    if (metodo === "GET") {
      const lista = bd
        .prepare("SELECT id, usuario, creado_en FROM administradores ORDER BY id ASC")
        .all();
      enviarJSON(respuesta, 200, { administradores: lista });
      return true;
    }

    if (metodo === "POST") {
      try {
        const cuerpo = await leerCuerpoJSON(peticion);
        const usuario = typeof cuerpo.usuario === "string" ? cuerpo.usuario.trim() : "";
        const clave = typeof cuerpo.clave === "string" ? cuerpo.clave.trim() : "";

        if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(usuario)) {
          enviarError(respuesta, 400, "El usuario debe tener entre 3 y 30 caracteres (letras, números, guiones o puntos).");
          return true;
        }
        if (clave.length < 6 || clave.length > 100) {
          enviarError(respuesta, 400, "La contraseña debe tener entre 6 y 100 caracteres.");
          return true;
        }

        const { hash, sal } = generarHashClave(clave);
        const resultado = bd
          .prepare("INSERT INTO administradores (usuario, clave_hash, sal) VALUES (?, ?, ?)")
          .run(usuario, hash, sal);

        enviarJSON(respuesta, 201, {
          mensaje: "Administrador registrado correctamente.",
          administrador: {
            id: Number(resultado.lastInsertRowid),
            usuario
          }
        });
      } catch (error) {
        if (error && String(error.message).includes("UNIQUE")) {
          enviarError(respuesta, 409, "Ese nombre de usuario ya está registrado.");
          return true;
        }
        enviarError(respuesta, error.codigo || 400, error.message);
      }
      return true;
    }

    enviarJSON(respuesta, 405, { error: "Método no permitido." }, { Allow: "GET, POST" });
    return true;
  }

  return false;
}

module.exports = {
  manejarRutasAdministradores
};