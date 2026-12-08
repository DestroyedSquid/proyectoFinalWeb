"use strict";

window.Tienda = window.Tienda || {};

let listaProductosMemoria = [];
let productoDetalleActual = null;

/**
 * Consulta un producto específico en el servidor (GET /api/productos/:id) y muestra su modal.
 * @param {number} idProducto
 */
async function abrirDetalleProductoPorId(idProducto) {
  const dialogo = document.querySelector("#dialogo-detalle-producto");
  if (!dialogo) return;

  try {
    const respuesta = await fetch(`/api/productos/${encodeURIComponent(idProducto)}`);
    if (!respuesta.ok) {
      throw new Error(`No se pudo consultar el producto #${idProducto}`);
    }

    const producto = await respuesta.json();
    productoDetalleActual = producto;

    const elId = document.querySelector("#detalle-id-badge");
    const elImg = document.querySelector("#detalle-imagen");
    const elTitulo = document.querySelector("#detalle-titulo");
    const elDesc = document.querySelector("#detalle-descripcion");
    const elPrecio = document.querySelector("#detalle-precio");
    const elStock = document.querySelector("#detalle-stock");
    const btnAgregar = document.querySelector("#boton-detalle-agregar");

    if (elId) elId.textContent = `ID: ${producto.id}`;
    if (elTitulo) elTitulo.textContent = producto.nombre;
    if (elDesc) elDesc.textContent = producto.descripcion;
    if (elPrecio) elPrecio.textContent = window.Tienda.formatearMonedaCentavos(producto.precio_centavos);

    const hayStock = Number(producto.stock) > 0;
    if (elStock) {
      elStock.className = `insignia-stock ${hayStock ? "disponible" : "agotado"}`;
      elStock.textContent = hayStock ? `Disponibles: ${producto.stock}` : "Agotado";
    }
    if (btnAgregar) {
      btnAgregar.disabled = !hayStock;
      btnAgregar.textContent = hayStock ? "Agregar al Carrito" : "Agotado";
    }

    if (elImg) {
      delete elImg.dataset.fallback;
      elImg.onerror = () => {
        if (!elImg.dataset.fallback) {
          elImg.dataset.fallback = "true";
          elImg.src = "/imagenes/auriculares.svg";
        }
      };
      elImg.src = producto.imagen || "/imagenes/auriculares.svg";
      elImg.alt = `Fotografía de ${producto.nombre}`;
    }

    if (typeof dialogo.showModal === "function") {
      dialogo.showModal();
    }
  } catch (err) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion(err.message || "Error al consultar el detalle del producto.", "error");
    }
  }
}

function renderizarProductos(productos) {
  const contenedor = document.querySelector("#grid-productos");
  if (!contenedor) return;

  while (contenedor.firstChild) {
    contenedor.removeChild(contenedor.firstChild);
  }

  if (productos.length === 0) {
    const mensajeVacio = document.createElement("p");
    mensajeVacio.className = "seccion-descripcion";
    mensajeVacio.textContent = "No se encontraron productos disponibles en el catálogo.";
    contenedor.appendChild(mensajeVacio);
    return;
  }

  productos.forEach(producto => {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-producto";
    tarjeta.dataset.id = producto.id;

    // Contenedor de imagen (clic abre GET /api/productos/:id)
    const contenedorImagen = document.createElement("div");
    contenedorImagen.className = "imagen-producto-contenedor clicable-detalle";
    contenedorImagen.title = `Ver detalle de ${producto.nombre} (ID: ${producto.id})`;
    contenedorImagen.addEventListener("click", () => abrirDetalleProductoPorId(producto.id));

    const imagen = document.createElement("img");
    imagen.src = producto.imagen || "/imagenes/auriculares.svg";
    imagen.alt = `Fotografía de ${producto.nombre}`;
    imagen.className = "imagen-producto";
    imagen.loading = "lazy";
    imagen.onerror = () => {
      if (!imagen.dataset.fallback) {
        imagen.dataset.fallback = "true";
        imagen.src = "/imagenes/auriculares.svg";
      }
    };
    contenedorImagen.appendChild(imagen);

    // Cuerpo de la tarjeta
    const cuerpo = document.createElement("div");
    cuerpo.className = "cuerpo-tarjeta";

    const titulo = document.createElement("h3");
    titulo.className = "titulo-producto clicable-detalle";
    titulo.textContent = producto.nombre;
    titulo.addEventListener("click", () => abrirDetalleProductoPorId(producto.id));

    const descripcion = document.createElement("p");
    descripcion.className = "descripcion-producto";
    descripcion.textContent = producto.descripcion;

    const meta = document.createElement("div");
    meta.className = "meta-producto";

    const precio = document.createElement("span");
    precio.className = "precio-producto";
    precio.textContent = window.Tienda.formatearMonedaCentavos(producto.precio_centavos);

    const stock = document.createElement("span");
    const hayStock = Number(producto.stock) > 0;
    stock.className = `insignia-stock ${hayStock ? "disponible" : "agotado"}`;
    stock.textContent = hayStock ? `Disponibles: ${producto.stock}` : "Agotado";

    meta.appendChild(precio);
    meta.appendChild(stock);

    const contenedorAcciones = document.createElement("div");
    contenedorAcciones.className = "acciones-tarjeta-producto";

    const botonDetalle = document.createElement("button");
    botonDetalle.type = "button";
    botonDetalle.className = "boton boton-secundario boton-bloque";
    botonDetalle.textContent = `Ver Detalle (ID #${producto.id})`;
    botonDetalle.addEventListener("click", () => abrirDetalleProductoPorId(producto.id));

    const botonAgregar = document.createElement("button");
    botonAgregar.type = "button";
    botonAgregar.className = "boton boton-primario boton-bloque";
    botonAgregar.textContent = hayStock ? "🛒 Agregar al Carrito" : "Agotado";
    botonAgregar.disabled = !hayStock;
    botonAgregar.addEventListener("click", () => {
      if (window.Tienda.agregarProductoAlCarrito) {
        window.Tienda.agregarProductoAlCarrito(producto);
      }
    });

    const botonTelegram = document.createElement("button");
    botonTelegram.type = "button";
    botonTelegram.className = "boton boton-telegram boton-bloque";
    botonTelegram.textContent = "📲 Enviar a Telegram";
    botonTelegram.addEventListener("click", () => {
      if (window.Tienda.enviarProductoATelegram) {
        window.Tienda.enviarProductoATelegram(producto, botonTelegram);
      }
    });

    contenedorAcciones.appendChild(botonDetalle);
    contenedorAcciones.appendChild(botonAgregar);
    contenedorAcciones.appendChild(botonTelegram);

    cuerpo.appendChild(titulo);
    cuerpo.appendChild(descripcion);
    cuerpo.appendChild(meta);
    cuerpo.appendChild(contenedorAcciones);

    tarjeta.appendChild(contenedorImagen);
    tarjeta.appendChild(cuerpo);

    contenedor.appendChild(tarjeta);
  });
}

