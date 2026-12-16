# Contratos de API y mocks por red

Fecha: 2026-11-22. Un contrato por red; los mocks son deterministas, sin credenciales y solo leen. Ningún mock inventa campos: lo que no se pudo confirmar está en `gaps-and-assumptions.md`.

| Red | Contrato | API y versión | Mock | Tests | Estado en la app |
|---|---|---|---|---|---|
| Meta Ads | [meta.md](meta.md) + `../../meta-api-endpoints.md` | Marketing API v27.0 | `src/lib/mock/meta-ads.mjs`, `src/lib/graph/` | `graph.test.mjs`, `mock-meta-ads.test.mjs` | dashboard completo |
| Instagram (orgánico) | [instagram.md](instagram.md) | Instagram API (Graph v27.0) | `src/lib/mock/instagram.mjs` | `mock-instagram.test.mjs` | dashboard (3 pestañas) |
| TikTok | [tiktok.md](tiktok.md) | Marketing API v1.3 | `src/lib/mock/tiktok-ads.mjs` | `mock-tiktok.test.mjs` | ruta + "contrato preparado" |
| LinkedIn | [linkedin.md](linkedin.md) | Marketing API REST 202611 | `src/lib/mock/linkedin-ads.mjs` | `mock-linkedin.test.mjs` | ruta + "contrato preparado" |
| X | [x.md](x.md) | X Ads API v12 | `src/lib/mock/x-ads.mjs` | `mock-x.test.mjs` | ruta + "contrato preparado" |
| WhatsApp | sin contrato | — | — | — | ruta "Próximamente" (sin tocar) |

Matrices transversales: [endpoint-matrix.md](endpoint-matrix.md), [field-matrix.md](field-matrix.md), [hierarchy-matrix.md](hierarchy-matrix.md), [breakdown-matrix.md](breakdown-matrix.md), [frontend-mapping.md](frontend-mapping.md), [gaps-and-assumptions.md](gaps-and-assumptions.md).

Reglas: `api` = lo entrega la API con su nombre técnico; `derived` = lo calcula la app. Ads y orgánico no se mezclan. Cada red conserva sus nombres de nivel (no se fuerza campaign/adset/ad).
