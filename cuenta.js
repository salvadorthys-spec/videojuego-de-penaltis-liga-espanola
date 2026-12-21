// Cuenta del jugador, amigos, retos y notificaciones.
// La cuenta vive en este dispositivo (localStorage). Amigos y retos viajan de dispositivo a dispositivo
// con la misma conexión del modo online (PeerJS): cada cuenta se anuncia como "parada-u-<código>" mientras
// el juego está abierto, y los amigos se mandan mensajes directos (perfil, reto, respuesta con código).
(() => {
'use strict';
const C = window.PARADA_CORE, $ = id => document.getElementById(id), esc = C.esc;
const TEAMS = C.D.teams, TEAM = id => TEAMS.find(t => t.id === id) || (acc && acc.club === id && acc.clubT) || TEAMS[0];
// club propio del modo manager: se manda a los amigos para que vean su escudo y sus colores
const cleanClub = t => { try { if (!t || typeof t !== 'object' || !t.kit) return undefined; const k = t.kit, col = v => /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : '#888888'; return { id: 'usr', name: String(t.name || 'Club').slice(0, 26), short: String(t.short || 'CLB').slice(0, 3), kit: { p: col(k.p), s: col(k.s), pat: String(k.pat || 'plain').slice(0, 10), shorts: col(k.shorts || k.s), socks: col(k.socks || k.p), num: col(k.num || '#ffffff') }, crest: t.crest && typeof t.crest === 'object' ? JSON.parse(JSON.stringify(t.crest).slice(0, 400)) : undefined }; } catch (e) { return undefined; } };
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const K_ACC = 'parada-cuenta', K_FR = 'parada-amigos', K_NT = 'parada-notif', K_OUT = 'parada-salida';
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const now = () => Date.now();
const fmtDate = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const ago = t => { const s = (now() - t) / 1000; return s < 60 ? 'ahora' : s < 3600 ? `hace ${Math.floor(s / 60)} min` : s < 86400 ? `hace ${Math.floor(s / 3600)} h` : fmtDate(t); };

let acc = load(K_ACC, null), friends = load(K_FR, {}), notifs = load(K_NT, []), outbox = load(K_OUT, []);
const blankStats = () => ({ pj: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, saves: 0, titles: 0, cs: 0, streak: 0, best: 0, hat: 0,
  modes: { partido: { pj: 0, w: 0, gf: 0 }, portero: { pj: 0, w: 0, saves: 0 }, tanda: { pj: 0, w: 0, gf: 0 }, online: { pj: 0, w: 0, d: 0, l: 0 } } });

// ---------------------------------------------------------------- nivel, media y logros
const lvlOf = xp => Math.min(99, Math.floor(Math.sqrt((xp || 0) / 60)) + 1);
const lvlXp = l => (l - 1) * (l - 1) * 60;
function mediaOf(p) { const s = p.stats || blankStats(), wr = s.pj ? s.w / s.pj : 0; return Math.max(50, Math.min(99, Math.round(52 + lvlOf(p.xp) * 1.6 + wr * 18 + Math.min(s.titles, 8) * 1.5))); }
let LX = (() => { try { return JSON.parse(localStorage.getItem('parada-logx')) || {}; } catch (e) { return {}; } })();
const mg = () => window.MGR && MGR.S, mgT = re => { const s = mg(); return !!s && (s.mgr.trophies || []).some(t => re.test(t.t)); };
const ACH = [
  ['debut', 'Debut', 'Juega tu primer partido', s => s.pj >= 1],
  ['win1', 'Primera victoria', 'Gana un partido', s => s.w >= 1],
  ['racha', 'Racha', 'Gana 3 partidos seguidos', s => s.best >= 3],
  ['gol25', 'Goleador', 'Marca 25 goles', s => s.gf >= 25],
  ['hat', 'Hat-trick', 'Marca 3 goles en un partido', s => s.hat >= 1],
  ['muro', 'El Muro', 'Para 10 penaltis', s => s.saves >= 10],
  ['cero', 'Portería a cero', 'Gana sin encajar ningún gol', s => s.cs >= 1],
  ['campeon', 'Campeón', 'Gana una final o un torneo', s => s.titles >= 1],
  ['leyenda', 'Leyenda', 'Gana en dificultad Leyenda', (s, a) => !!a.legend],
  ['online', 'Conectado', 'Juega un partido online', s => s.modes.online.pj >= 1],
  ['rey', 'Rey del online', 'Gana 5 partidos online', s => s.modes.online.w >= 5],
  ['amigos', 'Vestuario', 'Ten 3 amigos', (s, a, nf) => nf >= 3],
  ['veterano', 'Veterano', 'Juega 25 partidos', s => s.pj >= 25],
  ['cara', 'Con cara', 'Pon una foto de perfil', (s, a) => !!a.photo],
  ['copa', 'Campeón con amigos', 'Gana un torneo online con tus amigos', (s, a) => (a.trophies || []).length >= 1],
  ['dinastia', 'Dinastía', 'Gana 3 torneos online con amigos', (s, a) => (a.trophies || []).length >= 3],
  ['bici', 'Acróbata', 'Remata de chilena en un partido', (s, a, n, x) => (x.bici || 0) >= 1],
  ['chip', 'Sombrero', 'Tira una vaselina por encima del portero', (s, a, n, x) => (x.chip || 0) >= 1],
  ['rosca', 'Con efecto', 'Tira 5 disparos con rosca', (s, a, n, x) => (x.rosca || 0) >= 5],
  ['lluvia', 'Bajo la tormenta', 'Gana un partido 3D con lluvia o nieve', (s, a, n, x) => (x.lluvia || 0) >= 1],
  ['manos', 'Manos de acero', 'Para 50 penaltis', s => s.saves >= 50],
  ['canon', 'Cañonero', 'Marca 100 goles', s => s.gf >= 100],
  ['ascenso', 'Ascenso', 'Sube a Primera en el modo manager', () => mgT(/Ascenso/)],
  ['ligam', 'Campeón de Liga', 'Gana la Liga de Primera como manager', () => mgT(/Liga de Primera/)],
  ['europa', 'Noche europea', 'Gana una copa europea como manager', () => mgT(/Champions|Europa League|Conference/)],
  ['banq', 'Banquillo eterno', 'Completa 5 temporadas como manager', () => !!mg() && (mg().mgr.hist || []).length >= 5],
  ['fichador', 'Fichador', 'Ficha 10 jugadores en el modo manager', (s, a, n, x) => (x.m_sign || 0) >= 10],
  ['sobres', 'Coleccionista', 'Abre 10 sobres en la tienda', (s, a, n, x) => (x.m_pack || 0) >= 10],
  ['psico', 'Psicólogo', 'Habla 20 veces con tus jugadores', (s, a, n, x) => (x.m_talk || 0) >= 20],
  ['oro', 'Rango Oro', 'Llega a Oro en el modo competitivo', () => !!window.RANKED && RANKED.R.best >= 700],
  ['diamante', 'Diamante', 'Llega a Diamante en el modo competitivo', () => !!window.RANKED && RANKED.R.best >= 1800],
  ['nube', 'En la nube', 'Guarda tu partida en la nube', (s, a, n, x) => (x.nube || 0) >= 1],
  ['mundial', 'Top mundial', 'Sal en la clasificación mundial', (s, a, n, x) => (x.top50 || 0) >= 1],
  ['reto', 'Reto cumplido', 'Juega un reto diario', (s, a, n, x) => (x.reto || 0) >= 1],
  ['reto7', 'Constante', 'Juega 7 retos diarios', (s, a, n, x) => (x.reto || 0) >= 7],
  ['ligaam', 'Liga de amigos', 'Juega un partido de una liga entre amigos', (s, a, n, x) => (x.liga || 0) >= 1],
  ['app', 'Instalada', 'Instala PARADA como app en tu móvil u ordenador', (s, a, n, x) => (x.app || 0) >= 1],
  ['tuto', 'Alumno aplicado', 'Completa el tutorial interactivo', (s, a, n, x) => (x.tuto || 0) >= 1],
  ['entreno', 'Horas extra', 'Completa 5 entrenamientos', (s, a, n, x) => (x.entreno || 0) >= 5],
  ['pro', 'Mi carrera', 'Juega un partido en el modo Carrera de jugador', (s, a, n, x) => (x.pro || 0) >= 1],
  ['prohat', 'Estrella', 'Marca un hat-trick en tu carrera de jugador', (s, a, n, x) => (x.prohat || 0) >= 1],
  ['tempo', 'Temporada online', 'Llega a la división Oro en una temporada online', (s, a, n, x) => (x.tempo || 0) >= 1],
  ['clubon', 'Compañeros', 'Únete a un club de jugadores', (s, a, n, x) => (x.clubon || 0) >= 1],
  ['mercado', 'Negociante', 'Compra o vende un jugador en el mercado entre amigos', (s, a, n, x) => (x.mercado || 0) >= 1]
];
const ACH_ICON = { bici: '🤸', chip: '🎩', rosca: '🌀', lluvia: '🌧️', manos: '🧤', canon: '💥', ascenso: '📈', ligam: '🏆', europa: '🌍', banq: '🪑', fichador: '✍️', sobres: '🃏', psico: '🗣️', oro: '🥇', diamante: '💎', nube: '☁️', mundial: '🌐', reto: '📅', reto7: '🗓️', ligaam: '🤝', app: '📲', tuto: '🎓', entreno: '🏋️', pro: '🧑', prohat: '🌟', tempo: '📆', clubon: '🛡️', mercado: '💱', debut: '⚽', win1: '🏅', racha: '🔥', gol25: '🎯', hat: '🎩', muro: '🧤', cero: '🛡️', campeon: '🏆', leyenda: '👑', online: '📡', rey: '🥇', amigos: '🤝', veterano: '⭐', cara: '📸', copa: '🏆', dinastia: '👑' };
function checkAch(silent) {
  if (!acc) return;
  acc.ach = acc.ach || {}; const nf = Object.keys(friends).length;
  for (const [id, name, desc, f] of ACH) if (!acc.ach[id] && (() => { try { return f(acc.stats, acc, nf, LX); } catch (e) { return false; } })()) {
    acc.ach[id] = now();
    if (!silent) { const s = mg(); if (s) { s.cr += 50; if (MGR.save) MGR.save(); } C.toast(`Logro desbloqueado: ${ACH_ICON[id]} ${name}${s ? ' · +50 🪙' : ''}`); notify({ type: 'ach', ach: id }); if (window.VIB) VIB(40); }
  }
  save(K_ACC, acc);
}

// ---------------------------------------------------------------- avatar
function initialsAv(name, club) {
  const t = TEAM(club), ini = (name || '?').replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const fg = /^#(f|e|d)/i.test(t.kit.p) ? '#0b1018' : '#ffffff';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.kit.p}"/><stop offset="1" stop-color="${t.kit.s}"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><text x="48" y="60" font-family="Impact,Anton,sans-serif" font-size="40" text-anchor="middle" fill="${fg}">${esc(ini)}</text></svg>`);
}
const avOf = p => p && p.photo ? p.photo : initialsAv(p && p.user, p && p.club);
function readPhoto(file) {
  return new Promise((ok, ko) => {
    if (!file || !/^image\//.test(file.type)) return ko(new Error('Elige una imagen.'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(img.width, img.height);
      x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8)); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('No se pudo leer esa imagen.')); };
    img.src = url;
  });
}

