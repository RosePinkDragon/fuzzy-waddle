/**
 * The recurring hero: one person in every theme's danger scenes (#188). Costumes change per theme; the
 * head, face, build and red scarf never do. The design is design/source/CharacterSheet.dc.html.
 *
 * Filmy's stills are ported from the mockups, and a test holds them to this module. Later scenes
 * (#118, #126, #127) draw the same hero with `HeroFigure`. All sizes are in scene art units (366x200).
 */
import { Circle, Ellipse, Path } from 'react-native-svg';

export const HERO = Object.freeze({
  headR: 9,
  handR: 4,
  /** Neck to hips, hip to foot and shoulder to hand. About five heads tall. */
  body: 36,
  legs: 40,
  arms: 34,
  /** Limbs are a cream line over a wider ink one, so he reads on light and dark grounds. */
  line: 4,
  outline: 7,
  cream: '#FFF4DC',
  ink: '#1A0409',
  scarf: '#E0343F',
  sweat: '#8FD3FF',
});

export type HeroExpression = 'calm' | 'uneasy' | 'danger' | 'lastLife' | 'fail';

type Point = readonly [number, number];

/** Keeps sums such as 196 - 3.2 as written in the mockups. */
const n = (value: number) => Math.round(value * 10) / 10;

const dot = (x: number, y: number, r: number) => <Circle key={`${x} ${y} ${r}`} cx={n(x)} cy={n(y)} r={r} fill={HERO.ink} />;

const ring = (x: number, y: number) => (
  <Circle key={`ring ${x}`} cx={n(x)} cy={n(y)} r={2.3} fill={HERO.cream} stroke={HERO.ink} strokeWidth={1.1} />
);

