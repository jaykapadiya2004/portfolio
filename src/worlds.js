import * as THREE from 'three';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import glyphs from './glyphs.json';
import { solid } from './materials.js';
import { ease, CHAPTER } from './path.js';

const font = new Font(glyphs);
let seed = 7;
const rnd = (a = 1, b) => { // seeded, so every visit is the same film
  seed = (seed * 16807) % 2147483647;
  const r = seed / 2147483647;
  return b === undefined ? r * a : a + r * (b - a);
};

function instances(geo, mat, list) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const data = new Float32Array(list.length * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((it, i) => {
    e.set(it.rx || 0, it.ry || 0, it.rz || 0);
    const s = it.s || [1, 1, 1];
    m.compose(new THREE.Vector3(...it.p), q.setFromEuler(e), new THREE.Vector3(...s));
    mesh.setMatrixAt(i, m);
    data.set(it.d || [rnd(), rnd(), rnd(), rnd()], i * 4);
  });
  mesh.geometry.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- monumental words ----------
const cap = glyphs.cap / glyphs.resolution;

function word(text, maxHeight, open) {
  const group = new THREE.Group(), letters = [];
  let x = 0;
  for (const ch of text) {
    const geo = new THREE.ExtrudeGeometry(font.generateShapes(ch, 1), { depth: .24, curveSegments: 10, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 });
    const w = glyphs.glyphs[ch].ha / glyphs.resolution;
    geo.translate(-w / 2, 0, -.12);
    const mesh = new THREE.Mesh(geo, solid());
    mesh.material.uniforms.uBase.value.set('#221b16');
    mesh.frustumCulled = false;
    letters.push({ mesh, home: x + w / 2 });
    x += w * (text.length > 7 ? 1.02 : 1.05);
    group.add(mesh);
  }
  letters.forEach((l) => { l.home -= x / 2; });
  // Fly-through words are centred on the gap the camera uses.
  const gate = text === 'JAY' ? letters[1].home : 0;
  letters.forEach((l) => { l.home -= gate; });
  group.userData = {
    fit(width) { group.scale.setScalar(Math.min(maxHeight / cap, width / x)); },
    update(enter, exit, t) {
      letters.forEach((l, i) => {
        const n = letters.length, k = (i + .5) / n - .5, m = l.mesh;
        const e = ease(Math.abs(k) * .8, Math.abs(k) * .8 + .6, enter);
        m.position.set(l.home, (e - 1) * 1.1, 0);
        m.rotation.set(0, 0, 0);
        open(m, ease(Math.abs(k) * .5, Math.abs(k) * .5 + .75, exit), k, i, t);
      });
    },
  };
  group.position.z = -50;
  return group;
}

const openings = {
  gate() {},
  part(m, a, k) { m.position.x += Math.sign(k) * a * 2.6; m.position.z += a * .5; m.rotation.y = -Math.sign(k) * a * 1.1; },
  lift(m, a, k) { m.position.y += a * (3.2 - Math.abs(k)); m.rotation.x = a * .5; },
  leave(m, a, k, i) { m.position.x += Math.sign(k) * a * (1.4 + (i % 3) * .8); m.position.z -= a * (i % 2) * 1.6; m.rotation.y = -Math.sign(k) * a * (1.2 + (i % 2) * .5); },
  sink(m, a) { m.position.y -= a * 1.15; m.rotation.x = -a * .25; },
  split(m, a, k, i) { m.position.y += (i % 2 ? 1 : -1) * a * 2.6; },
  blade(m, a, k) { m.rotation.y = a * Math.PI / 2; m.position.x += Math.sign(k) * a * .35; },
};

// ---------- the figure ----------
function figureGeometry() {
  const turn = (pts, n) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(16), n);
  // hooded coat to the knee, over legs in mid-stride
  const coat = turn([[.0, .42], [.33, .40], [.29, .75], [.22, 1.08], [.26, 1.32], [.25, 1.46], [.14, 1.56], [.135, 1.68], [.13, 1.80], [.0, 1.90]], 14);
  coat.scale(1, 1, .66);
  const leg = (x, z) => new THREE.CylinderGeometry(.085, .065, .5, 8).rotateX(z * .9).translate(x, .24, z);
  const arm = (s) => new THREE.CapsuleGeometry(.065, .52, 3, 8).rotateZ(s * .14).translate(s * .285, 1.12, 0);
  return mergeGeometries([coat, leg(-.12, .09), leg(.12, -.09), arm(-1), arm(1)]);
}

