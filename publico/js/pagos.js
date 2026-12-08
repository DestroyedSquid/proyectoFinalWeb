"use strict";

window.Tienda = window.Tienda || {};

let openpayConfigurado = false;
let ultimoFolioPagado = "";
let operacionPendiente = "";

function inicializarOpenpayConConfig(config) {
  if (!config || !config.openpay_id || !config.openpay_llave_publica) return;

  if (typeof OpenPay === "undefined") {
    setTimeout(() => inicializarOpenpayConConfig(config), 300);
    return;
  }

  try {
    OpenPay.setId(config.openpay_id);
    OpenPay.setApiKey(config.openpay_llave_publica);
    OpenPay.setSandboxMode(config.sandbox !== false);

    if (OpenPay.deviceData && typeof OpenPay.deviceData.setup === "function") {
      const sessionId = OpenPay.deviceData.setup("formulario-pago", "device-session-id");
      const inputDevice = document.querySelector("#device-session-id");
      if (inputDevice && sessionId) {
        inputDevice.value = sessionId;
      }
    }

    openpayConfigurado = true;
  } catch (err) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Error al inicializar la pasarela Openpay.", "error");
    }
  }
}

function prepararResumenPago(partidas) {
  const contenedorArticulos = document.querySelector("#lista-resumen-pago");
  const spanTotal = document.querySelector("#total-pago-texto");

  if (!contenedorArticulos) return;

  while (contenedorArticulos.firstChild) {
    contenedorArticulos.removeChild(contenedorArticulos.firstChild);
  }

  let totalCentavos = 0;

  partidas.forEach(item => {
    const subtotal = item.precio_centavos * item.cantidad;
    totalCentavos += subtotal;

    const filaItem = document.createElement("li");

    const desc = document.createElement("span");
    desc.textContent = `${item.cantidad}x ${item.nombre}`;

    const precio = document.createElement("span");
    precio.textContent = window.Tienda.formatearMonedaCentavos(subtotal);

    filaItem.appendChild(desc);
    filaItem.appendChild(precio);
    contenedorArticulos.appendChild(filaItem);
  });

  const formateado = window.Tienda.formatearMonedaCentavos(totalCentavos);
  if (spanTotal) spanTotal.textContent = formateado;
}

function autocompletarTarjetaPrueba(tipo) {
  const inputNombre = document.querySelector("#tarjeta-titular");
  const inputNumero = document.querySelector("#tarjeta-numero");
  const inputMes = document.querySelector("#tarjeta-mes");
  const inputAnio = document.querySelector("#tarjeta-anio");
  const inputCvv = document.querySelector("#tarjeta-cvv");
  const inputClienteNombre = document.querySelector("#cliente-nombre");
  const inputClienteCorreo = document.querySelector("#cliente-correo");
  const inputClienteTelefono = document.querySelector("#cliente-telefono");

  if (inputClienteNombre && !inputClienteNombre.value) inputClienteNombre.value = "Juan Pérez";
  if (inputClienteCorreo && !inputClienteCorreo.value) inputClienteCorreo.value = "juan.perez@ejemplo.com";
  if (inputClienteTelefono && !inputClienteTelefono.value) inputClienteTelefono.value = "5512345678";

  if (tipo === "aprobada") {
    if (inputNombre) inputNombre.value = "JUAN PEREZ (APROBADA)";
    if (inputNumero) inputNumero.value = "4111111111111111";
    if (inputMes) inputMes.value = "12";
    if (inputAnio) inputAnio.value = "28";
    if (inputCvv) inputCvv.value = "123";

    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Campos autocompletados con tarjeta de prueba aprobada (4111...).", "exito", 2500);
    }
  } else {
    if (inputNombre) inputNombre.value = "JUAN PEREZ (DECLINADA)";
    if (inputNumero) inputNumero.value = "4012001037141112";
    if (inputMes) inputMes.value = "12";
    if (inputAnio) inputAnio.value = "28";
    if (inputCvv) inputCvv.value = "123";

    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Campos autocompletados con tarjeta de prueba declinada.", "advertencia", 2500);
    }
  }
}

