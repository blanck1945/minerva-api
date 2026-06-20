# Minerva API

Backend **independiente** de Zyta-be para el producto **Minerva** (jurisprudencia RAG + IA).

- **Hono** + **Turso** (libSQL)
- **Streaming SSE** — respuesta token a token
- **Auth:** valida JWT emitido por Zyta (solo compartís `JWT_SECRET`; no corre dentro del monolito)

Repo hermano del front: [zyta-minerva](https://github.com/blanck1945/zyta-minerva).

## Qué NO está acá

| Sigue en Zyta-be | Está en minerva-api |
|------------------|---------------------|
| Login / registro / reset password | Consultar (stream) |
| `/users/me` | Historial, uso, sesión terminal |
| Postgres general de Zyta | Turso (datos Minerva) |

Opcional: `ZYTA_BE_URL` solo para sincronizar límite de presupuesto la primera vez. Sin eso usás `MINERVA_DEFAULT_BUDGET_USD`.

## Desarrollo

```bash
cd minerva-api
cp .env.example .env
npm install
npm run db:migrate
npm run dev
```

API en **http://localhost:8787**

## Endpoints

| Método | Ruta | Auth |
|--------|------|------|
| GET | `/minerva/health` | No |
| GET | `/minerva/modelos` | No |
| GET | `/minerva/uso` | JWT |
| GET | `/minerva/historial` | JWT |
| GET/PUT/DELETE | `/minerva/terminal-session` | JWT |
| POST | `/minerva/consultar/stream` | JWT (SSE) |

## SSE events

- `step` — pasos RAG ({ label, done })
- `fuentes` — chunks recuperados
- `token` — fragmento de texto ({ text })
- `done` — respuesta final + metadata
- `error` — { message, code }

## Front (zyta-minerva)

```env
VITE_ZYTA_API_URL=http://localhost:3333
VITE_MINERVA_API_URL=http://localhost:8787
```

Auth sigue en Zyta-be; consultas e historial en minerva-api.

## Turso

1. Crear DB en [turso.tech](https://turso.tech)
2. `TURSO_DATABASE_URL=libsql://...`
3. `TURSO_AUTH_TOKEN=...`

Sin Turso usa `SQLITE_PATH=./data/minerva.db`.

## Presupuesto

- Cache en `user_entitlements`
- Primer uso: intenta `/minerva/uso` en Zyta-be con el JWT del usuario
- Fallback: `MINERVA_DEFAULT_BUDGET_USD`
