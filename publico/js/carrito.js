"use strict";

/**
 * Módulo de gestión del carrito de compras.
 * Controla adición, remoción, actualización de cantidades, cálculo de subtotales/total y persistencia.
 */

window.Tienda = window.Tienda || {};

const CLAVE_LOCALSTORAGE_CARRITO = "tienda_carrito_v1";

// Estado en memoria del carrito: [{ id, nombre, precio_centavos, cantidad, stock_maximo, imagen }]
let partidasCarrito = [];

/**
 * Carga el carrito desde localStorage al iniciar.
 */
function cargarCarritoDesdeAlmacenamiento() {
  try {
    const serializado = localStorage.getItem(CLAVE_LOCALSTORAGE_CARRITO);
    if (serializado) {
      const parsed = JSON.parse(serializado);
      if (Array.isArray(parsed)) {
        partidasCarrito = parsed;
      }
    }
  } catch (err) {
    partidasCarrito = [];
  }
  actualizarVistaCarrito();
}

/**
 * Guarda el carrito actual en localStorage y reinicia cualquier operación pendiente de pago.
 */
function guardarCarritoEnAlmacenamiento() {
  try {
    localStorage.setItem(CLAVE_LOCALSTORAGE_CARRITO, JSON.stringify(partidasCarrito));
  } catch (err) {
    // Si localStorage está bloqueado, se mantiene en memoria
  }
  if (window.Tienda.reiniciarOperacionPendiente) {
    window.Tienda.reiniciarOperacionPendiente();
  }
}

/**
 * Sincroniza precios, existencias máximas y disponibilidad del carrito contra el catálogo fresco del servidor.
 * @param {Array<object>} productosActualizados
 */
function sincronizarCarritoConCatalogo(productosActualizados) {
  if (!Array.isArray(productosActualizados) || partidasCarrito.length === 0) return;

  const mapaProductos = new Map(productosActualizados.map(p => [p.id, p]));
  let huboCambios = false;

  partidasCarrito = partidasCarrito
    .filter(item => {
      const prodActual = mapaProductos.get(item.id);
      if (!prodActual || prodActual.activo !== 1 || Number(prodActual.stock) <= 0) {
        huboCambios = true;
        return false;
      }
      return true;
    })
    .map(item => {
      const prodActual = mapaProductos.get(item.id);
      const stockReal = Number(prodActual.stock);
      const cantidadAjustada = Math.min(item.cantidad, stockReal);

      if (
        item.precio_centavos !== prodActual.precio_centavos ||
        item.stock_maximo !== stockReal ||
        item.cantidad !== cantidadAjustada ||
        item.nombre !== prodActual.nombre ||
        item.imagen !== prodActual.imagen
      ) {
        huboCambios = true;
      }

      return {
        ...item,
        nombre: prodActual.nombre,
        precio_centavos: prodActual.precio_centavos,
        stock_maximo: stockReal,
        cantidad: cantidadAjustada,
        imagen: prodActual.imagen
      };
    });

  if (huboCambios) {
    guardarCarritoEnAlmacenamiento();
    actualizarVistaCarrito();
  }
}

/**
 * Agrega un producto al carrito o incrementa su cantidad.
 * @param {object} producto
 */
function agregarProductoAlCarrito(producto) {
  if (!producto || !producto.id) return;

  const stockDisponible = Number(producto.stock) || 0;
  if (stockDisponible <= 0) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Este producto se encuentra agotado.", "advertencia");
    }
    return;
  }

  const partidaExistente = partidasCarrito.find(item => item.id === producto.id);

  if (partidaExistente) {
    if (partidaExistente.cantidad >= stockDisponible) {
      if (window.Tienda.mostrarNotificacion) {
        window.Tienda.mostrarNotificacion(`No puedes agregar más unidades. El stock máximo disponible es ${stockDisponible}.`, "advertencia");
      }
      return;
    }
    partidaExistente.cantidad += 1;
    partidaExistente.stock_maximo = stockDisponible;
  } else {
    partidasCarrito.push({
      id: producto.id,
      nombre: producto.nombre,
      precio_centavos: producto.precio_centavos,
      cantidad: 1,
      stock_maximo: stockDisponible,
      imagen: producto.imagen
    });
  }

  guardarCarritoEnAlmacenamiento();
  actualizarVistaCarrito();

  if (window.Tienda.mostrarNotificacion) {
    window.Tienda.mostrarNotificacion(`¡'${producto.nombre}' se agregó al carrito!`, "exito", 2500);
  }
}

