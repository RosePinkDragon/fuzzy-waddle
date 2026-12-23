/**
 * The pure part of scripts/port-scenes.js: which mockups hold scene art, and how their SVG becomes
 * react-native-svg components. No file access, so Jest can regenerate the output and compare it.
 */

/**
 * The only mockups that are ported: `source` is design/source/<source>.dc.html and `name` names the
 * components. Other mockups (whole screens, motion notes) have no scene art of their own. A storyboard
 * entry also names its `frame`: the aria-label of the one SVG it ports.
 *
 * A danger-stage source also lists `parts`: each `<g data-part="...">` group becomes its own component,
 * so parts can change (and later move) on their own. `rest` names the component for what no part holds.
 * The backdrop and cliff are the same in every stage, so only the calm mockup exports them.
 *
 * Text is not ported: a part that holds writing (Cricket's `board`) is left out of `parts`.
 *
 * A source also lists `unposed` move names: a storyboard frame draws those parts where its moment has them, so
 * their `transform` and `opacity` are dropped and the app's tracks pose them.
 *
 * An element with `data-move="name"` comes out wrapped in `<Move name="name">`, so the app can move it
 * without the art changing: left alone, `Move` draws its children as they are.
 */
const STAGE_PARTS = ['crocodile', 'effects', 'hero'];
const capital = (s) => s[0].toUpperCase() + s.slice(1);
function failFrame(frame, parts) {
  return { source: 'FilmyFailBeat', frame: `Filmy scene frame: ${frame}`, name: `FilmyFail${capital(frame)}`, parts };
}
/** Cricket's labels go on to describe the frame, so `frame` is only their start. Its ground shadows and tint are `Under`. */
function bowledFrame(frame, parts) {
  const name = `CricketFail${capital(frame)}`;
  return { source: 'CricketFailBeat', frame: `Cricket fail frame ${frame}:`, name, parts, rest: `${name}Under` };
}
/** A frame of Cricket's DRS and six storyboard. With `under`, its ground shadows are exported as `<name>Under`. */
function drsFrame(name, frame, parts, under) {
  return { source: 'CricketDRS', frame: `Cricket ${frame}:`, name, parts, ...(under && { rest: `${name}Under` }) };
}
/** A frame of Safar's fail storyboard (#215), labelled by its time. */
function fallFrame(at, name, parts, unposed) {
  return { source: 'SafarFailBeat', frame: `Safar fail frame at ${at} ms:`, name, parts, unposed };
}
/** A frame of Khana's cooker blast (#249), labelled by its time. */
function blowFrame(at, name, parts, unposed) {
  return { source: 'KhanaFailBeat', frame: `Khana fail frame at ${at} ms:`, name, parts, unposed };
}
/** A picture of Safar's Undo and win art. */
function repairFrame(frame, name, parts) {
  return { source: 'SafarUndoWinArt', frame: `Safar beat art: ${frame}`, name, parts };
}
/** A picture of Khana's Undo and win art. */
function khanaArt(frame, parts) {
  return { source: 'KhanaUndoWinArt', frame: `Khana beat art: ${frame}`, name: `Khana${capital(frame)}`, parts };
}
/** A frame of Tyohar's blast (#225), labelled by its time. */
function blastFrame(at, name, parts, unposed) {
  return { source: 'TyoharFailBeat', frame: `Tyohar fail frame at ${at} ms:`, name, parts, unposed };
}
/** A frame of Tyohar's win (#227), labelled by its time. */
function freeFrame(at, name, parts, unposed) {
  return { source: 'TyoharUndoWin', frame: `Tyohar win frame at ${at} ms`, name, parts, unposed };
}
const CHUNKS = ['chunk1', 'chunk2', 'chunk3', 'chunk4', 'chunk5', 'chunk6', 'chunk7', 'chunk8'];
const PLANKS = ['plank1', 'plank2', 'plank3', 'plank4', 'plank5', 'plank6', 'plank7', 'plank8'];
const LIMBS = ['legL', 'legR', 'armL', 'armR'];
const BLOBS = ['blob1', 'blob2', 'blob3', 'blob4', 'blob5', 'blob6', 'blob7', 'blob8', 'blob9'];
const SCENES = [
  // The stadium and pitch are the same in every stage, so only calm exports them: `stadium` never moves, `ground`
  // is what moves in it. The stumps never change either, and the board is live text (`cricket/Board`).
  { source: 'CricketCalm', name: 'CricketCalm', parts: ['stadium', 'ground', 'bowler', 'stumps', 'hero', 'ball'] },
  { source: 'CricketDanger', name: 'CricketDanger', parts: ['bowler', 'hero', 'ball'] },
  // Only the last life draws anything of its own in the sky (its red tint).
  { source: 'CricketLastLife', name: 'CricketLastLife', parts: ['sky', 'bowler', 'hero', 'ball'] },
  { source: 'CricketUneasy', name: 'CricketUneasy', parts: ['bowler', 'hero'] },
  { source: 'CricketWin', name: 'CricketWin' },
  // The bowled beat's frames (#204). The stadium, ground and board are the stages'. What lands and stays (the stumps,
  // bails, bat and helmet) and the bowler come from the last frame only: the app moves them there. CricketFlop is the
  // last frame 20 units lower, so it isn't ported.
  bowledFrame('miss', ['hero', 'ball']),
  bowledFrame('hit', ['effects', 'hero']),
  bowledFrame('land', ['effects', 'hero']),
  bowledFrame('dazed', ['effects', 'hero']),
  bowledFrame('out', ['bowler', 'stumps', 'bat', 'hero', 'kit']),
  // The DRS review's ball track and the winning six (#205), from their one storyboard. The stadium, ground, stumps and
  // board are the stages'. The six's trail is all that comes from its own frame: the hit frame's hero stays for it.
  drsFrame('CricketReview', 'DRS frame review', ['effects']),
  drsFrame('CricketSixBefore', 'win frame before', ['bowler', 'hero', 'bat', 'ball'], true),
  drsFrame('CricketSixHit', 'win frame hit', ['bowler', 'hero', 'burst'], true),
  drsFrame('CricketSixTrail', 'win frame six', ['trail']),
  drsFrame('CricketSixJump', 'win frame jump', ['confetti', 'bowler', 'hero'], true),
  // Calm has no effects. Only the last life draws anything of its own in the sky (its red tint).
  { source: 'FilmyCalm', name: 'FilmyCalm', parts: ['crocodile', 'cliff', 'hero'], rest: 'FilmyBackdrop' },
  { source: 'FilmyDanger', name: 'FilmyDanger', parts: STAGE_PARTS },
  { source: 'FilmyLastLife', name: 'FilmyLastLife', parts: ['sky', ...STAGE_PARTS] },
  { source: 'FilmyUneasy', name: 'FilmyUneasy', parts: STAGE_PARTS },
  // The fail beat's frames (#189). The sky, backdrop and cliff stay those of the stage stills.
  failFrame('slip', ['effects', 'hero']),
  failFrame('fall', ['effects', 'hero']),
  failFrame('splash', ['crocodile', 'effects']),
  failFrame('gulp', ['crocodile', 'effects']),
  failFrame('gone', ['crocodile', 'effects']),
  // Khana's stages (#248). `backdrop` never moves; it and `kitchen` are the same in every stage, so only calm exports
  // them. Uneasy shares calm's `thali` and `flames`, and the last life shares danger's `effects`.
  { source: 'KhanaCalm', name: 'KhanaCalm', parts: ['backdrop', 'kitchen', 'cat', 'thali', 'flames', 'steam', 'cooker', 'hero'] },
  { source: 'KhanaDanger', name: 'KhanaDanger', parts: ['splats', 'cat', 'flames', 'steam', 'dal', 'cooker', 'effects', 'hero'] },
  {
    source: 'KhanaLastLife',
    name: 'KhanaLastLife',
    parts: ['tint', 'splats', 'cat', 'flames', 'steam', 'dal', 'cooker', 'floorLadle', 'hero'],
  },
  { source: 'KhanaUneasy', name: 'KhanaUneasy', parts: ['cat', 'steam', 'dal', 'cooker', 'effects', 'hero'] },
  // The cooker blast (#249): what the last life's still doesn't have, from the first frame that has it, unposed for the
  // app's tracks. KhanaFlop is the last frame 20 units lower under more sky, so only that sky and its label are ported.
  blowFrame(400, 'KhanaFailBang', ['effects', 'drops'], ['burstOuter', 'burstMid', 'burstCore', ...BLOBS]),
  blowFrame(1300, 'KhanaFailFall', ['drops'], ['catDrop']),
  blowFrame(2000, 'KhanaFailOut', ['dim', 'newSplats', 'cat', 'smoke', 'pot', 'ceiling', 'lid', 'ghost', 'hero']),
  { source: 'KhanaFlop', name: 'KhanaFlop', parts: ['headroom'] },
  // The Undo and the solved word's win (#250): what the stage stills don't have, each part where its track is 0.
  khanaArt('hob', ['knobOff', 'hiss', 'heroHob']),
  khanaArt('serve', ['potSteam', 'potOpen', 'lidOff', 'heroServe']),
  khanaArt('eat', ['catEat', 'heroEat', 'catKatori']),
  khanaArt('wait', ['catWait']),
  khanaArt('cooled', ['cookerCalm']),
  { source: 'KhanaWin', name: 'KhanaWin' },
  { source: 'Lose', name: 'Lose' },
  // Safar's stages (#213). `backdrop` never moves, and `valley`, `flags`, `posts` and `lowcloud` are the same in every
  // stage, so only calm exports them. The goat's body (`goat`) is one picture too; its head (`goatHead`) is per stage.
  {
    source: 'SafarCalm',
    name: 'SafarCalm',
    parts: ['backdrop', 'valley', 'friends', 'flags', 'deck', 'rail', 'posts', 'goat', 'goatHead', 'hero', 'lowcloud'],
  },
  { source: 'SafarDanger', name: 'SafarDanger', parts: ['friends', 'deck', 'rail', 'goatHead', 'hero', 'effects'] },
  {
    source: 'SafarLastLife',
    name: 'SafarLastLife',
    parts: ['tint', 'friends', 'wreckL', 'wreckR', 'rail', 'goatHead', 'hero', 'effects'],
  },
  { source: 'SafarUneasy', name: 'SafarUneasy', parts: ['friends', 'deck', 'rail', 'goatHead', 'hero'] },
  // The Undo repair (#216) and the win (#217): the art the stage stills don't have, and each rope's glow.
  repairFrame('repair', 'SafarRepair', ['friends', 'rope', 'ropeSnapped', 'planks', 'goatHead', 'spit', 'hero', 'sparks']),
  repairFrame('glow calm', 'SafarGlowCalm', ['glow']),
  repairFrame('glow uneasy', 'SafarGlowUneasy', ['glow']),
  repairFrame('glow danger', 'SafarGlowDanger', ['glow']),
  repairFrame('run', 'SafarRun', ['kicks', 'hero']),
  repairFrame('leap', 'SafarLeap', ['hero']),
  repairFrame('party', 'SafarParty', ['fireworks', 'petals', 'hero']),
  // The fall (#215): what changes in it, each variant from the first frame that has it. The valley, flags, posts,
  // low cloud and last-life tint are the stages'. SafarFlop is the last frame 20 units lower under more sky, so
  // only that sky and its label are ported.
  // The wrecks come from the last frame, turned as they hang: their tracks end at no move.
  fallFrame(0, 'SafarFailHang', ['friends', 'planks', 'hero'], PLANKS),
  fallFrame(130, 'SafarFailSnap', ['rail', 'goatHead', 'snap', 'bag', 'hero'], ['rail', 'gHead', 'bag', 'hero', ...LIMBS]),
  fallFrame(620, 'SafarFailDrop', ['hero'], ['hero', ...LIMBS]),
  fallFrame(1200, 'SafarFailOut', ['wreckL', 'wreckR', 'rail', 'bag', 'ghost']),
  { source: 'SafarFlop', name: 'SafarFlop', parts: ['headroom'] },
  { source: 'SafarWin', name: 'SafarWin' },
  // Tyohar's stages (#223). `backdrop` never moves, and it, `sky`, `lamps`, `street`, `string` and `bomb` are the
  // same in every stage, so only calm exports them. The diyas and the fuse follow the lives, so they are drawn live
  // (`DiyaRow`, `tyohar/Fuse`), and one `spark` moves along the fuse. `fireworks` are drawn from their recipe
  // (`tyohar/fireworks`), not ported.
  { source: 'TyoharCalm', name: 'TyoharCalm', parts: ['backdrop', 'sky', 'lamps', 'street', 'string', 'monkey', 'bomb', 'hero'] },
  { source: 'TyoharDanger', name: 'TyoharDanger', parts: ['monkey', 'hero', 'effects'] },
  { source: 'TyoharLastLife', name: 'TyoharLastLife', parts: ['tint', 'monkey', 'hero', 'effects'] },
  // The blast (#225): what changes in it, from the first frame that has it. The diyas are drawn live. The shells are
  // ported twice, unposed for their flight and as they come to rest. TyoharFlop is the last frame 20 units lower
  // under more sky, so only that sky and its label are ported.
  blastFrame(0, 'TyoharFailStart', ['lamps', 'street', 'string', 'tint', 'fuse', 'monkey', 'bomb', 'hero', 'spark']),
  blastFrame(200, 'TyoharFailBang', ['hole', 'effects', 'shell', 'hero'], [...CHUNKS, 'shellL', 'shellR', 'heroUp']),
  blastFrame(400, 'TyoharFailDark', ['night', 'holeFront'], ['night', 'holeShade']),
  blastFrame(700, 'TyoharFailDrop', ['hero'], ['heroFall']),
  blastFrame(930, 'TyoharFailThud', ['monkey', 'dust'], ['thud']),
  blastFrame(1200, 'TyoharFailOut', ['shell', 'ghost']),
  { source: 'TyoharFlop', name: 'TyoharFlop', parts: ['headroom'] },
  // The win (#227): what the stage stills don't have, unposed for the app's tracks. `effects` is his puff.
  freeFrame(120, 'TyoharSnap', ['effects'], ['puff']),
  freeFrame(260, 'TyoharLeap', ['ropes', 'hero'], ['ropeDrop', 'ropeL', 'ropeR', 'heroLeap']),
  freeFrame(1000, 'TyoharParty', ['monkey', 'bomb', 'anaar', 'petals', 'shell', 'hero'], [
    'monkeyJump',
    'anaar',
    'petals1',
    'petals2',
    'petals3',
    'petals4',
    'shellL',
    'shellR',
    'heroLand',
  ]),
  { source: 'TyoharUneasy', name: 'TyoharUneasy', parts: ['monkey', 'hero', 'spark'] },
  { source: 'TyoharWin', name: 'TyoharWin' },
  { source: 'Win', name: 'Win' },
];