function figure(s = 1) {
  const m = new THREE.Mesh(figureGeometry(), solid({ vert: 'p.x += sin(uTime * 1.3 + p.y) * .012 * p.y; p.z -= smoothstep(1., .5, p.y) * step(.38, p.y) * .10 * (sin(uTime * .9) + 1.);' }));
  m.scale.setScalar(s);
  m.material.uniforms.uBase.value.set('#0b0908');
  return m;
}

// ---------- 1. chatbots: a conversation you walk through ----------
function chat() {
  const g = new THREE.Group(), W = 9.4, H = 4.4, r = 1.1;
  const s = new THREE.Shape();
  s.moveTo(-W / 2 + r, -H / 2);
  s.lineTo(-W / 2 - .9, -H / 2 - .55); // tail
  s.quadraticCurveTo(-W / 2, -H / 2 + .3, -W / 2, -H / 2 + r);
  s.lineTo(-W / 2, H / 2 - r); s.quadraticCurveTo(-W / 2, H / 2, -W / 2 + r, H / 2);
  s.lineTo(W / 2 - r, H / 2); s.quadraticCurveTo(W / 2, H / 2, W / 2, H / 2 - r);
  s.lineTo(W / 2, -H / 2 + r); s.quadraticCurveTo(W / 2, -H / 2, W / 2 - r, -H / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: .5, bevelSize: .1, bevelThickness: .1, bevelSegments: 3, curveSegments: 10 });
  const reply = geo.clone().scale(-1, 1, 1); // mirrored for the other speaker
  const idx = reply.attributes.position;
  for (let i = 0; i < idx.count; i += 3) for (const at of [reply.attributes.position, reply.attributes.normal]) {
    const a = [at.getX(i), at.getY(i), at.getZ(i)], b = [at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1)];
    at.setXYZ(i, ...b); at.setXYZ(i + 1, ...a);
  }
  // aData: x speaker, y order, z line count, w length of the last line
  const vert = `
    float near = smoothstep(62., 34., distance(cameraPosition.z, o.z));
    vG = near;
    float s1 = mix(.55, 1., near * near * (3. - 2. * near));
    p *= s1;
    shift.y = sin(uTime * .7 + aData.y * 1.9) * .28 - (1. - near) * 1.4;
    float hov = smoothstep(9., 0., distance(uPoint.xy, o.xy + vec2(0.,0.))) * smoothstep(30., 10., abs(uPoint.z - o.z));
    p = rotY((aData.x > .5 ? -.42 : .42) + hov * (aData.x > .5 ? .35 : -.35)) * p; n = rotY(aData.x > .5 ? -.42 : .42) * n;`;
  const frag = `
    float mine = step(.5, vD.x), face = step(.55, vL.z);
    vec2 q = vL.xy; float lines = 0.;
    for (float i = 0.; i < 3.; i++) {
      if (i >= vD.z) break;
      float full = (i > vD.z - 1.5) ? vD.w : 1.;
      float typed = clamp(vG * 5. - 1.6 - i, 0., 1.) * full;
      float y = 1.1 - i * 1.1;
      lines = max(lines, smoothstep(.27, .23, abs(q.y - y)) * step(-3.5, q.x) * step(q.x, -3.5 + 7. * typed));
    }
    base = mix(vec3(.03), uSun * .5, mine);
    glow = face * mix(uSun * (.05 + lines * .85), uSun * (.62 - lines * .52), mine) * (.25 + .75 * vG);`;
  const A = [], B = [];
  for (let i = 0; i < 16; i++) {
    const mine = i % 2;
    (mine ? B : A).push({ p: [(mine ? 1 : -1) * rnd(7.6, 10), rnd(3.6, 8.6), -56 - i * 5.6], d: [mine, i, 1 + Math.floor(rnd(1, 2.99)), rnd(.35, .8)] });
  }
  g.add(instances(geo, solid({ vert, frag }), A), instances(reply, solid({ vert, frag }), B));
  return g;
}

