import type { WrappedStats } from './stats';

/** Animation time per real second: screens play 25% longer than they're authored, so they can be read. */
export const STORY_SPEED = 0.8;

export interface StoryClock {
  /**
   * Animation seconds since the current screen started (real seconds × the screen's
   * speed), locked to its music when it plays.
   */
  now(): number;
  /** Position in the background track in seconds, or null while no music is playing. */
  songTime(): number | null;
}

export interface WrappedScreenProps {
  clock: StoryClock;
  /** The viewer's display name. */
  name: string;
  /** The viewer's year; null while loading or when it couldn't be loaded. */
  stats: WrappedStats | null;
  /** False when the viewer muted the story (or in a frozen dev preview). */
  soundOn?: boolean;
  /** The clock is frozen (dev preview screenshots): no audio, no timers. */
  frozen?: boolean;
  actions?: {
    restart(): void;
    close(): void;
    /** Move to the next screen (self-paced screens call this when they finish). */
    next(): void;
    /** Self-paced screens report their progress (0–1) for the progress bar. */
    reportProgress(p: number): void;
  };
}

export interface WrappedScreen {
  id: string;
  /** Seconds before the story moves on by itself (also drives the progress bar). */
  duration: number | ((stats: WrappedStats | null) => number);
  /** Background music. `start` is the offset into the video that the screen's t=0 maps to. */
  music?: { videoId: string; start: number };
  /**
   * Animation time per real second (default STORY_SPEED). Screens locked to their
   * music (the intro) or self-paced by audio (the rap) run at 1.
   */
  speed?: number;
  /** Silence the background track while this screen plays its own audio. */
  ownAudio?: boolean;
  /**
   * The screen decides when it's done (calls actions.next) and reports its own
   * progress; `duration` is then only the progress estimate before the first report.
   */
  selfPaced?: boolean;
  /** Hide the screen when the viewer's stats can't fill it. */
  available?: (stats: WrappedStats) => boolean;
  Component: React.ComponentType<WrappedScreenProps>;
}

export const durationOf = (s: WrappedScreen, stats: WrappedStats | null) =>
  typeof s.duration === 'function' ? s.duration(stats) : s.duration;
