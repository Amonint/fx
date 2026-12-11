# Límites, omisiones y decisiones pendientes

Cada contrato tiene su lista completa de incertidumbres (TikTok 19, LinkedIn 24, X 12, Instagram 5). Resumen de lo que más afecta:

**Omitido por no confirmarse**
- TikTok: `reach` deduplicado real, formato de `ctr`, códigos de error para task/advertiser inexistente, `stat_time_hour`, audiencia, Smart+.
- LinkedIn: pivots con `pivotValues` no confirmado (SHARE, COMPANY, CONVERSION, MEMBER_INDUSTRY, MEMBER_SENIORITY, …) responden 501; combinaciones válidas de 2-3 pivots en `statistics`; cabeceras de rate limit.
- X: forma del objeto `segment`, conversiones WEB/MOBILE (400 en el mock), valores de `AGE`/`GENDER`/`PLATFORMS`, enums de `goal`/`bid_strategy`.
- Instagram: lista de `timeframe`, `time_series` de `views`, límite de rango, stories y lives.

**Decisiones del mock (no de la API)**: orden por defecto de reportes TikTok, job X `PROCESSING` en el primer GET, "hoy" fijo en LinkedIn, tipo de cambio EUR/USD en LinkedIn.

**Deuda conocida de Meta**: tablas planas `meta_*` duplican el mock Graph; `meta_geo_breakdown.city` no es breakdown válido; `leads` prorrateado en `meta_audience_breakdown`; `conversations_replied` usa un action type no listado. Campos `x_*` internos (ver `meta.md`).

**Pendiente de decisión**: ruta HTTP para TikTok/LinkedIn/X (hoy solo módulos); ruta "Facebook Ads"; contrato de WhatsApp y de Insights de Página.

## Decisiones de la fase de gráficas y reportería
- **Filtro de plataforma en Meta Ads:** no se añadió. El mock Graph no filtra por `publisher_platform` y no se pudo confirmar que la Marketing API lo permita como `filtering`. La separación por plataforma sigue siendo el breakdown `publisher_platform`, ya visible en Audiencia.
- **Audiencia de X:** sin pestaña. La segmentación solo existe en jobs asíncronos y la forma de `segment` no está documentada.
- **Audiencia de TikTok:** sin pestaña. El mock solo modela `report_type=BASIC`; las dimensiones de AUDIENCE no se confirmaron.
- **Audiencia de LinkedIn:** solo `MEMBER_COUNTRY_V2` y `MEMBER_REGION_V2` (responden datos). Cargo, función, industria y tamaño de empresa responden 501 en el mock. Los nombres de geo requieren un lookup no modelado: se muestra el id del URN.
- **X:** el dashboard usa la ventana de 7 días porque la API síncrona de `stats` admite como máximo 7.
- **TikTok:** el reporte diario admite como máximo 30 días con `stat_time_day`.
- **Comparativa:** cada red usa su propio periodo y moneda; no hay conversión ni suma de gasto.
