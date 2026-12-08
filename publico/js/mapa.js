"use strict";

/**
 * Módulo del mapa interactivo con Leaflet y OpenStreetMap.
 * Renderiza la ubicación de referencia en Tiendas 3B (Tláhuac, CDMX) con marcador y enlaces para llegar.
 */

window.Tienda = window.Tienda || {};

let instanciaMapa = null;
let marcadorTienda = null;

/**
 * Inicializa el mapa interactivo utilizando los datos de configuración del servidor.
 * @param {object} datosTienda
 */
function inicializarMapaConConfig(datosTienda) {
  if (!datosTienda) return;

  const lat = datosTienda.latitud || 19.290895225415923;
  const lon = datosTienda.longitud || -99.0538204795106;
  const nombre = datosTienda.nombre || "Tiendas 3B (Agrícola Metropolitana)";
  const direccion = datosTienda.direccion || "3B, Jacobo de Lieja, Agrícola Metropolitana, Tláhuac, 13280 Ciudad de México, CDMX";
  const horarioTexto = datosTienda.horario || "Lunes a Domingo, 07:00 a 22:00 hrs";

  const elNombre = document.querySelector("#mapa-nombre-tienda");
  const elDireccion = document.querySelector("#texto-direccion-tienda");
  const elHorario = document.querySelector("#texto-horario-tienda");
  const elFoto = document.querySelector("#mapa-foto-tienda");
  const enlaceGoogle = document.querySelector("#enlace-google-maps");
  const enlaceOSM = document.querySelector("#enlace-osm");

  if (elNombre) elNombre.textContent = nombre;
  if (elDireccion) elDireccion.textContent = direccion;
  if (elHorario) elHorario.textContent = `⏰ Horario: ${horarioTexto}`;

  if (elFoto) {
    elFoto.onerror = () => {
      if (!elFoto.dataset.fallback) {
        elFoto.dataset.fallback = "true";
        elFoto.src = "/imagenes/3bellakas.png";
      }
    };
    if (datosTienda.imagen) {
      elFoto.src = datosTienda.imagen;
    }
  }

  if (enlaceGoogle) {
    enlaceGoogle.href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  }
  if (enlaceOSM) {
    enlaceOSM.href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
  }

  if (typeof L === "undefined") {
    setTimeout(() => inicializarMapaConConfig(datosTienda), 300);
    return;
  }

  const contenedorMapa = document.querySelector("#mapa-leaflet");
  if (!contenedorMapa) return;

  if (instanciaMapa) {
    instanciaMapa.setView([lat, lon], 16);
    if (marcadorTienda) {
      marcadorTienda.setLatLng([lat, lon]);
    }
    return;
  }

  try {
    instanciaMapa = L.map("mapa-leaflet").setView([lat, lon], 16);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> colaboradores',
      maxZoom: 19
    }).addTo(instanciaMapa);

    const contenidoPopup = document.createElement("div");
    contenidoPopup.className = "popup-mapa-tienda";
    contenidoPopup.style.padding = "0.25rem";
    contenidoPopup.style.maxWidth = "260px";

    const titulo = document.createElement("strong");
    titulo.style.display = "block";
    titulo.style.marginBottom = "0.35rem";
    titulo.textContent = nombre;
    contenidoPopup.appendChild(titulo);

    const imgPopup = document.createElement("img");
    imgPopup.className = "foto-tienda-popup";
    imgPopup.src = datosTienda.imagen || "/imagenes/tienda.png";
    imgPopup.alt = `Fachada de ${nombre}`;
    imgPopup.style.width = "100%";
    imgPopup.style.height = "130px";
    imgPopup.style.objectFit = "cover";
    imgPopup.style.borderRadius = "4px";
    imgPopup.style.marginBottom = "0.35rem";
    imgPopup.onerror = () => {
      if (!imgPopup.dataset.fallback) {
        imgPopup.dataset.fallback = "true";
        imgPopup.src = "/imagenes/3bellakas.png";
      }
    };
    contenidoPopup.appendChild(imgPopup);

    const desc = document.createElement("p");
    desc.style.fontSize = "0.85rem";
    desc.style.margin = "0.25rem 0";
    desc.textContent = direccion;
    contenidoPopup.appendChild(desc);

    const horarioP = document.createElement("p");
    horarioP.style.fontSize = "0.8rem";
    horarioP.style.margin = "0.2rem 0";
    horarioP.style.color = "#475569";
    horarioP.textContent = `⏰ ${horarioTexto}`;
    contenidoPopup.appendChild(horarioP);

    const etiquetaDemostracion = document.createElement("span");
    etiquetaDemostracion.style.fontSize = "0.75rem";
    etiquetaDemostracion.style.color = "#0f766e";
    etiquetaDemostracion.style.fontWeight = "bold";
    etiquetaDemostracion.textContent = "📍 Ubicación de Referencia Académica";
    contenidoPopup.appendChild(etiquetaDemostracion);

    marcadorTienda = L.marker([lat, lon]).addTo(instanciaMapa)
      .bindPopup(contenidoPopup)
      .openPopup();
  } catch (err) {
    // Si falla la inicialización de Leaflet
  }
}

/**
 * Invalida el tamaño del mapa cuando la pestaña se hace visible para evitar renderizado parcial.
 */
function actualizarDimensionesMapa() {
  if (instanciaMapa) {
    setTimeout(() => {
      instanciaMapa.invalidateSize();
    }, 200);
  }
}

window.Tienda.inicializarMapaConConfig = inicializarMapaConConfig;
window.Tienda.actualizarDimensionesMapa = actualizarDimensionesMapa;