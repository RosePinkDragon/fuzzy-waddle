/**
 * The pure part of scripts/port-scenes.js: which mockups hold scene art, and how their SVG becomes
 * react-native-svg components. No file access, so Jest can regenerate the output and compare it.
 */

/**
 * The only mockups that are ported: `source` is design/source/<source>.dc.html and `name` names the
 * components. Other mockups (whole screens, motion notes) have no scene art of their own.
 *
 * A danger-stage source also lists `parts`: each `<g data-part="...">` group becomes its own component,
 * so parts can change (and later move) on their own. `rest` names the component for what no part holds.
 * The backdrop and cliff are the same in every stage, so only the calm mockup exports them.
 */
const STAGE_PARTS = ['sky', 'crocodile', 'effects', 'hero'];
const SCENES = [
  { source: 'Cricket', name: 'Cricket' },
  { source: 'CricketLose', name: 'CricketLose' },
  { source: 'CricketWin', name: 'CricketWin' },
  // Calm has no effects.
  { source: 'FilmyCalm', name: 'FilmyCalm', parts: ['sky', 'crocodile', 'cliff', 'hero'], rest: 'FilmyBackdrop' },
  { source: 'FilmyDanger', name: 'FilmyDanger', parts: STAGE_PARTS },
  { source: 'FilmyLastLife', name: 'FilmyLastLife', parts: STAGE_PARTS },
  { source: 'FilmyUneasy', name: 'FilmyUneasy', parts: STAGE_PARTS },
  { source: 'Khana', name: 'Khana' },
  { source: 'KhanaLose', name: 'KhanaLose' },
  { source: 'KhanaWin', name: 'KhanaWin' },
  { source: 'Lose', name: 'Lose' },
  { source: 'Safar', name: 'Safar' },
  { source: 'SafarLose', name: 'SafarLose' },
  { source: 'SafarWin', name: 'SafarWin' },
  { source: 'Tyohar', name: 'Tyohar' },
  { source: 'TyoharLose', name: 'TyoharLose' },
  { source: 'TyoharWin', name: 'TyoharWin' },
  { source: 'Win', name: 'Win' },
];

const TAGS = {
  g: 'G',
  path: 'Path',
  rect: 'Rect',
  circle: 'Circle',
  ellipse: 'Ellipse',
  polygon: 'Polygon',
  polyline: 'Polyline',
  line: 'Line',
};

// Elements removed before porting because a live component draws them.
const STRIP = {
  // The nine diyas follow the lives count, so DiyaRow draws them.
  Tyohar: [/<g transform="translate\(\d+ \d+\)">[\s\S]*?<\/g>\s*(?=<g transform="translate|$)/g],
};

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

/**
 * Splits an SVG body into its `data-part` groups and the rest. Each piece keeps the `<g>` wrappers that
 * surround it (the scene's offset), and the part's own group is dropped.
 */
function splitParts(body) {
  const re = /<(\/)?([a-zA-Z]+)([^>]*?)(\/)?>/g;
  const open = [];
  const parts = {};
  let rest = '';
  let kept = 0;
  let part = null;
  let m;
  while ((m = re.exec(body))) {
    const [tag, closing, name, attrs, selfClosing] = m;
    if (name !== 'g' || selfClosing) continue;
    if (!closing) {
      const partName = /data-part="([^"]*)"/.exec(attrs)?.[1];
      if (partName) {
        if (part) throw new Error(`data-part "${partName}" is inside data-part "${part.name}"`);
        rest += body.slice(kept, m.index);
        part = { name: partName, depth: open.length, start: re.lastIndex };
      }
      open.push(tag);
    } else {
      open.pop();
      if (part && open.length === part.depth) {
        const wrappers = open.join('');
        const found = (parts[part.name] ??= { wrappers, content: '' });
        if (found.wrappers !== wrappers) throw new Error(`data-part "${part.name}" sits under different groups`);
        found.content += body.slice(part.start, m.index);
        kept = re.lastIndex;
        part = null;
      }
    }
  }
  if (part) throw new Error(`data-part "${part.name}" is never closed`);
  rest += body.slice(kept);
  const wrap = ({ wrappers, content }) => wrappers + content + '</g>'.repeat((wrappers.match(/<g\b/g) ?? []).length);
  return { rest, parts: Object.fromEntries(Object.entries(parts).map(([name, p]) => [name, wrap(p)])) };
}

