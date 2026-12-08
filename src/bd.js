"use strict";

const { mkdirSync } = require("node:fs");
const { dirname, resolve } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes, scryptSync } = require("node:crypto");

const RUTA_BD = resolve(__dirname, "datos", "tienda.db");
let instanciaBD = null;

function obtenerBD() {
  if (!instanciaBD) {
    mkdirSync(dirname(RUTA_BD), { recursive: true });
    instanciaBD = new DatabaseSync(RUTA_BD);
    instanciaBD.exec("PRAGMA journal_mode = WAL;");
    instanciaBD.exec("PRAGMA foreign_keys = ON;");
    instanciaBD.exec("PRAGMA busy_timeout = 5000;");
    inicializarEsquema(instanciaBD);
  }
  return instanciaBD;
}

function inicializarEsquema(bd) {
  bd.exec(`
    CREATE TABLE IF NOT EXISTS administradores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario TEXT NOT NULL UNIQUE CHECK(length(trim(usuario)) >= 3),
      clave_hash TEXT NOT NULL,
      sal TEXT NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL CHECK(length(trim(nombre)) >= 2),
      descripcion TEXT NOT NULL CHECK(length(trim(descripcion)) >= 5),
      precio_centavos INTEGER NOT NULL CHECK(precio_centavos > 0),
      imagen TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0, 1)),
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pedidos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identificador_operacion TEXT NOT NULL UNIQUE,
      estado TEXT NOT NULL CHECK(estado IN ('pendiente', 'reservado', 'pagado', 'rechazado', 'expirado', 'requiere_revision')),
      cliente_nombre TEXT NOT NULL,
      cliente_correo TEXT NOT NULL,
      total_centavos INTEGER NOT NULL CHECK(total_centavos > 0),
      expira_reserva_en TEXT NOT NULL,
      cobro_iniciado_en TEXT,
      id_transaccion_openpay TEXT,
      codigo_autorizacion TEXT,
      mensaje_resultado TEXT,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS elementos_pedido (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_pedido INTEGER NOT NULL,
      id_producto INTEGER NOT NULL,
      nombre_producto TEXT NOT NULL,
      cantidad INTEGER NOT NULL CHECK(cantidad > 0),
      precio_unitario_centavos INTEGER NOT NULL CHECK(precio_unitario_centavos > 0),
      subtotal_centavos INTEGER NOT NULL CHECK(subtotal_centavos > 0),
      FOREIGN KEY (id_pedido) REFERENCES pedidos(id) ON DELETE RESTRICT,
      FOREIGN KEY (id_producto) REFERENCES productos(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS registros_transacciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identificador_operacion TEXT NOT NULL,
      paso TEXT NOT NULL,
      datos_detalle TEXT NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_productos_activo ON productos(activo);
    CREATE INDEX IF NOT EXISTS idx_pedidos_estado_expira ON pedidos(estado, expira_reserva_en);
    CREATE INDEX IF NOT EXISTS idx_elementos_pedido_id ON elementos_pedido(id_pedido);
  `);

  const conteoProductos = bd.prepare("SELECT COUNT(*) AS total FROM productos").get();
  if (conteoProductos.total === 0) {
    const insertarProducto = bd.prepare(`
      INSERT INTO productos (nombre, descripcion, precio_centavos, imagen, stock, activo)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    const productosSemilla = [
      [
        "Audífonos Inalámbricos Studio Pro",
        "Cancelación activa de ruido, Bluetooth 5.3 y batería de hasta 36 horas de reproducción continua.",
        149900,
        "/imagenes/audifonos.jpg",
        15
      ],
      [
        "Teclado Mecánico Compacto 75%",
        "Switches táctiles silenciosos, retroiluminación ajustable y chasis de aluminio anodizado.",
        119900,
        "/imagenes/teclado.jpg",
        10
      ],
      [
        "Monitor IPS 24 Pulgadas Full HD",
        "Panel IPS de 100 Hz con bordes ultradelgados, filtro de luz azul y entrada HDMI/DisplayPort.",
        289900,
        "/imagenes/monitor.jpeg",
        8
      ],
      [
        "Mouse Ergonómico Inalámbrico",
        "Sensor óptico de alta precisión hasta 4000 DPI, 6 botones programables y carga rápida USB-C.",
        54900,
        "/imagenes/mouse.jpg",
        25
      ],
      [
        "Soporte Ajustable para Laptop y Monitor",
        "Estructura metálica ventilada con ajuste de altura ergonómico y almohadillas antideslizantes.",
        69900,
        "/imagenes/soporte.jpg",
        18
      ],
      [
        "Altavoz Bluetooth Portátil Estéreo",
        "Sonido envolvente de 360 grados, resistencia a salpicaduras IPX6 y autonomía de 18 horas.",
        89900,
        "/imagenes/altavoz.jpg",
        14
      ],
      [
        "Interfaz de Audio USB Profesional",
        "Preamplificador de bajo ruido, grabación en alta resolución de 24 bits y monitoreo directo.",
        179900,
        "/imagenes/audio.jpg",
        7
      ],
      [
        "Base Enfriadora para Laptop Gaming",
        "Doble ventilador silencioso con control de velocidad, inclinación ajustable y puertos USB extra.",
        49900,
        "/imagenes/base.jpg",
        20
      ],
      [
        "Cámara Web Full HD 1080p con Micrófono",
        "Enfoque automático rápido, corrección de baja iluminación y cubierta de privacidad integrada.",
        74900,
        "/imagenes/camara.jpg",
        16
      ],
      [
        "Cargador Rápido GaN 65W Multipuerto",
        "Carga simultánea para laptop, tablet y smartphone con puertos USB-C Power Delivery y USB-A.",
        64900,
        "/imagenes/cargador.jpg",
        22
      ],
      [
        "Tableta Digitalizadora para Diseño",
        "Área activa de 10x6 pulgadas, lápiz sin batería con 8192 niveles de presión y teclas programables.",
        134900,
        "/imagenes/dibujo.jpg",
        9
      ],
      [
        "Disco Duro Externo Portátil 1 TB USB 3.2",
        "Almacenamiento compacto de alta velocidad compatible con PC, Mac y consolas de videojuegos.",
        109900,
        "/imagenes/disco.jpg",
        19
      ],
      [
        "Consola Nintendo Switch Edición Gris",
        "Consola híbrida portátil y de sobremesa con controles Joy-Con desmontables y base para TV.",
        549900,
        "/imagenes/NSgris.jpg",
        5
      ],
      [
        "Mini Proyector Portátil Full HD",
        "Proyección de hasta 120 pulgadas, entrada HDMI/USB y altavoz integrado para cine en casa.",
        199900,
        "/imagenes/proyector.jpg",
        6
      ],
      [
        "Consola PlayStation 4 Slim 1 TB",
        "Consola de entretenimiento con almacenamiento de 1 TB, soporte HDR y control inalámbrico DualShock 4.",
        499900,
        "/imagenes/ps4.jpg",
        4
      ],
      [
        "Router Wi-Fi 6 Doble Banda Gigabit",
        "Cobertura ampliada con 4 antenas de alta ganancia, baja latencia y control parental integrado.",
        129900,
        "/imagenes/router.jpg",
        11
      ],
      [
        "Smartwatch Deportivo Pantalla AMOLED",
        "Monitoreo de ritmo cardíaco, oxígeno en sangre, notificaciones inteligentes y batería de 10 días.",
        139900,
        "/imagenes/smartwatch.jpg",
        13
      ],
      [
        "Hub Multipuerto USB-C y Memoria Flash",
        "Expansión de conectividad de alta velocidad para transferencia de archivos y periféricos.",
        45900,
        "/imagenes/usb.jpg",
        30
      ],
      [
        "Visor de Realidad Virtual 3D",
        "Lentes ópticos ajustables de campo amplio con correa ergonómica para experiencias inmersivas.",
        94900,
        "/imagenes/vr.jpg",
        8
      ],
      [
        "Consola Xbox Series S Digital",
        "Arquitectura de nueva generación con SSD NVMe ultrarrápido de 512 GB y juegos hasta 120 FPS.",
        579900,
        "/imagenes/xbox.jpg",
        5
      ]
    ];

    for (const prod of productosSemilla) {
      insertarProducto.run(...prod);
    }
  }

  const conteoAdmins = bd.prepare("SELECT COUNT(*) AS total FROM administradores").get();
  if (conteoAdmins.total === 0) {
    const usuarioInicial = (process.env.ADMIN_USUARIO_INICIAL || "admin").trim();
    const claveInicial = (process.env.CLAVE_ADMINISTRACION || "Admin1234!").trim();
    const sal = randomBytes(16).toString("hex");
    const hash = scryptSync(claveInicial, sal, 64).toString("hex");

    bd.prepare(
      "INSERT INTO administradores (usuario, clave_hash, sal) VALUES (?, ?, ?)"
    ).run(usuarioInicial, hash, sal);
  }
}

module.exports = {
  obtenerBD
};