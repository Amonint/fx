export const corporatePalette = ['#d91480', '#56048c', '#150140', '#f2b441', '#e86e53', '#64748b']

// ponytail: category axes with many points (daily timeseries) need interval/rotation or labels overlap into an unreadable smear.
function categoryAxisLabel(count) {
  if (count <= 15) return { interval: 0 }
  return { interval: 'auto', rotate: 45 }
}

function base(title) {
  return {
    color: corporatePalette,
    textStyle: { fontFamily: "'Geist Variable', system-ui, sans-serif" },
    title: { text: title, left: 'left', textStyle: { fontSize: 14 } },
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    toolbox: { feature: { saveAsImage: {} } },
    grid: { left: 40, right: 20, top: 48, bottom: 48, containLabel: true },
  }
}

export function buildBarOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'bar', data: rows.map((row) => row[key]) })),
  }
}

export function buildLineOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'line', smooth: true, data: rows.map((row) => row[key]) })),
  }
}

export function buildAreaOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'line', smooth: true, areaStyle: { opacity: 0.18 }, data: rows.map((row) => row[key]) })),
  }
}

export function buildPieOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  return {
    ...base(title),
    tooltip: { trigger: 'item' },
    series: [{ name: key, type: 'pie', radius: '65%', data: rows.map((row) => ({ name: String(row[xKey]), value: row[key] })) }],
  }
}

export function buildStackedBarOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'bar', stack: 'total', data: rows.map((row) => row[key]) })),
  }
}

export function buildHorizontalBarOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    yAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
    xAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'bar', data: rows.map((row) => row[key]) })),
  }
}

export function buildDualAxisLineOption(rows, xKey, yKeys, title = '') {
  const [left, right] = yKeys
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: [{ type: 'value', name: left }, { type: 'value', name: right }],
    series: [
      { name: left, type: 'line', smooth: true, yAxisIndex: 0, data: rows.map((row) => row[left]) },
      ...(right ? [{ name: right, type: 'line', smooth: true, yAxisIndex: 1, data: rows.map((row) => row[right]) }] : []),
    ],
  }
}

export function buildScatterOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  return {
    ...base(title),
    tooltip: { trigger: 'item' },
    xAxis: { type: 'value', name: xKey },
    yAxis: { type: 'value', name: key },
    series: [{ name: key, type: 'scatter', symbolSize: 10, data: rows.map((row) => [row[xKey], row[key]]) }],
  }
}

export function buildFunnelOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  return {
    ...base(title),
    tooltip: { trigger: 'item' },
    series: [{ name: key, type: 'funnel', left: '10%', width: '80%', sort: 'descending', data: rows.map((row) => ({ name: String(row[xKey]), value: row[key] })) }],
  }
}

export function buildHeatmapOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  const xCategories = [...new Set(rows.map((row) => row[xKey]))]
  const yField = Object.keys(rows[0] || {}).find((field) => field !== xKey && field !== key) || xKey
  const yCategories = [...new Set(rows.map((row) => row[yField]))]
  return {
    ...base(title),
    // ponytail: legend from base() shows a meaningless single "key" swatch here — color is already explained by visualMap.
    legend: { show: false },
    tooltip: { position: 'top' },
    grid: { left: 80, right: 20, top: 48, bottom: 64, containLabel: true },
    xAxis: { type: 'category', data: xCategories, axisLabel: { interval: 0, width: 110, overflow: 'break' } },
    yAxis: { type: 'category', data: yCategories },
    visualMap: { min: 0, max: Math.max(...rows.map((row) => row[key]), 1), calculable: true, orient: 'horizontal', left: 'center', bottom: 0 },
    series: [{ name: key, type: 'heatmap', data: rows.map((row) => [xCategories.indexOf(row[xKey]), yCategories.indexOf(row[yField]), row[key]]) }],
  }
}

export function buildTreemapOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  return {
    ...base(title),
    // ponytail: legend from base() shows a meaningless single "key" swatch, and the breadcrumb just repeats the title — both are noise on a flat (non-drilldown) treemap.
    legend: { show: false },
    tooltip: { trigger: 'item' },
    series: [{ name: key, type: 'treemap', breadcrumb: { show: false }, data: rows.map((row) => ({ name: String(row[xKey]), value: row[key] })) }],
  }
}

