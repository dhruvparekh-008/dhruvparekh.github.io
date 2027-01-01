// 3D traction motor: 48-slot hairpin stator, 8-pole V-magnet rotor. Scroll takes it apart.
import * as T from './vendor/three.module.min.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const $ = s => document.querySelector(s);
const TAU = Math.PI * 2, { sin, cos, min, max, abs, PI } = Math;
const stage = $('.stage'), canvas = $('#motor'), root = document.documentElement;
const SLOTS = 48, PAIRS = 4, TOP = 20000;

let gl = null;
try { gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
catch { root.classList.add('nogl'); }
if (!calm) root.classList.add('live');

const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 100);
cam.position.z = 13;
const rig = new T.Group(), rotor = new T.Group(), copper = new T.Group();
const parts = {};
let coils = [], streaks;

function build() {
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
  // Studio softboxes for reflections
  const room = new T.Scene(); room.background = new T.Color(0x24211f);
  for (const [x, y, z, w, h, i] of [[0, 9, 2, 12, 5, 9], [-9, 2, 4, 3, 10, 7], [9, 1, 3, 2, 9, 5], [0, -8, 3, 12, 2, 2], [3, 3, 11, 3, 3, 4]]) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  }
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, .03).texture; pm.dispose();
  const key = new T.DirectionalLight(0xffffff, 2.4); key.position.set(-4, 7, 8); scene.add(key);

  const metal = (color, rough, metalness = 1) => new T.MeshStandardMaterial({ color, roughness: rough, metalness });
  const dark = metal(0x3b3d40, .38), steel = metal(0xb9bdc1, .33), lam = metal(0x8b9095, .45), bright = metal(0xe6e8ea, .16), magnet = metal(0xd23106, .35, .35);
  const extrude = (shape, depth, bevel = .015) => { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 64 }); g.translate(0, 0, -depth / 2); return g; };
    const group = n => { const g = parts[n] = new T.Group(); rig.add(g); return g; };
  const poly = (n, f, S = T.Shape) => { const s = new S(); for (let i = 0; i < n; i++) { const [r, a] = f(i); i ? s.lineTo(r * cos(a), r * sin(a)) : s.moveTo(r * cos(a), r * sin(a)); } s.closePath(); return s; };
  // Built from unique points: absarc repeats its first point, which leaves a seam in the bevel
  const disc = r => poly(160, i => [r, i / 160 * TAU]), circle = r => poly(96, i => [r, -i / 96 * TAU], T.Path);

  // Housing with cooling fins
  const FIN = 60, housing = group('housing');
  const shell = poly(FIN * 4, i => [i % 4 < 2 ? 1.92 : 1.78, (i + (i % 4 === 1 || i % 4 === 3 ? -.12 : .12)) / (FIN * 4) * TAU]);
  shell.holes.push(circle(1.63)); housing.add(new T.Mesh(extrude(shell, 2.3), dark));
  for (const z of [-1.17, 1.17]) { const s = disc(1.99); s.holes.push(circle(1.63)); const m = new T.Mesh(extrude(s, .14, .03), steel); m.position.z = z; housing.add(m); }

  // End bells with spokes and bolts
  for (const [n, z] of [['front', 1], ['rear', -1]]) {
    const g = group(n), s = disc(1.99); s.holes.push(circle(.34));
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU, w = .27, h = new T.Path();
      h.absarc(0, 0, 1.42, a - w, a + w, false); h.absarc(0, 0, .78, a + w * .8, a - w * .8, true); h.closePath(); s.holes.push(h);
    }
    const plate = new T.Mesh(extrude(s, .16, .035), steel); g.add(plate);
    const hub = new T.Mesh(new T.TorusGeometry(.46, .11, 20, 64), bright); hub.position.z = z * .1; g.add(hub);
    const bolts = new T.InstancedMesh(new T.CylinderGeometry(.075, .075, .12, 6).rotateX(PI / 2), bright, 16), m = new T.Matrix4();
    for (let k = 0; k < 16; k++) bolts.setMatrixAt(k, m.makeTranslation(1.8 * cos((k + .5) / 16 * TAU), 1.8 * sin((k + .5) / 16 * TAU), z * .16));
    g.add(bolts);
  }

  // Slotted stator core
  const st = disc(1.6);
  st.holes.push(poly(SLOTS * 4, i => { const k = i >> 2, a = k / SLOTS * TAU, d = .3 / SLOTS * TAU; return [[1.0, a - d], [1.38, a - d * .74], [1.38, a + d * .74], [1.0, a + d]][i % 4]; }, T.Path));
  group('stator').add(new T.Mesh(extrude(st, 1.5, .006), lam));

  // Hairpin copper: slot bars plus woven end turns, coloured live by phase current
  parts.copper = copper; rig.add(copper);
  const cu = metal(0xffffff, .24), dummy = new T.Object3D();
  const add = (geo, place) => { const im = new T.InstancedMesh(geo, cu, SLOTS); for (let k = 0; k < SLOTS; k++) { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, k / SLOTS * TAU); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); im.setColorAt(k, new T.Color(0xc8693a)); } copper.add(im); coils.push([im, place]); };
  add(new T.BoxGeometry(.33, .07, 1.62).translate(1.2, 0, 0), 0);
  for (const side of [1, -1]) for (const [r, dir] of [[1.3, 1], [1.11, -1]]) {
    const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12, a = dir * u * 3 / SLOTS * TAU; pts.push(new T.Vector3(r * cos(a), r * sin(a), side * (.78 + .32 * sin(u * PI / 2)))); }
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, .042, 8), 0);
  }

  // Rotor: laminations, V magnets, shaft
  parts.rotor = new T.Group(); rig.add(parts.rotor); parts.rotor.add(rotor);
  const rs = disc(.96); rs.holes.push(circle(.3));
  const spots = [];
  for (let k = 0; k < PAIRS * 2; k++) for (const s of [-1, 1]) {
    const a = k / (PAIRS * 2) * TAU, tilt = a + s * (PI / 2 - .42), c = [.75 * cos(a) + s * .135 * -sin(a), .75 * sin(a) + s * .135 * cos(a)];
    const h = new T.Path(), u = [cos(tilt), sin(tilt)], v = [-u[1], u[0]];
    [[-1, -1], [-1, 1], [1, 1], [1, -1]].forEach(([p, q], i) => h[i ? 'lineTo' : 'moveTo'](c[0] + u[0] * p * .125 + v[0] * q * .035, c[1] + u[1] * p * .125 + v[1] * q * .035));
    h.closePath(); rs.holes.push(h); spots.push([...c, tilt]);
  }
  rotor.add(new T.Mesh(extrude(rs, 1.5, .006), steel));
  for (const [x, y, a] of spots) { const m = new T.Mesh(new T.BoxGeometry(.24, .062, 1.54), magnet); m.position.set(x, y, 0); m.rotation.z = a; rotor.add(m); }
  const cyl = (r, l, z, mat = bright) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, l, 48).rotateX(PI / 2), mat); m.position.z = z; rotor.add(m); };
  cyl(.3, 3.1, 0); cyl(.24, .7, 1.8);
  const spline = poly(48, i => [i % 4 < 2 ? .25 : .205, i / 48 * TAU]), sp = new T.Mesh(extrude(spline, .5, .01), bright); sp.position.z = 2.2; rotor.add(sp);

  // Speed streaks
  streaks = new T.InstancedMesh(new T.BoxGeometry(1, .012, .012), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }), 90);
  streaks.data = Array.from({ length: 90 }, () => [Math.random() * 24 - 12, Math.random() * 9 - 4.5, -3 - Math.random() * 5, .5 + Math.random()]);
  streaks.frustumCulled = false; scene.add(streaks, rig);
}

