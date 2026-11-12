export interface SensorData {
  distance: number
  ph: number
  tds: number
  temperature: number
}

export interface PumpState {
  isRunning: boolean
  mode: 'Auto' | 'Handmatig'
  intervalMin: number
  durationSec: number
}

export interface DashboardSettings {
  minPh: number
  maxPh: number
  targetTemp: number
  minTds: number
  minWaterDistance: number
}

export interface HistoryRecord {
  time: string
  device: string
  temperature: number
  ph: number
  tds: number
  distance: number
  pumpRunning: boolean
}

export interface AuthState {
  isAuthenticated: boolean
  username: string
  tokenPreview: string
}

export interface DashboardLog {
  time: string
  message: string
  type: string
}

export interface ChartHistory {
  labels: string[]
  temp: number[]
  ph: number[]
}
