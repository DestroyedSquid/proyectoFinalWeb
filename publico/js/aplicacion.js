"use strict";

(function () {
  window.Tienda = window.Tienda || {};

  function formatearMonedaCentavos(centavos) {
    const pesos = Number(centavos || 0) / 100;
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN"
    }).format(pesos);
  }

  function mostrarNotificacion(mensaje, tipo = "exito", duracionMs = 4500) {
    const alerta = document.getElementById("alerta-global");
    if (!alerta) return;

    alerta.textContent = mensaje;
    alerta.className = `alerta ${tipo}`;
    alerta.setAttribute("role", tipo === "error" ? "alert" : "status");

    if (alerta._temporizador) {
      clearTimeout(alerta._temporizador);
    }
    alerta._temporizador = setTimeout(() => {
      alerta.classList.add("oculta");
    }, duracionMs);
  }

  function navegarASeccion(nombreSeccion) {
    const secciones = document.querySelectorAll("main > section");
    secciones.forEach((sec) => {
      if (sec.id === `seccion-${nombreSeccion}`) {
        sec.classList.remove("seccion-oculta");
        sec.classList.add("seccion-activa");
      } else {
        sec.classList.remove("seccion-activa");
        sec.classList.add("seccion-oculta");
      }
    });

    const botonesNav = document.querySelectorAll(".boton-nav");
    botonesNav.forEach((btn) => {
      if (btn.dataset.seccion === nombreSeccion) {
        btn.classList.add("activo");
      } else {
        btn.classList.remove("activo");
      }
    });

    if (nombreSeccion === "mapa" && typeof window.Tienda.actualizarDimensionesMapa === "function") {
      window.Tienda.actualizarDimensionesMapa();
    }
  }

  async function cargarConfiguracion() {
    try {
      const respuesta = await fetch("/api/configuracion");
      if (!respuesta.ok) return;
      const config = await respuesta.json();

      if (config.tienda && typeof window.Tienda.inicializarMapaConConfig === "function") {
        window.Tienda.inicializarMapaConConfig(config.tienda);
      }
      if (config.openpay_id && config.openpay_llave_publica && typeof window.Tienda.inicializarOpenpayConConfig === "function") {
        window.Tienda.inicializarOpenpayConConfig(config);
      }
    } catch {
      mostrarNotificacion("No se pudo cargar la configuración inicial del servidor.", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    document.querySelectorAll("[data-seccion]").forEach((boton) => {
      boton.addEventListener("click", () => {
        navegarASeccion(boton.dataset.seccion);
      });
    });

    const parametrosUrl = new URLSearchParams(window.location.search);
    if (parametrosUrl.get("vista") === "admin") {
      navegarASeccion("admin");
      const dialogoLogin = document.getElementById("dialogo-clave-admin");
      if (dialogoLogin && typeof dialogoLogin.showModal === "function") {
        dialogoLogin.showModal();
      }
    }

    await cargarConfiguracion();
    if (typeof window.Tienda.cargarCatalogo === "function") {
      await window.Tienda.cargarCatalogo();
    }
  });

  window.Tienda.formatearMonedaCentavos = formatearMonedaCentavos;
  window.Tienda.mostrarNotificacion = mostrarNotificacion;
  window.Tienda.navegarASeccion = navegarASeccion;
})();