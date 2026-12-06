'use client';

import { Backdrop, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outCubic, prog } from '../anim';
import type { WrappedStats } from '../stats';
import type { WrappedScreenProps } from '../types';

export const RELATIONSHIP_DURATION = (s: WrappedStats | null) =>
  s?.relationship.status === 'complicated' ? FACT_AT + Math.max(1, s.relationship.facts.length) * FACT_BEAT + 1 : 11;
/** Each extra Twinstinct fact adds a beat. */
export const FACT_BEAT = 3.8;

// "It's complicated": a warning sign flies out of the screen, then the alert banner.
const WARN_AT = 3.0;
const BANNER_AT = 3.55;
const FACT_AT = 4.5;

const HEARTS = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 37) % 100,
  delay: (i * 0.53) % 3,
  size: 18 + ((i * 11) % 18),
  drift: ((i % 5) - 2) * 10,
}));

export default function RelationshipScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="arcs" t={t} pulse={pulse} colors={['#ec4899', '#f472b6', '#fde68a']} />;
  const rel = stats?.relationship;
  if (!rel?.status) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const dating = rel.status === 'dating';
  const complicated = rel.status === 'complicated';
  const options = [
    { key: 'single', label: 'Single' },
    { key: 'dating', label: 'In a relationship' },
    { key: 'complicated', label: "It's complicated" },
  ];
  const checkAt = 2.0;
  // After the tick, the partner's name types itself onto the relationship line.
  const withName = (dating || complicated) && rel.partnerName ? ` with ${rel.partnerName}` : '';
  const typedName = withName.slice(0, Math.round(withName.length * prog(t, checkAt + 0.3, checkAt + 1.0)));

  let jab: string;
  let jab2: string | null = null;
  if (dating) {
    jab =
      rel.commentsFromPartner > 0
        ? `${rel.partnerName} left ${rel.commentsFromPartner} comments on your tasks this year.`
        : `${rel.partnerName} never commented on a single task of yours.`;
    jab2 = rel.commentsFromPartner > 0 ? "That's love. Or surveillance." : 'Love is quiet, apparently.';
  } else if (complicated) {
    jab = '';
  } else if (rel.topMention) {
    jab = `Single. But you @mentioned ${rel.topMention.name} ${rel.topMention.count} times this year.`;
    jab2 = '👀';
  } else {
    jab = "Single, and you didn't @mention a single soul all year.";
    jab2 = 'Mysterious.';
  }

  return (
    <ScreenShell backdrop={backdrop}>
      {dating &&
        HEARTS.map((h, i) => {
          const p = ((t - checkAt - h.delay) / 4) % 1;
          if (t < checkAt + h.delay) return null;
          return (
            <span
              key={i}
              className="absolute pointer-events-none"
              style={{
                left: `${h.x}%`,
                bottom: `${p * 110 - 10}%`,
                fontSize: h.size,
                opacity: Math.sin(p * Math.PI) * 0.8,
                transform: `translateX(${Math.sin(t * 2 + i) * h.drift}px)`,
              }}
            >
              💗
            </span>
          );
        })}

      <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#f9a8d4] text-center">
        Relationship status
      </p>
      <div style={rise(t, 0.8, { dist: 40 })} className="mt-7 w-full max-w-[330px] rounded-2xl bg-white/[0.07] border border-white/15 p-4 backdrop-blur-sm">
        {options.map((o, i) => {
          const isChosen = o.key === rel.status;
          const tick = isChosen ? outCubic(prog(t, checkAt, checkAt + 0.25)) : 0;
          return (
            <div key={o.key} className="flex items-center gap-3 py-2.5" style={rise(t, 1.0 + i * 0.15)}>
              <span
                className="h-6 w-6 shrink-0 rounded-md border-2 flex items-center justify-center text-[15px] font-black"
                style={{
                  borderColor: isChosen && tick > 0 ? '#f472b6' : 'rgba(255,255,255,0.4)',
                  backgroundColor: tick > 0 ? `rgba(244,114,182,${tick})` : 'transparent',
                  transform: `scale(${1 + (isChosen ? Math.sin(tick * Math.PI) * 0.4 : 0)})`,
                }}
              >
                {tick > 0.5 ? '✓' : ''}
              </span>
              <span className={`text-[15px] font-bold ${isChosen && t >= checkAt ? 'text-white' : 'text-white/55'}`}>
                {o.label}
                {isChosen && (o.key === 'dating' || o.key === 'complicated') ? typedName : ''}
              </span>
            </div>
          );
        })}
      </div>
      {complicated ? (
        <Twinstinct t={t} facts={rel.facts.length ? rel.facts : [`You and ${rel.partnerName ?? 'someone'} are basically one person.`]} />
      ) : (
        <p style={rise(t, 3.6)} className="mt-8 text-[17px] leading-snug font-bold text-center max-w-[310px]">
          {jab}
        </p>
      )}
      {jab2 && (
        <p style={pop(t, 4.6, 0.4)} className="mt-3 text-[20px] font-black text-[#f9a8d4] text-center">
          {jab2}
        </p>
      )}
      {rel.mentionedBy && !complicated && (
        <p style={rise(t, 6.0)} className="mt-8 text-[12px] font-bold text-white/55 text-center max-w-[290px]">
          Meanwhile {rel.mentionedBy.name} @mentioned you {rel.mentionedBy.count} times.
        </p>
      )}
    </ScreenShell>
  );
}

