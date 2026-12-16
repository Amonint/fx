# fx BI agent

Astro example that uses `libfx` tools to answer BI questions with read-only SQLite queries and chart reports.

## Quick start

Requirements: Node.js 24 or newer and a Gemini API key from Google AI Studio.

```sh
npm install
GEMINI_API_KEY=your-key npm run dev
```

Open the local URL and ask for a metric, comparison, or trend. Without `BI_SQLITE_PATH`, the app creates an in-memory database with synthetic university ad and admissions data (see `docs/modelo-datos.md`). Set `BI_SQLITE_PATH=/path/to/data.sqlite` to query an existing SQLite database.

The default model is `gemini-3.5-flash-lite`. Set `GEMINI_MODEL` to select another Gemini model. The app uses Gemini's OpenAI-compatible endpoint, so the SQL tools remain managed by the server and the Gemini key is never sent to the browser.

## Features

- Schema discovery through `get_bi_schema`.
- Read-only `SELECT` and `WITH` queries through `run_bi_query`.
- Table, KPI, and chart reports rendered with ECharts.
- The assistant gets a verified query for known questions, refuses requests for personal data, and discards answers that ran no query.
- SQL validation, a 500-row result limit, a 10-second time limit, no personal columns, and the executed SQL shown in the report.
- Spend and CRM figures are crossed in the `pauta_crm` view (one row per date and campaign). Queries whose joins could multiply spend are rejected.
- The period and network filters live in the URL, apply across areas, and reach the assistant as their own request field. In Export, the period applies to Meta tables only, and the screen says so.
- **Export data**: pick a network (Meta Ads, Instagram, TikTok, LinkedIn, X), its own fields, and download CSV or XLSX, as a flat or long table.
- **Power BI integration**: save an export as a *feed* and Power BI pulls it by URL (`Get data > Web`), so nobody downloads files by hand. Feeds use relative date ranges and a rotatable token.
- **Configurable agent**: from the panel, choose the model provider (Gemini or any OpenAI-compatible endpoint), write the business context, upload knowledge documents, and limit which networks the agent can query.

## Configuration

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Default model credentials. The panel (Configurar agente) overrides them. |
| `BI_SQLITE_PATH` | Existing SQLite database to query. |
| `BI_AUTH` | `1` turns on login, users, and per-network permissions. Off by default: the app opens directly with full access, and only for requests from this machine. |
| `BI_APP_DB` | App state (feeds, token hash, agent settings, knowledge docs). Defaults to `.data/app.sqlite`. |
| `TREG_BASE_URL`, `TREG_TOKEN`, `TREG_META_ACT_ID` | Sync Meta Insights vía [Treg](https://treg.to); ver `docs/treg-integration.md`. |

Data model, connector contract and assumptions: `docs/modelo-datos.md`. Security and publishing: `docs/seguridad.md`. Product vision and Treg integration: `docs/product-vision.md`, `docs/treg-integration.md`.

Power BI Service refreshes need a URL it can reach. Without `BI_AUTH=1` the server only answers requests from this machine, except the token-protected feeds, so a tunnel exposes just those. See `docs/seguridad.md` before publishing anything.

The example has no write operations on the business data.
