import { defineConfig } from '@playwright/test';

if (!process.env.TEST_DATABASE_URL || new URL(process.env.TEST_DATABASE_URL).hostname !== '127.0.0.1') {
  throw new Error('Set TEST_DATABASE_URL to a disposable seeded PostgreSQL instance on 127.0.0.1');
}
const baseURL = 'http://127.0.0.1:3107';
const api = 'http://127.0.0.1:55482';

export default defineConfig({
  testMatch: 'checkout.spec.ts',
  timeout: 45000,
  use:{baseURL, channel:process.env.TEST_BROWSER || undefined},
  webServer:[
    {
      command:'node src/server.js', cwd:'../backend', url:api+'/ready',
      env:{NODE_ENV:'test',HOST:'127.0.0.1',PORT:'55482',ALLOW_MOCK_PAYMENT:'true',
        REDIS_URL:'',FRONTEND_URL:baseURL,JWT_SECRET:'isolated-local-test-only',
        DATABASE_URL:process.env.TEST_DATABASE_URL || 'disabled',DIRECT_URL:process.env.TEST_DATABASE_URL || 'disabled'}
    },
    {command:'node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3107',url:baseURL}
  ]
});
