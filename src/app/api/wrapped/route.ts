import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '../../../lib/firebaseAdmin';

export const runtime = 'nodejs';

// Offline-computed extras for the 2026 wrapped story (task genres, relationship
// statuses, raps), stored in `wrapped2026/{groupId}`. Firestore rules don't expose
// that collection, so it is only served here, to signed-in members of the group.
// `?check=1` only says whether the group has any (the bottom bar shows the button then).
const EXTRAS_COLLECTION = 'wrapped2026';

const jsonError = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function GET(req: NextRequest) {
  try {
    const header = req.headers.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return jsonError('Missing auth token', 401);
    const { uid } = await adminAuth.verifyIdToken(token);

    const groupId = req.nextUrl.searchParams.get('groupId');
    if (!groupId) return jsonError('Missing groupId', 400);

    const groupSnap = await adminDb.collection('groups').doc(groupId).get();
    if (groupSnap.data()?.memberUids?.[uid] !== true) return jsonError('Not a member of this group', 403);

    if (req.nextUrl.searchParams.get('check')) {
      // Existence only: a field mask so the extras themselves aren't read.
      const [found] = await adminDb.getAll(adminDb.collection(EXTRAS_COLLECTION).doc(groupId), { fieldMask: ['updatedAt'] });
      return NextResponse.json({ available: found.exists }, { headers: { 'Cache-Control': 'private, max-age=300' } });
    }

    const extrasSnap = await adminDb.collection(EXTRAS_COLLECTION).doc(groupId).get();
    return NextResponse.json(
      { extras: extrasSnap.exists ? extrasSnap.data() : null },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    );
  } catch (error) {
    console.error('Error loading wrapped extras:', error);
    return jsonError('Could not load wrapped extras', 500);
  }
}
