// Walking only: traffic lights one can stand under. The posts, boards, housings and hoods are part of the street (signalPosts, called by
// district/crossing.js, merged with it); the lamps are the view of actors/signals.js, one set to every head, all lit by the same state.
// A head for cars faces the cars that must stop at it, one for people faces across the stripes. A pair of heads less than a metre apart shares the car's post.
const FACE = { 'sig.main.car': [[-1, 0], [1, 0], [-1, 0], [1, 0]], 'sig.main.ped': [[0, 1], [0, -1], [0, 1], [0, -1]], 'sig.side.car': [[0, -1], [0, 1]], 'sig.side.ped': [[1, 0], [-1, 0]], 'sig.tram.car': [[-1, 0]], 'sig.tram.ped': [[0, -1], [0, 1]] };
const CAR = 3.2, PED = 2.32, LENS = [0.33, 0, -0.33]; // middles of the heads above the ground; red, amber, green from the middle

function heads(signals) { // every head: which signal, where its post stands, which way it looks
  const cars = signals.filter((s) => s.kind === 'car').flatMap((s) => s.heads);
  return signals.flatMap((s) => s.heads.map(([x, , z], i) => { const on = s.kind === 'ped' && cars.find((c) => Math.hypot(c[0] - x, c[2] - z) < 1); return { s, car: s.kind === 'car', x: on ? on[0] : x, z: on ? on[2] : z, own: !on, f: FACE[s.id]?.[i] ?? [0, 1] }; }));
}

export function signalPosts(B, std, signals) {
  const post = std('signal.post', 0x59645c, { roughness: 0.42, metalness: 0.25 }), black = std('signal.board', 0x15191a, { roughness: 0.5 }), shell = std('signal.shell', 0x55665c, { roughness: 0.45 }), white = std('signal.edge', 0xb9bbb0, { roughness: 0.6 }), yellow = std('signal.button', 0xb08a2c, { roughness: 0.5 });
  for (const h of heads(signals)) {
    const [fx, fz] = h.f, ry = Math.atan2(fx, fz), at = (m, u, y, d, w, hh, t, rx = 0) => B.box(m, h.x + fz * u + fx * d, y, h.z - fx * u + fz * d, w, hh, t, ry, rx); // u to the right seen from behind the head, d towards those who look at it
    if (h.own) {
      const top = h.car ? CAR + 0.72 : PED + 0.5; B.cyl(post, h.x, top / 2, h.z, 0.055, top); B.cyl(post, h.x, 0.16, h.z, 0.1, 0.32); B.cyl(post, h.x, 0.35, h.z, 0.075, 0.06); B.sphere(post, h.x, top, h.z, 0.065, 0.04, 0.065);
      B.cyl(white, h.x, 1.5, h.z, 0.058, 0.09); B.box(shell, h.x, 0.75, h.z, 0.16, 0.24, 0.16); // a band, the door to the wires
    }
    if (h.car) {
      at(black, 0, CAR, 0.27, 0.54, 1.3, 0.025); for (const e of [-1, 1]) { at(white, e * 0.262, CAR, 0.27, 0.03, 1.32, 0.034); at(white, 0, CAR + e * 0.645, 0.27, 0.54, 0.03, 0.034); }
      at(post, 0, CAR, 0.25, 0.5, 1.26, 0.014); at(shell, 0, CAR, 0.17, 0.3, 1.04, 0.18); for (const y of [-0.17, 0.17]) at(black, 0, CAR + y, 0.165, 0.315, 0.016, 0.19); for (const y of LENS) at(shell, 0, CAR + y, 0.075, 0.2, 0.2, 0.03); // three boxes on one another, each with its lid at the back
      for (const y of [-0.44, 0.44]) at(post, 0, CAR + y, 0.04, 0.07, 0.05, 0.12);
      for (const y of LENS) { at(black, 0, CAR + y + 0.125, 0.375, 0.27, 0.016, 0.2, 0.12); for (const e of [-1, 1]) at(black, e * 0.13, CAR + y + 0.045, 0.355, 0.016, 0.16, 0.16); }
    } else {
      at(shell, 0, PED, 0.17, 0.32, 0.64, 0.2); at(black, 0, PED, 0.275, 0.3, 0.6, 0.012); at(black, 0, PED, 0.165, 0.33, 0.014, 0.21); at(post, 0, PED + 0.2, 0.05, 0.06, 0.05, 0.1); at(post, 0, PED - 0.2, 0.05, 0.06, 0.05, 0.1);
      for (const y of [0.15, -0.15]) { at(black, 0, PED + y + 0.135, 0.34, 0.3, 0.014, 0.14, 0.1); for (const e of [-1, 1]) at(black, e * 0.145, PED + y + 0.02, 0.33, 0.014, 0.23, 0.11); }
      at(yellow, 0, 1.12, 0.09, 0.12, 0.24, 0.09); at(black, 0, 1.14, 0.138, 0.05, 0.05, 0.012); // the button
    }
  }
}

