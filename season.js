// Modo torneo: ligas, fase liga (Champions), fase de grupos y eliminatorias.
// Cada partido es una tanda de penaltis. Los partidos de los demás equipos se simulan.
(() => {
const D = window.PARADA_DATA, ART = window.PARADA_ART;
const TM = id => D.teams.find(t => t.id === id);
const str = id => D.STRENGTH[id] || ({ 1: 80, 2: 74, 3: 68 }[TM(id).div] || 72);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'parada-season', CKEY = 'parada-career';
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };

// formato de cada competición
const FMT = {
  champions: { kind: 'swiss', rounds: 8 },
  premier: { kind: 'league' }, laliga: { kind: 'league' },
  mundial: { kind: 'groups', groups: 12, ko: 32 },
  africa: { kind: 'groups', groups: 6, ko: 16 },
  nations: { kind: 'groups', groups: 4, ko: 8 },
  rey: { kind: 'ko', size: 16 }, copafed: { kind: 'ko', size: 16 },
};
const fmtOf = id => FMT[id] || { kind: 'ko', size: 4 };
const RN = { 32: 'Dieciseisavos de final', 16: 'Octavos de final', 8: 'Cuartos de final', 4: 'Semifinales', 2: 'Final' };
const GL = 'ABCDEFGHIJKL';
function describe(tour, len) {
  const f = fmtOf(tour.id), n = D.tourTeams(tour).length;
  if (f.kind === 'league') return `Liga de ${n} equipos a una vuelta: ${len === 'short' ? '10 jornadas (liga corta)' : `${n - 1} jornadas`}. Gana el líder.`;
  if (f.kind === 'swiss') return `Fase liga de ${n} equipos (${f.rounds} jornadas). Los 8 primeros pasan a octavos; del 9.º al 24.º juegan una eliminatoria previa. Después, cuartos, semifinales y final.`;
  if (f.kind === 'groups') return `${f.groups} grupos de 4 (3 jornadas). Pasan ${f.ko > f.groups * 2 ? 'los dos primeros y los mejores terceros' : 'los dos primeros'} a ${RN[f.ko].toLowerCase()}, y de ahí a la final.`;
  return f.size === 4 ? 'Cuatro equipos: semifinal y final.' : `Eliminatoria de ${f.size} equipos: ${RN[f.size].toLowerCase()}, cuartos, semifinales y final.`;
}

// ---------------------------------------------------------------- calendario
function roundRobin(ids) {
  const a = ids.slice(); if (a.length % 2) a.push(null);
  const n = a.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const rd = []; for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; if (x && y) rd.push(r % 2 ? [y, x] : [x, y]); }
    rounds.push(rd); a.splice(1, 0, a.pop());
  }
  return rounds;
}
function swissRounds(ids, R) {
  const met = new Set(), key = (x, y) => x < y ? x + '|' + y : y + '|' + x, rounds = [];
  for (let r = 0; r < R; r++) {
    for (let tries = 0; tries < 400; tries++) {
      const left = shuffle(ids), rd = []; let ok = true;
      while (left.length) { const x = left.shift(), j = left.findIndex(y => !met.has(key(x, y))); if (j < 0) { ok = false; break; } rd.push([x, left.splice(j, 1)[0]]); }
      if (ok || tries === 399) { if (!ok) { rd.length = 0; const l = shuffle(ids); while (l.length) rd.push([l.shift(), l.shift()]); } rd.forEach(([x, y]) => met.add(key(x, y))); rounds.push(rd); break; }
    }
  }
  return rounds;
}
function bracketOrder(n) { let o = [1, 2]; while (o.length < n) { const m = o.length * 2 + 1; o = o.flatMap(x => [x, m - x]); } return o; }

