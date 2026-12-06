'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import CLogo, { C_HOLE_RATIO } from '../CLogo';
import { wrappedDisplay as display } from '../fonts';
import { inQuad, lerp, outBack, outCubic, outElastic, outExpo, prog, wobble, SONG_BEAT, SONG_BEAT0 } from '../anim';
import type { WrappedScreenProps } from '../types';

// ---------------------------------------------------------------------------
// Timeline, in seconds from screen start. The screen starts at 2.4s into
// "Someday" (see INTRO_MUSIC), so T = songTime - 2.4. Beat grid and hits were
// measured from the track: 107.7 BPM, first downbeat at song 2.48s, a stab at
// 5.60s, a near-silent gap at 9.95–10.05s and the full band at 10.10s.
// ---------------------------------------------------------------------------
export const INTRO_MUSIC = { videoId: 'knU9gRUWCno', start: 2.4 };

const BEAT = SONG_BEAT;
const BEAT0 = SONG_BEAT0 - INTRO_MUSIC.start; // 0.08
const beatAt = (n: number) => BEAT0 + n * BEAT;

const HEADING = 'Did you cheat life this year'.split(' ');
const WORD_T = HEADING.map((_, i) => beatAt(i));
const NAME_T = 3.2; // song 5.60: the stab
const QQ_T = 3.47; // next beat
const C_IN = [3.95, 5.17] as const; // c's fly in, land on song 7.57
const SQUEEZE_T = [5.75, 6.31, 6.89, 7.45]; // song 8.15 / 8.71 / 9.29 / 9.85
const SQUEEZE_TO = [0.8, 0.6, 0.4, 0.22];
const GAP_T = 7.55; // the silence before the band
const CRUSHED = 0.07;
const POP_T = 7.7; // song 10.10: full band, diamond
const TAG_T = beatAt(16); // ~9.0
export const INTRO_DURATION = 14.5; // beat-locked hits stay put; the diamond holds longer

const PARTICLES = Array.from({ length: 16 }, (_, i) => ({
  angle: (i / 16) * Math.PI * 2 + (i % 3) * 0.17,
  dist: 0.75 + ((i * 37) % 10) / 20,
  hue: (i * 360) / 16,
  char: i % 2 ? '✦' : '✧',
  size: 14 + ((i * 7) % 4) * 4,
}));

/** Horizontal squeeze factor of the name at time t (1 = untouched). */
function squeezeAt(t: number) {
  let s = 1;
  for (let i = 0; i < SQUEEZE_T.length; i++) {
    if (t < SQUEEZE_T[i]) break;
    s = lerp(s, SQUEEZE_TO[i], outExpo(prog(t, SQUEEZE_T[i], SQUEEZE_T[i] + 0.14)));
  }
  if (t >= GAP_T) s = lerp(s, CRUSHED, outExpo(prog(t, GAP_T, GAP_T + 0.12)));
  return s;
}

/** Decaying kick right after each squeeze step, for shake. */
function squeezeKick(t: number) {
  let k = 0;
  for (const st of [...SQUEEZE_T, GAP_T]) {
    if (t >= st && t < st + 0.25) k = Math.max(k, 1 - (t - st) / 0.25);
  }
  return k;
}

interface Layout {
  stageW: number;
  font: number; // name font size, px
  halfW: number; // half the name's width at `font`, px
  cSize: number; // c diameter before the pop, px
  diamond: number; // diamond emoji size, px
}

