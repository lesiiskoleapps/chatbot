// The web API (Express). On Vercel this file runs as a Vercel Function (default export = the app).
import express from 'express';
import cors from 'cors';
import { connectDb } from './db.js';
import { seedKnowledgeIfEmpty, ensureModelFresh } from './engine/knowledge.js';
import { getSettings } from './engine/settings.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import { publicChat, testChat } from './routes/chat.js';

let readyP = null;
/** Connect + load the trained model once per instance. */
export function ready() {
  if (!readyP) {
    readyP = (async () => {
      await connectDb();
      await getSettings();
      await seedKnowledgeIfEmpty();
      await ensureModelFresh();
    })().catch((e) => { readyP = null; throw e; });
  }
  return readyP;
}

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '6mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', async (req, res, next) => {
  try { await ready(); next(); } catch (e) { res.status(503).json({ error: 'Database not reachable: ' + e.message }); }
});
app.use('/api/auth', authRoutes);
app.use('/api/public', publicChat);
app.use('/api/test', testChat);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

export default app;
