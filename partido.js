// Modo partido: 11 contra 11 en un campo completo. Controlas al jugador marcado de tu equipo.
// Pase, tiro con potencia, pase largo, entrada (meter el pie), sprint, cambio de jugador y saques
// (de centro, de banda, de puerta, córners, faltas y penaltis).
(() => {
'use strict';
const C = window.PARADA_CORE; if (!C) return;
const T = C.T, $ = id => document.getElementById(id), { clamp, lerp, rand, smooth } = C;
const HL = 52.5, HW = 34, GW = 3.66, GH = 2.44, BR = C.BR, G = 9.81;
const BOX_X = HL - 16.5, BOX_Z = 20.16;

// ---------------------------------------------------------------- escenario (se construye la primera vez)
let scene = null, cam = null, ballM = null, ballSh = null, ring = null, arrow = null, crowdMat = null, ledTex = [];
const shGeo = new T.CircleGeometry(0.5, 20);
let shMat = null;
const NETS = [];
function netHit(x, y, z, a) { const n = NETS.find(q => Math.sign(x) === q.s); if (n) { n.a = a; n.t = 0; n.z = z; n.y = y; } }
function netFrame(dt) {
  for (const n of NETS) {
    if (n.a <= 0.001 && !n.dirty) continue;
    n.t += dt; const k = n.a * Math.exp(-n.t * 1.6) * (0.75 + 0.25 * Math.cos(n.t * 9)), P = n.m.geometry.attributes.position, A = P.array;
    for (let i = 0; i < P.count; i++) { const lx = n.b[i * 3], ly = n.b[i * 3 + 1], dz = -lx - n.z, dy = ly + 0.8 - n.y; A[i * 3 + 2] = n.b[i * 3 + 2] + n.s * k * Math.exp(-(dz * dz) / 1.6 - (dy * dy) / 0.7); }
    P.needsUpdate = true; n.dirty = k > 0.002; if (!n.dirty) n.a = 0;
  }
}
function build() {
  scene = new T.Scene(); build.scene = scene; scene.userData.grade = 0.6;
  const LOW = matchMedia('(pointer: coarse)').matches;
  scene.background = new T.Color('#060b16'); scene.fog = new T.Fog('#0b1324', 150, 360);
  cam = new T.PerspectiveCamera(34, 1, 2, 700);
  { // cielo nocturno con el halo de los focos sobre el estadio y estrellas
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uTop: { value: new T.Color(0.008, 0.014, 0.035) }, uHor: { value: new T.Color(0.11, 0.14, 0.22) }, uGlow: { value: new T.Color(0.32, 0.3, 0.26) } },
      vertexShader: 'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 uTop,uHor,uGlow;varying vec3 vp;void main(){vec3 d=normalize(vp);float h=d.y;vec3 top=uTop,hor=uHor,glow=uGlow;vec3 c=mix(hor,top,smoothstep(0.,.55,h));c+=glow*exp(-max(h,0.)*9.)*.55;gl_FragColor=vec4(c,1.);}' });
    scene.add(new T.Mesh(new T.SphereGeometry(600, 32, 16), m)); build.sky = m;
    const n = 700, sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = rand(0.22, 1.45); sp.set([Math.cos(a) * Math.cos(e) * 560, Math.sin(e) * 560, Math.sin(a) * Math.cos(e) * 560], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(sp, 3));
    build.stars = new T.Points(g, new T.PointsMaterial({ color: 0xcfe0ff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })); scene.add(build.stars);
  }
  build.hemi = new T.HemisphereLight(0xcfe0ff, 0x223318, 0.62); scene.add(build.hemi);
  const sun = new T.DirectionalLight(0xfff6e6, 1.65); sun.position.set(-40, 70, 30);
  // sombras reales de los jugadores: la cámara de sombras sigue la jugada
  sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  const SR = LOW ? 24 : 30; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 30, far: 150 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target); build.sun = sun; build.sunQ = 2 * SR / sun.shadow.mapSize.x;
  const fill = new T.DirectionalLight(0xbfd2ff, 0.45); fill.position.set(50, 40, -40); scene.add(fill); build.fill = fill;
  { // lluvia (líneas) y nieve (copos): se colocan alrededor de la cámara
    const N = 1800, rg = new T.BufferGeometry(), rp = new Float32Array(N * 6); rg.setAttribute('position', new T.BufferAttribute(rp, 3));
    build.rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xa8c4e8, transparent: true, opacity: 0.42, depthWrite: false })); build.rain.frustumCulled = false; build.rain.visible = false; scene.add(build.rain);
    const sg = new T.BufferGeometry(), spp = new Float32Array(N * 3); sg.setAttribute('position', new T.BufferAttribute(spp, 3));
    build.snow = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.34, transparent: true, opacity: 0.95, depthWrite: false })); build.snow.frustumCulled = false; build.snow.visible = false; scene.add(build.snow);
    build.wxN = N; build.wxP = new Float32Array(N * 3); for (let i = 0; i < N; i++) build.wxP.set([rand(-40, 40), rand(0, 30), rand(-40, 40)], i * 3);
  }
  // césped con rayas y líneas reglamentarias (105 x 68)
  const PX = 120, PZ = 84;
  const extra = (g, w, h) => { // antes de las líneas: corte en damero suave, desgaste y grano
    const X = x => (x + PX / 2) / PX * w, Z = z => (z + PZ / 2) / PZ * h, sx = w / PX;
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,230,.035)' : 'rgba(0,12,0,.05)'; g.fillRect(X(-HL), Z(-HW + i * 8.5), 105 * sx, 8.5 * sx); }
    const worn = (x, z, rx, rz, a) => { g.save(); g.translate(X(x), Z(z)); g.scale(rx / rz, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rz * sx); gr.addColorStop(0, `rgba(118,98,58,${a})`); gr.addColorStop(0.6, `rgba(90,90,40,${a * 0.4})`); gr.addColorStop(1, 'rgba(90,90,40,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rz * sx, 0, 7); g.fill(); g.restore(); };
    for (const s of [-1, 1]) { worn(s * (HL - 2.2), 0, 1.6, 3.4, 0.5); worn(s * (HL - 11), 0, 1.3, 1.3, 0.28); worn(s * (HL - 6), 0, 6, 10, 0.12); }
    worn(0, 0, 3, 2, 0.22); worn(0, HW - 1, 30, 1.2, 0.18); worn(0, -HW + 1, 30, 1.2, 0.12);
    for (let i = 0; i < 70000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.028)' : 'rgba(0,0,0,.055)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  };
  const tex = C.canvasTex(2048, 1434, (g, w, h) => {
    const X = x => (x + PX / 2) / PX * w, Z = z => (z + PZ / 2) / PZ * h, sx = w / PX;
    g.fillStyle = '#1a5a2b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#1f6a33' : '#195a2b'; g.fillRect(X(-HL + i * 5.25), Z(-HW), 5.25 * sx, 68 * sx); }
    extra(g, w, h);
    g.strokeStyle = 'rgba(246,248,240,.95)'; g.lineWidth = 0.13 * sx;
    const L = pts => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); };
    const A = (cx, cz, r, a0, a1) => { g.beginPath(); g.arc(X(cx), Z(cz), r * sx, a0, a1); g.stroke(); };
    L([[-HL, -HW], [HL, -HW], [HL, HW], [-HL, HW], [-HL, -HW]]); L([[0, -HW], [0, HW]]); A(0, 0, 9.15, 0, 7);
    for (const s of [-1, 1]) {
      L([[s * HL, -BOX_Z], [s * BOX_X, -BOX_Z], [s * BOX_X, BOX_Z], [s * HL, BOX_Z]]);
      L([[s * HL, -9.16], [s * (HL - 5.5), -9.16], [s * (HL - 5.5), 9.16], [s * HL, 9.16]]);
      const a = Math.acos(5.5 / 9.15); A(s * (HL - 11), 0, 9.15, s > 0 ? Math.PI - a : -a, s > 0 ? Math.PI + a : a);
      g.fillStyle = 'rgba(246,248,240,.95)'; g.beginPath(); g.arc(X(s * (HL - 11)), Z(0), 0.2 * sx, 0, 7); g.fill();
      for (const t of [-1, 1]) A(s * HL, t * HW, 1, 0, 7);
    }
    g.beginPath(); g.arc(X(0), Z(0), 0.2 * sx, 0, 7); g.fill();
  });
  const detail = C.canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (LOW ? 14000 : 24000); i++) { const v = 90 + Math.random() * 90 | 0, a = Math.random() * 6.283, l = 2 + Math.random() * 7, x = Math.random() * w, y = Math.random() * h; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l * 0.3, y + Math.sin(a) * l); g.stroke(); }
  }, true);
  detail.encoding = T.LinearEncoding;
  const pm = C.std(0xffffff, { map: tex, roughness: 0.93 });
  build.pu = { uPat: { value: 0 }, uGr: { value: new T.Color(1, 1, 1) } };
  pm.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: detail }; Object.assign(sh.uniforms, build.pu);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform sampler2D uDetail;uniform float uPat;uniform vec3 uGr;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dt1=texture2D(uDetail,vWP.xz*.8).r,dt2=texture2D(uDetail,vWP.xz*.11+.37).r,dt3=texture2D(uDetail,vWP.xz*.017).r;diffuseColor.rgb*=.62+.5*dt1+.2*dt2+.3*(dt3-.5);if(abs(vWP.x)<52.5&&abs(vWP.z)<34.){float pt=0.;if(uPat>.5&&uPat<1.5)pt=sign(sin(vWP.x*.598)*sin(vWP.z*.462));else if(uPat>1.5&&uPat<2.5)pt=sign(sin((vWP.x+vWP.z)*.42));else if(uPat>2.5)pt=sign(sin(length(vWP.xz)*.36));diffuseColor.rgb*=1.+pt*.045;}diffuseColor.rgb*=uGr;');
  };
  const pitch = new T.Mesh(new T.PlaneGeometry(PX, PZ), pm);
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
  const ground = new T.Mesh(new T.PlaneGeometry(700, 700), C.lam(0x0b1610)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.3; scene.add(ground);
  // porterías
  const white = C.std(0xffffff, { roughness: 0.35 }), netTex = C.canvasTex(128, 128, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, w); g.moveTo(0, i * 16); g.lineTo(w, i * 16); g.stroke(); } }, true);
  const post = (a, b) => { const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, d.length(), 12), white); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); scene.add(m); };
  for (const s of [-1, 1]) {
    const x = s * HL, bx = s * (HL + 2);
    post(new T.Vector3(x, 0, -GW), new T.Vector3(x, GH, -GW)); post(new T.Vector3(x, 0, GW), new T.Vector3(x, GH, GW)); post(new T.Vector3(x, GH, -GW), new T.Vector3(x, GH, GW));
    const nm = (w, h, rep) => { const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(...rep); return new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: 0.9 }); };
    const back = new T.Mesh(new T.PlaneGeometry(2 * GW, 1.6, 24, 8), nm(2 * GW, 1.6, [7, 1.6])); back.position.set(bx, 0.8, 0); back.rotation.y = Math.PI / 2; scene.add(back);
    NETS.push({ s, m: back, b: back.geometry.attributes.position.array.slice(), a: 0, t: 0, z: 0, y: 0 });
    const top = new T.Mesh(new T.PlaneGeometry(2.1, 2 * GW), nm(2.1, 2 * GW, [2, 7])); top.position.set(s * (HL + 1), (GH + 1.6) / 2, 0); top.rotation.x = -Math.PI / 2; top.rotation.y = s * Math.atan2(GH - 1.6, 2); scene.add(top);
    for (const t of [-1, 1]) { const sd = new T.Mesh(new T.PlaneGeometry(2, GH), nm(2, GH, [2, 2.4])); sd.position.set(s * (HL + 1), GH / 2, t * GW); scene.add(sd); }
  }
  // gradas alrededor con público (una sola malla instanciada)
  const stripMat = new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.35, 2.1), toneMapped: false });
  const boxTex = C.canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0d121b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = i * 32 + 3, gr = g.createLinearGradient(0, 10, 0, 54); gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(1, '#8a6a48'); g.fillStyle = Math.random() < 0.2 ? '#2a3240' : gr; g.fillRect(x, 10, 26, 44); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 34, 26, 2); } g.fillStyle = '#3a4456'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4); }, true);
  const standMat = C.std(0x1a2334, { roughness: 0.85 }), standMat2 = C.std(0x222d42, { roughness: 0.85 }), wallMat = C.std(0x0f1522, { roughness: 0.9 }); build.stM = [standMat, standMat2, wallMat];
  const fans = [];
  const side = (cx, cz, len, ang, rows, keep) => {
    const ux = Math.cos(ang), uz = -Math.sin(ang), wx = Math.sin(ang), wz = Math.cos(ang); // u: a lo largo, w: hacia fuera
    for (let r = 0; r < rows; r++) {
      const top = 1.2 + (r + 1) * 0.55, d = r * 0.9 + 0.45;
      const b = new T.Mesh(new T.BoxGeometry(len, top, 0.9), r % 2 ? standMat : standMat2); b.position.set(cx + wx * d, top / 2, cz + wz * d); b.rotation.y = ang; scene.add(b); STP.push({ m: b, r, c: !!keep });
      const n = Math.floor(len / 0.62);
      for (let i = 0; i < n; i++) { if (Math.random() < 0.04) continue; const u = -len / 2 + (i + 0.5) * len / n; if (keep && !keep(cx + ux * u + wx * d, cz + uz * u + wz * d)) continue; fans.push({ x: cx + ux * u + wx * (d - 0.1), y: top, z: cz + uz * u + wz * (d - 0.1), ry: ang, u, side: ang, r, c: !!keep }); }
    }
    const bh = 26.5, back = new T.Mesh(new T.BoxGeometry(len + 4, bh, 1), wallMat); back.position.set(cx + wx * (rows * 0.9 + 0.5), bh / 2, cz + wz * (rows * 0.9 + 0.5)); back.rotation.y = ang; scene.add(back); STP.push({ m: back, wall: 1, rows, c: !!keep, cx, cz, wx, wz });
    if (keep) return;
    // palcos acristalados con luz cálida y una franja de luz bajo la cubierta
    const t = boxTex.clone(); t.needsUpdate = true; t.repeat.set(len / 8, 1);
    const vip = new T.Mesh(new T.PlaneGeometry(len, 3.2), new T.MeshBasicMaterial({ map: t, color: new T.Color(1.15, 1.1, 1), toneMapped: false })); vip.position.set(cx + wx * (rows * 0.9 - 0.05), 1.2 + rows * 0.55 + 2.6, cz + wz * (rows * 0.9 - 0.05)); vip.rotation.y = ang + Math.PI; scene.add(vip); STP.push({ m: vip, vip: 1 });
    const band = new T.Mesh(new T.PlaneGeometry(len, 0.25), stripMat); band.position.set(vip.position.x, 1.2 + rows * 0.55 + 6.2, vip.position.z); band.rotation.y = ang + Math.PI; scene.add(band); STP.push({ m: band, vip: 1 });
  };
  side(0, HW + 6, 118, 0, 26); side(0, -HW - 6, 118, Math.PI, 26); side(HL + 7, 0, 76, Math.PI / 2, 22); side(-HL - 7, 0, 76, -Math.PI / 2, 22);
  // esquinas: gradas en diagonal que cierran el estadio
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) side(sx * (HL + 9.5), sz * (HW + 8.5), 20, Math.atan2(sx, sz), 24, (x, z) => Math.abs(x) > HL + 6.6 && Math.abs(z) > HW + 5.6);
  // cubiertas: el borde de dentro queda por detrás de las cámaras para no tapar el juego
  const roofMat = C.std(0x121925, { roughness: 0.7, metalness: 0.3, side: T.DoubleSide }); build.roofM = roofMat;
  const roof = (cx, cz, len, dep, ang) => {
    const g = new T.Group(); g.position.set(cx, 0, cz); g.rotation.y = ang; scene.add(g); STP.push({ m: g, roof: 1 });
    const r = new T.Mesh(new T.BoxGeometry(len, 0.5, dep), roofMat); r.position.set(0, 26.2, dep / 2); r.rotation.x = -0.06; g.add(r);
    const fr = new T.Mesh(new T.BoxGeometry(len, 1.4, 0.5), roofMat); fr.position.set(0, 26.6, 0.2); g.add(fr);
    const st = new T.Mesh(new T.BoxGeometry(len - 2, 0.22, 0.45), stripMat); st.position.set(0, 25.75, 0.6); g.add(st);
    for (let i = 0; i <= Math.floor(len / 24); i++) { const x = -len / 2 + i * len / Math.floor(len / 24), tr = new T.Mesh(new T.BoxGeometry(0.35, 1.6, dep), roofMat); tr.position.set(x, 27.2, dep / 2); g.add(tr); }
  };
  roof(0, HW + 14, 118, 16, 0); roof(0, -HW - 14, 118, 16, Math.PI); roof(HL + 12, 0, 80, 14, Math.PI / 2); roof(-HL - 12, 0, 80, 14, -Math.PI / 2);
  // aficionados: cuerpo, cabeza con tono de piel y brazos que suben cuando hay ocasión
  const fg = (() => {
    const parts = [[new T.BoxGeometry(0.42, 0.48, 0.28).translate(0, 0.24, 0), 0, 0], [new T.OctahedronGeometry(0.12, 0).translate(0, 0.6, 0), 1, 0]];
    if (!LOW) for (const sx of [-1, 1]) parts.push([new T.BoxGeometry(0.09, 0.36, 0.1).translate(sx * 0.255, 0.3, 0), 0, 1]);
    const pos = [], nor = [], hd = [], ar = [], idx = []; let o = 0;
    for (const [g, h, a] of parts) {
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); hd.push(h); ar.push(a); }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + o); else for (let i = 0; i < P.count; i++) idx.push(i + o);
      o += P.count;
    }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    b.setAttribute('aHead', new T.Float32BufferAttribute(hd, 1)); b.setAttribute('aArm', new T.Float32BufferAttribute(ar, 1)); b.setIndex(idx); return b;
  })();
  crowdMat = C.lam(0xffffff); crowdMat.userData.u = { uTime: { value: 0 }, uExc: { value: 0 } };
  crowdMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, crowdMat.userData.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh,aHead,aArm;uniform float uTime,uExc;varying float vHead,vSk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead=aHead;vSk=fract(aPh*7.31);float up=step(.55,fract(aPh*3.7+floor(uTime*.5)*.13))*uExc;transformed.y+=aArm*up*(.34+.08*sin(uTime*9.+aPh*40.));transformed.y+=abs(sin(uTime*(3.+uExc*5.)+aPh*6.283))*(.04+uExc*.28);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHead,vSk;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 skn=mix(vec3(.93,.72,.56),vec3(.36,.23,.15),vSk*vSk);diffuseColor.rgb=mix(diffuseColor.rgb,skn*.85,step(.5,vHead));');
  };
  const crowd = new T.InstancedMesh(fg, crowdMat, fans.length), m4 = new T.Matrix4(), q = new T.Quaternion(), ph = new Float32Array(fans.length);
  fans.forEach((f, i) => { m4.compose(new T.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), f.ry), new T.Vector3(1, 1, 1)); crowd.setMatrixAt(i, m4); crowd.setColorAt(i, new T.Color(1, 1, 1)); ph[i] = Math.random(); });
  fg.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1));
  crowd.userData.fans = fans; scene.add(crowd); build.crowd = crowd;
  // vallas LED
  const led = (len, x, z, ry) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = T.RepeatWrapping; const m = new T.Mesh(new T.PlaneGeometry(len, 0.9), new T.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, 0.45, z); m.rotation.y = ry; scene.add(m); ledTex.push({ t, c, len, speed: rand(0.03, 0.06) }); };
  led(110, 0, -HW - 3.2, 0); led(110, 0, HW + 3.2, Math.PI); led(60, HL + 4.2, 0, -Math.PI / 2); led(60, -HL - 4.2, 0, Math.PI / 2);
  // torres de luz
  const lampTex = C.canvasTex(128, 80, (g, w, h) => { g.fillStyle = '#20242c'; g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const cx = 12 + c * 20.8, cy = 11 + r * 19.3, gr = g.createRadialGradient(cx, cy, 0, cx, cy, 9); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#fff6dc'); gr.addColorStop(1, 'rgba(60,60,60,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill(); } });
  const beamTex = C.canvasTex(4, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(0.8, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const beamMat = new T.MeshBasicMaterial({ map: beamTex, color: 0xfff4dc, transparent: true, opacity: 0.022, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (HL + 12), z = sz * (HW + 16);
    const tw = new T.Mesh(new T.CylinderGeometry(0.4, 0.6, 38, 8), C.lam(0x2a3140)); tw.position.set(x, 19, z); scene.add(tw); STP.push({ m: tw, tower: 1 });
    const sp = new T.Sprite(new T.SpriteMaterial({ map: C.glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.5 })); sp.scale.set(30, 30, 1); sp.position.set(x, 38, z); scene.add(sp);
    const fr = new T.Mesh(new T.BoxGeometry(6.4, 4, 0.5), C.std(0x1c222e, { roughness: 0.6, metalness: 0.4 })); fr.position.set(x, 38, z); fr.lookAt(0, 0, 0); fr.translateZ(-0.3); scene.add(fr);
    const pl = new T.Mesh(new T.PlaneGeometry(6, 3.6), new T.MeshBasicMaterial({ map: lampTex, color: new T.Color(3.2, 3.1, 2.7), toneMapped: false })); pl.position.set(x, 38, z); pl.lookAt(0, 0, 0); scene.add(pl);
    const L = new T.Vector3(x, 38, z), D = new T.Vector3(-x * 0.35, 0, -z * 0.35).sub(L).multiplyScalar(0.42), len = D.length();
    const cone = new T.Mesh(new T.CylinderGeometry(1.6, 8, len, 24, 1, true), beamMat); cone.position.copy(L).addScaledVector(D, 0.5); cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), D.normalize()); scene.add(cone);
  }
  // balón, sombras, indicador del jugador controlado
  const shTex = C.canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  shMat = new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });
  ballM = new T.Mesh(new T.SphereGeometry(BR * 1.25, 28, 18), C.ballMat); ballM.castShadow = true; scene.add(ballM);
  ballSh = new T.Mesh(shGeo, shMat); ballSh.rotation.x = -Math.PI / 2; ballSh.scale.setScalar(0.6); scene.add(ballSh);
  ring = new T.Mesh(new T.RingGeometry(0.62, 0.8, 32), new T.MeshBasicMaterial({ color: new T.Color(1.6, 2.2, 0.6), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring);
  arrow = new T.Mesh(new T.ConeGeometry(0.28, 0.5, 3), new T.MeshBasicMaterial({ color: new T.Color(1.6, 2.2, 0.6), toneMapped: false })); arrow.rotation.x = Math.PI; scene.add(arrow);
  // 22 jugadores (se visten en cada partido)
  for (let t = 0; t < 2; t++) for (let i = 0; i < 11; i++) {
    const P = C.makePlayer({ keeper: i === 0, skin: '#e0b08a', hair: '#2a1a10', shadow: true }, scene);
    const sh = new T.Mesh(shGeo, shMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.1, 0.75, 1); scene.add(sh);
    rigs.push({ P, sh });
  }
  const ref = C.makePlayer({ shirt: '#ffd23f', shorts: '#16181c', socks: '#16181c', skin: '#e8c09a', hair: '#3b2412', boots: '#0a0a0a', shadow: true }, scene);
  const rsh = new T.Mesh(shGeo, shMat); rsh.rotation.x = -Math.PI / 2; scene.add(rsh); REF.P = ref; REF.sh = rsh;
  const card = new T.Mesh(new T.BoxGeometry(0.075, 0.105, 0.006), new T.MeshBasicMaterial({ color: '#ffd400' })); card.position.set(0, -0.1, 0.05); card.visible = false; ref.R.hand.add(card); REF.card = card;
  for (const c of ['#ff3b3b', '#3bb0ff']) { const l = new T.Mesh(new T.PlaneGeometry(0.18, 2 * HW + 4), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false })); l.rotation.x = -Math.PI / 2; l.position.y = 0.05; l.visible = false; scene.add(l); OFFL.push(l); }
}
const STP = [];
const rigs = [], REF = { x: 0, z: 10, ph: 0 }, REC = [], OFFL = []; let recT = 0, RP = null, camSnap = false;
// cada club tiene su estadio: tamaño según su categoría, gradas con sus colores y su forma de cortar el césped
function hashS(s) { let h = 7; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
function stadiumFor(M) {
  const H = M.HT, h = hashS(H.id || H.name), lvl = M.stadLvl != null ? M.stadLvl : M.train ? 1 : H.div === 1 ? 2 : H.div === 2 ? 1 : 0;
  const rows = [10, 18, 99][lvl];
  for (const p of STP) {
    if (p.roof) p.m.visible = lvl >= 2 || (lvl === 1 && h % 2 === 0);
    else if (p.tower) p.m.visible = true;
    else if (p.vip) p.m.visible = lvl >= 1;
    else if (p.wall) { const rr = p.c ? (lvl >= 1 ? p.rows : 0) : Math.min(rows, p.rows), hh = lvl >= 2 ? 26.5 : 1.2 + rr * 0.55 + (lvl ? 5 : 2.5); p.m.visible = !p.c || lvl >= 1; p.m.scale.y = hh / 26.5; p.m.position.y = hh / 2; p.m.position.x = p.cx + p.wx * (rr * 0.9 + 0.5); p.m.position.z = p.cz + p.wz * (rr * 0.9 + 0.5); }
    else p.m.visible = p.c ? lvl >= 1 : p.r < rows;
  }
  const base = new T.Color(H.kit.p), dark = new T.Color('#1a2334');
  build.stM[0].color.copy(dark).lerp(base, 0.35 + (h % 3) * 0.08); build.stM[1].color.copy(dark).lerp(new T.Color(H.kit.s), 0.18).lerp(base, 0.12); build.stM[2].color.set('#0f1522').lerp(base, 0.1);
  build.roofM.color.set(['#121925', '#e8ecf2', '#2a2f38', '#7c1d22'][h % 4]);
  build.pu.uPat.value = h % 4; build.pu.uGr.value.setRGB(1 - (h % 5) * 0.015, 1, 1 - (h % 3) * 0.02);
  M.stad = { lvl, rows, name: M.stadName || H.stadium || (C.D.STADIUMS && C.D.STADIUMS[H.id]) || null };
  return rows;
}
function paintCrowd(M) {
  const rows = stadiumFor(M), lvl = M.stad.lvl;
  const cr = build.crowd, fans = cr.userData.fans, c = new T.Color(), H = [M.HT.kit.p, M.HT.kit.s], A = [M.AT.kit.p, M.AT.kit.s], skin = ['#e0b08a', '#c68e64', '#8d5a3b', '#f1c9a5'];
  fans.forEach((f, i) => {
    const away = f.side === Math.PI / 2 ? Math.random() < 0.7 : Math.random() < 0.12, r = Math.random(), k = away ? A : H;
    c.set(r < 0.55 ? k[0] : r < 0.8 ? k[1] : r < 0.9 ? skin[i % 4] : '#1b2230'); c.multiplyScalar(0.8 + Math.random() * 0.25); cr.setColorAt(i, c);
    const on = (f.c ? lvl >= 1 : f.r < rows) && !M.train && (lvl >= 1 || Math.random() < 0.8); _m4.compose(_v3.set(f.x, f.y, f.z), _q4.setFromAxisAngle(UP, f.ry), _s3.setScalar(on ? 1 : 0)); cr.setMatrixAt(i, _m4);
  });
  cr.instanceColor.needsUpdate = true; cr.instanceMatrix.needsUpdate = true;
}
const _m4 = new T.Matrix4(), _v3 = new T.Vector3(), _q4 = new T.Quaternion(), _s3 = new T.Vector3();
function drawLeds(M) {
  const tx = `${M.TOUR.name.toUpperCase()}  ·  ${M.HT.name.toUpperCase()} – ${M.AT.name.toUpperCase()}  ·  JUEGO NO OFICIAL  ·  ${M.MX.label.toUpperCase()}`;
  const th = M.TOUR.theme || ['#0b1b3d', '#c8f560'];
  ledTex.forEach((l, i) => {
    let g = l.c.getContext('2d'); g.font = '800 40px Barlow, Arial, sans-serif'; const tw = Math.ceil(g.measureText(tx + '   ·   ').width);
    l.c.width = tw; g = l.c.getContext('2d'); g.fillStyle = i % 2 ? th[0] : '#0b1b3d'; g.fillRect(0, 0, tw, 64);
    g.font = '800 40px Barlow, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = i % 2 ? '#fff' : th[1]; g.fillText(tx + '   ·   ', 0, 34);
    l.t.repeat.set(l.len / (tw / 64 * 0.9), 1); l.t.dispose(); l.t.needsUpdate = true;
  });
}

// ---------------------------------------------------------------- estado del partido
const M = { active: false };
const ball = { p: new T.Vector3(), v: new T.Vector3(), owner: null, last: null, lastTeam: 0, noTouch: null, noT: 0, shot: null, target: null, high: false };
let ents = [], ctrl = null, st = 'kickoff', stT = 0, clock = 0, half = 1, setp = null, score = [0, 0], scorers = [], shots = [0, 0], posT = [0, 0];
let switchT = 0, btn = { pass: false, shoot: false, lob: false, sprint: false, sw: false, press: false }, charge = 0, charging = false, chargeKind = null, aiT = 0, msgT = 0;
// jugadores humanos: el local siempre lleva al equipo 0; en el modo online el invitado lleva al equipo 1
let ut = 0, remoteW = null, H2 = null;
const isHuman = e => !!e && (e === ctrl || (H2 && e === H2.ctrl));
const isHumanTeam = t => t === 0 || (H2 && H2.team === t);
const DF = () => M.mgr && M.diff != null ? M.diff : C.diff;
function useHuman(h, fn) {
  const sv = { ctrl, btn, charge, charging, chargeKind, switchT };
  ctrl = h.ctrl; btn = h.btn; charge = h.charge; charging = h.charging; chargeKind = h.chargeKind; switchT = h.switchT; ut = h.team; remoteW = h.w;
  try { return fn(); } finally { Object.assign(h, { ctrl, btn, charge, charging, chargeKind, switchT }); ({ ctrl, btn, charge, charging, chargeKind, switchT } = sv); ut = 0; remoteW = null; }
}
const forTeam = (t, fn) => t === 0 ? fn() : H2 && H2.team === t ? useHuman(H2, fn) : undefined;
const DUR = () => (M.CFG.dur || 4) * 60; // duración real en segundos de los 90 minutos

function colorDist(a, b) { const p = new T.Color(a), q = new T.Color(b); return Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b); }
function awayKit(h, a) {
  const k = a.kit, cb = document.body.classList.contains('cb');
  if (cb && Math.abs(C.ART.lum(h.kit.p) - C.ART.lum(k.p)) < 0.35) { const alt = C.ART.lum(h.kit.p) > 0.5 ? '#16181c' : '#f4f4f4'; return { p: alt, s: k.p, pat: 'plain', shorts: alt, socks: alt, num: C.ART.ink(alt) }; } // modo daltónico: contraste por luz, no por color
  if (colorDist(h.kit.p, k.p) > 0.45 && colorDist(h.kit.p, k.s) > 0.2) return k;
  const alt = colorDist(h.kit.p, k.s) > 0.5 ? k.s : (C.ART.lum(h.kit.p) > 0.5 ? '#16181c' : '#f4f4f4');
  return { p: alt, s: k.p, pat: 'plain', shorts: alt, socks: alt, num: C.ART.ink(alt) };
}
function formation(str) {
  const lines = String(str || '4-3-3').split('-').map(Number), out = [{ x: -HL + 1.2, z: 0, role: 'GK' }];
  const n = lines.length, xs = n === 3 ? [-36, -22, -9] : [-37, -26, -16, -7];
  lines.forEach((k, li) => { for (let j = 0; j < k; j++) out.push({ x: xs[li] + (k === 1 ? 2 : 0), z: ((j + 0.5) / k - 0.5) * (li === 0 ? 50 : 46), role: li === 0 ? 'DEF' : li === n - 1 ? 'FWD' : 'MID' }); });
  return out;
}
const dirOf = t => t === 0 ? 1 : -1;
const goalX = t => dirOf(t) * HL; // portería que ataca el equipo t
const teamRating = tm => C.D.STRENGTH[tm.id] || { 1: 80, 2: 75, 3: 70 }[tm.div] || 74;
// manager: las posiciones que el usuario ha colocado en la pizarra, con anchura, línea defensiva y mentalidad
const ROLEOF = { LD: 'DEF', DFC: 'DEF', LI: 'DEF', MCD: 'MID', MC: 'MID', MCO: 'MID', ED: 'FWD', EI: 'FWD', DC: 'FWD' };
function mgrForm(sd) {
  const tac = sd.tac || {}, w = 1 + (tac.width || 0) * 0.12, ln = (tac.line || 0) * 2.5, mt = (tac.ment || 0) * 1.8, out = [{ x: -HL + 1.2, z: 0, role: 'GK' }];
  sd.xi.forEach((p, i) => { const sp = sd.spots[i] || [50, 50], role = ROLEOF[p.pos] || 'MID'; out.push({ x: clamp(-46 + sp[1] * 0.43 + mt + (role === 'DEF' ? ln : role === 'MID' ? ln * 0.5 : 0), -41, -4), z: clamp((sp[0] - 50) * 0.5 * w, -30, 30), role }); });
  return out;
}
const PRS = t => 1 + (M.mgr && M.mgr.sides[t].tac ? (M.mgr.sides[t].tac.press || 0) * 0.12 : 0);
const minute = () => Math.min(90, Math.floor(clock / DUR() * 90));
const statOf = e => e && e.pid ? (M.pst[e.pid] || (M.pst[e.pid] = { side: e.team, pos: e.pos, g: 0, f: 0, y: 0, r: 0, inj: 0, on: minute(), off: null })) : null;
function setupTeams() {
  const MG = M.mgr;
  M.rating = MG ? [MG.sides[0].rating, MG.sides[1].rating] : [teamRating(M.HT), teamRating(M.AT)]; M.str = M.rating.map(r => clamp((r - 66) / 22, 0, 1));
  const H = M.HT, A = M.AT, kits = [H.kit, awayKit(H, A)];
  const kk = [C.keeperKit(H, A), C.keeperKit(A, H)]; if (kk[1].p === kk[0].p) kk[1] = Object.assign({}, kk[1], { p: '#151515', s: '#151515', socks: '#151515', num: '#ffffff', shorts: '#16181c' });
  const fms = MG ? [mgrForm(MG.sides[0]), mgrForm(MG.sides[1])] : [formation(M.CFG.formation), formation(C.D.FORMATIONS[Math.floor(Math.random() * 3)])];
  ents = []; M.bench = [[], []]; M.subsLeft = [5, 5]; M.pst = {}; M.aiSubT = 0;
  [[H, M.HSQ], [A, M.ASQ]].forEach(([team, sq], t) => {
    const sd = MG && MG.sides[t], out = sd ? sd.xi : sq.slice(0, 10), kn = C.D.keeper(team) || 'Portero';
    M.bench[t] = (sd ? sd.bench : sq.slice(10)).map(p => Object.assign({}, p));
    for (let i = 0; i < 11; i++) {
      const r = rigs[t * 11 + i], f = fms[t][i], p = i === 0 ? (sd && sd.gk ? sd.gk : { name: kn, num: 1, skill: 78, pos: 'POR' }) : out[(i - 1) % out.length];
      const kit = i === 0 ? kk[t] : Object.assign({}, team.kit, kits[t]);
      C.dress(r.P, team, kit, p.num, p.name.split(' ').pop(), C.lookOf(team, p)); if (i === 0) r.P.M.gloves.color.set(kk[t].gloves);
      r.P.M.band.visible = false;
      r.P.tilt.rotation.set(0, 0, 0); r.P.root.visible = true; r.sh.visible = true;
      const sk = (p.skill || 75) * (sd ? 0.95 + (p.mor != null ? p.mor : 60) * 0.001 : 1), spd = 5.5 + (sk - 60) * 0.06;
      ents.push({ yel: 0, P: r.P, sh: r.sh, team: t, i, gk: i === 0, role: f.role, bx: f.x, bz: f.z * (t ? -1 : 1), x: 0, z: 0, vx: 0, vz: 0, face: 0, ph: Math.random() * 6, act: null, stun: 0, name: p.name, num: p.num, skill: sk, spd, spd0: spd, agg: rand(0.6, 1.4), tx: 0, tz: 0,
        pid: p.pid, pos: p.pos || (i === 0 ? 'POR' : f.role), sta: p.fit != null ? p.fit : 100, flim: p.flim || 4, fouls: 0, kit });
    }
  });
  for (const e of ents) statOf(e);
  M.proE = null; M.proSt = { g: 0, a: 0, pas: 0, sh: 0, tk: 0 };
  if (M.pro) { // modo carrera: tu futbolista ocupa el sitio de uno de tu posición
    const P = M.pro, role = { DEF: 'DEF', MED: 'MID', DEL: 'FWD' }[P.pos] || 'FWD', e = ents.filter(x => x.team === 0 && !x.gk).sort((a, b) => (b.role === role) - (a.role === role) || a.skill - b.skill)[0];
    if (e) { Object.assign(e, { name: P.name, num: P.num || 9, pid: 'pro', skill: P.skill, spd: 5.5 + (P.pac - 60) * 0.06, spd0: 5.5 + (P.pac - 60) * 0.06, pos: P.pos, sta: 100 }); C.dress(e.P, M.HT, e.kit, e.num, P.name.split(' ').pop(), Object.assign({}, C.lookOf(M.HT, { name: P.name }), P.look || {})); M.proE = e; statOf(e); }
  }
  for (let t = 0; t < 2; t++) { const capN = MG && MG.sides[t].cap, c = (capN && ents.find(e => e.team === t && e.name === capN)) || ents.filter(e => e.team === t && !e.gk).sort((a, b) => b.skill - a.skill)[0]; if (c) { c.P.M.band.visible = true; c.P.M.bandM.color.set(M[t ? 'AT' : 'HT'].kit.p.toLowerCase() === '#ffd21f' ? '#ffffff' : '#ffd21f'); } }
}
// cambios: el que entra ocupa el sitio (y el muñeco) del que sale
function doSub(t, e, p, why) {
  if (!e || !p || M.subsLeft[t] <= 0 || !ents.includes(e)) return false;
  const so = statOf(e); if (so && so.off == null) so.off = minute();
  const team = t ? M.AT : M.HT;
  Object.assign(e, { name: p.name, num: p.num, pid: p.pid, pos: p.pos || e.pos, skill: p.skill || 70, sta: p.fit != null ? Math.max(p.fit, 70) : 100, flim: p.flim || 4, fouls: 0, yel: 0, act: null, stun: 0 });
  e.spd = e.spd0 = 5.5 + (e.skill - 60) * 0.06;
  C.dress(e.P, team, e.kit, p.num, p.name.split(' ').pop(), C.lookOf(team, p));
  M.bench[t] = M.bench[t].filter(b => b !== p); M.subsLeft[t]--;
  const ns = statOf(e); if (ns) { ns.on = minute(); ns.off = null; }
  C.toast(`${why ? why + ' · ' : ''}Cambio en el ${team.short}: entra ${p.name}, sale ${so ? '' : ''}${why ? '' : ''}`.replace(/, sale $/, ''));
  return true;
}
function bestBenchFor(t, e) {
  const grp = q => ({ POR: 'G', LD: 'D', DFC: 'D', LI: 'D', DEF: 'D', MCD: 'M', MC: 'M', MCO: 'M', MED: 'M', MID: 'M', ED: 'F', EI: 'F', DC: 'F', DEL: 'F', FWD: 'F' }[q] || 'M');
  const b = M.bench[t].filter(p => (p.pos === 'POR') === !!e.gk); if (!b.length) return null;
  return b.sort((x, y) => ((grp(y.pos) === grp(e.pos)) * 20 + (y.skill || 0)) - ((grp(x.pos) === grp(e.pos)) * 20 + (x.skill || 0)))[0];
}
// lesión por pasarse del límite de faltas
function injureOut(e) {
  if (!ents.includes(e)) return; const so = statOf(e); if (so) so.inj = 2;
  C.show('LESIONADO', 'out', `${e.name} se retira: superó su límite de ${e.flim} faltas`, 2200);
  const p = bestBenchFor(e.team, e);
  if (!doSub(e.team, e, p, 'Lesión')) { const i = ents.indexOf(e); ents.splice(i, 1); REC.length = 0; e.goneZ = (e.z > 0 ? 1 : -1) * (HW + 5); gone.push(e); if (ball.owner === e) ball.owner = null; forTeam(e.team, () => { if (ctrl === e) { ctrl = null; setCtrl(nearestOf(ut, e.x, e.z, o => !o.gk)); } }); }
}
function aiSubs(dt) {
  M.aiSubT += dt; if (M.aiSubT < 4) return; M.aiSubT = 0;
  if (clock < DUR() * 0.55) return;
  for (const t of [0, 1]) {
    if (isHumanTeam(t) || M.subsLeft[t] <= 2) continue;
    const tired = ents.filter(e => e.team === t && !e.gk && e.sta < 58).sort((a, b) => a.sta - b.sta)[0];
    if (tired && ball.owner !== tired) doSub(t, tired, bestBenchFor(t, tired));
  }
}
// posición "de libro" de un jugador en coordenadas del campo (el equipo 0 ataca hacia +x)
function homeSpot(e, attacking) {
  const s = dirOf(e.team), bxN = ball.p.x * s;
  if (e.gk) return { x: s * (-HL + 1.2), z: clamp(ball.p.z * 0.12, -2.5, 2.5) };
  let x = e.bx * 0.62 + bxN * 0.5 + (attacking ? 9 : -2);
  if (e.role === 'DEF') x = Math.min(x, attacking ? 12 : bxN - 3); if (e.role === 'FWD' && attacking) x += 6;
  if (attacking && e.role !== 'DEF' && ball.owner !== e) x = Math.min(x, Math.max(offLine[e.team], bxN) - 0.8);
  x = clamp(x, -HL + 6, HL - 9);
  const z = clamp(e.bz * (attacking ? 1 : 0.72) * 1 + ball.p.z * (attacking ? 0.12 : 0.3), -HW + 2, HW - 2);
  return { x: s * x, z: e.team === 0 ? z : z };
}

