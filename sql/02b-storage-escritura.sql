-- ═══════════════════════════════════════════════════════════════
-- Soy Patrimonio · Storage, parte B: quién puede subir archivos
-- ═══════════════════════════════════════════════════════════════
--
-- ⚠ NO EJECUTES ESTE ARCHIVO TODAVÍA. LEE PRIMERO ESTO.
--
-- QUÉ ARREGLA
-- -----------
-- Ahora mismo hay dos reglas que dejan subir archivos a cualquiera que
-- tenga la clave pública de Supabase (que es pública por diseño: va dentro
-- de cualquier aplicación y se puede leer):
--
--     avatares_subida       → INSERT permitido a `public`
--     trabajos_insert_anon  → INSERT permitido a `anon` y `authenticated`
--
-- Es decir, no hace falta ser estudiante ni haber iniciado sesión para
-- meter archivos en tus buckets. Este archivo lo cierra: a partir de aquí
-- solo el servidor (rol `service_role`) puede subir, reemplazar o borrar.
-- Leer sigue siendo público, que es lo que hace falta para que las fotos
-- se vean en la web.
--
-- QUÉ HAY QUE HACER ANTES — IMPORTANTE
-- ------------------------------------
-- Hoy el servidor sube los archivos usando la clave `anon`. Si ejecutas
-- esto sin más, el servidor se queda sin permiso y LAS SUBIDAS DE TRABAJOS
-- Y AVATARES DEJARÁN DE FUNCIONAR con un error de "permiso denegado".
--
-- Por eso, en este orden:
--
--   1. Supabase → Project Settings → API → copia la clave `service_role`
--      (está oculta, hay que pulsar para verla).
--   2. Render → tu servicio → Environment → añade:
--         SUPABASE_SERVICE_ROLE_KEY = (esa clave)
--      Guarda y espera a que Render reinicie el servicio.
--   3. Comprueba que la web sigue subiendo un archivo de prueba.
--   4. ENTONCES ejecuta este archivo.
--   5. Vuelve a probar una subida.
--
-- Si algo sale mal, al final de este archivo está el SQL para deshacerlo.
--
-- Sobre la clave `service_role`: salta todas las protecciones de la base de
-- datos. Vive solo en las variables de entorno de Render y no debe aparecer
-- nunca en un archivo del proyecto, en un correo ni en un chat.
-- ═══════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────
-- 1. Quitar las reglas actuales
-- ───────────────────────────────────────────────────────────────
-- Se nombran una a una, incluidas las que creó el asistente del panel de
-- Supabase (las que llevan un sufijo aleatorio tipo "tk3snb_0").

DROP POLICY IF EXISTS "avatares_subida tk3snb_0"           ON storage.objects;
DROP POLICY IF EXISTS "avatares_lectura_publica tk3snb_0"  ON storage.objects;
DROP POLICY IF EXISTS "trabajos_insert_anon"               ON storage.objects;
DROP POLICY IF EXISTS "trabajos_select_public"             ON storage.objects;

-- Y las que pudiera haber creado una ejecución anterior de este archivo.
DROP POLICY IF EXISTS "trabajos_lectura_publica"           ON storage.objects;
DROP POLICY IF EXISTS "trabajos_escritura_servidor"        ON storage.objects;
DROP POLICY IF EXISTS "avatares_lectura_publica"           ON storage.objects;
DROP POLICY IF EXISTS "avatares_escritura_servidor"        ON storage.objects;

-- Las permisivas típicas del asistente del panel.
DROP POLICY IF EXISTS "Public Access"                      ON storage.objects;
DROP POLICY IF EXISTS "Enable insert for all users"        ON storage.objects;


-- ───────────────────────────────────────────────────────────────
-- 2. Lectura: cualquiera puede VER los archivos
-- ───────────────────────────────────────────────────────────────
-- Necesario para que las imágenes de los trabajos y los avatares se
-- muestren en la web sin iniciar sesión.

CREATE POLICY "trabajos_lectura_publica"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'trabajos');

CREATE POLICY "avatares_lectura_publica"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'avatares');


-- ───────────────────────────────────────────────────────────────
-- 3. Escritura: solo el servidor
-- ───────────────────────────────────────────────────────────────
-- FOR ALL cubre INSERT, UPDATE y DELETE de una vez.
-- El control de quién puede subir qué sigue estando en Express (token JWT
-- + rol de estudiante); esto solo garantiza que nadie se lo salte yendo
-- directamente a Supabase.

CREATE POLICY "trabajos_escritura_servidor"
    ON storage.objects FOR ALL
    TO service_role
    USING      (bucket_id = 'trabajos')
    WITH CHECK (bucket_id = 'trabajos');

CREATE POLICY "avatares_escritura_servidor"
    ON storage.objects FOR ALL
    TO service_role
    USING      (bucket_id = 'avatares')
    WITH CHECK (bucket_id = 'avatares');


-- ───────────────────────────────────────────────────────────────
-- 4. Cómo quedó
-- ───────────────────────────────────────────────────────────────

SELECT policyname AS policy, cmd AS operacion, roles::text AS roles
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY policyname;


-- ═══════════════════════════════════════════════════════════════
-- PARA DESHACERLO
-- ═══════════════════════════════════════════════════════════════
-- Si tras ejecutar esto las subidas fallan y necesitas volver atrás
-- mientras resuelves lo de la clave, ejecuta estas cuatro líneas. Vuelven
-- a dejar subir con la clave pública (menos seguro, pero funcionando):
--
--   CREATE POLICY "trabajos_insert_anon" ON storage.objects FOR INSERT
--       TO anon, authenticated WITH CHECK (bucket_id = 'trabajos');
--
--   CREATE POLICY "avatares_subida" ON storage.objects FOR INSERT
--       TO public WITH CHECK (bucket_id = 'avatares');
-- ═══════════════════════════════════════════════════════════════
