// Merge classifier outputs and per-person extras into the document the app reads.
// Usage: node scripts/wrapped/build-extras.mjs <exportDir> <classifyDir> <people.json> <out extras.json> [canonDir]
//
// people.json is keyed by display name (as in <exportDir>/members.json):
//   { "alice": { "relationship": { "status": "dating", "partner": "bob" },
//                "rap": { "title": "…", "lines": ["…", … 8 lines] } },
//     "bob":   { "relationship": { "status": "single" } } }
// Partners are given by name and stored by uid. Every field is optional.
// relationship.status can also be "complicated", with optional "facts": [strings shown in turn].
//
// canonDir (optional) holds, per display name:
//   canon-<name>.json     normalized task text -> real task label (rewordings grouped)
//   comments-<name>.json  {"wins": [{task, comment, alt, pick?}], "failures": [...]}
//                         pick: "alt" shows the alternative line instead of `comment`.
import fs from 'node:fs';
import path from 'node:path';

const [, , exportDir, classifyDir, peoplePath, outPath, canonDir] = process.argv;
if (!outPath) {
  console.error('Usage: node scripts/wrapped/build-extras.mjs <exportDir> <classifyDir> <people.json> <out.json>');
  process.exit(1);
}
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const genres = {};
for (const f of fs.readdirSync(classifyDir).filter((f) => /^out-\d+\.json$/.test(f)).sort()) {
  Object.assign(genres, read(path.join(classifyDir, f)));
}

const members = read(path.join(exportDir, 'members.json'));
const uidOf = (name) => {
  const m = members.find((x) => x.displayName === name);
  if (!m) throw new Error(`No member named "${name}" in members.json`);
  return m.uid;
};
const people = {};
for (const [name, p] of Object.entries(read(peoplePath))) {
  const out = {};
  if (p.relationship) {
    out.relationship = { status: p.relationship.status };
    if (p.relationship.partner) out.relationship.partner = uidOf(p.relationship.partner);
    if (p.relationship.facts) out.relationship.facts = p.relationship.facts;
  }
  if (p.rap) {
    if (!p.rap.title || !Array.isArray(p.rap.lines) || ![8, 24].includes(p.rap.lines.length)) throw new Error(`${name}: rap needs a title and 8 or 24 lines`);
    const t = p.rap.timing;
    if (t && (!Array.isArray(t) || t.length !== p.rap.lines.length || !t.every((x) => x.length === 2 && x[0] <= x[1])))
      throw new Error(`${name}: rap.timing needs one [start, end] per line`);
    out.rap = p.rap;
  }
  if (p.hardTruths) {
    if (!p.hardTruths.every((h) => h.headline && h.body)) throw new Error(`${name}: each hard truth needs a headline and a body`);
    out.hardTruths = p.hardTruths;
  }
  if (p.oddest) {
    if (!p.oddest.task) throw new Error(`${name}: oddest needs a task`);
    out.oddest = { task: p.oddest.task, ...(p.oddest.caption ? { caption: p.oddest.caption } : {}) };
  }
  people[uidOf(name)] = out;
}

if (canonDir) {
  for (const m of members.filter((x) => x.active)) {
    const canonPath = path.join(canonDir, `canon-${m.displayName}.json`);
    const commentsPath = path.join(canonDir, `comments-${m.displayName}.json`);
    const out = (people[m.uid] ??= {});
    if (fs.existsSync(canonPath)) out.tasks = read(canonPath);
    if (fs.existsSync(commentsPath)) {
      const c = read(commentsPath);
      const pickLines = (xs = []) =>
        Object.fromEntries(xs.map((x) => [x.task, x.pick === 'alt' && x.alt ? x.alt : x.comment]));
      out.comments = { wins: pickLines(c.wins), failures: pickLines(c.failures) };
    }
  }
}

fs.writeFileSync(outPath, JSON.stringify({ genres, people }, null, 1));
console.log(`genres=${Object.keys(genres).length} people=${Object.keys(people).length} canon=${Object.values(people).filter((p) => p.tasks).length} -> ${outPath}`);
