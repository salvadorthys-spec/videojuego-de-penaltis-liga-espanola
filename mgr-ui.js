// Modo Manager: la interfaz (crear carrera, plantilla, táctica, competiciones, mercado, tienda y ruleta,
// club, cantera y ojeadores, historia, entrenador y buzón) y la conexión con el partido 3D.
(() => {
'use strict';
const C = window.PARADA_CORE, D = C.D, ART = C.ART, DB = window.MGRDB, G = window.MGR;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = () => G.S;
const ovr = G.ovr, money = G.money;
const crest = (id, s) => { const t = G.teamObj(id) || D.teams.find(x => x.id === id); return t ? ART.crestURL(t, s || 48) : ''; };
const tname = id => (G.T(id) || {}).name || id;
const tshort = id => (G.T(id) || {}).short || id;
const posCls = p => ({ POR: 'gk', DEF: 'df', MED: 'md', DEL: 'fw' }[DB.GROUP[p]]);
const rcls = v => v >= 85 ? 'r5' : v >= 78 ? 'r4' : v >= 70 ? 'r3' : v >= 60 ? 'r2' : 'r1';
let tab = 'inicio', sub = {}, sort = { k: 'pos', d: 1 };

// ---------------------------------------------------------------- avatar del entrenador
const SKIN = ['#f3d2b3', '#e8b98f', '#d19a6a', '#a8714a', '#7a4c2e', '#4f3020'];
const HAIRC = ['#1b120b', '#3b2412', '#7a4a22', '#c9a25a', '#9aa0a6', '#e8e2d6'];
const OUTC = ['#1d2433', '#0b2a5b', '#5a1020', '#2d4a2a', '#333333', '#e9e9e9', '#7a5a2a', '#1f5bd8'];
const CLOSET = {
  outfit: [['traje', 'Traje', 0], ['chandal', 'Chándal', 0], ['polo', 'Polo del club', 0], ['abrigo', 'Abrigo largo', 300], ['gala', 'Traje de gala', 600], ['plumas', 'Plumífero', 250]],
  hair: [['corto', 'Corto', 0], ['rapado', 'Rapado', 0], ['largo', 'Largo', 0], ['moño', 'Moño', 0], ['calvo', 'Calvo', 0], ['tupe', 'Tupé', 0], ['rizado', 'Rizado', 0]],
  beard: [['no', 'Sin barba', 0], ['barba', 'Barba', 0], ['perilla', 'Perilla', 0], ['bigote', 'Bigote', 0], ['dias', 'De tres días', 0]],
  glasses: [['no', 'Sin gafas', 0], ['gafas', 'Gafas', 0], ['sol', 'Gafas de sol', 200]],
  hat: [['no', 'Nada', 0], ['gorra', 'Gorra', 150], ['boina', 'Boina', 250], ['cascos', 'Auriculares', 180]],
  tie: [['no', 'Sin corbata', 0], ['roja', 'Corbata roja', 0], ['azul', 'Corbata azul', 0], ['negra', 'Corbata negra', 0], ['dorada', 'Corbata dorada', 350], ['pajarita', 'Pajarita', 400]],
};
const defLook = () => ({ skin: 1, hair: 'corto', hairC: 0, beard: 'no', outfit: 'traje', outC: 0, tie: 'roja', glasses: 'no', hat: 'no' });
function avatar(L, size) {
  L = Object.assign(defLook(), L || {}); const sk = SKIN[L.skin] || SKIN[1], hc = HAIRC[L.hairC] || HAIRC[0], oc = OUTC[L.outC] || OUTC[0];
  let body = '', hair = '', face = '';
  const shirt = L.outfit === 'chandal' || L.outfit === 'polo' || L.outfit === 'plumas' ? oc : '#f4f4f4';
  // cuerpo
  if (L.outfit === 'traje' || L.outfit === 'gala' || L.outfit === 'abrigo') {
    const jc = L.outfit === 'gala' ? '#111' : oc;
    body = `<path d="M14 100 Q16 74 50 70 Q84 74 86 100Z" fill="${L.outfit === 'abrigo' ? jc : jc}"/><path d="M40 70 L50 92 L60 70Z" fill="${shirt}"/><path d="M40 70 L46 84 L38 80 L42 70Z M60 70 L54 84 L62 80 L58 70Z" fill="#00000040"/>`;
    if (L.tie === 'pajarita') body += `<path d="M44 74 L50 77 L56 74 L56 80 L50 77 L44 80Z" fill="#111"/>`;
    else if (L.tie !== 'no') body += `<path d="M48 73 L52 73 L54 90 L50 95 L46 90Z" fill="${{ roja: '#c8102e', azul: '#1f5bd8', negra: '#111', dorada: '#e2b33c' }[L.tie]}"/>`;
    if (L.outfit === 'abrigo') body += `<path d="M14 100 Q15 80 30 74 L36 100Z M86 100 Q85 80 70 74 L64 100Z" fill="#00000030"/>`;
  } else if (L.outfit === 'chandal') body = `<path d="M14 100 Q16 74 50 70 Q84 74 86 100Z" fill="${oc}"/><path d="M50 72 V100" stroke="#ffffffaa" stroke-width="1.6"/><path d="M22 84 L18 100 M78 84 L82 100" stroke="#ffffff" stroke-width="3"/><path d="M42 70 Q50 76 58 70" fill="none" stroke="#ffffff" stroke-width="2.4"/>`;
  else if (L.outfit === 'plumas') body = `<path d="M12 100 Q14 72 50 68 Q86 72 88 100Z" fill="${oc}"/><path d="M16 86 H84 M14 94 H86 M20 78 H80" stroke="#00000033" stroke-width="2"/><path d="M50 70 V100" stroke="#00000055" stroke-width="1.6"/><path d="M40 68 Q50 74 60 68 L60 72 Q50 78 40 72Z" fill="#00000040"/>`;
  else body = `<path d="M14 100 Q16 74 50 70 Q84 74 86 100Z" fill="${oc}"/><path d="M42 70 L50 80 L58 70" fill="none" stroke="#ffffff" stroke-width="2.4"/><circle cx="50" cy="84" r="1.4" fill="#fff"/>`;
  // pelo
  const H = {
    corto: `<path d="M30 42 Q30 20 50 19 Q70 20 70 42 Q68 30 50 29 Q32 30 30 42Z" fill="${hc}"/>`,
    rapado: `<path d="M31 40 Q31 22 50 21 Q69 22 69 40 Q66 29 50 28 Q34 29 31 40Z" fill="${hc}" opacity=".55"/>`,
    largo: `<path d="M28 60 Q24 18 50 18 Q76 18 72 60 Q70 40 66 32 Q50 34 34 32 Q30 40 28 60Z" fill="${hc}"/>`,
    moño: `<circle cx="50" cy="15" r="7" fill="${hc}"/><path d="M30 42 Q30 20 50 19 Q70 20 70 42 Q68 30 50 29 Q32 30 30 42Z" fill="${hc}"/>`,
    calvo: `<path d="M30 46 Q29 36 33 34 L33 46Z M70 46 Q71 36 67 34 L67 46Z" fill="${hc}"/>`,
    tupe: `<path d="M30 42 Q28 14 52 12 Q74 14 70 42 Q68 26 52 25 Q34 27 30 42Z" fill="${hc}"/>`,
    rizado: [32, 40, 48, 56, 64, 36, 44, 52, 60, 68].map((x, i) => `<circle cx="${x}" cy="${i < 5 ? 22 : 28}" r="7" fill="${hc}"/>`).join(''),
  };
  hair = H[L.hair] || H.corto;
  const bd = { barba: `<path d="M33 48 Q34 68 50 70 Q66 68 67 48 Q62 60 50 61 Q38 60 33 48Z" fill="${hc}"/>`, perilla: `<path d="M45 58 Q50 66 55 58 Q50 61 45 58Z" fill="${hc}"/>`, bigote: `<path d="M42 53 Q50 50 58 53 Q50 55 42 53Z" fill="${hc}"/>`, dias: `<path d="M34 50 Q36 66 50 68 Q64 66 66 50 Q60 60 50 61 Q40 60 34 50Z" fill="${hc}" opacity=".35"/>` }[L.beard] || '';
  face = `<rect x="44" y="58" width="12" height="14" fill="${sk}"/><ellipse cx="50" cy="44" rx="19" ry="23" fill="${sk}"/><ellipse cx="31" cy="46" rx="3" ry="5" fill="${sk}"/><ellipse cx="69" cy="46" rx="3" ry="5" fill="${sk}"/>
    <circle cx="43" cy="44" r="2" fill="#1b1b1b"/><circle cx="57" cy="44" r="2" fill="#1b1b1b"/><path d="M40 38 Q43 36 46 38 M54 38 Q57 36 60 38" stroke="${hc}" stroke-width="1.8" fill="none"/><path d="M50 46 L48 52 L51 52" stroke="#00000044" stroke-width="1.3" fill="none"/><path d="M45 57 Q50 60 55 57" stroke="#7a2e2e" stroke-width="1.6" fill="none"/>`;
  const gl = { gafas: `<g fill="none" stroke="#222" stroke-width="1.6"><circle cx="43" cy="44" r="5"/><circle cx="57" cy="44" r="5"/><path d="M48 44 H52"/></g>`, sol: `<g fill="#111"><rect x="37" y="40" width="11" height="7" rx="3"/><rect x="52" y="40" width="11" height="7" rx="3"/><path d="M48 43 H52" stroke="#111" stroke-width="1.6"/></g>` }[L.glasses] || '';
  const hat = { gorra: `<path d="M29 34 Q30 16 50 15 Q70 16 71 34Z" fill="${oc}"/><path d="M29 33 Q50 30 82 36 Q60 38 29 36Z" fill="#00000055"/>`, boina: `<ellipse cx="50" cy="24" rx="23" ry="9" fill="#5a3a22"/><circle cx="50" cy="15" r="2" fill="#5a3a22"/>`, cascos: `<path d="M28 46 Q28 14 50 14 Q72 14 72 46" stroke="#222" stroke-width="4" fill="none"/><rect x="24" y="40" width="8" height="14" rx="3" fill="#222"/><rect x="68" y="40" width="8" height="14" rx="3" fill="#222"/>` }[L.hat] || '';
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#16263a"/><clipPath id="avc"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#avc)">${body}${face}${bd}${L.hat === 'no' ? hair : ''}${gl}${hat}${L.hat !== 'no' && L.hat !== 'cascos' ? '' : L.hat === 'cascos' ? hair : ''}</g></svg>`;
}

// ---------------------------------------------------------------- piezas comunes
function bar(v, max, cls) { return `<span class="mbar ${cls || ''}"><i style="width:${Math.max(0, Math.min(100, v / (max || 100) * 100))}%"></i></span>`; }
function stateTag(p) { return p.inj ? `<span class="tag inj" title="${esc(p.injT)}">Lesión ${p.inj}</span>` : p.sus ? `<span class="tag sus">Sanción</span>` : p.list ? '<span class="tag lst">Transferible</span>' : ''; }
function playerRow(p, cols) {
  const o = ovr(p);
  return `<tr data-pid="${p.id}" tabindex="0"><td class="num">${p.num || ''}</td><td class="pn"><b>${esc(p.n)}</b>${stateTag(p)}</td><td><span class="pos ${posCls(p.pos)}">${p.pos}</span></td><td>${p.age}</td><td title="${esc(DB.NATN[p.nat] || p.nat)}">${DB.flag(p.nat)}</td><td><b class="ovr ${rcls(o)}">${o}</b></td><td class="hint">${G.potTxt(p)}</td>
    ${cols === 'full' ? `<td>${p.at.join('<i>/</i>')}</td><td>${bar(p.fit, 100, p.fit < 70 ? 'low' : '')}</td><td>${bar(p.mor, 100, p.mor < 40 ? 'low' : '')}</td>` : ''}<td>${money(DB.valueOf(p))}</td>${cols === 'full' ? `<td>${p.w} mil</td><td>${p.c + 1}</td>` : `<td>${p.t ? esc(tshort(p.t)) : 'Libre'}</td>`}</tr>`;
}
const HEAD_FULL = '<tr><th data-s="num">#</th><th data-s="n">Jugador</th><th data-s="pos">Pos.</th><th data-s="age">Edad</th><th>Nac.</th><th data-s="ovr">Media</th><th data-s="pot">Pot.</th><th>POR/DEF/MED/DEL</th><th data-s="fit">Forma</th><th data-s="mor">Moral</th><th data-s="val">Valor</th><th data-s="w">Sueldo/sem</th><th data-s="c">Contrato</th></tr>';
const HEAD_MKT = '<tr><th>#</th><th>Jugador</th><th>Pos.</th><th>Edad</th><th>Nac.</th><th>Media</th><th>Pot.</th><th>Valor</th><th>Club</th></tr>';
const PORD = { POR: 0, LD: 1, DFC: 2, LI: 3, MCD: 4, MC: 5, MCO: 6, ED: 7, EI: 8, DC: 9 };
function sorted(list) {
  const k = sort.k, d = sort.d, f = { num: p => p.num, n: p => p.n, pos: p => PORD[p.pos] * 100 - ovr(p), age: p => p.age, ovr: p => -ovr(p), pot: p => -p.pot, fit: p => -p.fit, mor: p => -p.mor, val: p => -DB.valueOf(p), w: p => -p.w, c: p => p.c }[k] || (p => 0);
  return list.slice().sort((a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * d; });
}
function dlg(html, cls) { const d = $('mgrDlg'); d.className = 'mgrdlg ' + (cls || ''); $('mgrDlgBody').innerHTML = html; d.hidden = false; $('mgrDlgBody').scrollTop = 0; }
const closeDlg = () => { $('mgrDlg').hidden = true; };
function say(msg, bad) { const el = $('mgrMsg'); if (!el) return C.toast(msg); el.textContent = msg; el.className = 'mgrmsg ' + (bad ? 'bad' : 'ok'); el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, 4200); }

// ---------------------------------------------------------------- pantallas
const TABS = [['inicio', 'Inicio'], ['plantilla', 'Plantilla'], ['tactica', 'Táctica'], ['comp', 'Competiciones'], ['mercado', 'Mercado'], ['tienda', 'Tienda'], ['club', 'Club'], ['cantera', 'Cantera y ojeadores'], ['historia', 'Historia'], ['entrenador', 'Entrenador'], ['buzon', 'Buzón']];
function header() {
  const s = S(), t = G.T(s.club), ev = s.cal[s.ci], unread = s.inbox.filter(m => !m.read).length;
  $('mgrHead').innerHTML = `<img src="${crest(s.club, 72)}" alt="" width="60" height="60"><div class="mh1"><h2>${esc(t.name)}</h2><p>${t.div === 1 ? 'Primera División' : t.div === 2 ? 'Segunda División' : 'Primera Federación'} · Temporada ${s.year}/${String(s.year + 1).slice(2)} · ${s.pre ? 'Pretemporada' : esc(G.evName(ev))}${G.windowOpen() ? ' · <b class="open">Mercado abierto</b>' : ''}</p></div>
    <div class="mh2"><span title="Dinero del club">💶 <b>${money(s.money)}</b></span><span title="Créditos para la tienda y la ruleta">🪙 <b>${s.cr}</b></span><button type="button" class="mav" data-act="tab" data-t="entrenador" aria-label="Entrenador">${avatar(s.mgr.look, 44)}</button></div>`;
  $('mgrTabs').innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-act="tab" data-t="${k}" aria-selected="${k === tab}">${n}${k === 'buzon' && unread ? ` <b class="dot">${unread}</b>` : ''}</button>`).join('');
}
function render() {
  const s = S(); if (!s) return;
  if (s.fired) return renderFired();
  header();
  const f = { inicio: vInicio, plantilla: vPlantilla, tactica: vTactica, comp: vComp, mercado: vMercado, tienda: vTienda, club: vClub, cantera: vCantera, historia: vHistoria, entrenador: vEntrenador, buzon: vBuzon }[tab] || vInicio;
  $('mgrBody').innerHTML = f();
  if (tab === 'tactica') wirePitch();
  if (tab === 'tienda') drawWheel();
  const nx = G.myFixture();
  $('mgrPlay').hidden = !nx; $('mgrSim').textContent = nx ? 'Simular partido' : s.pre ? 'Empezar la temporada' : 'Continuar';
}
function nextCard() {
  const s = S(), ev = s.cal[s.ci], f = G.myFixture();
  if (!ev) return '<section class="box"><h3>Fin de temporada</h3></section>';
  if (!f) return `<section class="box nextm"><h3>${esc(G.evName(ev))}</h3><p>Tu equipo no juega en esta fecha. Pulsa <b>Continuar</b> para que se jueguen el resto de partidos.</p></section>`;
  const home = f.h === s.club, op = home ? f.a : f.h, comp = G.COMPN[f.comp] || '';
  return `<section class="box nextm"><h3>Próximo partido · ${esc(G.evName(ev))}</h3>
    <div class="vsrow"><div><img src="${crest(f.h, 72)}" alt="" width="64" height="64"><b>${esc(tname(f.h))}</b><small>Media ${G.teamRating(f.h)}</small></div><span class="vsx">VS</span><div><img src="${crest(f.a, 72)}" alt="" width="64" height="64"><b>${esc(tname(f.a))}</b><small>Media ${G.teamRating(f.a)}</small></div></div>
    <p class="hint">${esc(comp)} · ${f.neutral ? 'Campo neutral' : home ? 'En casa' : 'Fuera de casa'}${f.ko ? ' · Eliminatoria: si hay empate, prórroga o penaltis' : ''}. Puedes jugarlo tú en 3D o simularlo.</p></section>`;
}
function vInicio() {
  const s = S(), b = s.board, div = G.T(s.club).div, lg = s.L[div], tb = lg ? G.table(lg) : [], me = tb.findIndex(r => r.id === s.club);
  const around = tb.slice(Math.max(0, me - 3), Math.max(0, me - 3) + 7);
  const last = [];
  for (let i = s.ci - 1; i >= 0 && last.length < 5; i--) { const fx = G.eventMatches(s.cal[i]).find(f => f.r && (f.h === s.club || f.a === s.club)); if (fx) last.push(fx); }
  return `<div class="mgrid2">${nextCard()}
    <section class="box"><h3>Directiva</h3><p class="conf">Confianza ${bar(b.conf, 100, b.conf < 30 ? 'low' : b.conf > 70 ? 'hi' : '')} <b>${Math.round(b.conf)}%</b></p>
      <ul class="objs"><li>🏆 ${esc(b.league.txt)} ${b.league.pos < 99 ? `<span class="hint">(ahora ${me + 1}.º)</span>` : ''}</li><li>🥇 ${esc(b.cup.txt)}</li><li>💶 ${esc(b.money.txt)}</li></ul></section>
    <section class="box"><h3>Clasificación</h3><table class="mt">${around.map(r => `<tr class="${r.id === s.club ? 'me' : ''}"><td>${tb.indexOf(r) + 1}</td><td><img src="${crest(r.id, 32)}" alt="" width="18" height="18"> ${esc(tshort(r.id))}</td><td>${r.pj}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table></section>
    <section class="box"><h3>Últimos resultados</h3>${last.length ? last.map(f => { const mine = f.h === s.club ? 0 : 1, gf = f.r[mine], ga = f.r[1 - mine]; return `<p class="lr"><span class="res ${gf > ga || f.w === s.club && gf === ga ? 'w' : gf < ga || f.w && f.w !== s.club ? 'l' : 'd'}">${gf > ga ? 'V' : gf < ga ? 'D' : f.pens ? (f.w === s.club ? 'V' : 'D') : 'E'}</span> ${esc(tshort(f.h))} ${f.r[0]}–${f.r[1]} ${esc(tshort(f.a))}${f.pens ? ` <small>(pen. ${f.pens[0]}–${f.pens[1]})</small>` : ''}</p>`; }).join('') : '<p class="hint">Aún no has jugado.</p>'}</section>
    <section class="box"><h3>Buzón</h3>${s.inbox.slice(0, 4).map(m => `<p class="mi ${m.read ? '' : 'new'}"><b>${esc(m.title)}</b><br><small>${esc(m.body)}</small></p>`).join('')}<button type="button" class="mini" data-act="tab" data-t="buzon">Ver todo</button></section>
    <section class="box"><h3>Temporada</h3><p>${s.rec.pj} partidos · ${s.rec.w} V · ${s.rec.d} E · ${s.rec.l} D · ${s.rec.gf}–${s.rec.ga} en goles</p><p class="hint">Media del equipo ${G.teamRating(s.club)} · ${G.squad(s.club).length} jugadores · Sueldos ${G.squad(s.club).reduce((x, p) => x + p.w, 0)} mil €/semana</p></section></div>`;
}
function vPlantilla() {
  const s = S(), list = sorted(G.squad(s.club));
  return `<p class="hint">Toca un jugador para ver su ficha, renovarle, ponerle transferible o mejorarle. Atributos: POR (portería), DEF (defensa), MED (medio campo), DEL (ataque). La media depende de su mejor posición.</p>
  <div class="tscroll"><table class="ptab" data-sortable="1"><thead>${HEAD_FULL}</thead><tbody>${list.map(p => playerRow(p, 'full')).join('')}</tbody></table></div>`;
}
// ---- táctica: campo con fichas que se arrastran
function vTactica() {
  const s = S(), t = s.tac, slots = G.FORMS[t.form], spots = t.spots && t.spots.length === 11 ? t.spots : G.SPOTS[t.form];
  const tokens = t.xi.map((pid, i) => { const p = pid && G.P(pid); return `<div class="tok ${posCls(slots[i])}" data-slot="${i}" style="left:${spots[i][0]}%;top:${100 - spots[i][1]}%"><b>${p ? ovr(p) : '—'}</b><span>${p ? esc(p.n.split(' ').slice(-1)[0]) : 'Vacío'}</span><em>${slots[i]}${p && p.pos !== slots[i] ? ' ⚠' : ''}</em></div>`; }).join('');
  const subs = t.subs.map(pid => G.P(pid)).filter(Boolean), rest = G.squad(s.club).filter(p => !t.xi.includes(p.id) && !t.subs.includes(p.id));
  const sl = (k, n, lo, hi) => `<label class="sld">${n}<input type="range" min="-2" max="2" step="1" value="${t[k] || 0}" data-tac="${k}"><span><small>${lo}</small><small>${hi}</small></span></label>`;
  const opts = (sel, inc) => '<option value="">Automático</option>' + G.squad(s.club).map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.n)} (${ovr(p)})</option>`).join('');
  return `<div class="tacgrid"><div><div class="tachead"><label class="inline">Sistema <select data-tac="form">${Object.keys(G.FORMS).map(f => `<option ${f === t.form ? 'selected' : ''}>${f}</option>`).join('')}</select></label><button type="button" class="mini" data-act="autoxi">Mejor once</button><button type="button" class="mini" data-act="resetspots">Posiciones por defecto</button></div>
    <div id="pitch" class="pitch" aria-label="Alineación: arrastra a los jugadores">${tokens}</div>
    <p class="hint">Arrastra una ficha encima de otra para cambiarlos de sitio, o a un hueco libre del campo para mover su posición. Arrastra un suplente encima de un titular para meterlo. También puedes tocar dos fichas seguidas para cambiarlas.</p>
    <h3>Suplentes</h3><div class="bench" id="bench">${subs.map(p => `<div class="btok ${posCls(p.pos)}" data-pid="${p.id}"><b>${ovr(p)}</b> ${esc(p.n.split(' ').slice(-1)[0])} <em>${p.pos}</em>${stateTag(p)}</div>`).join('')}</div>
    <h3>No convocados</h3><div class="bench out">${rest.map(p => `<div class="btok ${posCls(p.pos)}" data-pid="${p.id}"><b>${ovr(p)}</b> ${esc(p.n.split(' ').slice(-1)[0])} <em>${p.pos}</em>${stateTag(p)}</div>`).join('')}</div></div>
  <div><section class="box"><h3>Instrucciones</h3>${sl('ment', 'Mentalidad', 'Defensiva', 'Ofensiva')}${sl('width', 'Anchura', 'Estrecha', 'Abierta')}${sl('line', 'Línea defensiva', 'Baja', 'Alta')}${sl('press', 'Presión', 'Esperar', 'Asfixiante')}${sl('tempo', 'Ritmo de pase', 'Toque', 'Directo')}
    <p class="hint">Más presión gasta más energía (fatiga). Una línea alta deja espacio a la espalda.</p></section>
    <section class="box"><h3>Lanzadores y capitán</h3><label>Penaltis<select data-tac="pen">${opts(t.pen)}</select></label><label>Faltas<select data-tac="fk">${opts(t.fk)}</select></label><label>Córners<select data-tac="cor">${opts(t.cor)}</select></label><label>Capitán<select data-tac="cap">${opts(t.cap)}</select></label></section>
    <section class="box"><h3>Tácticas guardadas</h3><div class="row2"><input id="tacName" maxlength="24" placeholder="Nombre (p. ej. Presión alta)"><button type="button" class="mini" data-act="savetac">Guardar</button></div>
      ${(s.saved || []).map((x, i) => `<p class="svt"><b>${esc(x.name)}</b> <small>${x.tac.form}</small> <button type="button" class="mini" data-act="loadtac" data-i="${i}">Cargar</button><button type="button" class="mini" data-act="deltac" data-i="${i}">Borrar</button></p>`).join('') || '<p class="hint">Guarda hasta 6 tácticas y cámbialas antes de cada partido.</p>'}</section></div></div>`;
}
function wirePitch() {
  const pitch = $('pitch'), t = S().tac; let drag = null, sel = null;
  const tokAt = (x, y, not) => [...document.querySelectorAll('#pitch .tok')].find(el => { if (el === not) return false; const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  const commit = () => { G.fixXI(); G.save(); render(); };
  const start = (el, e, kind) => {
    e.preventDefault(); const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true); ghost.classList.add('ghost'); document.body.appendChild(ghost);
    drag = { el, kind, ghost, x0: e.clientX, y0: e.clientY, moved: false, ox: e.clientX - r.left - r.width / 2, oy: e.clientY - r.top - r.height / 2 };
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
  };
  const move = e => { if (!drag) return; drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; drag.el.classList.add('dragging'); } };
  const end = e => {
    if (!drag) return; const d = drag; drag = null; d.ghost.remove(); d.el.classList.remove('dragging');
    const target = tokAt(e.clientX, e.clientY, d.el), pr = pitch.getBoundingClientRect(), inPitch = e.clientX > pr.left && e.clientX < pr.right && e.clientY > pr.top && e.clientY < pr.bottom;
    if (!d.moved) { // toque: selección para intercambiar
      if (sel && sel !== d.el) { swap(sel, d.el); sel = null; return commit(); }
      document.querySelectorAll('.tok.sel,.btok.sel').forEach(x => x.classList.remove('sel')); sel = d.el; d.el.classList.add('sel'); return;
    }
    if (d.kind === 'tok') {
      if (target) { swap(d.el, target); return commit(); }
      if (inPitch) { const i = +d.el.dataset.slot; const sp = (t.spots && t.spots.length === 11 ? t.spots : G.SPOTS[t.form]).map(a => a.slice()); sp[i] = [Math.round(Math.max(4, Math.min(96, (e.clientX - pr.left) / pr.width * 100))), Math.round(Math.max(3, Math.min(92, 100 - (e.clientY - pr.top) / pr.height * 100)))]; if (i === 0) sp[0] = [50, 5]; t.spots = sp; return commit(); }
    } else if (target) { swap(d.el, target); return commit(); }
  };
  function swap(a, b) {
    const ia = a.dataset.slot != null ? +a.dataset.slot : null, ib = b.dataset.slot != null ? +b.dataset.slot : null;
    const pa = ia != null ? t.xi[ia] : +a.dataset.pid, pb = ib != null ? t.xi[ib] : +b.dataset.pid;
    if (ia != null && ib != null) { t.xi[ia] = pb; t.xi[ib] = pa; return; }
    if (ia != null || ib != null) { const slot = ia != null ? ia : ib, inn = ia != null ? pb : pa, out = t.xi[slot]; t.xi[slot] = inn; t.subs = t.subs.filter(x => x !== inn); if (out && t.subs.length < 9) t.subs.push(out); return; }
    // dos del banquillo/no convocados: uno pasa a suplente
    if (!t.subs.includes(pb) && t.subs.includes(pa)) { t.subs[t.subs.indexOf(pa)] = pb; } else if (!t.subs.includes(pa) && t.subs.includes(pb)) { t.subs[t.subs.indexOf(pb)] = pa; }
  }
  document.querySelectorAll('#pitch .tok').forEach(el => el.addEventListener('pointerdown', e => start(el, e, 'tok')));
  document.querySelectorAll('.bench .btok').forEach(el => el.addEventListener('pointerdown', e => start(el, e, 'bench')));
  window.onpointermove = move; window.onpointerup = end;
}
function vComp() {
  const s = S(), c = sub.comp || (G.T(s.club).div === 1 ? 'L1' : 'L2');
  const tabs = [['L1', 'Primera'], ['L2', 'Segunda'], ['C', 'Copa del Rey'], ['U', 'Champions'], ['E', 'Europa League'], ['cal', 'Mi calendario']];
  let body = '';
  if (c === 'L1' || c === 'L2') {
    const div = c === 'L1' ? 1 : 2, tb = G.table(s.L[div]), n = tb.length;
    const zone = i => div === 1 ? (i < 4 ? 'z-ucl' : i < 6 ? 'z-uel' : i >= n - 3 ? 'z-down' : '') : (i < 2 ? 'z-up' : i < 6 ? 'z-po' : i >= n - 4 ? 'z-down' : '');
    body = `<div class="tscroll"><table class="ltab"><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th>Racha</th></tr>${tb.map((r, i) => `<tr class="${zone(i)} ${r.id === s.club ? 'me' : ''}"><td>${i + 1}</td><td class="tn"><img src="${crest(r.id, 32)}" alt="" width="20" height="20"> ${esc(tname(r.id))}</td><td>${r.pj}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td><td class="form">${r.form.slice(-5).map(x => `<i class="f${x}">${x}</i>`).join('')}</td></tr>`).join('')}</table></div>
      <p class="hint legend">${div === 1 ? '<i class="z-ucl"></i> Champions <i class="z-uel"></i> Europa League <i class="z-down"></i> Descenso' : '<i class="z-up"></i> Ascenso directo <i class="z-po"></i> Playoff <i class="z-down"></i> Descenso a Primera Federación'}</p>
      ${scorersTable(div)}`;
    if (div === 2 && s.po) body += `<h4>Playoff de ascenso</h4>${s.po.semi.concat(s.po.fin || []).map(fxLine).join('')}`;
  } else if (c === 'C') body = s.copa.rounds.map((R, i) => `<h4>${s.copa.names[i]}</h4>${R.filter(f => i >= 3 || f.h === s.club || f.a === s.club || G.T(f.h).div === 1 && G.T(f.a).div === 1).map(fxLine).join('') || '<p class="hint">…</p>'}`).join('') + (s.copa.rounds.length ? '' : '<p class="hint">La Copa empieza dentro de unas jornadas. Juegan los equipos de Primera, Segunda y los mejores de Primera Federación.</p>') + (s.copa.champ ? `<p class="champ">🏆 Campeón: ${esc(tname(s.copa.champ))}</p>` : '');
  else if (c === 'U') { const tb = G.uclTable(); body = `<p class="hint">Fase liga de 8 jornadas; los 16 primeros pasan a octavos.</p><div class="tscroll"><table class="ltab"><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr>${tb.map((r, i) => `<tr class="${i < 16 ? 'z-ucl' : ''} ${r.id === s.club ? 'me' : ''}"><td>${i + 1}</td><td class="tn"><img src="${crest(r.id, 32)}" alt="" width="20" height="20"> ${esc(tname(r.id))}</td><td>${r.pj}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table></div>${s.ucl.ko.map((R, i) => `<h4>${['Octavos', 'Cuartos', 'Semifinal', 'Final'][i]}</h4>${R.map(fxLine).join('')}`).join('')}${s.ucl.champ ? `<p class="champ">🏆 ${esc(tname(s.ucl.champ))}</p>` : ''}`; }
  else if (c === 'E') body = `<p class="hint">16 equipos en eliminatorias a partido único.</p>${s.uel.ko.map((R, i) => `<h4>${['Octavos', 'Cuartos', 'Semifinal', 'Final'][i]}</h4>${R.map(fxLine).join('')}`).join('') || s.uel.ids.map(id => `<span class="chip"><img src="${crest(id, 32)}" alt="" width="18" height="18"> ${esc(tname(id))}</span>`).join(' ')}${s.uel.champ ? `<p class="champ">🏆 ${esc(tname(s.uel.champ))}</p>` : ''}`;
  else body = s.cal.map((ev, i) => { const f = G.eventMatches(ev).find(x => x.h === s.club || x.a === s.club); return f ? `<div class="calr ${i === s.ci ? 'now' : ''}"><small>${esc(G.evName(ev))}</small>${fxLine(f)}</div>` : ''; }).join('');
  return `<nav class="subtabs">${tabs.map(([k, n]) => `<button type="button" data-act="sub" data-k="comp" data-v="${k}" aria-selected="${k === c}">${n}</button>`).join('')}</nav>${body}`;
}
function fxLine(f) {
  const s = S(), me = f.h === s.club || f.a === s.club;
  return `<p class="fx2 ${me ? 'me' : ''}"><img src="${crest(f.h, 32)}" alt="" width="18" height="18"> ${esc(tshort(f.h))} <b>${f.r ? `${f.r[0]}–${f.r[1]}` : 'vs'}</b> ${esc(tshort(f.a))} <img src="${crest(f.a, 32)}" alt="" width="18" height="18">${f.pens ? ` <small>(pen. ${f.pens[0]}–${f.pens[1]})</small>` : ''}${f.ev && f.ev.length && me ? ` <small class="hint">${f.ev.filter(e => e[1] === 'g').map(e => `${esc(e[3].split(' ').slice(-1)[0])} ${e[0]}'`).join(', ')}</small>` : ''}</p>`;
}
function scorersTable(div) {
  const s = S(), list = Object.values(s.P).filter(p => !p.ret && p.t && G.T(p.t) && G.T(p.t).div === div && p.s.g > 0).sort((a, b) => b.s.g - a.s.g).slice(0, 8);
  return `<h4>Máximos goleadores</h4><table class="mt">${list.map((p, i) => `<tr data-pid="${p.id}" class="${p.t === s.club ? 'me' : ''}"><td>${i + 1}</td><td>${esc(p.n)}</td><td>${esc(tshort(p.t))}</td><td><b>${p.s.g}</b></td></tr>`).join('') || '<tr><td>Sin goles todavía</td></tr>'}</table>`;
}
// ---- mercado
function vMercado() {
  const s = S(), f = sub.mkt || (sub.mkt = { g: '', age: 40, max: '', q: '', free: false, sortBy: 'ovr', lvl: '' });
  let list = Object.values(s.P).filter(p => !p.ret && p.t !== s.club && !String(p.t).includes('#'));
  if (f.g) list = list.filter(p => DB.GROUP[p.pos] === f.g);
  if (f.age) list = list.filter(p => p.age <= +f.age);
  if (f.max) list = list.filter(p => DB.valueOf(p) <= +f.max);
  if (f.free) list = list.filter(p => !p.t);
  if (f.lvl === 'es') list = list.filter(p => p.t && G.T(p.t).div <= 3); else if (f.lvl === 'eu') list = list.filter(p => p.t && G.T(p.t).div >= 10);
  if (f.q) { const q = f.q.toLowerCase(); list = list.filter(p => p.n.toLowerCase().includes(q) || (p.t && tname(p.t).toLowerCase().includes(q))); }
  list.sort(f.sortBy === 'pot' ? (a, b) => (G.known(b) ? b.pot : ovr(b)) - (G.known(a) ? a.pot : ovr(a)) : f.sortBy === 'val' ? (a, b) => DB.valueOf(a) - DB.valueOf(b) : f.sortBy === 'age' ? (a, b) => a.age - b.age : (a, b) => ovr(b) - ovr(a));
  const mine = G.squad(s.club).filter(p => p.list);
  return `<p class="mstat">${G.windowOpen() ? '<b class="open">Mercado abierto</b>' : '<b class="closed">Mercado cerrado</b> · abre en pretemporada y a mitad de temporada. Los jugadores libres se pueden fichar siempre.'} · Presupuesto ${money(s.money)}</p>
  <div class="mfilt"><input data-f="q" value="${esc(f.q)}" placeholder="Buscar jugador o club" aria-label="Buscar"><select data-f="g" aria-label="Posición"><option value="">Todas las posiciones</option>${['POR', 'DEF', 'MED', 'DEL'].map(g => `<option ${f.g === g ? 'selected' : ''} value="${g}">${{ POR: 'Porteros', DEF: 'Defensas', MED: 'Centrocampistas', DEL: 'Delanteros' }[g]}</option>`).join('')}</select>
    <select data-f="age" aria-label="Edad máxima">${[40, 30, 25, 21, 19].map(a => `<option value="${a}" ${+f.age === a ? 'selected' : ''}>${a === 40 ? 'Cualquier edad' : 'Hasta ' + a + ' años'}</option>`).join('')}</select>
    <select data-f="max" aria-label="Valor máximo"><option value="">Cualquier precio</option>${[0.5, 1, 2, 5, 10, 25, 50].map(v => `<option value="${v}" ${+f.max === v ? 'selected' : ''}>Hasta ${money(v)}</option>`).join('')}</select>
    <select data-f="lvl" aria-label="Liga"><option value="">Todas las ligas</option><option value="es" ${f.lvl === 'es' ? 'selected' : ''}>España</option><option value="eu" ${f.lvl === 'eu' ? 'selected' : ''}>Europa</option></select>
    <select data-f="sortBy" aria-label="Ordenar"><option value="ovr">Ordenar por media</option><option value="pot" ${f.sortBy === 'pot' ? 'selected' : ''}>Por potencial</option><option value="val" ${f.sortBy === 'val' ? 'selected' : ''}>Más baratos</option><option value="age" ${f.sortBy === 'age' ? 'selected' : ''}>Más jóvenes</option></select>
    <label class="chk"><input type="checkbox" data-f="free" ${f.free ? 'checked' : ''}> Solo libres</label></div>
  <div class="tscroll"><table class="ptab">${HEAD_MKT}${list.slice(0, 80).map(p => playerRow(p)).join('')}</table></div>
  <p class="hint">${list.length} jugadores. Se muestran los 80 primeros: usa los filtros. El potencial exacto solo se ve si tus ojeadores han visto al jugador.</p>
  <h3>Tus jugadores transferibles</h3>${mine.length ? mine.map(p => `<span class="chip" data-pid="${p.id}">${esc(p.n)} · ${money(DB.valueOf(p))}</span>`).join(' ') : '<p class="hint">Ninguno. Pon a un jugador como transferible desde su ficha para recibir ofertas.</p>'}
  <h3>Últimos fichajes</h3><div class="news">${s.news.slice(-20).reverse().map(n => `<p>${esc(n.txt)}</p>`).join('') || '<p class="hint">Todavía no hay fichajes.</p>'}</div>`;
}
// ---- tienda y ruleta
function vTienda() {
  const s = S();
  if (!s.shop.items || !s.shop.items.length) G.shopRefresh();
  const fl = s.shop.flash && s.shop.flash.until >= s.ci && G.P(s.shop.flash.pid) && G.P(s.shop.flash.pid).t !== s.club ? s.shop.flash : null;
  const card = (p, cr, extra) => `<div class="shopc"><div class="sc1"><b class="ovr ${rcls(ovr(p))}">${ovr(p)}</b><span class="pos ${posCls(p.pos)}">${p.pos}</span></div><b>${esc(p.n)}</b><small>${p.age} años · ${DB.flag(p.nat)} · ${esc(p.t ? tshort(p.t) : 'Libre')}</small><small>Potencial ${G.potTxt(p)} · Valor ${money(DB.valueOf(p))}</small>${extra || ''}<button type="button" class="buy" data-act="shopbuy" data-pid="${p.id}" data-cr="${cr}">${cr} 🪙</button><button type="button" class="mini" data-act="player" data-pid="${p.id}">Ficha</button></div>`;
  return `<p class="mstat">Tienes <b>${s.cr} 🪙</b>. Ganas créditos al ganar (40), empatar (15), por cada gol (5), al cumplir objetivos (200) y con cada título (500). En la tienda puedes fichar en cualquier momento, aunque el mercado esté cerrado.</p>
  <div class="shopgrid2"><div>${fl ? `<section class="box flash"><h3>⚡ Oferta relámpago · ${Math.round(fl.off * 100)} % de descuento <small>(acaba en ${fl.until - s.ci + 1} ${fl.until - s.ci ? 'jornadas' : 'jornada'})</small></h3><div class="shopl">${card(G.P(fl.pid), fl.cr, `<s>${G.crPrice(G.P(fl.pid))} 🪙</s>`)}</div></section>` : ''}
    <section class="box"><h3>Jugadores en venta <button type="button" class="mini" data-act="shopref">Nuevos (50 🪙)</button></h3><div class="shopl">${s.shop.items.map(x => G.P(x.pid)).filter(p => p && p.t !== s.club).map(p => card(p, s.shop.items.find(x => x.pid === p.id).cr)).join('')}</div></section>
    <section class="box"><h3>Especiales</h3><div class="spec">${Object.entries(G.SPECIAL).map(([k, v]) => `<div class="specc"><b>${esc(v.n)}</b><small>${esc(v.d)}</small>${k === 'boost' ? `<select id="boostSel" aria-label="Jugador a mejorar">${G.squad(s.club).sort((a, b) => ovr(b) - ovr(a)).map(p => `<option value="${p.id}">${esc(p.n)} (${ovr(p)})</option>`).join('')}</select>` : ''}<button type="button" class="buy" data-act="special" data-k="${k}">${v.cr} 🪙</button></div>`).join('')}</div></section></div>
    <section class="box wheelbox"><h3>Ruleta de recompensas</h3><div class="wheelw"><canvas id="wheel" width="300" height="300" aria-label="Ruleta"></canvas><i class="wptr"></i></div>
      <button type="button" class="go" data-act="spin">${G.spinFree() ? 'Girar gratis' : 'Girar (100 🪙)'}</button><p class="hint">Una tirada gratis cada día. Premios: dinero, créditos, jugador misterioso, mejoras, moral, curar lesiones… ¡y un bote de 20 M€!</p><p id="wheelRes" class="wres" aria-live="polite"></p></section></div>`;
}
let wheelRot = 0;
function drawWheel(rot) {
  const cv = $('wheel'); if (!cv) return; const g = cv.getContext('2d'), W = G.WHEEL, n = W.length, R = 146;
  g.clearRect(0, 0, 300, 300); g.save(); g.translate(150, 150); g.rotate(rot != null ? rot : wheelRot);
  const cols = ['#ff3d7f', '#c8f560', '#38bdf8', '#ffd21f', '#a78bfa', '#fb923c'];
  W.forEach((w, i) => { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a1); g.closePath(); g.fillStyle = cols[i % cols.length]; g.fill(); g.strokeStyle = '#0b1220'; g.lineWidth = 2; g.stroke();
    g.save(); g.rotate((a0 + a1) / 2); g.fillStyle = '#0b1220'; g.font = '800 12px Barlow, sans-serif'; g.textAlign = 'right'; g.fillText(w.n.length > 16 ? w.n.slice(0, 16) + '…' : w.n, R - 8, 4); g.restore(); });
  g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fillStyle = '#0b1220'; g.fill(); g.restore();
}
function spinWheel() {
  const r = G.spin(); if (!r.ok) return say(r.why, true);
  const n = G.WHEEL.length, target = -((r.i + 0.5) / n) * Math.PI * 2 - Math.PI / 2, from = wheelRot, to = target - Math.PI * 2 * 6 - ((target - from) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) + (target - from) % (Math.PI * 2);
  const t0 = performance.now(), T = 3600, end = from - Math.PI * 12 + ((target - from) % (Math.PI * 2));
  C.sfx.kick && C.sfx.kick();
  const step = now => { const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 3); drawWheel(from + (end - from) * e); if (k < 1) requestAnimationFrame(step); else { wheelRot = end; const el = $('wheelRes'); if (el) el.textContent = `¡${r.prize}!${r.extra ? ' ' + r.extra : ''}`; header(); C.toast(`Ruleta: ${r.prize}`); } };
  requestAnimationFrame(step);
}
// ---- club
function vClub() {
  const s = S(), t = G.T(s.club), f = s.fin, inc = f.tickets + f.tv + f.prizes + Math.max(0, f.transfers), out = f.wages + f.fac + Math.max(0, -f.transfers);
  return `<div class="mgrid2"><section class="box"><h3>Finanzas</h3><p class="big">${money(s.money)}</p><table class="mt"><tr><td>Taquilla</td><td>${money(f.tickets)}</td></tr><tr><td>Televisión y patrocinio</td><td>${money(f.tv)}</td></tr><tr><td>Premios</td><td>${money(f.prizes)}</td></tr><tr><td>Traspasos (neto)</td><td>${money(f.transfers)}</td></tr><tr><td>Sueldos</td><td>−${money(f.wages)}</td></tr><tr><td>Instalaciones</td><td>−${money(f.fac)}</td></tr><tr><td><b>Balance de la temporada</b></td><td><b>${money(inc - out)}</b></td></tr></table>
    <p class="hint">Sueldos: ${G.squad(s.club).reduce((x, p) => x + p.w, 0)} mil € por semana. Cada jornada es una semana.</p></section>
    <section class="box"><h3>Instalaciones</h3>${Object.entries(G.FAC).map(([k, v]) => `<div class="fac"><div><b>${v.n}</b> <span class="lvl">${'★'.repeat(s.fac[k])}${'☆'.repeat(5 - s.fac[k])}</span><small>${esc(v.d)}${k === 'est' ? ` Aforo: ${v.cap[s.fac[k]].toLocaleString('es-ES')}.` : ''}</small></div>${s.fac[k] < 5 ? `<button type="button" class="mini" data-act="upgrade" data-k="${k}">Mejorar · ${money(v.cost[s.fac[k]])}</button>` : '<span class="hint">Máximo</span>'}</div>`).join('')}</section>
    <section class="box"><h3>Directiva</h3><p>Confianza ${bar(s.board.conf, 100)} <b>${Math.round(s.board.conf)}%</b></p><ul class="objs"><li>${esc(s.board.league.txt)}</li><li>${esc(s.board.cup.txt)}</li><li>${esc(s.board.money.txt)}</li></ul><p class="hint">Dificultad: <b>${G.DIFFS[s.diff].n}</b>. ${esc(G.DIFFS[s.diff].txt)} Si la confianza cae demasiado o no cumples los objetivos, te despiden.</p>
      <label class="inline">Dificultad <select data-act2="diff">${G.DIFFS.map((d, i) => `<option value="${i}" ${i === s.diff ? 'selected' : ''}>${d.n}</option>`).join('')}</select></label></section>
    <section class="box"><h3>Club</h3><p><img src="${crest(s.club, 96)}" alt="" width="80" height="80"></p><p><b>${esc(t.name)}</b> (${esc(t.short)})${t.stadium ? ' · ' + esc(t.stadium) : ''}</p><p class="hint">Reputación ${t.rep} · Fundado en tu carrera en ${s.y0}</p>${t.custom ? '<button type="button" class="mini" data-act="editclub">Cambiar escudo y colores</button>' : ''}</section></div>`;
}
// ---- cantera y ojeadores
function vCantera() {
  const s = S(), y = G.youth().sort((a, b) => b.pot - a.pot), sc = s.scout;
  return `<div class="mgrid2"><section class="box wide"><h3>Cantera (${y.length})</h3><p class="hint">Cada pretemporada llegan canteranos nuevos. Cuanto mejor la cantera (Club → Instalaciones), más y mejores. A los 20 años suben solos al primer equipo.</p>
    <div class="tscroll"><table class="ptab">${HEAD_MKT.replace('<th>Club</th>', '<th></th>')}${y.map(p => playerRow(p).replace(/<td>[^<]*<\/td><\/tr>$/, `<td><button type="button" class="mini" data-act="promote" data-pid="${p.id}">Subir</button><button type="button" class="mini" data-act="freeyouth" data-pid="${p.id}">Liberar</button></td></tr>`)).join('') || '<tr><td>No hay canteranos.</td></tr>'}</table></div></section>
  <section class="box"><h3>Ojeadores</h3><p class="hint">Nivel ${s.fac.ojo}/5. Encarga un informe y en ${s.fac.ojo >= 4 ? '1 jornada' : '2 jornadas'} te dirán qué jugadores merecen la pena (con su potencial exacto).</p>
    ${sc.pend ? `<p>🕵️ Informe en marcha: llega en la fecha ${sc.pend.due - s.ci <= 0 ? 'siguiente' : `dentro de ${sc.pend.due - s.ci}`}.</p>` : `<label>Posición<select id="scG"><option value="">Cualquiera</option><option value="POR">Portero</option><option value="DEF">Defensa</option><option value="MED">Centrocampista</option><option value="DEL">Delantero</option></select></label>
    <label>Edad máxima<select id="scA"><option>40</option><option>27</option><option selected>23</option><option>20</option></select></label>
    <label>Dónde<select id="scR"><option value="">Todo el mundo</option><option value="es">España</option><option value="eu">Europa</option><option value="free">Jugadores libres</option></select></label>
    <button type="button" class="go" data-act="scout">Encargar informe · ${money(0.08 + s.fac.ojo * 0.02)}</button>`}</section>
  <section class="box"><h3>Informes</h3>${sc.reports.map(r => `<h4>${esc({ POR: 'Porteros', DEF: 'Defensas', MED: 'Centrocampistas', DEL: 'Delanteros' }[r.f.g] || 'Todas las posiciones')} · hasta ${r.f.age} años</h4>${r.ids.map(id => G.P(id)).filter(Boolean).map(p => `<p class="lr" data-pid="${p.id}"><b class="ovr ${rcls(ovr(p))}">${ovr(p)}</b> ${esc(p.n)} <small>${p.pos} · ${p.age} años · potencial <b>${p.pot}</b> · ${esc(p.t ? tshort(p.t) : 'Libre')} · ${money(DB.valueOf(p))}</small></p>`).join('')}`).join('') || '<p class="hint">Aún no hay informes.</p>'}</section></div>`;
}
// ---- historia
function vHistoria() {
  const s = S(), h = s.hist.slice().reverse(), m = s.mgr;
  const AWN = { balon: 'Balón de Oro PARADA', mvp: 'Mejor jugador de Primera', pichichi: 'Pichichi de Primera', pich2: 'Pichichi de Segunda', zamora: 'Zamora', joven: 'Mejor joven', coach: 'Entrenador del año' };
  return `<div class="mgrid2"><section class="box"><h3>Tu palmarés</h3>${m.trophies.length ? m.trophies.map(t => `<p class="tro">🏆 <b>${esc(t.t)}</b> <small>${t.y}/${String(t.y + 1).slice(2)} · ${esc(t.club)}</small></p>`).join('') : '<p class="hint">Todavía sin títulos. ¡A por el ascenso!</p>'}
    <h4>Tu carrera de entrenador</h4><table class="mt"><tr><th>Temp.</th><th>Club</th><th>Puesto</th><th>V-E-D</th></tr>${m.hist.slice().reverse().map(x => `<tr><td>${x.y}</td><td>${esc(x.club)}</td><td>${x.end ? esc(x.end) : (x.pos ? x.pos + '.º ' : '') + (x.div === 1 ? 'Primera' : 'Segunda')}</td><td>${x.w || 0}-${x.d || 0}-${x.l || 0}</td></tr>`).join('') || '<tr><td colspan="4">Primera temporada en curso.</td></tr>'}</table>
    <p class="hint">${m.pj} partidos · ${m.w} victorias · ${m.d} empates · ${m.l} derrotas · reputación ${Math.round(m.rep)}</p></section>
  <section class="box"><h3>Temporadas</h3>${h.map(x => `<details><summary><b>${x.y}/${String(x.y + 1).slice(2)}</b> · Liga: ${esc(tshort(x.champs[1]))} · Copa: ${esc(tshort(x.champs.copa) || '—')} · Champions: ${esc(tshort(x.champs.ucl) || '—')}</summary>
      <p>Segunda: ${esc(tname(x.champs[2]))} · Europa League: ${esc(tname(x.champs.uel) || '—')}. Suben: ${x.up.map(tshort).join(', ')}. Bajan: ${x.down.map(tshort).join(', ')}.</p>
      <ul class="aw">${Object.entries(x.aw).map(([k, a]) => `<li class="${a.mine ? 'me' : ''}"><b>${AWN[k]}:</b> ${esc(a.n)} <small>${esc(a.t)}${a.g && k.startsWith('pich') ? ' · ' + a.g + ' goles' : ''}</small></li>`).join('')}</ul>
      <p class="hint">Tú: ${x.my.pos}.º en ${x.my.div === 1 ? 'Primera' : 'Segunda'} (${x.my.w}-${x.my.d}-${x.my.l})</p></details>`).join('') || '<p class="hint">Aquí aparecerán los campeones y los premios de cada temporada.</p>'}</section>
  <section class="box"><h3>Salón de la Fama</h3>${s.hof.slice().reverse().map(p => `<p class="hof">⭐ <b>${esc(p.n)}</b> <small>${DB.flag(p.nat)} ${p.pos} · media máx. ${p.peak} · ${p.g} goles en ${p.pj} partidos · retirado en ${p.y} · ${esc(p.clubs.join(', '))}</small></p>`).join('') || '<p class="hint">Los grandes jugadores que se retiren (media máxima de 86 o más, o muchos goles) entrarán aquí.</p>'}</section>
  <section class="box"><h3>Leyendas de tu club</h3>${s.leg.map(p => `<p class="hof">🏅 <b>${esc(p.n)}</b> <small>${p.pos} · ${p.pj} partidos · ${p.g} goles · se retiró en ${p.y}</small></p>`).join('') || '<p class="hint">Los jugadores que se retiren después de muchos partidos contigo.</p>'}</section></div>`;
}
// ---- entrenador (armario)
function vEntrenador() {
  const s = S(), L = Object.assign(defLook(), s.mgr.look), own = s.mgr.owned;
  const group = (k, title) => `<h4>${title}</h4><div class="clo">${CLOSET[k].map(([v, n, cr]) => { const has = !cr || own.includes(v); return `<button type="button" class="${L[k] === v ? 'on' : ''} ${has ? '' : 'lock'}" data-act="look" data-k="${k}" data-v="${v}" data-cr="${cr}">${esc(n)}${has ? '' : ` · ${cr} 🪙`}</button>`; }).join('')}</div>`;
  const colors = (k, arr, title) => `<h4>${title}</h4><div class="clo sw">${arr.map((c, i) => `<button type="button" class="${L[k] === i ? 'on' : ''}" style="background:${c}" data-act="look" data-k="${k}" data-v="${i}" aria-label="${title} ${i + 1}"></button>`).join('')}</div>`;
  return `<div class="coach"><div class="coachav">${avatar(L, 220)}<label>Nombre<input id="mgrName" value="${esc(s.mgr.name)}" maxlength="24"></label><p class="hint">Reputación ${Math.round(s.mgr.rep)} · ${s.mgr.seasons} temporadas · ${s.mgr.trophies.length} títulos</p></div>
  <div class="closet">${colors('skin', SKIN, 'Piel')}${group('hair', 'Peinado')}${colors('hairC', HAIRC, 'Color de pelo')}${group('beard', 'Barba')}${group('outfit', 'Ropa')}${colors('outC', OUTC, 'Color de la ropa')}${group('tie', 'Corbata')}${group('glasses', 'Gafas')}${group('hat', 'Cabeza')}
  <p class="hint">Las prendas con 🪙 se compran una vez con créditos y quedan en tu armario.</p></div></div>`;
}
function vBuzon() {
  const s = S(); s.inbox.forEach(m => { m.read = true; }); G.save();
  return s.inbox.map(m => `<div class="mail ${m.kind}"><b>${esc(m.title)}</b><small>${m.y}/${String(m.y + 1).slice(2)}</small><p>${esc(m.body)}</p>${m.kind === 'offer' && !m.done ? `<button type="button" class="go" data-act="offer" data-id="${m.id}" data-ok="1">Aceptar</button> <button type="button" data-act="offer" data-id="${m.id}">Rechazar</button>` : m.done ? `<small class="hint">${esc(m.done)}</small>` : ''}</div>`).join('') || '<p class="hint">No tienes mensajes.</p>';
}
function renderFired() {
  const s = S(), f = s.fired; header();
  $('mgrBody').innerHTML = `<section class="box fired"><h3>Has sido destituido</h3><p>${esc(f.why)}</p><p>Estas son las ofertas de trabajo que tienes:</p><div class="jobs">${f.offers.map(id => `<div class="job"><img src="${crest(id, 72)}" alt="" width="56" height="56"><b>${esc(tname(id))}</b><small>${G.T(id).div === 1 ? 'Primera' : 'Segunda'} · media ${G.teamRating(id)}</small><button type="button" class="go" data-act="job" data-id="${id}">Aceptar</button></div>`).join('') || '<p>No hay ofertas.</p>'}</div><button type="button" data-act="newcareer">Empezar una carrera nueva</button></section>`;
  $('mgrPlay').hidden = true; $('mgrSim').hidden = true;
}

