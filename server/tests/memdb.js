// Tiny in-memory stand-in for the Mongoose models used by the trainer flow (tests only – no MongoDB needed).
import mongoose from 'mongoose';

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : Array.isArray(o) && isNaN(k) ? o.map((x) => x?.[k]) : o[k]), obj);
// deep copy that keeps ObjectId / Date objects (like Mongo .lean())
function clone(v) {
  if (v == null || typeof v !== 'object') return v;
  if (v instanceof Date) return new Date(v);
  if (v instanceof mongoose.Types.ObjectId) return v;
  if (Array.isArray(v)) return v.map(clone);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)]));
}
const flat = (v) => (Array.isArray(v) ? v.flat(Infinity) : [v]);
const eq = (a, b) => String(a) === String(b) || (a instanceof Date && b instanceof Date && +a === +b);

function test(doc, filter = {}) {
  return Object.entries(filter).every(([k, cond]) => {
    if (k === '$or') return cond.some((f) => test(doc, f));
    const vals = flat(get(doc, k));
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !mongoose.isValidObjectId(cond) && Object.keys(cond).some((x) => x.startsWith('$'))) {
      return Object.entries(cond).every(([op, v]) => {
        if (op === '$in') return vals.some((x) => v.some((y) => eq(x, y)));
        if (op === '$ne') return !vals.some((x) => eq(x, v));
        if (op === '$lt') return vals.some((x) => x != null && x < v);
        if (op === '$lte') return vals.some((x) => x != null && x <= v);
        if (op === '$gte') return vals.some((x) => x != null && x >= v);
        if (op === '$exists') return (vals[0] !== undefined) === v;
        throw new Error('op ' + op);
      });
    }
    if (cond === null) return vals.every((x) => x == null);
    return vals.some((x) => eq(x, cond));
  });
}

function update(doc, u) {
  for (const [k, v] of Object.entries(u.$set || {})) doc[k] = v;
  for (const [k, v] of Object.entries(u.$inc || {})) doc[k] = (doc[k] || 0) + v;
  for (const [k, v] of Object.entries(u.$push || {})) { doc[k] = doc[k] || []; if (v?.$each) doc[k].push(...v.$each); else doc[k].push(v); }
  doc.updatedAt = new Date();
}

export function mockModel(Model, rows = []) {
  const wrap = (d) => {
    if (!d) return d;
    const doc = new Model(d);                     // real schema defaults + validation
    doc.save = async () => {
      await doc.validate();
      const plain = doc.toObject();
      plain.updatedAt = new Date();
      plain.createdAt = plain.createdAt || new Date(Date.now() - 1);
      const i = rows.findIndex((r) => eq(r._id, doc._id));
      if (i >= 0) rows[i] = plain; else rows.push(plain);
      return doc;
    };
    return doc;
  };
  const query = (list, one = false) => {
    let out = list;
    const q = {
      sort(spec) { const [[k, dir]] = Object.entries(spec); out = [...out].sort((a, b) => ((a[k] ?? 0) > (b[k] ?? 0) ? dir : -dir)); return q; },
      limit(n) { out = out.slice(0, n); return q; },
      populate() { return q; },
      lean() { q._lean = true; return q; },
      then(res, rej) {
        const r = one ? out[0] : out;
        const v = q._lean ? clone(r ?? null) : one ? wrap(r) : r.map(wrap);
        return Promise.resolve(v ?? null).then(res, rej);
      },
      catch(fn) { return q.then(undefined, fn); },
    };
    return q;
  };
  Model.find = (f) => query(rows.filter((r) => test(r, f)));
  Model.findOne = (f) => query(rows.filter((r) => test(r, f)), true);
  Model.findById = (id) => query(rows.filter((r) => eq(r._id, id)), true);
  Model.exists = async (f) => (rows.some((r) => test(r, f)) ? { _id: 1 } : null);
  Model.countDocuments = async (f) => rows.filter((r) => test(r, f)).length;
  Model.create = async (d) => { const doc = wrap(d); await doc.save(); return doc; };
  Model.insertMany = async (list) => Promise.all(list.map(Model.create));
  Model.deleteMany = async (f) => { for (let i = rows.length - 1; i >= 0; i--) if (test(rows[i], f)) rows.splice(i, 1); };
  Model.updateOne = async (f, u, o = {}) => { const r = rows.find((x) => test(x, f)); if (r) update(r, u); else if (o.upsert) { const n = { _id: new mongoose.Types.ObjectId(), ...f }; update(n, u); rows.push(n); } };
  Model.updateMany = async (f, u) => { rows.filter((x) => test(x, f)).forEach((r) => update(r, u)); };
  Model.findOneAndUpdate = (f, u, o = {}) => {
    let list = rows.filter((x) => test(x, f));
    if (o.sort) { const [[k, dir]] = Object.entries(o.sort); list = list.sort((a, b) => ((a[k] ?? 0) > (b[k] ?? 0) ? dir : -dir)); }
    const r = list[0];
    if (r) update(r, u);
    return query(r ? [r] : [], true);
  };
  return rows;
}
