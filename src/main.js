import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { air, skyMaterial, floorShader, gradeShader } from './materials.js';
import { buildWorlds } from './worlds.js';
import { keys, sample, ease, clamp01, step, glide } from './path.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// fog, overhead, disc | disc azimuth, elevation, radius | fog density, light shafts
const looks = [
  ['#b23a10', '#160503', '#ffcf8f', 0, .13, .15, .0072, .8],
  ['#0c5558', '#010e10', '#c4fff0', .15, .2, .06, .0090, .9],
  ['#5d6a12', '#0a0d02', '#f1ffb0', -.13, .1, .075, .0090, .7],
  ['#34516e', '#050a11', '#e2f0ff', .16, .17, .05, .0095, 1],
  ['#b06c08', '#1a0c00', '#ffeaa6', -.17, .02, .17, .0088, .6],
  ['#8f0812', '#120002', '#ff8d74', .06, .15, .1, .0092, .7],
  ['#6f6a61', '#1d1b18', '#fff6e6', 0, .0, .13, .0095, .7],
  ['#cfc8b9', '#a39c8d', '#fff8ea', -.5, .34, .05, .0056, 0],
  ['#cfc8b9', '#a39c8d', '#fff8ea', .55, .34, .05, .0042, 0],
  ['#cfc8b9', '#a39c8d', '#fff8ea', .16, .2, .08, .0070, 0],
  ['#c4440f', '#1b0603', '#ffd596', 0, .135, .152, .0066, .6],
].map(([fog, high, sun, ...n]) => ({ fog: new THREE.Color(fog), high: new THREE.Color(high), sun: new THREE.Color(sun), n }));

// ---------- page: scroll position to film position ----------
const chapters = $$('[data-chapter]');
const copies = chapters.map((c) => $('.copy', c));
let spans = [];
const measure = () => { spans = chapters.map((c) => [c.offsetTop, c.offsetHeight]); };
function filmPosition() {
  const y = scrollY;
  let i = spans.length - 1;
  while (i > 0 && y < spans[i][0]) i--;
  return i + clamp01((y - spans[i][0]) / spans[i][1]);
}

const fades = chapters.map((c) => c.dataset.fade.split(' ').map(Number)); // in from, in to, out from, out to
const marks = $$('.horizon a'), disc = $('.horizon .disc'), shade = $('.shade');
let current = -1, under = '';
function paintPage(p, dark) {
  let most = 0, lead = copies[0];
  copies.forEach((el, i) => {
    const f = p - i, [a, b, c, d] = fades[i];
    const k = ease(a, b, f) * (1 - ease(c, d, f));
    if (el._k === k) return void (k > most && (most = k, lead = el));
    el._k = k;
    el.style.setProperty('--k', k.toFixed(4));
    el.style.setProperty('--out', ease(c, d, f).toFixed(4));
    el.classList.toggle('live', k > .02);
    if (k > most) { most = k; lead = el; }
  });
  shade.style.opacity = most.toFixed(3);
  const tall = lead.matches('.project, .about');
  if (most > .02) { shade.dataset.side = lead.dataset.side; shade.classList.toggle('tall', tall); }
  const pale = p > 6.85 && p < 9.88;
  if (root.classList.contains('pale') !== pale) root.classList.toggle('pale', pale);
  // Text sits on the darkest colour of its own scene
  const c = pale ? '214 207 193' : dark.clone().convertLinearToSRGB().multiplyScalar(255).toArray().map(Math.round).join(' ');
  if (c !== under) root.style.setProperty('--under', under = c);
  disc.style.transform = `translateX(${clamp01(p / (chapters.length - .5)) * disc.parentElement.clientWidth}px)`;
  const at = Math.min(Math.floor(p + .12), chapters.length - 1);
  if (at !== current) { current = at; marks.forEach((m, i) => (i === at ? m.setAttribute('aria-current', 'true') : m.removeAttribute('aria-current'))); }
  return most * (tall ? .25 : .13); // how far the picture should make room on a tall screen
}

// A link reached with Tab may belong to a chapter that is not on screen yet: go there.
copies.forEach((el, i) => el.addEventListener('focusin', (e) => {
  if (!e.target.matches(':focus-visible') || el._k > .9) return;
  // after the browser's own scroll to the focused link, which stops too early
  setTimeout(() => scrollTo({ top: spans[i][0] + spans[i][1] * (fades[i][1] + .04), behavior: 'instant' }), 60);
}));

const menu = $('.menu'), menuBtn = $('.menu-btn');
const setMenu = (open) => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', open); };
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
menu.addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
let tap = false; // a finger, with no menu or text selection for the tap to dismiss
addEventListener('pointerdown', (e) => {
  tap = e.pointerType === 'touch' && menu.hidden && getSelection().isCollapsed;
  if (!menu.hidden && !e.target.closest('.menu, .menu-btn')) setMenu(false);
});

