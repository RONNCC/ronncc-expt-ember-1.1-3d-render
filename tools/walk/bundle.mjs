// The walk as one HTML file that opens with a double click: no server, no network.
// Usage: node tools/walk/bundle.mjs <out.html>        needs src/living/node_modules, and esbuild on NODE_PATH
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const esbuild = createRequire(import.meta.url)('esbuild');

const ROOT = fileURLToPath(new URL('../../src/living/', import.meta.url)), OUT = path.resolve(process.argv[2] ?? 'out/walk.html');
const BASE = 'https://walk.invalid/'; // where the bundled files pretend to be; the shim below answers for it
const list = (d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => `./${d}/${f}`);
const modules = [...list('district'), ...list('actors'), './sim/tape.js', './skinned-peds.js'];
const files = [...fs.readdirSync(path.join(ROOT, 'assets')).filter((f) => f.endsWith('.glb') && f !== 'ped-rogue.glb' && f !== 'people-film.glb').map((f) => `assets/${f}`),
  ...fs.readdirSync(path.join(ROOT, 'assets/fonts')).filter((f) => f.endsWith('.woff2')).map((f) => `assets/fonts/${f}`), 'story/opening20.json',
  ...['harbour', 'crossing', 'map', 'tram'].map((s) => `shots/opening_${s}.json`)];
// The film's own 24 s, for the film cameras (fly-page.js): recorded here, ten samples a second.
const TAPE = 'out/opening20', tape = await (async () => {
  const sum = execFileSync(process.execPath, ['record.mjs', '--story', 'story/opening20.json', '--seconds', '24', '--out', 'out/bundle-film'], { cwd: ROOT }); if (!sum) throw new Error('no tape');
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/bundle-film.tape.json'))), bin = fs.readFileSync(path.join(ROOT, 'out/bundle-film.tape.bin')), row = bin.length / meta.frames, step = Math.round(meta.fps / 10);
  const rows = []; for (let f = 0; f < meta.frames; f += step) rows.push(bin.subarray(f * row, (f + 1) * row));
  return { json: JSON.stringify({ ...meta, fps: meta.fps / step, frames: rows.length }), bin: Buffer.concat(rows) };
})();
const MIME = { '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };

const entry = `
globalThis.__walkPage = true;
const files = ${JSON.stringify(Object.fromEntries(files.map((f) => [f, `data:${MIME[path.extname(f)]};base64,${fs.readFileSync(path.join(ROOT, f)).toString('base64')}`])))};
files['${TAPE}.tape.json'] = 'data:application/json;base64,${Buffer.from(tape.json).toString('base64')}'; files['${TAPE}.tape.bin'] = 'data:application/octet-stream;base64,${tape.bin.toString('base64')}';
const names = Object.keys(files), find = (u) => { const s = String(u?.url ?? u); return s.startsWith('data:') || s.startsWith('blob:') ? undefined : files[names.find((n) => s === n || s.endsWith('/' + n))]; }; // a Request has made the address a file:// one
const bytes = (d) => Uint8Array.from(atob(d.slice(d.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (u, o) => { const d = find(u); return d ? new Response(bytes(d), { headers: { 'Content-Type': d.slice(5, d.indexOf(';')) } }) : /^(data|blob):/.test(String(u?.url ?? u)) ? realFetch(u, o) : (globalThis.__missing = (globalThis.__missing ?? 0) + 1, new Response('', { status: 404 })); };
const Face = globalThis.FontFace;
globalThis.FontFace = class extends Face { constructor(n, src, d) { const m = /^url\\((.*)\\)$/.exec(src), f = m && find(m[1]); super(n, f ? bytes(f).buffer : src, d); } };
globalThis.__modules = { ${modules.map((m) => `${JSON.stringify(m)}: () => import(${JSON.stringify(m)})`).join(', ')} };
await import('./player.js');
`;
const plugin = { name: 'walk', setup(b) {
  b.onLoad({ filter: /\.js$/ }, (a) => {
    if (!a.path.startsWith(ROOT) || a.path.includes('node_modules')) return;
    const rel = path.relative(ROOT, a.path);
    let s = fs.readFileSync(a.path, 'utf8').replaceAll('import.meta.url', JSON.stringify(BASE + rel));
    if (rel === 'player.js') s = s.replace('return await import(path);', 'return await globalThis.__modules[path]();');
    if (rel === 'systems.js') s = s.replace("mod = await import(new URL(`${name}.js`, dir).href);", 'mod = await globalThis.__modules[`./actors/${name}.js`]();').replace("import(new URL(`${name}.js`, dir).href)", 'globalThis.__modules[`./actors/${name}.js`]()');
    return { contents: s, loader: 'js' };
  });
} };
const r = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'js' }, bundle: true, format: 'esm', minify: true, write: false, target: 'es2022', charset: 'utf8',
  external: ['node:*'], alias: { 'three/addons': path.join(ROOT, 'node_modules/three/examples/jsm') }, plugins: [plugin], logLevel: 'warning' });
const code = r.outputFiles[0].text;
if (/import\(new URL/.test(code)) throw new Error('a module is still loaded by address');
const html = fs.readFileSync(path.join(ROOT, 'walk.html'), 'utf8').replace(/<script type="importmap">[\s\S]*?<\/script>\n/, '').replace('<script>window.__walkPage = true;</script>\n', '')
  .replace('<script type="module" src="./player.js"></script>', () => `<script type="module">\n${code.replaceAll('</script', '<\\/script')}\n</script>`);
if (html.includes('./node_modules/') || !html.includes('<script type="module">\n')) throw new Error('walk.html has changed: fix the replacements');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(OUT, (html.length / 1e6).toFixed(1), 'MB');
