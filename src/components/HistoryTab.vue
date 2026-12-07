<template>
  <section class="tab-panel">
    <div class="panel-card">
      <div class="panel-header-row">
        <div>
          <h2 class="section-title">Database Historie (MongoDB via Node-RED)</h2>
          <p class="panel-desc">
            Overzicht van geregistreerde sensormetingen en relais-statussen
            ({{ historySource === 'mongodb' ? 'geladen uit MongoDB' : 'live sessiedata' }}).
          </p>
        </div>
        <button type="button" class="btn-secondary" :disabled="isLoading" @click="$emit('refresh')">
          {{ isLoading ? 'Laden...' : 'Data Verversen' }}
        </button>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tijdstip</th>
              <th>Device ID</th>
              <th>Temperatuur (°C)</th>
              <th>pH Waarde</th>
              <th>Voeding (ppm)</th>
              <th>Waterafstand (mm)</th>
              <th>Pomp / Relais</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="tableRecords.length === 0">
              <td colspan="7" class="empty-row">Nog geen metingen ontvangen van Node-RED.</td>
            </tr>
            <tr v-for="(record, index) in tableRecords" :key="`${record.timestamp ?? record.time}-${index}`">
              <td>{{ record.time }}</td>
              <td>
                <strong>{{ record.device }}</strong>
              </td>
              <td>
                <span :class="{ 'text-warn': Math.abs(record.temperature - settings.targetTemp) > 2 }">
                  {{ record.temperature.toFixed(1) }} °C
                </span>
              </td>
              <td>
                <span :class="{ 'text-warn': record.ph < settings.minPh || record.ph > settings.maxPh }">
                  {{ record.ph.toFixed(2) }} pH
                </span>
              </td>
              <td>
                <span :class="{ 'text-warn': record.tds < settings.minTds }">
                  {{ Math.round(record.tds) }} ppm
                </span>
              </td>
              <td>
                <span :class="{ 'text-warn': record.distance > settings.minWaterDistance }">
                  {{ Math.round(record.distance) }} mm
                </span>
              </td>
              <td>{{ record.pumpRunning ? 'Actief' : 'Stand-by' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DashboardSettings, HistoryRecord } from '../types/dashboard'

defineProps<{
  tableRecords: HistoryRecord[]
  settings: DashboardSettings
  isLoading: boolean
  historySource: 'mongodb' | 'live'
}>()

defineEmits<{
  refresh: []
}>()
</script>
