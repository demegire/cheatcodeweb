// Pure stats for the wrapped story: raw tasks + comments in, one viewer's year out.
// No Firebase imports, so it also runs in Node against an export.

import { GENRES, isGenreKey, type GenreKey } from './genres';
import { COMPLETED_TIERS, tierIndexFor } from './tiers';

export const WRAPPED_YEAR = 2026;

/** How task texts are keyed for classification. Keep in sync with the offline classifier. */
export const normTaskText = (s: string) => s.normalize('NFKC').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

export type TaskStatus = 'not-done' | 'completed' | 'postponed' | 'suggested' | 'info' | 'goal';

export interface WTask {
  id: string;
  text: string;
  status: TaskStatus;
  weekId: string;
  day: number;
  /** Local midnight of the day the task is planned for. */
  date: Date;
  createdAt: Date | null;
  isGlobal: boolean;
  owner: string;
  suggestedBy?: string | null;
}

export interface WComment {
  id: string;
  text: string;
  userId: string;
  taskId: string | null;
  mentions: string[];
  attachments: { url: string; fileName?: string }[];
  createdAt: Date;
  weekId: string;
}

export interface WMember {
  uid: string;
  name: string;
  color: string | null;
}

export interface PersonExtras {
  relationship?: {
    status: 'single' | 'dating' | 'complicated';
    partner?: string;
    /** "Twinstinct Alert" facts shown one after another with "It's complicated". */
    facts?: string[];
  };
  rap?: Rap;
  /** Picked by the group from data-backed candidates; shown one card each. */
  hardTruths?: HardTruth[];
  /** Their most out-of-the-ordinary task, as written, for the share card (caption kept, not shown). */
  oddest?: { task: string; caption?: string };
  /** normTaskText(text) -> the real task it belongs to, so rewordings count together. */
  tasks?: Record<string, string>;
  /** One-liners shown under top tasks and failures, keyed by task label. */
  comments?: { wins?: Record<string, string>; failures?: Record<string, string> };
}

export type HardTruth = { headline: string; body: string };
/**
 * `punchline`: 1-based index of the hardest-hitting line, quoted on the summary card.
 * `timing`: [start, end] per line in song seconds, when a pre-recorded vocal exists
 * (scripts/wrapped/render-rap.py); the karaoke follows it.
 */
export type Rap = { title: string; lines: string[]; punchline?: number; timing?: [number, number][] };

/** Offline-computed extras for a group (task genres, relationship statuses, raps). */
export interface WrappedExtras {
  /** normTaskText(text) -> [genre, inflation 0/1] */
  genres: Record<string, [string, number]>;
  people: Record<string, PersonExtras>;
}

export interface WrappedData {
  meUid: string;
  /** End of the counted period (inclusive). */
  today: Date;
  members: WMember[];
  tasks: WTask[];
  comments: WComment[];
  extras: WrappedExtras | null;
  /** Where the viewer's pre-recorded rap vocal is served, if they have one. */
  vocalUrl?: string | null;
}

// ---------------------------------------------------------------------------

export function isoWeekMonday(weekId: string): Date {
  const [year, week] = weekId.split('-W').map(Number);
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const d = new Date(jan4);
  d.setDate(jan4.getDate() - jan4Day + 1 + (week - 1) * 7);
  return d;
}

