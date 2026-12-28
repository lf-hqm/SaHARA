import { existsSync } from 'node:fs';
import 'dotenv/config';

process.env.NODE_ENV = 'production';
if (!existsSync('dist/index.html')) throw new Error('Build the client with npm run build before starting.');
if ((process.env.JWT_SECRET || '').trim().length < 32) {
  throw new Error('Set JWT_SECRET in your host secrets or use npm run preview for a disposable demo.');
}
await import('../server.ts');