// Keyframes: scroll position, spread, front-bell travel, scale, x, y, yaw, pitch
const wide = [
  [0, 0, 0, .93, 1.75, -.78, -.72, .28], [.12, 0, 0, .93, 1.75, -.78, -.72, .28],
  [.3, 1, 0, .55, 1.6, 1.15, -1.02, .3], [.42, 1, 0, .55, 1.6, 1.15, -.9, .34],
  [.58, 0, 1, 1.42, 2.35, .15, 0, 0], [.72, 0, 1, 1.42, 2.35, .15, 0, 0],
  [.88, 0, 0, 1.15, 1.9, .1, -.6, .2], [1, 0, 0, 1.15, 1.9, .1, -.6, .2]];
const tall = [
  [0, 0, 0, .5, .05, .12, -.72, .28], [.12, 0, 0, .5, .05, .12, -.72, .28],
  [.3, 1, 0, .27, .0, 1.15, -1.0, .5], [.42, 1, 0, .27, .0, 1.15, -.9, .5],
  [.58, 0, 1, .76, 0, 1.3, 0, 0], [.72, 0, 1, .76, 0, 1.3, 0, 0],
  [.88, 0, 0, .62, 0, 1.2, -.6, .2], [1, 0, 0, .62, 0, 1.2, -.6, .2]];
