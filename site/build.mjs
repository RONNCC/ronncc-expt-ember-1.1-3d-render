// Builds the static GitHub Pages site into site/dist. Runs inside the pagesviewer image (see build.sh):
//   /repo = repo checkout (read-only), /deps/node_modules = src/living deps installed from its package.json.
// Output: index.html, living/ (player + recorded tape), world3d/ (legacy film set), importmaps on pinned jsDelivr URLs.
import { cp, readFile, readdir, rm, writeFile, symlink } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const REPO = '/repo', DEPS = '/deps/node_modules', DIST = `${REPO}/site/dist`, CDN = 'https://cdn.jsdelivr.net/npm/';
const version = async (pkg) => JSON.parse(await readFile(`${DEPS}/${pkg}/package.json`, 'utf8')).version;

// ./node_modules/<pkg>/<path> -> jsDelivr <pkg>@<installed version>/<path> (versions resolved from src/living/package.json ranges).
async function cdnImportmap(html) {
  const pins = {};
  for (const [, pkg] of html.matchAll(/\.\/node_modules\/((?:@[^/"]+\/)?[^/"]+)\//g)) pins[pkg] ??= await version(pkg);
  return { html: html.replace(/\.\/node_modules\/((?:@[^/"]+\/)?[^/"]+)\//g, (_, pkg) => `${CDN}${pkg}@${pins[pkg]}/`), pins };
}

for (const f of await readdir(DIST)) await rm(`${DIST}/${f}`, { recursive: true, force: true }); // DIST is a bind mount: clear, don't remove
const skip = (src) => !/\/(node_modules|out|test)(\/|$)/.test(src) && !/\.(mp4|png|glb)$/.test(src);
await cp(`${REPO}/src/living`, `${DIST}/living`, { recursive: true, filter: skip });
await cp(`${REPO}/archive/src/world3d`, `${DIST}/world3d`, { recursive: true, filter: (s) => skip(s) && !/\/fonts(\/|$)/.test(s) });
await cp(`${REPO}/site/index.html`, `${DIST}/index.html`);
await cp(`${REPO}/site/living-extras.js`, `${DIST}/living/living-extras.js`);
await cp(`${REPO}/site/sim-bench.html`, `${DIST}/living/sim-bench.html`);
await writeFile(`${DIST}/.nojekyll`, '');

// Shot list for the living viewer's dropdown.
const shots = (await readdir(`${DIST}/living/shots`)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
await writeFile(`${DIST}/living/shots/index.json`, JSON.stringify(shots));

const allPins = {};
for (const [file, extra] of [['living/living.html', '<script type="module" src="./living-extras.js"></script>\n'], ['living/sim-bench.html', ''], ['world3d/scene.html', '']]) {
  const { html, pins } = await cdnImportmap(await readFile(`${DIST}/${file}`, 'utf8'));
  if (html.includes('./node_modules/')) throw new Error(`${file}: unrewritten node_modules path`);
  Object.assign(allPins, pins);
  await writeFile(`${DIST}/${file}`, html + extra);
}

// Prebaked tapes (option b in README): record in node from the same sources, so the tapes always match the shipped code.
const work = '/tmp/living-rec';
await rm(work, { recursive: true, force: true });
await cp(`${REPO}/src/living`, work, { recursive: true, filter: skip });
await symlink(DEPS, `${work}/node_modules`);
const record = (name, ...args) => execFileSync('node', ['record.mjs', '--out', `${DIST}/living/out/${name}`, ...args], { cwd: work, encoding: 'utf8' }).trim();
const log = record('m1');
const sha = /sha256=(\w+)/.exec(log)[1];
console.log(record('opening20', '--story', 'story/opening20.json'));
const commit = execFileSync('git', ['-c', 'safe.directory=*', '-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
await writeFile(`${DIST}/build.json`, JSON.stringify({ commit, tapeSha256: sha, pins: allPins, built: new Date().toISOString() }, null, 1));
console.log(log);
console.log('pins', allPins, 'commit', commit);
