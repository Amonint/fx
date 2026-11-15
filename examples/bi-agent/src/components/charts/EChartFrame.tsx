import ReactEChartsCoreImport from 'echarts-for-react/lib/core'
import { useMemo } from 'react'
import type { EChartsOption } from 'echarts'
import { ensureEcharts } from './echartsSetup'
import { registerOderbizThemes, resolveChartTheme } from './themes'

const ReactEChartsCore = (ReactEChartsCoreImport as unknown as { default?: typeof ReactEChartsCoreImport }).default ?? ReactEChartsCoreImport

registerOderbizThemes()

type Props = {
  option: EChartsOption
  height?: number | string
  className?: string
}

export default function EChartFrame({ option, height = 320, className }: Props) {
  const echarts = ensureEcharts()
  const theme = resolveChartTheme()
  const opts = useMemo(() => option, [option])

  return (
    <ReactEChartsCore
      echarts={echarts}
      option={opts}
      theme={theme}
      notMerge
      lazyUpdate
      autoResize
      style={{ height, width: '100%' }}
      className={className}
      opts={{ renderer: 'canvas' }}
    />
  )
}
