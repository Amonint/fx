# Plan: exportar unificado, feeds para Power BI y agente configurable

Fecha: 23 nov 2026. Proyecto: `examples/bi-agent`.

## Objetivo

Que el usuario deje de descargar archivos a mano y cargarlos en Power BI. Power BI debe jalar los datos solo desde una URL. Además, el cliente debe poder adaptar el agente (modelo, contexto, conocimiento) sin que mantengamos el agente por ellos.

## Decisiones por defecto (cambiables)

- Power BI consume **CSV por URL** (`Obtener datos → Web`) con token. Sin OData ni conector certificado.
- Un feed guardado es el mismo JSON que hoy recibe `POST /api/export`. Cero motor nuevo.
- Persistencia en un archivo SQLite de la app (`BI_APP_DB`, por defecto `./.data/app.sqlite`), separado de la base de datos de negocio.
- Proveedores del agente: Gemini (el actual) y un proveedor OpenAI-compatible genérico (URL, clave, modelo).
- Base de conocimiento como contexto fijo inyectado al prompt (sin RAG ni vectores). Tope de tamaño por documento.
- Los secretos (claves de modelo, tokens de feed) viven solo en el servidor y nunca se devuelven completos al navegador.

## Fase 0. Arreglar cifras infladas (bloqueante)

- `src/lib/database.mjs` `getMetaExportRows()`: con desagregación, usar las columnas de la tabla de desglose, no las de `meta_ad_insights`.
- Deshabilitar en el catálogo los campos que un desglose no tiene.
- Test en `test/bi.test.mjs`: la suma de segmentos es igual al total sin desagregar.
- Criterio: campaña Leads_Posgrados_Q1 da 62.720,99 de inversión con y sin desagregación.

## Fase 1. Exportar: la red es un parámetro, no un tab

- `ExportView.tsx`: quitar `tabs`. Selector "Red social" como primer parámetro junto a nivel, fechas y formato.
- `export-catalog.mjs`: catálogo por red (`meta`, `instagram`, `tiktok`, `linkedin`, `x`) con campos, niveles y desagregaciones propios.
- `GET /api/export?network=…` devuelve el catálogo de esa red. `POST /api/export` acepta `network`.
- El selector de campos y las desagregaciones cambian al cambiar la red.
- Acciones finales: "Descargar ahora" y "Guardar como feed para Power BI".
- `NetworkExportPanel.tsx` se absorbe en esta vista y se elimina.
- Criterio: elegir Instagram muestra campos de Instagram, y Meta muestra gasto y CPL.

## Fase 2. Feeds y token para Power BI

- Nuevo `src/lib/appStore.mjs`: abre `BI_APP_DB`, crea tablas `feeds`, `integrations`, `agent_config`, `knowledge_docs`.
- Nuevo `src/lib/feeds.mjs`: crear, listar, borrar y ejecutar un feed (reutiliza el export de la Fase 1).
  - El rango de fechas del feed es **relativo** (`last_30d`), para que el refresco siga funcionando.
  - Estructura: `flat` (una columna por métrica) o `long` (métrica/valor).
- Endpoints:
  - `GET/POST /api/feeds` y `DELETE /api/feeds/:id`.
  - `GET /api/feeds/:id.csv?token=…` público con token. Registra `last_pulled_at` y `rows`.
  - `POST /api/integrations/powerbi` activa la integración y genera el token. `POST …/rotate` lo regenera.
- El token se guarda como hash. Se muestra completo una sola vez.
- Test: token inválido devuelve 401, token válido devuelve CSV con las columnas pedidas, un feed relativo cambia con la fecha.

## Fase 3. Integraciones (UI)

- Nueva entrada "Integraciones" en `Sidebar.tsx` y `AppShell.tsx`, con vista `IntegrationsView.tsx`.
- Tarjeta Power BI con interruptor Activar. Al activar, muestra la URL base y el token, con copiar y regenerar.
- Lista de feeds: nombre, red, campos, última consulta, filas, URL para copiar, vista previa de las primeras filas y borrar.
- Botón "Cómo conectarlo" con pasos para Power BI Desktop y Service.
- Opcional: descarga de archivo `.pbids` apuntando al feed.
- Criterio: activar, crear un feed, copiar la URL y abrirla en Power BI Desktop trae los datos.

## Fase 4. Agente configurable

- Nuevo `src/lib/agentConfig.mjs`: lee y valida la configuración (proveedor, modelo, clave, temperatura, contexto, documentos, redes visibles, límite de filas).
- `gemini.mjs` y `api/report.ts` leen la configuración en cada petición. Las variables de entorno quedan como valor por defecto.
- Endpoints: `GET/PUT /api/agent-config` (la clave sale enmascarada), `POST /api/agent-config/test`, `POST/DELETE /api/knowledge`.
- Nueva `AgentSettingsView.tsx` en la barra lateral, con 4 pestañas:
  - Modelo: proveedor, modelo, clave y botón "Probar".
  - Contexto: prompt editable con plantilla base y "Restaurar".
  - Base de conocimiento: subida de PDF, MD, TXT y CSV con tope de tamaño.
  - Datos: redes y tablas que puede consultar, y límite de filas.
- Criterio: cambiar el contexto altera la respuesta del agente en la siguiente pregunta, sin reiniciar.

## Fase 5. Cierre

- Actualizar `README.md` (exports, feeds, configuración del agente, variables nuevas).
- `npm test` y `npm run build` en verde. Si es viable, bajar los errores de `astro check`.
- Recorrido manual con navegador: Exportar con otra red, crear feed, abrir su URL con token, cambiar contexto del agente.

## Fase 6. Cloudflare Tunnel para verlo desde otro lugar

`cloudflared` ya está instalado (v2026.6.0). Se usa un **quick tunnel**, que no requiere cuenta ni dominio.

1. Compilar y arrancar la app en modo producción (más estable que `dev` detrás de un túnel):
   `npm run build && HOST=127.0.0.1 PORT=4321 node dist/server/entry.mjs`
2. En otra terminal: `cloudflared tunnel --url http://127.0.0.1:4321`
3. Tomar la URL `https://<algo>.trycloudflare.com` que imprime y probarla: home, Exportar, un feed `.csv` con token.
4. Cerrar el túnel con Ctrl+C al terminar.

Cuidados antes de abrirlo:
- La URL es pública y la app no tiene login. Cualquiera con el enlace ve los dashboards. Mantener el túnel abierto solo durante la revisión.
- Los datos son mock, pero la clave del modelo es real. Confirmar que ninguna ruta devuelve claves completas.
- Las rutas `/api/feeds/*.csv` ya exigen token. El resto de `/api/*` no lo exige.
- La URL del quick tunnel cambia en cada arranque. Para Power BI Service con refresco programado hace falta un túnel con nombre y dominio propio, o desplegar en un servidor.

## Riesgos y pendientes

- Power BI Service no alcanza `localhost`. La URL de los feeds debe ser pública o ir por un gateway. Hay que decidir dónde correrá la app.
- Cada proveedor de modelo distinto de Gemini puede traer peculiaridades de streaming y tool calls. Empezar con Gemini y OpenAI-compatible, y probar cada uno.
- Gestión de usuarios y login siguen fuera de alcance. Sin login, el token del feed es la única barrera.