// ---------------------------------------------------------------- entrenamientos y tutorial
const TR = { k: null, sp: null };
let trG = null;
function trClear() { if (!trG) { trG = new T.Group(); scene.add(trG); } while (trG.children.length) { const o = trG.children.pop(); o.geometry && o.geometry.dispose(); } trG.visible = true; }
function trRing(x, y, z, r, col, vert) { const m = new T.Mesh(new T.TorusGeometry(r, 0.07, 8, 36), new T.MeshBasicMaterial({ color: col, toneMapped: false })); m.position.set(x, y, z); if (vert) m.rotation.y = Math.PI / 2; else m.rotation.x = Math.PI / 2; trG.add(m); return m; }
const coneMat = () => C.std(0xff7a1a, { roughness: 0.6 });
function trCone(x, z) { const m = new T.Mesh(new T.ConeGeometry(0.24, 0.62, 14), coneMat()); m.position.set(x, 0.31, z); m.castShadow = true; trG.add(m); return m; }
const TRN = {
  dianas: { n: 'Tiro a dianas', goal: 'Dispara a las dianas de las esquinas: 3 puntos por diana, 1 por gol.', balls: 10 },
  faltas: { n: 'Faltas con barrera', goal: 'Marca de falta directa por encima de la barrera (Tiro o Colocado).', balls: 8 },
  conos: { n: 'Regate entre conos', goal: 'Pasa con el balón por todas las puertas lo más rápido posible. Tocar un cono suma 1 segundo.', balls: 1 },
  centros: { n: 'Centros y remates', goal: 'Llega a la línea de fondo y pulsa Largo para centrar: tu compañero remata.', balls: 8 },
  tuto: { n: 'Tutorial', goal: 'Aprende los controles paso a paso.', balls: 0 },
};
const TUTO = [
  { t: 'Muévete con el joystick (o con WASD / flechas) hasta el aro verde.', set() { trPlace(TR.me, -24, 0); trBall(-30, 0, null); TR.mk = trMark(-14, 6); }, ok: () => trNear(TR.me, TR.mk, 1.7) },
  { t: 'Mantén pulsado Sprint (Mayús) para correr más rápido y llega al nuevo aro.', btn: 'sprint', set() { TR.spr = false; TR.mk = trMark(6, -9); }, ok: () => trNear(TR.me, TR.mk, 1.7) && TR.spr },
  { t: 'Pase: pulsa Pase (J o espacio) para dársela a tu compañero.', btn: 'pass', set() { trPlace(TR.me, 0, 0); trPlace(TR.mate, 12, 5); trBall(0.6, 0, TR.me); }, ok: () => ball.owner === TR.mate },
  { t: 'Tu compañero te la devuelve. Conduce hacia la portería y mantén Tiro (K) para cargar la potencia. ¡Marca gol!', btn: 'shoot', set() { TR.goal = false; setTimeout(() => { if (ball.owner === TR.mate) passTo(TR.mate, TR.me, false, 0.2); }, 900); }, ok: () => TR.goal },
  { t: 'Regate: con el balón, pulsa Regate (O) para hacer un amago. Durante un momento es muy difícil quitarte el balón.', btn: 'skill', set() { trPlace(TR.me, 10, 0); trBall(10.6, 0, TR.me); }, ok: () => TR.me.feint > 0 },
  { t: 'Tiro colocado: pulsa Colocado (U) para tirar con rosca al palo largo.', btn: 'finesse', set() { TR.sp = null; trPlace(TR.me, HL - 20, -8); trBall(HL - 19.4, -8, TR.me); }, ok: () => TR.sp === 'rosca' },
  { t: 'Vaselina: el portero está adelantado. Acércate al área y pulsa Largo (L) para picársela por encima.', btn: 'lob', set() { TR.sp = null; trGk(true); TR.gk.x = HL - 7; TR.gk.z = 0; trPlace(TR.me, HL - 26, 0); trBall(HL - 25.4, 0, TR.me); }, ok: () => TR.sp === 'chip' },
  { t: 'Volea: tu compañero te va a centrar. Cuando el balón llegue a ti por el aire, pulsa Tiro.', btn: 'shoot', set() { TR.sp = null; trGk(false); trPlace(TR.me, HL - 11, 0); trPlace(TR.mate, HL - 18, HW - 5); trBall(HL - 17.4, HW - 5, TR.mate); setTimeout(() => { if (ball.owner === TR.mate) { aimBall(TR.mate, TR.me.x + 0.6, TR.me.z, true); ball.v.y *= 1.1; } }, 1300); }, ok: () => TR.sp === 'volea', again: 4 },
];
function trMark(x, z) { trClear(); return trRing(x, 0.05, z, 1.3, 0x7dff5a); }
const trNear = (e, m, r) => m && Math.hypot(e.x - m.position.x, e.z - m.position.z) < r;
function trPlace(e, x, z) { e.x = x; e.z = z; e.vx = e.vz = 0; e.act = null; e.stun = 0; e.feint = 0; e.face = Math.atan2(HL - x, -z * 0.3); }
function trBall(x, z, owner) { ball.p.set(x, BR, z); ball.v.set(0, 0, 0); ball.owner = owner || null; ball.shot = null; ball.target = null; ball.curve = 0; ball.dip = 0; ball.noTouch = null; }
function trGk(on) { const g = TR.gk; if (!g) return; g.P.root.visible = on; g.sh.visible = on; if (on && !ents.includes(g)) ents.push(g); if (!on) ents = ents.filter(e => e !== g); }
function trainSetup() {
  const K = M.train.kind; Object.assign(TR, { k: K, n: 0, score: 0, t: 0, step: 0, end: 0, done: false, sp: null, goal: false, spr: false, gates: null, pen: 0, run: false, okT: 0, best: trBest(K) });
  trClear();
  const me = M.proE || ents.find(e => e.team === 0 && e.role === 'FWD') || ents.find(e => e.team === 0 && !e.gk), mate = ents.find(e => e.team === 0 && !e.gk && e !== me && e.role !== 'DEF');
  const gk = ents.find(e => e.team === 1 && e.gk), walls = ents.filter(e => e.team === 1 && !e.gk).slice(0, 4);
  let keep = [me]; if (K === 'faltas') keep = [me, gk].concat(walls); if (K === 'centros') keep = [me, mate, gk]; if (K === 'tuto') keep = [me, mate];
  for (const e of ents) if (!keep.includes(e)) { e.P.root.visible = false; e.sh.visible = false; }
  ents = keep; Object.assign(TR, { me, mate, gk, walls }); ctrl = me; M.proE = M.proE || null;
  REF.P.root.visible = REF.sh.visible = false; st = 'live'; stT = 0; clock = 0; C.hidePresent(); if (C.music) C.music.want(null);
  $('psb').hidden = true; $('ptrain').hidden = false;
  if (K === 'dianas') TR.tg = [[2.75, 1.95], [-2.75, 1.95], [2.75, 0.5], [-2.75, 0.5]].map(([z, y]) => ({ z, y, m: null }));
  if (K === 'conos') { TR.gates = []; for (let i = 0; i < 7; i++) { const gx = -14 + i * 7, gz = i % 2 ? 5 : -5; TR.gates.push({ x: gx, z: gz, ok: false, miss: false, c: [trCone(gx, gz - 1.4), trCone(gx, gz + 1.4)], r: trRing(gx, 0.04, gz, 1.1, 0xffd84a) }); } TR.cones = TR.gates.flatMap(g => g.c.map(c => ({ m: c, hit: false }))); }
  trReset(); trUI();
}
function trReset() {
  const K = TR.k; TR.end = 0; TR.shotT = 0; TR.goal = false; TR.mateShot = false;
  if (K === 'dianas') { trClear(); TR.tg.forEach(t => { t.m = trRing(HL + 0.05, t.y, t.z, 0.48, 0xff3d7f, true); }); const bx = HL - rand(17, 26), bz = rand(-13, 13); trPlace(TR.me, bx - 0.7, bz); trBall(bx, bz, TR.me); }
  else if (K === 'faltas') { const x = HL - rand(19, 27), z = (Math.random() < 0.5 ? -1 : 1) * rand(2, 13); trPlace(TR.me, x - 0.7, z); trPlace(TR.gk, HL - 1, 0); setPiece('free', 0, x, z, `Falta ${TR.n + 1} de ${TRN.faltas.balls}`); for (const w of TR.walls) if (w.wallT > 0) w.wallT = 99; }
  else if (K === 'conos') { trPlace(TR.me, -24, 0); trBall(-23.4, 0, TR.me); }
  else if (K === 'centros') { const zs = Math.random() < 0.5 ? -1 : 1; trPlace(TR.me, HL - 26, zs * (HW - 6)); trBall(HL - 25.4, zs * (HW - 6), TR.me); trPlace(TR.mate, HL - 17, -zs * 3); trPlace(TR.gk, HL - 1, 0); }
  else if (K === 'tuto') { const s = TUTO[TR.step]; if (s) s.set(); }
}
function trBest(k) { try { return (JSON.parse(localStorage.getItem('parada-train') || '{}'))[k]; } catch (e) { return null; } }
function trSaveBest(k, v, lower) { let o = {}; try { o = JSON.parse(localStorage.getItem('parada-train') || '{}'); } catch (e) { } const b = o[k]; const rec = b == null || (lower ? v < b : v > b); if (rec) { o[k] = v; try { localStorage.setItem('parada-train', JSON.stringify(o)); } catch (e) { } } return rec; }
function trUI() {
  const el = $('ptrain'); if (!el) return; const K = TR.k, D = TRN[K];
  if (TR.done) { el.innerHTML = `<b>${D.n}</b><p>${TR.res}</p><div class="row"><button type="button" data-tr="again">Repetir</button><button type="button" data-tr="exit">Salir</button></div>`; return; }
  if (K === 'tuto') { const s = TUTO[TR.step]; el.innerHTML = `<b>Tutorial · paso ${TR.step + 1} de ${TUTO.length}</b><p>${s.t}</p><div class="row">${s.btn && !['pass', 'shoot', 'sprint'].includes(s.btn) ? `<button type="button" class="act" data-tra="${s.btn}">${({ skill: 'Regate', finesse: 'Colocado', lob: 'Largo' })[s.btn]}</button>` : ''}<button type="button" data-tr="redo">Repetir</button><button type="button" data-tr="skip">Saltar paso</button><button type="button" data-tr="exit">Salir</button></div>`; return; }
  const prog = K === 'conos' ? `⏱ ${TR.t.toFixed(1)} s${TR.pen ? ` (+${TR.pen} s)` : ''}` : `Balón ${Math.min(TR.n + 1, D.balls)} de ${D.balls} · Puntos: <b>${TR.score}</b>`;
  el.innerHTML = `<b>${D.n}</b><p>${D.goal}</p><p class="tp">${prog}${TR.best != null ? ` · Récord: ${K === 'conos' ? TR.best.toFixed(1) + ' s' : TR.best}` : ''}</p><div class="row">${K === 'centros' || K === 'dianas' || K === 'faltas' ? '<button type="button" class="act" data-tra="finesse">Colocado</button>' : ''}${K === 'centros' ? '<button type="button" class="act" data-tra="lob">Centro</button>' : ''}${K === 'conos' ? '<button type="button" class="act" data-tra="skill">Regate</button>' : ''}<button type="button" data-tr="exit">Salir</button></div>`;
}
function trClick(ev) {
  const a = ev.target.closest('[data-tra]'), b = ev.target.closest('[data-tr]'); if (!a && !b) return; ev.stopPropagation(); ev.preventDefault();
  if (a) { press(a.dataset.tra, true); setTimeout(() => press(a.dataset.tra, false), 60); return; }
  const k = b.dataset.tr;
  if (k === 'exit') { const r = TR.done ? TR.resO : null, cb = M.train.onDone; stop(); if (cb) cb(r); else C.toMenu(); }
  else if (k === 'again') { const m = M.train; start(Object.assign({}, M._m, { train: m })); }
  else if (k === 'redo') trReset();
  else if (k === 'skip') trNext();
}
function trNext() { TR.step++; if (TR.step >= TUTO.length) { TR.done = true; TR.res = '🎉 ¡Tutorial completado! Ya conoces todos los controles: pase, tiro, sprint, regate, rosca, vaselina y volea.'; TR.resO = { kind: 'tuto', done: true }; if (window.CUENTA && CUENTA.hit) CUENTA.hit('tuto'); trUI(); return; } trClear(); trReset(); trUI(); }
function trShotEnd(goal, txt) { if (TR.end) return; TR.end = 0.0001; TR.endTxt = txt; if (goal) C.sfx.netSwish(); }
function trOut() { // el balón cruza una línea durante el entrenamiento
  if (TR.end || TR.done) { ball.v.multiplyScalar(0.5); return; }
  const inGoal = Math.abs(ball.p.x) > HL + BR && Math.sign(ball.p.x) > 0 && Math.abs(ball.p.z) < GW && ball.p.y < GH;
  if (inGoal) {
    TR.goal = true; netHit(ball.p.x, clamp(ball.p.y, 0.2, 1.5), clamp(ball.p.z, -GW + 0.5, GW - 0.5), 0.7);
    if (TR.k === 'dianas') { const h = TR.tg.find(t => Math.hypot(t.z - ball.p.z, t.y - ball.p.y) < 0.62); TR.score += h ? 3 : 1; if (h) { h.m.material.color.set(0x7dff5a); C.show('¡DIANA!', 'win', '+3 puntos', 1100); } else C.show('GOL', 'goal', '+1 punto', 900); }
    else if (TR.k === 'faltas' || TR.k === 'centros') { TR.score++; C.show('¡GOL!', 'win', TR.k === 'centros' && TR.mateShot ? '¡Buen centro!' : '', 1100); }
    else if (TR.k === 'tuto') C.show('¡GOL!', 'win', '', 900);
    trShotEnd(true);
  } else trShotEnd(false);
  ball.v.multiplyScalar(0.2); ball.owner = null;
}
function trainFrame(dt) {
  stT += dt; crowdMat.userData.u.uTime.value += dt;
  const K = TR.k;
  if (!TR.done) {
    if (btn.sprint) TR.spr = true;
    if (K === 'conos' && TR.run) TR.t += dt; else if (K !== 'conos') TR.t += dt;
    if (ball.shot || (st === 'live' && !ball.owner && ball.v.length() > 6)) TR.shotT += dt;
    // compañeros y portero
    if (TR.gk && ents.includes(TR.gk) && K !== 'tuto') gkUpdate(TR.gk, dt);
    if (TR.walls) for (const w of TR.walls) if (w.wallT > 0) { w.vx = w.vz = 0; if (st === 'live') { w.wallT -= dt; w.jumpT = (w.jumpT || 0) + dt; } }
    if (K === 'centros' && TR.mate) { const m = TR.mate;
      if (ball.owner === m && !TR.mateShot) { TR.mateShot = true; shoot(m, 0.8, (Math.random() < 0.5 ? -1 : 1) * rand(1, 2.8)); }
      else if (!ball.owner && ball.p.y > 0.4 && Math.abs(ball.p.x) > HL - 20 && !TR.mateShot) { const f = predict(0.35); moveTo(m, clamp(f.x, HL - 16, HL - 3), clamp(f.z, -9, 9), 7.5, dt); if (Math.hypot(m.x - ball.p.x, m.z - ball.p.z) < 1.5 && ball.p.y < 2.4) { TR.mateShot = true; ball.owner = null; shoot(m, 0.82, (Math.random() < 0.5 ? -1 : 1) * rand(1, 2.8)); m.act = { type: 'kick', t: 0, dur: 0.5, foot: 1, k: 1.4 }; } }
      else if (!TR.mateShot) moveTo(m, HL - 13, -Math.sign(TR.me.z || 1) * 2, 4, dt); else { m.vx *= 0.9; m.vz *= 0.9; } }
    if (K === 'tuto' && TR.mate && TR.step !== 7 && ball.owner !== TR.mate) { TR.mate.vx *= 0.9; TR.mate.vz *= 0.9; }
    if (K === 'tuto' && TR.mate && TR.step === 7 && ball.owner !== TR.mate) { TR.mate.vx *= 0.9; TR.mate.vz *= 0.9; }
  }
  userUpdate(dt);
  for (const e of ents) {
    if (e.stun > 0) e.stun -= dt; if (e.recv > 0) e.recv -= dt; if (e.feint > 0) e.feint -= dt;
    if (e.act) { e.act.t += dt; if (e.act.t > e.act.dur) e.act = null; }
    if (e.act && e.act.type === 'dive') { e.vx = e.vz = 0; }
    e.x += e.vx * dt; e.z += e.vz * dt; e.x = clamp(e.x, -HL - 3, HL + 3); e.z = clamp(e.z, -HW - 2.5, HW + 2.5);
  }
  for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) { const a = ents[i], b = ents[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.7 && d > 1e-4) { const k = (0.7 - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
  if (st === 'set' && setp) { setp.t += dt; if (setp.t > 20) takeSet(); }
  for (let i = 0; i < 3; i++) { stepBall(dt / 3); if (st === 'live' && !TR.end) pickups(); }
  if (!TR.done) trLogic(dt);
  for (const e of ents) animate(e, dt);
  ballM.position.copy(ball.p); const bsp = ball.v.length();
  if (bsp > 0.05) { _ax.crossVectors(UP, ball.v).normalize(); _q.setFromAxisAngle(_ax, bsp / BR * dt * 0.5); ballM.quaternion.premultiply(_q); }
  ballSh.position.set(ball.p.x, 0.012, ball.p.z); ballSh.scale.setScalar(0.45 + Math.min(1, ball.p.y * 0.1));
  if (ctrl) { ring.visible = true; arrow.visible = false; ring.position.set(ctrl.x, 0.03, ctrl.z); }
  if (trG) trG.children.forEach(m => { if (m.geometry && m.geometry.type === 'TorusGeometry' && m.rotation.x) m.rotation.z += dt; });
  camera(dt); hud(); render();
  if ((TR.uiT = (TR.uiT || 0) + dt) > 0.2) { TR.uiT = 0; if (!TR.done && TR.k !== 'tuto') trUI(); }
}
function trLogic(dt) {
  const K = TR.k;
  if (K === 'tuto') {
    const s = TUTO[TR.step]; if (!s) return;
    if (TR.okT) { TR.okT += dt; if (TR.okT > 1.3) { TR.okT = 0; trNext(); } return; }
    if (s.ok()) { TR.okT = 0.0001; C.sfx.post && C.show('¡BIEN!', 'win', 'Paso superado', 1000); return; }
    if (TR.end) { TR.end += dt; if (TR.end > 1.4) { TR.end = 0; trReset(); } }
    else if (Math.abs(ball.p.x) > HL + 1 || Math.abs(ball.p.z) > HW + 1) { TR.end = 0.0001; }
    if (s.again && TR.shotT > s.again && !s.ok()) { TR.shotT = 0; trReset(); }
    return;
  }
  if (K === 'conos') {
    const g = TR.gates, me = TR.me; if (!TR.run && Math.hypot(me.vx, me.vz) > 0.5) TR.run = true;
    for (const c of TR.cones) if (!c.hit && Math.hypot(ball.p.x - c.m.position.x, ball.p.z - c.m.position.z) < 0.42) { c.hit = true; TR.pen += 1; c.m.rotation.z = 1.4; c.m.position.y = 0.15; C.toast('¡Cono! +1 s'); }
    const nx = g.find(q => !q.ok && !q.miss);
    if (nx && ball.p.x > nx.x) { if (Math.abs(ball.p.z - nx.z) < 1.35 && ball.owner === me) { nx.ok = true; nx.r.material.color.set(0x7dff5a); C.sfx.kick(); } else { nx.miss = true; TR.pen += 3; nx.r.material.color.set(0xff3d3d); C.toast('Puerta fallada: +3 s'); } }
    if (!nx) { const tt = Math.round((TR.t + TR.pen) * 10) / 10, rec = trSaveBest('conos', tt, true); trDone(`Tiempo: <b>${tt.toFixed(1)} s</b> (${TR.pen} s de penalización)${rec ? '<br>🏆 ¡Nuevo récord!' : ''}`, { kind: 'conos', time: tt, rec }); }
    if (!ball.owner && Math.hypot(ball.p.x - me.x, ball.p.z - me.z) > 14) { trBall(me.x + 0.6, me.z, me); }
    return;
  }
  // tiros: termina el intento al marcar, al salir el balón, si lo para el portero o si se queda parado
  const gkHas = TR.gk && ball.owner === TR.gk;
  if (!TR.end) {
    if (gkHas) { trShotEnd(false); C.show('¡PARADA!', 'save', TR.gk.name, 900); }
    else if (TR.shotT > 0.4 && !ball.owner && ball.v.length() < 0.6) trShotEnd(false);
    else if (TR.shotT > 6) trShotEnd(false);
    else if (K === 'centros' && ball.owner === TR.me && TR.shotT > 1.5) trShotEnd(false);
  } else {
    TR.end += dt;
    if (TR.end > 1.5) { TR.n++; if (TR.n >= TRN[K].balls) { const rec = trSaveBest(K, TR.score); trDone(`Puntuación: <b>${TR.score}</b>${K === 'dianas' ? ` de ${TRN.dianas.balls * 3}` : ` goles de ${TRN[K].balls}`}${rec ? '<br>🏆 ¡Nuevo récord!' : ''}`, { kind: K, score: TR.score, rec }); } else trReset(); }
  }
}
function trDone(txt, o) { TR.done = true; TR.res = txt; TR.resO = o; ball.owner = null; if (window.CUENTA && CUENTA.hit) CUENTA.hit('entreno'); trUI(); }

// ---------------------------------------------------------------- arranque
function start(m) {
  if (!scene) build();
  if (!m.wx) m.wx = pickWx();
  M.mgr = null; M.diff = null; M.cb = null; M.train = null; M.pro = null; M.stadLvl = null; M.stadName = null; M._m = m; Object.assign(M, m, { active: true }); REF.P.root.visible = REF.sh.visible = !m.train; if (trG) trG.visible = !!m.train; $('ptrain').hidden = true; TR.k = null; setWx(M.wx); M.saveRPt = -99; comT = 0; comLast = 0;
  C.setPhase('partido'); C.audioInit();
  setupTeams(); drawLeds(M); paintCrowd(M);
  score = [0, 0]; scorers = []; M.reds = [0, 0]; M.diveT = 0; M.goalVar = null; pend = null; V = null; gone = []; ball.off = ball.offDoubt = null; shots = [0, 0]; posT = [0, 0]; clock = 0; half = 1;
  lineup();
  $('panel').hidden = true; document.body.classList.remove('menu'); document.body.classList.add('partido'); { const md = document.getElementById('mgrDlg'); if (md) md.hidden = true; }
  $('psb').hidden = false; $('pbtns').hidden = false; $('pPause').hidden = false; xKey = '-'; { const b = $('pCam'); if (b) { b.hidden = false; b.textContent = CAMS[CAMM.m].split(' ')[0]; } const c = $('pChat'); if (c) c.hidden = !NET.role && m.net !== 'guest'; } paused = false; $('ppause').hidden = true; hud();
  $('psbCh').style.backgroundImage = `url(${C.ART.crestURL(M.HT, 48)})`; $('psbCa').style.backgroundImage = `url(${C.ART.crestURL(M.AT, 48)})`;
  C.wipe(); C.present({ top: `${M.TOUR.name} · ${M.MX.label}`, a: M.HT, b: M.AT, sub: `${(WX[M.wx] || WX.noche).l} · ${M.CFG.dur || 4} minutos por partido`, ms: 4200 });
  if (C.music) C.music.want('intro');
  REC.length = 0; recT = 0;
  if (m.train) trainSetup();
  if (NET.role === 'host') { H2 = { team: 1, ctrl: null, btn: { pass: false, shoot: false, lob: false, sprint: false, sw: false }, charge: 0, charging: false, chargeKind: null, switchT: 0, w: [0, 0, 0] }; NET.send({ t: 'start', m: JSON.parse(JSON.stringify(m, (k, v) => k === 'net' ? undefined : v)) }); NET.hook(); }
}
// ---------------------------------------------------------------- comentarista (texto y, si se activa, voz)
const COM = {
  start: ['¡Arranca el partido! {h} contra {a}.', '¡Rueda el balón! {h} y {a} ya están en juego.', 'Pitido inicial. Que empiece el espectáculo.'],
  goal: ['¡GOOOL de {n}! ¡Qué manera de definir!', '¡GOL! {n} la manda al fondo de la red.', '¡Golazo de {n}! El estadio se viene abajo.', '¡Gol! {n} no perdona.'],
  save: ['¡Paradón de {n}!', '¡Qué manos de {n}! Lo saca todo.', '¡{n} vuela y la saca!', '¡Increíble estirada de {n}!'],
  post: ['¡Al palo!', '¡Uyyy, la madera lo evita!', '¡El poste salva al portero!'],
  shot: ['Dispara {n}…', '¡Lo intenta {n}!', '{n} prueba desde lejos…'],
  foul: ['Falta de {n}.', 'El árbitro pita falta de {n}.', 'Entrada dura de {n}, falta.'],
  pen: ['¡Penalti! Ocasión de oro.', '¡El árbitro señala el punto de penalti!'],
  off: ['Fuera de juego de {n}.', 'Bandera arriba: {n} estaba adelantado.'],
  red: ['¡Expulsado {n}! Su equipo se queda con uno menos.'],
  yel: ['Amarilla para {n}.', 'Tarjeta amarilla a {n}.'],
  half: ['Descanso. {h} {x} – {y} {a}.', 'Se llega al descanso con {x} – {y}.'],
  end: ['¡Final del partido! {h} {x} – {y} {a}.', 'Pita el final. Resultado: {x} – {y}.'],
  drib: ['¡Qué regate de {n}!', '¡{n} se va de su marcador!'],
  chip: ['¡Vaselina de {n}! ¡Por encima del portero!'],
  bici: ['¡CHILENA de {n}! ¡Espectacular!'],
  volley: ['¡Volea de {n}!'],
  curve: ['¡Disparo con rosca de {n}!'],
  idle: ['{t} mueve el balón con paciencia.', 'Partido muy disputado en el centro del campo.', '{t} busca huecos en la defensa rival.', 'La afición aprieta desde la grada.'],
};
let comT = 0, comLast = 0, comPri = 0;
function say(k, d, pri) {
  pri = pri || 1; const now = performance.now();
  if (now - comLast < 1500 && pri < comPri) return;
  const L = COM[k]; if (!L) return; d = d || {};
  const txt = L[Math.floor(Math.random() * L.length)].replace(/\{(\w)\}/g, (m0, c) => d[c] != null ? d[c] : c === 'h' ? M.HT.short : c === 'a' ? M.AT.short : c === 'x' ? score[0] : c === 'y' ? score[1] : '');
  comLast = now; comPri = pri;
  const el = $('pcom'); if (el) { el.textContent = '🎙️ ' + txt; el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(say.h); say.h = setTimeout(() => { el.hidden = true; }, 3600); }
  try { if (localStorage.getItem('parada-voz') === '1' && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(txt.replace(/[¡!¿]/g, '')); u.lang = 'es-ES'; u.rate = 1.12; u.pitch = 1; if (pri >= 2) speechSynthesis.cancel(); if (!speechSynthesis.speaking || pri >= 2) speechSynthesis.speak(u); } } catch (e) { }
}
// ---------------------------------------------------------------- clima y horario
const WX = {
  noche: { l: '🌙 Noche', top: [0.008, 0.014, 0.035], hor: [0.11, 0.14, 0.22], glow: [0.32, 0.3, 0.26], bg: '#060b16', fog: ['#0b1324', 150, 360], hemi: 0.62, sun: [0xfff6e6, 1.65], stars: true, f: 1 },
  dia: { l: '☀️ De día', top: [0.18, 0.4, 0.78], hor: [0.62, 0.76, 0.93], glow: [0.35, 0.32, 0.25], bg: '#86aee0', fog: ['#b4c9e0', 190, 440], hemi: 1.0, sun: [0xffffff, 2.05], f: 1 },
  tarde: { l: '🌇 Atardecer', top: [0.1, 0.13, 0.33], hor: [0.95, 0.5, 0.28], glow: [0.95, 0.45, 0.2], bg: '#3a2a3a', fog: ['#6b4f5c', 160, 400], hemi: 0.72, sun: [0xffbd7a, 1.7], f: 1 },
  lluvia: { l: '🌧️ Lluvia', top: [0.04, 0.05, 0.07], hor: [0.19, 0.21, 0.25], glow: [0.12, 0.12, 0.12], bg: '#141a22', fog: ['#2a3038', 90, 270], hemi: 0.58, sun: [0xdfe8ff, 1.1], rain: true, f: 0.62 },
  nieve: { l: '❄️ Nieve', top: [0.27, 0.3, 0.35], hor: [0.62, 0.65, 0.7], glow: [0.3, 0.3, 0.3], bg: '#9aa4ae', fog: ['#a4adb6', 80, 250], hemi: 0.92, sun: [0xffffff, 1.15], snow: true, f: 1.7 },
};
let WXF = 1;
function pickWx() { const r = Math.random(); return r < 0.38 ? 'noche' : r < 0.68 ? 'dia' : r < 0.82 ? 'tarde' : r < 0.94 ? 'lluvia' : 'nieve'; }
function setWx(k) {
  const w = WX[k] || WX.noche, b = build; if (!b.sky) return;
  const u = b.sky.uniforms; u.uTop.value.setRGB(...w.top); u.uHor.value.setRGB(...w.hor); u.uGlow.value.setRGB(...w.glow);
  scene.background.set(w.bg); scene.fog.color.set(w.fog[0]); scene.fog.near = w.fog[1]; scene.fog.far = w.fog[2];
  b.hemi.intensity = w.hemi; b.sun.color.set(w.sun[0]); b.sun.intensity = w.sun[1]; b.stars.visible = !!w.stars;
  b.rain.visible = !!w.rain; b.snow.visible = !!w.snow; WXF = w.f;
}
function wxFrame(dt) {
  const b = build; if (!b.rain || (!b.rain.visible && !b.snow.visible) || !dt) return;
  const P = b.wxP, N = b.wxN, rain = b.rain.visible, vy = rain ? 22 : 1.6, cx = camP.x, cz = camP.z, t = performance.now() / 1000;
  const A = (rain ? b.rain : b.snow).geometry.attributes.position, a = A.array;
  for (let i = 0; i < N; i++) {
    let x = P[i * 3], y = P[i * 3 + 1] - vy * dt, z = P[i * 3 + 2];
    if (y < 0) { y += 30; x = rand(-40, 40); z = rand(-40, 40); }
    P[i * 3 + 1] = y;
    const wx = cx + x + (rain ? 0 : Math.sin(t + i) * 0.6), wz = cz * 0.5 + z;
    if (rain) a.set([wx, y, wz, wx + 0.05, y + 0.55, wz], i * 6); else a.set([wx, y, wz], i * 3);
  }
  A.needsUpdate = true;
}
// los dos equipos formados en el centro del campo mirando a la tribuna, con el árbitro en medio
function lineup() {
  st = 'intro'; stT = 0; ctrl = null; ball.owner = null; ball.v.set(0, 0, 0); ball.p.set(0, BR, 3.6);
  ents.forEach(e => { const k = e.gk ? 10 : e.i - 1; e.x = (e.team ? 1 : -1) * (1.6 + k * 1.05); e.z = 3; e.vx = e.vz = 0; e.face = 0; e.act = null; e.stun = 0; });
  REF.x = 0; REF.z = 3;
}
function endIntro() {
  if (st !== 'intro' || NET.role === 'guest') return;
  C.hidePresent(); const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380);
  kickoff(0, true); C.sfx.whistle(); if (C.music) { C.music.want(null); C.music.sting('kick'); }
  camSnap = true;
  setTimeout(() => C.ticker(matchMedia('(pointer: coarse)').matches ? 'Joystick para moverte · <b>Pase</b> · <b>Tiro</b> (mantén para más potencia) · <b>Sprint</b>. En defensa: <b>Entrada</b> y <b>Cambiar</b>.' : '<b>WASD/flechas</b> moverse · <b>J</b> pase / cambiar · <b>K</b> tiro (mantén) / entrada · <b>L</b> pase largo o centro · <b>Shift</b> sprint · <b>Q</b> cambiar', 7000), 900);
  C.sfx.chant();
  setTimeout(() => C.toast(`Nivel: ${M.HT.short} ${M.rating[0]} · ${M.AT.short} ${M.rating[1]}`), 400);
  setTimeout(() => say('start', null, 2), 1200);
}
// saque de centro: todos a su campo
function kickoff(team, first) {
  for (const e of ents) { const s = dirOf(e.team); e.x = s * Math.min(-1.5, e.bx * 0.9); e.z = e.bz * 0.85; if (e.gk) { e.x = s * (-HL + 1.2); e.z = 0; } e.vx = e.vz = 0; e.act = null; e.stun = 0; e.face = s > 0 ? Math.PI / 2 : -Math.PI / 2; }
  ball.p.set(0, BR, 0); ball.v.set(0, 0, 0); ball.owner = null; ball.shot = null; ball.target = null; ball.off = ball.offDoubt = null;
  const tk = nearestOf(team, 0, 0, e => !e.gk); tk.x = -dirOf(team) * 0.6; tk.z = 0;
  setp = { type: 'kickoff', team, taker: tk, x: 0, z: 0, t: 0 }; st = 'set'; stT = 0;
  if (!first) C.sfx.whistle();
  forTeam(team, () => setCtrl(tk));
}
function nearestOf(team, x, z, f) { let b = null, bd = 1e9; for (const e of ents) if (e.team === team && (!f || f(e))) { const d = (e.x - x) ** 2 + (e.z - z) ** 2; if (d < bd) { bd = d; b = e; } } return b; }
function setCtrl(e) { if (M.train && TR.me) { ctrl = TR.me; return; } if (M.proE && ut === 0 && ents.includes(M.proE)) { ctrl = M.proE; return; } if (e && e.team === ut && !e.gk) { ctrl = e; switchT = 0; } }

// ---------------------------------------------------------------- acciones con el balón
const g3 = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
function release(e, noT) { ball.curve = 0; ball.dip = 0; ball.owner = null; ball.noTouch = e; ball.noT = noT || 0.28; ball.last = e; ball.lastTeam = e.team; }
function kickAnim(e, k) { e.act = { type: 'kick', t: 0, dur: 0.5, foot: Math.random() < 0.8 ? 1 : -1, k: k || 1 }; C.sfx.kick(); }
function passTo(e, mate, lofted, err) {
  if (!isHuman(e) && err) err *= 1.45 - 0.9 * M.str[e.team];
  const d = Math.hypot(mate.x - e.x, mate.z - e.z);
  const v0 = lofted ? 0 : clamp(d * 0.78 + 5, 8, 26), lead = lofted ? 0.9 + d * 0.03 : d / v0 * 0.9;
  let tx = mate.x + mate.vx * lead, tz = mate.z + mate.vz * lead;
  const e2 = err || 0; tx += g3() * e2 * d * 0.06; tz += g3() * e2 * d * 0.06;
  aimBall(e, tx, tz, lofted);
  ball.target = mate; mate.recv = 1.6; offCheck(mate); ball.lastPass = { e, t: clock }; if (M.proE === e) M.proSt.pas++;
}
function aimBall(e, tx, tz, lofted) {
  const dx = tx - ball.p.x, dz = tz - ball.p.z, d = Math.hypot(dx, dz) || 1;
  release(e); kickAnim(e, lofted ? 1.2 : 0.8);
  if (lofted) { const t = 0.9 + d * 0.03; ball.v.set(dx / t, G * t / 2 * 0.97, dz / t); }
  else { const v0 = clamp(d * 0.78 + 5, 8, 26); ball.v.set(dx / d * v0, 0.4, dz / d * v0); }
  e.face = Math.atan2(dx, dz);
}
function bestMate(e, dx, dz, lofted) {
  const m = Math.hypot(dx, dz); if (m > 0.01) { dx /= m; dz /= m; }
  let best = null, bs = -1e9; computeOffLines(); const os = dirOf(e.team), oline = Math.max(offLine[e.team], ball.p.x * os, 0);
  for (const o of ents) {
    if (o.team !== e.team || o === e) continue;
    const vx = o.x - e.x, vz = o.z - e.z, d = Math.hypot(vx, vz); if (d < 3) continue;
    const cos = m > 0.01 ? (vx * dx + vz * dz) / d : 0.5;
    if (o.gk && cos < 0.9) continue;
    let open = 9; for (const p of ents) if (p.team !== e.team) { const t = clamp(((p.x - e.x) * vx + (p.z - e.z) * vz) / (d * d), 0, 1), px = e.x + vx * t, pz = e.z + vz * t; open = Math.min(open, Math.hypot(p.x - px, p.z - pz)); }
    const fwd = (o.x - e.x) * dirOf(e.team);
    const sc = (m > 0.01 ? cos * 3 : 0) - Math.abs(d - (lofted ? 30 : 14)) * 0.05 + Math.min(open, 4) * (lofted ? 0.15 : 0.45) + fwd * 0.02;
    const sc2 = sc - (!isHuman(e) ? (o.x * os - oline > 0.3 ? 8 : 0) : 0);
    if (sc2 > bs) { bs = sc2; best = o; }
  }
  return best;
}
function curveShot(e, z) { // el balón sale abierto y se cierra hacia el palo
  const v = ball.v, hs = Math.hypot(v.x, v.z); if (hs < 1) return;
  const side = Math.sign(z - ball.p.z) || 1, t = Math.abs(goalX(e.team) - ball.p.x) / Math.max(1, Math.abs(v.x)), dl = 0.17 * hs;
  v.z -= side * dl; ball.curve = side * 2 * dl / t; ball.curveT = 0; TR.sp = 'rosca'; if (v.y < 2.2) v.y += 1.2; say('curve', { n: e.name }, 1); if (window.CUENTA && CUENTA.hit) CUENTA.hit('rosca');
}
function chip(e) { // vaselina: sube y cae justo bajo el larguero
  TR.sp = 'chip';
  const gx = goalX(e.team), dist = Math.hypot(gx - e.x, e.z), k = nearestOf(1 - e.team, gx, 0, o => o.gk);
  const err = (1.2 - e.skill / 100) * (0.4 + dist / 30), zt = clamp((k ? -Math.sign(k.z || 1) * 1.2 : 0) + g3() * err * 1.4, -GW + 0.4, GW - 0.4), yt = clamp(1.7 + g3() * err * 0.8, 0.6, 2.7);
  const dx = gx - ball.p.x, dz = zt - ball.p.z, D = Math.hypot(dx, dz), t = 0.75 + D * 0.045;
  release(e, 0.4); kickAnim(e, 1.1); ball.curve = 0;
  ball.v.set(dx / t, (yt - ball.p.y + 0.5 * G * t * t) / t, dz / t);
  ball.shot = { team: e.team, by: e, t: 0 }; shots[e.team]++; e.face = Math.atan2(dx, dz);
  keeperReact(1 - e.team, t, zt, yt, D / t); say('chip', { n: e.name }, 2); if (e.team === 0 && isHuman(e) && window.CUENTA && CUENTA.hit) CUENTA.hit('chip');
}
function volley(e) { // remate al aire: volea o chilena según la altura del balón
  TR.sp = 'volea';
  const high = ball.p.y > 1.45, s = dirOf(e.team), z = (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 2.8);
  ball.owner = null; shoot(e, high ? 0.7 : 0.8, z);
  if (high) { e.act = { type: 'kick', t: 0, dur: 0.9, foot: 1, k: 2.2 }; e.face = s > 0 ? -Math.PI / 2 : Math.PI / 2; C.show('¡CHILENA!', 'save', e.name, 1200); say('bici', { n: e.name }, 3); if (e.team === 0 && window.CUENTA && CUENTA.hit) CUENTA.hit('bici'); }
  else say('volley', { n: e.name }, 2);
}
function shoot(e, pw, aimZ, fin) {
  const gx = goalX(e.team), dist = Math.hypot(gx - e.x, e.z);
  let pressure = 9; for (const o of ents) if (o.team !== e.team) pressure = Math.min(pressure, Math.hypot(o.x - e.x, o.z - e.z));
  const sk = e.skill, err = (1.25 - sk / 100) * (0.5 + dist / 26) * (pressure < 2 ? 1.5 : 1) + Math.max(0, pw - 0.88) * 2.2;
  const ef = fin ? err * 0.5 : err, zt = clamp(aimZ, -GW + 0.25, GW - 0.25) + g3() * ef * 1.6, yt = Math.max(0.15, (fin ? 0.35 + pw * 0.9 : 0.25 + pw * 1.55) + g3() * ef * 0.9 + (dist > 25 ? 0.4 : 0));
  const sp = fin ? 13 + pw * 8 : 15 + pw * 15, dx = gx - ball.p.x, dz = zt - ball.p.z, D = Math.hypot(dx, dz), t = D / sp;
  release(e, 0.4); kickAnim(e, 1.4);
  ball.v.set(dx / t, (yt - ball.p.y + 0.5 * G * t * t) / t, dz / t);
  ball.shot = { team: e.team, by: e, t: 0 }; shots[e.team]++; if (M.proE === e) M.proSt.sh++;
  if (M.fk && M.fk.e === e && pw > 0.4) { // falta directa: la pasa por encima de la barrera y cae con efecto
    const tw = Math.max(0.12, (M.fk.d || 9.15) / (D / t)), a = 2.3 - ball.p.y, b = yt - ball.p.y, gp = 2 * (b - a * t / tw) / (tw * t - t * t);
    if (gp > G && tw < t * 0.9) { const g2 = Math.min(gp, G * 3.2); ball.v.y = (a + 0.5 * g2 * tw * tw) / tw; ball.dip = g2 - G; }
  }
  M.fk = null;
  e.face = Math.atan2(dx, dz);
  keeperReact(1 - e.team, t, zt, yt, sp);
  if (dist < 30) C.sfx.roar(0.25, 1.4, 900);
  if (dist < 32 && Math.random() < 0.45) say('shot', { n: e.name }, 1);
}
// el portero calcula si llega: decide antes de que llegue el balón
function keeperReact(t, tc, zc, yc, sp) {
  const k = ents.find(e => e.team === t && e.gk); if (!k) return;
  const onT = Math.abs(zc) < GW && yc < GH, reach = Math.abs(zc - k.z) + Math.max(0, yc - 1.8) * 0.8;
  // el portero rival (máquina) lee antes el tiro, llega más lejos y se equivoca menos
  const R = t === 1, base = (R ? [0.85, 0.92, 0.97, 0.99][DF()] : 0.9) + (M.str[t] - 0.5) * (R ? 0.1 : 0.14);
  let p = clamp(base - reach / (R ? 10 : 7) - (sp - 20) * (R ? 0.008 : 0.012) - (tc < 0.45 ? (R ? 0.1 : 0.2) : 0) + clamp((tc - 0.6) * 0.5, 0, 0.3), R ? 0.14 : 0.06, R ? 0.97 : 0.95);
  if (!onT) p = 0.98;
  k.plan = { at: Math.max(0, tc - (R ? 0.52 : 0.42)), z: Math.random() < p ? zc : zc + (Math.random() < 0.5 ? -1 : 1) * rand(1.3, 2.4), y: yc, save: onT && Math.random() < p, done: false, t: 0 };
}
function tackle(e) {
  if (e.act) return;
  e.act = { type: 'slide', t: 0, dur: 0.75, hit: false }; const sp = 8.5;
  e.vx = Math.sin(e.face) * sp; e.vz = Math.cos(e.face) * sp; C.sfx.kick && C.sfx.dive();
}

// ---------------------------------------------------------------- jugadas a balón parado
function setPiece(type, team, x, z, label) {
  ball.owner = null; ball.v.set(0, 0, 0); ball.shot = null; ball.target = null; ball.off = ball.offDoubt = null;
  ball.p.set(x, BR, z);
  let tk;
  if (type === 'goalkick') tk = ents.find(e => e.team === team && e.gk);
  else tk = nearestOf(team, x, z, e => !e.gk);
  if (M.mgr && type !== 'goalkick' && type !== 'throw') { const sd = M.mgr.sides[team], nm = type === 'penalty' ? sd.pen : type === 'corner' ? sd.cor : sd.fk, t2 = nm && ents.find(e => e.team === team && e.name === nm); if (t2) tk = t2; }
  setp = { type, team, taker: tk, x, z, t: 0 }; st = 'set'; stT = 0;
  const lbl = { throw: 'Saque de banda', corner: 'Córner', goalkick: 'Saque de puerta', free: 'Falta', penalty: '¡PENALTI!' }[type];
  C.show(label || lbl, type === 'penalty' ? 'goal' : 'out', team === 0 ? M.HT.name : M.AT.name, 1600);
  if (type !== 'throw') C.sfx.whistle();
  if (tk.gk) { tk.x = x - dirOf(team) * 0.6; tk.z = z; }
  else if (type === 'throw') { tk.x = x; tk.z = z + Math.sign(z) * 0.5; tk.face = Math.sign(z) > 0 ? Math.PI : 0; }
  else { tk.x = x - dirOf(team) * 0.6; tk.z = z - Math.sign(z) * (type === 'corner' ? 0.4 : 0); tk.face = Math.atan2(goalX(team) - x, -z); }
  tk.vx = tk.vz = 0; tk.act = null;
  if (!tk.gk) forTeam(team, () => setCtrl(tk));
  for (const e of ents) e.wallT = 0; M.fk = null;
  // aparta a los rivales
  for (const e of ents) { if (e === tk) continue; const d = Math.hypot(e.x - x, e.z - z), min = type === 'penalty' ? 10 : type === 'throw' ? 2 : 9.15; if (e.team !== team && d < min) { const k = (min - d) / (d || 1); e.x += (e.x - x) * k; e.z += (e.z - z) * k; } }
  if (type === 'free') { // barrera: 3 a 5 rivales a 9,15 m tapando el palo cercano
    const gx = goalX(team), tzp = Math.sign(z || 1) * 1.4, dx = gx - x, dz = tzp - z, dist = Math.hypot(dx, dz);
    if (dist < 34 && Math.abs(x) < HL - 2) {
      const n = dist < 22 ? 5 : dist < 28 ? 4 : 3, ux = dx / dist, uz = dz / dist, px = -uz, pz = ux, cx = x + ux * 9.15, cz = z + uz * 9.15;
      const w = ents.filter(e => e.team !== team && !e.gk).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, n);
      w.forEach((e, i) => { const o = (i - (n - 1) / 2) * 0.62; e.x = cx + px * o; e.z = cz + pz * o; e.vx = e.vz = 0; e.face = Math.atan2(-ux, -uz); e.wallT = 99; e.act = null; });
      setp.wall = w; setp.wp = [px, pz]; setp.wd = 9.15;
      if (isHumanTeam(1 - team)) forTeam(1 - team, () => { if (ctrl && ctrl.wallT > 0) { const o = ents.filter(e => e.team === 1 - team && !e.gk && !(e.wallT > 0)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (o) setCtrl(o); } });
    }
  }
  if (type === 'penalty') {
    const s = dirOf(team);
    for (const e of ents) if (e !== tk && !e.gk) { if (Math.abs(e.x) > BOX_X - 1 && Math.sign(e.x) === s) e.x = s * (BOX_X - 2 - Math.random() * 4); }
    const k = ents.find(e => e.team !== team && e.gk); k.x = s * (HL - 0.4); k.z = 0;
  }
}
function wallGo(sp) { if (sp && sp.wall) { sp.wall.forEach(e => { e.wallT = 0.75; e.jumpT = 0; }); M.fk = { e: sp.taker, d: sp.wd }; } }
function shiftWall(d) { const sp = setp; if (!sp || !sp.wall || st !== 'set') return; sp.wall.forEach(e => { e.x += sp.wp[0] * d; e.z += sp.wp[1] * d; }); C.sfx.kick(); }
// jugadas ensayadas en córners y faltas
function setPlay(k) {
  const sp = setp; if (!sp || st !== 'set' || sp.taker !== ctrl) return; const e = ctrl, s = dirOf(e.team), zs = Math.sign(sp.z) || 1;
  takeSetUser(); if (ball.owner !== e) return;
  const mates = ents.filter(o => o.team === e.team && !o.gk && o !== e);
  const runTo = (tx, tz, loft) => { const m = mates.slice().sort((a, b) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(b.x - tx, b.z - tz))[0]; aimBall(e, tx, tz, loft); if (m) { ball.target = m; m.recv = 2.6; } };
  if (k === 'cerca') runTo(s * (HL - 5.5), zs * 2.6, true);
  else if (k === 'lejos') runTo(s * (HL - 8.5), -zs * 4.2, true);
  else if (k === 'borde') runTo(s * (HL - 17.5), zs * 3, false);
  else if (k === 'area') runTo(s * (HL - 9), rand(-4, 4), true);
  else { const m = mates.sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]; if (m) passTo(e, m, false, 0.2); }
  C.toast({ cerca: 'Jugada: al primer palo', lejos: 'Jugada: al segundo palo', borde: 'Jugada: atrás, al borde del área', area: 'Jugada: balón al área', corto: 'Jugada: en corto' }[k] || 'Jugada ensayada');
}
function takeSet() {
  const sp = setp, e = sp.taker; if (!sp) return;
  st = 'live'; setp = null; wallGo(sp);
  if (sp.wall && !(isHumanTeam(e.team) && !e.gk) && Math.random() < 0.65) { ball.owner = e; const z = (Math.random() < 0.5 ? -1 : 1) * rand(1.6, 3.1); shoot(e, rand(0.62, 0.9), z, Math.random() < 0.5); if (Math.random() < 0.5) curveShot(e, z); return; }
  if (isHumanTeam(e.team) && !e.gk) { // lo ejecuta el jugador: el balón ya está a sus pies
    ball.owner = e; return;
  }
  ball.owner = e;
  if (sp.type === 'penalty') return aiShoot(e, true);
  if (sp.type === 'corner') { const s = dirOf(e.team); aimBall(e, s * (HL - rand(7, 12)), rand(-6, 6), true); return; }
  if (sp.type === 'goalkick') { const m = bestMate(e, dirOf(e.team), 0, true) || nearestOf(e.team, 0, 0, o => !o.gk); passTo(e, m, true, 1.2); ball.off = ball.offDoubt = null; return; }
  const m = bestMate(e, dirOf(e.team), 0, false); if (m) passTo(e, m, sp.type === 'throw' && Math.hypot(m.x - e.x, m.z - e.z) > 10, 0.6);
  if (sp.type === 'throw') ball.off = ball.offDoubt = null;
}

