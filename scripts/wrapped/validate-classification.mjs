// Check a classifier's output against its input chunk.
// Usage: node scripts/wrapped/validate-classification.mjs <chunk-N.json> <out-N.json>
// Prints "inputs=… outputs=… missing=0 extra=0 bad=0" and exits 1 on any problem.
import fs from 'node:fs';

const GENRES = new Set(['gym', 'health', 'chores', 'kitchen', 'money', 'work', 'career', 'study', 'builder', 'social', 'travel', 'family', 'selfcare', 'errands', 'mystery']);
const [, , chunkPath, outPath] = process.argv;
const keys = Object.keys(JSON.parse(fs.readFileSync(chunkPath, 'utf8')));
const res = JSON.parse(fs.readFileSync(outPath, 'utf8'));
const missing = keys.filter((k) => !(k in res));
const extra = Object.keys(res).filter((k) => !keys.includes(k));
const bad = Object.entries(res)
  .filter(([, v]) => !(Array.isArray(v) && v.length === 2 && GENRES.has(v[0]) && (v[1] === 0 || v[1] === 1)))
  .map(([k]) => k);
console.log(`inputs=${keys.length} outputs=${Object.keys(res).length} missing=${missing.length} extra=${extra.length} bad=${bad.length}`);
for (const k of [...missing, ...extra, ...bad].slice(0, 20)) console.log('  problem:', JSON.stringify(k));
process.exit(missing.length || extra.length || bad.length ? 1 : 0);
