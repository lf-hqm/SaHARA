import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
export default async function launch() {
  const server = spawn(process.execPath, ['server.ts'], {
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '43859',
      HOST: '127.0.0.1',
      SUPABASE_URL: '',
      SUPABASE_SECRET_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      JWT_SECRET: randomBytes(48).toString('hex'),
    },
  });
  for (let i = 0; i < 60; i++) {
    await delay(200);
    if (server.exitCode !== null) throw new Error('Local test server failed to start');
    try {
      const r = await fetch('http://127.0.0.1:43859/api/health');
      if (r.ok && (await r.json()).is_demo_mode)
        return async () => {
          server.kill();
        };
    } catch {
      /* waiting for the new process */
    }
  }
  server.kill();
  throw new Error('No isolated demo server');
}