function pose(p) {
  const K = innerWidth <= 800 ? tall : wide; let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1]; let u = min(1, max(0, (p - a[0]) / (b[0] - a[0]))); u = u * u * (3 - 2 * u);
  return a.map((v, k) => v + (b[k] - v) * u);
}
const spread = { front: 4.5, rotor: 2.7, copper: .5, stator: -1.5, housing: -3.9, rear: -5.7 };
const seat = { front: 1.3, rear: -1.3 };

let rpm = 0, theta = 0, thr = false, prog = 0, clock = 0, W = 0, H = 0, beat = 0;
const base = new T.Color(0xb85a30), hot = new T.Color(1.9, .62, .2), col = new T.Color();

function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (w === W && h === H) return; W = w; H = h;
  gl.setPixelRatio(min(devicePixelRatio, w < 800 ? 1.75 : 2)); gl.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix();
}
function draw(dt) {
  size();
  const f = rpm / TOP, [, e, bell, sc, x, y, ry, rx] = pose(prog), shake = f > .6 ? (f - .6) * .035 : 0;
  const fitX = innerWidth > 800 ? min(1, cam.aspect / 1.7) : 1;
  rig.scale.setScalar(sc * fitX);
  rig.position.set(x * fitX + (Math.random() - .5) * shake, y + (Math.random() - .5) * shake, 0);
  rig.rotation.set(rx + my * .08, ry + mx * .14, 0);
  for (const n in parts) parts[n].position.z = (seat[n] || 0) + spread[n] * e + (n === 'front' ? bell * 14 : 0);
  parts.front.visible = bell < .8;
  rotor.rotation.z = theta;
  // Phase currents, aligned with the rotor (field-oriented)
  const amp = .28 + .72 * f, el = theta * PAIRS;
  for (const [im] of coils) {
    for (let k = 0; k < SLOTS; k++) { const ph = (k >> 1) % 6 * PI / 3; im.setColorAt(k, col.copy(base).lerp(hot, max(0, cos(el - ph)) * amp)); }
    im.instanceColor.needsUpdate = true;
  }
  streaks.material.opacity = max(0, f - .15) * .7; streaks.visible = f > .15;
  if (streaks.visible) {
    streaks.material.color.set(beat === 2 ? 0xd23106 : 0xffffff);
    const m = new T.Matrix4();
    streaks.data.forEach((s, i) => { s[0] -= dt * s[3] * (4 + f * 46); if (s[0] < -13) s[0] = 13; m.makeScale(.3 + f * 4, 1, 1).setPosition(s[0], s[1], s[2]); streaks.setMatrixAt(i, m); });
    streaks.instanceMatrix.needsUpdate = true;
  }
  gl.render(scene, cam);
}

