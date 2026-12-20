// Torneos online con amigos.
// El dispositivo del organizador guarda el torneo "de verdad": recibe las inscripciones, los equipos elegidos y los
// resultados, recalcula la clasificación y manda una copia a cada participante. Los demás guardan esa copia y la
// piden de nuevo al abrir el torneo. Todo va por la misma mensajería entre dispositivos que los retos (cuenta.js).
(() => {
'use strict';
const C = window.PARADA_CORE, U = window.CUENTA, $ = id => document.getElementById(id);
if (!U) return;
const { esc, TEAM } = U, D = C.D, K = 'parada-torneos';
const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
let TS = load();
const save = () => { try { localStorage.setItem(K, JSON.stringify(TS)); } catch (e) { } };
const me = () => U.acc && U.acc.id;
const rid = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const STR = t => (D.STRENGTH && D.STRENGTH[t.id]) || { 1: 79, 2: 73, 3: 67 }[t.div] || 70;
const crest = (id, s = 40) => id ? `<img src="${C.ART.crestURL(TEAM(id), s * 2)}" alt="" width="${s}" height="${s}">` : `<i class="nocrest" style="width:${s}px;height:${s}px"></i>`;

// equipos que se pueden elegir: los de la competición real (en las españolas, Primera y Segunda)
function teamsOf(tourId) {
  const t = D.tournaments.find(x => x.id === tourId) || D.tournaments[0];
  const l = D.tourTeams(t).filter(x => t.pool || x.div <= 2);
  return l.sort((a, b) => STR(b) - STR(a) || a.name.localeCompare(b.name, 'es'));
}
const tourName = id => (D.tournaments.find(x => x.id === id) || {}).name || id;

// ---------------------------------------------------------------- reglas del torneo (solo en el organizador)
function rr(ids, twice) { // liga todos contra todos (método del círculo)
  const L = ids.slice(); if (L.length % 2) L.push(null);
  const n = L.length, out = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) { const a = L[i], b = L[n - 1 - i]; if (a && b) out.push({ r: r + 1, h: r % 2 ? b : a, a: r % 2 ? a : b }); }
    L.splice(1, 0, L.pop());
  }
  if (twice) { const k = n - 1; out.slice().forEach(f => out.push({ r: f.r + k, h: f.a, a: f.h })); }
  return out.map((f, i) => Object.assign(f, { id: 'P' + (i + 1), gh: null, ga: null, done: false }));
}
function table(T) {
  const R = {}; for (const p of T.players) R[p.id] = { id: p.id, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, pts: 0 };
  for (const f of T.fx) {
    if (!f.done || f.fin || !R[f.h] || !R[f.a]) continue;
    const h = R[f.h], a = R[f.a]; h.pj++; a.pj++; h.gf += f.gh; h.gc += f.ga; a.gf += f.ga; a.gc += f.gh;
    if (f.gh > f.ga) { h.g++; a.p++; h.pts += T.pts; } else if (f.gh < f.ga) { a.g++; h.p++; a.pts += T.pts; } else { h.e++; a.e++; h.pts++; a.pts++; }
  }
  const pl = id => T.players.find(p => p.id === id) || {};
  return Object.values(R).map(r => Object.assign(r, { dg: r.gf - r.gc })).sort((x, y) => y.pts - x.pts || y.dg - x.dg || y.gf - x.gf || (pl(y.id).media || 0) - (pl(x.id).media || 0));
}
function advance(T) { // final y campeón
  if (T.status !== 'jug') return;
  const liga = T.fx.filter(f => !f.fin);
  if (liga.some(f => !f.done)) return;
  const tb = table(T);
  if (T.final && tb.length >= 2) {
    let F = T.fx.find(f => f.fin);
    if (!F) { T.fx.push({ id: 'F', r: 'Final', fin: true, h: tb[0].id, a: tb[1].id, gh: null, ga: null, done: false }); return; }
    if (!F.done) return;
    finish(T, F.gh > F.ga ? F.h : F.gh < F.ga ? F.a : tb[0].id);
  } else finish(T, tb[0] && tb[0].id);
}
function finish(T, champ) { T.status = 'fin'; T.champ = champ || null; T.ended = Date.now(); }
function playerFromProfile(p, old) {
  return Object.assign(old || { team: null }, { id: p.id, user: String(p.user || 'Jugador').slice(0, 16), club: p.club, num: p.num, photo: typeof p.photo === 'string' && p.photo.length < 60000 ? p.photo : null, xp: +p.xp || 0, media: U.mediaOf(p), ach: Array.isArray(p.ach) ? p.ach.length : Object.keys(p.ach || {}).length });
}
function bump(T, note) { T.v = (T.v || 0) + 1; T.upd = Date.now(); TS[T.id] = T; save(); broadcast(T, note); render(); }
function broadcast(T, note) {
  for (const p of T.players) if (p.id !== me()) U.queue(p.id, { t: 'tstate', T, note: note || '' }, null, 'ts-' + T.id, 60 * 24);
}
// mensajes que llegan al organizador
function orgGet(tid) { const T = TS[tid]; return T && T.org === me() ? T : null; }
U.on('tjoin', (d, _r, from) => {
  const T = orgGet(d.tid); if (!T || !d.p || d.p.id !== from) return;
  if (T.players.some(p => p.id === d.p.id)) return bump(T);
  if (T.status !== 'insc') return U.queue(d.p.id, { t: 'tmsg', tid: T.id, text: `El torneo «${T.name}» ya ha empezado y no admite más jugadores.` });
  if (T.players.length >= T.max) return U.queue(d.p.id, { t: 'tmsg', tid: T.id, text: `El torneo «${T.name}» está completo.` });
  U.addFriend(d.p); T.players.push(playerFromProfile(d.p)); T.inv = (T.inv || []).filter(x => x !== d.p.id);
  U.notify({ type: 'tinfo', tid: T.id, text: `${d.p.user} se ha apuntado a «${T.name}». Ahora tiene que elegir equipo.` });
  bump(T, `${d.p.user} se ha apuntado al torneo.`);
});
U.on('tno', (d, _r, from) => { const T = orgGet(d.tid); if (!T || !d.p || d.p.id !== from) return; T.inv = (T.inv || []).filter(x => x !== d.p.id); save(); U.notify({ type: 'tinfo', tid: T.id, text: `${d.p.user} ha rechazado la invitación a «${T.name}».` }); render(); });
U.on('tleave', (d, _r, from) => { const T = orgGet(d.tid); if (!T || !d.p || d.p.id !== from || T.status !== 'insc') return; T.players = T.players.filter(p => p.id !== d.p.id); U.notify({ type: 'tinfo', tid: T.id, text: `${d.p.user} ha salido de «${T.name}».` }); bump(T); });
U.on('tteam', (d, _r, from) => { const T = orgGet(d.tid); if (!T || !d.p || d.p.id !== from) return; const r = setTeam(T, d.p.id, d.team); if (r !== true) U.queue(d.p.id, { t: 'tmsg', tid: T.id, text: r }); });
U.on('tres', (d, _r, from) => { const T = orgGet(d.tid); if (!T || d.by !== from) return; if (d.p) { const p = T.players.find(x => x.id === d.p.id); if (p) playerFromProfile(d.p, p); } applyResult(T, d.fid, d.by, d.gf, d.ga); });
U.on('tget', (d, reply) => { const T = orgGet(d.tid); if (T) reply({ t: 'tstate', T }); });
function setTeam(T, pid, team) {
  if (T.status !== 'insc') return 'Los equipos ya no se pueden cambiar: el torneo ha empezado.';
  const p = T.players.find(x => x.id === pid); if (!p) return 'No estás en este torneo.';
  if (!teamsOf(T.tour).some(t => t.id === team)) return 'Ese equipo no juega esta competición.';
  const o = T.players.find(x => x.team === team && x.id !== pid); if (o) return `${TEAM(team).name} ya lo ha elegido ${o.user}. Elige otro.`;
  p.team = team; bump(T, `${p.user} juega con ${TEAM(team).name}.`); return true;
}
function applyResult(T, fid, by, gf, ga) {
  const f = T.fx.find(x => x.id === fid); if (!f || f.done || T.status !== 'jug' || ![f.h, f.a].includes(by)) return;
  gf = Math.max(0, Math.min(30, gf | 0)); ga = Math.max(0, Math.min(30, ga | 0));
  if (by === f.h) { f.gh = gf; f.ga = ga; } else { f.gh = ga; f.ga = gf; }
  f.done = true; f.at = Date.now();
  const H = T.players.find(p => p.id === f.h), A = T.players.find(p => p.id === f.a);
  const note = `${H.user} (${TEAM(H.team).short}) ${f.gh}–${f.ga} ${A.user} (${TEAM(A.team).short})`;
  advance(T);
  if (T.status === 'fin') { const c = T.players.find(p => p.id === T.champ); U.notify({ type: 'tinfo', tid: T.id, text: `🏆 «${T.name}» ha terminado. Campeón: ${c ? c.user + ' con ' + TEAM(c.team).name : '—'}.` }); checkTrophy(T); }
  else U.notify({ type: 'tinfo', tid: T.id, text: `Resultado en «${T.name}»: ${note}.` });
  bump(T, 'Resultado: ' + note);
}
function checkTrophy(T) { if (T.status === 'fin' && T.champ === me()) { const p = T.players.find(x => x.id === me()); U.trophy({ tid: T.id, n: T.name, team: p && p.team }); } }

