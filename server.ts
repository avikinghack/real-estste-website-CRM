import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { ensureSeeded } from './src/db/seed.ts';
import { attachSession, verifyCsrfOnMutation } from './src/middleware/auth.ts';
import { publicRouter } from './src/server/routes-public.ts';
import { crmRouter } from './src/server/routes-crm.ts';
import { superAdminRouter } from './src/server/routes-superadmin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // Lazy database seeding on first API request (never runs eager startup probes!)
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureSeeded();
      next();
    } catch (error) {
      console.error('Lazy seed initialization failed:', error);
      res.status(503).json({ error: 'Database is initializing. Please retry shortly.' });
    }
  });

  app.use('/api', verifyCsrfOnMutation);
  app.use('/api', attachSession);

  // Mount versioned API routes
  app.use('/api/v1', publicRouter);
  app.use('/api/v1/crm', crmRouter);
  app.use('/api/v1/super-admin', superAdminRouter);

  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env['PORT']) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PropVault server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
