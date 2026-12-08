export interface SensorData {
  distance: number
  ph: number
  tds: number
  temperature: number
  relais?: boolean
  timestamp?: string
}

export type PumpMode = 'Auto' | 'Handmatig'

export interface PumpState {
  isRunning: boolean
  mode: PumpMode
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

export interface DeviceSettingsPayload extends DashboardSettings {
  deviceId?: string
  pumpMode: PumpMode
  pumpIntervalMin: number
  pumpDurationSec: number
  updatedAt?: string
}

export type PumpCommandAction = 'START' | 'STOP' | 'SET_MODE'

export interface PumpCommandPayload {
  action: PumpCommandAction
  mode: PumpMode
}

export interface HistoryRecord {
  time: string
  timestamp?: string
  device: string
  temperature: number
  ph: number
  tds: number
  distance: number
  pumpRunning: boolean
}

export type UserRole = 'Admin' | 'Grower' | 'Viewer'

export interface AuthState {
  isAuthenticated: boolean
  username: string
  fullName?: string
  email?: string
  roles: UserRole[]
  primaryRole: UserRole
  canControl: boolean
  canManageConnection: boolean
  tokenPreview: string
  keycloakUrl: string
  realm: string
  clientId: string
  tokenExpiresAt?: string
}

export interface DashboardLog {
  time: string
  message: string
  type: 'info' | 'warn' | 'error'
}

export interface ChartHistory {
  labels: string[]
  temp: number[]
  ph: number[]
}

export type FeedbackType = 'info' | 'success' | 'warn' | 'error'
