// props3d.js — S3/S12 treasure-map table, S7 pocket-watch macro.
// Canonical export: build (single export, no aliases).
// Anchors: { 'shop.mapProp': mapProp } only; watches live in refs (watchL/watchR/watches).
// refs: mapSheet, lampLight, lampBulb, watchL, watchR, watches, priceTag, focusBlend {value}.
// focusBlend.value: 0 = left watch sharp, 1 = right watch sharp (rack 42.0-43.5s);
//   integrator/camera owns the DOF veil from this — builders do no post FX.
// No CJK glyphs needed (map/dials English); canvas uses generic cursive/serif fallbacks.

let T3 = null; // set by build (integrator patch: helper used bare THREE)
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T3.CanvasTexture(c);
  t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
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

function dialTex(kind) {
  return canvasTex(512, 512, (ctx, W, H) => {
    const cx = 256, cy = 256, R = 248;
    ctx.fillStyle = kind === 'dark' ? '#22392F' : '#EFE3C8';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // inner ring
    ctx.strokeStyle = kind === 'dark' ? '#C9A848' : '#8A6E38'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, R - 14, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R - 52, 0, 7); ctx.lineWidth = 2; ctx.stroke();
    // ticks + numerals (10:09 fixed, no ticking)
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
      ctx.strokeStyle = kind === 'dark' ? '#C9A848' : '#3A2E1C'; ctx.lineWidth = big ? 6 : 2;
      const r1 = R - 30, r0 = r1 - (big ? 26 : 12);
      ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); ctx.lineTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1); ctx.stroke();
    }
    ctx.fillStyle = kind === 'dark' ? '#C9A848' : '#3A2E1C';
    ctx.font = 'bold 52px Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let n = 1; n <= 12; n++) {
      const a = (n / 12) * Math.PI * 2;
      ctx.fillText(String(n), cx + Math.sin(a) * (R - 92), cy - Math.cos(a) * (R - 92));
    }
    // brand
    ctx.font = 'bold 30px Georgia,serif';
    ctx.fillText('WING KEE', cx, cy - 74);
    ctx.font = '24px Georgia,serif';
    ctx.fillText('HONG KONG', cx, cy + 84);
    // subdial at 6
    const sx = cx, sy = cy + R * 0.46;
    ctx.strokeStyle = kind === 'dark' ? '#C9A848' : '#8A6E38'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, sy, 52, 0, 7); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 26, sy - 30); ctx.stroke();
    // hands: dark 8:42, light/gold 10:09
    const hh = kind === 'dark' ? 8 : 10, mm = kind === 'dark' ? 42 : 9;
    const hourA = ((hh + mm / 60) / 12) * Math.PI * 2, minA = (mm / 60) * Math.PI * 2;
    ctx.strokeStyle = kind === 'dark' ? '#E8D9A8' : '#241B0E'; ctx.lineCap = 'round';
    ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(hourA) * 120, cy - Math.cos(hourA) * 120); ctx.stroke();
    ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(minA) * 178, cy - Math.cos(minA) * 178); ctx.stroke();
    ctx.fillStyle = kind === 'dark' ? '#C9A848' : '#241B0E';
    ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 7); ctx.fill();
  });
}

function priceTagTex() {
  return canvasTex(256, 128, (ctx, W, H) => {
    ctx.fillStyle = '#E8DCC0'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8A6E38'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.fillStyle = '#3A2E1C'; ctx.font = 'bold 52px Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('No. 631', W / 2, H / 2 + 2);
  });
}

