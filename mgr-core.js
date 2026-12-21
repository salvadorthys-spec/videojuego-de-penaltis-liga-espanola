// Modo Manager: el núcleo (estado de la carrera, calendario, simulación de partidos, economía, mercado,
// evolución de los jugadores, premios, directiva). La interfaz está en mgr-ui.js.
(() => {
'use strict';
const D = window.PARADA_DATA, DB = window.MGRDB;
const KEY = 'parada-manager';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickW = (arr, w) => { const t = arr.reduce((s, x) => s + w(x), 0); let r = Math.random() * t; for (const x of arr) { r -= w(x); if (r <= 0) return x; } return arr[arr.length - 1]; };
function poisson(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L && k < 12); return k - 1; }

const FORMS = {
  '4-3-3': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MC', 'MCD', 'MC', 'ED', 'DC', 'EI'],
  '4-4-2': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'ED', 'MC', 'MC', 'EI', 'DC', 'DC'],
  '4-2-3-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'MCD', 'ED', 'MCO', 'EI', 'DC'],
  '3-5-2': ['POR', 'DFC', 'DFC', 'DFC', 'ED', 'MC', 'MCD', 'MC', 'EI', 'DC', 'DC'],
  '5-3-2': ['POR', 'LD', 'DFC', 'DFC', 'DFC', 'LI', 'MC', 'MCD', 'MC', 'DC', 'DC'],
  '4-1-4-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'ED', 'MC', 'MC', 'EI', 'DC'],
};
// posición en el campo de cada hueco: x de 0 (izquierda) a 100, y de 0 (portería propia) a 100 (ataque)
const SPOTS = {
  '4-3-3': [[50, 5], [88, 26], [63, 20], [37, 20], [12, 26], [72, 46], [50, 38], [28, 46], [84, 72], [50, 80], [16, 72]],
  '4-4-2': [[50, 5], [88, 26], [63, 20], [37, 20], [12, 26], [86, 52], [62, 44], [38, 44], [14, 52], [62, 78], [38, 78]],
  '4-2-3-1': [[50, 5], [88, 26], [63, 20], [37, 20], [12, 26], [62, 38], [38, 38], [84, 62], [50, 60], [16, 62], [50, 82]],
  '3-5-2': [[50, 5], [72, 20], [50, 18], [28, 20], [90, 50], [66, 48], [50, 36], [34, 48], [10, 50], [62, 78], [38, 78]],
  '5-3-2': [[50, 5], [90, 32], [70, 20], [50, 18], [30, 20], [10, 32], [72, 48], [50, 40], [28, 48], [62, 76], [38, 76]],
  '4-1-4-1': [[50, 5], [88, 26], [63, 20], [37, 20], [12, 26], [50, 36], [86, 56], [62, 52], [38, 52], [14, 56], [50, 80]],
};
const DIFFS = [
  { n: 'Principiante', money: 2, patience: 1.6, ai: -2, d3: 0, inj: 0.6, txt: 'Más dinero, la directiva tiene mucha paciencia y los rivales fallan más.' },
  { n: 'Profesional', money: 1, patience: 1, ai: 0, d3: 1, inj: 1, txt: 'La experiencia normal de manager.' },
  { n: 'Experto', money: 0.65, patience: 0.7, ai: 2, d3: 2, inj: 1.2, txt: 'Menos presupuesto, directiva exigente y rivales más listos.' },
  { n: 'Leyenda', money: 0.4, patience: 0.45, ai: 4, d3: 2, inj: 1.4, txt: 'Casi sin dinero y te despiden al primer tropiezo.' },
];
const FAC = { est: { n: 'Estadio', d: 'Más aforo: más ingresos en cada partido en casa.', cost: [0, 3, 8, 18, 35, 60], cap: [5000, 9000, 16000, 26000, 42000, 65000, 85000] },
  ent: { n: 'Ciudad deportiva', d: 'Los jugadores mejoran más rápido y se recuperan antes.', cost: [0, 2, 5, 10, 20, 35] },
  can: { n: 'Cantera', d: 'Mejores canteranos cada temporada.', cost: [0, 1.5, 4, 9, 18, 30] },
  med: { n: 'Centro médico', d: 'Lesiones más cortas y menos frecuentes.', cost: [0, 1, 3, 7, 14, 25] },
  ojo: { n: 'Red de ojeadores', d: 'Ves mejor el potencial y los informes encuentran mejores jugadores.', cost: [0, 1, 2.5, 6, 12, 20] } };
const INJ = ['Esguince de tobillo', 'Rotura fibrilar', 'Sobrecarga muscular', 'Golpe en la rodilla', 'Contractura en el gemelo', 'Lesión en el isquiotibial', 'Fisura en el pie', 'Lesión de rodilla'];

let S = null;
const listeners = new Set();
const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
function saveNow() { clearTimeout(save.t); save.t = 0; if (!S) return; S.nid = DB.next; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('No se pudo guardar la carrera', e); } }
// la carrera ocupa ~1 MB: se guarda una vez cuando dejas de tocar cosas (y siempre al salir o cambiar de app)
function save() { if (!S) return; clearTimeout(save.t); save.t = setTimeout(saveNow, 600); }
addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden && save.t) saveNow(); });
function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1) { S = s; DB.setNext(S.nid); ensure(); } } catch (e) { S = null; } return S; }
function wipe() { clearTimeout(save.t); save.t = 0; S = null; try { localStorage.removeItem(KEY); } catch (e) { } emit(); }

// ---------------------------------------------------------------- utilidades
const P = id => S.P[id];
const T = id => S.TM[id];
const me = () => S.club;
const ovr = p => DB.ovr(p);
const squad = id => Object.values(S.P).filter(p => p.t === id && !p.ret);
const youth = () => Object.values(S.P).filter(p => p.t === S.club + '#y' && !p.ret);
const leagueOf = id => S.TM[id] && S.TM[id].div;
const money = v => (v < 0 ? '−' : '') + (Math.abs(v) >= 1 ? (Math.abs(v) >= 100 ? Math.round(Math.abs(v)) : Math.round(Math.abs(v) * 10) / 10) + ' M€' : Math.round(Math.abs(v) * 1000) + ' mil €');
function teamObj(id) { const t = S.TM[id]; return t ? { id: t.id, name: t.name, short: t.short, div: t.div, kit: t.kit, crest: t.crest } : null; }
const avail = p => !p.inj && !p.sus;
function addNews(title, body, o) { S.inbox.unshift(Object.assign({ id: Date.now() + Math.random(), title, body, y: S.year, ci: S.ci, read: false }, o || {})); if (S.inbox.length > 80) S.inbox.length = 80; }
const known = p => p.t === S.club || p.t === S.club + '#y' || S.scout.known[p.id] || S.fac.ojo >= 5;
function potTxt(p) { if (known(p)) return String(p.pot); const w = Math.max(2, 14 - S.fac.ojo * 3 - st('ojo')), lo = clamp(p.pot - Math.floor(w / 2) - (p.id % 3), ovr(p), 95); return `${lo}–${Math.min(95, lo + w)}`; }

// ---------------------------------------------------------------- alineaciones y fuerza
function bestXI(id, form, tac) {
  const slots = FORMS[form] || FORMS['4-3-3'], pool = squad(id).filter(avail), xi = new Array(11).fill(null), used = new Set();
  const order = slots.map((s, i) => i).sort((a, b) => (slots[a] === 'POR' ? -1 : 0) - (slots[b] === 'POR' ? -1 : 0));
  for (const i of order) {
    let best = null, bs = -1;
    for (const p of pool) if (!used.has(p.id)) { const v = DB.fitAt(p, slots[i]) * (0.75 + p.fit / 400); if (v > bs) { bs = v; best = p; } }
    if (best) { xi[i] = best.id; used.add(best.id); }
  }
  const subs = pool.filter(p => !used.has(p.id)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 9).map(p => p.id);
  return { form, xi, subs };
}
// fuerza de ataque y defensa de una alineación
function strength(id, line) {
  const slots = FORMS[line.form], tac = line.tac || {};
  let att = 0, def = 0, wa = 0, wd = 0, n = 0;
  line.xi.forEach((pid, i) => {
    const p = pid && S.P[pid]; const pos = slots[i];
    let r = p ? DB.fitAt(p, pos) : 35;
    if (p) r *= (0.86 + p.fit * 0.0014) * (0.95 + p.mor * 0.001);
    const g = DB.GROUP[pos], a = g === 'DEL' ? 1 : g === 'MED' ? 0.6 : g === 'DEF' ? 0.15 : 0, d = g === 'POR' ? 1.4 : g === 'DEF' ? 1 : g === 'MED' ? 0.5 : 0.1;
    att += r * a; wa += a; def += r * d; wd += d; n++;
  });
  att /= wa; def /= wd;
  const m = (tac.ment || 0), pr = (tac.press || 0) * 0.5;
  att += m * 1.4 + pr; def += -m * 1.1 + pr * 0.6 + (tac.line || 0) * 0.3;
  const ai = S.club === id ? 0 : DIFFS[S.diff].ai;
  if (S.club === id && S.train) { const b = myBonus(); att += b.att; def += b.def; }
  return { att: att + ai, def: def + ai, all: (att + def) / 2 + ai };
}
function lineFor(id) {
  if (id === S.club) {
    const t = S.tac, ok = t.xi.every(pid => pid && S.P[pid] && S.P[pid].t === id && avail(S.P[pid]));
    if (!ok) fixXI();
    return { form: S.tac.form, xi: S.tac.xi.slice(), subs: S.tac.subs.slice(), tac: S.tac };
  }
  const t = S.TM[id]; t.form = t.form || D.FORMATIONS[(id.charCodeAt(0) + id.length) % 3];
  const l = bestXI(id, t.form); l.tac = { ment: 0, press: 0, line: 0 }; return l;
}
// si tu plantilla se queda corta (contratos que acaban), el club completa hasta 18 con jugadores libres baratos
function autoFill() {
  const sq = squad(S.club); if (sq.length >= 18) return;
  const need = { POR: 2, DEF: 6, MED: 6, DEL: 4 }, have = g => squad(S.club).filter(p => DB.GROUP[p.pos] === g).length, lvl = teamRating(S.club), got = [];
  while (squad(S.club).length < 18) {
    const g = Object.keys(need).sort((a, b) => have(a) / need[a] - have(b) / need[b])[0];
    let p = Object.values(S.P).filter(x => !x.t && !x.ret && DB.GROUP[x.pos] === g && x.age < 33 && ovr(x) <= lvl + 2).sort((a, b) => ovr(b) - ovr(a))[0];
    if (!p) { p = DB.newgen({ team: null, year: S.year, q: Math.max(55, lvl - 6), pos: g, age: ri(20, 28), nat: Math.random() < 0.8 ? 'ESP' : null, gem: 0.02 }); S.P[p.id] = p; }
    p.t = S.club; p.w = Math.max(2, Math.round(DB.wageOf(p) * 0.8)); p.c = S.year + 1; p.num = 0; p.mor = clamp(p.mor + 10, 0, 100); got.push(p);
  }
  if (got.length) addNews('Plantilla completada', `Te habías quedado con menos de 18 jugadores, así que el club ha fichado gratis a ${got.map(p => `${p.n} (${p.pos}, ${ovr(p)})`).join(', ')} con contrato de 1 año. Puedes buscar mejores jugadores en Fichajes.`, { kind: 'mkt' });
}
// dorsales: ninguno vacío ni repetido en tu plantilla
function fixNums() {
  const sq = squad(S.club), cnt = {}; sq.forEach(p => { cnt[p.num] = (cnt[p.num] || 0) + 1; });
  const used = new Set(sq.map(p => p.num));
  for (const p of sq) if (!p.num || cnt[p.num] > 1) { cnt[p.num]--; let n = 2; while (used.has(n)) n++; used.add(n); p.num = n; }
}
// si falta alguien (lesión, sanción, venta) se cubre el hueco con el mejor disponible
function fixXI() {
  fixNums();
  const t = S.tac, slots = FORMS[t.form], used = new Set();
  const ok = pid => pid && S.P[pid] && S.P[pid].t === S.club && avail(S.P[pid]);
  t.xi = t.xi.map(pid => ok(pid) && !used.has(pid) ? (used.add(pid), pid) : null);
  const pool = squad(S.club).filter(p => avail(p) && !used.has(p.id));
  t.xi.forEach((pid, i) => { if (pid) return; let best = null, bs = -1; for (const p of pool) if (!used.has(p.id)) { const v = DB.fitAt(p, slots[i]); if (v > bs) { bs = v; best = p; } } if (best) { t.xi[i] = best.id; used.add(best.id); } });
  t.subs = t.subs.filter(pid => ok(pid) && !used.has(pid)); for (const p of pool.sort((a, b) => ovr(b) - ovr(a))) if (t.subs.length < 9 && !used.has(p.id) && !t.subs.includes(p.id)) t.subs.push(p.id);
}
const teamRating = id => { const l = id === S.club ? lineFor(id) : bestXI(id, '4-3-3'); return Math.round(l.xi.reduce((s, pid, i) => s + (pid ? DB.fitAt(S.P[pid], FORMS[l.form][i]) : 40), 0) / 11); };

// ---------------------------------------------------------------- simulación de un partido
function simMatch(h, a, o) {
  o = o || {};
  const lh = o.lh || lineFor(h), la = o.la || lineFor(a), sh = strength(h, lh), sa = strength(a, la);
  const home = o.neutral ? 0 : 0.22;
  const eh = clamp(1.3 * Math.exp((sh.att - sa.def) / 11) + home, 0.15, 4.5), ea = clamp(1.05 * Math.exp((sa.att - sh.def) / 11), 0.12, 4.2);
  const res = { h, a, hg: poisson(eh), ag: poisson(ea), ev: [], pl: {}, lh, la };
  const W = { DC: 6, ED: 3.4, EI: 3.4, MCO: 2.8, MC: 1.3, MCD: 0.6, LD: 0.45, LI: 0.45, DFC: 0.4, POR: 0 };
  const mk = (line, side) => line.xi.forEach((pid, i) => { if (pid) res.pl[pid] = { side, pos: FORMS[line.form][i], g: 0, as: 0, f: 0, y: 0, r: 0, rt: 6.2 + Math.random() * 0.9, min: 90 }; });
  mk(lh, 0); mk(la, 1);
  const scorer = (line, w) => { const ids = line.xi.map((pid, i) => [pid, FORMS[line.form][i]]).filter(x => x[0]); const x = pickW(ids, y => w(y[1]) * (ovr(S.P[y[0]]) / 70) ** 2 + 0.01); return x && x[0]; };
  for (const [side, n, line] of [[0, res.hg, lh], [1, res.ag, la]]) for (let k = 0; k < n; k++) {
    const g = scorer(line, p => W[p]), as = Math.random() < 0.72 ? scorer(line, p => p === 'POR' ? 0.05 : W[p] * 0.5 + (DB.GROUP[p] === 'MED' ? 2 : 0.3)) : null;
    res.ev.push({ m: ri(1, 90), k: 'g', side, pid: g, as: as !== g ? as : null });
    res.pl[g].g++; res.pl[g].rt += 1.1; if (as && as !== g) { res.pl[as].as++; res.pl[as].rt += 0.6; }
  }
  for (const [side, line] of [[0, lh], [1, la]]) {
    const ids = line.xi.filter(Boolean);
    for (const pid of ids) { const pl = res.pl[pid], p = S.P[pid], gr = DB.GROUP[pl.pos]; pl.f = poisson(gr === 'DEF' ? 1.2 : gr === 'MED' ? 1 : gr === 'POR' ? 0.05 : 0.7); }
    const yc = poisson(1.8);
    for (let k = 0; k < yc; k++) { const pid = pickW(ids, x => res.pl[x].f + 0.2); res.pl[pid].y++; res.ev.push({ m: ri(5, 90), k: 'y', side, pid }); if (res.pl[pid].y === 2) { res.pl[pid].r = 1; res.ev.push({ m: ri(60, 90), k: 'r', side, pid }); } }
    if (Math.random() < 0.05) { const pid = pickW(ids, x => res.pl[x].f + 0.1); if (!res.pl[pid].r) { res.pl[pid].r = 1; res.ev.push({ m: ri(10, 90), k: 'r', side, pid }); } }
    if (Math.random() < 0.09 * DIFFS[S.diff].inj * (side === (h === S.club ? 0 : 1) ? (1 - S.fac.med * 0.08) : 1)) { const pid = ids[ri(0, ids.length - 1)]; res.pl[pid].inj = 1; res.ev.push({ m: ri(5, 88), k: 'i', side, pid }); }
    for (const pid of ids) { const pl = res.pl[pid]; if (pl.f > S.P[pid].flim) { pl.inj = 2; res.ev.push({ m: ri(50, 90), k: 'i', side, pid, foul: true }); } }
  }
  // portero y defensas: valoración según goles encajados
  for (const pid in res.pl) { const pl = res.pl[pid], ga = pl.side ? res.hg : res.ag, gf = pl.side ? res.ag : res.hg; if (pl.pos === 'POR' || DB.GROUP[pl.pos] === 'DEF') pl.rt += (ga === 0 ? 0.9 : -0.35 * ga); pl.rt += (gf > ga ? 0.3 : gf < ga ? -0.3 : 0); pl.rt = clamp(Math.round(pl.rt * 10) / 10, 3, 10); }
  if (o.ko && res.hg === res.ag) { // prórroga y penaltis
    if (Math.random() < 0.3) { const side = Math.random() < (sh.all / (sh.all + sa.all)) ? 0 : 1; if (side) res.ag++; else res.hg++; const line = side ? la : lh, g = scorer(line, p => W[p]); res.pl[g].g++; res.ev.push({ m: ri(91, 120), k: 'g', side, pid: g }); res.et = true; }
    else { const ph = ri(2, 5), pa = ph + (Math.random() < 0.5 ? 1 : -1); res.pens = [ph, Math.max(0, pa)]; }
  }
  res.ev.sort((x, y) => x.m - y.m);
  res.sh = [res.hg * 2 + ri(4, 9), res.ag * 2 + ri(3, 8)]; res.pos = clamp(Math.round(50 + (sh.all - sa.all) * 1.6 + rnd(-6, 6)), 28, 72);
  return res;
}
const winnerOf = r => r.hg > r.ag ? r.h : r.ag > r.hg ? r.a : r.pens ? (r.pens[0] > r.pens[1] ? r.h : r.a) : null;

