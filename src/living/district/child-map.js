// Child holding the treasure map at the west edge of the plaza tree planter. Always-on, no lights, no visibility gating.
// drawMap and the sheet folds are copied from src/world3d/props3d.js (legacy film set, untouched; Pages ships district/ only).
// Local frame: origin = paper centre, +z = reader/camera side, ground at y = -0.8.

function seededRand(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function drawMap(ctx, W, H) {
  const rnd = seededRand(1723);
  ctx.fillStyle = '#CFC7B4'; ctx.fillRect(0, 0, W, H);
  // mottled aged paper
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${120 + rnd() * 60 | 0},${105 + rnd() * 45 | 0},${70 + rnd() * 35 | 0},${0.05 + rnd() * 0.08})`;
    ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 4 + rnd() * 26, 3 + rnd() * 14, rnd() * 3, 0, 7); ctx.fill();
  }
  // shadowed lower-right wash
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,244,210,0.16)'); g.addColorStop(0.65, 'rgba(90,85,60,0.06)'); g.addColorStop(1, 'rgba(70,68,48,0.22)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const ink = '#2E2A24';
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // torn/darkened edges
  ctx.strokeStyle = 'rgba(90,75,50,0.55)'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, W - 8, H - 8);

  // sea waves bottom-left + left edge
  ctx.strokeStyle = '#33555C'; ctx.lineWidth = 3;
  for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) {
    const x = 26 + i * 30 + (r % 2) * 12, y = H - 34 - r * 22;
    ctx.beginPath(); ctx.arc(x, y, 11, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }

  // junk (left, no sun disc)
  // hull
  ctx.fillStyle = '#6E4A2E'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(58, 262); ctx.lineTo(238, 262); ctx.lineTo(210, 300); ctx.lineTo(88, 300); ctx.closePath(); ctx.fill(); ctx.stroke();
  // masts + sails
  ctx.strokeStyle = '#3A2C1C'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(118, 262); ctx.lineTo(118, 158); ctx.moveTo(182, 262); ctx.lineTo(182, 172); ctx.stroke();
  ctx.fillStyle = '#9E4A38';
  ctx.beginPath(); ctx.moveTo(122, 166); ctx.lineTo(170, 196); ctx.lineTo(122, 226); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(122, 230); ctx.lineTo(164, 252); ctx.lineTo(122, 256); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(186, 180); ctx.lineTo(226, 206); ctx.lineTo(186, 232); ctx.closePath(); ctx.fill();
  // battened junk sails: horizontal battens across each sail
  ctx.strokeStyle = '#C9BFA4'; ctx.lineWidth = 2.5;
  for (const y of [180, 196, 212]) { ctx.beginPath(); ctx.moveTo(122, y); ctx.lineTo(122 + Math.abs(y - 166) * 1.2, y + 5); ctx.stroke(); }
  for (const y of [194, 210]) { ctx.beginPath(); ctx.moveTo(186, y); ctx.lineTo(186 + (y - 180) * 1.3, y + 4); ctx.stroke(); }
  ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke(); // outline last path only roughly

  // dotted path: sea -> shop -> tree (the twelve steps)
  ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.setLineDash([2, 9]);
  ctx.beginPath(); ctx.moveTo(120, 430);
  ctx.bezierCurveTo(280, 380, 360, 470, 470, 400);
  ctx.bezierCurveTo(580, 340, 660, 420, 760, 430); ctx.stroke();
  ctx.setLineDash([]);
  // 12 step ticks along lower path
  ctx.fillStyle = ink;
  for (let i = 0; i < 12; i++) {
    const x = 150 + i * 52, y = 492 - Math.sin(i / 11 * Math.PI) * 26;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12 + (i % 2) * 0.2);
    ctx.fillRect(-9, -3, 18, 5); ctx.restore();
  }

  // hills + row of three buildings (shoreline, west of shop)
  ctx.strokeStyle = '#5A6E46'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(20, 420); ctx.quadraticCurveTo(220, 340, 420, 410); ctx.quadraticCurveTo(640, 350, 1010, 415); ctx.stroke();
  ctx.fillStyle = '#C9BFA4';
  for (const bx of [250, 310, 370]) {
    ctx.fillRect(bx, 372, 44, 40); ctx.strokeRect(bx, 372, 44, 40);
    ctx.beginPath(); ctx.moveTo(bx - 5, 374); ctx.lineTo(bx + 22, 354); ctx.lineTo(bx + 49, 374); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 2;
  for (const bx of [250, 310, 370]) ctx.strokeRect(bx + 16, 388, 12, 24);
  // Daddy's shop: centre clock building
  ctx.fillStyle = '#D8CFB8'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
  ctx.fillRect(420, 250, 150, 150); ctx.strokeRect(420, 250, 150, 150);
  ctx.beginPath(); ctx.moveTo(408, 252); ctx.lineTo(495, 196); ctx.lineTo(582, 252); ctx.closePath();
  ctx.fillStyle = '#7A5A40'; ctx.fill(); ctx.stroke();
  // clock face on building
  ctx.fillStyle = '#EFE3C8'; ctx.beginPath(); ctx.arc(495, 305, 34, 0, 7); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(495, 305, 34, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(495, 305); ctx.lineTo(495, 284); ctx.moveTo(495, 305); ctx.lineTo(510, 312); ctx.stroke();
  // door + windows
  ctx.fillStyle = '#4A3A28'; ctx.fillRect(478, 352, 34, 48);
  ctx.fillStyle = '#E8C88A'; ctx.fillRect(434, 330, 30, 34); ctx.fillRect(526, 330, 30, 34);
  ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.strokeRect(434, 330, 30, 34); ctx.strokeRect(526, 330, 30, 34);

  // big tree (right)
  const tx = 800, ty = 300;
  ctx.strokeStyle = '#4A3A26'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(tx, ty + 150); ctx.bezierCurveTo(tx - 14, ty + 60, tx + 10, ty + 10, tx - 6, ty - 60); ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(tx - 4, ty + 20); ctx.quadraticCurveTo(tx - 60, ty - 30, tx - 86, ty - 52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx - 2, ty - 10); ctx.quadraticCurveTo(tx + 66, ty - 56, tx + 92, ty - 78); ctx.stroke();
  // roots
  ctx.lineWidth = 5;
  for (const dx of [-52, -26, 0, 28, 54]) { ctx.beginPath(); ctx.moveTo(tx, ty + 142); ctx.quadraticCurveTo(tx + dx * 0.5, ty + 160, tx + dx, ty + 166); ctx.stroke(); }
  // canopy blobs
  const rnd2 = seededRand(77);
  for (let i = 0; i < 46; i++) {
    const a = rnd2() * Math.PI * 2, r = rnd2() * 118;
    const x = tx + Math.cos(a) * r * 1.15, y = ty - 92 + Math.sin(a) * r * 0.62;
    ctx.fillStyle = `rgba(${74 + rnd2() * 30 | 0},${96 + rnd2() * 30 | 0},${58 + rnd2() * 24 | 0},0.9)`;
    ctx.beginPath(); ctx.ellipse(x, y, 20 + rnd2() * 26, 14 + rnd2() * 18, rnd2() * 3, 0, 7); ctx.fill();
  }
  // red X at roots
  ctx.strokeStyle = '#C0272D'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(tx - 34, ty + 128); ctx.lineTo(tx + 34, ty + 182); ctx.moveTo(tx + 34, ty + 128); ctx.lineTo(tx - 34, ty + 182); ctx.stroke();

  // footprint trail L->R across middle
  ctx.fillStyle = ink;
  for (let i = 0; i < 11; i++) {
    const x = 190 + i * 56, y = 350 + Math.sin(i * 1.4) * 22 + (i % 2 ? 12 : -12);
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.5 + (i % 2) * 0.35);
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 13, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1, -16, 4.5, 5, 0, 0, 7); ctx.fill(); ctx.restore();
  }

  // stick figures: father + child by shop, child by tree
  function stick(x, y, s, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y - 26 * s, 8 * s, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 18 * s); ctx.lineTo(x, y + 8 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 10 * s); ctx.lineTo(x - 13 * s, y + 2 * s); ctx.moveTo(x, y - 10 * s); ctx.lineTo(x + 13 * s, y + 2 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 8 * s); ctx.lineTo(x - 11 * s, y + 30 * s); ctx.moveTo(x, y + 8 * s); ctx.lineTo(x + 11 * s, y + 30 * s); ctx.stroke();
  }
  stick(402, 384, 1, ink); stick(428, 394, 0.62, ink);
  stick(716, 452, 0.62, ink);

  // hand lettering
  ctx.fillStyle = ink; ctx.textAlign = 'center';
  ctx.font = 'italic 44px "Segoe Print","Comic Sans MS",cursive';
  ctx.fillText('Twelve steps from the sea', W / 2, 64);
  ctx.font = 'italic 34px "Segoe Print","Comic Sans MS",cursive';
  ctx.fillText("Daddy's shop", 495, 478);
  // arrow shop label -> building
  ctx.strokeStyle = ink; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(495, 462); ctx.lineTo(495, 408); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(486, 414); ctx.lineTo(495, 404); ctx.lineTo(504, 414); ctx.stroke();
  ctx.font = 'italic 44px "Segoe Print","Comic Sans MS",cursive';
  ctx.fillText('Under the big tree', W / 2, 600);
  ctx.font = 'italic 32px "Segoe Print","Comic Sans MS",cursive';
  ctx.textAlign = 'right';
  ctx.fillText('Mei, age 7', W - 36, H - 30);
  ctx.textAlign = 'left';
  ctx.font = 'italic 26px "Segoe Print","Comic Sans MS",cursive';
  ctx.fillText('the sea', 40, H - 126);

  // fold creases at thirds (dark line + light offset)
  for (const fx of [W / 3, (2 * W) / 3]) {
    ctx.strokeStyle = 'rgba(80,70,45,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx + (rnd() - 0.5) * 14, H); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,230,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx + 4, 0); ctx.lineTo(fx + 4 + (rnd() - 0.5) * 14, H); ctx.stroke();
  }
  // horizontal fold
  ctx.strokeStyle = 'rgba(80,70,45,0.22)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, H * 0.55); ctx.lineTo(W, H * 0.52); ctx.stroke();
}
export function buildChildMap(THREE) {
  const group = new THREE.Group(); group.name = 'childMap';
  group.position.set(39.1, 0.95, 43.8);
  const std = (name, color, o) => new THREE.MeshStandardMaterial({ name: `childMap.${name}`, color, roughness: 0.9, ...o });
  const teal = std('teal', 0x1e3438), skin = std('skin', 0xc99674), hair = std('hair', 0x17110d),
    wood = std('wood', 0x3a2418), metal = std('metal', 0x2e3436, { roughness: 0.5, metalness: 0.6 }),
    glow = std('glow', 0xfff2cc, { emissive: 0xffd98a, emissiveIntensity: 2.4, roughness: 0.4 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.name = mat.name; m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true; group.add(m); return m;
  };
  const limb = (from, to, r, mat) => {
    const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a);
    const m = add(new THREE.CapsuleGeometry(r, d.length(), 4, 10), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  const ball = (r, mat, x, y, z) => add(new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // sheet: legacy 2.0 x 1.32 creased map, scaled to 0.70 x 0.44 and tipped slightly toward the reader
  const sheet = new THREE.PlaneGeometry(2.0, 1.32, 56, 36);
  sheet.rotateX(-Math.PI / 2);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = 0.012 * Math.sin(x * 7.3 + z * 3.1) + 0.008 * Math.sin(z * 11.7 - x * 4.2);
    // fold ridges at thirds (x = -0.333, +0.333 in local sheet coords scaled)
    y += 0.018 * Math.exp(-Math.pow((x + 0.333) * 14, 2)) + 0.016 * Math.exp(-Math.pow((x - 0.333) * 14, 2));
    y += 0.010 * Math.exp(-Math.pow((z - 0.05) * 12, 2));
    // curled corners/edges up
    const ex = Math.max(0, Math.abs(x) - 0.86) / 0.14, ez = Math.max(0, Math.abs(z) - 0.54) / 0.12;
    y += (ex * ex + ez * ez) * 0.035;
    p.setY(i, y);
  }
  sheet.scale(0.35, 0.35, 0.44 / 1.32);
  sheet.computeVertexNormals();
  const paper = std('paper', 0xcfc7b4, { roughness: 0.95, side: THREE.DoubleSide });
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 680;
    drawMap(cv.getContext('2d'), cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    // shortcut: warm self-glow stands in for the lantern's light (a district Light turns off the player's neon spill)
    Object.assign(paper, { map: tex, emissiveMap: tex });
    paper.color.set(0xffffff); paper.emissive.set(0xffd9a0); paper.emissiveIntensity = 0.22;
  }
  add(sheet, paper).rotation.x = 0.14;

  // stool, lap and legs
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20), wood, 0, -0.455, -0.39);
  for (const x of [-0.1, 0.1]) for (const z of [-0.49, -0.29]) box(0.035, 0.32, 0.035, wood, x, -0.64, z);
  for (const s of [-1, 1]) {
    limb([0.08 * s, -0.36, -0.38], [0.11 * s, -0.36, -0.09], 0.065, teal);
    limb([0.11 * s, -0.38, -0.07], [0.12 * s, -0.73, -0.05], 0.048, teal);
    box(0.1, 0.07, 0.17, hair, 0.12 * s, -0.765, -0.01);
  }
  // torso, neck, head bent over the map
  limb([0, -0.31, -0.39], [0, -0.01, -0.36], 0.115, teal);
  limb([0, 0.08, -0.355], [0, 0.15, -0.335], 0.042, skin);
  ball(0.125, skin, 0, 0.25, -0.315);
  ball(0.137, hair, 0, 0.29, -0.345);
  for (const s of [-1, 1]) {
    ball(0.055, hair, 0.11 * s, 0.22, -0.33); // bob
    ball(0.013, hair, 0.042 * s, 0.225, -0.198); // eyes, looking down
    // arm and hand: palm under the side edge, thumb on top
    limb([0.14 * s, 0.01, -0.36], [0.37 * s, -0.11, -0.23], 0.047, teal);
    limb([0.37 * s, -0.11, -0.23], [0.385 * s, -0.04, -0.045], 0.038, teal);
    ball(0.04, skin, 0.362 * s, -0.026, 0.005).scale.set(1, 0.55, 1.2);
    limb([0.37 * s, 0, 0.015], [0.322 * s, 0.03, 0.035], 0.012, skin);
  }

  // small lantern on a crate, west of the child
  box(0.22, 0.34, 0.22, wood, -0.56, -0.63, -0.18);
  add(new THREE.CylinderGeometry(0.075, 0.085, 0.035, 16), metal, -0.56, -0.443, -0.18);
  ball(0.055, glow, -0.56, -0.36, -0.18).scale.set(1, 1.3, 1);
  for (const dx of [-0.062, 0.062]) box(0.012, 0.17, 0.012, metal, -0.56 + dx, -0.342, -0.18);
  add(new THREE.ConeGeometry(0.095, 0.07, 16), metal, -0.56, -0.222, -0.18);
  return group;
}
