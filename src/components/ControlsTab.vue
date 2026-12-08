<template>
  <section class="tab-panel">
    <div v-if="canManageConnection" class="panel-card connection-card">
      <div class="panel-header-row">
        <div>
          <h2 class="section-title">Node-RED &amp; Device Koppeling</h2>
          <p class="panel-desc">
            Stel hier het adres van jouw Node-RED omgeving en het actieve TTN Device ID in. Deze instellingen worden
            lokaal bewaard. (Alleen zichtbaar voor Admin)
          </p>
        </div>
        <span class="connection-pill" :class="isOnline ? 'pill-online' : 'pill-offline'">
          {{ isOnline ? 'Verbonden' : 'Niet verbonden' }}
        </span>
      </div>

      <form class="connection-form" @submit.prevent="$emit('apply-connection')">
        <div class="form-row connection-row">
          <div class="form-field">
            <label for="nodered-url">Node-RED Base URL (optioneel — leeg = ingebouwde HTTPS-proxy)</label>
            <input
              id="nodered-url"
              type="text"
              placeholder="Leeg laten voor ingebouwde proxy (/api → Node-RED)"
              :value="nodeRedUrl"
              @input="$emit('update:node-red-url', ($event.target as HTMLInputElement).value)"
            />
          </div>
          <div class="form-field">
            <label for="device-id">Actief Device ID (TTN / MongoDB)</label>
            <input
              id="device-id"
              type="text"
              placeholder="devicelars"
              :value="deviceId"
              @input="$emit('update:device-id', ($event.target as HTMLInputElement).value)"
            />
          </div>
          <div class="form-field connection-btn-wrap">
            <button type="submit" class="btn-secondary">Verbinding Toepassen &amp; Laden</button>
          </div>
        </div>
      </form>
    </div>

    <div class="controls-grid">
      <div class="panel-card">
        <h2 class="section-title">Waterpomp &amp; Relais Besturing</h2>
        <p class="panel-desc">
          Bedien het relais (pin A0 / kanaal 5) handmatig via een TTN downlink of laat Node-RED automatisch schakelen op
          interval.
        </p>

        <div class="control-group">
          <label class="control-label">Besturingsmodus</label>
          <div class="mode-toggle">
            <button
              type="button"
              class="btn-toggle"
              :class="{ active: pumpState.mode === 'Auto' }"
              :disabled="isSendingPump"
              @click="$emit('set-pump-mode', 'Auto')"
            >
              Automatisch
            </button>
            <button
              type="button"
              class="btn-toggle"
              :class="{ active: pumpState.mode === 'Handmatig' }"
              :disabled="isSendingPump"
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
              :disabled="pumpState.isRunning || isSendingPump"
              @click="$emit('toggle-pump', true)"
            >
              Start Waterpomp
            </button>
            <button
              type="button"
              class="btn-primary btn-danger"
              :disabled="!pumpState.isRunning || isSendingPump"
              @click="$emit('toggle-pump', false)"
            >
              Stop Waterpomp
            </button>
          </div>
          <p v-if="pumpFeedbackMsg" class="inline-feedback" :class="`feedback-${pumpFeedbackType}`">
            {{ pumpFeedbackMsg }}
          </p>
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
        <p class="field-hint">
          Klik rechts op <strong>Waardes Opslaan &amp; Versturen</strong> om interval en pompduur ook naar Node-RED /
          MongoDB te sturen.
        </p>
      </div>

      <div class="panel-card">
        <h2 class="section-title">Streef- &amp; Drempelwaardes Aanpassen</h2>
        <p class="panel-desc">
          Pas de grenswaardes aan. Bij opslaan worden ze via <code>PUT /api/settings/{{ deviceId }}</code> opgeslagen in
          MongoDB en direct toegepast in Node-RED en het Dashboard.
        </p>

        <form class="settings-form" @submit.prevent="$emit('save-settings')">
          <div class="form-row">
            <div class="form-field">
              <label for="min-ph">Minimale pH Drempel (pH)</label>
              <input
                id="min-ph"
                type="number"
                step="0.1"
                min="0"
                max="14"
                :value="settings.minPh"
                @input="updateSetting('minPh', $event)"
              />
            </div>
            <div class="form-field">
              <label for="max-ph">Maximale pH Waarschuwing (pH)</label>
              <input
                id="max-ph"
                type="number"
                step="0.1"
                min="0"
                max="14"
                :value="settings.maxPh"
                @input="updateSetting('maxPh', $event)"
              />
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label for="target-temp">Streeftemperatuur (°C)</label>
              <input
                id="target-temp"
                type="number"
                step="0.5"
                min="0"
                max="50"
                :value="settings.targetTemp"
                @input="updateSetting('targetTemp', $event)"
              />
            </div>
            <div class="form-field">
              <label for="min-tds">Minimale Voeding / TDS (ppm)</label>
              <input
                id="min-tds"
                type="number"
                step="10"
                min="0"
                :value="settings.minTds"
                @input="updateSetting('minTds', $event)"
              />
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label for="min-water">Max. Waterafstand / Alarmgrens (cm)</label>
              <input
                id="min-water"
                type="number"
                step="0.5"
                min="0"
                :value="settings.minWaterDistance"
                @input="updateSetting('minWaterDistance', $event)"
              />
              <span class="field-hint">HC-SR04 meet afstand tot wateroppervlak in cm (automatisch omgerekend van mm): hoger = lager waterpeil.</span>
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="isSavingSettings">
              {{ isSavingSettings ? 'Opslaan...' : 'Waardes Opslaan & Versturen' }}
            </button>
            <button type="button" class="btn-secondary" :disabled="isSavingSettings" @click="$emit('reset-settings')">
              Standaardwaardes
            </button>
          </div>
          <p v-if="saveFeedbackMsg" class="inline-feedback" :class="`feedback-${saveFeedbackType}`">
            {{ saveFeedbackMsg }}
          </p>
        </form>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DashboardSettings, FeedbackType, PumpMode, PumpState } from '../types/dashboard'

defineProps<{
  pumpState: PumpState
  settings: DashboardSettings
  deviceId: string
  nodeRedUrl: string
  canManageConnection: boolean
  isOnline: boolean
  isSavingSettings: boolean
  isSendingPump: boolean
  saveFeedbackMsg: string
  saveFeedbackType: FeedbackType
  pumpFeedbackMsg: string
  pumpFeedbackType: FeedbackType
}>()

const emit = defineEmits<{
  'set-pump-mode': [mode: PumpMode]
  'toggle-pump': [turnOn: boolean]
  'save-settings': []
  'reset-settings': []
  'apply-connection': []
  'update:device-id': [deviceId: string]
  'update:node-red-url': [url: string]
  'update-pump-state': [field: 'intervalMin' | 'durationSec', value: number]
  'update-setting': [field: keyof DashboardSettings, value: number]
}>()

const updatePumpNumber = (field: 'intervalMin' | 'durationSec', event: Event) => {
  const val = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(val)) {
    emit('update-pump-state', field, val)
  }
}

const updateSetting = (field: keyof DashboardSettings, event: Event) => {
  const val = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(val)) {
    emit('update-setting', field, val)
  }
}
</script>