/**
 * Modifica la cantidad de una partida del carrito.
 * @param {number} idProducto
 * @param {number} nuevaCantidad
 */
function modificarCantidad(idProducto, nuevaCantidad) {
  const partida = partidasCarrito.find(item => item.id === idProducto);
  if (!partida) return;

  const cantidadEntera = parseInt(nuevaCantidad, 10);
  if (isNaN(cantidadEntera) || cantidadEntera <= 0) {
    eliminarDelCarrito(idProducto);
    return;
  }

  if (cantidadEntera > partida.stock_maximo) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(`La cantidad solicitada excede las existencias disponibles (${partida.stock_maximo}).`, "advertencia");
    }
    partida.cantidad = partida.stock_maximo;
  } else {
    partida.cantidad = cantidadEntera;
  }

  guardarCarritoEnAlmacenamiento();
  actualizarVistaCarrito();
}

/**
 * Elimina una partida completa del carrito.
 * @param {number} idProducto
 */
function eliminarDelCarrito(idProducto) {
  partidasCarrito = partidasCarrito.filter(item => item.id !== idProducto);
  guardarCarritoEnAlmacenamiento();
  actualizarVistaCarrito();

  if (window.Tienda.mostrarNotificacion) {
    window.Tienda.mostrarNotificacion("Producto retirado del carrito.", "advertencia", 2000);
  }
}

/**
 * Vacía todas las partidas del carrito.
 */
function vaciarCarrito() {
  if (partidasCarrito.length === 0) return;
  partidasCarrito = [];
  guardarCarritoEnAlmacenamiento();
  actualizarVistaCarrito();

  if (window.Tienda.mostrarNotificacion) {
    window.Tienda.mostrarNotificacion("El carrito ha sido vaciado.", "advertencia", 2000);
  }
}

/**
 * Calcula el total en centavos de los artículos en el carrito.
 * @returns {number} Total en centavos
 */
function calcularTotalCarritoCentavos() {
  return partidasCarrito.reduce((acumulado, item) => {
    return acumulado + (item.precio_centavos * item.cantidad);
  }, 0);
}

/**
 * Actualiza la vista de la tabla del carrito en el DOM de forma segura.
 */
