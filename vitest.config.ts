import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      enabled: true,
      reporter: ['text', 'lcov'],
      include: ['src/**/*'],
      exclude: ['src/index.ts', 'src/setup/types.ts', 'src/server.ts'],
      lines: 90,
      branches: 85,
      functions: 90,
      statements: 90
    },
    globals: true,
    testMatch: ['tests/**/*.test.ts']
  },
})