async function procesarFormularioPago(evento) {
  evento.preventDefault();

  const partidas = window.Tienda.obtenerPartidasCarrito ? window.Tienda.obtenerPartidasCarrito() : [];
  if (partidas.length === 0) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Tu carrito de compras está vacío.", "advertencia");
    }
    return;
  }

  const clienteNombre = document.querySelector("#cliente-nombre").value.trim();
  const clienteCorreo = document.querySelector("#cliente-correo").value.trim();
  const inputTelefono = document.querySelector("#cliente-telefono");
  const clienteTelefono = inputTelefono ? inputTelefono.value.trim() : "";
  const titularTarjeta = document.querySelector("#tarjeta-titular").value.trim();
  const numeroTarjeta = document.querySelector("#tarjeta-numero").value.replace(/\s+/g, "");
  const mesExp = document.querySelector("#tarjeta-mes").value.trim();
  const anioExp = document.querySelector("#tarjeta-anio").value.trim();
  const cvv = document.querySelector("#tarjeta-cvv").value.trim();

  if (!clienteNombre || !clienteCorreo || !titularTarjeta || !numeroTarjeta || !mesExp || !anioExp || !cvv) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Por favor completa todos los campos obligatorios del pago.", "advertencia");
    }
    return;
  }

  if (!/^\d{3,4}$/.test(cvv)) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Ingresa un CVV válido de 3 o 4 dígitos numéricos.", "error");
    }
    return;
  }

  if (typeof OpenPay === "undefined" || !openpayConfigurado) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("La pasarela Openpay no está configurada o aún no termina de cargar.", "error");
    }
    return;
  }

  let deviceSessionId = document.querySelector("#device-session-id")?.value || "";
  if (!deviceSessionId && OpenPay.deviceData && typeof OpenPay.deviceData.setup === "function") {
    deviceSessionId = OpenPay.deviceData.setup("formulario-pago", "device-session-id") || "";
  }
  if (!deviceSessionId) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("No se pudo iniciar la sesión antifraude de Openpay. Recarga la tienda e inténtalo de nuevo.", "error");
    }
    return;
  }

  const btnConfirmar = document.querySelector("#boton-procesar-pago");
  const textoBoton = btnConfirmar;

  if (btnConfirmar) btnConfirmar.disabled = true;
  if (textoBoton) textoBoton.textContent = "Tokenizando tarjeta y procesando...";

  const identificadorOperacion = operacionPendiente || (crypto.randomUUID
    ? crypto.randomUUID()
    : "op_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9));
  operacionPendiente = identificadorOperacion;

  const datosTarjeta = {
    holder_name: titularTarjeta,
    card_number: numeroTarjeta,
    expiration_month: mesExp,
    expiration_year: anioExp,
    cvv2: cvv
  };

  OpenPay.token.create(
    datosTarjeta,
    async (tokenRespuesta) => {
      const tokenId = tokenRespuesta?.data?.id;
      if (!tokenId) {
        if (btnConfirmar) btnConfirmar.disabled = false;
        if (textoBoton) textoBoton.textContent = "Pagar Ahora";
        if (window.Tienda.mostrarNotificacion) {
          window.Tienda.mostrarNotificacion("Openpay no devolvió un token válido para la tarjeta.", "error");
        }
        return;
      }

      try {
        if (textoBoton) textoBoton.textContent = "Procesando cobro en servidor...";

        const cargaPago = {
          identificador_operacion: identificadorOperacion,
          token_id: tokenId,
          device_session_id: deviceSessionId,
          cliente: {
            nombre: clienteNombre,
            correo: clienteCorreo,
            telefono: clienteTelefono
          },
          elementos: partidas.map(p => ({
            id_producto: p.id,
            cantidad: p.cantidad
          }))
        };

        const respuesta = await fetch("/api/pagos/procesar", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(cargaPago)
        });

        let resultado;
        const textoRespuesta = await respuesta.text();
        try {
          resultado = textoRespuesta ? JSON.parse(textoRespuesta) : {};
        } catch {
          throw new Error(`El servidor respondió con un error HTTP ${respuesta.status}.`);
        }
        if (!respuesta.ok && !resultado.error && !resultado.mensaje) {
          throw new Error(`El servidor respondió con un error HTTP ${respuesta.status}.`);
        }

        if (resultado.exito || resultado.estado === "rechazado") {
          operacionPendiente = "";
        }

        if (resultado.exito) {
          if (window.Tienda.vaciarCarrito) {
            window.Tienda.vaciarCarrito();
          }
          if (window.Tienda.cargarCatalogo) {
            window.Tienda.cargarCatalogo();
          }

          mostrarComprobanteCompra({
            identificador_operacion: identificadorOperacion,
            id_transaccion: resultado.id_transaccion || "N/A",
            autorizacion: resultado.autorizacion || "N/A",
            total_centavos: resultado.total_centavos,
            cliente_nombre: clienteNombre,
            cliente_correo: clienteCorreo
          });

          document.querySelector("#formulario-pago").reset();
        } else {
          const mensajeError = resultado.error || resultado.mensaje || "El pago no pudo ser completado.";
          const titulo = resultado.estado === "requiere_revision"
            ? "Pago sin confirmar, no lo repitas"
            : "Pago rechazado";
          if (window.Tienda.mostrarNotificacion) {
            window.Tienda.mostrarNotificacion(`${titulo}: ${mensajeError}`, "error", 8000);
          }
        }
      } catch (err) {
        if (window.Tienda.mostrarNotificacion) {
          window.Tienda.mostrarNotificacion(err.message || "Error al procesar la transacción.", "error");
        }
      } finally {
        if (btnConfirmar) btnConfirmar.disabled = false;
        if (textoBoton) textoBoton.textContent = "Pagar Ahora";
      }
    },
    (tokenError) => {
      if (btnConfirmar) btnConfirmar.disabled = false;
      if (textoBoton) textoBoton.textContent = "Pagar Ahora";

      const descripcion = tokenError.data ? (tokenError.data.description || tokenError.message) : "Datos de tarjeta inválidos";
      if (window.Tienda.mostrarNotificacion) {
        window.Tienda.mostrarNotificacion(`Error de tokenización: ${descripcion}`, "error", 6000);
      }
    }
  );
}