// ---------- 2. recommendations: a tunnel of choices, the right ones step forward ----------
function tunnel() {
  const list = [], rings = 30, n = 26;
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) {
    const a = (i + (j % 2) * .5) / n * Math.PI * 2, R = 13.5;
    list.push({ p: [Math.cos(a) * R, 8 + Math.sin(a) * R, -58 - j * 2.75], rz: a + Math.PI / 2, d: [rnd(), rnd(), a, j] });
  }
  const geo = new THREE.BoxGeometry(2.7, .35, 2.2);
  return instances(geo, solid({
    vert: `
      float pick = step(.935, aData.x);
      float near = smoothstep(52., 22., cameraPosition.z - o.z);
      float hov = smoothstep(6., 0., distance(uPoint, o));
      float out1 = pick * near * (3.6 + aData.y * 2.4) + hov * 1.6 + sin(uTime * .8 + aData.y * 6.3) * .12;
      vec3 inward = normalize(vec3(-cos(aData.z), -sin(aData.z), 0.));
      shift = inward * out1;
      p *= 1. + pick * near * .25;
      vG = max(pick * near, hov * .6);`,
    frag: `
      base = mix(uFog * .12, uSun * .4, vG);
      vec2 e = abs(vL.xz) / vec2(1.35, 1.1);
      glow = uSun * vG * (.55 + .9 * step(.9, max(e.x, e.y)));`,
  }), list);
}

// ---------- 3. churn: a crowd, some of them leaving ----------
function crowd() {
  const list = [];
  while (list.length < 620) {
    const x = rnd(-42, 42), z = rnd(-136, -56);
    if (Math.abs(x) < 2.4) continue;
    list.push({ p: [x, 0, z], ry: rnd(-.4, .4), s: Array(3).fill(rnd(1.05, 1.3)) });
  }
  return instances(figureGeometry(), solid({
    // Those going walk out sideways, then come back as the light reaches them.
    vert: `
      float going = step(.7, aData.x);
      float gone = going * smoothstep(.3, .5, uA) * (1. - smoothstep(.58, .82, uA + aData.w * .08));
      float dir = o.x > 0. ? 1. : -1.;
      shift.x = dir * gone * (9. + aData.y * 12.);
      shift.z = gone * (aData.z - .5) * 6.;
      shift.y = abs(sin(uTime * 4. + aData.y * 20.)) * .06 * step(.02, gone) * step(gone, .98);
      p.x += sin(uTime * 1.1 + aData.y * 20. + p.y) * .014 * p.y;
      float hov = smoothstep(7., 0., distance(uPoint.xz, o.xz + shift.xz));
      vG = max(hov, going * smoothstep(.6, .8, uA) );`,
    frag: `
      base = vec3(.028, .03, .034);
      glow = uSun * vG * smoothstep(1.5, 1.66, vL.y) * .95 + uSun * vG * smoothstep(.5, 1.5, vL.y) * .16;`,
  }), list);
}

// ---------- 4. pricing: a sea of price columns ----------
function sea() {
  const list = [];
  for (let z = 0; z < 54; z++) for (let x = -34; x <= 34; x++) list.push({ p: [x * 1.75, 0, -52 - z * 1.75], d: [rnd(), rnd(), 0, 0] });
  const geo = new THREE.BoxGeometry(1.5, 1, 1.5); geo.translate(0, .5, 0);
  return instances(geo, solid({
    vert: `
      float t = uTime * .55;
      float hgt = 3.6 + sin(o.x * .16 + t) * 1.5 + sin(o.z * .13 - t * 1.3) * 1.7 + noise(vec3(o.xz * .11, t * .6)) * 3.4 - 1.2;
      hgt += smoothstep(11., 0., distance(uPoint.xz, o.xz)) * 4.2;
      hgt += aData.x * .35;
      hgt *= smoothstep(0., 1., uA);
      hgt *= smoothstep(-50., -64., o.z - modelMatrix[3].z) * .8 + .2;
      p.y *= max(hgt, .02);
      vG = p.y; vL.y = position.y;`,
    frag: `
      float top = step(.5, vN.y);
      base = uFog * mix(.10, .4, smoothstep(1., 9., vG));
      float edge = step(.66, max(abs(vL.x), abs(vL.z)));
      glow = uSun * top * smoothstep(5.8, 9.5, vG) * (.35 + edge * .75);`,
  }), list);
}

