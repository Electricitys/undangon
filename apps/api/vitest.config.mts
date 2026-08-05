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
  },
})