function create(tour, my, len, mode) {
  const f = fmtOf(tour.id), pool = D.tourTeams(tour).map(t => t.id);
  const s = { v: 1, mode: mode || 'portero', sc: {}, tour: tour.id, my, kind: f.kind, len: len || 'full', rounds: [], ri: 0, res: [], ko: [], groups: null, stage: 'table', out: null, champ: null, ks: {}, mine: [], created: Date.now() };
  if (f.kind === 'league') {
    s.teams = pool; let r = shuffle(roundRobin(pool)); if (len === 'short') r = r.slice(0, 10); s.rounds = r;
  } else if (f.kind === 'swiss') {
    s.teams = pool; s.rounds = swissRounds(pool, f.rounds);
  } else if (f.kind === 'groups') {
    const G = f.groups, sorted = pool.slice().sort((a, b) => str(b) - str(a) || (Math.random() - 0.5));
    const groups = Array.from({ length: G }, () => []);
    for (let k = 0; k < 4; k++) shuffle(sorted.slice(k * G, (k + 1) * G)).forEach((id, g) => groups[g].push(id));
    s.groups = groups; s.teams = groups.flat();
    const per = groups.map(roundRobin); s.rounds = [0, 1, 2].map(r => per.flatMap(p => p[r]));
  } else {
    const others = shuffle(pool.filter(id => id !== my)).slice(0, f.size - 1), teams = shuffle([my, ...others]);
    s.teams = teams; s.stage = 'ko'; s.ko.push(koRound(RN[f.size], teams));
  }
  return s;
}
const koRound = (name, ids) => { const ties = []; for (let i = 0; i < ids.length; i += 2) ties.push({ a: ids[i], b: ids[i + 1] }); return { name, ties }; };

// ---------------------------------------------------------------- tablas
function table(s, ids) {
  const rows = {}; ids.forEach(id => rows[id] = { id, pj: 0, g: 0, p: 0, gf: 0, gc: 0, pts: 0 });
  for (const r of s.res) {
    if (r.ko || !rows[r.a] || !rows[r.b]) continue;
    const A = rows[r.a], B = rows[r.b]; A.pj++; B.pj++; A.gf += r.ga; A.gc += r.gb; B.gf += r.gb; B.gc += r.ga;
    if (r.ga > r.gb) { A.g++; B.p++; A.pts += 3; } else if (r.gb > r.ga) { B.g++; A.p++; B.pts += 3; } else { A.e = (A.e || 0) + 1; B.e = (B.e || 0) + 1; A.pts++; B.pts++; }
  }
  return Object.values(rows).sort((x, y) => y.pts - x.pts || (y.gf - y.gc) - (x.gf - x.gc) || y.gf - x.gf || str(y.id) - str(x.id) || TM(x.id).name.localeCompare(TM(y.id).name));
}
const groupOf = (s, id) => s.groups ? s.groups.findIndex(g => g.includes(id)) : -1;