/** How every file the script writes begins. Only such files are ever removed. */
const GENERATED_HEADER = '// Generated by scripts/port-scenes.js';

/**
 * Of a folder's `entries` (as `fs.Dirent`s), the generated files that `files` no longer has. Folders and
 * hand-written files are left alone. `read(name)` returns a file's content.
 */
function staleFiles(entries, files, read) {
  return entries.filter((e) => e.isFile() && !files.has(e.name) && read(e.name).startsWith(GENERATED_HEADER)).map((e) => e.name);
}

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
  /** For each open group: whether it has a `<G>` and a `<Move>` to close. */
  const open = [];
  const line = (text) => out.push(`${indent}${'  '.repeat(depth)}${text}`);
  const re = /<(\/)?([a-z]+)([^>]*?)(\/)?>/g;
  let m;
  while ((m = re.exec(body))) {
    const [, closing, tag, rawAttrs, selfClosing] = m;
    const Comp = TAGS[tag];
    if (!Comp) throw new Error(`Unsupported SVG tag <${tag}>`);
    if (closing) {
      if (tag !== 'g') continue;
      const group = open.pop();
      if (group.g) {
        depth -= 1;
        line('</G>');
      }
      if (group.move) {
        depth -= 1;
        line('</Move>');
      }
      continue;
    }
    const pairs = [...rawAttrs.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)];
    const move = pairs.find(([, k]) => k === 'data-move')?.[2];
    const attrs = pairs
      .filter(([, k]) => k !== 'data-move')
      .map(([, k, v]) => `${camel(k)}="${v}"`)
      .join(' ');
    // Look ahead: an element immediately closed becomes self-closing JSX.
    const rest = body.slice(re.lastIndex);
    const immediatelyClosed = new RegExp(`^\\s*</${tag}>`).exec(rest);
    if (tag === 'g' && !selfClosing && immediatelyClosed) {
      re.lastIndex += immediatelyClosed[0].length;
      continue;
    }
    const leaf = selfClosing || immediatelyClosed;
    if (move) {
      line(`<Move name="${move}">`);
      depth += 1;
    }
    if (leaf) {
      line(`<${Comp} ${attrs} />`);
      if (immediatelyClosed) re.lastIndex += immediatelyClosed[0].length;
      if (move) {
        depth -= 1;
        line('</Move>');
      }
      continue;
    }
    // A group that only marks what moves needs no `<G>` of its own.
    const g = tag !== 'g' || !move || attrs !== '';
    if (g) {
      line(`<${Comp}${attrs ? ' ' + attrs : ''}>`);
      depth += 1;
    }
    open.push({ g, move: Boolean(move) });
  }
  return out;
}

