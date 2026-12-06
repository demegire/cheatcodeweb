// Export a year of data (ISO weeks 2026-W01..W53) for one Cheatcode group.
// Usage: [CUTOFF=YYYY-MM-DD] node scripts/wrapped/export-group.mjs <outDir> [groupName]
// Writes group, members, tasks (+csv), comments, photos and a summary as JSON.
// The output is personal data: keep it out of the repo.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(path.join(PROJECT, 'package.json'));
require('dotenv').config({ path: path.join(PROJECT, '.env') });
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');

const OUT = path.resolve(process.argv[2]);
const GROUP_NAME = process.argv[3] ?? 'Cheatcode';
const LO = '2026-W', HI = '2026-X'; // lexicographic range covering 2026-W01..W53
// Inclusive last day (YYYY-MM-DD). Tasks are dated by week Monday + day; comments by week.
const CUTOFF = process.env.CUTOFF ?? null;
const weekMonday = (weekId) => {
  const [y, w] = weekId.split('-W').map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const mon = new Date(jan4); mon.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (w - 1) * 7);
  return mon;
};
const dayOf = (weekId, day = 0) => {
  const d = weekMonday(weekId); d.setUTCDate(d.getUTCDate() + day); return d.toISOString().slice(0, 10);
};
const keep = (iso) => !CUTOFF || iso <= CUTOFF;

const app = initializeApp({
  credential: cert({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    privateKey: process.env.NEXT_PRIVATE_FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    clientEmail: process.env.NEXT_PRIVATE_FIREBASE_CLIENT_EMAIL,
  }),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
});
const db = getFirestore(app);
const bucket = getStorage(app).bucket();

const ser = (v) => {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (Array.isArray(v)) return v.map(ser);
  if (v && typeof v === 'object' && v.constructor === Object)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ser(x)]));
  return v;
};
const docOut = (d) => ({ id: d.id, ...ser(d.data()) });
const write = (name, data) =>
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));

// 1. Group
const groups = await db.collection('groups').where('name', '==', GROUP_NAME).get();
if (groups.size !== 1) {
  console.error(`Expected 1 group named "${GROUP_NAME}", found ${groups.size}:`,
    groups.docs.map((d) => d.id));
  process.exit(1);
}
const groupSnap = groups.docs[0];
const groupId = groupSnap.id;
const group = docOut(groupSnap);
fs.mkdirSync(path.join(OUT, 'photos'), { recursive: true });
write('group.json', group);

// 2. Members (all uids ever in memberUids; `active` = current membership)
const memberIds = Object.keys(group.memberUids ?? {});
const members = (await Promise.all(memberIds.map((uid) => db.doc(`users/${uid}`).get())))
  .map((s) => ({
    uid: s.id,
    active: group.memberUids[s.id] === true,
    displayName: s.data()?.displayName ?? null,
    email: s.data()?.email ?? null,
    color: group.memberColors?.[s.id] ?? s.data()?.color ?? null,
    joinedAt: group.memberJoinDates?.[s.id] ?? null,
  }));
write('members.json', members);
const nameOf = Object.fromEntries(members.map((m) => [m.uid, m.displayName ?? m.uid]));

// 3. Tasks: local (group-scoped) + each member's global tasks
const in2026 = (col) => col.where('weekId', '>=', LO).where('weekId', '<', HI).get();
const local = (await in2026(db.collection(`groups/${groupId}/tasks`))).docs
  .map((d) => ({ ...docOut(d), isGlobal: false }));
const global = (await Promise.all(
  memberIds.map((uid) => in2026(db.collection(`users/${uid}/tasks`)))
)).flatMap((q) => q.docs.map((d) => ({ ...docOut(d), isGlobal: true })));
const tasks = [...local, ...global].map((t) => ({ ...t, date: dayOf(t.weekId, t.day) }))
  .filter((t) => keep(t.date)).sort((a, b) =>
  a.weekId.localeCompare(b.weekId) || a.day - b.day ||
  String(a.createdAt).localeCompare(String(b.createdAt)));
