# Despliegue

- Frontend en Vercel con `pokemon-amaris.jcvegab.dev`.
- API en Render con `api.pokemon-amaris.jcvegab.dev`.
- Base de datos existente en Neon. Producción y los previews consultan la misma API y base.

## Neon y Render

1. En Neon, confirma la base y la rama de destino. Para el primer despliegue, verifica que
   el esquema `public` esté vacío antes de aplicar `0_init`. Si ya contiene tablas, revisa
   su esquema e historial antes de aplicar la migración inicial.
2. Conecta el repositorio al Blueprint [`render.yaml`](../render.yaml) desde Render y usa
   `main` como rama de producción. El plan Starter habilita el paso previo al despliegue.
3. Completa las variables secretas del Blueprint con las URLs que da Neon para esa misma
   rama y base. Conserva los parámetros TLS que incluye Neon.
4. Agrega en DNS el CNAME de `api.pokemon-amaris.jcvegab.dev` que indique Render y verifica
   el dominio. Render emite el certificado y redirige HTTP a HTTPS.

| Variable                                 | Valor o propósito                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                           | URL **pooled** de Neon para la API.                                                                                                               |
| `DATABASE_URL_UNPOOLED`                  | URL **directa** de Neon para el pre-deploy de Prisma.                                                                                             |
| `NODE_ENV`, `PORT`, `LOG_LEVEL`          | `production`, `3000` e `info`.                                                                                                                    |
| `POKEAPI_BASE_URL`, `POKEAPI_TIMEOUT_MS` | `https://pokeapi.co/api/v2` y `5000`.                                                                                                             |
| `ALLOWED_HOSTS`                          | `api.pokemon-amaris.jcvegab.dev`. Render aporta su hostname en `RENDER_EXTERNAL_HOSTNAME`.                                                        |
| `CORS_ORIGIN_MAIN`                       | `https://pokemon-amaris.jcvegab.dev`.                                                                                                             |
| `CORS_ORIGIN_REGEX`                      | `^https://.*-joseph-vegas-projects\.vercel\.app$`. Permite los orígenes HTTPS con ese sufijo, incluso los previews de otros proyectos del equipo. |

Render ejecuta `prisma migrate deploy` en la imagen de producción antes de arrancar la API.
El health check `GET /health` comprueba la conexión con Neon.

## Vercel

1. Conecta el mismo repositorio y configura **Root Directory** en `apps/frontend`.
   Mantén habilitado el acceso a los archivos de la raíz para el lockfile y TypeScript.
2. Usa Node 24 y activa Corepack con `ENABLE_EXPERIMENTAL_COREPACK=1` para respetar
   el `packageManager` del monorepo. [`apps/frontend/vercel.json`](../apps/frontend/vercel.json)
   configura Vite, `pnpm build` y la salida `dist`.
3. Configura `VITE_API_BASE_URL=https://api.pokemon-amaris.jcvegab.dev` para **Production**
   y **Preview**. Las URLs de conexión de Neon se guardan en Render.
4. Asigna `pokemon-amaris.jcvegab.dev` a producción, configura su DNS con el valor que
   indique Vercel y verifica el certificado.

## Verificación

- Comprueba `GET /health` en el subdominio de la API y revisa que el estado de la base sea `up`.
- Envía un preflight `OPTIONS /pokemon` para `POST` con `Content-Type` desde el origen de
  producción, un preview permitido y un origen ajeno. Solo los dos orígenes permitidos
  reciben `Access-Control-Allow-Origin` con su valor exacto.
- Desde Vercel, solicita un Pokémon que todavía no exista en la base. Confirma `201` al
  crearlo y `200` al repetir la solicitud, con el mismo `createdAt`.
