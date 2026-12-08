"use strict";

window.Tienda = window.Tienda || {};

async function enviarProductoATelegram(producto, botonOrigen) {
  if (!producto || !producto.id) return;

  const textoOriginal = botonOrigen ? botonOrigen.textContent : "";
  if (botonOrigen) {
    botonOrigen.disabled = true;
    botonOrigen.textContent = "Enviando...";
  }

  try {
    const respuesta = await fetch("/api/telegram/enviar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tipo: "producto",
        id_producto: producto.id
      })
    });

    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.exito) {
      throw new Error(datos.error || `Error HTTP ${respuesta.status}`);
    }

    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(`¡Ficha de '${producto.nombre}' enviada a Telegram con éxito!`, "exito", 4000);
    }
  } catch (err) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(err.message || "No se pudo enviar la información a Telegram.", "error", 5000);
    }
  } finally {
    if (botonOrigen) {
      botonOrigen.disabled = false;
      botonOrigen.textContent = textoOriginal;
    }
  }
}

async function enviarFormularioContactoTelegram(evento) {
  evento.preventDefault();

  const inputNombre = document.querySelector("#contacto-nombre") || document.querySelector("#telegram-nombre");
  const inputCorreo = document.querySelector("#contacto-correo") || document.querySelector("#telegram-correo");
  const inputMensaje = document.querySelector("#contacto-mensaje") || document.querySelector("#telegram-mensaje");
  const btnEnviar = document.querySelector("#boton-enviar-contacto") || document.querySelector("#boton-enviar-telegram");

  if (!inputNombre || !inputMensaje) return;

  const nombre = inputNombre.value.trim();
  const correo = inputCorreo ? inputCorreo.value.trim() : "";
  const mensaje = inputMensaje.value.trim();

  if (nombre.length < 2 || mensaje.length < 3) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Ingresa tu nombre y un mensaje válido antes de enviar a Telegram.", "advertencia");
    }
    return;
  }

  const textoOriginal = btnEnviar ? btnEnviar.textContent : "";
  if (btnEnviar) {
    btnEnviar.disabled = true;
    btnEnviar.textContent = "Enviando a Telegram...";
  }

  try {
    const respuesta = await fetch("/api/telegram/enviar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tipo: "contacto",
        nombre,
        correo,
        mensaje
      })
    });

    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.exito) {
      throw new Error(datos.error || `Error HTTP ${respuesta.status}`);
    }

    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("¡Mensaje enviado al bot de Telegram de la tienda!", "exito", 4500);
    }

    const formulario = document.querySelector("#formulario-contacto-telegram");
    if (formulario) formulario.reset();
  } catch (err) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(err.message || "Error al enviar el mensaje a Telegram.", "error", 5000);
    }
  } finally {
    if (btnEnviar) {
      btnEnviar.disabled = false;
      btnEnviar.textContent = textoOriginal;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const formTelegram = document.querySelector("#formulario-contacto-telegram");
  if (formTelegram) {
    formTelegram.addEventListener("submit", enviarFormularioContactoTelegram);
  }
});

async function enviarTicketATelegram(identificadorOperacion, botonOrigen, elementoEstado) {
  if (!identificadorOperacion) return;

  const textoOriginal = botonOrigen ? botonOrigen.textContent : "";
  if (botonOrigen) {
    botonOrigen.disabled = true;
    botonOrigen.textContent = "Enviando ticket...";
  }

  if (elementoEstado) {
    elementoEstado.className = "estado-ticket-telegram oculto";
    elementoEstado.textContent = "";
  }

  try {
    const respuesta = await fetch("/api/telegram/enviar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tipo: "ticket",
        identificador_operacion: identificadorOperacion
      })
    });

    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.exito) {
      throw new Error(datos.error || `Error HTTP ${respuesta.status}`);
    }

    if (elementoEstado) {
      elementoEstado.textContent = "✅ Ticket electrónico enviado a tu Telegram.";
      elementoEstado.className = "estado-ticket-telegram exito";
    } else if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("¡Ticket electrónico enviado a Telegram con éxito!", "exito", 4000);
    }
  } catch (err) {
    const msg = err.message || "No se pudo enviar el ticket electrónico a Telegram.";
    if (elementoEstado) {
      elementoEstado.textContent = `⚠️ ${msg}`;
      elementoEstado.className = "estado-ticket-telegram error";
    } else if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(msg, "error", 5000);
    }
  } finally {
    if (botonOrigen) {
      botonOrigen.disabled = false;
      botonOrigen.textContent = textoOriginal;
    }
  }
}

window.Tienda.enviarProductoATelegram = enviarProductoATelegram;
window.Tienda.enviarTicketATelegram = enviarTicketATelegram;