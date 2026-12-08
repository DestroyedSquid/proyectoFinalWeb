# proyectoFinalWeb: CV Digital y Tienda Tecnológica Full-Stack

Aplicación web integral compuesta por un **Currículum Vitae Digital** interactivo y una **Tienda en Línea** con catálogo dinámico, carrito de compras persistente, pasarela de pagos con **Openpay Sandbox**, mapa interactivo con **Leaflet / OpenStreetMap**, notificaciones y tickets electrónicos vía **Telegram Bot API**, y panel administrativo con operaciones **CRUD** completas.

Desarrollada con **Node.js v22+ nativo** (sin Express ni dependencias externas de `npm`), base de datos relacional **SQLite** (`node:sqlite`) y **Vanilla JavaScript / HTML5 / CSS3**.

---

## Características Principales

- **Arquitectura sin frameworks:** Servidor HTTP (`node:http`), base de datos (`node:sqlite`) y criptografía (`node:crypto` con `scryptSync` y `timingSafeEqual`) implementados exclusivamente con la librería estándar de Node.js.
- **Integridad financiera y transaccional:**
  - Almacenamiento de precios y totales en centavos enteros (`precio_centavos`, `total_centavos`) para evitar errores de punto flotante.
  - Reserva atómica de inventario en SQLite previa al cobro y liberación automática de reservas abandonadas o pagos declinados.
  - Protección contra cobros duplicados mediante llaves de idempotencia (`identificador_operacion` UUID v4).
- **Tokenización segura en cliente:** Los datos sensibles de tarjeta se tokenizan directamente contra **Openpay Sandbox** mediante `OpenPay.js` y `OpenPay.deviceData` sin transitar por el servidor propio.
- **API REST completa y panel administrativo:** Soporte para `GET`, `POST`, `PUT` (reemplazo completo), `PATCH` (actualización parcial por campos seleccionados) y `DELETE` (baja lógica para preservar integridad referencial con pedidos históricos).
- **Integración con Telegram Bot API:** Envío de fichas de productos, mensajes de contacto y tickets electrónicos de compra desde el backend sin exponer el token del bot al navegador.

---

## Estructura del Proyecto

```text
proyectoFinal/
├── .env.example                # Plantilla de variables de entorno
├── .gitignore                  # Exclusión de credenciales y base de datos local
├── src/
│   ├── servidor.js             # Punto de entrada HTTP y enrutador principal
│   ├── bd.js                   # Esquema SQLite, índices, semillas y admin inicial
│   ├── datos/                  # Carpeta generada automáticamente para tienda.db
│   ├── rutas/
│   │   ├── administradores.js  # Login y gestión de administradores
│   │   ├── configuracion.js    # Parámetros públicos (Openpay ID y ubicación)
│   │   ├── pagos.js            # Procesamiento de cobros y limpieza de reservas
│   │   ├── productos.js        # API REST CRUD de catálogo
│   │   └── telegram.js         # Envío de fichas, contacto y tickets
│   ├── servicios/
│   │   ├── pagos.js            # Lógica transaccional y comunicación con Openpay
│   │   ├── productos.js        # Consultas SQLite parametrizadas
│   │   └── telegram.js         # Construcción de mensajes y llamadas a Telegram API
│   └── utilidades/
│       ├── archivos.js         # Servidor de estáticos con protección Path Traversal
│       ├── autenticacion.js    # Hash scrypt y validación de cabeceras admin
│       ├── red.js              # Resolución segura de IP cliente
│       ├── respuestas.js       # Respuestas JSON estandarizadas
│       └── validaciones.js     # Sanitización de cuerpos JSON y esquemas
└── publico/
    ├── cv.html                 # Página principal (Currículum Vitae)
    ├── tienda.html             # Interfaz de tienda, carrito, pago, mapa y admin
    ├── css/
    │   └── estilos.css         # Estilos responsivos en CSS3 puro
    ├── js/
    │   ├── aplicacion.js       # Navegación SPA, formato de moneda y alertas
    │   ├── catalogo.js         # Renderizado de catálogo, búsqueda y modal por ID
    │   ├── carrito.js          # Gestión de carrito y sincronización de stock
    │   ├── pagos.js            # Tokenización Openpay y comprobante de compra
    │   ├── administracion.js   # Panel CRUD y gestión de usuarios admin
    │   ├── mapa.js             # Mapa interactivo Leaflet + OpenStreetMap
    │   └── telegram.js         # Acciones de envío a Telegram desde cliente
    ├── imagenes/               # Fotografías de productos y ubicación
    ├── img/                    # Fotografía de perfil del CV
    └── audio/                  # Audio de presentación multimedia
```

---

## Requisitos Previos