// ---------------------------------------------------------------- IA
function aiOwner(e, dt) {
  e.think = (e.think || 0) - dt; if (e.think > 0) return;
  e.think = [0.42, 0.3, 0.2, 0.14][DF()] * rand(0.7, 1.3) * (1.35 - 0.6 * M.str[e.team]);
  const s = dirOf(e.team), gx = goalX(e.team), dg = Math.hypot(gx - e.x, e.z);
  let pr = 9, near = null; for (const o of ents) if (o.team !== e.team) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < pr) { pr = d; near = o; } }
  if (e.gk) { const m = bestMate(e, s, 0, true) || bestMate(e, s, 0, false); if (m && (e.hold = (e.hold || 0) + 0.3) > 1.2) { e.hold = 0; passTo(e, m, Math.hypot(m.x - e.x, m.z - e.z) > 25, 0.8); } return; }
  { const k = nearestOf(1 - e.team, gx, 0, o => o.gk); if (k && dg < 22 && dg > 9 && Math.abs(k.x - gx) > 4 && Math.random() < 0.4) return chip(e); }
  if (dg < 25 && Math.abs(e.z) < 18 && Math.random() < (dg < 13 ? 0.6 : dg < 18 ? 0.22 : 0.08) * (pr < 1.5 ? 0.6 : 1)) return aiShoot(e);
  if (pr < 2.6 && Math.random() < 0.65) { const m = bestMate(e, s, 0, false); if (m) return passTo(e, m, false, e.team === 1 ? [1.4, 1, 0.6, 0.4][DF()] : 1); }
  const tempo = M.mgr && M.mgr.sides[e.team].tac ? M.mgr.sides[e.team].tac.tempo || 0 : 0;
  if (Math.random() < 0.12 + tempo * 0.03) { const m = bestMate(e, s, 0, Math.random() < 0.3 + tempo * 0.12); if (m && (m.x - e.x) * s > 4) return passTo(e, m, Math.hypot(m.x - e.x, m.z - e.z) > 26, 0.9); }
  // conducción hacia la portería esquivando al rival más cercano
  let dx = gx - e.x, dz = -e.z * 0.6; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  if (near && pr < 5) { const ax = e.x - near.x, az = e.z - near.z, al = Math.hypot(ax, az) || 1; dx += ax / al * 0.9 * (5 - pr) / 5; dz += az / al * 1.2 * (5 - pr) / 5; }
  e.drib = { dx, dz };
}
function aiShoot(e, pen) {
  const z = (Math.random() < 0.5 ? -1 : 1) * rand(1.4, 3.2);
  shoot(e, pen ? rand(0.55, 0.85) : rand(0.5, 0.92), z);
}
function moveTo(e, x, z, spd, dt) {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  const v = d < 0.4 ? 0 : Math.min(spd, d * 2.2);
  const tvx = d > 0.01 ? dx / d * v : 0, tvz = d > 0.01 ? dz / d * v : 0;
  const k = 1 - Math.exp(-dt * (WXF < 1 ? 4.5 : WXF > 1 ? 5 : 6)); e.vx += (tvx - e.vx) * k; e.vz += (tvz - e.vz) * k;
}
function updateAI(dt) {
  const own = ball.owner, attTeam = own ? own.team : ball.lastTeam;
  // quién presiona: los dos más cercanos al balón de cada equipo
  const press = [[], []];
  const late = clock > DUR() * 0.6, behind = t => late && score[t] < score[1 - t];
  for (const t of [0, 1]) press[t] = ents.filter(e => e.team === t && !e.gk && !isHuman(e)).sort((a, b) => ((a.x - ball.p.x) ** 2 + (a.z - ball.p.z) ** 2) - ((b.x - ball.p.x) ** 2 + (b.z - ball.p.z) ** 2)).slice(0, 2 + (PRS(t) > 1.1 ? 1 : 0) + (behind(t) ? 1 : 0));
  if (btn.press) press[ut].hard = true;
  for (const e of ents) {
    if (e.wallT > 0) { e.vx = e.vz = 0; if (st === 'live') { e.wallT -= dt; e.jumpT = (e.jumpT || 0) + dt; } else e.face = Math.atan2(ball.p.x - e.x, ball.p.z - e.z); continue; }
    if (isHuman(e) || e.act && e.act.type !== 'kick' || e.stun > 0) continue;
    if (st === 'set' && e === setp.taker) { moveTo(e, setp.x - dirOf(e.team) * 0.5, setp.z, 4, dt); continue; }
    if (own === e) { // conduce la IA
      aiOwner(e, dt);
      if (ball.owner === e) { const d = e.drib || { dx: dirOf(e.team), dz: 0 }, l = Math.hypot(d.dx, d.dz) || 1; moveTo(e, e.x + d.dx / l * 5, e.z + d.dz / l * 5, e.spd * 0.86, dt); }
      continue;
    }
    if (e.gk) { gkUpdate(e, dt); continue; }
    let tx, tz, spd = e.spd;
    const sp = homeSpot(e, attTeam === e.team && own), loose = !own && st === 'live';
    tx = sp.x; tz = sp.z; if (behind(e.team) && e.role !== 'DEF') tx = clamp(tx + dirOf(e.team) * 4, -HL + 6, HL - 6);
    if (st === 'live') {
      if (ball.target === e && e.recv > 0) { const f = predict(0.35); tx = f.x; tz = f.z; spd = e.spd * 1.1; }
      else if (loose && press[e.team][0] === e) { const f = predict(0.3); tx = f.x; tz = f.z; spd = e.spd * 1.15; }
      else if (own && own.team !== e.team && press[e.team][0] === e) { tx = own.x - dirOf(own.team) * 0.4; tz = own.z; spd = e.spd * 1.05; tryAITackle(e, own, dt); }
      else if (own && own.team !== e.team && press[e.team][1] === e && !press[e.team].hard) { const gx = goalX(own.team); tx = lerp(own.x, gx, 0.35); tz = own.z * 0.6; }
      else if (own && own.team !== e.team && press[e.team].includes(e)) { tx = own.x - dirOf(own.team) * 0.8; tz = own.z + (press[e.team].indexOf(e) - 1) * 1.2; spd = e.spd * 1.08; tryAITackle(e, own, dt); }
      // desmarque de los delanteros
      if (own && own.team === e.team && own !== e && e.role !== 'DEF' && ball.target !== e) {
        const s = dirOf(e.team);
        if ((e.spT = (e.spT || 0) - dt) <= 0) {
          e.spT = rand(0.55, 0.9); let best = null, bs = -1e9; const lim = Math.max(offLine[e.team], ball.p.x * s) - 0.6;
          for (const oz of [-7, 0, 7]) for (const ox of [0, 5, 10]) {
            const cx = clamp(tx + s * ox, -HL + 6, HL - 6), cz = clamp(tz + oz, -HW + 2, HW - 2); if (ox && cx * s > lim) continue;
            let m = 9; for (const o of ents) if (o.team !== e.team) m = Math.min(m, Math.hypot(o.x - cx, o.z - cz));
            const sc = Math.min(m, 7) + ox * 0.08 - Math.abs(oz) * 0.04; if (sc > bs) { bs = sc; best = [cx, cz]; }
          }
          e.spot = best;
        }
        if (e.spot) { tx = e.spot[0]; tz = e.spot[1]; spd = e.spd * 1.05; }
      }
    }
    moveTo(e, tx, tz, spd, dt);
  }
}
const clockT = () => clock;
function predict(t) { return { x: ball.p.x + ball.v.x * t, z: ball.p.z + ball.v.z * t }; }
function tryAITackle(e, own, dt) {
  if (st !== 'live') return;
  if (own.feint > 0 && Math.random() < 0.6 + (own.skill - 60) * 0.008) return;
  const d = Math.hypot(own.x - e.x, own.z - e.z);
  if (d > 1.4 && d < 2.6 && !e.act && Math.random() < dt * (e.team === 1 ? [0.08, 0.13, 0.2, 0.27][DF()] : 0.03) && ((Math.sin(e.face) * Math.sin(own.face) + Math.cos(e.face) * Math.cos(own.face)) < 0.3 || Math.random() < 0.3 * e.agg)) { e.face = Math.atan2(own.x - e.x, own.z - e.z); tackle(e); return; }
  if (d > 1.15) return;
  const rate = (e.team === 1 ? [0.55, 0.85, 1.25, 1.6][DF()] : 0.8) * (e.skill / own.skill) * (0.65 + 0.7 * M.str[e.team]);
  if (Math.random() < rate * dt) {
    const behind = (Math.sin(e.face) * Math.sin(own.face) + Math.cos(e.face) * Math.cos(own.face)) > 0.55;
    if (!own.gk && Math.random() < (behind ? 0.38 : 0.17) * e.agg * (1.3 - 0.5 * M.str[e.team])) return commitFoul(e, own, { behind });
    loseBall(own, e);
  }
}
function loseBall(own, by) {
  if (M.proE === by) M.proSt.tk++;
  release(own, 0.5); own.stun = 0.35; if (Math.random() < 0.35) { own.act = { type: 'trip', t: 0, dur: 0.75 }; own.stun = 0.75; }
  const a = Math.atan2(by.x - own.x, by.z - own.z) + rand(-1, 1); ball.v.set(Math.sin(a) * rand(3, 6), 0.8, Math.cos(a) * rand(3, 6));
  ball.lastTeam = by.team;
  forTeam(by.team, () => setCtrl(by));
}
function gkUpdate(k, dt) {
  const s = dirOf(k.team), lineX = s * (-HL + 0.6);
  if (k.plan) {
    k.plan.t += dt;
    if (!k.plan.done && k.plan.t >= k.plan.at) {
      k.plan.done = true; const dz = k.plan.z - k.z, side = Math.sign(dz) || 1;
      if (Math.abs(dz) > 0.9 || k.plan.y > 1.9) k.act = { type: 'dive', t: 0, dur: 1.1, side, z0: k.z, z1: clamp(k.plan.z, -GW - 0.4, GW + 0.4), y: k.plan.y };
    }
    if (k.plan.t > 2) k.plan = null;
  }
  if (k.act && k.act.type === 'dive') return;
  // sale a por el balón suelto dentro del área
  const inBox = Math.abs(ball.p.x - s * -HL) < 16 && Math.abs(ball.p.z) < BOX_Z && Math.sign(ball.p.x) === -s;
  if (!ball.owner && inBox && !ball.shot && st === 'live') { const near = nearestOf(k.team, ball.p.x, ball.p.z); const enemy = nearestOf(1 - k.team, ball.p.x, ball.p.z); if (near === k || Math.hypot(ball.p.x - k.x, ball.p.z - k.z) < Math.hypot(ball.p.x - enemy.x, ball.p.z - enemy.z)) return moveTo(k, ball.p.x, ball.p.z, 6.5, dt); }
  if (k.team === 1) {
    // achica: en un mano a mano sale a tapar el ángulo; si no, se coloca entre el balón y el centro de la portería
    const o = ball.owner, gx = s * -HL;
    if (o && o.team !== k.team && st === 'live' && !ball.shot) {
      const dg = Math.hypot(o.x - gx, o.z);
      if (dg < 15 && Math.abs(o.z) < BOX_Z + 2) { const out = clamp((15 - dg) * 0.45, 1.5, 5.5), ux = (o.x - gx) / dg, uz = o.z / dg; return moveTo(k, gx + ux * out, uz * out, 7.2, dt); }
    }
    const dx = ball.p.x - gx, dz = ball.p.z, dd = Math.hypot(dx, dz) || 1, out = clamp(dd * 0.06, 0.6, 3.2);
    return moveTo(k, gx + dx / dd * out, clamp(dz / dd * out * 1.6, -2.9, 2.9), 6.4, dt);
  }
  moveTo(k, lineX + s * clamp(Math.abs(ball.p.x - lineX) * 0.04, 0, 2.5), clamp(ball.p.z * 0.14, -2.6, 2.6), 5, dt);
}

