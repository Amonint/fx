# Rediseño de la pantalla del Agente IA

## Intención
Pantalla del agente más clara y confiable. Los componentes de referencia del usuario (`ThinkingState`, `ApprovalCard`, `RecommendationCard`) viven dentro del flujo real para poder probarlos. El usuario envía ejemplos de forma incremental.

## Metas
- Estado vacío: orbe + título + chips pegados al input, todo centrado (referencia imagen 2).
- Con mensajes: una columna centrada de ancho máximo; chips, mensajes e input comparten el mismo borde. Compositor fijo abajo.
- `ThinkingState` muestra pasos reales del backend.
- `ApprovalCard` adaptado al plan (aprobar / rechazar con comentario).
- `RecommendationCard` tras la conclusión, con acciones sugeridas.
- Geist en todo, sin fuentes sueltas.
- Gráficas coherentes con el negocio (auditoría).
- Sin errores silenciosos: carga, fallo de red, línea mala en el stream, tool con error.

## No metas
- No reescribir el motor del agente ni cambiar el flujo plan -> aprobación -> ejecución.
- No agregar dependencias.
- No tocar otras vistas.

## Enfoque elegido: A (eventos reales)
Descartadas: B (timers falsos, miente al fallar), C (pasos gruesos, poca auditoría).

- `api/report.ts`: dentro del `for await`, reenviar `tool_start` y `tool_end` como `{type:'step_start'|'step_end', id, name, isError}`. Nombres mapeados a etiquetas en español en el cliente.
- `AgentView`: acumula `steps[]` por mensaje; parseo del stream tolerante (try/catch por línea).
- `ThinkingState`: recibe `steps` reales; conserva animación, shimmer y expand/collapse del original; quita timers y textos demo. Fase plan sin tools: pasos "Interpretando pregunta", "Redactando plan" derivados de `text_delta`.
- Clases del original (`text-ink`, `bg-hover`, `rounded-card`...) se mapean a los tokens existentes (`text-foreground`, `text-muted-foreground`, `bg-muted`, etc.).
- Orbe: componente CSS (gradiente radial animado), sin imagen.

## Auditoría
- Gráficas: revisar que `chooseChart` y prompts del agente elijan tipo según la pregunta (serie temporal = line, comparación = bar, etc.); etiquetas y unidades en español; moneda y % formateados; `BiChart` sin textos en inglés.
- Tipografía: grep de `font-` y `style` con `fontFamily`; todo hereda `--sans` (Geist).
- Errores: estados explícitos para fetch fallido, 503 sin API key, stream cortado, tool con error, 0 filas; botón "Reintentar".

## Verificación
- Corre en dev server y ejercita: estado vacío, chip, plan, aprobar, rechazar, error (sin key), reporte con gráfica.
- Test de `node --test` para el mapeo de eventos y el parseo tolerante.

## Para el constructor (mis decisiones)
- `RecommendationCard` arranca con datos derivados del reporte (p. ej. "Ver tabla completa", "Exportar"); si el usuario manda otro contenido, se ajusta.
- Se conserva el input actual (`AIChatInput`), solo se reubica y se alinea.
- Alcance excluye `ConnectionsView` y demás.