// ---------------------------------------------------------------- ficha del jugador
function playerDlg(pid) {
  const s = S(), p = G.P(pid); if (!p) return;
  const mine = p.t === s.club, yth = p.t === s.club + '#y', o = ovr(p), sc = p.s;
  const at = ['POR', 'DEF', 'MED', 'DEL'].map((k, i) => `<div class="atr"><span>${k}</span>${bar(p.at[i], 99, rcls(p.at[i]))}<b>${p.at[i]}</b></div>`).join('');
  const best = DB.POS.map(x => [x, DB.fitAt(p, x)]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  let act = '';
  if (mine) act = `<div class="pact"><h4>Contrato</h4><p>${p.w} mil €/semana hasta ${p.c + 1}. Pide para renovar unos ${Math.round(DB.wageOf(p) * (p.mor < 40 ? 1.25 : 1.05))} mil €.</p>
    <div class="row2"><label>Sueldo (mil €/sem)<input id="rnW" type="number" min="1" value="${Math.round(DB.wageOf(p) * 1.05)}"></label><label>Años<select id="rnY">${[1, 2, 3, 4, 5].map(y => `<option ${y === 3 ? 'selected' : ''}>${y}</option>`).join('')}</select></label><button type="button" class="mini" data-act="renew" data-pid="${p.id}">Renovar</button></div>
    <div class="row2"><button type="button" class="mini" data-act="list" data-pid="${p.id}">${p.list ? 'Quitar de transferibles' : 'Poner transferible'}</button><button type="button" class="mini" data-act="release" data-pid="${p.id}">Rescindir contrato</button></div></div>`;
  else if (yth) act = `<div class="pact"><button type="button" class="go" data-act="promote" data-pid="${p.id}">Subir al primer equipo</button></div>`;
  else { const ask = p.t ? G.askingPrice(p) : 0, wj = G.willJoin(p);
    act = `<div class="pact"><h4>${p.t ? 'Hacer una oferta' : 'Fichar jugador libre'}</h4>${wj.ok ? '' : `<p class="bad">${esc(wj.why)}</p>`}${p.t ? `<p class="hint">Su club pide unos ${money(ask)} (valor ${money(DB.valueOf(p))}).</p>` : ''}
    <div class="row2">${p.t ? `<label>Traspaso (M€)<input id="bidFee" type="number" step="0.1" min="0" value="${ask}"></label>` : ''}<label>Sueldo (mil €/sem)<input id="bidW" type="number" min="1" value="${G.wageDemand(p, s.club)}"></label><label>Años<select id="bidY">${[1, 2, 3, 4, 5].map(y => `<option ${y === 3 ? 'selected' : ''}>${y}</option>`).join('')}</select></label></div>
    <button type="button" class="go" data-act="bid" data-pid="${p.id}">${p.t ? 'Enviar oferta' : 'Fichar'}</button> <span class="hint">o en la Tienda por ${G.crPrice(p)} 🪙</span></div>`; }
  dlg(`<div class="pcardm"><div class="pch"><b class="ovr big ${rcls(o)}">${o}</b><div><h3>${esc(p.n)}</h3><p>${DB.flag(p.nat)} ${esc(DB.NATN[p.nat] || p.nat)} · ${p.age} años · ${p.h} cm · pierna ${p.ft.toLowerCase()}</p><p><span class="pos ${posCls(p.pos)}">${p.pos}</span> ${esc(DB.POSN[p.pos])} · ${p.t ? esc(tname(p.t.replace('#y', ''))) + (yth ? ' (cantera)' : '') : 'Sin equipo'} · dorsal ${p.num || '—'}</p></div></div>
    <div class="pgrid"><div>${at}<p class="hint">También rinde de ${best.slice(1).map(b => `${b[0]} (${b[1]})`).join(', ')}.</p></div>
    <div><table class="mt"><tr><td>Potencial</td><td><b>${G.potTxt(p)}</b></td></tr><tr><td>Valor</td><td><b>${money(DB.valueOf(p))}</b></td></tr><tr><td>Sueldo</td><td>${p.w} mil €/sem</td></tr><tr><td>Contrato</td><td>hasta ${p.c + 1}</td></tr><tr><td>Forma física</td><td>${bar(p.fit)} ${Math.round(p.fit)}</td></tr><tr><td>Moral</td><td>${bar(p.mor)} ${Math.round(p.mor)}</td></tr><tr><td>Límite de faltas</td><td>${p.flim} por partido</td></tr>${p.inj ? `<tr><td>Lesión</td><td class="bad">${esc(p.injT)} · ${p.inj} partidos</td></tr>` : ''}</table></div></div>
    <h4>Esta temporada</h4><p>${sc.pj} partidos · ${sc.g} goles · ${sc.as} asistencias · nota media ${sc.pj ? (sc.rt / sc.pj).toFixed(1) : '—'} · ${sc.yc} 🟨 ${sc.rc} 🟥</p>
    <h4>Carrera</h4><table class="mt"><tr><th>Temp.</th><th>Club</th><th>PJ</th><th>Goles</th><th>Asist.</th></tr>${p.car.slice().reverse().map(c => `<tr><td>${c[0]}/${String(c[0] + 1).slice(2)}</td><td>${esc(c[1])}</td><td>${c[2]}</td><td>${c[3]}</td><td>${c[4] || 0}</td></tr>`).join('') || '<tr><td colspan="5">Primera temporada en el juego.</td></tr>'}</table><p class="hint">Total: ${p.tpj} partidos y ${p.tg} goles · media más alta ${p.peak}</p>
    ${act}<p id="pdMsg" class="mgrmsg" hidden></p></div>`, 'pd');
}
const pdSay = (m, bad) => { const el = $('pdMsg'); if (!el) return say(m, bad); el.hidden = false; el.textContent = m; el.className = 'mgrmsg ' + (bad ? 'bad' : 'ok'); };

// ---------------------------------------------------------------- jugar el partido en 3D
function tourFor(f) { const id = { L: G.T(S().club).div === 1 ? 'laliga' : 'asc1', C: 'rey', U: 'champions', E: 'champions', P: 'asc1' }[f.comp] || 'laliga'; return Object.assign({}, D.tournaments.find(t => t.id === id), { name: G.COMPN[f.comp] === 'Liga' ? (G.T(S().club).div === 1 ? 'Liga de Primera' : 'Liga de Segunda') : G.COMPN[f.comp] }); }
function side(id) {
  const s = S(), l = G.lineFor(id), slots = G.FORMS[l.form], tac = id === s.club ? s.tac : { ment: 0, width: 0, line: 0, press: 0, tempo: 0 };
  const P = pid => { const p = G.P(pid); return p ? { pid: p.id, name: p.n, num: p.num, pos: slots[l.xi.indexOf(pid)] || p.pos, skill: DB.fitAt(p, slots[l.xi.indexOf(pid)] || p.pos), fit: p.fit, mor: p.mor, flim: p.flim } : null; };
  const gkI = slots.indexOf('POR'), gk = P(l.xi[gkI]);
  const field = l.xi.map((pid, i) => i === gkI ? null : Object.assign(P(pid) || { name: 'Jugador', num: 30 + i, skill: 50 }, { slot: i })).filter(Boolean);
  const spots = (id === s.club && s.tac.spots && s.tac.spots.length === 11 ? s.tac.spots : G.SPOTS[l.form]).filter((x, i) => i !== gkI);
  const bench = l.subs.map(pid => { const p = G.P(pid); return p ? { pid: p.id, name: p.n, num: p.num, pos: p.pos, skill: ovr(p), fit: p.fit, mor: p.mor, flim: p.flim } : null; }).filter(Boolean);
  const rating = G.teamRating(id), mor = l.xi.reduce((a, pid) => a + (G.P(pid) ? G.P(pid).mor : 60), 0) / 11;
  const tk = k => { const v = id === s.club && s.tac[k]; return v && G.P(v) && G.P(v).t === id ? G.P(v).n : null; };
  return { gk, xi: field, spots, bench, tac, rating, mor, pen: tk('pen'), fk: tk('fk'), cor: tk('cor'), cap: tk('cap') };
}
function play3D() {
  const s = S(), f = G.myFixture(); if (!f) return;
  if (!window.PARTIDO) return say('El partido 3D no está disponible.', true);
  G.fixXI();
  // en el 3D el humano siempre lleva al equipo 0: si juegas fuera se intercambian y luego se deshace
  const sw = f.a === s.club, h = sw ? f.a : f.h, a = sw ? f.h : f.a;
  const HT = G.teamObj(h), AT = G.teamObj(a), sides = [side(h), side(a)];
  const cfg = Object.assign({}, window.__parada.CFG, { formation: G.lineFor(h).form });
  const ev = s.cal[s.ci];
  $('panel').hidden = true;
  window.PARTIDO.start({ HT, AT, TOUR: tourFor(f), MX: { label: G.evName(ev), final: false }, HSQ: sides[0].xi, ASQ: sides[1].xi, CFG: cfg, diff: G.DIFFS[s.diff].d3,
    mgr: { sides, user: 0, ko: !!f.ko, onDone: r => {
      if (sw) { r = Object.assign({}, r, { ga: r.gb, gb: r.ga, shots: r.shots ? [r.shots[1], r.shots[0]] : r.shots, pos: r.pos != null ? 100 - r.pos : r.pos, pens: r.pens ? [r.pens[1], r.pens[0]] : r.pens }); for (const k in r.pl) r.pl[k].side = 1 - r.pl[k].side; }
      finish3D(f, r); } } });
}
function finish3D(f, r) {
  // pasa el resultado del partido 3D al formato del simulador
  const s = S(), res = { h: f.h, a: f.a, hg: r.ga, ag: r.gb, ev: [], pl: {}, sh: r.shots || [0, 0], pos: r.pos || 50 };
  for (const pid in r.pl) { const q = r.pl[pid]; res.pl[pid] = { side: q.side, pos: q.pos, g: q.g || 0, as: 0, f: q.f || 0, y: q.y || 0, r: q.r || 0, inj: q.inj || 0, min: q.min || 90, rt: Math.max(4, Math.min(10, 6.3 + (q.g || 0) * 1.1 - (q.r ? 1.5 : 0) + ((q.side ? r.gb - r.ga : r.ga - r.gb) * 0.25))) }; }
  (r.scorers || []).forEach(x => res.ev.push({ m: x.min || 0, k: 'g', side: x.team === f.h ? 0 : 1, pid: x.pid }));
  for (const pid in res.pl) { const q = res.pl[pid]; if (q.y) res.ev.push({ m: 50, k: 'y', side: q.side, pid: +pid }); if (q.r) res.ev.push({ m: 70, k: 'r', side: q.side, pid: +pid }); if (q.inj) res.ev.push({ m: 60, k: 'i', side: q.side, pid: +pid, foul: q.inj === 2 }); }
  if (f.ko && res.hg === res.ag) { if (r.pens) res.pens = r.pens; else { const p = 0.5 + (G.teamRating(f.h) - G.teamRating(f.a)) * 0.02; const a = 3 + Math.floor(Math.random() * 3); res.pens = Math.random() < p ? [a, a - 1] : [a - 1, a]; } }
  C.toMenu(); showMgr();
  const y = s.year; G.advance(res); pendSeason = S().year !== y; render();
  resultDlg(f, res, true);
}
function resultDlg(f, res, played) {
  const s = S(), mine = f.h === s.club ? 0 : 1, gf = mine ? res.ag : res.hg, ga = mine ? res.hg : res.ag;
  const won = gf > ga || (res.pens && G.winnerOf(res) === s.club), lost = gf < ga || (res.pens && G.winnerOf(res) !== s.club);
  const evs = res.ev.map(e => { const p = G.P(e.pid); return `<li class="e${e.k} s${e.side}"><b>${e.m}'</b> ${{ g: '⚽', y: '🟨', r: '🟥', i: '🩹' }[e.k]} ${esc(p ? p.n : '')}${e.k === 'g' && e.as && G.P(e.as) ? ` <small>(asist. ${esc(G.P(e.as).n.split(' ').slice(-1)[0])})</small>` : ''}${e.k === 'i' ? ` <small>${e.foul ? 'exceso de faltas' : 'lesión'}</small>` : ''}</li>`; }).join('');
  const top = Object.entries(res.pl).filter(([pid, q]) => q.side === mine).sort((a, b) => b[1].rt - a[1].rt).slice(0, 3).map(([pid, q]) => `${esc(G.P(pid) ? G.P(pid).n : '')} ${q.rt}`).join(' · ');
  dlg(`<div class="resd ${won ? 'won' : lost ? 'lost' : 'draw'}"><h3>${won ? '¡Victoria!' : lost ? 'Derrota' : 'Empate'}</h3><div class="vsrow"><div><img src="${crest(f.h, 72)}" alt="" width="56" height="56"><b>${esc(tname(f.h))}</b></div><span class="score">${res.hg} – ${res.ag}</span><div><img src="${crest(f.a, 72)}" alt="" width="56" height="56"><b>${esc(tname(f.a))}</b></div></div>
    ${res.pens ? `<p class="center">Penaltis: ${res.pens[0]}–${res.pens[1]}</p>` : res.et ? '<p class="center">Tras la prórroga</p>' : ''}<ul class="evl">${evs || '<li>Sin goles</li>'}</ul>
    <p class="hint center">Tiros ${res.sh[0]}–${res.sh[1]} · Posesión ${res.pos}%–${100 - res.pos}%${res.gate ? ` · ${res.gate.toLocaleString('es-ES')} espectadores` : ''}</p><p class="center">Mejores de tu equipo: ${top}</p>
    <p class="center hint">+${won ? 40 : lost ? 5 : 15 + 0} 🪙 · confianza de la directiva ${Math.round(s.board.conf)}%</p><button type="button" class="go" data-act="closedlg">Continuar</button></div>`);
}
let pendSeason = false;
function simulate() {
  const s = S(), f = G.myFixture(), y = s.year;
  if (!f) { G.advance(); render(); if (S().year !== y) seasonDlg(S().last); return; }
  const res = G.simMatch(f.h, f.a, { ko: f.ko, neutral: f.neutral });
  G.advance(res); pendSeason = S().year !== y; render(); resultDlg(f, res);
}
function seasonDlg(L) {
  if (!L) return;
  const AWN = { balon: 'Balón de Oro', mvp: 'Mejor jugador', pichichi: 'Pichichi', pich2: 'Pichichi de Segunda', zamora: 'Zamora', joven: 'Mejor joven', coach: 'Entrenador del año' };
  dlg(`<div class="seasd"><h3>Fin de la temporada ${L.y}/${String(L.y + 1).slice(2)}</h3><p class="big">${L.myPos}.º en ${L.myDiv === 1 ? 'Primera' : 'Segunda'}</p>
    ${L.trophies.length ? `<p class="tro">🏆 ${L.trophies.map(esc).join(' · ')}</p>` : ''}${L.promoted ? '<p class="good">¡ASCENSO A PRIMERA DIVISIÓN!</p>' : ''}${L.relegated ? '<p class="bad">Descenso.</p>' : ''}
    <p>Objetivo: ${esc(L.obj)} → <b class="${L.beat ? 'good' : 'bad'}">${L.beat ? 'cumplido' : 'no cumplido'}</b>. Premio por la clasificación: ${money(L.prize)}.</p>
    <h4>Campeones</h4><p>Primera: <b>${esc(tname(L.champ1))}</b> · Segunda: ${esc(tname(L.champ2))} · Copa: ${esc(tname(L.copa) || '—')} · Champions: ${esc(tname(L.ucl) || '—')} · Europa League: ${esc(tname(L.uel) || '—')}</p>
    <h4>Premios</h4><ul class="aw">${Object.entries(L.awards).map(([k, a]) => `<li class="${a.mine ? 'me' : ''}"><b>${AWN[k]}:</b> ${esc(a.n)} <small>${esc(a.t)}</small></li>`).join('')}</ul>
    ${L.retired && L.retired.length ? `<h4>Retiradas</h4><p>${L.retired.map(r => esc(r.n) + (r.hof ? ' ⭐' : '')).join(', ')}</p>` : ''}
    <p class="hint">Los jugadores han cumplido un año: los jóvenes mejoran, los veteranos bajan y algunos se retiran. Han llegado canteranos nuevos y el mercado está abierto.</p><button type="button" class="go" data-act="closedlg">Empezar la nueva temporada</button></div>`, 'seas');
}

// ---------------------------------------------------------------- nueva carrera
let draft = null;
function newCareer() {
  draft = { step: 0, mgr: { name: (window.CUENTA && CUENTA.acc && CUENTA.acc.user) || 'Míster', look: defLook() }, mode: 'custom', real: 'alb', diff: 1, len: 'short',
    custom: { name: 'CD Parada', short: 'PAR', stadium: 'Estadio Municipal', kit: { p: '#1f5bd8', s: '#ffffff', pat: 'stripes', shorts: '#ffffff', socks: '#1f5bd8', num: '#ffffff' }, crest: { shape: 0, c1: '#1f5bd8', c2: '#ffffff', c3: '#e9c46a', sym: 'ball', txt: 'PAR', pat: 'stripes', real: '' } } };
  showMgr(true); renderNew();
}
function renderNew() {
  const d = draft, c = d.custom, team = { id: 'prev', name: c.name, short: c.short, kit: c.kit, crest: c.crest };
  $('mgrHead').innerHTML = '<div class="mh1"><h2>Nueva carrera de <b>manager</b></h2><p>Empiezas en Segunda División. Sube a Primera para jugar las competiciones más conocidas.</p></div>';
  $('mgrTabs').innerHTML = ['Entrenador', 'Club', 'Dificultad'].map((n, i) => `<button type="button" role="tab" data-act="nstep" data-i="${i}" aria-selected="${i === d.step}">${i + 1}. ${n}</button>`).join('');
  let h = '';
  if (d.step === 0) h = `<div class="coach"><div class="coachav">${avatar(d.mgr.look, 200)}<label>Tu nombre de entrenador<input id="nMgr" value="${esc(d.mgr.name)}" maxlength="24"></label></div><div class="closet">${['skin', 'hair', 'hairC', 'beard', 'outfit', 'outC', 'tie', 'glasses'].map(k => { const title = { skin: 'Piel', hair: 'Peinado', hairC: 'Color de pelo', beard: 'Barba', outfit: 'Ropa', outC: 'Color de la ropa', tie: 'Corbata', glasses: 'Gafas' }[k]; const arr = { skin: SKIN, hairC: HAIRC, outC: OUTC }[k]; return `<h4>${title}</h4><div class="clo ${arr ? 'sw' : ''}">${arr ? arr.map((col, i) => `<button type="button" class="${d.mgr.look[k] === i ? 'on' : ''}" style="background:${col}" data-act="nlook" data-k="${k}" data-v="${i}" aria-label="${title} ${i + 1}"></button>`).join('') : CLOSET[k].filter(x => !x[2]).map(([v, n]) => `<button type="button" class="${d.mgr.look[k] === v ? 'on' : ''}" data-act="nlook" data-k="${k}" data-v="${v}">${esc(n)}</button>`).join('')}</div>`; }).join('')}<p class="hint">Más ropa en el armario del entrenador, con créditos.</p></div></div>`;
  else if (d.step === 1) h = `<div class="seg big2"><button type="button" data-act="nmode" data-v="custom" aria-checked="${d.mode === 'custom'}">Crear mi club</button><button type="button" data-act="nmode" data-v="real" aria-checked="${d.mode === 'real'}">Dirigir un club real de Segunda</button></div>
    ${d.mode === 'custom' ? `<div class="newclub"><div class="ncprev"><img src="${ART.crestURL(team, 160)}" alt="Escudo" width="150" height="150"><canvas id="ncKit" width="84" height="98"></canvas></div><div class="ncform">
      <label>Nombre del club<input id="ncName" value="${esc(c.name)}" maxlength="26"></label><div class="two"><label>Abreviatura<input id="ncShort" value="${esc(c.short)}" maxlength="3"></label><label>Estadio<input id="ncStad" value="${esc(c.stadium)}" maxlength="28"></label></div>
      <h4>Equipación</h4><div class="two"><label>Color principal<input type="color" id="ncP" value="${c.kit.p}"></label><label>Color secundario<input type="color" id="ncS" value="${c.kit.s}"></label></div>
      <label>Diseño<select id="ncPat">${[['plain', 'Lisa'], ['stripes', 'Rayas verticales'], ['hoops', 'Rayas horizontales'], ['halves', 'Mitades'], ['sash', 'Banda'], ['band', 'Franja en el pecho'], ['vband', 'Franja vertical'], ['checks', 'Cuadros']].map(([v, n]) => `<option value="${v}" ${c.kit.pat === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <h4>Escudo</h4><label>Escudo<select id="ncReal"><option value="">Crear mi propio escudo</option>${D.teams.filter(t => t.div <= 11).map(t => `<option value="${t.id}" ${c.crest.real === t.id ? 'selected' : ''}>Usar uno ya hecho: ${esc(t.name)}</option>`).join('')}</select></label>
      ${c.crest.real ? '' : `<div class="two"><label>Forma<select id="ncShape">${['Clásico', 'Redondo', 'Con picos', 'Óvalo'].map((n, i) => `<option value="${i}" ${c.crest.shape === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Símbolo<select id="ncSym">${ART.SYMS.map(k => `<option value="${k}" ${c.crest.sym === k ? 'selected' : ''}>${{ ball: 'Balón', star: 'Estrella', crown: 'Corona', bolt: 'Rayo', castle: 'Castillo', anchor: 'Ancla', tree: 'Árbol', lion: 'León', wave: 'Olas' }[k]}</option>`).join('')}</select></label></div>
      <div class="two"><label>Iniciales<input id="ncTxt" value="${esc(c.crest.txt)}" maxlength="4"></label><label>Color del borde y símbolo<input type="color" id="ncC3" value="${c.crest.c3}"></label></div>`}</div></div>`
      : `<label>Club<select id="ncRealClub">${D.teams.filter(t => t.div === 2).map(t => `<option value="${t.id}" ${d.real === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label><p><img src="${ART.crestURL(D.teams.find(t => t.id === d.real), 120)}" alt="" width="100" height="100"></p><p class="hint">Con un club real tienes su plantilla de verdad desde el primer día.</p>`}`;
  else h = `<h4>Dificultad</h4><div class="diffs">${G.DIFFS.map((x, i) => `<button type="button" data-act="ndiff" data-v="${i}" aria-checked="${d.diff === i}"><b>${x.n}</b><small>${esc(x.txt)}</small></button>`).join('')}</div>
    <h4>Duración de las ligas</h4><div class="seg"><button type="button" data-act="nlen" data-v="short" aria-checked="${d.len === 'short'}">Corta (solo ida: 21 jornadas)</button><button type="button" data-act="nlen" data-v="full" aria-checked="${d.len === 'full'}">Completa (ida y vuelta: 42)</button></div>
    <p class="hint">Cada temporada: Liga, Copa del Rey y, si te clasificas, Champions o Europa League. Las temporadas se encadenan: los jugadores envejecen, se retiran y salen nuevos talentos.</p>`;
  $('mgrBody').innerHTML = h + `<div class="row end nfoot">${d.step ? '<button type="button" data-act="nprev">Atrás</button>' : '<button type="button" data-act="nback">Cancelar</button>'}${d.step < 2 ? '<button type="button" class="go" data-act="nnext">Siguiente</button>' : '<button type="button" class="go" data-act="ngo">Empezar carrera</button>'}</div>`;
  $('mgrPlay').hidden = true; $('mgrSim').hidden = true;
  const kc = $('ncKit'); if (kc) ART.drawKitPreview(kc.getContext('2d'), team, 84);
  const bind = (id, fn) => { const el = $(id); if (el) el.oninput = el.onchange = e => { fn(e.target.value); if (e.type === 'change' || el.type === 'color' || el.tagName === 'SELECT') renderNew(); }; };
  bind('nMgr', v => { d.mgr.name = v; });
  bind('ncName', v => { c.name = v; }); bind('ncShort', v => { c.short = v.toUpperCase(); if (!c.crest.txtSet) c.crest.txt = c.short; }); bind('ncStad', v => { c.stadium = v; });
  bind('ncP', v => { c.kit.p = v; c.kit.socks = v; c.crest.c1 = v; }); bind('ncS', v => { c.kit.s = v; c.kit.shorts = v; c.crest.c2 = v; c.kit.num = ART.ink(c.kit.p); });
  bind('ncPat', v => { c.kit.pat = v; c.crest.pat = v === 'checks' || v === 'sash' ? v : v === 'stripes' || v === 'hoops' || v === 'halves' ? v : 'plain'; });
  bind('ncReal', v => { c.crest.real = v; }); bind('ncShape', v => { c.crest.shape = +v; }); bind('ncSym', v => { c.crest.sym = v; }); bind('ncTxt', v => { c.crest.txt = v.toUpperCase(); c.crest.txtSet = true; }); bind('ncC3', v => { c.crest.c3 = v; });
  bind('ncRealClub', v => { d.real = v; });
}
function startCareer() {
  const d = draft, c = d.custom;
  if (d.mode === 'custom' && (!c.name.trim() || c.short.trim().length < 2)) { d.step = 1; renderNew(); return say('Pon un nombre y una abreviatura de 2 o 3 letras a tu club.', true); }
  const crestO = Object.assign({}, c.crest); delete crestO.txtSet;
  G.create({ mgr: { name: d.mgr.name.trim() || 'Míster', look: d.mgr.look }, diff: d.diff, len: d.len, custom: d.mode === 'custom' ? { name: c.name.trim(), short: c.short.trim().toUpperCase().slice(0, 3), kit: c.kit, crest: crestO, stadium: c.stadium } : null, real: d.mode === 'real' ? d.real : null });
  draft = null; tab = 'inicio'; $('mgrSim').hidden = false; render(); renderPane();
}

// ---------------------------------------------------------------- eventos
function act(el, e) {
  const a = el.dataset.act, s = S();
  if (a === 'tab') { tab = el.dataset.t; return render(); }
  if (a === 'sub') { sub[el.dataset.k] = el.dataset.v; return render(); }
  if (a === 'closedlg') { closeDlg(); render(); if (pendSeason && S().last) { pendSeason = false; seasonDlg(S().last); } return; }
  if (a === 'player') return playerDlg(+el.dataset.pid);
  // nueva carrera
  if (a === 'nstep') { draft.step = +el.dataset.i; return renderNew(); }
  if (a === 'nnext') { draft.step++; return renderNew(); } if (a === 'nprev') { draft.step--; return renderNew(); }
  if (a === 'nback') { draft = null; hideMgr(); return; }
  if (a === 'nlook') { draft.mgr.look[el.dataset.k] = isNaN(+el.dataset.v) ? el.dataset.v : +el.dataset.v; return renderNew(); }
  if (a === 'nmode') { draft.mode = el.dataset.v; return renderNew(); }
  if (a === 'ndiff') { draft.diff = +el.dataset.v; return renderNew(); }
  if (a === 'nlen') { draft.len = el.dataset.v; return renderNew(); }
  if (a === 'ngo') return startCareer();
  if (a === 'newcareer') { if (confirm('¿Empezar una carrera nueva? Se borrará la actual.')) { G.wipe(); newCareer(); } return; }
  if (a === 'job') { G.takeJob(el.dataset.id); $('mgrSim').hidden = false; tab = 'inicio'; return render(); }
  // táctica
  if (a === 'autoxi') { const l = G.bestXI(s.club, s.tac.form); s.tac.xi = l.xi; s.tac.subs = l.subs; G.save(); return render(); }
  if (a === 'resetspots') { s.tac.spots = null; G.save(); return render(); }
  if (a === 'savetac') { const n = ($('tacName').value || '').trim() || `Táctica ${s.saved.length + 1}`; s.saved.unshift({ name: n, tac: JSON.parse(JSON.stringify(s.tac)) }); s.saved = s.saved.slice(0, 6); G.save(); say(`Táctica «${n}» guardada.`); return render(); }
  if (a === 'loadtac') { const x = s.saved[+el.dataset.i]; if (x) { s.tac = JSON.parse(JSON.stringify(x.tac)); G.fixXI(); G.save(); say(`Táctica «${x.name}» cargada.`); } return render(); }
  if (a === 'deltac') { s.saved.splice(+el.dataset.i, 1); G.save(); return render(); }
  // jugador
  if (a === 'renew') { const r = G.renew(+el.dataset.pid, +$('rnW').value, +$('rnY').value); if (!r.ok) return pdSay(r.why, true); pdSay('¡Renovado!'); return render(); }
  if (a === 'list') { const p = G.P(+el.dataset.pid); p.list = !p.list; G.save(); render(); return playerDlg(p.id); }
  if (a === 'release') { const p = G.P(+el.dataset.pid); if (!confirm(`¿Rescindir el contrato de ${p.n}? Tendrás que pagar la mitad de lo que le queda.`)) return; const c = G.release(p.id); closeDlg(); say(`${p.n} ya no es jugador del club (indemnización ${money(c)}).`); return render(); }
  if (a === 'bid') {
    const pid = +el.dataset.pid, p = G.P(pid), fee = p.t ? +$('bidFee').value : 0, w = +$('bidW').value, y = +$('bidY').value;
    const r = G.bid(pid, fee); if (!r.ok) { if (r.counter) $('bidFee').value = r.counter; return pdSay(r.why, true); }
    const r2 = G.sign(pid, fee, w, y); if (!r2.ok) return pdSay(r2.why, true);
    closeDlg(); say(`¡${p.n} es nuevo jugador del ${tname(s.club)}!`); return render();
  }
  if (a === 'promote') { const p = G.P(+el.dataset.pid); p.t = s.club; p.num = 0; p.num = (() => { const used = new Set(G.squad(s.club).map(x => x.num)); let n = 26; while (used.has(n)) n++; return n; })(); p.c = s.year + 3; G.fixXI(); G.save(); closeDlg(); say(`${p.n} sube al primer equipo.`); return render(); }
  if (a === 'freeyouth') { const p = G.P(+el.dataset.pid); if (confirm(`¿Dejar marchar a ${p.n}?`)) { p.t = null; G.save(); render(); } return; }
  if (a === 'offer') { const m = s.inbox.find(x => String(x.id) === el.dataset.id); if (!m) return; if (el.dataset.ok) { if (G.P(m.pid).t !== s.club) { m.done = 'Ya no está en tu equipo.'; } else { G.sell(m.pid, m.to, m.fee); m.done = `Vendido por ${money(m.fee)}.`; } } else m.done = 'Rechazada.'; G.save(); return render(); }
  // tienda
  if (a === 'shopbuy') { const r = G.shopBuy(+el.dataset.pid, +el.dataset.cr); r.ok ? say('¡Fichaje hecho desde la tienda!') : say(r.why, true); closeDlg(); return render(); }
  if (a === 'shopref') { if (s.cr < 50) return say('Te faltan créditos.', true); s.cr -= 50; G.shopRefresh(); G.save(); return render(); }
  if (a === 'special') { const r = G.special(el.dataset.k, el.dataset.k === 'boost' ? +$('boostSel').value : null); r.ok ? say(r.msg) : say(r.why, true); return render(); }
  if (a === 'spin') return spinWheel();
  // club
  if (a === 'upgrade') { const r = G.upgrade(el.dataset.k); r.ok ? say('¡Instalación mejorada!') : say(r.why, true); return render(); }
  if (a === 'scout') { const r = G.scoutOrder({ g: $('scG').value, age: +$('scA').value, reg: $('scR').value }); r.ok ? say('Informe encargado.') : say(r.why, true); return render(); }
  if (a === 'editclub') { const t = G.T(s.club); draft = { step: 1, mode: 'custom', mgr: s.mgr, diff: s.diff, len: s.opts.len, edit: true, custom: { name: t.name, short: t.short, stadium: t.stadium, kit: JSON.parse(JSON.stringify(t.kit)), crest: Object.assign({ shape: 0, c1: t.kit.p, c2: t.kit.s, c3: '#e9c46a', sym: 'ball', txt: t.short, pat: 'plain', real: '' }, t.crest) } }; return editClubDlg(); }
  // entrenador
  if (a === 'look') { const k = el.dataset.k, v = isNaN(+el.dataset.v) ? el.dataset.v : +el.dataset.v, cr = +el.dataset.cr || 0; if (cr && !s.mgr.owned.includes(v)) { if (s.cr < cr) return say(`Te faltan ${cr - s.cr} 🪙 para esa prenda.`, true); if (!confirm(`¿Comprar por ${cr} 🪙?`)) return; s.cr -= cr; s.mgr.owned.push(v); } s.mgr.look = Object.assign(defLook(), s.mgr.look, { [k]: v }); G.save(); return render(); }
}
function editClubDlg() {
  // reutiliza el formulario del paso 2 dentro de la ventana
  const s = S(), t = G.T(s.club), c = draft.custom, team = { id: 'prev', name: c.name, short: c.short, kit: c.kit, crest: c.crest };
  dlg(`<h3>Escudo y colores</h3><div class="newclub"><div class="ncprev"><img src="${ART.crestURL(team, 160)}" alt="" width="130" height="130"></div><div class="ncform">
    <label>Escudo<select id="ecReal"><option value="">Mi propio escudo</option>${D.teams.filter(x => x.div <= 11).map(x => `<option value="${x.id}" ${c.crest.real === x.id ? 'selected' : ''}>Uno ya hecho: ${esc(x.name)}</option>`).join('')}</select></label>
    <div class="two"><label>Forma<select id="ecShape">${['Clásico', 'Redondo', 'Con picos', 'Óvalo'].map((n, i) => `<option value="${i}" ${c.crest.shape === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Símbolo<select id="ecSym">${ART.SYMS.map(k => `<option ${c.crest.sym === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <div class="two"><label>Color 1<input type="color" id="ecP" value="${c.kit.p}"></label><label>Color 2<input type="color" id="ecS" value="${c.kit.s}"></label></div><label>Color del borde<input type="color" id="ecC3" value="${c.crest.c3}"></label>
    <button type="button" class="go" id="ecSave">Guardar</button></div></div>`);
  const up = () => { c.crest.real = $('ecReal').value; c.crest.shape = +$('ecShape').value; c.crest.sym = $('ecSym').value; c.kit.p = c.crest.c1 = $('ecP').value; c.kit.s = c.crest.c2 = $('ecS').value; c.crest.c3 = $('ecC3').value; c.kit.socks = c.kit.p; c.kit.shorts = c.kit.s; editClubDlg(); };
  ['ecReal', 'ecShape', 'ecSym', 'ecP', 'ecS', 'ecC3'].forEach(id => { $(id).onchange = up; });
  $('ecSave').onclick = () => { t.kit = c.kit; t.crest = Object.assign({}, c.crest); delete t.crest.txtSet; G.save(); closeDlg(); draft = null; render(); renderPane(); };
}
function onInput(e) {
  const el = e.target, s = S(); if (!s) return;
  if (el.dataset.tac) { const k = el.dataset.tac; if (k === 'form') { s.tac.form = el.value; s.tac.spots = null; const l = G.bestXI(s.club, el.value); s.tac.xi = l.xi; s.tac.subs = l.subs; } else if (['pen', 'fk', 'cor', 'cap'].includes(k)) s.tac[k] = el.value ? +el.value : null; else s.tac[k] = +el.value; G.save(); if (e.type === 'change') render(); return; }
  if (el.dataset.f) { const f = sub.mkt; f[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; if (e.type === 'change' || el.dataset.f !== 'q') { render(); if (el.dataset.f === 'q') { const q = document.querySelector('[data-f="q"]'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); } } return; }
  if (el.dataset.act2 === 'diff') { s.diff = +el.value; G.save(); return render(); }
  if (el.id === 'mgrName') { s.mgr.name = el.value.trim() || 'Míster'; G.save(); }
}

// ---------------------------------------------------------------- mostrar / ocultar y pestaña del menú
function showMgr(newOne) {
  $('menuCard').hidden = true; $('tourCard').hidden = true; $('endCard').hidden = true; $('mgrCard').hidden = false; $('panel').hidden = false; document.body.classList.add('menu');
  $('mgrSim').hidden = false;
  if (!newOne) render();
}
function hideMgr() { $('mgrCard').hidden = true; $('mgrDlg').hidden = true; $('menuCard').hidden = false; renderPane(); }
function renderPane() {
  const el = $('mgrPane'); if (!el) return; const s = G.S || G.load();
  if (!s) { el.innerHTML = `<div class="mgintro"><div><h3>Carrera de manager</h3><p>Crea tu club (nombre, escudo y equipación) o coge uno real, y empieza en <b>Segunda División</b>. Ficha jugadores, gestiona el dinero, los sueldos y las instalaciones, cumple los objetivos de la directiva y asciende a Primera para jugar la Copa, la Champions y la Europa League. Las temporadas se encadenan: los jugadores envejecen, se retiran y salen nuevos talentos de la cantera.</p>
    <ul class="mglist"><li>Jugadores con POR, DEF, MED y DEL, edad, nacionalidad, potencial, valor, pierna buena, altura y posición</li><li>Mercado con IA que también ficha, ojeadores, cantera, contratos y despidos</li><li>Tácticas con fichas que arrastras, tácticas guardadas y lanzadores</li><li>Tienda con ofertas, ruleta de recompensas y armario del entrenador</li><li>Premios anuales, Salón de la Fama e historia</li></ul>
    <button type="button" class="go" id="mgrNewBtn">Nueva carrera</button></div>${avatar(defLook(), 160)}</div>`; $('mgrNewBtn').onclick = newCareer; return; }
  const t = G.T(s.club);
  el.innerHTML = `<div class="mgintro has"><img src="${crest(s.club, 96)}" alt="" width="96" height="96"><div><h3>${esc(t.name)}</h3><p>${esc(s.mgr.name)} · ${t.div === 1 ? 'Primera División' : 'Segunda División'} · Temporada ${s.year}/${String(s.year + 1).slice(2)} · ${s.pre ? 'pretemporada' : esc(G.evName(s.cal[s.ci]))}</p><p>💶 ${money(s.money)} · 🪙 ${s.cr} · ${s.mgr.trophies.length} títulos${s.fired ? ' · <b class="bad">Despedido: busca club</b>' : ''}</p>
    <div class="btns"><button type="button" class="go" id="mgrGoBtn">Continuar carrera</button><button type="button" id="mgrNewBtn">Nueva carrera</button></div></div>${avatar(s.mgr.look, 120)}</div>`;
  $('mgrGoBtn').onclick = () => { tab = 'inicio'; showMgr(); };
  $('mgrNewBtn').onclick = () => { if (confirm('¿Empezar una carrera nueva? Se borrará la actual.')) { G.wipe(); newCareer(); } };
  renderAccount();
}
// estadísticas del club en la pestaña Cuenta
function renderAccount() {
  const el = $('acMgr'); if (!el) return; const s = G.S;
  if (!s) { el.innerHTML = '<p class="hint">Empieza una carrera en la pestaña Manager para ver aquí las estadísticas de tu club.</p>'; return; }
  const t = G.T(s.club), sq = G.squad(s.club), top = sq.slice().sort((a, b) => ovr(b) - ovr(a))[0], gl = sq.slice().sort((a, b) => b.tg - a.tg)[0];
  el.innerHTML = `<div class="acmgr"><img src="${crest(s.club, 72)}" alt="" width="60" height="60"><div><b>${esc(t.name)}</b><small>${t.div === 1 ? 'Primera' : 'Segunda'} · ${s.year}/${String(s.year + 1).slice(2)} · ${s.mgr.seasons} temporadas</small></div></div>
    <div class="acstats"><div><b>${s.mgr.pj}</b><small>Partidos</small></div><div><b>${s.mgr.w}</b><small>Victorias</small></div><div><b>${s.mgr.d}</b><small>Empates</small></div><div><b>${s.mgr.l}</b><small>Derrotas</small></div><div><b>${s.mgr.trophies.length}</b><small>Títulos</small></div><div><b>${G.teamRating(s.club)}</b><small>Media del equipo</small></div><div><b>${money(s.money)}</b><small>Dinero</small></div><div><b>${s.cr}</b><small>Créditos</small></div></div>
    <p class="hint">Esta temporada: ${s.rec.w}-${s.rec.d}-${s.rec.l}, ${s.rec.gf} goles a favor y ${s.rec.ga} en contra.${top ? ` Mejor jugador: ${esc(top.n)} (${ovr(top)}).` : ''}${gl && gl.tg ? ` Máximo goleador: ${esc(gl.n)} (${gl.tg}).` : ''}</p>`;
}

function init() {
  G.load();
  const card = $('mgrCard');
  card.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && card.contains(el)) return act(el, e); const row = e.target.closest('[data-pid]'); if (row && !e.target.closest('button') && !e.target.closest('.tok,.btok')) return playerDlg(+row.dataset.pid); const th = e.target.closest('th[data-s]'); if (th) { sort = { k: th.dataset.s, d: sort.k === th.dataset.s ? -sort.d : 1 }; render(); } });
  card.addEventListener('keydown', e => { if (e.key === 'Enter') { const row = e.target.closest('tr[data-pid]'); if (row) playerDlg(+row.dataset.pid); } });
  card.addEventListener('input', onInput); card.addEventListener('change', onInput);
  $('mgrDlg').addEventListener('click', e => { if (e.target === $('mgrDlg')) return closeDlg(); const el = e.target.closest('[data-act]'); if (el) act(el, e); });
  $('mgrDlgClose').onclick = closeDlg;
  $('mgrMenu').onclick = hideMgr;
  $('mgrSim').onclick = simulate;
  $('mgrPlay').onclick = play3D;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('mgrDlg').hidden) closeDlg(); });
  G.on(() => { if (!$('mgrCard').hidden && !draft) header(); });
  renderPane();
  const tabBtn = document.querySelector('.hubtabs [data-tab="cuenta"]'); if (tabBtn) tabBtn.addEventListener('click', renderAccount);
  const mb = document.querySelector('.hubtabs [data-tab="manager"]'); if (mb) mb.addEventListener('click', renderPane);
}
window.MGRUI = { show: showMgr, hide: hideMgr, renderPane, avatar, newCareer };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