function convert(body, indent) {
  const out = [];
  let depth = 0;
  const re = /<(\/)?([a-z]+)([^>]*?)(\/)?>/g;
  let m;
  while ((m = re.exec(body))) {
    const [, closing, tag, rawAttrs, selfClosing] = m;
    const Comp = TAGS[tag];
    if (!Comp) throw new Error(`Unsupported SVG tag <${tag}>`);
    if (closing) {
      depth -= 1;
      if (tag === 'g') out.push(`${indent}${'  '.repeat(depth)}</G>`);
      continue;
    }
    const attrs = [...rawAttrs.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)]
      .map(([, k, v]) => `${camel(k)}="${v}"`)
      .join(' ');
    // Look ahead: an element immediately closed becomes self-closing JSX.
    const rest = body.slice(re.lastIndex);
    const immediatelyClosed = new RegExp(`^\\s*</${tag}>`).exec(rest);
    if (selfClosing || (tag !== 'g' && immediatelyClosed)) {
      out.push(`${indent}${'  '.repeat(depth)}<${Comp} ${attrs} />`);
      if (immediatelyClosed) re.lastIndex += immediatelyClosed[0].length;
      continue;
    }
    if (tag === 'g' && immediatelyClosed) {
      re.lastIndex += immediatelyClosed[0].length;
      continue;
    }
    out.push(`${indent}${'  '.repeat(depth)}<${Comp}${attrs ? ' ' + attrs : ''}>`);
    depth += 1;
  }
  return out;
}

/** One component file for a scene entry, from its mockup's HTML. */
function portScene(scene, html) {
  const { source, name } = scene;
  const m = html.match(/<svg[^>]*viewBox="0 0 366 (\d+)"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/);
  if (!m) throw new Error(`No scene SVG in ${source}.dc.html`);
  const [, height, label, rawBody] = m;
  let stripped = rawBody;
  for (const re of STRIP[name] ?? []) stripped = stripped.replace(re, '');

  let pieces = [{ comp: `${name}Scene`, body: stripped }];
  if (scene.parts) {
    const { rest, parts } = splitParts(stripped);
    pieces = scene.parts.map((part) => {
      if (!parts[part]) throw new Error(`No data-part "${part}" in ${source}.dc.html`);
      return { comp: `${name}${part[0].toUpperCase()}${part.slice(1)}Scene`, body: parts[part] };
    });
    if (scene.rest) pieces.unshift({ comp: `${scene.rest}Scene`, body: rest });
  }

  const used = new Set();
  for (const piece of pieces) for (const t of piece.body.matchAll(/<([a-z]+)/g)) used.add(TAGS[t[1]]);
  const doc = `/** ${label}${STRIP[name] ? ' (live parts drawn separately)' : ''} */\n`;
  const components = pieces.map(
    ({ comp, body }) => `export function ${comp}() {
  return (
    <>
${convert(body, '      ').join('\n')}
    </>
  );
}
`,
  );
  return `// Generated by scripts/port-scenes.js from design/source/${source}.dc.html. Do not edit.
import { ${[...used].sort().join(', ')} } from 'react-native-svg';

${doc}${components.join('\n')}
export const ${name}SceneHeight = ${height};
export const ${name}SceneLabel = ${JSON.stringify(label)};
`;
}

/** Every file of the ported/ folder as `name -> content`. `readSource(source)` returns a mockup's HTML. */
function portScenes(readSource) {
  const files = new Map();
  for (const scene of SCENES) files.set(`${scene.name}Scene.tsx`, portScene(scene, readSource(scene.source)));
  const index = SCENES.map((s) => `export * from './${s.name}Scene';`);
  files.set('index.ts', `// Generated by scripts/port-scenes.js. Do not edit.\n${index.join('\n')}\n`);
  return files;
}

module.exports = { SCENES, portScenes, splitParts };