// ---------- 5. fraud: identical rows, one that is not ----------
function rows() {
  const g = new THREE.Group(), list = [];
  for (let z = 0; z < 14; z++) for (let x = -7; x < 7; x++) {
    if (x === 0 && z >= 5 && z <= 9) continue; // open ground around the odd one
    list.push({ p: [x * 6.4 + 3.2, 0, -56 - z * 6], d: [x, z, 0, 0] });
  }
  const geo = new THREE.BoxGeometry(2.5, 8, 1.2, 1, 1, 1); geo.translate(0, 4, 0);
  const sweep = `float band = smoothstep(2.6, 0., abs(vW.z - uScan));`;
  const scan = { uScan: { value: 0 } };
  g.add(instances(geo, solid({
    head: 'uniform float uScan;', uniforms: scan,
    vert: `shift.y = smoothstep(8., 0., distance(uPoint.xz, o.xz)) * 1.1;`,
    frag: `${sweep}
      base = vec3(.035, .02, .02);
      float slot = step(.82, fract(vL.y * 1.25)) * step(abs(vL.x), .85) * step(.55, vL.z);
      glow = uSun * (slot * (.10 + band * .9) + band * .10);`,
  }), list));
  const slab = geo.clone().translate(0, -4, 0);
  slab.deleteAttribute('aData');
  const odd = new THREE.Mesh(slab, solid({
    head: 'uniform float uScan;', uniforms: scan,
    frag: `${sweep}
      base = vec3(.9, .82, .74);
      float slot = step(.82, fract(vL.y * 1.25 + .3)) * step(abs(vL.x), .85) * step(.55, abs(vL.z));
      glow = vec3(1., .9, .8) * (.30 + band * .3) * (1. - slot * .92);`,
  }));
  g.add(odd);
  g.userData.update = (f, t, z0) => {
    const a = ease(.36, .56, f);
    odd.position.set(3.9, 4 + a * 1.5 + Math.sin(t * .9) * .15 * a, -110);
    odd.rotation.set(0, a * (.65 + Math.sin(t * .35) * .3), a * .2);
    scan.uScan.value = z0 - 56 - ((t * 11) % 95);
  };
  return g;
}

