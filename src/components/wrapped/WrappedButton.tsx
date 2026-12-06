'use client';

import { useEffect, useState } from 'react';
import { auth } from '../../lib/firebase';
import WrappedStory, { preloadWrappedStory } from './WrappedStory.lazy';
import { loadYouTubeApi } from './youtubeAudio';
import { unlockAudio } from './audio';

const cacheKey = (groupId: string) => `cc-wrapped-2026:${groupId}`;

/** Whether this group has wrapped extras (only groups we made them for get the story). */
function useWrappedAvailable(groupId: string) {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    const cached = sessionStorage.getItem(cacheKey(groupId));
    if (cached) {
      queueMicrotask(() => !cancelled && setAvailable(cached === '1'));
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch(`/api/wrapped?groupId=${encodeURIComponent(groupId)}&check=1`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const { available: yes } = (await res.json()) as { available: boolean };
        sessionStorage.setItem(cacheKey(groupId), yes ? '1' : '0');
        if (!cancelled) setAvailable(yes);
      } catch {
        // No button on errors; it'll check again next load.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId]);
  return available;
}

/** The deliberately out-of-place rainbow "2026" pill that opens the year-in-review story. */
export default function WrappedButton({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);
  const available = useWrappedAvailable(groupId);

  const warmUp = () => {
    preloadWrappedStory();
    loadYouTubeApi().catch(() => {});
  };

  if (!available) return null;

  return (
    <>
      <button
        onPointerDown={warmUp}
        onClick={() => {
          unlockAudio();
          setOpen(true);
        }}
        className="cc-wrapped-btn px-3 py-2 rounded-full text-white text-sm leading-5 font-black flex items-center cursor-pointer"
        aria-label="Open your 2026 wrapped"
      >
        2026
      </button>
      {open && <WrappedStory groupId={groupId} onClose={() => setOpen(false)} />}
    </>
  );
}
