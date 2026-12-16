# Seguridad: qué está protegido y cómo publicar

## Sin `BI_AUTH=1` solo se atiende desde este equipo

El valor por defecto de la demo no cambia: sin login hay acceso completo. Por eso el servidor responde 403 a cualquier petición que no venga de `localhost`: otra IP, otro `Host`, o cabeceras de proxy o túnel (`X-Forwarded-For`, `Forwarded`, `CF-Connecting-IP`, etc.). `npm run dev` y `npm run preview` se niegan además a arrancar con `--host`.

La única excepción son los feeds de Power BI (`GET /api/feeds/:id` y `/api/feeds/unificado`), que siempre exigen su token.

Un proxy que reescriba el `Host` a `localhost` y no añada cabeceras de reenvío es indistinguible de una petición local. No configures el túnel así.

## Publicar el feed de Power BI

Para publicar **solo los feeds**, sin exponer la aplicación:

1. En el equipo, abre la aplicación en `localhost`, activa la integración con Power BI y copia el token.
2. `npm run build && node dist/server/entry.mjs` (escucha en `localhost:4321`).
3. Abre un túnel HTTPS a ese puerto, por ejemplo `cloudflared tunnel --url http://localhost:4321`. Fuera de los feeds, todo responde 403.
4. En Power BI: `Obtener datos > Web` con `https://<host-del-túnel>/api/feeds/unificado` y el token en la cabecera `Authorization: Bearer <token>` (preferible a `?token=`, que queda en los registros).

## Publicar la aplicación completa

1. Arranca con `BI_AUTH=1` sobre el servidor compilado, nunca con `astro dev` (el servidor de desarrollo entrega archivos del proyecto sin pasar por el login).
2. **Crea el primer administrador desde `localhost` antes de publicar**: mientras no exista ninguno, quien llegue primero puede crearlo.
3. Pon HTTPS por delante.

## El asistente

- El SQL del modelo se ejecuta en un proceso aparte, sobre una base en memoria que solo contiene las tablas del catálogo que permiten el usuario y la configuración. A los 10 segundos se mata el proceso.
- De cada tabla solo se copian las columnas documentadas en `__bi_columns`, y se excluyen las de nombre, correo, teléfono, documento, dirección y nacimiento aunque estén documentadas. El filtro va por el nombre de la columna: **no documentes columnas con texto libre** (notas, observaciones), porque su contenido sí llegaría al modelo.
- Los datos personales del CRM sintético solo se usan en la ingesta para deduplicar; las tablas consultables no tienen esas columnas. Un pedido de correos, teléfonos, cédulas o nombres se niega antes de llamar al modelo.
- Una respuesta del modelo con resultados pero sin ninguna consulta ejecutada se descarta: se le pide una vez más y, si insiste, la pantalla muestra un error. No se comprueba cada número del texto; la tabla del reporte es la fuente.
- Las preguntas conocidas reciben su consulta verificada (`src/lib/semantic.mjs`); la del cambio del CPL la ejecuta el servidor.
- Al proveedor del modelo van como máximo 50 filas por consulta y 200 caracteres por texto. La pantalla conserva la vista previa configurada. El contexto del negocio, los documentos y las memorias se envían tal como se escribieron.
- El plan que se aprueba es el que guardó el servidor, vale una vez y para su pregunta. Los planes pendientes se pierden al reiniciar.
- La clave del modelo se olvida al cambiar de proveedor o de URL base. Se guarda **sin cifrar** en `.data/app.sqlite`.
