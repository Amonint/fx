# Integración Treg × bi-agent (spike fase 1)

Objetivo: conectar **una** cuenta publicitaria de Meta, sincronizar Insights al esquema SQLite existente y mostrar en UI fuente + `synced_at`, sin que el agente de chat llame a Treg directamente.

## Prerrequisitos

| Requisito | Notas |
| --- | --- |
| Cuenta en [treg.to](https://treg.to) o instancia self-host (`TREG_PUBLIC_URL`) |
| Token de equipo `X-Treg-Token` con acceso a herramienta Meta Ads |
| OAuth Meta completado (`treg oauth connect` con app Meta, o secretos de equipo registrados) |
| App bi-agent con `BI_SQLITE_PATH` apuntando a un archivo persistente (no solo demo en memoria) |

Variables sugeridas (servidor / `.env.local`, nunca en el navegador):

| Variable | Ejemplo | Uso |
| --- | --- | --- |
| `TREG_BASE_URL` | `https://treg.to` | Base del proxy |
| `TREG_TOKEN` | `trg_…` | Cabecera `X-Treg-Token` |
| `TREG_META_ACT_ID` | `act_1234567890` | Cuenta a sincronizar |
| `BI_SQLITE_PATH` | `./.data/bi.sqlite` | Destino ETL |

Para desarrollo local del registry: `scripts/dev-local.sh up` en el repo de Treg → `http://localhost:18790`.

## Flujo de sincronización

```mermaid
sequenceDiagram
  participant Cron as Worker sync
  participant App as bi-agent server
  participant Treg as Treg /call
  participant Meta as Graph Marketing API
  participant DB as SQLite

  Cron->>App: POST /api/connections/:id/sync (futuro)
  App->>Treg: GET insights (act, date_preset, fields)
  Treg->>Meta: request con token inyectado
  Meta-->>Treg: JSON insights
  Treg-->>App: JSON (audit CallRecord)
  App->>App: map rows + flatten actions → leads
  App->>DB: UPSERT meta_ad_insights
  App->>DB: INSERT sync_run (status, rows, cost_micro)
```

### Campos mínimos v1 (alineados con `meta_ad_insights`)

Solicitar al menos: `date_start`, `campaign_id`, `campaign_name`, `adset_id`, `adset_name`, `ad_id`, `ad_name`, `spend`, `impressions`, `reach`, `clicks`, `frequency`, `cpc`, `cpm`, `ctr`, `actions`.

Derivar en ETL (igual que el mock):

- `leads` ← `actions` donde `action_type` = `onsite_conversion.lead_grouped`
- `conversations_*` ← tipos de mensajería documentados en `database.mjs`

`target_cpl` **no** viene de Meta; se mantiene en tabla de metas del cliente o en `__bi_metrics` / contexto del agente.

## Cliente HTTP en este repo

Módulo: `src/lib/sync/tregClient.mjs`

- `tregCall(path, { method, query, body })` → fetch a `${TREG_BASE_URL}/call/...`
- Errores: propagar `402 insufficient_balance` para UI de recarga; no tragarse cuerpos de error.

Script manual: `npm run sync:meta` (`scripts/sync-meta-via-treg.mjs`)

- Modo `--dry-run`: valida env y hace una llamada de prueba de cuenta (p. ej. `act_{id}?fields=name,account_status`) sin escribir DB.
- Modo normal: pagina insights (límite de filas por página según API), escribe con transacción.

## Límites de Treg relevantes para BI

| Límite | Implicación para sync |
| --- | --- |
| Relay fiel, sin modelo semántico | Todo mapeo CPL/leads es **tu** ETL |
| Respuestas > 8 MiB con cobro pueden devolver 502 sin cargo | Paginar; no pedir un año × todos los breakdowns en una call |
| Sin failover silencioso entre vendors | Cada red (TikTok, etc.) es otro conector explícito |
| CLI remoto deshabilitado | Automatización = HTTP, no `treg run --server` |
| Catálogo sin precio publicado → rechazado | BYOK o elegir otro endpoint listado en `treg catalog get` |

## Criterios de aceptación del spike

1. Tras `npm run sync:meta`, `SELECT COUNT(*), MAX(date) FROM meta_ad_insights WHERE account_id = ?` devuelve filas de la cuenta real.
2. Dashboard Meta → Resumen muestra CPL calculado con **la misma expresión SQL** que el agente (vista o función compartida — pendiente etapa 0).
3. `DataSourceBanner` (futuro) muestra: `Meta Ads · act_* · actualizado hace N min`.
4. Ninguna ruta `POST /api/report` invoca Treg.
5. Test unitario con `fetch` mock valida parsing de una página de insights de ejemplo (sin red).

## OAuth (operador humano, una vez)

```bash
# En máquina del operador con treg CLI instalado
treg login
treg oauth connect meta --scopes ads_read,read_insights
# o registrar secretos del equipo y treg tool add según USAGE.md de Treg
```

La app bi-agent **no** almacena el token de Meta en el panel Gemini; solo referencia `connection_id` y deja que el servidor use Treg.

## Hacia fase 3 (solo diseño)

Herramientas write (`POST` campaña/adset) vía Treg requieren:

- Segunda superficie MCP o endpoints catalogados como write (Claude connector ya separa read/write).
- UI de aprobación duplicando el patrón plan → ejecutar de `report.ts`.
- Registro inmutable: quién aprobó, payload, respuesta upstream, rollback.

No implementar hasta fase 1–2 estables.

## Referencias

- README upstream de Treg (catálogo, credenciales, equipos).
- `meta-api-endpoints.md` y `docs/api-contracts/meta.md` en este ejemplo.
- Visión: [product-vision.md](./product-vision.md).