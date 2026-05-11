-- 002 · Tabla `producciones_cientificas`
-- Publicaciones del profesor (eventos, congresos, foros con imagen). Antes
-- se creaba dentro de `asegurarTablaProduccion()` en server.js.

CREATE TABLE IF NOT EXISTS producciones_cientificas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(200) NOT NULL,
    descripcion TEXT,
    imagen_url VARCHAR(500),
    creado_por INT,
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_creado_por (creado_por),
    INDEX idx_creado_en (creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
