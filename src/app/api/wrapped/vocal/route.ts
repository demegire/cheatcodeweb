import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '../../../../lib/firebaseAdmin';

export const runtime = 'nodejs';

// A member's pre-recorded rap vocal for the 2026 wrapped story, stored as mp3 bytes in
// `wrapped2026/{groupId}/vocals/{uid}` (scripts/wrapped/upload-extras.mjs --vocals).
// Like the lyrics in /api/wrapped, only signed-in members of the group get it.
const jsonError = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function GET(req: NextRequest) {
  try {
    const header = req.headers.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return jsonError('Missing auth token', 401);
    const { uid: requester } = await adminAuth.verifyIdToken(token);

    const groupId = req.nextUrl.searchParams.get('groupId');
    const uid = req.nextUrl.searchParams.get('uid');
    if (!groupId || !uid) return jsonError('Missing groupId or uid', 400);

    const groupSnap = await adminDb.collection('groups').doc(groupId).get();
    if (groupSnap.data()?.memberUids?.[requester] !== true) return jsonError('Not a member of this group', 403);

    const snap = await adminDb.collection('wrapped2026').doc(groupId).collection('vocals').doc(uid).get();
    const mp3 = snap.get('mp3') as Buffer | Uint8Array | undefined;
    if (!mp3) return jsonError('No vocal', 404);
    return new NextResponse(new Uint8Array(mp3), {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' },
    });
  } catch (error) {
    console.error('Error loading wrapped vocal:', error);
    return jsonError('Could not load the vocal', 500);
  }
}
