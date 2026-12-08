"use strict";

(function () {
  window.Tienda = window.Tienda || {};

  let usuarioAdminMemoria = "";
  let claveAdminMemoria = "";
  let productosAdminMemoria = [];

  function estaAutenticadoAdmin() {
    return Boolean(usuarioAdminMemoria && claveAdminMemoria);
  }

  function obtenerCabecerasAdmin(incluirJson = false) {
    const cabeceras = {
      "X-Admin-Usuario": usuarioAdminMemoria,
      "X-Admin-Clave": claveAdminMemoria
    };
    if (incluirJson) {
      cabeceras["Content-Type"] = "application/json";
    }
    return cabeceras;
  }

  function actualizarEstadoInterfazAdmin() {
    const avisoBloqueado = document.getElementById("aviso-admin-bloqueado");
    const contenidoDesbloqueado = document.getElementById("contenido-admin-desbloqueado");
    const botonLogin = document.getElementById("boton-abrir-login-admin");
    const botonCerrar = document.getElementById("boton-cerrar-sesion-admin");
    const badgeUsuario = document.getElementById("badge-usuario-admin");

    if (estaAutenticadoAdmin()) {
      avisoBloqueado.classList.add("oculto");
      contenidoDesbloqueado.classList.remove("oculto");
      botonLogin.classList.add("oculto");
      botonCerrar.classList.remove("oculto");
      if (badgeUsuario) {
        badgeUsuario.textContent = `Sesión: ${usuarioAdminMemoria}`;
        badgeUsuario.classList.remove("oculto");
      }
    } else {
      avisoBloqueado.classList.remove("oculto");
      contenidoDesbloqueado.classList.add("oculto");
      botonLogin.classList.remove("oculto");
      botonCerrar.classList.add("oculto");
      if (badgeUsuario) {
        badgeUsuario.textContent = "";
        badgeUsuario.classList.add("oculto");
      }
    }
  }

  async function cargarAdministradores() {
    const listaEl = document.getElementById("lista-administradores");
    if (!listaEl || !estaAutenticadoAdmin()) return;

    try {
      const respuesta = await fetch("/api/administradores", {
        headers: obtenerCabecerasAdmin(false)
      });
      if (!respuesta.ok) return;

      const datos = await respuesta.json();
      while (listaEl.firstChild) listaEl.removeChild(listaEl.firstChild);

      (datos.administradores || []).forEach((adm) => {
        const li = document.createElement("li");
        li.textContent = `ID #${adm.id} — Usuario: ${adm.usuario} (Registrado: ${adm.creado_en})`;
        listaEl.appendChild(li);
      });
    } catch {
      // Silencioso si hay error puntual de red
    }
  }

  async function registrarNuevoAdministrador(evento) {
    evento.preventDefault();
    const inputUsuario = document.getElementById("nuevo-admin-usuario");
    const inputClave = document.getElementById("nuevo-admin-clave");

    try {
      const respuesta = await fetch("/api/administradores", {
        method: "POST",
        headers: obtenerCabecerasAdmin(true),
        body: JSON.stringify({
          usuario: inputUsuario.value.trim(),
          clave: inputClave.value
        })
      });

      const datos = await respuesta.json();
      if (!respuesta.ok) {
        window.Tienda.mostrarNotificacion(datos.error || "No se pudo registrar el administrador.", "error");
        return;
      }

      inputUsuario.value = "";
      inputClave.value = "";
      window.Tienda.mostrarNotificacion(`Administrador "${datos.administrador.usuario}" registrado en SQLite.`, "exito");
      await cargarAdministradores();
    } catch {
      window.Tienda.mostrarNotificacion("Error de conexión al registrar administrador.", "error");
    }
  }

  async function cargarListadoAdmin() {
    if (!estaAutenticadoAdmin()) return;

    try {
      const respuesta = await fetch("/api/productos?admin=1", {
        headers: obtenerCabecerasAdmin(false)
      });

      if (respuesta.status === 401) {
        usuarioAdminMemoria = "";
        claveAdminMemoria = "";
        actualizarEstadoInterfazAdmin();
        window.Tienda.mostrarNotificacion("Sesión administrativa inválida o expirada.", "error");
        return;
      }

      const datos = await respuesta.json();
      productosAdminMemoria = Array.isArray(datos)
        ? datos
        : (Array.isArray(datos.productos) ? datos.productos : []);
      renderizarTablaAdmin();
    } catch {
      window.Tienda.mostrarNotificacion("Error al cargar el inventario administrativo.", "error");
    }
  }

  function renderizarTablaAdmin() {
    const tbody = document.getElementById("filas-admin-productos");
    if (!tbody) return;

    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);

    productosAdminMemoria.forEach((producto) => {
      const tr = document.createElement("tr");

      const tdId = document.createElement("td");
      tdId.textContent = String(producto.id);

      const tdNombre = document.createElement("td");
      tdNombre.textContent = producto.nombre;

      const tdPrecio = document.createElement("td");
      tdPrecio.textContent = window.Tienda.formatearMonedaCentavos(producto.precio_centavos);

      const tdStock = document.createElement("td");
      tdStock.textContent = String(producto.stock);

      const tdEstado = document.createElement("td");
      tdEstado.textContent = producto.activo === 1 ? "Activo" : "Inactivo";

      const tdAcciones = document.createElement("td");
      tdAcciones.className = "celda-acciones-admin";

      const btnEditar = document.createElement("button");
      btnEditar.type = "button";
      btnEditar.className = "boton-mini";
      btnEditar.textContent = "Editar";
      btnEditar.addEventListener("click", () => cargarProductoEnFormulario(producto));

      tdAcciones.appendChild(btnEditar);

      if (producto.activo === 1) {
        const btnEliminar = document.createElement("button");
        btnEliminar.type = "button";
        btnEliminar.className = "boton-mini boton-peligro";
        btnEliminar.textContent = "Delete";
        btnEliminar.addEventListener("click", () => confirmarBajaLogica(producto.id, producto.nombre));
        tdAcciones.appendChild(btnEliminar);
      } else {
        const btnReactivar = document.createElement("button");
        btnReactivar.type = "button";
        btnReactivar.className = "boton-mini";
        btnReactivar.textContent = "Reactivar (PATCH)";
        btnReactivar.addEventListener("click", () => reactivarProducto(producto.id));
        tdAcciones.appendChild(btnReactivar);
      }

      tr.appendChild(tdId);
      tr.appendChild(tdNombre);
      tr.appendChild(tdPrecio);
      tr.appendChild(tdStock);
      tr.appendChild(tdEstado);
      tr.appendChild(tdAcciones);
      tbody.appendChild(tr);
    });
  }

  function obtenerMetodoEdicionSeleccionado() {
    const radio = document.querySelector('input[name="metodo_edicion"]:checked');
    return radio ? radio.value : "PUT";
  }

  function actualizarControlesMetodoEdicion() {
    const id = document.getElementById("producto-id").value;
    const bloqueMetodo = document.getElementById("bloque-metodo-edicion");
    const checksPatch = document.querySelectorAll(".check-campo-patch");
    const botonGuardar = document.getElementById("boton-guardar-producto");

    if (!id) {
      bloqueMetodo.classList.add("oculto");
      checksPatch.forEach((chk) => chk.classList.add("oculto"));
      botonGuardar.textContent = "Crear Producto (POST)";
      return;
    }

    bloqueMetodo.classList.remove("oculto");
    const metodo = obtenerMetodoEdicionSeleccionado();
    const esPatch = metodo === "PATCH";

    checksPatch.forEach((chk) => {
      if (esPatch) {
        chk.classList.remove("oculto");
      } else {
        chk.classList.add("oculto");
      }
    });

    botonGuardar.textContent = esPatch ? "Aplicar Update Parcial (PATCH)" : "Reemplazar Producto (PUT)";
  }

  function cargarProductoEnFormulario(producto) {
    document.getElementById("producto-id").value = String(producto.id);
    document.getElementById("titulo-formulario-producto").textContent = `Editando Producto ID #${producto.id}`;
    document.getElementById("producto-nombre").value = producto.nombre;
    document.getElementById("producto-descripcion").value = producto.descripcion;
    document.getElementById("producto-precio").value = (producto.precio_centavos / 100).toFixed(2);
    document.getElementById("producto-stock").value = String(producto.stock);
    document.getElementById("producto-imagen").value = producto.imagen;

    document.getElementById("boton-cancelar-edicion").classList.remove("oculto");
    actualizarControlesMetodoEdicion();
  }

  function limpiarFormularioProducto() {
    document.getElementById("formulario-producto").reset();
    document.getElementById("producto-id").value = "";
    document.getElementById("producto-imagen").value = "/imagenes/audifonos.jpg";
    document.getElementById("titulo-formulario-producto").textContent = "Crear Nuevo Producto (POST)";
    document.getElementById("boton-cancelar-edicion").classList.add("oculto");
    document.querySelectorAll(".check-campo-patch").forEach((chk) => {
      chk.checked = true;
    });
    actualizarControlesMetodoEdicion();
  }

  async function guardarProducto(evento) {
    evento.preventDefault();
    if (!estaAutenticadoAdmin()) return;

    const id = document.getElementById("producto-id").value.trim();
    const valoresCompletos = {
      nombre: document.getElementById("producto-nombre").value.trim(),
      descripcion: document.getElementById("producto-descripcion").value.trim(),
      precio_centavos: Math.round(Number.parseFloat(document.getElementById("producto-precio").value) * 100),
      stock: Number.parseInt(document.getElementById("producto-stock").value, 10),
      imagen: document.getElementById("producto-imagen").value.trim()
    };

    let url = "/api/productos";
    let metodo = "POST";
    let cargaUtil = valoresCompletos;

    if (id) {
      url = `/api/productos/${encodeURIComponent(id)}`;
      metodo = obtenerMetodoEdicionSeleccionado();

      if (metodo === "PATCH") {
        cargaUtil = {};
        document.querySelectorAll(".check-campo-patch").forEach((chk) => {
          if (chk.checked) {
            const campo = chk.dataset.campo;
            cargaUtil[campo] = valoresCompletos[campo];
          }
        });
      }
    }

    try {
      const respuesta = await fetch(url, {
        method: metodo,
        headers: obtenerCabecerasAdmin(true),
        body: JSON.stringify(cargaUtil)
      });

      const datos = await respuesta.json();
      if (!respuesta.ok) {
        window.Tienda.mostrarNotificacion(datos.error || `Error al ejecutar ${metodo}.`, "error");
        return;
      }

      window.Tienda.mostrarNotificacion(`Operación ${metodo} aplicada correctamente.`, "exito");
      limpiarFormularioProducto();
      await Promise.all([cargarListadoAdmin(), window.Tienda.cargarCatalogo()]);
    } catch {
      window.Tienda.mostrarNotificacion("Error de red al guardar el producto.", "error");
    }
  }

  async function confirmarBajaLogica(id, nombre) {
    if (!window.confirm(`¿Dar de baja el producto "${nombre}" (ID #${id}) mediante DELETE?`)) {
      return;
    }

    try {
      const respuesta = await fetch(`/api/productos/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: obtenerCabecerasAdmin(false)
      });

      if (!respuesta.ok) {
        let mensajeError = "No se pudo eliminar el producto.";
        try {
          const datos = await respuesta.json();
          if (datos && datos.error) mensajeError = datos.error;
        } catch {
          // Respuesta sin cuerpo JSON
        }
        window.Tienda.mostrarNotificacion(mensajeError, "error");
        return;
      }

      window.Tienda.mostrarNotificacion(`Producto ID #${id} dado de baja (DELETE).`, "exito");
      await Promise.all([cargarListadoAdmin(), window.Tienda.cargarCatalogo()]);
    } catch {
      window.Tienda.mostrarNotificacion("Error de conexión al eliminar producto.", "error");
    }
  }

  async function reactivarProducto(id) {
    try {
      const respuesta = await fetch(`/api/productos/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: obtenerCabecerasAdmin(true),
        body: JSON.stringify({ activo: 1 })
      });

      const datos = await respuesta.json();
      if (!respuesta.ok) {
        window.Tienda.mostrarNotificacion(datos.error || "No se pudo reactivar el producto.", "error");
        return;
      }

      window.Tienda.mostrarNotificacion(`Producto ID #${id} reactivado con PATCH.`, "exito");
      await Promise.all([cargarListadoAdmin(), window.Tienda.cargarCatalogo()]);
    } catch {
      window.Tienda.mostrarNotificacion("Error de conexión al reactivar producto.", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const dialogoLogin = document.getElementById("dialogo-clave-admin");

    const abrirModalLogin = () => {
      if (dialogoLogin && typeof dialogoLogin.showModal === "function") {
        dialogoLogin.showModal();
      }
    };

    document.getElementById("boton-abrir-login-admin")?.addEventListener("click", abrirModalLogin);
    document.getElementById("boton-desbloquear-centro")?.addEventListener("click", abrirModalLogin);
    document.getElementById("boton-cerrar-login-admin")?.addEventListener("click", () => dialogoLogin?.close());

    document.getElementById("formulario-clave-admin")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const usuario = document.getElementById("input-usuario-admin").value.trim();
      const clave = document.getElementById("input-clave-admin").value;

      try {
        const respuesta = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ usuario, clave })
        });

        const datos = await respuesta.json();
        if (!respuesta.ok) {
          window.Tienda.mostrarNotificacion(datos.error || "Credenciales inválidas.", "error");
          return;
        }

        usuarioAdminMemoria = usuario;
        claveAdminMemoria = clave;
        document.getElementById("input-clave-admin").value = "";
        dialogoLogin?.close();

        actualizarEstadoInterfazAdmin();
        window.Tienda.mostrarNotificacion(`Bienvenido, ${usuarioAdminMemoria}.`, "exito");
        await Promise.all([cargarListadoAdmin(), cargarAdministradores()]);
      } catch {
        window.Tienda.mostrarNotificacion("Error de red al validar acceso.", "error");
      }
    });

    document.getElementById("boton-cerrar-sesion-admin")?.addEventListener("click", () => {
      usuarioAdminMemoria = "";
      claveAdminMemoria = "";
      productosAdminMemoria = [];
      limpiarFormularioProducto();
      actualizarEstadoInterfazAdmin();
      window.Tienda.mostrarNotificacion("Sesión administrativa cerrada.", "advertencia");
    });

    document.getElementById("formulario-nuevo-admin")?.addEventListener("submit", registrarNuevoAdministrador);
    document.getElementById("formulario-producto")?.addEventListener("submit", guardarProducto);
    document.getElementById("boton-cancelar-edicion")?.addEventListener("click", limpiarFormularioProducto);
    document.getElementById("boton-refrescar-admin")?.addEventListener("click", cargarListadoAdmin);

    document.querySelectorAll('input[name="metodo_edicion"]').forEach((radio) => {
      radio.addEventListener("change", actualizarControlesMetodoEdicion);
    });

    actualizarEstadoInterfazAdmin();
  });

  window.Tienda.cargarListadoAdmin = cargarListadoAdmin;
  window.Tienda.estaAutenticadoAdmin = estaAutenticadoAdmin;
})();