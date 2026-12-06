'use client';

import { useState } from 'react';
import WrappedStory, { preloadWrappedStory } from './WrappedStory.lazy';
import { loadYouTubeApi } from './youtubeAudio';
import { unlockAudio } from './audio';

/** The deliberately out-of-place rainbow "2026" pill that opens the year-in-review story. */
export default function WrappedButton({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);

  const warmUp = () => {
    preloadWrappedStory();
    loadYouTubeApi().catch(() => {});
  };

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
