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
  { name: 'Imposible', tf: [0.42, 0.5], punish: 0.95, smart: 0.85, home: 0.64, catchP: 0.16 },
];
const D = window.PARADA_DATA, ART = window.PARADA_ART;
const TEAMS = D.teams, TEAM = id => TEAMS.find(t => t.id === id) || TEAMS[0];
// partida configurada en el menú (se guarda en el navegador)
const CFG = Object.assign({ my: 'bet', rival: 'rand', tour: 'rey', formation: '4-3-3', takers: null, name: 'PORTERO', num: 1, replays: true, cine: true, music: true }, (() => { try { return JSON.parse(store('parada-cfg') || '{}'); } catch (e) { return {}; } })());
let HT = TEAM(CFG.my), AT = TEAM(CFG.rival === 'rand' ? 'rma' : CFG.rival), TOUR = D.tournaments[0];
let HSQ = D.squad(HT), ASQ = D.squad(AT);
let diff = clamp(+(store('parada-diff') || 1) | 0, 0, 3);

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
let W = 1, H = 1, camBase = { z: 5.8, y: 3.1 }, baseFov = 50;
let resize = function () {
  W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight;
  renderer.setSize(W, H, false);
  const asp = W / H; camera.aspect = asp;
  let v = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(35.5)) / asp), z = 5.8;
  const vmax = T.MathUtils.degToRad(66);
  if (v > vmax) { v = vmax; z = 4.2 / (Math.tan(v / 2) * asp) + KZ; }
  camera.fov = baseFov = T.MathUtils.radToDeg(v); camera.updateProjectionMatrix();
  camBase = { z, y: 3.1 + (z - 5.8) * 0.13 };
};
// HDR render + bloom + filmic tone mapping (falls back to a direct render if the GPU can't)
const POST = (() => {
  const gl2 = renderer.capabilities.isWebGL2;
  if (!gl2 && !renderer.extensions.get('OES_texture_half_float')) return null;
  const low = matchMedia('(pointer: coarse)').matches;
  const opt = { type: T.HalfFloatType, depthBuffer: true };
  const rt = new T.WebGLRenderTarget(4, 4, Object.assign({ samples: gl2 && !low ? 4 : 0 }, opt));
  const mk = () => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
  const A = [mk(), mk(), mk(), mk()];
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(); sc.add(quad); quad.frustumCulled = false;
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const bright = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, uTh: { value: 2.4 } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tSrc;uniform float uTh;varying vec2 vUv;void main(){vec3 c=texture2D(tSrc,vUv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(uTh,uTh*1.8,l)*min(l,12.)/max(l,1e-4),1.);}' });
  const blur = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new T.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tSrc;uniform vec2 uDir;varying vec2 vUv;void main(){vec3 c=texture2D(tSrc,vUv).rgb*.227;c+=(texture2D(tSrc,vUv+uDir*1.385).rgb+texture2D(tSrc,vUv-uDir*1.385).rgb)*.316;c+=(texture2D(tSrc,vUv+uDir*3.231).rgb+texture2D(tSrc,vUv-uDir*3.231).rgb)*.07;gl_FragColor=vec4(c,1.);}' });
  const comp = new T.ShaderMaterial({ uniforms: { tSrc: { value: rt.texture }, tB1: { value: A[1].texture }, tB2: { value: A[3].texture }, uExp: { value: 1.2 }, uBloom: { value: 0.55 }, uGrade: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tSrc,tB1,tB2;uniform float uExp,uBloom,uGrade;varying vec2 vUv;
      vec3 fit(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.432951)+.238081;return a/b;}
      vec3 aces(vec3 c){const mat3 I=mat3(vec3(.59719,.076,.0284),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));const mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));c*=uExp/.6;c=O*fit(I*c);return clamp(c,0.,1.);}
      vec3 srgb(vec3 c){return mix(c*12.92,pow(c,vec3(1./2.4))*1.055-.055,step(.0031308,c));}
      void main(){vec3 c=texture2D(tSrc,vUv).rgb+(texture2D(tB1,vUv).rgb*.6+texture2D(tB2,vUv).rgb*.9)*uBloom;
        c=aces(c);float lu=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lu),c,1.+.16*uGrade);c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.2*uGrade);vec2 d=vUv-.5;c*=1.-dot(d,d)*.42;c=srgb(c);
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}` });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); };
  return {
    rt, comp,
    size(w, h) { const pr = renderer.getPixelRatio(); rt.setSize(Math.round(w * pr), Math.round(h * pr)); const q = s => [Math.max(2, Math.round(w / s)), Math.max(2, Math.round(h / s))]; A[0].setSize(...q(4)); A[1].setSize(...q(4)); A[2].setSize(...q(10)); A[3].setSize(...q(10)); },
    render(scn, camr) {
      renderer.setRenderTarget(rt); renderer.render(scn, camr);
      bright.uniforms.tSrc.value = rt.texture; pass(bright, A[0]);
      const B = (src, dst, w, h, k) => { blur.uniforms.tSrc.value = src.texture; blur.uniforms.uDir.value.set(k / w, 0); pass(blur, dst); blur.uniforms.tSrc.value = dst.texture; blur.uniforms.uDir.value.set(0, k / h); pass(blur, src); };
      B(A[0], A[1], A[0].width, A[0].height, 1); B(A[0], A[1], A[0].width, A[0].height, 2); // A[0] holds the blurred result
      bright.uniforms.tSrc.value = A[0].texture; blur.uniforms.tSrc.value = A[0].texture; blur.uniforms.uDir.value.set(0, 0); pass(blur, A[2]);
      B(A[2], A[3], A[2].width, A[2].height, 1.5); B(A[2], A[3], A[2].width, A[2].height, 2.5);
      comp.uniforms.uGrade.value = scn.userData.grade || 0; comp.uniforms.tB1.value = A[0].texture; comp.uniforms.tB2.value = A[2].texture;
      pass(comp, null);
    },
  };
})();
if (POST) { renderer.toneMapping = T.NoToneMapping; }
const _rs = resize; resize = function () { _rs(); if (POST) POST.size(W, H); };
window.__paradaPost = POST;
const ro = new ResizeObserver(() => resize()); ro.observe(stage); resize();

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = ANISO;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const EYEW = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.25 });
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
    for (let i = 0, x = -24; x < 24; x += 4, i++) { g.fillStyle = i % 2 ? 'rgba(255,255,240,.04)' : 'rgba(0,10,0,.05)'; g.fillRect(X(x), Z(0), X(x + 4) - X(x), Z(PZ0) - Z(0)); }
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
  // fine detail of the turf, sampled in world space so it stays sharp up close
  const detail = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = 90 + Math.random() * 90 | 0, a = Math.random() * 6.283, l = 2 + Math.random() * 7, x = Math.random() * w, y = Math.random() * h; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l * 0.3, y + Math.sin(a) * l); g.stroke(); }
  }, true);
  detail.encoding = T.LinearEncoding;
  const pm = std(0xffffff, { map: tex, roughness: 0.92 });
  pm.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: detail };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform sampler2D uDetail;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dt1=texture2D(uDetail,vWP.xz*.9).r,dt2=texture2D(uDetail,vWP.xz*.13+.37).r,dt3=texture2D(uDetail,vWP.xz*.021).r;diffuseColor.rgb*=.55+.9*dt1*.6+.5*dt2*.4+.35*(dt3-.5);');
  };
  const pitch = new T.Mesh(new T.PlaneGeometry(PX, PZ), pm);
  pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, PZ0 + PZ / 2); pitch.receiveShadow = true; scene.add(pitch);
  // blades of grass around the goal area, swaying gently
  const N = matchMedia('(pointer: coarse)').matches ? 26000 : 52000, P = new Float32Array(N * 9), C = new Float32Array(N * 9);
  const c1 = new T.Color('#1f6a33'), c2 = new T.Color('#195a2b'), tmp = new T.Color();
  for (let i = 0; i < N; i++) {
    const x = rand(-11, 11), z = rand(-17, 2.5), h = rand(0.03, 0.06), a = Math.random() * 6.283, w = 0.012, lx = Math.cos(a) * w, lz = Math.sin(a) * w, bx = rand(-0.02, 0.02), bz = rand(-0.02, 0.02);
    if (Math.abs(x) < 0.5 && Math.abs(z + 11) < 0.35) { i--; continue; } // keep the spot clear
    P.set([x - lx, 0, z - lz, x + lx, 0, z + lz, x + bx, h, z + bz], i * 9);
    const stripe = Math.floor((16 - z) / 4) % 2, k = rand(0.85, 1.12);
    tmp.copy(stripe ? c1 : c2).multiplyScalar(k);
    C.set([tmp.r * 0.85, tmp.g * 0.85, tmp.b * 0.85, tmp.r * 0.85, tmp.g * 0.85, tmp.b * 0.85, tmp.r * 1.5, tmp.g * 1.45, tmp.b * 1.2], i * 9);
  }
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(P, 3)); gg.setAttribute('color', new T.BufferAttribute(C, 3)); gg.computeVertexNormals();
  const gm = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  gm.onBeforeCompile = sh => { sh.uniforms.uTime = CU.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw=step(.001,position.y)*(sin(uTime*1.7+position.x*1.3+position.z*.9)*.012+.006);transformed.x+=sw;transformed.z+=sw*.5;'); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);'); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
  const grass = new T.Mesh(gg, gm); grass.receiveShadow = true; grass.frustumCulled = false; scene.add(grass);
}

// ---------------------------------------------------------------- environment map for metal (posts, trophies, ball)
const ENV = (() => {
  const es = new T.Scene();
  es.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vp;void main(){float h=normalize(vp).y;vec3 c=mix(vec3(.05,.12,.06),vec3(.03,.05,.1),smoothstep(-.1,.3,h));c+=vec3(.25,.27,.3)*smoothstep(.05,.0,abs(h-.05));gl_FragColor=vec4(c,1.);}' })));
  const lm = new T.MeshBasicMaterial({ color: new T.Color(9, 8.6, 7.5) });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, l = new T.Mesh(new T.PlaneGeometry(12, 6), lm); l.position.set(Math.cos(a) * 40, 26, Math.sin(a) * 40); l.lookAt(0, 0, 0); es.add(l); }
  const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(es, 0.02); pm.dispose();
  return rt.texture;
})();

// ---------------------------------------------------------------- goal & net
const postMat = std(0xffffff, { roughness: 0.18, metalness: 0.25, envMap: ENV, envMapIntensity: 0.9 });
const POSTS = [ // collision capsules for the frame
  [new T.Vector3(-GW, 0, 0), new T.Vector3(-GW, GH, 0)], [new T.Vector3(GW, 0, 0), new T.Vector3(GW, GH, 0)],
  [new T.Vector3(-GW, GH, 0), new T.Vector3(GW, GH, 0)],
];
for (const [a, b] of POSTS) { const m = tube(a, b, 0.06, postMat, true); m.geometry = new T.CylinderGeometry(0.06, 0.06, a.distanceTo(b) + 0.12, 28); }
{
  const bar = std(0xb8c0c8, { roughness: 0.35, metalness: 0.7, envMap: ENV });
  for (const s of [-1, 1]) { tube(new T.Vector3(s * GW, 0.02, 0), new T.Vector3(s * GW, 0.02, ND), 0.025, bar); tube(new T.Vector3(s * GW, 0, ND), new T.Vector3(s * GW, NTOP, ND), 0.025, bar); tube(new T.Vector3(s * GW, GH, 0), new T.Vector3(s * GW, NTOP, ND), 0.02, bar); }
  tube(new T.Vector3(-GW, NTOP, ND), new T.Vector3(GW, NTOP, ND), 0.025, bar);
  tube(new T.Vector3(-GW, 0.02, ND), new T.Vector3(GW, 0.02, ND), 0.025, bar);
  // net hooks along the frame
  const hk = new T.InstancedMesh(new T.SphereGeometry(0.018, 6, 4), bar, 80); let n = 0; const m4 = new T.Matrix4();
  for (let i = 0; i <= 40; i++) m4.makeTranslation(-GW + i * 2 * GW / 40, GH, 0.06), hk.setMatrixAt(n++, m4);
  for (let i = 1; i < 20 && n < 80; i++) for (const s of [-1, 1]) m4.makeTranslation(s * GW, i * GH / 20, 0.06), hk.setMatrixAt(n++, m4);
  hk.count = n; scene.add(hk);
}
const roofY = z => GH + (NTOP - GH) * (z / ND);
// net: rope-mesh texture on real surfaces; the back panel deforms where the ball pushes it and springs back
const net = (() => {
  const CELL = 0.13;
  const tex = canvasTex(128, 128, (g, w) => ART.drawNet(g, w), true);
  tex.encoding = T.sRGBEncoding;
  const mat = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.9, color: 0xf2f2f2 });
  const depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex, alphaTest: 0.35 });
  const mk = g => { const m = new T.Mesh(g, mat); m.customDepthMaterial = depthMat; m.castShadow = true; scene.add(m); return m; };
  // back panel (deformable)
  const cols = 48, rows = 18, bg = new T.PlaneGeometry(2 * GW, NTOP, cols, rows); bg.translate(0, NTOP / 2, ND);
  const bp = bg.attributes.position, buv = bg.attributes.uv, base = [];
  for (let i = 0; i < bp.count; i++) { base.push([bp.getX(i), bp.getY(i)]); buv.setXY(i, bp.getX(i) / CELL, bp.getY(i) / CELL); }
  mk(bg);
  // sides and roof (static, world-space uvs)
  const quad = (pts, uvf) => { const g = new T.BufferGeometry(), p = [], uv = []; for (const q of pts) { p.push(...q); uv.push(...uvf(q)); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return mk(g); };
  for (const x of [-GW, GW]) quad([[x, 0, 0], [x, 0, ND], [x, NTOP, ND], [x, 0, 0], [x, NTOP, ND], [x, GH, 0]], q => [q[2] / CELL, q[1] / CELL]);
  quad([[-GW, GH, 0], [GW, GH, 0], [GW, NTOP, ND], [-GW, GH, 0], [GW, NTOP, ND], [-GW, NTOP, ND]], q => [q[0] / CELL, Math.hypot(q[2], GH - q[1]) / CELL]);
  const N = { cx: 0, cy: 1, a: 0, v: 0, contact: false, r: 0.5, dirty: false };
  return {
    N,
    push(x, y, pen) { N.contact = true; N.cx = x; N.cy = clamp(y, 0.2, NTOP - 0.2); N.a = Math.max(0, pen); N.v = 0; N.r = clamp(0.45 + pen * 0.6, 0.45, 0.85); },
    release(v) { N.contact = false; N.v = v; },
    hit(x, y, amp) { N.cx = x; N.cy = y; N.v = amp * 6; N.contact = false; },
    set(st) { Object.assign(N, st); this.draw(); },
    draw() {
      const r2 = 2 * N.r * N.r;
      for (let i = 0; i < base.length; i++) {
        const [x, y] = base[i], d2 = (x - N.cx) ** 2 + (y - N.cy) ** 2;
        const edge = Math.min(1, (GW - Math.abs(x)) / 0.4) * Math.min(1, y / 0.25) * Math.min(1, (NTOP - y) / 0.25);
        bp.setZ(i, ND + N.a * Math.exp(-d2 / r2) * Math.max(0, edge));
        bp.setY(i, y - Math.abs(N.a) * 0.12 * Math.exp(-d2 / r2) * edge);
      }
      bp.needsUpdate = true; bg.computeVertexNormals();
    },
    update(dt) {
      if (!N.contact) { N.v += (-160 * N.a - 5 * N.v) * dt; N.a += N.v * dt; if (Math.abs(N.a) < 0.002 && Math.abs(N.v) < 0.02) { if (N.a !== 0) { N.a = 0; N.v = 0; this.draw(); } return; } }
      this.draw();
    },
    snap() { return { cx: N.cx, cy: N.cy, a: N.a, r: N.r }; },
  };
})();

// ---------------------------------------------------------------- stadium
const leds = [];
function ledBoard(len, x, z, ry) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.anisotropy = ANISO; tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(len / 14, 1);
  const m = new T.Mesh(new T.PlaneGeometry(len, 0.9), new T.MeshBasicMaterial({ map: tex, toneMapped: false, color: new T.Color(1, 1, 1).multiplyScalar(POST ? 1.7 : 1) }));
  m.position.set(x, 0.45, z); m.rotation.y = ry; scene.add(m);
  const back = new T.Mesh(new T.BoxGeometry(len, 0.95, 0.15), lam(0x0b0f14)); back.position.set(x, 0.47, z); back.rotation.y = ry; back.translateZ(-0.09); scene.add(back);
  const L = { tex, speed: rand(0.04, 0.07) * (Math.random() < 0.5 ? 1 : -1), draw(text, bg, fg) {
    let g = c.getContext('2d'); g.font = '800 40px Barlow, Arial, sans-serif';
    const tw = Math.ceil(g.measureText(text + '   ·   ').width);
    c.width = tw; g = c.getContext('2d'); const h = c.height;
    g.fillStyle = bg; g.fillRect(0, 0, tw, h);
    g.font = '800 40px Barlow, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(text + '   ·   ', 0, h / 2 + 2);
    tex.repeat.set(len / (tw / h * 0.9), 1); tex.dispose(); tex.needsUpdate = true;
  } };
  leds.push(L); return L;
}
const LED = [ledBoard(50, 0, -37.6, 0), ledBoard(39, -25.4, -18, Math.PI / 2), ledBoard(39, 25.4, -18, -Math.PI / 2)];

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
      if (team < 0 || Math.random() < 0.025) continue;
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
stand({ ox: 0, oz: -38.9, ux: 1, uz: 0, wx: 0, wz: -1, len: 66, rows: 30, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 60, wDir: 1, team: s => s > 14 ? 1 : (s > 12.4 ? -1 : 0) });
stand({ ox: -26.6, oz: -17, ux: 0, uz: 1, wx: -1, wz: 0, len: 46, rows: 22, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 2, wDir: -1, team: () => 0 });
stand({ ox: 26.6, oz: -17, ux: 0, uz: 1, wx: 1, wz: 0, len: 46, rows: 22, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 118, wDir: 1, team: () => 0 });
// fondo detrás de la portería (se ve cuando lanzas tú en la Tanda completa)
stand({ ox: 0, oz: 15, ux: 1, uz: 0, wx: 0, wz: 1, len: 56, rows: 24, rise: 0.5, depth: 0.85, y0: 1.3, wBase: 90, wDir: -1, team: () => 0 });

// roof, towers, lights
{
  const dark = lam(0x121922);
  const roof = new T.Mesh(new T.BoxGeometry(72, 0.6, 28), dark); roof.position.set(0, 19.5, -52); scene.add(roof);
  const strip = new T.Mesh(new T.BoxGeometry(70, 0.35, 0.3), new T.MeshBasicMaterial({ color: new T.Color(1, 0.95, 0.82).multiplyScalar(4), toneMapped: false })); strip.position.set(0, 19.05, -38.2); scene.add(strip);
  for (const s of [-1, 1]) {
    const sr = new T.Mesh(new T.BoxGeometry(22, 0.5, 50), dark); sr.position.set(s * 38, 15, -17); scene.add(sr);
    const ss = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 48), strip.material); ss.position.set(s * 27.2, 14.7, -17); scene.add(ss);
    for (const z of [-30, -8]) tube(new T.Vector3(s * 48, 0, z), new T.Vector3(s * 48, 15, z), 0.4, dark);
  }
  const bank = (x, y, z) => {
    const grp = new T.Group(); grp.position.set(x, y, z); scene.add(grp); grp.lookAt(0, 0, -8);
    const frame = new T.Mesh(new T.BoxGeometry(6.4, 3.4, 0.4), dark); grp.add(frame);
    const lm = new T.MeshBasicMaterial({ color: new T.Color(1, 0.98, 0.9).multiplyScalar(POST ? 9 : 1), toneMapped: false, fog: false });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const l = new T.Mesh(new T.PlaneGeometry(1.2, 0.8), lm); l.position.set((i - 1.5) * 1.5, (j - 1) * 1, 0.22); grp.add(l); }
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: POST ? 0.4 : 1 })); sp.scale.set(POST ? 24 : 34, POST ? 24 : 34, 1); sp.position.z = 1; grp.add(sp);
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
  const scr = new T.Mesh(new T.PlaneGeometry(9.2, 3.6), new T.MeshBasicMaterial({ map: boardTex, toneMapped: false, color: new T.Color(1, 1, 1).multiplyScalar(POST ? 1.5 : 1) })); scr.position.z = 0.26; grp.add(scr);
  const leg = new T.Mesh(new T.BoxGeometry(0.6, 6.6, 0.6), lam(0x0b0f14)); leg.position.y = -5.1; grp.add(leg);
}

// crowd (instanced, animated in the vertex shader)
const crowd = (() => {
  const n = fanData.length;
  const body = new T.CapsuleGeometry(0.19, 0.32, 3, 8); body.translate(0, 0.4, 0);
  const head = new T.SphereGeometry(0.11, 10, 8); head.translate(0, 0.86, 0);
  const arms = new T.BoxGeometry(0.62, 0.1, 0.05); arms.translate(0, 1.06, 0); // raised arms holding a scarf
  const hair = new T.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); hair.translate(0, 0.875, 0);
  const ph = new Float32Array(n), tm = new Float32Array(n), wv = new Float32Array(n);
  fanData.forEach((f, i) => { ph[i] = Math.random(); tm[i] = f.team; wv[i] = f.w; });
  for (const g of [body, head, arms, hair]) { g.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1)); g.setAttribute('aTeam', new T.InstancedBufferAttribute(tm, 1)); g.setAttribute('aW', new T.InstancedBufferAttribute(wv, 1)); }
  const mat = isArms => {
    const m = new T.MeshLambertMaterial({ color: new T.Color(0.62, 0.62, 0.62) });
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
  const meshes = [new T.InstancedMesh(body, mat(false), n), new T.InstancedMesh(head, mat(false), n), new T.InstancedMesh(arms, mat(true), n), new T.InstancedMesh(hair, mat(false), n)];
  const skins = D.SKINS;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3(), c = new T.Color(), up = new T.Vector3(0, 1, 0);
  fanData.forEach((f, i) => {
    q.setFromAxisAngle(up, f.ry + rand(-0.15, 0.15)); const s = rand(0.88, 1.06); sc.set(s * rand(0.9, 1.12), s * rand(0.88, 1.1), s);
    m4.compose(v.set(f.x, f.y, f.z), q, sc);
    for (const m of meshes) m.setMatrixAt(i, m4);
    meshes[0].setColorAt(i, c.set('#888')); meshes[2].setColorAt(i, c.set('#888'));
    meshes[1].setColorAt(i, c.set(skins[(i * 5) % skins.length])); meshes[3].setColorAt(i, c.set(D.HAIRS[(i * 3 + (i >> 2)) % D.HAIRS.length]));
  });
  for (const m of meshes) { m.castShadow = false; m.receiveShadow = false; scene.add(m); }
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
  // each set of fans wears its club's colours (plus a few neutral jackets)
  const pal = k => { const a = [k.p, k.p, k.p, k.s, k.shorts]; if (k.pat !== 'plain') a.push(k.s, k.s); return a; };
  return {
    n, paint(hk, ak) {
      const H = pal(hk), Aw = pal(ak), neutral = ['#2a3140', '#1b1f27', '#3a3f4a', '#d9d9d4'];
      fanData.forEach((f, i) => {
        const r = (i * 2654435761 >>> 0) % 1000 / 1000, set = f.team ? Aw : H;
        const col = r < 0.1 ? neutral[i % 4] : set[(i * 7 + (i >> 3)) % set.length];
        meshes[0].setColorAt(i, c.set(col)); meshes[2].setColorAt(i, c.set(r > 0.55 ? set[3] : col));
      });
      meshes[0].instanceColor.needsUpdate = true; meshes[2].instanceColor.needsUpdate = true;
    },
  };
})();

// flags and banners (repainted for each final)
const flags = [], banners = [];
const flagCanvases = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; return c; });
const flagTexs = flagCanvases.map(c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; });
{
  const fmat = i => {
    const m = new T.MeshLambertMaterial({ map: flagTexs[i], side: T.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = CU.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=modelMatrix[3].x*.9+modelMatrix[3].z*.7;float k=(position.x+1.)/2.;transformed.z+=sin(position.x*3.2-uTime*7.+ph)*.16*k;transformed.y+=sin(position.x*2.-uTime*5.+ph)*.06*k;');
    };
    return m;
  };
  const mats = [fmat(0), fmat(1)], pole = lam(0xdddddd), pg = new T.CylinderGeometry(0.02, 0.02, 2.6, 6), fgeo = new T.PlaneGeometry(2, 1.25, 16, 4);
  fgeo.translate(1, 0, 0);
  const pick = fanData.filter(f => f.team === 1 ? Math.random() < 0.025 : Math.random() < 0.01);
  for (const f of pick.slice(0, 48)) {
    const grp = new T.Group(); grp.position.set(f.x, f.y + 0.8, f.z); grp.rotation.y = f.ry + Math.PI / 2; scene.add(grp);
    const p = new T.Mesh(pg, pole); p.position.y = 1.3; grp.add(p);
    const fl = new T.Mesh(fgeo, mats[f.team]); fl.position.y = 2; grp.add(fl);
    flags.push({ grp, ph: Math.random() * 6, team: f.team });
  }
  const banner = (w, x, y, z, ry) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 96;
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = ANISO;
    const m = new T.Mesh(new T.PlaneGeometry(w, w * 96 / 1024), lam(0xffffff, { map: t })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
    const B = { draw(text, bg, fg) { const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 96); g.fillStyle = fg; g.font = '400 66px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 51, 1000); t.needsUpdate = true; } };
    banners.push(B); return B;
  };
  banner(22, -6, 1.0, -38.72, 0); banner(12, -26.42, 1.0, -26, Math.PI / 2); banner(11, 24, 1.0, -38.72, 0);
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
    burst(cols, cx = 0, cz = -7) {
      on = true; const P = (cols || ['#f4f4f0', '#ffe14d']).map(c => new T.Color(c));
      for (let i = 0; i < n; i++) { p.set([cx + rand(-9, 9), rand(8, 16), cz + rand(-9, 9)], i * 3); vel[i] = [rand(-0.6, 0.6), rand(-2.2, -1), rand(-0.6, 0.6)]; const c = P[i % P.length]; col.set([c.r, c.g, c.b], i * 3); }
      g.attributes.color.needsUpdate = true;
    },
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
// shirt print on the back: name (optional) above the number
function printTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = ANISO;
  t.draw = (num, col, name) => {
    const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (name) { g.font = '800 40px Barlow, Arial, sans-serif'; g.fillText(String(name).toUpperCase(), 128, 34, 240); }
    g.font = '400 170px Anton, Impact, sans-serif'; g.fillText(String(num), 128, name ? 156 : 132);
    t.needsUpdate = true;
  };
  return t;
}
// merge several indexed geometries (with their transforms) into one
function mergeGeo(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const [g0, m] of list) {
    const g = g0.index ? g0 : g0; const c = g.clone(); if (m) c.applyMatrix4(m);
    const p = c.attributes.position, n = c.attributes.normal, u = c.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (c.index) for (let i = 0; i < c.index.count; i++) idx.push(c.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const mtx = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
const lath = (pts, seg) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg || 28);
const PG = {
  // torso shaped like a body: waist, ribcage, chest and shoulders (spine-local coordinates)
  torso: lath([[0.001, -0.06], [0.135, -0.06], [0.142, 0.02], [0.138, 0.12], [0.15, 0.22], [0.168, 0.32], [0.18, 0.4], [0.178, 0.45], [0.155, 0.5], [0.1, 0.54], [0.055, 0.555], [0.001, 0.556]], 32),
  shorts: lath([[0.001, -0.2], [0.205, -0.2], [0.2, -0.1], [0.185, 0.0], [0.16, 0.08], [0.001, 0.08]], 24),
  collar: new T.TorusGeometry(0.058, 0.014, 8, 24),
  head: mergeGeo([
    [new T.SphereGeometry(0.112, 24, 18), mtx(0, 0.135, 0, 0.93, 1.06, 1)],                     // skull
    [new T.SphereGeometry(0.075, 18, 12), mtx(0, 0.085, 0.03, 1.05, 0.9, 1.05)],                  // jaw and chin
    [new T.ConeGeometry(0.019, 0.05, 10), mtx(0, 0.122, 0.112, 1, 1, 0.9, 1.25, 0, 0)],           // nose
    [new T.SphereGeometry(0.024, 10, 8), mtx(0.104, 0.13, 0.0, 0.45, 1, 0.8)],                    // ears
    [new T.SphereGeometry(0.024, 10, 8), mtx(-0.104, 0.13, 0.0, 0.45, 1, 0.8)],
  ]),
  eyes: mergeGeo([[new T.SphereGeometry(0.016, 12, 10), mtx(0.036, 0.142, 0.094, 1, 0.8, 0.6)], [new T.SphereGeometry(0.016, 12, 10), mtx(-0.036, 0.142, 0.094, 1, 0.8, 0.6)]]),
  features: mergeGeo([
    [new T.SphereGeometry(0.0085, 8, 6), mtx(0.036, 0.142, 0.103)], [new T.SphereGeometry(0.0085, 8, 6), mtx(-0.036, 0.142, 0.103)], // pupils
    [new T.BoxGeometry(0.04, 0.008, 0.01), mtx(0.037, 0.168, 0.099, 1, 1, 1, 0, 0, -0.12)], [new T.BoxGeometry(0.04, 0.008, 0.01), mtx(-0.037, 0.168, 0.099, 1, 1, 1, 0, 0, 0.12)], // brows
    [new T.BoxGeometry(0.036, 0.006, 0.01), mtx(0, 0.083, 0.103)],                                 // mouth
  ]),
  hair: [
    new T.SphereGeometry(0.12, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),                       // short
    mergeGeo([[new T.SphereGeometry(0.121, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mtx(0, 0, 0, 1, 1, 1, -0.3, 0, 0)], [new T.CapsuleGeometry(0.085, 0.12, 4, 12), mtx(0, -0.1, -0.075, 1.2, 1, 0.6)]]), // long, to the neck
    new T.IcosahedronGeometry(0.128, 2),                                                          // curly / afro
    new T.SphereGeometry(0.117, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),                        // buzz cut
    mergeGeo([[new T.SphereGeometry(0.12, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mtx(0, 0, 0)], [new T.SphereGeometry(0.045, 12, 10), mtx(0, 0.03, -0.12)]]), // bun
  ],
  boot: mergeGeo([[new T.CapsuleGeometry(0.046, 0.15, 4, 12), mtx(0, -0.03, 0.055, 1.05, 0.72, 1, Math.PI / 2, 0, 0)], [new T.SphereGeometry(0.03, 10, 8), mtx(0, -0.012, -0.02, 1.25, 1.1, 1.2)]]),
  // suela con tacos, cinta de las medias, brazalete de capitán y barba
  sole: mergeGeo([[new T.CapsuleGeometry(0.047, 0.15, 4, 12), mtx(0, -0.058, 0.055, 1.1, 0.2, 1.04, Math.PI / 2, 0, 0)], ...[-0.04, 0.03, 0.09, 0.13].flatMap(z => [-1, 1].map(x => [new T.CylinderGeometry(0.008, 0.006, 0.016, 6), mtx(x * 0.024, -0.072, z)]))]),
  tape: new T.CylinderGeometry(0.0715, 0.0715, 0.036, 18, 1, true),
  band: new T.CylinderGeometry(0.069, 0.069, 0.055, 18, 1, true),
  beard: mergeGeo([[new T.SphereGeometry(0.079, 18, 10, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.42, Math.PI * 0.5), mtx(0, 0.093, 0.028, 1.1, 1.0, 1.1)], [new T.BoxGeometry(0.05, 0.011, 0.012), mtx(0, 0.097, 0.106)]]),
  knee: new T.SphereGeometry(0.068, 14, 10),
  // muscled limbs (bottom → top so the faces point outwards)
  thigh: lath([[0.001, -0.47], [0.058, -0.47], [0.066, -0.38], [0.084, -0.24], [0.095, -0.1], [0.094, 0.0], [0.08, 0.05], [0.001, 0.06]], 18),
  uarm: lath([[0.001, -0.31], [0.042, -0.31], [0.05, -0.24], [0.06, -0.14], [0.058, -0.06], [0.066, 0.0], [0.05, 0.05], [0.001, 0.06]], 16),
  farm: lath([[0.001, -0.29], [0.032, -0.29], [0.036, -0.2], [0.05, -0.08], [0.05, -0.02], [0.04, 0.03], [0.001, 0.035]], 14),
  calf: lath([[0.001, -0.4], [0.045, -0.4], [0.048, -0.33], [0.064, -0.2], [0.07, -0.08], [0.062, 0.02], [0.001, 0.02]], 16),
};
const FABRIC = (() => {
  const n = 256, hgt = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] = ((x + y) % 4 < 2 ? 0.18 : 0) + ((x - y + 256) % 4 < 2 ? 0.1 : 0) + 2.6 * Math.sin(x / n * 6.283 * 3 + Math.sin(y / n * 6.283 * 2) * 1.3) * Math.sin(y / n * 6.283 * 1.5 + 0.7) + Math.random() * 0.25;
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), H = (x, y) => hgt[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 0.5, dy = (H(x, y + 1) - H(x, y - 1)) * 0.5, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = ANISO; return t;
})();
const BOOTS = [['#111111', '#f2f2f2'], ['#f4f4f4', '#111111'], ['#ff3d7f', '#1b1b1b'], ['#ff7a1a', '#111111'], ['#1e6bff', '#ffffff'], ['#e8ff3a', '#111111'], ['#00c9a0', '#0b2a3a'], ['#c9ccd2', '#ff3d3d'], ['#ff2a2a', '#ffffff'], ['#111111', '#ff5a1f']];
function makePlayer(k, sc) {
  const sh = k.shadow !== false;
  const M = { shirt: std(k.shirt || '#ffffff'), shorts: std(k.shorts || '#ffffff'), socks: std(k.socks || '#ffffff'), skin: std(k.skin, { roughness: 0.6 }), hair: std(k.hair, { roughness: 0.9 }), boots: std(k.boots || 0x111111, { roughness: 0.4 }), gloves: std(k.gloves || k.skin, { roughness: 0.5 }) };
  const kc = document.createElement('canvas'); kc.width = kc.height = 256;
  M.kitCanvas = kc; M.kitTex = new T.CanvasTexture(kc); M.kitTex.encoding = T.sRGBEncoding; M.kitTex.anisotropy = ANISO;
  M.torso = std(0xffffff, { map: M.kitTex, roughness: 0.7, normalMap: FABRIC, normalScale: new T.Vector2(0.32, 0.32) });
  for (const q of ['shirt', 'shorts', 'socks']) { M[q].normalMap = FABRIC; M[q].normalScale = new T.Vector2(0.25, 0.25); M[q].roughness = 0.72; }
  M.sole = std(0xf2f2f2, { roughness: 0.5 }); M.tape = std(0xf0f0f0, { roughness: 0.8 }); M.bandM = std(0xffd21f, { roughness: 0.6 });
  const root = new T.Group(), tilt = joint(root, 0, 0, 0), face = joint(tilt, 0, 0, 0), pelvis = joint(face, 0, 0, 0);
  const sm = new T.Mesh(PG.shorts, M.shorts); sm.scale.set(1.05, 1, 0.9); sm.position.y = 0.0; sm.castShadow = sh; pelvis.add(sm);
  const spine = joint(pelvis, 0, 0.06, 0);
  const torso = new T.Mesh(PG.torso, M.torso); torso.scale.set(1.28, 1, 0.8); torso.rotation.y = Math.PI; torso.castShadow = sh; spine.add(torso);
  M.collar = std(k.shirt || '#ffffff'); const col = new T.Mesh(PG.collar, M.collar); col.position.set(0, 0.54, 0.005); col.rotation.x = Math.PI / 2; col.scale.set(1.15, 1, 1); spine.add(col);
  const chest = joint(spine, 0, 0.5, 0);
  const nk = new T.Mesh(capGeo(0.05, 0.06), M.skin); nk.position.y = 0.02; chest.add(nk);
  const neck = joint(chest, 0, 0.05, 0);
  const head = new T.Mesh(PG.head, M.skin); head.castShadow = sh; neck.add(head);
  head.add(new T.Mesh(PG.eyes, EYEW)); M.feat = std(0x241a14, { roughness: 0.6 }); head.add(new T.Mesh(PG.features, M.feat));
  const hairs = PG.hair.map((g, i) => { const m = new T.Mesh(g, M.hair); m.position.y = i === 2 ? 0.15 : 0.145; m.rotation.x = i === 1 ? 0 : -0.35; if (i === 2) m.scale.set(0.93, 0.8, 0.96); m.visible = i === 0; m.castShadow = sh && i === 0; head.add(m); return m; });
  M.hairs = hairs;
  M.beard = new T.Mesh(PG.beard, M.hair); M.beard.visible = false; head.add(M.beard);
  M.num = printTex();
  const np = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), new T.MeshStandardMaterial({ map: M.num, transparent: true, roughness: 0.7, depthWrite: false }));
  np.position.set(0, 0.3, -0.136); np.rotation.y = Math.PI; spine.add(np);
  M.crestTex = new T.CanvasTexture(document.createElement('canvas')); M.crestTex.encoding = T.sRGBEncoding;
  const cp = new T.Mesh(new T.PlaneGeometry(0.075, 0.075), new T.MeshStandardMaterial({ map: M.crestTex, transparent: true, roughness: 0.6, depthWrite: false }));
  cp.position.set(0.075, 0.38, 0.137); cp.rotation.x = -0.12; spine.add(cp);
  const arm = side => {
    const s = joint(chest, side * 0.23, -0.03, 0); const ua = new T.Mesh(PG.uarm, M.skin); ua.castShadow = sh; s.add(ua);
    const sl = new T.Mesh(PG.uarm, M.shirt); sl.scale.set(1.14, 0.55, 1.14); sl.position.y = 0.01; sl.castShadow = sh; s.add(sl); // short sleeve
    if (side === 1) { const bd = new T.Mesh(PG.band, M.bandM); bd.position.y = -0.085; bd.visible = false; s.add(bd); M.band = bd; }
    const el = joint(s, 0, -0.29, 0); const fa = new T.Mesh(PG.farm, k.keeper ? M.shirt : M.skin); fa.castShadow = sh; el.add(fa);
    if (k.keeper) { sl.scale.set(1.08, 1.02, 1.08); }
    const hand = joint(el, 0, -0.27, 0);
    const hm = new T.Mesh(new T.SphereGeometry(k.keeper ? 0.088 : 0.055, 12, 10), k.keeper ? M.gloves : M.skin); hm.castShadow = sh; if (k.keeper) hm.scale.set(1, 1.15, 0.7); else { hm.scale.set(0.72, 1.3, 1.02); hm.position.y = -0.025; const th = new T.Mesh(new T.CapsuleGeometry(0.014, 0.035, 3, 6), M.skin); th.position.set(0, -0.02, 0.04); th.rotation.x = 0.6; hand.add(th); } hand.add(hm);
    return { s, el, hand };
  };
  const leg = side => {
    const h = joint(pelvis, side * 0.1, -0.06, 0); const th = new T.Mesh(PG.thigh, M.skin); th.castShadow = sh; h.add(th);
    const ts = new T.Mesh(capGeo(0.1, 0.12), M.shorts); ts.position.y = -0.07; h.add(ts);
    const kn = joint(h, 0, -0.43, 0); const cf = new T.Mesh(PG.calf, M.socks); cf.castShadow = sh; kn.add(cf); const kc = new T.Mesh(PG.knee, M.skin); kc.position.y = 0.02; kn.add(kc);
    const an = joint(kn, 0, -0.42, 0);
    const foot = new T.Mesh(PG.boot, M.boots); foot.castShadow = sh; an.add(foot); an.add(new T.Mesh(PG.sole, M.sole));
    { const tp = new T.Mesh(PG.tape, M.tape); tp.position.y = -0.05; kn.add(tp); M.tapes = (M.tapes || []).concat(tp); }
    return { h, kn, an };
  };
  const P = { root, tilt, face, pelvis, spine, chest, neck, head, L: arm(1), R: arm(-1), LL: leg(1), RL: leg(-1), M };
  (sc || scene).add(root);
  return P;
}
// put a club's kit on a player: shirt pattern, shorts, socks, crest and the print on the back
function dress(P, team, kit, num, name, look) {
  const M = P.M; kit = kit || team.kit;
  ART.drawKit(M.kitCanvas.getContext('2d'), kit, 256, 256); M.kitTex.needsUpdate = true;
  M.shirt.color.set(kit.pat === 'hoops' || kit.pat === 'band' || kit.pat === 'plain' ? kit.p : kit.p);
  M.shorts.color.set(kit.shorts); M.socks.color.set(kit.socks);
  M.num.draw(num, kit.num, name);
  const cc = M.crestTex.image; cc.width = cc.height = 96; const g = cc.getContext('2d'); g.clearRect(0, 0, 96, 96); ART.drawCrest(g, team, 96); M.crestTex.needsUpdate = true;
  M.collar.color.set(kit.pat === 'plain' ? (kit.s !== kit.p ? kit.s : kit.num) : kit.s);
  if (look) {
    P.spine.scale.set(look.w || 1, look.h || 1, look.w || 1); P.neck.scale.set(1 / (look.w || 1), 1 / (look.h || 1), 1 / (look.w || 1));
    if (look.boot) { M.boots.color.set(look.boot[0]); M.sole.color.set(look.boot[1]); }
    M.beard.visible = !!look.beard; if (M.tapes) { const tc = look.tape ? kit.socks : '#f0f0f0'; M.tapes.forEach(t => { t.visible = look.tape !== 2; t.material.color.set(tc); }); }
    M.skin.color.set(look.skin); M.hair.color.set(look.hair); M.hairs.forEach((m, i) => { m.visible = i === (look.style || 0); m.castShadow = m.visible; }); }
}
// keeper kit: a colour that stands out from both clubs' shirts
function keeperKit(a, b) {
  const C = ['#c8f560', '#ff3d7f', '#ff8a1f', '#7b2ff7', '#151515', '#00c2d1', '#ffe14d', '#2bd46b'];
  const dist = (x, y) => { const p = new T.Color(x), q = new T.Color(y); return Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b); };
  let best = C[0], bd = -1;
  for (const c of C) { const d = Math.min(dist(c, a.kit.p), dist(c, a.kit.s), dist(c, b.kit.p), dist(c, b.kit.shorts)); if (d > bd) { bd = d; best = c; } }
  const dark = ART.lum(best) > 0.5;
  return { p: best, s: best, pat: 'plain', shorts: dark ? '#16181c' : '#f2f2f2', socks: best, num: dark ? '#16181c' : '#ffffff', gloves: dark ? '#16181c' : '#c8f560' };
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
// ---- iconic goal celebrations: pose + jump height + spin + flip for time t since the move starts
const CELS = { siuu: '¡Siuuu! Salto con giro', cruzados: 'Brazos cruzados', abiertos: 'Brazos abiertos', corazon: 'Corazón con las manos', silencio: '¡Silencio a la grada!', cielo: 'Mirando al cielo', escudo: 'Besa el escudo', bebe: 'Mece al bebé', baile: '¡A bailar!', voltereta: '¡Voltereta!', telefono: 'La llamada', rodillas: 'De rodillas', avion: 'El avión' };
const CEL_STAR = [['Mbappé', 'cruzados'], ['Vinícius', 'baile'], ['Bellingham', 'abiertos']];
function pickCel(name) { for (const [k, c] of CEL_STAR) if (name && name.includes(k) && Math.random() < 0.75) return c; const ks = Object.keys(CELS); return ks[Math.floor(Math.random() * ks.length)]; }
const CROUCH = pose({ y: 0.84, sp: [0.3, 0, 0], ls: [0.6, 0, 0.25], rs: [0.6, 0, -0.25], lh: [-0.55, 0, 0.05], lk: [0.95, 0, 0], la: [-0.35, 0, 0], rh: [-0.55, 0, -0.05], rk: [0.95, 0, 0], ra: [-0.35, 0, 0] });
const KCELS = { puno: '¡Puño al aire!', rugido: '¡El rugido!', pecho: 'Se golpea el pecho', larguero: 'Colgado del larguero', siuu: '¡Siuuu! Salto con giro', abiertos: 'Brazos abiertos', silencio: '¡Silencio a la grada!', cielo: 'Mirando al cielo', escudo: 'Besa el escudo', baile: '¡A bailar!', rodillas: 'De rodillas', cruzados: 'Brazos cruzados', senala: '¡Aquí está el portero!' };
function pickKCel(far) { const ks = Object.keys(KCELS); if (window.__paradaKCel) return window.__paradaKCel; return far && Math.random() < 0.4 ? ['rugido', 'larguero', 'siuu'][Math.floor(Math.random() * 3)] : ks[Math.floor(Math.random() * ks.length)]; }
function celPose(c, t) {
  let p = STAND, dy = 0, spin = 0, flip = 0;
  const s1 = Math.sin(t * 7), bob = Math.abs(Math.sin(t * 3.5));
  switch (c) {
    case 'siuu': {
      if (t < 0.4) { p = mix(STAND, CROUCH, smooth(t / 0.4)); spin = Math.PI; }
      else if (t < 1.0) { const u = (t - 0.4) / 0.6; dy = Math.sin(u * Math.PI) * 0.75; spin = Math.PI * (1 - smooth(u)); p = pose({ y: 0.975, sp: [0.05, 0, 0], ls: [-0.4, 0, 0.5], rs: [-0.4, 0, -0.5], le: [-0.6, 0, 0], re: [-0.6, 0, 0], lh: [-0.4, 0, 0.1], lk: [0.7, 0, 0], rh: [-0.4, 0, -0.1], rk: [0.7, 0, 0] }); }
      else { const LAND = pose({ y: 0.86, sp: [-0.25, 0, 0], nk: [-0.35, 0, 0], ls: [0.3, 0, 0.8], rs: [0.3, 0, -0.8], lh: [-0.15, 0, 0.42], lk: [0.4, 0, 0], la: [-0.1, 0, -0.3], rh: [-0.15, 0, -0.42], rk: [0.4, 0, 0], ra: [-0.1, 0, 0.3] }); p = mix(CROUCH, LAND, smooth(Math.min(1, (t - 1.0) / 0.15))); }
      break;
    }
    case 'voltereta': {
      if (t < 0.35) p = mix(STAND, CROUCH, smooth(t / 0.35));
      else if (t < 1.15) { const u = (t - 0.35) / 0.8; dy = Math.sin(u * Math.PI) * 1.0; flip = -Math.PI * 2 * smooth(u); p = pose({ y: 0.9, sp: [0.4, 0, 0], ls: [-1.6, 0, 0.3], rs: [-1.6, 0, -0.3], le: [-1.2, 0, 0], re: [-1.2, 0, 0], lh: [-1.7, 0, 0.1], lk: [2.0, 0, 0], rh: [-1.7, 0, -0.1], rk: [2.0, 0, 0] }); }
      else { const u = smooth(Math.min(1, (t - 1.15) / 0.3)); p = mix(CROUCH, pose({ sp: [-0.2, 0, 0], nk: [-0.3, 0, 0], ls: [-0.2, 0, 2.5], rs: [-0.2, 0, -2.5] }), u); }
      break;
    }
    case 'cruzados': p = pose({ sp: [-0.06, 0, 0], nk: [-0.18, 0, 0], ls: [-0.5, -1.25, 0.05], le: [-1.8, 0, 0], rs: [-0.42, 1.25, -0.05], re: [-1.8, 0, 0], lh: [0, 0, 0.12], rh: [0, 0, -0.12] }); break;
    case 'abiertos': p = pose({ sp: [-0.22, 0, 0], nk: [-0.3, 0, 0], ls: [0.05, 0, 1.3], rs: [0.05, 0, -1.3], le: [-0.1, 0, 0], re: [-0.1, 0, 0], lh: [0, 0, 0.12], rh: [0, 0, -0.12] }); break;
    case 'corazon': p = pose({ nk: [0.1, 0, 0], ls: [-0.75, -0.85, 0], le: [-1.55, 0, 0], rs: [-0.75, 0.85, 0], re: [-1.55, 0, 0] }); break;
    case 'silencio': p = pose({ sp: [0.05, 0, 0], ls: [0.1, 0, 0.55], le: [-0.2, 0, 0], rs: [-1.0, 0.95, 0], re: [-2.15, 0, 0], nk: [0.18, 0, 0] }); break;
    case 'cielo': p = pose({ sp: [-0.18, 0, 0], nk: [-0.75, 0, 0], ls: [-2.85, 0, 0.3], rs: [-2.85, 0, -0.3] }); break;
    case 'escudo': { const u = smooth(Math.min(1, t / 0.4)); p = mix(STAND, pose({ sp: [0.12, 0, 0], nk: [0.6, 0, 0], ls: [0.1, 0, 0.3], rs: [-0.75, 1.05, 0], re: [-1.75, 0, 0] }), u); if (t > 1.6) p = mix(p, pose({ nk: [-0.2, 0, 0], sp: [-0.1, 0, 0], ls: [0, 0, 0.4], rs: [-1.2, 0.6, 0], re: [-1.9, 0, 0] }), smooth(Math.min(1, (t - 1.6) / 0.3))); break; }
    case 'bebe': { const w = Math.sin(t * 5) * 0.32; p = pose({ sp: [0.1, 0, w * 0.3], nk: [0.35, 0, 0], ls: [-0.95, -0.95, w], le: [-1.3, 0, 0], rs: [-0.95, 0.95, w], re: [-1.3, 0, 0] }); break; }
    case 'baile': { const a = Math.sin(t * 6.5), b = Math.sin(t * 13); p = pose({ y: 0.95 + Math.abs(b) * 0.04, sp: [0.08, 0, a * 0.22], nk: [0, 0, -a * 0.15], ls: [-0.7 - a * 0.5, 0, 0.6], le: [-1.4, 0, 0], rs: [-0.7 + a * 0.5, 0, -0.6], re: [-1.4, 0, 0], lh: [Math.min(0, -a) * 0.8, 0, 0.12], lk: [Math.max(0, -a) * 1.1, 0, 0], rh: [Math.min(0, a) * 0.8, 0, -0.12], rk: [Math.max(0, a) * 1.1, 0, 0] }); break; }
    case 'telefono': p = pose({ nk: [0, 0, -0.22], ls: [0.15, 0, 0.4], le: [-1.3, 0, 0], rs: [-1.0, 0.2, -0.25], re: [-2.25, 0, 0] }); break;
    case 'puno': { const k = Math.max(0, Math.sin(t * 6)); p = pose({ y: 0.95, sp: [-0.15, 0, 0.1], nk: [-0.45, 0, 0], ls: [0.2, 0, 0.45], le: [-1.3, 0, 0], rs: [-2.1 - k * 0.7, 0, -0.35], re: [-1.2 + k * 1.0, 0, 0], lh: [0, 0, 0.15], rh: [0, 0, -0.15] }); dy = Math.max(0, Math.sin(t * 6)) * 0.08; break; }
    case 'rugido': { const k = 0.5 + 0.5 * Math.sin(t * 4); p = pose({ y: 0.82, sp: [0.25, 0, 0], nk: [-0.55, 0, 0], ls: [0.15, 0, 1.0 + k * 0.2], le: [-1.7, 0, 0], rs: [0.15, 0, -1.0 - k * 0.2], re: [-1.7, 0, 0], lh: [-0.55, 0, 0.35], lk: [0.95, 0, 0], la: [-0.35, 0, 0], rh: [-0.55, 0, -0.35], rk: [0.95, 0, 0], ra: [-0.35, 0, 0] }); break; }
    case 'pecho': { const a = Math.sin(t * 9), l = Math.max(0, a), r = Math.max(0, -a); p = pose({ sp: [-0.12, 0, 0], nk: [-0.3, 0, 0], ls: [-0.55 - l * 0.35, -0.9, 0], le: [-1.9, 0, 0], rs: [-0.55 - r * 0.35, 0.9, 0], re: [-1.9, 0, 0], lh: [0, 0, 0.14], rh: [0, 0, -0.14] }); break; }
    case 'larguero': { const u = smooth(Math.min(1, t / 0.45)), sw = Math.sin(t * 3.2) * 0.35 * u; dy = 0.34 * u; p = pose({ sp: [-0.1 * u, 0, 0], nk: [-0.2, 0, 0], ls: [-3.05 * u, 0, 0.32], le: [-0.1, 0, 0], rs: [-3.05 * u, 0, -0.32], re: [-0.1, 0, 0], lh: [sw, 0, 0.05], lk: [0.3 * u, 0, 0], rh: [sw, 0, -0.05], rk: [0.3 * u, 0, 0] }); break; }
    case 'senala': { const k = Math.sin(t * 5) * 0.12; p = pose({ sp: [-0.18, 0, 0], nk: [-0.25, 0, 0], ls: [-0.6, -1.15, 0], le: [-1.6, 0, 0], rs: [-0.6, 1.15, 0], re: [-1.6 + k, 0, 0] }); break; }
    case 'rodillas': { const u = smooth(Math.min(1, t / 0.35)); p = mix(STAND, KNEE, u); break; }
    default: { const j = bob; p = pose({ y: 0.975 + j * 0.22, ls: [-0.2, 0, 2.4], rs: [-0.2, 0, -2.4], lk: [j * 0.5, 0, 0], rk: [j * 0.5, 0, 0] }); }
  }
  return { p, dy, spin, flip };
}
function gait(ph, k, back) {
  const s = Math.sin(ph), c = Math.cos(ph), b = back ? -1 : 1;
  return pose({
    y: 0.975 - 0.07 * k + 0.05 * k * Math.abs(c), sp: [(0.1 + 0.14 * k) * b, 0.16 * k * s, 0.03 * k * c], nk: [-0.1 * k, -0.14 * k * s, 0],
    lh: [-0.75 * k * s, 0, 0.03], rh: [0.75 * k * s, 0, -0.03],
    lk: [0.12 + 1.3 * k * Math.max(0, c * b), 0, 0], rk: [0.12 + 1.3 * k * Math.max(0, -c * b), 0, 0],
    la: [-0.15 * k + 0.45 * k * Math.max(0, s), 0, 0], ra: [-0.15 * k + 0.45 * k * Math.max(0, -s), 0, 0],
    ls: [0.7 * k * s, 0, 0.14], rs: [-0.7 * k * s, 0, -0.14], le: [-0.25 - 1.2 * k, 0, 0], re: [-0.25 - 1.2 * k, 0, 0],
  });
}

const keeperRig = makePlayer({ keeper: true, skin: '#c98a5e', hair: '#24160d', gloves: '#c8f560' });
const shooterRig = makePlayer({ skin: '#e0b08a', hair: '#2a1a10' });
const refRig = makePlayer({ shirt: '#1b1d22', shorts: '#1b1d22', socks: '#1b1d22', skin: '#e8c09a', hair: '#3b2412', boots: '#0a0a0a' });
refRig.M.num.draw('', '#000'); ART.drawKit(refRig.M.kitCanvas.getContext('2d'), { p: '#1b1d22', s: '#2a2d33', pat: 'plain' }); refRig.M.kitTex.needsUpdate = true;
refRig.root.position.set(-6, 0, -12.5); refRig.face.rotation.y = 0.6; apply(refRig, STAND);
// both squads wait on the halfway line (and run in for the celebrations)
const lineup = [];
for (let i = 0; i < 16; i++) {
  const home = i < 8;
  const P = makePlayer({ shadow: false, skin: '#e0b08a', hair: '#2a1a10' });
  lineup.push({ P, home, idx: i % 8, ph: Math.random() * 6, x: 0, z: 0, head: 0, gx: 0, gz: 0 });
}
function lineupHome(l) { l.x = (l.home ? -8.6 : 1.4) + l.idx * 0.95; l.z = -27.5; l.head = 0; l.P.root.position.set(l.x, 0, l.z); l.P.face.rotation.y = 0; l.P.tilt.rotation.set(0, 0, 0); }
lineup.forEach(lineupHome);

// ball: white league-style ball with colourful curved graphics (own design)
const ballMesh = (() => {
  const tex = canvasTex(1024, 512, (g, w, h) => ART.drawBall(g, w, h));
  const m = new T.Mesh(new T.SphereGeometry(BR, 40, 24), new T.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25, envMap: ENV, envMapIntensity: 0.6 }));
  m.castShadow = true; scene.add(m); return m;
})();

// ---------------------------------------------------------------- trophies (own designs inspired by each competition's cup)
const metalMat = { silver: new T.MeshStandardMaterial({ color: 0xe8ecf0, metalness: 1, roughness: 0.16, envMap: ENV, envMapIntensity: 1.4 }), gold: new T.MeshStandardMaterial({ color: 0xf3c25a, metalness: 1, roughness: 0.2, envMap: ENV, envMapIntensity: 1.4 }) };
const baseMat = new T.MeshStandardMaterial({ color: 0x15110d, roughness: 0.35, metalness: 0.1, envMap: ENV, envMapIntensity: 0.6 });
function lathe(pts, mat, seg) { const m = new T.Mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg || 48), mat); m.castShadow = true; return m; }
function handle(g, mat, y, r, s, rot) { for (const k of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(r, 0.012, 10, 24, Math.PI * 1.25), mat); h.position.set(k * s, y, 0); h.rotation.z = k > 0 ? -Math.PI * 0.62 + (rot || 0) : Math.PI * 0.38 - (rot || 0); g.add(h); } }
function buildTrophy(type, metal) {
  const g = new T.Group(), M = metalMat[metal] || metalMat.silver;
  const base = (h, r) => { const b = lathe([[0, 0], [r, 0], [r, h], [r * 0.86, h + 0.012], [0, h + 0.012]], baseMat); g.add(b); const band = lathe([[r + 0.002, h * 0.35], [r + 0.002, h * 0.65]], M); g.add(band); return h + 0.012; };
  let y;
  switch (type) {
    case 'rey': y = base(0.1, 0.12); g.add(lathe([[0.06, y], [0.03, y + 0.05], [0.025, y + 0.16], [0.05, y + 0.2], [0.13, y + 0.32], [0.15, y + 0.42], [0.14, y + 0.44], [0.12, y + 0.42]], M)); handle(g, M, y + 0.32, 0.09, 0.15, 0.1); g.add(lathe([[0, y + 0.44], [0.11, y + 0.45], [0.04, y + 0.5], [0.015, y + 0.56], [0.03, y + 0.58], [0, y + 0.6]], M)); break;
    case 'super': y = base(0.09, 0.09); g.add(lathe([[0.05, y], [0.02, y + 0.1], [0.02, y + 0.22], [0.1, y + 0.32], [0.12, y + 0.42], [0.09, y + 0.52], [0.06, y + 0.56], [0, y + 0.57]], M)); break;
    case 'super2': y = base(0.07, 0.08); g.add(lathe([[0.05, y], [0.02, y + 0.08], [0.018, y + 0.18], [0.09, y + 0.26], [0.1, y + 0.36], [0.07, y + 0.42], [0, y + 0.43]], M)); handle(g, M, y + 0.3, 0.06, 0.1); break;
    case 'plate': y = base(0.06, 0.1); g.add(lathe([[0.03, y], [0.015, y + 0.06], [0.015, y + 0.1]], M)); { const d = lathe([[0, -0.01], [0.2, -0.01], [0.22, 0.01], [0.2, 0.012], [0, 0.004]], M, 64); d.rotation.x = Math.PI / 2; d.position.y = y + 0.32; g.add(d); } break;
    case 'small': case 'small2': y = base(0.08, 0.08); g.add(lathe([[0.04, y], [0.018, y + 0.08], [0.02, y + 0.14], [0.11, y + 0.22], [0.12, y + 0.34], [0.115, y + 0.35]], M)); if (type === 'small2') handle(g, M, y + 0.26, 0.07, 0.12); break;
    case 'carranza': y = base(0.12, 0.14); g.add(lathe([[0.08, y], [0.04, y + 0.06], [0.035, y + 0.2], [0.09, y + 0.26], [0.17, y + 0.4], [0.19, y + 0.5], [0.18, y + 0.52], [0.16, y + 0.5]], M)); handle(g, M, y + 0.38, 0.1, 0.19, 0.2); g.add(lathe([[0, y + 0.52], [0.15, y + 0.53], [0.06, y + 0.6], [0.02, y + 0.68], [0.05, y + 0.7], [0, y + 0.74]], M)); break;
    case 'tower': y = base(0.08, 0.12); g.add(lathe([[0.09, y], [0.08, y + 0.1], [0.075, y + 0.1], [0.075, y + 0.12], [0.07, y + 0.12], [0.06, y + 0.42], [0.075, y + 0.43], [0.075, y + 0.46], [0.05, y + 0.46], [0.05, y + 0.54], [0.06, y + 0.55], [0, y + 0.62]], M, 8)); break;
    case 'gamper': y = base(0.09, 0.1); g.add(lathe([[0.06, y], [0.025, y + 0.06], [0.02, y + 0.18], [0.1, y + 0.26], [0.13, y + 0.36], [0.12, y + 0.46], [0.1, y + 0.47], [0.11, y + 0.49], [0.05, y + 0.56], [0.02, y + 0.66], [0.04, y + 0.69], [0, y + 0.72]], M)); handle(g, M, y + 0.36, 0.08, 0.13); break;
    case 'bernabeu': y = base(0.1, 0.11); g.add(lathe([[0.07, y], [0.04, y + 0.05], [0.04, y + 0.12], [0.09, y + 0.14], [0.09, y + 0.48], [0.1, y + 0.5], [0.06, y + 0.56], [0, y + 0.58]], M)); handle(g, M, y + 0.36, 0.075, 0.1); break;
    case 'globe': y = base(0.1, 0.1); g.add(lathe([[0.05, y], [0.02, y + 0.06], [0.02, y + 0.2]], M)); { const s = new T.Mesh(new T.SphereGeometry(0.12, 32, 20), M); s.position.y = y + 0.32; s.castShadow = true; g.add(s); const r = new T.Mesh(new T.TorusGeometry(0.135, 0.008, 8, 48), M); r.position.y = y + 0.32; r.rotation.x = 1.2; g.add(r); } break;
    // diseños originales para las competiciones internacionales (no son réplicas)
    case 'orejona': y = base(0.12, 0.13); g.add(lathe([[0.08, y], [0.035, y + 0.06], [0.03, y + 0.2], [0.07, y + 0.26], [0.16, y + 0.4], [0.18, y + 0.52], [0.16, y + 0.62], [0.17, y + 0.64], [0.15, y + 0.64]], M)); for (const k of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(0.15, 0.016, 10, 40, Math.PI * 1.5), M); h.scale.set(0.8, 1.25, 1); h.position.set(k * 0.2, y + 0.44, 0); h.rotation.z = k > 0 ? -Math.PI * 0.75 : Math.PI * 0.25; g.add(h); } break;
    case 'crown': y = base(0.12, 0.12); g.add(lathe([[0.07, y], [0.04, y + 0.08], [0.04, y + 0.24], [0.12, y + 0.32], [0.14, y + 0.44], [0.13, y + 0.46]], M)); handle(g, M, y + 0.36, 0.08, 0.14); for (let i = 0; i < 6; i++) { const sp = new T.Mesh(new T.ConeGeometry(0.022, 0.09, 8), M); const a = i / 6 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.1, y + 0.52, Math.sin(a) * 0.1); g.add(sp); } g.add(lathe([[0, y + 0.46], [0.12, y + 0.46], [0.11, y + 0.5], [0, y + 0.5]], M)); break;
    case 'world': y = base(0.08, 0.1); { const gr = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.035, 40), new T.MeshStandardMaterial({ color: '#0f6b3a', roughness: 0.25, metalness: 0.3 })); gr.position.y = y + 0.02; g.add(gr); y += 0.04;
      for (let i = 0; i < 3; i++) { const pts = []; for (let j = 0; j <= 20; j++) { const t = j / 20, a = i * 2.09 + t * 2.4, r = 0.075 - 0.04 * Math.sin(t * Math.PI) + 0.03 * t; pts.push(new T.Vector3(Math.cos(a) * r, y + t * 0.4, Math.sin(a) * r)); } const tb = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 30, 0.028 - i * 0.003, 10), M); g.add(tb); }
      const s = new T.Mesh(new T.SphereGeometry(0.11, 32, 20), M); s.position.y = y + 0.5; g.add(s); } break;
    case 'africa': y = base(0.14, 0.11); g.add(lathe([[0.06, y], [0.03, y + 0.06], [0.03, y + 0.26], [0.1, y + 0.32], [0.12, y + 0.48], [0.1, y + 0.56], [0.11, y + 0.58], [0.04, y + 0.64], [0.02, y + 0.7], [0, y + 0.72]], M)); handle(g, M, y + 0.44, 0.07, 0.12); break;
    case 'nations': y = base(0.1, 0.1); g.add(lathe([[0.08, y], [0.06, y + 0.1], [0.05, y + 0.4], [0.075, y + 0.5], [0.06, y + 0.62], [0.025, y + 0.72], [0, y + 0.82]], M, 12)); { const r = new T.Mesh(new T.TorusGeometry(0.085, 0.01, 8, 40), M); r.position.y = y + 0.5; r.rotation.x = Math.PI / 2; g.add(r); } break;
    case 'cup3': y = base(0.1, 0.1); g.add(lathe([[0.06, y], [0.02, y + 0.1], [0.02, y + 0.2], [0.14, y + 0.3], [0.16, y + 0.38], [0.15, y + 0.4]], M)); handle(g, M, y + 0.31, 0.08, 0.15, 0.15); break;
    default: y = base(0.09, 0.1); g.add(lathe([[0.05, y], [0.02, y + 0.08], [0.02, y + 0.16], [0.12, y + 0.26], [0.13, y + 0.38], [0.12, y + 0.4], [0.11, y + 0.38]], M)); handle(g, M, y + 0.28, 0.08, 0.13); break;
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // ribbons in the winners' colours, tied when the cup is presented
  const rib = new T.Group(); rib.visible = false; g.add(rib); g.userData.rib = rib;
  g.userData.ribbon = cols => {
    rib.clear(); rib.visible = true;
    cols.forEach((c, i) => { for (const k of [-1, 1]) { const r = new T.Mesh(new T.PlaneGeometry(0.035, 0.3, 1, 6), new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: 0.5 })); const p = r.geometry.attributes.position; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getY(j) * 9 + i) * 0.02); r.position.set(k * (0.1 + i * 0.03), y + 0.12, 0.02 * i); r.rotation.z = k * 0.12; rib.add(r); } });
  };
  return g;
}
const trophySpot = new T.Group(); scene.add(trophySpot);
const pedestal = (() => { const p = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 1.1, 32), new T.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.3, metalness: 0.3, envMap: ENV })); p.position.y = 0.55; p.castShadow = true; trophySpot.add(p); return p; })();
let trophy = null;
function placeTrophy(t) { if (trophy) trophy.removeFromParent(); trophy = buildTrophy(t.trophy, t.metal); trophy.position.set(0, 1.1, 0); trophySpot.add(trophy); }
function trophyHome() { trophySpot.position.set(-9.5, 0, -26.8); trophySpot.rotation.y = 0.3; if (trophy) { trophySpot.add(trophy); trophy.position.set(0, 1.1, 0); trophy.rotation.set(0, 0, 0); } }
// winners' podium for the ceremony
const podium = (() => {
  const g = new T.Group(); g.visible = false; scene.add(g);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
  const top = new T.Mesh(new T.BoxGeometry(7.5, 0.5, 2.6), new T.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.4, metalness: 0.2, envMap: ENV })); top.position.y = 0.25; top.receiveShadow = top.castShadow = true; g.add(top);
  const front = new T.Mesh(new T.PlaneGeometry(7.5, 0.5), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); front.position.set(0, 0.25, 1.302); g.add(front);
  const carpet = new T.Mesh(new T.PlaneGeometry(1.6, 15), new T.MeshStandardMaterial({ color: 0x8c1c2b, roughness: 0.9 })); carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.012, 8.8); carpet.receiveShadow = true; g.add(carpet);
  g.draw = (text, bg, fg) => { const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 1024, 128); x.fillStyle = fg; x.font = '400 72px Anton, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 68, 990); tex.needsUpdate = true; };
  return g;
})();
// fireworks
const fireworks = (() => {
  const n = 3600, p = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  const tex = canvasTex(64, 64, (x, w) => { const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, w); });
  const pts = new T.Points(g, new T.PointsMaterial({ size: 0.9, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false })); pts.frustumCulled = false; scene.add(pts);
  for (let i = 0; i < n; i++) p[i * 3 + 1] = -99;
  let next = 0, cols = [new T.Color('#ffffff')], timer = 0, on = false;
  const burst = (x, y, z) => {
    const c = cols[(Math.random() * cols.length) | 0], m = 180;
    for (let k = 0; k < m; k++) {
      const i = next; next = (next + 1) % n;
      const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), sp = rand(7, 10);
      p.set([x, y, z], i * 3); vel.set([r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp], i * 3); life[i] = rand(1.4, 2.2);
      col.set([c.r * 2.2, c.g * 2.2, c.b * 2.2], i * 3);
    }
    if (A.ctx) { tn(rand(60, 90), 0.6, 0.35, 'sine', 30); nz(0.5, 1200, 0.5, 0.18, 'bandpass', 0.02); }
  };
  return {
    start(cs) { cols = cs.map(c => new T.Color(c)).concat([new T.Color('#ffffff')]); on = true; timer = 0; },
    stop() { on = false; for (let i = 0; i < n; i++) p[i * 3 + 1] = -99; g.attributes.position.needsUpdate = true; },
    update(dt) {
      if (on) { timer -= dt; if (timer <= 0) { timer = rand(0.25, 0.7); const s = Math.random() < 0.5 ? -1 : 1; burst(rand(-30, 30), rand(26, 40), rand(-55, -25) * (Math.random() < 0.2 ? -0.1 : 1) + (s > 2 ? 0 : 0)); } }
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) continue; life[i] -= dt;
        vel[i * 3 + 1] -= 6 * dt; const d = Math.exp(-1.6 * dt); vel[i * 3] *= d; vel[i * 3 + 1] *= d; vel[i * 3 + 2] *= d;
        p[i * 3] += vel[i * 3] * dt; p[i * 3 + 1] += vel[i * 3 + 1] * dt; p[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const f = Math.exp(-2.2 * dt); col[i * 3] *= f; col[i * 3 + 1] *= f; col[i * 3 + 2] *= f;
        if (life[i] <= 0) p[i * 3 + 1] = -99;
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
})();

// ---------------------------------------------------------------- audio
const A = { ctx: null, master: null, bed: null, noise: null, on: store('parada-sound') !== '0' };
function audioInit() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {}); return; }
  try {
    const ctx = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
    A.master = ctx.createGain(); A.master.gain.value = A.on ? 0.8 : 0; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25; A.master.connect(comp).connect(ctx.destination);
    A.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = A.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2; }
    const src = ctx.createBufferSource(); src.buffer = A.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    A.bed = ctx.createGain(); A.bed.gain.value = 0.09; src.connect(bp).connect(A.bed).connect(A.master); src.start();
    setTimeout(audioBuses, 0);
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
  chant() { if (AU.crowd !== undefined && A.ctx) { fans.busy = 0; fans.idle(); return; }
    const v = [[520, 900], [460, 1850], [520, 900], [460, 1850], [520, 900], [460, 1850], [500, 1000]];
    const len = [0.36, 0.5, 0.36, 0.5, 0.36, 0.36, 0.7]; let at = 0;
    v.forEach((fs, i) => { fs.forEach((f, j) => nz(len[i], f, 6, j ? 0.07 : 0.11, 'bandpass', at, 0.05)); at += len[i] + 0.04; });
    for (let i = 0; i < 6; i++) tn(70, 0.25, 0.5, 'sine', 42, i * 0.45);
  },
  claps() { for (let i = 0; i < 9; i++) nz(0.06, 1500, 0.8, i % 3 === 2 ? 0.0001 : 0.22, 'bandpass', i * 0.24); },
  pitos() { for (let i = 0; i < 6; i++) { const f = rand(2200, 3400); tn(f, rand(0.6, 1.1), 0.025, 'sine', f * rand(0.85, 1.1), rand(0, 0.4)); } },
};

// ---------------------------------------------------------------- crowd chants (synthesised choir) and music (original, sequenced live)
const VOW = { a: [800, 1150, 2900], e: [420, 1750, 2600], i: [300, 2150, 2950], o: [460, 820, 2830], u: [330, 700, 2500] };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const AU = { rev: null, crowd: null, music: null, song: null, seq: null };
function audioBuses() {
  if (!A.ctx || AU.crowd) return;
  const c = A.ctx;
  // stadium reverb: long, dark decaying noise
  const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  AU.rev = c.createConvolver(); AU.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.55; AU.rev.connect(rg).connect(A.master);
  AU.crowd = c.createGain(); AU.crowd.gain.value = 1; AU.crowd.connect(A.master); const cs = c.createGain(); cs.gain.value = 0.7; AU.crowd.connect(cs).connect(AU.rev);
  AU.music = c.createGain(); AU.music.gain.value = 0; AU.music.connect(A.master); const ms = c.createGain(); ms.gain.value = 0.18; AU.music.connect(ms).connect(AU.rev);
}
// a crowd singing: many detuned voices through vowel formants; notes = [[vowel, midi, beats], ...] (midi < 0 = rest, 'x' = clap)
function sing(notes, o) {
  if (!A.ctx || !A.on) return 0; audioBuses();
  o = Object.assign({ bpm: 132, level: 0.5, pan: 0, at: 0, bombo: true, voices: 9 }, o || {});
  const c = A.ctx, b = 60 / o.bpm, t0 = c.currentTime + 0.05 + o.at;
  const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (pan.pan) pan.pan.value = o.pan; pan.connect(AU.crowd);
  const env = c.createGain(); env.gain.value = 0.0001; env.connect(pan);
  const fs = [0, 1, 2].map(k => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = [7, 9, 11][k]; const g = c.createGain(); g.gain.value = [1.6, 0.9, 0.36][k] * o.level; f.connect(g).connect(env); return f; });
  const src = c.createGain(); src.gain.value = 1 / Math.sqrt(o.voices); fs.forEach(f => src.connect(f));
  const oscs = [];
  for (let v = 0; v < o.voices; v++) {
    const os = c.createOscillator(); os.type = 'sawtooth'; os.detune.value = rand(-38, 38) + (v % 4 === 3 ? -1200 : 0);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = rand(4, 6.5); lg.gain.value = rand(6, 14); lfo.connect(lg).connect(os.detune);
    os.connect(src); oscs.push(os, lfo);
  }
  // breath: shouted noise through the same formants
  const nzs = c.createBufferSource(); nzs.buffer = A.noise; nzs.loop = true; const ng = c.createGain(); ng.gain.value = 0.5; nzs.connect(ng); fs.forEach(f => ng.connect(f)); oscs.push(nzs);
  let t = t0;
  for (const [v, m, beats] of notes) {
    const d = beats * b;
    if (v === 'x') { // clap
      for (let k = 0; k < 3; k++) nz(0.05, 1300 + k * 400, 0.9, 0.12 * o.level * 2, 'bandpass', t - c.currentTime + k * 0.008);
    } else if (m >= 0) {
      const f = mtof(m), F = VOW[v] || VOW.a;
      oscs.forEach((os, i) => { if (os.frequency && os.type === 'sawtooth') os.frequency.setTargetAtTime(f, t - 0.01, 0.025); });
      fs.forEach((fl, k) => fl.frequency.setTargetAtTime(F[k], t - 0.015, 0.02));
      env.gain.setTargetAtTime(1, t, 0.03); env.gain.setTargetAtTime(0.25, t + d * 0.75, 0.04);
      if (o.bombo && beats >= 1) tn(68, 0.28, 0.35 * o.level * 2, 'sine', 40, t - c.currentTime);
    } else env.gain.setTargetAtTime(0.0001, t, 0.04);
    t += d;
  }
  env.gain.setTargetAtTime(0.0001, t, 0.08);
  oscs.forEach(os => { os.start(t0 - 0.02); os.stop(t + 0.6); });
  return t - c.currentTime;
}
const deacc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function teamWord(team) { // the word the fans shout: the most recognisable part of the club name
  const skip = /^(real|club|cd|cf|fc|ud|sd|ca|rc|rcd|cp|ad|ud|sad|deportivo|atletico|de|del|la|el|b)$/i;
  const w = team.name.split(/\s+/).filter(x => !skip.test(deacc(x)) && x.length > 2);
  const map = { 'Atlético de Madrid': 'Atleti', 'FC Barcelona': 'Barça', 'Real Madrid': 'Madrid', 'Athletic Club': 'Athletic' };
  return map[team.name] || w[0] || team.short;
}
function syllables(word) { const v = deacc(word).match(/[aeiou]+/g) || ['o']; return v.slice(0, 4).map(g => g[0] === 'u' && g.length > 1 ? g[1] : g[0]); }
const CHANTS = {
  team(team, o) { // "Be-tis! Be-tis!" + three claps, twice
    const s = syllables(teamWord(team)), n = s.length;
    const mel = n === 1 ? [62] : n === 2 ? [64, 60] : n === 3 ? [64, 64, 60] : [62, 64, 62, 59];
    const dur = n === 1 ? [1] : n === 2 ? [0.75, 1.25] : n === 3 ? [0.5, 0.5, 1] : [0.5, 0.5, 0.5, 0.5];
    const ph = s.map((v, i) => [v, mel[i], dur[i]]).concat([['x', 0, 0.5], ['x', 0, 0.5], ['x', 0, 1]]);
    return sing(ph.concat(ph, ph), o);
  },
  oe(o) { // original tune on o-e
    const m = [['o', 60, 0.5], ['e', 64, 1], ['o', 60, 0.5], ['e', 64, 1], ['o', 60, 0.5], ['e', 64, 0.5], ['e', 67, 0.5], ['e', 65, 1.5], [0, -1, 0.5],
      ['o', 62, 0.5], ['e', 65, 1], ['o', 62, 0.5], ['e', 65, 1], ['o', 62, 0.5], ['e', 64, 0.5], ['o', 62, 0.5], ['e', 60, 1.5]];
    return sing(m, o);
  },
  ole(o) { return sing([['o', 62, 0.5], ['e', 67, 1.5], [0, -1, 0.5], ['o', 62, 0.5], ['e', 67, 1.5]], Object.assign({ bpm: 120 }, o)); },
  campeones(o) { // "cam-pe-o-nes, cam-pe-o-nes, o-e o-e o-e"
    const c1 = [['a', 64, 0.5], ['e', 64, 0.5], ['o', 67, 0.5], ['e', 64, 1]], c2 = [['a', 65, 0.5], ['e', 65, 0.5], ['o', 69, 0.5], ['e', 65, 1]];
    return sing(c1.concat([[0, -1, 0.5]], c2, [[0, -1, 0.5], ['o', 67, 0.5], ['e', 72, 0.5], ['o', 67, 0.5], ['e', 72, 0.5], ['o', 67, 0.5], ['e', 71, 1.5]]), Object.assign({ bpm: 126 }, o));
  },
  himno(team, o) { // cada estadio tiene su propia canción: melodía generada a partir del nombre del club
    let h = 7; for (const ch of String(team.id || team.name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) / 16777216; };
    const sc = [0, 2, 4, 5, 7, 9, 11, 12], root = 57 + Math.floor(rnd() * 6), vw = ['o', 'e', 'a', 'o', 'e'], ph = [];
    let deg = 4; for (let i = 0; i < 8; i++) { deg = Math.max(0, Math.min(7, deg + Math.floor(rnd() * 5) - 2)); ph.push([vw[Math.floor(rnd() * 5)], root + sc[deg], i === 3 || i === 7 ? 1.5 : rnd() < 0.5 ? 0.5 : 1]); }
    ph[7][1] = root; const s2 = syllables(teamWord(team)).map((v, i) => [v, root + (i % 2 ? 4 : 7), 0.75]);
    return sing(ph.concat([[0, -1, 0.5]], ph, s2, [['x', 0, 0.5], ['x', 0, 0.5], ['x', 0, 1]]), Object.assign({ bpm: 112 + (h % 30) }, o));
  },
  bombo(team, o) { // ritmo de tambor propio de cada grada
    if (!A.ctx || !A.on) return 0; let h = 3; for (const ch of String(team.id || team.name)) h = (h * 17 + ch.charCodeAt(0)) >>> 0;
    const pats = [[1, 0, 1, 0, 1, 1, 1, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 1, 1, 0, 1, 1, 1]], p = pats[h % 4], step = 60 / (124 + h % 24) / 2, lv = (o && o.level) || 0.5;
    let at = 0; for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { if (p[i]) { tn(64, 0.3, 0.45 * lv, 'sine', 38, at); nz(0.05, 900, 0.7, 0.05 * lv, 'bandpass', at); } at += step; }
    if (h % 3 === 0) for (let i = 0; i < 3; i++) tn(233, 0.5, 0.05 * lv, 'sawtooth', 233, at + i * 0.6); // trompeta
    return at;
  },
  palmas(o) { // bombo + claps building up
    if (!A.ctx || !A.on) return 0; let at = 0;
    for (let i = 0; i < 12; i++) { const gap = Math.max(0.16, 0.5 - i * 0.03); nz(0.05, 1500, 0.8, 0.2, 'bandpass', at); tn(66, 0.25, 0.3, 'sine', 40, at); at += gap; }
    return at;
  },
};
// background music: original stadium anthem / victory / defeat themes
const SONGS = {
  menu: { bpm: 112, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bass: [45, 41, 48, 43], drums: 1,
    lead: [[69, 2], [72, 2], [76, 3], [74, 1], [72, 4], [-1, 4], [65, 2], [69, 2], [72, 3], [71, 1], [67, 4], [-1, 4], [64, 2], [67, 2], [72, 3], [71, 1], [69, 2], [67, 2], [64, 4], [67, 2], [71, 2], [74, 4], [71, 2], [67, 2], [69, 8]] },
  win: { bpm: 126, chords: [[62, 66, 69], [55, 59, 62], [59, 62, 66], [57, 61, 64]], bass: [38, 43, 47, 45], drums: 2, brass: true,
    lead: [[74, 2], [74, 1], [76, 1], [78, 4], [74, 4], [79, 2], [78, 2], [76, 2], [74, 2], [71, 4], [-1, 4], [71, 2], [73, 2], [74, 2], [76, 2], [78, 3], [76, 1], [74, 4], [73, 2], [74, 2], [76, 4], [-1, 4]] },
  epic: { bpm: 120, chords: [[62, 65, 69], [58, 62, 65], [53, 57, 60], [60, 64, 67]], bass: [38, 34, 41, 36], drums: 2, brass: true,
    lead: [[74, 2], [76, 2], [77, 4], [76, 2], [74, 2], [72, 4], [70, 2], [72, 2], [74, 6], [-1, 2], [69, 2], [70, 2], [72, 4], [74, 2], [76, 2], [77, 3], [79, 1], [81, 6], [-1, 2], [81, 2], [79, 2], [77, 4], [76, 2], [74, 2], [76, 4], [72, 4], [74, 8], [-1, 4]] },
  intro: { bpm: 92, chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], bass: [38, 33, 35, 31], drums: 2, brass: true,
    lead: [[69, 3], [69, 1], [74, 4], [73, 2], [71, 2], [69, 4], [-1, 2], [66, 2], [71, 3], [69, 1], [67, 4], [66, 2], [64, 2], [66, 8], [69, 3], [69, 1], [76, 4], [74, 2], [73, 2], [74, 4], [71, 4], [79, 3], [78, 1], [76, 4], [73, 4], [74, 8]] },
  lose: { bpm: 76, chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], bass: [38, 34, 41, 36], drums: 0,
    lead: [[69, 4], [67, 2], [65, 2], [62, 8], [65, 4], [64, 2], [62, 2], [60, 8], [62, 4], [65, 4], [64, 4], [60, 4], [62, 16]] },
};
const music = {
  cur: null, step: 0, next: 0, li: 0, lt: 0, timer: 0,
  want(name) {
    if (!A.ctx || !AU.music) { this.cur = null; return; }
    if (!CFG.music) name = null;
    if (name === this.cur) return;
    const c = A.ctx; AU.music.gain.setTargetAtTime(0, c.currentTime, 0.4);
    clearInterval(this.timer); this.cur = name;
    if (!name) return;
    const S0 = SONGS[name]; this.step = 0; this.li = 0; this.lt = 0; this.next = c.currentTime + 0.9;
    setTimeout(() => { if (this.cur === name) AU.music.gain.setTargetAtTime(name === 'win' ? 1.1 : 0.95, c.currentTime, 0.5); }, 700);
    this.timer = setInterval(() => this.tick(S0, name), 40);
  },
  tick(S0, name) {
    const c = A.ctx; if (this.cur !== name) return; const sp = 60 / S0.bpm / 4;
    while (this.next < c.currentTime + 0.25) {
      const st = this.step, bar = Math.floor(st / 16) % 4, s16 = st % 16, t = this.next;
      if (s16 === 0) S0.chords[bar].forEach(m => this.pad(mtof(m), t, sp * 16));
      if (S0.drums && (s16 % 2 === 0)) this.bass(mtof(S0.bass[bar] + (s16 % 8 === 6 ? 12 : 0)), t, sp * 1.6);
      if (!S0.drums && s16 % 8 === 0) this.bass(mtof(S0.bass[bar]), t, sp * 7);
      if (S0.drums) {
        if (s16 === 0 || s16 === 8 || (S0.drums > 1 && s16 === 10)) this.kick(t);
        if (s16 === 4 || s16 === 12) this.snare(t);
        if (s16 % 2 === 0) this.hat(t, s16 % 4 === 2 ? 0.05 : 0.03);
      }
      if (st >= this.lt) { const [m, d] = S0.lead[this.li % S0.lead.length]; if (m > 0) this.lead(mtof(m), t, d * sp, S0.brass); this.lt = st + d; this.li++; }
      this.next += sp; this.step++;
    }
  },
  out(node) { node.connect(this.dest || AU.music); },
  sting(kind) {
    if (!A.ctx || !CFG.music) return; const c = A.ctx, g = c.createGain(); g.gain.value = kind === 'title' ? 1.6 : 1.3; g.connect(A.master);
    const N = { goal: [[67, 0.11], [72, 0.11], [76, 0.11], [79, 0.5], [76, 0.12], [79, 0.7]], kick: [[62, 0.14], [69, 0.14], [74, 0.55]], title: [[62, 0.2], [69, 0.2], [74, 0.2], [78, 0.5], [76, 0.2], [78, 0.25], [81, 1.1]], half: [[69, 0.25], [66, 0.25], [62, 0.7]] }[kind] || [];
    let t = c.currentTime + 0.05; this.dest = g;
    for (const [m, d] of N) { this.lead(mtof(m), t, d * 0.95, true); this.lead(mtof(m - 12), t, d * 0.95, true); t += d; }
    if (kind !== 'half') { this.kick(c.currentTime + 0.05); this.kick(t - 0.6); }
    this.dest = null; setTimeout(() => g.disconnect(), (t - c.currentTime + 1) * 1000);
  },
  pad(f, t, d) { const c = A.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.35); g.gain.setValueAtTime(0.05, t + d - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.2); lp.connect(g); this.out(g); for (const dt of [-9, 0, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + d + 0.3); } },
  bass(f, t, d) { const c = A.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 380; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(lp).connect(g); this.out(g); o.start(t); o.stop(t + d + 0.05); },
  kick(t) { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); o.connect(g); this.out(g); o.start(t); o.stop(t + 0.35); },
  snare(t) { const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7; g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); s.connect(f).connect(g); this.out(g); s.start(t, Math.random()); s.stop(t + 0.22); },
  hat(t, v) { const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(v * 2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f).connect(g); this.out(g); s.start(t, Math.random()); s.stop(t + 0.06); },
  lead(f, t, d, brass) {
    const c = A.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(brass ? 900 : 2200, t); if (brass) lp.frequency.linearRampToValueAtTime(2600, t + 0.08);
    const peak = brass ? 0.09 : 0.075; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + (brass ? 0.04 : 0.02)); g.gain.setValueAtTime(peak * 0.8, t + Math.max(0.05, d - 0.06)); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.08);
    lp.connect(g); this.out(g);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.2; vg.gain.value = 7; vib.connect(vg);
    for (const [type, dt] of brass ? [['sawtooth', -6], ['sawtooth', 6]] : [['square', 0], ['triangle', 1200]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = dt; vg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + d + 0.1); }
    vib.start(t); vib.stop(t + d + 0.1);
  },
};
// the stands' repertoire, chosen by what is happening
const fans = {
  busy: 0,
  now() { return A.ctx ? A.ctx.currentTime : 0; },
  idle() { // between shots
    if (fans.now() < this.busy) return; const r = Math.random(); let d;
    if (r < 0.3) d = CHANTS.team(HT, { pan: -0.15, level: 0.55 });
    else if (r < 0.46) d = CHANTS.himno(HT, { pan: -0.1, level: 0.5 });
    else if (r < 0.58) d = CHANTS.bombo(HT, { level: 0.55 });
    else if (r < 0.7) d = CHANTS.oe({ pan: -0.1, level: 0.5 });
    else if (r < 0.86) d = CHANTS.team(AT, { pan: 0.65, level: 0.32, voices: 7 });
    else d = CHANTS.palmas();
    this.busy = fans.now() + (d || 0) + rand(2, 5);
  },
  saved() { this.busy = fans.now() + 6; CHANTS.ole({ level: 0.6, at: 0.6 }); setTimeout(() => { if (phase === 'result' || phase === 'replay' || phase === 'home') CHANTS.team(HT, { level: 0.6, bpm: 140 }); }, 2600); },
  conceded() { this.busy = fans.now() + 6; CHANTS.team(AT, { pan: 0.65, level: 0.45, at: 0.8, bpm: 140 }); },
  won(team) { this.busy = fans.now() + 9; const home = team === HT; CHANTS.campeones({ pan: home ? -0.1 : 0.6, level: home ? 0.65 : 0.45 }); },
};

// ---------------------------------------------------------------- game state
const match = { home: [], away: [], winner: null, saves: 0, rs: 0 };
// torneo en curso (liga, grupos o eliminatorias) y etiqueta del partido actual
const SE = window.PARADA_SEASON;
let SEA = SE.load(), MX = { label: 'Final', final: true };
// modo de juego: 'portero' (solo paras), 'tanda' (paras y tiras) o 'partido' (90 minutos)
let PMODE = 'portero';
// lanzamiento del jugador: punto de mira en la portería y potencia
const U = { on: false, aim: { x: 0, y: 1.1 }, charging: false, pw: 0, go: false, plan: null, kdT: 0 };
let myKK = null, rivalKK = null;
let phase = 'menu', pt = 0, gt = 0, shotN = 0;
const K = { R: keeperRig, x: 0, vx: 0, st: 'stand', t: 0, d: null, lock: true, ph: 0, buffered: null, divedAt: -9, dived: false, minHand: 9 };
const S = { R: shooterRig, x: 0, z: -15, head: 0, st: 'off', t: 0, ph: 0, spd: 0, foot: 1, plan: null, info: null, react: null };
const B = { p: new T.Vector3().copy(SPOT), v: new T.Vector3(), curve: 0, live: false, held: false, inGoal: false, outside: false, touched: false, post: false, kickT: 0, result: null, target: null };
let shake = 0, chantT = 4, flashT = 0;

// ---------------------------------------------------------------- input
const inp = { kx: 0, ky: 0, jx: 0, jy: 0, gx: 0, gy: 0 };
const keys = new Set();
const KD = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' };
const DIVEKEYS = [' ', 'j', 'k', 'l', 'x', 'shift'];
const primary = () => $('menuCard').hidden ? $('again') : $('start');
function keyAxes() { inp.kx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0); inp.ky = (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0); }
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  const k = e.key.toLowerCase();
  if (!$('panel').hidden) { if ((k === ' ' || k === 'enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); primary()?.click(); } return; }
  if (phase === 'intro' && (k === 'escape' || k === 'enter' || k === ' ')) { e.preventDefault(); hidePresent(); if (pt < INTRO - 0.8) pt = INTRO - 0.8; return; }
  if (['replay', 'cine', 'cere'].includes(phase)) { if (k === 'escape' || k === 'enter' || k === ' ') { e.preventDefault(); skip(); } return; }
  if (window.PARTIDO && PARTIDO.active) { if (KD[k]) { e.preventDefault(); keys.add(KD[k]); keyAxes(); } PARTIDO.key(k, true, e); return; }
  if (KD[k]) { e.preventDefault(); keys.add(KD[k]); keyAxes(); }
  if (DIVEKEYS.includes(k)) { e.preventDefault(); if (e.repeat) return; if (U.on) uCharge(); else requestDive(inp.kx, inp.ky, 1); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (window.PARTIDO && PARTIDO.active) { if (KD[k]) { keys.delete(KD[k]); keyAxes(); } PARTIDO.key(k, false, e); return; }
  if (KD[k]) { keys.delete(KD[k]); keyAxes(); }
  if (DIVEKEYS.includes(k) && U.on) uRelease();
});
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
  if (window.PARTIDO && PARTIDO.active) return;
  if (U.on) { const p = screenToGoal(e.clientX, e.clientY); if (p) { U.aim.x = clamp(p.x, -4.2, 4.2); U.aim.y = clamp(p.y, 0.15, 3); } if (e.pointerType === 'mouse' && e.button === 0) uCharge(); else document.body.classList.add('touch'); return; }
  if (e.pointerType === 'mouse') { if (e.button === 0) diveToPoint(e.clientX, e.clientY); return; }
  document.body.classList.add('touch');
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), done: false });
});
cv.addEventListener('pointermove', e => {
  if (U.on) { if (e.buttons && e.pointerType === 'mouse') { const p = screenToGoal(e.clientX, e.clientY); if (p) { U.aim.x = clamp(p.x, -4.2, 4.2); U.aim.y = clamp(p.y, 0.15, 3); } } return; }
  const s = touches.get(e.pointerId); if (!s || s.done) return;
  const dx = e.clientX - s.x, dy = e.clientY - s.y;
  if (Math.hypot(dx, dy) > 40) { s.done = true; requestDive(dx, -dy, 1); }
});
addEventListener('pointerup', e => { if (U.on && e.pointerType === 'mouse' && U.charging) uRelease(); });
const endTouch = e => { if (U.on) return; const s = touches.get(e.pointerId); if (!s) return; touches.delete(e.pointerId); if (!s.done && e.type === 'pointerup') diveToPoint(s.x, s.y); };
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
  $('diveBtn').addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); if (U.on) { uCharge(); return; } const m = Math.hypot(inp.jx, inp.jy); requestDive(inp.jx, inp.jy, Math.max(0.65, m)); });
  const bu = e => { if (U.on && U.charging) uRelease(); };
  $('diveBtn').addEventListener('pointerup', bu); $('diveBtn').addEventListener('pointercancel', bu); $('diveBtn').addEventListener('pointerleave', bu);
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
    if (window.PARTIDO && PARTIDO.active) { PARTIDO.pad(gp); return; }
    const dive = [0, 1, 2, 3, 4, 5, 6, 7].some(b);
    if (!$('panel').hidden) { if ((b(0) || b(9)) && !pad.prevStart) primary()?.click(); pad.prevStart = b(0) || b(9); pad.prevBtn = dive; return; }
    if (['replay', 'cine', 'cere'].includes(phase)) { if (dive && !pad.prevBtn) skip(); pad.prevBtn = dive; return; }
    if (U.on) { if (dive && !pad.prevBtn) uCharge(); if (!dive && pad.prevBtn && U.charging) uRelease(); pad.prevBtn = dive; return; }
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
  if (!PLAY.has(phase)) return;
  K.buffered = { dx, dy, str, t: gt };
  tryDive();
}
function tryDive() {
  const b = K.buffered; if (!b) return;
  if (gt - b.t > 0.18) { K.buffered = null; return; }
  if (K.st !== 'stand' || K.lock || K.cel) return;
  K.buffered = null; keeperDive(b.dx, b.dy, b.str);
}

// ---------------------------------------------------------------- tu lanzamiento (modo tanda completa)
function uCharge() { if (!U.on || phase !== 'pre' || U.go || !(S.st === 'back' || S.st === 'ready')) return; U.charging = true; U.pw = 0; }
function uRelease() {
  if (!U.on || !U.charging) return; U.charging = false;
  const p = clamp(U.pw, 0.05, 1), sk = S.info ? S.info.skill : 78, g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const err = (1 - sk / 100) * 0.9 + Math.max(0, p - 0.82) * 2.6 + (p < 0.3 ? 0.2 : 0);
  const x = U.aim.x + g() * err * 0.9, y = Math.max(0.12, U.aim.y + g() * err * 0.5 + (p - 0.62) * 1.1);
  U.plan = { x, y, tf: p < 0.25 ? 1.15 : lerp(0.98, 0.47, p), pw: p };
  { const L = LEARN.get(), zx = U.aim.x < -0.9 ? 0 : U.aim.x > 0.9 ? 2 : 1; L.x[zx]++; L.y[U.aim.y > 1.35 ? 1 : 0]++; L.n++; LEARN.save(L); }
  U.go = true; $('aim').classList.remove('on'); $('pow').classList.remove('on');
}
// el portero rival se lanza: lee el tiro a veces, sobre todo si va flojo
// el portero rival aprende dónde sueles tirar tú (se guarda entre partidos)
const LEARN = {
  get() { try { const o = JSON.parse(store('parada-learn') || 'null'); if (o && o.x) return o; } catch (e) { } return { x: [0, 0, 0], y: [0, 0], n: 0 }; },
  save(o) { if (o.n > 40) { o.x = o.x.map(v => v * 0.8); o.y = o.y.map(v => v * 0.8); o.n *= 0.8; } store('parada-learn', JSON.stringify(o)); },
  guess() { const L = this.get(); if (L.n < 3) return null; const t = L.x[0] + L.x[1] + L.x[2]; let r = Math.random() * t, z = 0; for (; z < 2; z++) { r -= L.x[z]; if (r < 0) break; } return { x: [-1.9, 0, 1.9][z], y: L.y[1] > L.y[0] ? 1.7 : 0.6, conf: Math.max(...L.x) / t }; },
};
function aiKeeper() {
  const tg = U.plan, read = [0.28, 0.38, 0.5, 0.6][diff] + (tg.tf > 0.8 ? 0.35 : tg.tf > 0.65 ? 0.12 : 0);
  const gs = LEARN.guess();
  if (gs && Math.random() < [0.12, 0.25, 0.4, 0.55][diff] * (0.5 + gs.conf)) { const dx = gs.x - K.x + rand(-0.4, 0.4), dy = gs.y - 1.0; keeperDive(dx, dy, clamp(Math.hypot(dx, dy) / 2.85, 0.4, 1)); if (!match.learnT) { match.learnT = 1; setTimeout(() => toast('🧠 El portero ha estudiado tus penaltis: ¡cambia de lado de vez en cuando!'), 900); } }
  else if (Math.random() < read) { const dx = tg.x - K.x, dy = tg.y - 1.0; keeperDive(dx, dy, clamp(Math.hypot(dx, dy) / 2.85, 0.35, 1)); }
  else if (Math.random() < 0.18) keeperBlock(0, MIDBLOCK, 0, 0);
  else { const side = Math.random() < 0.5 ? -1 : 1; keeperDive(side * rand(0.6, 1), rand(-0.5, 0.9), rand(0.7, 1)); }
}
function dressMyKeeper() { dress(K.R, HT, myKK, CFG.num, CFG.name); K.R.M.gloves.color.set(myKK.gloves); }
function userKick() {
  U.on = true; U.charging = false; U.pw = 0; U.go = false; U.plan = null; U.aim = { x: 0, y: 1.1 };
  phase = 'pre'; pt = 0;
  B.live = false; B.held = false; B.inNet = false; B.inGoal = false; B.outside = false; B.touched = false; B.post = false; B.result = null; B.curve = 0;
  B.p.copy(SPOT); B.v.set(0, 0, 0); ballMesh.quaternion.identity();
  K.lock = true; K.dived = false; K.buffered = null; K.divedAt = -9; K.st = 'stand'; K.x = 0; K.cel = null; K.R.tilt.rotation.set(0, 0, 0);
  const kn = D.keeper(AT) || 'Portero'; dress(K.R, AT, rivalKK, 1, kn.split(' ').pop(), lookOf(AT, { name: kn })); K.R.M.gloves.color.set(rivalKK.gloves);
  const info = homeOrder[match.home.length % homeOrder.length]; setupShooter(HT, info);
  REC.frames.length = 0; REC.on = false; renderScore();
  ticker(`Te toca tirar con <b style="color:#fff">${esc(info.name)}</b> (${info.num}). Apunta y mantén pulsado para dar potencia`, 3600);
  $('diveBtn').textContent = 'Tirar';
}
function endUserKick() { U.on = false; U.go = false; U.charging = false; $('aim').classList.remove('on'); $('pow').classList.remove('on'); $('diveBtn').textContent = 'Estirarse'; dressMyKeeper(); }
// mira y barra de potencia sobre la portería
const _aimV = new T.Vector3();
function updateAimUI(dt) {
  const show = U.on && phase === 'pre' && !U.go && (S.st === 'back' || S.st === 'ready');
  $('aim').classList.toggle('on', show); $('pow').classList.toggle('on', show);
  if (!show) return;
  const [ax, ay] = axes(); U.aim.x = clamp(U.aim.x + ax * dt * 3.4, -4.2, 4.2); U.aim.y = clamp(U.aim.y + ay * dt * 2.6, 0.15, 3);
  if (U.charging) U.pw = Math.min(1, U.pw + dt * 1.05);
  _aimV.set(U.aim.x, U.aim.y, 0).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  $('aim').style.transform = `translate(${r.left + (_aimV.x + 1) / 2 * r.width}px,${r.top + (1 - _aimV.y) / 2 * r.height}px)`;
  $('powFill').style.width = (U.pw * 100).toFixed(1) + '%';
  $('pow').classList.toggle('hot', U.pw > 0.82);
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
  if (K.cel && K.st === 'stand' && phase === 'result') {
    K.ct += dt; const t = K.ct - 0.3;
    if (B.held) { B.held = false; B.v.set(0, 0, -1.2); }
    let c = t < 0 ? { p: READY, dy: 0, spin: 0, flip: 0 } : celPose(K.cel, t);
    p = t < 0.25 ? mix(K.pose || READY, c.p, smooth(Math.max(0, t) / 0.25)) : c.p;
    const cz = K.cel === 'larguero' ? lerp(KZ, -0.18, smooth(clamp(t / 0.45, 0, 1))) : KZ;
    if (K.cel === 'larguero') K.x = lerp(K.x, clamp(K.x, -2.8, 2.8), 0.1);
    apply(R, p); R.root.position.set(K.x, p.y + c.dy, cz); R.tilt.rotation.set(-c.flip, 0, 0); R.face.rotation.y = Math.PI + c.spin; R.neck.rotation.y = 0;
    R.root.updateMatrixWorld(true); return;
  }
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
  const d = DIFF[diff], sk = info ? info.skill : 77;
  let r = Math.random();
  if (r > 0.05 && r < 0.11 && Math.random() < (sk - 62) / 45) r = rand(0.15, 1); // better takers miss less often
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
// looks (skin and hair) for a squad player, always the same for the same player
function lookOf(team, p) { const r = D.rng(team.id + p.name); const skin = D.SKINS[Math.floor(r() * D.SKINS.length)], hair = D.HAIRS[Math.floor(r() * D.HAIRS.length)]; const q = r(); return { skin, hair, style: q < 0.42 ? 0 : q < 0.6 ? 3 : q < 0.76 ? 2 : q < 0.92 ? 1 : 4, h: 0.95 + r() * 0.1, w: 0.94 + r() * 0.13, boot: BOOTS[Math.floor(r() * BOOTS.length)], beard: r() < 0.38, tape: Math.floor(r() * 3) }; }
let awayOrder = [], homeOrder = [];
function setupShooter(team, who) {
  K.cel = null;
  team = team || AT;
  const info = who || awayOrder[shotN % awayOrder.length]; S.info = info;
  dress(S.R, team, null, info.num, info.name.split(' ').pop(), lookOf(team, info));
  S.foot = Math.random() < 0.25 ? -1 : 1;
  S.C = { x: SPOT.x + 0.1 * S.foot, z: SPOT.z - 0.55 };
  S.S0 = { x: S.C.x + S.foot * rand(1.2, 2.3), z: S.C.z - rand(3.6, 5.2) };
  S.cel = null; S.R.tilt.rotation.x = 0; S.x = SPOT.x - S.foot * 1.4; S.z = SPOT.z - 3.4; S.head = 0; S.st = 'carry'; S.t = 0; S.ph = 0; S.spd = 0;
  S.vmax = rand(4, 5.4); S.stutter = Math.random() < 0.22; S.stutDone = false; S.plan = null; S.react = null; S.wait = rand(0.5, 1.3);
}
function kickPose(kt) {
  const f = S.foot === 1 ? x => x : mirror;
  if (kt < 0.24) return mix(S.runPose || STAND, f(K0), smooth(kt / 0.24));
  if (kt < 0.33) return mix(f(K0), f(K1), smooth((kt - 0.24) / 0.09));
  if (kt < 0.62) return mix(f(K1), f(K2), smooth((kt - 0.33) / 0.29));
  return mix(f(K2), STAND, smooth(Math.min(1, (kt - 0.62) / 0.5)));
}
const _hb = new T.Vector3();
function carryBall() { S.R.L.hand.getWorldPosition(B.p); S.R.R.hand.getWorldPosition(_hb); B.p.add(_hb).multiplyScalar(0.5); B.p.y = Math.max(BR, B.p.y); }
function updateShooter(dt) {
  S.t += dt; let p = STAND;
  const toC = () => { const dx = S.C.x - S.x, dz = S.C.z - S.z; return { d: Math.hypot(dx, dz), dx, dz }; };
  if (S.st === 'carry') { // walks up with the ball in his hands and puts it on the spot
    const dx = SPOT.x - S.x, dz = SPOT.z - 0.42 - S.z, d = Math.hypot(dx, dz);
    if (d > 0.04) { const v = Math.min(1.7, d * 2.5 + 0.3); S.x += dx / d * v * dt; S.z += dz / d * v * dt; S.ph += dt * v * 3.4; p = Object.assign(gait(S.ph, 0.32), { ls: [-0.75, 0, 0.32], rs: [-0.75, 0, -0.32], le: [-0.75, 0.5, 0], re: [-0.75, -0.5, 0] }); S.head = lerpAng(S.head, Math.atan2(dx, dz), 0.12); }
    else { S.st = 'place'; S.t = 0; }
    carryBall();
  } else if (S.st === 'place') {
    const u = S.t < 0.45 ? smooth(S.t / 0.45) : S.t < 0.8 ? 1 : 1 - smooth((S.t - 0.8) / 0.4);
    const HOLD = pose({ y: 0.975, ls: [-0.75, 0, 0.32], rs: [-0.75, 0, -0.32], le: [-0.75, 0.5, 0], re: [-0.75, -0.5, 0] });
    const DOWN = pose({ y: 0.62, sp: [0.75, 0, 0], nk: [-0.5, 0, 0], ls: [-0.9, 0, 0.18], rs: [-0.9, 0, -0.18], le: [-0.2, 0.4, 0], re: [-0.2, -0.4, 0], lh: [-1.15, 0, 0.12], lk: [1.9, 0, 0], la: [-0.6, 0, 0], rh: [-0.3, 0, -0.1], rk: [1.0, 0, 0], ra: [0.5, 0, 0] });
    p = mix(HOLD, DOWN, u); S.head = lerpAng(S.head, 0, 0.15);
    if (S.t < 0.5) carryBall(); else B.p.copy(SPOT);
    if (S.t > 1.25) { S.st = 'back'; S.t = 0; }
  } else if (S.st === 'back') { // walks back to the start of the run-up, looking at the keeper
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
    if (S.cel) {
      const RUN = 1.25;
      if (S.t < RUN + 0.35) {
        const v = S.t < RUN ? 5.2 : Math.max(0, 5.2 * (1 - (S.t - RUN) / 0.35)); S.x += dir.x * v * dt; S.z += dir.z * v * dt; S.ph += dt * Math.max(v, 1.5) * 3.6;
        p = gait(S.ph, clamp(v / 5, 0.3, 1)); p.ls = [-0.1, 0, 1.45]; p.rs = [-0.1, 0, -1.45]; p.le = [-0.1, 0, 0]; p.re = [-0.1, 0, 0];
        S.head = lerpAng(S.head, S.t < RUN ? Math.atan2(dir.x, dir.z) : (S.cel === 'siuu' ? Math.PI : 0), S.t < RUN ? 0.1 : 0.2);
        S.R.tilt.rotation.x = 0;
      } else {
        const c = celPose(S.cel, S.t - RUN - 0.35); p = c.p; S.head = c.spin; S.dy = c.dy; S.R.tilt.rotation.x = c.flip;
      }
      apply(S.R, p); S.R.root.position.set(S.x, p.y + (S.dy || 0), S.z); S.R.face.rotation.y = S.head; S.dy = 0;
      return;
    }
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
// ---- reto diario: los mismos lanzamientos para todo el mundo (cada tiro sale de la semilla del día)
let RETO = null;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function withR(fn) { if (!RETO || U.on) return fn(); const mr = Math.random; Math.random = RETO.rng; try { return fn(); } finally { Math.random = mr; } }
const GKS = { cur: 0, best: +(store('parada-gkbest') || 0) || 0 };
function decideShot() { if (RETO && !U.on) RETO.rng = mulberry(RETO.seed * 31 + (RETO.i++) * 7919); return withR(decideShot0); }
function decideShot0() {
  if (U.on) { S.plan = U.plan; return; }
  const d = DIFF[diff];
  let tg = chooseTarget(S.info);
  // the keeper moved too early: the striker sends it the other way
  if (K.dived && Math.random() < d.punish) {
    const kx = K.d ? Math.sin(K.d.th) : 0, side = Math.abs(kx) < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(kx);
    tg = { x: side * rand(1.9, 3.3), y: rand(0.25, 1.9) };
  }
  S.plan = tg;
}
function maybeAdjust() { return withR(maybeAdjust0); }
function maybeAdjust0() {
  if (U.on) return;
  const d = DIFF[diff];
  if (K.d && Math.random() < d.punish * 0.35) { const side = -Math.sign(Math.sin(K.d.th)) || 1; S.plan = { x: side * rand(1.8, 3.2), y: rand(0.3, 1.6) }; }
}
function launch() { return withR(launch0); }
function launch0() {
  const d = DIFF[diff], tg = S.plan;
  const tf = tg.tf || rand(...d.tf) * (tg.y > 1.6 ? 1.05 : 1);
  const ax = U.on ? rand(-1.2, 1.2) : tg.tf ? 0 : rand(-3.2, 3.2);
  if (U.on) U.kdT = gt + rand(0.04, 0.14);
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
    // the back of the net gives way like a spring and pushes the ball back out softly
    const pen = B.p.z - (ND - BR);
    if (pen > 0) {
      if (!B.inNet) { B.inNet = true; B.netV = B.v.z; if (B.v.z > 3) sfx.netSwish(); B.curve = 0; }
      const k = 950 + 5200 * pen * pen;
      B.v.z -= (k * pen + (B.v.z > 0 ? 9 : 30) * B.v.z) * dt;
      if (B.v.z < -2.6) B.v.z = -2.6;
      const f = Math.exp(-7 * dt); B.v.x *= f; B.v.y = B.v.y * Math.exp(-3 * dt);
      if (pen > 0.95) { B.p.z = ND - BR + 0.95; B.v.z = Math.min(B.v.z, 0); }
      net.push(B.p.x, B.p.y, B.p.z + BR - ND);
    } else if (B.inNet) { B.inNet = false; net.release(B.v.z * 0.6); }
    if (Math.abs(B.p.x) > GW - BR) { B.p.x = Math.sign(B.p.x) * (GW - BR); B.v.x *= -0.15; }
    const top = roofY(clamp(B.p.z, 0, ND)) - BR; if (B.p.y > top && B.p.z < ND - BR) { B.p.y = top; B.v.y = -Math.abs(B.v.y) * 0.1; }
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
  if (U.on) return finishUserShot(r);
  B.result = r; B.resT = gt; phase = 'result'; pt = 0;
  const goal = r === 'goal';
  match.away.push(goal ? 1 : 0);
  if (!goal) match.saves++;
  GKS.cur = goal ? 0 : GKS.cur + 1; if (GKS.cur > GKS.best) { GKS.best = GKS.cur; store('parada-gkbest', String(GKS.best)); if (GKS.best >= 3) toast(`🧤 ¡Nuevo récord: ${GKS.best} paradas seguidas!`); }
  if (r === 'save' || r === 'catch') match.rs++;
  if (r === 'save' || r === 'catch') {
    const far = K.dived && K.d && !K.d.vertical && K.d.s > 0.8 && !K.d.block;
    show(r === 'catch' ? '¡ATRAPADA!' : (far ? '¡PARADÓN!' : '¡PARADA!'), 'save'); if (window.VIB) VIB(far ? [60, 40, 90] : 70);
    CU.uHome.value = 1; CU.uFlash.value = 1; sfx.roar(0.6, 2.6, 950); shake = Math.max(shake, 0.2);
    K.cel = pickKCel(far); K.ct = 0; fans.saved();
    setTimeout(() => { if (phase === 'result' && K.cel) ticker(`${esc(CFG.name || 'Portero')}: <b style="color:#fff">${KCELS[K.cel]}</b>`, 2600); }, 1300);
    S.react = 'sad';
  } else if (goal) {
    const kd = K.dived ? K.d : null, tg = B.target, wrong = kd && Math.sign(Math.sin(kd.th)) !== Math.sign(tg.x) && Math.abs(Math.sin(kd.th)) > 0.4 && Math.abs(tg.x) > 0.8;
    const sub = tg.type === 'panenka' ? 'A lo Panenka' : wrong && K.preKickDive ? 'Te adelantaste y te la cambió' : wrong ? 'Te tiraste al otro lado' : !K.dived ? 'Ni te moviste' : (Math.abs(tg.x) > 3 && tg.y > 1.9 ? 'Imparable, a la escuadra' : (K.minHand < 0.45 ? 'Por muy poco' : 'Ajustado al palo'));
    show('GOL', 'goal', `${sub} · ${S.info.name}`); CU.uAway.value = 1; CU.uHome.value = 0; sfx.groan(); sfx.roar(0.18, 1.6, 1300);
    S.react = 'run'; S.cel = pickCel(S.info.name); fans.conceded();
    setTimeout(() => { if (phase === 'result') ticker(`${esc(S.info.name)}: <b style="color:#fff">${CELS[S.cel]}</b>`, 2600); }, 1400);
  } else if (r === 'post') { show('¡AL PALO!', 'out'); CU.uHome.value = 0.9; sfx.roar(0.5, 2.2, 800); S.react = 'sad'; }
  else { show('¡FUERA!', 'out'); CU.uHome.value = 0.8; sfx.roar(0.45, 2, 760); S.react = 'sad'; }
  if (S.react === 'sad') { S.st = 'sad'; S.t = 0; }
  else { S.st = 'celebrate'; S.t = 0; const side = S.x > 0 ? 1 : -1; S.cdir = { x: side * 0.8, z: -0.6 }; const l = Math.hypot(S.cdir.x, S.cdir.z); S.cdir.x /= l; S.cdir.z /= l; }
  renderScore();
}
function finishUserShot(r) {
  B.result = r; B.resT = gt; phase = 'result'; pt = 0;
  const goal = r === 'goal', kn = (D.keeper(AT) || 'el portero');
  match.home.push(goal ? 1 : 0);
  if (goal) {
    show('¡GOL!', 'win', `${S.info.name} marca para el ${HT.short}`); music.sting('goal'); CU.uHome.value = 1; CU.uFlash.value = 1; sfx.roar(0.7, 3, 950);
    CHANTS.team(HT, { level: 0.6, bpm: 140, at: 0.5 }); fans.busy = fans.now() + 6;
    S.react = 'run'; S.cel = pickCel(S.info.name);
    setTimeout(() => { if (phase === 'result') ticker(`${esc(S.info.name)}: <b style="color:#fff">${CELS[S.cel]}</b>`, 2600); }, 1400);
  } else {
    show(r === 'catch' ? '¡LA ATRAPA!' : r === 'save' ? '¡PARADA!' : r === 'post' ? '¡AL PALO!' : '¡FUERA!', 'goal', r === 'save' || r === 'catch' ? `${kn} adivina el lanzamiento` : `Falla ${S.info.name}`);
    CU.uAway.value = 1; sfx.groan(); if (r === 'post') sfx.roar(0.3, 1.5, 800);
    if (r === 'save' || r === 'catch') { K.cel = pickKCel(false); K.ct = 0; fans.conceded(); }
    S.react = 'sad';
  }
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
  if (PMODE !== 'portero') return userKick();
  phase = 'home'; pt = 0; K.cel = null; K.R.tilt.rotation.x = 0;
  const p = homeOrder[match.home.length % homeOrder.length], name = p.name;
  const scored = Math.random() < clamp(DIFF[diff].home + (p.skill - 77) * 0.008, 0.5, 0.95);
  ticker(`Lanza <b style="color:#fff">${esc(name)}</b> (${p.num}) por el ${esc(HT.short)}…`, 2600);
  setTimeout(() => {
    if (phase !== 'home') return;
    match.home.push(scored ? 1 : 0); renderScore();
    ticker(`${esc(name)}: ${scored ? '<b>¡GOL!</b>' : '<b class="f">¡Falla!</b>'}`, 1800);
    if (scored) { CU.uHome.value = 0.9; CU.uFlash.value = 0.8; sfx.roar(0.45, 2, 900); } else { CU.uAway.value = 0.7; sfx.groan(); }
  }, 1200);
}
function prekick() {
  phase = 'pre'; pt = 0; shotN = match.away.length;
  B.live = false; B.held = false; B.inNet = false; B.inGoal = false; B.outside = false; B.touched = false; B.post = false; B.result = null; B.curve = 0;
  B.p.copy(SPOT); B.v.set(0, 0, 0); ballMesh.quaternion.identity();
  K.lock = true; K.dived = false; K.buffered = null; K.divedAt = -9;
  if (S.fresh) S.fresh = false; else setupShooter();
  REC.frames.length = 0; REC.on = false;
  renderScore();
  if (match.away.length >= 5 && match.away.length === match.home.length) toast('Muerte súbita: el que falle, pierde');
  else if (Math.random() < 0.5) sfx.claps();
  if (Math.random() < 0.3) CU.uWaveAmp.value = 1, waveT = 0;
}
let waveT = 99;
const sum = a => a.reduce((x, y) => x + y, 0);
const la = () => /^(Copa|Supercopa|Champions|Premier|Nations|Liga)/.test(TOUR.name) ? 'la' : 'el', delT = () => la() === 'la' ? 'de la' : 'del';
const nick = t => { const w = t.name.split(' '); while (w.length > 1 && /^(Real|RC|RCD|CD|CA|UD|SD|CF|FC|AD|CE|CP|Club|Deportivo|Gimnàstic|de)$/.test(w[0])) w.shift(); while (w.length > 1 && /^(CF|FC|Club|Balompié)$/.test(w[w.length - 1])) w.pop(); return w.join(' '); };

// ---------------------------------------------------------------- recording and replays
const JN = P => [P.tilt, P.face, P.spine, P.neck, P.L.s, P.L.el, P.R.s, P.R.el, P.LL.h, P.LL.kn, P.LL.an, P.RL.h, P.RL.kn, P.RL.an];
function snapRig(P) { const a = new Float32Array(45), r = P.root.position; a[0] = r.x; a[1] = r.y; a[2] = r.z; JN(P).forEach((j, i) => { a[3 + i * 3] = j.rotation.x; a[4 + i * 3] = j.rotation.y; a[5 + i * 3] = j.rotation.z; }); return a; }
function loadRig(P, a, b, u) { const L = i => a[i] + (b[i] - a[i]) * u; P.root.position.set(L(0), L(1), L(2)); JN(P).forEach((j, i) => j.rotation.set(L(3 + i * 3), L(4 + i * 3), L(5 + i * 3))); }
const REC = { on: false, frames: [] };
function recFrame() {
  if (!REC.on) return;
  REC.frames.push({ t: gt, k: snapRig(K.R), s: snapRig(S.R), bp: B.p.toArray(), bq: ballMesh.quaternion.toArray(), n: net.snap() });
  if (REC.frames.length > 900) REC.frames.shift();
}
const RP = { t: 0, t0: 0, t1: 0, cam: 0, side: 1 };
const RCAMS = ['CÁMARA LATERAL', 'CONTRAPLANO', 'CÁMARA DE RED'];
function startReplay() {
  const f = REC.frames; REC.on = false;
  if (f.length < 10) return false;
  phase = 'replay'; pt = 0;
  RP.t0 = RP.t = Math.max(f[0].t, B.kickT - 1.0); RP.t1 = f[f.length - 1].t; RP.cam = shotN % 3; RP.side = (B.target && B.target.x < 0) ? -1 : 1;
  cineUI(true, 'REPETICIÓN · ' + RCAMS[RP.cam]); document.body.classList.add('replay');
  return true;
}
const _bq = new T.Quaternion(), _bq2 = new T.Quaternion();
function updateReplay(dt) {
  const slow = RP.t > B.kickT - 0.12 && RP.t < B.resT + 0.5;
  RP.t += dt * (slow ? 0.33 : 0.85);
  if (RP.t >= RP.t1) { endReplay(); return; }
  const f = REC.frames; let i = 0; while (i < f.length - 2 && f[i + 1].t < RP.t) i++;
  const a = f[i], b = f[i + 1], u = clamp((RP.t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
  loadRig(K.R, a.k, b.k, u); loadRig(S.R, a.s, b.s, u);
  ballMesh.position.set(lerp(a.bp[0], b.bp[0], u), lerp(a.bp[1], b.bp[1], u), lerp(a.bp[2], b.bp[2], u));
  _bq.fromArray(a.bq); _bq2.fromArray(b.bq); ballMesh.quaternion.slerpQuaternions(_bq, _bq2, u);
  net.set({ cx: a.n.cx, cy: a.n.cy, a: lerp(a.n.a, b.n.a, u), r: a.n.r, contact: true });
}
function endReplay() {
  if (phase !== 'replay') return;
  cineUI(false); document.body.classList.remove('replay');
  net.N.contact = false; net.N.v = 0;
  REC.frames.length = 0;
  afterResult();
}
function afterResult() {
  const w = decided();
  if (U.on) { endUserKick(); if (w) endMatch(w); else prekick(); return; }
  if (w) endMatch(w); else homeKick();
}

// ---------------------------------------------------------------- actors for the celebrations and the ceremony
const SIT = pose({ y: 0.36, sp: [0.55, 0, 0], nk: [0.45, 0, 0], lh: [-1.45, 0, 0.25], lk: [1.7, 0, 0], la: [0.3, 0, 0], rh: [-1.45, 0, -0.25], rk: [1.7, 0, 0], ra: [0.3, 0, 0], ls: [-0.9, 0, 0.25], le: [-0.9, 0, 0], rs: [-0.9, 0, -0.25], re: [-0.9, 0, 0] });
const LIFT = pose({ sp: [-0.12, 0, 0], nk: [-0.4, 0, 0], ls: [-2.95, 0, 0.14], le: [-0.25, 0, 0], rs: [-2.95, 0, -0.14], re: [-0.25, 0, 0] });
const LIE = pose({ y: 0.16, sp: [0, 0, 0], nk: [0.2, 0, 0], ls: [-2.7, 0, 0.6], le: [-0.4, 0, 0], rs: [-2.7, 0, -0.6], re: [-0.4, 0, 0], lh: [0, 0, 0.1], rh: [0, 0, -0.1], lk: [0.2, 0, 0], rk: [0.3, 0, 0] });
let actors = [];
function actor(P, x, z, head, team) { return { P, x, z, head, team, ph: Math.random() * 6, mode: 'idle', after: 'idle', tx: x, tz: z, spd: 4, delay: 0, t: 0, yo: 0, look: null, lie: 0 }; }
function goTo(a, x, z, spd, after, delay) { a.tx = x; a.tz = z; a.spd = spd; a.after = after; a.mode = 'move'; a.delay = delay || 0; }
function updateActor(a, dt) {
  a.t += dt; let p = STAND;
  if (a.delay > 0) { a.delay -= dt; p = a.mode === 'move' ? STAND : p; }
  else if (a.mode === 'move') {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.06) { a.mode = a.after; a.t = 0; }
    else {
      const v = Math.min(a.spd, d * 3 + 0.5), st = Math.min(d, v * dt); a.x += dx / d * st; a.z += dz / d * st; a.ph += dt * v * 3.5;
      p = gait(a.ph, clamp(v / 6, 0.3, 1)); a.head = lerpAng(a.head, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      if (a.after === 'cheer' && v > 4) { p.ls = [-0.1, 0, 1.5]; p.rs = [-0.1, 0, -1.5]; p.le = [-0.1, 0, 0]; p.re = [-0.1, 0, 0]; }
    }
  }
  if (a.mode !== 'move' || a.delay > 0) {
    const m = a.mode === 'move' ? 'idle' : a.mode;
    if (m === 'cheer' && a.cel) { const c = celPose(a.cel, (a.t + a.ph) % 3.4); p = c.p; a.yo = c.dy; a.P.face.rotation.y = a.head; a.spin = c.spin; a.flip = c.flip; }
    else if (m === 'cheer') { p = mix(CHEER, STAND, 0); p = pose(Object.assign({}, CHEER)); const j = Math.abs(Math.sin(a.t * 7 + a.ph)); p.y = 0.975 + j * 0.28; p.lk = [j * 0.6, 0, 0]; p.rk = [j * 0.6, 0, 0]; p.ls = [-0.2, 0, 2.3 + Math.sin(a.t * 9 + a.ph) * 0.4]; p.rs = [-0.2, 0, -2.3 - Math.sin(a.t * 9 + a.ph + 1) * 0.4]; }
    else if (m === 'kneel') p = KNEE;
    else if (m === 'sad') p = SAD;
    else if (m === 'sit') p = SIT;
    else if (m === 'lie') p = LIE;
    else if (m === 'clap') { const c = Math.max(0, Math.sin(a.t * 11 + a.ph)); p = pose({ ls: [-0.75, -0.35, 0.18 - c * 0.22], le: [-1.35, 0, 0], rs: [-0.75, 0.35, -0.18 + c * 0.22], re: [-1.35, 0, 0], sp: [0.05, 0, 0] }); }
    else if (m === 'lift') { const u = smooth(Math.min(1, a.t / 0.8)); p = mix(STAND, LIFT, u); if (a.t > 1.2) { const j = Math.abs(Math.sin((a.t - 1.2) * 5)); p.y += j * 0.18 * Math.min(1, (a.t - 1.2)); } }
    else if (m === 'hold') p = pose({ ls: [-1.0, 0, 0.25], le: [-1.0, 0, 0], rs: [-1.0, 0, -0.25], re: [-1.0, 0, 0] });
    else p = mix(STAND, pose({ ls: [0, 0, 0.3], rs: [0, 0, -0.3], le: [-0.2, 0, 0], re: [-0.2, 0, 0] }), 0.5 + 0.5 * Math.sin(a.t + a.ph));
    if (a.look) a.head = lerpAng(a.head, Math.atan2(a.look.x - a.x, a.look.z - a.z), 1 - Math.exp(-dt * 4));
  }
  apply(a.P, p);
  a.P.root.position.set(a.x, p.y + a.yo, a.z); a.P.face.rotation.y = a.head;
  a.P.tilt.rotation.set(a.mode === 'lie' ? -Math.PI / 2 : (a.mode === 'cheer' && a.cel ? a.flip || 0 : 0), 0, 0);
  if (a.mode === 'cheer' && a.cel) { a.P.face.rotation.y = a.head + (a.spin || 0); a.yo = 0; }
}
function lerpAng(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
function castActors() {
  const kp = K.R.root.position;
  const kA = actor(K.R, kp.x, KZ, Math.PI, 'home'), sA = actor(S.R, S.x, S.z, S.head, 'away');
  K.R.tilt.rotation.set(0, 0, 0); kA.captain = true;
  const ls = lineup.map(l => actor(l.P, l.P.root.position.x, l.P.root.position.z, 0, l.home ? 'home' : 'away'));
  actors = [kA, sA, ...ls];
  return { kA, sA, ls };
}

// ---------------------------------------------------------------- director: drone shots, guard of honour and trophy
const CINE = { kind: null, t: 0, shots: [], cp: new T.Vector3(), w: null, label: '', done: null, cap: null };
const camTmp = new T.Vector3(), lookTmp = new T.Vector3();
let fovOverride = 0;
function cineUI(on, label) {
  const u = $('cineui'); u.hidden = !on; if (label) $('cinelbl').textContent = label;
  document.body.classList.toggle('cine', !!on && phase !== 'replay');
}
function fade() { const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380); }
function startCine(w) {
  phase = 'cine'; CINE.kind = 'cele'; CINE.t = 0; CINE.rt = 0; CINE.w = w; CINE.lbl = '';
  const { kA, sA, ls } = castActors();
  const win = w === 'home';
  if (win) {
    CINE.cp.set(clamp(kA.x * 0.5, -2, 2), 0, -5);
    goTo(kA, CINE.cp.x, CINE.cp.z, 6.5, 'kneel');
    sA.look = null; goTo(sA, S.x + 0.6, S.z - 1.2, 1.2, 'sit');
  } else {
    CINE.cp.set(clamp(S.x, -6, 6), 0, clamp(S.z, -14, -6));
    sA.mode = 'kneel'; sA.head = Math.PI * 0.85;
    kA.mode = 'lie'; kA.head = Math.PI; kA.x = clamp(kA.x, -3, 3); kA.z = -0.8;
  }
  ls.forEach((a, i) => {
    const mine = (a.team === 'home') === win;
    if (mine) { const ang = (i % 8) / 8 * Math.PI * 2, r = 1.2 + (i % 3) * 0.45; goTo(a, CINE.cp.x + Math.cos(ang) * r, CINE.cp.z + Math.sin(ang) * r, rand(6, 7.5), 'cheer', rand(0, 0.5)); a.look = CINE.cp; a.cel = i % 2 ? pickCel() : null; }
    else { a.mode = i % 3 === 0 ? 'sit' : 'sad'; a.t = rand(0, 3); a.head = rand(-0.6, 0.6); if (i % 3 === 1) goTo(a, a.x + rand(-1.5, 1.5), a.z + rand(0.5, 2.5), 1.0, 'sad'); }
  });
  const H = win ? HT : AT;
  confetti.burst([H.kit.p, H.kit.s, H.kit.shorts, '#ffffff'], CINE.cp.x, CINE.cp.z);
  fireworks.start([H.kit.p, H.kit.s, '#ffe14d']);
  const cp = CINE.cp, standLook = win ? new T.Vector3(-14, 9, -40) : new T.Vector3(24, 9, -40);
  CINE.shots = [
    { d: 3.6, lbl: 'DRON 1', f(u, out, look) { const a = lerp(-0.6, 1.4, u) + Math.PI; out.set(cp.x + Math.sin(a) * 5.5, 1.5 + u * 1.2, cp.z + Math.cos(a) * 5.5); look.set(cp.x, 0.9, cp.z); } },
    { d: 3.6, lbl: 'DRON 2', f(u, out, look) { const e = smooth(u); out.set(cp.x + 3 - e * 3, 3 + e * 20, cp.z + 7 + e * 8); look.set(cp.x, 0.5, cp.z); } },
    { d: 3.2, lbl: 'DRON 3 · GRADA', f(u, out, look) { out.set(cp.x - 1 + u * 2, 1.6 + u * 0.8, cp.z + 3); look.lerpVectors(new T.Vector3(cp.x, 1.5, cp.z), standLook, smooth(Math.min(1, u * 1.6))); } },
    { d: 3.8, lbl: 'DRON 4', f(u, out, look) { out.set(cp.x - 9 + u * 18, 2 + Math.sin(u * Math.PI) * 1.5, cp.z + 5 - Math.sin(u * Math.PI) * 2); look.set(cp.x, 1, cp.z); } },
  ];
  CINE.done = () => showEnd();
  show(win ? '¡CAMPEONES!' : 'SUBCAMPEONES', win ? 'win' : 'goal', win ? `${HT.name} gana ${la()} ${TOUR.name}` : `${AT.name} se lleva ${la()} ${TOUR.name}`, 3400);
  cineUI(true, 'DRON 1');
}
function startCeremony() {
  $('panel').hidden = true; document.body.classList.remove('menu'); { const md = $('mgrDlg'); if (md) md.hidden = true; }
  fade();
  phase = 'cere'; CINE.kind = 'cere'; CINE.t = 0; CINE.rt = 0;
  const win = match.winner === 'home', W = win ? HT : AT;
  const { kA, sA, ls } = castActors();
  confetti.stop(); fireworks.stop();
  const PZ = -24; podium.visible = true; podium.position.set(0, 0, PZ); podium.draw(`CAMPEÓN · ${TOUR.name.toUpperCase()}`, W.kit.p === '#ffffff' ? '#0d1118' : W.kit.p, W.kit.p === '#ffffff' ? '#ffffff' : ART.ink(W.kit.p));
  trophySpot.position.set(0, 0.5, PZ + 0.1); trophySpot.rotation.y = 0; trophy.userData.ribbon([W.kit.p, W.kit.s]);
  // winners queue up, captain last; losers form the guard of honour along the carpet
  const winners = [], losers = [];
  for (const a of [kA, sA, ...ls]) ((a.team === 'home') === win ? winners : losers).push(a);
  let cap = win ? kA : ls.find(a => a.team === 'away');
  const rest = winners.filter(a => a !== cap); winners.length = 0; winners.push(...rest, cap);
  CINE.cap = cap; CINE.capA = cap; CINE.lifted = false;
  winners.forEach((a, i) => { a.x = 0; a.z = -8 + i * 0.95; a.head = Math.PI; a.mode = 'idle'; a.yo = 0; a.look = null; });
  losers.forEach((a, i) => { const side = i % 2 ? 1 : -1, k = i >> 1; a.x = side * 1.55; a.z = -9 - k * 2.4 - (side > 0 ? 1.2 : 0); a.head = -side * Math.PI / 2; a.mode = 'clap'; a.t = rand(0, 1); a.yo = 0; a.look = null; });
  const slots = [-2.9, -2.2, -1.5, -0.8, 0.8, 1.5, 2.2, 2.9];
  winners.forEach((a, i) => {
    const isCap = a === cap, sx = isCap ? 0 : slots[i % slots.length], sz = isCap ? PZ + 0.9 : PZ - 0.35 - (i >= 8 ? 0.7 : 0);
    a.delay = i * 0.45; a.mode = 'move'; a.tx = 0; a.tz = PZ + 1.8; a.spd = 2.0; a.after = 'step'; a.slot = { x: sx, z: sz }; a.isCap = isCap;
  });
  CINE.winners = winners;
  const lead = () => winners.reduce((m, a) => Math.min(m, a.z), 99);
  CINE.shots = [
    { d: 6, lbl: 'EL PASILLO', f(u, out, look) { out.set(0.3, 1.75, PZ + 3.6); look.set(0, 1.25, lerp(-4, -9, u)); } },
    { d: 5, lbl: 'DRON LATERAL', f(u, out, look) { const z = Math.max(lead(), PZ + 2); out.set(4.6, 1.8 + u, z + 1.5); look.set(0, 1.1, z - 0.5); } },
    { d: 4.4, lbl: 'PODIO', f(u, out, look) { out.set(lerp(-3, 3, u), 3.2, PZ + 10); look.set(0, 1.5, PZ); } },
    { d: 5.2, lbl: 'LA COPA', f(u, out, look) { out.set(1.3 - u * 2.4, 1.05, PZ + 3.4); look.set(0, 2.4, PZ + 0.85); } },
    { d: 7, lbl: 'DRON 360', f(u, out, look) { const a = u * Math.PI * 1.3 - 0.4; out.set(Math.sin(a) * 9, 4 + Math.sin(u * 3) * 1.5, PZ + Math.cos(a) * 9); look.set(0, 1.6, PZ); } },
  ];
  CINE.liftAt = 0; CINE.cp.set(0, 0, PZ); // lift happens when the captain reaches the front of the podium
  CINE.done = () => showEnd(true);
  cineUI(true, 'EL PASILLO');
  show('EL PASILLO', 'win', `${(win ? AT : HT).name} hace el pasillo al campeón`, 2600);
  sfx.claps(); setTimeout(() => sfx.claps(), 2200);
}
function updateCere(dt) {
  const PZ = podium.position.z;
  for (const a of CINE.winners) {
    if (a.mode === 'step') { a.yo = 0.5; goTo(a, a.slot.x, PZ + 1.5, 1.4, 'step2'); }
    if (a.mode === 'step2') goTo(a, a.slot.x, a.slot.z, 1.2, a.isCap ? 'hold0' : 'turn');
    if (a.mode === 'move' && a.z < PZ + 1.4) a.yo = Math.min(0.5, a.yo + dt * 2);
    if (a.mode === 'turn') { a.look = new T.Vector3(a.x, 0, 99); a.mode = 'idle'; }
    if (a.mode === 'hold0') { a.look = new T.Vector3(a.x, 0, 99); a.mode = 'idle'; CINE.liftAt = CINE.rt + 1.4; }
  }
  for (const a of actors) if (!CINE.winners.includes(a) && a.mode === 'clap' && CINE.lifted) a.mode = 'idle';
  if (!CINE.lifted && !CINE.liftAt && CINE.rt > 32) CINE.liftAt = CINE.rt; // safety net
  if (CINE.liftAt && CINE.rt > CINE.liftAt && !CINE.lifted) {
    CINE.lifted = true; CINE.liftT = CINE.t; const c = CINE.cap; c.mode = 'lift'; c.t = 0;
    for (const a of CINE.winners) if (a !== c) { a.mode = 'cheer'; a.t = rand(0, 1); }
    const W = match.winner === 'home' ? HT : AT;
    setTimeout(() => { if (phase !== 'cere') return; confetti.burst([W.kit.p, W.kit.s, '#ffffff', '#ffe14d'], 0, PZ); fireworks.start([W.kit.p, W.kit.s, '#ffe14d']); sfx.roar(0.8, 4, 950); CU.uFlash.value = 1; show('¡CAMPEONES!', 'win', TOUR.name, 3000); setTimeout(() => sfx.chant(), 1800); }, 700);
    // jump the director to the trophy shot
    let acc = 0; for (let i = 0; i < 3; i++) acc += CINE.shots[i].d; CINE.t = Math.max(CINE.t, acc); CINE.liftAt = 0;
  }
  // the trophy travels from the pedestal to the captain's hands
  if (CINE.lifted) {
    const c = CINE.cap.P; c.L.hand.getWorldPosition(_v[0]); c.R.hand.getWorldPosition(_v[1]);
    _v[2].addVectors(_v[0], _v[1]).multiplyScalar(0.5); _v[2].y += 0.02;
    if (trophy.parent !== scene) { trophy.getWorldPosition(_v[3]); scene.add(trophy); trophy.position.copy(_v[3]); CINE.tFrom = _v[3].clone(); }
    const u = smooth(Math.min(1, CINE.cap.t / 0.7));
    trophy.position.lerpVectors(CINE.tFrom, _v[2], u); trophy.rotation.y = Math.sin(CINE.t * 0.8) * 0.2;
  }
}
function updateDirector(dt) {
  CINE.t += dt; CINE.rt += dt;
  for (const a of actors) updateActor(a, dt);
  if (phase === 'cere') updateCere(dt);
  // shot list
  if (phase === 'cere' && !CINE.lifted) { const lim = CINE.shots[0].d + CINE.shots[1].d + CINE.shots[2].d - 0.01; if (CINE.t > lim) CINE.t = lim; }
  let t = CINE.t, i = 0;
  while (i < CINE.shots.length && t > CINE.shots[i].d) { t -= CINE.shots[i].d; i++; }
  if (i >= CINE.shots.length) {
    const done = CINE.done; finishCine(); done && done(); return;
  }
  const sh = CINE.shots[i];
  if (CINE.lbl !== sh.lbl) { CINE.lbl = sh.lbl; $('cinelbl').textContent = sh.lbl; }
  sh.f(clamp(t / sh.d, 0, 1), camTmp, lookTmp);
  camera.position.copy(camTmp); camera.lookAt(lookTmp);
}
function finishCine() {
  cineUI(false); CINE.shots = []; phase = 'end'; pt = 0;
}
function skip() {
  if (phase === 'replay') endReplay();
  else if (phase === 'cine' || phase === 'cere') { const d = CINE.done; if (phase === 'cere' && !CINE.lifted) { CINE.lifted = true; } finishCine(); d && d(); }
}
$('skip').addEventListener('click', skip);

// ---------------------------------------------------------------- end of the final
// fin de un partido de 90 minutos (modo partido)
let PEN = null;
function partidoEnd(res) {
  phase = 'menu'; resetScene(); applyTeams();
  const koDraw = res.ga === res.gb && (SEA ? SEA.stage === 'ko' : true);
  if (koDraw) { PEN = res; toast(`Empate ${res.ga}–${res.gb}: ¡a la tanda de penaltis!`); startMatch({ pens: true }); MX.label = 'Tanda de penaltis'; $('tour').textContent = MX.label + ' · ' + TOUR.name; return; }
  const win = res.ga > res.gb, car = SE.career();
  if (window.CUENTA) CUENTA.record({ mode: 'partido', gf: res.ga, ga: res.gb, diff, title: SEA ? false : win, tour: !!SEA });
  car.pj++; if (win) car.w++; car.gl = (car.gl || 0) + res.ga;
  if (SEA) {
    SE.recordUser(SEA, res.ga, res.gb, 0, 0, 0, { scorers: res.scorers });
    if (SEA.stage === 'done' && SEA.champ === SEA.my && !(window.CUENTA && CUENTA.title(TOUR.name))) car.titles.push({ t: TOUR.name, team: HT.name, d: new Date().toLocaleDateString('es-ES') });
    SE.save(SEA); SE.saveCareer(car); match.winner = win ? 'home' : 'away';
    if (MX.final && win && CFG.cine) { castActors(); match.home = []; match.away = []; startCine('home'); } else { castActors(); openTour(); }
    return;
  }
  SE.saveCareer(car); match.winner = win ? 'home' : 'away';
  phase = 'post'; castActors();
  $('endTitle').innerHTML = win ? `¡Campeones! <b>${esc(TOUR.name)}</b>` : `Subcampeones. <b>Esta vez no.</b>`;
  $('endText').textContent = `${HT.name} ${res.ga} – ${res.gb} ${AT.name}.` + (res.scorers.length ? ' Goles: ' + res.scorers.map(g => g.name.split(' ').pop()).join(', ') + '.' : '');
  $('endStats').innerHTML = `<div><b>${res.ga} – ${res.gb}</b><span>Resultado final</span></div><div><b>${res.shots[0]} – ${res.shots[1]}</b><span>Tiros</span></div><div><b>${res.pos}%</b><span>Posesión</span></div>`;
  $('endCrest').src = ART.crestURL(win ? HT : AT, 128); $('cereBtn').hidden = !win;
  $('menuCard').hidden = true; $('endCard').hidden = false; $('panel').hidden = false; document.body.classList.add('menu');
}
function endMatch(w) {
  phase = 'end'; pt = 0; match.winner = w; renderScore();
  if (RETO) { const r = RETO; RETO = null; diff = r.prevDiff; const sv = match.saves, won = w === 'home'; setTimeout(() => { try { r.cb({ saves: sv, win: won }); } catch (e) { } }, 0); }
  const h = sum(match.home), a = sum(match.away), car = SE.career();
  if (window.CUENTA) CUENTA.record(PEN ? { mode: 'partido', gf: PEN.ga, ga: PEN.gb, res: w === 'home' ? 'w' : 'l', pens: true, saves: match.saves, diff, title: !SEA && w === 'home', tour: !!SEA } : { mode: PMODE === 'tanda' ? 'tanda' : 'portero', gf: h, ga: a, res: w === 'home' ? 'w' : 'l', saves: match.saves, diff, title: !SEA && w === 'home', tour: !!SEA });
  car.pj++; if (w === 'home') car.w++; car.sv += match.rs; car.fc += match.away.length;
  if (PEN) car.gl = (car.gl || 0) + PEN.ga;
  if (SEA && PEN) {
    SE.recordUser(SEA, PEN.ga, PEN.gb, 0, 0, 0, { scorers: PEN.scorers, pa: h + (h === a && w === 'home' ? 1 : 0), pb: a + (h === a && w !== 'home' ? 1 : 0) });
    PEN = null;
    if (SEA.stage === 'done' && SEA.champ === SEA.my && !(window.CUENTA && CUENTA.title(TOUR.name))) car.titles.push({ t: TOUR.name, team: HT.name, d: new Date().toLocaleDateString('es-ES') });
    SE.save(SEA);
  } else if (SEA) {
    SE.recordUser(SEA, h + (h === a && w === 'home' ? 1 : 0), a + (h === a && w !== 'home' ? 1 : 0), match.rs, match.away.length, match.home.length - h);
    if (SEA.stage === 'done' && SEA.champ === SEA.my && !(window.CUENTA && CUENTA.title(TOUR.name))) car.titles.push({ t: TOUR.name, team: HT.name, d: new Date().toLocaleDateString('es-ES') });
    SE.save(SEA);
  }
  SE.saveCareer(car);
  PEN = null;
  if (SEA && !MX.final) { // partido de liga, de grupo o eliminatoria: reacción corta y vuelta a la pantalla del torneo
    const win = w === 'home', champ = SEA.stage === 'done' && SEA.champ === SEA.my;
    if (win) { CU.uHome.value = 1; CU.uFlash.value = 1; sfx.roar(0.7, 3, 950); confetti.burst([HT.kit.p, HT.kit.s, '#ffffff']); } else { CU.uAway.value = 1; sfx.groan(); }
    setTimeout(() => fans.won(win ? HT : AT), 1200);
    show(champ ? '¡CAMPEONES!' : win ? '¡VICTORIA!' : 'DERROTA', win || champ ? 'win' : 'goal', champ ? `${HT.name} gana ${la()} ${TOUR.name}` : `${MX.label} · ${HT.short} ${h}–${a} ${AT.short}${SEA.out && !win ? ' · Eliminados' : ''}`, 3200);
    setTimeout(() => { if (phase === 'end') { castActors(); openTour(); } }, 3400);
    return;
  }
  const key = 'parada-titles-' + diff, titles = (+store(key) || 0) + (w === 'home' ? 1 : 0); if (w === 'home') store(key, titles);
  const bestK = 'parada-best-' + diff; store(bestK, Math.max(+store(bestK) || 0, match.saves));
  match.titles = titles;
  if (w === 'home') { CU.uHome.value = 1; CU.uFlash.value = 1; sfx.roar(0.7, 4, 950); }
  else { CU.uAway.value = 1; sfx.groan(); }
  setTimeout(() => fans.won(w === 'home' ? HT : AT), 1500);
  if (CFG.cine) setTimeout(() => { if (phase === 'end') startCine(w); }, 900);
  else { show(w === 'home' ? '¡CAMPEONES!' : 'SUBCAMPEONES', w === 'home' ? 'win' : 'goal', w === 'home' ? `${HT.name} gana ${la()} ${TOUR.name}` : `${AT.name} se lleva ${la()} ${TOUR.name}`, 3200); if (w === 'home') confetti.burst([HT.kit.p, HT.kit.s, '#ffffff']); setTimeout(() => { if (phase === 'end') { castActors(); showEnd(); } }, 3000); }
}
function showEnd(afterCere) {
  if (SEA) { openTour(); return; }
  phase = 'post'; pt = 0;
  const w = match.winner, win = w === 'home', faced = match.away.length;
  $('endTitle').innerHTML = win ? `¡Campeones! <b>${esc(TOUR.name)}</b>` : `Subcampeones. <b>Esta vez no.</b>`;
  $('endText').textContent = win ? `Tus paradas dan ${la()} ${TOUR.name} al ${HT.name}.` : `El ${AT.name} gana la tanda y se lleva ${la()} ${TOUR.name}. La próxima la paras.`;
  $('endStats').innerHTML = `<div><b>${sum(match.home)} – ${sum(match.away)}</b><span>${esc(HT.short)} – ${esc(AT.short)} en la tanda</span></div>
    <div><b>${match.saves} de ${faced}</b><span>Penaltis parados o fallados</span></div>
    <div><b>${match.titles}</b><span>Títulos en ${DIFF[diff].name}</span></div>`;
  $('cereBtn').hidden = false; $('cereBtn').textContent = afterCere ? 'Ver otra vez el pasillo y la copa' : 'Ver el pasillo y la entrega de la copa';
  $('endCrest').src = ART.crestURL(win ? HT : AT, 128);
  $('menuCard').hidden = true; $('endCard').hidden = false; $('panel').hidden = false; document.body.classList.add('menu');
  $('again').focus();
}

// ---------------------------------------------------------------- pantalla del torneo
let tourTab = null;
function openTour(tab) {
  phase = 'post'; pt = 0; const s = SEA; if (!s) return toMenu();
  const tour = D.tournaments.find(t => t.id === s.tour), me = TEAM(s.my), nx = SE.next(s);
  if (tab) tourTab = tab; else if (!tourTab || !document.querySelector(`#tTabs [data-t="${tourTab}"]`)) tourTab = s.stage === 'table' ? 'tabla' : 'cuadro';
  $('tCrest').src = ART.crestURL(me, 128);
  $('tTitle').innerHTML = `${esc(tour.name)} <b>${esc(me.name)}</b>`;
  const done = s.stage === 'done', champ = done && s.champ === s.my;
  $('tSub').textContent = champ ? `¡Campeones! ${me.name} gana ${/^(Copa|Supercopa|Champions|Premier|Nations|Liga)/.test(tour.name) ? 'la' : 'el'} ${tour.name}.`
    : done ? `Torneo terminado. Campeón: ${TEAM(s.champ).name}.${s.out ? ` Tu equipo cayó en: ${s.out}.` : ''}`
    : s.out ? `Eliminados en: ${s.out}. Puedes simular el resto del torneo para ver quién gana.` : SE.describe(tour, s.len);
  $('tNext').innerHTML = nx ? `<span class="lbl">${esc(nx.label)}${nx.final ? ' · ¡la final!' : ''}</span><span class="vs"><img src="${ART.crestURL(me, 64)}" alt="" width="40" height="40"><b>${esc(me.name)}</b><i>vs</i><b>${esc(TEAM(nx.opp).name)}</b><img src="${ART.crestURL(TEAM(nx.opp), 64)}" alt="" width="40" height="40"></span>`
    : champ ? '<span class="lbl big">🏆 ¡Campeones!</span>' : done ? `<span class="lbl">Campeón: ${esc(TEAM(s.champ).name)}</span>` : '';
  const V = SE.views, body = { tabla: () => V.viewTable(s), cuadro: () => V.viewBracket(s), resultados: () => V.viewResults(s), porteros: () => V.viewKeepers(s, CFG.name || 'Tú'), goleadores: () => V.viewScorers(s), carrera: () => V.viewCareer(SE.career(), CFG.name || 'Portero') };
  $('tTabs').innerHTML = [['tabla', s.kind === 'ko' ? '' : s.kind === 'groups' ? 'Grupos' : 'Clasificación'], ['cuadro', s.kind === 'league' ? '' : 'Cuadro'], ['resultados', 'Resultados'], s.mode === 'partido' ? ['goleadores', 'Goleadores'] : ['porteros', 'Ranking de porteros'], ['carrera', 'Tu carrera']]
    .filter(x => x[1]).map(([k, l]) => `<button data-t="${k}" role="tab" aria-selected="${k === tourTab}">${l}</button>`).join('');
  if (!body[tourTab] || !document.querySelector(`#tTabs [data-t="${tourTab}"]`)) tourTab = 'resultados';
  $('tBody').innerHTML = body[tourTab]();
  $('tPlay').hidden = !nx; $('tPlay').textContent = nx ? (nx.final ? 'Jugar la final' : `Jugar: ${nx.label.replace(/ de \d+$/, '')}`) : '';
  $('tSim').hidden = !(s.out && !done); $('tCere').hidden = !champ; $('tQuit').hidden = done; $('tNew').hidden = !done;
  $('menuCard').hidden = true; $('endCard').hidden = true; $('tourCard').hidden = false; $('panel').hidden = false; document.body.classList.add('menu');
  $('panel').scrollTop = 0;
  (nx ? $('tPlay') : done ? $('tNew') : $('tSim')).focus({ preventScroll: true });
}
$('tTabs').addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) openTour(t.dataset.t); });
function newSeason() {
  menu.save(); const tour = D.tournaments.find(t => t.id === CFG.tour);
  SEA = SE.create(tour, CFG.my, CFG.len, CFG.mode || 'portero'); SE.save(SEA); tourTab = null;
  const car = SE.career(); car.tours++; SE.saveCareer(car);
  resetScene(); applyPreview(); openTour();
  present({ top: tour.name, a: TEAM(CFG.my), sub: 'Comienza el torneo · ' + SE.describe(tour, CFG.len), ms: 3200 }); music.sting('title');
}
// pinta el estadio con los colores del próximo partido mientras se mira el torneo
function applyPreview() { const nx = SEA && SE.next(SEA); if (nx) { MX = { label: nx.label, final: nx.final }; applyTeams(); } }