// ---------------------------------------------------------------- jugador controlado
const _fw = new T.Vector3();
function inW() { // joystick/teclas convertidos a una dirección en el campo según la cámara
  if (remoteW) return remoteW;
  const [ax, ay] = C.axes(); cam.getWorldDirection(_fw); const l = Math.hypot(_fw.x, _fw.z) || 1, fx = _fw.x / l, fz = _fw.z / l;
  return [-fz * ax + fx * ay, fx * ax + fz * ay, Math.min(1, Math.hypot(ax, ay))];
}
function userUpdate(dt) {
  if (M.train && TR.me) { ctrl = TR.me; switchT = 0; }
  else if (M.proE && ents.includes(M.proE) && ut === 0) { ctrl = M.proE; switchT = 0; }
  const lock = !!(M.train || (M.proE && ut === 0 && ents.includes(M.proE)));
  if (!ctrl && st !== 'intro') ctrl = nearestOf(ut, ball.p.x, ball.p.z, e => !e.gk);
  if (!ctrl) return;
  if (st === 'stop' || st === 'card' || ctrl.wallT > 0) { ctrl.vx *= 0.85; ctrl.vz *= 0.85; if (ctrl.wallT > 0 && st === 'live') { ctrl.wallT -= dt; ctrl.jumpT = (ctrl.jumpT || 0) + dt; } return; }
  // cambio automático al más cercano cuando no tenemos el balón
  switchT += dt;
  if (lock) { }
  else if (ball.owner && ball.owner.team === ut && !ball.owner.gk) ctrl = ball.owner;
  else if ((!ball.owner || ball.owner.team !== ut) && switchT > 1.2) {
    const f = predict(0.25), best = nearestOf(ut, f.x, f.z, e => !e.gk);
    if (best !== ctrl && Math.hypot(best.x - f.x, best.z - f.z) + 4 < Math.hypot(ctrl.x - f.x, ctrl.z - f.z)) setCtrl(best);
  }
  if (ctrl.act && ctrl.act.type === 'slide' || ctrl.stun > 0) return;
  if (st === 'set' && setp && setp.taker === ctrl) { // apunta el saque
    const [wx, wz, m] = inW(); if (m > 0.2) ctrl.face = Math.atan2(wx, wz);
    ctrl.vx = ctrl.vz = 0; return;
  }
  const [wx, wz, m] = inW(), wl = Math.hypot(wx, wz) || 1;
  const sp = (btn.sprint ? 8.2 : 6.1) * (ball.owner === ctrl ? 0.88 : 1) * (charging ? 0.6 : 1) * (0.8 + 0.2 * (ctrl.sta == null ? 100 : ctrl.sta) / 100) * (ctrl.feint > 0 ? 1.25 : 1);
  let tvx = m > 0.15 ? wx / wl * sp * m : 0, tvz = m > 0.15 ? wz / wl * sp * m : 0;
  if (btn.press && m <= 0.15 && ball.owner && ball.owner.team !== ut) { const o = ball.owner, dx = o.x - dirOf(o.team) * 0.6 - ctrl.x, dz = o.z - ctrl.z, d = Math.hypot(dx, dz) || 1; tvx = dx / d * 7; tvz = dz / d * 7; }
  const k = 1 - Math.exp(-dt * 8); ctrl.vx += (tvx - ctrl.vx) * k; ctrl.vz += (tvz - ctrl.vz) * k;
  if (charging) charge = Math.min(1, charge + dt * 1.1);
}
// botones: pulsar y soltar
function press(kind, down) {
  if (!M.active) return;
  C.audioInit();
  if (NET.role === 'guest') { NET.send({ t: 'in', k: kind, d: down }); return; }
  if (down && st === 'intro') return endIntro();
  if (down && st === 'replay') return endReplay();
  if (st === 'var' || st === 'card' || st === 'stop') { if (down && st === 'var') skipVAR(); return; }
  if (kind === 'sprint') { btn.sprint = down; return; }
  if (kind === 'press') { btn.press = down; return; }
  if (kind === 'sw') { if (down) manualSwitch(); return; }
  const have = ctrl && (ball.owner === ctrl || (st === 'set' && setp && setp.taker === ctrl));
  if (kind === 'pass') {
    if (!down) return;
    if (have) {
      const thr = st === 'set' && setp && setp.type === 'throw'; takeSetUser();
      const [wx, wz, m] = inW(), on = m > 0.2;
      const mt = bestMate(ctrl, on ? wx : Math.sin(ctrl.face), on ? wz : Math.cos(ctrl.face), false);
      if (mt && ball.owner === ctrl) { passTo(ctrl, mt, thr && Math.hypot(mt.x - ctrl.x, mt.z - ctrl.z) > 12, 0.5); if (thr) ball.off = ball.offDoubt = null; }
    }
    else manualSwitch();
    return;
  }
  if (kind === 'through') { // pase al hueco: al espacio por delante del compañero
    if (!down) return; if (!have) return manualSwitch();
    if (st === 'set') takeSetUser(); if (ball.owner !== ctrl) return;
    const [wx, wz, m] = inW(), s = dirOf(ut), on = m > 0.2, mt = bestMate(ctrl, on ? wx : s, on ? wz : 0, false); if (!mt) return;
    const gx = goalX(ut), dx = (gx - mt.x) * 0.7 + (on ? wx * 8 : 0), dz = -mt.z * 0.25 + (on ? wz * 8 : 0), l = Math.hypot(dx, dz) || 1, lead = clamp(Math.hypot(mt.x - ctrl.x, mt.z - ctrl.z) * 0.35, 5, 12);
    const tx = clamp(mt.x + dx / l * lead, -HL + 2, HL - 2), tz = clamp(mt.z + dz / l * lead, -HW + 1, HW - 1);
    aimBall(ctrl, tx, tz, false); ball.target = mt; mt.recv = 2.4; C.toast('Pase al hueco'); return;
  }
  if (kind === 'finesse') { // tiro colocado: menos potencia, más precisión, al palo largo
    if (!down || !have) return; if (st === 'set') takeSetUser(); if (ball.owner !== ctrl) return;
    const [, wz] = inW(); const z = Math.abs(wz) > 0.3 ? Math.sign(wz) * (GW - 0.5) : (ctrl.z > 0 ? -1 : 1) * (GW - 0.5);
    shoot(ctrl, 0.62, z, true); curveShot(ctrl, z); return;
  }
  if (kind === 'skill') { // regate: amago y arrancada; durante un momento es difícil quitarle el balón
    if (!down) return; if (!have || ball.owner !== ctrl || ctrl.feint > 0) return;
    const [wx, wz, m] = inW(), fx = Math.sin(ctrl.face), fz = Math.cos(ctrl.face), side = m > 0.2 ? Math.sign(wx * fz - wz * fx) || 1 : (Math.random() < 0.5 ? -1 : 1);
    ctrl.feint = 0.7; ctrl.vx += -fz * side * 4.5; ctrl.vz += fx * side * 4.5; ctrl.face += side * 0.5; C.sfx.kick(); return;
  }
  if (kind === 'lob') {
    if (!down || !have) return;
    if (st === 'set') takeSetUser();
    const [wx, wz, m] = inW(), s = dirOf(ut), on = m > 0.2;
    if (Math.abs(ctrl.z) > HW - 16 && ctrl.x * s > 20) { aimBall(ctrl, s * (HL - rand(7, 11)), rand(-5, 5), true); return; } // centro al área
    if (ball.owner === ctrl && Math.hypot(goalX(ut) - ctrl.x, ctrl.z) < 27 && Math.abs(ctrl.z) < 18) { chip(ctrl); return; } // vaselina
    const mt = bestMate(ctrl, on ? wx : s, on ? wz : 0, true); if (mt && ball.owner === ctrl) passTo(ctrl, mt, true, 0.7);
    return;
  }
  if (kind === 'shoot') {
    if (have) {
      if (down) { charging = true; charge = 0; chargeKind = 'shoot'; }
      else if (charging) {
        charging = false; if (st === 'set') takeSetUser();
        if (ball.owner !== ctrl) return;
        const [, wz] = inW(); const z = Math.abs(wz) > 0.3 ? Math.sign(wz) * rand(2.2, 3.2) : (ctrl.z > 0 ? -1 : 1) * rand(1.2, 3);
        shoot(ctrl, Math.max(0.12, charge), z); charge = 0;
      }
    } else if (down && ctrl && st === 'live' && !ball.owner && ball.p.y > 0.65 && ball.p.y < 2.3 && Math.hypot(ball.p.x - ctrl.x, ball.p.z - ctrl.z) < 1.7 && Math.hypot(goalX(ut) - ctrl.x, ctrl.z) < 26) volley(ctrl);
    else if (down && ctrl && st === 'live') tackle(ctrl);
  }
}
function takeSetUser() { if (st === 'set' && setp && setp.taker === ctrl) { const sp = setp; st = 'live'; setp = null; ball.owner = ctrl; wallGo(sp); } }
function manualSwitch() {
  if (M.proE && ut === 0 && ents.includes(M.proE)) { if (ball.owner && ball.owner.team === 0 && ball.owner !== M.proE && !ball.owner.gk) { const o = ball.owner; passTo(o, M.proE, Math.hypot(o.x - M.proE.x, o.z - M.proE.z) > 22, 0.6); C.toast('¡Pídela! ' + o.name + ' te la pasa'); } return; }
  const f = predict(0.3); let best = null, bd = 1e9;
  for (const e of ents) if (e.team === ut && !e.gk && e !== ctrl) { const d = Math.hypot(e.x - f.x, e.z - f.z); if (d < bd) { bd = d; best = e; } }
  if (best) { ctrl = best; switchT = -0.6; }
}