function actualizarVistaCarrito() {
  const tbody = document.querySelector("#filas-carrito");
  const contenedorVacio = document.querySelector("#carrito-vacio");
  const contenedorTabla = document.querySelector("#contenido-carrito");
  const contadorInsignia = document.querySelector("#contador-carrito");
  const celdaTotal = document.querySelector("#total-carrito-texto");

  const totalArticulos = partidasCarrito.reduce((acc, item) => acc + item.cantidad, 0);
  if (contadorInsignia) {
    contadorInsignia.textContent = String(totalArticulos);
  }

  if (!tbody || !contenedorVacio || !contenedorTabla) return;

  while (tbody.firstChild) {
    tbody.removeChild(tbody.firstChild);
  }

  if (partidasCarrito.length === 0) {
    contenedorVacio.classList.remove("oculto");
    contenedorTabla.classList.add("oculto");
    if (celdaTotal) celdaTotal.textContent = "$0.00 MXN";
    return;
  }

  contenedorVacio.classList.add("oculto");
  contenedorTabla.classList.remove("oculto");

  partidasCarrito.forEach(item => {
    const fila = tbody.insertRow();

    // Celda 1: Nombre e imagen
    const celdaProducto = fila.insertCell();
    const contenedorProd = document.createElement("div");
    contenedorProd.style.display = "flex";
    contenedorProd.style.alignItems = "center";
    contenedorProd.style.gap = "0.75rem";

    const miniatura = document.createElement("img");
    miniatura.src = item.imagen || "/imagenes/auriculares.svg";
    miniatura.alt = item.nombre;
    miniatura.style.width = "2.5rem";
    miniatura.style.height = "2.5rem";
    miniatura.style.objectFit = "contain";
    miniatura.onerror = () => {
      if (!miniatura.dataset.fallback) {
        miniatura.dataset.fallback = "true";
        miniatura.src = "/imagenes/auriculares.svg";
      }
    };

    const nombreTexto = document.createElement("span");
    nombreTexto.className = "negrita";
    nombreTexto.textContent = item.nombre;

    contenedorProd.appendChild(miniatura);
    contenedorProd.appendChild(nombreTexto);
    celdaProducto.appendChild(contenedorProd);

    // Celda 2: Precio unitario
    const celdaPrecio = fila.insertCell();
    celdaPrecio.textContent = window.Tienda.formatearMonedaCentavos(item.precio_centavos);

    // Celda 3: Controles de cantidad
    const celdaCantidad = fila.insertCell();
    const controlCant = document.createElement("div");
    controlCant.className = "control-cantidad";

    const btnMenos = document.createElement("button");
    btnMenos.type = "button";
    btnMenos.className = "boton-cantidad";
    btnMenos.textContent = "-";
    btnMenos.setAttribute("aria-label", `Disminuir cantidad de ${item.nombre}`);
    btnMenos.addEventListener("click", () => {
      modificarCantidad(item.id, item.cantidad - 1);
    });

    const inputCant = document.createElement("input");
    inputCant.type = "number";
    inputCant.className = "input-cantidad";
    inputCant.value = String(item.cantidad);
    inputCant.min = "1";
    inputCant.max = String(item.stock_maximo);
    inputCant.setAttribute("aria-label", `Cantidad de ${item.nombre}`);
    inputCant.addEventListener("change", (e) => {
      modificarCantidad(item.id, e.target.value);
    });

    const btnMas = document.createElement("button");
    btnMas.type = "button";
    btnMas.className = "boton-cantidad";
    btnMas.textContent = "+";
    btnMas.setAttribute("aria-label", `Aumentar cantidad de ${item.nombre}`);
    btnMas.addEventListener("click", () => {
      modificarCantidad(item.id, item.cantidad + 1);
    });

    controlCant.appendChild(btnMenos);
    controlCant.appendChild(inputCant);
    controlCant.appendChild(btnMas);
    celdaCantidad.appendChild(controlCant);

    // Celda 4: Subtotal
    const celdaSubtotal = fila.insertCell();
    const subtotalCentavos = item.precio_centavos * item.cantidad;
    celdaSubtotal.className = "texto-derecha negrita";
    celdaSubtotal.textContent = window.Tienda.formatearMonedaCentavos(subtotalCentavos);

    // Celda 5: Acción eliminar
    const celdaAccion = fila.insertCell();
    const btnEliminar = document.createElement("button");
    btnEliminar.type = "button";
    btnEliminar.className = "boton boton-pequeno boton-peligro";
    btnEliminar.textContent = "✕ Quitar";
    btnEliminar.setAttribute("aria-label", `Quitar ${item.nombre} del carrito`);
    btnEliminar.addEventListener("click", () => {
      eliminarDelCarrito(item.id);
    });
    celdaAccion.appendChild(btnEliminar);
  });

  const totalCalculado = calcularTotalCarritoCentavos();
  if (celdaTotal) {
    celdaTotal.textContent = window.Tienda.formatearMonedaCentavos(totalCalculado);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const btnVaciar = document.querySelector("#boton-vaciar-carrito");
  if (btnVaciar) {
    btnVaciar.addEventListener("click", vaciarCarrito);
  }

  const btnProceder = document.querySelector("#boton-proceder-pago");
  if (btnProceder) {
    btnProceder.addEventListener("click", () => {
      if (partidasCarrito.length === 0) {
        if (window.Tienda.mostrarNotificacion) {
          window.Tienda.mostrarNotificacion("Tu carrito está vacío. Agrega productos antes de pagar.", "advertencia");
        }
        return;
      }
      if (window.Tienda.prepararResumenPago) {
        window.Tienda.prepararResumenPago(partidasCarrito);
      }
      if (window.Tienda.navegarASeccion) {
        window.Tienda.navegarASeccion("pago");
      }
    });
  }

  cargarCarritoDesdeAlmacenamiento();
});

window.Tienda.agregarProductoAlCarrito = agregarProductoAlCarrito;
window.Tienda.obtenerPartidasCarrito = () => partidasCarrito;
window.Tienda.vaciarCarrito = vaciarCarrito;
window.Tienda.calcularTotalCarritoCentavos = calcularTotalCarritoCentavos;
window.Tienda.actualizarVistaCarrito = actualizarVistaCarrito;
window.Tienda.sincronizarCarritoConCatalogo = sincronizarCarritoConCatalogo;