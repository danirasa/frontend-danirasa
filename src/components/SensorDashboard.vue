<template>
  <div class="webapp-layout">
    <aside class="sidebar">
      <div class="brand">
        <h2>HydroFarm</h2>
      </div>

      <nav class="nav-menu">
        <a href="#" :class="{ active: activeTab === 'dashboard' }" @click.prevent="activeTab = 'dashboard'">
          <span class="nav-label">Dashboard</span>
        </a>
        <a href="#" :class="{ active: activeTab === 'controls' }" @click.prevent="activeTab = 'controls'">
          <span class="nav-label">Besturing & Waardes</span>
        </a>
        <a href="#" :class="{ active: activeTab === 'history' }" @click.prevent="activeTab = 'history'">
          <span class="nav-label">Data & Historie</span>
        </a>
        <a href="#" :class="{ active: activeTab === 'security' }" @click.prevent="activeTab = 'security'">
          <span class="nav-label">Account (OAuth)</span>
        </a>
      </nav>
    </aside>

    <main class="main-content">
      <header class="dashboard-header">
        <div>
          <h1 class="title">Vertical Farm Monitor</h1>
          <p class="subtitle">Real-time sensor data, pomp-aansturing en analyse</p>
        </div>
        <div class="status-badge" :class="{ 'is-live': isOnline, 'is-error': !isOnline && !loading }">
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
      />
      <ControlsTab
        v-if="activeTab === 'controls'"
        :pump-state="pumpState"
        :settings="settings"
        :device-id="deviceId"
        :save-success-msg="saveSuccessMsg"
        @set-pump-mode="setPumpMode"
        @toggle-pump="togglePump"
        @save-settings="saveSettings"
        @update:device-id="deviceId = $event"
        @update-pump-state="updatePumpNumber"
        @update-setting="updateSetting"
      />
      <HistoryTab
        v-if="activeTab === 'history'"
        :table-records="tableRecords"
        :settings="settings"
        @refresh="fetchSensorData"
      />
      <SecurityTab
        v-if="activeTab === 'security'"
        :auth-state="authState"
        @login="handleKeycloakLogin"
        @logout="handleKeycloakLogout"
      />

      <footer class="footer-info">
        Laatste update: {{ lastUpdated }} | Device ID: <strong>{{ deviceId }}</strong>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import axios from 'axios'
import '../assets/sensor-dashboard.css'
import ControlsTab from './ControlsTab.vue'
import DashboardTab from './DashboardTab.vue'
import HistoryTab from './HistoryTab.vue'
import SecurityTab from './SecurityTab.vue'
import type {
  AuthState,
  ChartHistory,
  DashboardLog,
  DashboardSettings,
  HistoryRecord,
  PumpState,
  SensorData,
} from '../types/dashboard'

type TabType = 'dashboard' | 'controls' | 'history' | 'security'
const activeTab = ref<TabType>('dashboard')

const NODE_RED_BASE_URL = 'http://JOUW-NODE-RED-IP:1880'
const deviceId = ref('devicelars')
const loading = ref(true)
const isOnline = ref(false)
const lastUpdated = ref('Nog geen data')
const saveSuccessMsg = ref('')

let pollingInterval: number | undefined
const chartVersion = ref(0)

const sensorData = ref<SensorData>({
  distance: 0,
  ph: 0,
  tds: 0,
  temperature: 0,
})

const pumpState = ref<PumpState>({
  isRunning: false,
  mode: 'Auto',
  intervalMin: 15,
  durationSec: 30,
})

const settings = ref<DashboardSettings>({
  minPh: 5.5,
  maxPh: 6.5,
  targetTemp: 21.5,
  minTds: 600,
  minWaterDistance: 100,
})

const tableRecords = ref<HistoryRecord[]>([])
const authState = ref<AuthState>({
  isAuthenticated: false,
  username: 'Teeltbeheerder',
  tokenPreview: 'eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUI...',
})

const logs = ref<DashboardLog[]>([
  {
    time: new Date().toLocaleTimeString('nl-NL'),
    message: 'App opgestart. Verbinden met Node-RED API...',
    type: 'info',
  },
])

const history: ChartHistory = {
  labels: [],
  temp: [],
  ph: [],
}

