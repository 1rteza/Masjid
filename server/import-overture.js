// Usage: node --env-file=.env import-overture.js places.geojson
import { readFileSync } from 'fs';
import mongoose from 'mongoose';
import Mosque from './Mosque.js';

const { features } = JSON.parse(readFileSync(process.argv[2], 'utf8'));

const cat = (p) => JSON.stringify([p.basic_category, p.taxonomy]).toLowerCase();
const named = (p) => /masjid|mosjid|mosque|মসজিদ/i.test(p.names?.primary ?? '');

const mosques = features.filter(({ properties: p }) =>
  p.names?.primary && (p.confidence ?? 1) >= 0.5 &&
  (/mosque|muslim_(place|worship)/.test(cat(p)) || (named(p) && /religio|worship/.test(cat(p)))));

const counts = {};
for (const { properties: p } of features.filter((f) => named(f.properties))) {
  const key = p.taxonomy?.primary ?? p.basic_category ?? 'none';
  counts[key] = (counts[key] ?? 0) + 1;
}
console.log('Categories of places with mosque-like names:', counts);
await mongoose.connect(process.env.MONGODB_URI);
let added = 0;

for (const { properties: p, geometry } of mosques) {
  // Treat anything within 60 m of a saved mosque as the same one
  const exists = await Mosque.exists({
    location: { $near: { $geometry: { type: 'Point', coordinates: geometry.coordinates }, $maxDistance: 60 } },
  });
  if (exists) continue;
  await Mosque.create({ name: p.names.primary.slice(0, 100), location: { coordinates: geometry.coordinates } });
  added++;
}

console.log(`Added ${added}, skipped ${mosques.length - added} already saved`);
await mongoose.disconnect();
