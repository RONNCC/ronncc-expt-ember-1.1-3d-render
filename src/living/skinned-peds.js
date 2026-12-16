// skinned-peds.js — skinned ped-rogue.glb clones driven from tape state, for export-gltf.mjs --skinned.
// One SkeletonUtils clone + one AnimationMixer per tape ped (41 bones each), clip picked by speed and
// phase-offset by the tape's walk phase so feet do not sync. The exporter bakes every bone node per frame.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const SCALE = 1.13; // ped-rogue head top 1.5 m -> 1.7 m procedural ped
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // asset faces -Z, tape quat turns +Z
const TAU = Math.PI * 2;

export async function createSkinnedPeds(reader, url = './assets/ped-rogue.glb') {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const ids = reader.ids.filter((id) => reader.tape.meta.actors[id]?.kind === 'ped');
  const group = new THREE.Group();
  group.name = 'skinned_peds';
  const peds = ids.map((id) => {
    const root = cloneSkinned(gltf.scene);
    root.name = `skinned_${id}`;
    root.scale.setScalar(SCALE);
    const mixer = new THREE.AnimationMixer(root);
    group.add(root);
    return { id, root, mixer, actions: Object.fromEntries(gltf.animations.map((c) => [c.name, mixer.clipAction(c)])), clip: null };
  });

  // seek-safe: state and mixer time are pure functions of tape time t
  function apply(t) {
    const state = reader.at(t);
    for (const p of peds) {
      const st = state.get(p.id);
      p.root.visible = !!st;
      if (!st) continue;
      p.root.position.fromArray(st.pos);
      p.root.quaternion.fromArray(st.quat).multiply(FLIP);
      const [phase, speed] = st.a;
      const name = speed < 0.15 ? 'idle' : speed < 1.6 ? 'walk' : 'run';
      if (p.clip !== name) { if (p.clip) p.actions[p.clip].stop(); p.clip = name; p.actions[name].play(); }
      const act = p.actions[name];
      act.time = (((phase % TAU) + TAU) % TAU) / TAU * act.getClip().duration; // phase wraps at PHASE_WRAP (2π multiple), can be negative
      p.mixer.update(0);
    }
  }
  return { group, apply, count: peds.length };
}
