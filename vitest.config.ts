import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      enabled: true,
      reporter: ['text', 'lcov'],
      include: ['src/**/*'],
      exclude: ['src/index.ts', 'src/setup/types.ts', 'src/server.ts'],
      thresholds: {
        lines: 90,
        branches: 80,
        functions: 90,
        statements: 90
      },
    },
    globals: true
  },
})
