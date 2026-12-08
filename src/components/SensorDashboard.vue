<template>
  <div class="webapp-layout">
    <aside class="sidebar">
      <div class="brand">
        <h2>HydroFarm</h2>
      </div>

      <nav class="nav-menu">
        <a
          href="#"
          :class="{ active: activeTab === 'dashboard' }"
          @click.prevent="activeTab = 'dashboard'"
        >
          <span class="nav-label">Dashboard</span>
        </a>
        <a
          v-if="authState.canControl"
          href="#"
          :class="{ active: activeTab === 'controls' }"
          @click.prevent="activeTab = 'controls'"
        >
          <span class="nav-label">Besturing &amp; Waardes</span>
        </a>
        <a
          href="#"
          :class="{ active: activeTab === 'history' }"
          @click.prevent="activeTab = 'history'"
        >
          <span class="nav-label">Data &amp; Historie</span>
        </a>
        <a
          href="#"
          :class="{ active: activeTab === 'security' }"
          @click.prevent="activeTab = 'security'"
        >
          <span class="nav-label">Account (OAuth)</span>
        </a>
      </nav>

      <div class="sidebar-user">
        <div class="sidebar-user-info">
          <span class="sidebar-username">{{ authState.username }}</span>
          <span class="role-badge" :class="`role-${authState.primaryRole.toLowerCase()}`">
            {{ authState.primaryRole }}
          </span>
        </div>
        <button type="button" class="sidebar-logout-btn" @click="handleKeycloakLogout">
          Uitloggen
        </button>
      </div>
    </aside>

    <main class="main-content">
      <header class="dashboard-header">
        <div>
          <h1 class="title">Vertical Farm Monitor</h1>
          <p class="subtitle">Real-time sensor data, pomp-aansturing en analyse</p>
        </div>
        <div
          class="status-badge"
          :class="{ 'is-live': isOnline, 'is-error': !isOnline && !loading }"
        >
          <span v-if="isOnline" class="pulse"></span>
          {{ loading ? 'Verbinden...' : isOnline ? 'Systeem Online' : 'Systeem Offline' }}
        </div>
      </header>

      <DashboardTab
        v-show="activeTab === 'dashboard'"
        :sensor-data="sensorData"
        :settings="settings"
        :pump-state="pumpState"
        :logs="logs"
        :history="history"
        :chart-version="chartVersion"
        :has-sensor-data="hasSensorData"
      />
      <ControlsTab
        v-if="activeTab === 'controls' && authState.canControl"
        :pump-state="pumpState"
        :settings="settings"
        :device-id="deviceId"
        :node-red-url="nodeRedUrl"
        :can-manage-connection="authState.canManageConnection"
        :is-online="isOnline"
        :is-saving-settings="isSavingSettings"
        :is-sending-pump="isSendingPump"
        :save-feedback-msg="saveFeedbackMsg"
        :save-feedback-type="saveFeedbackType"
        :pump-feedback-msg="pumpFeedbackMsg"
        :pump-feedback-type="pumpFeedbackType"
        @set-pump-mode="setPumpMode"
        @toggle-pump="togglePump"
        @save-settings="saveSettings"
        @reset-settings="resetSettings"
        @apply-connection="applyConnectionConfig"
        @update:device-id="deviceId = $event"
        @update:node-red-url="nodeRedUrl = $event"
        @update-pump-state="updatePumpNumber"
        @update-setting="updateSetting"
      />
      <HistoryTab
        v-if="activeTab === 'history'"
        :table-records="tableRecords"
        :settings="settings"
        :is-loading="isLoadingHistory"
        :history-source="historySource"
        @refresh="refreshAllData"
      />
      <SecurityTab
        v-if="activeTab === 'security'"
        :auth-state="authState"
        @login="handleKeycloakLogin"
        @logout="handleKeycloakLogout"
        @refresh-token="handleKeycloakRefresh"
      />

      <footer class="footer-info">
        Laatste update: {{ lastUpdated }} | Device ID: <strong>{{ deviceId }}</strong> | API:
        <strong>{{ apiDisplayLabel }}</strong>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import '../assets/sensor-dashboard.css'