// ---------------------------------------------------------------- física del balón y reglas
function stepBall(dt) {
  if (ball.noT > 0) { ball.noT -= dt; if (ball.noT <= 0) ball.noTouch = null; }
  const o = ball.owner;
  if (o) { // conducción: el balón va unos centímetros por delante de los pies
    const fx = Math.sin(o.face), fz = Math.cos(o.face), sp = Math.hypot(o.vx, o.vz), lead = 0.45 + sp * 0.05 + Math.abs(Math.sin(o.ph * 0.5)) * 0.12 * Math.min(1, sp / 4);
    const tx = o.x + fx * lead, tz = o.z + fz * lead;
    ball.v.set((tx - ball.p.x) / Math.max(dt, 1e-3) * 0.5, 0, (tz - ball.p.z) / Math.max(dt, 1e-3) * 0.5);
    ball.p.x = lerp(ball.p.x, tx, 1 - Math.exp(-dt * 18)); ball.p.z = lerp(ball.p.z, tz, 1 - Math.exp(-dt * 18)); ball.p.y = BR;
    ball.lastTeam = o.team; ball.last = o; posT[o.team] += dt;
    if (st === 'live' && (Math.abs(ball.p.x) > HL + BR || Math.abs(ball.p.z) > HW + BR)) { ball.owner = null; ball.v.set(0, 0, 0); outOfPlay(); }
    return;
  }
  ball.v.y -= G * dt; if (ball.dip && ball.p.y > BR + 0.05) ball.v.y -= ball.dip * dt;
  if (ball.curve) { ball.curveT = (ball.curveT || 0) + dt; if (ball.p.y > BR + 0.05 || ball.curveT < 0.3) ball.v.z += ball.curve * dt; else ball.curve = 0; }
  ball.p.addScaledVector(ball.v, dt);
  if (ball.p.y < BR) { ball.p.y = BR; if (ball.v.y < -1.2) { ball.v.y = -ball.v.y * 0.5; C.sfx.bounce(Math.abs(ball.v.y)); ball.v.x *= 0.85; ball.v.z *= 0.85; } else ball.v.y = 0; }
  if (ball.p.y <= BR + 0.01) { const f = Math.exp(-0.75 * WXF * dt); ball.v.x *= f; ball.v.z *= f; const sp = Math.hypot(ball.v.x, ball.v.z); if (sp < 0.15) { ball.v.x = ball.v.z = 0; } else { const r = Math.max(0, sp - 1.1 * dt) / sp; ball.v.x *= r; ball.v.z *= r; } }
  else { ball.v.multiplyScalar(Math.exp(-0.05 * dt)); }
  if (ball.shot) ball.shot.t += dt;
  // postes y larguero
  for (const s of [-1, 1]) {
    const px = s * HL;
    if (Math.abs(ball.p.x - px) < 0.3) {
      for (const zz of [-GW, GW]) { const d = Math.hypot(ball.p.x - px, ball.p.z - zz); if (d < 0.06 + BR * 1.25 && ball.p.y < GH) { const nx = (ball.p.x - px) / d, nz = (ball.p.z - zz) / d, vn = ball.v.x * nx + ball.v.z * nz; if (vn < 0) { ball.v.x -= 1.7 * vn * nx; ball.v.z -= 1.7 * vn * nz; C.sfx.post(); say('post', null, 2); } } }
      if (Math.abs(ball.p.z) < GW && Math.abs(ball.p.y - GH) < 0.18 && ball.v.y * (ball.p.y - GH) < 0) { ball.v.y = -ball.v.y * 0.6; ball.v.x *= -0.4; C.sfx.post(); say('post', null, 2); }
    }
  }
  // gol, fuera de banda o de fondo
  if (st !== 'live') { if (Math.abs(ball.p.z) > HW + 3) { ball.p.z = Math.sign(ball.p.z) * (HW + 3); ball.v.z *= -0.25; ball.v.x *= 0.5; } if (Math.abs(ball.p.x) > HL + 1.9) { ball.p.x = Math.sign(ball.p.x) * (HL + 1.9); ball.v.x *= -0.2; } if (Math.abs(ball.p.x) > HL && Math.abs(ball.p.z) > GW - 0.1 && Math.abs(ball.p.z) < GW + 0.3) ball.v.z *= -0.3; if (ball.p.y > 1.6 && Math.abs(ball.p.x) > HL + 0.2) { ball.v.y = -Math.abs(ball.v.y) * 0.2; } return; }
  outOfPlay();
}
// bordes invisibles: en cuanto el balón cruza una línea hay saque de banda, córner o saque de puerta
function outOfPlay() {
  if (M.train) { if (Math.abs(ball.p.x) > HL + BR || Math.abs(ball.p.z) > HW + BR) trOut(); return; }
  if (Math.abs(ball.p.x) > HL + BR) {
    const s = Math.sign(ball.p.x), scorer = s > 0 ? 0 : 1;
    if (Math.abs(ball.p.z) < GW && ball.p.y < GH) return goal(scorer);
    const att = s > 0 ? 0 : 1; // el equipo que ataca esa portería
    if (ball.lastTeam === att) setPiece('goalkick', 1 - att, s * (HL - 5.5), (ball.p.z > 0 ? 1 : -1) * 5);
    else setPiece('corner', att, s * (HL - 0.3), (ball.p.z > 0 ? 1 : -1) * (HW - 0.3));
    return;
  }
  if (Math.abs(ball.p.z) > HW + BR) setPiece('throw', 1 - ball.lastTeam, clamp(ball.p.x, -HL + 1, HL - 1), Math.sign(ball.p.z) * (HW - 0.2));
}
function pickups() {
  if (ball.owner || st !== 'live') return;
  const sp = ball.v.length();
  for (const e of ents) {
    if (e.wallT > 0 && ball.shot && ball.shot.team !== e.team && Math.hypot(e.x - ball.p.x, e.z - ball.p.z) < 0.75 && ball.p.y < 2.05) { // rebota en la barrera
      ball.v.x *= -0.25; ball.v.z = rand(-5, 5); ball.v.y = Math.abs(ball.v.y) * 0.25 + 1.5; ball.dip = 0; ball.curve = 0; release(e, 0.3); ball.shot = null; C.sfx.kick(); C.toast('¡Rebota en la barrera!'); for (const o of ents) o.wallT = 0; return;
    }
    if (e === ball.noTouch || e.stun > 0 || (e.act && (e.act.type === 'slide' && e.act.t > 0.5))) continue;
    const d = Math.hypot(e.x - ball.p.x, e.z - ball.p.z);
    if (e.gk) {
      const myBox = Math.sign(ball.p.x) === -dirOf(e.team) && Math.abs(ball.p.x) > BOX_X && Math.abs(ball.p.z) < BOX_Z;
      const R = e.team === 1, reach = e.act && e.act.type === 'dive' ? (R ? 1.85 : 1.6) : (R ? 1.2 : 1.0);
      if (myBox && d < reach && ball.p.y < 2.6) {
        if (ball.shot && ball.shot.team !== e.team && e.plan && !e.plan.save && Math.random() < (R ? 0.78 : 0.85)) continue; // no llega
        if (sp > 17 && Math.random() < 0.55) { // despeja con la mano
          ball.v.x *= -0.35; ball.v.z = rand(-7, 7); ball.v.y = rand(2, 5); release(e, 0.35); ball.shot = null; C.sfx.glove(); C.show('¡PARADÓN!', 'save', e.name, 1300); C.sfx.roar(0.5, 2, 900); say('save', { n: e.name }, 2); saveReplayMark(e, sp); return;
        }
        ball.owner = e; ball.v.set(0, 0, 0); ball.shot = null; ball.target = null; e.hold = 0; C.sfx.glove(); ball.off = null; if (ball.offDoubt && ball.offDoubt.team !== e.team) ball.offDoubt = null; if (sp > 10) { C.show('¡PARADA!', 'save', e.name, 1200); say('save', { n: e.name }, 2); saveReplayMark(e, sp); }
        return;
      }
      continue;
    }
    if (d < (e.act && e.act.type === 'slide' ? 1.15 : 0.8) && ball.p.y < 1.0) {
      if (ball.off) { if (ball.off.e === e) { offsideCall(e); return; } ball.off = null; }
      if (ball.offDoubt && ball.offDoubt.team !== e.team) ball.offDoubt = null;
      if (e.act && e.act.type === 'slide') { e.act.won = true; ball.v.set(Math.sin(e.face) * 6, 0.5, Math.cos(e.face) * 6); release(e, 0.3); ball.lastTeam = e.team; C.sfx.kick(); forTeam(e.team, () => setCtrl(e)); return; }
      if (sp > 20 && Math.random() < 0.5) continue;
      ball.owner = e; ball.shot = null; if (ball.target) ball.target.recv = 0; ball.target = null; e.think = 0.15; ball.lastTeam = e.team;
      forTeam(e.team, () => setCtrl(e));
      return;
    }
  }
}
// entradas: robar o cometer falta
function slideHits(e) {
  if (st !== 'live') return;
  if (!e.act || e.act.type !== 'slide' || e.act.hit || e.act.won || e.act.t > 0.55) return;
  const own = ball.owner; if (!own || own.team === e.team) return;
  const d = Math.hypot(own.x - e.x, own.z - e.z); if (d > 1.25) return;
  e.act.hit = true;
  const behind = (Math.sin(e.face) * Math.sin(own.face) + Math.cos(e.face) * Math.cos(own.face)) > 0.55;
  if (own.feint > 0 && Math.random() < 0.5 + (own.skill - 60) * 0.008) { C.toast(`¡Regate de ${own.name}!`); say('drib', { n: own.name }, 1); return; }
  const clean = Math.random() < (behind ? 0.25 : 0.68) * (e.skill / own.skill);
  if (clean) { loseBall(own, e); C.sfx.kick(); return; }
  commitFoul(e, own, { slide: true, behind });
}
function goal(t) {
  st = 'goal'; stT = 0; score[t]++; M.goalTeam = t; netHit(ball.p.x, clamp(ball.p.y, 0.2, 1.5), clamp(ball.p.z, -GW + 0.5, GW - 0.5), 0.55 + Math.min(0.45, ball.v.length() * 0.02));
  M.goalVar = ball.offDoubt && ball.offDoubt.team === t && clock - ball.offDoubt.t < 15 ? ball.offDoubt : null; ball.offDoubt = null;
  const sc = ball.last && ball.last.team === t ? ball.last : ents.find(e => e.team === t && e.role === 'FWD');
  scorers.push({ team: t === 0 ? M.HT.id : M.AT.id, name: sc.name, pid: sc.pid, min: minute() }); { const so = statOf(sc); if (so) so.g++; }
  { const lp = ball.lastPass; if (lp && lp.e !== sc && lp.e.team === t && clock - lp.t < 9) { const sa = statOf(lp.e); if (sa) sa.a = (sa.a || 0) + 1; if (M.proE === lp.e) M.proSt.a++; } ball.lastPass = null; }
  if (M.proE === sc) M.proSt.g++;
  M.cel = { e: sc, c: (t === 0 && !M.train && window.CELSEL && CELSEL()) || C.pickCel(sc.name) }; say('goal', { n: sc.name }, 3); if (t === 0 && window.VIB) VIB([80, 60, 120]);
  C.show(t === 0 ? '¡GOOOL!' : 'GOL', t === 0 ? 'win' : 'goal', `${sc.name} · ${M.HT.short} ${score[0]}–${score[1]} ${M.AT.short}`, 3200);
  C.sfx.roar(t === 0 ? 0.9 : 0.4, 4, 950); C.sfx.netSwish(); if (t === 0 && C.music) C.music.sting('goal');
  if (C.CHANTS && C.A.ctx) C.CHANTS.team(t === 0 ? M.HT : M.AT, { level: t === 0 ? 0.65 : 0.4, bpm: 140, at: 0.6, pan: t === 0 ? -0.1 : 0.6 });
  crowdMat.userData.u.uExc.value = t === 0 ? 1 : 0.4;
  ball.shot = null; ball.owner = null; hud();
}

