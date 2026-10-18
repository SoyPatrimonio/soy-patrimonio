-- ═══════════════════════════════════════════════════════════════
-- Soy Patrimonio · Comprobación de seguridad de la base de datos
-- ═══════════════════════════════════════════════════════════════
--
-- Ejecuta este archivo en Supabase → SQL Editor DESPUÉS de haber corrido
-- 01-activar-rls.sql y 02-storage-policies.sql.
--
-- Cómo leer los resultados: cada bloque devuelve una tabla. Si en la columna
-- `veredicto` aparece algo que empieza por "⚠", eso hay que arreglarlo.
-- Si todo sale "ok", la base de datos está cerrada.
-- ═══════════════════════════════════════════════════════════════


-- ── 1. ¿Hay alguna tabla sin RLS? ───────────────────────────────
SELECT
    '1. Tablas sin RLS' AS comprobacion,
    t.tablename         AS tabla,
    CASE WHEN c.relrowsecurity
         THEN 'ok'
         ELSE '⚠ EXPUESTA: cualquiera con la clave anon puede leerla'
    END AS veredicto
FROM pg_tables t
JOIN pg_class c      ON c.relname = t.tablename
JOIN pg_namespace ns ON ns.oid = c.relnamespace AND ns.nspname = t.schemaname
WHERE t.schemaname = 'public'
ORDER BY c.relrowsecurity, t.tablename;


-- ── 2. ¿Queda alguna policy abierta a anon? ─────────────────────
SELECT
    '2. Policies permisivas' AS comprobacion,
    tablename                AS tabla,
    policyname               AS policy,
    cmd                      AS operacion,
    '⚠ Abre la tabla a usuarios sin sesión' AS veredicto
FROM pg_policies
WHERE schemaname = 'public'
  AND roles::text[] && ARRAY['anon', 'public'];


-- ── 3. ¿anon conserva permisos de tabla? ────────────────────────
SELECT
    '3. Permisos de anon' AS comprobacion,
    table_name            AS tabla,
    privilege_type        AS permiso,
    '⚠ Revócalo con el paso 2 de 01-activar-rls.sql' AS veredicto
FROM information_schema.role_table_grants
WHERE grantee IN ('anon', 'authenticated')
  AND table_schema = 'public'
ORDER BY table_name, privilege_type;


-- ── 4. Buckets de Storage ───────────────────────────────────────
SELECT
    '4. Storage' AS comprobacion,
    id           AS bucket,
    CASE WHEN file_size_limit IS NULL
         THEN '⚠ Sin límite de tamaño: se puede llenar la cuota'
         ELSE 'ok · ' || pg_size_pretty(file_size_limit::bigint)
    END AS tamano,
    CASE WHEN allowed_mime_types IS NULL
         THEN '⚠ Acepta cualquier tipo de archivo (incluidos ejecutables)'
         ELSE 'ok · ' || array_length(allowed_mime_types, 1)::text || ' tipos'
    END AS tipos
FROM storage.buckets;


-- ── 5. ¿Alguien puede ESCRIBIR en Storage sin ser el servidor? ──
SELECT
    '5. Escritura en Storage' AS comprobacion,
    policyname                AS policy,
    cmd                       AS operacion,
    roles::text               AS roles,
    CASE WHEN roles::text[] && ARRAY['anon', 'public', 'authenticated']
              AND cmd <> 'SELECT'
         THEN '⚠ Permite subir o borrar archivos sin ser el servidor'
         ELSE 'ok'
    END AS veredicto
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY policyname;


-- ── 6. ¿Hay contraseñas o teléfonos en claro? ───────────────────
-- El teléfono debería empezar por "enc:v1:" (cifrado por backend/crypto.js).
-- Si ves números legibles, ejecuta:  npm run cifrar-telefonos
SELECT
    '6. Datos sensibles'  AS comprobacion,
    COUNT(*) FILTER (WHERE telefono LIKE 'enc:v1:%')     AS cifrados,
    COUNT(*) FILTER (WHERE telefono NOT LIKE 'enc:v1:%'
                       AND telefono IS NOT NULL)         AS en_claro,
    CASE WHEN COUNT(*) FILTER (WHERE telefono NOT LIKE 'enc:v1:%'
                                 AND telefono IS NOT NULL) = 0
         THEN 'ok'
         ELSE '⚠ Hay teléfonos sin cifrar · ejecuta: npm run cifrar-telefonos'
    END AS veredicto
FROM usuarios;


-- ── 7. ¿Las contraseñas están hasheadas? ────────────────────────
-- bcrypt siempre empieza por $2a$, $2b$ o $2y$.
SELECT
    '7. Contraseñas' AS comprobacion,
    COUNT(*) FILTER (WHERE contrasena_hash LIKE '$2%')     AS hasheadas,
    COUNT(*) FILTER (WHERE contrasena_hash NOT LIKE '$2%') AS sin_hashear,
    CASE WHEN COUNT(*) FILTER (WHERE contrasena_hash NOT LIKE '$2%') = 0
         THEN 'ok'
         ELSE '⚠ Hay contraseñas guardadas sin bcrypt'
    END AS veredicto
FROM usuarios;
