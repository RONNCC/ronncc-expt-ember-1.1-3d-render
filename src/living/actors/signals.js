// Signals: fixed-time phase cycling of district.signals. Pure function of sim.t so the
// tape and any seek are deterministic. Exposes sim.signals[id] = {state, phase, tIn, cycle}.

import { WALKING } from '../district/walking.js';
import { createWalkSignals } from './signals-walk.js';

export const STATES = ['walk', 'dont', 'carGo', 'carStop'];

// Cars may proceed only in 'carGo'. A cycle without car states is a plain ped light:
// then its 'dont' phase is the car green.
export function carGreen(sig) {
  if (!sig) return true;
  return sig.hasCarStates ? sig.state === 'carGo' : sig.state === 'dont';
}

function phaseAt(cycle, period, t) {
  let u = ((t % period) + period) % period;
  for (let i = 0; i < cycle.length; i++) {
    if (u < cycle[i].dur || i === cycle.length - 1) return { phase: i, tIn: u };
    u -= cycle[i].dur;
  }
}

export function createSystem() {
  let defs = [];
  const update = (sim) => {
    for (const d of defs) {
      const { phase, tIn } = phaseAt(d.cycle, d.period, sim.t + d.offset);
      const s = sim.signals[d.id];
      s.phase = phase; s.tIn = tIn; s.state = d.cycle[phase].state;
    }
  };
  return {
    name: 'signals',
    kinds: ['signal'],
    init(sim, district) {
      sim.signals = sim.signals || {};
      defs = ((district && district.signals) || []).map((s) => ({
        id: s.id, pos: s.pos, cycle: s.cycle, offset: s.offset || 0,
        period: s.cycle.reduce((a, c) => a + c.dur, 0),
      }));
      for (const d of defs) {
        sim.signals[d.id] = { id: d.id, pos: d.pos, cycle: d.cycle, hasCarStates: d.cycle.some((c) => c.state === 'carGo'), state: d.cycle[0].state, phase: 0, tIn: 0 };
      }
      update(sim);
    },
    step(sim) { update(sim); },
    snapshot(sim) {
      return defs.map((d) => ({ id: d.id, kind: 'signal', pos: d.pos, quat: [0, 0, 0, 1], a: [STATES.indexOf(sim.signals[d.id].state), 0, 0, 0] }));
    },
  };
}

// View: pole with a car head (red/amber/green) and a ped head (red man / green man).
export function createView(THREE, district, meta) {
  if (WALKING) return createWalkSignals(THREE, district, meta, { STATES, carGreen });
  const group = new THREE.Group(); group.name = 'living.signals';
  const lamp = (c) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.6, metalness: 0.5 });
  const heads = new Map();
  for (const [id, info] of Object.entries((meta && meta.actors) || {})) {
    if (info.kind !== 'signal') continue;
    const def = ((district && district.signals) || []).find((s) => s.id === id);
    if (!def) continue;
    const g = new THREE.Group(); g.name = `signal.${id}`; g.position.set(def.pos[0], 0, def.pos[2]);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 8), poleMat); pole.position.y = 1.6; g.add(pole);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 0.25), poleMat); box.position.y = 2.9; g.add(box);
    const m = { red: lamp(0xff2a1a), amber: lamp(0xffa020), green: lamp(0x30ff70), pedRed: lamp(0xff3020), pedGreen: lamp(0x40ff80) };
    [['red', 3.2], ['amber', 2.9], ['green', 2.6]].forEach(([k, y]) => {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), m[k]); l.position.set(0, y, 0.13); g.add(l);
      const back = l.clone(); back.rotation.y = Math.PI; back.position.z = -0.13; g.add(back);
    });
    const pbox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.2), poleMat); pbox.position.set(0, 2.1, 0.12); g.add(pbox);
    [['pedRed', 2.22], ['pedGreen', 1.98]].forEach(([k, y]) => {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.18), m[k]); l.position.set(0, y, 0.23); g.add(l);
    });
    group.add(g);
    heads.set(id, { m, hasCarStates: def.cycle.some((c) => c.state === 'carGo') });
  }
  return {
    group,
    apply(stateMap) {
      for (const [id, { m, hasCarStates }] of heads) {
        const st = stateMap.get(id);
        if (!st) continue;
        const s = STATES[Math.round(st.a[0])];
        const go = carGreen({ state: s, hasCarStates });
        m.green.emissiveIntensity = go ? 3 : 0;
        m.amber.emissiveIntensity = s === 'carStop' ? 3 : 0;
        m.red.emissiveIntensity = !go && s !== 'carStop' ? 3 : 0;
        m.pedGreen.emissiveIntensity = s === 'walk' ? 3 : 0;
        m.pedRed.emissiveIntensity = s === 'walk' ? 0 : 3;
      }
    },
  };
}