// aplica las consecuencias de un partido a los jugadores y al club del usuario
function applyMatch(res, comp) {
  const { h, a } = res, isMe = h === S.club || a === S.club;
  for (const pid in res.pl) {
    const p = S.P[pid], pl = res.pl[pid]; if (!p) continue;
    p.s.pj++; p.tpj++; p.s.g += pl.g; p.tg += pl.g; if (p.t === S.club) { const cs = p.cs || (p.cs = {}), c = cs[S.club] || (cs[S.club] = [0, 0, 0]); c[0]++; c[1] += pl.g; c[2] = p.num; } p.s.as += pl.as; p.s.rt += pl.rt; p.s.yc += pl.y; if (pl.r) p.s.rc++;
    p.fit = clamp(p.fit - (pl.min || 90) / 90 * rnd(9, 16) * (p.t === S.club ? 1 + (S.tac.press || 0) * 0.15 : 1), 35, 100);
    p.load = (p.load || 0) + (pl.min || 90) / 90 * 10;
    if (p.t === S.club && !pl.inj && Math.random() < injRisk(p)) { const k = pickW(INJ2, x => x.w); pl.inj = 3; p.injK = k; }
    if (pl.r) p.sus = Math.max(p.sus, 1);
    else if (pl.y && comp === 'L') { p.yc += pl.y; if (p.yc >= 5) { p.yc = 0; p.sus = 1; } }
    if (pl.inj) {
      const med = p.t === S.club ? S.fac.med : 2;
      p.inj = Math.max(1, Math.round((pl.inj === 3 && p.injK ? ri(p.injK.d[0], p.injK.d[1]) : pl.inj === 2 ? ri(1, 3) : ri(1, 7)) * (1 - med * 0.09 - (p.t === S.club ? st('med') * 0.06 : 0)))); p.injT = pl.inj === 3 && p.injK ? p.injK.n + ' (por cansancio)' : pl.inj === 2 ? 'Sobrecarga por exceso de faltas' : INJ[ri(0, INJ.length - 1)]; p.injK = null; p.injG = p.inj >= 8 ? 'Grave' : p.inj >= 4 ? 'Media' : 'Leve';
      if (p.t === S.club) addNews(`Lesión: ${p.n}`, `${p.injT}. Estará fuera ${p.inj} ${p.inj === 1 ? 'partido' : 'partidos'}.${pl.inj === 2 ? ` Hizo ${pl.f} faltas y su límite es ${p.flim}.` : ''}`, { kind: 'inj' });
    }
  }
  if (!isMe) return;
  S.lastMatch = S.ci; S.talk = null;
  const mine = h === S.club ? 0 : 1, gf = mine ? res.ag : res.hg, ga = mine ? res.hg : res.ag;
  const w = winnerOf(res), won = w ? w === S.club : null;
  S.rec.pj++; S.rec.gf += gf; S.rec.ga += ga; if (won === true || (gf > ga)) S.rec.w++; else if (gf === ga && !res.pens) S.rec.d++; else S.rec.l++;
  S.mgr.pj++; if (gf > ga) S.mgr.w++; else if (gf === ga) S.mgr.d++; else S.mgr.l++;
  const dm = gf > ga ? 4 : gf === ga ? 0 : -5 * (1 - pk('moral') * 0.2) * (1 - st('psi') * 0.1);
  S.lastRes = { gf, ga, vs: mine ? h : a, comp, ci: S.ci }; S.fans = clamp((S.fans == null ? 60 : S.fans) + (gf > ga ? 1.5 : gf < ga ? -2 : 0), 0, 100);
  if (S.hype != null && S.ci - S.hype <= 4 && gf < ga) S.board.conf = clamp(S.board.conf - 2, 0, 100);
  misHit('play'); if (gf > ga) misHit('win'); misHit('goals', gf); if (ga === 0) misHit('clean');
  for (const p of squad(S.club)) { const played = !!res.pl[p.id]; p.mor = clamp(p.mor + dm * 0.6 + (played ? 1.5 : ovr(p) > teamRating(S.club) ? -1.6 : -0.3), 5, 100); }
  const exp = S.board.expect || 0;
  S.board.conf = clamp(S.board.conf + (gf > ga ? 2.5 : gf === ga ? 0.3 : -3.2) / DIFFS[S.diff].patience * (comp === 'L' ? 1 : 0.6) + (gf - ga) * 0.25, 0, 100);
  S.cr += gf > ga ? 40 + pk('primas') * 15 : gf === ga ? 15 : 5; S.cr += gf * 5;
  { const sd = stad(), cap = FAC.est.cap[S.fac.est]; sd.socios = Math.round(clamp(sd.socios + (gf > ga ? cap * 0.004 : gf < ga ? -cap * 0.003 : 0) + (sd.price === 0 ? cap * 0.001 : sd.price === 2 ? -cap * 0.001 : 0), 200, cap)); }
  { const ch = clubH(), vs = mine ? h : a, dd = gf - ga; if (!ch.big || dd > ch.big.gf - ch.big.ga) ch.big = { gf, ga, vs, y: S.year }; if (!ch.worst || dd < ch.worst.gf - ch.worst.ga) ch.worst = { gf, ga, vs, y: S.year }; }
  if (h === S.club && comp !== 'N') { const sd = stad(), pr = PRICES[sd.price], cap = FAC.est.cap[S.fac.est], occ = clamp(0.55 + S.TM[S.club].rep / 200 + (S.rec.w - S.rec.l) * 0.01 + pr.occ + ((S.fans == null ? 60 : S.fans) - 60) * 0.002 + rnd(-0.05, 0.08), 0.35, 1), price = (T(S.club).div === 1 ? 48 : 24) * pr.m;
    sd.last = Math.round(cap * occ); if (sd.last > sd.rec) sd.rec = sd.last;
    const inc = cap * occ * price / 1e6 * (comp === 'U' ? 2.2 : comp === 'E' ? 1.5 : comp === 'K' ? 1.25 : 1) * (1 + pk('taquilla') * 0.12); S.money += inc; S.fin.tickets += inc; res.gate = Math.round(cap * occ); }
}

