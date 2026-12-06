import { forwardRef } from 'react';

// One "c" of the cheat-code.cc logo, traced from public/android-chrome-512x512.png:
// a ring (outer r=96, inner r=52 in a 200 box) with a radial cut of ±43° on the right.
export const C_PATH =
  'M170.21 34.53 A96 96 0 1 0 170.21 165.47 L138.03 135.46 A52 52 0 1 1 138.03 64.54 Z';

/** Inner hole radius as a fraction of the outer diameter. */
export const C_HOLE_RATIO = 52 / 200;

interface CLogoProps {
  /** Mirror horizontally so the opening faces left. */
  mirrored?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const CLogo = forwardRef<HTMLDivElement, CLogoProps>(function CLogo(
  { mirrored = false, className, style },
  ref
) {
  return (
    <div ref={ref} className={className} style={style} aria-hidden="true">
      <svg
        viewBox="0 0 200 200"
        width="100%"
        height="100%"
        style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
      >
        <path d={C_PATH} fill="currentColor" />
      </svg>
    </div>
  );
});

export default CLogo;
