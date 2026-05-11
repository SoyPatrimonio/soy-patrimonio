-- 001 · Tabla `configuracion`
-- Almacena pares clave/valor (ej: 'teacher_code'). El backend la creaba en
-- runtime; ahora vive aquí para que sea explícita y versionada.

CREATE TABLE IF NOT EXISTS configuracion (
    clave VARCHAR(64) NOT NULL PRIMARY KEY,
    valor TEXT NOT NULL,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