// ---------------------------------------------------------------- calendarios
function roundRobin(ids, double) {
  const n = ids.length % 2 ? ids.concat([null]) : ids.slice(), m = n.length, R = [];
  shuffle(n);
  for (let r = 0; r < m - 1; r++) {
    const fx = [];
    for (let i = 0; i < m / 2; i++) { const x = n[i], y = n[m - 1 - i]; if (x && y) fx.push(r % 2 ? { h: y, a: x } : { h: x, a: y }); }
    R.push(fx); n.splice(1, 0, n.pop());
  }
  if (double) return R.concat(R.map(fx => fx.map(f => ({ h: f.a, a: f.h }))));
  return R;
}
function table(lg) {
  const t = {}; for (const id of lg.ids) t[id] = { id, pj: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  for (const R of lg.fx) for (const f of R) if (f.r) {
    const A = t[f.h], B = t[f.a]; if (!A || !B) continue;
    A.pj++; B.pj++; A.gf += f.r[0]; A.ga += f.r[1]; B.gf += f.r[1]; B.ga += f.r[0];
    if (f.r[0] > f.r[1]) { A.w++; B.l++; A.pts += 3; A.form.push('V'); B.form.push('D'); } else if (f.r[0] < f.r[1]) { B.w++; A.l++; B.pts += 3; A.form.push('D'); B.form.push('V'); } else { A.d++; B.d++; A.pts++; B.pts++; A.form.push('E'); B.form.push('E'); }
  }
  return Object.values(t).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || S.TM[y.id].rep - S.TM[x.id].rep);
}
const posOf = (div, id) => { const lg = S.L[div]; return lg ? table(lg).findIndex(r => r.id === id) + 1 : 0; };
function uclLeague(ids) { // fase liga: 8 jornadas contra rivales distintos
  const R = [], met = new Set(), key = (x, y) => x < y ? x + '|' + y : y + '|' + x;
  for (let r = 0; r < 8; r++) {
    let ok = false;
    for (let tries = 0; tries < 60 && !ok; tries++) {
      const pool = shuffle(ids.slice()), fx = []; ok = true;
      while (pool.length) { const x = pool.pop(); const j = pool.findIndex(y => !met.has(key(x, y))); if (j < 0) { ok = false; break; } const y = pool.splice(j, 1)[0]; fx.push(r % 2 ? { h: x, a: y } : { h: y, a: x }); }
      if (ok) { fx.forEach(f => met.add(key(f.h, f.a))); R.push(fx); }
    }
    if (!ok) { const pool = shuffle(ids.slice()), fx = []; while (pool.length > 1) fx.push({ h: pool.pop(), a: pool.pop() }); R.push(fx); }
  }
  return R;
}
function newSeason(first) {
  const y = S.year, div = d => Object.values(S.TM).filter(t => t.div === d).map(t => t.id);
  const full = S.opts.len === 'full';
  S.L = { 1: { ids: div(1), fx: roundRobin(div(1), full) }, 2: { ids: div(2), fx: roundRobin(div(2), full) } };
  // Copa del Rey: Primera, Segunda y los mejores de Primera Federación hasta 64
  const d3 = div(3).sort((x, z) => S.TM[z].rep - S.TM[x].rep);
  const copa = div(1).concat(div(2), d3.slice(0, 64 - div(1).length - div(2).length));
  S.copa = { alive: copa, rounds: [], names: ['Treintaidosavos', 'Dieciseisavos', 'Octavos', 'Cuartos', 'Semifinal', 'Final'] };
  // Europa: los 4 primeros a la Champions y el 5.º y el 6.º (o el campeón de Copa) a la Europa League
  const foreign = Object.values(S.TM).filter(t => t.div >= 10).sort((x, z) => z.rep - x.rep).map(t => t.id);
  let uclEs, uelEs;
  if (first) { const pool = D.POOLS.champions; uclEs = pool.filter(id => S.TM[id] && S.TM[id].div === 1).slice(0, 4); uelEs = div(1).filter(id => !uclEs.includes(id)).sort((x, z) => S.TM[z].rep - S.TM[x].rep).slice(0, 2); }
  else { uclEs = S.next.ucl.filter(id => S.TM[id] && S.TM[id].div === 1).slice(0, 4); uelEs = S.next.uel.filter(id => S.TM[id] && S.TM[id].div === 1 && !uclEs.includes(id)).slice(0, 2); }
  const uclF = foreign.slice(0, 32), uelF = foreign.filter(id => !uclF.includes(id)).slice(0, 16 - uelEs.length);
  S.ucl = { ids: uclEs.concat(uclF), fx: [], ko: [] }; S.ucl.fx = uclLeague(S.ucl.ids);
  S.uel = { ids: uelEs.concat(uelF), ko: [] };
  { // Conference League: el 7.º de Primera y equipos europeos de menor nivel
    let ues = first ? div(1).filter(id => !uclEs.includes(id) && !uelEs.includes(id)).sort((x, z) => S.TM[z].rep - S.TM[x].rep).slice(0, 1) : ((S.next.uecl || []).filter(id => S.TM[id] && S.TM[id].div === 1 && !uclEs.includes(id) && !uelEs.includes(id)).slice(0, 1));
    const used = new Set(S.ucl.ids.concat(S.uel.ids)); let pool = foreign.filter(id => !used.has(id) && S.TM[id].div < 20).slice(0, 16 - ues.length);
    if (ues.length + pool.length < 16) pool = pool.concat(div(1).concat(div(2)).filter(id => !used.has(id) && !ues.includes(id) && !pool.includes(id)).sort((x, z) => S.TM[z].rep - S.TM[x].rep).slice(0, 16 - ues.length - pool.length));
    S.uecl = { ids: ues.concat(pool), ko: [] };
  }
  S.po = null;
  // fechas
  const n2 = S.L[2].fx.length, cal = [];
  for (let i = 0; i < n2; i++) cal.push({ k: 'L', r: i });
  const ins = (frac, ev) => { const at = Math.min(cal.length, Math.round(frac * n2) + cal.filter(e => e.k !== 'L' && e.at <= frac).length); ev.at = frac; cal.splice(at, 0, ev); };
  [0.1, 0.24, 0.4, 0.55, 0.7, 0.86].forEach((f, i) => ins(f, { k: 'C', r: i }));
  for (let i = 0; i < 8; i++) ins(0.06 + i * 0.065, { k: 'U', r: i });
  [0.62, 0.72, 0.82, 0.93].forEach((f, i) => { ins(f, { k: 'UK', r: i }); ins(f + 0.01, { k: 'E', r: i }); ins(f + 0.02, { k: 'K', r: i }); });
  cal.push({ k: 'PO', r: 0 }, { k: 'PO', r: 1 });
  S.cal = cal; S.ci = 0; S.pre = true;
  S.win = { from: Math.floor(cal.length * 0.48), to: Math.floor(cal.length * 0.48) + 3 };
  for (const p of Object.values(S.P)) p.s = { pj: 0, g: 0, as: 0, yc: 0, rc: 0, rt: 0 };
  S.rec = { pj: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; S.fin = { tickets: 0, tv: 0, wages: 0, transfers: 0, prizes: 0, fac: 0 };
  setObjectives();
}
const windowOpen = () => S.pre || (S.ci >= S.win.from && S.ci <= S.win.to);

// ---------------------------------------------------------------- objetivos de la directiva
function setObjectives() {
  if (!S.L[T(S.club).div]) { S.board = { conf: 50, league: { txt: '—', pos: 99 }, cup: { txt: '—', r: 0 }, money: { txt: '' }, expect: 99, start: S.money }; return; }
  const div = T(S.club).div, ids = S.L[div].ids.slice().sort((x, z) => teamRating(z) - teamRating(x)), rank = ids.indexOf(S.club) + 1;
  let o;
  if (div === 2) o = rank <= 3 ? { txt: 'Ascender a Primera', pos: 2 } : rank <= 8 ? { txt: 'Jugar el playoff de ascenso', pos: 6 } : rank <= 15 ? { txt: 'Acabar en la mitad de la tabla', pos: 12 } : { txt: 'Evitar el descenso', pos: 18 };
  else o = rank <= 2 ? { txt: 'Ganar la Liga', pos: 1 } : rank <= 5 ? { txt: 'Clasificarse para la Champions', pos: 4 } : rank <= 8 ? { txt: 'Puestos europeos', pos: 6 } : rank <= 14 ? { txt: 'Acabar en la mitad de la tabla', pos: 12 } : { txt: 'Salvarse', pos: 17 };
  const cup = div === 1 ? { txt: 'Llegar a cuartos de la Copa', r: 3 } : { txt: 'Pasar dos rondas de Copa', r: 2 };
  S.board = { conf: S.board ? clamp(S.board.conf * 0.4 + 36, 30, 80) : 60, league: o, cup, money: { txt: 'No acabar la temporada en números rojos' }, expect: o.pos, start: S.money };
  addNews('Objetivos de la directiva', `${o.txt} (puesto ${o.pos} o mejor). ${cup.txt}. ${S.board.money.txt}.`, { kind: 'board' });
}

// ---------------------------------------------------------------- avanzar una fecha
function eventMatches(ev) {
  if (ev.k === 'L') { const out = []; for (const d of [1, 2]) { const R = S.L[d].fx[ev.r]; if (R) R.forEach(f => out.push(Object.assign(f, { comp: 'L', div: d }))); } return out; }
  if (ev.k === 'C') {
    if (!S.copa.rounds[ev.r]) { const al = shuffle(S.copa.alive.slice()); const fx = []; while (al.length > 1) { const x = al.pop(), y = al.pop(); const lowHome = S.TM[x].div >= S.TM[y].div; fx.push(lowHome ? { h: x, a: y } : { h: y, a: x }); } S.copa.rounds[ev.r] = fx; }
    return S.copa.rounds[ev.r].map(f => Object.assign(f, { comp: 'C', ko: true, neutral: ev.r === 5 }));
  }
  if (ev.k === 'U') return (S.ucl.fx[ev.r] || []).map(f => Object.assign(f, { comp: 'U' }));
  if (ev.k === 'UK') {
    if (!S.ucl.ko[ev.r]) {
      let al;
      if (ev.r === 0) { al = uclTable().slice(0, 16).map(r => r.id); const fx = []; for (let i = 0; i < 8; i++) fx.push({ h: al[i], a: al[15 - i] }); S.ucl.ko[0] = fx; }
      else { al = S.ucl.ko[ev.r - 1].map(f => winnerOf2(f)); const fx = []; for (let i = 0; i < al.length; i += 2) fx.push({ h: al[i], a: al[i + 1] }); S.ucl.ko[ev.r] = fx; }
    }
    return S.ucl.ko[ev.r].map(f => Object.assign(f, { comp: 'U', ko: true, neutral: ev.r === 3 }));
  }
  if (ev.k === 'E') {
    if (!S.uel.ko[ev.r]) { const al = ev.r === 0 ? shuffle(S.uel.ids.slice()) : S.uel.ko[ev.r - 1].map(winnerOf2); const fx = []; for (let i = 0; i + 1 < al.length; i += 2) fx.push({ h: al[i], a: al[i + 1] }); S.uel.ko[ev.r] = fx; }
    return S.uel.ko[ev.r].map(f => Object.assign(f, { comp: 'E', ko: true, neutral: ev.r === 3 }));
  }
  if (ev.k === 'K') {
    if (!S.uecl) return [];
    if (!S.uecl.ko[ev.r]) { const al = ev.r === 0 ? shuffle(S.uecl.ids.slice()) : S.uecl.ko[ev.r - 1].map(winnerOf2); const fx = []; for (let i = 0; i + 1 < al.length; i += 2) fx.push({ h: al[i], a: al[i + 1] }); S.uecl.ko[ev.r] = fx; }
    return S.uecl.ko[ev.r].map(f => Object.assign(f, { comp: 'K', ko: true, neutral: ev.r === 3 }));
  }
  if (ev.k === 'PO') {
    if (!S.po) { const t = table(S.L[2]); S.po = { semi: [{ h: t[5].id, a: t[2].id }, { h: t[4].id, a: t[3].id }], fin: null }; }
    if (ev.r === 0) return S.po.semi.map(f => Object.assign(f, { comp: 'P', ko: true }));
    if (!S.po.fin) S.po.fin = [{ h: winnerOf2(S.po.semi[1]), a: winnerOf2(S.po.semi[0]) }];
    return S.po.fin.map(f => Object.assign(f, { comp: 'P', ko: true, neutral: true }));
  }
  return [];
}
const winnerOf2 = f => f.w || (f.r ? (f.r[0] > f.r[1] ? f.h : f.r[1] > f.r[0] ? f.a : f.pens ? (f.pens[0] > f.pens[1] ? f.h : f.a) : f.h) : null);
function uclTable() { return table({ ids: S.ucl.ids, fx: S.ucl.fx }); }
const COMPN = { L: 'Liga', C: 'Copa del Rey', U: 'Champions League', E: 'Europa League', K: 'Conference League', P: 'Playoff de ascenso', N: 'Amistoso' };
function evName(ev) {
  if (!ev) return '';
  if (ev.k === 'L') return `Jornada ${ev.r + 1}`;
  if (ev.k === 'C') return `Copa del Rey · ${S.copa.names[ev.r]}`;
  if (ev.k === 'U') return `Champions · Fase liga ${ev.r + 1}`;
  if (ev.k === 'UK') return `Champions · ${['Octavos', 'Cuartos', 'Semifinal', 'Final'][ev.r]}`;
  if (ev.k === 'E') return `Europa League · ${['Octavos', 'Cuartos', 'Semifinal', 'Final'][ev.r]}`;
  if (ev.k === 'K') return `Conference League · ${['Octavos', 'Cuartos', 'Semifinal', 'Final'][ev.r]}`;
  return `Playoff de ascenso · ${ev.r ? 'Final' : 'Semifinales'}`;
}
// el partido del usuario en la fecha actual (o null)
function myFixture() { const ev = S.cal[S.ci]; if (!ev) return null; const fx = eventMatches(ev).find(f => !f.r && (f.h === S.club || f.a === S.club)); return fx || null; }
function recordFixture(f, res) {
  f.r = [res.hg, res.ag]; if (res.pens) f.pens = res.pens; f.w = winnerOf(res);
  f.ev = res.ev.filter(e => e.k === 'g' || e.k === 'r').map(e => [e.m, e.k, e.side, S.P[e.pid] ? S.P[e.pid].n : '']);
  applyMatch(res, f.comp);
}
// juega (simula) todo lo que queda de la fecha actual y pasa a la siguiente
function advance(userRes) {
  if (S.fired) return;
  const ev = S.cal[S.ci]; if (!ev) return endSeason();
  if (S.pre) { S.pre = false; preseasonDone(); }
  const fxs = eventMatches(ev);
  for (const f of fxs) {
    if (f.r) continue;
    if (!S.TM[f.h] || !S.TM[f.a]) { f.r = [0, 0]; f.w = f.h || f.a; continue; }
    const res = userRes && (f.h === S.club || f.a === S.club) ? userRes : simMatch(f.h, f.a, { ko: f.ko, neutral: f.neutral });
    recordFixture(f, res);
  }
  if (ev.k === 'C') { S.copa.alive = S.copa.rounds[ev.r].map(winnerOf2); if (ev.r === 5) S.copa.champ = S.copa.alive[0]; if (S.copa.rounds[ev.r].some(f => f.h === S.club || f.a === S.club)) { S.cupRound = ev.r + (S.copa.alive.includes(S.club) ? 1 : 0); if (S.copa.alive.includes(S.club)) S.money += [0.2, 0.3, 0.6, 1, 2, 4][ev.r], S.fin.prizes += [0.2, 0.3, 0.6, 1, 2, 4][ev.r]; } }
  if (ev.k === 'UK' && ev.r === 3) S.ucl.champ = winnerOf2(S.ucl.ko[3][0]);
  if (ev.k === 'E' && ev.r === 3) S.uel.champ = winnerOf2(S.uel.ko[3][0]);
  if (ev.k === 'K' && ev.r === 3 && S.uecl) S.uecl.champ = winnerOf2(S.uecl.ko[3][0]);
  if (S.ci === Math.floor(S.cal.length / 2)) midReview();
  if (ev.k === 'U' && S.ucl.ids.includes(S.club)) { S.money += 1.2; S.fin.prizes += 1.2; }
  weekly();
  S.ci++;
  if (S.ci >= S.cal.length) endSeason(); else { checkBoard(); save(); }
  emit();
}
// cosas de cada semana: sueldos, televisión, recuperación, sanciones, mercado de la IA, ofertas...
function weekly() {
  const my = squad(S.club), wages = my.reduce((s, p) => s + p.w, 0) / 1000;
  const div = T(S.club).div, tv = div === 1 ? 1.5 : 0.32, spons = Math.max(0.03, (T(S.club).rep - 55) * 0.02) * (div === 1 ? 1.6 : 1);
  const upkeep = Object.values(S.fac).reduce((s, l) => s + l * 0.01, 0);
  S.money += tv + spons - wages - upkeep; S.fin.tv += tv + spons; S.fin.wages += wages; S.fin.fac += upkeep;
  for (const p of Object.values(S.P)) {
    if (p.ret) continue;
    p.load = (p.load || 0) * 0.55;
    if (p.inj) { p.inj--; if (!p.inj) { p.injT = ''; p.injG = ''; if (p.reca && Math.random() < 0.3) { p.inj = ri(2, 3); p.injT = 'Recaída de la lesión'; p.injG = 'Leve'; if (p.t === S.club) addNews(`Recaída: ${p.n}`, `Volvió antes de tiempo y ha recaído. Fuera ${p.inj} partidos más.`, { kind: 'inj' }); } else if (p.t === S.club) addNews(`${p.n} ya está recuperado`, 'Vuelve a estar disponible.', { kind: 'inj' }); p.reca = false; } }
    else if (p.sus) p.sus--;
    p.fit = clamp(p.fit + (p.t === S.club ? 9 + S.fac.ent * 2 + st('nut') * 1.2 : 13), 30, 100);
  }
  { const tired = lineFor(S.club).xi.map(pid => S.P[pid]).filter(p => p && (p.fit < 66 || injRisk(p) > 0.03)); if (tired.length >= 3 && (S.ci - (S.rotWarn || -9)) >= 5) { S.rotWarn = S.ci; addNews('El preparador físico avisa', `${tired.length} titulares van muy cargados (${tired.slice(0, 4).map(p => p.n).join(', ')}). Rota la alineación o baja la intensidad: el riesgo de lesión es alto.`, { kind: 'inj' }); } }
  natTick();
  if (windowOpen()) { aiMarket(); aiOffers(); }
  for (const p of squad(S.club)) if (p.s.pj === 0 && S.ci > 10 && ovr(p) >= teamRating(S.club) && Math.random() < 0.1) { p.mor = clamp(p.mor - 8, 5, 100); if (p.mor < 35) addNews(`${p.n} está descontento`, 'Quiere jugar más minutos. Si no juega, su moral seguirá bajando.', { kind: 'mor' }); }
  if (S.scout.pend && S.ci >= S.scout.pend.due) deliverScout();
  // ofertas relámpago de la tienda
  if (Math.random() < 0.22) shopFlash();
  weeklyPlus();
}
function checkBoard() {
  if (S.ci < 8 || S.fired) return;
  if (S.ci % 5 === 0) { const div = T(S.club).div, pos = posOf(div, S.club); S.board.conf = clamp(S.board.conf + (S.board.league.pos - pos) * 0.8 / DIFFS[S.diff].patience, 0, 100); }
  if (S.board.conf <= 8 && posOf(T(S.club).div, S.club) > S.board.league.pos + 2) fire('La directiva ha perdido la confianza en ti después de los últimos resultados.');
  else if (S.board.conf < 25 && !S.board.warned) { S.board.warned = true; addNews('Aviso de la directiva', 'Los resultados no son los esperados. Si no mejoran, te destituiremos.', { kind: 'board' }); }
}
function clubH() { S.ch = S.ch || {}; return S.ch[S.club] || (S.ch[S.club] = { retired: {}, best: null }); }
function clubStars() { return Object.values(S.P).filter(p => p.cs && p.cs[S.club]).map(p => ({ id: p.id, n: p.n, pos: p.pos, pj: p.cs[S.club][0], g: p.cs[S.club][1], num: p.cs[S.club][2], here: p.t === S.club, ret: !!p.ret })); }
function retireNum(pid) {
  const p = P(pid), ch = clubH(); if (!p || !p.cs || !p.cs[S.club]) return { ok: false, why: 'Ese jugador no ha jugado en tu club.' };
  const [pj, g, num] = p.cs[S.club]; if (pj < 60 && g < 25) return { ok: false, why: 'Solo las leyendas (60 partidos o 25 goles con el club) pueden tener su número retirado.' };
  if (p.t === S.club) return { ok: false, why: 'Todavía juega en tu equipo: retira su número cuando se vaya o se retire.' };
  if (!num || ch.retired[num]) return { ok: false, why: 'Ese dorsal ya está retirado.' };
  ch.retired[num] = { n: p.n, y: S.year }; S.TM[S.club].rep = clamp(S.TM[S.club].rep + 1, 1, 100);
  for (const q of squad(S.club)) if (q.num === num) q.num = freeNum(S.club);
  addNews(`Dorsal ${num} retirado`, `El ${num} de ${p.n} ya no lo llevará nadie más en el club. La afición lo celebra.`, { kind: 'board' }); save(); emit(); return { ok: true };
}
function stad() { S.stads = S.stads || {}; return S.stads[S.club] || (S.stads[S.club] = { name: S.TM[S.club].stadium || `Estadio ${S.TM[S.club].name}`, price: 1, socios: Math.round(FAC.est.cap[S.fac.est] * 0.35), last: 0, rec: 0 }); }
const PRICES = [{ n: 'Barata', occ: 0.12, m: 0.75 }, { n: 'Normal', occ: 0, m: 1 }, { n: 'Cara', occ: -0.12, m: 1.35 }];
function setStadium(o) { const d = stad(); if (o.name != null) d.name = String(o.name).trim().slice(0, 40) || d.name; if (o.price != null) d.price = clamp(+o.price, 0, 2); save(); emit(); }
function midReview() {
  if (!S.L[T(S.club).div] || !S.board.league) return;
  const div = T(S.club).div, pos = posOf(div, S.club), want = S.board.league.pos, d = want - pos;
  const grade = d >= 3 ? 'Sobresaliente' : d >= 0 ? 'Notable' : d >= -3 ? 'Aprobado justo' : 'Suspenso';
  let extra = ''; if (d >= 3) { const b = div === 1 ? 4 : 1.5; S.money += b; S.fin.prizes += b; extra = ` Como premio, la directiva te da ${b} M€ extra para fichajes.`; }
  addNews('Revisión de mitad de temporada', `La directiva te pone un «${grade}»: vas ${pos}.º y el objetivo es el ${want}.º o mejor.${extra}${d < -3 ? ' Hay que mejorar en la segunda vuelta.' : ''}`, { kind: 'board' });
}
const BASK = { dinero: 'Pedir más dinero para fichajes', obras: 'Pedir que paguen una mejora de instalaciones', paciencia: 'Pedir más paciencia' };
function boardAsk(k) {
  const b = S.board; b.asked = b.asked || {};
  if (b.asked[k] === S.year) return { ok: false, why: 'Ya les pediste eso esta temporada. Vuelve a intentarlo la próxima.' };
  b.asked[k] = S.year; const div = T(S.club).div;
  if (k === 'dinero') { if (b.conf >= 60) { const m = div === 1 ? 8 : 3; S.money += m; S.fin.prizes += m; b.conf = clamp(b.conf - 6, 0, 100); save(); emit(); return { ok: true, msg: `La directiva acepta: +${m} M€ para fichajes. Ahora esperan resultados.` }; } b.conf = clamp(b.conf - 4, 0, 100); save(); emit(); return { ok: false, why: 'La directiva dice que no: primero quieren ver mejores resultados (necesitas 60 % de confianza).' }; }
  if (k === 'obras') { const f = ['ent', 'can', 'med', 'ojo'].filter(x => S.fac[x] < 5).sort((x, y) => S.fac[x] - S.fac[y])[0]; if (!f) return { ok: false, why: 'Tus instalaciones ya están al máximo.' }; if (b.conf >= 70) { S.fac[f]++; b.conf = clamp(b.conf - 8, 0, 100); save(); emit(); return { ok: true, msg: `La directiva paga la mejora: ${FAC[f].n} sube a ${S.fac[f]} ★.` }; } save(); emit(); return { ok: false, why: 'La directiva no quiere gastar en obras ahora (necesitas 70 % de confianza).' }; }
  if (k === 'paciencia') { if (b.conf < 45) { b.conf = clamp(b.conf + 10, 0, 100); b.warned = false; save(); emit(); return { ok: true, msg: 'La directiva te da un voto de confianza: +10 % de confianza. No lo desaproveches.' }; } return { ok: false, why: 'La directiva dice que no hace falta: confían en ti.' }; }
  return { ok: false, why: '' };
}
function fire(why) {
  S.fired = { why, y: S.year, offers: jobOffers() };
  S.mgr.hist.push({ y: S.year, club: T(S.club).name, div: T(S.club).div, end: 'Despedido', pj: S.rec.pj, w: S.rec.w });
  S.mgr.rep = clamp(S.mgr.rep - 8, 1, 100);
  addNews('Has sido despedido', why, { kind: 'board' }); save(); emit();
  if (S.TM[S.club].custom) S.TM[S.club].custom = 'ai';
}
function jobOffers() {
  const cur = S.club;
  const pool = Object.values(S.TM).filter(t => t.div <= 2 && t.id !== cur && (t.div === 2 || S.mgr.rep > 65)).sort((a, b) => Math.abs(a.rep - S.mgr.rep - 25) - Math.abs(b.rep - S.mgr.rep - 25));
  return shuffle(pool.slice(0, 7)).slice(0, 3).map(t => t.id);
}
function takeJob(id) {
  S.club = id; S.fired = null; S.mgr.club = id; S.board = null;
  S.tac = defaultTac(id); setObjectives(); S.board.conf = 55;
  addNews(`Nuevo club: ${T(id).name}`, `Eres el nuevo entrenador del ${T(id).name}. ¡Mucha suerte!`, { kind: 'board' });
  save(); emit();
}
function defaultTac(id) { const l = bestXI(id, '4-3-3'); return { form: '4-3-3', xi: l.xi, subs: l.subs, spots: null, ment: 0, width: 0, line: 0, press: 0, tempo: 0, pen: null, fk: null, cor: null, cap: null }; }

// ---------------------------------------------------------------- mercado
function askingPrice(p) {
  const sq = squad(p.t).sort((a, b) => ovr(b) - ovr(a)), rank = sq.findIndex(x => x.id === p.id);
  const imp = rank < 3 ? 1.55 : rank < 8 ? 1.3 : 1.1, yrs = Math.max(0, p.c - S.year);
  return Math.round(DB.valueOf(p) * imp * (yrs <= 0 ? 0.25 : yrs === 1 ? 0.8 : 1) * (1 - pk('mercado') * 0.06) * 100) / 100;
}
function wageDemand(p, toId) {
  const base = DB.wageOf(p), from = p.t && S.TM[p.t] ? S.TM[p.t].div : 3, to = S.TM[toId].div;
  return Math.max(1, Math.round(base * (1 + (to > from ? 0.35 : 0) + (p.mor < 40 ? 0.1 : 0)) * (S.mgr.rep > 70 ? 0.92 : 1)));
}
// ¿quiere venir? (los cracks no bajan de categoría)
function willJoin(p) {
  if (!p.t) return { ok: true };
  const from = S.TM[p.t], to = T(S.club);
  if (from.div < to.div && ovr(p) > teamRating(S.club) + 6) return { ok: false, why: `${p.n} no quiere bajar a ${to.div === 2 ? 'Segunda' : 'una liga menor'}.` };
  if (from.div >= 10 && to.div === 2 && ovr(p) > 76) return { ok: false, why: `${p.n} no quiere jugar en Segunda División.` };
  return { ok: true };
}
function bid(pid, fee) {
  const p = P(pid); if (!p || p.t === S.club) return { ok: false, why: 'Ese jugador ya es tuyo.' };
  if (!windowOpen() && p.t) return { ok: false, why: 'El mercado de fichajes está cerrado. Abre en pretemporada y a mitad de temporada. Los jugadores libres y la tienda funcionan siempre.' };
  if (fee > S.money) return { ok: false, why: `No tienes suficiente dinero (tienes ${money(S.money)}).` };
  const wj = willJoin(p); if (!wj.ok) return wj;
  if (p.t) { const ask = askingPrice(p); if (fee < ask * 0.92) return { ok: false, counter: ask, why: `El ${T(p.t).name} rechaza la oferta. Pide ${money(ask)}.` }; }
  return { ok: true, fee, wage: wageDemand(p, S.club) };
}
function sign(pid, fee, wage, years) {
  const p = P(pid), from = p.t;
  const dem = wageDemand(p, S.club);
  if (wage < dem * 0.9) return { ok: false, why: `${p.n} pide al menos ${dem} mil € a la semana.` };
  if (from) { S.money -= fee; S.TM[from].money += fee; S.fin.transfers -= fee; }
  p.t = S.club; p.w = wage; p.c = S.year + years; p.mor = clamp(p.mor + 15, 0, 100); p.num = freeNum(S.club, p.num); S.scout.known[p.id] = true;
  addNews(`Fichaje: ${p.n}`, `${p.n} (${DB.POSN[p.pos]}, ${ovr(p)}) llega ${from ? `desde el ${S.TM[from].name} por ${money(fee)}` : 'con la carta de libertad'}. Contrato hasta ${p.c + 1} con ${wage} mil €/semana.`, { kind: 'mkt' });
  S.news.push({ y: S.year, txt: `${p.n}: ${from ? S.TM[from].short : 'libre'} → ${T(S.club).short}${fee ? ' (' + money(fee) + ')' : ''}` });
  fixXI(); save(); emit(); return { ok: true };
}
function freeNum(team, want) { const used = new Set(squad(team).map(p => p.num)); if (team === S.club && S.ch && S.ch[team]) for (const n in S.ch[team].retired) used.add(+n); if (want && !used.has(want)) return want; let n = 2; while (used.has(n)) n++; return n; }
function sell(pid, to, fee) {
  const p = P(pid); p.t = to; p.num = freeNum(to, p.num); p.w = DB.wageOf(p); p.c = S.year + ri(2, 4); p.list = false;
  S.money += fee; S.TM[to].money -= fee; S.fin.transfers += fee;
  addNews(`Venta: ${p.n}`, `Se va al ${S.TM[to].name} por ${money(fee)}.`, { kind: 'mkt' });
  S.news.push({ y: S.year, txt: `${p.n}: ${T(S.club).short} → ${S.TM[to].short} (${money(fee)})` });
  fixXI(); save(); emit();
}
function release(pid) { const p = P(pid); if (p.loan) return 0;
  const cost = Math.max(0, p.c - S.year + 1) * p.w * 52 / 1000 * 0.5; S.money -= cost; p.t = null; p.list = false; addNews(`Rescisión: ${p.n}`, `Pagas ${money(cost)} de indemnización. Ahora es jugador libre.`, { kind: 'mkt' }); fixXI(); save(); emit(); return cost; }
function renew(pid, wage, years) {
  const p = P(pid), dem = Math.round(DB.wageOf(p) * (p.mor < 40 ? 1.25 : 1.05));
  if (p.age >= 34 && years > 1) return { ok: false, why: `Con ${p.age} años solo acepta un año más.` };
  if (wage < dem * 0.92) return { ok: false, why: `Pide ${dem} mil € a la semana.` };
  p.w = wage; p.c = S.year + years; p.mor = clamp(p.mor + 10, 0, 100); save(); emit(); return { ok: true };
}
// la IA ficha entre ella (también jugadores libres)
function aiMarket() {
  const buyers = Object.values(S.TM).filter(t => t.id !== S.club && t.div <= 11).sort(() => Math.random() - 0.5).slice(0, 5);
  for (const b of buyers) {
    const sq = squad(b.id); if (sq.length >= 28) continue;
    const need = ['POR', 'DEF', 'MED', 'DEL'].map(g => [g, sq.filter(p => DB.GROUP[p.pos] === g).length / ({ POR: 3, DEF: 8, MED: 8, DEL: 5 }[g])]).sort((x, y) => x[1] - y[1])[0][0];
    const lvl = teamRating(b.id);
    const cands = Object.values(S.P).filter(p => !p.ret && p.t !== b.id && p.t !== S.club && !p.loan && !String(p.t).includes('#') && DB.GROUP[p.pos] === need && ovr(p) >= lvl - 1 && ovr(p) <= lvl + 5 && p.age < 32).slice(0, 400);
    if (!cands.length) continue;
    const p = cands[ri(0, cands.length - 1)], fee = p.t ? askingPrice(p) : 0;
    if (fee > b.money) continue;
    if (p.t && S.TM[p.t] && squad(p.t).length < 18) continue;
    const from = p.t; if (from) { S.TM[from].money += fee; } b.money -= fee;
    p.t = b.id; p.num = freeNum(b.id, p.num); p.c = S.year + ri(2, 4); p.w = DB.wageOf(p);
    S.news.push({ y: S.year, txt: `${p.n}: ${from ? S.TM[from].short : 'libre'} → ${b.short}${fee ? ' (' + money(fee) + ')' : ''}` });
  }
  if (S.news.length > 120) S.news.splice(0, S.news.length - 120);
}
// ofertas de otros clubes por tus jugadores
function aiOffers() {
  const my = squad(S.club); if (!my.length || S.inbox.filter(m => m.kind === 'offer' && !m.done).length > 3) return;
  for (const p of my) {
    const chance = p.list ? 0.45 : ovr(p) > teamRating(S.club) + 3 ? 0.06 : 0.015; if (Math.random() > chance) continue;
    const clubs = Object.values(S.TM).filter(t => t.id !== S.club && teamRating(t.id) >= ovr(p) - 3 && t.money > DB.valueOf(p) * 0.8);
    if (!clubs.length) continue;
    const c = clubs[ri(0, clubs.length - 1)], fee = Math.round(DB.valueOf(p) * rnd(0.85, p.list ? 1.15 : 1.5) * 100) / 100;
    addNews(`Oferta por ${p.n}`, `El ${c.name} ofrece ${money(fee)} por ${p.n} (valor ${money(DB.valueOf(p))}).`, { kind: 'offer', pid: p.id, to: c.id, fee });
    return;
  }
}
// ---------------------------------------------------------------- ojeadores
const REG = { sud: ['ARG', 'BRA', 'COL', 'URU', 'CHI', 'PER', 'ECU', 'PAR', 'VEN', 'MEX', 'BOL'], afr: ['MAR', 'SEN', 'NGA', 'CIV', 'GHA', 'CMR', 'ALG', 'TUN', 'EGY', 'MLI', 'GUI', 'GAB'] };
function scoutOrder(f) {
  const cost = 0.08 + S.fac.ojo * 0.02;
  if (S.scout.pend) return { ok: false, why: 'Tus ojeadores ya están trabajando en un informe.' };
  if (S.money < cost) return { ok: false, why: 'No tienes dinero para el informe.' };
  S.money -= cost; S.scout.pend = Object.assign({ due: S.ci + (S.fac.ojo >= 4 || st('ojo') >= 3 ? 1 : 2) + (f.reg === 'sud' || f.reg === 'afr' ? 1 : 0) }, f); save(); emit(); return { ok: true, cost };
}
function deliverScout() {
  const f = S.scout.pend; S.scout.pend = null;
  const list = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && (!f.g || DB.GROUP[p.pos] === f.g) && p.age <= (f.age || 40) && (!f.reg || (f.reg === 'es' ? S.TM[p.t] && S.TM[p.t].div <= 3 : f.reg === 'eu' ? S.TM[p.t] && S.TM[p.t].div >= 10 : f.reg === 'sud' ? REG.sud.includes(p.nat) : f.reg === 'afr' ? REG.afr.includes(p.nat) : f.reg === 'jov' ? p.age <= 19 : !p.t)))
    .map(p => [p, p.pot + (p.pot - ovr(p)) * 0.4 - DB.valueOf(p) * 0.05 + Math.random() * (16 - S.fac.ojo * 2)]).sort((x, y) => y[1] - x[1]).slice(0, 4 + S.fac.ojo).map(x => x[0]);
  list.forEach(p => { S.scout.known[p.id] = true; });
  S.scout.reports.unshift({ y: S.year, ci: S.ci, f, ids: list.map(p => p.id) }); if (S.scout.reports.length > 10) S.scout.reports.length = 10;
  addNews('Informe de los ojeadores', `Han encontrado ${list.length} jugadores: ${list.slice(0, 3).map(p => `${p.n} (${ovr(p)}, potencial ${p.pot})`).join(', ')}…`, { kind: 'scout' });
}
// ---------------------------------------------------------------- tienda, ofertas y ruleta (créditos 🪙)
const crPrice = p => Math.max(80, Math.round(DB.valueOf(p) * 90 / 10) * 10);
function shopRefresh() {
  const lvl = teamRating(S.club), pool = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && ovr(p) >= lvl - 4 && ovr(p) <= lvl + 9 && willJoin(p).ok);
  shuffle(pool); S.shop.items = pool.slice(0, 6).map(p => ({ pid: p.id, cr: crPrice(p) }));
  S.shop.at = S.ci + 6 + (S.year - S.y0) * 1000;
}
function shopFlash() {
  const lvl = teamRating(S.club), pool = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && ovr(p) >= lvl && ovr(p) <= lvl + 12 && willJoin(p).ok);
  if (!pool.length) return; const p = pool[ri(0, pool.length - 1)], off = ri(3, 5) / 10;
  S.shop.flash = { pid: p.id, cr: Math.round(crPrice(p) * (1 - off) / 10) * 10, off, until: S.ci + 3 };
  addNews('¡Oferta en la tienda!', `${p.n} (${ovr(p)}) con un ${Math.round(off * 100)} % de descuento durante 3 jornadas.`, { kind: 'shop' });
}
function shopBuy(pid, cr) {
  const p = P(pid); if (!p || p.t === S.club) return { ok: false, why: 'Ya no está disponible.' };
  if (S.cr < cr) return { ok: false, why: `Te faltan ${cr - S.cr} 🪙.` };
  if (squad(S.club).length >= 32) return { ok: false, why: 'Tu plantilla está llena (32 jugadores). Vende o libera a alguno.' };
  const from = p.t; S.cr -= cr; if (from) S.TM[from].money += DB.valueOf(p) * 0.6;
  p.t = S.club; p.w = wageDemand(p, S.club); p.c = S.year + 3; p.num = freeNum(S.club, p.num); S.scout.known[p.id] = true; p.mor = 85;
  S.shop.items = (S.shop.items || []).filter(x => x.pid !== pid); if (S.shop.flash && S.shop.flash.pid === pid) S.shop.flash = null; if (S.shop.deals) S.shop.deals.items = S.shop.deals.items.filter(x => x.pid !== pid);
  addNews(`Tienda: ${p.n}`, `Fichado por ${cr} 🪙. Cobra ${p.w} mil €/semana.`, { kind: 'shop' }); fixXI(); save(); emit(); return { ok: true };
}
const SPECIAL = {
  mystery: { n: 'Jugador misterioso', d: 'Un jugador al azar para tu plantilla. Puede ser un crack.', cr: 350 },
  boost: { n: 'Mejora de jugador', d: '+2 a los atributos principales de un jugador que elijas.', cr: 400 },
  heal: { n: 'Recuperación total', d: 'Cura todas las lesiones y deja a todos al 100 % de forma.', cr: 200 },
  morale: { n: 'Charla motivadora', d: 'La moral de toda la plantilla sube al máximo.', cr: 120 },
  cash: { n: 'Patrocinio', d: 'Cambia 300 🪙 por 1,5 M€ para fichajes.', cr: 300 },
  chem: { n: 'Concentración de equipo', d: '+25 % de química del equipo al instante.', cr: 180 },
  unsus: { n: 'Recurso de sanción', d: 'Quita todas las sanciones de tu plantilla.', cr: 150 },
  campus: { n: 'Campus de cantera', d: '+2 a todos tus canteranos y a los jugadores de 21 años o menos.', cr: 450 },
  scoutdb: { n: 'Base de datos de ojeadores', d: 'Ves el potencial exacto de 80 jugadores interesantes de tu nivel.', cr: 250 },
  renew: { n: 'Renovación exprés', d: '3 años más de contrato para el jugador que elijas, sin subirle el sueldo.', cr: 300, pick: true },
  mega: { n: 'Mejora de crack', d: '+4 a los atributos principales del jugador que elijas.', cr: 900, pick: true },
  star: { n: 'Fichaje estrella', d: 'Un jugador claramente mejor que tu equipo, garantizado.', cr: 1400 },
  build: { n: 'Obra exprés', d: 'Sube un nivel la instalación más baja del club, gratis.', cr: 1600 },
};
SPECIAL.boost.pick = true;
function mysteryPlayer() {
  const lvl = teamRating(S.club), star = Math.random() < 0.12;
  const pool = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && (star ? ovr(p) >= lvl + 8 : ovr(p) >= lvl - 6 && ovr(p) <= lvl + 4));
  const p = pool[ri(0, pool.length - 1)]; if (!p) return null;
  const from = p.t; p.t = S.club; p.w = Math.round(wageDemand(p, S.club) * 0.8); p.c = S.year + 3; p.num = freeNum(S.club, p.num); S.scout.known[p.id] = true; p.mor = 90;
  addNews(`¡Jugador misterioso: ${p.n}!`, `${DB.POSN[p.pos]} de ${p.age} años, media ${ovr(p)}${from ? ', llega desde el ' + S.TM[from].name : ''}.`, { kind: 'shop' }); fixXI(); return p;
}
function boostPlayer(pid, n) { const p = P(pid), k = n || 2; const i = { POR: 0, DEF: 1, MED: 2, DEL: 3 }[DB.GROUP[p.pos]]; p.at[i] = clamp(p.at[i] + k, 1, 99); if (DB.GROUP[p.pos] !== 'POR') p.at[[1, 2, 3].find(j => j !== i && (i === 2 ? j === 3 : j === 2))] += 1; p.pot = Math.max(p.pot, ovr(p)); p.peak = Math.max(p.peak, ovr(p)); }
function special(k, pid) {
  const it = SPECIAL[k]; if (S.cr < it.cr) return { ok: false, why: `Te faltan ${it.cr - S.cr} 🪙.` };
  if (it.pick && !pid) return { ok: false, why: 'Elige un jugador.' };
  if (k === 'build' && Object.values(S.fac).every(l => l >= 5)) return { ok: false, why: 'Todas tus instalaciones ya están al máximo.' };
  if (k === 'star' && squad(S.club).length >= 32) return { ok: false, why: 'Tu plantilla está llena (32).' };
  S.cr -= it.cr; let msg = '';
  if (k === 'chem') { S.coh = clamp((S.coh || 50) + 25, 0, 100); msg = `Química del equipo: ${Math.round(S.coh)} %.`; }
  if (k === 'unsus') { squad(S.club).forEach(p => { p.sus = 0; p.yc = 0; }); msg = 'Sanciones retiradas.'; }
  if (k === 'campus') { const l = squad(S.club).filter(p => p.age <= 21).concat(youth()); l.forEach(p => boostPlayer(p.id, 2)); msg = `${l.length} jóvenes mejoran.`; }
  if (k === 'scoutdb') { const lvl = teamRating(S.club); const l = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && !known(p) && ovr(p) >= lvl - 10 && ovr(p) <= lvl + 8).sort((a, b) => (b.pot - ovr(b)) - (a.pot - ovr(a))).slice(0, 80); l.forEach(p => { S.scout.known[p.id] = true; }); msg = `Ya ves el potencial de ${l.length} jugadores. Búscalos en Fichajes ordenando por potencial.`; }
  if (k === 'renew') { const p = P(pid); p.c = Math.max(p.c, S.year) + 3; p.mor = clamp(p.mor + 10, 0, 100); msg = `${p.n} renueva hasta ${p.c + 1}.`; }
  if (k === 'mega') { boostPlayer(pid, 4); msg = `${P(pid).n} sube a ${ovr(P(pid))}.`; }
  if (k === 'star') { const p = packPlayer(8, 16); msg = p ? `¡${p.n} (${ovr(p)}) ficha por tu club!` : 'No había nadie disponible.'; }
  if (k === 'build') { const k2 = Object.keys(S.fac).sort((a, b) => S.fac[a] - S.fac[b])[0]; S.fac[k2]++; if (k2 === 'est') S.TM[S.club].stad = S.fac.est; msg = `${FAC[k2].n} sube a nivel ${S.fac[k2]}.`; }
  if (k === 'mystery') { const p = mysteryPlayer(); msg = p ? `¡${p.n} (${ovr(p)}) se une a tu equipo!` : 'No había nadie disponible.'; }
  if (k === 'boost') { boostPlayer(pid, 2); msg = `${P(pid).n} sube a ${ovr(P(pid))}.`; }
  if (k === 'heal') { squad(S.club).forEach(p => { p.inj = 0; p.injT = ''; p.fit = 100; }); msg = 'Todos recuperados y al 100 %.'; }
  if (k === 'morale') { squad(S.club).forEach(p => { p.mor = 100; }); msg = 'La moral de la plantilla está por las nubes.'; }
  if (k === 'cash') { S.money += 1.5; msg = '+1,5 M€.'; }
  save(); emit(); return { ok: true, msg };
}
// ---- sobres de jugadores
const PACKS = {
  bronce: { n: 'Sobre de bronce', d: 'Un jugador de tu nivel o un poco por debajo. A veces sale una joya joven.', cr: 250, lo: -7, hi: 1 },
  plata: { n: 'Sobre de plata', d: 'Un jugador de tu nivel o algo mejor.', cr: 650, lo: -2, hi: 5 },
  oro: { n: 'Sobre de oro', d: 'Un jugador mejor que tu equipo. Puede salir un crack.', cr: 1300, lo: 3, hi: 13 },
};
function packPlayer(lo, hi, gem) {
  const lvl = teamRating(S.club);
  let pool = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !p.loan && !String(p.t).includes('#') && ovr(p) >= lvl + lo && ovr(p) <= lvl + hi && p.age <= 33);
  if (gem) { const g = pool.filter(p => p.age <= 21 && p.pot >= lvl + 8); if (g.length) pool = g; }
  const p = pool[ri(0, pool.length - 1)]; if (!p) return null;
  const from = p.t; if (from && S.TM[from]) S.TM[from].money += DB.valueOf(p) * 0.5;
  p.t = S.club; p.w = Math.round(wageDemand(p, S.club) * 0.85); p.c = S.year + 3; p.num = freeNum(S.club, p.num); S.scout.known[p.id] = true; p.mor = 90;
  addNews(`Del sobre: ${p.n}`, `${DB.POSN[p.pos]} de ${p.age} años, media ${ovr(p)}, potencial ${p.pot}${from && S.TM[from] ? ', llega desde el ' + S.TM[from].name : ''}. Cobra ${p.w} mil €/semana.`, { kind: 'shop' });
  S.coh = clamp((S.coh || 60) - 2, 0, 100); fixXI(); return p;
}
function openPack(k) {
  const it = PACKS[k]; if (!it) return { ok: false, why: 'Ese sobre no existe.' };
  if (S.cr < it.cr) return { ok: false, why: `Te faltan ${it.cr - S.cr} 🪙.` };
  if (squad(S.club).length >= 32) return { ok: false, why: 'Tu plantilla está llena (32). Vende o libera a alguno.' };
  const gem = k === 'bronce' && Math.random() < 0.15, crack = k === 'oro' && Math.random() < 0.1;
  const p = packPlayer(crack ? 12 : it.lo, crack ? 25 : it.hi, gem); if (!p) return { ok: false, why: 'No hay jugadores disponibles ahora mismo.' };
  S.cr -= it.cr; misHit('pack'); save(); emit();
  return { ok: true, pid: p.id, gem, crack };
}
// ---- mejoras permanentes del club (con monedas)
const PERKS = {
  taquilla: { n: 'Taquilla mejorada', d: '+12 % de ingresos por taquilla por nivel.', cost: [500, 1100, 2000] },
  primas: { n: 'Primas por victoria', d: '+15 🪙 extra por cada victoria por nivel.', cost: [400, 900, 1700] },
  mercado: { n: 'Negociador', d: 'Los clubes te piden un 6 % menos por sus jugadores por nivel.', cost: [600, 1300, 2400] },
  recup: { n: 'Recuperación', d: '+1,5 de forma física cada semana por nivel.', cost: [400, 900, 1600] },
  cantera: { n: 'Captación', d: 'Canteranos mejores cada año (+2 de calidad por nivel y uno más a partir del nivel 2).', cost: [500, 1100, 2000] },
  moral: { n: 'Vestuario fuerte', d: 'Las derrotas bajan un 20 % menos la moral por nivel.', cost: [350, 800, 1500] },
};
const pk = k => (S && S.perk && S.perk[k]) || 0;
function buyPerk(k) {
  const it = PERKS[k]; if (!it) return { ok: false, why: 'Esa mejora no existe.' };
  S.perk = S.perk || {}; const lv = pk(k); if (lv >= 3) return { ok: false, why: 'Ya está al máximo.' };
  const c = it.cost[lv]; if (S.cr < c) return { ok: false, why: `Te faltan ${c - S.cr} 🪙.` };
  S.cr -= c; S.perk[k] = lv + 1; misHit('perk'); save(); emit(); return { ok: true, msg: `${it.n}: nivel ${lv + 1}.` };
}
// ---- misiones diarias
const MISSIONS = {
  win: { n: 'Gana un partido', need: 1, cr: 80 }, play: { n: 'Juega 2 partidos', need: 2, cr: 60 }, goals: { n: 'Marca 3 goles', need: 3, cr: 70 },
  clean: { n: 'Deja la portería a cero', need: 1, cr: 90 }, p3d: { n: 'Juega un partido en 3D', need: 1, cr: 100 }, sign: { n: 'Ficha a un jugador', need: 1, cr: 80 },
  talk: { n: 'Habla con un jugador', need: 1, cr: 40 }, spin: { n: 'Gira la ruleta', need: 1, cr: 40 }, pack: { n: 'Abre un sobre', need: 1, cr: 60 }, perk: { n: 'Compra una mejora del club', need: 1, cr: 60 },
};
function missions() {
  if (!S) return null; const d = today();
  if (!S.mis || S.mis.d !== d) {
    const pool = ['win', 'play', 'goals', 'clean', 'p3d', 'sign', 'talk', 'spin', 'pack'], pick = [];
    let seed = [...d].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
    const rnd2 = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    while (pick.length < 3) { const k = pool[Math.floor(rnd2() * pool.length)]; if (!pick.includes(k)) pick.push(k); }
    S.mis = { d, bonus: false, list: pick.map(k => ({ k, have: 0, claimed: false })) };
  }
  return S.mis;
}
function misHit(k, n) { if (window.CUENTA && CUENTA.hit && /^(sign|pack|talk)$/.test(k)) CUENTA.hit('m_' + k, n); const m = missions(); if (!m) return; for (const x of m.list) if (x.k === k && !x.claimed) x.have = Math.min(MISSIONS[k].need, x.have + (n == null ? 1 : n)); }
function misClaim(i) {
  const m = missions(), x = m.list[i]; if (!x) return { ok: false, why: 'Esa misión no existe.' };
  if (x.claimed) return { ok: false, why: 'Ya la has cobrado.' };
  if (x.have < MISSIONS[x.k].need) return { ok: false, why: 'Todavía no la has completado.' };
  x.claimed = true; S.cr += MISSIONS[x.k].cr; let msg = `+${MISSIONS[x.k].cr} 🪙`;
  if (!m.bonus && m.list.every(y => y.claimed)) { m.bonus = true; S.cr += 200; msg += ' · ¡Todas hechas! +200 🪙 extra'; }
  save(); emit(); return { ok: true, msg };
}
const WHEEL = [
  { n: '+1 M€', w: 18, f: () => { S.money += 1; } }, { n: '+150 🪙', w: 18, f: () => { S.cr += 150; } },
  { n: 'Jugador misterioso', w: 7, f: () => { const p = mysteryPlayer(); return p ? `${p.n} (${ovr(p)})` : ''; } },
  { n: 'Mejora +3', w: 10, f: () => { const sq = squad(S.club).sort((a, b) => ovr(b) - ovr(a)).slice(0, 14); const p = sq[ri(0, sq.length - 1)]; boostPlayer(p.id, 3); return `${p.n} sube a ${ovr(p)}`; } },
  { n: '+5 M€', w: 6, f: () => { S.money += 5; } }, { n: '+500 🪙', w: 6, f: () => { S.cr += 500; } },
  { n: 'Moral al máximo', w: 12, f: () => { squad(S.club).forEach(p => { p.mor = 100; }); } },
  { n: 'Lesiones curadas', w: 10, f: () => { squad(S.club).forEach(p => { p.inj = 0; p.injT = ''; }); } },
  { n: '¡Bote! +20 M€', w: 1.5, f: () => { S.money += 20; } }, { n: '+50 🪙', w: 12, f: () => { S.cr += 50; } },
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const spinFree = () => S.roulette.last !== today();
function spin() {
  if (!spinFree()) return { ok: false, why: 'La ruleta solo se puede girar una vez al día. ¡Vuelve mañana!' };
  S.roulette.last = today(); misHit('spin');
  const i = WHEEL.indexOf(pickW(WHEEL, x => x.w)), extra = WHEEL[i].f() || '';
  addNews('Ruleta de recompensas', `Premio: ${WHEEL[i].n}${extra ? ' · ' + extra : ''}`, { kind: 'shop' }); save(); emit();
  return { ok: true, i, prize: WHEEL[i].n, extra };
}
// ---------------------------------------------------------------- recompensas diarias (racha de 7 días)
const DAILY = [
  { n: '100 🪙', f: () => { S.cr += 100; } }, { n: '1 M€', f: () => { S.money += 1; } }, { n: '150 🪙', f: () => { S.cr += 150; } },
  { n: '200 🪙', f: () => { S.cr += 200; } }, { n: '250 🪙', f: () => { S.cr += 250; } },
  { n: 'Jugador misterioso', f: () => { const p = mysteryPlayer(); return p ? `${p.n} (${ovr(p)}) se une a tu equipo` : (S.cr += 300, '+300 🪙'); } },
  { n: '500 🪙 + 3 M€', f: () => { S.cr += 500; S.money += 3; } },
];
const dayNum = d => Math.round(new Date(d + 'T12:00:00').getTime() / 864e5);
function dailyState() {
  const d = S.daily || { last: null, streak: 0 }, t = today(), gap = d.last ? dayNum(t) - dayNum(d.last) : 99;
  const next = gap === 0 ? d.streak : gap === 1 ? d.streak % 7 + 1 : 1;
  return { ready: gap !== 0, day: next, streak: d.streak, lost: gap > 1 && d.streak > 0 };
}
function claimDaily() {
  const st = dailyState(); if (!st.ready) return { ok: false, why: 'Ya has recogido la recompensa de hoy. ¡Vuelve mañana!' };
  S.daily = { last: today(), streak: st.day }; const r = DAILY[st.day - 1], extra = r.f() || '';
  addNews('Recompensa diaria', `Día ${st.day}: ${r.n}${extra ? ' · ' + extra : ''}`, { kind: 'shop' }); save(); emit();
  return { ok: true, day: st.day, prize: r.n, extra };
}
// ofertas del día: tres jugadores rebajados que cambian cada día
function dayDeals() {
  if (S.shop.deals && S.shop.deals.d === today() && S.shop.deals.items.every(x => P(x.pid))) return S.shop.deals.items;
  const lvl = teamRating(S.club), pool = Object.values(S.P).filter(p => !p.ret && p.t !== S.club && !String(p.t).includes('#') && ovr(p) >= lvl - 2 && ovr(p) <= lvl + 10 && willJoin(p).ok);
  shuffle(pool); S.shop.deals = { d: today(), items: pool.slice(0, 3).map(p => { const off = [0.2, 0.3, 0.4, 0.5][ri(0, 3)]; return { pid: p.id, off, cr: Math.round(crPrice(p) * (1 - off) / 10) * 10, was: crPrice(p) }; }) };
  save(); return S.shop.deals.items;
}
// cambio de divisa entre el dinero del club (€) y las monedas digitales (🪙)
function exchange(dir) {
  if (dir === 'toCr') { if (S.money < 1) return { ok: false, why: 'Necesitas al menos 1 M€.' }; S.money -= 1; S.cr += 100; save(); emit(); return { ok: true, msg: '1 M€ → +100 🪙' }; }
  if (S.cr < 200) return { ok: false, why: 'Necesitas 200 🪙.' }; S.cr -= 200; S.money += 1; save(); emit(); return { ok: true, msg: '200 🪙 → +1 M€' };
}

// ---------------------------------------------------------------- instalaciones
function upgrade(k) { const lv = S.fac[k], c = FAC[k].cost[lv]; if (lv >= 5) return { ok: false, why: 'Ya está al máximo.' }; if (S.money < c) return { ok: false, why: `Cuesta ${money(c)}.` }; S.money -= c; S.fac[k]++; S.fin.fac += c; if (k === 'est') S.TM[S.club].stad = S.fac.est; save(); emit(); return { ok: true }; }

// ---------------------------------------------------------------- pretemporada y fin de temporada
function preseasonDone() { if (S.y0 === S.year && !S.intake) youthIntake(); }
function youthIntake() {
  const n = 2 + S.fac.can + (pk('cantera') >= 2 ? 1 : 0), q = 46 + S.fac.can * 3.5 + pk('cantera') * 2;
  const out = [];
  for (let i = 0; i < n; i++) { const p = DB.newgen({ team: S.club + '#y', year: S.year, q, nat: Math.random() < 0.8 ? 'ESP' : null, gem: 0.04 + S.fac.can * 0.025, youth: true }); S.P[p.id] = p; S.scout.known[p.id] = true; out.push(p); }
  S.intake = S.year;
  addNews('Nuevos canteranos', `Suben ${n} chavales a la cantera: ${out.map(p => `${p.n} (${p.pos}, ${ovr(p)}, potencial ${p.pot})`).join(', ')}.`, { kind: 'youth' });
}
function endSeason() {
  const y = S.year, my = T(S.club), myDiv = my.div;
  const t1 = table(S.L[1]), t2 = table(S.L[2]);
  const champ1 = t1[0].id, champ2 = t2[0].id;
  // ascensos y descensos
  const down1 = t1.slice(-3).map(r => r.id), up2 = [t2[0].id, t2[1].id, S.po && S.po.fin && S.po.fin[0].w || t2[2].id], down2 = t2.slice(-4).map(r => r.id);
  const d3 = Object.values(S.TM).filter(t => t.div === 3).map(t => [t.id, t.rep + Math.random() * 10]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
  const myPos = myDiv === 1 ? t1.findIndex(r => r.id === S.club) + 1 : t2.findIndex(r => r.id === S.club) + 1;
  const trophies = [];
  if (champ1 === S.club) trophies.push('Liga de Primera');
  if (champ2 === S.club) trophies.push('Liga de Segunda');
  if (S.copa.champ === S.club) trophies.push('Copa del Rey');
  if (S.ucl.champ === S.club) trophies.push('Champions League');
  if (S.uel.champ === S.club) trophies.push('Europa League');
  if (S.uecl && S.uecl.champ === S.club) trophies.push('Conference League');
  const promoted = up2.includes(S.club); let relegated = down1.includes(S.club) || down2.includes(S.club);
  if (promoted) trophies.push('Ascenso a Primera');
  // premios de la temporada
  const all = Object.values(S.P).filter(p => !p.ret && p.s.pj >= 5 && p.t && S.TM[p.t]);
  const by = (f, list) => (list || all).slice().sort((a, b) => f(b) - f(a))[0];
  const prim = all.filter(p => S.TM[p.t].div === 1), seg = all.filter(p => S.TM[p.t].div === 2);
  const avgR = p => p.s.rt / Math.max(1, p.s.pj);
  const aw = {
    mvp: by(p => avgR(p) * 2 + p.s.g * 0.15 + ovr(p) * 0.2, prim), pichichi: by(p => p.s.g + avgR(p) * 0.01, prim), pich2: by(p => p.s.g, seg),
    zamora: by(p => (p.pos === 'POR' ? 1 : 0) * (100 - (t1.find(r => r.id === p.t) || { ga: 99 }).ga + avgR(p)), prim), joven: by(p => p.age <= 21 ? avgR(p) * 3 + ovr(p) * 0.3 + p.s.g * 0.1 : -1, all),
    balon: by(p => ovr(p) * 1.3 + avgR(p) * 3 + p.s.g * 0.25 + (p.t === S.ucl.champ ? 6 : 0) + (p.t === champ1 ? 4 : 0), Object.values(S.P).filter(p => !p.ret && p.t && S.TM[p.t])),
  };
  const awards = {}; for (const k in aw) if (aw[k]) awards[k] = { n: aw[k].n, t: S.TM[aw[k].t] ? S.TM[aw[k].t].short : '', g: aw[k].s.g, pid: aw[k].id, mine: aw[k].t === S.club };
  const exp = S.board.league.pos, beat = myPos <= exp;
  awards.coach = beat && (myPos === 1 || exp - myPos >= 4 || promoted) ? { n: S.mgr.name, t: my.short, mine: true } : { n: 'Entrenador del ' + S.TM[champ1].short, t: S.TM[champ1].short };
  S.hist.push({ y, champs: { 1: champ1, 2: champ2, copa: S.copa.champ, ucl: S.ucl.champ, uel: S.uel.champ, uecl: S.uecl && S.uecl.champ }, aw: awards, my: { club: S.club, div: myDiv, pos: myPos, w: S.rec.w, d: S.rec.d, l: S.rec.l, gf: S.rec.gf, ga: S.rec.ga }, up: up2, down: down1.concat(down2) });
  // dinero por la clasificación
  const prize = myDiv === 1 ? Math.max(2, 22 - myPos) * 1.1 : Math.max(0.5, 12 - myPos * 0.5);
  S.money += prize + (promoted ? 12 : 0); S.fin.prizes += prize;
  if (trophies.length) { S.cr += 500 * trophies.length; S.mgr.trophies.push(...trophies.map(t => ({ t, y, club: my.name }))); }
  if (Object.values(awards).some(a => a.mine)) S.cr += 150;
  // valoración de la directiva
  const cupOk = (S.cupRound || 0) >= S.board.cup.r, moneyOk = S.money >= 0;
  let verdict = beat ? 'La directiva está contenta con la temporada.' : 'La directiva no está satisfecha.';
  const fail = myPos - exp; let fired = false;
  if (!beat && (fail > 6 * DIFFS[S.diff].patience || relegated && !(exp >= 15)) && S.board.conf < 55) fired = true;
  if (S.money < -10 * DIFFS[S.diff].patience) fired = true;
  natTourney();
  S.mgr.hist.push({ y, club: my.name, div: myDiv, pos: myPos, pj: S.rec.pj, w: S.rec.w, d: S.rec.d, l: S.rec.l, tro: trophies, obj: S.board.league.txt, ok: beat });
  S.mgr.rep = clamp(S.mgr.rep + (beat ? 4 : -3) + trophies.length * 3, 1, 100);
  if (beat) { S.cr += 200; my.rep = clamp(my.rep + 1, 40, 92); }
  // cambia la división de los equipos
  down1.forEach(id => { S.TM[id].div = 2; }); up2.forEach(id => { S.TM[id].div = 1; });
  down2.forEach(id => { S.TM[id].div = 3; }); d3.forEach(id => { S.TM[id].div = 2; });
  for (const id of up2) S.TM[id].rep = clamp(S.TM[id].rep + 2, 40, 92); for (const id of down1) S.TM[id].rep = clamp(S.TM[id].rep - 2, 40, 92);
  // clasificados para Europa la próxima temporada
  { const ch = clubH(), sc = (myDiv === 1 ? 0 : 100) + myPos; if (!ch.best || sc < ch.best.sc) ch.best = { sc, pos: myPos, div: myDiv, y }; ch.tit = (ch.tit || 0) + trophies.length; }
  S.next = { uecl: t1.slice(6, 7).map(r => r.id), ucl: t1.slice(0, 4).map(r => r.id), uel: t1.slice(4, 6).map(r => r.id).concat(S.copa.champ && S.TM[S.copa.champ].div === 1 && !t1.slice(0, 4).some(r => r.id === S.copa.champ) ? [S.copa.champ] : []) };
  const summary = { y, myPos, myDiv, trophies, awards, promoted, relegated, verdict, prize, champ1, champ2, copa: S.copa.champ, ucl: S.ucl.champ, uel: S.uel.champ, cupOk, moneyOk, obj: S.board.league.txt, beat };
  // evolución: edad, progresión, retiradas, nuevos talentos, contratos
  const ret = evolve();
  summary.retired = ret.filter(p => p.t0 === S.club || p.hof).slice(0, 12).map(p => ({ n: p.n, age: p.age, hof: p.hof }));
  S.year++; S.intake = 0;
  for (const t of Object.values(S.TM)) { t.money += t.div === 1 ? 18 : t.div === 2 ? 4 : t.div === 3 ? 0.8 : 25; t.form = null; }
  S.last = summary;
  if (S.TM[S.club].div === 3) { fired = true; relegated = true; }
  if (fired) { fire(relegated ? 'El equipo ha descendido y la directiva ha decidido cambiar de entrenador.' : 'No has cumplido los objetivos de la temporada.'); }
  newSeason(false); youthIntake(); shopRefresh(); autoFill(); fixXI();
  S.mgr.seasons++;
  save(); emit();
  return summary;
}
function evolve() {
  const retired = [];
  for (const p of Object.values(S.P)) {
    if (p.ret) continue;
    p.car.push([S.year, p.t && S.TM[p.t.replace('#y', '')] ? S.TM[p.t.replace('#y', '')].short + (String(p.t).includes('#y') ? ' (cantera)' : '') : 'Libre', p.s.pj, p.s.g, p.s.as]);
    if (p.car.length > 25) p.car.shift();
    if (p.loan) { const back = p.loan.from; if (back === S.club) addNews(`${p.n} vuelve de su cesión`, `Termina su préstamo y vuelve a tu plantilla.`, { kind: 'mkt' }); p.t = S.TM[back] ? back : null; delete p.loan; }
    p.age++;
    const o = ovr(p), mins = p.s.pj, mine = p.t === S.club || p.t === S.club + '#y';
    let d;
    if (p.age <= 21) d = rnd(1, 5) + mins * 0.04; else if (p.age <= 24) d = rnd(0, 3.5) + mins * 0.03; else if (p.age <= 29) d = rnd(-1, 1.5); else if (p.age <= 32) d = rnd(-3, 0.5); else d = rnd(-5, -1);
    if (mine) d += (S.fac.ent - 2) * 0.5 + (p.t.includes('#y') ? (S.fac.can - 2) * 0.4 : 0);
    if (d > 0) d = Math.min(d, Math.max(0, p.pot - o));
    d = Math.round(d);
    if (d) { const i = { POR: 0, DEF: 1, MED: 2, DEL: 3 }[DB.GROUP[p.pos]]; p.at = p.at.map((v, j) => clamp(v + (j === i ? d : Math.round(d * 0.6)), 5, 99)); }
    if (p.age > 29) p.pot = Math.min(p.pot, ovr(p)); p.pot = Math.max(p.pot, ovr(p));
    p.peak = Math.max(p.peak, ovr(p));
    p.w = p.t === S.club ? p.w : DB.wageOf(p);
    // retirada
    const pr = p.age >= 39 ? 1 : p.age >= 37 ? 0.75 : p.age >= 36 ? 0.5 : p.age >= 35 ? 0.3 : p.age >= 33 && ovr(p) < 62 ? 0.25 : p.age >= 31 && !p.t && ovr(p) < 60 ? 0.4 : 0;
    if (Math.random() < pr) {
      p.ret = S.year; const t0 = p.t; p.t0 = t0; p.t = null;
      p.hof = p.peak >= 86 || p.tg >= 140 || (p.peak >= 82 && p.tpj >= 380);
      if (p.hof) S.hof.push({ n: p.n, nat: p.nat, pos: p.pos, peak: p.peak, g: p.tg, pj: p.tpj, y: S.year, clubs: [...new Set(p.car.map(c => c[1].replace(' (cantera)', '')))].slice(-5) });
      if (t0 === S.club && p.tpj >= 60) S.leg.push({ n: p.n, pos: p.pos, pj: p.tpj, g: p.tg, y: S.year });
      if (t0 === S.club) addNews(`${p.n} se retira`, `Cuelga las botas con ${p.age} años: ${p.tpj} partidos y ${p.tg} goles.${p.hof ? ' Entra en el Salón de la Fama.' : ''}`, { kind: 'ret' });
      retired.push(p);
      continue;
    }
    // contratos que acaban
    if (p.t && p.c < S.year + 1 && p.t !== S.club && !String(p.t).includes('#')) { if (Math.random() < 0.7) p.c = S.year + ri(1, 3); else p.t = null; }
    if (p.t === S.club && p.c < S.year + 1) { addNews(`${p.n} se marcha`, 'Su contrato ha terminado y se va libre.', { kind: 'mkt' }); p.t = null; }
    if (String(p.t).endsWith('#y') && p.age > 19) { addNews(`${p.n} deja la cantera`, 'Tiene 20 años: o lo subes al primer equipo o se marcha. Lo hemos subido al primer equipo.', { kind: 'youth' }); p.t = S.club; p.c = S.year + 2; p.w = Math.max(2, DB.wageOf(p)); }
    p.fit = 100; p.inj = 0; p.injT = ''; p.sus = 0; p.yc = 0; p.list = false;
  }
  // nuevos talentos para los equipos de la IA
  for (const t of Object.values(S.TM)) {
    if (t.id === S.club) continue;
    const sq = squad(t.id), need = 23 - sq.length;
    if (sq.length > 28) sq.sort((a, b) => ovr(a) - ovr(b)).slice(0, sq.length - 26).forEach(p => { p.t = null; });
    for (let i = 0; i < Math.max(need, Math.random() < 0.25 ? 1 : 0); i++) {
      const groups = ['POR', 'DEF', 'MED', 'DEL'], have = g => sq.filter(p => DB.GROUP[p.pos] === g).length, g = have('POR') < 2 ? 'POR' : groups.sort((a, b) => have(a) / ({ POR: 2, DEF: 7, MED: 7, DEL: 4 }[a]) - have(b) / ({ POR: 2, DEF: 7, MED: 7, DEL: 4 }[b]))[0];
      const np = DB.newgen({ team: t.id, year: S.year, q: Math.min(t.rep - 8, 74), pos: g, age: ri(17, 20), nat: t.div <= 3 && Math.random() < 0.75 ? 'ESP' : null, gem: 0.05 });
      np.num = freeNum(t.id); S.P[np.id] = np; sq.push(np);
    }
  }
  // limpia jugadores retirados antiguos para que no crezca demasiado
  for (const id in S.P) { const p = S.P[id]; if (p.ret && p.ret < S.year - 2 && !p.hof) delete S.P[id]; }
  S.next = S.next || {}; return retired;
}


// ================================================================ funciones de manager avanzadas
// entrenamiento, cuerpo técnico, química, charlas, rueda de prensa, conversaciones y cesiones
const TRAIN = {
  equil: { n: 'Equilibrado', d: 'Un poco de todo. Sin ventajas ni riesgos.' },
  ata: { n: 'Ataque', d: 'Finalización y jugadas de ataque: el equipo crea más peligro.' },
  def: { n: 'Defensa', d: 'Repliegue y marcajes: el equipo encaja menos.' },
  tac: { n: 'Táctica', d: 'Automatismos: la química del equipo sube más rápido.' },
  fis: { n: 'Físico', d: 'Resistencia: más forma física y menos lesiones.' },
  rec: { n: 'Descanso', d: 'Recuperación total, pero los jugadores no mejoran esa semana.' },
};
const INTS = ['Suave', 'Normal', 'Intensa'];
const STAFF = {
  seg: { n: 'Segundo entrenador', d: 'El equipo rinde un poco mejor en todos los partidos.' },
  fis: { n: 'Preparador físico', d: 'Más recuperación de forma y menos lesiones en los entrenamientos.' },
  med: { n: 'Fisioterapeuta', d: 'Las lesiones duran menos.' },
  ent: { n: 'Entrenador de jóvenes', d: 'Los jugadores jóvenes mejoran más rápido.' },
  ana: { n: 'Analista', d: 'Informe del rival más completo y una pequeña ventaja táctica.' },
  ojo: { n: 'Ojeador jefe', d: 'Ves mejor el potencial y los informes llegan antes.' },
  psi: { n: 'Psicólogo deportivo', d: 'La moral baja menos tras las derrotas y la química del vestuario sube más rápido.' },
  nut: { n: 'Nutricionista', d: 'Los jugadores recuperan antes la forma y se lesionan menos por cansancio.' },
};
const SWAGE = [0, 2, 4, 7, 12, 20];
const SNAMES = ['Paco', 'Luis', 'Javi', 'Toni', 'Rafa', 'Sergio', 'Marta', 'Laura', 'Óscar', 'Iker', 'Dani', 'Nacho', 'Carmen', 'Álvaro', 'Pablo', 'Rubén', 'Elena', 'Jorge', 'Unai', 'Bea'];
const SAPEL = ['García', 'López', 'Martín', 'Sánchez', 'Ruiz', 'Díaz', 'Moreno', 'Navarro', 'Romero', 'Torres', 'Gil', 'Vidal', 'Castro', 'Ortega', 'Marín', 'Iglesias', 'Arrieta', 'Etxeberria'];
function ensure() {
  if (!S) return;
  S.train = S.train || { f: 'equil', i: 1, ind: {} };
  S.staff = S.staff || {};
  if (S.coh == null) S.coh = 60;
  S.staffC = S.staffC || null;
}
const st = k => (S && S.staff && S.staff[k] ? S.staff[k].lvl : 0);
const staffMax = () => clamp(1 + Math.floor((T(S.club).rep + S.mgr.rep) / 35), 1, 5);
function staffCands() {
  if (S.staffC && S.staffC.y === S.year && S.staffC.ci === Math.floor(S.ci / 10)) return S.staffC.c;
  const c = {};
  for (const k in STAFF) { const top = staffMax(); c[k] = [0, 1, 2].map(j => { const lvl = clamp(top - j + ri(-1, 0), 1, 5); return { n: SNAMES[ri(0, SNAMES.length - 1)] + ' ' + SAPEL[ri(0, SAPEL.length - 1)], lvl, w: SWAGE[lvl] + ri(0, lvl) }; }); }
  S.staffC = { y: S.year, ci: Math.floor(S.ci / 10), c }; return c;
}
function hireStaff(k, i) {
  const c = staffCands()[k] && staffCands()[k][i]; if (!c) return { ok: false, why: 'Ese candidato ya no está disponible.' };
  const fee = Math.round(c.w * 8) / 1000;
  if (S.money < fee) return { ok: false, why: `Necesitas ${money(fee)} para la prima de fichaje.` };
  S.money -= fee; S.fin.wages += fee; S.staff[k] = { n: c.n, lvl: c.lvl, w: c.w };
  staffCands()[k].splice(i, 1);
  addNews(`Nuevo ${STAFF[k].n.toLowerCase()}`, `${c.n} (nivel ${c.lvl}) se une a tu cuerpo técnico por ${c.w} mil € a la semana.`, { kind: 'board' });
  save(); emit(); return { ok: true };
}
function fireStaff(k) { if (!S.staff[k]) return { ok: false, why: 'No tienes a nadie en ese puesto.' }; const c = S.staff[k], pay = Math.round(c.w * 4) / 1000; S.money -= pay; delete S.staff[k]; addNews('Cambio en el cuerpo técnico', `${c.n} deja el club. Indemnización: ${money(pay)}.`, { kind: 'board' }); save(); emit(); return { ok: true }; }
function setTrain(f, i) { if (f && TRAIN[f]) S.train.f = f; if (i != null) S.train.i = clamp(+i, 0, 2); save(); emit(); }
function setInd(pid, a) { if (a === '' || a == null) delete S.train.ind[pid]; else S.train.ind[pid] = +a; save(); emit(); }
// bonus del equipo del usuario en el simulador
function myBonus() {
  const f = S.train.f, coh = (S.coh - 50) * 0.04, b = st('seg') * 0.3 + st('ana') * 0.15 + coh + talkBonus();
  return { att: b + (f === 'ata' ? 0.9 : 0), def: b + (f === 'def' ? 0.9 : 0) };
}
// ---- charla previa al partido
const TALKS = {
  motiva: { n: '¡Salid a por todas!', d: 'Funciona mejor si la moral está baja.' },
  calma: { n: 'Tranquilos, jugad como sabemos', d: 'Ideal si el rival es mejor que vosotros.' },
  presion: { n: 'Hoy hay que ganar sí o sí', d: 'Muy bueno si sois favoritos. Si no, puede salir mal.' },
  nada: { n: 'No decir nada', d: 'Ni ventaja ni riesgo.' },
};
function talkEffect(k) {
  const f = myFixture(); if (!f) return { b: 0, txt: '' };
  const op = f.h === S.club ? f.a : f.h, me = teamRating(S.club), them = teamRating(op);
  const mor = squad(S.club).reduce((a, p) => a + p.mor, 0) / Math.max(1, squad(S.club).length);
  if (k === 'motiva') return mor < 65 ? { b: 1.1, txt: 'Los jugadores salen enchufados. ¡Buena charla!' } : { b: 0.4, txt: 'Ya estaban motivados: la charla ayuda un poco.' };
  if (k === 'calma') return them >= me ? { b: 0.9, txt: 'El equipo sale sin miedo al rival. ¡Bien!' } : { b: 0.2, txt: 'Algunos se relajan un poco de más.' };
  if (k === 'presion') return me >= them + 2 ? { b: 1.6, txt: 'El equipo asume el papel de favorito. ¡Salen a comerse el campo!' } : { b: -0.7, txt: 'La presión pesa: algunos jugadores parecen nerviosos.' };
  return { b: 0, txt: 'Sin charla: el equipo sale como siempre.' };
}
function teamTalk(k) { const e = talkEffect(k); S.talk = { k, ci: S.ci, b: e.b }; save(); return e; }
const talkBonus = () => (S.talk && S.talk.ci === S.ci ? S.talk.b : 0);
// ---- informe del rival
function rivalReport() {
  const f = myFixture(); if (!f) return null;
  const op = f.h === S.club ? f.a : f.h, l = lineFor(op), me = teamRating(S.club), them = teamRating(op);
  const best = l.xi.filter(Boolean).map(pid => S.P[pid]).sort((a, b) => ovr(b) - ovr(a)).slice(0, 1 + Math.min(2, st('ana')));
  const form = []; for (let i = S.ci - 1; i >= 0 && form.length < 5; i--) { const fx = eventMatches(S.cal[i]).find(x => x.r && (x.h === op || x.a === op)); if (fx) { const gf = fx.h === op ? fx.r[0] : fx.r[1], ga = fx.h === op ? fx.r[1] : fx.r[0]; form.push(gf > ga ? 'V' : gf < ga ? 'D' : 'E'); } }
  const sl = strength(op, l), att = sl.att, def = sl.def;
  const diff = them - me, advice = diff >= 4 ? { ment: -1, txt: 'Son mejores: juega más defensivo y sal a la contra.' } : diff <= -4 ? { ment: 1, txt: 'Sois mejores: sal a atacar desde el principio.' } : { ment: 0, txt: 'Partido igualado: mentalidad equilibrada.' };
  return { op, home: f.h === S.club, form: l.form, me, them, best: best.map(p => ({ id: p.id, n: p.n, pos: p.pos, o: ovr(p) })), last: form, strong: att > def + 2 ? 'ataque' : def > att + 2 ? 'defensa' : 'equilibrado', advice };
}
// ---- rueda de prensa después del partido
const PRESS = {
  elogio: { n: 'Elogiar a los jugadores', d: 'La moral de la plantilla sube.' },
  exige: { n: 'Exigir más al equipo', d: 'A la directiva le gusta; a algunos jugadores no.' },
  humilde: { n: 'Respuesta prudente', d: 'Tu reputación como entrenador sube un poco.' },
};
// preguntas según el partido: cada respuesta tiene consecuencias (moral, directiva, afición, reputación, multas)
const PRESS2 = {
  ambicion: { n: '«Vamos a por todo»', d: 'Ilusiona a la afición y a la directiva… pero si pierdes en las próximas semanas, la presión será mayor.' },
  humilde: { n: '«Partido a partido»', d: 'Respuesta prudente: tu reputación sube un poco.' },
  p_elogio: { n: 'Destacar al mejor del partido', d: 'Él se crece; a algún compañero quizá no le guste.' },
  autocritica: { n: '«La culpa es mía»', d: 'Proteges a los jugadores (moral +), pero la directiva duda.' },
  culpa: { n: 'Señalar a los jugadores', d: 'La directiva lo valora; la moral del vestuario baja.' },
  arbitro: { n: 'Criticar al árbitro', d: 'La afición te apoya, pero puede caer una multa.' },
  positivo: { n: '«Sumamos un punto»', d: 'Tranquilidad: moral un poco arriba.' },
  p_apoyo: { n: '«Cuento con él»', d: 'Su moral sube mucho.' },
  p_mercado: { n: '«Si llega una oferta, la escucharemos»', d: 'Lo pones en el mercado y su moral cae.' },
  p_nada: { n: '«No hablo de jugadores concretos»', d: 'Sin consecuencias.' },
};
function pressQ() {
  const r = S.lastRes; if (!r || S.pressCi === S.lastMatch) return null;
  const won = r.gf > r.ga, lost = r.gf < r.ga, big = Math.abs(r.gf - r.ga) >= 3, my = squad(S.club).filter(p => !p.inj && !p.loan);
  const avg = p => (p.s.pj ? p.s.rt / p.s.pj : 0), star = my.slice().sort((a, b) => avg(b) - avg(a))[0], sad = my.filter(p => p.mor < 38).sort((a, b) => ovr(b) - ovr(a))[0];
  if (sad && (S.ci + S.year) % 3 === 0) return { q: `Se dice que ${sad.n} no está contento. ¿Seguirá en el club?`, pid: sad.id, opts: ['p_apoyo', 'p_mercado', 'p_nada'] };
  if (won) return { q: big ? '¡Goleada! ¿Os veis candidatos a todo?' : '¿Qué destacaría de la victoria de hoy?', pid: star && star.id, opts: ['ambicion', 'humilde', star ? 'p_elogio' : 'elogio'] };
  if (lost) return { q: big ? 'Duro golpe. ¿Peligra su puesto?' : '¿Qué le ha faltado hoy a su equipo?', opts: ['autocritica', 'culpa', 'arbitro'] };
  return { q: '¿Está satisfecho con el empate?', opts: ['positivo', 'exige', 'arbitro'] };
}
function press(k, pid) {
  if (S.pressCi === S.lastMatch) return { ok: false, why: 'Ya has hablado con la prensa.' };
  S.pressCi = S.lastMatch;
  if (PRESS2[k]) {
    const my = squad(S.club), p = pid != null ? P(pid) : null, fans = v => { S.fans = clamp((S.fans == null ? 60 : S.fans) + v, 0, 100); };
    let txt = '', head = '';
    if (k === 'ambicion') { S.board.conf = clamp(S.board.conf + 2, 0, 100); fans(5); my.forEach(x => { x.mor = clamp(x.mor + 2, 5, 100); }); S.hype = S.ci; txt = 'La afición se ilusiona. Ahora toca cumplir: perder estas semanas costará más.'; head = '¡Vamos a por todo!'; }
    else if (k === 'humilde') { S.mgr.rep = clamp(S.mgr.rep + 0.6, 1, 100); txt = 'La prensa valora tu prudencia.'; head = 'Partido a partido'; }
    else if (k === 'p_elogio' && p) { p.mor = clamp(p.mor + 10, 5, 100); my.forEach(x => { if (x !== p && ovr(x) >= ovr(p) - 2) x.mor = clamp(x.mor - 2, 5, 100); }); txt = `${p.n} se crece con tus palabras.`; head = `«${p.n} ha estado enorme»`; }
    else if (k === 'autocritica') { my.forEach(x => { x.mor = clamp(x.mor + 4, 5, 100); }); S.board.conf = clamp(S.board.conf - 2, 0, 100); S.mgr.rep = clamp(S.mgr.rep + 0.3, 1, 100); txt = 'El vestuario agradece que des la cara. La directiva no está tan convencida.'; head = '«La culpa es mía»'; }
    else if (k === 'culpa') { my.forEach(x => { x.mor = clamp(x.mor - 5, 5, 100); }); S.board.conf = clamp(S.board.conf + 3, 0, 100); txt = 'La directiva aplaude tu exigencia, pero varios jugadores se han molestado.'; head = 'El míster señala a sus jugadores'; }
    else if (k === 'arbitro') { fans(3); if (Math.random() < 0.4) { const m = 0.05 + Math.random() * 0.25; S.money -= m; addNews('Multa de la Federación', `Sanción por tus críticas al árbitro: ${money(m)}.`, { kind: 'board' }); txt = `La afición te apoya… pero la Federación te multa con ${money(m)}.`; } else txt = 'La afición está de tu lado. Esta vez no hay sanción.'; head = 'Polémica con el arbitraje'; }
    else if (k === 'positivo') { my.forEach(x => { x.mor = clamp(x.mor + 2, 5, 100); }); txt = 'Mensaje tranquilo: el vestuario sigue confiado.'; head = '«Sumamos un punto»'; }
    else if (k === 'p_apoyo' && p) { p.mor = clamp(p.mor + 15, 5, 100); txt = `${p.n} lee tus palabras y se siente importante.`; head = `«Cuento con ${p.n}»`; }
    else if (k === 'p_mercado' && p) { p.mor = clamp(p.mor - 15, 5, 100); p.list = true; txt = `${p.n} queda en la lista de transferibles. Llegarán ofertas.`; head = `${p.n}, en el mercado`; }
    else { txt = 'Sin titulares hoy.'; }
    if (head) addNews(`Titular: ${head}`, txt, { kind: 'board' });
    save(); emit(); return { ok: true, txt };
  }
  if (k === 'elogio') for (const p of squad(S.club)) p.mor = clamp(p.mor + 3, 5, 100);
  if (k === 'exige') { S.board.conf = clamp(S.board.conf + 2, 0, 100); for (const p of squad(S.club)) p.mor = clamp(p.mor + (p.mor > 60 ? 1 : -3), 5, 100); }
  if (k === 'humilde') S.mgr.rep = clamp(S.mgr.rep + 0.5, 1, 100);
  save(); emit(); return { ok: true, txt: { elogio: 'Los jugadores agradecen tus palabras.', exige: 'La directiva valora tu exigencia.', humilde: 'La prensa valora tu prudencia.' }[k] };
}
// ---- selección nacional: oferta de la federación, ventanas internacionales y torneo de verano
const NATT = 'n_esp';
let NATX = null; // nombres que salen en las convocatorias de otras selecciones (para no convocar a extranjeros mal etiquetados)
const natOther = () => { if (NATX) return NATX; NATX = new Set(); const PL = window.PARADA_DATA && window.PARADA_DATA.PLAYERS; if (PL) for (const k in PL) if (k.startsWith('n_') && k !== NATT) PL[k].forEach(x => NATX.add(x[0])); return NATX; };
function natCalled() { const ox = natOther(), all = Object.values(S.P).filter(p => p.nat === 'ESP' && !ox.has(p.n) && !p.ret && !p.inj && p.t && !String(p.t).includes('#') && !String(p.t).startsWith('n_')); const by = g => all.filter(p => DB.GROUP[p.pos] === g).sort((a, b) => ovr(b) - ovr(a)); return [].concat(by('POR').slice(0, 3), by('DEF').slice(0, 8), by('MED').slice(0, 7), by('DEL').slice(0, 5)); }
function natStr() { const c = natCalled(); const xi = [].concat(c.filter(p => DB.GROUP[p.pos] === 'POR').slice(0, 1), c.filter(p => DB.GROUP[p.pos] === 'DEF').slice(0, 4), c.filter(p => DB.GROUP[p.pos] === 'MED').slice(0, 3), c.filter(p => DB.GROUP[p.pos] === 'DEL').slice(0, 3)); return xi.length ? xi.reduce((a, p) => a + ovr(p), 0) / xi.length : 75; }
function natTick() {
  if (S.fired) return;
  if (!S.nat && !S.natOff && S.mgr.rep >= 58 && S.ci % 10 === 3) { S.natOff = { y: S.year }; addNews('📞 Llamada de la Federación', 'Quieren que seas también el seleccionador nacional. Puedes compaginarlo con tu club. Responde en Inicio.', { kind: 'board' }); }
  if (S.nat && !S.natPend && S.ci % 9 === 5) { const D2 = window.PARADA_DATA, pool = D2 ? D2.teams.filter(t => t.div === 20 && t.id !== NATT) : []; const opp = pool.length ? pool[ri(0, pool.length - 1)].id : 'n_fra'; S.natPend = { opp, kind: Math.random() < 0.5 ? 'Clasificación' : 'Amistoso', ci: S.ci }; addNews('🌍 Ventana internacional', `La selección juega contra ${natName(opp)}. Haz la convocatoria y juega o simula el partido en Inicio.`, { kind: 'board' }); }
}
const natName = id => { const D2 = window.PARADA_DATA, t = D2 && D2.teams.find(x => x.id === id); return t ? t.name : id; };
function natAnswer(yes) { if (!S.natOff) return; if (yes) { S.nat = { t: NATT, y: S.year, pj: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, tro: [] }; addNews('Nuevo seleccionador', 'Ya eres el seleccionador nacional. Cada pocas jornadas habrá partido internacional y en verano, torneo.', { kind: 'board' }); S.mgr.rep = clamp(S.mgr.rep + 2, 1, 100); } S.natOff = null; save(); emit(); }
function natQuit() { if (!S.nat) return; addNews('Dejas la selección', `Balance: ${S.nat.pj} partidos, ${S.nat.w} victorias.`, { kind: 'board' }); S.nat = null; S.natPend = null; save(); emit(); }
function natResult(gf, ga) {
  const n = S.nat, pd = S.natPend; if (!n || !pd) return null; n.pj++; n.gf += gf; n.ga += ga; if (gf > ga) n.w++; else if (gf === ga) n.d++; else n.l++;
  S.mgr.rep = clamp(S.mgr.rep + (gf > ga ? 0.8 : gf < ga ? -0.8 : 0), 1, 100); S.cr += gf > ga ? 60 : 15;
  addNews(`🌍 ${pd.kind}: España ${gf}–${ga} ${natName(pd.opp)}`, gf > ga ? '¡Victoria de la selección!' : gf === ga ? 'Empate de la selección.' : 'Derrota de la selección.', { kind: 'board' });
  S.natPend = null; save(); emit(); return { gf, ga };
}
function natSim() { const pd = S.natPend; if (!pd) return null; const D2 = window.PARADA_DATA, os = (D2 && D2.STRENGTH[pd.opp]) || 76, ms = natStr(); return natResult(poisson(clamp(1.35 * Math.exp((ms - os) / 9), 0.2, 4)), poisson(clamp(1.1 * Math.exp((os - ms) / 9), 0.15, 4))); }
function natTourney() { // en verano de los años pares: torneo internacional simulado
  if (!S.nat || S.year % 2) return; const name = S.year % 4 === 2 ? 'Mundial' : 'Eurocopa', ms = natStr(); let alive = true, round = 0; const R = ['fase de grupos', 'octavos', 'cuartos', 'semifinales', 'final'];
  for (; round < 5 && alive; round++) { const os = 76 + round * 2.5 + rnd(-3, 3), p = clamp(0.5 + (ms - os) * 0.035, 0.15, 0.88); alive = Math.random() < (round === 0 ? Math.min(0.95, p + 0.25) : p); }
  if (alive) { S.nat.tro.push({ t: name, y: S.year }); S.mgr.trophies.push({ t: name, y: S.year, club: 'España' }); S.cr += 1500; S.mgr.rep = clamp(S.mgr.rep + 8, 1, 100); addNews(`🏆 ¡España campeona del ${name}!`, 'Has llevado a la selección a lo más alto. +1500 🪙', { kind: 'board' }); }
  else addNews(`${name}: eliminados en ${R[round - 1]}`, 'La selección se despide del torneo.', { kind: 'board' });
}
function injRisk(p) { const r = 0.003 + Math.max(0, 62 - p.fit) * 0.0012 + Math.max(0, (p.load || 0) - 16) * 0.002; return r * (1 - st('fis') * 0.08 - st('nut') * 0.06) * DIFFS[S.diff].inj; }
const riskOf = p => { const r = injRisk(p); return r > 0.03 ? 'alto' : r > 0.012 ? 'medio' : 'bajo'; };
const INJ2 = [{ n: 'Sobrecarga muscular', d: [1, 2], w: 5 }, { n: 'Rotura fibrilar', d: [3, 6], w: 3 }, { n: 'Esguince de tobillo', d: [2, 4], w: 2 }, { n: 'Rotura del ligamento', d: [10, 18], w: 0.4 }];
function accelInj(pid) { const p = P(pid); if (!p || !p.inj || p.t !== S.club) return { ok: false, why: 'No está lesionado.' }; if (p.reca) return { ok: false, why: 'Ya está con un tratamiento acelerado.' }; const cost = Math.round(p.inj * 0.12 * 100) / 100; if (S.money < cost) return { ok: false, why: `Cuesta ${money(cost)}.` }; S.money -= cost; S.fin.fac += cost; p.inj = Math.max(1, Math.round(p.inj * 0.55)); p.reca = true; save(); emit(); return { ok: true, txt: `${p.n} volverá en ${p.inj} ${p.inj === 1 ? 'partido' : 'partidos'}. Ojo: hay riesgo de recaída.` }; }
// ---- mercado entre amigos (online): el jugador sale del club mientras está a la venta
function mktOut(pid) {
  const p = P(pid); if (!p || p.t !== S.club || p.loan) return { ok: false, why: 'Ese jugador no es tuyo.' };
  if (squad(S.club).length <= 16) return { ok: false, why: 'Necesitas al menos 16 jugadores en la plantilla.' };
  p.t = S.club + '#mkt'; fixXI(); save(); emit();
  return { ok: true, o: { n: p.n, age: p.age, nat: p.nat || 'ESP', pos: p.pos, at: p.at.slice(0, 4), pot: p.pot, ft: p.ft, h: p.h, o: ovr(p) } };
}
function mktBack(pid) { const p = P(pid); if (p && p.t === S.club + '#mkt') { p.t = S.club; p.num = freeNum(S.club, p.num); fixXI(); save(); emit(); return true; } return false; }
function mktSold(pid, pr) { const p = P(pid); if (p && String(p.t).endsWith('#mkt')) { p.t = null; p.ret = true; } S.cr += pr | 0; addNews('💱 Venta en el mercado online', `Has vendido a ${p ? p.n : 'un jugador'} por ${pr} 🪙.`, { kind: 'mkt' }); save(); emit(); }
function mktIn(o, pr) {
  if ((S.cr | 0) < pr) return { ok: false, why: `Necesitas ${pr} 🪙.` };
  const g = DB.GROUP[o.pos] ? o.pos : 'MC', p = DB.newgen({ team: S.club, year: S.year, q: 60, pos: DB.GROUP[g], age: o.age });
  Object.assign(p, { n: String(o.n).slice(0, 30), age: Math.max(16, Math.min(40, o.age | 0)), nat: String(o.nat || 'ESP').slice(0, 3), pos: g, at: (o.at || []).slice(0, 4).map(v => Math.max(1, Math.min(99, v | 0))), pot: Math.max(1, Math.min(99, o.pot | 0)), ft: o.ft === 'Zurda' ? 'Zurda' : 'Diestra', h: Math.max(150, Math.min(210, o.h | 0 || 180)) });
  if (p.at.length < 4) p.at = [50, 50, 50, 50];
  p.w = Math.round(wageDemand(p, S.club) * 0.85); p.c = S.year + 2; p.num = freeNum(S.club, 0); p.mor = 85; S.P[p.id] = p; S.scout.known[p.id] = true; S.cr -= pr;
  addNews('💱 Fichaje en el mercado online', `${p.n} (${p.pos}, media ${ovr(p)}) llega a tu club por ${pr} 🪙.`, { kind: 'mkt' }); fixXI(); save(); emit(); return { ok: true, p };
}
// ---- conversaciones con jugadores
const PTALK = { elogio: 'Elogiar su rendimiento', critica: 'Criticar su rendimiento', minutos: 'Prometerle minutos', futuro: 'Preguntarle cómo está' };
function talkPlayer(pid, k) {
  const p = P(pid); if (!p || p.t !== S.club) return { ok: false, why: 'Solo puedes hablar con tus jugadores.' };
  if (p.tk != null && S.ci - p.tk < 3 && k !== 'futuro') return { ok: false, why: `Ya hablaste con ${p.n} hace poco. Espera unas jornadas.` };
  const avg = p.s.pj ? p.s.rt / p.s.pj : 6.5; let txt;
  if (k !== 'futuro') p.tk = S.ci;
  misHit('talk');
  if (k === 'elogio') { if (avg >= 6.8 || p.s.g >= 3) { p.mor = clamp(p.mor + 10, 5, 100); txt = `${p.n} sonríe: «Gracias, míster. Seguiré así».`; } else { p.mor = clamp(p.mor + 2, 5, 100); txt = `${p.n} lo agradece, aunque sabe que puede dar más.`; } }
  else if (k === 'critica') { if (Math.random() < (p.age > 28 ? 0.55 : 0.4)) { p.mor = clamp(p.mor + 5, 5, 100); txt = `${p.n} acepta la crítica: «Tiene razón, voy a mejorar».`; } else { p.mor = clamp(p.mor - 12, 5, 100); txt = `${p.n} se enfada: «No es justo, míster».`; } }
  else if (k === 'minutos') { if (p.prom) return { ok: false, why: 'Ya le prometiste minutos.' }; p.prom = { ci: S.ci + 5, pj: p.s.pj, y: S.year }; p.mor = clamp(p.mor + 12, 5, 100); txt = `${p.n} se alegra. Tienes 5 jornadas para darle al menos 2 partidos o se sentirá engañado.`; }
  else { txt = p.mor >= 75 ? `${p.n} está muy feliz en el club.` : p.mor >= 50 ? `${p.n} está bien, aunque quiere más protagonismo.` : p.mor >= 30 ? `${p.n} no está contento. ${p.s.pj < 3 ? 'Quiere jugar más.' : 'Los resultados le pesan.'}` : `${p.n} quiere irse si las cosas no cambian.`; }
  save(); emit(); return { ok: true, txt };
}
// ---- cesiones
function loanOut(pid) {
  const p = P(pid); if (!p || p.t !== S.club) return { ok: false, why: 'No es tu jugador.' };
  if (p.loan) return { ok: false, why: 'Está cedido: no puedes volver a cederlo.' };
  if (!windowOpen()) return { ok: false, why: 'Las cesiones solo se hacen con el mercado abierto.' };
  if (squad(S.club).length <= 18) return { ok: false, why: 'Te quedarías con muy pocos jugadores (mínimo 18).' };
  const o = ovr(p), cands = Object.values(S.TM).filter(t => t.id !== S.club && t.div <= 4 && squad(t.id).length < 28 && Math.abs(teamRating(t.id) - o) <= 6).sort(() => Math.random() - 0.5);
  const to = cands[0]; if (!to) return { ok: false, why: 'Ningún club está interesado ahora mismo.' };
  const share = clamp(Math.round((0.5 + Math.random() * 0.5) * 10) / 10, 0.5, 1);
  p.loan = { from: S.club, y: S.year, share }; p.t = to.id; p.list = false; delete S.train.ind[pid];
  addNews(`Cesión: ${p.n}`, `${p.n} se va cedido al ${to.name} hasta final de temporada. Ellos pagan el ${Math.round(share * 100)} % de su sueldo.`, { kind: 'mkt' });
  S.news.push({ y: S.year, txt: `${p.n}: ${T(S.club).short} → ${to.short} (cedido)` });
  fixXI(); save(); emit(); return { ok: true, to: to.name, share };
}
function loanIn(pid) {
  const p = P(pid); if (!p || !p.t || p.t === S.club || String(p.t).includes('#')) return { ok: false, why: 'Este jugador no se puede pedir cedido.' };
  if (p.loan) return { ok: false, why: 'Ya está cedido en otro club.' };
  if (!windowOpen()) return { ok: false, why: 'Las cesiones solo se hacen con el mercado abierto.' };
  const lvl = teamRating(p.t), o = ovr(p);
  if (o > lvl + 1 && p.age > 23) return { ok: false, why: `El ${T(p.t).name} no cede a un titular como ${p.n}.` };
  if (T(p.t).rep > T(S.club).rep + 25 && o > 74 && p.age > 21) return { ok: false, why: `${p.n} prefiere quedarse en su club.` };
  if (squad(S.club).length >= 30) return { ok: false, why: 'Tu plantilla está llena (máximo 30).' };
  const from = p.t; p.loan = { from, y: S.year, share: 0 }; p.t = S.club; p.num = freeNum(S.club, p.num); p.mor = clamp(p.mor + 8, 0, 100);
  S.coh = clamp(S.coh - 3, 0, 100);
  addNews(`Cedido: ${p.n}`, `${p.n} llega cedido desde el ${T(from).name} hasta final de temporada. Pagas su sueldo: ${p.w} mil €/semana.`, { kind: 'mkt' });
  S.news.push({ y: S.year, txt: `${p.n}: ${T(from).short} → ${T(S.club).short} (cedido)` });
  fixXI(); save(); emit(); return { ok: true };
}
const loanedOut = () => Object.values(S.P).filter(p => p.loan && p.loan.from === S.club && !p.ret);
// ---- cada semana
function weeklyPlus() {
  ensure();
  const tr = S.train, I = tr.i, my = squad(S.club);
  // sueldos del cuerpo técnico y de los cedidos (la parte que no paga el otro club)
  const sw = Object.values(S.staff).reduce((a, c) => a + c.w, 0) / 1000 + loanedOut().reduce((a, p) => a + p.w * (1 - p.loan.share), 0) / 1000;
  S.money -= sw; S.fin.wages += sw;
  // química
  S.coh = clamp(S.coh + 1.5 + (tr.f === 'tac' ? 2.5 : 0) + (I === 2 ? 0.5 : 0) + st('psi') * 0.3, 0, 100);
  for (const p of my) {
    if (p.inj) continue;
    // forma física
    p.fit = clamp(p.fit + st('fis') * 1.5 + pk('recup') * 1.5 + (tr.f === 'fis' ? 3 : tr.f === 'rec' ? 8 : 0) - (I === 2 ? 3 : I === 0 ? -2 : 0), 30, 100);
    // lesiones en el entrenamiento
    if (I === 2 && tr.f !== 'rec' && Math.random() < 0.007 * (1 - st('fis') * 0.12 - st('nut') * 0.05) * (tr.f === 'fis' ? 0.6 : 1) * (p.fit < 60 ? 1.6 : 1)) { p.inj = ri(1, 3); p.injT = 'Lesión en el entrenamiento'; addNews(`Lesión: ${p.n}`, `Se ha hecho daño entrenando. Fuera ${p.inj} ${p.inj === 1 ? 'partido' : 'partidos'}. Bajar la intensidad reduce el riesgo.`, { kind: 'inj' }); }
    // mejora semanal
    if (tr.f === 'rec') continue;
    const room = p.pot - ovr(p); if (room <= 0) continue;
    const ind = tr.ind[p.id], age = p.age <= 21 ? 1 : p.age <= 24 ? 0.6 : p.age <= 28 ? 0.25 : 0;
    const pr = 0.05 * age * (0.6 + I * 0.4) * (1 + st('ent') * 0.15 + S.fac.ent * 0.06) * (ind != null ? 1.35 : 1) * (p.mor > 70 ? 1.15 : p.mor < 35 ? 0.7 : 1);
    if (Math.random() < pr) { const i = ind != null ? ind : { POR: 0, DEF: 1, MED: 2, DEL: 3 }[DB.GROUP[p.pos]]; p.at[i] = clamp(p.at[i] + 1, 5, 99); p.peak = Math.max(p.peak, ovr(p)); p.grow = (p.grow || 0) + 1; }
  }
  // promesas de minutos
  for (const p of my) if (p.prom && S.ci >= p.prom.ci) {
    if (p.s.pj - p.prom.pj >= 2 || p.prom.y !== S.year) { p.mor = clamp(p.mor + 5, 5, 100); addNews(`Promesa cumplida: ${p.n}`, 'Le diste los minutos que le prometiste. Confía en ti.', { kind: 'mor' }); }
    else { p.mor = clamp(p.mor - 25, 5, 100); addNews(`Promesa rota: ${p.n}`, 'No le has dado los minutos que le prometiste. Está muy decepcionado.', { kind: 'mor' }); }
    delete p.prom;
  }
}
const _sign = sign;
function signP(pid, fee, wage, years) { const r = _sign(pid, fee, wage, years); if (r && r.ok) { S.coh = clamp(S.coh - 4, 0, 100); misHit('sign'); save(); } return r; }

// ---------------------------------------------------------------- nueva carrera
function create(o) { // o: {mgr, diff, len, custom?: {name, short, kit, crest, stadium}, real?: teamId}
  const y = 2026, W = DB.buildWorld(y);
  S = { v: 1, y0: y, year: y, diff: o.diff, opts: { len: o.len || 'short' }, P: W.P, TM: W.TM, next: {}, inbox: [], news: [], hist: [], hof: [], leg: [],
    mgr: Object.assign({ rep: 40, pj: 0, w: 0, d: 0, l: 0, hist: [], trophies: [], seasons: 0, owned: ['traje', 'chandal', 'polo'] }, o.mgr),
    fac: { est: 1, ent: 1, can: 1, med: 1, ojo: 1 }, scout: { known: {}, reports: [], pend: null }, shop: {}, roulette: { last: '' }, cr: 300, saved: [], fired: null };
  if (o.custom) {
    // tu club ocupa la plaza de un filial en Segunda (o del equipo más débil)
    const seg = Object.values(S.TM).filter(t => t.div === 2), out = seg.find(t => t.id === 'rsb') || seg.find(t => t.id === 'celb') || seg.sort((a, b) => a.rep - b.rep)[0];
    out.div = 3;
    const c = o.custom;
    S.TM.usr = { id: 'usr', name: c.name, short: c.short, div: 2, kit: c.kit, crest: c.crest, rep: 62, money: 0, stad: 1, stadium: c.stadium || 'Estadio Municipal', custom: true };
    S.club = 'usr';
    const base = 67 + [3, 1, 0, -2][o.diff];
    const plan = [['POR', 3], ['DEF', 8], ['MED', 8], ['DEL', 5]];
    let n = 1;
    for (const [g, k] of plan) for (let i = 0; i < k; i++) { const p = DB.newgen({ team: 'usr', year: y, q: base + (i < Math.ceil(k / 2) ? 3 : -2), pos: g, age: ri(19, 31), nat: Math.random() < 0.8 ? 'ESP' : null, gem: 0.03 }); p.num = g === 'POR' && i === 0 ? 1 : ++n; p.c = y + ri(1, 3); S.P[p.id] = p; }
  } else S.club = o.real;
  S.TM[S.club].rep = Math.max(S.TM[S.club].rep, 55);
  S.mgr.club = S.club;
  S.money = Math.round(([4, 3, 2, 1.4][o.diff] + (S.TM[S.club].div === 1 ? 10 : 0)) * 10) / 10 * (o.diff === 0 ? 1.5 : 1);
  S.tac = defaultTac(S.club);
  ensure(); S.board = null; newSeason(true); youthIntake(); shopRefresh();
  addNews('¡Bienvenido, míster!', `Empiezas en ${S.TM[S.club].div === 2 ? 'Segunda División' : 'Primera División'} con el ${S.TM[S.club].name}. El mercado está abierto durante la pretemporada. Revisa la plantilla, la táctica y los objetivos.`, { kind: 'board' });
  save(); emit(); return S;
}

window.MGR = { boardAsk, BASK, setStadium, stad, PRICES, clubH, clubStars, retireNum,
  get S() { return S; }, load, save, saveNow, wipe, create, on: f => listeners.add(f), off: f => listeners.delete(f), emit,
  DAILY, dailyState, claimDaily, dayDeals, exchange, today,
  FORMS, SPOTS, DIFFS, FAC, COMPN, SPECIAL, WHEEL, P, T, squad, youth, ovr, money, potTxt, known, teamObj, table, posOf, uclTable, avail,
  bestXI, lineFor, fixXI, strength, teamRating, simMatch, winnerOf, eventMatches, myFixture, evName, advance, windowOpen, recordFixture,
  askingPrice, wageDemand, willJoin, bid, sign: signP, sell, release, renew, scoutOrder, shopRefresh, shopBuy, special, spin, spinFree, crPrice, upgrade, takeJob, jobOffers,
  boostPlayer, endSeason, addNews, defaultTac, clamp,
  PACKS, openPack, PERKS, pk, buyPerk, MISSIONS, missions, misHit, misClaim,
  TRAIN, INTS, STAFF, TALKS, PRESS, PRESS2, pressQ, PTALK, natCalled, natStr, mktOut, mktBack, mktSold, mktIn, natAnswer, natQuit, natResult, natSim, natName, NATT, injRisk, riskOf, accelInj, ensure, st, staffMax, staffCands, hireStaff, fireStaff, setTrain, setInd, myBonus, talkEffect, teamTalk, rivalReport, press, talkPlayer, loanOut, loanIn, loanedOut,
};
})();