// mensajes que llegan a los participantes
U.on('tinv', (d, _r, from) => {
  const T = d.T; if (!T || !T.id || !d.p || T.org !== from || d.p.id !== from) return; U.addFriend(d.p);
  if (TS[T.id] && TS[T.id].players.some(p => p.id === me())) return;
  T.invited = true; TS[T.id] = T; save();
  if (!U.notifs.some(n => n.type === 'tinv' && n.tid === T.id)) { U.notify({ type: 'tinv', tid: T.id, from: { id: d.p.id }, state: 'pending' }); C.toast(`🏆 ${d.p.user} te invita al torneo «${T.name}».`); }
  render();
});
U.on('tstate', (d, _r, from) => {
  const T = d.T; if (!T || !T.id || T.org !== from || !Array.isArray(T.players) || !Array.isArray(T.fx)) return; const old = TS[T.id];
  if (old && old.org === me()) return; // el organizador manda
  if (old && (old.v || 0) >= (T.v || 0)) return;
  const was = old && old.status, inIt = T.players.some(p => p.id === me());
  if (old && !inIt && old.players && old.players.some(p => p.id === me())) { delete TS[T.id]; save(); U.notify({ type: 'tinfo', tid: T.id, text: `Ya no estás en el torneo «${T.name}».` }); render(); return; }
  T.invited = old ? old.invited && !inIt : false; TS[T.id] = T; save();
  for (const p of T.players) if (p.id !== me()) U.addFriend(Object.assign({ stats: undefined }, p));
  if (was !== 'jug' && T.status === 'jug') { U.notify({ type: 'tinfo', tid: T.id, text: `¡Empieza «${T.name}»! Mira tus partidos y reta a tus rivales.` }); C.toast(`⚽ ¡Empieza el torneo «${T.name}»!`); }
  else if (was !== 'fin' && T.status === 'fin') { const c = T.players.find(p => p.id === T.champ); U.notify({ type: 'tinfo', tid: T.id, text: `🏆 «${T.name}» ha terminado. Campeón: ${c ? c.user + ' con ' + TEAM(c.team).name : '—'}.` }); }
  else if (d.note && was) U.notify({ type: 'tinfo', tid: T.id, text: `«${T.name}»: ${d.note}` });
  checkTrophy(T); render();
});
U.on('tmsg', (d, _r, from) => { const T = TS[d.tid]; if (!T || T.org !== from) return; U.notify({ type: 'tinfo', tid: d.tid, text: String(d.text || '').slice(0, 200) }); C.toast(String(d.text || '').slice(0, 120)); if (T && cur === T.id) msg(d.text); });

