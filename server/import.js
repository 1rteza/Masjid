// Usage: node --env-file=.env import.js <lat> <lng> [radius in metres]
import mongoose from 'mongoose';
import Mosque from './Mosque.js';

const [lat, lng, radius = 3000] = process.argv.slice(2).map(Number);
if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
  console.log('Usage: node --env-file=.env import.js <lat> <lng> [radius]');
  process.exit(1);
}

const query = `[out:json][timeout:60];
nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng});
out center;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'Masjid-import/1.0 (https://github.com/1rteza/masjid)' },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) throw new Error(`OpenStreetMap request failed: ${res.status}`);
const { elements } = await res.json();

await mongoose.connect(process.env.MONGODB_URI);
let added = 0;
let skipped = 0;

for (const el of elements) {
  const name = el.tags?.['name:bn'] || el.tags?.name || el.tags?.['name:en'];
  const point = el.center ?? el; // buildings have a center, points do not
  if (!name) { skipped++; continue; }

  // Skip anything within 40 m of a saved mosque, including removed ones
  const exists = await Mosque.exists({
    location: { $near: { $geometry: { type: 'Point', coordinates: [point.lon, point.lat] }, $maxDistance: 40 } },
  });
  if (exists) { skipped++; continue; }

  await Mosque.create({ name: name.slice(0, 100), location: { coordinates: [point.lon, point.lat] } });
  added++;
}

console.log(`Added ${added}, skipped ${skipped} (unnamed or already saved)`);
await mongoose.disconnect();
