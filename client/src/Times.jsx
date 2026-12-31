import { useEffect, useState } from 'react';

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'];

// Next Jamaat today or tomorrow. Jumuah replaces Dhuhr on Fridays.
function nextJamaat(times, now) {
  for (const day of [0, 1]) {
    const isFriday = (now.getDay() + day) % 7 === 5;
    for (const p of ['fajr', isFriday ? 'jumuah' : 'dhuhr', 'asr', 'maghrib', 'isha']) {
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

export default function Times({ mosque, t, lang, onSaved }) {
  const [changes, setChanges] = useState({});
  const [status, setStatus] = useState('');
  const [now, setNow] = useState(new Date());
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const num = (n) => n.toLocaleString(locale);
  const next = nextJamaat(mosque.times, now);
  const left = next && (lang === 'bn'
    ? `${num(Math.floor(next.minutes / 60))} ঘণ্টা ${num(next.minutes % 60)} মিনিট বাকি`
    : `in ${Math.floor(next.minutes / 60)} h ${next.minutes % 60} min`);

  const tr = (bn, en) => (lang === 'bn' ? bn : en);
  const clock = (v) => new Date(`2000-01-01T${v}`).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const history = mosque.history ?? [];
  // latest change to this prayer within the last 3 days
  const recent = (p) => history.findLast((h) => h.prayer === p && !h.undone && now - new Date(h.at) < 3 * 86400000);

  async function act(action, question) {
    if (!window.confirm(question)) return;
    try {
      const res = await fetch(`/api/mosques/${mosque._id}/${action}`, { method: 'POST' });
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

  return (
    <div>
      {next && (
        <div className="next">
          <span>{lang === 'bn' ? 'পরবর্তী জামাত' : 'Next Jamaat'}: {t[next.p]}</span>
          <strong>{next.at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</strong>
          <span>{left}</span>
        </div>
      )}
      {mosque.reportedAt && (
        <p role="alert">⚠️ {tr('কেউ জানিয়েছেন এই সময় ভুল হতে পারে', 'Someone reported that a time may be wrong')}</p>
      )}
      {PRAYERS.map((p) => (
        <label key={p} className={next?.p === p ? 'row active' : 'row'}>
          <span style={{ textAlign: 'left' }}>
            {t[p]}
            {recent(p)?.from && (
              <small style={{ display: 'block', fontWeight: 400, opacity: 0.7 }}>
                {tr('আগে ছিল', 'Was')} {clock(recent(p).from)}
              </small>
            )}
          </span>
          {editing ? (
          <input type="time" value={changes[p] ?? mosque.times?.[p] ?? ''}
            onChange={(e) => { setChanges({ ...changes, [p]: e.target.value }); setStatus(''); }} />
          ) : (
            <b>{mosque.times?.[p] ? clock(mosque.times[p]) : '--'}</b>
          )}
        </label>
      ))}
      {editing && <button disabled={!Object.keys(changes).length} onClick={save}>{t.save}</button>}
      <button className="ghost" onClick={() => { setEditing(!editing); setChanges({}); setStatus(''); }}>
        {editing ? t.cancel : `✏️ ${tr('সময় পরিবর্তন করুন', 'Edit times')}`}
      </button>
      <p role="status">{status && t[status]}</p>
      {history.some((h) => !h.undone) && (
        <button className="plain" onClick={() => act('undo', tr('শেষ পরিবর্তন বাতিল করবেন?', 'Undo the last change?'))}>
          ↩ {tr('আগের অবস্থায় ফিরুন', 'Undo last change')}
        </button>
      )}
      {mosque.timesUpdatedAt && !mosque.reportedAt && (
        <button className="plain" onClick={() => act('report', tr('ভুল সময় রিপোর্ট করবেন?', 'Report a wrong time?'))}>
          ⚠️ {tr('ভুল সময় জানান', 'Report wrong time')}
        </button>
      )}
      {mosque.timesUpdatedAt && (
        <small>{t.updated}: {new Date(mosque.timesUpdatedAt).toLocaleString(locale)}</small>
      )}
    </div>
  );
}