// notificaciones nuevas
U.ntype('tinv', {
  html(n, f, when, fromHTML) {
    const T = TS[n.tid]; const live = n.state === 'pending' && T && T.status === 'insc';
    return `<div class="nt ${n.read ? '' : 'new'}" data-id="${n.id}"><div class="ntw">${fromHTML(f)}<span>te invita al torneo <b>${esc(T ? T.name : 'Torneo')}</b>${T ? ` (${esc(tourName(T.tour))}, ${T.players.length} jugadores)` : ''}. ${when}</span></div>
      ${live ? '<div class="ntb"><button class="go" data-a="tyes">Apuntarme</button><button data-a="tno">Rechazar</button></div>' : `<em>${n.state === 'accepted' ? 'Te has apuntado' : n.state === 'rejected' ? 'Rechazada' : 'Ya no está abierta'}</em>`}</div>`;
  },
  act(n, a) {
    const T = TS[n.tid]; if (!T) return;
    if (a === 'tyes') { n.state = 'accepted'; T.invited = false; save(); U.queue(T.org, { t: 'tjoin', tid: T.id, p: U.pub() }, null, 'tj-' + T.id, 60); $('notif').hidden = true; open(T.id, 'equipos'); msg('Te has apuntado. Elige tu equipo: no puede repetirse con el de otro jugador.'); }
    if (a === 'tno') { n.state = 'rejected'; U.queue(T.org, { t: 'tno', tid: T.id, p: U.pub() }); delete TS[T.id]; save(); render(); }
  }
});
U.ntype('tinfo', { html(n, f, when) { return `<div class="nt ${n.read ? '' : 'new'}" data-id="${n.id}"><div class="ntw"><i class="ntach">🏆</i><span>${esc(n.text)} ${when}</span></div>${TS[n.tid] ? '<div class="ntb"><button data-a="topen">Ver torneo</button></div>' : ''}</div>`; },
  act(n, a) { if (a === 'topen' && TS[n.tid]) { $('notif').hidden = true; open(n.tid); } } });

