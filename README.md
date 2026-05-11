# Soy Patrimonio

Plataforma educativa interactiva del patrimonio cultural e histórico de **Sogamoso, Boyacá**. Mapa histórico, trabajos estudiantiles por colegio, gamificación (puntos, monedas, niveles, avatares), foros y producción científica. PWA instalable con service worker offline.

## Stack

- **Backend** — Node.js + Express 5, MySQL (mysql2), JWT (access 2h + refresh 7d), bcrypt, helmet, multer, nodemailer.
- **Frontend** — HTML/CSS/JS sin framework. PWA con manifest + service worker.
- **Infra** — opcional clustering por core (`CLUSTER=true`), tunnel de Cloudflare para exponer dev local.

## Estructura

```
.
├── conexion/              # Backend
│   ├── server.js          # Servidor principal (cluster + Express)
│   ├── db.js              # Pool MySQL
│   ├── usuarios.js        # Lógica de usuarios
│   ├── gamificacion.js    # Puntos, monedas, niveles, recompensas
│   ├── middleware/
│   │   ├── auth.js        # JWT verificarToken, tokenOpcional
│   │   ├── roles.js       # requiereRol("profesor" | "estudiante")
│   │   └── security.js    # Headers, CSP, sanitización, blacklist tokens
│   └── rutas/
│       ├── auth.js        # /api/registro, /api/login, /api/refresh, etc.
│       ├── password.js    # Recuperación / cambio de contraseña
│       └── eventos.js     # Eventos
├── css/                   # Estilos por página + globales
├── js/                    # Scripts por página + globales (auth.js, ui.js)
├── components/            # Navbar reusable
├── contenido/             # Páginas por colegio y secciones
├── data/                  # JSON estáticos (proyecto referencia, etc.)
├── imagenes/              # Imágenes, avatares, marcos
├── sql/                   # Esquema MySQL
├── uploads/               # Archivos subidos por estudiantes (gitignored)
├── index.html             # Home
├── login.html / Registro.html
├── manifest.json          # PWA manifest
├── sw.js                  # Service worker
├── offline.html           # Fallback offline del SW
├── robots.txt / sitemap.xml
└── package.json
```

## Setup local

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar entorno
cp .env.example .env
# editar .env con tus credenciales de MySQL y secretos JWT

# 3. Crear base de datos (esquema en sql/)
mysql -u root -p < sql/schema.sql      # ajusta según tu schema

# 4. Arrancar
npm run dev      # con --watch (recarga al editar)
# o
npm start
```

Por defecto: `http://localhost:3000`.

## Scripts

| Script | Qué hace |
|---|---|
| `npm start` | Arranca el servidor en modo prod |
| `npm run dev` | Arranca con `node --watch` (recarga automática) |
| `npm run prod` | Igual que start |
| `npm run tunnel` | Expone localhost:3000 vía Cloudflare tunnel |
| `npm run ip` | Lista las IPs de red local del host |

## Variables de entorno

Ver [`.env.example`](.env.example). Las críticas:

- `NODE_ENV` — `development` o `production`. En **production**, `JWT_SECRET` y `JWT_REFRESH_SECRET` son obligatorios — el servidor no arranca sin ellos.
- `CORS_ORIGINS` — lista separada por coma con los orígenes permitidos en producción. Si está vacío en dev, se permite todo.
- `CLUSTER=true` — activa un worker por core de CPU (recomendado en producción).
- `TEACHER_CODE` — código de invitación inicial para profesores. Una vez que el primer profesor se registra, el código se gestiona desde la BD (tabla `configuracion`).

## Roles y autenticación

- **Estudiante** — sube trabajos, comenta, gana puntos/monedas, canjea recompensas, participa en foros.
- **Profesor** — aprueba estudiantes, revisa y califica trabajos, publica producción científica, gestiona avatares y código de invitación.

El primer profesor que se registra entra sin código. A partir del segundo, se exige `codigo_profesor` que el primer profesor define en su panel.

JWT en `Authorization: Bearer <token>`. El access token dura 2h y se refresca automáticamente desde el frontend usando un refresh token de 7 días (`POST /api/refresh`).

## PWA

`manifest.json` declara shortcuts a Mapa Histórico, Rincón Estudiantil y Login. El service worker (`sw.js`) cachea con estrategias diferenciadas:

- HTML/navegación — `stale-while-revalidate` con fallback a `/offline.html`
- API GET — `network-first` con respuesta JSON offline
- CSS/JS — `stale-while-revalidate`
- Imágenes/fuentes — `cache-first`
- CDN externo (FontAwesome) — `cache-first` largo

Para forzar actualización del SW desde la consola del cliente: `navigator.serviceWorker.controller.postMessage({type:'SKIP_WAITING'})`.

## Endpoints clave

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET` | `/api/health` | público | Liveness + estado de la DB |
| `GET` | `/api/galeria` | público | Galería paginada de trabajos aprobados |
| `GET` | `/api/colegios` | público | Lista de colegios y total de trabajos |
| `POST` | `/api/registro` | público | Registro (estudiante o profesor) |
| `POST` | `/api/login` | público | Devuelve `{ token, refresh_token }` |
| `POST` | `/api/refresh` | público | Renueva el access token |
| `POST` | `/api/logout` | bearer | Invalida el token (blacklist en memoria) |
| `GET` | `/api/estudiantes` | profesor | Lista de estudiantes del sistema |
| `POST` | `/api/estudiantes/:id/aceptar` | profesor | Activa al estudiante |
| `POST` | `/api/subir-trabajo` | estudiante | Sube un trabajo (multipart) |
| `POST` | `/api/revisar-trabajo` | profesor | Acepta/rechaza con estrellas y comentario |
| `POST` | `/api/produccion-cientifica` | profesor | Publica producción científica |
| `POST` | `/api/comentarios-sitio` | estudiante | Comentario en el home |
| `POST` | `/api/foros` | bearer | Crea un foro |
| `POST` | `/api/foros/:id/publicaciones` | bearer | Publica en un foro |

Todos los endpoints sensibles toman el id del usuario del JWT, NO del body.

## Contribuir

1. `git checkout -b feat/mi-cambio`
2. Editar.
3. `node -c conexion/server.js` para verificar sintaxis del backend.
4. Probar manualmente las páginas afectadas.
5. PR con descripción del cambio.

## Licencia

ISC.