// ---------------------------------------------------------------- match setup
function applyTeams() {
  if (SEA) {
    HT = TEAM(SEA.my); TOUR = D.tournaments.find(t => t.id === SEA.tour); AT = TEAM(SE.next(SEA).opp);
  } else {
    HT = TEAM(CFG.my);
    TOUR = D.tournaments.find(t => t.id === CFG.tour) || D.tournaments[0];
    const pool = D.tourTeams(TOUR).filter(t => t.id !== HT.id);
    AT = CFG.rival === 'rand' || CFG.rival === HT.id ? pool[(Math.random() * pool.length) | 0] : TEAM(CFG.rival);
    // online: el rival juega con su propio club
    const op = window.__paradaOpp; if (op && window.PARTIDO && PARTIDO.netRole && PARTIDO.netRole() === 'host') AT = op.id === HT.id ? Object.assign({}, op, { id: op.id + '2' }) : op;
  }
  HSQ = mySquad(HT, CFG.num); ASQ = D.squad(AT);
  const takers = (CFG.takers && CFG.takers.length === 5 && CFG.team === HT.id) ? CFG.takers : defaultTakers(HSQ);
  homeOrder = takers.map(i => HSQ[i]).concat(HSQ.filter((p, i) => !takers.includes(i)).sort((a, b) => b.skill - a.skill));
  awayOrder = ASQ.slice().sort((a, b) => b.skill - a.skill);
  // kits
  const kk = myKK = keeperKit(HT, AT);
  rivalKK = keeperKit(AT, HT); if (rivalKK.p === kk.p) rivalKK = Object.assign({}, rivalKK, { p: kk.p === '#151515' ? '#ffe14d' : '#151515', s: kk.p === '#151515' ? '#ffe14d' : '#151515', socks: kk.p === '#151515' ? '#ffe14d' : '#151515', num: kk.p === '#151515' ? '#16181c' : '#ffffff', shorts: kk.p === '#151515' ? '#16181c' : '#f2f2f2' });
  dress(K.R, HT, kk, CFG.num, CFG.name); K.R.M.gloves.color.set(kk.gloves);
  lineup.forEach(l => { const sq = l.home ? HSQ : ASQ, p = sq[l.idx % sq.length], tm = l.home ? HT : AT; dress(l.P, tm, null, p.num, p.name.split(' ').pop(), lookOf(tm, p)); lineupHome(l); });
  // stadium
  crowd.paint(HT.kit, AT.kit);
  ART.drawFlag(flagCanvases[0].getContext('2d'), HT, 256, 160); ART.drawFlag(flagCanvases[1].getContext('2d'), AT, 256, 160); flagTexs.forEach(t => t.needsUpdate = true);
  const hb = HT.kit.p, hf = ART.ink(hb), ab = AT.kit.p, af = ART.ink(ab);
  const th = TOUR.theme || ['#0b1b3d', '#c8f560'];
  LED[0].draw(`${MX.label.toUpperCase()} · ${TOUR.name.toUpperCase()} · ${HT.name.toUpperCase()} – ${AT.name.toUpperCase()}`, th[0], '#ffffff');
  LED[1].draw(`¡VAMOS ${nick(HT).toUpperCase()}!  ·  ${TOUR.name.toUpperCase()}`, hb, hf);
  LED[2].draw(`TANDA DE PENALTIS  ·  ${HT.short} – ${AT.short}  ·  JUEGO NO OFICIAL`, th[1], ART.ink(th[1]));
  banners[0].draw(`SIEMPRE CONTIGO, ${nick(HT).toUpperCase()}`, hb, hf);
  banners[1].draw(`¡PARA, ${String(CFG.name).toUpperCase()}!`, HT.kit.s === hb ? '#0b1b3d' : HT.kit.s, HT.kit.s === hb ? '#ffffff' : ART.ink(HT.kit.s));
  banners[2].draw(`VAMOS ${nick(AT).toUpperCase()}`, ab, af);
  placeTrophy(TOUR); trophyHome(); podium.visible = false;
  // scoreboard
  const sb = $('sb');
  sb.querySelector('.crest.home').style.backgroundImage = `url(${ART.crestURL(HT, 64)})`;
  sb.querySelector('.crest.away').style.backgroundImage = `url(${ART.crestURL(AT, 64)})`;
  sb.querySelectorAll('.team')[0].querySelector('.nm').textContent = HT.name; sb.querySelectorAll('.team')[0].querySelector('.sn').textContent = HT.short;
  sb.querySelectorAll('.team')[1].querySelector('.nm').textContent = AT.name; sb.querySelectorAll('.team')[1].querySelector('.sn').textContent = AT.short;
  $('tour').textContent = MX.label + ' · ' + TOUR.name;
}
function resetScene() {
  confetti.stop(); fireworks.stop(); actors = []; podium.visible = false; trophyHome();
  lineup.forEach(lineupHome); K.R.tilt.rotation.set(0, 0, 0); K.st = 'stand'; K.x = 0; K.vx = 0; K.cel = null;
  S.R.tilt.rotation.set(0, 0, 0); cineUI(false); document.body.classList.remove('replay');
}
function startMatch(opts) {
  audioInit(); resetScene();
  if (SEA) { const nx = SE.next(SEA); MX = { label: nx.label, final: nx.final }; } else MX = { label: 'Final', final: true };
  PMODE = opts && opts.mode || (SEA ? SEA.mode : CFG.mode) || 'portero';
  if (PMODE === 'partido' && !(opts && opts.pens)) { applyTeams(); return window.PARTIDO.start({ HT, AT, TOUR, MX, HSQ, ASQ, CFG, diff }); }
  if (opts && opts.pens) PMODE = 'tanda';
  U.on = false; U.go = false; U.charging = false; $('diveBtn').textContent = 'Estirarse';
  applyTeams();
  match.home = []; match.away = []; match.saves = 0; match.rs = 0; match.winner = null; match.learnT = 0;
  $('panel').hidden = true; document.body.classList.remove('menu'); { const md = $('mgrDlg'); if (md) md.hidden = true; }
  phase = 'intro'; pt = 0; introFrom.copy(camera.position);
  if (opts && opts.pens) INTRO = 2.8; else { INTRO = 6.2; introFrom.set(-17, 13, -33); wipe(); present({ top: `${TOUR.name} · ${MX.label}`, a: HT, b: AT, sub: PMODE === 'tanda' ? 'Tanda completa · paras y lanzas' : 'Tanda de penaltis · tú eres el portero', ms: 5200 }); }
  setupShooter(); S.fresh = true; renderScore();
  if (opts && opts.pens) toast(SEA && !MX.final ? `${MX.label} · ${TOUR.name}: ${HT.name} – ${AT.name}` : `Final ${delT()} ${TOUR.name}: ${HT.name} – ${AT.name}`);
  sfx.chant();
}
function toMenu() { if (RETO) { diff = RETO.prevDiff; RETO = null; } resetScene(); phase = 'menu'; $('endCard').hidden = true; $('tourCard').hidden = true; $('menuCard').hidden = false; $('panel').hidden = false; document.body.classList.add('menu'); menu.refresh(); }
$('panel').addEventListener('click', e => {
  const id = e.target.id;
  if (id === 'start') newSeason();
  else if (id === 'quick') { menu.save(); SEA = null; startMatch(); }
  else if (id === 'resume') { SEA = SE.load(); if (SEA) { tourTab = null; resetScene(); applyPreview(); openTour(); } }
  else if (id === 'again') { SEA = null; startMatch(); }
  else if (id === 'tPlay') { $('tourCard').hidden = true; startMatch(); }
  else if (id === 'tSim') { SE.simulateRest(SEA); SE.save(SEA); openTour('cuadro'); }
  else if (id === 'tCere') { match.winner = 'home'; $('tourCard').hidden = true; castActors(); startCeremony(); }
  else if (id === 'tMenu' || id === 'tNew') toMenu();
  else if (id === 'tQuit') { if (confirm('¿Abandonar el torneo? Se perderá el progreso de este torneo.')) { SE.save(null); SEA = null; toMenu(); } }
  else if (id === 'cereBtn') startCeremony();
  else if (id === 'toMenu') toMenu();
});
$('optMusic').addEventListener('change', e => { CFG.music = e.target.checked; store('parada-cfg', JSON.stringify(CFG)); });
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => audioInit(), { once: true, capture: true }));
$('snd').addEventListener('click', e => { A.on = !A.on; store('parada-sound', A.on ? '1' : '0'); e.currentTarget.textContent = 'Sonido: ' + (A.on ? 'sí' : 'no'); e.currentTarget.setAttribute('aria-pressed', A.on); if (A.master) A.master.gain.value = A.on ? 0.8 : 0; audioInit(); });
$('snd').textContent = 'Sonido: ' + (A.on ? 'sí' : 'no');
$('fs').addEventListener('click', () => {
  try { if (document.fullscreenElement) document.exitFullscreen(); else { const p = document.documentElement.requestFullscreen?.(); if (p && p.catch) p.catch(() => toast('Este navegador no permite pantalla completa aquí')); } } catch (e) { toast('Este navegador no permite pantalla completa aquí'); }
});