// Touch: tap the right half for the next scene, the left half for the one before.
let flight = null; // { to, at }, then from, speed and time once the film picks it up
const land = (p) => { const i = Math.min(Math.floor(p), spans.length - 1); scrollTo({ top: spans[i][0] + (p - i) * spans[i][1], behavior: 'instant' }); };
// On main, not document: iOS only sends taps on plain text to a listener below body
$('main').addEventListener('click', (e) => {
  if (!tap || e.target.closest('a, button') || !root.classList.contains('ready') || root.classList.contains('no-film')) return;
  if (flight && e.timeStamp - flight.at < 700) return; // an accidental double tap
  const stops = chapters.map((c, i) => i + ($('.mark', c)?.offsetTop ?? 0) / spans[i][1]);
  const i = step(stops, flight ? flight.to : filmPosition(), e.clientX < innerWidth / 2 ? -1 : 1);
  if (i < 0) return;
  if (calm.matches) land(stops[i]); else flight = { to: stops[i], at: e.timeStamp };
});
// A swipe, a key or a link takes over from the flight
for (const type of ['pointercancel', 'keydown', 'wheel']) addEventListener(type, () => { flight = null; }, { passive: true });
addEventListener('click', (e) => { if (e.target.closest('a')) flight = null; }, true);

$('.copy-mail').addEventListener('click', async (e) => {
  const b = e.currentTarget, mail = b.dataset.mail;
  try { await navigator.clipboard.writeText(mail); b.textContent = 'Email copied'; }
  catch { b.textContent = mail; } // clipboard blocked: show it so it can be selected
  setTimeout(() => { b.textContent = 'Copy my email'; }, 4000);
});

let still = calm.matches; // ambient motion off
const pause = $('.pause');
const showPause = () => { pause.textContent = still ? 'Play motion' : 'Pause motion'; };
pause.addEventListener('click', () => { still = !still; showPause(); });
showPause();