write('tasks.json', tasks);

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const csv = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
fs.writeFileSync(path.join(OUT, 'tasks.csv'), [
  'date,weekId,day,member,status,type,text,suggestedBy,elapsedSeconds,createdAt,id',
  ...tasks.map((t) => [t.date, t.weekId, DAYS[t.day] ?? t.day, nameOf[t.createdBy] ?? t.createdBy,
    t.status, t.isGlobal ? 'global' : 'local', t.text,
    t.suggestedBy ? nameOf[t.suggestedBy] ?? t.suggestedBy : '',
    t.elapsedSeconds ?? '', t.createdAt, t.id].map(csv).join(',')),
].join('\n') + '\n');

// 4. Comments
const comments = (await in2026(db.collection(`groups/${groupId}/comments`))).docs
  .map(docOut).filter((c) => keep(dayOf(c.weekId)) && keep(String(c.createdAt).slice(0, 10)))
  .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

// 5. Photos: chunked Firestore photos (by weekId) + any legacy Storage attachments
const photoMeta = [];
const keptPaths = new Set(comments.flatMap((c) => (c.attachments ?? []).map((a) => a.storagePath)));
const photoDocs = (await in2026(db.collection(`groups/${groupId}/commentPhotos`))).docs
  .filter((p) => keptPaths.has(`commentPhotos/${groupId}/${p.id}`));
const extOf = (ct, name) => path.extname(name ?? '') ||
  ({ 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/heic': '.heic' }[ct] ?? '.jpg');
for (const p of photoDocs) {
  const m = p.data();
  const chunks = await Promise.all(Array.from({ length: m.chunkCount ?? 0 }, (_, i) =>
    p.ref.collection('chunks').doc(String(i).padStart(4, '0')).get()));
  const buf = Buffer.concat(chunks.map((c) => Buffer.from(String(c.data()?.data ?? ''), 'base64')));
  const file = `photos/${p.id}${extOf(m.contentType, m.fileName)}`;
  fs.writeFileSync(path.join(OUT, file), buf);
  const { token, ...rest } = ser(m);
  photoMeta.push({ id: p.id, ...rest, localFile: file, bytes: buf.length });
}
const byStoragePath = Object.fromEntries(
  photoMeta.map((p) => [`commentPhotos/${groupId}/${p.id}`, p.localFile]));
let legacy = 0, missing = [];
for (const c of comments) {
  for (const a of c.attachments ?? []) {
    if (byStoragePath[a.storagePath]) { a.localFile = byStoragePath[a.storagePath]; continue; }
    if (!a.storagePath || a.storagePath.startsWith('commentPhotos/')) { missing.push(a.storagePath); continue; }
    try {
      const [buf] = await bucket.file(a.storagePath).download();
      const file = `photos/legacy-${path.basename(a.storagePath)}${path.extname(a.storagePath) ? '' : extOf(null, a.fileName)}`;
      fs.writeFileSync(path.join(OUT, file), buf);
      a.localFile = file; legacy++;
    } catch (e) { missing.push(a.storagePath); }
  }
}
write('comments.json', comments);
write('photos.json', photoMeta);

const summary = {
  exportedAt: new Date().toISOString(),
  group: { id: groupId, name: group.name },
  range: `2026-W01 .. ${CUTOFF ? `${CUTOFF} (inclusive; tasks by week+day, comments by week and createdAt)` : '2026-W53'}`,
  members: members.map((m) => `${m.displayName} (${m.active ? 'active' : 'left'})`),
  counts: {
    tasks: tasks.length, localTasks: tasks.filter((t) => !t.isGlobal).length, globalTasks: tasks.filter((t) => t.isGlobal).length,
    weeksWithTasks: new Set(tasks.map((t) => t.weekId)).size,
    comments: comments.length, chunkedPhotos: photoMeta.length, legacyPhotos: legacy,
    missingAttachments: missing.length,
  },
  tasksByMember: Object.fromEntries(members.map((m) => {
    const mine = tasks.filter((t) => t.createdBy === m.uid);
    return [m.displayName ?? m.uid, Object.fromEntries(
      [...new Set(mine.map((t) => t.status))].map((s) => [s, mine.filter((t) => t.status === s).length]))];
  })),
};
write('summary.json', summary);
console.log(JSON.stringify(summary, null, 2));
if (missing.length) console.log('Missing attachments:', missing);
