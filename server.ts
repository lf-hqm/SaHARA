import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './src/server/apiRouter.ts';
import { getStorageModeInfo } from './src/server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  // Trust only the single reverse-proxy hop in managed production deployments (e.g. Cloud Run)
  // so direct connections cannot spoof X-Forwarded-For to bypass rate limiting.
  app.set('trust proxy', isProd || process.env.TRUST_PROXY === '1' ? 1 : false);

  // Baseline security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Mount SaHARA REST API
  app.use('/api', createApiRouter());

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, process.env.HOST === '127.0.0.1' ? '127.0.0.1' : '0.0.0.0', () => {
    const mode = getStorageModeInfo();
    console.log(`SaHARA MVP 2.0 listening on http://localhost:${PORT} (${mode.storage_mode})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SaHARA server:', err);
  process.exit(1);
});
