/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Base URL for the API, including the "/api" suffix. Unset in dev — the
   * Vite proxy in vite.config.ts forwards "/api" to the local backend.
   */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
