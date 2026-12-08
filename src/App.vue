<script setup lang="ts">
import { onMounted, ref } from 'vue'
import SensorDashboard from './components/SensorDashboard.vue'
import { authState, initKeycloak } from './services/keycloak'

const isInitializing = ref(true)
const initError = ref('')

const startAuth = async () => {
  isInitializing.value = true
  initError.value = ''
  try {
    await initKeycloak()
  } catch (error) {
    console.error('Keycloak initialisatie mislukt:', error)
    initError.value =
      'Kan geen verbinding maken met de Keycloak-server. Controleer of Keycloak bereikbaar is en of de redirect-URI correct is ingesteld.'
  } finally {
    isInitializing.value = false
  }
}

onMounted(() => {
  void startAuth()
})
</script>

<template>
  <main>
    <SensorDashboard v-if="!isInitializing && !initError && authState.isAuthenticated" />

    <section v-else class="auth-gate">
      <div class="auth-gate-card">
        <h1 class="auth-gate-brand">HydroFarm</h1>

        <template v-if="initError">
          <h2 class="auth-gate-title">Inloggen via Keycloak mislukt</h2>
          <p class="auth-gate-text">{{ initError }}</p>
          <p class="auth-gate-meta">
            Server: <code>{{ authState.keycloakUrl }}</code> · Realm: <code>{{ authState.realm }}</code>
          </p>
          <button type="button" class="auth-gate-btn" @click="startAuth">Opnieuw proberen</button>
        </template>

        <template v-else>
          <div class="auth-spinner" aria-hidden="true"></div>
          <h2 class="auth-gate-title">Doorsturen naar Keycloak...</h2>
          <p class="auth-gate-text">
            Authenticatie via <strong>{{ authState.realm }}</strong> wordt gestart.
          </p>
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
.auth-gate {
  min-height: 100vh;
  width: 100vw;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  box-sizing: border-box;
}

.auth-gate-card {
  width: 100%;
  max-width: 440px;
  background: #ffffff;
  border-radius: 18px;
  padding: 36px 32px;
  text-align: center;
  box-shadow: 0 20px 40px rgba(15, 23, 42, 0.35);
}

.auth-gate-brand {
  margin: 0 0 18px 0;
  font-size: 1.5rem;
  font-weight: 800;
  color: #0f172a;
}

.auth-gate-title {
  margin: 0 0 10px 0;
  font-size: 1.15rem;
  font-weight: 700;
  color: #1e293b;
}

.auth-gate-text {
  margin: 0 0 16px 0;
  color: #64748b;
  font-size: 0.94rem;
  line-height: 1.5;
}

.auth-gate-meta {
  margin: 0 0 22px 0;
  font-size: 0.82rem;
  color: #475569;
  word-break: break-all;
}

.auth-gate-btn {
  padding: 12px 22px;
  background: #3b82f6;
  color: #ffffff;
  border: none;
  border-radius: 10px;
  font-weight: 600;
  font-size: 0.95rem;
  cursor: pointer;
}

.auth-gate-btn:hover {
  background: #2563eb;
}

.auth-spinner {
  width: 38px;
  height: 38px;
  margin: 0 auto 18px auto;
  border: 4px solid #e2e8f0;
  border-top-color: #3b82f6;
  border-radius: 50%;
  animation: auth-spin 0.85s linear infinite;
}

@keyframes auth-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