// ---------------------------------------------------------------- árbitro: faltas, caídas, tarjetas, fuera de juego y VAR
const CARDUP = C.pose({ nk: [-0.25, 0, 0], ls: [0, 0, 0.12], le: [-0.15, 0, 0], rs: [-2.95, 0, -0.18], re: [-0.05, 0, 0] });
const EAR = C.pose({ nk: [0.12, 0, 0.18], ls: [0, 0, 0.12], le: [-0.2, 0, 0], rs: [-2.3, 0.5, -0.85], re: [-2.25, 0, 0] });
function tvPose(t) { // el gesto de la pantalla con las dos manos y después señala
  const q = Math.min(1, t / 1.4); let hx, vy;
  if (q < 0.25) { hx = q / 0.25; vy = 0; } else if (q < 0.5) { hx = 1; vy = (q - 0.25) / 0.25; } else if (q < 0.75) { hx = 1 - (q - 0.5) / 0.25; vy = 1; } else { hx = 0; vy = 1; }
  if (t > 1.6) return C.pose({ nk: [-0.1, 0, 0], ls: [0, 0, 0.12], rs: [-1.55, 0, -0.25], re: [-0.05, 0, 0] });
  return C.pose({ nk: [0.1, 0, 0], ls: [-1.55 + vy * 0.55, 0, 0.2 + hx * 0.65], le: [-0.25, 0, 0], rs: [-1.55 + vy * 0.55, 0, -0.2 - hx * 0.65], re: [-0.25, 0, 0] });
}
const HURT = t => C.pose({ y: 0.16, sp: [0.05, 0, 0], nk: [0.25, 0, 0], ls: [-2.5, 0, 0.75], le: [-1.2, 0, 0], rs: [-2.5, 0, -0.75], re: [-1.2, 0, 0], lh: [0.05, 0, 0.12], lk: [0.7 + 0.6 * Math.sin(t * 8), 0, 0], rh: [0.05, 0, -0.12], rk: [0.7 + 0.6 * Math.sin(t * 8 + 2), 0, 0] });
const TRIP = C.pose({ y: 0.8, sp: [0.65, 0, 0], nk: [-0.4, 0, 0], ls: [-1.4, 0, 0.45], le: [-0.4, 0, 0], rs: [-1.4, 0, -0.45], re: [-0.4, 0, 0], lh: [-0.9, 0, 0.1], lk: [1.2, 0, 0], rh: [0.3, 0, -0.1], rk: [0.4, 0, 0] });
let pend = null, V = null, gone = [];
const offLine = [0, 0];
function computeOffLines() { for (const t of [0, 1]) { const s = dirOf(t), xs = ents.filter(e => e.team !== t).map(e => e.x * s).sort((a, b) => b - a); offLine[t] = Math.max(0, xs.length > 1 ? xs[1] : 0); } }
const teamShort = t => t === 0 ? M.HT.short : M.AT.short;
// en cada pase se mira si el que recibe está en fuera de juego: claro = bandera; justo = lo revisa el VAR si acaba en gol
function offCheck(mate) {
  ball.off = null;
  if (st !== 'live' || mate.gk || M.train) return; // en los entrenamientos no hay fuera de juego
  computeOffLines();
  const s = dirOf(mate.team), line = Math.max(offLine[mate.team], ball.p.x * s, 0), mg = mate.x * s - line;
  if (mg > 1.1) ball.off = { e: mate };
  else if (mg > -0.35) ball.offDoubt = { team: mate.team, name: mate.name, margin: mg, ax: mate.x, az: mate.z, lx: line * s, t: clock, n: ents.length, snap: ents.map(o => [o.x, o.z, o.face]), b: [ball.p.x, ball.p.y, ball.p.z] };
}
function offsideCall(e) {
  C.sfx.whistle(); ball.off = null; ball.offDoubt = null; ball.owner = null; ball.v.set(0, 0, 0);
  C.show('FUERA DE JUEGO', 'out', `${e.name} · el asistente levanta la bandera`, 1700); say('off', { n: e.name }, 1);
  pend = { set: ['free', 1 - e.team, e.x, e.z, 'Fuera de juego'], wait: 1.5 }; st = 'stop'; stT = 0;
}
// falta: el que la recibe cae, el árbitro pita y decide tarjeta; si hay duda (dentro o fuera del área, roja o amarilla) entra el VAR
function commitFoul(tk, vic, o) {
  o = o || {}; const s = dirOf(vic.team);
  tk.fouls = (tk.fouls || 0) + 1; { const so = statOf(tk); if (so) so.f++; }
  vic.stun = 2.6; vic.act = { type: 'fall', t: 0, dur: 2.6, hurt: true };
  ball.owner = null; ball.v.multiplyScalar(0.15); ball.shot = null; ball.target = null; ball.off = null;
  C.sfx.whistle(); if (vic.team === 0 && C.sfx.pitos) C.sfx.pitos();
  const ax = Math.abs(vic.x) - BOX_X, az = BOX_Z - Math.abs(vic.z), att = Math.sign(vic.x) === s, inBox = att && ax > 0 && az > 0;
  const edge = ax > 0 && az > 0 ? Math.min(ax, az) : ax <= 0 && az > 0 ? -ax : az <= 0 && ax > 0 ? -az : Math.hypot(ax, az);
  const doubt = att && edge < 1.1;
  const defs = ents.filter(e => e.team !== vic.team && !e.gk && e.x * s > vic.x * s - 0.3).length;
  const dogso = att && HL - vic.x * s < 32 && Math.abs(vic.z) < 15 && defs === 0 && !vic.gk;
  const sev = Math.random() * 0.75 + (o.behind ? 0.3 : 0) + (o.slide ? 0.15 : 0) + ((tk.agg || 1) - 1) * 0.25;
  const kind = dogso ? (inBox ? 'Y' : 'R') : sev > 0.98 ? 'R' : sev > 0.68 ? 'Y' : null;
  const onField = doubt && Math.random() < 0.4 ? !inBox : inBox;
  pend = { set: [inBox ? 'penalty' : 'free', vic.team, inBox ? s * (HL - 11) : vic.x, inBox ? 0 : vic.z], vt: vic.team, fx: vic.x, fz: vic.z, incT: recT, wait: 1.4,
    card: kind ? { e: tk, kind, why: dogso ? 'Ocasión manifiesta de gol' : sev > 0.98 ? 'Juego brusco grave' : o.behind ? 'Entrada por detrás' : 'Entrada temeraria' } : null };
  if (tk.fouls > (tk.flim || 4) && !tk.gk) pend.inj = tk;
  if (doubt) pend.var = { kind: 'box', inBox, onField };
  else if (kind === 'Y' && sev > 0.9 && !dogso) pend.var = { kind: 'red', up: Math.random() < 0.5 };
  C.show(onField ? '¡PENALTI!' : 'FALTA', onField ? 'goal' : 'out', `de ${tk.name} · ${teamShort(tk.team)}`, 1500); say(onField ? 'pen' : 'foul', { n: tk.name }, onField ? 2 : 1);
  st = 'stop'; stT = 0;
}
// el delantero rival se deja caer en el área: el árbitro pica, el VAR lo corrige
function simDive(o) {
  M.diveT = clock; o.act = { type: 'fall', t: 0, dur: 1.9, hurt: true }; o.stun = 1.9;
  ball.owner = null; ball.v.set(o.vx * 0.4, 0, o.vz * 0.4); ball.shot = null; ball.target = null;
  C.sfx.whistle(); C.show('¡PENALTI!', 'goal', `para el ${M.AT.name}`, 1500);
  pend = { var: { kind: 'dive' }, card: { e: o, kind: 'Y', why: 'Simulación' }, set: ['free', 1 - o.team, o.x, o.z, 'Simulación'], fx: o.x, fz: o.z, incT: recT, wait: 1.7 };
  st = 'stop'; stT = 0;
}
function nextStep() {
  const p = pend; if (!p) return;
  if (p.var && !p.varDone) { p.varDone = true; return startVAR(p); }
  if (p.card && !p.cardDone) { p.cardDone = true; st = 'card'; stT = 0; ball.owner = null; ball.v.set(0, 0, 0); return; }
  pend = null; const sp = p.set;
  if (p.inj && ents.includes(p.inj)) injureOut(p.inj);
  if (sp) setPiece(sp[0], sp[1], sp[2], sp[3], sp[4]); else kickoff(0);
}
function cardUI(c) {
  const el = $('pcard'), tm = c.e.team; el.hidden = false; el.className = c.kind; void el.offsetWidth; el.classList.add('on');
  el.querySelector('b').textContent = `${c.e.num} · ${c.e.name}`;
  el.querySelector('span').textContent = (c.kind === 'Y' ? 'Tarjeta amarilla' : c.kind === 'YY' ? 'Segunda amarilla · ¡Expulsado!' : '¡Tarjeta roja directa!') + (c.why ? ` · ${c.why}` : '') + ` · ${teamShort(tm)}`;
}
function cardFrame() {
  const c = pend && pend.card; if (!c) return;
  if (!c.shown && stT > 1.1) {
    c.shown = true; if (c.kind === 'Y' && c.e.yel) c.kind = 'YY'; if (c.kind === 'Y') c.e.yel = 1; { const so = statOf(c.e); if (so) { if (c.kind === 'Y') so.y++; else { so.r = 1; so.off = minute(); } } }
    REF.card.material.color.set(c.kind === 'Y' ? '#ffd400' : '#e8162b'); REF.card.visible = true; cardUI(c); say(c.kind === 'Y' ? 'yel' : 'red', { n: c.e.name }, 2);
    C.sfx.whistle(); if (c.kind !== 'Y') C.sfx.roar(c.e.team === 1 ? 0.7 : 0.3, 2.5, 900);
  }
  if (stT > 3.5) { REF.card.visible = false; $('pcard').hidden = true; if (c.kind !== 'Y') sendOff(c.e); st = 'stop'; stT = 0; pend.wait = 0.1; }
}
function sendOff(e) {
  const i = ents.indexOf(e); if (i < 0) return; ents.splice(i, 1); REC.length = 0;
  M.reds[e.team]++; e.act = null; e.goneZ = (e.z > 0 ? 1 : -1) * (HW + 5); gone.push(e);
  if (ball.owner === e) ball.owner = null; if (ball.target === e) ball.target = null; if (ball.noTouch === e) ball.noTouch = null;
  forTeam(e.team, () => { if (ctrl === e) { ctrl = null; setCtrl(nearestOf(ut, e.x, e.z, o => !o.gk)); } });
  C.toast(`${e.name} se va a la caseta · el ${e.team === 0 ? M.HT.name : M.AT.name} se queda con ${ents.filter(o => o.team === e.team).length}`);
}
function goneFrame(dt) {
  for (const g of gone) {
    if (!g.P.root.visible) continue;
    const dz = g.goneZ - g.z; if (Math.abs(dz) < 0.4) { g.P.root.visible = false; g.sh.visible = false; continue; }
    g.vx = 0; g.vz = Math.sign(dz) * 2.1; g.z += g.vz * dt; animate(g, dt);
  }
}
// ---------- VAR
function varUI(title, sub, mode) { const el = $('pvar'); el.hidden = false; el.className = mode; el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub; }
function startVAR(p) {
  st = 'var'; stT = 0; const k = p.var.kind;
  V = { p, t: 0, rep: null, dec: false, ph: -1 };
  ball.owner = null; ball.v.set(0, 0, 0); ring.visible = arrow.visible = false;
  varUI('REVISIÓN EN CURSO', { box: '¿Dentro o fuera del área?', dive: 'Posible penalti', red: 'Posible tarjeta roja', offside: 'Posible fuera de juego' }[k], 'check');
  if (k === 'offside') { if (p.var.d.n === ents.length) V.rep = { snap: p.var.d }; }
  else if (REC.length > 20 && REC[REC.length - 1].e.length === ents.length) {
    const t1 = Math.min(REC[REC.length - 1].t, p.incT + 0.9), t0 = Math.max(REC[0].t, p.incT - 2.2), f = REC.filter(r => r.t >= t0 && r.t <= t1);
    if (f.length > 8) V.rep = { f, t0, end: t1 - t0, t: 0 };
  }
  V.T1 = 1.9; V.T2 = V.T1 + (V.rep ? (V.rep.snap ? 3.6 : Math.min(6, V.rep.end / 0.4)) : 0); V.T3 = V.T2 + 3;
  if (C.sfx.roar) C.sfx.roar(0.2, 2, 700);
}
function decideVAR() {
  const p = V.p, k = p.var.kind; let title, sub, cheer = 0;
  if (k === 'box') {
    const pen = p.var.inBox; p.set = pen ? ['penalty', p.vt, dirOf(p.vt) * (HL - 11), 0] : ['free', p.vt, p.fx, p.fz];
    title = pen ? '¡PENALTI!' : 'FALTA FUERA DEL ÁREA'; sub = pen === p.var.onField ? 'Se mantiene la decisión del árbitro' : 'El VAR corrige al árbitro'; cheer = pen === (p.vt === 0) ? 1 : -1;
  } else if (k === 'dive') { title = 'NO ES PENALTI'; sub = `Amarilla a ${p.card.e.name} por simulación`; cheer = 1; }
  else if (k === 'red') {
    if (p.var.up) { p.card.kind = 'R'; p.card.why = 'Juego brusco grave'; title = 'TARJETA ROJA'; sub = `El VAR ve roja para ${p.card.e.name}`; cheer = p.card.e.team === 1 ? 1 : -1; }
    else { title = 'SE MANTIENE LA AMARILLA'; sub = 'No es para roja'; }
  } else {
    const d = p.var.d, off = d.margin > 0, cm = Math.max(1, Math.round(Math.abs(d.margin) * 100));
    if (off) { score[p.goal]--; scorers.pop(); p.set = ['free', 1 - p.goal, d.ax, d.az, 'Fuera de juego']; title = 'GOL ANULADO'; sub = `Fuera de juego de ${d.name} por ${cm} cm`; cheer = p.goal === 1 ? 1 : -1; }
    else { p.valid = true; title = 'GOL VÁLIDO'; sub = `${d.name} estaba en posición legal por ${cm} cm`; cheer = p.goal === 0 ? 1 : -1; }
  }
  varUI(title, sub, 'dec'); C.sfx.whistle();
  if (cheer > 0) { C.sfx.roar(0.8, 3, 950); crowdMat.userData.u.uExc.value = 0.9; } else if (cheer < 0 && C.sfx.pitos) C.sfx.pitos();
}
function endVAR() {
  $('pvar').hidden = true; $('cineui').hidden = true; OFFL.forEach(l => { l.visible = false; }); V = null; camSnap = true;
  const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380);
  const p = pend; if (!p) return kickoff(0);
  if (p.goal != null && p.valid) { pend = null; if (M.CFG.replays && startReplay()) return; return kickoff(1 - M.goalTeam); }
  st = 'stop'; stT = 0; p.wait = 0.15;
}
function skipVAR() { if (V && V.t < V.T2) V.t = V.T2; }
function varFrame(dt) {
  crowdMat.userData.u.uTime.value += dt; crowdMat.userData.u.uExc.value = Math.max(0, crowdMat.userData.u.uExc.value - dt * 0.15);
  for (const l of ledTex) l.t.offset.x += l.speed * dt;
  const v = V; v.t += dt; const t = v.t, ph = t < v.T1 ? 0 : t < v.T2 ? 1 : 2;
  if (ph !== v.ph) { v.ph = ph; camSnap = true; if (ph === 1) { $('cineui').hidden = false; $('cinelbl').textContent = 'VAR · REPETICIÓN'; } if (ph === 2) { $('cineui').hidden = true; OFFL.forEach(l => { l.visible = false; }); } }
  const { W, H } = C.size, port = W < H; cam.aspect = W / H; cam.fov = port ? 60 : 38; cam.updateProjectionMatrix();
  let rp = C.STAND;
  if (ph !== 1) {
    for (const e of ents) { e.vx = e.vz = 0; if (e.act) { e.act.t += dt; if (e.act.t > e.act.dur) e.act = null; } animate(e, dt); }
    if (ph === 0) rp = EAR; else { if (!v.dec) { v.dec = true; decideVAR(); } rp = tvPose(t - v.T2); }
    const s = port ? 1.6 : 1; _cp.set(REF.x + 3.1 * s, 2.0, REF.z + 4.4 * s); _cl.set(REF.x, 1.45, REF.z);
    REF.P.face.rotation.y = Math.atan2(_cp.x - REF.x, _cp.z - REF.z);
  } else if (v.rep.snap) { // imagen congelada del pase con las dos líneas
    const d = v.rep.snap; ents.forEach((e, i) => { const q = d.snap[i]; e.x = q[0]; e.z = q[1]; e.face = q[2]; e.vx = e.vz = 0; e.act = null; animate(e, 0); });
    ball.p.set(d.b[0], d.b[1], d.b[2]);
    const u = clamp((t - v.T1) / 1.2, 0, 1); OFFL[0].position.x = d.ax; OFFL[1].position.x = d.lx; OFFL[0].visible = u > 0.3; OFFL[1].visible = u > 0.6;
    const mx = (d.ax + d.lx) / 2, sz = d.az > 0 ? -1 : 1; _cp.set(mx - dirOf(d.team) * 2, port ? 16 : 11, d.az + sz * (port ? 26 : 20)); _cl.set(mx, 0, d.az);
  } else { // repetición a cámara lenta del choque
    const r = v.rep; r.t = Math.min(r.end, (t - v.T1) * 0.4); const T0 = r.t0 + r.t; let fr = r.f[0]; for (const q of r.f) { if (q.t > T0) break; fr = q; }
    ents.forEach((e, i) => { const d = fr.e[i]; e.x = d[0]; e.z = d[1]; e.vx = d[2]; e.vz = d[3]; e.face = d[4]; e.ph = d[5]; e.act = d[6] ? Object.assign({}, d[6]) : null; animate(e, 0); });
    ball.p.set(fr.b[0], fr.b[1], fr.b[2]); ballM.quaternion.copy(fr.q);
    const fx = v.p.fx != null ? v.p.fx : ball.p.x, fz = v.p.fz != null ? v.p.fz : ball.p.z; _cp.set(fx - 2, 2.6, fz + (port ? 11 : 8.5)); _cl.set(fx, 0.8, fz);
  }
  C.apply(REF.P, rp); REF.P.root.position.set(REF.x, 0.975, REF.z); REF.sh.position.set(REF.x, 0.015, REF.z);
  ballM.position.copy(ball.p); ballSh.position.set(ball.p.x, 0.012, ball.p.z);
  const k = camSnap ? 1 : 1 - Math.exp(-dt * 3); camSnap = false; camP.lerp(_cp, k); camL.lerp(_cl, k); cam.position.copy(camP); cam.lookAt(camL);
  if (t > v.T3) endVAR();
  hud(); render();
}

