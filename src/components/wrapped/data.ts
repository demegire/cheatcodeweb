import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import {
  taskDate,
  WRAPPED_YEAR,
  type TaskStatus,
  type WComment,
  type WMember,
  type WrappedData,
  type WrappedExtras,
  type WTask,
} from './stats';

export type { WrappedData };

const yearRange = (col: ReturnType<typeof collection>) =>
  query(col, where('weekId', '>=', `${WRAPPED_YEAR}-W`), where('weekId', '<', `${WRAPPED_YEAR}-X`));

const toDate = (v: unknown): Date | null => {
  if (!v) return null;
  if (typeof (v as { toDate?: () => Date }).toDate === 'function') return (v as { toDate: () => Date }).toDate();
  const d = new Date(v as string);
  return Number.isNaN(d.getTime()) ? null : d;
};

type Raw = Record<string, unknown>;

export function toTask(id: string, d: Raw, owner: string, isGlobal: boolean): WTask | null {
  const weekId = typeof d.weekId === 'string' ? d.weekId : null;
  if (!weekId) return null;
  const day = typeof d.day === 'number' ? d.day : 0;
  return {
    id,
    text: typeof d.text === 'string' ? d.text : '',
    status: (d.status as TaskStatus) ?? 'not-done',
    weekId,
    day,
    date: taskDate(weekId, day),
    createdAt: toDate(d.createdAt),
    isGlobal,
    owner,
    suggestedBy: (d.suggestedBy as string) ?? null,
  };
}

export function toComment(id: string, d: Raw): WComment {
  const attachments = Array.isArray(d.attachments) ? (d.attachments as Raw[]) : [];
  return {
    id,
    text: typeof d.text === 'string' ? d.text : '',
    userId: (d.userId as string) ?? '',
    taskId: (d.taskId as string) ?? null,
    mentions: Array.isArray(d.mentions) ? (d.mentions as string[]) : [],
    attachments: attachments
      .filter((a) => typeof a.url === 'string')
      .map((a) => ({ url: a.url as string, fileName: a.fileName as string | undefined })),
    createdAt: toDate(d.createdAt) ?? new Date(0),
    weekId: (d.weekId as string) ?? '',
  };
}

/** Extras (genres, statuses, raps) the server keeps for this group, if any. */
async function loadExtras(groupId: string): Promise<WrappedExtras | null> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) return null;
  const res = await fetch(`/api/wrapped?groupId=${encodeURIComponent(groupId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { extras: WrappedExtras | null };
  return body.extras;
}

/**
 * Everything the story needs for one group: active members, each member's personal
 * tasks plus their tasks in this group (what the grid and stats view show), the
 * group's comments, and the offline extras. Members whose tasks can't be read are
 * left out.
 */
export async function loadWrappedData(groupId: string, meUid: string): Promise<WrappedData> {
  const groupSnap = await getDoc(doc(db, 'groups', groupId));
  const group = groupSnap.data() ?? {};
  const memberUids = Object.entries((group.memberUids ?? {}) as Record<string, boolean>)
    .filter(([, active]) => active)
    .map(([uid]) => uid);
  if (!memberUids.includes(meUid)) memberUids.push(meUid);
  const groupColors = (group.memberColors ?? {}) as Record<string, string>;

  const [groupTasks, comments, extras, perMember] = await Promise.all([
    getDocs(yearRange(collection(db, 'groups', groupId, 'tasks')))
      .then((s) => s.docs.map((d) => toTask(d.id, d.data(), (d.data().createdBy as string) ?? '', false)))
      .catch(() => []),
    getDocs(yearRange(collection(db, 'groups', groupId, 'comments')))
      .then((s) => s.docs.map((d) => toComment(d.id, d.data())))
      .catch(() => [] as WComment[]),
    loadExtras(groupId).catch(() => null),
    Promise.all(
      memberUids.map(async (uid) => {
        try {
          const [userSnap, tasksSnap] = await Promise.all([
            getDoc(doc(db, 'users', uid)),
            getDocs(yearRange(collection(db, 'users', uid, 'tasks'))),
          ]);
          const u = userSnap.data() ?? {};
          const member: WMember = {
            uid,
            name: typeof u.displayName === 'string' && u.displayName ? u.displayName : 'someone',
            color: groupColors[uid] ?? (u.color as string) ?? null,
          };
          // A global task belongs to the user whose collection it lives in.
          const tasks = tasksSnap.docs.map((d) => toTask(d.id, d.data(), uid, true));
          return { member, tasks };
        } catch {
          return null;
        }
      })
    ),
  ]);

  const loaded = perMember.filter((m): m is NonNullable<typeof m> => m !== null);
  const members = loaded.map((m) => m.member);
  const uids = new Set(members.map((m) => m.uid));
  const tasks = [...loaded.flatMap((m) => m.tasks), ...groupTasks].filter(
    (t): t is WTask => t !== null && uids.has(t.owner)
  );
  const vocalUrl = extras?.people[meUid]?.rap?.timing
    ? `/api/wrapped/vocal?groupId=${encodeURIComponent(groupId)}&uid=${encodeURIComponent(meUid)}`
    : null;
  return { meUid, today: new Date(), members, tasks, comments, extras, vocalUrl };
}

/** Rebuild WrappedData from the dev-only demo endpoint's JSON. */
export function hydrateDemo(json: {
  meUid: string;
  today: string;
  members: WMember[];
  tasks: (Raw & { id: string; owner: string; isGlobal: boolean })[];
  comments: (Raw & { id: string })[];
  extras: WrappedExtras | null;
  vocalUrl?: string | null;
}): WrappedData {
  return {
    meUid: json.meUid,
    today: new Date(json.today),
    members: json.members,
    tasks: json.tasks.map((t) => toTask(t.id, t, t.owner, t.isGlobal)).filter((t): t is WTask => t !== null),
    comments: json.comments.map((c) => toComment(c.id, c)),
    extras: json.extras,
    vocalUrl: json.vocalUrl ?? null,
  };
}