async function cargarCatalogo() {
  const estadoCarga = document.querySelector("#estado-carga-catalogo");
  if (estadoCarga) estadoCarga.classList.remove("oculto");

  try {
    const respuesta = await fetch("/api/productos");
    if (!respuesta.ok) {
      throw new Error(`Error HTTP ${respuesta.status}`);
    }
    const productos = await respuesta.json();
    listaProductosMemoria = productos;
    renderizarProductos(productos);

    if (window.Tienda.sincronizarCarritoConCatalogo) {
      window.Tienda.sincronizarCarritoConCatalogo(productos);
    }
  } catch (err) {
    if (window.Tienda.mostrarNotificacion) {
      window.Tienda.mostrarNotificacion("Error al cargar el catálogo de productos.", "error");
    }
  } finally {
    if (estadoCarga) estadoCarga.classList.add("oculto");
  }
}

function filtrarProductos(texto) {
  const termino = texto.trim().toLowerCase();
  if (!termino) {
    renderizarProductos(listaProductosMemoria);
    return;
  }

  const filtrados = listaProductosMemoria.filter(prod => {
    return prod.nombre.toLowerCase().includes(termino) ||
           prod.descripcion.toLowerCase().includes(termino);
  });

  renderizarProductos(filtrados);
}

document.addEventListener("DOMContentLoaded", () => {
  const inputBusqueda = document.querySelector("#filtro-busqueda");
  if (inputBusqueda) {
    inputBusqueda.addEventListener("input", (evento) => {
      filtrarProductos(evento.target.value);
    });
  }

  const botonRecargar = document.querySelector("#boton-recargar-catalogo");
  if (botonRecargar) {
    botonRecargar.addEventListener("click", () => cargarCatalogo());
  }

  const dialogoDetalle = document.querySelector("#dialogo-detalle-producto");
  const btnCerrarDetalle = document.querySelector("#boton-cerrar-detalle");
  if (btnCerrarDetalle && dialogoDetalle) {
    btnCerrarDetalle.addEventListener("click", () => dialogoDetalle.close());
  }

  const btnAgregarDetalle = document.querySelector("#boton-detalle-agregar");
  if (btnAgregarDetalle) {
    btnAgregarDetalle.addEventListener("click", () => {
      if (productoDetalleActual && window.Tienda.agregarProductoAlCarrito) {
        window.Tienda.agregarProductoAlCarrito(productoDetalleActual);
      }
    });
  }

  const btnTelegramDetalle = document.querySelector("#boton-detalle-telegram");
  if (btnTelegramDetalle) {
    btnTelegramDetalle.addEventListener("click", () => {
      if (productoDetalleActual && window.Tienda.enviarProductoATelegram) {
        window.Tienda.enviarProductoATelegram(productoDetalleActual, btnTelegramDetalle);
      }
    });
  }

  cargarCatalogo();
});

window.Tienda.cargarCatalogo = cargarCatalogo;
window.Tienda.obtenerProductosMemoria = () => listaProductosMemoria;
window.Tienda.abrirDetalleProductoPorId = abrirDetalleProductoPorId;