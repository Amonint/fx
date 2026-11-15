export const corporatePalette = ['#1f6feb', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b']

function base(title) {
  return {
    color: corporatePalette,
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
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'bar', data: rows.map((row) => row[key]) })),
  }
}

export function buildLineOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
    yAxis: { type: 'value' },
    series: yKeys.map((key) => ({ name: key, type: 'line', smooth: true, data: rows.map((row) => row[key]) })),
  }
}

export function buildAreaOption(rows, xKey, yKeys, title = '') {
  return {
    ...base(title),
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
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
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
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
    xAxis: { type: 'category', data: rows.map((row) => row[xKey]) },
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
    tooltip: { position: 'top' },
    grid: { left: 80, right: 20, top: 48, bottom: 64, containLabel: true },
    xAxis: { type: 'category', data: xCategories },
    yAxis: { type: 'category', data: yCategories },
    visualMap: { min: 0, max: Math.max(...rows.map((row) => row[key]), 1), calculable: true, orient: 'horizontal', left: 'center', bottom: 0 },
    series: [{ name: key, type: 'heatmap', data: rows.map((row) => [xCategories.indexOf(row[xKey]), yCategories.indexOf(row[yField]), row[key]]) }],
  }
}

export function buildTreemapOption(rows, xKey, yKeys, title = '') {
  const key = yKeys[0]
  return {
    ...base(title),
    tooltip: { trigger: 'item' },
    series: [{ name: key, type: 'treemap', data: rows.map((row) => ({ name: String(row[xKey]), value: row[key] })) }],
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
