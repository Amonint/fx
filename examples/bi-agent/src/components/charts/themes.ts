import { DASHBOARD_COLORS } from '@/lib/dashboardColors'
import { ensureEcharts } from './echartsSetup'

let themesReady = false

export function registerOderbizThemes() {
  if (themesReady) return
  const echarts = ensureEcharts()
  const color = [...DASHBOARD_COLORS]

  echarts.registerTheme('oderbiz-light', {
    color,
    backgroundColor: 'transparent',
    textStyle: { color: '#150140' },
    legend: { textStyle: { color: '#150140' } },
    categoryAxis: {
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#475569' },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    valueAxis: {
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#475569' },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
  })

  echarts.registerTheme('oderbiz-dark', {
    color,
    backgroundColor: 'transparent',
    textStyle: { color: '#f8fafc' },
    legend: { textStyle: { color: '#f8fafc' } },
    categoryAxis: {
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#cbd5e1' },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    valueAxis: {
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#cbd5e1' },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
  })

  themesReady = true
}

export function resolveChartTheme(): 'oderbiz-light' | 'oderbiz-dark' {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) return 'oderbiz-dark'
  return 'oderbiz-light'
}
