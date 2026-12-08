import Keycloak, { type KeycloakTokenParsed } from 'keycloak-js'
import { ref } from 'vue'
import type { AuthState, UserRole } from '../types/dashboard'

interface KeycloakRuntimeConfig {
  url: string
  realm: string
  clientId: string
}

interface HydroTokenParsed extends KeycloakTokenParsed {
  preferred_username?: string
  name?: string
  email?: string
}

const DEFAULT_KEYCLOAK_CONFIG: KeycloakRuntimeConfig = {
  url: (
    import.meta.env.VITE_KEYCLOAK_URL?.trim() ||
    'https://hydro-keycloak.belgiumcentral.cloudapp.azure.com'
  ).replace(/\/+$/, ''),
  realm: import.meta.env.VITE_KEYCLOAK_REALM?.trim() || 'HydroponicsRealm',
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID?.trim() || 'hydroponics-frontend',
}

const ROLE_ORDER: UserRole[] = ['Admin', 'Grower', 'Viewer']
const ROLE_MAP: Record<string, UserRole> = {
  admin: 'Admin',
  grower: 'Grower',
  viewer: 'Viewer',
}

let keycloakInstance: Keycloak | null = null
let activeConfig: KeycloakRuntimeConfig = { ...DEFAULT_KEYCLOAK_CONFIG }
let initPromise: Promise<boolean> | null = null
let refreshPromise: Promise<string | undefined> | null = null
let refreshTimer: number | undefined

export const authState = ref<AuthState>({
  isAuthenticated: false,
  username: 'Onbekend',
  roles: [],
  primaryRole: 'Viewer',
  canControl: false,
  canManageConnection: false,
  tokenPreview: '',
  keycloakUrl: DEFAULT_KEYCLOAK_CONFIG.url,
  realm: DEFAULT_KEYCLOAK_CONFIG.realm,
  clientId: DEFAULT_KEYCLOAK_CONFIG.clientId,
})

const formatTokenPreview = (token?: string): string => {
  if (!token) return 'Geen actief token'
  if (token.length <= 48) return token
  return `${token.slice(0, 44)}...`
}

const formatExpiryTime = (exp?: number): string | undefined => {
  if (!exp) return undefined
  return new Date(exp * 1000).toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

const extractRoles = (kc: Keycloak, clientId: string): UserRole[] => {
  const rawRoles = new Set<string>()

  const realmRoles = kc.tokenParsed?.realm_access?.roles ?? []
  for (const role of realmRoles) {
    rawRoles.add(role)
  }

  const clientRoles = kc.tokenParsed?.resource_access?.[clientId]?.roles ?? []
  for (const role of clientRoles) {
    rawRoles.add(role)
  }

  const matched = new Set<UserRole>()
  for (const rawRole of rawRoles) {
    const normalized = ROLE_MAP[rawRole.trim().toLowerCase()]
    if (normalized) {
      matched.add(normalized)
    }
  }

  const ordered = ROLE_ORDER.filter((role) => matched.has(role))
  if (kc.authenticated && ordered.length === 0) {
    return ['Viewer']
  }
  return ordered
}

const syncAuthState = () => {
  const kc = keycloakInstance
  if (!kc || !kc.authenticated) {
    authState.value = {
      isAuthenticated: false,
      username: 'Niet ingelogd',
      roles: [],
      primaryRole: 'Viewer',
      canControl: false,
      canManageConnection: false,
      tokenPreview: '',
      keycloakUrl: activeConfig.url,
      realm: activeConfig.realm,
      clientId: activeConfig.clientId,
    }
    return
  }

  const parsed = kc.tokenParsed as HydroTokenParsed | undefined
  const roles = extractRoles(kc, activeConfig.clientId)
  const isAdmin = roles.includes('Admin')
  const isGrower = roles.includes('Grower')
  const primaryRole: UserRole = isAdmin ? 'Admin' : isGrower ? 'Grower' : 'Viewer'

  authState.value = {
    isAuthenticated: true,
    username: parsed?.preferred_username || parsed?.name || parsed?.email || 'Gebruiker',
    fullName: parsed?.name,
    email: parsed?.email,
    roles,
    primaryRole,
    canControl: isAdmin || isGrower,
    canManageConnection: isAdmin,
    tokenPreview: formatTokenPreview(kc.token),
    keycloakUrl: activeConfig.url,
    realm: activeConfig.realm,
    clientId: activeConfig.clientId,
    tokenExpiresAt: formatExpiryTime(parsed?.exp),
  }
}

const loadRuntimeConfig = async (): Promise<KeycloakRuntimeConfig> => {
  try {
    const response = await fetch('/auth-config.json', { cache: 'no-store' })
    const contentType = response.headers.get('content-type') || ''
    if (!response.ok || !contentType.includes('application/json')) {
      return { ...DEFAULT_KEYCLOAK_CONFIG }
    }

    const data = (await response.json()) as Partial<KeycloakRuntimeConfig>
    return {
      url: (data.url?.trim() || DEFAULT_KEYCLOAK_CONFIG.url).replace(/\/+$/, ''),
      realm: data.realm?.trim() || DEFAULT_KEYCLOAK_CONFIG.realm,
      clientId: data.clientId?.trim() || DEFAULT_KEYCLOAK_CONFIG.clientId,
    }
  } catch {
    return { ...DEFAULT_KEYCLOAK_CONFIG }
  }
}

export const getValidAccessToken = async (): Promise<string | undefined> => {
  const kc = keycloakInstance
  if (!kc || !kc.authenticated) return undefined

  if (!refreshPromise) {
    refreshPromise = kc
      .updateToken(30)
      .then(() => {
        syncAuthState()
        return kc.token
      })
      .catch(async (error) => {
        console.warn('Keycloak token vernieuwen mislukt, opnieuw inloggen:', error)
        await kc.login({ redirectUri: window.location.href })
        return undefined
      })
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

export const initKeycloak = async (): Promise<boolean> => {
  if (initPromise) return initPromise

  initPromise = (async () => {
    activeConfig = await loadRuntimeConfig()
    const kc = new Keycloak({
      url: activeConfig.url,
      realm: activeConfig.realm,
      clientId: activeConfig.clientId,
    })

    keycloakInstance = kc

    kc.onTokenExpired = () => {
      void getValidAccessToken()
    }

    kc.onAuthRefreshSuccess = () => {
      syncAuthState()
    }

    kc.onAuthLogout = () => {
      window.clearInterval(refreshTimer)
      syncAuthState()
    }

    const authenticated = await kc.init({
      onLoad: 'login-required',
      pkceMethod: 'S256',
      checkLoginIframe: false,
    })

    syncAuthState()

    if (authenticated) {
      window.clearInterval(refreshTimer)
      refreshTimer = window.setInterval(() => {
        void getValidAccessToken()
      }, 60_000)
    }

    return authenticated
  })().catch((error) => {
    initPromise = null
    throw error
  })

  return initPromise
}

export const loginWithKeycloak = async (): Promise<void> => {
  if (!keycloakInstance) {
    await initKeycloak()
    return
  }
  await keycloakInstance.login({ redirectUri: window.location.href })
}

export const logoutFromKeycloak = async (): Promise<void> => {
  window.clearInterval(refreshTimer)
  if (!keycloakInstance) return
  await keycloakInstance.logout({ redirectUri: window.location.origin })
}
