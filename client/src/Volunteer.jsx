import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth, google } from './firebase.js';
import { toast, ask } from './popup.js';

export default function Volunteer({ mosque, lang }) {
  const [user, setUser] = useState(null);
  const [info, setInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const tr = (bn, en) => (lang === 'bn' ? bn : en);
  const base = `/api/mosques/${mosque._id}`;

  async function call(path, options = {}, who = auth.currentUser) {
    const headers = { 'Content-Type': 'application/json' };
    if (who) headers.Authorization = `Bearer ${await who.getIdToken()}`;
    const res = await fetch(base + path, { ...options, headers });
    if (!res.ok) throw new Error(res.status);
    return res;
  }

  async function load(who = auth.currentUser) {
    const data = await (await call('/volunteer', {}, who)).json();
    setInfo(data);
    setMessages(data.mine ? await (await call('/messages', {}, who)).json() : []);
  }

  const failText = tr('হয়নি। আবার চেষ্টা করুন।', 'That did not work. Try again.');
  const fail = () => toast(failText, 'error');

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); load(u).catch(() => setStatus(failText)); }), []);

  async function join() {
    try {
      const who = auth.currentUser ?? (await signInWithPopup(auth, google)).user;
      await call('/volunteer', { method: 'POST' }, who);
      await load(who);
      toast(tr('আপনি এখন স্বেচ্ছাসেবক', 'You are now a volunteer'));
    } catch { fail(); }
  }

  async function leave() {
    try {
      await call('/volunteer', { method: 'DELETE' });
      await load();
      toast(tr('আপনি আর স্বেচ্ছাসেবক নন', 'You stopped volunteering'));
    } catch { fail(); }
  }

  async function erase(id) {
    if (!await ask(tr('বার্তাটি মুছবেন?', 'Delete this message?'), lang)) return;
    try {
      await call(`/messages/${id}`, { method: 'DELETE' });
      await load();
      toast(tr('বার্তা মুছে ফেলা হয়েছে', 'Message deleted'));
    } catch { fail(); }
  }

  async function send() {
    try {
      await call('/messages', { method: 'POST', body: JSON.stringify({ text }) });
      setText('');
      await load();
      toast(tr('পাঠানো হয়েছে', 'Sent'));
    } catch { fail(); }
  }

  if (!info) return <p role="status">{status}</p>;

  return (
    <div>
      {info.count ? (
        <>
          <p>{tr('আপনার বার্তা একজন স্বেচ্ছাসেবকের কাছে যাবে, যিনি মসজিদ কর্তৃপক্ষের কেউ নাও হতে পারেন।',
            'Your message goes to a volunteer, who may not be from the mosque authority.')}</p>
          <textarea rows="4" maxLength="500" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={tr('অভিযোগ বা পরামর্শ লিখুন', 'Write a complaint or suggestion')} />
          <button disabled={!text.trim()} onClick={send}>{tr('পাঠান', 'Send')}</button>
        </>
      ) : (
        <p>{tr('এই মসজিদে এখনো কোনো স্বেচ্ছাসেবক নেই, তাই বার্তা পাঠানো যাচ্ছে না।',
          'This mosque has no volunteer yet, so a message cannot be delivered.')}</p>
      )}
      <p role="status">{status}</p>
      {info.mine ? (
        <>
          <h2>{tr('বার্তাসমূহ', 'Messages')}</h2>
          {messages.map((m) => <article key={m._id}>{m.text}<small>{new Date(m.createdAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</small><button className="plain" onClick={() => erase(m._id)}>{tr('মুছুন', 'Delete')}</button></article>)}
          {!messages.length && <p>{tr('কোনো বার্তা নেই', 'No messages yet')}</p>}
          <small>{user?.email}</small>
          <button onClick={leave}>{tr('স্বেচ্ছাসেবক থেকে সরে যান', 'Stop volunteering')}</button>
        </>
      ) : (
        <button onClick={join}>{tr('এই মসজিদের স্বেচ্ছাসেবক হোন (Google)', 'Volunteer for this mosque (Google)')}</button>
      )}
    </div>
  );
}