// ---------------------------------------------------------------- animación
const SLIDE = C.pose({ y: 0.42, sp: [-0.55, 0, 0], nk: [-0.3, 0, 0], ls: [-0.4, 0, 0.9], rs: [-0.4, 0, -0.9], le: [-0.3, 0, 0], re: [-0.3, 0, 0], lh: [-1.45, 0, 0.1], lk: [0.15, 0, 0], la: [0.4, 0, 0], rh: [-0.6, 0, -0.1], rk: [1.6, 0, 0], ra: [0, 0, 0] });
const THROW = C.pose({ y: 0.975, sp: [-0.25, 0, 0], ls: [-2.9, 0, 0.25], rs: [-2.9, 0, -0.25], le: [-1.3, 0, 0], re: [-1.3, 0, 0] });
function animate(e, dt) {
  const R = e.P, sp = Math.hypot(e.vx, e.vz); let p, y = 0, tilt = [0, 0, 0];
  if (sp > 0.3 && !(e.act && e.act.type === 'slide')) e.face = lerpAng(e.face, Math.atan2(e.vx, e.vz), 1 - Math.exp(-dt * (isHuman(e) ? 14 : 8)));
  if (st === 'goal' && M.cel) {
    if (M.cel.e === e) { const c = C.celPose(M.cel.c, Math.max(0, stT - 1.1)); p = stT < 1.1 ? C.gait(e.ph, 1) : c.p; y = c.dy || 0; tilt[0] = c.flip || 0; if (stT > 1.1) R.face.rotation.y = e.face + (c.spin || 0); }
    else if (e.team === M.cel.e.team) p = sp > 0.5 ? C.gait(e.ph, Math.min(1, sp / 7)) : C.CHEER;
    else p = sp > 0.5 ? C.gait(e.ph, Math.min(1, sp / 7)) : C.SAD;
  } else if (e.act && e.act.type === 'kick') {
    const t = e.act.t, f = e.act.foot > 0 ? x => x : C.mirror, run = C.gait(e.ph, Math.min(1, sp / 7));
    p = t < 0.08 ? C.mix(run, f(C.K0), t / 0.08) : t < 0.16 ? C.mix(f(C.K0), f(C.K1), (t - 0.08) / 0.08) : t < 0.32 ? C.mix(f(C.K1), f(C.K2), (t - 0.16) / 0.16) : C.mix(f(C.K2), run, Math.min(1, (t - 0.32) / 0.18));
  } else if (e.act && e.act.type === 'slide') { p = SLIDE; tilt[0] = -0.25; }
  else if (e.act && e.act.type === 'fall') {
    const a = e.act, t = a.t, D = a.dur, lie = D - 0.45, dn = Math.min(1, t / 0.25), up = clamp((t - lie) / 0.45, 0, 1), k = dn * (1 - up);
    if (a.hurt) { const L = t < 0.3 ? C.LIE : C.mix(C.LIE, HURT(t), Math.min(1, (t - 0.3) / 0.3)); p = up > 0 ? C.mix(L, C.STAND, up) : L; tilt[0] = -1.35 * k; y = 0.12 * k; }
    else { p = up > 0 ? C.mix(C.LIE, C.STAND, up) : C.LIE; tilt[0] = -1.35 * k; y = 0.12 * k; }
  }
  else if (e.act && e.act.type === 'trip') { const w = Math.sin(Math.PI * Math.min(1, e.act.t / e.act.dur)); p = C.mix(C.gait(e.ph, Math.min(1, sp / 7)), TRIP, w); tilt[0] = -0.45 * w; }
  else if (e.act && e.act.type === 'dive') {
    const a = e.act, t = a.t, u = smooth(Math.min(1, t / 0.32)), side = a.side * dirOf(e.team);
    e.z = lerp(a.z0, a.z1, u); p = C.DIVE; tilt[2] = (t < 0.7 ? -side * Math.min(1, t / 0.25) : -side * (1 - Math.min(1, (t - 0.7) / 0.35))) * 1.35;
    y = Math.sin(Math.min(1, t / 0.5) * Math.PI) * Math.max(0, a.y - 0.6) * 0.6;
    R.face.rotation.y = dirOf(e.team) > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else if (st === 'set' && setp && setp.taker === e && setp.type === 'throw') p = THROW;
  else if (e.gk) { p = sp > 0.6 ? C.gait(e.ph, Math.min(1, sp / 6)) : C.READY; }
  else p = sp > 0.35 ? C.gait(e.ph, Math.min(1, sp / 7.5)) : C.mix(C.STAND, C.READY, 0.15);
  e.ph += dt * Math.max(sp, 0.5) * 1.9;
  C.apply(R, p);
  // carrera más natural: inclinación al acelerar, frenar y girar, cabeza hacia el balón y respiración en parado
  if (dt > 0) {
    const kk = 1 - Math.exp(-dt * 6), ax = clamp((e.vx - (e.pvx ?? e.vx)) / dt, -30, 30), az = clamp((e.vz - (e.pvz ?? e.vz)) / dt, -30, 30); e.pvx = e.vx; e.pvz = e.vz;
    e.ax = lerp(e.ax || 0, ax, kk); e.az = lerp(e.az || 0, az, kk);
    const loco = !e.act && !(st === 'goal' && M.cel), f = Math.min(1, sp / 7.5);
    let lx = 0, lz = 0;
    if (loco && sp > 0.1) { lx = e.vx / sp * 0.075 * f + e.ax * 0.007; lz = e.vz / sp * 0.075 * f + e.az * 0.007; const m = Math.hypot(lx, lz); if (m > 0.26) { lx *= 0.26 / m; lz *= 0.26 / m; } }
    e.lx = lerp(e.lx || 0, lx, kk); e.lz = lerp(e.lz || 0, lz, kk);
  }
  if (!e.act) { tilt[0] += e.lz || 0; tilt[2] -= e.lx || 0; }
  if (!e.act && (st === 'live' || st === 'set' || st === 'kickoff' || st === 'stop')) { let a = Math.atan2(ball.p.x - e.x, ball.p.z - e.z) - e.face; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; e.look = lerp(e.look || 0, clamp(a, -1.1, 1.1) * 0.75, 1 - Math.exp(-dt * 5)); R.neck.rotation.y += e.look; }
  if (!e.act && sp < 0.35) { const br = Math.sin(performance.now() / 1000 * 2.3 + e.i * 1.7 + e.team * 2.1); R.spine.rotation.x += br * 0.022; R.L.s.rotation.z += br * 0.03; R.R.s.rotation.z -= br * 0.03; }
  R.root.position.set(e.x, p.y + y + (e.wallT > 0 && e.jumpT > 0 ? Math.max(0, Math.sin(Math.min(1, e.jumpT / 0.55) * Math.PI)) * 0.45 : 0), e.z);
  if (!(e.act && e.act.type === 'dive') && !(st === 'goal' && M.cel && M.cel.e === e && stT > 1.1)) R.face.rotation.y = e.face;
  R.tilt.rotation.set(tilt[0], 0, tilt[2]);
  e.sh.position.set(e.x, 0.015, e.z);
}
function lerpAng(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }

// ---------------------------------------------------------------- bucle
const _q = new T.Quaternion(), _ax = new T.Vector3(), UP = new T.Vector3(0, 1, 0), _cp = new T.Vector3(), _cl = new T.Vector3();
let camP = new T.Vector3(0, 30, 50), camL = new T.Vector3();
function frame(dt) {
  if (!M.active) return;
  if (M.train) return trainFrame(dt);
  stT += dt; msgT -= dt;
  if (st === 'intro') return introFrame(dt);
  if (st === 'replay') return replayFrame(dt);
  if (st === 'var') return varFrame(dt);
  crowdMat.userData.u.uTime.value += dt; crowdMat.userData.u.uExc.value = Math.max(0, crowdMat.userData.u.uExc.value - dt * 0.15);
  if (st === 'live') {
    clock += dt;
    const half1 = DUR() / 2;
    if (half === 1 && clock >= half1) { half = 2; C.sfx.whistle(); setTimeout(() => C.sfx.whistle(), 400); C.present({ top: `Descanso · ${M.TOUR.name}`, a: M.HT, b: M.AT, sub: `${M.HT.short} ${score[0]} – ${score[1]} ${M.AT.short}`, ms: 3000 }); if (C.music) C.music.sting('half'); say('half', null, 2); st = 'break'; stT = 0; }
    else if (clock >= DUR()) return finish();
  }
  if (st === 'break' && stT > 3.4) { C.hidePresent(); kickoff(1); }
  if (st === 'goal' && stT > 4.2 && M.goalVar) { const d = M.goalVar; M.goalVar = null; M.cel = null; pend = { var: { kind: 'offside', d }, varDone: true, goal: M.goalTeam }; startVAR(pend); return varFrame(0); }
  if (st === 'goal' && stT > 4.2) { crowdMat.userData.u.uExc.value = 0.2; M.cel = null; if (M.CFG.replays && startReplay()) return replayFrame(0); kickoff(1 - M.goalTeam); }
  if (M.saveRP && recT >= M.saveRP.t && (st === 'live' || st === 'set') && startSaveReplay()) return replayFrame(0);
  if (st === 'set') { setp.t += dt; const ai = !isHumanTeam(setp.taker.team) || setp.taker.gk; if ((ai && setp.t > (setp.wall && isHumanTeam(1 - setp.team) ? 3.4 : 1.4)) || (!ai && setp.t > 12)) takeSet(); }
  if (st === 'stop' && pend && stT > (pend.wait || 1.2)) nextStep();
  if (st === 'card') cardFrame();
  computeOffLines();
  if (st === 'live') { const o = ball.owner; if (o && o.team === 1 && !o.gk && !isHuman(o) && clock - M.diveT > 50 && Math.sign(o.x) === dirOf(1) && Math.abs(o.x) > BOX_X + 1 && Math.abs(o.z) < BOX_Z - 1) { const d = nearestOf(0, o.x, o.z, e => !e.gk); if (d && Math.hypot(d.x - o.x, d.z - o.z) < 1.7 && Math.random() < dt * 0.22) simDive(o); } }
  if (st === 'live' && (comT += dt) > 26) { comT = 0; if (performance.now() - comLast > 9000) { const o = ball.owner; say('idle', { t: o ? (o.team === 0 ? M.HT.short : M.AT.short) : M.HT.short }, 0.5); } }
  // entrada del usuario
  userUpdate(dt); if (H2) useHuman(H2, () => userUpdate(dt));
  updateAI(dt);
  // movimiento, acciones, colisiones
  if (st === 'live') aiSubs(dt);
  for (const e of ents) {
    if (e.stun > 0) e.stun -= dt;
    if (e.recv > 0) e.recv -= dt;
    if (e.feint > 0) e.feint -= dt;
    if (st === 'live') { const v = Math.hypot(e.vx, e.vz); e.sta = Math.max(5, (e.sta == null ? 100 : e.sta) - dt * (32 / DUR()) * (0.3 + v / 7 + (isHuman(e) && btn.sprint ? 0.55 : 0)) * (e.gk ? 0.2 : 1) * PRS(e.team)); e.spd = (e.spd0 || e.spd) * (0.8 + 0.2 * e.sta / 100); }
    if (e.act) { e.act.t += dt; if (e.act.type === 'slide') { const f = Math.exp(-dt * 2.6); e.vx *= f; e.vz *= f; slideHits(e); } if (e.act.t > e.act.dur) e.act = null; }
    if (e.act && e.act.type === 'dive') { e.vx = e.vz = 0; }
    if (e.act && e.act.type === 'fall') { e.vx *= 0.9; e.vz *= 0.9; }
    if (e.act && e.act.type === 'trip') { e.vx *= 0.96; e.vz *= 0.96; }
    if (st === 'card' && pend && pend.card && e === pend.card.e) { e.vx = e.vz = 0; e.face = Math.atan2(REF.x - e.x, REF.z - e.z); }
    if (st === 'goal' && e.act && e.act.type !== 'kick') e.act = null;
    if (st === 'goal' && M.cel) { const c = M.cel.e; if (e === c) { if (stT < 1.1) { e.vx = Math.sin(e.face) * 5; e.vz = Math.cos(e.face) * 5; } else e.vx = e.vz = 0; } else if (e.team === c.team && !e.gk) moveTo(e, c.x - Math.sin(e.i) * 1.5, c.z - Math.cos(e.i) * 1.5, 6, dt); else e.vx = e.vz = 0; }
    e.x += e.vx * dt; e.z += e.vz * dt;
    e.x = clamp(e.x, -HL - 3, HL + 3); e.z = clamp(e.z, -HW - 2.5, HW + 2.5);
  }
  for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) { const a = ents[i], b = ents[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.7 && d > 1e-4) { const k = (0.7 - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
  for (let i = 0; i < 3; i++) { stepBall(dt / 3); if (st === 'live') pickups(); }
  // árbitro siguiendo la jugada
  const rc = st === 'card' && pend && pend.card ? pend.card.e : null;
  if (rc) { REF.x = lerp(REF.x, rc.x + 1.3, 1 - Math.exp(-dt * 2.6)); REF.z = lerp(REF.z, rc.z + 1.1, 1 - Math.exp(-dt * 2.6)); }
  else { REF.x = lerp(REF.x, ball.p.x * 0.85, 1 - Math.exp(-dt * 0.9)); REF.z = lerp(REF.z, clamp(ball.p.z - 9, -HW + 4, HW - 4), 1 - Math.exp(-dt * 0.9)); }
  const rv = Math.hypot(REF.x - REF.P.root.position.x, REF.z - REF.P.root.position.z) / Math.max(dt, 1e-3); REF.ph += dt * Math.max(rv, 0.5) * 1.9;
  C.apply(REF.P, rc && stT > 1.1 ? CARDUP : rv > 0.4 ? C.gait(REF.ph, Math.min(1, rv / 6)) : C.STAND); REF.P.root.position.set(REF.x, 0.975, REF.z); REF.P.face.rotation.y = rc ? Math.atan2(rc.x - REF.x, rc.z - REF.z) : Math.atan2(ball.p.x - REF.x, ball.p.z - REF.z);
  goneFrame(dt); REF.sh.position.set(REF.x, 0.015, REF.z);
  for (const e of ents) animate(e, dt);
  // grabación de los últimos segundos (para la repetición de los goles)
  if (st === 'live' || st === 'set' || (st === 'stop' && stT < 1.2) || (st === 'goal' && stT < 1.2)) {
    recT += dt; REC.push({ t: recT, b: [ball.p.x, ball.p.y, ball.p.z], q: ballM.quaternion.clone(), e: ents.map(e => [e.x, e.z, e.vx, e.vz, e.face, e.ph, e.act ? Object.assign({}, e.act) : null]) });
    while (REC.length && REC[0].t < recT - 6) REC.shift();
  }
  // balón
  ballM.position.copy(ball.p); const bsp = ball.v.length();
  if (bsp > 0.05) { _ax.crossVectors(UP, ball.v).normalize(); _q.setFromAxisAngle(_ax, bsp / BR * dt * 0.5); ballM.quaternion.premultiply(_q); }
  ballSh.position.set(ball.p.x, 0.012, ball.p.z); ballSh.scale.setScalar(0.45 + Math.min(1, ball.p.y * 0.1));
  // indicador del jugador controlado
  if (ctrl) { ring.visible = true; arrow.visible = false; ring.position.set(ctrl.x, 0.03, ctrl.z); arrow.position.set(ctrl.x, 2.45 + Math.sin(performance.now() / 180) * 0.08, ctrl.z); arrow.rotation.y += dt * 3; }
  for (const l of ledTex) l.t.offset.x += l.speed * dt;
  // ambiente
  if (C.A.ctx && C.AU.crowd) { C.AU.crowd.gain.setTargetAtTime(1, C.A.ctx.currentTime, 0.4); if (Math.random() < dt * 0.06) C.fans.idle(); }
  camera(dt); hud(); render();
}
function introFrame(dt) {
  crowdMat.userData.u.uTime.value += dt; crowdMat.userData.u.uExc.value = 0.55;
  for (const e of ents) { const R = e.P, sw = Math.sin(stT * 1.3 + e.i + e.team * 3) * 0.04, p = C.mix(C.STAND, C.CHEER, stT > 6.4 && e.team === 0 ? 0.6 + 0.4 * Math.sin(stT * 8 + e.i) : 0); p.sp = [0.03, sw, 0]; C.apply(R, p); R.root.position.set(e.x, p.y, e.z); R.face.rotation.y = 0; R.tilt.rotation.set(0, 0, 0); e.sh.position.set(e.x, 0.015, e.z); }
  C.apply(REF.P, C.STAND); REF.P.root.position.set(0, 0.975, 3); REF.P.face.rotation.y = 0; REF.sh.position.set(0, 0.015, 3);
  ballM.position.copy(ball.p); ballSh.position.set(ball.p.x, 0.012, ball.p.z); ring.visible = arrow.visible = false;
  for (const l of ledTex) l.t.offset.x += l.speed * dt;
  const { W, H } = C.size; cam.aspect = W / H; cam.fov = W < H ? 60 : 38; cam.updateProjectionMatrix();
  if (stT < 4.3) { const a = -0.9 + stT * 0.16; cam.position.set(Math.sin(a) * 58, 26 - stT * 2.2, Math.cos(a) * 58); cam.lookAt(0, 0, 0); }
  else { const u = smooth(Math.min(1, (stT - 4.3) / 5)); const x = lerp(-13, 13, u); cam.position.set(x - 1.5, 1.75, 3 + (W < H ? 7.5 : 5.2)); cam.lookAt(x + 0.8, 1.35, 3); }
  if (stT > 9.6) endIntro();
  hud(); render();
}
function saveReplayMark(e, sp) {
  if (sp < 14 || NET.role || !M.CFG.replays || clock - M.saveRPt < 45) return;
  M.saveRP = { t: recT + 0.7, e };
}
function startSaveReplay() {
  const sv = M.saveRP; M.saveRP = null; M.saveRPt = clock;
  if (REC.length < 30) return false;
  const last = REC[REC.length - 1], t0 = Math.max(REC[0].t, last.t - 3.2);
  RP = { f: REC.filter(r => r.t >= t0), t0, t: 0, end: last.t - t0, s: Math.sign(sv.e.x) || 1, save: true, snap: { fr: last, v: ball.v.clone(), owner: ball.owner, st } };
  st = 'replay'; stT = 0; ring.visible = arrow.visible = false;
  $('cineui').hidden = false; $('cinelbl').textContent = 'REPETICIÓN · PARADA';
  const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380); camSnap = true;
  return true;
}
function startReplay() {
  if (REC.length < 30) return false;
  const gT = REC[REC.length - 1].t - 1.2, t0 = Math.max(REC[0].t, gT - 3.4);
  RP = { f: REC.filter(r => r.t >= t0).map(r => r), t0, t: 0, end: REC[REC.length - 1].t - t0, s: M.goalTeam === 0 ? 1 : -1 };
  st = 'replay'; stT = 0; ring.visible = arrow.visible = false;
  $('cineui').hidden = false; $('cinelbl').textContent = 'REPETICIÓN';
  const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380); camSnap = true;
  return true;
}
function endReplay() {
  if (st !== 'replay') return; $('cineui').hidden = true; const sn = RP && RP.snap; if (RP && RP.rec) { try { RP.rec.stop(); } catch (e) { } C.toast('Preparando el vídeo…'); } RP = null; { const cl = $('pClip'); if (cl) cl.hidden = true; }
  const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 380); camSnap = true;
  if (sn) { // vuelve a la jugada justo donde se quedó
    const fr = sn.fr; ents.forEach((e, i) => { const d = fr.e[i]; if (!d) return; e.x = d[0]; e.z = d[1]; e.vx = d[2]; e.vz = d[3]; e.face = d[4]; e.ph = d[5]; e.act = d[6] ? Object.assign({}, d[6]) : null; });
    ball.p.set(fr.b[0], fr.b[1], fr.b[2]); ball.v.copy(sn.v); ball.owner = sn.owner; ballM.quaternion.copy(fr.q); st = sn.st === 'replay' ? 'live' : sn.st; stT = 0; return;
  }
  kickoff(1 - M.goalTeam);
}
function replayFrame(dt) {
  crowdMat.userData.u.uTime.value += dt;
  RP.t += dt * 0.55; if (RP.t >= RP.end) return endReplay(); if ((RP.u3 = RP.t / RP.end) > 0.68 && !RP.a3) { RP.a3 = 1; camSnap = true; }
  const T0 = RP.t0 + RP.t; let fr = RP.f[0]; for (const r of RP.f) { if (r.t > T0) break; fr = r; }
  ents.forEach((e, i) => { const d = fr.e[i]; e.x = d[0]; e.z = d[1]; e.vx = d[2]; e.vz = d[3]; e.face = d[4]; e.ph = d[5]; e.act = d[6] ? Object.assign({}, d[6]) : null; animate(e, 0); });
  ball.p.set(fr.b[0], fr.b[1], fr.b[2]); ballM.position.copy(ball.p); ballM.quaternion.copy(fr.q); ballSh.position.set(ball.p.x, 0.012, ball.p.z);
  const u = RP.t / RP.end, s = RP.s;
  if (u < 0.38) { _cp.set(ball.p.x - s * 7, 2.4, ball.p.z + 10); _cl.set(ball.p.x + s * 2, 0.9, ball.p.z); }
  else if (u < 0.68) { if (!RP.a2) { RP.a2 = 1; camSnap = true; } _cp.set(ball.p.x - s * 11, 8.5, ball.p.z * 0.6 - 6); _cl.set(ball.p.x + s * 3, 0.6, ball.p.z); }
  else { _cp.set(s * (HL + 6.5), 2.3, ball.p.z * 0.25 + 1.5); _cl.set(ball.p.x, 1, ball.p.z); }
  const { W, H } = C.size; cam.aspect = W / H; cam.fov = W < H ? 62 : 40; cam.updateProjectionMatrix();
  const k = camSnap ? 1 : 1 - Math.exp(-dt * 4); camSnap = false; camP.lerp(_cp, k); camL.lerp(_cl, k); cam.position.copy(camP); cam.lookAt(camL);
  hud(); render();
}
const CAMS = { tv: '📺 Tele', jug: '🏃 Jugador', aerea: '🛰️ Aérea', lat: '🎥 Lateral' }, CAMM = { m: (() => { try { return localStorage.getItem('parada-cam') || 'tv'; } catch (e) { return 'tv'; } })() };
if (!CAMS[CAMM.m]) CAMM.m = 'tv';
function cycleCam() { const k = Object.keys(CAMS); CAMM.m = k[(k.indexOf(CAMM.m) + 1) % k.length]; try { localStorage.setItem('parada-cam', CAMM.m); } catch (e) { } camSnap = true; C.toast('Cámara: ' + CAMS[CAMM.m]); const b = $('pCam'); if (b) b.textContent = CAMS[CAMM.m].split(' ')[0]; }
function camera(dt) {
  const { W, H } = C.size, asp = W / H; cam.aspect = asp;
  const port = asp < 1;
  cam.fov = (port ? 62 : asp < 1.5 ? 40 : 34) + (CAMM.m === 'jug' ? 12 : CAMM.m === 'lat' ? 8 : 0); cam.updateProjectionMatrix();
  let tx = clamp(ball.p.x, -HL + (port ? 8 : 18), HL - (port ? 8 : 18)), tz = ball.p.z, tv = false;
  if (st === 'stop' && pend && pend.fx != null) { const s = port ? 1.8 : 1; _cp.set(pend.fx - 3.5 * s, 3.2 + (port ? 2 : 0), pend.fz + 7.5 * s); _cl.set(pend.fx, 0.5, pend.fz); }
  else if (st === 'card' && pend && pend.card) { const o = pend.card.e, mx = (o.x + REF.x) / 2, mz = (o.z + REF.z) / 2, s = port ? 1.7 : 1; _cp.set(mx + 3.4 * s, 2.3 + (port ? 1 : 0), mz + 5.4 * s); _cl.set(mx, 1.35, mz); }
  else if (st === 'goal' && M.cel && stT > 0.8) { const e = M.cel.e; _cp.set(e.x + 3, 2.2, e.z + 7); _cl.set(e.x, 1.2, e.z); }
  else if (CAMM.m === 'jug' && ctrl && st !== 'replay') { const s = dirOf(ut), fx = ctrl.x, fz = ctrl.z; _cp.set(fx - s * (port ? 13 : 11.5), port ? 9 : 7, fz * 0.88); _cl.set(fx + s * 9, 0.4, fz * 0.96); }
  else if (CAMM.m === 'aerea') { const bx = clamp(ball.p.x, -HL + (port ? 14 : 22), HL - (port ? 14 : 22)), bz = clamp(tz * 0.6, -HW + 12, HW - 12); _cp.set(bx, port ? 78 : 58, bz + 9); _cl.set(bx, 0, bz); }
  else if (CAMM.m === 'lat') { const bx = clamp(ball.p.x, -HL + 5, HL - 5); _cp.set(bx * 0.75, port ? 14 : 8.5, HW + (port ? 22 : 15)); _cl.set(bx, 0.6, clamp(tz * 0.6, -HW + 6, HW - 6)); }
  else if (port) { const cx = clamp(ball.p.x, -HL + 14, HL - 10), cz = clamp(tz, -HW + 9, HW - 9); _cp.set(cx - 25, 27, cz); _cl.set(cx + 9, 0, cz); }
  else { tv = true; const bx = clamp(ball.p.x, -HL + 6, HL - 6); _cp.set(bx * 0.42, 22.5, HW + 25); _cl.set(bx, 0, tz * 0.8 - 1.5); }
  const k = camSnap ? 1 : 1 - Math.exp(-dt * (st === 'goal' ? 2.2 : 3.2)); camSnap = false; camP.lerp(_cp, k); camL.lerp(_cl, k);
  cam.position.copy(camP); cam.lookAt(camL);
  if (tv && CAMM.m === 'tv') { const d = camP.distanceTo(camL), hw = 21, vf = 2 * Math.atan(Math.tan(Math.atan(hw / d)) / asp) * 180 / Math.PI; tvFov = tvFov ? lerp(tvFov, clamp(vf, 16, 40), 1 - Math.exp(-dt * 2)) : vf; cam.fov = tvFov; cam.updateProjectionMatrix(); } else tvFov = 0;
}
let tvFov = 0, netT = 0;
function render() {
  const now = performance.now(), ndt = netT ? Math.min(0.1, (now - netT) / 1000) : 0; netT = now; netFrame(ndt * (window.__paradaSpeed || 1)); wxFrame(ndt);
  const s = build.sun; if (s) { const q = build.sunQ, fx = Math.round(camL.x / q) * q, fz = Math.round(camL.z / q) * q; s.target.position.set(fx, 0, fz); s.position.set(fx - 40, 70, fz + 30); }
  const P = C.POST;
  if (P) P.render(scene, cam); else { C.renderer.setRenderTarget(null); C.renderer.render(scene, cam); }
}
const _tv = new T.Vector3();
// botones de contexto: jugadas ensayadas, colocar la barrera, cámara, vídeo y chat
let xKey = '';
function xtraUI() {
  const el = $('pxtra'); if (!el) return; let k = '', h = '';
  if (st === 'set' && setp && NET.role !== 'guest') {
    if (setp.taker === ctrl && isHumanTeam(setp.team) && (setp.type === 'corner' || setp.type === 'free')) {
      const opts = setp.type === 'corner' ? [['cerca', '1.er palo'], ['lejos', '2.º palo'], ['borde', 'Al borde'], ['corto', 'En corto']] : [['area', 'Al área'], ['corto', 'En corto']];
      k = 'p' + setp.type + !!setp.wall; h = `<span>${setp.wall ? 'Falta directa: dispara (Tiro o Rosca) y pasará por encima de la barrera · o' : 'Jugada ensayada'}:</span>` + opts.map(([v, n]) => `<button type="button" data-x="play" data-v="${v}">${n}</button>`).join('');
    } else if (setp.wall && isHumanTeam(1 - setp.team) && !isHumanTeam(setp.team)) { k = 'w'; h = '<span>Coloca la barrera:</span><button type="button" data-x="wall" data-v="-0.5">◀</button><button type="button" data-x="wall" data-v="0.5">▶</button>'; }
  }
  if (k !== xKey) { xKey = k; el.innerHTML = h; el.hidden = !h; }
  const cl = $('pClip'); if (cl) cl.hidden = !(st === 'replay' && RP && !RP.rec && window.MediaRecorder && C.renderer && C.renderer.domElement.captureStream);
}
function xtraClick(ev) {
  const b = ev.target.closest('[data-x]'); if (!b) return; ev.stopPropagation(); ev.preventDefault();
  if (b.dataset.x === 'play') setPlay(b.dataset.v); else if (b.dataset.x === 'wall') shiftWall(+b.dataset.v);
}
// vídeo de la repetición para compartir
function clip() {
  if (!RP || RP.rec || !window.MediaRecorder) return;
  let stream; try { stream = C.renderer.domElement.captureStream(30); } catch (e) { return C.toast('Este navegador no puede grabar vídeo.'); }
  const mt = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  let mr; try { mr = new MediaRecorder(stream, mt ? { mimeType: mt, videoBitsPerSecond: 4e6 } : undefined); } catch (e) { return C.toast('Este navegador no puede grabar vídeo.'); }
  const ch = []; mr.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
  mr.onstop = () => { const type = mr.mimeType || mt || 'video/webm', blob = new Blob(ch, { type }); stream.getTracks().forEach(t => t.stop()); shareClip(blob, type.includes('mp4') ? 'mp4' : 'webm'); };
  RP.rec = mr; RP.t = 0; RP.a3 = 0; camSnap = true; mr.start(); $('cinelbl').textContent = '● GRABANDO'; C.toast('Grabando la repetición…');
}
async function shareClip(blob, ext) {
  const name = `parada-jugada-${Date.now()}.${ext}`, file = new File([blob], name, { type: blob.type });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Mi jugada en PARADA', text: '¡Mira esta jugada!' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
  C.toast('Vídeo guardado en tus descargas 🎬');
}
// chat rápido en los partidos online: solo frases de la lista (se envía el número)
const CHAT = ['¡Buen partido!', '¡Golazo!', '¡Qué parada!', 'Uf, por poco', '¡Vamos!', 'Jajaja', 'Mala suerte', '¡Revancha!', 'GG 🤝', '😂', '😮', '🔥', '👏', '😭', '⚽'];
function chatShow(i, mine) {
  const m = CHAT[i]; if (!m) return; const el = $('pchatLog'); if (!el) return;
  const d = document.createElement('div'); d.className = mine ? 'me' : 'op'; d.textContent = (mine ? 'Tú: ' : 'Rival: ') + m; el.appendChild(d);
  while (el.children.length > 3) el.firstChild.remove(); setTimeout(() => d.remove(), 4200); if (!mine) C.sfx.kick && 0;
}
function chatSend(i) { if (!NET.role) return; NET.send({ t: 'chat', i }); chatShow(i, true); $('pchatBox').hidden = true; }
function hud() {
  xtraUI();
  const min = Math.min(90, Math.floor(clock / DUR() * 90));
  $('psbH').textContent = M.HT.short + (M.reds && M.reds[0] ? ' ' + '🟥'.repeat(M.reds[0]) : ''); $('psbA').textContent = (M.reds && M.reds[1] ? '🟥'.repeat(M.reds[1]) + ' ' : '') + M.AT.short; { const sc = `${score[0]} – ${score[1]}`, el = $('psbS'); if (el.textContent !== sc) { el.textContent = sc; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } $('psbT').textContent = `${min}'`;
  const have = ctrl && (ball.owner === ctrl || (st === 'set' && setp && setp.taker === ctrl));
  if (window.CONTROLS) CONTROLS.ctx(have, st === 'set' && setp && setp.type === 'throw');
  else { $('pbPass').textContent = have ? (st === 'set' && setp.type === 'throw' ? 'Sacar' : 'Pase') : 'Cambiar'; $('pbShoot').textContent = have ? 'Tiro' : 'Entrada'; }
  $('pctrl').textContent = ctrl ? `${ctrl.num} · ${ctrl.name} · ⚡${Math.round(ctrl.sta == null ? 100 : ctrl.sta)}` : '';
  const tg = $('ptag');
  if (ctrl && (st === 'live' || st === 'set')) { _tv.set(ctrl.x, 2.45, ctrl.z).project(cam); const { W, H } = C.size; tg.hidden = false; tg.style.transform = `translate(${((_tv.x + 1) / 2 * W).toFixed(1)}px,${((1 - _tv.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`; const tx = `${ctrl.num} ${ctrl.name.split(' ').slice(-1)[0].toUpperCase()}`; if (tg.dataset.t !== tx) { tg.dataset.t = tx; tg.firstChild.textContent = tx; } tg.classList.toggle('ball', !!have); }
  else tg.hidden = true;
  const showPow = charging && have; $('pow').classList.toggle('on', showPow); if (showPow) { $('powFill').style.width = (charge * 100).toFixed(1) + '%'; $('pow').classList.toggle('hot', charge > 0.88); }
}
function finish() {
  st = 'end'; C.sfx.whistle(); setTimeout(() => C.sfx.whistle(), 350); setTimeout(() => C.sfx.whistle(), 700);
  C.show('FINAL DEL PARTIDO', score[0] > score[1] ? 'win' : 'out', `${M.HT.name} ${score[0]}–${score[1]} ${M.AT.name}`, 2600); say('end', null, 3);
  if (!NET.role && score[0] > score[1] && (M.wx === 'lluvia' || M.wx === 'nieve') && window.CUENTA && CUENTA.hit) CUENTA.hit('lluvia');
  const tot = posT[0] + posT[1] || 1, res = { reds: M.reds.slice(), ga: score[0], gb: score[1], scorers: scorers.slice(), shots: shots.slice(), pos: Math.round(posT[0] / tot * 100) };
  if (M.proE) res.pro = Object.assign({ min: 90 }, M.proSt);
  if (NET.role) { const friendly = !NET.ctx, meI = NET.role === 'host' ? 0 : 1, dg = score[meI] - score[1 - meI]; if (window.ONLINE && ONLINE.addPts) ONLINE.addPts(dg > 0 ? 3 : dg === 0 ? 1 : 0, dg > 0 ? 'win' : ''); if (window.CUENTA) { const me = NET.role === 'host' ? 0 : 1; CUENTA.record({ mode: 'online', gf: score[me], ga: score[1 - me], vs: NET.opp }); } if (NET.ctx && NET.ctx.ranked && window.RANKED) { try { RANKED.result(NET.ctx, score[NET.role === 'host' ? 0 : 1], score[NET.role === 'host' ? 1 : 0]); } catch (e) { } NET.ctx = null; } else if (NET.ctx && window.TORNEO) { try { TORNEO.result(NET.ctx, score[NET.role === 'host' ? 0 : 1], score[NET.role === 'host' ? 1 : 0], NET.opp); } catch (e) { } NET.ctx = null; } if (NET.role === 'host') NET.send({ t: 'end', sc: score }); const remM = M._m; setTimeout(() => { stop(); if (friendly && NET.role) remOffer(remM); else { NET.close(); C.toMenu(); } }, 3200); return; }
  if (M.cb) { const cb = M.cb; setTimeout(() => { stop(); cb(res); }, 2900); return; }
  if (M.mgr) { for (const k in M.pst) { const q = M.pst[k]; q.min = Math.max(1, (q.off == null ? 90 : q.off) - q.on); } res.pl = M.pst; const cb = M.mgr.onDone; setTimeout(() => { stop(); cb(res); }, 2900); return; }
  setTimeout(() => { stop(); C.onEnd(res); }, 2900);
}
function stop() { M.active = false; H2 = null; if (trG) trG.visible = false; { const pt = $('ptrain'); if (pt) pt.hidden = true; } M.train = null; M.pro = null; M.proE = null; ['pCam', 'pChat', 'pxtra', 'pClip', 'pchatBox'].forEach(i => { const el = $(i); if (el) el.hidden = true; }); xKey = ''; $('cineui').hidden = true; $('pvar').hidden = true; $('pcard').hidden = true; V = null; pend = null; if (REF.card) REF.card.visible = false; OFFL.forEach(l => { l.visible = false; }); RP = null; document.body.classList.remove('partido'); $('psb').hidden = true; $('pbtns').hidden = true; $('pPause').hidden = true; $('ppause').hidden = true; paused = false; $('pow').classList.remove('on'); charging = false; btn.sprint = false; }

// ---------------------------------------------------------------- pausa y ajustes dentro del partido
let paused = false;
function pauseOpen() {
  if (!M.active || !$('ppause').hidden) return;
  paused = !NET.role; // en online el partido no se para
  $('ppNet').hidden = !NET.role; $('ppTitle').textContent = NET.role ? 'Menú' : 'Pausa';
  $('ppScore').textContent = `${M.HT.short} ${score[0]} – ${score[1]} ${M.AT.short} · ${$('psbT').textContent}`;
  $('ppSound').checked = $('snd').getAttribute('aria-pressed') !== 'false';
  $('ppMusic').checked = M.CFG.music !== false; $('ppRep').checked = !!M.CFG.replays;
  document.querySelectorAll('#ppDiff button').forEach(b => b.setAttribute('aria-checked', +b.dataset.pd === C.diff));
  $('ppDiff').closest('section').querySelector('h3').hidden = $('ppDiff').hidden = NET.role === 'guest' || !!M.mgr;
  btn.pass = btn.shoot = btn.lob = btn.sprint = btn.sw = false; charging = false; $('pow').classList.remove('on');
  btn.press = false; subsUI();
  $('ppause').hidden = false; $('pPause').hidden = true; $('ppResume').focus();
}
// cambios desde la pausa: eliges quién sale y quién entra
let subOut = null;
function subsUI() {
  const box = $('ppSubs'); if (!box) return;
  box.hidden = !!NET.role || !M.bench; if (box.hidden) return;
  const mine = ents.filter(e => e.team === 0).sort((a, b) => a.i - b.i), bench = M.bench[0] || [];
  if (subOut && !mine.includes(subOut)) subOut = null;
  box.innerHTML = `<h3>Cambios <small>(${M.subsLeft[0]} restantes)</small></h3>
    <p class="hint">Toca quién sale y luego quién entra. ⚡ es la energía que le queda.</p>
    <div class="ppsub"><div>${mine.map(e => `<button type="button" data-out="${e.i}" class="${e === subOut ? 'on' : ''}${e.sta < 50 ? ' tired' : ''}"><b>${e.num}</b> ${e.name.split(' ').slice(-1)[0]} <small>${e.pos || ''} ⚡${Math.round(e.sta == null ? 100 : e.sta)}${e.yel ? ' 🟨' : ''}${e.fouls ? ` · ${e.fouls}/${e.flim} faltas` : ''}</small></button>`).join('')}</div>
    <div>${bench.length ? bench.map((p, j) => `<button type="button" data-in="${j}" ${!subOut || !M.subsLeft[0] || (p.pos === 'POR') !== !!subOut.gk ? 'disabled' : ''}><b>${p.num}</b> ${p.name.split(' ').slice(-1)[0]} <small>${p.pos || ''} · ${Math.round(p.skill || 70)}</small></button>`).join('') : '<p class="hint">No quedan suplentes.</p>'}</div></div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('#ppSubs button'); if (!b || !M.active) return;
  if (b.dataset.out != null) { const e = ents.find(x => x.team === 0 && x.i === +b.dataset.out); subOut = subOut === e ? null : e; }
  else if (b.dataset.in != null && subOut) { const p = (M.bench[0] || [])[+b.dataset.in]; if (p && doSub(0, subOut, p)) { if (ctrl === subOut) ctrl = subOut; subOut = null; } }
  subsUI();
});
function pauseClose() { if ($('ppause').hidden) return; $('ppause').hidden = true; paused = false; if (M.active) $('pPause').hidden = false; }
function pauseQuit() { pauseClose(); const wasNet = !!NET.role; stop(); if (wasNet) NET.close(); C.toMenu(); C.toast(wasNet ? 'Has salido del partido online.' : 'Partido abandonado.'); }
(function pauseInit() {
  $('pPause').onclick = pauseOpen; $('ppResume').onclick = pauseClose; $('ppQuit').onclick = pauseQuit;
  $('ppSound').onchange = e => { const on = $('snd').getAttribute('aria-pressed') !== 'false'; if (on !== e.target.checked) $('snd').click(); };
  $('ppMusic').onchange = e => { const m = $('optMusic'); m.checked = e.target.checked; m.dispatchEvent(new Event('change')); M.CFG.music = e.target.checked; };
  $('ppRep').onchange = e => { M.CFG.replays = e.target.checked; $('optRep').checked = e.target.checked; try { localStorage.setItem('parada-cfg', JSON.stringify(M.CFG)); } catch (er) {} };
  document.querySelectorAll('#ppDiff button').forEach(b => { b.onclick = () => { const m = document.querySelector(`#menuCard .seg button[data-d="${b.dataset.pd}"]`); if (m) m.click(); document.querySelectorAll('#ppDiff button').forEach(x => x.setAttribute('aria-checked', x === b)); }; });
})();

