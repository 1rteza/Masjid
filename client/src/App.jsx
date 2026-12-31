import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Marker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import Volunteer from './Volunteer.jsx';
import pin from './pin.js';
import TEXT from './text.js';
import Times from './Times.jsx';

const DHAKA = [23.8103, 90.4125];
const pos = (m) => [m.location.coordinates[1], m.location.coordinates[0]];

function Controls({ center, adding, onPick }) {
  const map = useMap();
  useEffect(() => { map.setView(center, 16); }, [center, map]);
  useMapEvents({ click: (e) => adding && onPick(e.latlng) });
  return null;
}

export default function App() {
  const [lang, setLang] = useState('bn');
  const [me, setMe] = useState(null);
  const [mosques, setMosques] = useState([]);
  const [selected, setSelected] = useState(null);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
  const [theme, setTheme] = useState(() =>
    localStorage.getItem('theme') ||
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    setTheme(next);
  }
  const [error, setError] = useState(false);
  const [focus, setFocus] = useState(DHAKA);
  const t = TEXT[lang];

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(({ coords }) => {
      const here = [coords.latitude, coords.longitude];
      setMe(here);
      setFocus(here);
    });
  }, []);

  useEffect(() => {
    const [lat, lng] = me ?? DHAKA;
    const ctrl = new AbortController();
    fetch(`/api/mosques?${new URLSearchParams(q ? { q } : { lat, lng })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list) => {
        setMosques(list);
        setError(false);
        if (me && !q) setSelected((s) => s ?? list[0] ?? null);
      })
      .catch((e) => e?.name !== 'AbortError' && setError(true));
    return () => ctrl.abort();
  }, [me, q]);

  async function add({ lat, lng }) {
    setAdding(false);
    const name = window.prompt(t.name)?.trim();
    if (!name) return;
    const post = (force) => fetch('/api/mosques', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, lat, lng, force }),
    });
    let res = await post(false);
    if (res.status === 409) {
      const { existing } = await res.json();
      if (!window.confirm(t.dup.replace('{n}', existing))) return;
      res = await post(true);
    }
    if (!res.ok) return setError(true);
    const mosque = await res.json();
    setMosques((list) => [...list, mosque]);
    setSelected(mosque);
  }

  function moveMe({ lat, lng }) {
    setMe([lat, lng]);
    setFocus([lat, lng]);
    setMoving(false);
  }

  async function remove() {
    if (!window.confirm(t.confirm)) return;
    const res = await fetch(`/api/mosques/${selected._id}`, { method: 'DELETE' });
    if (!res.ok) return setError(true);
    setMosques((list) => list.filter((m) => m._id !== selected._id));
    setSelected(null);
  }

  const select = (m) => { setSelected(m); setFocus(pos(m)); };
  const nearest = me && !q && mosques[0];

  return (
    <main>
      <header>
        <h1>{t.title}</h1>
        <button className="plain" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'English' : 'বাংলা'}</button>
        <button className="plain theme" onClick={toggleTheme} aria-label="Change theme">
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </header>
      <input type="search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className={adding || moving ? 'picking' : ''}>
        <MapContainer center={DHAKA} zoom={16} className="map">
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
          <Controls center={focus} adding={adding || moving} onPick={moving ? moveMe : add} />
          {me && <CircleMarker center={me} radius={7} pathOptions={{ color: '#1d4ed8', fillOpacity: 1 }} />}
          {mosques.map((m) => (
            <Marker key={m._id} position={pos(m)} icon={pin} eventHandlers={{ click: () => select(m) }}>
              <Tooltip direction="top">{m.name}</Tooltip>
            </Marker>
          ))}
        </MapContainer>
      </div>
      {nearest && (
        <button className="plain" onClick={() => select(nearest)}>
          {t.nearest}: {nearest.name}, {Math.round(L.latLng(me).distanceTo(pos(nearest)))} {t.m}
        </button>
      )}
      {q && mosques.map((m) => <button key={m._id} className="plain" onClick={() => select(m)}>{m.name}</button>)}
      {!q && !mosques.length && !error && <p>{t.none}</p>}
      {error && <p role="alert">{t.fail}</p>}
      <button className="plain" onClick={() => { setMoving(!moving); setAdding(false); }}>
        {moving ? t.cancel : t.move}
      </button>
      {moving && <p>{t.tapMe}</p>}
      <button onClick={() => { setAdding(!adding); setMoving(false); }}>{adding ? t.cancel : t.add}</button>
      {adding && <p>{t.tap}</p>}
      {selected && (
        <Times key={selected._id} mosque={selected} t={t} lang={lang}
          onSaved={(m) => { setSelected(m); setMosques((list) => list.map((x) => (x._id === m._id ? m : x))); }} />
      )}
      {selected && Date.now() - parseInt(selected._id.slice(0, 8), 16) * 1000 < 86400000 && (
        <button className="plain" onClick={remove}>{t.remove}</button>
      )}
      {selected && <Volunteer key={'v' + selected._id} mosque={selected} lang={lang} />}
    </main>
  );
}
