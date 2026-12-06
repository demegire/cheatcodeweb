// Accomplishment statuses for "tasks completed" in the wrapped year.
//
// Thresholds come from the Cheatcode group's 2026 data (through Dec 6): its four
// members finished between ~470 and ~840 tasks, i.e. 10–17 completed a week.
// Round numbers that split the four into three tiers today (250+, 500+, 750+).
//
// Status names are the group's in-jokes, lowest to highest.

export interface Tier {
  min: number;
  title: string;
  /** Accent for the number and status word while this tier is showing. */
  color: string;
}

export const COMPLETED_TIERS: Tier[] = [
  { min: 0, title: 'Alp Searching a Job', color: '#c4b5fd' },
  { min: 250, title: 'Bocconi Business Dropout', color: '#67e8f9' },
  { min: 500, title: 'Bain London Associate', color: '#bef264' },
  { min: 750, title: 'YKS Derece Prepper', color: '#fde047' },
];

export function tierIndexFor(count: number, tiers: Tier[] = COMPLETED_TIERS) {
  let i = 0;
  while (i + 1 < tiers.length && count >= tiers[i + 1].min) i++;
  return i;
}
