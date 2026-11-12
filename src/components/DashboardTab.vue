<template>
  <section>
    <div class="sensor-grid">
      <div class="card temp-card">
        <div class="card-icon temp-icon">°C</div>
        <div class="card-content">
          <span class="label">Temperatuur</span>
          <div class="value-container">
            <span class="value">{{ sensorData.temperature.toFixed(1) }}</span>
            <span class="unit">°C</span>
          </div>
        </div>
      </div>

      <div class="card ph-card" :class="{ 'card-alert': sensorData.ph > settings.maxPh }">
        <div class="card-icon ph-icon">pH</div>
        <div class="card-content">
          <span class="label">pH Waarde</span>
          <div class="value-container">
            <span class="value">{{ sensorData.ph.toFixed(2) }}</span>
            <span class="unit">pH</span>
          </div>
        </div>
      </div>

      <div class="card tds-card">
        <div class="card-icon tds-icon">TDS</div>
        <div class="card-content">
          <span class="label">Voeding (TDS)</span>
          <div class="value-container">
            <span class="value">{{ Math.round(sensorData.tds) }}</span>
            <span class="unit">ppm</span>
          </div>
        </div>
      </div>

      <div class="card water-card">
        <div class="card-icon water-icon">mm</div>
        <div class="card-content">
          <span class="label">Waterniveau</span>
          <div class="value-container">
            <span class="value">{{ Math.round(sensorData.distance) }}</span>
            <span class="unit">mm</span>
          </div>
        </div>
      </div>

      <div class="card pump-card">
        <div class="card-icon pump-icon">P</div>
        <div class="card-content">
          <span class="label">Waterpomp</span>
          <div class="value-container">
            <span class="value pump-status-text" :class="{ 'pump-on': pumpState.isRunning }">
              {{ pumpState.isRunning ? 'ACTIEF' : 'UIT' }}
            </span>
            <span class="unit">({{ pumpState.mode }})</span>
          </div>
        </div>
      </div>
    </div>

    <div class="extended-grid">
      <div class="chart-section">
        <h2 class="section-title">Temperatuur & pH Verloop</h2>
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
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import type { ChartHistory, DashboardLog, DashboardSettings, PumpState, SensorData } from '../types/dashboard'

const props = defineProps<{
  sensorData: SensorData
  settings: DashboardSettings
  pumpState: PumpState
  logs: DashboardLog[]
  history: ChartHistory
  chartVersion: number
}>()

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
        y: { type: 'linear', display: true, position: 'left', min: 18, max: 26 },
        y1: {
          type: 'linear',
          display: true,
          position: 'right',
          min: 4,
          max: 8,
          grid: { drawOnChartArea: false },
        },
      },
    },
  })
})

onBeforeUnmount(() => chartInstance?.destroy())
</script>
