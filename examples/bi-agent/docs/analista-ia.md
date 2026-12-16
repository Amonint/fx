# Analista IA (fases 1–5 locales)

Implementación del reporte `reports/Analista IA para jefes de marketing.md` sobre la demo mock.

**Supuestos [S]:** nombre de producto «Analista de pauta»; Inicio es la entrada; tope de 5 alertas al día; envío automático apagado; umbrales de materialidad los de `alerts.mjs`.

| Fase | Qué hay |
|---|---|
| 1 | Tokens `--text-note/body/kpi/title`, `--radius: 4px`; sin orbe ni brillo animado |
| 2 | `src/lib/tenant.mjs`: etiquetas del embudo, locale, `PRODUCT_NAME` |
| 3 | `src/lib/facts.mjs` + `/api/facts`; Inicio con silencio, tope de alertas y rechazo de cifras inventadas |
| 4 | Tablero con `KpiCard` (valor, variación con signo) y sello de datos |
| 5 | Informes › Biblioteca y Programados (el correo real no envía) |

Pendiente: filtro cruzado Power BI, PDF/PPTX, `tenant_config` versionada, segundo paquete (clínica), investigación senior.
