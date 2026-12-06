// Dotted world land mask, 100 × 44 cells, equirectangular, latitude 78°N to 56°S.
// Generated offline from the global-land-mask package; one bit per cell, row-major, as hex.
export const MAP_COLS = 100;
export const MAP_ROWS = 44;
const LAT_TOP = 78;
const LAT_BOTTOM = -56;
const MASK =
  '0000fffbfff80200381fc0e000001fff83ff80000e7fffc6008fffffff1ff003e07ffffffffefffffff9f8407fffffffffff7fffffff1e1c0ffffffffffff1fffff1f0e001fffffffffffe071fff8f8000dfffffffffcf00407ffffc001cfffffffff8680003ffffe001ffffffffffc400003ffff6000ffffffffffc000001fffff0007fffffffffc000001ffff0001ffc7ffffff6000001fffc0001fbfffffffcc000000fff80001fefffffffd8000000fff80001fc1ffffff780000007ff00001fffffffff200000003e100003fffffffff400000001e180007fffffffff000000000e780007ffffe7ffd000002000fc60007ffffc3cf90000000003e00007ffff838f90000000000660007fffe8397980000000003f8003ffff8185180000000000ff003ffff008e280000000000ff0000fff000f600000000001ff8001ffe0006e60000000001fff000ffc0003ffc000000001fff8007f8000388fc00000000fff8007f80000fcf200000000fff0007fc0000034000000000fff0007ff00000f60000000003fe0007fb00001fe0100000003fe0007f300003ff1800080003fc0003f300007ff8000000003f80003e000007ff8000000003f80003e000003ff8000000003f00001c000003df8000000007e0000000000000f0200000007c00000000000007030000000700000000000000306000000070000000000000000c000000070000000004000000000000006400000000000000080000000701000000000000000';

/** Land cells as [col, row]. */
export const LAND: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let i = 0; i < MAP_COLS * MAP_ROWS; i++) {
    const nibble = parseInt(MASK[i >> 2], 16);
    if ((nibble >> (3 - (i & 3))) & 1) out.push([i % MAP_COLS, Math.floor(i / MAP_COLS)]);
  }
  return out;
})();

/** Latitude/longitude -> map cell coordinates (fractional). */
export const project = (lat: number, lon: number): [number, number] => [
  ((lon + 180) / 360) * MAP_COLS - 0.5,
  ((LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM)) * MAP_ROWS - 0.5,
];

export interface Country {
  name: string;
  flag: string;
  /** Annual consumer price inflation, %. */
  rate: number;
  period: string;
  lat: number;
  lon: number;
  /** The group lives here: matched first when close enough. */
  home?: boolean;
}

// Latest annual CPI as of early December 2026. Türkiye: TÜİK; Germany: Destatis
// (preliminary); UK: ONS. The rest from Trading Economics / Trendonify country lists.
export const COUNTRIES: Country[] = [
  { name: 'Germany', flag: '🇩🇪', rate: 2.6, period: 'Nov 2026', lat: 51.2, lon: 10.4, home: true },
  { name: 'the UK', flag: '🇬🇧', rate: 3.6, period: 'Oct 2026', lat: 54, lon: -2, home: true },
  { name: 'Türkiye', flag: '🇹🇷', rate: 30.08, period: 'Nov 2026', lat: 39, lon: 35, home: true },
  { name: 'Japan', flag: '🇯🇵', rate: 2.3, period: 'Oct 2026', lat: 36, lon: 138 },
  { name: 'the US', flag: '🇺🇸', rate: 3.7, period: 'Sep 2026', lat: 39.8, lon: -98.6 },
  { name: 'Brazil', flag: '🇧🇷', rate: 4.63, period: 'Oct 2026', lat: -10, lon: -52 },
  { name: 'India', flag: '🇮🇳', rate: 6.09, period: 'Oct 2026', lat: 22, lon: 79 },
  { name: 'the Philippines', flag: '🇵🇭', rate: 7.4, period: 'Nov 2026', lat: 12.9, lon: 121.8 },
  { name: 'Egypt', flag: '🇪🇬', rate: 12.7, period: 'Oct 2026', lat: 26.8, lon: 30.8 },
  { name: 'Nigeria', flag: '🇳🇬', rate: 14.06, period: 'Oct 2026', lat: 9.1, lon: 8.7 },
  { name: 'Ethiopia', flag: '🇪🇹', rate: 14.6, period: 'Oct 2026', lat: 9.1, lon: 40.5 },
  { name: 'Malawi', flag: '🇲🇼', rate: 18.6, period: 'Oct 2026', lat: -13.3, lon: 34.3 },
  { name: 'Argentina', flag: '🇦🇷', rate: 33.1, period: 'Oct 2026', lat: -38.4, lon: -63.6 },
  { name: 'Iran', flag: '🇮🇷', rate: 74.5, period: 'Nov 2026', lat: 32.4, lon: 53.7 },
  { name: 'Venezuela', flag: '🇻🇪', rate: 377, period: 'Oct 2026', lat: 6.4, lon: -66.6 },
];

/** Home countries win when within this many points; otherwise the nearest rate anywhere. */
const HOME_MARGIN = 6;

export function matchCountry(ratePct: number): Country {
  const by = (xs: Country[]) =>
    xs.reduce((a, b) => (Math.abs(b.rate - ratePct) < Math.abs(a.rate - ratePct) ? b : a));
  const home = by(COUNTRIES.filter((c) => c.home));
  return Math.abs(home.rate - ratePct) <= HOME_MARGIN ? home : by(COUNTRIES);
}

export const countryNamed = (name: string) => COUNTRIES.find((c) => c.name === name)!;
