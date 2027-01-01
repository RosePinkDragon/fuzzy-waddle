import { READS_DISK, chooseTests } from '../ci-tests';

const DISK = ['src/config/__tests__/webHead.test.ts'];
const changed = (...files: string[]) => files.map((file) => ({ status: 'M', file }));

describe('chooseTests', () => {
  it('passes changed source to Jest, with the tests that read from disk', () => {
    const files = ['src/game/config.ts', 'src/data/words/filmy.json', 'scripts/lib/wordSources.js'];
    expect(chooseTests(changed(...files), DISK)).toEqual({ full: false, files: [...files, ...DISK] });
  });

  it('follows the design files that tests import', () => {
    const file = 'design/source/KhanaUndoWin.tracks.js';
    expect(chooseTests(changed(file), DISK)).toEqual({ full: false, files: [file, ...DISK] });
  });

  it('leaves out files that are never imported', () => {
    const files = ['BRIEF.md', 'design/source/FilmyCalm.dc.html', 'public/index.html', 'vercel.json'];
    expect(chooseTests(changed(...files), DISK)).toEqual({ full: false, files: DISK });
  });

  it.each([
    'package.json',
    'package-lock.json',
    'jest.config.js',
    'jest.setup.ts',
    '__mocks__/react-native-reanimated.ts',
    'src/lib/__mocks__/storage.ts',
    '.github/workflows/ci.yml',
    'scripts/ci-tests.js',
    'tsconfig.json',
    'app.config.ts',
    'assets/images/brand-mark.png',
    'babel.config.js',
  ])('runs the full suite when %s changes', (file) => {
    expect(chooseTests(changed('src/game/config.ts', file), DISK)).toEqual({
      full: true,
      reason: `${file} changed`,
    });
  });

  it('runs the full suite when a source file is deleted or moved', () => {
    expect(chooseTests([{ status: 'D', file: 'src/lib/share.ts' }], DISK).full).toBe(true);
    expect(chooseTests([{ status: 'D', file: 'docs/old.md' }], DISK).full).toBe(false);
  });

  it('runs the full suite when no change is found', () => {
    expect(chooseTests([], DISK).full).toBe(true);
  });
});

describe('READS_DISK', () => {
  it.each([
    "import * as fs from 'fs';",
    "import { readFileSync } from 'node:fs';",
    "const fs = require('fs');",
    "jest.requireActual('fs/promises')",
  ])('matches %s', (line) => {
    expect(READS_DISK.test(line)).toBe(true);
  });

  it('ignores other modules', () => {
    expect(READS_DISK.test("import { fsm } from './fs';")).toBe(false);
  });
});