export function taskDate(weekId: string, day: number): Date {
  const d = isoWeekMonday(weekId);
  d.setDate(d.getDate() + day);
  return d;
}

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ACTUAL: TaskStatus[] = ['completed', 'not-done', 'postponed'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export const DAY_PARTS: Record<DayPart, [number, number]> = {
  morning: [5, 12],
  afternoon: [12, 17],
  evening: [17, 23],
  night: [23, 5],
};
const partOf = (h: number): DayPart => (h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 23 ? 'evening' : 'night');

export interface Standing {
  rank: number;
  total: number;
  outpressured: number;
}

export interface TextCount {
  text: string;
  count: number;
  comment?: string;
}

export interface WeekSummary {
  weekId: string;
  start: Date;
  end: Date;
  completed: number;
  planned: number;
  highlights: string[];
  /** Every task of the week, day by day. */
  tasks: { text: string; status: TaskStatus }[];
}

export interface WrappedStats {
  me: WMember;
  members: (WMember & { completed: number })[];
  completed: number;
  /** Completed / (completed + not done + postponed), the year's tasks only. */
  completionRate: number;
  standing: Standing;
  firstTask: { text: string; date: Date; createdAt: Date | null; status: TaskStatus } | null;
  genres: { key: GenreKey; count: number; share: number }[] | null;
  relationship: {
    status: 'single' | 'dating' | 'complicated' | null;
    partnerName: string | null;
    facts: string[];
    topMention: { name: string; count: number } | null;
    mentionedBy: { name: string; count: number } | null;
    commentsFromPartner: number;
  };
  habits: {
    start: Date;
    days: number[]; // completed per day from `start`
    favoriteWeekday: { name: string; share: number };
    longestStreak: { length: number; start: Date; end: Date };
    activeDays: number;
    /** Longest run of finished days with nothing completed. */
    silence: { length: number; start: Date; end: Date };
    /** Postponed tasks per day (same indexing as `days`). */
    postponed: number[];
    postponedTotal: number;
  };
  busiestDay: { date: Date; index: number; done: number; tasks: { text: string; status: TaskStatus }[] } | null;
  /** Everyone's year, viewer first, for the side-by-side grid. */
  squad: { members: { name: string; color: string | null; days: number[] }[]; allIn: number[]; longestAllIn: number } | null;
  /** When tasks get written down (createdAt, local time). */
  planning: {
    /** Tasks written per hour of the day. */
    hours: number[];
    /** Share written per weekday, Monday first. */
    weekdays: number[];
    topWeekday: { name: string; share: number };
    topPart: { part: DayPart; share: number };
    /** Night share (23:00–04:59), for night owls. */
    night: number;
    /** Written at least a day before the task's day / on the day / after it. */
    ahead: number;
    sameDay: number;
    after: number;
    total: number;
  } | null;
  topTasks: TextCount[];
  failures: { top: TextCount[]; total: number };
  bestWeek: WeekSummary | null;
  worstWeek: WeekSummary | null;
  inflation: {
    count: number;
    share: number;
    top: TextCount[];
    adjusted: number;
    tierBefore: number;
    tierAfter: number;
  } | null;
  rap: Rap | null;
  /** The rap's pre-recorded vocal; null means the device's speech engine reads it. */
  vocalUrl: string | null;
  hardTruths: HardTruth[];
  oddest: { task: string; caption?: string } | null;
}

/** Maps a task to the real task it belongs to (a label), or null when unknown. */
type LabelOf = (t: WTask) => string | null;

/**
 * Tasks grouped by real task (when known) or by normalized text, most frequent first.
 * Shown as the task's label, or its most common original spelling.
 */
function topTexts(tasks: WTask[], limit: number, labelOf: LabelOf = () => null, prefer?: Record<string, string>): TextCount[] {
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const t of tasks) {
    const label = labelOf(t);
    const k = label ? `label:${label}` : normTaskText(t.text);
    if (!k) continue;
    const g = groups.get(k) ?? { count: 0, spellings: new Map() };
    if (label) {
      g.spellings.set(label, Infinity);
      g.count++;
      groups.set(k, g);
      continue;
    }
    g.count++;
    const s = t.text.trim();
    g.spellings.set(s, (g.spellings.get(s) ?? 0) + 1);
    groups.set(k, g);
  }
  const shown = (g: { spellings: Map<string, number> }) => [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0];
  // On equal counts, prefer tasks that have a commentary line.
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || Number(!!prefer?.[shown(b)]) - Number(!!prefer?.[shown(a)]))
    .slice(0, limit)
    .map((g) => ({ text: shown(g), count: g.count }));
}

function maxBy<T>(xs: T[], score: (x: T) => number): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const x of xs) {
    const s = score(x);
    if (s > bestScore) {
      best = x;
      bestScore = s;
    }
  }
  return best;
}

