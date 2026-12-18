(() => {
'use strict';
const T = window.THREE, $ = id => document.getElementById(id);
if (!T) { $('loading').textContent = 'No se pudo cargar el motor 3D. Comprueba tu conexión y recarga la página.'; return; }
T.ColorManagement.legacyMode = false;

// ---------------------------------------------------------------- utils
const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 3, easeIn = t => t * t * t, smooth = t => t * t * (3 - 2 * t);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

// ---------------------------------------------------------------- constants
const GW = 3.66, GH = 2.44, BR = 0.11, ND = 1.7, NTOP = 1.55, KZ = -0.45;
const SPOT = new T.Vector3(0, BR, -11);
const DIFF = [
  { name: 'Fácil', tf: [0.8, 0.95], punish: 0.35, smart: 0.15, home: 0.8, catchP: 0.5 },
  { name: 'Normal', tf: [0.63, 0.75], punish: 0.6, smart: 0.4, home: 0.75, catchP: 0.35 },
  { name: 'Leyenda', tf: [0.5, 0.6], punish: 0.85, smart: 0.65, home: 0.7, catchP: 0.25 },
];
const HOME = { name: 'Unión Atlántica', short: 'UNI' }, AWAY = { name: 'Deportivo Sierra', short: 'SIE' };
const SHOOTERS = [
  { n: 'Vidal', num: 9, skin: '#e0b08a', hair: '#2a1a10' }, { n: 'Okafor', num: 11, skin: '#6b4028', hair: '#111111' },
  { n: 'Lindqvist', num: 7, skin: '#f1c9a5', hair: '#d9b25a' }, { n: 'Moreno', num: 10, skin: '#c58b62', hair: '#1d120b' },
  { n: 'Kader', num: 8, skin: '#8d5a3b', hair: '#0e0e0e' }, { n: 'Ferro', num: 5, skin: '#e8c09a', hair: '#5a3a1c' },
  { n: 'Duarte', num: 14, skin: '#a8714a', hair: '#1a1a1a' }, { n: 'Santos', num: 19, skin: '#d9a47c', hair: '#3b2412' },
];
const HOMEKICKERS = ['Iker', 'Nico', 'Álex', 'Dani', 'Marco', 'Hugo', 'Pau', 'Leo', 'Rubén', 'Saúl'];
let diff = clamp(+(store('parada-diff') || 1) | 0, 0, 2);

// ---------------------------------------------------------------- renderer
const stage = $('stage');
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) { $('loading').textContent = 'Tu navegador no puede mostrar gráficos 3D (WebGL).'; return; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const scene = new T.Scene();
scene.fog = new T.Fog(0x070d16, 75, 200);
const camera = new T.PerspectiveCamera(50, 1, 0.1, 600);
const ANISO = renderer.capabilities.getMaxAnisotropy();
let W = 1, H = 1, camBase = { z: 5.8, y: 3.1 };
function resize() {
  W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight;
  renderer.setSize(W, H, false);
  const asp = W / H; camera.aspect = asp;
  let v = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(35.5)) / asp), z = 5.8;
  const vmax = T.MathUtils.degToRad(66);
  if (v > vmax) { v = vmax; z = 4.2 / (Math.tan(v / 2) * asp) + KZ; }
  camera.fov = T.MathUtils.radToDeg(v); camera.updateProjectionMatrix();
  camBase = { z, y: 3.1 + (z - 5.8) * 0.13 };
}
const ro = new ResizeObserver(resize); ro.observe(stage); resize();

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = ANISO;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const std = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75 }, o || {}));
const lam = (c, o) => new T.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
function tube(a, b, r, mat, cast) {
  const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 14), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  m.castShadow = !!cast; scene.add(m); return m;
}
const glowTex = canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,252,235,1)'); gr.addColorStop(0.15, 'rgba(255,246,210,.55)'); gr.addColorStop(0.45, 'rgba(255,240,200,.12)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});

// shared uniforms for animated crowd, flags, flashes
const CU = { uTime: { value: 0 }, uHome: { value: 0 }, uAway: { value: 0 }, uWave: { value: -99 }, uWaveAmp: { value: 0 }, uFlash: { value: 0 } };

// ---------------------------------------------------------------- sky
{
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 vp;void main(){float h=normalize(vp).y;vec3 top=vec3(.01,.02,.045),hor=vec3(.09,.12,.2);gl_FragColor=vec4(mix(hor,top,clamp(h*2.2,0.,1.)),1.);}',
  });
  scene.add(new T.Mesh(new T.SphereGeometry(450, 32, 16), m));
  const n = 500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = rand(0.15, 1.4); p.set([Math.cos(a) * Math.cos(e) * 420, Math.sin(e) * 420, Math.sin(a) * Math.cos(e) * 420], i * 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
  scene.add(new T.Points(g, new T.PointsMaterial({ color: 0xcfe0ff, size: 1.3, sizeAttenuation: false, fog: false })));
}

// ---------------------------------------------------------------- lights
scene.add(new T.HemisphereLight(0xb7c8ff, 0x12301c, 0.55));
const key = new T.DirectionalLight(0xf4f7ff, 1.5);
key.position.set(-12, 28, -22); key.target.position.set(0, 0, -4);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -13, right: 13, top: 14, bottom: -14, near: 5, far: 80 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key, key.target);
const fill = new T.DirectionalLight(0xdfe6ff, 0.55); fill.position.set(10, 20, 28); scene.add(fill);
const rim = new T.DirectionalLight(0xfff1dc, 0.45); rim.position.set(18, 24, -30); scene.add(rim);

// ---------------------------------------------------------------- ground & pitch
{
  const ground = new T.Mesh(new T.PlaneGeometry(300, 300), lam(0x0a140e));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; scene.add(ground);
  const PX = 60, PZ = 56, PZ0 = -40;
  const tex = canvasTex(2048, 2048, (g, w, h) => {
    const X = x => (x + PX / 2) / PX * w, Z = z => (z - PZ0) / PZ * h;
    g.fillStyle = '#185428'; g.fillRect(0, 0, w, h);
    for (let i = 0, z = 16; z > PZ0; z -= 4, i++) {
      g.fillStyle = i % 2 ? '#1f6a33' : '#195a2b';
      g.fillRect(X(-24), Z(z - 4), X(24) - X(-24), Z(z) - Z(z - 4));
    }
    g.fillStyle = '#134821'; g.fillRect(0, 0, X(-24.6), h); g.fillRect(X(24.6), 0, w - X(24.6), h);
    for (let i = 0; i < 90000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    const worn = (x, z, rx, rz, a) => { g.save(); g.translate(X(x), Z(z)); g.scale(rx / ry(), 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rz * h / PZ); gr.addColorStop(0, `rgba(120,95,55,${a})`); gr.addColorStop(1, 'rgba(120,95,55,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rz * h / PZ, 0, 7); g.fill(); g.restore(); };
    const ry = () => 1;
    worn(0, -0.9, 3.2 * (w / PX) / (h / PZ), 1.2, 0.45); worn(0, -11, 1.4 * (w / PX) / (h / PZ), 1.0, 0.35);
    g.strokeStyle = 'rgba(246,248,240,.95)'; g.lineWidth = 0.12 * w / PX;
    const L = pts => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); };
    L([[-24, 0], [24, 0]]); L([[-24, 0], [-24, PZ0]]); L([[24, 0], [24, PZ0]]);
    L([[-9.16, 0], [-9.16, -5.5], [9.16, -5.5], [9.16, 0]]);
    L([[-20.16, 0], [-20.16, -16.5], [20.16, -16.5], [20.16, 0]]);
    const a0 = Math.acos(5.5 / 9.15), arc = [];
    for (let a = -a0; a <= a0 + 1e-6; a += a0 / 20) arc.push([Math.sin(a) * 9.15, -11 - Math.cos(a) * 9.15]);
    L(arc);
    for (const s of [-1, 1]) { const q = []; for (let a = 0; a <= Math.PI / 2 + 1e-6; a += 0.1) q.push([s * (24 - Math.sin(a)), -Math.cos(a)]); L(q); }
    g.fillStyle = 'rgba(246,248,240,.95)'; g.beginPath(); g.ellipse(X(0), Z(-11), 0.16 * w / PX, 0.16 * h / PZ, 0, 0, 7); g.fill();
  });
  const pitch = new T.Mesh(new T.PlaneGeometry(PX, PZ), std(0xffffff, { map: tex, roughness: 0.95 }));
  pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, PZ0 + PZ / 2); pitch.receiveShadow = true; scene.add(pitch);
}

// ---------------------------------------------------------------- goal & net
const postMat = std(0xffffff, { roughness: 0.3, metalness: 0.1, emissive: 0x1a1a1a });
const POSTS = [ // collision capsules for the frame
  [new T.Vector3(-GW, 0, 0), new T.Vector3(-GW, GH, 0)], [new T.Vector3(GW, 0, 0), new T.Vector3(GW, GH, 0)],
  [new T.Vector3(-GW, GH, 0), new T.Vector3(GW, GH, 0)],
];
for (const [a, b] of POSTS) tube(a, b, 0.06, postMat, true);
{
  const bar = std(0x9aa3ad, { roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) { tube(new T.Vector3(s * GW, 0.02, 0), new T.Vector3(s * GW, 0.02, ND), 0.025, bar); tube(new T.Vector3(s * GW, 0, ND), new T.Vector3(s * GW, NTOP, ND), 0.025, bar); tube(new T.Vector3(s * GW, GH, 0), new T.Vector3(s * GW, NTOP, ND), 0.02, bar); }
  tube(new T.Vector3(-GW, NTOP, ND), new T.Vector3(GW, NTOP, ND), 0.025, bar);
  tube(new T.Vector3(-GW, 0.02, ND), new T.Vector3(GW, 0.02, ND), 0.025, bar);
}
const netMat = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, fog: false });
const roofY = z => GH + (NTOP - GH) * (z / ND);
const net = (() => {
  const st = 0.18, cols = Math.round(2 * GW / st), rows = Math.round(NTOP / st);
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3), base = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const k = j * (cols + 1) + i, x = -GW + i * 2 * GW / cols, y = j * NTOP / rows;
    base.push([x, y]); pos.set([x, y, ND], k * 3);
    if (i < cols) idx.push(k, k + 1); if (j < rows) idx.push(k, k + cols + 1);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx);
  scene.add(new T.LineSegments(g, netMat));
  // static: sides and roof
  const s = [];
  for (let z = 0; z <= ND + 1e-6; z += ND / 10) { for (const x of [-GW, GW]) s.push(x, 0, z, x, roofY(z), z); s.push(-GW, roofY(z), z, GW, roofY(z), z); }
  for (let y = st; y < GH; y += st) for (const x of [-GW, GW]) { const z2 = y > NTOP ? ND * (GH - y) / (GH - NTOP) : ND; s.push(x, y, 0, x, Math.min(y, NTOP), z2); }
  for (let i = 0; i <= cols; i++) { const x = -GW + i * 2 * GW / cols; s.push(x, GH, 0, x, NTOP, ND); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(s, 3));
  scene.add(new T.LineSegments(sg, netMat));
  let hit = null;
  return {
    hit(x, y, amp) { hit = { x, y, amp: clamp(amp, 0.1, 0.55), t: 0 }; },
    update(dt) {
      if (!hit) return; hit.t += dt;
      const e = Math.exp(-3.2 * hit.t), a = hit.amp * e * Math.cos(9 * hit.t);
      for (let k = 0; k < base.length; k++) { const [x, y] = base[k], d2 = (x - hit.x) ** 2 + (y - hit.y) ** 2; pos[k * 3 + 2] = ND + a * Math.exp(-d2 / 0.45); }
      g.attributes.position.needsUpdate = true;
      if (e < 0.01) { for (let k = 0; k < base.length; k++) pos[k * 3 + 2] = ND; g.attributes.position.needsUpdate = true; hit = null; }
    },
  };
})();

