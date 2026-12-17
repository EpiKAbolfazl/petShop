import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    include: ['app/backend/tests/**/*.integration.test.ts'],
  },
});
