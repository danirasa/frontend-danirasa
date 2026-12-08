<template>
  <section>
    <div class="sensor-grid">
      <div class="card temp-card" :class="{ 'card-alert': isTempAlert }">
        <div class="card-icon temp-icon">°C</div>
        <div class="card-content">
          <span class="label">Temperatuur</span>
          <div class="value-container">
            <span class="value">{{ sensorData.temperature.toFixed(1) }}</span>
            <span class="unit">°C</span>
          </div>
          <span class="card-threshold">Doel: {{ settings.targetTemp.toFixed(1) }} °C (±2°C)</span>
        </div>
      </div>

      <div class="card ph-card" :class="{ 'card-alert': isPhAlert }">
        <div class="card-icon ph-icon">pH</div>
        <div class="card-content">
          <span class="label">pH Waarde</span>
          <div class="value-container">
            <span class="value">{{ sensorData.ph.toFixed(2) }}</span>
            <span class="unit">pH</span>
          </div>
          <span class="card-threshold">Bereik: {{ settings.minPh }} – {{ settings.maxPh }} pH</span>
        </div>
      </div>

      <div class="card tds-card" :class="{ 'card-alert': isTdsAlert }">
        <div class="card-icon tds-icon">TDS</div>
        <div class="card-content">
          <span class="label">Voeding (TDS)</span>
          <div class="value-container">
            <span class="value">{{ Math.round(sensorData.tds) }}</span>
            <span class="unit">ppm</span>
          </div>
          <span class="card-threshold">Minimaal: {{ settings.minTds }} ppm</span>
        </div>
      </div>

      <div class="card water-card" :class="{ 'card-alert': isWaterAlert }">
        <div class="card-icon water-icon">cm</div>
        <div class="card-content">
          <span class="label">Waterafstand</span>
          <div class="value-container">
            <span class="value">{{ sensorData.distance.toFixed(1) }}</span>
            <span class="unit">cm</span>
          </div>
          <span class="card-threshold">Max afstand: {{ settings.minWaterDistance.toFixed(1) }} cm</span>
        </div>
      </div>

      <div class="card pump-card">
        <div class="card-icon pump-icon">P</div>
        <div class="card-content">
          <span class="label">Waterpomp / Relais</span>
          <div class="value-container">
            <span class="value pump-status-text" :class="{ 'pump-on': pumpState.isRunning }">
              {{ pumpState.isRunning ? 'ACTIEF' : 'UIT' }}
            </span>
            <span class="unit">({{ pumpState.mode }})</span>
          </div>
          <span class="card-threshold">
            Interval: {{ pumpState.intervalMin }}m · Duur: {{ pumpState.durationSec }}s
          </span>
        </div>
      </div>
    </div>

    <div class="extended-grid">
      <div class="chart-section">
        <h2 class="section-title">Temperatuur &amp; pH Verloop</h2>
        <div class="chart-container">
          <canvas ref="chartCanvas"></canvas>
        </div>
      </div>

      <div class="log-section">
        <h2 class="section-title">Systeem Logboek</h2>
        <div class="log-list">
          <div v-for="(log, index) in logs" :key="index" class="log-item" :class="log.type">
            <span class="log-time">{{ log.time }}</span>
            <span class="log-msg">{{ log.message }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import type {
  ChartHistory,
  DashboardLog,
  DashboardSettings,
  PumpState,
  SensorData,
} from '../types/dashboard'

const props = defineProps<{
  sensorData: SensorData
  settings: DashboardSettings
  pumpState: PumpState
  logs: DashboardLog[]
  history: ChartHistory
  chartVersion: number
  hasSensorData: boolean
}>()

const isTempAlert = computed(
  () =>
    props.hasSensorData &&
    Math.abs(props.sensorData.temperature - props.settings.targetTemp) > 2,
)

const isPhAlert = computed(
  () =>
    props.hasSensorData &&
    (props.sensorData.ph < props.settings.minPh || props.sensorData.ph > props.settings.maxPh),
)

const isTdsAlert = computed(
  () => props.hasSensorData && props.sensorData.tds < props.settings.minTds,
)

const isWaterAlert = computed(
  () => props.hasSensorData && props.sensorData.distance > props.settings.minWaterDistance,
)

const chartCanvas = ref<HTMLCanvasElement | null>(null)
let chartInstance: Chart<'line', number[], string> | undefined

const updateChart = () => {
  if (!chartInstance) return

  const [temperatureDataset, phDataset] = chartInstance.data.datasets
  if (!temperatureDataset || !phDataset) return

  chartInstance.data.labels = [...props.history.labels]
  temperatureDataset.data = [...props.history.temp]
  phDataset.data = [...props.history.ph]
  chartInstance.update()
}

watch(() => props.chartVersion, updateChart)

onMounted(() => {
  if (!chartCanvas.value) return

  chartInstance = new Chart(chartCanvas.value, {
    type: 'line',
    data: {
      labels: [...props.history.labels],
      datasets: [
        {
          label: 'Temperatuur (°C)',
          data: [...props.history.temp],
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          yAxisID: 'y',
          tension: 0.4,
          fill: true,
        },
        {
          label: 'pH Waarde',
          data: [...props.history.ph],
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          yAxisID: 'y1',
          tension: 0.4,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: {
          type: 'linear',
          display: true,
          position: 'left',
          suggestedMin: 18,
          suggestedMax: 26,
        },
        y1: {
          type: 'linear',
          display: true,
          position: 'right',
          suggestedMin: 4,
          suggestedMax: 8,
          grid: { drawOnChartArea: false },
        },
      },
    },
  })
})

onBeforeUnmount(() => chartInstance?.destroy())
</script>
