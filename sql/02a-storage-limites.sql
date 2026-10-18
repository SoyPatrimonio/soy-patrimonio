-- ═══════════════════════════════════════════════════════════════
-- Soy Patrimonio · Storage, parte A: límites de tamaño y tipo
-- ═══════════════════════════════════════════════════════════════
--
-- QUÉ ARREGLA
-- -----------
-- El bucket `avatares` estaba sin ningún límite: aceptaba archivos de
-- cualquier tamaño y de cualquier tipo. Eso permite dos cosas malas:
--
--   1. Llenar la cuota gratuita de Supabase subiendo archivos enormes,
--      hasta que la plataforma deje de funcionar.
--   2. Subir un .svg o un .html. Un SVG es un documento que puede llevar
--      <script> dentro, y al abrir su dirección el navegador lo ejecuta:
--      sería una puerta para robar sesiones.
--
-- SE PUEDE EJECUTAR AHORA MISMO SIN RIESGO
-- ----------------------------------------
-- Solo pone topes; no toca quién puede subir. La aplicación ya limita los
-- avatares a 5 MB y solo imágenes, así que nada de lo que funciona hoy deja
-- de funcionar. Esto es la misma regla, pero puesta en la base de datos:
-- así se cumple aunque alguien llegue a Storage por otro camino.
--
-- CÓMO EJECUTARLO
-- ---------------
--   Supabase Dashboard → SQL Editor → New query → pegar → Run
--
-- La parte que sí cambia los permisos está en 02b-storage-escritura.sql,
-- y esa hay que dejarla para después (lee la cabecera de ese archivo).
-- ═══════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────
-- 1. Crear los buckets si faltan
-- ───────────────────────────────────────────────────────────────
-- `public = true` afecta solo a la LECTURA: permite que las imágenes se
-- vean en la web sin iniciar sesión. Quién puede ESCRIBIR lo deciden las
-- policies, que no se tocan aquí.

INSERT INTO storage.buckets (id, name, public)
VALUES ('trabajos', 'trabajos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatares', 'avatares', true)
ON CONFLICT (id) DO UPDATE SET public = true;


-- ───────────────────────────────────────────────────────────────
-- 2. Topes de tamaño y tipos permitidos
-- ───────────────────────────────────────────────────────────────

-- Trabajos: 25 MB, los mismos tipos que admite el formulario.
UPDATE storage.buckets
SET file_size_limit = 26214400,
    allowed_mime_types = ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/zip',
        'video/mp4', 'video/webm',
        'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'
    ]
WHERE id = 'trabajos';

-- Avatares: 5 MB y SOLO imágenes de mapa de bits.
-- Fíjate en que image/svg+xml NO está en la lista, y es a propósito.
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
WHERE id = 'avatares';


-- ───────────────────────────────────────────────────────────────
-- 3. Cómo quedó
-- ───────────────────────────────────────────────────────────────

SELECT
    id                                        AS bucket,
    public                                    AS lectura_publica,
    pg_size_pretty(file_size_limit::bigint)   AS tamano_maximo,
    array_length(allowed_mime_types, 1)       AS tipos_permitidos
FROM storage.buckets
WHERE id IN ('trabajos', 'avatares');