// ---------------------------------------------------------------- stadium
const leds = [];
function ledBoard(len, x, z, ry, text, bg, fg) {
  const tex = canvasTex(1024, 64, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.font = '800 40px Barlow, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = fg;
    let x0 = 16; const tw = g.measureText(text).width + 56; while (x0 < w) { g.fillText(text, x0, h / 2 + 2); x0 += tw; }
  }, true);
  tex.repeat.set(len / 14, 1);
  const m = new T.Mesh(new T.PlaneGeometry(len, 0.9), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.position.set(x, 0.45, z); m.rotation.y = ry; scene.add(m);
  const back = new T.Mesh(new T.BoxGeometry(len, 0.95, 0.15), lam(0x0b0f14)); back.position.set(x, 0.47, z); back.rotation.y = ry; back.translateZ(-0.09); scene.add(back);
  leds.push({ tex, speed: rand(0.04, 0.07) * (Math.random() < 0.5 ? 1 : -1) });
}
ledBoard(50, 0, -37.6, 0, 'PARADA  ·  FINAL DE COPA  ·  ¡VAMOS UNIÓN!', '#0b1b3d', '#ffffff');
ledBoard(39, -25.4, -18, Math.PI / 2, 'TANDA DE PENALTIS  ·  PARADA', '#c8f560', '#0b1610');
ledBoard(39, 25.4, -18, -Math.PI / 2, 'UNIÓN ATLÁNTICA  ·  SIEMPRE CONTIGO', '#ff3d7f', '#1c0610');

const fanData = []; // {x,y,z,ry,team,w}
const standMats = [lam(0x1a2230), lam(0x1e2838)];
function stand(o) {
  for (let r = 0; r < o.rows; r++) {
    const top = o.y0 + (r + 1) * o.rise, d = r * o.depth + o.depth / 2;
    const box = new T.Mesh(new T.BoxGeometry(o.len, top, o.depth), standMats[r % 2]);
    box.position.set(o.ox + o.wx * d, top / 2, o.oz + o.wz * d);
    if (o.uz) box.rotation.y = Math.PI / 2;
    scene.add(box);
    const n = Math.floor(o.len / 0.62);
    for (let i = 0; i < n; i++) {
      const s = -o.len / 2 + (i + 0.5) * (o.len / n), team = o.team(s, r);
      if (team < 0 || Math.random() < 0.05) continue;
      const dd = r * o.depth + 0.4 + rand(-0.04, 0.04);
      fanData.push({ x: o.ox + o.ux * s + o.wx * dd + rand(-0.05, 0.05), y: top, z: o.oz + o.uz * s + o.wz * dd, ry: Math.atan2(-o.wx, -o.wz), team, w: o.wBase + s * o.wDir });
    }
  }
  // front wall
  const wall = new T.Mesh(new T.BoxGeometry(o.len, o.y0 + 0.3, 0.3), lam(0x0e141c));
  wall.position.set(o.ox - o.wx * 0.15, (o.y0 + 0.3) / 2, o.oz - o.wz * 0.15); if (o.uz) wall.rotation.y = Math.PI / 2; scene.add(wall);
  // back wall
  const bd = o.rows * o.depth, bh = o.y0 + o.rows * o.rise + 3;
  const back = new T.Mesh(new T.BoxGeometry(o.len + 2, bh, 0.6), lam(0x101721));
  back.position.set(o.ox + o.wx * (bd + 0.3), bh / 2, o.oz + o.wz * (bd + 0.3)); if (o.uz) back.rotation.y = Math.PI / 2; scene.add(back);
}
stand({ ox: 0, oz: -38.9, ux: 1, uz: 0, wx: 0, wz: -1, len: 66, rows: 30, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 60, wDir: 1, team: s => s > 19.2 ? 1 : (s > 17.6 ? -1 : 0) });
stand({ ox: -26.6, oz: -17, ux: 0, uz: 1, wx: -1, wz: 0, len: 46, rows: 22, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 2, wDir: -1, team: () => 0 });
stand({ ox: 26.6, oz: -17, ux: 0, uz: 1, wx: 1, wz: 0, len: 46, rows: 22, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 118, wDir: 1, team: () => 0 });

// roof, towers, lights
{
  const dark = lam(0x121922);
  const roof = new T.Mesh(new T.BoxGeometry(72, 0.6, 28), dark); roof.position.set(0, 19.5, -52); scene.add(roof);
  const strip = new T.Mesh(new T.BoxGeometry(70, 0.35, 0.3), new T.MeshBasicMaterial({ color: 0xfff6dc, toneMapped: false })); strip.position.set(0, 19.05, -38.2); scene.add(strip);
  for (const s of [-1, 1]) {
    const sr = new T.Mesh(new T.BoxGeometry(22, 0.5, 50), dark); sr.position.set(s * 38, 15, -17); scene.add(sr);
    const ss = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 48), strip.material); ss.position.set(s * 27.2, 14.7, -17); scene.add(ss);
    for (const z of [-30, -8]) tube(new T.Vector3(s * 48, 0, z), new T.Vector3(s * 48, 15, z), 0.4, dark);
  }
  const bank = (x, y, z) => {
    const grp = new T.Group(); grp.position.set(x, y, z); scene.add(grp); grp.lookAt(0, 0, -8);
    const frame = new T.Mesh(new T.BoxGeometry(6.4, 3.4, 0.4), dark); grp.add(frame);
    const lm = new T.MeshBasicMaterial({ color: 0xfffbea, toneMapped: false });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const l = new T.Mesh(new T.PlaneGeometry(1.2, 0.8), lm); l.position.set((i - 1.5) * 1.5, (j - 1) * 1, 0.22); grp.add(l); }
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.set(34, 34, 1); sp.position.z = 1; grp.add(sp);
  };
  for (const s of [-1, 1]) { tube(new T.Vector3(s * 37, 0, -44), new T.Vector3(s * 37, 30, -44), 0.5, dark); bank(s * 37, 31.5, -44); bank(s * 30, 21, -38.5); }
  bank(-36, 17, 4); bank(36, 17, 4);
}

// videomarcador
const boardCanvas = document.createElement('canvas'); boardCanvas.width = 1024; boardCanvas.height = 400;
const boardTex = new T.CanvasTexture(boardCanvas); boardTex.encoding = T.sRGBEncoding; boardTex.anisotropy = ANISO;
{
  const grp = new T.Group(); grp.position.set(27.5, 8.6, -37.5); grp.rotation.y = -0.45; scene.add(grp);
  const fr = new T.Mesh(new T.BoxGeometry(9.6, 3.95, 0.5), lam(0x0b0f14)); grp.add(fr);
  const scr = new T.Mesh(new T.PlaneGeometry(9.2, 3.6), new T.MeshBasicMaterial({ map: boardTex, toneMapped: false })); scr.position.z = 0.26; grp.add(scr);
  const leg = new T.Mesh(new T.BoxGeometry(0.6, 6.6, 0.6), lam(0x0b0f14)); leg.position.y = -5.1; grp.add(leg);
}

