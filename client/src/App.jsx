import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Marker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import TEXT from './text.js';
import pin from './pin.js';
import Welcome from './Welcome.jsx';
import { toast, ask, askName } from './popup.js';

const Times = lazy(() => import('./Times.jsx'));
const Volunteer = lazy(() => import('./Volunteer.jsx'));

const DHAKA = [23.8103, 90.4125];
const pos = (m) => [m.location.coordinates[1], m.location.coordinates[0]];
const isNew = (m) => Date.now() - parseInt(m._id.slice(0, 8), 16) * 1000 < 86400000;

function Controls({ center, picking, onPick }) {
  const map = useMap();
  useEffect(() => { map.setView(center, 16); }, [center, map]);
  useMapEvents({ click: (e) => picking && onPick(e.latlng) });
  return null;
}

function Area({ onLoad, onZoom }) {
  const map = useMap();
  async function load() {
    onZoom(map.getZoom());
    if (map.getZoom() < 13) return;
    const bbox = map.getBounds().toBBoxString();
    const res = await fetch(`/api/mosques/area?bbox=${bbox}`);
    if (res.ok && bbox === map.getBounds().toBBoxString()) onLoad(await res.json());
  }
  useMapEvents({ moveend: load });
  useEffect(() => { load(); }, []);
  return null;
}

class Safe extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <button onClick={() => window.location.reload()}>আবার চেষ্টা করুন · Try again</button>;
  }
}