// ---------------------------------------------------------------- perfil público y tarjeta
const pub = () => acc && { id: acc.id, user: acc.user, club: acc.club, num: acc.num, photo: acc.photo || null, created: acc.created, xp: acc.xp, stats: acc.stats, ach: Object.keys(acc.ach || {}), trophies: (acc.trophies || []).slice(-50), coach: !!acc.coach, clubT: acc.clubT || undefined, rk: window.RANKED ? { rp: RANKED.R.rp } : undefined, mg: (() => { try { const m = window.MGR && MGR.S && MGR.S.club && MGR.teamObj(MGR.S.club); return m ? { club: m.name, div: m.div, y: MGR.S.year } : undefined; } catch (e) { return undefined; } })() };
function cardHTML(p, opts = {}) {
  const t = (p.clubT && p.club === 'usr' ? p.clubT : null) || TEAM(p.club), s = p.stats || blankStats(), lv = lvlOf(p.xp), nx = lvlXp(lv + 1), cur = lvlXp(lv), pct = lv >= 99 ? 100 : Math.round(((p.xp || 0) - cur) / (nx - cur) * 100);
  return `<div class="pcard" style="--k1:${t.kit.p};--k2:${t.kit.s}">
    <div class="pc-top"><div class="pc-med"><b>${mediaOf(p)}</b><span>MED</span><img src="${C.ART.crestURL(t, 64)}" alt="${esc(t.name)}" width="34" height="34"></div>
    <img class="pc-av" src="${avOf(p)}" alt="" width="120" height="120"></div>
    <div class="pc-name">${esc(p.user)}${opts.online != null ? `<i class="dot ${opts.online ? 'on' : ''}" title="${opts.online ? 'Conectado' : 'Sin conexión'}"></i>` : ''}</div>
    <div class="pc-club">${p.coach ? `Entrenador del ${esc(t.name)}` : `${esc(t.name)} · #${esc(p.num || 1)}`}</div>
    <div class="pc-lv"><span>Nivel ${lv}</span><i><em style="width:${pct}%"></em></i></div>
    <div class="pc-st"><div><b>${s.pj}</b>PJ</div><div><b>${s.w}</b>VIC</div><div><b>${s.gf}</b>GOL</div><div><b>${s.saves}</b>PAR</div><div><b>${s.titles}</b>TIT</div><div><b>${s.modes.online.pj}</b>ONL</div></div>
    <div class="pc-id">Código ${esc(p.id)}${p.created ? ' · desde ' + fmtDate(p.created) : ''}</div>
  </div>`;
}
function statsHTML(s) {
  const pct = s.pj ? Math.round(s.w / s.pj * 100) : 0, o = s.modes.online;
  const T = [[s.pj, 'Partidos'], [s.w, 'Victorias'], [s.d, 'Empates'], [s.l, 'Derrotas'], [pct + '%', 'De victorias'], [s.gf, 'Goles a favor'], [s.ga, 'Goles en contra'], [s.saves, 'Penaltis parados'], [s.titles, 'Títulos'], [s.cs, 'Porterías a cero'], [s.best, 'Mejor racha'], [`${o.w}-${o.d}-${o.l}`, 'Online (V-E-D)']];
  return T.map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`).join('');
}
function modesHTML(s) {
  const m = s.modes;
  return `<div><b>Partido</b><span>${m.partido.pj} jugados · ${m.partido.w} ganados · ${m.partido.gf} goles</span></div>
    <div><b>Portero</b><span>${m.portero.pj} jugados · ${m.portero.w} ganados · ${m.portero.saves} paradas</span></div>
    <div><b>Tanda completa</b><span>${m.tanda.pj} jugados · ${m.tanda.w} ganados · ${m.tanda.gf} penaltis marcados</span></div>
    <div><b>Online</b><span>${m.online.pj} jugados · ${m.online.w} ganados · ${m.online.d} empatados · ${m.online.l} perdidos</span></div>`;
}
function achHTML(have) {
  const set = new Set(Array.isArray(have) ? have : Object.keys(have || {}));
  return ACH.map(([id, name, desc]) => `<div class="ach ${set.has(id) ? 'got' : ''}" title="${esc(desc)}"><i>${ACH_ICON[id]}</i><b>${esc(name)}</b><span>${esc(desc)}</span></div>`).join('');
}