function mostrarComprobanteCompra(recibo) {
  const dialogo = document.querySelector("#dialogo-comprobante");
  const contenedorDetalles = document.querySelector("#detalle-comprobante");
  const estadoTicket = document.querySelector("#estado-ticket-telegram");

  if (!dialogo || !contenedorDetalles) return;

  ultimoFolioPagado = recibo.identificador_operacion || "";

  if (estadoTicket) {
    estadoTicket.textContent = "Puedes enviar o reenviar tu ticket electrónico a Telegram con el botón inferior.";
    estadoTicket.className = "estado-ticket-telegram";
  }

  while (contenedorDetalles.firstChild) {
    contenedorDetalles.removeChild(contenedorDetalles.firstChild);
  }

  const crearLinea = (etiqueta, valor) => {
    const p = document.createElement("p");
    const fuerte = document.createElement("strong");
    fuerte.textContent = `${etiqueta}: `;
    p.appendChild(fuerte);
    p.appendChild(document.createTextNode(valor));
    return p;
  };

  contenedorDetalles.appendChild(crearLinea("Folio de Operación", recibo.identificador_operacion));
  contenedorDetalles.appendChild(crearLinea("Transacción Openpay", recibo.id_transaccion));
  contenedorDetalles.appendChild(crearLinea("Código de Autorización", recibo.autorizacion));
  contenedorDetalles.appendChild(crearLinea("Total Pagado", window.Tienda.formatearMonedaCentavos(recibo.total_centavos)));
  contenedorDetalles.appendChild(crearLinea("Comprador", recibo.cliente_nombre));
  contenedorDetalles.appendChild(crearLinea("Correo de Confirmación", recibo.cliente_correo));

  if (typeof dialogo.showModal === "function") {
    dialogo.showModal();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const formPago = document.querySelector("#formulario-pago");
  if (formPago) {
    formPago.addEventListener("submit", procesarFormularioPago);
  }

  const btnAprobada = document.querySelector("#btn-tarjeta-aprobada");
  if (btnAprobada) {
    btnAprobada.addEventListener("click", () => autocompletarTarjetaPrueba("aprobada"));
  }

  const btnRechazada = document.querySelector("#btn-tarjeta-declinada");
  if (btnRechazada) {
    btnRechazada.addEventListener("click", () => autocompletarTarjetaPrueba("rechazada"));
  }

  const btnEnviarTicket = document.querySelector("#boton-ticket-telegram");
  if (btnEnviarTicket) {
    btnEnviarTicket.addEventListener("click", () => {
      const estadoTicket = document.querySelector("#estado-ticket-telegram");
      if (window.Tienda.enviarTicketATelegram && ultimoFolioPagado) {
        window.Tienda.enviarTicketATelegram(ultimoFolioPagado, btnEnviarTicket, estadoTicket);
      }
    });
  }

  const btnCerrarRecibo = document.querySelector("#boton-cerrar-comprobante");
  const btnAceptarRecibo = document.querySelector("#boton-aceptar-comprobante");
  const dialogoRecibo = document.querySelector("#dialogo-comprobante");
  if (dialogoRecibo) {
    const cerrarRecibo = () => {
      dialogoRecibo.close();
      if (window.Tienda.navegarASeccion) {
        window.Tienda.navegarASeccion("catalogo");
      }
    };

    if (btnCerrarRecibo) btnCerrarRecibo.addEventListener("click", cerrarRecibo);
    if (btnAceptarRecibo) btnAceptarRecibo.addEventListener("click", cerrarRecibo);
  }
});

window.Tienda.inicializarOpenpayConConfig = inicializarOpenpayConConfig;
window.Tienda.prepararResumenPago = prepararResumenPago;
window.Tienda.reiniciarOperacionPendiente = () => {
  operacionPendiente = "";
};