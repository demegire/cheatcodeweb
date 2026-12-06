import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

// Dev-only: serves a local group export (scripts/wrapped/export-group.mjs output) to
// /wrapped-preview so the story can be designed without signing in. Point
// WRAPPED_DEMO_DIR at the export folder; extras.json there is optional.
export async function GET(req: NextRequest) {
  const dir = process.env.WRAPPED_DEMO_DIR;
  if (process.env.NODE_ENV === 'production' || !dir) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const read = async (f: string) => JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
  const [members, tasks, comments] = await Promise.all([
    read('members.json'),
    read('tasks.json'),
    read('comments.json'),
  ]);
  const extras = await read('extras.json').catch(() => null);
  const who = (req.nextUrl.searchParams.get('me') ?? '').toLowerCase();
  const active = members.filter((m: { active: boolean }) => m.active);
  const me =
    active.find((m: { displayName: string }) => m.displayName.toLowerCase() === who) ??
    active.find((m: { displayName: string }) => m.displayName === 'demegire') ??
    active[0];
  return NextResponse.json({
    meUid: me.uid,
    today: req.nextUrl.searchParams.get('today') ?? new Date().toISOString(),
    members: active.map((m: { uid: string; displayName: string; color: string | null }) => ({
      uid: m.uid,
      name: m.displayName,
      color: m.color,
    })),
    tasks: tasks.map((t: Record<string, unknown>) => ({ ...t, owner: t.createdBy })),
    comments,
    extras,
    vocalUrl: `/api/wrapped-demo/vocal?uid=${encodeURIComponent(me.uid)}`,
  });
}