const addLog = (message: string, type = 'info') => {
  logs.value.unshift({
    time: new Date().toLocaleTimeString('nl-NL'),
    message,
    type,
  })
  if (logs.value.length > 20) logs.value.pop()
}

const updateChart = () => {
  const now = new Date().toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

  history.labels.push(now)
  history.temp.push(sensorData.value.temperature)
  history.ph.push(sensorData.value.ph)

  if (history.labels.length > 20) {
    history.labels.shift()
    history.temp.shift()
    history.ph.shift()
  }
  chartVersion.value += 1
}

const fetchSensorData = async () => {
  try {
    const response = await axios.get(`${NODE_RED_BASE_URL}/api/sensors/${deviceId.value}`)

    sensorData.value = response.data
    const nowStr = new Date().toLocaleTimeString('nl-NL')
    lastUpdated.value = nowStr

    if (!isOnline.value) addLog('Verbinding hersteld met Node-RED', 'info')
    isOnline.value = true
    updateChart()

    tableRecords.value.unshift({
      time: nowStr,
      device: deviceId.value,
      temperature: sensorData.value.temperature,
      ph: sensorData.value.ph,
      tds: sensorData.value.tds,
      distance: sensorData.value.distance,
      pumpRunning: pumpState.value.isRunning,
    })
    if (tableRecords.value.length > 30) tableRecords.value.pop()

    if (sensorData.value.ph > settings.value.maxPh) {
      addLog(
        `Waarschuwing: pH niveau (${sensorData.value.ph.toFixed(2)}) stijgt boven drempel ${settings.value.maxPh}`,
        'warn',
      )
    }
  } catch (error) {
    console.error('Fout bij ophalen van data:', error)

    if (isOnline.value || loading.value) {
      addLog('Kan geen verbinding maken met Node-RED', 'warn')
    }
    isOnline.value = false
  } finally {
    loading.value = false
  }
}

const setPumpMode = (mode: PumpState['mode']) => {
  pumpState.value.mode = mode
  addLog(`Waterpomp modus gewijzigd naar: ${mode}`, 'info')
}

const updatePumpNumber = (field: 'intervalMin' | 'durationSec', value: number) => {
  pumpState.value[field] = value
}

const updateSetting = (field: keyof DashboardSettings, value: number) => {
  settings.value[field] = value
}

const togglePump = async (turnOn: boolean) => {
  pumpState.value.mode = 'Handmatig'
  pumpState.value.isRunning = turnOn
  addLog(`Waterpomp handmatig ${turnOn ? 'GESTART' : 'GESTOPT'}`, turnOn ? 'info' : 'warn')

  try {
    await axios.post(`${NODE_RED_BASE_URL}/api/pump/${deviceId.value}`, {
      action: turnOn ? 'START' : 'STOP',
      mode: pumpState.value.mode,
    })
  } catch (error) {
    console.warn('Kon pomp-commando nog niet naar Node-RED sturen:', error)
  }
}

const saveSettings = async () => {
  saveSuccessMsg.value = 'Bezig met opslaan...'
  addLog(
    `Drempelwaardes aangepast (Max pH: ${settings.value.maxPh}, Streef Temp: ${settings.value.targetTemp}°C)`,
    'info',
  )

  try {
    await axios.put(`${NODE_RED_BASE_URL}/api/settings/${deviceId.value}`, {
      ...settings.value,
      pumpIntervalMin: pumpState.value.intervalMin,
      pumpDurationSec: pumpState.value.durationSec,
    })
    saveSuccessMsg.value = 'Opgeslagen & verstuurd naar Node-RED!'
  } catch {
    saveSuccessMsg.value = 'Lokaal opgeslagen (Node-RED offline)'
  }

  window.setTimeout(() => {
    saveSuccessMsg.value = ''
  }, 3500)
}

const handleKeycloakLogin = () => {
  authState.value.isAuthenticated = true
  addLog('Gebruiker ingelogd via Keycloak OAuth 2.0', 'info')
}

const handleKeycloakLogout = () => {
  authState.value.isAuthenticated = false
  addLog('Gebruiker uitgelogd', 'info')
}

onMounted(() => {
  fetchSensorData()
  pollingInterval = window.setInterval(fetchSensorData, 3000)
})

onUnmounted(() => {
  window.clearInterval(pollingInterval)
})
</script>
