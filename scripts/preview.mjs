import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';

// Serve Vite's production output with the actual API, scoped to disposable demo data.
if (!existsSync('dist/index.html')) throw new Error('Run npm run build before npm run preview.');
Object.assign(process.env, {
  NODE_ENV: 'production',
  PORT: process.env.PORT || '4173',
  HOST: '127.0.0.1',
  JWT_SECRET: randomBytes(48).toString('hex'),
  SUPABASE_URL: '',
  SUPABASE_SECRET_KEY: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
});
await import('../server.ts');
