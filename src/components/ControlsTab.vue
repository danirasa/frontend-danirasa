<template>
  <section class="tab-panel">
    <div class="controls-grid">
      <div class="panel-card">
        <h2 class="section-title">Waterpomp & Motor Besturing</h2>
        <p class="panel-desc">
          Bedien het 5V relais van de waterpomp handmatig of laat de Arduino automatisch pompen op interval.
        </p>

        <div class="control-group">
          <label class="control-label">Besturingsmodus</label>
          <div class="mode-toggle">
            <button type="button" class="btn-toggle" :class="{ active: pumpState.mode === 'Auto' }" @click="$emit('set-pump-mode', 'Auto')">
              Automatisch
            </button>
            <button
              type="button"
              class="btn-toggle"
              :class="{ active: pumpState.mode === 'Handmatig' }"
              @click="$emit('set-pump-mode', 'Handmatig')"
            >
              Handmatig
            </button>
          </div>
        </div>

        <div class="control-group">
          <label class="control-label">Handmatige Pomp Actie</label>
          <div class="pump-actions">
            <button
              type="button"
              class="btn-primary btn-success"
              :disabled="pumpState.isRunning"
              @click="$emit('toggle-pump', true)"
            >
              ▶️ Start Waterpomp
            </button>
            <button
              type="button"
              class="btn-primary btn-danger"
              :disabled="!pumpState.isRunning"
              @click="$emit('toggle-pump', false)"
            >
              ⏹️ Stop Waterpomp
            </button>
          </div>
        </div>

        <div class="form-row">
          <div class="form-field">
            <label for="pump-interval">Pomp Interval (minuten)</label>
            <input
              id="pump-interval"
              type="number"
              :value="pumpState.intervalMin"
              min="1"
              max="120"
              @input="updatePumpNumber('intervalMin', $event)"
            />
          </div>
          <div class="form-field">
            <label for="pump-duration">Pompduur per cyclus (seconden)</label>
            <input
              id="pump-duration"
              type="number"
              :value="pumpState.durationSec"
              min="5"
              max="600"
              @input="updatePumpNumber('durationSec', $event)"
            />
          </div>
        </div>
      </div>

      <div class="panel-card">
        <h2 class="section-title">Streef- & Drempelwaardes Aanpassen</h2>
        <p class="panel-desc">
          Pas de grenswaardes vanuit de frontend aan. Bij het opslaan worden deze via Node-RED naar de Arduino en
          databases gestuurd.
        </p>

        <form class="settings-form" @submit.prevent="$emit('save-settings')">
          <div class="form-row">
            <div class="form-field">
              <label for="min-ph">Minimale pH Drempel (pH)</label>
              <input id="min-ph" type="number" step="0.1" :value="settings.minPh" @input="updateSetting('minPh', $event)" />
            </div>
            <div class="form-field">
              <label for="max-ph">Maximale pH Waarschuwing (pH)</label>
              <input id="max-ph" type="number" step="0.1" :value="settings.maxPh" @input="updateSetting('maxPh', $event)" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label for="target-temp">Streeftemperatuur (°C)</label>
              <input
                id="target-temp"
                type="number"
                step="0.5"
                :value="settings.targetTemp"
                @input="updateSetting('targetTemp', $event)"
              />
            </div>
            <div class="form-field">
              <label for="min-tds">Minimale Voeding / TDS (ppm)</label>
              <input id="min-tds" type="number" step="10" :value="settings.minTds" @input="updateSetting('minTds', $event)" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label for="min-water">Minimaal Waterniveau (mm)</label>
              <input
                id="min-water"
                type="number"
                step="5"
                :value="settings.minWaterDistance"
                @input="updateSetting('minWaterDistance', $event)"
              />
            </div>
            <div class="form-field">
              <label for="device-id">Actief Device ID</label>
              <input
                id="device-id"
                type="text"
                :value="deviceId"
                @input="$emit('update:device-id', ($event.target as HTMLInputElement).value)"
              />
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" class="btn-primary">Waardes Opslaan & Versturen naar Arduino</button>
            <span v-if="saveSuccessMsg" class="save-feedback">{{ saveSuccessMsg }}</span>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DashboardSettings, PumpState } from '../types/dashboard'

defineProps<{
  pumpState: PumpState
  settings: DashboardSettings
  deviceId: string
  saveSuccessMsg: string
}>()

const emit = defineEmits<{
  'set-pump-mode': [mode: PumpState['mode']]
  'toggle-pump': [turnOn: boolean]
  'save-settings': []
  'update:device-id': [deviceId: string]
  'update-pump-state': [field: 'intervalMin' | 'durationSec', value: number]
  'update-setting': [field: keyof DashboardSettings, value: number]
}>()

const updatePumpNumber = (field: 'intervalMin' | 'durationSec', event: Event) => {
  emit('update-pump-state', field, Number((event.target as HTMLInputElement).value))
}

const updateSetting = (field: keyof DashboardSettings, event: Event) => {
  emit('update-setting', field, Number((event.target as HTMLInputElement).value))
}
</script>
