# Modelo de datos (Fase 2)

Todo es **sintético**: se genera persona por persona con semilla fija y termina el día en que arranca el servidor. Nada describe a una universidad real.

## De la fuente a la pregunta

1. **Conectores** (`src/lib/connectors.mjs`): cada fuente entrega filas **en su propia forma** (Meta Insights, informe GAQL de Google Ads, TikTok, LinkedIn, X y Contactos y Negocios de HubSpot).
2. **Ingesta** (`src/lib/ingest.mjs`): normaliza, deduplica personas y atribuye cada una a un anuncio.
3. **Tablas**: `pauta_diaria` (día y anuncio), `crm_leads` (una fila por persona), `fact_embudo` (persona y programa), `dim_campaign`, `dim_programa`, `dim_centro`, `dim_periodo`, `contact_id_alias`.
4. **Vistas** (`src/lib/semantic.mjs`): `pauta_crm` (día y campaña; el único cruce que no repite el gasto) y `ritmo_cierre`.

### Contrato de conector

Un conector expone `id`, `status()` y `pull({ since, until, cursor })`, que devuelve `{ rows, cursor, pulledAt }`. Un conector real solo tiene que pasar `assertContract(conector, { since, until })`, la misma prueba que pasan los simulados: forma de la fuente, fechas dentro del rango, impresiones ≥ clics ≥ leads y claves sin repetir. Los simulados responden en el momento; `assertContract` ya admite un `pull` asíncrono, pero la carga inicial (`database.mjs`) es síncrona y habrá que cambiarla con el primer conector real.

## Cruce y atribución

- **Persona**: contactos que comparten ID de lead de la plataforma, ID de clic, correo normalizado o teléfono en formato E.164. Nombre, correo y teléfono solo se usan para esto: **no se guardan** en las tablas que se consultan. La cédula no se importa.
- **Anuncio**, en este orden: `ad_id`, `campaign_id`, `utm_id` y, como último recurso, nombre normalizado (minúsculas y espacios; las tildes **sí** distinguen). El cruce por nombre se marca como débil (`match_method = 'nombre'`).
- **Sin atribución**: tiene fila propia. Un nombre que no cruza se conserva tal cual para verlo en Cruce.
- **Cobertura visible**: Panel y Cruce muestran gasto cruzado, personas con cruce débil, sin atribución y gasto no rastreable por red y motivo.

## Métricas (una sola definición, `src/lib/metrics.mjs`)

| Métrica | Definición |
|---|---|
| CPL de la red | gasto de filas que reportan leads / leads de la red |
| Costo por lead CRM | gasto atribuible / personas |
| Costo por lead calificado | gasto atribuible / personas `marketingqualifiedlead` o más |
| Costo por postulante | gasto atribuible / personas con postulación enviada |
| Costo por matrícula | gasto atribuible / personas matriculadas (cohorte por fecha de ingreso del lead) |
| Conversión clic a lead | leads de la red / clics, en filas que reportan leads |
| Conversión lead a matrícula | personas matriculadas / personas |
| Tasa de contacto | personas contactadas / personas |
| Cobertura de gasto | gasto atribuible / gasto total |
| CTR (%), CPC, CPM, frecuencia | clics / impresiones; gasto / clics; gasto × 1000 / impresiones; impresiones / alcance |

*Atribuible*: la campaña tiene gasto y al menos un lead en el CRM. Los totales de la institución cuentan personas; las cifras por programa cuentan postulaciones (`fact_embudo`) y no suman lo mismo.

## Supuestos [S] a confirmar con la universidad

Todos están en `src/lib/universidad.mjs`.

- Atribución al último contacto pagado antes de postular, con ventana de 90 días.
- Cierres de admisión en abril y octubre (día 15); metas y presupuesto por periodo.
- Una cohorte madura a los 45 días; muestra mínima de 30 calificados para recomendar presupuesto.
- No son leads los correos de prueba, de personal o con `+test@`.
- Pipeline `admisiones`, sus etapas y qué estados cuentan como contactado o calificado.
- Centros, ciudades, zonas, programas y el mapeo de campañas.

