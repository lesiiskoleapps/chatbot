// Local / VPS / Docker: one process runs the website, the API and the WhatsApp worker (`npm start`).
// (On Vercel: app.js = Vercel Function, worker.js = Vercel Daemon.)
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import app, { ready } from './app.js';
import { startWorker } from './worker.js';

if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
} else {
  app.get('/', (req, res) => res.send('API running. Build the client: npm run build (in the project folder).'));
}

async function main() {
  await ready();
  if (process.env.RUN_WORKER !== 'false') await startWorker();
  app.listen(config.port, () => console.log(`🚀 http://localhost:${config.port}`));
}

main().catch((e) => {
  console.error('Startup failed:', e.message);
  process.exit(1);
});