// ---------------------------------------------------------------- registrar resultados
function record(r) {
  if (!acc) return;
  const s = acc.stats, res = r.res || (r.gf > r.ga ? 'w' : r.gf < r.ga ? 'l' : 'd'), gf = r.gf | 0, ga = r.ga | 0;
  s.pj++; s[res]++; s.gf += gf; s.ga += ga; s.saves += r.saves | 0;
  if (res === 'w') { s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
  if (r.mode === 'partido' && ga === 0 && res === 'w') s.cs++;
  if ((r.mode === 'partido' || r.mode === 'online') && gf >= 3) s.hat++;
  if (r.title) s.titles++;
  const m = s.modes[r.mode] || (s.modes[r.mode] = { pj: 0, w: 0 }); m.pj++; if (res === 'w') m.w++;
  if (r.mode === 'online') { if (res === 'd') m.d++; if (res === 'l') m.l++; }
  if (m.gf != null) m.gf += gf; if (m.saves != null) m.saves += r.saves | 0;
  if (res === 'w' && r.diff === 2 && r.mode !== 'online') acc.legend = true;
  const xp = (res === 'w' ? 120 : res === 'd' ? 60 : 30) + gf * 15 + (r.saves | 0) * 20 + (r.title ? 300 : 0) + (r.mode === 'online' ? 50 : 0);
  const lv0 = lvlOf(acc.xp); acc.xp = (acc.xp || 0) + xp;
  if (r.vs && friends[r.vs]) { const f = friends[r.vs]; f.rec = f.rec || { w: 0, d: 0, l: 0 }; f.rec[res]++; f.last = now(); save(K_FR, friends); }
  save(K_ACC, acc); checkAch();
  setTimeout(() => C.toast(lvlOf(acc.xp) > lv0 ? `¡Subes a nivel ${lvlOf(acc.xp)}! (+${xp} XP)` : `+${xp} XP para tu cuenta`), 3600);
  render();
}
function trophy(t) {
  if (!acc) return; acc.trophies = acc.trophies || [];
  if (acc.trophies.some(x => x.tid === t.tid)) return;
  acc.trophies.push({ tid: t.tid, n: t.n, team: t.team, d: now() }); acc.stats.titles++; acc.xp = (acc.xp || 0) + 500;
  save(K_ACC, acc); checkAch(); render(); C.toast(`🏆 ¡Has ganado «${t.n}»! El trofeo ya está en tu cuenta.`);
}
function title() { if (acc) { acc.stats.titles++; acc.xp = (acc.xp || 0) + 300; save(K_ACC, acc); checkAch(); render(); } return false; }

// ---------------------------------------------------------------- amigos
function upsertFriend(p, how) {
  if (!p || !p.id || !acc || p.id === acc.id || !/^[A-Z0-9]{8}$/.test(p.id)) return null;
  const isNew = !friends[p.id], f = friends[p.id] || (friends[p.id] = { rec: { w: 0, d: 0, l: 0 }, added: now() });
  Object.assign(f, { id: p.id, user: String(p.user || 'Jugador').slice(0, 16), club: p.club, num: p.num, coach: !!p.coach, clubT: p.club === 'usr' ? cleanClub(p.clubT) : undefined, photo: typeof p.photo === 'string' && p.photo.startsWith('data:image/') && p.photo.length < 60000 ? p.photo : null, created: p.created, xp: +p.xp || 0, stats: p.stats && p.stats.modes ? p.stats : blankStats(), ach: Array.isArray(p.ach) ? p.ach.slice(0, 40) : [], trophies: Array.isArray(p.trophies) ? p.trophies.slice(-50).map(t => ({ tid: String(t.tid || '').slice(0, 20), n: String(t.n || '').slice(0, 40), team: String(t.team || '').slice(0, 8), d: +t.d || 0 })) : [], seen: now() });
  if (how === 'played') f.last = now();
  save(K_FR, friends); if (isNew) checkAch(); renderFriends();
  return { f, isNew };
}
function met(p) { const r = upsertFriend(p, 'played'); if (r && r.isNew) C.toast(`${r.f.user} se ha añadido a tus amigos`); }

// ---------------------------------------------------------------- notificaciones
function notify(n) { n.id = n.id || Math.random().toString(36).slice(2); n.t = n.t || now(); n.read = false; notifs.unshift(n); notifs = notifs.slice(0, 60); save(K_NT, notifs); renderBell(); if (!$('notif').hidden) renderNotifs(); return n; }
function renderBell() { const n = notifs.filter(x => !x.read).length, b = $('bellN'); if (!b) return; b.hidden = !n; b.textContent = n > 9 ? '9+' : n; }
function fromHTML(f) { return `<img src="${avOf(f)}" alt="" width="40" height="40"><b>${esc(f ? f.user : 'Alguien')}</b>`; }
function renderNotifs() {
  const L = $('notifList');
  if (!notifs.length) { L.innerHTML = '<p class="hint ntempty">No tienes notificaciones. Aquí verás los retos de tus amigos, sus respuestas y tus logros.</p>'; return; }
  L.innerHTML = notifs.map(n => {
    const f = n.from && (friends[n.from.id] || n.from), when = `<time>${ago(n.t)}</time>`;
    if (NT[n.type]) return NT[n.type].html(n, f, when, fromHTML);
    if (n.type === 'challenge') {
      const live = n.state === 'pending' && now() - n.t < 15 * 60000;
      return `<div class="nt ${n.read ? '' : 'new'}" data-id="${n.id}"><div class="ntw">${fromHTML(f)}<span>${n.tm ? `te reta a jugar vuestro partido del torneo <b>${esc(n.tm.name)}</b>.` : 'te ha retado a un partido online.'} ${when}</span></div>
        ${live ? `<div class="ntb"><button class="go" data-a="accept">Aceptar</button><button data-a="reject">Rechazar</button></div>` : `<em>${n.state === 'accepted' ? 'Aceptado' : n.state === 'rejected' ? 'Rechazado' : 'Caducado'}</em>`}</div>`;
    }
    if (n.type === 'sent') return `<div class="nt" data-id="${n.id}"><div class="ntw">${fromHTML(f)}<span>${n.state === 'waiting' ? 'Reto enviado. Esperando a que tu amigo abra el juego…' : n.state === 'delivered' ? 'Reto recibido. Esperando su respuesta…' : n.state === 'failed' ? 'No se pudo entregar el reto: tu amigo no ha abierto el juego.' : 'Reto respondido.'} ${when}</span></div></div>`;
    if (n.type === 'accepted') return `<div class="nt ${n.read ? '' : 'new'}" data-id="${n.id}"><div class="ntw">${fromHTML(f)}<span>ha aceptado tu reto${n.tm ? ` del torneo <b>${esc(n.tm.name)}</b>` : ''}. ${when}</span></div><div class="ntcode">Código <b>${esc(n.code)}</b></div>
      ${now() - n.t < 15 * 60000 && !n.used ? '<div class="ntb"><button class="go" data-a="join">Jugar ahora</button></div>' : ''}</div>`;
    if (n.type === 'rejected') return `<div class="nt ${n.read ? '' : 'new'}"><div class="ntw">${fromHTML(f)}<span>ha rechazado tu reto. ${when}</span></div></div>`;
    if (n.type === 'friend') return `<div class="nt ${n.read ? '' : 'new'}"><div class="ntw">${fromHTML(f)}<span>te ha añadido como amigo. ${when}</span></div></div>`;
    if (n.type === 'ach') { const a = ACH.find(x => x[0] === n.ach); return `<div class="nt ${n.read ? '' : 'new'}"><div class="ntw"><i class="ntach">${ACH_ICON[n.ach] || '★'}</i><span>Logro desbloqueado: <b>${esc(a ? a[1] : n.ach)}</b>. ${when}</span></div></div>`; }
    return '';
  }).join('');
}
function openNotifs() { $('notif').hidden = false; renderNotifs(); notifs.forEach(n => { n.read = true; }); save(K_NT, notifs); renderBell(); $('notifClose').focus(); }

// ---------------------------------------------------------------- mensajería entre dispositivos (PeerJS)
const PRE = { peer: null, ready: false, dup: false };
async function presence() {
  if (!acc || PRE.peer || !window.PARTIDO || !PARTIDO.net) return;
  try { await PARTIDO.net.loadPeer(); } catch (e) { return; }
  const p = PRE.peer = new window.Peer('parada-u-' + acc.id, PARTIDO.net.PEER_OPT);
  p.on('open', () => { PRE.ready = true; PRE.dup = false; flush(); });
  p.on('connection', c => c.on('open', () => wire(c)));
  p.on('disconnected', () => { PRE.ready = false; setTimeout(() => { if (!p.destroyed) try { p.reconnect(); } catch (e) { } }, 4000); });
  p.on('close', () => { PRE.ready = false; PRE.peer = null; setTimeout(presence, 8000); });
  p.on('error', e => { if (e && e.type === 'unavailable-id') { PRE.dup = true; PRE.ready = false; } else if (e && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) PRE.ready = false; });
}
async function ready(ms) { if (!PRE.peer) presence(); const t0 = now(); while (!PRE.ready && now() - t0 < ms) await new Promise(r => setTimeout(r, 300)); return PRE.ready; }
// una conexión abierta por amigo, reutilizada para todos los mensajes; cada mensaje espera su respuesta
const CONNS = {}, PEND = {};
function wire(c) {
  const id = String(c.peer || '').replace('parada-u-', ''); CONNS[id] = c;
  c.on('data', d => { if (d && d.re && PEND[d.re]) { const f = PEND[d.re]; delete PEND[d.re]; f(d); } else onMsg(d, c); });
  const drop = () => { if (CONNS[id] === c) delete CONNS[id]; };
  c.on('close', drop); c.on('error', drop);
}
function conn(to) {
  const ex = CONNS[to]; if (ex && ex.open) return Promise.resolve(ex);
  return new Promise((ok, ko) => {
    const P = PRE.peer, c = P.connect('parada-u-' + to, { reliable: true }); let done = false;
    const onErr = e => { if (e && e.type === 'peer-unavailable' && String(e.message || '').includes('parada-u-' + to)) fin(new Error('offline')); };
    const fin = err => { if (done) return; done = true; clearTimeout(tm); P.off('error', onErr); if (err) { try { c.close(); } catch (e) { } ko(err); } else ok(c); };
    const tm = setTimeout(() => fin(new Error('timeout')), 45000);
    P.on('error', onErr);
    c.on('open', () => { wire(c); fin(); });
    c.on('error', e => fin(e || new Error('error')));
  });
}
async function send(to, msg) {
  if (!(await ready(20000))) throw new Error('sin conexión');
  const c = await conn(to), rq = Math.random().toString(36).slice(2, 12);
  return new Promise((ok, ko) => {
    const tm = setTimeout(() => { delete PEND[rq]; if (CONNS[to] === c) { delete CONNS[to]; try { c.close(); } catch (e) { } } ko(new Error('timeout')); }, 25000);
    PEND[rq] = d => { clearTimeout(tm); ok(d); };
    try { c.send(Object.assign({}, msg, { rq })); } catch (e) { clearTimeout(tm); delete PEND[rq]; delete CONNS[to]; ko(e); }
  });
}
function queue(to, msg, nid, key, mins) { if (key) outbox = outbox.filter(o => !(o.key === key && o.to === to)); outbox.push({ to, msg, nid, key, until: now() + (mins || 10) * 60000 }); save(K_OUT, outbox); flush(); }
let flushing = false;
async function flush() {
  if (flushing || !PRE.ready || !outbox.length) return; flushing = true;
  const keep = [];
  for (const o of outbox) {
    if (now() > o.until) { setSent(o.nid, 'failed'); continue; }
    try { const d = await send(o.to, o.msg, true); setSent(o.nid, 'delivered'); if (d && d.t === 'profile' && d.p) upsertFriend(d.p); } catch (e) { keep.push(o); }
  }
  outbox = keep; save(K_OUT, outbox); flushing = false;
}
setInterval(flush, 15000);
function setSent(nid, state) { const n = notifs.find(x => x.id === nid); if (n) { n.state = state; save(K_NT, notifs); if (!$('notif').hidden) renderNotifs(); } }
const EXT = {}, NT = {};
function onMsg(d, c) {
  if (!d || !d.t || !acc) return;
  let answered = false; const reply = m => { if (answered) return; answered = true; try { c.send(Object.assign({}, m, { re: d.rq })); } catch (e) { } };
  if (d.t === 'profile?') { reply({ t: 'profile', p: pub() }); if (d.p) upsertFriend(d.p); return; }
  if (EXT[d.t]) { try { EXT[d.t](d, reply, String(c.peer || '').replace('parada-u-', '')); } catch (e) { console.warn(e); } reply({ t: 'ack' }); return; }
  if (d.t === 'friend') { const r = upsertFriend(d.p); reply({ t: 'profile', p: pub() }); if (r && r.isNew) { notify({ type: 'friend', from: { id: r.f.id } }); C.toast(`${r.f.user} te ha añadido como amigo`); } return; }
  if (d.t === 'challenge') {
    const r = upsertFriend(d.p); reply({ t: 'ack' }); if (!r) return;
    if (notifs.some(n => n.type === 'challenge' && n.cid === d.cid)) return;
    const tm = d.tm && typeof d.tm === 'object' ? { tid: String(d.tm.tid).slice(0, 20), fid: String(d.tm.fid).slice(0, 20), name: String(d.tm.name || 'Torneo').slice(0, 40) } : null;
    notify({ type: 'challenge', from: { id: r.f.id }, cid: d.cid, state: 'pending', tm });
    C.toast(tm ? `⚔️ ${r.f.user} quiere jugar vuestro partido de «${tm.name}».` : `⚔️ ${r.f.user} te ha retado a un partido. Míralo en Notificaciones.`); return;
  }
  if (d.t === 'reply') {
    reply({ t: 'ack' }); const r = upsertFriend(d.p); const f = r ? r.f : { user: 'Tu amigo' };
    const sent = notifs.find(n => n.type === 'sent' && n.cid === d.cid); if (sent) sent.state = 'answered';
    if (d.ok && d.code) {
      const sn = notifs.find(x => x.type === 'sent' && x.cid === d.cid), n = notify({ type: 'accepted', from: { id: f.id }, code: String(d.code).slice(0, 4), cid: d.cid, tm: sn && sn.tm || null });
      C.toast(`✅ ${f.user} ha aceptado tu reto. Código: ${n.code}`);
      if (!(window.PARTIDO && PARTIDO.active)) { $('fprof').hidden = true; cur = null; openNotifs(); }
    } else { notify({ type: 'rejected', from: { id: f.id }, cid: d.cid }); C.toast(`❌ ${f.user} ha rechazado tu reto`); }
  }
}
function challenge(f, tm) {
  const cid = Math.random().toString(36).slice(2, 10);
  const n = notify({ type: 'sent', from: { id: f.id }, cid, state: 'waiting', tm: tm || null }); n.read = true; save(K_NT, notifs); renderBell();
  queue(f.id, { t: 'challenge', cid, p: pub(), tm: tm || undefined }, n.id);
}
function answer(n, ok) {
  const f = friends[n.from.id]; if (!f) return;
  if (ok && window.PARTIDO && PARTIDO.active) return C.toast('Termina este partido antes de aceptar el reto.');
  n.state = ok ? 'accepted' : 'rejected'; save(K_NT, notifs); renderNotifs();
  if (!ok) { send(f.id, { t: 'reply', cid: n.cid, ok: false, p: pub() }, true).catch(() => queue(f.id, { t: 'reply', cid: n.cid, ok: false, p: pub() })); return; }
  // quien acepta crea la sala; al que retó le llega el código para unirse
  $('notif').hidden = true; showTab('online');
  if (n.tm && window.TORNEO) TORNEO.prepare(n.tm, f.id); else PARTIDO.net.ctx = null;
  PARTIDO.net.host(code => {
    const m = { t: 'reply', cid: n.cid, ok: true, code, p: pub() };
    send(f.id, m, true).then(() => C.toast(`${f.user} ya tiene el código ${code}. En cuanto entre, empieza el partido.`)).catch(() => { queue(f.id, m); C.toast(`Tu código es ${code}. Se lo mandaremos a ${f.user} en cuanto vuelva a estar conectado.`); });
  });
}

// ---------------------------------------------------------------- pantallas
const showTab = id => { const b = document.querySelector(`.hubtabs [data-tab="${id}"]`); if (b) b.click(); };
function render() {
  if (!acc) return;
  $('meAv').src = avOf(acc); $('myCode').textContent = acc.id.slice(0, 4) + '-' + acc.id.slice(4);
  $('acCard').innerHTML = cardHTML(pub()); { const l = $('acPhoto') && $('acPhoto').closest('label'); if (l) l.style.display = acc.coach ? 'none' : ''; if ($('acEdit')) $('acEdit').textContent = acc.coach ? 'Editar entrenador' : 'Editar perfil'; } $('acStats').innerHTML = statsHTML(acc.stats); $('acModes').innerHTML = modesHTML(acc.stats);
  $('acAch').innerHTML = achHTML(acc.ach); $('acAchN').textContent = `${Object.keys(acc.ach || {}).length} de ${ACH.length}`;
  const tr = (acc.trophies || []).slice().reverse();
  $('acTro').innerHTML = tr.length ? tr.map(t => `<div class="tro"><img src="${C.ART.crestURL(TEAM(t.team), 48)}" alt="" width="36" height="36"><span><b>${esc(t.n)}</b><small>${esc(TEAM(t.team).name)} · ${fmtDate(t.d)}</small></span><i>🏆</i></div>`).join('') : '<p class="hint">Aún no has ganado ningún torneo con amigos. Organiza uno en la pestaña Online.</p>';
}
const online = {};
// temporada: del 1 de julio al 30 de junio
function seasonStart(t = now()) { const d = new Date(t), y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return { from: new Date(y, 6, 1).getTime(), name: `${String(y).slice(2)}/${String(y + 1).slice(2)}` }; }
function renderSeason() {
  const el = $('seasonRank'); if (!el || !acc) return; const S = seasonStart();
  const rows = [pub(), ...Object.values(friends)].map(p => ({ p, tro: (p.trophies || []).filter(t => t.d >= S.from).length, ach: (Array.isArray(p.ach) ? p.ach : Object.keys(p.ach || {})).length, med: mediaOf(p) }))
    .sort((a, b) => b.tro - a.tro || b.ach - a.ach || b.med - a.med);
  $('seasonName').textContent = S.name;
  el.innerHTML = `<table class="rk"><thead><tr><th>#</th><th>Jugador</th><th title="Torneos ganados esta temporada">🏆</th><th>Logros</th><th>Media</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.p.id === acc.id ? 'me' : ''}"><td>${i + 1}</td><td class="pl"><img src="${avOf(r.p)}" alt="" width="28" height="28">${esc(r.p.user)}</td><td><b>${r.tro}</b></td><td>${r.ach}</td><td>${r.med}</td></tr>`).join('')}</tbody></table>`;
}
function renderFriends() {
  renderSeason();
  const L = $('frList'); if (!L) return; const arr = Object.values(friends).sort((a, b) => (b.last || b.added || 0) - (a.last || a.added || 0));
  if (!arr.length) { L.innerHTML = '<p class="hint ntempty">Aún no tienes amigos. Juega un partido online o añade a alguien con su código de amigo.</p>'; return; }
  L.innerHTML = arr.map(f => { const r = f.rec || { w: 0, d: 0, l: 0 }; return `<button type="button" class="fr" data-id="${f.id}"><img src="${avOf(f)}" alt="" width="52" height="52"><i class="dot ${online[f.id] ? 'on' : ''}"></i>
    <span><b>${esc(f.user)}</b><small>Nivel ${lvlOf(f.xp)} · Media ${mediaOf(f)} · ${esc(TEAM(f.club).short || TEAM(f.club).name)}</small><small>Contra ti: ${r.w}V ${r.d}E ${r.l}D${f.last ? ' · último partido ' + ago(f.last) : ''}</small></span><em>Ver perfil ›</em></button>`; }).join('');
}
async function pingFriends() {
  for (const f of Object.values(friends)) {
    try { const d = await send(f.id, { t: 'profile?', p: pub() }, true); online[f.id] = true; if (d && d.p) upsertFriend(d.p); } catch (e) { online[f.id] = false; }
    renderFriends();
  }
}
let cur = null;
function openFriend(id) {
  const f = friends[id]; if (!f) return; cur = id;
  const body = () => { const g = friends[id], r = g.rec || { w: 0, d: 0, l: 0 };
    $('fpBody').innerHTML = `${cardHTML(g, { online: online[id] })}<div class="fpvs"><b>${r.w}</b> victorias · <b>${r.d}</b> empates · <b>${r.l}</b> derrotas contra ${esc(g.user)}</div>
      <details class="fpmore"><summary>Estadísticas y logros</summary><div class="acstats">${statsHTML(g.stats)}</div><div class="acach">${achHTML(g.ach)}</div></details>`; };
  body(); $('fpMsg').textContent = ''; $('fprof').hidden = false; $('fpChal').focus();
  send(id, { t: 'profile?', p: pub() }, true).then(d => { online[id] = true; if (d && d.p) upsertFriend(d.p); if (cur === id) body(); renderFriends(); })
    .catch(() => { online[id] = false; if (cur === id) { body(); $('fpMsg').textContent = `${friends[id].user} no tiene el juego abierto ahora. Puedes retarle igual: le llegará cuando lo abra en los próximos 10 minutos.`; } renderFriends(); });
}

// ---------------------------------------------------------------- crear / editar cuenta
let draftPhoto = null, editing = false;
function fillClubs() {
  const by = (a, b) => a.name.localeCompare(b.name, 'es'), opt = t => `<option value="${t.id}">${esc(t.name)}</option>`;
  const cl = TEAMS.filter(t => !t.id.startsWith('n_')).sort(by), na = TEAMS.filter(t => t.id.startsWith('n_')).sort(by);
  $('acctClub').innerHTML = `<optgroup label="Clubes">${cl.map(opt).join('')}</optgroup>` + (na.length ? `<optgroup label="Selecciones">${na.map(opt).join('')}</optgroup>` : '');
}
function acctPreview() { $('acctAv').src = draftPhoto || initialsAv($('acctUser').value || '?', $('acctClub').value); $('acctNoPh').hidden = !draftPhoto; }
function openAcct(edit) {
  editing = !!edit; fillClubs();
  $('acctTitle').innerHTML = edit ? 'Editar <b>perfil</b>' : 'Crea tu <b>cuenta</b>';
  $('acctSub').textContent = edit ? 'Cambia tu nombre, tu equipo favorito, tu dorsal o tu foto.' : 'Para empezar a jugar necesitas un perfil. Se guarda en este dispositivo: no hace falta correo ni contraseña.';
  $('acctGo').textContent = edit ? 'Guardar' : 'Crear cuenta'; $('acctCancel').hidden = !edit;
  draftPhoto = edit && acc.photo || null;
  $('acctUser').value = edit ? acc.user : ''; $('acctNum').value = edit ? acc.num : 1;
  $('acctClub').value = edit ? acc.club : ($('selMy') && $('selMy').value) || TEAMS[0].id;
  $('acctErr').textContent = ''; acctPreview(); $('acct').hidden = false; setTimeout(() => $('acctUser').focus(), 50);
}
function submitAcct(ev) {
  ev.preventDefault();
  const user = $('acctUser').value.trim().replace(/\s+/g, ' '), num = Math.max(1, Math.min(99, parseInt($('acctNum').value, 10) || 1)), club = $('acctClub').value || TEAMS[0].id;
  if (user.length < 3) return $('acctErr').textContent = 'El nombre de usuario necesita al menos 3 caracteres.';
  if (!/^[A-Za-z0-9_.\- ÁÉÍÓÚÜÑáéíóúüñ]+$/.test(user)) return $('acctErr').textContent = 'Usa solo letras, números, espacios, puntos, guiones o guiones bajos.';
  if (!editing) {
    const id = Array.from({ length: 8 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
    acc = { id, user, club, num, photo: draftPhoto, created: now(), xp: 0, stats: blankStats(), ach: {} };
  } else Object.assign(acc, { user, club, num, photo: draftPhoto });
  acc.photo = draftPhoto; acc.ach = acc.ach || {};
  if (!save(K_ACC, acc)) { acc.photo = null; save(K_ACC, acc); $('acctErr').textContent = 'La foto es demasiado grande para guardarla; se ha quitado.'; }
  // el equipo favorito pasa a ser "tu equipo" del menú
  const my = $('selMy'); if (my && my.value !== club && [...my.options].some(o => o.value === club)) { my.value = club; my.dispatchEvent(new Event('change')); }
  $('acct').hidden = true; checkAch(); render(); renderFriends(); renderBell();
  if (!editing) { C.toast(`¡Bienvenido, ${acc.user}! Tu cuenta está lista.`); presence(); }
}

// ---------------------------------------------------------------- la cuenta es la del entrenador del modo manager
function coachAccount(o) {
  const isNew = !acc;
  if (isNew) { const id = Array.from({ length: 8 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); acc = { id, user: o.user, club: o.club, num: 1, photo: o.photo, created: now(), xp: 0, stats: blankStats(), ach: {} }; }
  Object.assign(acc, { user: o.user, club: o.club, photo: o.photo || acc.photo, coach: true, clubT: o.clubT ? cleanClub(o.clubT) : undefined });
  if (!save(K_ACC, acc)) { acc.photo = null; save(K_ACC, acc); }
  checkAch(); render(); renderFriends(); renderBell();
  if (isNew) { C.toast(`¡Bienvenido, míster ${acc.user}!`); presence(); }
}
const validUser = u => u.length >= 3 && /^[A-Za-z0-9_.\- ÁÉÍÓÚÜÑáéíóúüñ]+$/.test(u);

// ---------------------------------------------------------------- arranque
function init() {
  $('acctForm').addEventListener('submit', submitAcct);
  $('acctUser').addEventListener('input', acctPreview); $('acctClub').addEventListener('change', acctPreview);
  $('acctPhoto').addEventListener('change', e => readPhoto(e.target.files[0]).then(u => { draftPhoto = u; acctPreview(); }).catch(er => { $('acctErr').textContent = er.message; }).finally(() => { e.target.value = ''; }));
  $('acctNoPh').onclick = () => { draftPhoto = null; acctPreview(); };
  $('acctCancel').onclick = () => { $('acct').hidden = true; };
  $('acPhoto').addEventListener('change', e => readPhoto(e.target.files[0]).then(u => { acc.photo = u; if (!save(K_ACC, acc)) { acc.photo = null; C.toast('La foto es demasiado grande.'); } checkAch(); render(); }).catch(er => C.toast(er.message)).finally(() => { e.target.value = ''; }));
  $('acEdit').onclick = () => { if (acc && acc.coach && window.MGRUI && MGRUI.openCoach()) return; openAcct(true); };
  $('meBtn').onclick = () => showTab('cuenta');
  $('bell').onclick = openNotifs; $('notifClose').onclick = () => { $('notif').hidden = true; };
  $('notif').addEventListener('click', e => { if (e.target === $('notif')) $('notif').hidden = true; });
  $('notifList').addEventListener('click', e => {
    const b = e.target.closest('button[data-a]'); if (!b) return; const n = notifs.find(x => x.id === b.closest('.nt').dataset.id); if (!n) return;
    if (b.dataset.a === 'accept') answer(n, true); else if (b.dataset.a === 'reject') answer(n, false);
    else if (b.dataset.a === 'join') { if (window.PARTIDO && PARTIDO.active) return C.toast('Termina este partido primero.'); n.used = true; save(K_NT, notifs); $('notif').hidden = true; showTab('online'); PARTIDO.net.ctx = n.tm || null; PARTIDO.net.join(n.code); }
    else if (NT[n.type] && NT[n.type].act) { NT[n.type].act(n, b.dataset.a); save(K_NT, notifs); renderNotifs(); }
  });
  $('frList').addEventListener('click', e => { const b = e.target.closest('.fr'); if (b) openFriend(b.dataset.id); });
  $('fpClose').onclick = () => { $('fprof').hidden = true; cur = null; };
  $('fprof').addEventListener('click', e => { if (e.target === $('fprof')) { $('fprof').hidden = true; cur = null; } });
  $('fpChal').onclick = () => { const f = friends[cur]; if (!f) return; challenge(f); $('fpMsg').textContent = online[cur] ? `Reto enviado a ${f.user}. Te avisaremos en Notificaciones cuando responda.` : `Reto enviado. Le llegará a ${f.user} cuando abra el juego (lo intentamos durante 10 minutos).`; };
  $('fpDel').onclick = () => { const f = friends[cur]; if (!f || !confirm(`¿Quitar a ${f.user} de tus amigos?`)) return; delete friends[cur]; save(K_FR, friends); $('fprof').hidden = true; cur = null; renderFriends(); };
  const addFriend = () => {
    const code = ($('frIn').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) return $('frMsg').textContent = 'El código de amigo tiene 8 letras y números (por ejemplo, AB12-CD34).';
    if (acc && code === acc.id) return $('frMsg').textContent = 'Ese es tu propio código.';
    $('frMsg').textContent = 'Buscando a tu amigo… (puede tardar unos segundos)';
    send(code, { t: 'friend', p: pub() }, true).then(d => { const r = upsertFriend(d && d.p); online[code] = true; $('frMsg').textContent = r ? `${r.f.user} ya es tu amigo.` : 'No se pudo añadir.'; $('frIn').value = ''; renderFriends(); })
      .catch(() => { queue(code, { t: 'friend', p: pub() }, null, 'fr-' + code); $('frIn').value = ''; $('frMsg').textContent = 'Tu amigo no está conectado ahora mismo. Le mandaremos la solicitud en cuanto abra el juego (lo intentamos durante 10 minutos) y aparecerá aquí.'; });
  };
  $('frAddBtn').onclick = addFriend; $('frIn').addEventListener('keydown', e => { if (e.key === 'Enter') addFriend(); });
  document.querySelector('.hubtabs [data-tab="amigos"]').addEventListener('click', () => { renderFriends(); pingFriends(); });
  document.querySelector('.hubtabs [data-tab="cuenta"]').addEventListener('click', render);
  addEventListener('keydown', e => { if (e.key === 'Escape') for (const id of ['notif', 'fprof']) if (!$(id).hidden) { $(id).hidden = true; e.stopImmediatePropagation(); } }, true);
  // cuentas creadas antes: completar campos que falten
  if (acc) { acc.stats = Object.assign(blankStats(), acc.stats || {}); acc.stats.modes = Object.assign(blankStats().modes, acc.stats.modes || {}); checkAch(true); render(); renderFriends(); renderBell(); presence(); }
  // la primera vez, al llegar al menú (después de la intro) hay que crear la cuenta
  const gate = setInterval(() => {
    const ready = !$('panel').hidden && !$('menuCard').hidden && $('acct').hidden && $('splash').hidden;
    if (acc && (acc.coach || !window.MGRUI || localStorage.getItem('parada-mgr-asked'))) return clearInterval(gate);
    if (!ready) return;
    if (window.MGRUI) { try { localStorage.setItem('parada-mgr-asked', '1'); } catch (e) { } clearInterval(gate); MGRUI.newCareer({ first: !acc }); } else openAcct(false);
  }, 400);
}
init();
function hit(k, n) { LX[k] = (LX[k] || 0) + (n == null ? 1 : n); try { localStorage.setItem('parada-logx', JSON.stringify(LX)); } catch (e) { } checkAch(); }
window.CUENTA = { hit, get ACH() { return ACH; }, coachAccount, validUser, record, title, trophy, met, pub, addFriend: p => upsertFriend(p), get friendsObj() { return friends; }, esc, TEAM, fmtDate, ago, on: (t, fn) => { EXT[t] = fn; }, ntype: (t, o) => { NT[t] = o; }, send, queue, notify, challenge, showTab, avOf, mediaOf, lvlOf, cardHTML, openNotifs, get online() { return online; }, saveNotifs: () => { save(K_NT, notifs); renderNotifs(); renderBell(); }, openFriend, get acc() { return acc; }, get friends() { return friends; }, get notifs() { return notifs; }, presence, _onMsg: onMsg, _send: send };
})();
