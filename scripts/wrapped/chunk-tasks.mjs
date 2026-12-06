// Split the unique task texts of an export into chunks for classification.
// Usage: node scripts/wrapped/chunk-tasks.mjs <exportDir>/tasks.json <outDir> <nChunks>
// Each chunk maps normalized task text -> occurrences.
import fs from 'node:fs';

const [, , tasksPath, outDir, nChunks] = process.argv;
if (!tasksPath || !outDir || !nChunks) {
  console.error('Usage: node scripts/wrapped/chunk-tasks.mjs <tasks.json> <outDir> <nChunks>');
  process.exit(1);
}
// Must match normTaskText in src/components/wrapped/stats.ts
const norm = (s) => s.normalize('NFKC').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const tasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
const counts = new Map();
for (const t of tasks) {
  const k = norm(t.text ?? '');
  if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
}
const keys = [...counts.keys()].sort();
const n = Number(nChunks);
const size = Math.ceil(keys.length / n);
fs.mkdirSync(outDir, { recursive: true });
for (let i = 0; i < n; i++) {
  const part = Object.fromEntries(keys.slice(i * size, (i + 1) * size).map((k) => [k, counts.get(k)]));
  fs.writeFileSync(`${outDir}/chunk-${i}.json`, JSON.stringify(part, null, 1));
}
console.log(`unique=${keys.length} chunks=${n} size=${size}`);