// ---------------------------------------------------------------- simulación de una tanda
function simShootout(a, b) {
  const pa = clamp(0.74 + (str(a) - str(b)) * 0.007, 0.55, 0.9), pb = clamp(0.74 + (str(b) - str(a)) * 0.007, 0.55, 0.9);
  let ga = 0, gb = 0, ka = 0, kb = 0, sa = 0, sb = 0;
  const kick = p => Math.random() < p ? 'g' : Math.random() < 0.65 ? 's' : 'm';
  const over = () => ka <= 5 && kb <= 5 && (ga + (5 - ka) < gb || gb + (5 - kb) < ga);
  for (let i = 0; i < 5; i++) {
    let r = kick(pa); ka++; if (r === 'g') ga++; else if (r === 's') sb++; if (over()) break;
    r = kick(pb); kb++; if (r === 'g') gb++; else if (r === 's') sa++; if (over()) break;
  }
  while (ga === gb) {
    let r = kick(pa); ka++; if (r === 'g') ga++; else if (r === 's') sb++;
    r = kick(pb); kb++; if (r === 'g') gb++; else if (r === 's') sa++;
  }
  return { ga, gb, sa, sb, fa: kb, fb: ka };
}
// partido de 90 minutos simulado: goles con una distribución de Poisson según el nivel
function poisson(l) { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= Math.random(); } while (p > L); return k - 1; }
function scorerOf(id) {
  const sq = D.squad(TM(id)), w = sq.map(p => ({ DEL: 5, MED: 2.4, DEF: 0.7 }[p.pos] || 1) * (0.6 + (p.skill - 60) / 40));
  let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < sq.length; i++) { r -= w[i]; if (r <= 0) return sq[i].name; } return sq[0].name;
}
function simMatch(a, b, ko) {
  const la = 1.3 * Math.exp((str(a) - str(b)) * 0.05), lb = 1.3 * Math.exp((str(b) - str(a)) * 0.05);
  const ga = poisson(la), gb = poisson(lb), ta = ga + poisson(2.6), tb = gb + poisson(2.6);
  const r = { ga, gb, sa: tb - gb, sb: ta - ga, fa: tb, fb: ta, scorers: [] };
  for (let i = 0; i < ga; i++) r.scorers.push({ team: a, name: scorerOf(a) });
  for (let i = 0; i < gb; i++) r.scorers.push({ team: b, name: scorerOf(b) });
  if (ko && ga === gb) { const p = simShootout(a, b); r.pa = p.ga; r.pb = p.gb; }
  return r;
}
function kstat(s, id, sv, fc) { const k = s.ks[id] || (s.ks[id] = { sv: 0, fc: 0, pj: 0 }); k.sv += sv; k.fc += fc; k.pj++; }
function put(s, fx, r, ko) {
  const pen = r.pa !== undefined && r.ga === r.gb;
  s.res.push(Object.assign({ a: fx.a, b: fx.b, ga: r.ga, gb: r.gb, ko: ko ? 1 : 0, rd: ko ? s.ko.length - 1 : s.ri }, pen ? { pa: r.pa, pb: r.pb } : {}));
  kstat(s, fx.a, r.sa, r.fa); kstat(s, fx.b, r.sb, r.fb);
  for (const g of r.scorers || []) { const k = g.team + '|' + g.name; (s.sc[k] = s.sc[k] || { team: g.team, name: g.name, g: 0 }).g++; }
  if (ko) { fx.ga = r.ga; fx.gb = r.gb; if (pen) { fx.pa = r.pa; fx.pb = r.pb; } fx.w = r.ga > r.gb ? fx.a : r.gb > r.ga ? fx.b : r.pa > r.pb ? fx.a : fx.b; }
}
const scoreTxt = r => `${r.ga}–${r.gb}${r.pa !== undefined ? ` <small>(${r.pa}–${r.pb} pen.)</small>` : ''}`;

