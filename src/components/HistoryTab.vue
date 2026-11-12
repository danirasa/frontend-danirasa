<template>
  <section class="tab-panel">
    <div class="panel-card">
      <div class="panel-header-row">
        <div>
          <h2 class="section-title">Database Historie (MySQL & MongoDB)</h2>
          <p class="panel-desc">Overzicht van geregistreerde sensormetingen en waterpomp-statussen.</p>
        </div>
        <button type="button" class="btn-secondary" @click="$emit('refresh')">Data Verversen</button>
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
              <th>Waterniveau (mm)</th>
              <th>Pomp Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="tableRecords.length === 0">
              <td colspan="7" class="empty-row">Nog geen metingen ontvangen van Node-RED in deze sessie.</td>
            </tr>
            <tr v-for="(record, index) in tableRecords" :key="index">
              <td>{{ record.time }}</td>
              <td><strong>{{ record.device }}</strong></td>
              <td>{{ record.temperature.toFixed(1) }} °C</td>
              <td>
                <span :class="{ 'text-warn': record.ph > settings.maxPh }">
                  {{ record.ph.toFixed(2) }} pH
                </span>
              </td>
              <td>{{ Math.round(record.tds) }} ppm</td>
              <td>{{ Math.round(record.distance) }} mm</td>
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
}>()

defineEmits<{
  refresh: []
}>()
</script>
