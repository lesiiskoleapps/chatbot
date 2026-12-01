import { useEffect, useState, useCallback } from 'react';
import { api, download, fmtDate, phone0 } from '../api.js';
import { Tabs, toast } from '../components/ui.jsx';

const STATUS = [['new', 'New'], ['called', 'Called'], ['registered', 'Registered'], ['not_interested', 'Not interested']];

export default function Leads() {
  const [tab, setTab] = useState('leads');
  const [test, setTest] = useState(false);
  return (
    <div>
      <div className="page-head">
        <h1>✅ Leads</h1>
        <label className="check small"><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /> Show test leads</label>
      </div>
      <p className="muted small">One lead per phone number. If someone sends a number we already have, it is <b>not saved again</b> – it is listed under Duplicates.</p>
      <Tabs tabs={[['leads', 'Leads'], ['dups', '🔁 Duplicates']]} value={tab} onChange={setTab} />
      {tab === 'leads' ? <LeadList test={test} /> : <DupList test={test} />}
    </div>
  );
}

function LeadList({ test }) {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ q: '', status: '', from: '', to: '', dup: '' });
  const params = () => new URLSearchParams({ ...f, test: test ? '1' : '0' });
  const load = useCallback(() => api('/admin/leads?' + params()).then(setRows).catch((e) => toast(e.message, 'err')), [f, test]);
  useEffect(() => { load(); }, [load]);
  const patch = async (id, body) => { await api(`/admin/leads/${id}`, { method: 'PATCH', body }); load(); };
  const del = async (id) => { if (confirm('Delete this lead?')) { await api(`/admin/leads/${id}`, { method: 'DELETE' }); load(); } };
  return (
    <>
      <div className="filters">
        <input placeholder="Search name / phone" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">All status</option>{STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <label className="check small"><input type="checkbox" checked={f.dup === '1'} onChange={(e) => setF({ ...f, dup: e.target.checked ? '1' : '' })} /> Has duplicates</label>
        <button className="btn" onClick={() => download('/admin/leads.csv?' + params(), 'alc-leads.csv')}>⬇ Excel (CSV)</button>
      </div>
      <div className="muted small">{rows.length} leads</div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Date</th><th>Name</th><th>Phone</th><th>Shy / subjects</th><th>From</th><th>Status</th><th>Dup.</th><th>Note</th><th></th></tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l._id}>
                <td data-l="Date">{fmtDate(l.createdAt)}</td>
                <td data-l="Name"><b>{l.name}</b></td>
                <td data-l="Phone"><a href={`tel:${l.phoneDisplay}`}>{l.phoneDisplay}</a></td>
                <td data-l="Shy / subj.">{l.shy ? <span className="chip info">{['', '1st', '2nd', '3rd'][l.shy]} shy</span> : ''} {(l.subjects || []).join(', ')}</td>
                <td data-l="From">{l.channel === 'whatsapp' ? `🟢 ${l.fromDisplay}` : l.channel === 'web' ? '🌐 web' : '🧪 test'}</td>
                <td data-l="Status"><select value={l.status} onChange={(e) => patch(l._id, { status: e.target.value })}>{STATUS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td>
                <td data-l="Duplicates">{l.duplicates?.length ? <span className="chip warn" title={l.duplicates.map((d) => `${phone0(d.from)} ${d.name || ''} ${fmtDate(d.at)}`).join('\n')}>{l.duplicates.length}×</span> : '–'}</td>
                <td data-l="Note"><input className="note-in" defaultValue={l.note} onBlur={(e) => e.target.value !== l.note && patch(l._id, { note: e.target.value })} placeholder="note…" /></td>
                <td><button className="icon-btn" onClick={() => del(l._id)} title="Delete">🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DupList({ test }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/admin/duplicates?test=' + (test ? '1' : '0')).then(setRows).catch((e) => toast(e.message, 'err')); }, [test]);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>When</th><th>Number sent again</th><th>Original lead</th><th>Sent again by</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td data-l="When">{fmtDate(r.dup.at)}</td>
              <td data-l="Number"><b>{r.phoneDisplay}</b></td>
              <td data-l="Original">{r.name} <small className="muted">({fmtDate(r.leadAt)})</small></td>
              <td data-l="Sent by">{r.dup.channel === 'whatsapp' ? '🟢 ' + (r.fromDisplay || '') : r.dup.channel === 'web' ? '🌐 web' : '🧪 test'} {r.dup.name && `– ${r.dup.name}`}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={4} className="muted">No duplicates 👍</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
