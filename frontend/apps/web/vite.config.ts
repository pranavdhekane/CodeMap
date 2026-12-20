import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const rootDir = resolve(import.meta.dirname, "../../..")
  const frontendDir = resolve(import.meta.dirname, "../..")
  const envPrefixes = [
    "RUN_LOCAL",
    "VITE_",
    "CODEMAP_",
    "BACKEND_URL",
    "APP_VERSION",
    "WEB_APP_URL",
  ]

  // Load environment variables from repo root, frontend/, and apps/web (most specific wins)
  const rootEnv = loadEnv(mode, rootDir, envPrefixes)
  const frontendEnv = loadEnv(mode, frontendDir, envPrefixes)
  const localEnv = loadEnv(mode, import.meta.dirname, envPrefixes)
  const env = { ...rootEnv, ...frontendEnv, ...localEnv }

  const isLocal =
    env.RUN_LOCAL === "true" ||
    env.RUN_LOCAL === "1" ||
    env.VITE_RUN_LOCAL === "true" ||
    env.CODEMAP_MODE === "local" ||
    env.VITE_CODEMAP_MODE === "local"

  const backendUrl = (env.VITE_BACKEND_URL || env.BACKEND_URL)
    ?.trim()
    .replace(/\/+$/, "")
  const apiUrl = env.VITE_API_URL?.trim()
  const appVersion = (env.APP_VERSION || env.VITE_APP_VERSION || "dev").trim()
  const webAppUrl = (
    env.WEB_APP_URL ||
    env.VITE_WEB_APP_URL ||
    "https://codemap-cloud.vercel.app"
  )
    .trim()
    .replace(/\/+$/, "")

  if (
    command === "serve" &&
    !backendUrl &&
    !(apiUrl && /^https?:\/\//.test(apiUrl))
  ) {
    console.warn(
      "[vite] VITE_BACKEND_URL is not set in frontend/.env; /api dev proxy is disabled."
    )
  }

  return {
    envDir: frontendDir,
    plugins: [react(), tailwindcss()],
    define: {
      __RUN_LOCAL__: JSON.stringify(isLocal),
      __APP_VERSION__: JSON.stringify(appVersion),
      __WEB_APP_URL__: JSON.stringify(webAppUrl),
      "import.meta.env.RUN_LOCAL": JSON.stringify(isLocal ? "true" : "false"),
      "import.meta.env.VITE_CODEMAP_MODE": JSON.stringify(
        isLocal ? "local" : "cloud"
      ),
      ...(backendUrl
        ? { "import.meta.env.VITE_BACKEND_URL": JSON.stringify(backendUrl) }
        : {}),
      ...(apiUrl
        ? { "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl) }
        : {}),
    },
    ...(backendUrl
      ? {
          server: {
            proxy: {
              "/api": {
                target: backendUrl,
                changeOrigin: true,
              },
            },
          },
        }
      : {}),
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
  }
})
