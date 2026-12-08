import axios from 'axios'
import type {
  DeviceSettingsPayload,
  HistoryRecord,
  PumpCommandPayload,
  PumpMode,
  SensorData,
} from '../types/dashboard'

const REQUEST_TIMEOUT_MS = 5000

const normalizeBaseUrl = (baseUrl: string): string => baseUrl.trim().replace(/\/+$/, '')

const buildHeaders = (token?: string): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

const toSafeNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const mmToCm = (mm: number): number => Math.round((mm / 10) * 10) / 10
const cmToMm = (cm: number): number => Math.round(cm * 10)

const toOptionalBoolean = (value: unknown): boolean | undefined => {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'true' || normalized === '1' || normalized === 'aan' || normalized === 'on') {
      return true
    }
    if (normalized === 'false' || normalized === '0' || normalized === 'uit' || normalized === 'off') {
      return false
    }
  }
  return undefined
}

const unwrapRecord = (raw: unknown): Record<string, unknown> | null => {
  if (!raw) return null
  if (Array.isArray(raw)) {
    const first = raw[0]
    return first && typeof first === 'object' ? (first as Record<string, unknown>) : null
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    if (obj.found === false) return null
    if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      return obj.data as Record<string, unknown>
    }
    return obj
  }
  return null
}

export const formatRecordTime = (timestamp?: string): string => {
  if (!timestamp) {
    return new Date().toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) {
    return timestamp
  }
  return date.toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export const parseSensorData = (raw: unknown): SensorData | null => {
  const record = unwrapRecord(raw)
  if (!record) return null

  const hasAnySensorField =
    record.temperature !== undefined ||
    record.ph !== undefined ||
    record.tds !== undefined ||
    record.distance !== undefined

  if (!hasAnySensorField) return null

  const relais = toOptionalBoolean(record.relais ?? record.pumpRunning ?? record.relay)
  const timestamp =
    typeof record.timestamp === 'string'
      ? record.timestamp
      : typeof record.receivedAt === 'string'
        ? record.receivedAt
        : undefined

  return {
    temperature: toSafeNumber(record.temperature, 0),
    ph: toSafeNumber(record.ph, 0),
    tds: toSafeNumber(record.tds, 0),
    distance: mmToCm(toSafeNumber(record.distance, 0)),
    ...(relais !== undefined ? { relais } : {}),
    ...(timestamp ? { timestamp } : {}),
  }
}

export const fetchLatestSensorData = async (
  baseUrl: string,
  deviceId: string,
  token?: string,
): Promise<SensorData | null> => {
  const url = `${normalizeBaseUrl(baseUrl)}/api/sensors/${encodeURIComponent(deviceId)}`
  const response = await axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: buildHeaders(token),
  })
  return parseSensorData(response.data)
}

export const fetchSensorHistory = async (
  baseUrl: string,
  deviceId: string,
  limit = 30,
  token?: string,
): Promise<HistoryRecord[]> => {
  const url = `${normalizeBaseUrl(baseUrl)}/api/history/${encodeURIComponent(deviceId)}`
  const response = await axios.get(url, {
    params: { limit },
    timeout: REQUEST_TIMEOUT_MS,
    headers: buildHeaders(token),
  })

  const rawList = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.data?.records)
      ? response.data.records
      : []

  const parsed: HistoryRecord[] = []
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const timestamp =
      typeof rec.timestamp === 'string'
        ? rec.timestamp
        : typeof rec.receivedAt === 'string'
          ? rec.receivedAt
          : undefined
    const pumpRunning = toOptionalBoolean(rec.relais ?? rec.pumpRunning ?? rec.relay) ?? false

    parsed.push({
      time: formatRecordTime(timestamp),
      timestamp,
      device: typeof rec.deviceId === 'string' ? rec.deviceId : deviceId,
      temperature: toSafeNumber(rec.temperature, 0),
      ph: toSafeNumber(rec.ph, 0),
      tds: toSafeNumber(rec.tds, 0),
      distance: mmToCm(toSafeNumber(rec.distance, 0)),
      pumpRunning,
    })
  }

  return parsed
}

const parsePumpMode = (value: unknown): PumpMode | undefined => {
  if (value === 'Auto' || value === 'Handmatig') return value
  return undefined
}

export const fetchDeviceSettings = async (
  baseUrl: string,
  deviceId: string,
  token?: string,
): Promise<Partial<DeviceSettingsPayload> | null> => {
  const url = `${normalizeBaseUrl(baseUrl)}/api/settings/${encodeURIComponent(deviceId)}`
  const response = await axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: buildHeaders(token),
  })

  const record = unwrapRecord(response.data)
  if (!record) return null

  const result: Partial<DeviceSettingsPayload> = {}
  if (record.minPh !== undefined) result.minPh = toSafeNumber(record.minPh)
  if (record.maxPh !== undefined) result.maxPh = toSafeNumber(record.maxPh)
  if (record.targetTemp !== undefined) result.targetTemp = toSafeNumber(record.targetTemp)
  if (record.minTds !== undefined) result.minTds = toSafeNumber(record.minTds)
  if (record.minWaterDistance !== undefined) {
    result.minWaterDistance = mmToCm(toSafeNumber(record.minWaterDistance))
  }
  const pumpMode = parsePumpMode(record.pumpMode ?? record.mode)
  if (pumpMode) result.pumpMode = pumpMode
  if (record.pumpIntervalMin !== undefined) {
    result.pumpIntervalMin = toSafeNumber(record.pumpIntervalMin)
  }
  if (record.pumpDurationSec !== undefined) {
    result.pumpDurationSec = toSafeNumber(record.pumpDurationSec)
  }
  if (typeof record.updatedAt === 'string') {
    result.updatedAt = record.updatedAt
  }

  return result
}

export const saveDeviceSettings = async (
  baseUrl: string,
  deviceId: string,
  payload: DeviceSettingsPayload,
  token?: string,
): Promise<void> => {
  const url = `${normalizeBaseUrl(baseUrl)}/api/settings/${encodeURIComponent(deviceId)}`
  await axios.put(
    url,
    {
      ...payload,
      minWaterDistance: cmToMm(payload.minWaterDistance),
      deviceId,
      updatedAt: new Date().toISOString(),
    },
    {
      timeout: REQUEST_TIMEOUT_MS,
      headers: buildHeaders(token),
    },
  )
}

export const sendPumpCommand = async (
  baseUrl: string,
  deviceId: string,
  payload: PumpCommandPayload,
  token?: string,
): Promise<void> => {
  const url = `${normalizeBaseUrl(baseUrl)}/api/pump/${encodeURIComponent(deviceId)}`
  await axios.post(
    url,
    {
      ...payload,
      deviceId,
      timestamp: new Date().toISOString(),
    },
    {
      timeout: REQUEST_TIMEOUT_MS,
      headers: buildHeaders(token),
    },
  )
}
