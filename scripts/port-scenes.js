#!/usr/bin/env node
/**
 * Ports the scene SVGs from design/source/*.dc.html into react-native-svg
 * components under src/themes/scenes/ported/. Run with:
 *
 *   npm run port-scenes
 *
 * The output is generated: edit the mockup (or the script), not the output.
 * The list of scene mockups and the conversion are in scripts/lib/portScenes.js.
 * Parts of a scene that follow game state (Tyohar's diyas and fuse) are left out
 * there and drawn by hand-written components instead.
 */
const fs = require('fs');
const path = require('path');

const { SCENES, portScenes, staleFiles } = require('./lib/portScenes');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'design/source');
const OUT = path.join(ROOT, 'src/themes/scenes/ported');

// Everything is built before anything is written, so a bad mockup leaves the folder as it was.
const files = portScenes((source) => fs.readFileSync(path.join(SRC, `${source}.dc.html`), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const stale = staleFiles(fs.readdirSync(OUT, { withFileTypes: true }), files, (name) => fs.readFileSync(path.join(OUT, name), 'utf8'));
for (const file of stale) fs.unlinkSync(path.join(OUT, file));
for (const [file, content] of files) fs.writeFileSync(path.join(OUT, file), content);
console.log(`Ported ${SCENES.length} scenes to ${path.relative(ROOT, OUT)}`);
