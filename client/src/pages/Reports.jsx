import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, waFormat } from '../api.js';
import { toast } from '../components/ui.jsx';

export default function Reports() {
  const [s, setS] = useState(null);
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [numbers, setNumbers] = useState('');
  const load = () => {
    api('/admin/settings').then((r) => { setS(r.settings.report); setNumbers((r.settings.report.numbers || []).join(', ')); });
    api('/admin/reports').then(setHistory);
  };
  useEffect(() => { load(); showPreview(false); }, []);
  const showPreview = (current) => api('/admin/reports/preview' + (current ? '?current=1' : '')).then(setPreview);
  const save = async () => {
    const report = { ...s, numbers: numbers.split(/[,\s]+/).map((x) => x.replace(/\D/g, '').replace(/^0/, '94')).filter(Boolean) };
    const r = await api('/admin/settings', { method: 'PUT', body: { report } });
    setS(r.settings.report);
    toast('Saved');
  };
  const sendNow = async (current) => {
    const r = await api('/admin/reports/send', { method: 'POST', body: { current } });
    toast(r.ok ? `Report sent to ${r.sentTo.length}` : r.error, r.ok ? 'ok' : 'err');
    load();
  };
  if (!s) return <div className="loading">Loading…</div>;
  return (
    <div>
      <h1>📈 Hourly WhatsApp report</h1>
      <div className="grid2">
        <div className="card">
          <label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Send the report every hour</label>
          <div className="row gap wrap mt">
            <label className="lbl-inline">From <input type="number" min="0" max="23" value={s.startHour} onChange={(e) => setS({ ...s, startHour: +e.target.value })} />:00</label>
            <label className="lbl-inline">to <input type="number" min="0" max="23" value={s.endHour} onChange={(e) => setS({ ...s, endHour: +e.target.value })} />:00</label>
            <label className="lbl-inline">at minute <input type="number" min="0" max="59" value={s.minute} onChange={(e) => setS({ ...s, minute: +e.target.value })} /></label>
          </div>
          <label className="check mt"><input type="checkbox" checked={s.includeLeadList} onChange={(e) => setS({ ...s, includeLeadList: e.target.checked })} /> List this hour's lead names + numbers</label>
          <p className="small mt">Groups: <b>{s.groups?.length || 0}</b> selected – choose them in <Link to="/admin/whatsapp">WhatsApp</Link>.</p>
          <label className="lbl">Also send to numbers (comma separated)</label>
          <input value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="0771234567, 0712345678" />
          <div className="row gap wrap mt">
            <button className="btn primary" onClick={save}>Save</button>
            <button className="btn" onClick={() => sendNow(false)}>📤 Send last hour now</button>
            <button className="btn" onClick={() => sendNow(true)}>📤 Send “so far this hour”</button>
          </div>
        </div>
        <div className="card">
          <div className="row gap"><h3 className="grow">Preview</h3><button className="btn small" onClick={() => showPreview(false)}>Last hour</button><button className="btn small" onClick={() => showPreview(true)}>This hour so far</button></div>
          {preview && <div className="wa-preview" dangerouslySetInnerHTML={{ __html: waFormat(preview.text) }} />}
        </div>
      </div>
      <div className="card mt">
        <h3>Sent reports</h3>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Time</th><th>Period</th><th>Result</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h._id}>
                  <td data-l="Time">{fmtDate(h.createdAt)} {h.manual && <span className="chip muted">manual</span>}</td>
                  <td data-l="Period">{fmtDate(h.from)} – {fmtDate(h.to)}</td>
                  <td data-l="Result">{h.ok ? <span className="chip good">sent to {h.sentTo.length}</span> : <span className="chip bad">{h.error}</span>}</td>
                </tr>
              ))}
              {!history.length && <tr><td colSpan={3} className="muted">No reports yet</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
