/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // @ts-expect-error - Vitest 2.x and Vite 7 conflict
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/tests/setup.ts",
    // Placeholders, so tests run without .env.local and never use real Firebase values
    env: {
      VITE_FIREBASE_API_KEY: "test-api-key",
      VITE_FIREBASE_PROJECT_ID: "test-project"
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/main.tsx",
        "src/vite-env.d.ts",
        "src/types/**",
        "src/assets/**",
        "src/private/**",
        "src/tests/**"
      ]
    }
  }
})
