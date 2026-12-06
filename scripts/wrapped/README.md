# 2026 Wrapped data pipeline

The wrapped story (`src/components/wrapped/`) computes most of its stats in the
browser from Firestore (`stats.ts`). Three things can't be derived there and are
prepared offline per group:

- **genres**: every distinct task text mapped to a genre and an "inflation" flag
  (filler tasks that pad the score),
- **relationship status** per member (it isn't in the data; someone has to say it),
- **a rap** per member, written from their stats.

They live in one admin-only Firestore document, `wrapped2026/{groupId}`, that
`GET /api/wrapped?groupId=…` returns to signed-in group members. Without it the
genres, relationship, inflation and rap screens are skipped; everything else still
works.

All intermediate files are personal data. Keep them outside the repo (the
examples use `~/cheatcode-exports/<group>`).

## 1. Export

```bash
CUTOFF=2026-12-06 node scripts/wrapped/export-group.mjs ~/cheatcode-exports/my-group "Group name"
```

Needs the admin keys in `.env`. Writes `group.json`, `members.json`, `tasks.json`,
`tasks.csv`, `comments.json`, `photos/` and `summary.json`.

## 2. Classify task texts

```bash
node scripts/wrapped/chunk-tasks.mjs ~/cheatcode-exports/my-group/tasks.json ~/wrapped-work/classify 6
```

Hand each `chunk-N.json` to an LLM agent (one per chunk, in parallel) with the prompt
below, and have it write `out-N.json` next to it. Then check every pair:

```bash
for i in 0 1 2 3 4 5; do
  node scripts/wrapped/validate-classification.mjs ~/wrapped-work/classify/chunk-$i.json ~/wrapped-work/classify/out-$i.json
done
```

Keys must survive byte-for-byte (Turkish `i̇` with a combining dot is the usual
casualty), so tell the agent to generate the output with a script that copies the
input keys rather than retyping them.

<details>
<summary>Classifier prompt</summary>

```
You are classifying to-do list items for a satirical "Spotify Wrapped"-style year
review in a habit tracker used by a small group of friends. Tasks are short, often
Turkish, English or a mix, sometimes cryptic.

Input: <chunk-N.json>, a JSON object mapping each normalized task text to how many
times it appeared this year.
Output: write <out-N.json>, a JSON object with EXACTLY the same keys (copied
byte-for-byte), each mapped to ["<genre key>", <inflation 0 or 1>].

Genre keys (pick the single best fit):
- gym: workouts, sport, gym, padel, climbing, running, yoga, swimming, "spor"
- health: physio, doctor/dentist, medication, tests, therapy, health admin
- chores: cleaning, laundry ("çamaşır"), ironing ("ütü"), vacuuming ("süpür"),
  dishes, watering plants ("çiçek sula"), home maintenance/repairs
- kitchen: cooking, meal prep, "yemek", baking, planning meals
- money: budgeting, bills, rent ("kira"), building fees ("aidat"), accounting
  ("muhasebe"), expenses, payday ("maaş günü"), taxes, investing
- work: the day job: meetings, overtime ("mesai"), deliverables, leave ("izin")
- career: job hunting, applications, interviews ("mülakat"), resigning ("istifa"), CV
- study: classes, studying ("ders çalış"), language learning, library, exams
- builder: side projects, coding for fun, startups, hackathons, writing
- social: friends, drinks, birthdays, parties, dates, concerts, dinners out
- travel: trips, flights, packing ("valiz"), visas, bookings, a city name used as a
  calendar marker
- family: calling or visiting relatives ("anne ara", "baba ara"), family events
- selfcare: nails ("oje"), haircut, skincare, grooming, rest, meditation
- errands: shopping, groceries ("market", "pazar"), parcels ("kargo"), returns,
  ordering water ("su sipariş"), bureaucracy
- mystery: cryptic or unclassifiable

Inflation = 1 when writing the item down mostly pads the score: tiny routine chores
under ~10 minutes, things that happen anyway or aren't really tasks (payday, a
holiday, a city marker, someone else's birthday), trivial one-click actions.
Inflation = 0 for anything with real effort.

After writing, run the validator and fix the file until it prints
missing=0 extra=0 bad=0.
```

</details>

## 3. Real tasks and commentary (optional)

People reword the same task every week ("hn blog post draft", "hackernews makale
yayinla"…). To count those together on the top tasks / failures screens, give an
agent each member's distinct entries with done/failed counts and have it write
`canon-<name>.json` (entry -> real task label, max 24 chars) and
`comments-<name>.json` (two one-liners per top-5 win and failure; set
`"pick": "alt"` on an entry to use the second). Put both in one folder and pass it
as the last argument to `build-extras.mjs`. Without it, entries are counted by exact
text.

## 4. People: relationships and raps

Write `people.json`, keyed by display name (see `build-extras.mjs` for the shape).
Relationship status (`single`, `dating`, or `complicated` with `facts`) is whatever the group tells you. For raps, compute each
member's stats (e.g. run `computeStats` from `src/components/wrapped/stats.ts` on the
export with `npx tsx`) and give them to an agent with:

<details>
<summary>Rap prompt</summary>

```
Write short raps for a satirical "Spotify Wrapped"-style year review inside
cheat-code.cc, a habit tracker friends use to peer-pressure each other into
finishing weekly tasks ("Peer pressure makes diamonds"). Each person sees their own
rap on a karaoke screen; a text-to-speech voice raps it over the beat in
`public/wrapped/rap-beat.mp3`, one line per slot of the original song
(`src/components/wrapped/song.ts`).

Stats per person: <stats.json>.

Rules:
- 24 lines for the full song: verse (8), hook (6), verse (8), hook (2), each
  matching the syllable count of the original line in its slot (`SLOTS` in
  `song.ts`; one slot per original line). Hook lines spell the name with hyphens ("A to the L-P") and land on
  the beat in chunks. 8 lines also works: verse 1 plus a hook spelled from the
  name, and the song ends after the hook.
- Written for TTS: no emoji, no stage directions, numbers spelled the way they
  should be spoken ("four-sixty-nine").
- English, sprinkling their real task words. Rhyme in couplets. Playful roast, warm
  underneath; reference 3-5 concrete stats.
- Second person ("you"). Never use he/she/him/her.
- Keep it kind: nothing legal, medical beyond running jokes, or about money amounts.
- A short funny title (max 5 words).
```

</details>

### Pre-recorded vocals (optional)

Without a vocal, the phone's own speech engine reads the rap, and it sounds different on every device. To give everyone the same voice, render each 24-line rap with Piper ahead of time:

```bash
uv venv ~/piper-venv && VIRTUAL_ENV=~/piper-venv uv pip install piper-tts numpy
# voice: en_US-ryan-high.onnx + .onnx.json from huggingface.co/rhasspy/piper-voices (en/en_US/ryan/high)
OMP_NUM_THREADS=4 ~/piper-venv/bin/python scripts/wrapped/render-rap.py --voice en_US-ryan-high.onnx \
  --beat public/wrapped/rap-beat.mp3 --lines lyrics-<name>.json \
  --stem ~/cheatcode-exports/my-group/vocals/<uid>.mp3 --timing timing-<name>.json --preview preview-<name>.mp3
```

To use a Windows voice instead (Firefox on Windows reads with SAPI, e.g. Microsoft David), run `render-rap.py --list manifest.json --lines <all lyrics files>`. Then run `record-sapi.ps1` on a Windows machine with that manifest, copy back the `clips` folder it writes, and render each member with `--clips clips` in place of `--voice`. To make the takes follow the original rapper's rhythm, run `song-onsets.py <original.mp3> <original instrumental.mp3> onsets.json` once (use the source instrumental, not the re-encoded `rap-beat.mp3`: the subtraction is cleaner). Then render each member with `render-rap-groove.py <clips> <lyrics.json> onsets.json <stem.mp3> <timing.json> [preview.mp3]`, which needs librosa, soundfile and the `rubberband` CLI. The shipped David vocals use its `--plain` mode, which picks the best-fitting take per line with no warp, because it sounded better.

Each Piper render takes about a minute and peaks around 350 MB. Run the members one after another: running several at once crashed a small dev VM. Put each timing file into that member's `people.json` entry as `rap.timing`. The karaoke follows it, and the app only plays a vocal for a rap that has timing. If the lyrics change, render again.

## 5. Build and upload

```bash
node scripts/wrapped/build-extras.mjs ~/cheatcode-exports/my-group ~/wrapped-work/classify \
  ~/cheatcode-exports/my-group/people.json ~/cheatcode-exports/my-group/extras.json ~/wrapped-work/canon

node scripts/wrapped/upload-extras.mjs <groupId> ~/cheatcode-exports/my-group/extras.json          # dry run
node scripts/wrapped/upload-extras.mjs <groupId> ~/cheatcode-exports/my-group/extras.json --write  # upload
# with vocals: add --vocals ~/cheatcode-exports/my-group/vocals (stored in wrapped2026/{groupId}/vocals/{uid})
```

Vocals are served only through `GET /api/wrapped/vocal`, to signed-in group members. Never put them in `public/`. To undo, delete `wrapped2026/{groupId}` and its `vocals` subcollection.

## Local preview

`/wrapped-preview` (dev only) plays the story from an export instead of Firestore:

```bash
WRAPPED_DEMO_DIR=~/cheatcode-exports/my-group npx next dev
# http://localhost:3000/wrapped-preview?open=1&me=<displayName>
#   &screen=<id>   start at a screen (ids in SCREENS in WrappedStory.tsx)
#   &t=<seconds>   freeze the clock, for screenshots
#   &today=<ISO>   pretend it's this date
```

The export dir needs `extras.json` for the extras-driven screens.
