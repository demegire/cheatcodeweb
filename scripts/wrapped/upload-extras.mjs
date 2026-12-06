// Upload extras.json to wrapped2026/{groupId}, which /api/wrapped serves to group members.
// Usage: node scripts/wrapped/upload-extras.mjs <groupId> <extras.json> [--vocals <dir>] [--write]
// Without --write it only validates and prints what it would write.
// --vocals <dir>: also upload <dir>/<uid>.mp3 (scripts/wrapped/render-rap.py) to
// wrapped2026/{groupId}/vocals/{uid}, which /api/wrapped/vocal serves to group members.
// Firestore rules don't open wrapped2026 to clients; only firebase-admin reads it.
// To undo: delete wrapped2026/{groupId} (and its vocals subcollection) in the Firebase console.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(path.join(PROJECT, 'package.json'));
require('dotenv').config({ path: path.join(PROJECT, '.env') });

const [, , groupId, extrasPath, ...rest] = process.argv;
const write = rest.includes('--write');
const vocalsDir = rest.includes('--vocals') ? rest[rest.indexOf('--vocals') + 1] : null;
if (!groupId || !extrasPath || (rest.includes('--vocals') && !vocalsDir)) {
  console.error('Usage: node scripts/wrapped/upload-extras.mjs <groupId> <extras.json> [--vocals <dir>] [--write]');
  process.exit(1);
}
const extras = JSON.parse(fs.readFileSync(extrasPath, 'utf8'));
if (!extras.genres || !extras.people) throw new Error('extras.json needs "genres" and "people"');
const bytes = Buffer.byteLength(JSON.stringify(extras));
// Firestore documents are capped at 1 MiB.
if (bytes > 1_000_000) throw new Error(`extras is ${bytes} bytes; split it before uploading`);
console.log(`group=${groupId} genres=${Object.keys(extras.genres).length} people=${Object.keys(extras.people).length} bytes=${bytes}`);

// Only people whose rap has timing get a vocal; the app plays it against that timing.
const vocals = [];
if (vocalsDir) {
  for (const [uid, p] of Object.entries(extras.people)) {
    const f = path.join(vocalsDir, `${uid}.mp3`);
    if (!p.rap?.timing) continue;
    if (!fs.existsSync(f)) throw new Error(`${uid} has rap.timing but no ${f}`);
    const mp3 = fs.readFileSync(f);
    if (mp3.length > 1_000_000) throw new Error(`${f} is ${mp3.length} bytes; Firestore caps a document at 1 MiB`);
    vocals.push({ uid, mp3 });
    console.log(`vocal ${uid} bytes=${mp3.length}`);
  }
}

if (!write) {
  console.log('Dry run. Pass --write to upload.');
  process.exit(0);
}
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const app = initializeApp({
  credential: cert({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    privateKey: process.env.NEXT_PRIVATE_FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    clientEmail: process.env.NEXT_PRIVATE_FIREBASE_CLIENT_EMAIL,
  }),
});
const db = getFirestore(app);
const group = await db.doc(`groups/${groupId}`).get();
if (!group.exists) throw new Error(`groups/${groupId} does not exist`);
await db.doc(`wrapped2026/${groupId}`).set({ ...extras, updatedAt: FieldValue.serverTimestamp() });
console.log(`Wrote wrapped2026/${groupId}`);
for (const { uid, mp3 } of vocals) {
  await db.doc(`wrapped2026/${groupId}/vocals/${uid}`).set({ mp3, updatedAt: FieldValue.serverTimestamp() });
  console.log(`Wrote wrapped2026/${groupId}/vocals/${uid}`);
}
