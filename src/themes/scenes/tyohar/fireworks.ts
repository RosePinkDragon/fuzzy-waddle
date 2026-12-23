/**
 * The recipe for Tyohar's fireworks (#224): what a rocket or a burst draws in one frame of its flipbook. Pure, and
 * the same every time. It is the generator behind design/source/TyoharFireworks, whose frames the tests hold it to,
 * and `TyoharStageMotion` states its numbers. Art units, on whole 2-unit pixels around the launch spot.
 */

interface Kind {
  /** How many frames the burst lasts. */
  frames: number;
  /** How far the outer ring flies, and how far its sparks fall by the end. */
  reach: number;
  fall: number;
  /** Frames of tail behind each spark. */
  tail: number;
  /** Heads, tails, and the third colour: peony's inner ring, willow's far tail, crackle's other pops. */
  colors: readonly [string, string, string];
  /** Each ring's sparks, and its reach as a share of the outer one. */
  rings: readonly (readonly [number, number])[];
}

export const KINDS = [
  { frames: 22, reach: 34, fall: 11, tail: 4, colors: ['#FF8FC6', '#D8458E', '#FFF4DC'], rings: [[20, 1], [11, 0.52]] }, // peony
  { frames: 30, reach: 29, fall: 30, tail: 7, colors: ['#FFF1B8', '#FFB52E', '#C9762A'], rings: [[16, 1], [9, 0.55]] }, // willow
  { frames: 24, reach: 31, fall: 8, tail: 3, colors: ['#7CF0E0', '#2FA9B0', '#FFD85E'], rings: [[16, 1], [8, 0.5]] }, // crackle
] as const satisfies readonly Kind[];

export const PEONY = 0;
export const WILLOW = 1;
export const CRACKLE = 2;

/** The spots each launcher bursts at: left of him, then right. */
export const SITES = [
  [[46, 62], [106, 76], [152, 74]],
  [[196, 72], [284, 66], [326, 60]],
] as const;

export const ROCKET_FRAMES = 12;
/** Where a rocket starts to climb. */
export const LAUNCH_Y = 112;
export const ROCKET_COLORS = ['#FFF4DC', '#FFB52E'] as const;

/** The two bursts that stand still under reduce motion. */
export const STILL_BURSTS = [
  { kind: WILLOW, x: 46, y: 62, frame: 13 },
  { kind: PEONY, x: 326, y: 60, frame: 8 },
] as const;

/** The five bursts of a solved word (#227), and when each bursts, in ms from the solve. */
export const WIN_BURSTS = [
  { kind: CRACKLE, x: 152, y: 74, atMs: 300 },
  { kind: PEONY, x: 326, y: 60, atMs: 420 },
  { kind: WILLOW, x: 46, y: 62, atMs: 540 },
  { kind: PEONY, x: 196, y: 72, atMs: 680 },
  { kind: CRACKLE, x: 284, y: 66, atMs: 800 },
] as const;

type Rect = readonly [x: number, y: number, w: number, h: number];

const path = (rects: readonly Rect[]) => rects.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');

/** A number from 0 to 1 that depends only on what it is given. */
function hash(a: number, b: number, c = 0): number {
  const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** The top left of a spark at `x`, `y`: its middle snaps to a whole 2-unit pixel. */
const snap = (v: number) => 2 * Math.round(v / 2) - 1;

/** The paths of frame `n` of a burst, one for each of the kind's colours, empty where it draws nothing. */
export function burstFrame(kind: number, n: number): [string, string, string] {
  const { frames, reach, fall, tail, rings } = KINDS[kind];
  const sparks = rings.flatMap(([count, share], ring) =>
    Array.from({ length: count }, (_, i) => {
      const id = i + ring * 40;
      return {
        id,
        ring,
        angle: (2 * Math.PI * (i + 0.5 * ring)) / count - Math.PI / 2 + (hash(id, 1) - 0.5) * 0.12,
        reach: reach * share * (0.92 + 0.12 * hash(id, 2)),
      };
    }),
  );
  const at = (spark: (typeof sparks)[number], frame: number) => {
    const u = frame / frames;
    const out = spark.reach * ((1 - Math.exp(-4 * u)) / (1 - Math.exp(-4)));
    return [snap(Math.cos(spark.angle) * out), snap(Math.sin(spark.angle) * out + fall * u * u)] as const;
  };
  const layers: [Rect[], Rect[], Rect[]] = [[], [], []];
  const [heads, tails, third] = layers;
  const u = n / frames;
  const dying = Math.max(0, (u - 0.66) / 0.34);

  // The flash as it bursts.
  if (n < 2) {
    third.push([-1, -5 + n * 2, 2, 10 - n * 4], [-5 + n * 2, -1, 10 - n * 4, 2]);
    if (n === 0) third.push([-3, -3, 6, 6]);
  }
  for (const spark of sparks) {
    // Late on, more and more sparks skip a frame, until none is left.
    if (hash(spark.id, n, 3) < dying) continue;
    const [x, y] = at(spark, n);
    if (y > 34) continue;
    if (kind === CRACKLE && u > 0.42) {
      // It breaks into up to four tiny pops.
      const spread = 2 + (4 * (u - 0.42)) / 0.58;
      for (let q = 0; q < 4; q++) {
        if (hash(spark.id, n, q + 5) < 0.25 + 0.5 * dying) continue;
        const turn = (q * Math.PI) / 2 + spark.angle + 0.6;
        ((q + n) % 2 ? third : heads).push([snap(x + Math.cos(turn) * spread), snap(y + Math.sin(turn) * spread), 2, 2]);
      }
      continue;
    }
    (kind === PEONY && spark.ring === 1 ? third : heads).push([x, y, 3, 3]);
    const long = Math.round(tail * (1 - dying));
    for (let t = 1; t <= long && n - t >= 0; t++) {
      const [tx, ty] = at(spark, n - t);
      if (tx === x && ty === y) continue;
      (kind !== WILLOW || t < 3 ? tails : third).push([tx, ty, 2, 2]);
    }
  }
  return layers.map((rects) => {
    const unique = new Map(rects.map((r) => [r.join(), r]));
    return path([...unique.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]));
  }) as [string, string, string];
}

/** The head and tail paths of a climbing rocket, `n` from 0 to `ROCKET_FRAMES - 1`. */
export function rocketFrame(n: number): [string, string] {
  const tail: Rect[] = [];
  for (let i = 0; i < 5; i++) {
    if (hash(i, n) <= 0.12 * i) continue;
    tail.push([-1 + ((n + i) % 3 === 0 ? 2 : 0) - ((n + i) % 4 === 0 ? 2 : 0), 4 + i * 4, 2, 2]);
  }
  return [path([[-1, -2, 2, 5]]), path(tail)];
}

/** How high a rocket bound for `y` is, `n` frames before it bursts (`n` from `-ROCKET_FRAMES` to -1). */
export function rocketY(y: number, n: number): number {
  'worklet';
  return 2 * Math.round((y + (LAUNCH_Y - y) * (-n / ROCKET_FRAMES) ** 1.6) / 2);
}