// ---------------------------------------------------------------- controles
const KEYMAP = { j: 'pass', ' ': 'pass', k: 'shoot', enter: 'shoot', l: 'lob', shift: 'sprint', q: 'sw', e: 'sw' };
function key(k, down, ev) {
  if (!$('ppause').hidden) { if (down && (k === 'escape' || k === 'p')) { ev.preventDefault(); pauseClose(); } return; }
  if (down && k === 'c' && !ev.repeat) { ev.preventDefault(); return cycleCam(); }
  if (down && (k === 'p' || (k === 'escape' && !['intro', 'replay', 'var'].includes(st)))) { ev.preventDefault(); return pauseOpen(); }
  if (NET.role === 'guest') { const a = (window.CONTROLS && CONTROLS.keyAction(k)) || KEYMAP[k] || (k === 'escape' ? 'pass' : null); if (k === 'escape' && st !== 'intro' && st !== 'replay' && st !== 'var') return; if (a) { ev.preventDefault(); if (!(down && ev.repeat)) press(a, down); } return; }
  if (down && st === 'var' && ['enter', ' ', 'escape', 'j', 'k'].includes(k)) { ev.preventDefault(); return skipVAR(); }
  if (down && (st === 'intro' || st === 'replay') && ['enter', ' ', 'escape', 'j', 'k'].includes(k)) { ev.preventDefault(); return st === 'intro' ? endIntro() : endReplay(); }
  const a = (window.CONTROLS && CONTROLS.keyAction(k)) || (window.CONTROLS ? null : KEYMAP[k]); if (!a) return;
  ev.preventDefault(); if (down && ev.repeat) return;
  press(a, down);
}
const padPrev = {};
function pad(gp) {
  const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  if (b(9) && !padPrev[9]) { padPrev[9] = true; return $('ppause').hidden ? pauseOpen() : pauseClose(); } padPrev[9] = b(9);
  if (!$('ppause').hidden) { if (b(1) && !padPrev[1]) pauseClose(); padPrev[1] = b(1); return; }
  const map = window.CONTROLS ? CONTROLS.padMap() : [[0, 'pass'], [1, 'shoot'], [2, 'lob'], [3, 'sw'], [5, 'sprint'], [7, 'sprint'], [4, 'sw']];
  for (const [i, a] of map) { const v = b(i); if (v !== !!padPrev[i]) press(a, v); padPrev[i] = v; }
}
if (!window.CONTROLS) for (const [id, a] of [['pbPass', 'pass'], ['pbShoot', 'shoot'], ['pbSprint', 'sprint']]) {
  const el = $(id); if (!el) continue;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); press(a, true); });
  const up = e => { press(a, false); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}

$('stage').addEventListener('pointerdown', () => { if (!M.active) return; if (st === 'intro' && stT > 0.5) endIntro(); else if (st === 'replay') endReplay(); else if (st === 'var') skipVAR(); });
$('vs').addEventListener('pointerdown', () => { if (M.active && st === 'intro' && stT < 4.3) stT = 4.3; });
$('skip').addEventListener('click', () => { if (M.active) { if (st === 'replay') endReplay(); else if (st === 'intro') endIntro(); } });

// ---------------------------------------------------------------- online: el mismo partido en dos dispositivos
// El anfitrión simula el partido y lleva al equipo local; el invitado lleva al visitante, manda sus controles
// y recibe el estado del partido 20 veces por segundo. La conexión es directa entre los dos (WebRTC con PeerJS).
const NET = { role: null, conn: null, peer: null, snap: null, snapT: 0, sendT: 0, axT: 0, ov: '', hooked: null,
  send(o) { if (this.conn && this.conn.open) try { this.conn.send(o); } catch (e) { } },
  close() { window.__paradaOpp = null; this.unhook(); try { this.conn && this.conn.close(); } catch (e) { } try { this.peer && this.peer.destroy(); } catch (e) { } this.conn = this.peer = null; this.role = null; this.snap = null; },
  hook() { // el anfitrión reenvía sonidos y rótulos al invitado
    if (this.hooked) return; const H = this.hooked = [];
    const wrap = (obj, k, tag) => { const f = obj[k]; if (typeof f !== 'function') return; H.push([obj, k, f]); obj[k] = (...a) => { NET.send({ t: 'fx', g: tag, n: k, a: JSON.parse(JSON.stringify(a, (kk, v) => v instanceof T.Object3D ? undefined : v)) }); return f.apply(obj, a); }; };
    for (const k of Object.keys(C.sfx)) wrap(C.sfx, k, 's');
    for (const k of ['show', 'toast', 'ticker', 'present', 'hidePresent']) wrap(C, k, 'c');
    if (C.music) wrap(C.music, 'sting', 'm');
  },
  unhook() { if (this.hooked) for (const [o, k, f] of this.hooked) o[k] = f; this.hooked = null; },
};
const eid = e => e.team * 11 + e.i;
const byId = id => ents.find(e => eid(e) === id) || gone.find(e => eid(e) === id) || null;
function snapshot() {
  const all = ents.concat(gone.filter(g => !ents.includes(g)));
  const ov = JSON.stringify([$('pvar').hidden, $('pvar').className, $('pvar').innerHTML, $('pcard').hidden, $('pcard').className, $('pcard').innerHTML, $('cineui').hidden, $('cinelbl').textContent]);
  const o = {
    t: 's', s: st, T: +stT.toFixed(2), c: +clock.toFixed(2), h: half, sc: score, rd: M.reds, sh: shots,
    b: [ball.p.x, ball.p.y, ball.p.z, ball.v.x, ball.v.y, ball.v.z].map(v => +v.toFixed(3)), bo: ball.owner ? eid(ball.owner) : -1,
    e: all.map(e => [eid(e), +e.x.toFixed(3), +e.z.toFixed(3), +e.vx.toFixed(2), +e.vz.toFixed(2), +e.face.toFixed(3), e.act ? Object.assign({}, e.act) : 0, e.P.root.visible ? 1 : 0]),
    r: [+REF.x.toFixed(2), +REF.z.toFixed(2), REF.card && REF.card.visible ? '#' + REF.card.material.color.getHexString() : 0],
    cel: M.cel ? [eid(M.cel.e), M.cel.c] : 0, pf: pend && pend.fx != null ? [pend.fx, pend.fz] : 0, pc: pend && pend.card ? eid(pend.card.e) : -1,
    sp: setp ? [setp.type, setp.taker ? eid(setp.taker) : -1] : 0,
    cam: [camP.x, camP.y, camP.z, camL.x, camL.y, camL.z, cam.fov].map(v => +v.toFixed(2)),
    off: OFFL.map(l => [l.visible ? 1 : 0, +l.position.x.toFixed(2)]),
    c2: H2 && H2.ctrl ? eid(H2.ctrl) : -1, ch: H2 ? [H2.charging ? 1 : 0, +H2.charge.toFixed(2)] : [0, 0],
  };
  if (ov !== NET.ov) { NET.ov = ov; o.ov = ov; }
  return o;
}
function hostTick(dt) {
  NET.sendT += dt; if (NET.sendT < 0.05) return; NET.sendT = 0;
  NET.send(snapshot());
}
// ---- revancha: al acabar un amistoso online los dos pueden pedir otro partido sin volver a conectar
function remOffer(m) {
  NET.rem = { me: false, opp: NET.rem && NET.rem.pre, m }; const el = $('pRem'); if (!el) { NET.close(); C.toMenu(); return; }
  el.hidden = false; $('pRemTxt').textContent = NET.rem.opp ? '¡Tu amigo quiere la revancha!' : '¿Echamos la revancha?'; $('pRemGo').disabled = false;
  clearTimeout(NET.remT); NET.remT = setTimeout(() => remEnd('Se acabó el tiempo para la revancha.'), 25000);
}
function remEnd(msg) { clearTimeout(NET.remT); const el = $('pRem'); if (el) el.hidden = true; const had = !!NET.rem; NET.rem = null; if (had) { NET.close(); C.toMenu(); if (msg) C.toast(msg); } }
function remGo() { if (!NET.rem) return; NET.rem.me = true; NET.send({ t: 'rem' }); $('pRemGo').disabled = true; $('pRemTxt').textContent = NET.rem.opp ? '¡Revancha!' : 'Esperando a tu amigo…'; remCheck(); }
function remCheck() { const r = NET.rem; if (!r || !r.me || !r.opp) return; clearTimeout(NET.remT); $('pRem').hidden = true; NET.rem = null; if (NET.role === 'host') start(r.m); }
function onNet(d) {
  if (!d || !d.t) return;
  if (d.t === 'rem') { if (NET.rem) { NET.rem.opp = true; $('pRemTxt').textContent = NET.rem.me ? '¡Revancha!' : '¡Tu amigo quiere la revancha!'; remCheck(); } else NET.rem = { pre: true }; return; }
  if (d.t === 'remno') { if (NET.rem && NET.rem.m) remEnd('Tu amigo no quiere la revancha.'); return; }
  if (d.t === 'chat') { chatShow(+d.i, false); return; }
  if (d.t === 'hello') { NET.opp = d.p && d.p.id || null; if (window.CUENTA) CUENTA.met(d.p); const p = d.p || {}, tm = p.clubT && p.clubT.kit ? p.clubT : C.D.teams.find(x => x.id === p.club && !x.mgrUser);
    const sq = Array.isArray(d.sq) ? d.sq.slice(0, 18).map(x => ({ name: String(x && x.name || 'Jugador').slice(0, 30), num: Math.max(1, Math.min(99, +(x && x.num) || 99)), pos: ['DEF', 'MED', 'DEL'].includes(x && x.pos) ? x.pos : 'MED', skill: Math.max(50, Math.min(95, +(x && x.skill) || 70)) })) : null;
    window.__paradaOpp = tm ? Object.assign({ div: 2 }, tm, sq && sq.length >= 10 ? { sq, gkName: String(d.gk || '').slice(0, 30) || undefined } : {}) : null; return; }
  if (NET.role === 'host') {
    if (!H2) return;
    if (d.t === 'in') useHuman(H2, () => press(d.k, d.d));
    else if (d.t === 'ax' && Array.isArray(d.w)) H2.w = d.w.map(Number);
    return;
  }
  // invitado
  if (d.t === 'start') { clearTimeout(NET.remT); NET.rem = null; { const r = $('pRem'); if (r) r.hidden = true; } netUI('', true); start(Object.assign(d.m, { net: 'guest' })); return; }
  if (!M.active) return;
  if (d.t === 's') { NET.snap = d; NET.snapT = performance.now(); if (d.ov) applyOv(d.ov); }
  else if (d.t === 'fx') { const o = d.g === 's' ? C.sfx : d.g === 'm' ? C.music : C; if (o && typeof o[d.n] === 'function') try { o[d.n](...(d.a || [])); } catch (e) { } }
  else if (d.t === 'end') { score = d.sc || score; finish(); }
}
function applyOv(str) {
  try {
    const [vh, vc, vi, ch, cc, ci, uh, ul] = JSON.parse(str), pv = $('pvar'), pc = $('pcard');
    pv.hidden = vh; pv.className = vc; if (pv.innerHTML !== vi) pv.innerHTML = vi;
    pc.hidden = ch; pc.className = cc; if (pc.innerHTML !== ci) pc.innerHTML = ci;
    $('cineui').hidden = uh; $('cinelbl').textContent = ul;
  } catch (e) { }
}
const _hc = new T.Vector3(), _hl = new T.Vector3();
function guestFrame(dt) {
  if (!M.active) return;
  const S = NET.snap;
  stT += dt;
  // manda la dirección del joystick (ya convertida al campo con su propia cámara)
  NET.axT += dt; if (NET.axT > 0.033) { NET.axT = 0; const w = inW(); NET.send({ t: 'ax', w: w.map(v => +v.toFixed(3)) }); }
  if (S && S.s !== 'intro' && st === 'intro') { C.hidePresent(); camSnap = true; }
  if (!S || (S.s === 'intro' && st === 'intro')) { if (st === 'intro') return introFrame(dt); hud(); render(); return; }
  const age = Math.min(0.25, (performance.now() - NET.snapT) / 1000), k = 1 - Math.exp(-dt * 14);
  if (S.s !== st) { if (S.s === 'goal') { netHit(S.b[0], clamp(S.b[1], 0.2, 1.5), clamp(S.b[2], -GW + 0.5, GW - 0.5), 0.8); crowdMat.userData.u.uExc.value = 1; } if (S.s === 'replay' || st === 'replay') camSnap = true; st = S.s; stT = S.T; }
  else if (Math.abs(stT - S.T - age) > 0.4) stT = S.T + age;
  clock = S.c + (st === 'live' ? age : 0); half = S.h; score = S.sc; M.reds = S.rd; shots = S.sh;
  for (const q of S.e) {
    const e = byId(q[0]); if (!e) continue;
    const tx = q[1] + q[3] * age, tz = q[2] + q[4] * age;
    if (Math.hypot(tx - e.x, tz - e.z) > 6) { e.x = tx; e.z = tz; } else { e.x += (tx - e.x) * k; e.z += (tz - e.z) * k; }
    e.vx = q[3]; e.vz = q[4]; e.face = lerpAng(e.face, q[5], k);
    const a = q[6]; if (a) { if (!e.act || e.act.type !== a.type || Math.abs(e.act.t - a.t) > 0.2) e.act = a; } else e.act = null;
    e.P.root.visible = !!q[7]; e.sh.visible = !!q[7];
  }
  for (const e of ents) { if (e.act) e.act.t += dt; if (e.P.root.visible) animate(e, dt); }
  for (const g of gone) if (!ents.includes(g) && g.P.root.visible) animate(g, dt);
  // balón
  const bt = _hc.set(S.b[0] + S.b[3] * age, S.b[1] + S.b[4] * age, S.b[2] + S.b[5] * age);
  if (bt.distanceTo(ball.p) > 5) ball.p.copy(bt); else ball.p.lerp(bt, 1 - Math.exp(-dt * 20));
  ball.v.set(S.b[3], S.b[4], S.b[5]); ball.owner = S.bo >= 0 ? byId(S.bo) : null;
  ballM.position.copy(ball.p); const bsp = ball.v.length();
  if (bsp > 0.05) { _ax.crossVectors(UP, ball.v).normalize(); _q.setFromAxisAngle(_ax, bsp / BR * dt * 0.5); ballM.quaternion.premultiply(_q); }
  ballSh.position.set(ball.p.x, 0.012, ball.p.z); ballSh.scale.setScalar(0.45 + Math.min(1, ball.p.y * 0.1));
  // árbitro
  const rx = REF.x, rz = REF.z; REF.x = lerp(REF.x, S.r[0], k); REF.z = lerp(REF.z, S.r[1], k);
  const rv = Math.hypot(REF.x - rx, REF.z - rz) / Math.max(dt, 1e-3); REF.ph += dt * Math.max(rv, 0.5) * 1.9;
  C.apply(REF.P, S.r[2] ? CARDUP : rv > 0.4 ? C.gait(REF.ph, Math.min(1, rv / 6)) : C.STAND); REF.P.root.position.set(REF.x, 0.975, REF.z);
  REF.P.face.rotation.y = Math.atan2(ball.p.x - REF.x, ball.p.z - REF.z); REF.sh.position.set(REF.x, 0.015, REF.z);
  if (REF.card) { REF.card.visible = !!S.r[2]; if (S.r[2]) REF.card.material.color.set(S.r[2]); }
  // estado para la cámara y el marcador
  M.cel = S.cel ? { e: byId(S.cel[0]), c: S.cel[1] } : null; if (M.cel && !M.cel.e) M.cel = null;
  pend = S.pf || S.pc >= 0 ? { fx: S.pf ? S.pf[0] : null, fz: S.pf ? S.pf[1] : null, card: S.pc >= 0 ? { e: byId(S.pc) } : null } : null;
  setp = S.sp ? { type: S.sp[0], taker: byId(S.sp[1]), t: 0 } : null;
  ctrl = S.c2 >= 0 ? byId(S.c2) : null; charging = !!S.ch[0]; charge = S.ch[1];
  S.off.forEach((o, i) => { OFFL[i].visible = !!o[0]; OFFL[i].position.x = o[1]; });
  if (ctrl && (st === 'live' || st === 'set')) { ring.visible = true; ring.position.set(ctrl.x, 0.03, ctrl.z); } else ring.visible = false; arrow.visible = false;
  for (const l of ledTex) l.t.offset.x += l.speed * dt;
  crowdMat.userData.u.uTime.value += dt; crowdMat.userData.u.uExc.value = Math.max(0, crowdMat.userData.u.uExc.value - dt * 0.15);
  if (st === 'replay' || st === 'var') { // misma cámara que el anfitrión
    const { W, H } = C.size; cam.aspect = W / H; cam.fov = W < H ? Math.min(75, S.cam[6] * 1.5) : S.cam[6]; cam.updateProjectionMatrix();
    _hl.set(S.cam[0], S.cam[1], S.cam[2]); const kk = camSnap ? 1 : 1 - Math.exp(-dt * 10); camSnap = false; camP.lerp(_hl, kk); camL.lerp(_hl.set(S.cam[3], S.cam[4], S.cam[5]), kk); cam.position.copy(camP); cam.lookAt(camL);
  } else camera(dt);
  hud(); render();
}
// ---------- sala online (crear con un código o unirse)
const NET_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Servidores para cruzar redes distintas (casa, datos móviles…): STUN para descubrir la dirección pública y TURN de reserva que reenvía el tráfico si la conexión directa no es posible.
const PEER_OPT = { config: { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }
] } };
function loadScript(src) { return new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }); }
async function loadPeer() {
  if (!window.RTCPeerConnection) throw new Error('Este navegador no permite jugar online. Abre el juego en Safari o Chrome y actualiza el iPad.');
  if (window.Peer) return;
  // la librería va dentro del juego; si aun así falla, se intenta desde internet
  try { await loadScript('vendor/peerjs.min.js?v=pausa1'); } catch (e) { try { await loadScript('https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'); } catch (e2) {} }
  if (!window.Peer) throw new Error('No se pudo cargar la conexión online. Revisa internet y vuelve a pulsar.');
}
const inFrame = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
const NET_SITE = 'salvadorthys-spec.github.io/videojuego-de-penaltis-liga-espanola';
function netFail(what, e) {
  const t = e && e.type;
  const why = t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' || t === 'timeout'
    ? 'No se llega al servidor que une las salas. Prueba con otra wifi o con datos, y quita el bloqueador de anuncios si tienes.'
    : t === 'browser-incompatible' ? 'Este navegador no permite jugar online. Abre el juego en Safari o Chrome.' : 'Vuelve a intentarlo.';
  netUI(what + (t ? ' (' + t + ')' : '') + '. ' + why + (inFrame ? ' Si lo tienes abierto dentro de otra app, ábrelo en Safari: ' + NET_SITE : ''));
}
function netTimer(peer, what) { const id = setTimeout(() => { if (NET.peer === peer && !peer.open) { netFail(what, { type: 'timeout' }); peer.destroy(); } }, 12000); peer.on('open', () => clearTimeout(id)); peer.on('error', () => clearTimeout(id)); }
function netUI(msg, hide) { const el = $('netMsg'); if (!el || hide) return; el.textContent = msg || ''; }
function netWire(conn) {
  NET.conn = conn; NET.opp = null;
  if (window.CUENTA && CUENTA.pub) try { const uc = C.D.getUserClub && C.D.getUserClub(); conn.send({ t: 'hello', p: CUENTA.pub(), sq: uc ? C.D.squad(uc) : undefined, gk: uc ? C.D.keeper(uc) : undefined }); } catch (e) { }
  conn.on('data', onNet);
  conn.on('close', () => { if (!NET.role) return; const was = NET.role; if (M.active && was === 'host') { H2 = null; NET.unhook(); NET.role = null; C.toast('Tu amigo se ha desconectado. Sigues contra la máquina.'); } else if (M.active) { stop(); NET.close(); C.toMenu(); C.toast('Se ha perdido la conexión con tu amigo.'); } else if (NET.rem && NET.rem.m) { remEnd('Tu amigo se ha ido.'); } else { NET.close(); netUI('Se ha cortado la conexión. Vuelve a intentarlo.'); } });
  conn.on('error', () => {});
}
async function netHost(onCode) {
  NET.close(); netUI('Preparando la sala…'); $('netCode').textContent = '····'; $('netHostBox').hidden = false;
  try { await loadPeer(); } catch (e) { return netUI(e.message + (inFrame ? ' Ábrelo en Safari: ' + NET_SITE : '')); }
  const code = Array.from({ length: 4 }, () => NET_ABC[Math.floor(Math.random() * NET_ABC.length)]).join('');
  const peer = NET.peer = new window.Peer('parada-sala-' + code, PEER_OPT);
  peer.on('open', () => { $('netCode').textContent = code; if (typeof onCode === 'function') onCode(code); netUI('Dile este código a tu amigo. En su dispositivo: Online → Insertar código → Unirme.'); });
  netTimer(peer, 'No se pudo generar el código');
  peer.on('error', e => { if (e && e.type === 'unavailable-id') netUI('Ese código ya está en uso. Pulsa Generar código otra vez.'); else if (!NET.conn) netFail('No se pudo generar el código', e); });
  peer.on('connection', conn => {
    if (NET.conn) { conn.close(); return; }
    conn.on('open', () => {
      NET.role = 'host'; netWire(conn); netUI('¡Conectado! Empieza el partido…');
      document.querySelector('[data-m="partido"]').click();
      setTimeout(() => { netUI('', true); $('quick').click(); }, 400);
    });
  });
}
async function netJoin() {
  const code = ($('netIn').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) return netUI('Escribe el código de 4 letras que te ha pasado tu amigo.');
  NET.close(); netUI('Conectando…');
  try { await loadPeer(); } catch (e) { return netUI(e.message + (inFrame ? ' Ábrelo en Safari: ' + NET_SITE : '')); }
  const peer = NET.peer = new window.Peer(PEER_OPT);
  netTimer(peer, 'No se pudo conectar');
  peer.on('error', e => { if (e && e.type === 'peer-unavailable') netUI('No hay ninguna sala con ese código. Revisa las letras.'); else if (!NET.conn) netFail('No se pudo conectar', e); });
  peer.on('open', () => {
    const conn = peer.connect('parada-sala-' + code, { reliable: true });
    netUI('Sala encontrada. Uniendo los dos dispositivos…');
    setTimeout(() => { if (NET.peer === peer && !conn.open) netUI('Está tardando en conectar… Si en un minuto no entra, probad los dos en la misma wifi o cambiad de red.'); }, 20000);
    conn.on('open', () => { NET.role = 'guest'; netWire(conn); netUI('¡Conectado! Esperando a que empiece el partido…'); });
  });
}
function hudInit() {
  const pt = $('ptrain'); if (pt) { pt.addEventListener('pointerdown', trClick); pt.addEventListener('click', e => e.stopPropagation()); }
  const x = $('pxtra'); if (x) { x.addEventListener('pointerdown', xtraClick); x.addEventListener('click', e => e.stopPropagation()); }
  const b = $('pCam'); if (b) b.addEventListener('click', e => { e.stopPropagation(); cycleCam(); });
  const cl = $('pClip'); if (cl) cl.addEventListener('click', e => { e.stopPropagation(); clip(); });
  const ch = $('pChat'), box = $('pchatBox');
  if (ch && box) { box.innerHTML = CHAT.map((m, i) => `<button type="button" data-i="${i}">${m}</button>`).join(''); ch.addEventListener('click', e => { e.stopPropagation(); box.hidden = !box.hidden; }); box.addEventListener('click', e => { e.stopPropagation(); const q = e.target.closest('[data-i]'); if (q) chatSend(+q.dataset.i); }); }
}
hudInit();
function netInit() {
  if (!$('netHostBtn')) return;
  $('netHostBtn').onclick = () => { NET.ctx = null; netHost(); };
  { const g = $('pRemGo'), x = $('pRemNo'); if (g) g.onclick = remGo; if (x) x.onclick = () => { NET.send({ t: 'remno' }); remEnd(); }; }
  $('netJoinBtn').onclick = () => { NET.ctx = null; netJoin(); };
  $('netIn').onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') { NET.ctx = null; netJoin(); } };
}
netInit();
window.PARTIDO = { get active() { return M.active; }, netRole: () => NET.role, start, frame: dt => { if (NET.role === 'guest') return guestFrame(dt); if (paused) { render(); return; } frame(dt); if (NET.role === 'host' && M.active) hostTick(dt); }, key, pad, press, stop, get paused() { return paused; }, net: { get ctx() { return NET.ctx || null; }, set ctx(v) { NET.ctx = v || null; }, loadPeer, PEER_OPT, host: netHost, join(code) { $('netIn').value = code; return netJoin(); }, get busy() { return !!NET.role || !!NET.peer; } }, pauseOpen, pauseClose, get state() { return { st, stT, score, clock, ctrl, ball, ents, setp }; }, debug: { injureOut, doSub, chip, volley, setWx, say, get REC() { return REC; }, get M() { return M; }, commitFoul, simDive, startVAR, get pend() { return pend; }, offGoal(t, m) { ball.offDoubt = { team: t, name: 'Prueba', margin: m, ax: dirOf(t) * 30, az: 5, lx: dirOf(t) * (30 - m), t: clock, n: ents.length, snap: ents.map(o => [o.x, o.z, o.face]), b: [ball.p.x, ball.p.y, ball.p.z] }; goal(t); }, goal, setPiece, finish, shoot, takeSet, give(e) { st = 'live'; setp = null; ball.owner = e; ball.shot = null; if (e.team === 0) ctrl = e; } } };
})();
