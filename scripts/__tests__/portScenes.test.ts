/** @jest-environment node */
/// <reference types="node" />
/** #188: the port script's list, its data-part groups, and that ported/ matches the mockups. */
import * as fs from 'fs';
import * as path from 'path';

import { SCENES, portScenes, splitParts } from '../lib/portScenes';

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'src/themes/scenes/ported');
const read = (source: string) => fs.readFileSync(path.join(ROOT, `design/source/${source}.dc.html`), 'utf8');

describe('port-scenes', () => {
  it('ports listed scene mockups only, not whole screens or motion notes', () => {
    const listed = SCENES.map((s) => s.source);
    for (const source of ['FilmyStageMotion', 'FilmyFailBeat', 'FilmyStages700', 'CharacterSheet', 'LastLifePulse', 'Modes-Home']) {
      expect(listed).not.toContain(source);
    }
    expect(() => portScenes(() => '<div>no art</div>')).toThrow('No scene SVG');
  });

  it('matches what is in ported/, with nothing extra', () => {
    const files = portScenes(read);
    expect(fs.readdirSync(OUT).sort()).toEqual([...files.keys()].sort());
    for (const [file, content] of files) expect(fs.readFileSync(path.join(OUT, file), 'utf8')).toBe(content);
  });

  it('splits data-part groups out, keeping the groups around them', () => {
    const body =
      '<g transform="t"><rect></rect><g data-part="hero"><g transform="u"><path></path></g></g><circle></circle><g data-part="hero"><line></line></g></g>';
    expect(splitParts(body)).toEqual({
      rest: '<g transform="t"><rect></rect><circle></circle></g>',
      parts: { hero: '<g transform="t"><g transform="u"><path></path></g><line></line></g>' },
    });
  });

  it('refuses a part inside a part, an unclosed one and a missing one', () => {
    expect(() => splitParts('<g data-part="a"><g data-part="b"></g></g>')).toThrow('is inside');
    expect(() => splitParts('<g data-part="a"><path></path>')).toThrow('never closed');
    const bare = '<svg viewBox="0 0 366 200" aria-label="x"><rect></rect></svg>';
    expect(() => portScenes(() => bare)).toThrow('No data-part');
  });

  it('drops the data-part attribute from the output', () => {
    for (const content of portScenes(read).values()) expect(content).not.toMatch(/data-?[pP]art="/);
  });

  // Only the calm mockup exports these, so an edit to them elsewhere would never reach the app.
  it('has one backdrop and one cliff across the four stage mockups', () => {
    const still = (source: string) => {
      const { rest, parts } = splitParts(/<svg[^>]*viewBox="0 0 366 200"[^>]*>([\s\S]*?)<\/svg>/.exec(read(source))![1]);
      return { rest: rest.trim(), cliff: parts.cliff };
    };
    const calm = still('FilmyCalm');
    for (const source of ['FilmyUneasy', 'FilmyDanger', 'FilmyLastLife']) expect(still(source)).toEqual(calm);
  });
});