// ---------------------------------------------------------------- partidos del torneo: reto y resultado
function play(T, f) {
  const opp = f.h === me() ? f.a : f.h, o = T.players.find(p => p.id === opp);
  const fr = U.friendsObj[opp] || U.addFriend(Object.assign({}, o)) && U.friendsObj[opp]; if (!fr) return msg('No se encuentra a tu rival.');
  U.challenge(fr, { tid: T.id, fid: f.id, name: T.name });
  msg(`Reto enviado a ${o.user}. Cuando lo acepte te llegará el código en Notificaciones y jugaréis con vuestros equipos del torneo.`);
}
let restore = null;
function prepare(tm, oppId) { // quien acepta el reto crea la sala con los dos equipos del torneo
  const T = TS[tm.tid]; window.PARTIDO.net.ctx = tm; if (!T) return;
  const mine = T.players.find(p => p.id === me()), opp = T.players.find(p => p.id === oppId); if (!mine || !opp || !mine.team || !opp.team) return;
  const st = $('selTour'), my = $('selMy'), rv = $('selRival'), du = $('selDur');
  if (!restore) restore = { tour: st.value, my: my.value, rv: rv.value, dur: du.value };
  const set = (el, v) => { if ([...el.options].some(o => o.value === v)) { el.value = v; el.dispatchEvent(new Event('change')); } };
  set(st, T.tour); set(my, mine.team); set(rv, opp.team); if ([...du.options].some(o => o.value === String(T.dur))) du.value = String(T.dur);
  const tile = document.querySelector('[data-m="partido"]'); if (tile) tile.click();
}
setInterval(() => { // al volver al menú se dejan los equipos del menú como estaban
  if (!restore || (window.PARTIDO && (PARTIDO.active || PARTIDO.net.busy))) return;
  const r = restore; restore = null; const st = $('selTour'), my = $('selMy'), rv = $('selRival');
  const set = (el, v) => { if ([...el.options].some(o => o.value === v)) { el.value = v; el.dispatchEvent(new Event('change')); } };
  set(st, r.tour); set(my, r.my); set(rv, r.rv); $('selDur').value = r.dur;
}, 2000);
function result(tm, gf, ga) {
  const T = TS[tm.tid]; if (!T) return;
  if (T.org === me()) return applyResult(T, tm.fid, me(), gf, ga);
  U.queue(T.org, { t: 'tres', tid: T.id, fid: tm.fid, by: me(), gf, ga, p: U.pub() }, null, 'tr-' + T.id + tm.fid, 60 * 24);
  C.toast(`Resultado enviado al organizador de «${T.name}».`);
}