/**
 * The warning sign flies at the viewer, the screen flashes amber, and the alert banner
 * lands shaking. Each further fact re-fires the alert with a counter.
 */
function Twinstinct({ t, facts }: { t: number; facts: string[] }) {
  const beat = Math.min(facts.length - 1, Math.max(0, Math.floor((t - FACT_AT) / FACT_BEAT)));
  const beatAt = (i: number) => (i === 0 ? BANNER_AT : FACT_AT + i * FACT_BEAT);
  const since = t - beatAt(beat);
  const fly = prog(t, WARN_AT, WARN_AT + 0.75);
  const flySize = Math.pow(fly, 2.2) * 14; // grows past the screen edges
  const shake = since > 0 ? Math.sin(t * 46) * (beat === 0 ? 7 : 5) * Math.exp(-since * 3) : 0;
  const flashAt = beat === 0 ? WARN_AT + 0.4 : beatAt(beat);
  const flash = t > flashAt ? Math.exp(-(t - flashAt) * 5) * (beat === 0 ? 0.55 : 0.3) : 0;
  const factAt = beat === 0 ? FACT_AT : beatAt(beat) + 0.15;
  return (
    <>
      {fly > 0 && fly < 1 && (
        <span
          className="fixed left-1/2 top-1/2 z-10 pointer-events-none text-[80px] leading-none"
          style={{
            transform: `translate(-50%, -50%) scale(${0.3 + flySize}) rotate(${fly * 25}deg)`,
            opacity: fly < 0.75 ? 1 : 1 - (fly - 0.75) / 0.25,
            filter: `blur(${Math.max(0, fly - 0.6) * 10}px)`,
          }}
        >
          ⚠️
        </span>
      )}
      {flash > 0.01 && <div className="fixed inset-0 z-10 pointer-events-none bg-[#fbbf24]" style={{ opacity: flash }} />}
      <div style={{ ...pop(t, BANNER_AT, 0.35, 2.2), translate: `${shake}px 0` }} className="mt-7 rounded-xl p-[5px]">
        <div
          className="rounded-lg p-[4px]"
          style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #facc15 0 10px, #111 10px 20px)' }}
        >
          <div className="flex items-center gap-2 rounded-md bg-[#facc15] px-4 py-2 text-black text-[22px] font-black tracking-tight whitespace-nowrap">
            <span>⚠️ Twinstinct Alert</span>
            {facts.length > 1 && (
              <span className="rounded bg-black px-1.5 py-0.5 text-[12px] text-[#facc15]">
                {beat + 1}/{facts.length}
              </span>
            )}
          </div>
        </div>
      </div>
      <p key={beat} style={rise(t, factAt)} className="mt-6 min-h-[100px] text-[18px] leading-snug font-bold text-center max-w-[310px]">
        {facts[beat]}
      </p>
    </>
  );
}