export function createWalkSignals(THREE, district, meta, { STATES, carGreen }) {
  const group = new THREE.Group(); group.name = 'living.signals'; const lamp = (c) => new THREE.MeshStandardMaterial({ color: 0x0c0e0e, emissive: c, emissiveIntensity: 0, roughness: 0.4 }), sets = new Map();
  const all = (district?.signals ?? []).filter((s) => meta?.actors?.[s.id]?.kind === 'signal');
  for (const s of all) sets.set(s.id, { m: { red: lamp(0xff2a1a), amber: lamp(0xffa020), green: lamp(0x30ff90), dont: lamp(0xff3020), go: lamp(0x40ffa0) }, hasCarStates: s.cycle.some((c) => c.state === 'carGo') });
  const round = new THREE.CircleGeometry(0.1, 16), man = new THREE.ShapeGeometry([body(THREE, 0.02), head(THREE)]), walks = new THREE.ShapeGeometry([body(THREE, 0.075), head(THREE)]);
  for (const h of heads(all)) {
    const { m } = sets.get(h.s.id), g = new THREE.Group(); g.name = `signal.${h.s.id}`; g.position.set(h.x, 0, h.z); g.rotation.y = Math.atan2(h.f[0], h.f[1]); group.add(g);
    const put = (geo, mat, y, d) => { const o = new THREE.Mesh(geo, mat); o.position.set(0, y, d); g.add(o); };
    if (h.car) ['red', 'amber', 'green'].forEach((k, i) => put(round, m[k], CAR + LENS[i], 0.29)); else { put(man, m.dont, PED + 0.15, 0.285); put(walks, m.go, PED - 0.15, 0.285); }
  }
  return {
    group,
    apply(stateMap) {
      for (const [id, { m, hasCarStates }] of sets) {
        const st = stateMap.get(id); if (!st) continue; const s = STATES[Math.round(st.a[0])], go = carGreen({ state: s, hasCarStates });
        m.green.emissiveIntensity = go ? 3 : 0; m.amber.emissiveIntensity = 0; m.red.emissiveIntensity = go ? 0 : 3; m.go.emissiveIntensity = s === 'walk' ? 2.4 : 0; m.dont.emissiveIntensity = s === 'walk' ? 0 : 2.4;
      }
    },
  };
}
function head(THREE) { const s = new THREE.Shape(); s.absarc(0, 0.088, 0.02, 0, Math.PI * 2); return s; }
function body(THREE, w) { // a little man: standing, or with his feet apart
  const s = new THREE.Shape(); [[-0.036, 0.06], [-0.044, -0.01], [-0.022, -0.012], [-w - 0.012, -0.108], [-w + 0.016, -0.108], [0, -0.04], [w - 0.016, -0.108], [w + 0.012, -0.108], [0.022, -0.012], [0.044, -0.01], [0.036, 0.06]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s;
}