// ---------------------------------------------------------------- avance del torneo
function current(s) {
  if (s.stage === 'table') return s.rounds[s.ri].map(([a, b]) => ({ a, b }));
  if (s.stage === 'ko') return s.ko[s.ko.length - 1].ties;
  return [];
}
function label(s) {
  if (s.stage === 'table') {
    if (s.kind === 'groups') return `Grupo ${GL[groupOf(s, s.my)]} · Jornada ${s.ri + 1} de 3`;
    if (s.kind === 'swiss') return `Fase liga · Jornada ${s.ri + 1} de ${s.rounds.length}`;
    return `Jornada ${s.ri + 1} de ${s.rounds.length}`;
  }
  if (s.stage === 'ko') { const n = s.ko[s.ko.length - 1].name; return n === 'Semifinales' ? 'Semifinal' : n; }
  return 'Torneo terminado';
}
function next(s) {
  if (s.out || s.stage === 'done') return null;
  const fx = current(s).find(f => (f.a === s.my || f.b === s.my) && f.ga === undefined);
  if (!fx) return null;
  return { opp: fx.a === s.my ? fx.b : fx.a, label: label(s), final: s.stage === 'ko' && s.ko[s.ko.length - 1].ties.length === 1 };
}
function finishRound(s) {
  const ko = s.stage === 'ko';
  for (const fx of current(s)) { if (ko ? fx.w : s.res.some(r => !r.ko && r.rd === s.ri && r.a === fx.a && r.b === fx.b)) continue; put(s, fx, s.mode === 'partido' ? simMatch(fx.a, fx.b, ko) : simShootout(fx.a, fx.b), ko); }
  advance(s);
}
function advance(s) {
  const f = fmtOf(s.tour);
  if (s.stage === 'table') {
    s.ri++;
    if (s.ri < s.rounds.length) return;
    if (s.kind === 'league') { s.stage = 'done'; s.champ = table(s, s.teams)[0].id; return; }
    if (s.kind === 'swiss') {
      const t = table(s, s.teams).map(r => r.id); s.seeds = t.slice(0, 8);
      const ties = []; for (let k = 0; k < 8; k++) ties.push({ a: t[8 + k], b: t[23 - k] });
      s.ko.push({ name: 'Eliminatoria previa', ties, playoff: 1 }); s.stage = 'ko';
      if (!t.slice(0, 24).includes(s.my)) s.out = 'Fase liga';
      else if (s.seeds.includes(s.my)) s.bye = 1;
      return;
    }
    // grupos
    const tabs = s.groups.map(g => table(s, g)), by = k => tabs.map(t => t[k]).sort((x, y) => y.pts - x.pts || (y.gf - y.gc) - (x.gf - x.gc) || y.gf - x.gf);
    const thirds = by(2).slice(0, f.ko - 2 * s.groups.length);
    const seeds = [...by(0), ...by(1), ...thirds].map(r => r.id), o = bracketOrder(f.ko), ids = o.map(i => seeds[i - 1]);
    s.ko.push(koRound(RN[f.ko], ids)); s.stage = 'ko';
    if (!seeds.includes(s.my)) s.out = 'Fase de grupos';
    return;
  }
  if (s.stage === 'ko') {
    const last = s.ko[s.ko.length - 1], win = last.ties.map(t => t.w);
    if (!s.out && last.ties.some(t => (t.a === s.my || t.b === s.my) && t.w !== s.my)) s.out = last.name === 'Semifinales' ? 'Semifinal' : last.name;
    if (win.length === 1) { s.stage = 'done'; s.champ = win[0]; return; }
    if (last.playoff) {
      const slots = [...s.seeds, ...win], o = bracketOrder(16);
      s.ko.push(koRound(RN[16], o.map(i => slots[i - 1]))); s.bye = 0; return;
    }
    s.ko.push(koRound(RN[win.length], win));
  }
}
// resultado del partido del jugador (tanda jugada de verdad)
function recordUser(s, ga, gb, saves, faced, rivalSaves, ex) {
  ex = ex || {};
  const ko = s.stage === 'ko', fx = current(s).find(f => (f.a === s.my || f.b === s.my) && f.ga === undefined);
  const mineA = fx.a === s.my, r = mineA ? { ga, gb, sa: saves, sb: rivalSaves, fa: faced, fb: ga + rivalSaves } : { ga: gb, gb: ga, sa: rivalSaves, sb: saves, fa: ga + rivalSaves, fb: faced };
  if (ex.pa !== undefined) { if (mineA) { r.pa = ex.pa; r.pb = ex.pb; } else { r.pa = ex.pb; r.pb = ex.pa; } }
  r.scorers = ex.scorers;
  put(s, fx, r, ko);
  s.mine.push({ opp: mineA ? fx.b : fx.a, gf: ga, gc: gb, pf: ex.pa, pc: ex.pb, lbl: label(s) });
  finishRound(s);
  // la ronda previa de Champions la ven pasar los 8 primeros: se simula sola
  while (!s.out && s.stage !== 'done' && !next(s)) finishRound(s);
  return s;
}
function simulateRest(s) { let guard = 200; while (s.stage !== 'done' && guard--) finishRound(s); return s; }

// ---------------------------------------------------------------- guardar
const load = () => { try { const s = JSON.parse(store(KEY) || 'null'); return s && s.v === 1 && TM(s.my) ? s : null; } catch (e) { return null; } };
const save = s => store(KEY, s ? JSON.stringify(s) : null);
const career = () => { try { return Object.assign({ pj: 0, w: 0, sv: 0, fc: 0, titles: [], tours: 0 }, JSON.parse(store(CKEY) || '{}')); } catch (e) { return { pj: 0, w: 0, sv: 0, fc: 0, titles: [], tours: 0 }; } };
const saveCareer = c => store(CKEY, JSON.stringify(c));