- **Node.js v22.5.0 o superior** (requerido para `node:sqlite` y el soporte nativo de `--env-file`).
- Cuenta gratuita en [Openpay Sandbox](https://sandbox-dashboard.openpay.mx/) (ID de comercio, llave pública y llave privada).
- Bot de Telegram creado con `@BotFather` (Token del bot y Chat ID de destino).

---

## Instalación y Ejecución

1. **Clonar el repositorio:**
   ```bash
   git clone <URL_DEL_REPOSITORIO>
   cd proyectoFinal
   ```

2. **Configurar las variables de entorno:**
   Copia `.env.example` a `.env` y completa tus credenciales:
   ```bash
   cp .env.example .env
   ```

   Variables disponibles en `.env`:
   ```env
   PORT=3000
   HOST=127.0.0.1

   # Administrador inicial (se crea automáticamente si la tabla está vacía)
   ADMIN_USUARIO_INICIAL=admin
   CLAVE_ADMINISTRACION=Admin1234!

   # Openpay Sandbox
   OPENPAY_ID=tu_merchant_id
   OPENPAY_LLAVE_PUBLICA=tu_llave_publica
   OPENPAY_LLAVE_PRIVADA=tu_llave_privada
   OPENPAY_SANDBOX=true
   OPENPAY_URL_BASE=[https://sandbox-api.openpay.mx/v1/](https://sandbox-api.openpay.mx/v1/)

   # Telegram Bot API
   TELEGRAM_BOT_TOKEN=tu_token_de_bot
   TELEGRAM_CHAT_ID=tu_chat_id

   # Ubicación de referencia en el mapa (opcional)
   TIENDA_NOMBRE=Tiendas 3B (Agrícola Metropolitana)
   TIENDA_DIRECCION=3B, Jacobo de Lieja, Agrícola Metropolitana, Tláhuac, 13280 Ciudad de México, CDMX
   TIENDA_LATITUD=19.290895225415923
   TIENDA_LONGITUD=-99.0538204795106
   ```

3. **Iniciar el servidor:**
   ```bash
   node --env-file=.env src/servidor.js
   ```
   Al arrancar por primera vez, el sistema creará automáticamente `src/datos/tienda.db` con las 5 tablas relacionales, 20 productos precargados y el usuario administrador inicial.

4. **Acceder en el navegador:**
   - **CV Digital:** `http://127.0.0.1:3000/`
   - **Tienda en Línea:** `http://127.0.0.1:3000/tienda`
   - **Panel de Administración:** `http://127.0.0.1:3000/tienda?vista=admin`

---

## Endpoints de la API REST

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/configuracion` | Público | Entrega credenciales públicas de Openpay y datos del mapa. |
| `GET` | `/api/productos` | Público | Lista los productos activos (`?admin=1` incluye inactivos con auth). |
| `GET` | `/api/productos/:id` | Público | Obtiene el detalle de un producto específico por su ID. |
| `POST` | `/api/productos` | Admin | Crea un nuevo producto en SQLite. |
| `PUT` | `/api/productos/:id` | Admin | Reemplaza todos los campos de un producto existente. |
| `PATCH` | `/api/productos/:id` | Admin | Actualiza parcialmente los campos seleccionados de un producto. |
| `DELETE` | `/api/productos/:id` | Admin | Realiza baja lógica (`activo = 0`) del producto. |
| `POST` | `/api/admin/login` | Público | Valida credenciales de administrador contra SQLite. |
| `GET` / `POST` | `/api/administradores` | Admin | Consulta o registra nuevos usuarios administradores. |
| `POST` | `/api/pagos/procesar` | Público | Reserva stock, ejecuta el cargo en Openpay y registra el pedido. |
| `POST` | `/api/pagos/limpiar-abandonadas` | Admin | Libera inventario de reservas expiradas sin cobro iniciado. |
| `POST` | `/api/telegram/enviar` | Público | Envía ficha de producto, mensaje de contacto o ticket a Telegram. |

---

## Guía Rápida de Pruebas

- **Pagos en Openpay Sandbox:** En la vista de pago se incluyen botones de autocompletado para probar los flujos oficiales de sandbox:
  - **Tarjeta Aprobada:** `4111111111111111` (descuenta stock, genera comprobante con autorización y envía ticket a Telegram).
  - **Tarjeta Declinada:** `4012001037141112` (rechaza el cobro, revierte la reserva de stock y registra el evento).
- **Gestión CRUD:** Inicia sesión en `/tienda?vista=admin` con el usuario y contraseña definidos en `.env` para crear productos, editarlos alternando entre `PUT` y `PATCH`, o darlos de baja con `DELETE`.

---

## Autor

**José Emiliano Rosales Guzmán** — Estudiante de Ingeniería de Software, Universidad Autónoma de la Ciudad de México (UACM).
