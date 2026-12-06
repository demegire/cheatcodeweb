import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

// Dev-only: serves $WRAPPED_DEMO_DIR/vocals/<uid>.mp3 (scripts/wrapped/render-rap.py) to /wrapped-preview.
export async function GET(req: NextRequest) {
  const dir = process.env.WRAPPED_DEMO_DIR;
  const uid = req.nextUrl.searchParams.get('uid') ?? '';
  if (process.env.NODE_ENV === 'production' || !dir || !/^[A-Za-z0-9]+$/.test(uid)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  try {
    const mp3 = await fs.readFile(path.join(dir, 'vocals', `${uid}.mp3`));
    return new NextResponse(new Uint8Array(mp3), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
