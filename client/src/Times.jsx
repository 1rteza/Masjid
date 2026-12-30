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

  async function save() {
    try {
      const res = await fetch(`/api/mosques/${mosque._id}/times`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
      });
      if (!res.ok) throw new Error();
      onSaved(await res.json());
      setChanges({});
      setStatus('saved');
    } catch { setStatus('fail'); }
  }

  return (
    <section>
      <h2>{mosque.name}</h2>
      {next && (
        <div className="next">
          <span>{lang === 'bn' ? 'পরবর্তী জামাত' : 'Next Jamaat'}: {t[next.p]}</span>
          <strong>{next.at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</strong>
          <span>{left}</span>
        </div>
      )}
      {PRAYERS.map((p) => (
        <label key={p} className={next?.p === p ? 'row active' : 'row'}>
          {t[p]}
          <input type="time" value={changes[p] ?? mosque.times?.[p] ?? ''}
            onChange={(e) => { setChanges({ ...changes, [p]: e.target.value }); setStatus(''); }} />
        </label>
      ))}
      <button disabled={!Object.keys(changes).length} onClick={save}>{t.save}</button>
      <p role="status">{status && t[status]}</p>
      {mosque.timesUpdatedAt && (
        <small>{t.updated}: {new Date(mosque.timesUpdatedAt).toLocaleString(locale)}</small>
      )}
    </section>
  );
}
