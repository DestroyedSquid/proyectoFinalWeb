"use strict";

window.Tienda = window.Tienda || {};

let openpayConfigurado = false;
let ultimoFolioPagado = "";
let ultimoReciboPagado = null;
let operacionPendiente = "";

function escaparHTML(texto) {
  return String(texto ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");
}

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
  if (btnConfirmar) {
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = "Tokenizando tarjeta y procesando...";
  }

  const identificadorOperacion = operacionPendiente || (crypto.randomUUID
  ? crypto.randomUUID()
  : "op_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9));
  operacionPendiente = identificadorOperacion;

  const partidasCompradas = partidas.map(p => ({
    nombre: p.nombre,
    cantidad: p.cantidad,
    precio_centavos: p.precio_centavos,
    subtotal_centavos: p.precio_centavos * p.cantidad
  }));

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
        if (btnConfirmar) {
          btnConfirmar.disabled = false;
          btnConfirmar.textContent = "Pagar Ahora";
        }
        if (window.Tienda.mostrarNotificacion) {
          window.Tienda.mostrarNotificacion("Openpay no devolvió un token válido para la tarjeta.", "error");
        }
        return;
      }

      try {
        if (btnConfirmar) btnConfirmar.textContent = "Procesando cobro en servidor...";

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
            cliente_correo: clienteCorreo,
            fecha: new Date().toLocaleString("es-MX"),
                                   partidas: partidasCompradas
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
        if (btnConfirmar) {
          btnConfirmar.disabled = false;
          btnConfirmar.textContent = "Pagar Ahora";
        }
      }
    },
    (tokenError) => {
      if (btnConfirmar) {
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Pagar Ahora";
      }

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
  ultimoReciboPagado = recibo;

  if (estadoTicket) {
    estadoTicket.textContent = "Puedes imprimir tu comprobante o reenviarlo a Telegram con los botones inferiores.";
    estadoTicket.className = "nota-seguridad";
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
  contenedorDetalles.appendChild(crearLinea("Fecha", recibo.fecha || new Date().toLocaleString("es-MX")));
  contenedorDetalles.appendChild(crearLinea("Transacción Openpay", recibo.id_transaccion));
  contenedorDetalles.appendChild(crearLinea("Código de Autorización", recibo.autorizacion));
  contenedorDetalles.appendChild(crearLinea("Comprador", recibo.cliente_nombre));
  contenedorDetalles.appendChild(crearLinea("Correo de Confirmación", recibo.cliente_correo));

  if (Array.isArray(recibo.partidas) && recibo.partidas.length > 0) {
    const encabezadoArticulos = document.createElement("p");
    const fuerteArt = document.createElement("strong");
    fuerteArt.textContent = "Artículos adquiridos:";
    encabezadoArticulos.appendChild(fuerteArt);
    contenedorDetalles.appendChild(encabezadoArticulos);

    const lista = document.createElement("ul");
    lista.className = "lista-resumen";
    recibo.partidas.forEach((item) => {
      const li = document.createElement("li");
      const izq = document.createElement("span");
      izq.textContent = `${item.cantidad}x ${item.nombre}`;
      const der = document.createElement("span");
      der.textContent = window.Tienda.formatearMonedaCentavos(item.subtotal_centavos);
      li.appendChild(izq);
      li.appendChild(der);
      lista.appendChild(li);
    });
    contenedorDetalles.appendChild(lista);
  }

  contenedorDetalles.appendChild(crearLinea("Total Pagado", window.Tienda.formatearMonedaCentavos(recibo.total_centavos)));

  if (typeof dialogo.showModal === "function") {
    dialogo.showModal();
  }
}

function imprimirTicketCompra(recibo) {
  if (!recibo) return;

  const filasArticulos = (recibo.partidas || []).map((item) => {
    const unitario = window.Tienda.formatearMonedaCentavos(item.precio_centavos);
    const subtotal = window.Tienda.formatearMonedaCentavos(item.subtotal_centavos);
    return `
    <tr>
    <td>${escaparHTML(item.cantidad)}x ${escaparHTML(item.nombre)}<br><small>(${escaparHTML(unitario)} c/u)</small></td>
    <td style="text-align:right; vertical-align:top;">${escaparHTML(subtotal)}</td>
    </tr>
    `;
  }).join("");

  const totalTexto = window.Tienda.formatearMonedaCentavos(recibo.total_centavos);
  const htmlTicket = `<!DOCTYPE html>
  <html lang="es">
  <head>
  <meta charset="UTF-8" />
  <title>Ticket ${escaparHTML(recibo.identificador_operacion)}</title>
  <style>
  @page { margin: 10mm; }
  body {
    font-family: "Courier New", Courier, monospace;
    color: #000;
    margin: 0;
    padding: 0;
    display: flex;
    justify-content: center;
  }
  .ticket {
    width: 100%;
    max-width: 340px;
    padding: 12px;
    border: 1px dashed #333;
    font-size: 12px;
    line-height: 1.4;
  }
  .centro { text-align: center; }
  .separador { border-top: 1px dashed #333; margin: 8px 0; }
  h1 { font-size: 15px; margin: 0 0 4px 0; }
  p { margin: 3px 0; word-break: break-word; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  td { padding: 3px 0; }
  .total { font-size: 14px; font-weight: bold; display: flex; justify-content: space-between; }
  </style>
  </head>
  <body>
  <div class="ticket">
  <div class="centro">
  <h1>TICKET ELECTRÓNICO DE COMPRA</h1>
  <p><strong>Tienda Tecnológica (Tiendas 3B)</strong></p>
  <p>Jacobo de Lieja, Agrícola Metropolitana, Tláhuac, CDMX</p>
  </div>
  <div class="separador"></div>
  <p><strong>Folio:</strong> ${escaparHTML(recibo.identificador_operacion)}</p>
  <p><strong>Fecha:</strong> ${escaparHTML(recibo.fecha || new Date().toLocaleString("es-MX"))}</p>
  <p><strong>Estado:</strong> PAGADO</p>
  <p><strong>Cliente:</strong> ${escaparHTML(recibo.cliente_nombre)}</p>
  <p><strong>Correo:</strong> ${escaparHTML(recibo.cliente_correo)}</p>
  <p><strong>Transacción Openpay:</strong> ${escaparHTML(recibo.id_transaccion)}</p>
  <p><strong>Autorización:</strong> ${escaparHTML(recibo.autorizacion)}</p>
  <div class="separador"></div>
  <p><strong>ARTÍCULOS:</strong></p>
  <table>
  <tbody>
  ${filasArticulos || "<tr><td>Compra en Tienda en Línea</td><td style='text-align:right;'>" + escaparHTML(totalTexto) + "</td></tr>"}
  </tbody>
  </table>
  <div class="separador"></div>
  <div class="total">
  <span>TOTAL PAGADO:</span>
  <span>${escaparHTML(totalTexto)}</span>
  </div>
  <div class="separador"></div>
  <div class="centro">
  <p>¡Gracias por tu compra!</p>
  <p>Conserva este comprobante para aclaraciones.</p>
  </div>
  </div>
  </body>
  </html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");

  iframe.onload = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    }
  };

  document.body.appendChild(iframe);
  iframe.srcdoc = htmlTicket;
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

  const btnImprimirTicket = document.querySelector("#boton-imprimir-ticket");
  if (btnImprimirTicket) {
    btnImprimirTicket.addEventListener("click", () => {
      if (ultimoReciboPagado) {
        imprimirTicketCompra(ultimoReciboPagado);
      }
    });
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
window.Tienda.imprimirTicketCompra = imprimirTicketCompra;
window.Tienda.reiniciarOperacionPendiente = () => {
  operacionPendiente = "";
};
