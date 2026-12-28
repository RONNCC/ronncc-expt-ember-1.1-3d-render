// What moves in the wind on foot: the swing of umbrellas stays small and settles, washing carries its weights, the back of the head is closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.__walkPage = true; globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); return /^(data|blob):/.test(u) ? realFetch(u) : new Response(fs.readFileSync(u)); };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const THREE = await import('three');
const { Swing, windNow, airAt, canopyShader, hang } = await import('../actors/cloth-wind.js');
const { loadPeople } = await import('../actors/people.js'), { periodClothes } = await import('../district/clothes-walk.js');

test('an umbrella swings, never far, and comes to rest', () => {
  const s = new Swing(); let most = 0, still = 0;
  for (let i = 0; i < 600; i++) { const t = i / 60, go = t > 1 && t < 5; windNow(t, { x: 1.2 * t, y: 0.4 * t }, 3.5, 1.5); s.step(t, go ? (t - 1) * 1.3 : t >= 5 ? 5.2 : 0, 0, t * 6, go ? 1 : 0); most = Math.max(most, Math.hypot(s.x, s.z)); if (t > 9) still = Math.max(still, Math.hypot(s.vx, s.vz)); assert.ok(Number.isFinite(s.x + s.z + s.nod)); }
  assert.ok(most > 0.01 && most < 0.19, `tilt ${most}`); assert.ok(still < 0.05, `still moving ${still}`);
  assert.ok(airAt(3, 4) > 0.2 && airAt(3, 4) < 2);
});
test('the shader pieces all find their place', () => {
  for (const f of [(s) => canopyShader(s, { lag: true }), (s) => canopyShader(s, { cloth: false }), hang]) {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; f(s);
    assert.ok(s.vertexShader.includes('uniform vec2 uBw') && s.uniforms.uBt && !/undefined|NaN/.test(s.vertexShader + s.fragmentShader));
  }
});
test('washing, awnings and lanterns hang: the line stays, the hem moves', async () => {
  for (const f of ['place-lanes', 'place-tramstreet', 'place-shops']) {
    const d = (await import(`../district/${f}.js`)).buildDistrict(THREE, { seed: 1723 }); let n = 0, far = 0;
    d.group.traverse((o) => { const a = o.geometry?.attributes.sway; if (!a) return; for (const q of a.array) { const v = q > 1.5 ? q - 2 : q; assert.ok(v >= -1 && v <= 1); // 2 more: a stiff thing
      if (v) n++; far = Math.max(far, v); } });
    assert.ok(n > 50 && far > 0.05, `${f}: ${n} corners move, ${far}`);
  }
});
test('no skin shows through the hair behind, and the neckline has its fringe', async () => {
  const pack = periodClothes(await loadPeople(new URL('../assets/people.glb', import.meta.url).pathname));
  for (const look of ['office', 'hoodie', 'cook', 'elder', 'cardigan', 'auntie', 'pupil', 'child']) for (const lod of ['near', 'far']) {
    const g = pack.geo[`${look}_${lod}`], n = g.attributes.position.count; if (pack.draped) assert.ok(look === 'child' || pack.looks[look].hairs >= 2 && pack.geo[`${look}_h0`].index.count > 300, look); // its haircuts have an under-cap down to the nape
    else assert.ok(g.userData.fringe?.size === 124, look);
    assert.equal(g.userData.base.length, 3 * n); for (const v of g.index.array) assert.ok(v < n); assert.ok(g.attributes.position.array.every(Number.isFinite));
  }
});