## Historias sembradas (`STORIES`)

Lead barato que no matricula (display de sorteo de becas); CPL que sube por caída de CTR en la campaña de pregrado; corte de seguimiento en la búsqueda de Maestría en Educación; el Centro Guayaquil casi no contacta.

## El asistente y sus cifras

- Cada pregunta de la demo recibe la consulta verificada que le corresponde (`matchVerifiedQuery`); la de «por qué cambió el CPL» la ejecuta el servidor, porque el modelo no armaba bien la descomposición.
- Si el modelo responde sin haber ejecutado ninguna consulta, su respuesta se descarta y se le pide una vez más (probado con un modelo falso en `test/seguridad.test.mjs`). Esto no comprueba que cada número del texto salga de las filas: la tabla del reporte es la fuente.

## Límites

- No hay `dim_fecha`: las fechas se calculan con SQL y `period.mjs`.
- La supresión de grupos de menos de 5 personas y la auditoría de consultas del agente quedan para la Fase 3.
- La base se genera al arrancar (unos 8 segundos la primera vez).
- La negativa a entregar datos personales usa una expresión estrecha antes del modelo; la garantía real es que esos datos no están en la base consultable.

## Cambios del desglose completo

### Jerarquía y cruce
- Cada red entrega cuenta, campaña, conjunto y anuncio. Meta tiene dos cuentas (partición por nivel: posgrados en `act_1234567891`, el resto en `act_1234567890`; el mock de la Graph API sigue sirviendo solo la primera), Google tiene dos y TikTok, LinkedIn y X una.
- `crm_leads` guarda `adset_id` (no se deduce) además de `campaign_id` y `ad_id`. Las filas «Sin conjunto identificado» y «Sin anuncio identificado» recogen a quienes el CRM atribuye a la campaña sin ese dato, de modo que los hijos suman al padre.
- X y LinkedIn generan leads en el CRM con los identificadores del anuncio. Lo que queda sin leads son campañas de marca o video, a propósito: es el caso de demostración de gasto que no se puede rastrear.

### Tablas nuevas o ampliadas
- `crm_campaigns` y `crm_touches`: campañas de HubSpot (correo, WhatsApp, asesor, eventos) y a quién llegaron. Solo se ve lo registrado en HubSpot.
- `crm_leads` suma `original_source`, `advisor`, `form`, `loss_reason`, `first_contact_hours` y las fechas de cada etapa.
- `dim_meta`: metas de la métrica final por periodo y por una dimensión genérica (`dimension` es una columna de `crm_leads`, `valor` uno de sus valores). Agregar una dimensión es agregar una entrada en `GOAL_DIMENSIONS` de `src/lib/universidad.mjs`.
- `dim_campaign.mapping_source`: `manual`, `inferido del nombre` o `editado`. Las ediciones se guardan en el almacén de la app (`campaign_mapping`) y se reaplican cada vez que se generan los datos.
- Las etiquetas de la métrica final y de las etapas salen de `LABELS` en `src/lib/universidad.mjs`.

### Madurez de cohortes
- `MATURITY_DAYS` es 45. El generador hace que ninguna etapa ocurra más de 45 días después del ingreso, con 45 días de gracia tras el cierre del periodo para admisión y matrícula, así que una cohorte con 45 días ya es comparable. Las cohortes más jóvenes se rotulan «provisional» y nunca se leen como caída.

### Atribución
- Oficial: último contacto pagado antes de postular, dentro de 90 días. El primer contacto pagado queda como vista secundaria (`first_campaign_name`).
- «Calificado» es la etapa SQL de HubSpot o una posterior.
- Las fichas de lead son seudónimos (`L-00012`): sin nombre, correo ni teléfono.

### Rutas
- Panel (periodo académico por defecto) y Campañas (últimos 90 días) abren con su periodo; el periodo elegido en otra área no cambia el del Panel.
- Campañas tiene Pauta en redes, Embudo y cohortes y Campañas CRM. Orgánico (Instagram) vive en `#/organico`, enlazado desde Datos › Fuentes. `#/admisiones` redirige a Embudo y cohortes.
