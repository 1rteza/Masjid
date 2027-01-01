import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase.js';

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah', 'khutbah'];

// Next Jamaat today or tomorrow. Jumuah replaces Dhuhr on Fridays.
function nextJamaat(times, now, held) {
  for (const day of [0, 1]) {
    const isFriday = (now.getDay() + day) % 7 === 5;
    for (const p of ['fajr', isFriday && held !== false && times?.jumuah ? 'jumuah' : 'dhuhr', 'asr', 'maghrib', 'isha']) {
      if (!times?.[p]) continue;
      const [h, m] = times[p].split(':').map(Number);
      const at = new Date(now);
      at.setDate(at.getDate() + day);
      at.setHours(h, m, 0, 0);
      if (at > now) return { p, at, minutes: Math.ceil((at - now) / 60000) };
    }
  }
  return null;
}

export default function Times({ mosque, t, lang, onSaved, tab }) {
  const [changes, setChanges] = useState({});
  const [status, setStatus] = useState('');
  const [now, setNow] = useState(new Date());
  const [editing, setEditing] = useState(false);
  const [mine, setMine] = useState(false);
  const hasTimes = PRAYERS.some((p) => mosque.times?.[p]);

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return setMine(false);
    const res = await fetch(`/api/mosques/${mosque._id}/volunteer`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
    setMine(res.ok && (await res.json()).mine);
  }), [tab]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const num = (n) => n.toLocaleString(locale);
  const next = nextJamaat(mosque.times, now, mosque.jumuahHeld);
  const left = next && (lang === 'bn'
    ? `${num(Math.floor(next.minutes / 60))} ঘণ্টা ${num(next.minutes % 60)} মিনিট বাকি`
    : `in ${Math.floor(next.minutes / 60)} h ${next.minutes % 60} min`);

  const tr = (bn, en) => (lang === 'bn' ? bn : en);
  const clock = (v) => new Date(`2000-01-01T${v}`).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const history = mosque.history ?? [];
  // latest change to this prayer within the last 3 days
  const recent = (p) => history.findLast((h) => h.prayer === p && !h.undone && now - new Date(h.at) < 3 * 86400000);

  async function act(action, question, options) {
    if (!window.confirm(question)) return;
    try {
      if (options.method === 'DELETE') options.headers = { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` };
      const res = await fetch(`/api/mosques/${mosque._id}/${action}`, options);
      if (!res.ok) throw new Error();
      onSaved(await res.json());
      setChanges({});
      setStatus('saved');
    } catch { setStatus('fail'); }
  }

  async function save() {
    try {
      const res = await fetch(`/api/mosques/${mosque._id}/times`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
      });
      if (!res.ok) throw new Error();
      onSaved(await res.json());
      setChanges({});
      setStatus('saved');
      setEditing(false);
    } catch { setStatus('fail'); }
  }

  const label = (p) => {
    if (p === 'khutbah') return tr('খুতবা', 'Khutbah');
    return p === 'jumuah' ? tr('জামাত', 'Jamaat') : t[p];
  };

  const row = (p) => (
    <div key={p} className={next?.p === p ? 'row active' : 'row'}>
      <span style={{ textAlign: 'left' }}>
        {label(p)}
        {recent(p)?.from && (
          <small style={{ display: 'block', fontWeight: 400, opacity: 0.7 }}>
            {tr('আগে ছিল', 'Was')} {clock(recent(p).from)}{' '}
            <button type="button" style={{ width: 'auto', minHeight: 32, margin: 0, padding: '0 .6rem', fontSize: '.85rem' }} className="ghost" onClick={(e) => {
              e.preventDefault(); act('undo', tr('আগের সময়ে ফিরবেন?', 'Go back to the old time?'),
                { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prayer: p }) });
            }}>
              ↩ {tr('ফেরান', 'Undo')}
            </button>
          </small>
        )}
      </span>
      {editing ? (
        <input type="time" aria-label={label(p)} value={changes[p] ?? mosque.times?.[p] ?? ''}
          onChange={(e) => { setChanges({ ...changes, [p]: e.target.value }); setStatus(''); }} />
      ) : (
        <b>{mosque.times?.[p] ? clock(mosque.times[p]) : '--'}</b>
      )}
    </div>
  );

  const isFriday = now.getDay() === 5;
  const held = changes.jumuahHeld ?? mosque.jumuahHeld;
  const jumuah = (
    <div className="jumuah">
      <h3>{t.jumuah}</h3>
      {editing ? (
        <div className="row">
          {tr('এখানে জুমা হয়?', 'Is Jumuah held here?')}
          <select value={held === undefined || held === null ? '' : String(held)} aria-label={t.jumuah}
            onChange={(e) => { if (e.target.value) setChanges({ ...changes, jumuahHeld: e.target.value === 'true' }); }}>
            <option value="">{tr('জানা নেই', 'Not set')}</option>
            <option value="true">{tr('হ্যাঁ', 'Yes')}</option>
            <option value="false">{tr('না', 'No')}</option>
          </select>
        </div>
      ) : (
        <p>{held === true ? `✅ ${tr('এখানে জুমা হয়', 'Jumuah is held here')}`
          : held === false ? `❌ ${tr('এখানে জুমা হয় না', 'Jumuah is not held here')}`
            : tr('জুমা হয় কিনা জানা নেই', 'Not known if Jumuah is held here')}</p>
      )}
      {held !== false && ['khutbah', 'jumuah'].map(row)}
    </div>
  );

  return (
    <div>
      {mosque.jumuahHeld === false && (
        <p role="alert" style={{ margin: '0 0 .75rem', padding: '.75rem', borderRadius: 12, background: '#b3261e', color: '#fff', fontWeight: 600, fontSize: '1.1rem' }}>
          {lang === 'bn' ? 'এই মসজিদে জুমার নামাজ হয় না' : 'Jumuah is not held at this mosque'}
        </p>
      )}
      {next && (
        <div className="next">
          <span>{lang === 'bn' ? 'পরবর্তী জামাত' : 'Next Jamaat'}: {t[next.p]}</span>
          <strong>{next.at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</strong>
          <span>{left}</span>
        </div>
      )}
      {mosque.reportedAt && hasTimes && (
        <p role="alert">⚠️ {tr('কেউ জানিয়েছেন এই সময় ভুল হতে পারে', 'Someone reported that a time may be wrong')}</p>
      )}
      {mine && mosque.reportedAt && (
        <button className="ghost" onClick={() => act('report', tr('সময় ঠিক আছে?', 'Are the times correct?'),
          { method: 'DELETE' })}>
          ✓ {tr('সতর্কতা সরান', 'Clear warning')}
        </button>
      )}
      {isFriday && jumuah}
      {['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].filter((p) => !(isFriday && p === 'dhuhr' && held !== false && !editing)).map(row)}
      {!isFriday && jumuah}
      {editing && <button disabled={!Object.keys(changes).length} onClick={save}>{t.save}</button>}
      <button className="ghost" onClick={() => { setEditing(!editing); setChanges({}); setStatus(''); }}>
        {editing ? t.cancel : `✏️ ${tr('সময় পরিবর্তন করুন', 'Edit times')}`}
      </button>
      <p role="status">{status && t[status]}</p>
      {hasTimes && !mosque.reportedAt && (
        <button className="plain" onClick={() => act('report', tr('ভুল সময় রিপোর্ট করবেন?', 'Report a wrong time?'), { method: 'POST' })}>
          ⚠️ {tr('ভুল সময় জানান', 'Report wrong time')}
        </button>
      )}
      {mosque.timesUpdatedAt && (
        <small>{t.updated}: {new Date(mosque.timesUpdatedAt).toLocaleString(locale)}</small>
      )}
    </div>
  );
}
