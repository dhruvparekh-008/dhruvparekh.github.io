// Content lists, live waveforms and the space-vector playground.
{
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TAU = Math.PI * 2, { sin, cos, abs, max, min, PI, exp } = Math;
const $ = s => document.querySelector(s);
const mod = (a, n) => ((a % n) + n) % n;
const tri = x => 1 - 4 * abs(mod(x, 1) - .5);          // -1..1

const chain = [
  ['grid', 'Grid', 'Grid-forming inverters'],
  ['pilot', 'Charger', 'J-1772 street-pole EVSE'],
  ['dc', 'Converter', '98% efficient boost'],
  ['gate', 'Gate driver', 'IGBT, ISO5852S'],
  ['pwm', 'Inverter', 'PWM on STM32'],
  ['motor', 'Motor', 'Traction at TI'],
];
$('#chain').innerHTML = chain.map(([w, h, p]) =>
  `<li><canvas data-wave="${w}" aria-hidden="true"></canvas><div><h3>${h}</h3><p>${p}</p></div></li>`).join('');

const projects = [
  ['boost', 'Boost converter, PCB and control', 'Inductor, PCB and peak-current control. Verified on hardware.', 'Prof. Brian Johnson, Prof. Alex Hanson, UT Austin', '98%<small> efficiency</small>'],
  ['mpc', 'MPC of a boost converter', 'LQR, iLQR and QP against PID.', 'Prof. Sandeep Chinchali, UT Austin'],
  ['bode', 'Two-stage Miller OTA', 'Designed and verified in Cadence.', 'Prof. Yaoyao Jia, UT Austin'],
  ['mod', 'Inverter modulation techniques', 'PWM on STM32, tuned for low THD.', 'Prof. Ragavan K, IIT Gandhinagar'],
  ['miller', 'Gate driver for SynRM', 'IGBT driver on the ISO5852S.', 'Prof. Ragavan K, IIT Gandhinagar'],
  ['path', 'IoT surveillance car', 'Real-time telemetry and video.', 'Prof. Jhuma Saha, IIT Gandhinagar'],
];
$('#cards').innerHTML = projects.map(([w, h, p, by, big]) =>
  `<article class="card${big ? ' top' : ''}"><canvas data-wave="${w}" aria-hidden="true"></canvas><div>${big ? `<p class="big">${big}</p>` : ''}<h3>${h}</h3><p>${p}</p><small>${by}</small></div></article>`).join('');

// Each wave: list of [colour, f(x 0..1, t) -> y -1..1]
const W = '#fff', C = '#f08a5a', G = '#8d8783';
const step = (x, z, w) => x <= 0 ? 0 : 1 - exp(-z * w * x) * cos(w * x);
const gateV = u => u < .1 ? -1 : u < .2 ? -1 + (u - .1) * 11 : u < .32 ? .1 : u < .42 ? .1 + (u - .32) * 9 : u < .7 ? 1 : u < .78 ? 1 - (u - .7) * 11 : u < .88 ? .12 : u < .96 ? .12 - (u - .88) * 14 : -1;
const waves = {
  grid: [[W, (x, t) => sin(TAU * (x * 1 - t * .4))]],
  pilot: [[W, (x, t) => mod(x * 4 - t * .7, 1) < .5 ? .85 : -.85]],
  dc: [[W, (x, t) => .12 * tri(x * 7 - t * 1.3)]],
  gate: [[W, (x, t) => gateV(mod(x * 2 - t * .4, 1)) * .85]],
  pwm: [[W, (x, t) => sin(TAU * (x - t * .22)) > tri(x * 11 - t * 2.42) ? .85 : -.85]],
  motor: [0, 1, 2].map(k => [[C, W, G][k], (x, t) => .9 * sin(TAU * (x * 1.3 - t * .6 + k / 3))]),
  boost: [[G, () => .62], [C, (x, t) => { const u = mod(x * 5 - t * .5, 1); return u < .55 ? -.5 + u / .55 * 1.12 : .62 - (u - .55) / .45 * 1.12; }]],
  mpc: [[G, (x) => x < .12 ? -.7 : .4], [C, (x, t) => -.7 + 1.1 * step(x - .12, .16, 34) * min(1, mod(t * .35, 2.4) * 3)], [W, (x, t) => -.7 + 1.1 * (x < .12 ? 0 : 1 - exp(-(x - .12) * 22)) * min(1, mod(t * .35, 2.4) * 3)]],
  bode: [[C, x => .75 - .19 * Math.log1p(exp((x - .28) * 14)) * .62 - .1 * Math.log1p(exp((x - .82) * 18))], [G, () => -.4], [W, (x, t) => null]],
  mod: [[G, (x, t) => .9 * tri(x * 12 - t * .8)], [C, (x, t) => .75 * sin(TAU * (x * 1.2 - t * .08))], [W, (x, t) => .75 * sin(TAU * (x * 1.2 - t * .08)) > .9 * tri(x * 12 - t * .8) ? .97 : -.97]],
  miller: [[W, (x, t) => gateV(mod(x * 1.4 - t * .18, 1)) * .8]],
};
const cvs = [...document.querySelectorAll('canvas[data-wave]')];
const seen = new Set();
function fit(c) {
  const d = min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  return [g, w, h];
}
function dot(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function wave(c, t) {
  const [g, w, h] = fit(c), name = c.dataset.wave, amp = h * .36, thick = h > 230 ? 5 : 3;
  g.lineJoin = 'round'; g.lineWidth = thick;
  if (name === 'path') {                       // robot tracing a route with a telemetry trail
    const at = s => [w * (.5 + .38 * sin(s)), h * (.5 + .32 * sin(2 * s + .6))];
    for (let i = 90; i >= 0; i--) dot(g, ...at(t * .7 - i * .045), 3 * (1 - i / 95) + .6, i % 6 ? G : C);
    const [x, y] = at(t * .7); dot(g, x, y, 9, W);
    g.strokeStyle = W; g.lineWidth = 1.5;
    for (let k = 0; k < 2; k++) { const r = mod(t * .6 + k / 2, 1); g.globalAlpha = 1 - r; g.beginPath(); g.arc(x, y, 9 + r * 34, 0, TAU); g.stroke(); }
    g.globalAlpha = 1; return;
  }
  for (const [col, f] of waves[name]) {
    g.strokeStyle = col; g.lineWidth = col === G ? 1.5 : thick; g.beginPath();
    let on = false;
    for (let x = 0; x <= w; x += 1) { const y = f(x / w, t); if (y === null) break; const Y = h / 2 - y * amp; on ? g.lineTo(x, Y) : g.moveTo(x, Y); on = true; }
    g.stroke();
  }
  if (name === 'bode') { const x = .5 + .48 * sin(t * .7), y = waves.bode[0][1](x); dot(g, x * w, h / 2 - y * amp, 7, W); }
}

// Space-vector playground
const hex = $('#hex'), legs = $('#legs');
legs.innerHTML = ['A', 'B', 'C'].map(n => `<div class="leg"><i></i><b>${n}</b><span></span></div>`).join('');
let ang = .5, mag = .5, held = false, idle = 0;      // mag in units of the DC link
const legEls = [...legs.children].map(e => [e.querySelector('i'), e.querySelector('span')]);
function svm() {
  const v = [0, 1, 2].map(k => mag * cos(ang - k * TAU / 3));
  const span = max(...v) - min(...v), s = span > 1 ? 1 / span : 1;   // hexagon limit
  const off = -(max(...v) + min(...v)) / 2;
  const [g, w, h] = fit(hex), cx = w / 2, cy = h / 2, R = min(w, h) * .4, P = R / (2 / 3), ink = '#121212';
  g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(cx + R * cos(k * PI / 3), cy - R * sin(k * PI / 3)); g.closePath();
  g.fillStyle = '#fff'; g.fill();
  const sec = Math.floor(mod(ang, TAU) / (PI / 3));
  g.beginPath(); g.moveTo(cx, cy); for (const k of [sec, sec + 1]) g.lineTo(cx + R * cos(k * PI / 3), cy - R * sin(k * PI / 3)); g.closePath();
  g.fillStyle = '#ffd9c8'; g.fill();
  g.strokeStyle = ink; g.lineWidth = 1.5; g.globalAlpha = .35;
  for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - R * cos(k * PI / 3), cy + R * sin(k * PI / 3)); g.lineTo(cx + R * cos(k * PI / 3), cy - R * sin(k * PI / 3)); g.stroke(); }
  g.globalAlpha = 1; g.beginPath(); g.arc(cx, cy, R * .866, 0, TAU); g.stroke();
  g.font = '650 16px Archivo,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
  ['100', '110', '010', '011', '001', '101'].forEach((s, k) => g.fillText(s, cx + R * 1.1 * cos(k * PI / 3), cy - R * 1.09 * sin(k * PI / 3)));
  const m = mag * s, x = cx + P * m * cos(ang), y = cy - P * m * sin(ang);
  g.strokeStyle = '#d23106'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke();
  dot(g, x, y, 19, '#d23106'); dot(g, x, y, 7, '#fff'); dot(g, cx, cy, 8, ink);
  v.forEach((u, k) => { const d = min(1, max(0, .5 + (u + off) * s)); legEls[k][0].style.transform = `scaleY(${d})`; legEls[k][1].textContent = Math.round(d * 100) + '% on'; });
  hex.setAttribute('aria-valuenow', Math.round(mod(ang, TAU) * 360 / TAU) % 360);
}
const aim = e => { const r = hex.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = r.height / 2 - (e.clientY - r.top); ang = Math.atan2(y, x); mag = min(2 / 3, Math.hypot(x, y) / (min(r.width, r.height) * .4) * 2 / 3); idle = 0; if (calm) svm(); };
hex.addEventListener('pointerdown', e => { held = true; hex.setPointerCapture(e.pointerId); aim(e); });
hex.addEventListener('pointermove', e => held && aim(e));
for (const n of ['pointerup', 'pointercancel']) hex.addEventListener(n, () => held = false);
hex.addEventListener('keydown', e => {
  const k = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[e.key]; if (!k) return;
  e.preventDefault(); ang += k[0]; mag = min(2 / 3, max(0, mag + k[1])); idle = 0; svm();
});

const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)), { rootMargin: '60px' });
[...cvs, hex].forEach(c => io.observe(c));
const still = () => { cvs.forEach(c => wave(c, 1.2)); svm(); };
still();
if (calm) { addEventListener('resize', still); document.fonts.ready.then(still); }
else {
  let last = 0;
  requestAnimationFrame(function loop(now) {
    const t = now / 1000, dt = min(.05, t - last); last = t;
    for (const c of seen) if (c !== hex) wave(c, t);
    if (seen.has(hex)) { if (!held && (idle += dt) > 1.5) ang += dt * .9; svm(); }
    requestAnimationFrame(loop);
  });
}
}
