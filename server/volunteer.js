import express from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import Mosque from './Mosque.js';

const PROJECT = 'masjid-2a0df';
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

const Message = mongoose.model('Message', new mongoose.Schema(
  { mosque: mongoose.ObjectId, text: { type: String, required: true, trim: true, maxlength: 500 } },
  { timestamps: true },
));

// Returns the signed-in Google user, or null
async function getUser(req) {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const { payload } = await jwtVerify(token, keys, {
      issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT,
    });
    return payload.email_verified ? payload : null;
  } catch { return null; }
}

async function notify(mosque, text) {
  for (const { email } of mosque.volunteers) {
    const res = await fetch(process.env.MAIL_URL, {
      method: 'POST',
      body: JSON.stringify({ secret: process.env.MAIL_SECRET, to: email, subject: `New message for ${mosque.name}`, text }),
    });
    const result = await res.text();
    if (result !== 'ok') console.error('Email failed', res.status, result.slice(0, 200));
  }
}

const router = express.Router({ mergeParams: true });
const limit = (max) => rateLimit({ windowMs: 60 * 60 * 1000, limit: max });
const find = (id) => Mosque.findById(id).select('+volunteers');

router.get('/volunteer', async (req, res) => {
  const mosque = await find(req.params.id);
  if (!mosque) return res.sendStatus(404);
  const user = await getUser(req);
  const list = mosque.volunteers ?? [];
  res.json({ count: list.length, mine: list.some((v) => v.uid === user?.sub) });
});

router.post('/volunteer', limit(10), async (req, res) => {
  const user = await getUser(req);
  if (!user) return res.sendStatus(401);
  await Mosque.updateOne({ _id: req.params.id, 'volunteers.uid': { $ne: user.sub } },
    { $push: { volunteers: { uid: user.sub, email: user.email } } });
  res.sendStatus(204);
});

router.delete('/volunteer', async (req, res) => {
  const user = await getUser(req);
  if (!user) return res.sendStatus(401);
  await Mosque.updateOne({ _id: req.params.id }, { $pull: { volunteers: { uid: user.sub } } });
  res.sendStatus(204);
});

router.post('/messages', limit(5), async (req, res) => {
  const mosque = await find(req.params.id);
  if (!mosque?.volunteers?.length) return res.sendStatus(409);
  await Message.create({ mosque: mosque._id, text: req.body.text });
  notify(mosque, req.body.text).catch(console.error);
  res.sendStatus(201);
});

// Only this mosque's volunteers can read its messages
router.get('/messages', async (req, res) => {
  const user = await getUser(req);
  const mosque = user && await find(req.params.id);
  if (!mosque?.volunteers?.some((v) => v.uid === user.sub)) return res.sendStatus(403);
  res.json(await Message.find({ mosque: mosque._id }).sort('-createdAt').limit(30));
});

async function isVolunteer(req) {
  const user = await getUser(req);
  const mosque = user && await find(req.params.id);
  return Boolean(mosque?.volunteers?.some((v) => v.uid === user.sub));
}

router.delete('/messages/:messageId', async (req, res) => {
  if (!await isVolunteer(req)) return res.sendStatus(403);
  await Message.deleteOne({ _id: req.params.messageId, mosque: req.params.id });
  res.sendStatus(204);
});

router.delete('/report', async (req, res) => {
  if (!await isVolunteer(req)) return res.sendStatus(403);
  res.json(await Mosque.findByIdAndUpdate(req.params.id, { $unset: { reportedAt: 1 } }, { new: true }));
});

export default router;
