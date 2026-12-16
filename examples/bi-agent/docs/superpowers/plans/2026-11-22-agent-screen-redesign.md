# Rediseño pantalla Agente IA: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla del agente con orbe y compositor centrados, trace de pasos reales (`tool_start`/`tool_end`), aprobación de plan y recomendaciones, con errores controlados y Geist en todo.

**Architecture:** `api/report.ts` reenvía eventos de herramienta como `step_start`/`step_end` al stream NDJSON. Un módulo puro `src/lib/agentStream.mjs` parsea líneas y acumula pasos. `AgentView` consume ese módulo y pinta `ThinkingState`, `ApprovalCard` y `RecommendationCard` en una columna centrada.

**Tech Stack:** Astro, React, Tailwind, shadcn `ui/`, `node --test`, libfx.

**Spec:** `docs/superpowers/specs/2026-11-22-agent-screen-redesign-design.md`

## Global Constraints

- Tokens existentes: `text-foreground`, `text-muted-foreground`, `bg-muted`, `bg-background`, `border-input`. Nada de `text-ink`, `bg-hover`, `rounded-card`.
- Tipografía: solo `--sans` (Geist Variable). Prohibido `fontFamily` suelto y `font-mono` salvo código SQL.
- Texto de UI en español.
- Sin emojis, sin dependencias nuevas.
- Sin tocar vistas ajenas al agente.
- Tests: `npm test` (`node --test test/*.test.mjs`).

## Review Focus

- Línea del stream con JSON inválido: se ignora, el mensaje no se rompe.
- Stream cortado sin `done`: el mensaje queda en error con "Reintentar", no en spinner eterno.
- `tool_end` con `isError`: el paso se marca fallido y se muestra.
- Respuesta 503 (sin API key) o 400: mensaje legible, no "Request failed.".
- Reporte con 0 filas: mensaje en español, sin gráfica vacía.

---

### Task 1: Módulo de stream (puro, con tests)

**Files:**
- Create: `src/lib/agentStream.mjs`
- Test: `test/agentStream.test.mjs`

**Interfaces:**
- Produces:
  - `parseStreamLine(line: string): object | null` (null si vacía o JSON inválido).
  - `applyEvent(state: AgentState, event): AgentState`, con `AgentState = {plan, conclusion, report, steps: Step[], error, done, awaitingApproval, raw}` y `Step = {id, name, status: 'running'|'done'|'error'}`.
  - `stepLabel(name: string): string`: `search_bi_catalog` -> "Consultando catálogo BI", `run_bi_query` -> "Ejecutando consulta", otro nombre -> el mismo nombre.
  - `initialAgentState(): AgentState`.

- [ ] **Step 1: Escribir tests.** Aserciones: `parseStreamLine('{bad')` es `null`; `parseStreamLine('')` es `null`; `applyEvent` con `step_start {id:'1',name:'run_bi_query'}` agrega paso `running`; con `step_end {id:'1',isError:true}` pasa a `error`, sin `isError` a `done`; `text_delta` usa `splitPlanAndConclusion` de `report.mjs` sobre `raw` acumulado; `report` guarda el reporte; `awaiting_approval` pone la bandera; `done` limpia `awaitingApproval`.
- [ ] **Step 2: Correr** `node --test test/agentStream.test.mjs`. Esperado: FAIL, módulo no existe.
- [ ] **Step 3: Implementar** las cuatro funciones. `applyEvent` es inmutable y reutiliza `splitPlanAndConclusion`.
- [ ] **Step 4: Correr** el mismo comando. Esperado: PASS.
- [ ] **Step 5: Commit** `git add src/lib/agentStream.mjs test/agentStream.test.mjs && git commit -m "Agregar módulo de stream del agente"`

### Task 2: Backend emite pasos reales

**Files:**
- Modify: `src/pages/api/report.ts` (bucle `for await`).

**Interfaces:**
- Consumes: eventos libfx `{type:'tool_start', id, name}` y `{type:'tool_end', id, name, isError}`.
- Produces: líneas NDJSON `{type:'step_start', id, name}` y `{type:'step_end', id, name, isError}`.

- [ ] **Step 1: Modificar** el bucle para reenviar ambos tipos con `write`, usando `logicalToolName` de `report.mjs` para el `name`.
- [ ] **Step 2: Verificar** con `npm run dev` y `curl -N -X POST localhost:4321/api/report -H 'content-type: application/json' -d '{"prompt":"x","plan":"p","decision":"approve"}'`. Esperado: aparecen líneas `step_start`/`step_end` antes de `report`/`done`. Requiere `GEMINI_API_KEY`; si falta, registrar que no se pudo verificar en vivo.
- [ ] **Step 3: Commit** `git add src/pages/api/report.ts && git commit -m "Emitir pasos de herramienta en el stream del agente"`

### Task 3: ThinkingState con pasos reales

**Files:**
- Modify: `src/components/ThinkingState.tsx` (reemplazar por el diseño de referencia, adaptado).

**Interfaces:**
- Consumes: `Step` y `stepLabel` de Task 1.
- Produces: `<ThinkingState steps={Step[]} working={boolean} />`.

- [ ] **Step 1: Reescribir** con la estructura de la referencia: encabezado con shimmer cuando `working` ("Analizando"), "Análisis completado" al terminar; riel vertical; filas con spinner (`running`), check (`done`) o icono de error en `text-destructive` (`error`). Sin `useSequence`, sin `VARIANTS`, sin variante Search/Coding. Auto-expandido mientras `working`, colapsado al terminar, toggle manual. Los keyframes `shimmer-text`, `fade-up`, `fade-in` se agregan en `src/index.css` si no existen.
- [ ] **Step 2: Verificar** `npm run build` sin errores de tipos.
- [ ] **Step 3: Commit** `git add src/components/ThinkingState.tsx src/index.css && git commit -m "Adaptar ThinkingState a pasos reales"`

