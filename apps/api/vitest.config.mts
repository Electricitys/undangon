import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    // These are server-side Payload API tests. Under jsdom, Buffers come from a
    // different realm, which makes upload MIME sniffing (`file-type`) throw
    // "Could not read uploaded file for type detection". Add a
    // `// @vitest-environment jsdom` pragma to any future DOM-dependent spec.
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/int/**/*.int.spec.ts'],
    // Vitest defaults to 5s, which these are not: every spec file boots its own
    // Payload (seeds included) and they all talk to one Postgres, so a test's
    // wall-clock depends on how many workers happen to be querying beside it.
    // At 21 spec files the default was survivable; adding the guest specs pushed
    // the slowest cases — uploads, which run sharp four times per fixture — over
    // it perhaps one run in five, always on a *different* suite and never with a
    // failed assertion. That is the signature of a timeout, not a bug, and
    // raising the ceiling is the honest fix rather than retrying until green.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
