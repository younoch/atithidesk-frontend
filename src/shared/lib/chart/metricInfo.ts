import type { ChartColor, Metric } from '@/shared/lib/chart/chartData'

// The four water metrics as the charts show them: label key, unit, digits and the chart color.
export const METRIC_INFO: {
  name: Metric
  labelKey: string
  unit: string
  digits: number
  color: ChartColor
}[] = [
  { name: 'ph', labelKey: 'water.ph', unit: '', digits: 2, color: 'chart-1' },
  { name: 'temperatureC', labelKey: 'water.temperature', unit: '°C', digits: 1, color: 'chart-2' },
  { name: 'salinityPpt', labelKey: 'water.salinity', unit: 'ppt', digits: 1, color: 'chart-3' },
  { name: 'oxygenMgL', labelKey: 'water.oxygen', unit: 'mg/L', digits: 2, color: 'chart-4' },
]