import ControlsTab from './ControlsTab.vue'
import DashboardTab from './DashboardTab.vue'
import HistoryTab from './HistoryTab.vue'
import SecurityTab from './SecurityTab.vue'
import {
  authState,
  getValidAccessToken,
  loginWithKeycloak,
  logoutFromKeycloak,
} from '../services/keycloak'
import {
  fetchDeviceSettings,
  fetchLatestSensorData,
  fetchSensorHistory,
  formatRecordTime,
  saveDeviceSettings,
  sendPumpCommand,
} from '../services/nodeRedApi'
import type {
  ChartHistory,
  DashboardLog,
  DashboardSettings,
  FeedbackType,
  HistoryRecord,
  PumpMode,
  PumpState,
  SensorData,
} from '../types/dashboard'

type TabType = 'dashboard' | 'controls' | 'history' | 'security'

const STORAGE_KEYS = {
  nodeRedUrl: 'hydrofarm_nodered_url',
  deviceId: 'hydrofarm_device_id',
  settingsPrefix: 'hydrofarm_settings_',
}

const DEFAULT_NODE_RED_URL = import.meta.env.VITE_NODE_RED_URL?.trim() || ''
const DEFAULT_DEVICE_ID = import.meta.env.VITE_DEFAULT_DEVICE_ID?.trim() || 'devicelars'

const resolveInitialNodeRedUrl = (): string => {
  const saved = localStorage.getItem(STORAGE_KEYS.nodeRedUrl)
  if (saved === null) return DEFAULT_NODE_RED_URL
  // Voorkom Mixed Content op HTTPS (Azure) als er nog een oude http:// URL in localStorage stond
  if (window.location.protocol === 'https:' && saved.startsWith('http://')) {
    localStorage.setItem(STORAGE_KEYS.nodeRedUrl, '')
    return ''
  }
  return saved
}

const DEFAULT_SETTINGS: DashboardSettings = {
  minPh: 5.5,
  maxPh: 6.5,
  targetTemp: 21.5,
  minTds: 600,
  minWaterDistance: 10,
}

const DEFAULT_PUMP_STATE: PumpState = {
  isRunning: false,
  mode: 'Auto',
  intervalMin: 15,
  durationSec: 30,
}

const TEMP_TOLERANCE_C = 2.0
const POLLING_INTERVAL_MS = 5000

const activeTab = ref<TabType>('dashboard')
const nodeRedUrl = ref(resolveInitialNodeRedUrl())
const deviceId = ref(localStorage.getItem(STORAGE_KEYS.deviceId) || DEFAULT_DEVICE_ID)
const apiDisplayLabel = computed(() => nodeRedUrl.value.trim() || 'Ingebouwde Proxy (/api)')
const loading = ref(true)
const isOnline = ref(false)
const hasSensorData = ref(false)
const lastUpdated = ref('Nog geen data')

const isSavingSettings = ref(false)
const isSendingPump = ref(false)
const isLoadingHistory = ref(false)
const historySource = ref<'mongodb' | 'live'>('live')

const saveFeedbackMsg = ref('')
const saveFeedbackType = ref<FeedbackType>('info')
const pumpFeedbackMsg = ref('')
const pumpFeedbackType = ref<FeedbackType>('info')

let pollingInterval: number | undefined
let saveMsgTimer: number | undefined
let pumpMsgTimer: number | undefined
let lastSensorSignature = ''
let lastAlertSignature = ''

const chartVersion = ref(0)

const sensorData = ref<SensorData>({
  distance: 0,
  ph: 0,
  tds: 0,
  temperature: 0,
})

const pumpState = ref<PumpState>({ ...DEFAULT_PUMP_STATE })
const settings = ref<DashboardSettings>({ ...DEFAULT_SETTINGS })

const tableRecords = ref<HistoryRecord[]>([])

const logs = ref<DashboardLog[]>([
  {
    time: formatRecordTime(),
    message: 'App opgestart. Verbinden met Node-RED API...',
    type: 'info',
  },
])

const history: ChartHistory = {
  labels: [],
  temp: [],
  ph: [],
}

const getAuthToken = (): Promise<string | undefined> => getValidAccessToken()