export function build(THREE, scene, R) { T3 = THREE;
  const group = new THREE.Group(); group.name = 'props3d';
  scene.add(group);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const darkWood = std({ color: 0x3A2418, roughness: 0.85, metalness: 0.05 });
  const refs = { focusBlend: { value: 0 } };

  // ---------- map table scene @ shop.mapProp [11.8,1.05,47.4] ----------
  const mapProp = new THREE.Group(); mapProp.name = 'mapProp';
  mapProp.position.set(11.8, 1.05, 47.4); group.add(mapProp);

  // table slab under fabric
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 2.6), std({ color: 0x2A1D12, roughness: 0.9 }));
  table.position.set(0, -0.10, 0); table.receiveShadow = true; mapProp.add(table);
  for (const lx of [-1.65, 1.65]) for (const lz of [-1.15, 1.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.91, 0.09), darkWood);
    leg.position.set(lx, -0.60, lz); leg.castShadow = true; leg.receiveShadow = true; mapProp.add(leg);
  }

  // dark teal fabric (crumple-free, slight edge droop via plane segments)
  const fabricGeo = new THREE.PlaneGeometry(3.35, 2.35, 24, 16);
  fabricGeo.rotateX(-Math.PI / 2);
  {
    const p = fabricGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const edge = Math.max(Math.abs(x) / 1.675, Math.abs(z) / 1.175);
      p.setY(i, edge > 0.92 ? -(edge - 0.92) * 0.55 : 0.004 * Math.sin(x * 9 + z * 7));
    }
    fabricGeo.computeVertexNormals();
  }
  const fabric = new THREE.Mesh(fabricGeo, std({ color: 0x1E3438, roughness: 1 }));
  fabric.position.y = -0.045; fabric.receiveShadow = true; mapProp.add(fabric);

  // crumpled map sheet
  const mapGeo = new THREE.PlaneGeometry(2.0, 1.32, 56, 36);
  mapGeo.rotateX(-Math.PI / 2);
  {
    const p = mapGeo.attributes.position;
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
    mapGeo.computeVertexNormals();
  }
  const mapSheet = new THREE.Mesh(mapGeo, std({ map: canvasTex(1024, 680, drawMap), roughness: 0.95, side: THREE.DoubleSide }));
  // rotation.y=0: text upright from south-side S3/S12 cameras.
  mapSheet.position.y = -0.02; mapSheet.rotation.y = 0; mapSheet.receiveShadow = true;
  mapProp.add(mapSheet); refs.mapSheet = mapSheet;

  // desk lamp, upper-left of map (northwest), warm cone shade
  const lamp = new THREE.Group(); lamp.position.set(-1.45, -0.05, -0.85); mapProp.add(lamp);
  const lampMetal = std({ color: 0x1E3438, roughness: 0.45, metalness: 0.7 });
  const lbase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.05, 24), lampMetal);
  lbase.position.y = 0.025; lamp.add(lbase);
  const armMat = lampMetal;
  const seg = (from, to, r) => {
    const d = new THREE.Vector3().subVectors(to, from), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), armMat);
    m.position.copy(from).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    lamp.add(m); return m;
  };
  const p0 = new THREE.Vector3(0, 0.05, 0), p1 = new THREE.Vector3(0.28, 0.62, 0.18), p2 = new THREE.Vector3(0.72, 0.72, 0.52);
  seg(p0, p1, 0.022); seg(p1, p2, 0.02);
  for (const p of [p0, p1]) { const j = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), armMat); j.position.copy(p); lamp.add(j); }
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.21, 0.26, 24, 1, true),
    std({ color: 0x1E3438, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide, emissive: 0x442200, emissiveIntensity: 0.25 }));
  shade.position.copy(p2);
  // aim shade opening (-Y) along local dir lamp->map centre; bulb sits on same axis
  const lampDir = new THREE.Vector3(1.45, 0.05, 0.85).sub(p2).normalize();
  shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), lampDir);
  lamp.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12),
    std({ color: 0xFFF2CC, emissive: 0xFFD98A, emissiveIntensity: 3.2, roughness: 0.4 }));
  bulb.position.copy(p2).addScaledVector(lampDir, 0.10); lamp.add(bulb); refs.lampBulb = bulb;
  const lampLight = new THREE.PointLight(0xF0BA7B, 14, 9, 1.9);
  lampLight.position.copy(bulb.position); lamp.add(lampLight); refs.lampLight = lampLight;

  // pencil beside map
  const pencil = new THREE.Group(); pencil.position.set(-1.5, -0.03, 1.02); pencil.rotation.y = 0.7; mapProp.add(pencil);
  const pbody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), std({ color: 0xC9862A, roughness: 0.7 }));
  pbody.rotation.z = Math.PI / 2; pencil.add(pbody);
  const ptip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 10), std({ color: 0xE8D0A8, roughness: 0.8 }));
  ptip.rotation.z = -Math.PI / 2; ptip.position.x = 0.20; pencil.add(ptip);

  // ---------- pocket watches macro (S7) ----------
  // Pad top y=1.2, z=50.8, aligned shop.displayWindow [15,1.6,51]; watches at z=50.6.
  const watches = new THREE.Group(); watches.name = 'watches';
  watches.position.set(16.08, 1.2, 52.35); group.add(watches); refs.watches = watches; // collision fix: south of facade/glow/annex slabs (was z50.8 behind all three)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 1.05), std({ color: 0x3A2418, roughness: 1 }));
  pad.position.y = -0.035; pad.castShadow = true; pad.receiveShadow = true; watches.add(pad);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.13, 0.95), darkWood);
  counter.position.y = -0.635; counter.castShadow = true; counter.receiveShadow = true; watches.add(counter);
  // shelf-wall segment at z=47.6 (local -3.2) replacing flat backdrop: shelves, drawers, bottles
  const shelfWall = new THREE.Group(); shelfWall.position.set(0, 0, -3.2); watches.add(shelfWall);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.06), std({ color: 0x4A3220, roughness: 0.95 }));
  wall.position.y = 0.9; wall.receiveShadow = true; shelfWall.add(wall);
  for (const sy of [0.35, 1.05]) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.22), darkWood);
    sh.position.set(0, sy, 0.14); shelfWall.add(sh);
  }
  for (const dx of [-0.8, 0, 0.8]) {
    const dr = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.16), std({ color: 0x5A3D24, roughness: 0.8 }));
    dr.position.set(dx, 0.12, 0.11); shelfWall.add(dr);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), std({ color: 0xC9A848, metalness: 0.8, roughness: 0.4 }));
    knob.position.set(dx, 0.12, 0.21); shelfWall.add(knob);
  }
  const bottleCols = [0x2E4A3A, 0x6E3A2A, 0x2A3A55, 0x7A5A28];
  for (const [bi, bx] of [-0.9, -0.35, 0.2, 0.75].entries()) {
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.18, 12), std({ color: bottleCols[bi], roughness: 0.25 }));
    bot.position.set(bx, 1.17, 0.14); shelfWall.add(bot);
  }
  function makeWatch({ radius, caseColor, caseMetal, dialKind }) {
    const g = new THREE.Group();
    const caseMat = std({ color: caseColor, roughness: 0.32, metalness: caseMetal });
    const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, radius * 0.22, 48), caseMat);
    caseMesh.rotation.x = Math.PI / 2; g.add(caseMesh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, radius * 0.055, 12, 48), caseMat);
    rim.position.z = radius * 0.10; g.add(rim);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.93, 48),
      std({ map: dialTex(dialKind), roughness: 0.55, metalness: 0.05 }));
    dial.position.z = radius * 0.115; g.add(dial);
    const capR = radius * 0.93 / Math.sin(0.45);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(capR, 48, 16, 0, Math.PI * 2, 0, 0.45),
      new THREE.MeshPhysicalMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.10, roughness: 0.08, metalness: 0 }));
    glass.rotation.x = Math.PI / 2;
    glass.position.z = radius * 0.12 - capR * Math.cos(0.45); g.add(glass);
    // crown + bow ring (kept small, chain will not dominate)
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, radius * 0.12, 12), caseMat);
    crown.rotation.z = Math.PI / 2; crown.position.set(0, radius * 1.04, 0); g.add(crown);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.16, radius * 0.16, radius * 0.10), caseMat);
    stem.position.set(0, radius * 0.99, 0); g.add(stem);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.20, radius * 0.035, 10, 32), caseMat);
    bow.position.set(0, radius * 1.30, 0); g.add(bow);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  // stand unrotated; base bottom y=0 = pad top exactly. Only watch tilt subgroup rotates.
  function watchStand(radius, centerY) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.72, 0.05, 28), darkWood);
    base.position.y = 0.025; g.add(base);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, centerY, 0.05), darkWood);
    post.position.set(0, centerY / 2 + 0.03, -radius * 0.28); post.rotation.x = 0.18; g.add(post);
    for (const s of [-1, 1]) {
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.045, radius * 0.5, 0.045), darkWood);
      prong.position.set(s * radius * 0.55, centerY - radius * 0.72, radius * 0.06); prong.rotation.x = -0.3; g.add(prong);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  // chain on pad XZ plane from bow; side swapped per critique (L:+1, R:-1)
  function makeChain(radius, caseColor, caseMetal, side, bow) {
    const r = radius, s = side;
    const pts = [
      bow.clone(),
      new THREE.Vector3(s * r * 0.9, bow.y * 0.5, bow.z - r * 0.15),
      new THREE.Vector3(s * r * 1.45, 0.03, bow.z - r * 0.35),
      new THREE.Vector3(s * r * 1.8, 0.02, bow.z + r * 0.45),
      new THREE.Vector3(s * r * 1.25, 0.02, bow.z + r * 0.95),
    ];
    const chain = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r * 0.022, 6),
      std({ color: caseColor, roughness: 0.35, metalness: caseMetal }));
    chain.castShadow = true;
    return chain;
  }
  // watchL: dark dial, smaller, sharp at S7 start. watchR: gold/cream, larger+closer.
  function placeWatch(name, lx, radius, opts, chainSide) {
    const outer = new THREE.Group(); outer.name = name;
    outer.position.set(lx, 0, -0.2); watches.add(outer);
    outer.add(watchStand(radius, 0.46));
    const tilt = new THREE.Group(); tilt.position.y = 0.46; tilt.rotation.x = -0.30;
    tilt.add(makeWatch({ radius, ...opts })); outer.add(tilt);
    const bow = new THREE.Vector3(0, radius * 1.42, 0).applyEuler(tilt.rotation).add(tilt.position);
    outer.add(makeChain(radius, opts.caseColor, opts.caseMetal, chainSide, bow));
    return outer;
  }
  const watchL = placeWatch('watchL', -0.34, 0.28, { caseColor: 0xC8CCD0, caseMetal: 0.9, dialKind: 'dark' }, 1);
  const watchR = placeWatch('watchR', 0.35, 0.42, { caseColor: 0xD5BB96, caseMetal: 0.92, dialKind: 'light' }, -1);
  // price tag bottom-right of gold watch
  const priceTag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.012),
    std({ map: priceTagTex(), roughness: 0.9 }));
  priceTag.position.set(0.82, 0.07, -0.02); priceTag.rotation.set(-0.9, 0.12, 0.06);
  priceTag.castShadow = true; watches.add(priceTag); refs.priceTag = priceTag;
  const tagString = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.78, 0.16, -0.06), new THREE.Vector3(0.6, 0.06, -0.12), new THREE.Vector3(0.42, 0.03, -0.2),
    ]), 20, 0.006, 6), std({ color: 0x8A6E38, roughness: 0.9 }));
  watches.add(tagString);

  refs.watchL = watchL; refs.watchR = watchR; refs.mapProp = mapProp;

  function update(t) {
    // S7 rack focus 42.0 -> 43.5 left->right; integrator reads refs.focusBlend.
    const s = Math.min(1, Math.max(0, (t - 42.0) / 1.5));
    mapProp.visible = ((t - 13.5) * (19.5 - t) >= 0) || ((t - 61.5) * (65 - t) >= 0);
    refs.lampLight.visible = mapProp.visible;
    watches.visible = (t - 41) * (44.267 - t) >= 0;
    refs.focusBlend.value = s * s * (3 - 2 * s);
  }
  update(0);

  return {
    group,
    update,
    anchors: { 'shop.mapProp': mapProp },
    refs,
  };
}
