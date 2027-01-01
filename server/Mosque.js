import mongoose from 'mongoose';

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah', 'khutbah'];
const time = { type: String, match: /^$|^([01]\d|2[0-3]):[0-5]\d$/, default: '' };
const times = Object.fromEntries(PRAYERS.map((p) => [p, time]));

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true }, // [lng, lat]
  },
  times,
  timesUpdatedAt: Date,
  reportedAt: Date,
  jumuahHeld: Boolean,
  volunteers: { type: [{ _id: false, uid: String, email: String }], select: false },
  deleted: { type: Boolean, default: false },
  history: [{ _id: false, prayer: String, from: String, to: String, at: Date, undone: Boolean }],
});
schema.index({ location: '2dsphere' });

export default mongoose.model('Mosque', schema);