const trace = $('#phases'), rpmEl = $('#rpm'), hzEl = $('#hz');
let phase = 0;
function scope() {
  const d = min(devicePixelRatio, 2), w = trace.clientWidth, h = trace.clientHeight; if (!w) return;
  if (trace.width !== Math.round(w * d)) { trace.width = Math.round(w * d); trace.height = h * d; }
  const g = trace.getContext('2d'), f = rpm / TOP; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  g.strokeStyle = getComputedStyle(stage).color; g.lineWidth = 2.5;
  for (let k = 0; k < 3; k++) { g.globalAlpha = [1, .7, .42][k]; g.beginPath(); for (let x = 0; x <= w; x += 2) { const y = h / 2 - sin(x * (.012 + f * .05) - phase + k * TAU / 3) * h * (.14 + .3 * f); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
}

// Wordmark: a gear, and the stator flux path of a real optimized pulse pattern.
// Two-level, four angles per quarter wave, m = 1.1, solved for minimum flux distortion up to the 97th harmonic.
const gear = $('#gear'), vector = $('#vector'), tip = $('#tip'), N = 3600, path = [];
{
  const angles = [7.8, 12.68, 81.17, 84.22].map(d => d * PI / 180);
  const leg = x => { x = ((x % TAU) + TAU) % TAU; const s = x < PI ? 1 : -1; x %= PI; if (x > PI / 2) x = PI - x; return angles.filter(a => a < x).length % 2 ? -s : s; };
  let a = 0, b = 0;
  for (let i = 0; i < N; i++) { const x = (i + .5) / N * TAU, u = leg(x), v = leg(x - TAU / 3), w = leg(x + TAU / 3); path.push([a += (2 * u - v - w) / 3, b += (v - w) / Math.sqrt(3)]); }
  const mid = k => path.reduce((s, p) => s + p[k], 0) / N, ca = mid(0), cb = mid(1);
  const R = max(...path.map(p => Math.hypot(p[0] - ca, p[1] - cb)));
  path.forEach(p => { p[0] = (p[0] - ca) * 40 / R; p[1] = (cb - p[1]) * 40 / R; });
  $('#flux').setAttribute('d', 'M' + path.filter((_, i) => i % 6 === 0).map(p => p.map(v => v.toFixed(2)).join(' ')).join('L') + 'Z');
}
function word() {
  const [x, y] = path[Math.floor(theta * 1.5 / TAU * N) % N];
  gear.setAttribute('transform', `rotate(${theta * 28 % 360})`);
  vector.setAttribute('x2', x); vector.setAttribute('y2', y); tip.setAttribute('cx', x); tip.setAttribute('cy', y);
}
word();

// Throttle
const btn = $('#throttle');
const go = v => { thr = v; btn.classList.toggle('on', v); };
btn.addEventListener('pointerdown', e => { btn.setPointerCapture(e.pointerId); go(true); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) btn.addEventListener(n, () => go(false));
btn.addEventListener('contextmenu', e => e.preventDefault());
btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(true); } });
btn.addEventListener('keyup', () => go(false));

// Optional inverter whine
let audio = null, soundOn = false; const snd = $('#sound');
snd.addEventListener('click', () => {
  soundOn = !soundOn; snd.textContent = soundOn ? 'Sound on' : 'Sound off'; snd.setAttribute('aria-pressed', soundOn);
  if (!audio) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = new A(), out = c.createGain(), lp = c.createBiquadFilter(); out.gain.value = 0; lp.type = 'lowpass'; lp.connect(out).connect(c.destination);
    const osc = [[1, 'sawtooth', .5], [2.01, 'triangle', .5], [6, 'sine', .22]].map(([m, type, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = v; o.connect(g).connect(lp); o.start(); return [o, m]; });
    audio = { c, out, lp, osc };
  }
  audio.c.resume();
});
function hum(live) {
  if (!audio) return; const t = audio.c.currentTime, f = rpm / TOP;
  for (const [o, m] of audio.osc) o.frequency.setTargetAtTime((45 + f * 620) * m, t, .03);
  audio.lp.frequency.setTargetAtTime(300 + f * 3200, t, .05);
  audio.out.gain.setTargetAtTime(soundOn && live && f > .01 ? .02 + f * .07 : 0, t, .06);
}

let mx = 0, my = 0, tx = 0, ty = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } });

function scroll() {
  const r = stage.getBoundingClientRect(); prog = min(1, max(0, -r.top / (r.height - innerHeight)));
  const b = prog < .15 ? 0 : prog < .47 ? 1 : prog < .77 ? 2 : 3;
  if (b !== beat) stage.dataset.beat = beat = b;
}
let visible = true;
const eye = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) { go(false); hum(false); } });
eye.observe(stage);
document.addEventListener('visibilitychange', () => { if (document.hidden) { go(false); hum(false); } });

function step(now) {
  const dt = min(.05, (now - clock) / 1000 || 0); clock = now;
  if (visible) {
    if (!calm) scroll();
    rpm = thr ? min(TOP, rpm + dt * (TOP * 1.08 - rpm) * .95) : max(0, rpm - dt * (rpm * .7 + 250));
    const f = rpm / TOP;
    if (!calm) theta += dt * (.35 + f * 15);
    phase += dt * (1.2 + f * 22); mx += (tx - mx) * .05; my += (ty - my) * .05;
    rpmEl.textContent = Math.round(rpm).toLocaleString('en-US'); hzEl.textContent = Math.round(rpm / 60 * PAIRS).toLocaleString('en-US');
    if (!calm && beat === 0) word();
    scope(); hum(true); if (gl && !calm) draw(dt);
  }
  requestAnimationFrame(step);
}
if (gl) build();
if (calm) {
  $('.drive').remove();
  if (gl) { const show = () => { W = 0; draw(0); }; show(); addEventListener('resize', show); }
} else requestAnimationFrame(step);
