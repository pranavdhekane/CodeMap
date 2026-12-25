const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

/** True when the backend is the local server that also served this page.
 * localhost and 127.0.0.1 are different origins, so an absolute URL would be blocked by CORS. */
function servedByBackend(backendUrl: string): boolean {
  try {
    const { hostname, port } = new URL(backendUrl)
    return (
      LOOPBACK_HOSTS.includes(hostname) &&
      LOOPBACK_HOSTS.includes(window.location.hostname) &&
      port === window.location.port
    )
  } catch {
    return false
  }
}

function resolveApiBaseUrl(): string {
  const explicitApiUrl = import.meta.env.VITE_API_URL?.trim()
  if (explicitApiUrl) {
    return explicitApiUrl.replace(/\/+$/, "")
  }

  // In dev, relative /api requests flow through Vite's server.proxy to VITE_BACKEND_URL.
  if (!import.meta.env.DEV) {
    const backendUrl = import.meta.env.VITE_BACKEND_URL?.trim()
    if (backendUrl && !servedByBackend(backendUrl)) {
      return `${backendUrl.replace(/\/+$/, "")}/api`
    }
  }

  return "/api"
}

/** Base URL for all backend API requests. */
export const apiBaseUrl = resolveApiBaseUrl()
