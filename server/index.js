import express from 'express';
import { fileURLToPath } from 'url';
import volunteer from './volunteer.js';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import Mosque, { PRAYERS } from './Mosque.js';

const app = express();
app.use(express.json({ limit: '10kb' }));
app.set('trust proxy', 1);
app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));
const limit = (max) => rateLimit({ windowMs: 60 * 60 * 1000, limit: max });
const near = (lng, lat, max) => ({
  location: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: max } },
});

// mosques inside the visible map, bbox = west,south,east,north
app.get('/api/mosques/area', async (req, res) => {
  const [w, s, e, n] = String(req.query.bbox).split(',').map(Number);
  if (![w, s, e, n].every(Number.isFinite)) return res.sendStatus(400);
  const area = { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
  res.json(await Mosque.find({ location: { $geoWithin: { $geometry: area } }, deleted: { $ne: true } })
    .select({ history: { $slice: -12 } }).limit(300));
});

// ?lat=&lng= for nearby, ?q= for name search
app.get('/api/mosques', async (req, res) => {
  const { q, lat, lng } = req.query;
  const filter = q
    ? { name: { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
    : near(Number(lng), Number(lat), 5000);
  res.json(await Mosque.find({ ...filter, deleted: { $ne: true } }).select({ history: { $slice: -12 } }).limit(100));
});

app.post('/api/mosques', limit(5), async (req, res) => {
  const { name, lat, lng, force } = req.body;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: 'location' });
  if (!force) {
    const existing = await Mosque.findOne({ ...near(lng, lat, 100), deleted: { $ne: true } }).select('name');
    if (existing) return res.status(409).json({ existing: existing.name });
  }
  res.status(201).json(await Mosque.create({ name, location: { coordinates: [lng, lat] } }));
});

const RANGE = {
  fajr: ['03:45', '06:45'], dhuhr: ['12:00', '15:00'], asr: ['14:45', '18:00'],
  maghrib: ['17:00', '19:15'], isha: ['18:30', '22:00'], jumuah: ['12:00', '14:30'],
};

app.patch('/api/mosques/:id/times', limit(30), async (req, res) => {
  const mosque = await Mosque.findById(req.params.id);
  if (!mosque) return res.sendStatus(404);
  const wrong = PRAYERS.some((p) => req.body[p] && (req.body[p] < RANGE[p][0] || req.body[p] > RANGE[p][1]));
  if (wrong) return res.status(400).json({ error: 'time out of range' });
  const at = new Date();
  for (const prayer of PRAYERS) {
    const to = req.body[prayer];
    const from = mosque.times[prayer];
    if (typeof to !== 'string' || to === from) continue;
    mosque.times[prayer] = to;
    mosque.history.push({ prayer, from, to, at });
    mosque.timesUpdatedAt = at;
    mosque.reportedAt = undefined;
  }
  await mosque.save();
  res.json(mosque);
});

app.delete('/api/mosques/:id', limit(5), async (req, res) => {
  const mosque = await Mosque.findById(req.params.id);
  if (!mosque) return res.sendStatus(404);
  if (Date.now() - mosque._id.getTimestamp() > 86400000) return res.sendStatus(403);
  mosque.deleted = true;
  await mosque.save();
  res.sendStatus(204);
});

app.get('/api/health', (req, res) => res.send('ok'));

app.post('/api/mosques/:id/undo', limit(10), async (req, res) => {
  const mosque = await Mosque.findById(req.params.id);
  if (!mosque) return res.sendStatus(404);
  const last = mosque.history.findLast((h) => !h.undone && h.prayer === req.body?.prayer);
  if (last) {
    mosque.times[last.prayer] = last.from;
    last.undone = true;
    mosque.timesUpdatedAt = new Date();
    await mosque.save();
  }
  res.json(mosque);
});

app.post('/api/mosques/:id/report', limit(5), async (req, res) => {
  const mosque = await Mosque.findByIdAndUpdate(req.params.id, { reportedAt: new Date() }, { new: true });
  if (!mosque) return res.sendStatus(404);
  res.json(mosque);
});

app.use('/api/mosques/:id', volunteer);

app.use((err, req, res, next) => {
  const bad = err.name === 'ValidationError' || err.name === 'CastError';
  if (!bad) console.error(err);
  res.status(bad ? 400 : err.status || 500).json({ error: 'request failed' });
});

await mongoose.connect(process.env.MONGODB_URI);
app.listen(process.env.PORT || 4000, () => console.log('API ready'));
