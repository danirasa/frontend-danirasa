<template>
  <section class="tab-panel">
    <div class="controls-grid">
      <div class="panel-card">
        <h2 class="section-title">Authenticatie &amp; Autorisatie (Keycloak OAuth 2.0)</h2>
        <p class="panel-desc">
          Je bent geauthenticeerd via Keycloak (OpenID Connect met PKCE). Je toegewezen rol bepaalt welke onderdelen en
          acties in het dashboard beschikbaar zijn.
        </p>

        <div class="security-status-box">
          <div class="sec-row">
            <span>Verbindingsbeveiliging:</span>
            <strong :class="isHttps ? 'badge-ok' : 'badge-warn'">
              {{ isHttps ? 'HTTPS / SSL Actief' : 'HTTP (Niet versleuteld)' }}
            </strong>
          </div>
          <div class="sec-row">
            <span>Identity Provider:</span>
            <strong>Keycloak ({{ authState.realm }})</strong>
          </div>
          <div class="sec-row">
            <span>Client ID:</span>
            <strong>{{ authState.clientId }}</strong>
          </div>
          <div class="sec-row">
            <span>Huidige Sessie Status:</span>
            <strong :class="authState.isAuthenticated ? 'badge-ok' : 'badge-muted'">
              {{ authState.isAuthenticated ? `Ingelogd als ${authState.username}` : 'Niet ingelogd' }}
            </strong>
          </div>
          <div v-if="authState.email" class="sec-row">
            <span>E-mailadres:</span>
            <strong>{{ authState.email }}</strong>
          </div>
          <div class="sec-row">
            <span>Toegewezen Rollen:</span>
            <div class="role-badge-list">
              <span
                v-for="role in authState.roles"
                :key="role"
                class="role-badge"
                :class="`role-${role.toLowerCase()}`"
              >
                {{ role }}
              </span>
            </div>
          </div>
          <div v-if="authState.tokenExpiresAt" class="sec-row">
            <span>Token geldig tot:</span>
            <strong>{{ authState.tokenExpiresAt }}</strong>
          </div>
        </div>

        <div class="pump-actions security-actions">
          <button
            v-if="!authState.isAuthenticated"
            type="button"
            class="btn-primary"
            @click="$emit('login')"
          >
            Inloggen via Keycloak (OAuth)
          </button>
          <button
            v-else
            type="button"
            class="btn-secondary"
            @click="$emit('refresh-token')"
          >
            Token Vernieuwen
          </button>
          <button
            type="button"
            class="btn-primary btn-danger"
            :disabled="!authState.isAuthenticated"
            @click="$emit('logout')"
          >
            Uitloggen
          </button>
        </div>
      </div>

      <div class="panel-card">
        <h2 class="section-title">Beveiligde API Communicatie &amp; Rechten</h2>
        <p class="panel-desc">
          Bij elke aanvraag naar Node-RED stuurt Axios automatisch jouw actuele Keycloak
          <code>Bearer JWT-token</code> mee in de <code>Authorization</code>-header.
        </p>

        <div class="code-preview">
          <code>Authorization: Bearer {{ authState.tokenPreview || 'Geen actief token' }}</code>
        </div>

        <div class="permissions-summary">
          <h3 class="permissions-title">Jouw rechten ({{ authState.primaryRole }})</h3>
          <ul class="permissions-list">
            <li class="perm-allowed">Dashboard, sensorwaardes en historie bekijken</li>
            <li :class="authState.canControl ? 'perm-allowed' : 'perm-denied'">
              Waterpomp besturen &amp; drempelwaardes aanpassen (Grower / Admin)
            </li>
            <li :class="authState.canManageConnection ? 'perm-allowed' : 'perm-denied'">
              Node-RED URL &amp; Device ID koppeling beheren (Admin)
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AuthState } from '../types/dashboard'

defineProps<{
  authState: AuthState
}>()

defineEmits<{
  login: []
  logout: []
  'refresh-token': []
}>()

const isHttps = computed(() => window.location.protocol === 'https:')
</script>

<style scoped>
.security-actions {
  margin-top: 20px;
}

.role-badge-list {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.permissions-summary {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid #e2e8f0;
}

.permissions-title {
  margin: 0 0 10px 0;
  font-size: 0.95rem;
  font-weight: 700;
  color: #0f172a;
}

.permissions-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 0.9rem;
}

.perm-allowed {
  color: #166534;
  font-weight: 500;
}

.perm-denied {
  color: #94a3b8;
  text-decoration: line-through;
}
</style>