// ---------- 6. vision: frames agree, the iris opens ----------
function vision() {
  const g = new THREE.Group(), frames = [];
  const sq = (s) => { const p = new THREE.Shape(); p.moveTo(-s, -s); p.lineTo(s, -s); p.lineTo(s, s); p.lineTo(-s, s); return p; };
  const shape = sq(6.6); shape.holes.push(sq(6.1));
  const fg = new THREE.ExtrudeGeometry(shape, { depth: .5, bevelEnabled: false });
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(fg, solid({ frag: 'base = vec3(.03); glow = uSun * uA * .1;' }));
    m.position.set(0, 8, -58 - i * 6.6);
    m.userData = { rz: rnd(-1.4, 1.4), rx: rnd(-.7, .7), ry: rnd(-.8, .8), x: rnd(-4, 4), y: rnd(-1, 4), i };
    frames.push(m); g.add(m);
  }
  const R = 15, N = 9, blades = [];
  const bg = new THREE.PlaneGeometry(34, 26); bg.translate(6, 13, 0);
  const clip = { uMid: { value: new THREE.Vector3() } };
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(bg, solid({
      side: THREE.DoubleSide, head: 'uniform vec3 uMid;', uniforms: clip,
      frag: `if (distance(vW.xy, uMid.xy) > 15.2) discard;
        base = vec3(.07); float edge = smoothstep(.22, .0, vL.y); glow = uSun * edge * .8 + uFog * smoothstep(3.5, 0., vL.y) * .12;`,
    }));
    m.position.z = -128 - i * .07;
    blades.push(m); g.add(m);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 1.2, 1.7, 20, 120), solid());
  ring.position.set(0, 8, -128); g.add(ring);
  g.userData.update = (f, t, z0) => {
    clip.uMid.value.set(0, 8, z0 - 128);
    frames.forEach((m) => {
      const d = m.userData, a = ease(.14 + d.i * .022, .3 + d.i * .022, f), w = 1 - a;
      m.rotation.set(d.rx * w, d.ry * w + Math.sin(t * .4 + d.i) * .1 * w, d.rz * w + a * d.i * .035);
      m.position.x = d.x * w; m.position.y = 8 + d.y * w;
      m.material.uniforms.uA.value = a;
    });
    const o = ease(.58, .84, f);
    blades.forEach((m, i) => {
      const a = i / N * Math.PI * 2 + o * 1.1, d = .15 + o * 15.5;
      m.position.x = Math.cos(a) * d; m.position.y = 8 + Math.sin(a) * d;
      m.rotation.z = a - Math.PI / 2;
    });
  };
  return g;
}

// ---------- 7. Repo Blueprint: scattered files become a fifteen-storey structure ----------
function tower() {
  const list = [];
  for (let y = 0; y < 15; y++) { // one storey per report section
    const w = y < 4 ? 3 : y < 9 ? 2 : 1, cut = y % 4 === 3;
    for (let x = -w; x <= w; x++) for (let z = -w; z <= w; z++) {
      if (cut && (Math.abs(x) === w || Math.abs(z) === w)) continue;
      if (!cut && w > 1 && Math.abs(x) < w && Math.abs(z) < w && y % 4) continue; // hollow core
      const cited = rnd() > .93 ? 1 : 0;
      list.push({ p: [x * 1.62, y * 1.24, z * 1.62], d: [rnd(), rnd(), y / 15, cited] });
    }
  }
  const geo = new THREE.BoxGeometry(1.52, 1.12, 1.52); geo.translate(0, .56, 0);
  return instances(geo, solid({
    vert: `
      float a = smoothstep(0., 1., clamp((uA - aData.z * .45 - aData.x * .12) / .42, 0., 1.));
      float w1 = 1. - a;
      vec3 far = vec3(sin(aData.x * 40.) * 24., 3. + aData.y * 22., cos(aData.x * 57.) * 17. + 4.);
      shift = (far - vec3(0., o.y, 0.)) * w1 + vec3(0., sin(uTime * .8 + aData.x * 30.) * .5 * w1, 0.);
      float r1 = w1 * (aData.x * 7. + uTime * .25), r2 = w1 * aData.y * 6.;
      p = rotY(r1) * rotX(r2) * p; n = rotY(r1) * rotX(r2) * n; vG = a;`,
    frag: `
      base = mix(vec3(.055, .05, .046), vec3(.62, .09, .015), vD.w);
      glow = vec3(.9, .16, .03) * vD.w * .35;`,
  }), list);
}

