import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'modules/*/test/**/*.test.ts', 'extension/test/**/*.test.ts'],
    environment: 'jsdom',
  },
});