### Task 4: ApprovalCard y RecommendationCard

**Files:**
- Modify: `src/components/ApprovalCard.tsx`
- Create: `src/components/RecommendationCard.tsx`

**Interfaces:**
- Produces:
  - `<ApprovalCard plan onApprove() onReject(feedback) busy />`: tarjeta con pie "Rechazar" (ghost) y "Aprobar y ejecutar" (primario); rechazar abre campo de comentario con "Cancelar" y "Enviar rechazo". Mismo contrato de props que hoy.
  - `<RecommendationCard options={{key, body, label, cta}[]} onAccept(key) />`: estructura de la referencia (título, cuerpo, cajón "Alternativas", pie con medidor); sin dependencias a `EntityChip`/`ValuePill`/`GlideMenu`.

- [ ] **Step 1: Reescribir** `ApprovalCard` con el estilo de la referencia, conservando el contrato de props y los textos en español.
- [ ] **Step 2: Crear** `RecommendationCard` con tokens existentes y `Button` de `ui/button`.
- [ ] **Step 3: Verificar** `npm run build`.
- [ ] **Step 4: Commit** `git add src/components/ApprovalCard.tsx src/components/RecommendationCard.tsx && git commit -m "Rediseñar ApprovalCard y agregar RecommendationCard"`

### Task 5: Orbe y layout de AgentView

**Files:**
- Create: `src/components/AgentOrb.tsx`
- Modify: `src/components/AgentView.tsx`

**Interfaces:**
- Consumes: `parseStreamLine`, `applyEvent`, `initialAgentState` (Task 1); componentes de Tasks 3 y 4.
- Produces: `<AgentOrb size?: number />` (CSS puro, gradiente radial naranja-rosa animado, respeta `prefers-reduced-motion`).

- [ ] **Step 1: `AgentOrb`:** div con gradiente radial y animación suave.
- [ ] **Step 2: `AgentView`:** reemplazar `stream()` por el bucle con `parseStreamLine`/`applyEvent`. Cada mensaje guarda `AgentState`. Un contenedor `mx-auto w-full max-w-3xl` envuelve chips, mensajes e input.
  - Estado vacío: orbe, título "¿Qué quieres saber de tus cuentas?", chips centrados pegados al input, compositor centrado verticalmente.
  - Con mensajes: orbe y título desaparecen, lista con scroll, compositor `sticky bottom-0` con el mismo ancho.
  - Mensaje agente: `ThinkingState` con `steps`, luego plan, `ApprovalCard` si `awaitingApproval`, `BiChart`, conclusión y `RecommendationCard` con opciones derivadas del reporte ("Ver tabla completa", "Exportar").
- [ ] **Step 3: Errores:** status HTTP no ok muestra `data.error` o "No se pudo conectar con el agente (código N)"; stream que termina sin `done` marca error "La conexión se cortó"; en error, botón "Reintentar" que reenvía la última pregunta.
- [ ] **Step 4: Verificar en navegador** (`npm run dev`, pestaña Agente): estado vacío centrado; clic en chip; plan; aprobar; rechazar; sin API key muestra error con "Reintentar". Capturar pantalla para confirmar alineación del input y los chips.
- [ ] **Step 5: Commit** `git add src/components/AgentOrb.tsx src/components/AgentView.tsx && git commit -m "Rediseñar layout del agente con orbe y compositor centrados"`

### Task 6: Auditoría (tipografía, gráficas, errores)

**Files:**
- Modify: `src/components/BiChart.tsx`, `src/lib/echarts-options.mjs`, `src/components/charts/echartsSetup.ts`, `src/lib/tools.mjs`, `src/pages/api/report.ts` (solo prompts), según hallazgos.
- Test: `test/bi.test.mjs` (agregar casos).

**Interfaces:**
- Consumes: nada nuevo.

- [ ] **Step 1: Tipografía.** `grep -rn "fontFamily\|font-mono\|font-serif" src` y corregir todo lo que no sea Geist; en `echartsSetup.ts` fijar `textStyle.fontFamily` al valor de `--sans`.
- [ ] **Step 2: Gráficas.** Test en `test/bi.test.mjs`: `chooseChart` con filas de fecha + número devuelve `line`; categoría + número devuelve `bar`; 1 fila y 1 número devuelve `kpi`. En `BiChart`: traducir "Visualization", "Showing X of Y rows", "No rows matched this question." y las etiquetas de `chartOptions` al español; formatear números con `toLocaleString('es')`. Revisar que los prompts de `report.ts` pidan elegir el tipo según la pregunta (serie temporal -> line, ranking -> horizontal-bar, partes del total -> pie solo con pocas categorías).
- [ ] **Step 3: Errores.** Mensajes del backend en español ("Define GEMINI_API_KEY...", "El agente no pudo responder."); 0 filas muestra aviso sin gráfica.
- [ ] **Step 4: Correr** `npm test` y `npm run build`. Esperado: PASS y build limpio.
- [ ] **Step 5: Commit** `git add -A src test && git commit -m "Auditar tipografía, gráficas y errores del agente"`

---

**Cobertura del spec:** estado vacío y layout (T5), trace real (T1-T3), aprobación y recomendaciones (T4-T5), tipografía, gráficas y errores (T6), tests (T1, T6). Revisión de Review Focus: JSON inválido y paso con error se prueban en T1; stream cortado, 503 y 0 filas se verifican en T5/T6.