/** Drops the `transform` and `opacity` of each group that moves under one of `names`. */
function unpose(body, names) {
  return body.replace(/<g\b[^>]*\bdata-move="([^"]*)"[^>]*>/g, (tag, name) => (names.includes(name) ? tag.replace(/ (transform|opacity)="[^"]*"/g, '') : tag));
}

/** One component file for a scene entry, from its mockup's HTML. */
function portScene(scene, html) {
  const { source, name } = scene;
  // A frame's label is matched as written, not as a pattern.
  // One ending in ':' is the start of a label.
  const exact = scene.frame?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') ?? '[^"]*';
  const wanted = scene.frame?.endsWith(':') ? `${exact}[^"]*` : exact;
  const m = html.match(new RegExp(`<svg[^>]*viewBox="0 (?:0|-20) 366 (\\d+)"[^>]*aria-label="(${wanted})"[^>]*>([\\s\\S]*?)</svg>`));
  if (!m) throw new Error(`No scene SVG in ${source}.dc.html`);
  const [, height, fullLabel, rawBody] = m;
  // A scoreboard mockup's label ends in a sample score. Only the sentence about the picture is ported: the app
  // builds the score's sentence from strings.ts.
  const label = fullLabel.replace(/ (Scoreboard:|All out, India|India \d).*$/, '');
  const body = scene.unposed ? unpose(rawBody, scene.unposed) : rawBody;

  let pieces = [{ comp: `${name}Scene`, body }];
  if (scene.parts) {
    const { rest, parts } = splitParts(body);
    pieces = scene.parts.map((part) => {
      if (!parts[part]) throw new Error(`No data-part "${part}" in ${source}.dc.html`);
      return { comp: `${name}${part[0].toUpperCase()}${part.slice(1)}Scene`, body: parts[part] };
    });
    if (scene.rest) pieces.unshift({ comp: `${scene.rest}Scene`, body: rest });
  }

  const converted = pieces.map(({ comp, body }) => ({ comp, body, jsx: convert(body, '      ').join('\n') }));
  // From what is written: a group that only marks what moves leaves no `<G>` to import.
  const used = new Set(converted.flatMap(({ jsx }) => [...jsx.matchAll(/<([A-Z][a-zA-Z]*)/g)].map((t) => t[1])));
  used.delete('Move');
  const doc = `/** ${label} */\n`;
  const moves = (body) => body.includes('data-move=');
  const components = converted.map(
    ({ comp, body, jsx }) => `export function ${comp}(${moves(body) ? '{ Move = Still }: MoveProps' : ''}) {
  return (
    <>
${jsx}
    </>
  );
}
`,
  );
  return `${GENERATED_HEADER} from design/source/${source}.dc.html. Do not edit.
import { ${[...used].sort().join(', ')} } from 'react-native-svg';
${pieces.some(({ body }) => moves(body)) ? "\nimport { Still, type MoveProps } from '../move';\n" : ''}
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
  files.set('index.ts', `${GENERATED_HEADER}. Do not edit.\n${index.join('\n')}\n`);
  return files;
}

module.exports = { SCENES, portScenes, splitParts, staleFiles };