// ---------------------------------------------------------------- menu
function mySquad(team, num) { return D.squad(team).map(p => p.num === +num ? Object.assign({}, p, { num: 1 }) : p); }
function defaultTakers(sq) { return sq.map((p, i) => [p.skill, i]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]); }
const menu = (() => {
  const selMy = $('selMy'), selRival = $('selRival'), selTour = $('selTour'), selForm = $('selForm');
  // los equipos que se pueden elegir dependen de la competición
  const fillTeams = () => {
    const tour = D.tournaments.find(x => x.id === selTour.value), pool = D.tourTeams(tour), my = selMy.value, rv = selRival.value;
    const groups = Object.entries(D.DIVS).map(([d, name]) => { const l = pool.filter(t => t.div === +d).sort((a, b) => a.name.localeCompare(b.name, 'es')); return l.length ? `<optgroup label="${esc(name)}">${l.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
    const uc = D.getUserClub();
    selRival.innerHTML = '<option value="rand">Rival aleatorio</option>' + (uc ? groups.replace(`<option value="${uc.id}">${esc(uc.name)}</option>`, '') : groups);
    if (uc) { selMy.innerHTML = `<option value="${uc.id}">${esc(uc.name)} · tu club</option>`; selMy.value = uc.id; selMy.disabled = true; $('myHint').hidden = false; }
    else { selMy.disabled = false; $('myHint').hidden = true; selMy.innerHTML = groups; selMy.value = pool.some(t => t.id === my) ? my : (pool.find(t => t.id === tour.def) || pool[0]).id; }
    selRival.value = rv !== selMy.value && pool.some(t => t.id === rv) ? rv : 'rand';
  };
  const tg = (label, l) => `<optgroup label="${label}">${l.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</optgroup>`;
  selTour.innerHTML = tg('Competiciones internacionales', D.tournaments.filter(t => t.pool)) + tg('Fútbol español', D.tournaments.filter(t => !t.pool));
  selForm.innerHTML = D.FORMATIONS.map(f => `<option>${f}</option>`).join('');
  let takers = null;
  const kitPrev = (cv, team) => { const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (team) ART.drawKitPreview(g, team, cv.width); else { g.fillStyle = '#ffffff22'; g.font = '800 54px Barlow'; g.textAlign = 'center'; g.fillText('?', cv.width / 2, cv.height * 0.6); } };
  const FMTN = { league: 'Liga', swiss: 'Fase liga y eliminatorias', groups: 'Grupos y eliminatorias', ko: 'Eliminatoria' };
  const trophyPrev = () => {
    const t = D.tournaments.find(x => x.id === selTour.value), f = SE.fmtOf(t.id);
    $('lenWrap').hidden = f.kind !== 'league';
    $('mFmt').textContent = FMTN[f.kind];
    $('tourMetal').textContent = SE.describe(t, $('selLen').value) + (t.metal === 'gold' ? ' Trofeo dorado.' : ' Trofeo de plata.');
  };
  $('selLen').onchange = trophyPrev;
  const MODED = {
    portero: 'Tú eres el portero. Elige la competición y tu equipo y juega el torneo entero, jornada a jornada, hasta levantar la copa. Cada partido se decide en una tanda de penaltis en la que solo tira el rival.',
    partido: 'Juega partidos de verdad, 11 contra 11: controlas a tu equipo, pasas, tiras, haces entradas y sacas de banda, córners y faltas. En las eliminatorias, si hay empate, se va a la tanda de penaltis.',
    tanda: 'Tanda de penaltis completa: paras los penaltis del rival y también lanzas los de tu equipo, apuntando y cargando la potencia. Juega el torneo entero, jornada a jornada.'
  };
  let mode = CFG.mode || 'portero';
  const setMode = m => {
    mode = m; document.querySelectorAll('#menuCard .modes button').forEach(b => b.setAttribute('aria-checked', b.dataset.m === m));
    $('mDesc').textContent = MODED[m]; $('durWrap').hidden = m !== 'partido';
    $('quick').textContent = m === 'partido' ? 'Partido rápido' : 'Final rápida';
  };
  document.querySelectorAll('#menuCard .modes button').forEach(b => { b.onclick = () => setMode(b.dataset.m); });
  // pestañas del menú
  const tabs = [...document.querySelectorAll('#menuCard .hubtabs [role=tab]')];
  const showTab = id => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id)); document.querySelectorAll('#menuCard .hubpane').forEach(p => { p.hidden = p.dataset.pane !== id; }); };
  tabs.forEach((b, i) => { b.onclick = () => showTab(b.dataset.tab); b.onkeydown = ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { const n = tabs[(i + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; showTab(n.dataset.tab); n.focus(); ev.preventDefault(); } }; });
  function drawForm() {
    const cv = $('formCv'), g = cv.getContext('2d'), w = cv.width, h = cv.height, team = TEAM(selMy.value), sq = mySquad(team, $('inNum').value || CFG.num);
    g.fillStyle = '#1b5a2c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#1f6a33' : '#195a2b'; g.fillRect(0, i * h / 6, w, h / 6); }
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12); g.beginPath(); g.moveTo(6, 6); g.lineTo(w - 6, 6); g.stroke();
    g.strokeRect(w * 0.27, h - 6 - h * 0.2, w * 0.46, h * 0.2); g.beginPath(); g.arc(w / 2, 6, w * 0.13, 0, Math.PI); g.stroke();
    const lines = selForm.value.split('-').map(Number), rows = [[CFG.num]].concat(lines);
    let k = 0;
    const dot = (x, y, num, name, keeper) => {
      g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = keeper ? keeperKit(team, team).p : team.kit.p; g.fill(); g.lineWidth = 3; g.strokeStyle = keeper ? '#111' : team.kit.s; g.stroke();
      g.fillStyle = keeper ? '#111' : ART.ink(team.kit.p); g.font = '800 11px Barlow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, x, y + 1);
      g.fillStyle = '#fff'; g.font = '700 10px Barlow, Arial'; g.fillText(name, x, y + 21);
    };
    rows.forEach((n, r) => {
      const y = h - 24 - r * (h - 48) / (rows.length - 1 || 1);
      const cnt = r === 0 ? 1 : n;
      for (let i = 0; i < cnt; i++) {
        const x = w * (i + 1) / (cnt + 1);
        if (r === 0) dot(x, y, $('inNum').value || CFG.num, ($('inName').value || CFG.name).toUpperCase().slice(0, 10), true);
        else { const p = sq[k++ % sq.length]; dot(x, y, p.num, p.name.split(' ').pop().slice(0, 9), false); }
      }
    });
  }
  function fillTakers(reset) {
    const team = TEAM(selMy.value), sq = mySquad(team, $('inNum').value || CFG.num);
    if (reset || !takers) takers = (CFG.takers && CFG.team === team.id && CFG.takers.length === 5) ? CFG.takers.slice() : defaultTakers(sq);
    const ol = $('takers'); ol.innerHTML = '';
    takers.forEach((ti, slot) => {
      const li = document.createElement('li'), sel = document.createElement('select'); sel.setAttribute('aria-label', `Lanzador ${slot + 1}`);
      sel.innerHTML = sq.map((p, i) => `<option value="${i}">${p.num} · ${esc(p.name)} (${p.pos}, ${p.skill})</option>`).join('');
      sel.value = ti;
      sel.onchange = () => { const v = +sel.value, other = takers.indexOf(v); if (other >= 0 && other !== slot) takers[other] = takers[slot]; takers[slot] = v; fillTakers(); };
      li.appendChild(sel); ol.appendChild(li);
    });
  }
  function teamChanged(reset) {
    kitPrev($('kitMine'), TEAM(selMy.value)); kitPrev($('kitRival'), selRival.value === 'rand' ? null : TEAM(selRival.value));
    $('myCrest').src = ART.crestURL(TEAM(selMy.value), 96);
    { const tm = TEAM(selMy.value), r = D.STRENGTH && D.STRENGTH[tm.id]; $('hubName').textContent = tm.name; $('hubRat').textContent = r ? `Media ${r} · ${tm.short}` : tm.short; }
    fillTakers(reset); drawForm();
  }
  selMy.onchange = () => { if (selRival.value === selMy.value) selRival.value = 'rand'; teamChanged(true); };
  selRival.onchange = () => { if (selRival.value === selMy.value) selRival.value = 'rand'; teamChanged(); };
  selTour.onchange = () => { $('mTour').textContent = selTour.options[selTour.selectedIndex].text; trophyPrev(); const before = selMy.value; fillTeams(); if (selMy.value !== before) { takers = null; teamChanged(true); } else teamChanged(); };
  selForm.onchange = drawForm; $('inName').oninput = drawForm; $('inNum').oninput = () => { fillTakers(); drawForm(); };
  document.querySelectorAll('#menuCard .seg button').forEach(b => {
    b.onclick = () => { diff = +b.dataset.d; store('parada-diff', diff); document.querySelectorAll('#menuCard .seg button').forEach(x => x.setAttribute('aria-checked', +x.dataset.d === diff)); };
  });
  function refresh() {
    selTour.value = CFG.tour; if (!selTour.value) selTour.value = 'rey';
    fillTeams(); selMy.value = TEAM(CFG.my).id; if (!selMy.value) fillTeams(); selRival.value = CFG.rival; if (!selRival.value) selRival.value = 'rand';
    selForm.value = CFG.formation; $('inName').value = CFG.name; $('inNum').value = CFG.num; $('selLen').value = CFG.len || 'short';
    const sv = SE.load(); $('resume').hidden = !sv;
    if (sv) { const t = D.tournaments.find(x => x.id === sv.tour), nx = SE.next(sv); $('resume').textContent = `Continuar: ${t.name}${nx ? ' · ' + nx.label.replace(/ de \d+$/, '') : ''}`; }
    $('start').textContent = sv ? 'Empezar torneo nuevo' : 'Empezar torneo';
    $('optRep').checked = !!CFG.replays; $('optCine').checked = !!CFG.cine; $('optMusic').checked = CFG.music !== false;
    document.querySelectorAll('#menuCard .seg button').forEach(x => x.setAttribute('aria-checked', +x.dataset.d === diff));
    selTour.onchange(); takers = null; teamChanged();
    setMode(CFG.mode || 'portero'); $('selDur').value = String(CFG.dur || 4);
  }
  function save() {
    const name = ($('inName').value || 'PORTERO').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 12) || 'PORTERO';
    const num = clamp(Math.round(+$('inNum').value || 1), 1, 99);
    Object.assign(CFG, { my: selMy.value, team: selMy.value, rival: selRival.value, tour: selTour.value, formation: selForm.value, len: $('selLen').value, takers: takers.slice(), name, num, replays: $('optRep').checked, cine: $('optCine').checked, music: $('optMusic').checked, mode, dur: +$('selDur').value || 4 });
    store('parada-cfg', JSON.stringify(CFG));
  }
  return { refresh, save };
})();

// ---------------------------------------------------------------- scoreboard (HUD and stadium screen)
function dots(arr, total) {
  const n = Math.max(5, arr.length, total);
  let h = '';
  for (let i = 0; i < n; i++) h += `<i class="${arr[i] === 1 ? 'g' : arr[i] === 0 ? 'f' : ''}${i >= 5 ? ' sd' : ''}"></i>`;
  return h;
}
function renderScore() {
  const n = Math.max(match.home.length, match.away.length);
  bump($('sh'), sum(match.home)); bump($('sa'), sum(match.away));
  $('dh').innerHTML = dots(match.home, n); $('da').innerHTML = dots(match.away, n);
  const sd = match.away.length > 5 || (match.away.length === 5 && match.home.length === 5);
  $('rnd').textContent = match.winner ? `${MX.final ? 'Campeón' : 'Gana'}: ${(match.winner === 'home' ? HT : AT).name}` : sd ? 'Muerte súbita' : `Lanzamiento ${Math.min(5, match.away.length + (phase === 'pre' || phase === 'flight' || phase === 'intro' ? 1 : 0)) || 1} de 5`;
  drawBoard(sd);
}
const boardCrests = {};
function drawBoard(sd) {
  const g = boardCanvas.getContext('2d'), w = 1024, h = 400;
  g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0d1a33'; g.fillRect(0, 0, w, 74);
  g.fillStyle = '#c8f560'; g.font = '400 42px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(match.winner ? `${MX.final ? 'CAMPEÓN' : 'GANA ' + (match.winner === 'home' ? HT : AT).short} · ${TOUR.name.toUpperCase()}` : (sd ? 'MUERTE SÚBITA · ' : 'PENALTIS · ') + TOUR.name.toUpperCase(), w / 2, 40, 980);
  const row = (y, team, arr) => {
    let c = boardCrests[team.id]; if (!c) { c = boardCrests[team.id] = document.createElement('canvas'); c.width = c.height = 96; ART.drawCrest(c.getContext('2d'), team, 96); }
    g.drawImage(c, 34, y - 46, 92, 92);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '400 70px Anton, Impact, sans-serif'; g.fillText(team.short, 140, y + 4);
    g.textAlign = 'right'; g.font = '400 96px Anton, Impact, sans-serif'; g.fillText(sum(arr), 984, y + 6);
    const n = Math.max(5, arr.length);
    for (let i = 0; i < Math.min(n, 8); i++) { const v = arr[i]; g.beginPath(); g.arc(470 + i * 54, y + 2, 19, 0, 7); g.fillStyle = v === 1 ? '#c8f560' : v === 0 ? '#e5484d' : '#1b2433'; g.fill(); }
  };
  row(160, HT, match.home);
  row(300, AT, match.away);
  boardTex.needsUpdate = true;
}

// ---------------------------------------------------------------- camera
const introFrom = new T.Vector3(), camLook = new T.Vector3(0, 1.25, -8);
let camX = 0, INTRO = 2.8, SPLASH = true;
function sting2() { if (INTRO > 3) { INTRO = 2.8; music.sting('kick'); } }
// presentación del partido: escudos, VS y nombre de la competición
function present(o) {
  const v = $('vs'), th = (o.theme || TOUR.theme || ['#0b1b3d', '#c8f560']);
  v.style.setProperty('--t0', th[0]); v.style.setProperty('--t1', th[1]);
  const side = (t, cls) => t ? `<div class="vt ${cls}"><img src="${ART.crestURL(t, 160)}" alt="" width="132" height="132"><b>${esc(t.name)}</b></div>` : '';
  v.innerHTML = `<div class="vtop">${esc(o.top || '')}</div><div class="vmid">${side(o.a, 'va')}${o.b ? '<i class="vvs">VS</i>' : ''}${side(o.b, 'vb')}</div><div class="vsub">${esc(o.sub || '')}</div><div class="vhint">Toca para saltar</div>`;
  v.hidden = false; v.classList.remove('out'); void v.offsetWidth; v.classList.add('on');
  clearTimeout(present.t); present.t = setTimeout(hidePresent, o.ms || 4500); present.cb = o.cb || null;
}
function hidePresent() { const v = $('vs'); if (v.hidden) return; clearTimeout(present.t); v.classList.add('out'); setTimeout(() => { if (v.classList.contains('out')) { v.hidden = true; v.classList.remove('on', 'out'); } }, 450); const cb = present.cb; present.cb = null; if (cb) cb(); }
$('vs').addEventListener('pointerdown', () => { hidePresent(); if (phase === 'intro' && pt < INTRO - 0.8) pt = INTRO - 0.8; });
function wipe() { const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
// marcador: pequeño salto cuando cambia
function bump(el, v) { if (el.textContent !== String(v)) { el.textContent = v; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } }
function setFov(f) { const v = f || baseFov; if (Math.abs(camera.fov - v) > 0.01) { camera.fov = v; camera.updateProjectionMatrix(); } }
const celCam = { on: false, p: new T.Vector3() };
function updateCamera(dt) {
  const t = performance.now() / 1000;
  if (phase === 'cine' || phase === 'cere' || phase === 'trailer') { if (phase !== 'trailer') setFov(0); return; }
  if (phase === 'menu' || phase === 'post' || phase === 'end') {
    setFov(0);
    const c = phase === 'menu' ? new T.Vector3(0, 0, -8) : (actors.length ? CINE.cp : new T.Vector3(0, 0, -8));
    const a = t * 0.08, r = phase === 'menu' ? 16 : 11;
    camera.position.set(c.x + Math.sin(a) * r, 6 + Math.sin(a * 1.7) * 1.5, c.z + Math.cos(a) * r);
    camera.lookAt(c.x, 1, c.z); return;
  }
  if (phase === 'replay') {
    const bp = ballMesh.position, kp = K.R.root.position;
    if (RP.cam === 0) { setFov(40); camera.position.set(RP.side * 10.5, 1.5, -5.2); lookTmp.set(lerp(0, bp.x, 0.3), 0.9, lerp(-5.4, clamp(bp.z, -11, 0), 0.3)); camera.lookAt(lookTmp); }
    else if (RP.cam === 1) { setFov(30); camera.position.set(0.8, 1.9, -18.5); lookTmp.set(bp.x * 0.4, 1.1, lerp(-6, 0, smooth(clamp((RP.t - B.kickT) / 0.6, 0, 1)))); camera.lookAt(lookTmp); }
    else { setFov(52); camera.position.set(RP.side * -0.6, 1.25, ND + 1.4); lookTmp.set(bp.x * 0.3, 0.9, -9); camera.lookAt(lookTmp); }
    return;
  }
  if (phase === 'result' && S.cel && B.result === 'goal' && pt > 1.5) { // TV close-up of the scorer
    setFov(34); const fx = S.x + 0.9, fz = S.z + 5.2;
    if (!celCam.on) { celCam.on = true; celCam.p.set(fx, 1.55, fz); }
    celCam.p.lerp(lookTmp.set(fx, 1.55, fz), 1 - Math.exp(-dt * 4)); camera.position.copy(celCam.p);
    camera.lookAt(S.x, 1.15 + (S.cel === 'siuu' || S.cel === 'voltereta' ? 0.2 : 0), S.z); return;
  }
  if (phase === 'result' && K.cel && K.st === 'stand' && K.ct > 0.15) { // close-up of the keeper from the pitch
    setFov(36); const kp = K.R.root.position, fx = kp.x + 1.0, fz = KZ - 4.4, hy = K.cel === 'larguero' ? 1.75 : 1.2;
    if (!celCam.on) { celCam.on = true; celCam.p.set(fx, 1.5, fz - 1.5); }
    celCam.p.lerp(lookTmp.set(fx, 1.5, fz), 1 - Math.exp(-dt * 3)); camera.position.copy(celCam.p); camera.lookAt(kp.x, hy, KZ); return;
  }
  celCam.on = false;
  if (U.on && phase !== 'intro') { // detrás del lanzador
    setFov(baseFov * 0.62); const bx = phase === 'flight' || phase === 'result' ? B.p.x * 0.12 : 0;
    camera.position.set(lerp(camera.position.x, S.x * 0.25 + bx, 0.1), 2.05, SPOT.z - 7.2 + (phase === 'run' ? Math.min(pt, 1) * 0.8 : 0));
    camera.lookAt(bx * 0.6, 1.15, 0); return;
  }
  setFov(0);
  camX = lerp(camX, K.x * 0.16, 1 - Math.exp(-dt * 3));
  const target = new T.Vector3(camX, camBase.y, camBase.z);
  if (phase === 'intro') {
    const u = smooth(Math.min(1, pt / (INTRO - 0.2)));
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

// ---------------------------------------------------------------- intro animada del juego (como la de un juego de fútbol grande)
// Logo del estudio, se encienden los focos, salen los equipos, muro de escudos, los trofeos, cuatro estrellas con su celebración,
// un partido 11 contra 11, el penalti con paradón a cámara lenta y la portada con el título y «Pulsa para empezar».
let TR = null;
const TRC = [[3.6, 'ESTA NOCHE'], [5.6, 'TU EQUIPO · TU ESTADIO'], [9.6, ''], [12.0, ''], [16.0, ''], [22.4, 'PARTIDO 11 CONTRA 11'], [24.6, 'Y TÚ, BAJO LOS PALOS'], [25.9, '']];
const TR_OFF = 16; // el penalti usa el reloj de la intro anterior desplazado
const TR_STARS = [['Kylian Mbappé', 'cruzados'], ['Vinícius Júnior', 'baile'], ['Lamine Yamal', 'abiertos'], ['Erling Haaland', 'cielo']];
const TR_TOURS = ['champions', 'premier', 'mundial', 'africa', 'nations', 'laliga'];
let trStars = null, trCups = null;
function trFindStars() {
  if (trStars) return trStars; trStars = [];
  for (const [name, cel] of TR_STARS) for (const tm of TEAMS) { if (tm.id.startsWith('n_')) continue; const p = D.squad(tm).find(x => x.name === name); if (p) { trStars.push({ team: tm, p, cel }); break; } }
  return trStars;
}
function trBuildCups() {
  if (trCups) return trCups; trCups = new T.Group(); scene.add(trCups);
  const pm = new T.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.3, metalness: 0.3, envMap: ENV });
  TR_TOURS.forEach((id, i) => {
    const t = D.tournaments.find(x => x.id === id); if (!t) return;
    const g = new T.Group(); g.position.set(-6 + i * 2.4, 0, -6); g.userData.name = t.name;
    const p = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 1.1, 32), pm); p.position.y = 0.55; p.castShadow = true; g.add(p);
    const c = buildTrophy(t.trophy, t.metal); c.position.y = 1.1; c.scale.setScalar(1.35); g.add(c); g.userData.cup = c;
    trCups.add(g);
  });
  trCups.visible = false; return trCups;
}
function trCrestWall() {
  const w = $('trCrests'); if (w.childElementCount) return;
  const pool = TEAMS.filter(t => t.div === 1 || (D.tournaments[0].pool || []).includes(t.id) || ['n_esp', 'n_fra', 'n_arg', 'n_bra', 'n_eng', 'n_por', 'n_ger', 'n_mar'].includes(t.id)).slice(0, 60);
  pool.forEach((t, i) => { const im = new Image(); im.alt = ''; im.src = ART.crestURL(t, 96); im.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's'; w.appendChild(im); });
}
function startTrailer() {
  resetScene(); applyTeams(); phase = 'trailer'; pt = 0;
  TR = { t: 0, ts: 1, cap: -1, kicked: false, hit: false, dove: false, title: false, side: Math.random() < 0.5 ? -1 : 1, lights: 0, v: new T.Vector3(), bt: 0, star: -1, cup: -1, run: false };
  $('panel').hidden = true; document.body.classList.add('trailer');
  const tr = $('trailer'); tr.hidden = false; tr.className = 'on studio';
  for (const id of ['trTitle', 'trGo', 'trCrests', 'trStar', 'trCap']) $(id).classList.remove('on');
  $('trDark').style.opacity = 1; trCrestWall(); trFindStars(); trBuildCups();
  S.R.root.visible = false; refRig.root.visible = false;
  for (const l of lineup) { l.P.root.visible = false; l.P.tilt.rotation.set(0, 0, 0); }
  K.lock = true; K.st = 'stand'; K.x = 0; K.cel = null; K.dived = false;
  B.live = false; B.held = false; B.result = null; B.p.set(0, -5, 0); ballMesh.quaternion.identity();
  CU.uHome.value = 0; CU.uAway.value = 0;
  if (A.ctx) { nz(1.3, 500, 0.5, 0.22, 'bandpass', 0.15, 1.0); tn(48, 1.6, 0.55, 'sine', 28, 1.2); tn(1318, 1.4, 0.06, 'sine', null, 1.25); tn(1760, 1.2, 0.04, 'sine', null, 1.35); }
}
function trCap(text) { const c = $('trCap'); c.textContent = text; c.classList.remove('on'); void c.offsetWidth; if (text) c.classList.add('on'); }
function trClunk() { if (!A.ctx) return; tn(55, 0.5, 0.5, 'sine', 30); nz(0.18, 900, 0.8, 0.35, 'bandpass'); }
function trWhoosh() { if (A.ctx) nz(0.45, 1400, 0.7, 0.16, 'bandpass', 0, 0.3); }
function trShowStar(i) {
  const s = trStars[i], el = $('trStar'); if (!s) { el.classList.remove('on'); return; }
  const sur = s.p.name.split(' ').length > 1 && !/Júnior|Yamal/.test(s.p.name) ? s.p.name.split(' ').slice(1).join(' ') : s.p.name;
  el.querySelector('img').src = ART.crestURL(s.team, 128); el.querySelector('.num').textContent = s.p.num; el.querySelector('h3').textContent = sur; el.querySelector('p').textContent = s.team.name;
  el.style.setProperty('--sc', ART.lum(s.team.kit.p) > 0.8 ? '#d4af37' : s.team.kit.p);
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  dress(S.R, s.team, null, s.p.num, s.p.name.split(' ').pop(), lookOf(s.team, s.p)); S.R.root.visible = true; S.R.tilt.rotation.set(0, 0, 0);
  CU.uFlash.value = 0.6; trWhoosh();
}
function updateTrailer(rdt) {
  const R = TR; if (!R) return;
  const q0 = R.t - TR_OFF; R.ts = q0 > 10.15 && q0 < 11.25 ? 0.3 : 1; const dt = rdt * R.ts; R.t += dt; const t = R.t, q = t - TR_OFF;
  for (let i = TRC.length - 1; i >= 0; i--) if (t >= TRC[i][0]) { if (R.cap !== i) { R.cap = i; trCap(TRC[i][1]); } break; }
  const tr = $('trailer');
  if (t > 3.3 && tr.classList.contains('studio')) tr.className = 'on cine';
  // focos que se encienden por bancos
  const lit = t < 3.8 ? 0 : t < 4.3 ? 1 : t < 4.8 ? 2 : 3;
  if (lit > R.lights) { R.lights = lit; trClunk(); if (lit === 3) { sfx.roar(0.5, 3, 850); CU.uFlash.value = 1; } }
  $('trDark').style.opacity = t < 3.3 ? 1 : [0.9, 0.65, 0.38, 0][lit];
  if (t > 5.6 && !R.crowd) { R.crowd = true; CU.uHome.value = 1; waveT = 0; CU.uWaveAmp.value = 1; fireworks.start([HT.kit.p, HT.kit.s, '#ffe14d']); if (A.ctx) CHANTS.team(HT, { level: 0.55, bpm: 140, at: 0.2 }); }
  if (t > 5.6 && t < 25) CU.uHome.value = Math.max(CU.uHome.value, 0.6);
  let cp = lookTmp, cl = new T.Vector3(), fov = 42;
  // --- 0 a 5.6: estudio y focos (cámara baja mirando a la grada)
  if (t < 5.6) { const u = clamp((t - 3.3) / 2.3, 0, 1); cp.set(-3 + u * 2, 1.3 + u * 0.6, -21); cl.set(-20 + u * 14, 14 - u * 6, -44); fov = 52; }
  // --- 5.6 a 9.6: salen los equipos en dos filas, de frente a la cámara
  else if (t < 9.6) {
    const u = (t - 5.6) / 4, zL = -31 + (t - 5.6) * 1.35;
    lineup.forEach(l => { const i = l.idx, P = l.P; P.root.visible = true; const ph = (t - 5.6) * 7.2 + (l.home ? 0 : Math.PI) + i * 0.4; const p = gait(ph, 0.32); apply(P, p); P.root.position.set(l.home ? -0.65 : 0.65, p.y, zL - i * 1.45); P.face.rotation.y = 0; });
    cp.set(lerp(-1.2, 1.0, u), lerp(0.7, 1.55, u), zL + lerp(4.2, 3.4, u)); cl.set(0, 1.25, zL - 2.5); fov = 46;
  }
  // --- 9.6 a 12: muro de escudos sobre la grada
  else if (t < 12) {
    if (!R.wall) { R.wall = true; $('trCrests').classList.add('on'); for (const l of lineup) l.P.root.visible = false; trWhoosh(); }
    const u = smooth((t - 9.6) / 2.4); cp.set(lerp(-22, 22, u), lerp(9, 13, u), -18); cl.set(lerp(-12, 12, u), 6, -44); fov = 46;
  }
  // --- 12 a 16: los trofeos de cada competición
  else if (t < 16) {
    if (!R.cups) { R.cups = true; $('trCrests').classList.remove('on'); trCups.visible = true; }
    const u = (t - 12) / 4, x = lerp(-7.2, 7.2, u); cp.set(x, 1.75, -9.2); cl.set(x + 1.1, 1.75, -6); fov = 34;
    let best = 0, bd = 99; trCups.children.forEach((g, i) => { g.userData.cup.rotation.y += rdt * 0.8; const d = Math.abs(g.position.x - (x + 0.8)); if (d < bd) { bd = d; best = i; } });
    if (best !== R.cup) { R.cup = best; trCap(trCups.children[best].userData.name.toUpperCase()); trWhoosh(); }
  }
  // --- 16 a 22.4: cuatro estrellas con su celebración
  else if (t < 22.4) {
    if (trCups.visible) { trCups.visible = false; trCap(''); }
    const n = Math.max(1, trStars.length), d = 6.4 / n, i = Math.min(n - 1, Math.floor((t - 16) / d)), lt = t - 16 - i * d;
    if (i !== R.star) { R.star = i; trShowStar(i); }
    const s = trStars[i]; if (s) {
      const c = celPose(s.cel, lt * 1.1), u = smooth(Math.min(1, lt / 0.3)), p = mix(STAND, c.p, u);
      apply(S.R, p); S.R.root.position.set(0, p.y + c.dy, -6); S.R.face.rotation.y = c.spin; S.R.tilt.rotation.x = c.flip;
    }
    const a = (i % 2 ? -1 : 1) * (0.55 - lt * 0.22); cp.set(Math.sin(a) * 3.3, 0.75 + lt * 0.12, -6 + Math.cos(a) * 3.3); cl.set(0, 1.2, -6); fov = 34;
  }
  // --- 22.4 a 24.6: partido 11 contra 11 en plano de televisión
  else if (t < 24.6) {
    if (!R.match) { R.match = true; $('trStar').classList.remove('on'); S.R.root.visible = false; R.mx = lineup.map(() => [rand(-16, -6), rand(-27, -13)]); trWhoosh(); }
    const u = t - 22.4; let lead = -99, lz = -20;
    lineup.forEach((l, k) => { const P = l.P; P.root.visible = true; const sp = l.home ? 7.0 : 6.6, x = R.mx[k][0] + sp * u, z = R.mx[k][1]; const p = gait(u * 11 + k, 1); apply(P, p); P.root.position.set(x, p.y, z); P.face.rotation.y = Math.PI / 2; if (l.home && x > lead) { lead = x; lz = z; } });
    B.p.set(lead + 0.75, BR, lz); ballMesh.rotateZ(-rdt * 20);
    cp.set(lead - 3, 7, -3); cl.set(lead - 1, 0.6, -20); fov = 40;
  }
  // --- 24.6 en adelante: el penalti, el paradón y la portada
  else {
    if (!R.pen) {
      R.pen = true; for (const l of lineup) l.P.root.visible = false;
      const info = awayOrder[0]; S.info = info; dress(S.R, AT, null, info.num, info.name.split(' ').pop(), lookOf(AT, info)); S.R.root.visible = true; S.R.tilt.rotation.set(0, 0, 0);
      S.foot = 1; S.C = { x: SPOT.x + 0.1, z: SPOT.z - 0.55 }; S.x = 0.12; S.z = SPOT.z - 0.62; S.head = 0; S.ph = 0; B.p.copy(SPOT); ballMesh.quaternion.identity();
    }
    let p;
    if (q < 9.6) { p = pose({ sp: [0.05, 0, 0], nk: [-0.1, 0, 0], ls: [0, 0, 0.2], rs: [0, 0, -0.2] }); S.x = 0.12; S.z = SPOT.z - 0.62; S.head = 0; }
    else if (q < 10.25) {
      if (!R.run) { R.run = true; S.x = 1.5; S.z = SPOT.z - 4.4; S.spd = 3; }
      const dx = S.C.x - S.x, dz = S.C.z - S.z, d = Math.hypot(dx, dz) || 1; S.spd = lerp(S.spd, 5.2, 1 - Math.exp(-dt * 3)); const st = Math.min(d, S.spd * dt);
      S.x += dx / d * st; S.z += dz / d * st; S.ph += dt * S.spd * 3.6; p = gait(S.ph, clamp(S.spd / 5, 0.3, 1)); S.head = Math.atan2(dx, dz);
      if (q > 9.75 && !R.whistle) { R.whistle = true; sfx.whistle(); }
    } else {
      if (!R.k0) R.k0 = { x: S.x, z: S.z, t: q };
      const kt = q - R.k0.t, u = Math.min(1, kt / 0.24); S.x = lerp(R.k0.x, S.C.x, u); S.z = lerp(R.k0.z, S.C.z, u);
      if (kt > 0.33) S.z = S.C.z + easeOut(Math.min(1, (kt - 0.33) / 0.9)) * 0.7;
      p = kickPose(kt); S.head = 0;
      if (kt >= 0.33 && !R.kicked) { R.kicked = true; R.bt = 0; sfx.kick(); R.tgt = new T.Vector3(R.side * 2.75, 2.05, 0); }
    }
    apply(S.R, p); S.R.root.position.set(S.x, p.y, S.z); S.R.face.rotation.y = S.head;
    if (R.kicked && !R.hit) {
      R.bt += dt; const u = Math.min(1, R.bt / 0.62), tg = R.tgt;
      B.p.set(lerp(SPOT.x, tg.x, u), BR + (tg.y - BR) * u + Math.sin(u * Math.PI) * 0.35, lerp(SPOT.z, KZ - 0.1, u));
      ballMesh.rotateX(dt * 30);
      if (!R.dove && R.bt > 0.08) { R.dove = true; K.lock = false; const dx = tg.x - K.x, dy = tg.y - 1.0; keeperDive(dx, dy, clamp(Math.hypot(dx, dy) / 2.85, 0.5, 1)); }
      if (u >= 1) { R.hit = true; R.v.set(R.side * 3.2, 7.5, 4.5); sfx.glove(); sfx.roar(0.9, 4, 1000); CU.uFlash.value = 1; CU.uHome.value = 1; shake = 0.5; trTitle(); }
    } else if (R.hit) { R.v.y -= 9.81 * dt; B.p.addScaledVector(R.v, dt); if (B.p.y < BR) { B.p.y = BR; R.v.y = Math.abs(R.v.y) * 0.4; R.v.x *= 0.7; R.v.z *= 0.7; } ballMesh.rotateZ(dt * 12); }
    // cámaras del penalti
    if (q < 9.6) { const u = (q - 8.6); cp.set(1.1 - u * 0.5, 1.35, KZ - 3.6 + u * 0.8); cl.set(K.x, 1.15, KZ); fov = 34; }
    else if (q < 10.25) { cp.set(5.2, 1.2, SPOT.z - 0.8); cl.set(S.x * 0.5, 0.9, S.z + 0.8); fov = 40; }
    else if (q < 11.2) { const u = smooth(Math.min(1, (q - 10.25) / 0.95)); cp.set(lerp(-1.6, -1.0, u), lerp(1.45, 1.6, u), lerp(SPOT.z - 3.4, SPOT.z - 1.2, u)); cl.set(B.p.x * 0.35, 1.25, -1); fov = 44; }
    else { const w = q - 11.2, u = smooth(Math.min(1, w / 4)), a = R.side * (0.3 + u * 0.7 + Math.max(0, w - 4) * 0.08); cp.set(K.x * (1 - u * 0.5) + Math.sin(a) * (6.5 + u * 3), 1.6 + u * 2.4, KZ - Math.cos(a) * (6.5 + u * 3)); cl.set(K.x * (1 - u * 0.5), 1.0 + u * 1.2, KZ); fov = 42; }
    if (q > 11.9 && !R.go) { R.go = true; $('trGo').classList.add('on'); confetti.burst([HT.kit.p, HT.kit.s, '#ffe14d', '#ffffff'], 0, -6); }
    if (q > 14 && Math.random() < rdt * 0.3) fireworks.start([HT.kit.p, HT.kit.s, '#ffe14d']);
  }
  updateKeeper(dt);
  camera.position.copy(cp); if (shake > 0 && !reduceMotion) { camera.position.x += (Math.random() - 0.5) * shake * 0.3; camera.position.y += (Math.random() - 0.5) * shake * 0.3; }
  shake = Math.max(0, shake - rdt); camera.lookAt(cl); setFov(W < H ? Math.min(75, fov * 1.5) : fov);
}
function trTitle() {
  const R = TR; if (R.title) return; R.title = true; R.titleAt = R.t;
  $('trCap').classList.remove('on');
  const tt = $('trTitle'); tt.classList.remove('on'); void tt.offsetWidth; tt.classList.add('on');
  const fl = $('trFlash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
  music.want(null); setTimeout(() => music.sting('title'), 120);
}
function trMusic() { const R = TR; if (!R) return null; if (R.t < 3.3) return null; if (!R.title) return 'epic'; return R.t - R.titleAt > 3 ? 'intro' : null; }
function endTrailer() {
  if (phase !== 'trailer') return; TR = null;
  $('trailer').hidden = true; $('trailer').className = ''; document.body.classList.remove('trailer');
  if (trCups) trCups.visible = false; $('trCrests').classList.remove('on'); $('trStar').classList.remove('on');
  refRig.root.visible = true; S.R.root.visible = true; S.R.tilt.rotation.set(0, 0, 0); lineup.forEach(l => { l.P.root.visible = true; lineupHome(l); }); B.p.copy(SPOT); K.lock = true;
  applyTeams();
  const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380);
  toMenu();
}
$('trSkip').addEventListener('click', e => { e.stopPropagation(); endTrailer(); });
$('trailer').addEventListener('click', () => { if (TR && TR.title) endTrailer(); });
addEventListener('keydown', e => { if (phase === 'trailer' && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); endTrailer(); } }, true);

// ---------------------------------------------------------------- main loop
let last = performance.now() / 1000, refWhistle = 0;
const PLAY = new Set(['intro', 'pre', 'run', 'flight', 'result', 'home']);
function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.05, now - last) * (window.__paradaSpeed || 1); last = now;
  gt += dt; pt += dt; CU.uTime.value = gt;
  pollPad();
  if (window.PARTIDO && PARTIDO.active) { PARTIDO.frame(dt); requestAnimationFrame(frame); return; }
  // phases
  if (phase === 'intro' && pt > INTRO) { hidePresent(); prekick(); sting2(); }
  if (phase === 'pre') {
    if (pt > 1.3 && K.lock && !U.on) K.lock = false;
    if (S.st === 'ready' && pt > 2.2 && !S.whistled) { S.whistled = true; sfx.whistle(); refWhistle = 0.7; S.whistleAt = gt; }
    if (S.whistled && (U.on ? U.go : gt - S.whistleAt > S.wait)) { phase = 'run'; S.st = 'run'; S.t = 0; S.whistled = false; REC.on = true; REC.frames.length = 0; if (Math.random() < 0.6) sfx.pitos(); }
  }
  if (phase === 'run' && S.st === 'kick' && B.live) phase = 'flight';
  if (U.on && (phase === 'flight') && !K.dived && gt >= U.kdT && K.st === 'stand') aiKeeper();
  updateAimUI(dt);
  if (phase === 'result' && pt > 1.4) REC.on = false;
  if (phase === 'result' && pt > (window.__paradaCam ? 2.4 : S.cel && B.result === 'goal' ? 5.2 : K.cel ? 5.4 : 2.4)) { if (!(CFG.replays && startReplay())) afterResult(); }
  if (phase === 'home' && pt > 3.3) { const w = decided(); if (w) endMatch(w); else prekick(); }
  // fans
  CU.uHome.value = Math.max(0, CU.uHome.value - dt * 0.28); CU.uAway.value = Math.max(0, CU.uAway.value - dt * 0.3); CU.uFlash.value = Math.max(0, CU.uFlash.value - dt * 0.35);
  if (['end', 'cine', 'cere', 'post'].includes(phase)) { if (match.winner === 'home') CU.uHome.value = Math.max(CU.uHome.value, 0.8); else CU.uAway.value = Math.max(CU.uAway.value, 0.8); }
  waveT += dt; if (waveT < 9) { CU.uWave.value = -30 + waveT * 24; } else CU.uWaveAmp.value = Math.max(0, CU.uWaveAmp.value - dt);
  if (A.ctx && AU.crowd) {
    if (phase === 'pre' || phase === 'home' || phase === 'intro' || phase === 'end') fans.idle();
    else if ((phase === 'cere' || phase === 'post') && fans.now() > fans.busy) fans.won(match.winner === 'home' ? HT : AT);
    AU.crowd.gain.setTargetAtTime(phase === 'run' || phase === 'flight' ? 0.12 : phase === 'menu' ? 0 : 1, A.ctx.currentTime, phase === 'run' ? 0.5 : 0.25);
    music.want(phase === 'trailer' ? trMusic() : phase === 'menu' ? (SPLASH ? null : 'menu') : phase === 'intro' && pt < INTRO - 0.6 && !PEN ? 'intro' : ['end', 'cine', 'cere', 'post'].includes(phase) ? (match.winner === 'home' ? 'win' : 'lose') : null);
  }
  if (A.bed && A.ctx) A.bed.gain.setTargetAtTime(phase === 'run' ? 0.06 : 0.09 + CU.uHome.value * 0.05, A.ctx.currentTime, 0.3);
  // actors
  if (phase === 'replay') updateReplay(dt);
  else if (phase === 'cine' || phase === 'cere') updateDirector(dt);
  else if (phase === 'post') { for (const a of actors) updateActor(a, dt); if (CINE.lifted && trophy.parent === scene) updateCere(0); }
  else {
    if (phase === 'trailer') updateTrailer(dt);
    else if (phase !== 'menu') { updateKeeper(dt); updateShooter(dt); }
    else { apply(K.R, READY); K.R.root.position.set(0, READY.y + Math.sin(gt * 5) * 0.01, KZ); K.R.face.rotation.y = Math.PI; apply(S.R, STAND); S.R.root.position.set(0.1, 0.975, -12); }
    if (phase !== 'trailer') { const sub = 4; for (let i = 0; i < sub; i++) stepBall(dt / sub); judge(); }
    ballMesh.position.copy(B.p);
    net.update(dt);
    recFrame();
    // line-ups on halfway
    if (phase !== 'trailer') for (const l of lineup) { const p = mix(STAND, pose({ ls: [0, 0, 0.5], rs: [0, 0, -0.5], le: [-0.2, 0, 0], re: [-0.2, 0, 0] }), 0.5); p.sp = [0.05 + Math.sin(gt * 1.3 + l.ph) * 0.04, 0, Math.sin(gt * 0.9 + l.ph) * 0.05]; const cheer = phase === 'result' && ((B.result === 'goal') === (U.on ? l.home : !l.home)) || (phase === 'end' && (match.winner === 'home') === l.home); if (cheer) { p.ls = [-0.2, 0, 2.6]; p.rs = [-0.2, 0, -2.6]; p.y += Math.abs(Math.sin(gt * 9 + l.ph)) * 0.25; } apply(l.P, p); }
  }
  // referee
  refWhistle = Math.max(0, refWhistle - dt);
  apply(refRig, refWhistle > 0 ? pose({ rs: [-2.6, 0, -0.2], re: [-0.3, 0, 0], ls: [0, 0, 0.1], nk: [-0.2, 0, 0] }) : STAND);
  refRig.root.visible = phase !== 'cere' && phase !== 'trailer';
  for (const f of flags) { const ex = f.team ? CU.uAway.value : CU.uHome.value; f.grp.rotation.z = Math.sin(gt * (2.2 + ex * 2) + f.ph) * (0.35 + ex * 0.4); }
  for (const l of leds) l.tex.offset.x += l.speed * dt;
  confetti.update(dt, gt); fireworks.update(dt);
  if (trophy && trophy.parent === trophySpot) trophy.rotation.y += dt * 0.3;
  if (!window.__paradaCam) updateCamera(dt); else { camera.position.copy(window.__paradaCam.p); camera.lookAt(window.__paradaCam.l); }
  // en los menús el estadio es solo un fondo: se dibuja a menos fotogramas para ahorrar batería
  if (phase === 'menu' && !window.__paradaCam) {
    const mc = document.getElementById('mgrCard'), cov = (mc && !mc.hidden) || document.hidden;
    menuAcc += dt; const step = cov ? 0.12 : 1 / 30;
    if (menuAcc < step) { requestAnimationFrame(frame); return; }
    menuAcc = 0;
  }
  if (POST && !window.__paradaNoPost) POST.render(scene, camera); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  requestAnimationFrame(frame);
}
let menuAcc = 0;

// ---------------------------------------------------------------- boot
function boot() {
  applyTeams(); menu.refresh(); drawBoard(false); renderScore();
  document.body.classList.add('menu');
  $('loading').classList.add('off');
  $('splash').hidden = false;
  requestAnimationFrame(frame);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (phase === 'menu') applyTeams(); drawBoard(false); renderScore(); });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot();
window.__paradaAudio = { A, AU, music, fans, CHANTS };
function closeSplash() {
  if (!SPLASH) return; SPLASH = false; audioInit();
  const sp = $('splash'); sp.classList.add('out'); setTimeout(() => { sp.hidden = true; }, 700);
  startTrailer();
}
$('replayIntro').addEventListener('click', () => { audioInit(); startTrailer(); });
$('splash').addEventListener('click', closeSplash);
addEventListener('keydown', e => { if (SPLASH && !$('splash').hidden && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); closeSplash(); } }, true);
// piezas compartidas con el modo partido (partido.js)
window.PARADA_CORE = { T, renderer, get POST() { return window.__paradaNoPost ? null : POST; }, get size() { return { W, H }; }, makePlayer, dress, keeperKit, lookOf, pose, mix, mirror, apply, gait, STAND, READY, DIVE, JUMP, K0, K1, K2, CHEER, KNEE, SAD, LIE, celPose, pickCel, CELS,
  sfx, CHANTS, fans, music, A, AU, audioInit, ART, D, canvasTex, std, lam, glowTex, ballMat: ballMesh.material, show, toast, ticker, esc, clamp, lerp, rand, smooth, easeOut, axes, ANISO, BR,
  get diff() { return diff; }, setPhase(p) { phase = p; }, present, hidePresent, wipe, get TOUR() { return TOUR; }, onEnd: res => partidoEnd(res), toMenu: () => toMenu() };
window.__parada = { startPartido(extra, o) { o = o || {}; audioInit(); resetScene(); SEA = null; MX = { label: o.label || 'Amistoso', final: !!o.final }; PMODE = 'partido'; applyTeams(); if (o.HT) { HT = o.HT; HSQ = o.HSQ || D.squad(o.HT); } if (o.AT) { AT = o.AT; ASQ = o.ASQ || D.squad(o.AT); } if (o.TOUR) TOUR = o.TOUR; return window.PARTIDO.start(Object.assign({ HT, AT, TOUR, MX, HSQ, ASQ, CFG, diff }, extra)); }, startReto(seed, cb) { if (RETO) return; SEA = null; RETO = { seed, i: 0, cb, prevDiff: diff }; diff = 1; GKS.cur = 0; startMatch({ mode: 'portero' }); }, get reto() { return !!RETO; }, get gkBest() { return GKS.best; }, get actors() { return actors; }, get HT() { return HT; }, get AT() { return AT; }, get SEA() { return SEA; }, CINE, K, S, B, match, CFG, V: T.Vector3, get phase() { return phase; }, get TR() { return TR; }, startTrailer, endTrailer, U, get pt() { return pt; }, startMatch, requestDive, endMatch, startCeremony, skip, menu, finishShot, toMenu };
})();
