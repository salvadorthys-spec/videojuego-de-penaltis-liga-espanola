// Dibujos generados con canvas: escudos (diseños propios), equipaciones, balón y red.
(() => {
'use strict';
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const lum = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const ink = hex => lum(hex) > 0.6 ? '#141414' : '#ffffff';

function shieldPath(g, S, shape) {
  g.beginPath();
  const m = S * 0.06, w = S - 2 * m, h = S - 2 * m;
  if (shape === 0) { // escudo clásico
    g.moveTo(m, m); g.lineTo(m + w, m); g.lineTo(m + w, m + h * 0.55);
    g.quadraticCurveTo(m + w, m + h * 0.85, S / 2, m + h); g.quadraticCurveTo(m, m + h * 0.85, m, m + h * 0.55); g.closePath();
  } else if (shape === 1) { // redondo
    g.arc(S / 2, S / 2, w / 2, 0, Math.PI * 2);
  } else if (shape === 2) { // francés con picos
    g.moveTo(m, m + h * 0.08); g.lineTo(S / 2, m); g.lineTo(m + w, m + h * 0.08); g.lineTo(m + w, m + h * 0.6);
    g.lineTo(S / 2, m + h); g.lineTo(m, m + h * 0.6); g.closePath();
  } else { // óvalo vertical
    g.ellipse(S / 2, S / 2, w * 0.42, h / 2, 0, 0, Math.PI * 2);
  }
}
function fillPattern(g, kit, x, y, w, h, n) {
  const { p, s, pat } = kit;
  g.fillStyle = p; g.fillRect(x, y, w, h);
  g.fillStyle = s;
  if (pat === 'stripes') { const k = n || 7, sw = w / k; for (let i = 1; i < k; i += 2) g.fillRect(x + i * sw, y, sw, h); }
  else if (pat === 'hoops') { const k = n || 7, sh = h / k; for (let i = 1; i < k; i += 2) g.fillRect(x, y + i * sh, w, sh); }
  else if (pat === 'halves') g.fillRect(x + w / 2, y, w / 2, h);
  else if (pat === 'sash') { g.save(); g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.42, y); g.lineTo(x + w * 0.85, y + h); g.lineTo(x + w * 0.58, y + h); g.closePath(); g.fill(); g.restore(); }
  else if (pat === 'band') g.fillRect(x, y + h * 0.42, w, h * 0.16);
  else if (pat === 'vband') g.fillRect(x + w * 0.4, y, w * 0.2, h);
  else if (pat === 'checks') { const k = n || 6, cw = w / k, ch = h / Math.max(2, Math.round(k * h / w)); for (let i = 0; i < k; i++) for (let j = 0; j * ch < h; j++) if ((i + j) % 2) g.fillRect(x + i * cw, y + j * ch, cw, ch); }
}
// Escudo propio: forma, colores del equipo e iniciales. No reproduce el escudo oficial.
function drawCrest(g, team, S) {
  const shape = hash(team.id) % 4, k = team.kit;
  const sec = lum(k.p) > 0.85 && lum(k.s) > 0.85 ? k.num : k.s;
  const kit2 = { p: k.p, s: k.pat === 'plain' || k.pat === 'band' ? sec : k.s, pat: k.pat === 'plain' ? 'band' : k.pat };
  g.save(); shieldPath(g, S, shape); g.clip();
  fillPattern(g, kit2, 0, S * 0.3, S, S * 0.7, 5);
  g.fillStyle = sec === k.p ? '#1c1c1c' : sec; g.fillRect(0, 0, S, S * 0.32);
  g.restore();
  g.lineWidth = S * 0.06; g.strokeStyle = '#e9c46a'; shieldPath(g, S, shape); g.stroke();
  g.lineWidth = S * 0.02; g.strokeStyle = '#3a2b06'; g.stroke();
  // corona para los clubes "Real"
  if (/^Real |Real$/.test(team.name) || team.name.startsWith('RC') || team.name.startsWith('RCD')) {
    g.fillStyle = '#f2c94c'; g.strokeStyle = '#5a4300'; g.lineWidth = S * 0.012;
    const cx = S / 2, cy = S * 0.11, cw = S * 0.34;
    g.beginPath(); g.moveTo(cx - cw / 2, cy + S * 0.06); g.lineTo(cx - cw / 2, cy - S * 0.02); g.lineTo(cx - cw / 4, cy + S * 0.02); g.lineTo(cx, cy - S * 0.05); g.lineTo(cx + cw / 4, cy + S * 0.02); g.lineTo(cx + cw / 2, cy - S * 0.02); g.lineTo(cx + cw / 2, cy + S * 0.06); g.closePath(); g.fill(); g.stroke();
  }
  const topCol = sec === k.p ? '#1c1c1c' : sec;
  g.fillStyle = ink(topCol); g.font = `800 ${S * 0.17}px Barlow, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(team.short, S / 2, S * 0.22);
  // balón en el centro
  g.beginPath(); g.arc(S / 2, S * 0.6, S * 0.1, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = S * 0.015; g.strokeStyle = '#141414'; g.stroke();
  g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 - 1.57; g.lineTo(S / 2 + Math.cos(a) * S * 0.04, S * 0.6 + Math.sin(a) * S * 0.04); } g.closePath(); g.fillStyle = '#141414'; g.fill();
}
const crestCache = {};
function crestURL(team, S = 96) {
  const key = team.id + S; if (crestCache[key]) return crestCache[key];
  const c = document.createElement('canvas'); c.width = c.height = S; drawCrest(c.getContext('2d'), team, S);
  return (crestCache[key] = c.toDataURL());
}
// Textura de la camiseta para el torso (u alrededor del cuerpo, frente en u = 0.5)
function drawKit(g, kit, W = 256, H = 256) {
  g.fillStyle = kit.p; g.fillRect(0, 0, W, H);
  g.fillStyle = kit.s;
  if (kit.pat === 'stripes') { const n = 14, sw = W / n; for (let i = 1; i < n; i += 2) g.fillRect(i * sw, 0, sw, H); }
  else if (kit.pat === 'hoops') { const n = 8, sh = H / n; for (let i = 1; i < n; i += 2) g.fillRect(0, i * sh, W, sh); }
  else if (kit.pat === 'halves') { g.fillRect(0, 0, W / 2, H); }
  else if (kit.pat === 'sash') { g.beginPath(); g.moveTo(W * 0.32, H); g.lineTo(W * 0.44, H); g.lineTo(W * 0.68, 0); g.lineTo(W * 0.56, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(W * 0.82, H); g.lineTo(W * 0.94, H); g.lineTo(W * 1.18, 0); g.lineTo(W * 1.06, 0); g.closePath(); g.fill(); }
  else if (kit.pat === 'band') { g.fillRect(0, H * 0.3, W, H * 0.14); }
  else if (kit.pat === 'vband') { g.fillRect(W * 0.42, 0, W * 0.16, H); g.fillRect(W * 0.92, 0, W * 0.16, H); g.fillRect(-W * 0.08, 0, W * 0.16, H); }
  else if (kit.pat === 'checks') { const n = 12, cw = W / n, ch = H / 10; for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2) g.fillRect(i * cw, j * ch, cw, ch); }
  else { g.fillRect(0, H * 0.06, W, H * 0.03); } // ribete del cuello en los lisos
  // cuello y costuras
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, W, H * 0.04);
  g.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
}
// Vista previa de la equipación para el menú
function drawKitPreview(g, team, S) {
  const k = team.kit; g.clearRect(0, 0, S, S * 1.15);
  const sh = () => { g.beginPath(); g.moveTo(S * 0.3, S * 0.08); g.lineTo(S * 0.42, S * 0.04); g.quadraticCurveTo(S * 0.5, S * 0.12, S * 0.58, S * 0.04); g.lineTo(S * 0.7, S * 0.08); g.lineTo(S * 0.95, S * 0.28); g.lineTo(S * 0.84, S * 0.42); g.lineTo(S * 0.74, S * 0.35); g.lineTo(S * 0.74, S * 0.78); g.lineTo(S * 0.26, S * 0.78); g.lineTo(S * 0.26, S * 0.35); g.lineTo(S * 0.16, S * 0.42); g.lineTo(S * 0.05, S * 0.28); g.closePath(); };
  g.save(); sh(); g.clip();
  const c = document.createElement('canvas'); c.width = c.height = 128; const cg = c.getContext('2d');
  drawKit(cg, k, 128, 128);
  g.drawImage(c, 32, 0, 64, 128, 0, 0, S, S * 0.8);
  g.restore();
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.45)'; sh(); g.stroke();
  const cc = document.createElement('canvas'); cc.width = cc.height = 64; drawCrest(cc.getContext('2d'), team, 64);
  g.drawImage(cc, S * 0.55, S * 0.16, S * 0.13, S * 0.13);
  g.fillStyle = k.shorts; g.beginPath(); g.moveTo(S * 0.28, S * 0.8); g.lineTo(S * 0.72, S * 0.8); g.lineTo(S * 0.76, S * 1.02); g.lineTo(S * 0.53, S * 1.02); g.lineTo(S * 0.5, S * 0.9); g.lineTo(S * 0.47, S * 1.02); g.lineTo(S * 0.24, S * 1.02); g.closePath(); g.fill(); g.stroke();
}
// Balón de estilo liga: blanco con trazos de color y costuras. Diseño propio, sin marcas.
function drawBall(g, W = 1024, H = 512) {
  g.fillStyle = '#f8f8f6'; g.fillRect(0, 0, W, H);
  const cols = ['#ff5a1f', '#ffb000', '#1d3fbf', '#e4007c'];
  for (let k = 0; k < 4; k++) {
    const cx = (k + 0.5) * W / 4, cy = H * (k % 2 ? 0.62 : 0.38);
    for (let j = 0; j < 3; j++) {
      g.strokeStyle = cols[(k + j) % 4]; g.lineWidth = 26 - j * 7; g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy, 70 + j * 30, -0.4 + k, 2.2 + k); g.stroke();
    }
    g.fillStyle = cols[k]; g.beginPath(); g.moveTo(cx - 40, cy - 90); g.quadraticCurveTo(cx + 60, cy - 30, cx + 10, cy + 100); g.quadraticCurveTo(cx - 10, cy, cx - 40, cy - 90); g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, i * H / 8 + Math.sin(x / W * 12.56 + i) * 20); g.stroke(); }
  for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * W / 12, 0); g.bezierCurveTo(i * W / 12 + 40, H * 0.3, i * W / 12 - 40, H * 0.7, i * W / 12, H); g.stroke(); }
}
// Malla de red: rombos de cuerda con nudos
function drawNet(g, S = 128) {
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S / 2, 0); g.lineTo(S, S / 2); g.lineTo(S / 2, S); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(-S / 2, S); g.moveTo(S, S / 2); g.lineTo(S * 1.5, 0); g.stroke();
  g.fillStyle = '#fff'; for (const [x, y] of [[0, S / 2], [S / 2, 0], [S, S / 2], [S / 2, S]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
}
function drawFlag(g, team, W, H) {
  const k = team.kit;
  fillPattern(g, { p: k.p, s: k.pat === 'plain' ? k.s : k.s, pat: k.pat === 'plain' ? 'hoops' : k.pat }, 0, 0, W, H, k.pat === 'plain' ? 3 : 6);
  const c = document.createElement('canvas'); c.width = c.height = 96; drawCrest(c.getContext('2d'), team, 96);
  g.drawImage(c, W / 2 - H * 0.35, H * 0.15, H * 0.7, H * 0.7);
}
window.PARADA_ART = { drawCrest, crestURL, drawKit, drawKitPreview, drawBall, drawNet, drawFlag, lum, ink, fillPattern };
})();