// ---------------------------------------------------------------- vistas
const crest = (id, sz) => `<img class="tc" src="${ART.crestURL(TM(id), 48)}" alt="" width="${sz || 22}" height="${sz || 22}">`;
const tname = id => esc(TM(id).name);
function tableHTML(s, rows, zone) {
  const E = s.mode === 'partido';
  return `<table class="tt"><thead><tr><th>#</th><th class="l">Equipo</th><th>PJ</th><th>G</th>${E ? '<th>E</th>' : ''}<th>P</th><th title="Goles a favor">GF</th><th title="Goles en contra">GC</th><th>Pts</th></tr></thead><tbody>${rows.map((r, i) =>
    `<tr class="${r.id === s.my ? 'me ' : ''}${zone ? zone(i) : ''}"><td>${i + 1}</td><td class="l">${crest(r.id)}<span>${tname(r.id)}</span></td><td>${r.pj}</td><td>${r.g}</td>${E ? `<td>${r.e || 0}</td>` : ''}<td>${r.p}</td><td>${r.gf}</td><td>${r.gc}</td><td><b>${r.pts}</b></td></tr>`).join('')}</tbody></table>`;
}
function viewTable(s) {
  const f = fmtOf(s.tour);
  if (s.kind === 'league') return tableHTML(s, table(s, s.teams), i => i === 0 ? 'z1' : '') + '<p class="hint">En verde, el líder: si acaba primero, es el campeón.</p>';
  if (s.kind === 'swiss') return tableHTML(s, table(s, s.teams), i => i < 8 ? 'z1' : i < 24 ? 'z2' : 'z3') + '<p class="hint">Verde: a octavos. Amarillo: eliminatoria previa. Rojo: eliminado.</p>';
  if (s.kind === 'groups') {
    const mg = groupOf(s, s.my), order = [mg, ...s.groups.map((g, i) => i).filter(i => i !== mg)], thirds = f.ko > s.groups.length * 2;
    return `<div class="groups">${order.map(g => `<div><h4>Grupo ${GL[g]}</h4>${tableHTML(s, table(s, s.groups[g]), i => i < 2 ? 'z1' : i === 2 && thirds ? 'z2' : '')}</div>`).join('')}</div><p class="hint">Verde: clasificados.${thirds ? ' Amarillo: pasan los mejores terceros.' : ''}</p>`;
  }
  return '<p class="hint">Esta competición es una eliminatoria directa: mira el cuadro.</p>';
}
function viewBracket(s) {
  if (!s.ko.length) return `<p class="hint">El cuadro de eliminatorias se forma al acabar la ${s.kind === 'groups' ? 'fase de grupos' : 'fase liga'}.</p>`;
  return s.ko.map(r => `<h4>${esc(r.name)}</h4><div class="ties">${r.ties.map(t => {
    const sc = t.w ? scoreTxt(t) : 'vs', m = t.a === s.my || t.b === s.my;
    return `<div class="tie${m ? ' me' : ''}"><span class="${t.w === t.a ? 'w' : ''}">${crest(t.a)}${tname(t.a)}</span><b>${sc}</b><span class="${t.w === t.b ? 'w' : ''}">${crest(t.b)}${tname(t.b)}</span></div>`;
  }).join('')}</div>`).join('');
}
function viewResults(s) {
  const mine = s.mine.slice().reverse().map(m => `<div class="tie me"><span>${esc(m.lbl)}</span><b class="${m.gf > m.gc || m.pf > m.pc ? 'okw' : m.gf === m.gc && m.pf === undefined ? '' : 'kol'}">${m.gf > m.gc || m.pf > m.pc ? 'V' : m.gf === m.gc && m.pf === undefined ? 'E' : 'D'} ${scoreTxt({ ga: m.gf, gb: m.gc, pa: m.pf, pb: m.pc })}</b><span>${crest(m.opp)}${tname(m.opp)}</span></div>`).join('') || '<p class="hint">Todavía no has jugado.</p>';
  const lr = s.res.filter(r => s.res.length && r.ko === s.res[s.res.length - 1].ko && r.rd === s.res[s.res.length - 1].rd);
  const last = lr.map(r => `<div class="tie${r.a === s.my || r.b === s.my ? ' me' : ''}"><span class="${r.ga > r.gb ? 'w' : ''}">${crest(r.a)}${tname(r.a)}</span><b>${scoreTxt(r)}</b><span class="${r.gb > r.ga ? 'w' : ''}">${crest(r.b)}${tname(r.b)}</span></div>`).join('');
  return `<h4>Tus partidos</h4><div class="ties">${mine}</div>${last ? `<h4>Última ronda (penaltis)</h4><div class="ties">${last}</div>` : ''}`;
}
function viewKeepers(s, me) {
  const rows = Object.entries(s.ks).map(([id, k]) => ({ id, ...k, name: id === s.my ? me : (D.keeper(TM(id)) || 'Portero') })).filter(r => r.pj)
    .sort((a, b) => b.sv - a.sv || (b.sv / Math.max(1, b.fc)) - (a.sv / Math.max(1, a.fc)) || a.fc - b.fc);
  if (!rows.length) return '<p class="hint">El ranking empieza con la primera jornada.</p>';
  const pos = rows.findIndex(r => r.id === s.my), top = rows.slice(0, 10);
  if (pos >= 10) top.push(rows[pos]);
  return `<table class="tt"><thead><tr><th>#</th><th class="l">Portero</th><th>PJ</th><th>Paradas</th><th>Penaltis</th><th>%</th></tr></thead><tbody>${top.map(r => {
    const i = rows.indexOf(r);
    return `<tr class="${r.id === s.my ? 'me' : ''}"><td>${i + 1}</td><td class="l">${crest(r.id)}<span>${esc(r.name)}${r.id === s.my ? ' (tú)' : ''}</span></td><td>${r.pj}</td><td><b>${r.sv}</b></td><td>${r.fc}</td><td>${r.fc ? Math.round(r.sv / r.fc * 100) : 0}%</td></tr>`;
  }).join('')}</tbody></table><p class="hint">Ranking de porteros del torneo: penaltis parados en las tandas.</p>`;
}
function viewScorers(s) {
  const rows = Object.values(s.sc).sort((a, b) => b.g - a.g || TM(a.team).name.localeCompare(TM(b.team).name)).slice(0, 15);
  if (!rows.length) return '<p class="hint">Aún no hay goles.</p>';
  return `<table class="tt"><thead><tr><th>#</th><th class="l">Jugador</th><th>Goles</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.team === s.my ? 'me' : ''}"><td>${i + 1}</td><td class="l">${crest(r.team)}<span>${esc(r.name)} <small style="color:#9fb0c2;font-weight:600">· ${tname(r.team)}</small></span></td><td><b>${r.g}</b></td></tr>`).join('')}</tbody></table><p class="hint">Máximos goleadores del torneo.</p>`;
}
function viewCareer(c, me) {
  return `<div class="stats"><div><b>${c.pj}</b><span>Partidos</span></div><div><b>${c.w}</b><span>Victorias</span></div><div><b>${c.sv}</b><span>Paradas</span></div><div><b>${c.gl || 0}</b><span>Goles marcados</span></div><div><b>${c.fc ? Math.round(c.sv / c.fc * 100) : 0}%</b><span>Penaltis parados</span></div><div><b>${c.titles.length}</b><span>Títulos</span></div><div><b>${c.tours}</b><span>Torneos jugados</span></div></div>
  <h4>Palmarés de ${esc(me)}</h4>${c.titles.length ? `<ul class="palm">${c.titles.slice().reverse().map(t => `<li>🏆 <b>${esc(t.t)}</b> con ${esc(t.team)} <span class="hint">${esc(t.d)}</span></li>`).join('')}</ul>` : '<p class="hint">Aún sin títulos. ¡A por el primero!</p>'}`;
}

window.PARADA_SEASON = { create, load, save, next, label, recordUser, simulateRest, table, career, saveCareer, describe, fmtOf, views: { viewScorers, viewTable, viewBracket, viewResults, viewKeepers, viewCareer }, TM };
})();
