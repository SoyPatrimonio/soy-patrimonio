-- 003 · Tabla `comentarios_sitio`
-- Comentarios públicos del home (solo estudiantes con sesión pueden publicar).
-- Antes se creaba dentro de `asegurarTablaComentariosSitio()` en server.js.

CREATE TABLE IF NOT EXISTS comentarios_sitio (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT,
    nombre VARCHAR(150),
    mensaje TEXT NOT NULL,
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_creado_en (creado_en),
    INDEX idx_usuario (usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