const addLog = (message: string, type: DashboardLog['type'] = 'info') => {
  logs.value.unshift({
    time: formatRecordTime(),
    message,
    type,
  })
  if (logs.value.length > 25) logs.value.pop()
}

const setSaveFeedback = (msg: string, type: FeedbackType) => {
  saveFeedbackMsg.value = msg
  saveFeedbackType.value = type
  window.clearTimeout(saveMsgTimer)
  if (msg) {
    saveMsgTimer = window.setTimeout(() => {
      saveFeedbackMsg.value = ''
    }, 4500)
  }
}

const setPumpFeedback = (msg: string, type: FeedbackType) => {
  pumpFeedbackMsg.value = msg
  pumpFeedbackType.value = type
  window.clearTimeout(pumpMsgTimer)
  if (msg) {
    pumpMsgTimer = window.setTimeout(() => {
      pumpFeedbackMsg.value = ''
    }, 4500)
  }
}

const settingsStorageKey = (id: string) => `${STORAGE_KEYS.settingsPrefix}${id}`

const persistSettingsLocally = () => {
  localStorage.setItem(
    settingsStorageKey(deviceId.value),
    JSON.stringify({
      ...settings.value,
      pumpMode: pumpState.value.mode,
      pumpIntervalMin: pumpState.value.intervalMin,
      pumpDurationSec: pumpState.value.durationSec,
    }),
  )
}

const loadSettingsLocally = () => {
  const raw = localStorage.getItem(settingsStorageKey(deviceId.value))
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Partial<DashboardSettings> & {
      pumpMode?: PumpMode
      pumpIntervalMin?: number
      pumpDurationSec?: number
    }
    if (typeof parsed.minPh === 'number') settings.value.minPh = parsed.minPh
    if (typeof parsed.maxPh === 'number') settings.value.maxPh = parsed.maxPh
    if (typeof parsed.targetTemp === 'number') settings.value.targetTemp = parsed.targetTemp
    if (typeof parsed.minTds === 'number') settings.value.minTds = parsed.minTds
    if (typeof parsed.minWaterDistance === 'number') {
      settings.value.minWaterDistance = parsed.minWaterDistance
    }
    if (parsed.pumpMode === 'Auto' || parsed.pumpMode === 'Handmatig') {
      pumpState.value.mode = parsed.pumpMode
    }
    if (typeof parsed.pumpIntervalMin === 'number') {
      pumpState.value.intervalMin = parsed.pumpIntervalMin
    }
    if (typeof parsed.pumpDurationSec === 'number') {
      pumpState.value.durationSec = parsed.pumpDurationSec
    }
  } catch {
    // Negeer ongeldige localStorage data
  }
}

const pushChartPoint = (label: string, temp: number, ph: number) => {
  history.labels.push(label)
  history.temp.push(temp)
  history.ph.push(ph)

  if (history.labels.length > 20) {
    history.labels.shift()
    history.temp.shift()
    history.ph.shift()
  }
  chartVersion.value += 1
}

const checkThresholdAlerts = (data: SensorData) => {
  const alerts: string[] = []

  if (data.ph > 0 && data.ph > settings.value.maxPh) {
    alerts.push(`pH (${data.ph.toFixed(2)}) boven max (${settings.value.maxPh})`)
  } else if (data.ph > 0 && data.ph < settings.value.minPh) {
    alerts.push(`pH (${data.ph.toFixed(2)}) onder min (${settings.value.minPh})`)
  }

  if (data.temperature > 0 && Math.abs(data.temperature - settings.value.targetTemp) > TEMP_TOLERANCE_C) {
    alerts.push(
      `Temperatuur (${data.temperature.toFixed(1)}°C) wijkt af van doel (${settings.value.targetTemp}°C)`,
    )
  }

  if (data.tds > 0 && data.tds < settings.value.minTds) {
    alerts.push(`TDS (${Math.round(data.tds)} ppm) onder min (${settings.value.minTds} ppm)`)
  }

  if (data.distance > 0 && data.distance > settings.value.minWaterDistance) {
    alerts.push(
      `Waterafstand (${data.distance.toFixed(1)} cm) boven grens (${settings.value.minWaterDistance.toFixed(1)} cm — waterpeil laag)`,
    )
  }

  const signature = alerts.join('|')
  if (signature && signature !== lastAlertSignature) {
    for (const alert of alerts) {
      addLog(`Waarschuwing: ${alert}`, 'warn')
    }
  }
  lastAlertSignature = signature
}

