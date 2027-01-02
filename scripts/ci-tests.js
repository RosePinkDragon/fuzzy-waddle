// CI's unit test step (#134). With `--base=<ref>` (a pull request) it runs the tests related to the
// files changed since <ref>, following imports, plus every test that reads from disk, which imports
// can't show. Without a base, or on a change it can't follow, it runs the full suite.
// `--list` prints the chosen test files instead of running them.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');

// The first match wins. A file that matches nothing runs the full suite: package.json, the
// lockfile, jest config, .github/, tsconfig.json, app.config.ts, assets/ or a new kind of file.
const RULES = [
  // These change how tests are mocked or picked, wherever they sit.
  ['full', /(^|\/)__mocks__\/|^scripts\/ci-tests\.js$/],
  // Jest follows these through imports.
  ['related', /^(src|scripts|design)\/.*\.(ts|tsx|js|jsx|json)$/],
  // The rest of these folders is never imported. A test that reads one from disk runs anyway.
  ['skip', /\.md$|^(design|public|\.claude|\.vscode)\//],
  ['skip', /^(LICENSE|vercel\.json|eslint\.config\.js|commitlint\.config\.mjs)$/],
];

const READS_DISK = /(from\s+|(require(Actual)?|import)\(\s*)['"](node:)?fs(\/promises)?['"]/;

/**
 * Picks what to run. `changes` are `{ status, file }` from git (renames split into D and A), and
 * `diskTests` the files under __tests__ that read from disk.
 */
function chooseTests(changes, diskTests) {
  if (changes.length === 0) return { full: true, reason: 'no changed files found' };
  const related = [];
  for (const { status, file } of changes) {
    const rule = RULES.find(([, pattern]) => pattern.test(file))?.[0] ?? 'full';
    if (rule === 'full') return { full: true, reason: `${file} changed` };
    if (rule === 'skip') continue;
    // Jest can't follow the imports of a file that is gone.
    if (status === 'D') return { full: true, reason: `${file} was deleted or moved` };
    related.push(file);
  }
  return { full: false, files: [...new Set([...related, ...diskTests])] };
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);

function changedFiles(base) {
  // -z gives "status\0path\0" pairs, with no quoting of unusual paths.
  const fields = git('diff', '--name-status', '--no-renames', '-z', base);
  const changes = [];
  for (let i = 0; i < fields.length; i += 2) changes.push({ status: fields[i], file: fields[i + 1] });
  return changes;
}

function diskTests() {
  return git('ls-files', '-z').filter(
    (file) => /(^|\/)__tests__\/.*\.(ts|tsx)$/.test(file) && READS_DISK.test(fs.readFileSync(file, 'utf8')),
  );
}

function main(argv) {
  const base = argv.find((arg) => arg.startsWith('--base='))?.slice('--base='.length);
  let choice = { full: true, reason: 'no base to compare with' };
  if (base) {
    try {
      choice = chooseTests(changedFiles(base), diskTests());
    } catch (error) {
      choice = { full: true, reason: `could not read the changes (${error.message})` };
    }
  }
  console.log(
    choice.full
      ? `Running the full suite: ${choice.reason}.`
      : `Running the tests related to the changes since ${base}, and those that read from disk.`,
  );
  const args = ['test', '--', '--ci'];
  if (argv.includes('--list')) args.push('--listTests');
  if (!choice.full) args.push('--findRelatedTests', ...choice.files);
  process.exit(spawnSync('npm', args, { stdio: 'inherit' }).status ?? 1);
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { chooseTests, READS_DISK };
