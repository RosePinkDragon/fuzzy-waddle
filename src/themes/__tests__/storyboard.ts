/**
 * Shared by the Safar beat tests (#216, #217): a Reanimated stand-in whose clock a test can hold, and readers
 * that turn a rendered scene and a storyboard frame into the same list of placed shapes.
 */

/** The repo's stand-in, with animated groups drawn as posed at `held.at` while it is set. */
export function heldReanimated() {
  const React = jest.requireActual('react');
  // The repo's own stand-in: a plain require of its path would come back here.
  const base = jest.requireActual('../../../__mocks__/react-native-reanimated');
  const held: { at?: number } = {};
  /** A new value draws every animated group again. */
  const Tick = React.createContext(0);
  const createAnimatedComponent = (Component: unknown) =>
    function Posed({ animatedProps, ...props }: { animatedProps: { update: () => { matrix?: number[] } } }) {
      React.useContext(Tick);
      // Otherwise the clocks hold the animations themselves, which pose nothing.
      if (held.at === undefined) return React.createElement(Component, props);
      const { matrix, ...paint } = animatedProps.update();
      return React.createElement(Component, { ...props, ...paint, ...(matrix && { transform: `matrix(${matrix.join(' ')})` }) });
    };
  return {
    ...base,
    __esModule: true,
    held,
    Tick,
    default: { ...base.default, createAnimatedComponent },
    useAnimatedProps: (update: () => unknown) => ({ update }),
    withTiming: (...args: unknown[]) => held.at ?? base.withTiming(...args),
    withRepeat: (...args: unknown[]) => (held.at === undefined ? base.withRepeat(...args) : 0),
  };
}

type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const times = ([a, b, c, d, e, f]: Matrix, [A, B, C, D, E, F]: Matrix): Matrix => [
  a * A + c * B,
  b * A + d * B,
  a * C + c * D,
  b * C + d * D,
  a * E + c * F + e,
  b * E + d * F + f,
];

/** A shape as it is seen: what it is, and where all the groups around it put it. */
interface Shape {
  what: string;
  at: Matrix;
}
const geometry = (props: Record<string, unknown>) =>
  typeof props.d === 'string'
    ? (props.d.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(' ')
    : ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry'].map((k) => (props[k] === undefined ? '' : Number(props[k]))).join(' ');

/** The shapes on show in a rendered tree: those with no group around them painted out. */
export function visible(node: unknown, at = IDENTITY, out: Shape[] = []): Shape[] {
  if (Array.isArray(node)) node.forEach((n) => visible(n, at, out));
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out;
  const { type, props, children } = node as { type: string; props: Record<string, unknown>; children: unknown[] | null };
  if (props.fillOpacity === 0) return out;
  // The `Svg`'s own group only fits the art to its box.
  const here = Array.isArray(props.matrix) ? times(at, props.matrix as Matrix) : at;
  if (/^RNSVG(Path|Rect|Circle|Ellipse)$/.test(type)) out.push({ what: geometry(props), at: here });
  (children ?? []).forEach((c) => visible(c, here, out));
  return out;
}

function transformOf(text: string): Matrix {
  let m = IDENTITY;
  for (const [, op, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const n = args.trim().split(/[\s,]+/).map(Number);
    const [a, b = op === 'scale' ? a : 0] = n;
    if (op === 'translate') m = times(m, [1, 0, 0, 1, a, b]);
    else if (op === 'scale') m = times(m, [a, 0, 0, b, 0, 0]);
    else if (op === 'rotate') {
      const [turn, x = 0, y = 0] = n;
      const cos = Math.cos((turn * Math.PI) / 180);
      const sin = Math.sin((turn * Math.PI) / 180);
      m = times(times(times(m, [1, 0, 0, 1, x, y]), [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -x, -y]);
    } else throw new Error(`Unexpected transform ${op}`);
  }
  return m;
}

/** A mockup's shapes in drawing order. */
export function shapesOf(body: string): Shape[] {
  const out: Shape[] = [];
  const open: Matrix[] = [IDENTITY];
  for (const [, closing, tag, attrs, selfClosing] of body.matchAll(/<(\/)?([a-z]+)([^>]*?)(\/)?>/g)) {
    if (closing) {
      if (tag === 'g') open.pop();
      continue;
    }
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    const top = open[open.length - 1];
    const at = a.transform ? times(top, transformOf(a.transform)) : top;
    if (tag !== 'g') out.push({ what: geometry(a), at });
    else if (!selfClosing) open.push(at);
  }
  return out;
}