// ---------------------------------------------------------------- pantallas
let cur = null, tab = 'tabla';
const msg = t => { const el = $('tvMsg'); if (el) el.textContent = t || ''; };
function renderList() {
  const L = $('tnList'); if (!L) return;
  const arr = Object.values(TS).sort((a, b) => (b.upd || b.created || 0) - (a.upd || a.created || 0));
  if (!arr.length) { L.innerHTML = '<p class="hint">No estás en ningún torneo. Pulsa «Organizar torneo» o espera a que un amigo te invite.</p>'; return; }
  L.innerHTML = arr.map(T => {
    const p = T.players.find(x => x.id === me()), st = T.invited ? 'Invitación pendiente' : T.status === 'insc' ? 'Inscripción abierta' : T.status === 'jug' ? 'En juego' : 'Terminado';
    const c = T.status === 'fin' && T.players.find(x => x.id === T.champ);
    return `<button type="button" class="tn" data-t="${T.id}"><img src="${C.ART.trophyURL ? C.ART.trophyURL(T.tour, 80) : C.ART.crestURL(TEAM(p && p.team || T.players[0].team || 'rma'), 80)}" alt="" width="44" height="44">
      <span><b>${esc(T.name)}</b><small>${esc(tourName(T.tour))} · ${T.players.length} jugadores · ${T.org === me() ? 'Organizas tú' : 'Organiza ' + esc((T.players.find(x => x.id === T.org) || {}).user || '')}</small>
      <small class="st st-${T.status}">${st}${c ? ' · Campeón: ' + esc(c.user) : ''}${p && p.team ? ' · Tu equipo: ' + esc(TEAM(p.team).name) : ''}</small></span><em>Abrir ›</em></button>`;
  }).join('');
}
function open(id, t) {
  const T = TS[id]; if (!T) return; cur = id; tab = t || (T.status === 'insc' ? 'equipos' : 'tabla'); msg('');
  $('tview').hidden = false; render();
  if (T.org !== me()) U.send(T.org, { t: 'tget', tid: id }, true).then(d => { if (d && d.t === 'tstate' && d.T) { const o = TS[id]; if (d.T.org === (o && o.org) && (!o || (o.v || 0) <= (d.T.v || 0))) { d.T.invited = o && o.invited; TS[id] = d.T; save(); render(); } } }).catch(() => {});
}
function pRow(p, extra = '') { return `<span class="tpl"><img src="${U.avOf(p)}" alt="" width="28" height="28"><b>${esc(p.user)}</b>${extra}</span>`; }
function render() {
  renderList();
  const T = cur && TS[cur]; if (!T || $('tview').hidden) return;
  const org = T.org === me(), mine = T.players.find(p => p.id === me()), P = id => T.players.find(p => p.id === id) || { user: '—' };
  $('tvName').textContent = T.name;
  $('tvSub').textContent = `${tourName(T.tour)} · ${T.fmt === 'liga2' ? 'Liga ida y vuelta' : 'Liga'}${T.final ? ' + final' : ''} · partidos de ${T.dur} min · ${T.players.length}/${T.max} jugadores · ${T.status === 'insc' ? 'Inscripción abierta' : T.status === 'jug' ? 'En juego' : 'Terminado'}`;
  $('tvTro').src = mine && mine.team ? C.ART.crestURL(TEAM(mine.team), 108) : U.avOf(P(T.org));
  document.querySelectorAll('#tview .tvtabs button').forEach(b => { b.setAttribute('aria-selected', b.dataset.tv === tab); });
  const B = $('tvBody');
  if (T.invited && !mine) { B.innerHTML = `<div class="tvinv"><p>${esc(P(T.org).user)} te ha invitado a este torneo.</p><button class="go" data-x="tyes">Apuntarme</button></div>`; return; }
  if (tab === 'tabla') {
    const tb = table(T), c = T.status === 'fin' && P(T.champ);
    B.innerHTML = (c ? `<div class="champ">${crest(c.team, 64)}<div><small>Campeón</small><b>${esc(c.user)}</b><span>${esc(TEAM(c.team).name)}</span></div><i>🏆</i></div>` : '') +
      `<div class="tscroll"><table class="rk tb"><thead><tr><th>#</th><th>Equipo</th><th>Jugador</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead><tbody>${tb.map((r, i) => { const p = P(r.id); return `<tr class="${r.id === me() ? 'me' : ''}"><td>${i + 1}</td><td class="pl">${crest(p.team, 26)}${esc(p.team ? TEAM(p.team).name : 'Sin equipo')}</td><td>${pRow(p)}</td><td>${r.pj}</td><td>${r.g}</td><td>${r.e}</td><td>${r.p}</td><td>${r.gf}</td><td>${r.gc}</td><td>${r.dg > 0 ? '+' : ''}${r.dg}</td><td><b>${r.pts}</b></td></tr>`; }).join('')}</tbody></table></div>
      <p class="hint">Ordenada por puntos (victoria ${T.pts}, empate 1), después diferencia de goles, goles a favor y media del jugador.</p>`;
  } else if (tab === 'partidos') {
    if (T.status === 'insc') { B.innerHTML = '<p class="hint">Los partidos se sortean cuando el organizador empiece el torneo. Todos tienen que tener equipo.</p>'; return; }
    const rounds = {}; T.fx.forEach(f => (rounds[f.r] = rounds[f.r] || []).push(f));
    B.innerHTML = Object.entries(rounds).map(([r, l]) => `<h4>${r === 'Final' ? 'Final' : 'Jornada ' + r}</h4>` + l.map(f => {
      const h = P(f.h), a = P(f.a), my = f.h === me() || f.a === me();
      return `<div class="fx ${my ? 'my' : ''} ${f.fin ? 'fin' : ''}"><span class="fh">${esc(h.user)} ${crest(h.team, 28)}</span><b class="fs">${f.done ? `${f.gh} – ${f.ga}` : 'vs'}</b><span class="fa">${crest(a.team, 28)} ${esc(a.user)}</span>
        <span class="fb">${!f.done && my && T.status === 'jug' ? `<button class="go" data-x="play" data-f="${f.id}">Jugar</button>` : ''}${org && T.status === 'jug' ? `<button class="mini" data-x="fix" data-f="${f.id}">${f.done ? 'Corregir' : 'Poner resultado'}</button>` : ''}</span></div>`;
    }).join('')).join('');
  } else if (tab === 'rank') {
    const tb = table(T), stat = id => tb.find(r => r.id === id) || { g: 0, gf: 0, gc: 0, pj: 0 };
    const list = (title, arr, val, fmt) => `<section class="rkbox"><h4>${title}</h4><ol>${arr.slice().sort((a, b) => val(b) - val(a)).map(p => `<li class="${p.id === me() ? 'me' : ''}">${crest(p.team, 22)}${pRow(p)}<b>${fmt ? fmt(p) : val(p)}</b></li>`).join('')}</ol></section>`;
    const pl = T.players;
    B.innerHTML = `<div class="rkgrid">${list('Más victorias', pl, p => stat(p.id).g)}${list('Más goles', pl, p => stat(p.id).gf)}${list('Mejor media del jugador', pl, p => p.media || 0)}${list('Mejor equipo', pl.filter(p => p.team), p => STR(TEAM(p.team)), p => STR(TEAM(p.team)) + ' · ' + esc(TEAM(p.team).short))}${list('Menos goles encajados', pl.filter(p => stat(p.id).pj), p => -stat(p.id).gc, p => stat(p.id).gc)}${list('Más logros', pl, p => p.ach || 0)}</div>`;
  } else if (tab === 'equipos') {
    const L = teamsOf(T.tour), by = {}; T.players.forEach(p => { if (p.team) by[p.team] = p; });
    B.innerHTML = `<p class="hint">${T.status === 'insc' ? (mine ? 'Toca un equipo para elegirlo. No se puede repetir: si otro jugador ya lo tiene, sale con su nombre.' : '') : 'El torneo ya ha empezado: los equipos están fijados.'} ${L.length} equipos de ${esc(tourName(T.tour))}.</p>
      <div class="tmgrid">${L.map(t => { const o = by[t.id], my = o && o.id === me(); return `<button type="button" class="tm ${my ? 'my' : ''} ${o && !my ? 'taken' : ''}" data-team="${t.id}" ${T.status !== 'insc' || (o && !my) || !mine ? 'disabled' : ''}>${crest(t.id, 36)}<span><b>${esc(t.name)}</b><small>Media ${STR(t)}${o ? ' · ' + esc(o.user) : ''}</small></span></button>`; }).join('')}</div>`;
  } else if (tab === 'ajustes') {
    if (!org) {
      B.innerHTML = `<p>Organiza <b>${esc(P(T.org).user)}</b>. Solo el organizador puede cambiar las reglas.</p><div class="tvplayers">${T.players.map(p => `<div>${pRow(p, p.id === T.org ? ' <small>(organizador)</small>' : '')}${crest(p.team, 24)}</div>`).join('')}</div>
        ${T.status === 'insc' && mine ? '<button class="mini ppquit" data-x="leave">Salir del torneo</button>' : ''}${T.status !== 'jug' ? '<button class="mini" data-x="forget">Quitar de mi lista</button>' : ''}`;
      return;
    }
    const ins = T.status === 'insc', fr = Object.values(U.friendsObj).filter(f => !T.players.some(p => p.id === f.id));
    const tours = D.tournaments.map(t => `<option value="${t.id}" ${t.id === T.tour ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    B.innerHTML = `<div class="tvset">
      <label>Nombre<input id="tsName" maxlength="40" value="${esc(T.name)}"></label>
      <label>Competición${ins ? '' : ' (fijada)'}<select id="tsTour" ${ins ? '' : 'disabled'}>${tours}</select></label>
      <label>Formato<select id="tsFmt" ${ins ? '' : 'disabled'}><option value="liga1" ${T.fmt === 'liga1' ? 'selected' : ''}>Liga (solo ida)</option><option value="liga2" ${T.fmt === 'liga2' ? 'selected' : ''}>Liga (ida y vuelta)</option></select></label>
      <label>Duración del partido<select id="tsDur">${[3, 4, 6, 10].map(m => `<option value="${m}" ${+T.dur === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select></label>
      <label>Puntos por victoria<select id="tsPts" ${ins ? '' : 'disabled'}><option value="3" ${T.pts === 3 ? 'selected' : ''}>3 puntos</option><option value="2" ${T.pts === 2 ? 'selected' : ''}>2 puntos</option></select></label>
      <label>Máximo de jugadores<select id="tsMax" ${ins ? '' : 'disabled'}>${[4, 8, 12, 16].map(m => `<option ${T.max === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="tsFinal" ${T.final ? 'checked' : ''} ${T.status === 'fin' ? 'disabled' : ''}> Final entre los dos primeros</label>
      <button class="go" data-x="saveset">Guardar cambios</button></div>
      <h4>Jugadores</h4><div class="tvplayers">${T.players.map(p => `<div>${pRow(p, p.id === T.org ? ' <small>(tú, organizador)</small>' : '')}${crest(p.team, 24)}<small>${p.team ? esc(TEAM(p.team).name) : 'Sin equipo'}</small>${ins && p.id !== T.org ? `<button class="mini" data-x="noteam" data-p="${p.id}">Quitar equipo</button><button class="mini ppquit" data-x="kick" data-p="${p.id}">Expulsar</button>` : ''}</div>`).join('')}</div>
      ${ins ? `<h4>Invitar amigos</h4>${fr.length ? `<div class="tnfr">${fr.map(f => `<label class="chk"><input type="checkbox" value="${f.id}" ${(T.inv || []).includes(f.id) ? 'checked disabled' : ''}> <img src="${U.avOf(f)}" alt="" width="24" height="24"> ${esc(f.user)}${(T.inv || []).includes(f.id) ? ' <small>(invitado)</small>' : ''}</label>`).join('')}</div><button class="mini" data-x="invite">Enviar invitaciones</button>` : '<p class="hint">No te quedan amigos por invitar. Juega online con más gente o añádelos con su código.</p>'}` : ''}
      <div class="tvact">${ins ? '<button class="go" data-x="start">Empezar torneo</button>' : ''}${T.status === 'jug' ? '<button class="mini" data-x="end">Terminar ya (gana el primero)</button>' : ''}<button class="mini ppquit" data-x="del">Eliminar torneo</button></div>`;
  }
}
function invite(T, ids) {
  T.inv = Array.from(new Set([...(T.inv || []), ...ids]));
  for (const id of ids) U.queue(id, { t: 'tinv', T, p: U.pub() }, null, 'ti-' + T.id, 60 * 24);
  bump(T);
}
function onBody(e) {
  const b = e.target.closest('[data-x],[data-team]'); if (!b) return; const T = TS[cur]; if (!T) return; const org = T.org === me();
  if (b.dataset.team) {
    if (org) { const r = setTeam(T, me(), b.dataset.team); if (r !== true) msg(r); else msg(`Juegas con ${TEAM(b.dataset.team).name}.`); return; }
    const p = T.players.find(x => x.id === me()), o = T.players.find(x => x.team === b.dataset.team && x.id !== me());
    if (o) return msg(`${TEAM(b.dataset.team).name} ya es de ${o.user}.`);
    if (p) { p.team = b.dataset.team; save(); render(); }
    U.queue(T.org, { t: 'tteam', tid: T.id, team: b.dataset.team, p: U.pub() }, null, 'tt-' + T.id, 60);
    return msg(`Has pedido ${TEAM(b.dataset.team).name}. El organizador lo confirma en cuanto le llegue (si otro lo pidió antes, te avisará).`);
  }
  const x = b.dataset.x, f = b.dataset.f && T.fx.find(y => y.id === b.dataset.f);
  if (x === 'tyes') { const n = U.notifs.find(n => n.type === 'tinv' && n.tid === T.id); if (n) n.state = 'accepted'; U.saveNotifs(); T.invited = false; save(); U.queue(T.org, { t: 'tjoin', tid: T.id, p: U.pub() }, null, 'tj-' + T.id, 60); tab = 'equipos'; msg('Te has apuntado. Elige tu equipo.'); render(); }
  if (x === 'play' && f) play(T, f);
  if (x === 'fix' && f && org) {
    const h = T.players.find(p => p.id === f.h), a = T.players.find(p => p.id === f.a);
    const v = prompt(`Resultado de ${h.user} contra ${a.user} (por ejemplo 2-1):`, f.done ? `${f.gh}-${f.ga}` : ''); if (v == null) return;
    const m = v.match(/^\s*(\d{1,2})\s*[-–:]\s*(\d{1,2})\s*$/); if (!m) return msg('Escribe el resultado así: 2-1');
    if (f.done) { f.done = false; if (!f.fin) T.fx = T.fx.filter(y => !(y.fin && !y.done)); if (T.status === 'fin') { T.status = 'jug'; T.champ = null; } }
    applyResult(T, f.id, f.h, +m[1], +m[2]); msg('Resultado guardado. La clasificación se ha actualizado y se ha enviado a todos.');
  }
  if (!org) {
    if (x === 'leave' && confirm('¿Salir del torneo?')) { U.queue(T.org, { t: 'tleave', tid: T.id, p: U.pub() }); delete TS[T.id]; save(); $('tview').hidden = true; cur = null; render(); }
    if (x === 'forget' && confirm('¿Quitar este torneo de tu lista?')) { delete TS[T.id]; save(); $('tview').hidden = true; cur = null; render(); }
    return;
  }
  if (x === 'saveset') {
    const name = $('tsName').value.trim().slice(0, 40) || T.name, ins = T.status === 'insc';
    const tour = ins ? $('tsTour').value : T.tour;
    if (tour !== T.tour) T.players.forEach(p => { p.team = null; });
    Object.assign(T, { name, tour, dur: +$('tsDur').value, final: $('tsFinal').checked });
    if (ins) Object.assign(T, { fmt: $('tsFmt').value, pts: +$('tsPts').value, max: Math.max(+$('tsMax').value, T.players.length) });
    if (T.status === 'jug') { T.fx = T.fx.filter(y => !y.fin || y.done || T.final); advance(T); if (T.status === 'fin') checkTrophy(T); }
    bump(T, 'El organizador ha cambiado las reglas del torneo.'); msg(tour !== T.tour ? 'Guardado.' : 'Cambios guardados y enviados a todos los jugadores.');
  }
  if (x === 'invite') { const ids = [...document.querySelectorAll('#tvBody .tnfr input:checked:not(:disabled)')].map(i => i.value); if (!ids.length) return msg('Marca a quién quieres invitar.'); invite(T, ids); msg(`Invitaciones enviadas (${ids.length}). Les llegarán cuando abran el juego.`); }
  if (x === 'kick') { const p = T.players.find(y => y.id === b.dataset.p); if (p && confirm(`¿Expulsar a ${p.user}?`)) { T.players = T.players.filter(y => y.id !== p.id); U.queue(p.id, { t: 'tmsg', tid: T.id, text: `El organizador te ha sacado del torneo «${T.name}».` }); bump(T); } }
  if (x === 'noteam') { const p = T.players.find(y => y.id === b.dataset.p); if (p) { p.team = null; bump(T, `${p.user} tiene que elegir otro equipo.`); } }
  if (x === 'start') {
    if (T.players.length < 2) return msg('Hacen falta al menos 2 jugadores apuntados.');
    const sin = T.players.filter(p => !p.team); if (sin.length) return msg('Falta elegir equipo: ' + sin.map(p => p.user).join(', ') + '.');
    T.fx = rr(T.players.map(p => p.id).sort(() => Math.random() - 0.5), T.fmt === 'liga2'); T.status = 'jug'; T.started = Date.now(); tab = 'partidos';
    bump(T, '¡Empieza el torneo!'); msg('¡Torneo en marcha! Cada jugador ve sus partidos y puede retar a su rival.');
  }
  if (x === 'end' && confirm('¿Terminar el torneo ahora? Ganará el primero de la clasificación.')) { const tb = table(T); finish(T, tb[0] && tb[0].id); checkTrophy(T); const c = T.players.find(p => p.id === T.champ); bump(T, `Torneo terminado. Campeón: ${c ? c.user : '—'}.`); }
  if (x === 'del' && confirm('¿Eliminar el torneo para todos?')) { T.players.filter(p => p.id !== me()).forEach(p => U.queue(p.id, { t: 'tmsg', tid: T.id, text: `El organizador ha eliminado el torneo «${T.name}».` })); delete TS[T.id]; save(); $('tview').hidden = true; cur = null; render(); }
}

// ---------------------------------------------------------------- crear torneo
function openNew() {
  if (!U.acc) return C.toast('Primero crea tu cuenta.');
  const fr = Object.values(U.friendsObj);
  $('tnTour').innerHTML = `<optgroup label="Competiciones internacionales">${D.tournaments.filter(t => t.pool).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</optgroup><optgroup label="Fútbol español">${D.tournaments.filter(t => !t.pool).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</optgroup>`;
  $('tnTour').value = $('selTour').value || 'laliga'; tnCount();
  $('tnName').value = `Torneo de ${U.acc.user}`;
  $('tnFriends').innerHTML = fr.length ? fr.map(f => `<label class="chk"><input type="checkbox" value="${f.id}"> <img src="${U.avOf(f)}" alt="" width="24" height="24"> ${esc(f.user)}</label>`).join('') : '<p class="hint">Aún no tienes amigos. Juega un partido online con alguien o añádelo con su código en la pestaña Amigos. Puedes crear el torneo e invitar más tarde.</p>';
  $('tnErr').textContent = ''; $('tnew').hidden = false; $('tnName').focus();
}
function tnCount() { const L = teamsOf($('tnTour').value); $('tnTeamsN').textContent = `${L.length} equipos para elegir (${L.slice(0, 4).map(t => t.short).join(', ')}…). Cada jugador elegirá uno distinto.`; }
function createT(ev) {
  ev.preventDefault();
  const name = $('tnName').value.trim().slice(0, 40); if (name.length < 3) return $('tnErr').textContent = 'Ponle un nombre al torneo (mínimo 3 letras).';
  const T = { id: rid(10), org: me(), name, tour: $('tnTour').value, fmt: $('tnFmt').value, final: $('tnFinal').checked, dur: +$('tnDur').value, pts: +$('tnPts').value, max: +$('tnMax').value,
    status: 'insc', players: [playerFromProfile(U.pub())], fx: [], inv: [], v: 0, created: Date.now() };
  TS[T.id] = T; save();
  const ids = [...document.querySelectorAll('#tnFriends input:checked')].map(i => i.value).slice(0, T.max - 1);
  $('tnew').hidden = true;
  if (ids.length) invite(T, ids); else bump(T);
  open(T.id, 'equipos'); msg(ids.length ? `Torneo creado. Invitaciones enviadas a ${ids.length} amigo(s). Mientras, elige tu equipo.` : 'Torneo creado. Elige tu equipo e invita a tus amigos desde Ajustes.');
}

function init() {
  $('tnNew').onclick = openNew; $('tnForm').addEventListener('submit', createT); $('tnCancel').onclick = () => { $('tnew').hidden = true; };
  $('tnTour').addEventListener('change', tnCount);
  $('tnList').addEventListener('click', e => { const b = e.target.closest('.tn'); if (b) open(b.dataset.t); });
  $('tvClose').onclick = () => { $('tview').hidden = true; cur = null; };
  $('tview').addEventListener('click', e => { if (e.target === $('tview')) { $('tview').hidden = true; cur = null; } });
  document.querySelectorAll('#tview .tvtabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tv; msg(''); render(); }; });
  $('tvBody').addEventListener('click', onBody);
  addEventListener('keydown', e => { if (e.key === 'Escape') for (const id of ['tview', 'tnew']) if (!$(id).hidden) { $(id).hidden = true; e.stopImmediatePropagation(); } }, true);
  const oTab = document.querySelector('.hubtabs [data-tab="online"]'); if (oTab) oTab.addEventListener('click', renderList);
  for (const T of Object.values(TS)) checkTrophy(T);
  renderList();
}
init();
window.TORNEO = { prepare, result, open, get all() { return TS; }, _table: table, _rr: rr, _apply: applyResult };
})();