// crowd (instanced, animated in the vertex shader)
const crowd = (() => {
  const n = fanData.length;
  const body = new T.CapsuleGeometry(0.19, 0.32, 3, 8); body.translate(0, 0.4, 0);
  const head = new T.SphereGeometry(0.11, 10, 8); head.translate(0, 0.86, 0);
  const arms = new T.BoxGeometry(0.58, 0.09, 0.09); arms.translate(0, 1.06, 0);
  const ph = new Float32Array(n), tm = new Float32Array(n), wv = new Float32Array(n);
  fanData.forEach((f, i) => { ph[i] = Math.random(); tm[i] = f.team; wv[i] = f.w; });
  for (const g of [body, head, arms]) { g.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1)); g.setAttribute('aTeam', new T.InstancedBufferAttribute(tm, 1)); g.setAttribute('aW', new T.InstancedBufferAttribute(wv, 1)); }
  const mat = isArms => {
    const m = new T.MeshLambertMaterial();
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, CU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh;attribute float aTeam;attribute float aW;uniform float uTime,uHome,uAway,uWave,uWaveAmp;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ex=mix(uHome,uAway,aTeam);
          float bounce=max(0.,sin(uTime*(6.+aPh*4.)+aPh*40.));
          float wv=uWaveAmp*exp(-pow(aW-uWave,2.)*.02);
          float up=clamp(ex*1.7+wv*1.8+step(.985,fract(aPh*13.7+uTime*.03))*.8,0.,1.);
          ${isArms ? 'transformed.y=mix(transformed.y-.62,transformed.y,up)+sin(uTime*10.+aPh*20.)*.05*up;transformed.x*=mix(.25,1.,up);' : ''}
          transformed.y+=bounce*(.02+ex*.34)+wv*.5+sin(uTime*1.3+aPh*9.)*.015;`);
    };
    return m;
  };
  const meshes = [new T.InstancedMesh(body, mat(false), n), new T.InstancedMesh(head, mat(false), n), new T.InstancedMesh(arms, mat(true), n)];
  const homeCols = ['#f4f4f0', '#1f5bd8', '#1f5bd8', '#f4f4f0', '#1f5bd8', '#2a3140', '#c9302c', '#f4f4f0'], awayCols = ['#18a058', '#f5d33a', '#18a058', '#18a058'];
  const skins = ['#f1c9a5', '#e0b08a', '#c58b62', '#8d5a3b', '#6b4028', '#e8c09a'];
  const m4 = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3(), c = new T.Color(), up = new T.Vector3(0, 1, 0);
  fanData.forEach((f, i) => {
    q.setFromAxisAngle(up, f.ry); const s = rand(0.9, 1.08); sc.set(s, s, s);
    m4.compose(v.set(f.x, f.y, f.z), q, sc);
    const shirt = f.team ? awayCols[i % awayCols.length] : homeCols[(i * 7 + (i >> 3)) % homeCols.length];
    for (const m of meshes) m.setMatrixAt(i, m4);
    meshes[0].setColorAt(i, c.set(shirt)); meshes[2].setColorAt(i, c.set(shirt));
    meshes[1].setColorAt(i, c.set(skins[(i * 5) % skins.length]));
  });
  for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.frustumCulled = false; scene.add(m); }
  // phone camera flashes
  const fl = Math.min(n, 2200), fp = new Float32Array(fl * 3), fph = new Float32Array(fl);
  for (let i = 0; i < fl; i++) { const f = fanData[(Math.random() * n) | 0]; fp.set([f.x, f.y + 0.95, f.z], i * 3); fph[i] = Math.random(); }
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setAttribute('aPh', new T.BufferAttribute(fph, 1));
  const fm = new T.ShaderMaterial({
    uniforms: { uTime: CU.uTime, uFlash: CU.uFlash }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float aPh;uniform float uTime,uFlash;varying float vOn;void main(){float f=fract(aPh*37.17+uTime*(.3+aPh*.5));vOn=step(f,.003+uFlash*.06);vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=vOn*clamp(300./-mv.z,2.,10.);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying float vOn;void main(){float a=smoothstep(.5,0.,length(gl_PointCoord-.5));gl_FragColor=vec4(1.,1.,1.,a*vOn);}',
  });
  const pts = new T.Points(fg, fm); pts.frustumCulled = false; scene.add(pts);
  return { n };
})();

// flags and banners
const flags = [];
{
  const flagTex = away => canvasTex(256, 160, (g, w, h) => {
    if (away) { g.fillStyle = '#18a058'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5d33a'; g.fillRect(0, h * 0.62, w, h * 0.38); }
    else { g.fillStyle = '#1f5bd8'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f0'; for (let i = 0; i < 4; i++) g.fillRect(i * w / 4, 0, w / 8, h); }
    g.fillStyle = away ? '#0b2418' : '#0b1b3d'; g.font = '400 44px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(away ? 'SIERRA' : 'UNIÓN', w / 2, h / 2 - (away ? 18 : 0));
  });
  const fmat = away => {
    const m = new T.MeshLambertMaterial({ map: flagTex(away), side: T.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = CU.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=modelMatrix[3].x*.9+modelMatrix[3].z*.7;float k=(position.x+1.)/2.;transformed.z+=sin(position.x*3.2-uTime*7.+ph)*.16*k;transformed.y+=sin(position.x*2.-uTime*5.+ph)*.06*k;');
    };
    return m;
  };
  const mats = [fmat(false), fmat(true)], pole = lam(0xdddddd), pg = new T.CylinderGeometry(0.02, 0.02, 2.6, 6), fgeo = new T.PlaneGeometry(2, 1.25, 16, 4);
  fgeo.translate(1, 0, 0);
  const pick = fanData.filter(f => f.team === 1 ? Math.random() < 0.02 : Math.random() < 0.006);
  for (const f of pick.slice(0, 34)) {
    const grp = new T.Group(); grp.position.set(f.x, f.y + 0.8, f.z); grp.rotation.y = f.ry + Math.PI / 2; scene.add(grp);
    const p = new T.Mesh(pg, pole); p.position.y = 1.3; grp.add(p);
    const fl = new T.Mesh(fgeo, mats[f.team]); fl.position.y = 2; grp.add(fl);
    flags.push({ grp, ph: Math.random() * 6 });
  }
  const banner = (text, w, x, y, z, ry, bg, fg) => {
    const t = canvasTex(1024, 96, (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.font = '400 66px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch / 2 + 3); });
    const m = new T.Mesh(new T.PlaneGeometry(w, w * 96 / 1024), lam(0xffffff, { map: t })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  };
  banner('SIEMPRE CONTIGO, UNIÓN', 22, -4, 1.0, -38.72, 0, '#f4f4f0', '#1f5bd8');
  banner('¡PARA, PORTERO!', 12, -26.42, 1.0, -26, Math.PI / 2, '#1f5bd8', '#f4f4f0');
  banner('VAMOS SIERRA', 9, 26, 1.0, -38.72, 0, '#18a058', '#f5d33a');
}

// confetti
const confetti = (() => {
  const n = 700, p = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  const pal = ['#f4f4f0', '#1f5bd8', '#ff3d7f', '#c8f560', '#ffe14d'].map(c => new T.Color(c));
  for (let i = 0; i < n; i++) { p[i * 3 + 1] = -50; const c = pal[i % pal.length]; col.set([c.r, c.g, c.b], i * 3); vel.push([0, 0, 0]); }
  const pts = new T.Points(g, new T.PointsMaterial({ size: 0.14, vertexColors: true })); pts.frustumCulled = false; scene.add(pts);
  let on = false;
  return {
    burst() { on = true; for (let i = 0; i < n; i++) { p.set([rand(-9, 9), rand(8, 16), rand(-16, 2)], i * 3); vel[i] = [rand(-0.6, 0.6), rand(-2.2, -1), rand(-0.6, 0.6)]; } },
    stop() { on = false; for (let i = 0; i < n; i++) p[i * 3 + 1] = -50; g.attributes.position.needsUpdate = true; },
    update(dt, t) {
      if (!on) return;
      for (let i = 0; i < n; i++) { const v = vel[i]; p[i * 3] += (v[0] + Math.sin(t * 2 + i) * 0.5) * dt; p[i * 3 + 1] += v[1] * dt; p[i * 3 + 2] += v[2] * dt; if (p[i * 3 + 1] < 0.02) p[i * 3 + 1] = 0.02; }
      g.attributes.position.needsUpdate = true;
    },
  };
})();

// ---------------------------------------------------------------- players
const capCache = {};
const capGeo = (r, l) => capCache[r + '_' + l] || (capCache[r + '_' + l] = new T.CapsuleGeometry(r, l, 4, 10));
function joint(parent, x, y, z) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function limb(parent, r, l, mat, shadow) { const m = new T.Mesh(capGeo(r, l), mat); m.position.y = -l / 2; m.castShadow = shadow; parent.add(m); return m; }
function numberTex(num, col) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
  const draw = (n, cl) => { const g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.fillStyle = cl; g.font = '400 100px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70); t.needsUpdate = true; };
  draw(num, col); t.draw = draw; return t;
}
function makePlayer(k) {
  const sh = k.shadow !== false;
  const M = { shirt: std(k.shirt), shorts: std(k.shorts), socks: std(k.socks), skin: std(k.skin, { roughness: 0.6 }), hair: std(k.hair, { roughness: 0.9 }), boots: std(k.boots || 0x111111, { roughness: 0.4 }), gloves: std(k.gloves || k.skin, { roughness: 0.5 }) };
  const root = new T.Group(), tilt = joint(root, 0, 0, 0), face = joint(tilt, 0, 0, 0), pelvis = joint(face, 0, 0, 0);
  const sm = new T.Mesh(new T.SphereGeometry(0.2, 16, 10), M.shorts); sm.scale.set(1.08, 0.72, 0.78); sm.position.y = -0.02; sm.castShadow = sh; pelvis.add(sm);
  const spine = joint(pelvis, 0, 0.06, 0);
  const torso = new T.Mesh(capGeo(0.17, 0.3), M.shirt); torso.position.y = 0.27; torso.scale.set(1.28, 1, 0.8); torso.castShadow = sh; spine.add(torso);
  const chest = joint(spine, 0, 0.5, 0);
  const nk = new T.Mesh(capGeo(0.05, 0.06), M.skin); nk.position.y = 0.02; chest.add(nk);
  const neck = joint(chest, 0, 0.05, 0);
  const head = new T.Mesh(new T.SphereGeometry(0.115, 20, 14), M.skin); head.position.y = 0.13; head.scale.set(0.95, 1.08, 1); head.castShadow = sh; neck.add(head);
  const hair = new T.Mesh(new T.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), M.hair); hair.position.y = 0.145; hair.rotation.x = -0.35; neck.add(hair);
  if (k.num != null) {
    M.num = numberTex(k.num, k.numCol || '#111');
    const np = new T.Mesh(new T.PlaneGeometry(0.26, 0.26), new T.MeshStandardMaterial({ map: M.num, transparent: true, roughness: 0.7 }));
    np.position.set(0, 0.3, -0.142); np.rotation.y = Math.PI; spine.add(np);
  }
  const arm = side => {
    const s = joint(chest, side * 0.23, -0.03, 0); limb(s, 0.058, 0.22, M.shirt, sh);
    const el = joint(s, 0, -0.29, 0); limb(el, 0.048, 0.2, k.keeper ? M.shirt : M.skin, sh);
    const hand = joint(el, 0, -0.27, 0);
    const hm = new T.Mesh(new T.SphereGeometry(k.keeper ? 0.088 : 0.055, 12, 10), k.keeper ? M.gloves : M.skin); hm.castShadow = sh; if (k.keeper) hm.scale.set(1, 1.15, 0.7); hand.add(hm);
    return { s, el, hand };
  };
  const leg = side => {
    const h = joint(pelvis, side * 0.1, -0.06, 0); limb(h, 0.085, 0.3, M.skin, sh);
    const ts = new T.Mesh(capGeo(0.095, 0.1), M.shorts); ts.position.y = -0.08; h.add(ts);
    const kn = joint(h, 0, -0.43, 0); limb(kn, 0.066, 0.34, M.socks, sh);
    const an = joint(kn, 0, -0.42, 0);
    const foot = new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.25), M.boots); foot.position.set(0, -0.025, 0.06); foot.castShadow = sh; an.add(foot);
    return { h, kn, an };
  };
  const P = { root, tilt, face, pelvis, spine, chest, neck, head, L: arm(1), R: arm(-1), LL: leg(1), RL: leg(-1), M };
  scene.add(root);
  return P;
}
const KEYS = ['sp', 'nk', 'ls', 'le', 'rs', 're', 'lh', 'lk', 'la', 'rh', 'rk', 'ra'];
const Z3 = [0, 0, 0];
function pose(o) { const p = { y: o.y ?? 0.975 }; for (const k of KEYS) p[k] = o[k] || Z3; return p; }
function mix(a, b, t) { const p = { y: lerp(a.y, b.y, t) }; for (const k of KEYS) { const A = a[k], B = b[k]; p[k] = [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]; } return p; }
const SW = { ls: 'rs', le: 're', lh: 'rh', lk: 'rk', la: 'ra', rs: 'ls', re: 'le', rh: 'lh', rk: 'lk', ra: 'la', sp: 'sp', nk: 'nk' };
function mirror(a) { const p = { y: a.y }; for (const k of KEYS) { const s = a[SW[k]]; p[k] = [s[0], -s[1], -s[2]]; } return p; }
function apply(P, p) {
  P.root.position.y = p.y;
  P.spine.rotation.set(...p.sp); P.neck.rotation.set(...p.nk);
  P.L.s.rotation.set(...p.ls); P.L.el.rotation.set(...p.le); P.R.s.rotation.set(...p.rs); P.R.el.rotation.set(...p.re);
  P.LL.h.rotation.set(...p.lh); P.LL.kn.rotation.set(...p.lk); P.LL.an.rotation.set(...p.la);
  P.RL.h.rotation.set(...p.rh); P.RL.kn.rotation.set(...p.rk); P.RL.an.rotation.set(...p.ra);
}
const STAND = pose({ y: 0.975, le: [-0.15, 0, 0], re: [-0.15, 0, 0], ls: [0, 0, 0.08], rs: [0, 0, -0.08] });
const READY = pose({ y: 0.81, sp: [0.3, 0, 0], nk: [-0.25, 0, 0], ls: [-0.45, 0, 0.6], le: [-0.9, 0, 0], rs: [-0.45, 0, -0.6], re: [-0.9, 0, 0], lh: [-0.65, 0, 0.14], lk: [1.0, 0, 0], la: [-0.35, 0, 0], rh: [-0.65, 0, -0.14], rk: [1.0, 0, 0], ra: [-0.35, 0, 0] });
const DIVE = pose({ y: 0.9, sp: [0.05, 0, 0], nk: [0.15, 0, 0], ls: [-0.1, 0, 2.95], le: [-0.1, 0, 0], rs: [-0.1, 0, -2.95], re: [-0.1, 0, 0], lh: [-0.25, 0, 0.15], lk: [0.35, 0, 0], la: [-0.2, 0, 0], rh: [0.1, 0, -0.08], rk: [0.7, 0, 0], ra: [-0.2, 0, 0] });
const JUMP = pose({ y: 0.9, sp: [0.05, 0, 0], nk: [0.1, 0, 0], ls: [-0.25, 0, 2.7], le: [-0.2, 0, 0], rs: [-0.25, 0, -2.7], re: [-0.2, 0, 0], lh: [-0.6, 0, 0.1], lk: [1.1, 0, 0], rh: [-0.1, 0, -0.1], rk: [0.5, 0, 0] });
const LOWBLOCK = pose({ y: 0.6, sp: [0.4, 0, 0], nk: [-0.35, 0, 0], ls: [-0.5, 0, 0.5], le: [-0.2, 0, 0], rs: [-0.5, 0, -0.5], re: [-0.2, 0, 0], lh: [-0.55, 0, 0.75], lk: [1.25, 0, 0], la: [-0.4, 0, 0], rh: [-0.55, 0, -0.75], rk: [1.25, 0, 0], ra: [-0.4, 0, 0] });
const MIDBLOCK = pose({ y: 0.8, sp: [0.2, 0, 0], nk: [-0.2, 0, 0], ls: [-1.35, 0, 0.25], le: [-0.3, 0, 0], rs: [-1.35, 0, -0.25], re: [-0.3, 0, 0], lh: [-0.6, 0, 0.22], lk: [0.9, 0, 0], la: [-0.3, 0, 0], rh: [-0.6, 0, -0.22], rk: [0.9, 0, 0], ra: [-0.3, 0, 0] });
const K0 = pose({ y: 0.93, sp: [-0.05, 0, 0.1], ls: [-0.4, 0, 1.0], le: [-0.5, 0, 0], rs: [0.7, 0, -0.35], re: [-0.6, 0, 0], lh: [-0.3, 0, 0.05], lk: [0.4, 0, 0], la: [-0.1, 0, 0], rh: [0.8, 0, -0.08], rk: [1.75, 0, 0], ra: [0.45, 0, 0] });
const K1 = pose({ y: 0.91, sp: [-0.15, 0, 0.05], ls: [-0.6, 0, 1.25], le: [-0.4, 0, 0], rs: [0.35, 0, -0.65], re: [-0.5, 0, 0], lh: [-0.35, 0, 0.05], lk: [0.45, 0, 0], rh: [-0.95, 0, -0.05], rk: [0.25, 0, 0], ra: [0.55, 0, 0] });
const K2 = pose({ y: 0.96, sp: [-0.28, 0, 0], ls: [-0.9, 0, 1.1], le: [-0.3, 0, 0], rs: [-0.2, 0, -0.85], re: [-0.4, 0, 0], lh: [-0.1, 0, 0], lk: [0.15, 0, 0], rh: [-1.65, 0, -0.1], rk: [0.2, 0, 0], ra: [0.3, 0, 0] });
const SAD = pose({ y: 0.975, sp: [0.25, 0, 0], nk: [0.45, 0, 0], ls: [-2.7, 0, 0.35], le: [-2.1, 0, 0], rs: [-2.7, 0, -0.35], re: [-2.1, 0, 0] });
const KNEE = pose({ y: 0.52, sp: [-0.45, 0, 0], nk: [-0.4, 0, 0], ls: [-0.4, 0, 2.3], rs: [-0.4, 0, -2.3], le: [-0.2, 0, 0], re: [-0.2, 0, 0], lh: [0.05, 0, 0.12], lk: [1.6, 0, 0], la: [0.6, 0, 0], rh: [0.05, 0, -0.12], rk: [1.6, 0, 0], ra: [0.6, 0, 0] });
const CHEER = pose({ y: 0.975, sp: [-0.1, 0, 0], ls: [-0.2, 0, 2.6], le: [-0.5, 0, 0], rs: [-0.2, 0, -2.6], re: [-0.5, 0, 0] });
function gait(ph, k, back) {
  const s = Math.sin(ph), c = Math.cos(ph), b = back ? -1 : 1;
  return pose({
    y: 0.975 - 0.07 * k + 0.04 * k * Math.abs(c), sp: [(0.1 + 0.14 * k) * b, 0, 0], nk: [-0.1 * k, 0, 0],
    lh: [-0.75 * k * s, 0, 0.03], rh: [0.75 * k * s, 0, -0.03],
    lk: [0.12 + 1.3 * k * Math.max(0, c * b), 0, 0], rk: [0.12 + 1.3 * k * Math.max(0, -c * b), 0, 0],
    la: [-0.15 * k, 0, 0], ra: [-0.15 * k, 0, 0],
    ls: [0.6 * k * s, 0, 0.12], rs: [-0.6 * k * s, 0, -0.12], le: [-0.25 - 1.2 * k, 0, 0], re: [-0.25 - 1.2 * k, 0, 0],
  });
}

const keeperRig = makePlayer({ keeper: true, shirt: '#ff3d7f', shorts: '#16181c', socks: '#ff3d7f', skin: '#c98a5e', hair: '#24160d', gloves: '#c8f560', num: 1, numCol: '#16181c' });
const shooterRig = makePlayer({ shirt: '#18a058', shorts: '#f4f4f0', socks: '#18a058', skin: '#e0b08a', hair: '#2a1a10', num: 9, numCol: '#f5d33a' });
const refRig = makePlayer({ shirt: '#1b1d22', shorts: '#1b1d22', socks: '#1b1d22', skin: '#e8c09a', hair: '#3b2412', boots: '#0a0a0a' });
refRig.root.position.set(-6, 0, -12.5); refRig.face.rotation.y = 0.6; apply(refRig, STAND);
const lineup = [];
for (let i = 0; i < 8; i++) {
  const home = i < 4, sk = SHOOTERS[(i * 3) % SHOOTERS.length];
  const P = makePlayer({ shadow: false, shirt: home ? '#f4f4f0' : '#18a058', shorts: home ? '#1f5bd8' : '#f4f4f0', socks: home ? '#f4f4f0' : '#18a058', skin: sk.skin, hair: sk.hair });
  P.root.position.set((home ? -6.6 : 2.4) + (i % 4) * 1.15, 0, -27.5); P.face.rotation.y = 0;
  lineup.push({ P, home, ph: Math.random() * 6 });
}

// ball
const ballMesh = (() => {
  const tex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#16181c';
    const pent = (x, y, r) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 - 1.57; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) pent((i + (j % 2) * 0.5) * w / 6, (j + 0.5) * h / 4, j === 0 || j === 3 ? 26 : 22);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * w / 12, 0); g.lineTo(i * w / 12 + 20, h); g.stroke(); }
  });
  const m = new T.Mesh(new T.SphereGeometry(BR, 32, 20), std(0xffffff, { map: tex, roughness: 0.4 }));
  m.castShadow = true; scene.add(m); return m;
})();

// ---------------------------------------------------------------- audio
const A = { ctx: null, master: null, bed: null, noise: null, on: store('parada-sound') !== '0' };
function audioInit() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {}); return; }
  try {
    const ctx = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
    A.master = ctx.createGain(); A.master.gain.value = A.on ? 0.8 : 0; A.master.connect(ctx.destination);
    A.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = A.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2; }
    const src = ctx.createBufferSource(); src.buffer = A.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    A.bed = ctx.createGain(); A.bed.gain.value = 0.09; src.connect(bp).connect(A.bed).connect(A.master); src.start();
  } catch (e) { A.ctx = null; }
}
function nz(dur, f, q, gain, type, at, attack) {
  if (!A.ctx) return; const c = A.ctx, t = c.currentTime + (at || 0), s = c.createBufferSource(); s.buffer = A.noise;
  const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + (attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(A.master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
}
function tn(f, dur, gain, type, to, at) {
  if (!A.ctx) return; const c = A.ctx, t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(A.master); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  whistle() { if (!A.ctx) return; const c = A.ctx, t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); o.frequency.value = 2950; l.frequency.value = 36; lg.gain.value = 140; l.connect(lg).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.02); g.gain.setValueAtTime(0.1, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 0.58); o.connect(g).connect(A.master); o.start(t); l.start(t); o.stop(t + 0.6); l.stop(t + 0.6); },
  kick() { tn(130, 0.14, 0.8, 'sine', 45); nz(0.07, 1800, 1, 0.5); },
  glove() { tn(95, 0.16, 0.7, 'sine', 55); nz(0.14, 700, 0.8, 0.6); },
  post() { [523, 1344, 2310, 3120].forEach((f, i) => tn(f, 1.1 - i * 0.2, 0.18 - i * 0.03, 'sine')); nz(0.06, 3000, 1, 0.3); },
  netSwish() { nz(0.35, 2500, 0.5, 0.35, 'highpass'); },
  bounce(v) { tn(110, 0.08, clamp(v * 0.08, 0.05, 0.4), 'sine', 60); },
  dive() { nz(0.2, 400, 0.6, 0.25, 'lowpass'); },
  roar(level, dur, f) { nz(dur, f || 850, 0.5, level, 'bandpass', 0, 0.12); nz(dur * 0.8, (f || 850) * 2.2, 0.7, level * 0.4, 'bandpass', 0.05, 0.15); },
  groan() { nz(1.6, 320, 0.8, 0.35, 'bandpass', 0, 0.2); },
  chant() { // "o-lé, o-lé" sung by the stands, with the bass drum
    const v = [[520, 900], [460, 1850], [520, 900], [460, 1850], [520, 900], [460, 1850], [500, 1000]];
    const len = [0.36, 0.5, 0.36, 0.5, 0.36, 0.36, 0.7]; let at = 0;
    v.forEach((fs, i) => { fs.forEach((f, j) => nz(len[i], f, 6, j ? 0.07 : 0.11, 'bandpass', at, 0.05)); at += len[i] + 0.04; });
    for (let i = 0; i < 6; i++) tn(70, 0.25, 0.5, 'sine', 42, i * 0.45);
  },
  claps() { for (let i = 0; i < 9; i++) nz(0.06, 1500, 0.8, i % 3 === 2 ? 0.0001 : 0.22, 'bandpass', i * 0.24); },
  pitos() { for (let i = 0; i < 6; i++) { const f = rand(2200, 3400); tn(f, rand(0.6, 1.1), 0.025, 'sine', f * rand(0.85, 1.1), rand(0, 0.4)); } },
};

// ---------------------------------------------------------------- game state
const match = { home: [], away: [], winner: null, saves: 0 };
let phase = 'menu', pt = 0, gt = 0, shotN = 0;
const K = { R: keeperRig, x: 0, vx: 0, st: 'stand', t: 0, d: null, lock: true, ph: 0, buffered: null, divedAt: -9, dived: false, minHand: 9 };
const S = { R: shooterRig, x: 0, z: -15, head: 0, st: 'off', t: 0, ph: 0, spd: 0, foot: 1, plan: null, info: SHOOTERS[0], react: null };
const B = { p: new T.Vector3().copy(SPOT), v: new T.Vector3(), curve: 0, live: false, held: false, inGoal: false, outside: false, touched: false, post: false, kickT: 0, result: null, target: null };
let shake = 0, chantT = 4, flashT = 0;

// ---------------------------------------------------------------- input
const inp = { kx: 0, ky: 0, jx: 0, jy: 0, gx: 0, gy: 0 };
const keys = new Set();
const KD = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' };
const DIVEKEYS = [' ', 'j', 'k', 'l', 'x', 'shift'];
function keyAxes() { inp.kx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0); inp.ky = (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0); }
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  const k = e.key.toLowerCase();
  if (!$('panel').hidden) { if ((k === ' ' || k === 'enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('start')?.click() || $('again')?.click(); } return; }
  if (KD[k]) { e.preventDefault(); keys.add(KD[k]); keyAxes(); }
  if (DIVEKEYS.includes(k)) { e.preventDefault(); if (!e.repeat) requestDive(inp.kx, inp.ky, 1); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (KD[k]) { keys.delete(KD[k]); keyAxes(); } });
addEventListener('blur', () => { keys.clear(); keyAxes(); });

const ray = new T.Raycaster(), ndc = new T.Vector2(), kPlane = new T.Plane(new T.Vector3(0, 0, 1), -KZ), hitP = new T.Vector3();
function screenToGoal(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(kPlane, hitP) ? hitP : null;
}
function diveToPoint(cx, cy) {
  const p = screenToGoal(cx, cy); if (!p) return;
  const dx = p.x - K.x, dy = clamp(p.y, 0, 3.2) - 1.0, d = Math.hypot(dx, dy);
  requestDive(dx, dy, clamp(d / 2.85, 0.1, 1));
}
const touches = new Map();
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => {
  audioInit();
  if (e.pointerType === 'mouse') { if (e.button === 0) diveToPoint(e.clientX, e.clientY); return; }
  document.body.classList.add('touch');
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), done: false });
});
cv.addEventListener('pointermove', e => {
  const s = touches.get(e.pointerId); if (!s || s.done) return;
  const dx = e.clientX - s.x, dy = e.clientY - s.y;
  if (Math.hypot(dx, dy) > 40) { s.done = true; requestDive(dx, -dy, 1); }
});
const endTouch = e => { const s = touches.get(e.pointerId); if (!s) return; touches.delete(e.pointerId); if (!s.done && e.type === 'pointerup') diveToPoint(s.x, s.y); };
cv.addEventListener('pointerup', endTouch); cv.addEventListener('pointercancel', endTouch);
// virtual joystick
{
  const joy = $('joy'), knob = $('knob'); let id = null;
  const set = e => {
    const r = joy.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - r.left - R) / (R * 0.75), dy = (e.clientY - r.top - R) / (R * 0.75);
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    inp.jx = Math.abs(dx) < 0.12 ? 0 : dx; inp.jy = Math.abs(dy) < 0.12 ? 0 : -dy;
    knob.style.transform = `translate(${dx * R * 0.6}px,${dy * R * 0.6}px)`;
  };
  joy.addEventListener('pointerdown', e => { audioInit(); id = e.pointerId; joy.setPointerCapture(id); set(e); e.preventDefault(); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; inp.jx = inp.jy = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
  $('diveBtn').addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); const m = Math.hypot(inp.jx, inp.jy); requestDive(inp.jx, inp.jy, Math.max(0.65, m)); });
}
if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
// gamepad
const pad = { prevBtn: false, flick: false, prevStart: false, connected: false };
const dz = v => Math.abs(v) < 0.18 ? 0 : v;
addEventListener('gamepadconnected', () => { pad.connected = true; toast('Mando conectado: stick izquierdo para moverte, A para estirarte'); });
function pollPad() {
  inp.gx = inp.gy = 0;
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of gps) {
    if (!gp) continue;
    let gx = dz(gp.axes[0] || 0), gy = -dz(gp.axes[1] || 0);
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    if (b(14)) gx = -1; if (b(15)) gx = 1; if (b(12)) gy = 1; if (b(13)) gy = -1;
    inp.gx = gx; inp.gy = gy;
    const dive = [0, 1, 2, 3, 4, 5, 6, 7].some(b);
    if (!$('panel').hidden) { if ((b(0) || b(9)) && !pad.prevStart) ($('start') || $('again'))?.click(); pad.prevStart = b(0) || b(9); pad.prevBtn = dive; return; }
    if (dive && !pad.prevBtn) requestDive(gx, gy, Math.max(0.7, Math.hypot(gx, gy)));
    pad.prevBtn = dive;
    const rx = gp.axes[2] || 0, ry = -(gp.axes[3] || 0), rm = Math.hypot(rx, ry);
    if (rm > 0.75 && !pad.flick) { pad.flick = true; requestDive(rx, ry, 1); }
    if (rm < 0.35) pad.flick = false;
    return;
  }
}
function axes() {
  const c = [[inp.kx, inp.ky], [inp.jx, inp.jy], [inp.gx, inp.gy]].sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]))[0];
  return c;
}
function requestDive(dx, dy, str) {
  audioInit();
  if (phase === 'menu' || phase === 'end') return;
  K.buffered = { dx, dy, str, t: gt };
  tryDive();
}
function tryDive() {
  const b = K.buffered; if (!b) return;
  if (gt - b.t > 0.18) { K.buffered = null; return; }
  if (K.st !== 'stand' || K.lock) return;
  K.buffered = null; keeperDive(b.dx, b.dy, b.str);
}

// ---------------------------------------------------------------- keeper
function keeperDive(dx, dy, str) {
  let m = Math.hypot(dx, dy);
  if (m < 0.15) { dx = 0; dy = 1; str = 0.45; m = 1; }
  dx /= m; dy /= m;
  const raw = str * 2.7;
  if (dy < -0.8 && Math.abs(dx) < 0.6) return keeperBlock(dx * Math.min(raw, 1.2), LOWBLOCK, dx, dy);
  if (raw < 1.0 && dy < 0.6) return keeperBlock(dx * raw * 0.8, MIDBLOCK, dx, dy);
  const lim = Math.atan2(1, -0.38);
  const th = clamp(Math.atan2(dx, dy), -lim, lim), s = clamp(str, 0.45, 1), ath = Math.abs(th), sg = Math.sign(th) || 1;
  const vertical = ath < 0.42;
  // hands go to the aimed point (within reach); the body lines up behind them
  const reach = 2.85 * s, hx = K.x + Math.sin(th) * reach + K.vx * 0.1, hy = clamp(1.0 + Math.cos(th) * reach, 0.12, 2.75);
  const ta = clamp(th, -1.85, 1.85) * (vertical ? 0.6 : 1);
  const xT = clamp(hx - Math.sin(ta) * 1.1, -4.8, 4.8), yT = Math.max(0.3, hy - Math.cos(ta) * 1.1);
  K.d = { th, s, sg, vertical, x0: K.x, y0: K.R.root.position.y, xT, yT, tilt: -ta, from: K.pose || READY, to: vertical ? JUMP : DIVE };
  K.st = 'dive'; K.t = 0; K.vx = 0; K.dived = true; K.divedAt = gt;
  sfx.dive();
}
function keeperBlock(shift, bp, dx, dy) {
  K.d = { th: Math.atan2(dx, dy), s: 0.3, sg: Math.sign(dx) || 1, vertical: true, to: READY, block: true };
  K.b = { x0: K.x, xT: clamp(K.x + shift, -3.6, 3.6), pose: bp, from: K.pose || READY };
  K.st = 'block'; K.t = 0; K.vx = 0; K.dived = true; K.divedAt = gt; sfx.dive();
}
function updateKeeper(dt) {
  K.t += dt;
  const R = K.R; let p, x = K.x, y, tilt = 0;
  if (K.st === 'stand') {
    const [ax] = axes();
    if (K.lock) { K.vx = 0; K.x = lerp(K.x, 0, 1 - Math.exp(-dt * 3.5)); }
    else {
      K.vx = lerp(K.vx, ax * 5.4, 1 - Math.exp(-dt * 11));
      K.x += K.vx * dt; if (Math.abs(K.x) > 3.5) { K.x = Math.sign(K.x) * 3.5; K.vx = 0; }
    }
    const moving = Math.abs(K.vx) > 0.25 || (K.lock && Math.abs(K.x) > 0.05);
    K.ph += dt * (moving ? 12 : 0);
    const bob = Math.sin(gt * 5) * 0.012;
    p = pose(READY);
    if (moving) { const w = Math.sin(K.ph); p.lh = [-0.65, 0, 0.14 + 0.22 * Math.max(0, w)]; p.rh = [-0.65, 0, -0.14 - 0.22 * Math.max(0, -w)]; p.y = 0.81 + Math.abs(w) * 0.03; }
    else p.y += bob;
    const [, ay] = axes();
    if (ay < -0.5 && !K.lock) { p = mix(p, pose({ y: 0.62, sp: [0.5, 0, 0], ls: [-0.7, 0, 0.4], rs: [-0.7, 0, -0.4], le: [-0.5, 0, 0], re: [-0.5, 0, 0], lh: [-1.2, 0, 0.3], lk: [1.9, 0, 0], la: [-0.6, 0, 0], rh: [-1.2, 0, -0.3], rk: [1.9, 0, 0], ra: [-0.6, 0, 0] }), 0.8); }
    K.pose = p; x = K.x; y = p.y;
  } else if (K.st === 'dive') {
    const d = K.d, t = K.t;
    if (t < 0.3) {
      const u = easeOut(t / 0.3);
      x = lerp(d.x0, d.xT, u); y = lerp(d.y0, d.yT, u) + (d.vertical ? 0 : Math.sin(u * Math.PI) * 0.1); tilt = lerp(0, d.tilt, u);
      p = mix(d.from, d.to, Math.min(1, t / 0.17));
    } else if (t < 0.6) {
      x = d.xT + d.sg * (t - 0.3) * 0.35 * (d.vertical ? 0 : 1); y = d.yT; tilt = d.tilt; p = d.to;
    } else if (t < 0.9) {
      const u = easeIn((t - 0.6) / 0.3);
      x = d.xT + d.sg * (0.1 + (t - 0.6) * 0.6) * (d.vertical ? 0 : 1);
      if (d.vertical) { y = lerp(d.yT, 0.9, u); tilt = lerp(d.tilt, 0, u); p = mix(d.to, READY, u); }
      else { y = lerp(d.yT, 0.24, u); tilt = lerp(d.tilt, -d.sg * Math.PI / 2, u); p = d.to; }
    } else {
      if (d.vertical) { K.st = 'stand'; K.x = d.xT; }
      else { K.st = 'down'; K.t = 0; K.x = d.xT + d.sg * 0.28; sfx.bounce(3); }
      x = K.x; y = d.vertical ? 0.9 : 0.24; tilt = d.vertical ? 0 : -d.sg * Math.PI / 2; p = d.vertical ? READY : d.to;
    }
    if (K.st === 'dive') K.x = x;
  } else if (K.st === 'block') {
    const b = K.b, t = K.t;
    if (t < 0.15) { const u = easeOut(t / 0.15); x = lerp(b.x0, b.xT, u); p = mix(b.from, b.pose, u); }
    else if (t < 0.6) { x = b.xT; p = b.pose; }
    else if (t < 0.8) { x = b.xT; p = mix(b.pose, READY, smooth((t - 0.6) / 0.2)); }
    else { K.st = 'stand'; x = b.xT; p = READY; }
    K.x = x; y = p.y;
  } else if (K.st === 'down') {
    p = K.d.to; y = 0.24; tilt = -K.d.sg * Math.PI / 2;
    if (K.t > 0.22) { K.st = 'recover'; K.t = 0; }
  } else if (K.st === 'recover') {
    const u = smooth(Math.min(1, K.t / 0.36));
    p = mix(K.d.to, READY, u); y = lerp(0.24, 0.81, u); tilt = lerp(-K.d.sg * Math.PI / 2, 0, u);
    if (K.t >= 0.36) { K.st = 'stand'; K.x = clamp(K.x, -3.6, 3.6); }
  }
  apply(R, p);
  R.root.position.set(K.st === 'stand' ? K.x : x, y, KZ);
  R.tilt.rotation.z = tilt; R.face.rotation.y = Math.PI;
  // look at the ball
  if (K.st === 'stand') R.neck.rotation.y = clamp(Math.atan2(-(B.p.x - K.x), -(B.p.z - KZ)) * 0.6, -0.6, 0.6);
  R.root.updateMatrixWorld(true);
  tryDive();
}
// keeper collision volumes, read from the rig each step
const _v = Array.from({ length: 16 }, () => new T.Vector3());
function keeperCaps() {
  const R = K.R, w = (o, i) => o.getWorldPosition(_v[i]);
  const lh = w(R.L.hand, 0), rh = w(R.R.hand, 1), le = w(R.L.el, 2), re = w(R.R.el, 3), ls = w(R.L.s, 4), rs = w(R.R.s, 5);
  const pv = w(R.pelvis, 6), ch = w(R.chest, 7), hd = w(R.head, 8), lk = w(R.LL.kn, 9), rk = w(R.RL.kn, 10), la = w(R.LL.an, 11), ra = w(R.RL.an, 12), lhip = w(R.LL.h, 13), rhip = w(R.RL.h, 14);
  return [
    [lh, lh, 0.13, 1], [rh, rh, 0.13, 1],
    [le, lh, 0.075, 0], [re, rh, 0.075, 0], [ls, le, 0.08, 0], [rs, re, 0.08, 0],
    [pv, ch, 0.21, 0], [hd, hd, 0.14, 0],
    [lhip, lk, 0.1, 0], [rhip, rk, 0.1, 0], [lk, la, 0.085, 0], [rk, ra, 0.085, 0],
  ];
}
const _ab = new T.Vector3(), _ap = new T.Vector3(), _cp = new T.Vector3(), _n = new T.Vector3();
function closest(p, a, b, out) {
  _ab.subVectors(b, a); const l = _ab.lengthSq();
  const t = l < 1e-9 ? 0 : clamp(_ap.subVectors(p, a).dot(_ab) / l, 0, 1);
  return out.copy(a).addScaledVector(_ab, t);
}

// ---------------------------------------------------------------- shooter
function chooseTarget(info) {
  const d = DIFF[diff], r = Math.random();
  let side = Math.random() < 0.5 ? -1 : 1;
  if (Math.abs(K.x) > 0.45 && Math.random() < d.smart) side = -Math.sign(K.x);
  if (r < 0.05) return { x: rand(-0.6, 0.6), y: rand(1.3, 1.9), tf: 1.25, type: 'panenka' };
  if (r < 0.11) return Math.random() < 0.5 ? { x: side * rand(3.85, 4.5), y: rand(0.3, 2) } : { x: rand(-3, 3), y: rand(2.6, 3.2) };
  if (r < 0.15) return { x: side * rand(3.58, 3.72), y: rand(0.4, 2.3) };
  if (r < 0.27) return { x: rand(-0.8, 0.8), y: rand(0.2, 1.8) };
  if (r < 0.55) return { x: side * rand(2.3, 3.45), y: rand(0.15, 0.6) };
  if (r < 0.78) return { x: side * rand(2.2, 3.4), y: rand(1.6, 2.3) };
  return { x: side * rand(1.5, 3.3), y: rand(0.6, 1.7) };
}
function setupShooter() {
  const info = SHOOTERS[shotN % SHOOTERS.length]; S.info = info;
  S.R.M.skin.color.set(info.skin); S.R.M.hair.color.set(info.hair); S.R.M.num.draw(info.num, '#f5d33a');
  S.foot = Math.random() < 0.25 ? -1 : 1;
  S.C = { x: SPOT.x + 0.1 * S.foot, z: SPOT.z - 0.55 };
  S.S0 = { x: S.C.x + S.foot * rand(1.2, 2.3), z: S.C.z - rand(3.6, 5.2) };
  S.x = S.C.x; S.z = S.C.z - 0.6; S.head = 0; S.st = 'back'; S.t = 0; S.ph = 0; S.spd = 0;
  S.vmax = rand(4, 5.4); S.stutter = Math.random() < 0.22; S.stutDone = false; S.plan = null; S.react = null; S.wait = rand(0.5, 1.3);
}
function kickPose(kt) {
  const f = S.foot === 1 ? x => x : mirror;
  if (kt < 0.24) return mix(S.runPose || STAND, f(K0), smooth(kt / 0.24));
  if (kt < 0.33) return mix(f(K0), f(K1), smooth((kt - 0.24) / 0.09));
  if (kt < 0.62) return mix(f(K1), f(K2), smooth((kt - 0.33) / 0.29));
  return mix(f(K2), STAND, smooth(Math.min(1, (kt - 0.62) / 0.5)));
}
function updateShooter(dt) {
  S.t += dt; let p = STAND;
  const toC = () => { const dx = S.C.x - S.x, dz = S.C.z - S.z; return { d: Math.hypot(dx, dz), dx, dz }; };
  if (S.st === 'back') { // walks back to the start of the run-up, looking at the keeper
    const dx = S.S0.x - S.x, dz = S.S0.z - S.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const v = Math.min(1.5, d * 2); S.x += dx / d * v * dt; S.z += dz / d * v * dt; S.ph += dt * v * 3.4; p = gait(S.ph, 0.35, true); }
    else { S.st = 'ready'; S.t = 0; }
    S.head = lerp(S.head, Math.atan2(K.x - S.x, KZ - S.z), 0.1);
  } else if (S.st === 'ready') {
    p = mix(STAND, pose({ y: 0.95, sp: [0.12, 0, 0], ls: [0.1, 0, 0.25], rs: [0.1, 0, -0.25], le: [-0.6, 0, 0], re: [-0.6, 0, 0], lk: [0.2, 0, 0], rk: [0.2, 0, 0] }), 0.5 + 0.5 * Math.sin(S.t * 2));
    p.y += Math.abs(Math.sin(S.t * 6)) * 0.02;
    const c = toC(); S.head = lerp(S.head, Math.atan2(c.dx, c.dz), 0.08);
  } else if (S.st === 'run') {
    const c = toC();
    let target = S.vmax;
    if (S.stutter && !S.stutDone && c.d < 1.9) { S.st = 'stut'; S.t = 0; }
    S.spd = lerp(S.spd, target, 1 - Math.exp(-dt * 3));
    const step = Math.min(c.d, S.spd * dt); S.x += c.dx / c.d * step; S.z += c.dz / c.d * step;
    S.ph += dt * S.spd * 3.6; p = S.runPose = gait(S.ph, clamp(S.spd / 5, 0.3, 1));
    S.head = lerp(S.head, Math.atan2(c.dx, c.dz), 0.15);
    if (c.d <= S.spd * 0.24 + 0.02) { S.st = 'kick'; S.t = 0; S.k0 = { x: S.x, z: S.z }; decideShot(); }
  } else if (S.st === 'stut') { // paradinha
    const c = toC();
    S.spd = lerp(S.spd, S.t < 0.5 ? 0.25 : S.vmax * 0.8, 1 - Math.exp(-dt * 6));
    const step = Math.min(c.d, S.spd * dt); S.x += c.dx / c.d * step; S.z += c.dz / c.d * step;
    S.ph += dt * Math.max(S.spd, 1.2) * 3.6;
    p = S.runPose = mix(gait(S.ph, clamp(S.spd / 5, 0.25, 1)), pose({ y: 0.93, sp: [0.25, 0, 0], ls: [0.2, 0, 0.5], rs: [0.2, 0, -0.5], le: [-0.6, 0, 0], re: [-0.6, 0, 0], lk: [0.4, 0, 0], rk: [0.4, 0, 0], lh: [-0.2, 0, 0], rh: [-0.2, 0, 0] }), S.t < 0.5 ? smooth(Math.min(1, S.t / 0.25)) : 1 - smooth(Math.min(1, (S.t - 0.5) / 0.2)));
    if (S.t > 0.55) { S.stutDone = true; S.st = 'run'; }
  } else if (S.st === 'kick') {
    const kt = S.t;
    const u = Math.min(1, kt / 0.24); S.x = lerp(S.k0.x, S.C.x, u); S.z = lerp(S.k0.z, S.C.z, u);
    if (kt > 0.33) { const f = Math.min(1, (kt - 0.33) / 0.9); S.z = S.C.z + easeOut(f) * 0.7; }
    p = kickPose(kt);
    if (kt >= 0.33 && !B.live && !B.result) { if (K.divedAt > gt - kt + 0.0 && kt < 0.4) maybeAdjust(); launch(); }
    S.head = lerp(S.head, S.plan ? clamp(S.plan.x * 0.035, -0.15, 0.15) : 0, 0.2);
    if (kt > 1.1) { S.st = 'watch'; S.t = 0; }
  } else if (S.st === 'watch') { p = STAND; }
  else if (S.st === 'celebrate') {
    const dir = S.cdir;
    if (S.react === 'knee') {
      if (S.t < 0.9) { const v = 5.5; S.x += dir.x * v * dt; S.z += dir.z * v * dt; S.ph += dt * 20; p = mix(gait(S.ph, 1), pose({ ls: [0, 0, 1.4], rs: [0, 0, -1.4] }), 0.4); }
      else { const u = Math.min(1, (S.t - 0.9) / 0.3), v = Math.max(0, 5 - (S.t - 0.9) * 4.5); S.x += dir.x * v * dt; S.z += dir.z * v * dt; p = mix(gait(S.ph, 1), KNEE, smooth(u)); }
    } else {
      const v = S.t < 2.5 ? 5 : 1.5; S.x += dir.x * v * dt; S.z += dir.z * v * dt; S.ph += dt * v * 3.6;
      p = gait(S.ph, clamp(v / 5, 0.3, 1)); p.ls = [-0.1, 0, 1.45]; p.rs = [-0.1, 0, -1.45]; p.le = [-0.1, 0, 0]; p.re = [-0.1, 0, 0];
    }
    S.head = lerp(S.head, Math.atan2(dir.x, dir.z), 0.1);
  } else if (S.st === 'sad') {
    p = SAD; if (S.t < 2) { S.z -= dt * 0.6; S.ph += dt * 2; p = mix(SAD, gait(S.ph, 0.2), 0.3); p.ls = SAD.ls; p.rs = SAD.rs; p.le = SAD.le; p.re = SAD.re; }
    S.head = lerp(S.head, Math.PI, 0.03);
  }
  apply(S.R, p);
  S.R.root.position.x = S.x; S.R.root.position.z = S.z; S.R.face.rotation.y = S.head;
}
function decideShot() {
  const d = DIFF[diff];
  let tg = chooseTarget(S.info);
  // the keeper moved too early: the striker sends it the other way
  if (K.dived && Math.random() < d.punish) {
    const kx = K.d ? Math.sin(K.d.th) : 0, side = Math.abs(kx) < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(kx);
    tg = { x: side * rand(1.9, 3.3), y: rand(0.25, 1.9) };
  }
  S.plan = tg;
}
function maybeAdjust() {
  const d = DIFF[diff];
  if (K.d && Math.random() < d.punish * 0.35) { const side = -Math.sign(Math.sin(K.d.th)) || 1; S.plan = { x: side * rand(1.8, 3.2), y: rand(0.3, 1.6) }; }
}
function launch() {
  const d = DIFF[diff], tg = S.plan;
  const tf = tg.tf || rand(...d.tf) * (tg.y > 1.6 ? 1.05 : 1);
  const ax = tg.tf ? 0 : rand(-3.2, 3.2);
  const a = new T.Vector3(ax, -9.81, 0);
  B.p.copy(SPOT); B.v.set(tg.x - SPOT.x, tg.y - SPOT.y, 0 - SPOT.z).addScaledVector(a, -0.5 * tf * tf).divideScalar(tf);
  B.curve = ax; B.live = true; B.kickT = gt; B.target = tg;
  K.minHand = 9; K.preKickDive = K.dived;
  sfx.kick(); CU.uFlash.value = Math.max(CU.uFlash.value, 0.5);
  phase = 'flight';
}

// ---------------------------------------------------------------- ball physics
const _q = new T.Quaternion(), _ax = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
function stepBall(dt) {
  if (B.held) { const R = K.R; R.L.hand.getWorldPosition(_v[0]); R.R.hand.getWorldPosition(_v[1]); B.p.addVectors(_v[0], _v[1]).multiplyScalar(0.5); B.p.z -= 0.08; B.p.y = Math.max(BR, B.p.y); return; }
  if (!B.live) return;
  const pz = B.p.z;
  B.v.y -= 9.81 * dt; B.v.x += B.curve * dt;
  if (B.touched || B.post) { const sp = B.v.length(); B.v.multiplyScalar(1 - Math.min(0.5, 0.01 * sp * dt)); }
  B.p.addScaledVector(B.v, dt);
  // ground
  if (B.p.y < BR) { B.p.y = BR; if (B.v.y < 0) { const s = -B.v.y; B.v.y = s > 0.8 ? s * 0.55 : 0; B.v.x *= 0.86; B.v.z *= 0.86; if (s > 1) sfx.bounce(s); } else { B.v.x *= 1 - dt * 1.2; B.v.z *= 1 - dt * 1.2; } }
  // frame
  for (const [a, b] of POSTS) {
    closest(B.p, a, b, _cp); _n.subVectors(B.p, _cp); const dd = _n.length();
    if (dd < 0.06 + BR && dd > 1e-6) {
      _n.divideScalar(dd); B.p.copy(_cp).addScaledVector(_n, 0.06 + BR);
      const vn = B.v.dot(_n); if (vn < 0) { B.v.addScaledVector(_n, -1.6 * vn); B.curve = 0; if (!B.post) { B.post = true; sfx.post(); shake = 0.25; } }
    }
  }
  // goal mouth
  if (!B.inGoal && !B.outside && pz <= 0 && B.p.z > 0) {
    if (Math.abs(B.p.x) < GW - 0.02 && B.p.y < GH - 0.02) B.inGoal = true; else B.outside = true;
  }
  if (B.inGoal) {
    if (B.p.z > ND - BR) { B.p.z = ND - BR; if (B.v.z > 0) { net.hit(B.p.x, B.p.y, B.v.z * 0.03); if (B.v.z > 3) sfx.netSwish(); B.v.z *= -0.08; B.v.x *= 0.5; B.v.y *= 0.5; B.curve = 0; } }
    if (Math.abs(B.p.x) > GW - BR) { B.p.x = Math.sign(B.p.x) * (GW - BR); B.v.x *= -0.15; }
    const top = roofY(clamp(B.p.z, 0, ND)) - BR; if (B.p.y > top) { B.p.y = top; B.v.y = -Math.abs(B.v.y) * 0.1; }
    if (B.p.z < BR) { B.p.z = BR; B.v.z = Math.abs(B.v.z) * 0.2; }
  }
  // keeper
  if (!B.inGoal && B.p.z < 0.5 && B.p.z > -2.5 && !B.held) {
    for (const [a, b, r, hand] of keeperCaps()) {
      closest(B.p, a, b, _cp); _n.subVectors(B.p, _cp); const dd = _n.length();
      if (hand) K.minHand = Math.min(K.minHand, dd);
      if (dd < r + BR) {
        if (dd < 1e-6) _n.set(0, 0, -1); else _n.divideScalar(dd);
        B.p.copy(_cp).addScaledVector(_n, r + BR);
        const vn = B.v.dot(_n);
        if (vn < 0) {
          const sp = B.v.length(), headOn = -vn / Math.max(sp, 0.01);
          if (hand && !B.touched && headOn > 0.55 && sp < 22 && Math.random() < DIFF[diff].catchP) { B.held = true; B.touched = true; B.v.set(0, 0, 0); sfx.glove(); return; }
          B.v.addScaledVector(_n, -(1 + (hand ? 0.3 : 0.45)) * vn).addScaledVector(_n, hand ? 2.5 : 1);
          if (_n.z > -0.2 && B.v.z > 0) B.v.z *= 0.4;
          B.curve = 0;
          if (!B.touched) { sfx.glove(); shake = 0.18; }
          B.touched = true;
        }
      }
    }
  }
  // spin
  const sp = B.v.length();
  if (sp > 0.05) { _ax.crossVectors(UP, B.v).normalize(); _q.setFromAxisAngle(_ax, sp / BR * dt * 0.5); ballMesh.quaternion.premultiply(_q); }
}
function judge() {
  if (B.result || phase !== 'flight') return;
  const t = gt - B.kickT;
  let r = null;
  if (B.held) r = 'catch';
  else if (B.inGoal && B.p.z > BR + 0.03) r = 'goal';
  else if (B.outside) r = B.touched ? 'save' : B.post ? 'post' : 'miss';
  else if (t > 0.35 && (B.touched || B.post) && ((B.v.z < 0 && B.p.z < -1.2) || B.v.length() < 0.6)) r = B.touched ? 'save' : 'post';
  else if (t > 3.2) r = B.touched ? 'save' : 'miss';
  if (r) finishShot(r);
}

// ---------------------------------------------------------------- flow
function show(text, cls, sub, ms) {
  const m = $('msg'); m.className = ''; m.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; m.appendChild(s); }
  void m.offsetWidth; m.className = cls + ' on';
  clearTimeout(show.t); show.t = setTimeout(() => m.classList.remove('on'), ms || 1600);
}
function ticker(html, ms) { const t = $('ticker'); t.innerHTML = html; t.classList.add('on'); clearTimeout(ticker.t); ticker.t = setTimeout(() => t.classList.remove('on'), ms || 2200); }
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function finishShot(r) {
  B.result = r; phase = 'result'; pt = 0;
  const goal = r === 'goal';
  match.away.push(goal ? 1 : 0);
  if (!goal) match.saves++;
  if (r === 'save' || r === 'catch') {
    const far = K.dived && K.d && !K.d.vertical && K.d.s > 0.8 && !K.d.block;
    show(r === 'catch' ? '¡ATRAPADA!' : (far ? '¡PARADÓN!' : '¡PARADA!'), 'save');
    CU.uHome.value = 1; CU.uFlash.value = 1; sfx.roar(0.6, 2.6, 950); shake = Math.max(shake, 0.2);
    S.react = 'sad';
  } else if (goal) {
    const kd = K.dived ? K.d : null, tg = B.target, wrong = kd && Math.sign(Math.sin(kd.th)) !== Math.sign(tg.x) && Math.abs(Math.sin(kd.th)) > 0.4 && Math.abs(tg.x) > 0.8;
    const sub = tg.type === 'panenka' ? 'A lo Panenka' : wrong && K.preKickDive ? 'Te adelantaste y te la cambió' : wrong ? 'Te tiraste al otro lado' : !K.dived ? 'Ni te moviste' : (Math.abs(tg.x) > 3 && tg.y > 1.9 ? 'Imparable, a la escuadra' : (K.minHand < 0.45 ? 'Por muy poco' : 'Ajustado al palo'));
    show('GOL', 'goal', sub); CU.uAway.value = 1; CU.uHome.value = 0; sfx.groan(); sfx.roar(0.18, 1.6, 1300);
    S.react = Math.random() < 0.5 ? 'knee' : 'run';
  } else if (r === 'post') { show('¡AL PALO!', 'out'); CU.uHome.value = 0.9; sfx.roar(0.5, 2.2, 800); S.react = 'sad'; }
  else { show('¡FUERA!', 'out'); CU.uHome.value = 0.8; sfx.roar(0.45, 2, 760); S.react = 'sad'; }
  if (S.react === 'sad') { S.st = 'sad'; S.t = 0; }
  else { S.st = 'celebrate'; S.t = 0; const side = S.x > 0 ? 1 : -1; S.cdir = { x: side * 0.8, z: -0.6 }; const l = Math.hypot(S.cdir.x, S.cdir.z); S.cdir.x /= l; S.cdir.z /= l; }
  renderScore();
}
function decided() {
  const h = match.home.reduce((a, b) => a + b, 0), a = match.away.reduce((x, y) => x + y, 0), hn = match.home.length, an = match.away.length;
  if (hn <= 5 && an <= 5 && !(hn === 5 && an === 5)) {
    if (h + (5 - hn) < a) return 'away';
    if (a + (5 - an) < h) return 'home';
    return null;
  }
  if (hn === an) { if (h > a) return 'home'; if (a > h) return 'away'; }
  return null;
}
function homeKick() {
  phase = 'home'; pt = 0;
  const name = HOMEKICKERS[match.home.length % HOMEKICKERS.length], scored = Math.random() < DIFF[diff].home;
  match.homePending = scored;
  ticker(`Lanza <b style="color:#fff">${esc(name)}</b> para el Unión…`, 2600);
  setTimeout(() => {
    if (phase !== 'home') return;
    match.home.push(scored ? 1 : 0); renderScore();
    ticker(`${esc(name)}: ${scored ? '<b>¡GOL del Unión!</b>' : '<b class="f">¡Falla!</b>'}`, 1800);
    if (scored) { CU.uHome.value = 0.9; CU.uFlash.value = 0.8; sfx.roar(0.45, 2, 900); } else { CU.uAway.value = 0.7; sfx.groan(); }
  }, 1200);
}
function prekick() {
  phase = 'pre'; pt = 0; shotN = match.away.length;
  B.live = false; B.held = false; B.inGoal = false; B.outside = false; B.touched = false; B.post = false; B.result = null; B.curve = 0;
  B.p.copy(SPOT); B.v.set(0, 0, 0); ballMesh.quaternion.identity();
  K.lock = true; K.dived = false; K.buffered = null; K.divedAt = -9;
  if (S.fresh) S.fresh = false; else setupShooter();
  renderScore();
  if (match.away.length >= 5 && match.away.length === match.home.length) toast('Muerte súbita: el que falle, pierde');
  else if (Math.random() < 0.5) sfx.claps();
  if (Math.random() < 0.3) CU.uWaveAmp.value = 1, waveT = 0;
}
let waveT = 99;
function endMatch(w) {
  phase = 'end'; match.winner = w; renderScore();
  const sv = match.saves, faced = match.away.length;
  const key = 'parada-titles-' + diff, titles = (+store(key) || 0) + (w === 'home' ? 1 : 0); if (w === 'home') store(key, titles);
  const bestK = 'parada-best-' + diff, best = Math.max(+store(bestK) || 0, sv); store(bestK, best);
  if (w === 'home') { show('¡CAMPEONES!', 'win', 'Has ganado la copa', 3200); CU.uHome.value = 1; CU.uFlash.value = 1; confetti.burst(); sfx.roar(0.7, 4, 950); setTimeout(() => sfx.chant(), 1500); }
  else { show('ELIMINADOS', 'goal', 'El Sierra se lleva la copa', 3200); CU.uAway.value = 1; sfx.groan(); }
  setTimeout(() => {
    $('card').innerHTML = `<h2>${w === 'home' ? '¡Campeones! <b>La copa es vuestra.</b>' : 'Eliminados. <b>Esta vez no.</b>'}</h2>
      <p>${w === 'home' ? 'Tus paradas han dado el título al Unión Atlántica.' : 'El Deportivo Sierra gana la tanda. La próxima la paras.'}</p>
      <div class="stats">
        <div><b>${sum(match.home)} – ${sum(match.away)}</b><span>Resultado de la tanda</span></div>
        <div><b>${sv} de ${faced}</b><span>Penaltis parados o fallados por ellos</span></div>
        <div><b>${titles}</b><span>Copas ganadas en ${DIFF[diff].name}</span></div>
      </div>
      <div class="row"><div class="seg" role="radiogroup" aria-label="Dificultad">${DIFF.map((d, i) => `<button data-d="${i}" role="radio">${d.name}</button>`).join('')}</div><button class="go" id="again">Jugar otra final</button></div>`;
    bindSeg(); $('panel').hidden = false; document.body.classList.add('menu'); $('again').focus();
  }, 3600);
}
const sum = a => a.reduce((x, y) => x + y, 0);
function startMatch() {
  audioInit(); confetti.stop();
  match.home = []; match.away = []; match.saves = 0; match.winner = null;
  $('panel').hidden = true; document.body.classList.remove('menu');
  phase = 'intro'; pt = 0; introFrom.copy(camera.position);
  setupShooter(); S.fresh = true; renderScore();
  sfx.chant();
}
function bindSeg() {
  document.querySelectorAll('.seg button').forEach(b => {
    b.setAttribute('aria-checked', +b.dataset.d === diff);
    b.onclick = () => { diff = +b.dataset.d; store('parada-diff', diff); document.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-checked', +x.dataset.d === diff)); };
  });
}
$('panel').addEventListener('click', e => { if (e.target.id === 'start' || e.target.id === 'again') startMatch(); });
$('snd').addEventListener('click', e => { A.on = !A.on; store('parada-sound', A.on ? '1' : '0'); e.currentTarget.textContent = 'Sonido: ' + (A.on ? 'sí' : 'no'); e.currentTarget.setAttribute('aria-pressed', A.on); if (A.master) A.master.gain.value = A.on ? 0.8 : 0; audioInit(); });
$('snd').textContent = 'Sonido: ' + (A.on ? 'sí' : 'no');
$('fs').addEventListener('click', () => {
  try { if (document.fullscreenElement) document.exitFullscreen(); else { const p = document.documentElement.requestFullscreen?.(); if (p && p.catch) p.catch(() => toast('Este navegador no permite pantalla completa aquí')); } } catch (e) { toast('Este navegador no permite pantalla completa aquí'); }
});

// scoreboard (HUD and stadium screen)
function dots(arr, total) {
  const n = Math.max(5, arr.length, total);
  let h = '';
  for (let i = 0; i < n; i++) h += `<i class="${arr[i] === 1 ? 'g' : arr[i] === 0 ? 'f' : ''}${i >= 5 ? ' sd' : ''}"></i>`;
  return h;
}
function renderScore() {
  const n = Math.max(match.home.length, match.away.length);
  $('sh').textContent = sum(match.home); $('sa').textContent = sum(match.away);
  $('dh').innerHTML = dots(match.home, n); $('da').innerHTML = dots(match.away, n);
  const sd = match.away.length > 5 || (match.away.length === 5 && match.home.length === 5);
  $('rnd').textContent = match.winner ? (match.winner === 'home' ? '¡Campeón: Unión!' : 'Campeón: Sierra') : sd ? 'Muerte súbita' : `Tanda de penaltis · Lanzamiento ${Math.min(5, match.away.length + (phase === 'pre' || phase === 'flight' || phase === 'intro' ? 1 : 0)) || 1} de 5`;
  drawBoard(sd);
}
function drawBoard(sd) {
  const g = boardCanvas.getContext('2d'), w = 1024, h = 400;
  g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0d1a33'; g.fillRect(0, 0, w, 74);
  g.fillStyle = '#c8f560'; g.font = '400 46px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(match.winner ? (match.winner === 'home' ? '¡CAMPEONES!' : 'FINAL') : sd ? 'MUERTE SÚBITA' : 'TANDA DE PENALTIS', w / 2, 40);
  const row = (y, name, col1, col2, arr) => {
    g.fillStyle = col1; g.fillRect(40, y - 40, 40, 80); g.fillStyle = col2; g.fillRect(80, y - 40, 20, 80);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '400 70px Anton, Impact, sans-serif'; g.fillText(name, 124, y + 4);
    g.textAlign = 'right'; g.font = '400 96px Anton, Impact, sans-serif'; g.fillText(sum(arr), 984, y + 6);
    const n = Math.max(5, arr.length);
    for (let i = 0; i < Math.min(n, 8); i++) { const v = arr[i]; g.beginPath(); g.arc(470 + i * 54, y + 2, 19, 0, 7); g.fillStyle = v === 1 ? '#c8f560' : v === 0 ? '#e5484d' : '#1b2433'; g.fill(); }
  };
  row(160, 'UNIÓN', '#f4f4f0', '#1f5bd8', match.home);
  row(300, 'SIERRA', '#18a058', '#f5d33a', match.away);
  boardTex.needsUpdate = true;
}

// ---------------------------------------------------------------- camera
const introFrom = new T.Vector3(), camLook = new T.Vector3(0, 1.25, -8);
let camX = 0;
function updateCamera(dt) {
  const t = performance.now() / 1000;
  if (phase === 'menu') {
    const a = t * 0.08;
    camera.position.set(Math.sin(a) * 16, 7 + Math.sin(a * 1.7) * 1.5, -8 + Math.cos(a) * 16);
    camera.lookAt(0, 1, -6); return;
  }
  camX = lerp(camX, K.x * 0.16, 1 - Math.exp(-dt * 3));
  const target = new T.Vector3(camX, camBase.y, camBase.z);
  if (phase === 'intro') {
    const u = smooth(Math.min(1, pt / 2.6));
    camera.position.lerpVectors(introFrom, target, u);
    camera.position.y += Math.sin(u * Math.PI) * 3;
    camera.lookAt(lerp(0, camX * 0.5, u), lerp(1, 0.95, u), lerp(-6, -8, u));
    return;
  }
  camera.position.copy(target);
  if (shake > 0 && !reduceMotion) { camera.position.x += (Math.random() - 0.5) * shake * 0.25; camera.position.y += (Math.random() - 0.5) * shake * 0.25; }
  shake = Math.max(0, shake - dt);
  camera.lookAt(camX * 0.5, 0.95, -8);
}

// ---------------------------------------------------------------- main loop
let last = performance.now() / 1000;
function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.05, now - last); last = now;
  gt += dt; pt += dt; CU.uTime.value = gt;
  pollPad();
  // phases
  if (phase === 'intro' && pt > 2.8) prekick();
  if (phase === 'pre') {
    if (pt > 1.3 && K.lock) K.lock = false;
    if (S.st === 'ready' && pt > 2.2 && !S.whistled) { S.whistled = true; sfx.whistle(); refWhistle = 0.7; S.whistleAt = gt; }
    if (S.whistled && gt - S.whistleAt > S.wait) { phase = 'run'; S.st = 'run'; S.t = 0; S.whistled = false; if (Math.random() < 0.6) sfx.pitos(); }
  }
  if (phase === 'run' && S.st === 'kick' && B.live) phase = 'flight';
  if (phase === 'result' && pt > 2.6) { const w = decided(); if (w) endMatch(w); else homeKick(); }
  if (phase === 'home' && pt > 3.3) { const w = decided(); if (w) endMatch(w); else prekick(); }
  // fans
  CU.uHome.value = Math.max(0, CU.uHome.value - dt * 0.28); CU.uAway.value = Math.max(0, CU.uAway.value - dt * 0.3); CU.uFlash.value = Math.max(0, CU.uFlash.value - dt * 0.35);
  if (phase === 'end' && match.winner === 'home') CU.uHome.value = Math.max(CU.uHome.value, 0.8);
  waveT += dt; if (waveT < 9) { CU.uWave.value = -30 + waveT * 24; } else CU.uWaveAmp.value = Math.max(0, CU.uWaveAmp.value - dt);
  chantT -= dt; if (chantT <= 0 && phase !== 'flight' && phase !== 'run') { chantT = rand(8, 13); if (phase !== 'menu') sfx.chant(); }
  if (A.bed && A.ctx) A.bed.gain.setTargetAtTime(phase === 'run' ? 0.06 : 0.09 + CU.uHome.value * 0.05, A.ctx.currentTime, 0.3);
  // actors
  if (phase !== 'menu') { updateKeeper(dt); updateShooter(dt); }
  else { apply(K.R, READY); K.R.root.position.set(0, READY.y + Math.sin(gt * 5) * 0.01, KZ); K.R.face.rotation.y = Math.PI; apply(S.R, STAND); S.R.root.position.set(0.1, 0.975, -12); }
  const sub = 4; for (let i = 0; i < sub; i++) stepBall(dt / sub);
  judge();
  ballMesh.position.copy(B.p);
  net.update(dt);
  // referee and line-ups
  refWhistle = Math.max(0, refWhistle - dt);
  apply(refRig, refWhistle > 0 ? pose({ rs: [-2.6, 0, -0.2], re: [-0.3, 0, 0], ls: [0, 0, 0.1], nk: [-0.2, 0, 0] }) : STAND);
  for (const l of lineup) { const p = mix(STAND, pose({ ls: [0, 0, 0.5], rs: [0, 0, -0.5], le: [-0.2, 0, 0], re: [-0.2, 0, 0] }), 0.5); p.sp = [0.05 + Math.sin(gt * 1.3 + l.ph) * 0.04, 0, Math.sin(gt * 0.9 + l.ph) * 0.05]; if (B.result === 'goal' && !l.home && phase === 'result') { p.ls = [-0.2, 0, 2.6]; p.rs = [-0.2, 0, -2.6]; p.y += Math.abs(Math.sin(gt * 9 + l.ph)) * 0.25; } apply(l.P, p); }
  for (const f of flags) f.grp.rotation.z = Math.sin(gt * (2.2 + CU.uHome.value * 2) + f.ph) * (0.35 + CU.uHome.value * 0.4);
  for (const l of leds) l.tex.offset.x += l.speed * dt;
  confetti.update(dt, gt);
  if (!window.__paradaCam) updateCamera(dt); else { camera.position.copy(window.__paradaCam.p); camera.lookAt(window.__paradaCam.l); }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
let refWhistle = 0;

// ---------------------------------------------------------------- boot
function boot() {
  bindSeg(); drawBoard(false); renderScore();
  document.body.classList.add('menu');
  $('loading').classList.add('off');
  requestAnimationFrame(frame);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { drawBoard(false); renderScore(); });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot();
window.__parada = { K, S, B, match, V: T.Vector3, get phase() { return phase; }, startMatch, requestDive };
})();
