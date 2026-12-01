import { useState } from 'react';
import { api } from '../api.js';
import { Modal, toast } from './ui.jsx';

/** Admin marks a bot reply as wrong and teaches the right answer. */
export default function CorrectModal({ message, question, canSend, onClose, onSaved }) {
  const [q, setQ] = useState(question || '');
  const [answer, setAnswer] = useState(message.text || '');
  const [mode, setMode] = useState('new');
  const [send, setSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const fromKb = message.source === 'kb' && message.kb;

  const save = async () => {
    setBusy(true);
    try {
      await api(`/admin/messages/${message.id || message._id}/wrong`, { method: 'POST', body: { question: q, answer, mode, sendToCustomer: send } });
      toast('🧠 Trained! The bot will use this answer from now on.');
      onSaved?.();
      onClose();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <Modal title="✗ Wrong answer – teach the correct one" onClose={onClose} wide>
      <label className="lbl">Customer question</label>
      <textarea rows={2} value={q} onChange={(e) => setQ(e.target.value)} />
      <label className="lbl">Correct answer <small>(you can use *bold* and {'{{price3}}'} values)</small></label>
      <textarea rows={8} value={answer} onChange={(e) => setAnswer(e.target.value)} autoFocus />
      {fromKb && (
        <div className="radio-row">
          <label><input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} /> Only for this kind of question (new answer)</label>
          <label><input type="radio" checked={mode === 'update'} onChange={() => setMode('update')} /> Replace the old answer everywhere</label>
        </div>
      )}
      {canSend && <label className="check"><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> Also send this correct answer to the customer now</label>}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={busy || !answer.trim()} onClick={save}>{busy ? 'Saving…' : '🧠 Save & train'}</button>
      </div>
    </Modal>
  );
}
