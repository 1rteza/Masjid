// Preview:  node --env-file=.env cleanup.js
// Hide:     node --env-file=.env cleanup.js --apply
// Undo:     node --env-file=.env cleanup.js --restore
import { existsSync, readFileSync, writeFileSync } from 'fs';
import mongoose from 'mongoose';
import Mosque, { PRAYERS } from './Mosque.js';

// clear mosque words, including common spellings
const MOSQUE = /m[ao]s[hz]?j?h?[ei]d|mshid|msq|m(os|as|oa|oj)que|jame\b|zam-e|মসজিদ|মাসজিদ|জামে/i;
// common in mosque names, but madrasas use them too
const MAYBE = /bait[uo][lrns]|baytu[lrns]|বাইতু|বায়তু/i;
const MADRASA = /madr[ae]ss?h?a|মাদ্রাসা|মাদরাসা|মাদরসা/i;
// roads, lanes, markets and the like
const PLACE = /\bgoli\b|গলি|(road|lane|market|রোড|লেন|মার্কেট)\s*$/i;

const isMosque = (name) => !PLACE.test(name) && (MOSQUE.test(name) || (MAYBE.test(name) && !MADRASA.test(name)));

await mongoose.connect(process.env.MONGODB_URI);

if (process.argv.includes('--restore')) {
  const ids = JSON.parse(readFileSync('hidden-ids.json', 'utf8'));
  const r = await Mosque.updateMany({ _id: { $in: ids } }, { deleted: false });
  console.log(`Restored ${r.modifiedCount}`);
} else {
  const all = await Mosque.find({ deleted: { $ne: true } }).select('+volunteers');
  const bad = all.filter((m) => {
    // never touch a mosque that someone is already using
    if (m.volunteers?.length || PRAYERS.some((p) => m.times?.[p])) return false;
    return !isMosque(m.name);
  });

  writeFileSync('to-hide.txt', bad.map((m) => m.name).join('\n'));
  console.log(`${bad.length} of ${all.length} would be hidden. See to-hide.txt`);

  if (process.argv.includes('--apply')) {
    const old = existsSync('hidden-ids.json') ? JSON.parse(readFileSync('hidden-ids.json', 'utf8')) : [];
    const ids = bad.map((m) => String(m._id));
    writeFileSync('hidden-ids.json', JSON.stringify([...old, ...ids]));
    await Mosque.updateMany({ _id: { $in: ids } }, { deleted: true });
    console.log(`Hidden ${ids.length}`);
  }
}

await mongoose.disconnect();
