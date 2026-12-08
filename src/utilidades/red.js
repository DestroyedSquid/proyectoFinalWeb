"use strict";

const { isIP } = require("node:net");

/**
 * Normaliza una dirección IP eliminando el prefijo IPv4-mapped IPv6 (::ffff:)
 * @param {string} ip 
 * @returns {string}
 */
function normalizarIP(ip) {
  if (!ip || typeof ip !== "string") return "";
  let limpia = ip.trim();
  if (limpia.startsWith("::ffff:")) {
    limpia = limpia.slice(7);
  }
  return limpia;
}

/**
 * Convierte una dirección IPv4 a número entero de 32 bits.
 * @param {string} ip 
 * @returns {number|null}
 */
function ipv4AEntero(ip) {
  const partes = ip.split(".").map(Number);
  if (partes.length !== 4 || partes.some(p => isNaN(p) || p < 0 || p > 255)) {
    return null;
  }
  return ((partes[0] << 24) | (partes[1] << 16) | (partes[2] << 8) | partes[3]) >>> 0;
}

/**
 * Comprueba si una IP está dentro de una regla de proxy autorizado (IP exacta o CIDR).
 * @param {string} ip 
 * @param {string} regla 
 * @returns {boolean}
 */
function coincideRegla(ip, regla) {
  const ipLimpia = normalizarIP(ip);
  const reglaLimpia = normalizarIP(regla);

  if (ipLimpia === reglaLimpia) {
    return true;
  }

  // Comprobar notación CIDR para IPv4
  if (reglaLimpia.includes("/")) {
    const [subred, bitsStr] = reglaLimpia.split("/");
    const bits = parseInt(bitsStr, 10);
    if (!isNaN(bits) && bits >= 0 && bits <= 32) {
      const enteroIP = ipv4AEntero(ipLimpia);
      const enteroSubred = ipv4AEntero(subred);
      if (enteroIP !== null && enteroSubred !== null) {
        const mascara = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
        return (enteroIP & mascara) === (enteroSubred & mascara);
      }
    }
  }

  return false;
}

/**
 * Verifica si una IP de conexión directa corresponde a un proxy autorizado.
 * @param {string} ip 
 * @returns {boolean}
 */
function esProxyAutorizado(ip) {
  const listaProxies = process.env.PROXIES_AUTORIZADOS || "127.0.0.1,::1";
  const reglas = listaProxies.split(",").map(r => r.trim()).filter(Boolean);

  for (const regla of reglas) {
    if (coincideRegla(ip, regla)) {
      return true;
    }
  }
  return false;
}

/**
 * Obtiene de forma segura la IP real del cliente.
 * Solo acepta e inspecciona X-Forwarded-For si la conexión proviene de un proxy autorizado.
 * Recorre la cabecera de derecha a izquierda descartando saltos de proxies autorizados
 * hasta encontrar la primera IP no confiable.
 * @param {import("node:http").IncomingMessage} peticion 
 * @returns {string}
 */
function obtenerIPCliente(peticion) {
  const ipConexion = normalizarIP(peticion.socket.remoteAddress || "127.0.0.1");

  // Si la conexión no proviene de un proxy autorizado, no confiar en cabeceras externas
  if (!esProxyAutorizado(ipConexion)) {
    return ipConexion;
  }

  const cabeceraXFF = peticion.headers["x-forwarded-for"];
  if (!cabeceraXFF || typeof cabeceraXFF !== "string") {
    return ipConexion;
  }

  const saltos = cabeceraXFF.split(",").map(s => normalizarIP(s)).filter(Boolean);
  if (saltos.length === 0) {
    return ipConexion;
  }

  // Recorrer de derecha a izquierda (desde el proxy más próximo hacia el cliente)
  for (let i = saltos.length - 1; i >= 0; i--) {
    const ipSalto = saltos[i];
    if (!esProxyAutorizado(ipSalto)) {
      if (isIP(ipSalto)) {
        return ipSalto;
      }
    }
  }

  // Si todos los saltos eran proxies autorizados, tomar el salto más a la izquierda válido
  const primerSalto = saltos[0];
  return isIP(primerSalto) ? primerSalto : ipConexion;
}

module.exports = {
  normalizarIP,
  esProxyAutorizado,
  obtenerIPCliente
};
