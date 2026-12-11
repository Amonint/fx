# Mapeo de frontend

| Ruta | Etiqueta (Sidebar/Topbar) | Red | API consumida | Estado |
|---|---|---|---|---|
| `#/campanas?red=meta` | Meta Ads | meta | `/api/graph/v27.0` (Marketing API) | dashboard completo (5 pestañas) |
| `#/campanas?red=instagram` | Instagram | instagram | `/api/instagram-dashboard` → Graph IG | dashboard (Resumen, Contenido, Audiencia) |
| `#/campanas?red=tiktok` | TikTok Ads | tiktok | `/api/network-dashboard?network=tiktok` → mock tiktok | dashboard (Resumen, Campañas, Anuncios) |
| `#/campanas?red=linkedin` | LinkedIn Ads | linkedin | `/api/network-dashboard?network=linkedin` → mock linkedin | dashboard (Resumen, Campañas, Creatividades, Audiencia (solo país y región)) |
| `#/campanas?red=x` | X Ads | x | `/api/network-dashboard?network=x` → mock x | dashboard (Resumen, Promoted tweets, Video) |
| `#/campanas` | Comparativa | todas | `/api/networks-compare` | tabla y barras con métricas comunes; Ads separado de orgánico |

Áreas y rutas viven en `src/lib/model.mjs`: `#/panel`, `#/campanas?red=`, `#/admisiones`, `#/asistente`, `#/datos/{fuentes,cruce,exportar,envios}` y `#/ajustes`. Las rutas anteriores redirigen. El periodo común va en la URL (`?periodo=`, y `since`/`until` si es `custom`).

APIs comunes: `/api/overview` y `/api/sources` (tipos en `src/lib/model.d.ts`).

"Meta Ads" se conserva porque agrupa publisher_platform facebook/instagram/messenger/audience_network. No hay ruta "Facebook Ads": no existe dashboard propio; sería un filtro de Meta.

Incompatibilidades UI ↔ contrato (resueltas sin fabricar datos):
- Audiencia Instagram: el gráfico edad×género pasó a "Seguidores por edad" porque la API no cruza dimensiones.
- Instagram Resumen: sin serie de impresiones ni de seguidores (retiradas / no confirmadas); la serie es de `reach`.
- `AgentView` solo conoce Meta e Instagram.

## Reportería transversal
- **Instagram:** Resumen añade composición de interacciones (`total_value`; solo `reach` admite `time_series`). Contenido separa REELS de VIDEO de feed. Audiencia añade género (F/M/U) y top ciudades, una dimensión por gráfica.
- **TikTok, LinkedIn y X:** un componente genérico (`NetworkDashboard.tsx`) pinta el payload de `src/lib/graph/networkDashboards.mjs`. Los campos calculados llevan la marca «calculado».
- **Agente BI:** tablas planas `tiktok_ads_*`, `linkedin_ads_*` y `x_ads_*` (catálogo `__bi_tables`/`__bi_columns`, origen `api`/`derived` en la descripción de cada columna). Métricas oficiales: `tiktok_ctr`, `linkedin_ctr`, `x_engagement_rate`.
- **Exportación:** Meta conserva columnas, nivel y desglose a medida. Para Instagram, TikTok, LinkedIn y X se exporta la tabla plana completa (lista blanca del catálogo BI, sin SQL del cliente).
- **Comparativa:** una celda sin campo en la API se muestra «—», nunca 0. El gasto no se suma entre redes (monedas y periodos distintos). Instagram va en una sección orgánica aparte.
