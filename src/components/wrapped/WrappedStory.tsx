'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { XMarkIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from '@heroicons/react/24/solid';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import IntroScreen, { INTRO_DURATION, INTRO_MUSIC } from './screens/IntroScreen';
import CompletedScreen, { completedDuration } from './screens/CompletedScreen';
import FirstTaskScreen, { FIRST_TASK_DURATION } from './screens/FirstTaskScreen';
import GenresScreen, { GENRES_DURATION } from './screens/GenresScreen';
import RelationshipScreen, { RELATIONSHIP_DURATION } from './screens/RelationshipScreen';
import HabitsScreen, { HABITS_DURATION } from './screens/HabitsScreen';
import BusiestDayScreen, { busiestDayDuration } from './screens/BusiestDayScreen';
import SquadScreen, { SQUAD_DURATION } from './screens/SquadScreen';
import PlanningScreen, { PLANNING_DURATION } from './screens/PlanningScreen';
import TopTasksScreen, { TOP_TASKS_DURATION } from './screens/TopTasksScreen';
import FailuresScreen, { FAILURES_DURATION } from './screens/FailuresScreen';
import { BestWeekScreen, WorstWeekScreen, WEEK_DURATION } from './screens/WeekScreens';
import InflationScreen, { INFLATION_DURATION } from './screens/InflationScreen';
import HardTruthsScreen, { hardTruthsDuration } from './screens/HardTruthsScreen';
import RapScreen, { RAP_DURATION } from './screens/RapScreen';
import SummaryScreen, { SUMMARY_DURATION } from './screens/SummaryScreen';
import { loadYouTubeApi, YT_STATE, type YTPlayer } from './youtubeAudio';
import { loadWrappedData, type WrappedData } from './data';
import { computeStats } from './stats';
import { unlockAudio } from './audio';
import { preloadBeat, preloadVocal } from './song';
import { durationOf, STORY_SPEED, type StoryClock, type WrappedScreen } from './types';

// Screens without their own music keep "Someday" playing; `available` hides a
// screen when the viewer's data can't fill it (e.g. a group without extras).
export const SCREENS: WrappedScreen[] = [
  { id: 'intro', duration: INTRO_DURATION, music: INTRO_MUSIC, speed: 1, Component: IntroScreen },
  { id: 'completed', duration: completedDuration, Component: CompletedScreen },
  { id: 'first-task', duration: FIRST_TASK_DURATION, Component: FirstTaskScreen, available: (s) => !!s.firstTask },
  { id: 'genres', duration: GENRES_DURATION, Component: GenresScreen, available: (s) => !!s.genres },
  { id: 'relationship', duration: RELATIONSHIP_DURATION, Component: RelationshipScreen, available: (s) => !!s.relationship.status },
  { id: 'habits', duration: HABITS_DURATION, Component: HabitsScreen, available: (s) => s.completed > 0 },
  { id: 'busiest-day', duration: (s) => busiestDayDuration(s?.busiestDay?.done ?? 5), Component: BusiestDayScreen, available: (s) => !!s.busiestDay },
  { id: 'squad', duration: SQUAD_DURATION, Component: SquadScreen, available: (s) => !!s.squad },
  { id: 'planning', duration: PLANNING_DURATION, Component: PlanningScreen, available: (s) => !!s.planning },
  { id: 'top-tasks', duration: TOP_TASKS_DURATION, Component: TopTasksScreen, available: (s) => s.topTasks.length > 0 },
  { id: 'failures', duration: FAILURES_DURATION, Component: FailuresScreen, available: (s) => s.failures.top.length > 0 },
  { id: 'best-week', duration: WEEK_DURATION, Component: BestWeekScreen, available: (s) => !!s.bestWeek },
  { id: 'worst-week', duration: WEEK_DURATION, Component: WorstWeekScreen, available: (s) => !!s.worstWeek },
  { id: 'inflation', duration: INFLATION_DURATION, Component: InflationScreen, available: (s) => !!s.inflation && s.inflation.count > 0 },
  { id: 'hard-truths', duration: hardTruthsDuration, Component: HardTruthsScreen, available: (s) => s.hardTruths.length > 0 },
  { id: 'rap', duration: RAP_DURATION, ownAudio: true, selfPaced: true, speed: 1, Component: RapScreen, available: (s) => !!s.rap },
  { id: 'summary', duration: SUMMARY_DURATION, Component: SummaryScreen },
];

/** How long a screen waits for its music before starting without it. */
const MUSIC_WAIT_MS = 1500;
/** Audio/animation drift (s) that triggers a seek to bring the audio back in line. */
const MAX_DRIFT = 0.45;
/** Where "Someday" picks up again when it ends (the full-band entry). */
const LOOP_AT = 10.1;