/** A mouth, brow or shut eye: `shape` is drawn from (x, y). */
const stroke = (x: number, y: number, shape: string, width: number) => (
  <Path
    key={`${x} ${y} ${shape}`}
    d={`M${n(x)} ${n(y)} ${shape}`}
    fill="none"
    stroke={HERO.ink}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const oval = (x: number, y: number, rx: number, ry: number) => <Ellipse key="mouth" cx={n(x)} cy={n(y)} rx={rx} ry={ry} fill={HERO.ink} />;

/** The scarf lifts further as danger rises. */
const SCARF = {
  still: 'M0 0 Q 10 3 20 12 Q 14 13 10 16 Q 6 9 0 5 Z',
  flutter: 'M0 0 Q 14 -4 30 6 Q 21 9 15 13 Q 8 7 0 5 Z',
  wild: 'M0 0 Q 18 -9 40 -4 Q 31 2 26 7 Q 13 4 0 5 Z',
};

interface Look {
  /** The scarf's shape and where it ties on, from the centre of the head. */
  scarf: { d: string; at: Point };
  /** Sweat drops, from the centre of the head. */
  drops: readonly Point[];
  face: (x: number, y: number) => React.JSX.Element[];
}

export const HERO_LOOKS: Readonly<Record<HeroExpression, Look>> = {
  calm: {
    scarf: { d: SCARF.still, at: [-4, 12] },
    drops: [],
    face: (x, y) => [dot(x - 3, y - 1, 1.3), dot(x + 3, y - 1, 1.3), stroke(x - 4, y + 4, 'q4 3 8 0', 1.5)],
  },
  uneasy: {
    scarf: { d: SCARF.flutter, at: [-4, 12] },
    drops: [[15, -10]],
    face: (x, y) => [
      dot(x - 3, y, 1.3),
      dot(x + 3, y, 1.3),
      stroke(x - 3, y + 5.5, 'h6', 1.5),
      stroke(x - 6, y - 5, 'l4 -1', 1.2),
      stroke(x + 6, y - 5, 'l-4 -1', 1.2),
    ],
  },
  danger: {
    scarf: { d: SCARF.flutter, at: [-4, 12] },
    drops: [[15, -11], [-15, -9]],
    face: (x, y) => [
      dot(x - 3, y - 0.5, 1.3),
      dot(x + 3, y - 0.5, 1.3),
      stroke(x - 4, y + 6.5, 'q4 -3 8 0', 1.5),
      stroke(x - 6, y - 4, 'l4 -2', 1.3),
      stroke(x + 6, y - 4, 'l-4 -2', 1.3),
    ],
  },
  lastLife: {
    scarf: { d: SCARF.wild, at: [-5, 12] },
    drops: [[15, -10], [-15, -8], [10, 12]],
    face: (x, y) => [
      ring(x - 3.2, y - 1),
      ring(x + 3.2, y - 1),
      dot(x - 3.2, y - 0.6, 0.9),
      dot(x + 3.2, y - 0.6, 0.9),
      oval(x, y + 5.4, 1.9, 2.4),
      stroke(x - 6.5, y - 5, 'l4 -2.5', 1.3),
      stroke(x + 6.5, y - 5, 'l-4 -2.5', 1.3),
    ],
  },
  fail: {
    scarf: { d: SCARF.wild, at: [-5, 12] },
    drops: [],
    face: (x, y) => [stroke(x - 5, y - 3, 'l2.6 1.6 l-2.6 1.6', 1.3), stroke(x + 5, y - 3, 'l-2.6 1.6 l2.6 1.6', 1.3), oval(x, y + 5, 2.6, 3)],
  },
};

export interface HeroPose {
  expression: HeroExpression;
  /** Centre of the head. */
  head: Point;
  hands: readonly [Point, Point];
  /** The arms, body and legs: one path, or one each for parts that move on their own (#189). */
  limbs: string | readonly string[];
}

/** At ease with his arms down, out of any scene: the cold-start and loading screens (#113). */
export const HERO_STANDING: HeroPose = {
  expression: 'calm',
  head: [0, -36],
  hands: [
    [-18, 8],
    [18, 8],
  ],
  limbs: 'M-4 -24 L-14 -6 L-18 8 M4 -24 L14 -6 L18 8 M0 -25 L0 11 M0 11 L-7 30 L-9 49 M0 11 L7 30 L9 49',
};

/** The box `HERO_STANDING` is drawn in. */
export const HERO_STANDING_VIEWBOX = '-30 -50 60 110';

/** The hero in one pose, bare: a theme draws its costume over him without changing the head or face. */
export function HeroFigure({ expression, head: [x, y], hands, limbs }: HeroPose) {
  const look = HERO_LOOKS[expression];
  const rim = (HERO.outline - HERO.line) / 2;
  const limbPaths = (color: string, width: number) =>
    [limbs].flat().map((d) => (
      <Path key={`${color} ${d}`} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    ));
  const handDots = (color: string, r: number) =>
    hands.map(([hx, hy]) => <Circle key={`${color} ${hx} ${hy}`} cx={hx} cy={hy} r={r} fill={color} />);

  return (
    <>
      {limbPaths(HERO.ink, HERO.outline)}
      <Circle cx={x} cy={y} r={HERO.headR + rim} fill={HERO.ink} />
      {handDots(HERO.ink, HERO.handR + rim)}
      <Path d={look.scarf.d} transform={`translate(${n(x + look.scarf.at[0])} ${n(y + look.scarf.at[1])})`} fill={HERO.scarf} />
      {limbPaths(HERO.cream, HERO.line)}
      {handDots(HERO.cream, HERO.handR)}
      <Circle cx={x} cy={y} r={HERO.headR} fill={HERO.cream} />
      {look.face(x, y)}
      {look.drops.map(([dx, dy]) => (
        <Path key={`${dx} ${dy}`} d={`M${n(x + dx)} ${n(y + dy)} q3 5 0 7 q-3 -2 0 -7 Z`} fill={HERO.sweat} />
      ))}
    </>
  );
}
