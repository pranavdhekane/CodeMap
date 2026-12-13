function resolveApiBaseUrl(): string {
  const explicitApiUrl = import.meta.env.VITE_API_URL?.trim()
  if (explicitApiUrl) {
    return explicitApiUrl.replace(/\/+$/, "")
  }

  // In dev, relative /api requests flow through Vite's server.proxy to VITE_BACKEND_URL.
  if (!import.meta.env.DEV) {
    const backendUrl = import.meta.env.VITE_BACKEND_URL?.trim()
    if (backendUrl) {
      return `${backendUrl.replace(/\/+$/, "")}/api`
    }
  }

  return "/api"
}

/** Base URL for all backend API requests. */
export const apiBaseUrl = resolveApiBaseUrl()
