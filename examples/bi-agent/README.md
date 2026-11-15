# fx BI agent

Astro example that uses `libfx` tools to answer BI questions with read-only SQLite queries and custom SVG reports.

## Quick start

Requirements: Node.js 24 or newer and a Gemini API key from Google AI Studio.

```sh
npm install
GEMINI_API_KEY=your-key npm run dev
```

Open the local URL and ask for a metric, comparison, or trend. Without `BI_SQLITE_PATH`, the app creates an in-memory demo database with `orders` and `customers` tables. Set `BI_SQLITE_PATH=/path/to/data.sqlite` to query an existing SQLite database.

The default model is `gemini-3.5-flash-lite`. Set `GEMINI_MODEL` to select another Gemini model. The app uses Gemini's OpenAI-compatible endpoint, so the SQL tools remain managed by the server and the Gemini key is never sent to the browser.

## Features

- Schema discovery through `get_bi_schema`.
- Read-only `SELECT` and `WITH` queries through `run_bi_query`.
- Table, KPI, bar, and line reports rendered with SVG.
- SQL validation, a 500-row result limit, and the executed SQL shown in the report.

The example is intentionally single-user and does not include authentication, saved dashboards, exports, or write operations.
