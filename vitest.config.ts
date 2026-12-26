import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['proves/**/*.test.ts'], testTimeout: 15000 } })
