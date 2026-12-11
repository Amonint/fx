import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildTargetBarOption, buildPacingOption, buildFunnelRateOption, buildQuadrantScatterOption,
  buildPyramidOption, buildReferenceBarOption, buildRankingHeatmapOption,
} from '../src/lib/echarts-options.mjs'

test('barras vs objetivo: verde si cumple, rojo si pasa 30%', () => {
  const o = buildTargetBarOption([{ n: 'a', v: 8, t: 10 }, { n: 'b', v: 20, t: 10 }], 'n', 'v', 't')
  const colors = Object.fromEntries(o.yAxis.data.map((n, i) => [n, o.series[0].data[i].itemStyle.color]))
  assert.notEqual(colors.a, colors.b)
})

test('pacing: ritmo lineal termina en el total acumulado', () => {
  const o = buildPacingOption([{ date: 'd1', cumulative: 10 }, { date: 'd2', cumulative: 40 }])
  assert.equal(o.series[1].data.at(-1), 40)
})

test('embudo: etiqueta incluye tasa de paso', () => {
  const rows = [{ stage: 'A', value: 100 }, { stage: 'B', value: 25 }]
  const label = buildFunnelRateOption(rows).series[0].label.formatter({ name: 'B', value: 25, dataIndex: 1 })
  assert.match(label, /\(25 %\)/)
})

test('cuadrantes: markLine con objetivo y mediana', () => {
  const o = buildQuadrantScatterOption([{ adName: 'x', spend: 10, cpl: 5, targetCpl: 6, leads: 2 }, { adName: 'y', spend: 20, cpl: 9, targetCpl: 6, leads: 3 }])
  assert.equal(o.series[0].markLine.data.length, 2)
})

test('pirámide: hombres en negativo', () => {
  const o = buildPyramidOption([{ age: '18-24', male: 5, female: 7 }])
  assert.equal(o.series[0].data[0], -5)
})

test('ROAS: línea de equilibrio y color por umbral', () => {
  const o = buildReferenceBarOption([{ n: 'a', r: 0.5 }, { n: 'b', r: 2 }], 'n', 'r', 1)
  assert.notEqual(o.series[0].data[0].itemStyle.color, o.series[0].data[1].itemStyle.color)
})

test('heatmap de rankings convierte ABOVE/AVERAGE/BELOW a 3/2/1', () => {
  const o = buildRankingHeatmapOption([{ adName: 'x', quality_ranking: 'ABOVE_AVERAGE', engagement_rate_ranking: 'AVERAGE', conversion_rate_ranking: 'BELOW_AVERAGE_20' }])
  assert.deepEqual(o.series[0].data.map((d) => d[2]), [3, 2, 1])
})
