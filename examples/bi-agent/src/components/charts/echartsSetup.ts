import * as echarts from 'echarts/core'
import { BarChart, FunnelChart, HeatmapChart, LineChart, PieChart, ScatterChart, TreemapChart } from 'echarts/charts'
import {
  DatasetComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

let ready = false

export function ensureEcharts(): typeof echarts {
  if (!ready) {
    echarts.use([
      BarChart,
      LineChart,
      PieChart,
      ScatterChart,
      HeatmapChart,
      FunnelChart,
      TreemapChart,
      GridComponent,
      TooltipComponent,
      LegendComponent,
      MarkAreaComponent,
      MarkLineComponent,
      TitleComponent,
      DatasetComponent,
      DataZoomComponent,
      VisualMapComponent,
      ToolboxComponent,
      CanvasRenderer,
    ])
    ready = true
  }
  return echarts
}