export default function App() {
  const [lang, setLang] = useState('bn');
  const [me, setMe] = useState(null);
  const [mosques, setMosques] = useState([]);
  const [selected, setSelected] = useState(null);
  const [area, setArea] = useState([]);
  const [zoom, setZoom] = useState(16);
  const pins = new Map([...area, ...(selected ? [selected] : [])].map((m) => [m._id, m]));
  const [tab, setTab] = useState('times');
  const [q, setQ] = useState('');
  const [mode, setMode] = useState(''); // '', 'add' or 'move'
  const [error, setError] = useState(false);
  const [focus, setFocus] = useState(DHAKA);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme')
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const t = TEXT[lang];
  const [locating, setLocating] = useState(navigator.geolocation ? 'wait' : 'fail');
  const manual = useRef(''); // 'move' or 'select' once the user has chosen a place
  const tr = (bn, en) => (lang === 'bn' ? bn : en);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(({ coords }) => {
      setLocating('');
      if (manual.current === 'move') return;
      const here = [coords.latitude, coords.longitude];
      setMe(here);
      if (!manual.current) setFocus(here);
    }, () => setLocating(manual.current ? '' : 'fail'), { timeout: 15000, maximumAge: 60000 });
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

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    setTheme(next);
  }

  const select = (m) => { manual.current ||= 'select'; setSelected(m); setFocus(pos(m)); setTab('times'); setQ(''); };

  async function add({ lat, lng }) {
    const name = await askName(t.name, lang);
    if (!name) return;
    const post = (force) => fetch('/api/mosques', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, lat, lng, force }),
    });
    try {
      let res = await post(false);
      if (res.status === 409) {
        const { existing } = await res.json();
        if (!await ask(t.dup.replace('{n}', existing), lang)) return;
        res = await post(true);
      }
      if (!res.ok) throw new Error();
      const mosque = await res.json();
      setMosques((list) => [...list, mosque]);
      setArea((list) => [...list, mosque]);
      select(mosque);
      toast(tr('মসজিদ যোগ হয়েছে', 'Mosque added'));
    } catch { toast(t.fail, 'error'); }
  }

  function pick(point) {
    setMode('');
    if (mode === 'add') return add(point);
    manual.current = 'move';
    setLocating('');
    setMe([point.lat, point.lng]);
    setFocus([point.lat, point.lng]);
    setSelected(null); // show the nearest mosque to the new spot
  }

  async function remove() {
    if (!await ask(t.confirm, lang)) return;
    try {
      const res = await fetch(`/api/mosques/${selected._id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setMosques((list) => list.filter((m) => m._id !== selected._id));
      setArea((list) => list.filter((m) => m._id !== selected._id));
      setSelected(null);
      toast(tr('মসজিদ মুছে ফেলা হয়েছে', 'Mosque removed'));
    } catch { toast(t.fail, 'error'); }
  }

  const update = (m) => {
    setSelected(m);
    setMosques((list) => list.map((x) => (x._id === m._id ? m : x)));
    setArea((list) => list.map((x) => (x._id === m._id ? m : x)));
  };

  return (
    <main>
      <Welcome />
      <header>
        <button onClick={toggleTheme} aria-label="Change theme">{theme === 'dark' ? '☀️' : '🌙'}</button>
        <h1>{t.title}</h1>
        <button onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'EN' : 'বাং'}</button>
      </header>
      <input type="search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      {q && (
        <div className="results">
          {mosques.map((m) => <button key={m._id} onClick={() => select(m)}>🕌 {m.name}</button>)}
        </div>
      )}
      <div className={mode ? 'mapbox picking' : 'mapbox'}>
        <MapContainer center={DHAKA} zoom={16} className="map">
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
          <Controls center={focus} picking={mode} onPick={pick} />
          {me && <CircleMarker center={me} radius={7} pathOptions={{ color: '#1d4ed8', fillOpacity: 1 }} />}
          <Area onLoad={setArea} onZoom={setZoom} />
          {[...pins.values()].map((m) => {
            if (zoom >= 16 || m._id === selected?._id) {
              return (
                <Marker key={m._id} position={pos(m)} icon={pin} eventHandlers={{ click: () => select(m) }}>
                  <Tooltip direction="top">{m.name}</Tooltip>
                </Marker>
              );
            }
            if (zoom < 14) return null;
            return (
              <CircleMarker key={m._id} center={pos(m)} radius={5} bubblingMouseEvents={false}
                pathOptions={{ color: '#fff', weight: 1, fillColor: '#0b4a3b', fillOpacity: 1 }}
                eventHandlers={{ click: () => select(m) }}>
                <Tooltip>{m.name}</Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
        {locating && (
          <div className={`locating ${locating}`} role="status">
            {locating === 'wait'
              ? tr('আপনার অবস্থান খোঁজা হচ্ছে…', 'Finding your location…')
              : tr('অবস্থান পাওয়া যায়নি। 📍 বোতাম চেপে জায়গা বেছে নিন।', 'Could not find you. Use 📍 to set your place.')}
          </div>
        )}
        <div className="tools">
          <button onClick={() => setMode(mode === 'move' ? '' : 'move')}>📍 {mode === 'move' ? t.cancel : t.move}</button>
          <button onClick={() => setMode(mode === 'add' ? '' : 'add')}>＋ {mode === 'add' ? t.cancel : t.add}</button>
        </div>
      </div>
      {mode && <p>{mode === 'add' ? t.tap : t.tapMe}</p>}
      {error && <p role="alert">{t.fail}</p>}
      {!q && !mosques.length && !error && <p>{t.none}</p>}
      {q && !mosques.length && !error && <p>{tr('এই নামে কোনো মসজিদ পাওয়া যায়নি', 'No mosque found with that name')}</p>}
      {selected && (
        <section key={selected._id}>
          <h2>{selected.name}</h2>
          {me && <small>{Math.round(L.latLng(me).distanceTo(pos(selected))).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} {t.m}</small>}
          <nav>
            <button className={tab === 'times' ? 'on' : ''} onClick={() => setTab('times')}>{tr('জামাতের সময়', 'Jamaat times')}</button>
            <button className={tab === 'messages' ? 'on' : ''} onClick={() => setTab('messages')}>{tr('বার্তা', 'Messages')}</button>
          </nav>
          <Safe>
            <Suspense fallback={<p>...</p>}>
              <div hidden={tab !== 'times'}><Times mosque={selected} t={t} lang={lang} onSaved={update} tab={tab} /></div>
              <div hidden={tab !== 'messages'}><Volunteer mosque={selected} lang={lang} /></div>
            </Suspense>
          </Safe>
          {isNew(selected) && <button className="plain" onClick={remove}>{t.remove}</button>}
        </section>
      )}
      <footer>
        Made with ❤️ by{' '}
        <a href="https://1rteza-portfolio.netlify.app" target="_blank" rel="noreferrer">Muhammad Irteza</a>
      </footer>
    </main>
  );
}