const loadSettingsFromNodeRed = async () => {
  loadSettingsLocally()
  try {
    const token = await getAuthToken()
    const remote = await fetchDeviceSettings(nodeRedUrl.value, deviceId.value, token)
    if (!remote) return

    if (remote.minPh !== undefined) settings.value.minPh = remote.minPh
    if (remote.maxPh !== undefined) settings.value.maxPh = remote.maxPh
    if (remote.targetTemp !== undefined) settings.value.targetTemp = remote.targetTemp
    if (remote.minTds !== undefined) settings.value.minTds = remote.minTds
    if (remote.minWaterDistance !== undefined) {
      settings.value.minWaterDistance = remote.minWaterDistance
    }
    if (remote.pumpMode) pumpState.value.mode = remote.pumpMode
    if (remote.pumpIntervalMin !== undefined) {
      pumpState.value.intervalMin = remote.pumpIntervalMin
    }
    if (remote.pumpDurationSec !== undefined) {
      pumpState.value.durationSec = remote.pumpDurationSec
    }

    persistSettingsLocally()
    addLog(`Instellingen geladen vanuit Node-RED voor ${deviceId.value}`, 'info')
  } catch {
    // Val stil terug op lokale instellingen als /api/settings nog niet actief of offline is
  }
}

const loadHistoryFromNodeRed = async () => {
  isLoadingHistory.value = true
  try {
    const token = await getAuthToken()
    const records = await fetchSensorHistory(nodeRedUrl.value, deviceId.value, 30, token)
    if (records.length > 0) {
      tableRecords.value = records
      historySource.value = 'mongodb'

      // Vul de grafiek chronologisch met de laatste 20 metingen uit MongoDB
      const chronological = [...records].slice(0, 20).reverse()
      history.labels = chronological.map((r) => r.time)
      history.temp = chronological.map((r) => r.temperature)
      history.ph = chronological.map((r) => r.ph)
      chartVersion.value += 1
    }
  } catch {
    // Historie-endpoint optioneel: live metingen vullen de tabel alsnog aan
  } finally {
    isLoadingHistory.value = false
  }
}

const fetchSensorData = async () => {
  try {
    const token = await getAuthToken()
    const latest = await fetchLatestSensorData(nodeRedUrl.value, deviceId.value, token)

    if (!isOnline.value) {
      addLog(`Verbinding hersteld met Node-RED (${apiDisplayLabel.value})`, 'info')
    }
    isOnline.value = true

    if (!latest) {
      lastUpdated.value = 'Verbonden (nog geen metingen voor dit device)'
      return
    }

    sensorData.value = latest
    hasSensorData.value = true

    if (latest.relais !== undefined && !isSendingPump.value) {
      pumpState.value.isRunning = latest.relais
    }

    const displayTime = formatRecordTime(latest.timestamp)
    lastUpdated.value = displayTime

    const signature = latest.timestamp
      ? `${deviceId.value}:${latest.timestamp}`
      : `${deviceId.value}:${latest.temperature}:${latest.ph}:${latest.tds}:${latest.distance}:${latest.relais ?? ''}`

    if (signature !== lastSensorSignature) {
      lastSensorSignature = signature
      pushChartPoint(displayTime, latest.temperature, latest.ph)

      const newRecord: HistoryRecord = {
        time: displayTime,
        timestamp: latest.timestamp,
        device: deviceId.value,
        temperature: latest.temperature,
        ph: latest.ph,
        tds: latest.tds,
        distance: latest.distance,
        pumpRunning: latest.relais ?? pumpState.value.isRunning,
      }

      const newest = tableRecords.value[0]
      const alreadyExists =
        newest !== undefined &&
        ((latest.timestamp && newest.timestamp === latest.timestamp) ||
          (!latest.timestamp &&
            newest.time === newRecord.time &&
            newest.temperature === newRecord.temperature &&
            newest.ph === newRecord.ph))

      if (!alreadyExists) {
        tableRecords.value.unshift(newRecord)
        if (tableRecords.value.length > 30) tableRecords.value.pop()
      }
    }

    checkThresholdAlerts(latest)
  } catch (error) {
    console.error('Fout bij ophalen van data:', error)

    if (isOnline.value || loading.value) {
      addLog(`Kan geen verbinding maken met Node-RED (${apiDisplayLabel.value})`, 'warn')
    }
    isOnline.value = false
  } finally {
    loading.value = false
  }
}