export function computeStats(data: WrappedData): WrappedStats | null {
  const me = data.members.find((m) => m.uid === data.meUid);
  if (!me) return null;
  const nameOf = (uid: string) => data.members.find((m) => m.uid === uid)?.name ?? 'someone';
  const today = new Date(data.today);
  today.setHours(23, 59, 59, 999);
  const startOfToday = new Date(data.today);
  startOfToday.setHours(0, 0, 0, 0);

  const inYear = data.tasks.filter((t) => t.weekId.startsWith(`${WRAPPED_YEAR}-W`) && t.date <= today);
  const mine = inYear.filter((t) => t.owner === me.uid);
  const done = mine.filter((t) => t.status === 'completed');
  const classify = (t: WTask) => data.extras?.genres[normTaskText(t.text)] ?? null;
  const myExtras = data.extras?.people[me.uid];
  const labelOf: LabelOf = (t) => myExtras?.tasks?.[normTaskText(t.text)] ?? null;
  const withComments = (xs: TextCount[], comments?: Record<string, string>) =>
    xs.map((x) => (comments?.[x.text] ? { ...x, comment: comments[x.text] } : x));

  // --- ranking ---------------------------------------------------------------
  const members = data.members.map((m) => ({
    ...m,
    completed: inYear.filter((t) => t.owner === m.uid && t.status === 'completed').length,
  }));
  const others = members.filter((m) => m.uid !== me.uid);
  const rank = 1 + others.filter((o) => o.completed > done.length).length;
  const standing: Standing = {
    rank,
    total: members.length,
    outpressured: others.filter((o) => o.completed < done.length).length,
  };

  // --- first task of the calendar year --------------------------------------
  const jan1 = new Date(WRAPPED_YEAR, 0, 1);
  const first = mine
    .filter((t) => t.date >= jan1 && ACTUAL.includes(t.status))
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0)
    )[0];

  // --- genres ------------------------------------------------------------------
  let genres: WrappedStats['genres'] = null;
  if (data.extras) {
    const counts = new Map<GenreKey, number>();
    let classified = 0;
    for (const t of done) {
      const c = classify(t);
      if (!c || !isGenreKey(c[0]) || c[0] === 'mystery') continue;
      classified++;
      counts.set(c[0], (counts.get(c[0]) ?? 0) + 1);
    }
    genres = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([key, count]) => ({ key, count, share: classified ? count / classified : 0 }));
    if (!genres.length) genres = null;
  }

  // --- relationship ----------------------------------------------------------
  const myTaskIds = new Set(mine.map((t) => t.id));
  const yearComments = data.comments.filter((c) => c.weekId.startsWith(`${WRAPPED_YEAR}-W`));
  const tally = (pairs: string[]) => {
    const m = new Map<string, number>();
    for (const uid of pairs) if (uid !== me.uid) m.set(uid, (m.get(uid) ?? 0) + 1);
    const top = maxBy([...m.entries()], (e) => e[1]);
    return top ? { name: nameOf(top[0]), count: top[1] } : null;
  };
  const rel = myExtras?.relationship;
  const partner = rel?.partner ?? null;
  const relationship: WrappedStats['relationship'] = {
    status: rel?.status ?? null,
    partnerName: partner ? nameOf(partner) : null,
    facts: rel?.facts ?? [],
    topMention: tally(yearComments.filter((c) => c.userId === me.uid).flatMap((c) => c.mentions)),
    mentionedBy: tally(yearComments.filter((c) => c.mentions.includes(me.uid)).map((c) => c.userId)),
    commentsFromPartner: partner && rel?.status === 'dating'
      ? yearComments.filter((c) => c.userId === partner && c.taskId && myTaskIds.has(c.taskId)).length
      : 0,
  };

  // --- habits ------------------------------------------------------------------
  const start = isoWeekMonday(`${WRAPPED_YEAR}-W01`);
  const dayIndex = new Map<string, number>();
  const days: number[] = [];
  for (let d = new Date(start); d <= startOfToday; d.setDate(d.getDate() + 1)) {
    dayIndex.set(dayKey(d), days.length);
    days.push(0);
  }
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const t of done) {
    const i = dayIndex.get(dayKey(t.date));
    if (i != null) days[i]++;
    byWeekday[t.day] = (byWeekday[t.day] ?? 0) + 1;
  }
  const favIdx = byWeekday.indexOf(Math.max(...byWeekday));
  let best = { length: 0, end: 0 };
  let run = 0;
  days.forEach((n, i) => {
    run = n > 0 ? run + 1 : 0;
    if (run > best.length) best = { length: run, end: i };
  });
  const dayAt = (i: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  };
  // Longest silence: finished days (before today) with nothing completed.
  let gap = { length: 0, end: -1 };
  let zeros = 0;
  const firstOfYear = dayIndex.get(dayKey(new Date(WRAPPED_YEAR, 0, 1))) ?? 0;
  days.forEach((n, i) => {
    if (i < firstOfYear || i >= days.length - 1) return; // only this year's finished days
    zeros = n > 0 ? 0 : zeros + 1;
    if (zeros > gap.length) gap = { length: zeros, end: i };
  });
  const postponed = days.map(() => 0);
  let postponedTotal = 0;
  for (const t of mine) {
    if (t.status !== 'postponed' || t.date >= startOfToday) continue;
    postponedTotal++;
    const i = dayIndex.get(dayKey(t.date));
    if (i != null) postponed[i]++;
  }
  const habits: WrappedStats['habits'] = {
    start,
    days,
    favoriteWeekday: { name: WEEKDAYS[favIdx], share: done.length ? byWeekday[favIdx] / done.length : 0 },
    longestStreak: { length: best.length, start: dayAt(best.end - best.length + 1), end: dayAt(best.end) },
    activeDays: days.filter((n) => n > 0).length,
    silence: { length: gap.length, start: dayAt(gap.end - gap.length + 1), end: dayAt(gap.end) },
    postponed,
    postponedTotal,
  };

  // --- busiest day -------------------------------------------------------------
  const busiestIdx = days.reduce((best, n, i) => (n > days[best] ? i : best), 0);
  const busiestDate = dayAt(busiestIdx);
  const busiestDay: WrappedStats['busiestDay'] =
    days[busiestIdx] > 0
      ? {
          date: busiestDate,
          index: busiestIdx,
          done: days[busiestIdx],
          tasks: mine
            .filter((t) => dayKey(t.date) === dayKey(busiestDate) && ACTUAL.includes(t.status))
            .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
            .map((t) => ({ text: t.text.trim(), status: t.status })),
        }
      : null;

  // --- squad ---------------------------------------------------------------------
  const daysOf = (uid: string) => {
    const ds = days.map(() => 0);
    for (const t of inYear) {
      if (t.owner !== uid || t.status !== 'completed') continue;
      const i = dayIndex.get(dayKey(t.date));
      if (i != null) ds[i]++;
    }
    return ds;
  };
  const squadMembers = [me, ...data.members.filter((m) => m.uid !== me.uid)].map((m) => ({
    name: m.name,
    color: m.color,
    days: m.uid === me.uid ? days : daysOf(m.uid),
  }));
  const allIn = days.map((_, i) => i).filter((i) => squadMembers.every((m) => m.days[i] > 0));
  let longestAllIn = 0;
  for (let i = 0, runLen = 0; i < days.length; i++) {
    runLen = squadMembers.every((m) => m.days[i] > 0) ? runLen + 1 : 0;
    longestAllIn = Math.max(longestAllIn, runLen);
  }
  const squad: WrappedStats['squad'] = squadMembers.length > 1 ? { members: squadMembers, allIn, longestAllIn } : null;

  // --- when tasks get written down --------------------------------------------------
  const written = mine.filter((t) => t.createdAt && !t.suggestedBy);
  let planning: WrappedStats['planning'] = null;
  if (written.length >= 20) {
    const hours: number[] = Array(24).fill(0);
    const weekdays: number[] = Array(7).fill(0);
    const parts: Record<DayPart, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
    let ahead = 0;
    let after = 0;
    for (const t of written) {
      const d = t.createdAt as Date;
      hours[d.getHours()]++;
      weekdays[(d.getDay() + 6) % 7]++;
      parts[partOf(d.getHours())]++;
      const lead = (t.date.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000;
      if (lead >= 1) ahead++;
      else if (lead <= -1) after++;
    }
    const n = written.length;
    const wd = weekdays.indexOf(Math.max(...weekdays));
    const [part, partN] = (Object.entries(parts) as [DayPart, number][]).reduce((a, b) => (b[1] > a[1] ? b : a));
    planning = {
      hours,
      weekdays: weekdays.map((x) => x / n),
      topWeekday: { name: WEEKDAYS[wd], share: weekdays[wd] / n },
      topPart: { part, share: partN / n },
      night: parts.night / n,
      ahead: ahead / n,
      sameDay: (n - ahead - after) / n,
      after: after / n,
      total: n,
    };
  }

  // --- top tasks and failures --------------------------------------------------
  const topTasks = withComments(topTexts(done, 5, labelOf, myExtras?.comments?.wins), myExtras?.comments?.wins);
  const undone = mine.filter((t) => (t.status === 'not-done' || t.status === 'postponed') && t.date < startOfToday);
  // Something in your top tasks doesn't also get listed as a failure.
  const failureList = topTexts(undone, 10, labelOf, myExtras?.comments?.failures)
    .filter((f) => !topTasks.some((x) => x.text === f.text))
    .slice(0, 5);
  const failures = { top: withComments(failureList, myExtras?.comments?.failures), total: undone.length };

  // --- best / worst week (finished weeks only) ----------------------------------
  const weeks = new Map<string, WTask[]>();
  for (const t of mine) {
    if (!ACTUAL.includes(t.status)) continue;
    const end = taskDate(t.weekId, 6);
    if (end >= startOfToday) continue;
    weeks.set(t.weekId, [...(weeks.get(t.weekId) ?? []), t]);
  }
  const summarize = (weekId: string, tasks: WTask[], pick: (t: WTask) => boolean): WeekSummary => {
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const notable = tasks.filter(pick).filter((t) => classify(t)?.[1] !== 1);
    return {
      weekId,
      start: taskDate(weekId, 0),
      end: taskDate(weekId, 6),
      completed,
      planned: tasks.length,
      highlights: topTexts(notable.length ? notable : tasks.filter(pick), 3, labelOf).map((x) => x.text),
      tasks: [...tasks]
        .sort((a, b) => a.day - b.day || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
        .map((t) => ({ text: t.text, status: t.status })),
    };
  };
  const weekList = [...weeks.entries()];
  const bestEntry = maxBy(weekList, ([, ts]) => {
    const c = ts.filter((t) => t.status === 'completed').length;
    return c + c / Math.max(ts.length, 1) / 10; // ties go to the better rate
  });
  const worstPool = weekList.filter(([, ts]) => ts.length >= 5);
  const worstEntry = maxBy(worstPool.length ? worstPool : weekList, ([, ts]) => {
    const c = ts.filter((t) => t.status === 'completed').length;
    return -(c / ts.length) - c / 1000;
  });
  const bestWeek = bestEntry ? summarize(bestEntry[0], bestEntry[1], (t) => t.status === 'completed') : null;
  const worstWeek =
    worstEntry && worstEntry[0] !== bestEntry?.[0]
      ? summarize(worstEntry[0], worstEntry[1], (t) => t.status !== 'completed')
      : null;

  // --- inflation -------------------------------------------------------------
  let inflation: WrappedStats['inflation'] = null;
  if (data.extras) {
    const inflated = done.filter((t) => classify(t)?.[1] === 1);
    const classified = done.filter((t) => classify(t) != null).length;
    const adjusted = done.length - inflated.length;
    inflation = {
      count: inflated.length,
      share: classified ? inflated.length / classified : 0,
      top: topTexts(inflated, 4, labelOf),
      adjusted,
      tierBefore: tierIndexFor(done.length),
      tierAfter: tierIndexFor(adjusted),
    };
  }

  return {
    me,
    members,
    completed: done.length,
    completionRate: done.length / Math.max(1, mine.filter((t) => ACTUAL.includes(t.status)).length),
    standing,
    firstTask: first ? { text: first.text, date: first.date, createdAt: first.createdAt, status: first.status } : null,
    genres,
    relationship,
    habits,
    busiestDay,
    squad,
    planning,
    topTasks,
    failures,
    bestWeek,
    worstWeek,
    inflation,
    rap: data.extras?.people[me.uid]?.rap ?? null,
    vocalUrl: data.extras?.people[me.uid]?.rap?.timing ? (data.vocalUrl ?? null) : null,
    hardTruths: data.extras?.people[me.uid]?.hardTruths ?? [],
    oddest: data.extras?.people[me.uid]?.oddest ?? null,
  };
}

export const tierTitle = (i: number) => COMPLETED_TIERS[i]?.title ?? '';
export const genreLabel = (k: GenreKey) => GENRES[k].label;
