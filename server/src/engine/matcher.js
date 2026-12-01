// The bot's local "model": TF-IDF over character 3-grams + words + concept tokens, cosine similarity.
// Trained from the Knowledge collection (script answers + admin corrections). Rebuilt in milliseconds on every change.
import { fold, concepts } from './normalize.js';

function features(text) {
  const f = fold(text);
  const feats = new Map();
  const add = (k, w) => feats.set(k, (feats.get(k) || 0) + w);
  for (const word of f.split(' ').filter(Boolean)) {
    add('w:' + word, 2);
    const padded = ` ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) add('c:' + padded.slice(i, i + 3), 1);
  }
  for (const c of concepts(f)) add(c, 4);
  return feats;
}

export class Matcher {
  constructor() {
    this.docs = [];      // { id, q, vec, norm }
    this.idf = new Map();
    this.size = 0;
  }

  /** entries: [{ _id, questions: [] , status }] */
  build(entries) {
    const raw = [];
    for (const e of entries) {
      for (const q of e.questions || []) {
        if (!q || !q.trim()) continue;
        raw.push({ id: String(e._id), q, feats: features(q), pending: e.status === 'pending' });
      }
    }
    const df = new Map();
    for (const d of raw) for (const k of d.feats.keys()) df.set(k, (df.get(k) || 0) + 1);
    const N = raw.length || 1;
    this.idf = new Map([...df].map(([k, n]) => [k, Math.log(1 + N / n)]));
    this.docs = raw.map((d) => {
      const vec = new Map();
      let norm = 0;
      for (const [k, tf] of d.feats) {
        const w = (1 + Math.log(tf)) * (this.idf.get(k) || 0);
        vec.set(k, w);
        norm += w * w;
      }
      return { id: d.id, q: d.q, vec, norm: Math.sqrt(norm) || 1, pending: d.pending };
    });
    this.size = raw.length;
    return this;
  }

  /** Best matching entries (one score per entry = its best question variant). */
  search(text, k = 3) {
    const feats = features(text);
    const N = this.docs.length || 1;
    const qv = new Map();
    let qn = 0;
    for (const [key, tf] of feats) {
      const w = (1 + Math.log(tf)) * (this.idf.get(key) ?? Math.log(1 + N));
      qv.set(key, w);
      qn += w * w;
    }
    qn = Math.sqrt(qn) || 1;
    const best = new Map();
    for (const d of this.docs) {
      let dot = 0;
      for (const [key, w] of qv) { const dw = d.vec.get(key); if (dw) dot += w * dw; }
      const score = dot / (qn * d.norm);
      const cur = best.get(d.id);
      if (!cur || score > cur.score) best.set(d.id, { id: d.id, score, q: d.q, pending: d.pending });
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, k);
  }
}

export const matcher = new Matcher();
