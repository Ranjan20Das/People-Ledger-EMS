import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { getDb } from './server/config/database.ts';
import { getPort } from './server/config/env.ts';
import routes from './server/controller/routes.ts';
import { errorHandler } from './server/exception/errors.ts';
import { attachSession } from './server/security/authMiddleware.ts';

async function startServer() {
  // Initialize SQLite schema and seed data before accepting requests
  getDb();

  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  // REST API + OAuth Callback routes
  app.use(routes);

  // JSON error handler for API routes
  app.use('/api', errorHandler);

  const port = getPort();
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(errorHandler);

  app.listen(port, '0.0.0.0', () => {
    console.log(`PeopleLedger server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