type SoundState = 'loading' | 'playing' | 'muted' | 'blocked' | 'unavailable';

interface WrappedStoryProps {
  onClose: () => void;
  /** Group the stats are compared within. */
  groupId?: string;
  /** Overrides the signed-in user's name (dev preview). */
  name?: string;
  /** Use this data instead of loading it (dev preview). */
  data?: WrappedData;
  /** Open at this screen id (dev preview). */
  initialScreen?: string;
  /** Freeze the clock at this time, in seconds (dev preview). */
  debugTime?: number;
}

export default function WrappedStory({
  onClose,
  groupId,
  name: nameProp,
  data: dataProp,
  initialScreen,
  debugTime,
}: WrappedStoryProps) {
  const [currentId, setCurrentId] = useState(
    SCREENS.some((s) => s.id === initialScreen) ? (initialScreen as string) : SCREENS[0].id
  );
  const [loadedData, setLoadedData] = useState<WrappedData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [runId, setRunId] = useState(0);
  const [fetchedName, setFetchedName] = useState<string | null>(null);
  const [sound, setSound] = useState<SoundState>('loading');

  const data = dataProp ?? loadedData;
  const stats = useMemo(() => (data ? computeStats(data) : null), [data]);
  const vocalUrl = stats?.vocalUrl;
  useEffect(() => {
    if (vocalUrl) preloadVocal(vocalUrl);
  }, [vocalUrl]);
  const visible = useMemo(() => {
    if (loadFailed && !stats) return SCREENS.filter((s) => s.id === 'intro' || s.id === 'completed');
    return SCREENS.filter((s) => !stats || !s.available || s.available(stats));
  }, [stats, loadFailed]);
  // If the current screen got filtered out, land on the next one that exists.
  const index = useMemo(() => {
    const i = visible.findIndex((s) => s.id === currentId);
    if (i >= 0) return i;
    const order = SCREENS.findIndex((s) => s.id === currentId);
    const after = visible.findIndex((s) => SCREENS.indexOf(s) > order);
    return after >= 0 ? after : visible.length - 1;
  }, [visible, currentId]);
  const screen = visible[index];
  const music = screen.music;
  const name = nameProp ?? fetchedName ?? stats?.me.name ?? auth.currentUser?.displayName?.split(' ')[0] ?? 'you';

  const ytHostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const blockedRef = useRef(false);
  const pausedForScreenRef = useRef(false);
  const originRef = useRef<number | null>(null);
  const songOriginRef = useRef<number | null>(null);
  const musicRef = useRef(music);
  useEffect(() => {
    musicRef.current = music;
  }, [music]);
  // The rap's beat is ~1 MB: fetch it while the earlier screens play.
  useEffect(() => preloadBeat(), []);
  const speed = screen.speed ?? STORY_SPEED;
  const speedRef = useRef(speed);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const clock = useMemo<StoryClock>(
    () => ({
      now: () =>
        debugTime ??
        (originRef.current == null ? 0 : ((performance.now() - originRef.current) / 1000) * speedRef.current),
      songTime: () =>
        debugTime != null || songOriginRef.current == null
          ? null
          : (performance.now() - songOriginRef.current) / 1000,
    }),
    [debugTime]
  );

  // The name the user picked in profile setup lives on their user doc.
  useEffect(() => {
    if (nameProp) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    getDoc(doc(db, 'users', uid))
      .then((snap) => {
        const n = snap.data()?.displayName;
        if (typeof n === 'string' && n.trim()) setFetchedName(n.trim());
      })
      .catch(() => {});
  }, [nameProp]);

  // The group's year. It loads while the intro plays.
  useEffect(() => {
    if (dataProp) return;
    const uid = auth.currentUser?.uid;
    let cancelled = false;
    const fail = () => !cancelled && setLoadFailed(true);
    if (!groupId || !uid) {
      const t = setTimeout(fail, 0);
      return () => clearTimeout(t);
    }
    loadWrappedData(groupId, uid)
      .then((d) => !cancelled && setLoadedData(d))
      .catch((err) => {
        console.error('Could not load wrapped stats', err);
        fail();
      });
    return () => {
      cancelled = true;
    };
  }, [dataProp, groupId]);

  /** Line the animation and the audio up once the audio is actually playing. */
  const syncToAudio = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    const ct = p.getCurrentTime();
    // The API reports time in coarse steps, so only re-anchor on a real jump.
    const songOrigin = performance.now() - ct * 1000;
    if (songOriginRef.current == null || Math.abs(songOrigin - songOriginRef.current) > 150) {
      songOriginRef.current = songOrigin;
    }
    const m = musicRef.current;
    if (!m) return;
    if (originRef.current == null) {
      originRef.current = performance.now() - (ct - m.start) * 1000;
      return;
    }
    const expected = (performance.now() - originRef.current) / 1000 + m.start;
    if (Math.abs(ct - expected) > MAX_DRIFT) p.seekTo(expected, true);
  }, []);

  // Create the hidden YouTube player once.
  useEffect(() => {
    let cancelled = false;
    let blockTimer: ReturnType<typeof setTimeout> | undefined;
    const host = ytHostRef.current;
    if (!host || debugTime != null) return;
    const mount = document.createElement('div');
    host.appendChild(mount);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        playerRef.current = new YT.Player(mount, {
          videoId: INTRO_MUSIC.videoId,
          host: 'https://www.youtube-nocookie.com',
          width: 200,
          height: 200,
          playerVars: {
            autoplay: 1,
            start: Math.floor(INTRO_MUSIC.start),
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
            rel: 0,
            iv_load_policy: 3,
          },
          events: {
            onReady: (e) => {
              readyRef.current = true;
              const cur = musicRef.current;
              if (cur) {
                e.target.seekTo(
                  originRef.current == null ? cur.start : (performance.now() - originRef.current) / 1000 + cur.start,
                  true
                );
              }
              e.target.unMute();
              e.target.playVideo();
              // Browsers that refuse audible autoplay leave it unstarted: play muted so the
              // track stays in sync, and let the user turn the sound on with a tap.
              blockTimer = setTimeout(() => {
                if (cancelled) return;
                const state = e.target.getPlayerState();
                if (state !== YT_STATE.PLAYING && state !== YT_STATE.BUFFERING && !pausedForScreenRef.current) {
                  blockedRef.current = true;
                  e.target.mute();
                  e.target.playVideo();
                  setSound('blocked');
                }
              }, MUSIC_WAIT_MS);
            },
            onStateChange: (e) => {
              if (cancelled) return;
              if (e.data === YT_STATE.PLAYING) {
                syncToAudio();
                setSound(blockedRef.current ? 'blocked' : e.target.isMuted() ? 'muted' : 'playing');
              } else if (e.data === YT_STATE.ENDED) {
                e.target.seekTo(LOOP_AT, true);
                e.target.playVideo();
              } else if (e.data === YT_STATE.PAUSED && !blockedRef.current && !pausedForScreenRef.current) {
                // iOS pauses media that gets unmuted without a gesture inside the iframe.
                blockedRef.current = true;
                e.target.mute();
                e.target.playVideo();
                setSound('blocked');
              }
            },
            onError: () => !cancelled && setSound('unavailable'),
          },
        });
      })
      .catch(() => !cancelled && setSound('unavailable'));

    return () => {
      cancelled = true;
      clearTimeout(blockTimer);
      playerRef.current?.destroy();
      playerRef.current = null;
      readyRef.current = false;
      host.replaceChildren();
    };
  }, [syncToAudio, debugTime]);

  // Start (or restart) the current screen: wait briefly for its music, then go regardless.
  const ownAudio = !!screen.ownAudio;
  useEffect(() => {
    originRef.current = null;
    const p = playerRef.current;
    if (p && readyRef.current) {
      if (ownAudio) {
        pausedForScreenRef.current = true;
        p.pauseVideo();
      } else {
        if (music) p.seekTo(music.start, true);
        if (pausedForScreenRef.current || music) p.playVideo();
        pausedForScreenRef.current = false;
      }
    }
    const fallback = setTimeout(
      () => {
        if (originRef.current == null) originRef.current = performance.now();
      },
      music && !ownAudio ? MUSIC_WAIT_MS : 0
    );
    const drift = setInterval(() => {
      if (playerRef.current?.getPlayerState() === YT_STATE.PLAYING) syncToAudio();
    }, 2000);
    return () => {
      clearTimeout(fallback);
      clearInterval(drift);
    };
  }, [index, runId, music, ownAudio, syncToAudio]);

  const toggleSound = useCallback(() => {
    const p = playerRef.current;
    if (sound === 'playing') {
      p?.mute();
      setSound('muted');
    } else {
      blockedRef.current = false;
      p?.unMute();
      if (!pausedForScreenRef.current) p?.playVideo();
      setSound('playing');
    }
  }, [sound]);

  const goTo = useCallback((i: number) => {
    setCurrentId(visible[i].id);
    setRunId((r) => r + 1);
  }, [visible]);
  const next = useCallback(() => {
    if (index < visible.length - 1) goTo(index + 1);
  }, [index, visible.length, goTo]);
  const prev = useCallback(() => {
    goTo(Math.max(0, index - 1));
  }, [index, goTo]);
  // Self-paced screens report their own progress for the bar.
  const progressRef = useRef<number | null>(null);
  const actions = useMemo(
    () => ({
      restart: () => goTo(0),
      close: onClose,
      next,
      reportProgress: (p: number) => {
        progressRef.current = p;
      },
    }),
    [goTo, onClose, next]
  );
  useEffect(() => {
    progressRef.current = null;
  }, [index, runId]);

  // Move on by itself when a screen has played out, like a story.
  useEffect(() => {
    if (debugTime != null || index >= visible.length - 1 || screen.selfPaced) return;
    const duration = durationOf(screen, stats);
    const id = setInterval(() => {
      if (clock.now() >= duration) next();
    }, 200);
    return () => clearInterval(id);
  }, [clock, debugTime, index, visible.length, screen, stats, next]);

  // Lock page scroll and wire up the keyboard while open.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, next, prev]);

  // Taps: left third goes back, the rest goes forward. Swipe down closes.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    touchStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    unlockAudio();
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || (e.target as HTMLElement).closest('button')) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dy > 80 && Math.abs(dy) > Math.abs(dx)) return onClose();
    if (dy < -60 && Math.abs(dy) > Math.abs(dx)) return next();
    if (Math.abs(dx) > 30 || Math.abs(dy) > 30) return;
    if (e.clientX < window.innerWidth / 3) prev();
    else next();
  };

  const Screen = screen.Component;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-[#121212] text-white overflow-hidden select-none touch-none"
      style={{ height: '100dvh' }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      role="dialog"
      aria-modal="true"
      aria-label="Your 2026 wrapped"
    >
      {/* Hidden music player. Kept in the tree (not display:none) so it is allowed to play. */}
      <div
        ref={ytHostRef}
        className="absolute left-0 bottom-0 w-[200px] h-[200px] opacity-0 pointer-events-none -z-10"
        aria-hidden="true"
      />

      <Screen
        key={`${screen.id}-${runId}`}
        clock={clock}
        name={name}
        stats={stats}
        soundOn={sound !== 'muted' && debugTime == null}
        frozen={debugTime != null}
        actions={actions}
      />

      <div className="absolute inset-x-0 top-0 z-20 px-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 10px)' }}>
        <div className="flex gap-1">
          {visible.map((s, i) => (
            <ProgressSegment
              key={`${s.id}-${i === index ? runId : 'x'}`}
              state={i < index ? 'done' : i > index ? 'todo' : 'active'}
              clock={clock}
              duration={durationOf(s, stats)}
              progressRef={s.selfPaced ? progressRef : undefined}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button onClick={onClose} className="p-1.5 rounded-full bg-black/30 hover:bg-black/50 cursor-pointer" aria-label="Close">
            <XMarkIcon className="h-6 w-6" />
          </button>
          <button
            onClick={toggleSound}
            disabled={sound === 'unavailable' || sound === 'loading'}
            className="p-1.5 rounded-full bg-black/30 hover:bg-black/50 cursor-pointer disabled:opacity-40"
            aria-label={sound === 'playing' ? 'Mute' : 'Play sound'}
          >
            {sound === 'playing' ? <SpeakerWaveIcon className="h-6 w-6" /> : <SpeakerXMarkIcon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {sound === 'blocked' && !ownAudio && (
        <button
          onClick={toggleSound}
          className="absolute left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-white text-black text-sm font-bold animate-bounce cursor-pointer"
          style={{ bottom: 'max(calc(env(safe-area-inset-bottom) + 24px), 32px)' }}
        >
          🔊 Tap for sound
        </button>
      )}
    </div>,
    document.body
  );
}

function ProgressSegment({
  state,
  clock,
  duration,
  progressRef,
}: {
  state: 'done' | 'active' | 'todo';
  clock: StoryClock;
  duration: number;
  progressRef?: React.RefObject<number | null>;
}) {
  const fillRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state !== 'active') return;
    let raf = 0;
    const tick = () => {
      const p = progressRef?.current ?? clock.now() / duration;
      if (fillRef.current) fillRef.current.style.width = `${Math.min(1, p) * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, clock, duration, progressRef]);
  return (
    <div className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
      <div ref={fillRef} className="h-full bg-white" style={{ width: state === 'done' ? '100%' : '0%' }} />
    </div>
  );
}