const refreshAllData = async () => {
  await Promise.all([loadHistoryFromNodeRed(), fetchSensorData()])
}

const applyConnectionConfig = async () => {
  if (!authState.value.canManageConnection) {
    setSaveFeedback('Alleen een Admin mag verbindingsinstellingen aanpassen.', 'error')
    return
  }

  const cleanedUrl = nodeRedUrl.value.trim().replace(/\/+$/, '')
  const cleanedDevice = deviceId.value.trim()

  if (!cleanedDevice) {
    setSaveFeedback('Vul een geldig Device ID in.', 'error')
    return
  }

  nodeRedUrl.value = cleanedUrl
  deviceId.value = cleanedDevice
  localStorage.setItem(STORAGE_KEYS.nodeRedUrl, cleanedUrl)
  localStorage.setItem(STORAGE_KEYS.deviceId, cleanedDevice)

  lastSensorSignature = ''
  lastAlertSignature = ''
  tableRecords.value = []
  history.labels = []
  history.temp = []
  history.ph = []
  chartVersion.value += 1
  loading.value = true

  addLog(`Verbinding bijgewerkt: ${apiDisplayLabel.value} (device: ${cleanedDevice})`, 'info')
  await Promise.all([loadSettingsFromNodeRed(), loadHistoryFromNodeRed(), fetchSensorData()])
}

const setPumpMode = async (mode: PumpMode) => {
  if (!authState.value.canControl) {
    setPumpFeedback('Geen rechten om de waterpomp te besturen (Grower of Admin vereist).', 'error')
    return
  }

  pumpState.value.mode = mode
  persistSettingsLocally()
  addLog(`Waterpomp modus gewijzigd naar: ${mode}`, 'info')

  isSendingPump.value = true
  try {
    const token = await getAuthToken()
    await sendPumpCommand(
      nodeRedUrl.value,
      deviceId.value,
      { action: 'SET_MODE', mode },
      token,
    )
    setPumpFeedback(`Modus '${mode}' verstuurd naar Node-RED.`, 'success')
  } catch {
    setPumpFeedback(`Modus '${mode}' lokaal gezet (Node-RED offline).`, 'warn')
  } finally {
    isSendingPump.value = false
  }
}

const updatePumpNumber = (field: 'intervalMin' | 'durationSec', value: number) => {
  if (!Number.isFinite(value)) return
  pumpState.value[field] = value
}

const updateSetting = (field: keyof DashboardSettings, value: number) => {
  if (!Number.isFinite(value)) return
  settings.value[field] = value
}

const togglePump = async (turnOn: boolean) => {
  if (!authState.value.canControl) {
    setPumpFeedback('Geen rechten om de waterpomp te besturen (Grower of Admin vereist).', 'error')
    return
  }

  pumpState.value.mode = 'Handmatig'
  pumpState.value.isRunning = turnOn
  persistSettingsLocally()

  const actionLabel = turnOn ? 'GESTART' : 'GESTOPT'
  addLog(`Waterpomp handmatig ${actionLabel}`, turnOn ? 'info' : 'warn')

  isSendingPump.value = true
  try {
    const token = await getAuthToken()
    await sendPumpCommand(
      nodeRedUrl.value,
      deviceId.value,
      {
        action: turnOn ? 'START' : 'STOP',
        mode: 'Handmatig',
      },
      token,
    )
    setPumpFeedback(
      `Commando '${turnOn ? 'START' : 'STOP'}' verstuurd naar Node-RED / TTN downlink.`,
      'success',
    )
  } catch (error) {
    console.warn('Kon pomp-commando nog niet naar Node-RED sturen:', error)
    setPumpFeedback('Node-RED niet bereikbaar: pomp-commando niet verstuurd.', 'error')
  } finally {
    isSendingPump.value = false
  }
}

