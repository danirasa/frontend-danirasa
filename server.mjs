import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DIST_DIR = path.join(__dirname, 'dist')

const PORT = Number(process.env.PORT) || 8080
const NODE_RED_TARGET = (process.env.NODE_RED_URL || 'http://134.98.141.11:1880').replace(/\/+$/, '')
const KEYCLOAK_CONFIG = {
  url: (
    process.env.KEYCLOAK_URL || 'https://hydro-keycloak.belgiumcentral.cloudapp.azure.com'
  ).replace(/\/+$/, ''),
  realm: process.env.KEYCLOAK_REALM || 'HydroponicsRealm',
  clientId: process.env.KEYCLOAK_CLIENT_ID || 'hydroponics-frontend',
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

const proxyToNodeRed = (req, res) => {
  const targetUrl = new URL(req.url || '/', NODE_RED_TARGET)
  const client = targetUrl.protocol === 'https:' ? https : http

  const headers = { ...req.headers }
  delete headers.host
  delete headers.connection

  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers,
      timeout: 10000,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers)
      proxyRes.pipe(res)
    },
  )

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error('Upstream Node-RED timeout'))
  })

  proxyReq.on('error', (err) => {
    console.error(`[Proxy Error] ${req.method} ${targetUrl.href}:`, err.message)
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(
        JSON.stringify({
          error: 'Kan geen verbinding maken met Node-RED via proxy',
          details: err.message,
        }),
      )
    }
  })

  req.pipe(proxyReq)
}

const serveStatic = (req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://localhost:${PORT}`)
  const decodedPath = decodeURIComponent(parsedUrl.pathname)
  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '')
  let filePath = path.resolve(DIST_DIR, relativePath)

  // Voorkom path traversal buiten dist/
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Forbidden')
    return
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html')
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('dist/index.html niet gevonden. Draai eerst npm run build.')
    return
  }

  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'

  res.writeHead(200, { 'Content-Type': contentType })
  fs.createReadStream(filePath).pipe(res)
}

const server = http.createServer((req, res) => {
  const urlPath = req.url || '/'
  if (urlPath.startsWith('/api/')) {
    proxyToNodeRed(req, res)
    return
  }
  const pathname = new URL(urlPath, `http://localhost:${PORT}`).pathname
  if (pathname === '/auth-config.json') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(KEYCLOAK_CONFIG))
    return
  }
  serveStatic(req, res)
})

server.listen(PORT, () => {
  console.log(`HydroFarm server draait op poort ${PORT}`)
  console.log(`API proxy actief: /api/* -> ${NODE_RED_TARGET}/api/*`)
  console.log(`Keycloak actief: ${KEYCLOAK_CONFIG.url} (realm: ${KEYCLOAK_CONFIG.realm})`)
})
