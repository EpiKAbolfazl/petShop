import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'app/backend/tests/**/*.test.ts',
      'app/frontend/tests/**/*.test.{ts,tsx}',
    ],
    exclude: ['**/*.integration.test.ts'],
  },
});