export default function IntroScreen({ clock, name }: WrappedScreenProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const glowTopRef = useRef<HTMLDivElement>(null);
  const glowBottomRef = useRef<HTMLDivElement>(null);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const nameRef = useRef<HTMLDivElement>(null);
  const nameTextRef = useRef<HTMLSpanElement>(null);
  const qqRef = useRef<HTMLSpanElement>(null);
  const cLeftRef = useRef<HTMLDivElement>(null);
  const cRightRef = useRef<HTMLDivElement>(null);
  const diamondRef = useRef<HTMLDivElement>(null);
  const particleRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tagRef = useRef<HTMLParagraphElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<Layout | null>(null);

  // Fit the name to the stage and size the c's and diamond from it.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const nameEl = nameRef.current;
    if (!stage || !nameEl) return;
    const measure = () => {
      const stageW = stage.clientWidth;
      nameEl.style.fontSize = '100px';
      const w100 = nameEl.offsetWidth || 1;
      const font = Math.max(18, Math.min(60, (100 * stageW * 0.74) / w100));
      nameEl.style.fontSize = `${font}px`;
      layoutRef.current = {
        stageW,
        font,
        halfW: (w100 * font) / 100 / 2,
        cSize: font * 2,
        diamond: Math.min(128, stageW * 0.32),
      };
      if (diamondRef.current) diamondRef.current.style.fontSize = `${layoutRef.current.diamond}px`;
      for (const c of [cLeftRef.current, cRightRef.current]) {
        if (c) {
          c.style.width = `${font * 2}px`;
          c.style.height = `${font * 2}px`;
        }
      }
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [name]);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      render(clock.now());
      raf = requestAnimationFrame(frame);
    };

    const render = (t: number) => {
      const L = layoutRef.current;
      if (!L) return;
      const popped = t >= POP_T;
      const inGap = t >= GAP_T && !popped;
      const s = squeezeAt(t);
      const crush = 1 - s; // 0 → ~0.93

      // Beat pulse (silent in the gap).
      const phase = (((t - BEAT0) % BEAT) + BEAT) % BEAT;
      const pulse = t > 0 && !inGap ? Math.exp((-phase / BEAT) * 4.5) : 0;

      // --- background glow ---------------------------------------------------
      let glow = t < NAME_T ? 0.35 * prog(t, 0, 1.2) + 0.2 * pulse : 0.45 + crush * 0.35 + 0.2 * pulse;
      if (inGap) glow = 0.12;
      if (popped) glow = 0.75 + 0.25 * pulse;
      const hue = popped ? (t - POP_T) * 45 : crush * 60;
      const glowScale = 1 + pulse * (popped ? 0.14 : 0.07) + crush * 0.15;
      for (const [el, origin] of [
        [glowTopRef.current, 'top'],
        [glowBottomRef.current, 'bottom'],
      ] as const) {
        if (!el) continue;
        el.style.opacity = String(glow);
        el.style.transformOrigin = `50% ${origin === 'top' ? '0%' : '100%'}`;
        el.style.transform = `scale(${glowScale * 1.05}, ${glowScale})`;
        el.style.filter = `blur(14px) hue-rotate(${hue}deg)`;
      }

      // --- heading words ----------------------------------------------------
      HEADING.forEach((_, i) => {
        const el = wordRefs.current[i];
        if (!el) return;
        const p = prog(t, WORD_T[i], WORD_T[i] + 0.24);
        const beatBump = popped ? pulse * 0.04 : 0;
        el.style.opacity = String(outCubic(p));
        el.style.transform = `translateY(${(1 - outBack(p)) * 26}px) scale(${1.3 - 0.3 * outBack(p) + beatBump})`;
      });

      // --- scene punch-in ---------------------------------------------------
      const punch = popped ? 0.09 * (1 - outCubic(prog(t, POP_T, POP_T + 0.45))) : 0;
      const nameLand = prog(t, NAME_T + 0.14, NAME_T + 0.4);
      const landShake = t >= NAME_T + 0.14 && t < NAME_T + 0.4 ? (1 - nameLand) * 7 : 0;
      if (sceneRef.current) {
        sceneRef.current.style.transform = `translate(${wobble(t, 91, 37) * landShake}px, ${wobble(t, 53, 71) * landShake}px) scale(${1 + crush * 0.06 + punch})`;
      }
      if (shadeRef.current) shadeRef.current.style.opacity = inGap ? '0.45' : String(crush * 0.25 * (popped ? 0 : 1));
      if (flashRef.current) {
        flashRef.current.style.opacity = popped ? String(0.92 * (1 - prog(t, POP_T, POP_T + 0.4))) : '0';
      }

      // --- name -------------------------------------------------------------
      const kick = squeezeKick(t);
      const shakeAmp = crush * 5 + kick * 7;
      const shakeX = wobble(t, 97, 41) * shakeAmp;
      const shakeY = wobble(t, 61, 83) * shakeAmp * 0.6;
      if (nameRef.current) {
        const pIn = prog(t, NAME_T, NAME_T + 0.15);
        const slam = 2.3 - 1.3 * inQuad(pIn);
        const bounce = 1 + 0.09 * Math.sin(nameLand * Math.PI * 2) * (1 - nameLand);
        const k = (t < NAME_T + 0.15 ? slam : bounce);
        const sx = k * s;
        const sy = k * (1 + crush * 0.5);
        nameRef.current.style.opacity = t < NAME_T || popped ? '0' : String(Math.min(1, pIn * 3));
        nameRef.current.style.transform = `translate(-50%, -50%) translate(${shakeX}px, ${shakeY}px) scale(${sx}, ${sy})`;
        const heat = crush;
        nameRef.current.style.color = `rgb(255, ${Math.round(255 - heat * 120)}, ${Math.round(255 - heat * 40)})`;
        nameRef.current.style.textShadow = `0 0 ${4 + heat * 26}px rgba(255, 70, 200, ${0.25 + heat * 0.7}), 0 0 ${heat * 50}px rgba(120, 90, 255, ${heat * 0.8})`;
      }
      if (qqRef.current) {
        const p = prog(t, QQ_T, QQ_T + 0.28);
        qqRef.current.style.opacity = p > 0 ? '1' : '0';
        qqRef.current.style.transform = `scale(${outBack(p, 2.6)}) rotate(${(1 - p) * -35}deg)`;
      }

      // --- the two c's ------------------------------------------------------
      const r = L.cSize * C_HOLE_RATIO; // hole radius
      const contact = (sq: number) => L.halfW * sq + r * 0.3;
      const offscreen = L.stageW / 2 + L.cSize;
      const pIn = prog(t, C_IN[0], C_IN[1]);
      let d: number;
      let spin: number;
      let scale = 1;
      if (!popped) {
        d = lerp(offscreen, contact(s), outBack(pIn, 1.4));
        spin = (1 - outCubic(pIn)) * 540;
        d += t > C_IN[1] ? wobble(t, 77, 29) * kick * 3 : 0;
      } else {
        const pp = prog(t, POP_T, POP_T + 0.9);
        const endSize = L.diamond * 0.9;
        scale = lerp(1, endSize / L.cSize, outElastic(pp));
        // Mouths of the c's just touching the diamond's sides, like brackets.
        const endD = L.diamond * 0.5 + (endSize / 2) * 0.6;
        d = lerp(contact(CRUSHED), endD, outElastic(pp)) + pulse * 7;
        spin = Math.sin((t - POP_T) * Math.PI * 2 / (BEAT * 4)) * 6;
      }
      const cHue = popped ? ((t - POP_T) * 120) % 360 : 265;
      const cGlow = popped ? `drop-shadow(0 0 12px hsl(${cHue} 100% 62%))` : `drop-shadow(0 0 ${6 + crush * 14}px rgba(167, 139, 250, 0.9))`;
      const cVisible = t >= C_IN[0] ? '1' : '0';
      if (cLeftRef.current) {
        cLeftRef.current.style.opacity = cVisible;
        cLeftRef.current.style.transform = `translate(-50%, -50%) translateX(${-d}px) rotate(${-spin}deg) scale(${scale})`;
        cLeftRef.current.style.filter = cGlow;
      }
      if (cRightRef.current) {
        cRightRef.current.style.opacity = cVisible;
        cRightRef.current.style.transform = `translate(-50%, -50%) translateX(${d}px) rotate(${spin}deg) scale(${scale})`;
        cRightRef.current.style.filter = cGlow;
      }

      // --- diamond + sparkles ----------------------------------------------
      if (diamondRef.current) {
        const p = prog(t, POP_T, POP_T + 0.75);
        const sc = popped ? outElastic(p) * (1 + pulse * 0.07) : 0;
        const tilt = popped ? (1 - p) * -30 + Math.sin((t - POP_T) * 2.2) * 5 : 0;
        diamondRef.current.style.opacity = popped ? '1' : '0';
        diamondRef.current.style.transform = `translate(-50%, -50%) scale(${sc}) rotate(${tilt}deg)`;
      }
      PARTICLES.forEach((pt, i) => {
        const el = particleRefs.current[i];
        if (!el) return;
        const p = prog(t, POP_T, POP_T + 1.1);
        if (!popped || p >= 1) {
          el.style.opacity = '0';
          return;
        }
        const dist = pt.dist * L.diamond * 1.5 * outCubic(p);
        el.style.opacity = String(1 - p);
        el.style.transform = `translate(-50%, -50%) translate(${Math.cos(pt.angle) * dist}px, ${Math.sin(pt.angle) * dist}px) rotate(${p * 200}deg) scale(${1.3 - 0.7 * p})`;
      });

      // --- tagline ----------------------------------------------------------
      if (tagRef.current) {
        const p = prog(t, TAG_T, TAG_T + 0.5);
        tagRef.current.style.opacity = String(outCubic(p));
        tagRef.current.style.transform = `translateY(${(1 - outCubic(p)) * 18}px)`;
        tagRef.current.style.backgroundPosition = `${(t * 40) % 200}% 50%`;
      }
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [clock]);

  const glowRings = (y: string) =>
    `radial-gradient(ellipse 58% 62% at 50% ${y}, #fff 0 5%, #bef264 9%, #4ade80 13%, #22d3ee 19%, #6366f1 27%, #a855f7 34%, rgba(168,85,247,0.35) 42%, transparent 52%, #6366f1 56%, #4ade80 59%, #6366f1 62%, transparent 70%)`;

  return (
    <div className={`absolute inset-0 overflow-hidden bg-[#121212] ${display.className}`}>
      <div
        ref={glowTopRef}
        className="absolute left-[-10%] right-[-10%] top-0 h-[38%] pointer-events-none opacity-0"
        style={{ backgroundImage: glowRings('0%') }}
      />
      <div
        ref={glowBottomRef}
        className="absolute left-[-10%] right-[-10%] bottom-0 h-[38%] pointer-events-none opacity-0"
        style={{ backgroundImage: glowRings('100%') }}
      />

      <div ref={sceneRef} className="absolute inset-0 flex flex-col items-center justify-center px-6">
        <h2 className="text-center text-[26px] leading-[1.15] font-bold text-[#c4b5fd] max-w-[340px]">
          {HEADING.map((w, i) => (
            <span
              key={i}
              ref={(el) => {
                wordRefs.current[i] = el;
              }}
              className="inline-block opacity-0 mx-[0.14em]"
            >
              {w}
            </span>
          ))}
        </h2>

        <div ref={stageRef} className="relative w-full max-w-[420px] h-[180px] mt-4">
          <div
            ref={nameRef}
            className="absolute left-1/2 top-1/2 whitespace-nowrap font-black leading-none opacity-0 will-change-transform"
          >
            <span ref={nameTextRef}>{name}</span>
            <span ref={qqRef} className="inline-block opacity-0">?</span>
          </div>
          <CLogo
            ref={cLeftRef}
            className="absolute left-1/2 top-1/2 text-white opacity-0 will-change-transform"
          />
          <CLogo
            ref={cRightRef}
            mirrored
            className="absolute left-1/2 top-1/2 text-white opacity-0 will-change-transform"
          />
          <div
            ref={diamondRef}
            className="absolute left-1/2 top-1/2 leading-none opacity-0 will-change-transform"
            style={{ fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }}
          >
            💎
          </div>
          {PARTICLES.map((pt, i) => (
            <span
              key={i}
              ref={(el) => {
                particleRefs.current[i] = el;
              }}
              className="absolute left-1/2 top-1/2 opacity-0 font-sans"
              style={{ color: `hsl(${pt.hue} 100% 65%)`, fontSize: pt.size }}
            >
              {pt.char}
            </span>
          ))}
        </div>

        <p
          ref={tagRef}
          className="mt-2 text-center text-[17px] font-bold opacity-0 bg-clip-text text-transparent"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ff6b6b, #ffd93d, #6bff95, #4dd8ff, #b18cff, #ff6bd5, #ff6b6b)',
            backgroundSize: '200% 100%',
          }}
        >
          Peer pressure makes diamonds.
        </p>
      </div>

      <div ref={shadeRef} className="absolute inset-0 bg-black opacity-0 pointer-events-none" />
      <div ref={flashRef} className="absolute inset-0 bg-white opacity-0 pointer-events-none" />
    </div>
  );
}
