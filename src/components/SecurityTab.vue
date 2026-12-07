<template>
  <section class="tab-panel">
    <div class="controls-grid">
      <div class="panel-card">
        <h2 class="section-title">Authenticatie &amp; Autorisatie (Keycloak OAuth 2.0)</h2>
        <p class="panel-desc">
          Dit tabblad is klaargezet voor de Security-koppeling met Keycloak (OAuth 2.0 / OpenID Connect) en HTTPS/SSL.
        </p>

        <div class="security-status-box">
          <div class="sec-row">
            <span>Verbindingsbeveiliging:</span>
            <strong class="badge-ok">HTTPS / SSL Actief</strong>
          </div>
          <div class="sec-row">
            <span>Identity Provider:</span>
            <strong>Keycloak Server (OAuth 2.0 / JWT)</strong>
          </div>
          <div class="sec-row">
            <span>Huidige Sessie Status:</span>
            <strong :class="authState.isAuthenticated ? 'badge-ok' : 'badge-muted'">
              {{ authState.isAuthenticated ? `Ingelogd als ${authState.username}` : 'Niet ingelogd' }}
            </strong>
          </div>
        </div>

        <div class="pump-actions security-actions">
          <button type="button" class="btn-primary" @click="$emit('login')">
            Inloggen via Keycloak (OAuth)
          </button>
          <button
            type="button"
            class="btn-secondary"
            :disabled="!authState.isAuthenticated"
            @click="$emit('logout')"
          >
            Uitloggen
          </button>
        </div>
      </div>

      <div class="panel-card">
        <h2 class="section-title">Beveiligde API Communicatie</h2>
        <p class="panel-desc">
          Wanneer een gebruiker via Keycloak is ingelogd, stuurt Axios het <code>Bearer JWT-token</code> mee in de
          Authorization-header bij het aanpassen van drempelwaardes of het schakelen van de waterpomp.
        </p>
        <div class="code-preview">
          <code>Authorization: Bearer {{ authState.tokenPreview }}</code>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { AuthState } from '../types/dashboard'

defineProps<{
  authState: AuthState
}>()

defineEmits<{
  login: []
  logout: []
}>()
</script>

<style scoped>
.security-actions {
  margin-top: 20px;
}
</style>