// ---------- film ----------
function start() {
  const canvas = $('#film');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the grade pass encodes
  const small = Math.min(innerWidth, innerHeight) < 600;
  let ratio = Math.min(devicePixelRatio, small ? 1.6 : 1.5);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, .1, 420);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMaterial);
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  const floor = new Reflector(new THREE.PlaneGeometry(700, 700), { shader: floorShader, textureWidth: 1024, textureHeight: 640, multisample: 2, clipBias: .003 });
  floor.rotation.x = -Math.PI / 2;
  Object.assign(floor.material.uniforms, air);
  const mirrorPass = floor.onBeforeRender;
  const setMirror = (on) => { floor.material.uniforms.uMirror.value = on ? 1 : 0; floor.onBeforeRender = on ? mirrorPass : () => {}; };
  setMirror(!small);
  scene.add(floor);

  // Ash in the air, wrapped around the camera so it never runs out
  const N = small ? 500 : 1300, seeds = new Float32Array(N * 3).map(Math.random);
  const dustGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { ...air, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; uniform vec3 uSunDir; varying float vA;
      void main(){ vec3 box = vec3(46., 24., 60.);
        vec3 p = position * box + vec3(uTime * .5, uTime * .22 + sin(uTime * .4 + position.x * 40.), uTime * .3);
        vec3 c = cameraPosition + vec3(0., 0., -26.);
        p = mod(p - c + box * .5, box) - box * .5 + c;
        vec3 d = p - cameraPosition; float l = length(d);
        vA = (.12 + pow(max(dot(d / l, uSunDir), 0.), 6.)) * smoothstep(1., 5., l) * smoothstep(34., 18., l) * step(.05, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        gl_PointSize = uPx * (1. + position.z * 1.6) * 26. / l; }`,
    fragmentShader: `uniform vec3 uSun; varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uSun * vA * smoothstep(.5, .1, r) * .55, 1.); }`,
  }));
  dust.frustumCulled = false; scene.add(dust);

  const worlds = buildWorlds(scene);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .75, .8);
  composer.addPass(bloom);
  const grade = new ShaderPass(new THREE.ShaderMaterial(gradeShader));
  composer.addPass(grade);
  const g = grade.uniforms;

  let portrait = false;
  function resize() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    portrait = aspect < .9;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = aspect;
    camera.fov = Math.max(42, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) / aspect)));
    camera.updateProjectionMatrix();
    dust.material.uniforms.uPx.value = ratio;
    worlds.resize(portrait);
    measure();
  }
  resize();
  addEventListener('resize', resize);

  const mouse = new THREE.Vector2(), lean = new THREE.Vector2(), ray = new THREE.Raycaster();
  let touched = false;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; touched = true; mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); });

  const look = { fog: new THREE.Color(), high: new THREE.Color(), sun: new THREE.Color() };
  const target = new THREE.Vector3(), sunAt = new THREE.Vector3(), aim = new THREE.Vector3();
  let p = filmPosition(), t = 0, opened = 0, last = performance.now(), slow = 0, seen = 0, speed = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min((now - last) / 1000, 1), dt = Math.min(real, .1); last = now;
    let goal = filmPosition();
    // Reduced motion: hold on one composed shot per chapter and cut between them.
    if (calm.matches) { const i = Math.floor(goal); goal = i + (goal - i > .82 && i < 10 ? 1 : [0, .5, .5, .5, .5, .55, .56, .45, .45, .4, .3][i]); }
    const before = p;
    if (flight && !calm.matches) {
      const f = flight;
      if (f.time === undefined) Object.assign(f, { from: p, speed, time: 0, length: 1.7 + .9 * Math.abs(f.to - p) });
      f.time = Math.min(f.time + dt, f.length);
      p = glide(f.from, f.to, f.speed * f.length, f.time / f.length);
      land(p); // the page keeps up, so a swipe carries on from here
      if (f.time === f.length) flight = null;
    } else {
      p = calm.matches ? goal : p + (goal - p) * (1 - Math.exp(-real * 4.2));
      if (Math.abs(goal - p) < 1e-5) p = goal;
    }
    speed = (p - before) / Math.max(dt, .001);
    if (!still) t += dt;
    opened = calm.matches ? 1 : Math.min(1, opened + real / 2.4);

    // light and air
    const i = Math.min(Math.floor(p), looks.length - 1), j = Math.min(i + 1, looks.length - 1), m = ease(.74, 1, p - i);
    const A = looks[i], B = looks[j], n = A.n.map((v, k) => v + (B.n[k] - v) * m);
    look.fog.lerpColors(A.fog, B.fog, m); look.high.lerpColors(A.high, B.high, m); look.sun.lerpColors(A.sun, B.sun, m);
    const dawn = ease(0, 1, opened);
    air.uFog.value.copy(look.fog); air.uHigh.value.copy(look.high); air.uSun.value.copy(look.sun);
    const rise = (1 - dawn) * .16;
    air.uSunDir.value.set(Math.sin(n[0]), Math.sin(n[1] - rise), -Math.cos(n[0])).normalize();
    air.uSunR.value = n[2]; air.uDensity.value = n[3] * (portrait ? .8 : 1); air.uTime.value = t;

    // camera
    const room = paintPage(p, look.high);
    if (portrait) camera.setViewOffset(innerWidth, innerHeight, 0, room * innerHeight, innerWidth, innerHeight);
    else if (camera.view) camera.clearViewOffset();
    const c = sample(keys, p);
    lean.lerp(still ? aim.set(0, 0, 0) : mouse, 1 - Math.exp(-dt * 2.5));
    const bob = still ? 0 : 1;
    camera.position.set(c[0] + lean.x * .9 + Math.sin(t * .33) * .16 * bob, Math.max(1.1, c[1] + lean.y * .5 + Math.sin(t * .47) * .1 * bob), c[2]);
    target.set(c[3] + lean.x * 2.2, c[4] + lean.y * 1.2, c[5]);
    camera.up.set(Math.sin(c[6]), Math.cos(c[6]), 0);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    floor.position.set(camera.position.x, 0, camera.position.z - 200);

    if (touched) {
      ray.setFromCamera(mouse, camera);
      const { origin: o, direction: d } = ray.ray;
      const far = d.y < 0 ? Math.min((o.y - 1.5) / -d.y, 46) : 34;
      aim.copy(o).addScaledVector(d, Math.max(far, 6));
      air.uPoint.value.lerp(aim, 1 - Math.exp(-dt * 7));
    }
    worlds.update(p, t);

    // finishing
    sunAt.copy(camera.position).addScaledVector(air.uSunDir.value, 100).project(camera);
    const on = sunAt.z < 1 ? ease(1.7, .9, Math.max(Math.abs(sunAt.x), Math.abs(sunAt.y))) : 0;
    g.uSunUv.value.set(sunAt.x * .5 + .5, sunAt.y * .5 + .5, on);
    g.uShaft.value = n[4];
    g.uWhite.value = ease(6.78, 6.9, p) * (1 - ease(6.96, 7.14, p));
    g.uOpen.value = dawn;
    g.uSpeed.value += (Math.min(Math.abs(p - before) / Math.max(dt, .001), 2) * .5 - g.uSpeed.value) * .1;
    composer.render(dt);

    // Too slow on this machine: lower resolution first, then drop the reflections.
    if (document.hasFocus() && ++seen > 40 && dt < .1) slow = slow * .96 + dt * .04;
    if (seen > 140 && slow > .024) {
      if (ratio > .95) { ratio = Math.max(.9, ratio - .3); resize(); } else setMirror(false);
      seen = 0; slow = 0;
    }
  }

  canvas.addEventListener('webglcontextlost', () => root.classList.add('no-film'));
  // Prepare every scene before the curtain goes up, so nothing stutters mid-flight.
  worlds.update(0, 0);
  const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const go = () => { hidden.forEach((o) => { o.visible = false; }); root.classList.add('ready'); last = performance.now(); requestAnimationFrame(frame); };
  renderer.compileAsync(scene, camera).then(go, go);
}

measure();
// Shared links such as /#pricing open on that scene, not on a long flight to it
if (location.hash.length > 1 && scrollY === 0) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
try { start(); } catch (err) {
  // No WebGL: the page still reads top to bottom on plain colour.
  console.warn('3D scene unavailable:', err.message);
  root.classList.add('no-film', 'ready');
}
document.fonts.ready.then(measure);
