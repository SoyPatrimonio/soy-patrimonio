-- ═══════════════════════════════════════════════════════════════
-- Soy Patrimonio · Activar Row Level Security (RLS) en Supabase
-- ═══════════════════════════════════════════════════════════════
--
-- QUÉ PROBLEMA RESUELVE
-- ---------------------
-- Supabase publica automáticamente una API REST en
--     https://<tu-proyecto>.supabase.co/rest/v1/<tabla>
-- a la que se entra solo con la clave `anon`. Esa clave es pública por
-- diseño (va en apps móviles, en el navegador, en cualquier sitio).
--
-- Mientras una tabla NO tenga RLS activado, cualquiera que conozca esa clave
-- puede leer, modificar y borrar TODAS sus filas desde el navegador. Sin RLS,
-- toda la seguridad que pusimos en Express (los JWT, los roles, los límites)
-- se puede rodear: basta con hablar directamente con Supabase.
--
-- CÓMO LO RESUELVE
-- ----------------
-- Esta app NO usa la API REST de Supabase para nada: el servidor Express se
-- conecta a Postgres por el pooler con usuario y contraseña, y toda la lógica
-- de permisos vive ahí. Por eso la regla correcta es la más estricta posible:
--
--     cerrar por completo el acceso de `anon` y `authenticated` a todas
--     las tablas de la aplicación.
--
-- El servidor Express no se ve afectado: se conecta con el rol `postgres`,
-- que salta RLS (BYPASSRLS). Si algún día se añade una pantalla que hable
-- directamente con Supabase desde el navegador, habrá que escribir una policy
-- concreta para esa tabla — y solo para esa.
--
-- CÓMO EJECUTARLO
-- ---------------
--   1. Entra a https://supabase.com/dashboard → tu proyecto
--   2. Menú lateral → SQL Editor → New query
--   3. Pega TODO este archivo y pulsa "Run"
--   4. Comprueba el resultado con sql/03-comprobar-seguridad.sql
--
-- Es idempotente: puedes ejecutarlo las veces que quieras.
-- ═══════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────
-- 1. Activar RLS en todas las tablas de la aplicación
-- ───────────────────────────────────────────────────────────────
-- Se recorre el esquema `public` entero en vez de nombrar las tablas una a
-- una: así, cuando mañana se cree una tabla nueva, basta con volver a correr
-- este archivo para que quede protegida también.

DO $$
DECLARE
    t record;
BEGIN
    FOR t IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY;', t.schemaname, t.tablename);
        EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY;',  t.schemaname, t.tablename);
        RAISE NOTICE 'RLS activado en %.%', t.schemaname, t.tablename;
    END LOOP;
END $$;

-- Nota sobre FORCE ROW LEVEL SECURITY:
-- sin FORCE, el dueño de la tabla se salta sus propias policies. Con FORCE,
-- ni siquiera el dueño las esquiva. El rol `postgres` sigue entrando porque
-- tiene BYPASSRLS, que es un permiso distinto.


-- ───────────────────────────────────────────────────────────────
-- 2. Quitar los permisos que Supabase da por defecto a anon
-- ───────────────────────────────────────────────────────────────
-- RLS sin policies ya bloquea todo, pero revocar los GRANT es una segunda
-- barrera: si alguien añade una policy permisiva por error, el rol sigue sin
-- tener permiso de tabla para usarla.

REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM authenticated;

-- Y que las tablas que se creen a partir de ahora nazcan igual de cerradas.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;


-- ───────────────────────────────────────────────────────────────
-- 3. Borrar policies permisivas que hubieran quedado de antes
-- ───────────────────────────────────────────────────────────────
-- Las típicas que crea el asistente de Supabase cuando se marca
-- "Enable read access for all users".

DO $$
DECLARE
    p record;
BEGIN
    FOR p IN
        SELECT schemaname, tablename, policyname, roles
        FROM pg_policies
        WHERE schemaname = 'public'
    LOOP
        -- Solo se borran las que abren la puerta a anon o authenticated.
        IF p.roles::text[] && ARRAY['anon', 'authenticated', 'public'] THEN
            EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', p.policyname, p.schemaname, p.tablename);
            RAISE NOTICE 'Policy permisiva eliminada: % en %.%', p.policyname, p.schemaname, p.tablename;
        END IF;
    END LOOP;
END $$;


-- ───────────────────────────────────────────────────────────────
-- 4. Datos sensibles: ni siquiera asomarlos por la API REST
-- ───────────────────────────────────────────────────────────────
-- Supabase expone por REST todo lo que viva en el esquema `public`. Sacamos
-- de ahí las columnas que no deben salir nunca del servidor.
--
-- (Comentado: actívalo solo si en algún momento se abre la API REST.
--  Con los REVOKE de arriba ya no hace falta.)
--
-- REVOKE SELECT (contrasena_hash, telefono, email) ON public.usuarios FROM anon, authenticated;


-- ───────────────────────────────────────────────────────────────
-- 5. Resumen de lo que quedó
-- ───────────────────────────────────────────────────────────────

SELECT
    t.tablename                                            AS tabla,
    CASE WHEN c.relrowsecurity THEN 'sí' ELSE '⚠ NO' END   AS rls_activo,
    CASE WHEN c.relforcerowsecurity THEN 'sí' ELSE 'no' END AS rls_forzado,
    COALESCE(p.n, 0)                                       AS policies
FROM pg_tables t
JOIN pg_class  c ON c.relname = t.tablename
JOIN pg_namespace ns ON ns.oid = c.relnamespace AND ns.nspname = t.schemaname
LEFT JOIN (
    SELECT tablename, COUNT(*) AS n
    FROM pg_policies
    WHERE schemaname = 'public'
    GROUP BY tablename
) p ON p.tablename = t.tablename
WHERE t.schemaname = 'public'
ORDER BY c.relrowsecurity, t.tablename;