const validateSettings = (): string | null => {
  if (settings.value.minPh >= settings.value.maxPh) {
    return 'Minimale pH moet lager zijn dan maximale pH.'
  }
  if (settings.value.minPh < 0 || settings.value.maxPh > 14) {
    return 'pH waardes moeten tussen 0 en 14 liggen.'
  }
  if (settings.value.minTds < 0 || settings.value.minWaterDistance < 0) {
    return 'TDS en waterafstand mogen niet negatief zijn.'
  }
  if (pumpState.value.intervalMin < 1 || pumpState.value.durationSec < 1) {
    return 'Pomp-interval en pompduur moeten minimaal 1 zijn.'
  }
  return null
}

const saveSettings = async () => {
  if (!authState.value.canControl) {
    setSaveFeedback('Geen rechten om waardes aan te passen (Grower of Admin vereist).', 'error')
    return
  }

  const validationError = validateSettings()
  if (validationError) {
    setSaveFeedback(validationError, 'error')
    return
  }

  isSavingSettings.value = true
  saveFeedbackMsg.value = 'Bezig met opslaan...'
  saveFeedbackType.value = 'info'

  if (authState.value.canManageConnection) {
    localStorage.setItem(STORAGE_KEYS.nodeRedUrl, nodeRedUrl.value.trim().replace(/\/+$/, ''))
    localStorage.setItem(STORAGE_KEYS.deviceId, deviceId.value.trim())
  }
  persistSettingsLocally()

  addLog(
    `Drempelwaardes aangepast (pH: ${settings.value.minPh}-${settings.value.maxPh}, Temp: ${settings.value.targetTemp}°C, TDS: ≥${settings.value.minTds} ppm)`,
    'info',
  )

  try {
    const token = await getAuthToken()
    await saveDeviceSettings(
      nodeRedUrl.value,
      deviceId.value,
      {
        ...settings.value,
        pumpMode: pumpState.value.mode,
        pumpIntervalMin: pumpState.value.intervalMin,
        pumpDurationSec: pumpState.value.durationSec,
      },
      token,
    )
    setSaveFeedback('Opgeslagen in MongoDB & verstuurd naar Node-RED!', 'success')
    if (hasSensorData.value) {
      lastAlertSignature = ''
      checkThresholdAlerts(sensorData.value)
    }
  } catch {
    setSaveFeedback('Lokaal opgeslagen (Node-RED offline of CORS niet actief).', 'warn')
  } finally {
    isSavingSettings.value = false
  }
}

const resetSettings = () => {
  if (!authState.value.canControl) {
    setSaveFeedback('Geen rechten om waardes te resetten (Grower of Admin vereist).', 'error')
    return
  }

  settings.value = { ...DEFAULT_SETTINGS }
  pumpState.value.intervalMin = DEFAULT_PUMP_STATE.intervalMin
  pumpState.value.durationSec = DEFAULT_PUMP_STATE.durationSec
  persistSettingsLocally()
  setSaveFeedback('Standaardwaardes hersteld. Klik op Opslaan om naar Node-RED te sturen.', 'info')
}

const handleKeycloakLogin = async () => {
  await loginWithKeycloak()
}

const handleKeycloakLogout = async () => {
  addLog('Gebruiker uitgelogd via Keycloak', 'info')
  await logoutFromKeycloak()
}

const handleKeycloakRefresh = async () => {
  const token = await getValidAccessToken()
  if (token) {
    addLog('Keycloak JWT-token vernieuwd', 'info')
  }
}

onMounted(async () => {
  addLog(
    `Ingelogd via Keycloak als ${authState.value.username} (${authState.value.primaryRole})`,
    'info',
  )
  await loadSettingsFromNodeRed()
  await loadHistoryFromNodeRed()
  await fetchSensorData()
  pollingInterval = window.setInterval(fetchSensorData, POLLING_INTERVAL_MS)
})

onUnmounted(() => {
  window.clearInterval(pollingInterval)
  window.clearTimeout(saveMsgTimer)
  window.clearTimeout(pumpMsgTimer)
})
</script>
