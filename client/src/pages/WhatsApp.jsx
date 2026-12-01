import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../components/ui.jsx';

const LABEL = {
  connected: '✅ Connected', qr: '📷 Scan the QR code', starting: '⏳ Starting…',
  reconnecting: '🔄 Reconnecting… (automatic – the link is kept)', stopped: '⏸ Stopped (still linked – press Connect)',
  logged_out: '🔒 Unlinked – press Connect to link again', replaced: '⚠️ Another copy of the bot is using this login – stop the other copy',
  blocked: '⛔ WhatsApp refused this number – retrying every 10 min',
  version_error: '⚠️ WhatsApp rejected the connection (405) – trying other WhatsApp Web versions…', worker_offline: '⛔ WhatsApp worker is not running',
};

export default function WhatsApp() {
  const [st, setSt] = useState(null);
  const [groups, setGroups] = useState(null);
  const [settings, setSettings] = useState(null);
  const [testTo, setTestTo] = useState('');
  const [ver, setVer] = useState(null);
  const [pairNo, setPairNo] = useState('');
  const [pairing, setPairing] = useState(false);
  const pair = async () => {
    setPairing(true);
    try { const r = await api('/admin/wa/pair', { method: 'POST', body: { phone: pairNo } }); setSt(r); toast(`Code: ${r.code}`); }
    catch (e) { toast(e.message, 'err'); } finally { setPairing(false); }
  };

  useEffect(() => {
    const load = () => api('/admin/wa/status').then(setSt).catch(() => {});
    load();
    api('/admin/settings').then((r) => setSettings(r.settings));
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (st?.groups?.length && !groups) setGroups(st.groups); }, [st]);

  const [busy, setBusy] = useState(false);
  const act = async (path) => {
    setBusy(true);
    try { setSt(await api('/admin/wa/' + path, { method: 'POST' })); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const loadGroups = () => api('/admin/wa/groups').then(setGroups).catch((e) => toast(e.message, 'err'));
  const toggleGroup = async (id) => {
    const cur = settings.report.groups || [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    const r = await api('/admin/settings', { method: 'PUT', body: { report: { groups: next } } });
    setSettings(r.settings);
    toast('Saved report groups');
  };
  if (!st) return <div className="loading">Loading…</div>;

  return (
    <div>
      <h1>📱 WhatsApp</h1>
      <div className="grid2">
        <div className="card">
          <h3>{LABEL[st.status] || st.status}</h3>
          {st.me && <p>Linked number: <b>{st.me}</b></p>}
          {st.status === 'worker_offline' && (
            <p className="error small">The WhatsApp worker is not running. On Vercel: Project → <b>Daemons</b> → <b>whatsapp</b> must show a running instance (production deployment only). Locally: <code>npm start</code>.</p>
          )}
          {st.pairCode && (
            <div className="pair-box">
              <div className="pair-code">{st.pairCode}</div>
              <ol className="small">
                <li>On the bot phone ({st.pairPhone ? '+' + st.pairPhone : 'the number you entered'}): WhatsApp → ⋮ / Settings → <b>Linked devices</b> → <b>Link a device</b></li>
                <li>Tap <b>“Link with phone number instead”</b></li>
                <li>Type this code</li>
              </ol>
            </div>
          )}
          {!st.authSaved && !['connected', 'worker_offline'].includes(st.status) && (
            <div className="link-choice mt">
              <b className="small">Option 2 – link with phone number (no QR scan)</b>
              <div className="row gap mt">
                <input className="grow" placeholder="Bot WhatsApp number, e.g. 0771234567" value={pairNo} onChange={(e) => setPairNo(e.target.value)} />
                <button className="btn" disabled={pairing || !pairNo.trim()} onClick={pair}>{pairing ? 'Getting code…' : '🔢 Get code'}</button>
              </div>
              <p className="small muted">Option 1 is the QR code. Use either one.</p>
            </div>
          )}
          {st.qr && (
            <div className="qr-box">
              <img src={st.qr} alt="WhatsApp QR" />
              <ol className="small">
                <li>Open WhatsApp (Business) on the bot phone</li>
                <li>⋮ / Settings → <b>Linked devices</b> → <b>Link a device</b></li>
                <li>Scan this QR code</li>
              </ol>
            </div>
          )}
          <div className="row gap wrap mt">
            {['stopped', 'logged_out', 'blocked'].includes(st.status) && <button className="btn primary" onClick={() => act('start')}>▶ Connect WhatsApp</button>}
            {!['stopped', 'logged_out', 'worker_offline'].includes(st.status) && <button className="btn" onClick={() => act('stop')}>⏹ Stop</button>}
            {st.authSaved && <button className="btn danger-outline" onClick={() => confirm('Unlink this WhatsApp from the bot? You will need to scan a new QR.') && act('logout')}>Unlink / log out</button>}
          </div>
          {st.lastError && st.status !== 'connected' && <p className="small bad-t mt">{st.lastError}</p>}
          <details className="mt">
            <summary className="small">Advanced: WhatsApp Web version {st.workingVersion && <span className="muted">(working: {st.workingVersion})</span>}</summary>
            <p className="small muted">Empty = automatic (recommended). Only fill this if the QR / code never comes because of error 405. The version that last worked is shown above.</p>
            <div className="row gap">
              <input className="grow" placeholder="empty = automatic" value={ver ?? st.waVersion ?? ''} onChange={(e) => setVer(e.target.value)} />
              <button className="btn small" onClick={async () => { try { setSt(await api('/admin/wa/version', { method: 'POST', body: { version: ver ?? st.waVersion ?? '' } })); toast('Saved – reconnecting'); } catch (e) { toast(e.message, 'err'); } }}>Save & reconnect</button>
            </div>
            <button className="btn small mt" onClick={() => act('reconnect')}>🔄 Reconnect now</button>
          </details>
          <p className="muted small mt">⚠️ This uses WhatsApp Web (unofficial). Use a separate number for the bot, only answer people who message first, never bulk-send.</p>
        </div>
        <div className="card">
          <h3>Hourly report groups</h3>
          {st.status !== 'connected' ? <p className="muted">Connect WhatsApp to see your groups.</p> : (
            <>
              <p className="muted small">Tick the staff group(s) where the bot posts the hourly report. (Add the bot number to the group first.)</p>
              <button className="btn small" onClick={loadGroups}>↻ Refresh groups</button>{busy && <span className="muted small"> working…</span>}
              <div className="group-list">
                {(groups || []).map((g) => (
                  <label key={g.id} className="check group-item">
                    <input type="checkbox" checked={(settings?.report.groups || []).includes(g.id)} onChange={() => toggleGroup(g.id)} />
                    <span className="grow">{g.name}</span><small className="muted">{g.size} members</small>
                  </label>
                ))}
                {groups && !groups.length && <p className="muted">This number is not in any group yet.</p>}
              </div>
            </>
          )}
          <h4 className="mt">Send a test message</h4>
          <div className="row gap">
            <input className="grow" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="0771234567 or group id" />
            <button className="btn" disabled={st.status !== 'connected'} onClick={async () => { try { await api('/admin/wa/send-test', { method: 'POST', body: { to: testTo } }); toast('Sent'); } catch (e) { toast(e.message, 'err'); } }}>Send</button>
          </div>
        </div>
      </div>
      <div className="card mt">
        <h3>Log</h3>
        <pre className="log">{(st.log || []).join('\n') || '—'}</pre>
      </div>
    </div>
  );
}
