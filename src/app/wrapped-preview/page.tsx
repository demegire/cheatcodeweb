'use client';

// Dev-only playground for the 2026 wrapped story; 404s in production.
//   /wrapped-preview                          bottom bar with the 2026 button (no data)
//   /wrapped-preview?open=1&name=alice        open the story as member "alice" (or &me=alice)
//   ...&screen=habits                         start at a screen (ids in WrappedStory SCREENS)
//   ...&t=7.9                                 freeze the story clock at 7.9s
// Data comes from /api/wrapped-demo, which reads a local export (WRAPPED_DEMO_DIR).
import { Suspense, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { notFound, useSearchParams } from 'next/navigation';
import WrappedStory from '@/src/components/wrapped/WrappedStory.lazy';
import { hydrateDemo, type WrappedData } from '@/src/components/wrapped/data';

// BottomBar reads window.navigator during render, so keep it off the server.
const BottomBar = dynamic(() => import('@/src/components/layout/BottomBar'), { ssr: false });

function Preview() {
  const params = useSearchParams();
  const [open, setOpen] = useState(params.get('open') === '1');
  const [data, setData] = useState<WrappedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = params.get('t');
  const me = params.get('me') ?? params.get('name') ?? 'demegire';
  const today = params.get('today');

  useEffect(() => {
    if (!open) return;
    const qs = new URLSearchParams({ me, ...(today ? { today } : {}) });
    fetch(`/api/wrapped-demo?${qs}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`demo data: ${r.status}`))))
      .then((json) => setData(hydrateDemo(json)))
      .catch((e: Error) => setError(e.message));
  }, [open, me, today]);

  return (
    <div className="min-h-screen bg-white text-black p-6">
      <p className="text-sm">Wrapped preview. Use a phone-sized viewport.</p>
      {error && <p className="text-sm text-red-600">{error} (set WRAPPED_DEMO_DIR)</p>}
      <BottomBar groupId="preview" isStatView={false} onStatView={() => {}} />
      {open && data && (
        <WrappedStory
          onClose={() => setOpen(false)}
          name={params.get('name') ?? undefined}
          data={data}
          initialScreen={params.get('screen') ?? undefined}
          debugTime={t != null ? Number(t) : undefined}
        />
      )}
    </div>
  );
}

export default function WrappedPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