export function buildOption(report) {
  const { chart, rows, xKey, yKeys, title } = report
  if (chart === 'bar') return buildBarOption(rows, xKey, yKeys, title)
  if (chart === 'line') return buildLineOption(rows, xKey, yKeys, title)
  if (chart === 'area') return buildAreaOption(rows, xKey, yKeys, title)
  if (chart === 'pie') return buildPieOption(rows, xKey, yKeys, title)
  if (chart === 'stacked-bar') return buildStackedBarOption(rows, xKey, yKeys, title)
  if (chart === 'horizontal-bar') return buildHorizontalBarOption(rows, xKey, yKeys, title)
  if (chart === 'dual-axis-line') return buildDualAxisLineOption(rows, xKey, yKeys, title)
  if (chart === 'scatter') return buildScatterOption(rows, xKey, yKeys, title)
  if (chart === 'funnel') return buildFunnelOption(rows, xKey, yKeys, title)
  if (chart === 'heatmap') return buildHeatmapOption(rows, xKey, yKeys, title)
  if (chart === 'treemap') return buildTreemapOption(rows, xKey, yKeys, title)
  return null
}

// ---- Gráficos curados por pregunta de negocio ----
const money = (v) => `$${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const OK = '#2f9e6b'
const BAD = '#d6453d'
const WARN = '#f2b441'

// Barras horizontales coloreadas contra un objetivo (verde si cumple, rojo si lo supera). Menor es mejor (CPL).
export function buildTargetBarOption(rows, nameKey, valueKey, targetKey, title = '', fmt = money) {
  const sorted = [...rows].sort((a, b) => b[valueKey] - a[valueKey])
  return {
    ...base(title),
    legend: { show: false },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: fmt },
    yAxis: { type: 'category', data: sorted.map((r) => r[nameKey]) },
    xAxis: { type: 'value' },
    series: [{
      type: 'bar',
      data: sorted.map((r) => ({ value: r[valueKey], itemStyle: { color: r[valueKey] <= r[targetKey] ? OK : r[valueKey] <= r[targetKey] * 1.3 ? WARN : BAD } })),
      label: { show: true, position: 'right', formatter: ({ value }) => fmt(value) },
    }],
  }
}

// Dos series diarias con ejes distintos (inversión barras + CPL línea).
export function buildSpendCplOption(rows, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((r) => r.date), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: [{ type: 'value', name: 'Inversión' }, { type: 'value', name: 'CPL' }],
    series: [
      { name: 'Inversión', type: 'bar', yAxisIndex: 0, data: rows.map((r) => r.spend) },
      { name: 'CPL', type: 'line', smooth: true, yAxisIndex: 1, showSymbol: false, data: rows.map((r) => r.cpl) },
    ],
  }
}

// Inversión acumulada contra ritmo lineal esperado hasta el final del periodo.
export function buildPacingOption(rows, title = '') {
  const total = rows.length ? rows[rows.length - 1].cumulative : 0
  const n = rows.length || 1
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((r) => r.date), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: { type: 'value' },
    series: [
      { name: 'Acumulado', type: 'line', smooth: true, areaStyle: { opacity: 0.18 }, showSymbol: false, data: rows.map((r) => r.cumulative) },
      { name: 'Ritmo lineal', type: 'line', lineStyle: { type: 'dashed' }, showSymbol: false, data: rows.map((_, i) => Math.round((total * (i + 1)) / n)) },
    ],
  }
}

// Embudo con tasa de paso entre etapas en la etiqueta.
export function buildFunnelRateOption(rows, title = '') {
  return {
    ...base(title),
    legend: { show: false },
    tooltip: { trigger: 'item' },
    series: [{
      type: 'funnel', left: '10%', width: '80%', sort: 'none', minSize: '12%', gap: 4,
      label: { formatter: ({ name, value, dataIndex }) => {
        const prev = rows[dataIndex - 1]?.value
        return `${name}: ${Number(value).toLocaleString()}${prev ? ` (${((value / prev) * 100).toFixed(1)}%)` : ''}`
      } },
      data: rows.map((r) => ({ name: String(r.stage), value: r.value })),
    }],
  }
}

// Dispersión gasto vs CPL con línea de objetivo y zonas (escalar / vigilar / pausar).
export function buildQuadrantScatterOption(rows, title = '') {
  const spendMid = rows.length ? [...rows].map((r) => r.spend).sort((a, b) => a - b)[Math.floor(rows.length / 2)] : 0
  const targets = rows.map((r) => r.targetCpl).filter(Boolean)
  const target = targets.length ? targets.reduce((a, b) => a + b, 0) / targets.length : 0
  const color = (r) => (r.cpl <= r.targetCpl ? OK : r.cpl <= r.targetCpl * 1.3 ? WARN : BAD)
  return {
    ...base(title),
    legend: { show: false },
    tooltip: { trigger: 'item', formatter: (p) => `${p.data.name}<br/>Inversión ${money(p.data.value[0])}<br/>CPL ${money(p.data.value[1])} (objetivo ${money(p.data.target)})` },
    grid: { left: 40, right: 24, top: 48, bottom: 56, containLabel: true },
    xAxis: { type: 'value', name: 'Inversión', nameLocation: 'middle', nameGap: 28 },
    yAxis: { type: 'value', name: 'CPL' },
    series: [{
      type: 'scatter', symbolSize: 12,
      data: rows.filter((r) => r.leads > 0).map((r) => ({ name: r.adName, target: r.targetCpl, value: [r.spend, r.cpl], itemStyle: { color: color(r) } })),
      markLine: { silent: true, symbol: 'none', lineStyle: { type: 'dashed' }, data: [{ yAxis: target, name: 'objetivo' }, { xAxis: spendMid, name: 'mediana' }] },
    }],
  }
}

// Pirámide: hombres a la izquierda, mujeres a la derecha, por rango de edad.
export function buildPyramidOption(rows, title = '', fmt = (v) => Number(v).toLocaleString()) {
  return {
    ...base(title),
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v) => fmt(Math.abs(v)) },
    xAxis: { type: 'value', axisLabel: { formatter: (v) => fmt(Math.abs(v)) } },
    yAxis: { type: 'category', data: rows.map((r) => r.age), axisTick: { show: false } },
    series: [
      { name: 'Hombres', type: 'bar', stack: 'p', data: rows.map((r) => -r.male) },
      { name: 'Mujeres', type: 'bar', stack: 'p', data: rows.map((r) => r.female) },
    ],
  }
}

// Barras agrupadas con dos métricas (ej. CPL y CTR por plataforma) en ejes separados.
export function buildBarLineOption(rows, nameKey, barKey, lineKey, barName, lineName, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((r) => r[nameKey]), axisLabel: categoryAxisLabel(rows.length) },
    yAxis: [{ type: 'value', name: barName }, { type: 'value', name: lineName }],
    series: [
      { name: barName, type: 'bar', data: rows.map((r) => r[barKey]) },
      { name: lineName, type: 'line', yAxisIndex: 1, data: rows.map((r) => r[lineKey]) },
    ],
  }
}

// Barras apiladas por etapa (leads → conversaciones → compras) por categoría.
export function buildGroupedBarOption(rows, nameKey, series, title = '') {
  return {
    ...base(title),
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'category', data: rows.map((r) => r[nameKey]), axisLabel: { interval: 0, width: 110, overflow: 'break' } },
    yAxis: { type: 'value' },
    series: series.map(({ key, name }) => ({ name, type: 'bar', data: rows.map((r) => r[key]) })),
  }
}

// Barras con una línea de referencia (ej. ROAS contra 1.0).
export function buildReferenceBarOption(rows, nameKey, valueKey, ref, title = '', fmt = (v) => Number(v).toFixed(2)) {
  return {
    ...base(title),
    legend: { show: false },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: fmt },
    xAxis: { type: 'category', data: rows.map((r) => r[nameKey]), axisLabel: { interval: 0, width: 110, overflow: 'break' } },
    yAxis: { type: 'value' },
    series: [{
      type: 'bar',
      data: rows.map((r) => ({ value: r[valueKey], itemStyle: { color: r[valueKey] >= ref ? OK : BAD } })),
      label: { show: true, position: 'top', formatter: ({ value }) => fmt(value) },
      markLine: { silent: true, symbol: 'none', lineStyle: { type: 'dashed' }, data: [{ yAxis: ref, name: 'equilibrio' }] },
    }],
  }
}

// Heatmap anuncio x ranking (ABOVE=3, AVERAGE=2, BELOW=1).
export function buildRankingHeatmapOption(rows, title = '') {
  const cols = [['quality_ranking', 'Calidad'], ['engagement_rate_ranking', 'Interacción'], ['conversion_rate_ranking', 'Conversión']]
  const score = (v = '') => (v.startsWith('ABOVE') ? 3 : v.startsWith('AVERAGE') ? 2 : v.startsWith('BELOW') ? 1 : 0)
  const label = ['Sin dato', 'Debajo', 'Promedio', 'Arriba']
  return {
    ...base(title),
    legend: { show: false },
    tooltip: { position: 'top', formatter: (p) => `${rows[p.value[1]].adName} · ${cols[p.value[0]][1]}: ${label[p.value[2]]}` },
    xAxis: { type: 'category', data: cols.map(([, n]) => n) },
    yAxis: { type: 'category', data: rows.map((r) => r.adName) },
    visualMap: { type: 'piecewise', orient: 'horizontal', left: 'center', bottom: 0, pieces: [{ value: 1, label: 'Debajo', color: BAD }, { value: 2, label: 'Promedio', color: WARN }, { value: 3, label: 'Arriba', color: OK }] },
    series: [{ type: 'heatmap', data: rows.flatMap((r, y) => cols.map(([k], x) => [x, y, score(r[k])])) }],
  }
}