// ---------- 8. Dog-Vision: 120 tiles, one per breed; stand back and they are a dog ----------
const dog = [
  '...######...',
  '.EE##ww##EE.',
  'EEE##ww##EEE',
  'EEE#owwo#EEE',
  'EEE##ww##EEE',
  'EE.#wNNw#.EE',
  'EE.wwNNww.EE',
  '.E.wwwwww.E.',
  '....wTTw....',
  '.....TT.....',
];
const coat = '.E#woNT'; // background, ear, brown, white, eye, nose, tongue
const relief = [0, .7, 1.5, 2, 1.7, 2.8, 2.4];
function wall() {
  const list = [];
  dog.forEach((row, y) => [...row].forEach((c, x) => {
    const tone = coat.indexOf(c);
    list.push({ p: [(x - 5.5) * 2.05, 19.6 - y * 2.05, 0], d: [tone, rnd(), (x + y) / 20, relief[tone]] });
  }));
  return instances(new THREE.BoxGeometry(1.9, 1.9, .7), solid({
    vert: `
      float a = smoothstep(0., 1., clamp((uA - aData.z * .5) / .45, 0., 1.));
      float r1 = (1. - a) * 3.1416;
      p = rotY(r1) * p; n = rotY(r1) * n;
      p.z += a * aData.w + (1. - a) * aData.y * 5.;
      p.z += smoothstep(4.5, 0., distance(uPoint.xy, o.xy)) * 1.6 * step(abs(uPoint.z - o.z), 30.);
      vG = a;`,
    frag: `
      vec3 plain = vec3(.42, .39, .35), c = plain;
      if (vD.x > .5) c = vec3(.05, .025, .015);
      if (vD.x > 1.5) c = vec3(.36, .13, .04);
      if (vD.x > 2.5) c = vec3(.62, .58, .52);
      if (vD.x > 3.5) c = vec3(.01);
      if (vD.x > 5.5) c = vec3(.75, .1, .03);
      base = mix(plain, c, vG);
      glow = c * vG * (vD.x > 5.5 ? .4 : .08);`,
  }), list);
}

// ---------- 9. about: standing stones ----------
function stones() {
  const list = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, z = -22 - i * 4.4;
    list.push({ p: [side * rnd(13, 30), 0, z], ry: rnd(-.5, .5), rz: rnd(-.05, .05), s: [rnd(1.6, 4), rnd(9, 26), rnd(1.2, 2.4)] });
  }
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, .5, 0);
  return instances(geo, solid(), list);
}

// ---------- assembly ----------
const scenes = [
  { text: 'JAY', h: 17, open: 'gate' },
  { text: 'CHATBOTS', h: 9, open: 'part', make: chat },
  { text: 'RECOMMEND', h: 8, open: 'lift', make: tunnel },
  { text: 'CHURN', h: 11, open: 'leave', make: crowd },
  { text: 'PRICING', h: 9.5, open: 'sink', make: sea },
  { text: 'FRAUD', h: 11, open: 'split', make: rows },
  { text: 'VISION', h: 10.5, open: 'blade', make: vision },
  { make: tower, side: 1, at: [8.5, 0, -44] },
  { make: wall, side: -1, at: [-12, 0, -58] },
  { make: stones },
  {},
];

export function buildWorlds(scene) {
  const worlds = scenes.map((s, i) => {
    const group = new THREE.Group();
    group.position.z = -i * CHAPTER;
    let w = null, set = null;
    if (s.text) { w = word(s.text, s.h, openings[s.open]); group.add(w); }
    if (s.make) { set = s.make(); if (s.at) set.position.set(...s.at); group.add(set); }
    if (i === 0) { const f = figure(1.15); f.position.set(1.5, 0, -37); group.add(f); }
    if (i === 10) { const f = figure(1.9); f.position.set(0, 0, -38); group.add(f); }
    scene.add(group);
    return { group, w, set, side: s.side, at: s.at };
  });

  return {
    resize(portrait) {
      worlds.forEach(({ w, set, side, at }) => {
        w?.userData.fit(portrait ? 31 : 46);
        if (side) { set.position.x = portrait ? 0 : at[0]; set.scale.setScalar(portrait ? .66 : 1); }
      });
    },
    update(p, t) {
      worlds.forEach(({ group, w, set }, i) => {
        const f = p - i;
        group.visible = f > -.55 && f < 1.15;
        if (!group.visible) return;
        w?.userData.update(i ? ease(-.32, 0, f) : 1, ease(.05, .27, f), t);
        if (!set) return;
        if (set.userData.update) set.userData.update(f, t, group.position.z);
        else set.material && (set.material.uniforms.uA.value = i === 4 ? ease(.02, .3, f) : i === 7 ? ease(.0, .5, f) : i === 8 ? ease(-.02, .42, f) : f);
      });
    },
  };
}
