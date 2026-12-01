// WhatsApp worker: holds the WhatsApp connection, answers WhatsApp chats, posts the hourly report.
// On Vercel it runs as the "whatsapp" Daemon (always on, no inbound traffic). Locally `npm start` runs it too.
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { connectDb } from './db.js';
import { seedKnowledgeIfEmpty, loadModel } from './engine/knowledge.js';
import { getSettings } from './engine/settings.js';
import { runWorker, shutdownWorker } from './whatsapp/bridge.js';
import { startScheduler } from './reports/send.js';

export async function startWorker() {
  await connectDb();
  await getSettings();
  await seedKnowledgeIfEmpty();
  const m = await loadModel();
  console.log(`🧠 Worker model: ${m.entries} answers, ${m.questions} examples`);
  await runWorker();
  startScheduler();
}

// Run directly: `node src/worker.js`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // health check for the Vercel Daemon livenessProbe
  http.createServer((req, res) => { res.writeHead(200); res.end('ok'); }).listen(Number(process.env.HEALTH_PORT || 8080));
  process.on('SIGTERM', async () => {
    console.log('SIGTERM – closing WhatsApp');
    await shutdownWorker().catch(() => {});
    process.exit(0);
  });
  startWorker().catch((e) => { console.error('Worker failed:', e.message); process.exit(1); });
}
