// PARADA · online en la nube: reto diario, torneo semanal, récord de porteros, perfiles públicos y ligas entre amigos.
// Usa la base de datos de nube.js (Firebase). Todo lo que se sube son nombres de jugador, de club y resultados.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const toast = m => { const C = window.PARADA_CORE; if (C && C.toast) C.toast(m); };
  const NB = () => window.NUBE, D = () => window.PARADA_DATA;
  const hit = k => { if (window.CUENTA && CUENTA.hit) CUENTA.hit(k); };
  const uid = () => NB() && NB().uid;

  // ---------------------------------------------------------------- fechas (UTC: el mismo reto en todo el mundo)
  const dayId = (d = new Date()) => d.toISOString().slice(0, 10);
  function weekId(d = new Date()) { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), wd = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - wd); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-S${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`; }
  const lastWeekId = () => weekId(new Date(Date.now() - 7 * 864e5));
  const seedOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

  // ---------------------------------------------------------------- mis datos públicos
  function myClub() { const d = D(); return (d && d.getUserClub && d.getUserClub()) || (window.__parada && __parada.HT) || null; }
  function prof() {
    const t = myClub(), M = window.MGR && MGR.S, tro = M ? M.mgr.trophies || [] : [], pub = window.CUENTA && CUENTA.pub ? CUENTA.pub() : null;
    return { n: NB().name(), c: String(t ? t.name : NB().clubName() || '').slice(0, 30), kp: t && t.kit ? t.kit.p : '#888888', ks: t && t.kit ? t.kit.s : '#ffffff', tro: tro.length, tl: tro.slice(-6).map(x => x.t).join(' · ').slice(0, 200),
      ach: pub ? (pub.ach || []).length : 0, rp: window.RANKED ? Math.round(RANKED.R.rp) : 0, gk: window.__parada ? __parada.gkBest || 0 : 0, lvl: pub && CUENTA.lvlOf ? CUENTA.lvlOf(pub.xp) : 1, t: Date.now() };
  }
  let profT = 0;
  async function pushProfile(force) { if (!force && Date.now() - profT < 300000) return; profT = Date.now(); await NB().token(); await NB().setDoc(`perfil/${uid()}`, prof()); }

  // ---------------------------------------------------------------- reto diario y torneo semanal
  let R = load('parada-reto', { first: {}, claimed: {} });
  const saveR = () => store('parada-reto', R);
  const retoScore = r => r.saves * 10 + (r.win ? 5 : 0);
  function playReto() {
    if (!window.__parada || !__parada.startReto) return toast('El reto no está disponible.');
    const d = dayId(), counts = R.first[d] == null;
    __parada.startReto(seedOf('reto-' + d), r => onReto(d, counts, r));
    toast(counts ? '📅 Reto diario: ¡para todos los penaltis que puedas!' : '📅 Reto (entrenamiento): solo cuenta tu primer intento del día.');
  }
  async function onReto(d, counts, r) {
    const s = retoScore(r); hit('reto');
    if (!counts || R.first[d] != null) { toast(`Entrenamiento del reto: ${r.saves} paradas (no cuenta).`); return; }
    R.first[d] = s; saveR(); toast(`📅 Reto de hoy: ${r.saves} paradas · ${s} puntos. ¡Mira la clasificación en Online!`);
    try {
      await NB().token(); const me = { n: NB().name(), c: prof().c, t: Date.now() };
      await NB().setDoc(`retos/${d}/r/${uid()}`, Object.assign({ s }, me));
      const w = weekId(new Date(d + 'T12:00:00Z')), days = Object.keys(R.first).filter(x => weekId(new Date(x + 'T12:00:00Z')) === w);
      await NB().setDoc(`semana/${w}/r/${uid()}`, Object.assign({ s: days.reduce((a, x) => a + R.first[x], 0), dd: days.length }, me));
      pushProfile(true).catch(() => { });
    } catch (e) { toast('☁️ No se pudo subir el resultado del reto: ' + e.message); }
  }
  async function claimWeek() { // premios de la semana pasada para los 3 primeros
    const w = lastWeekId(); if (R.claimed[w]) return;
    const top = await NB().topIn(`semana/${w}`, 'r', 's', 3); R.claimed[w] = true; saveR();
    const i = top.findIndex(x => x.id === uid()); if (i < 0) return;
    const cr = [1000, 600, 300][i];
    if (window.MGR && MGR.S) { MGR.S.cr += cr; MGR.save(); toast(`🏆 Quedaste ${i + 1}.º en el torneo semanal: +${cr} 🪙`); }
    else toast(`🏆 Quedaste ${i + 1}.º en el torneo semanal. Crea tu club en el modo Manager para cobrar los premios.`);
  }
  const row = (x, i, val) => `<tr data-uid="${esc(x.id)}" class="${x.id === uid() ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(x.n)}</b><small>${esc(x.c || '')}</small></td><td><b>${val(x)}</b></td></tr>`;
  const table = (list, head, val) => list.length ? `<div class="tscroll"><table class="mt wtab clk"><tr><th>#</th><th>Jugador</th><th>${head}</th></tr>${list.map((x, i) => row(x, i, val)).join('')}</table></div>` : '<p class="hint">Todavía no hay nadie. ¡Sé el primero!</p>';
  async function renderReto() {
    const el = $('retoBox'); if (!el) return; const d = dayId(), mine = R.first[d];
    el.innerHTML = `<p class="hint">Los mismos penaltis para todo el mundo durante todo el día (${d}). Tú eres el portero: cada parada vale 10 puntos y ganar la tanda, 5 más. <b>Solo cuenta tu primer intento.</b></p>
      <p>${mine != null ? `Tu resultado de hoy: <b>${mine} puntos</b>` : 'Todavía no has jugado el reto de hoy.'}</p>
      <button type="button" class="go" id="retoGo">${mine != null ? 'Volver a jugar (entrenamiento)' : '📅 Jugar el reto de hoy'}</button><div id="retoTop"><p class="hint">Cargando la clasificación…</p></div>`;
    $('retoGo').onclick = playReto;
    try { const top = await NB().topIn(`retos/${d}`, 'r', 's', 20); $('retoTop').innerHTML = table(top, 'Puntos', x => x.s); }
    catch (e) { $('retoTop').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }
  async function renderSem() {
    const el = $('semBox'); if (!el) return; const w = weekId();
    el.innerHTML = `<p class="hint">Suma los puntos de tus retos diarios de la semana (${w}, de lunes a domingo). Los 3 primeros ganan <b>1000, 600 y 300 🪙</b> para el modo Manager: se cobran solos al empezar la semana siguiente.</p><div id="semTop"><p class="hint">Cargando…</p></div>`;
    try { await claimWeek().catch(() => { }); const top = await NB().topIn(`semana/${w}`, 'r', 's', 20); $('semTop').innerHTML = table(top, 'Puntos', x => `${x.s} <small>(${x.dd} días)</small>`); }
    catch (e) { $('semTop').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- récord de porteros
  async function renderGk() {
    const el = $('gkBox'); if (!el) return; const best = window.__parada ? __parada.gkBest || 0 : 0;
    el.innerHTML = `<p class="hint">Récord mundial de paradas seguidas en los penaltis (modo portero, tanda completa y reto diario).</p><p>Tu récord: <b>${best}</b> paradas seguidas.</p><div id="gkTop"><p class="hint">Cargando…</p></div>`;
    try {
      const sent = +load('parada-gksent', 0) || 0;
      if (best > sent) { await NB().token(); await NB().setDoc(`gk/${uid()}`, { n: NB().name(), c: prof().c, s: best, t: Date.now() }); store('parada-gksent', best); }
      const top = await NB().top('gk', 's', 20); $('gkTop').innerHTML = table(top, 'Paradas', x => x.s);
    } catch (e) { $('gkTop').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- perfil público
  async function openProfile(id) {
    const dl = $('perfDlg'); if (!dl) return; dl.hidden = false; $('perfIn').innerHTML = '<p class="hint">Cargando el perfil…</p>';
    try {
      const p = await NB().getDoc(`perfil/${id}`);
      if (!p) { $('perfIn').innerHTML = '<p class="hint">Este jugador todavía no tiene perfil público.</p>'; return; }
      $('perfIn').innerHTML = `<div class="perf"><div class="perfhead"><i class="perfkit" style="--p:${esc(p.kp)};--s:${esc(p.ks)}"></i><div><h3>${esc(p.n)}${id === uid() ? ' <small>(tú)</small>' : ''}</h3><p>${esc(p.c || 'Sin club')} · nivel ${p.lvl || 1}</p></div></div>
        <div class="perfst"><div><b>${window.RANKED ? RANKED.badge(p.rp || 0) : p.rp}</b><span>Competitivo</span></div><div><b>🏆 ${p.tro || 0}</b><span>Títulos de manager</span></div><div><b>🏅 ${p.ach || 0}</b><span>Logros</span></div><div><b>🧤 ${p.gk || 0}</b><span>Paradas seguidas</span></div></div>
        ${p.tl ? `<p class="hint">Últimos títulos: ${esc(p.tl)}</p>` : ''}<p class="hint">Actualizado ${new Date(p.t || 0).toLocaleDateString('es-ES')}</p></div>`;
    } catch (e) { $('perfIn').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- ligas entre amigos
  let LG = load('parada-ligas', []);
  const saveLG = () => store('parada-ligas', LG);
  const CODEC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODEC[b % 32]).join('');
  function member() {
    const t = myClub(); if (!t) return null; const d = D(), sq = d.squad(t).slice(0, 16).map(p => ({ name: String(p.name).slice(0, 30), num: p.num | 0, pos: p.pos, skill: p.skill | 0 }));
    return { n: NB().name(), c: String(t.name).slice(0, 30), sh: String(t.short || t.name).slice(0, 4).toUpperCase(), kp: t.kit ? t.kit.p : '#888888', ks: t.kit ? t.kit.s : '#ffffff', r: (d.STRENGTH && d.STRENGTH[t.id]) || 72, sq, gk: String(t.gkName || 'Portero').slice(0, 30), cr: t.crest && typeof t.crest === 'object' ? t.crest : null };
  }
  const fixtures = lg => { const ids = Object.keys(lg.m || {}).sort(), out = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const [h, a] = (i + j) % 2 ? [ids[i], ids[j]] : [ids[j], ids[i]]; out.push({ h, a, k: h + '_' + a }); } return out; };
  function standings(lg) {
    const T = {}; for (const id in lg.m) T[id] = { id, pj: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    for (const f of fixtures(lg)) { const r = lg.r && lg.r[f.k]; if (!r) continue; const [x, y] = r.split('-').map(Number), H = T[f.h], A = T[f.a]; if (!H || !A) continue;
      H.pj++; A.pj++; H.gf += x; H.ga += y; A.gf += y; A.ga += x; if (x > y) { H.w++; A.l++; H.pts += 3; } else if (x < y) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; } }
    return Object.values(T).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
  }
  async function createLiga() {
    const nm = ($('lgName').value || '').trim().slice(0, 30); if (!nm) return lgMsg('Ponle un nombre a la liga.', true);
    const me = member(); if (!me) return lgMsg('Primero crea tu club en el modo Manager.', true);
    try { await NB().token(); const code = newCode(); await NB().setDoc(`ligas/${code}`, { name: nm, owner: uid(), st: 'open', m: { [uid()]: me }, r: {}, t: Date.now() }); LG.unshift(code); saveLG(); lgMsg(`Liga creada. Pásale el código ${code} a tus amigos.`); renderLigas(); }
    catch (e) { lgMsg(e.message, true); }
  }
  async function joinLiga() {
    const code = ($('lgCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 6) return lgMsg('El código de la liga tiene 6 letras o números.', true);
    const me = member(); if (!me) return lgMsg('Primero crea tu club en el modo Manager.', true);
    try {
      await NB().token(); const lg = await NB().getDoc(`ligas/${code}`); if (!lg) return lgMsg('No hay ninguna liga con ese código.', true);
      if (!(lg.m && lg.m[uid()])) { if (lg.st !== 'open') return lgMsg('Esa liga ya ha empezado.', true); if (Object.keys(lg.m || {}).length >= 8) return lgMsg('Esa liga ya está llena (8 equipos).', true); await NB().patch(`ligas/${code}`, { m: { [uid()]: me } }, ['m.' + uid()], true); }
      if (!LG.includes(code)) LG.unshift(code); saveLG(); lgMsg(`Te has unido a «${lg.name}».`); renderLigas();
    } catch (e) { lgMsg(e.message, true); }
  }
  async function startLiga(code) { try { const lg = await NB().getDoc(`ligas/${code}`); if (Object.keys(lg.m).length < 2) return lgMsg('Hacen falta al menos 2 equipos.', true); await NB().patch(`ligas/${code}`, { st: 'on' }, ['st'], true); renderLigas(); } catch (e) { lgMsg(e.message, true); } }
  async function leaveLiga(code) { LG = LG.filter(c => c !== code); saveLG(); renderLigas(); }
  function teamOf(m, id) { const x = m[id], tid = 'lg' + id.slice(0, 6).toLowerCase(); const d = D(); if (d.STRENGTH) d.STRENGTH[tid] = x.r || 72; return { id: tid, name: x.c, short: x.sh, div: 1, kit: { p: x.kp, s: x.ks, pat: 'plain' }, crest: x.cr || undefined, sq: x.sq, gkName: x.gk }; }
  async function saveResult(code, f, gh, ga) {
    const lg = await NB().getDoc(`ligas/${code}`); if (lg.r && lg.r[f.k]) { lgMsg('Ese partido ya lo jugó tu rival.', true); return renderLigas(); }
    await NB().patch(`ligas/${code}`, { r: { [f.k]: `${gh}-${ga}` } }, ['r.' + f.k], true); hit('liga'); lgMsg(`Resultado guardado: ${gh}–${ga}.`); renderLigas();
  }
  const poisson = l => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L && k < 10); return k - 1; };
  async function simFix(code, f) {
    try { const lg = await NB().getDoc(`ligas/${code}`), H = lg.m[f.h], A = lg.m[f.a], d = ((H.r || 72) - (A.r || 72)) * 0.045;
      await saveResult(code, f, poisson(Math.max(0.3, 1.45 + d)), poisson(Math.max(0.3, 1.15 - d))); } catch (e) { lgMsg(e.message, true); }
  }
  async function playFix(code, f) {
    if (!window.PARTIDO) return lgMsg('El partido 3D no está disponible.', true);
    const my = myClub(); if (!my) return lgMsg('Primero crea tu club en el modo Manager.', true);
    try {
      const lg = await NB().getDoc(`ligas/${code}`); if (lg.r && lg.r[f.k]) { lgMsg('Ese partido ya se jugó.', true); return renderLigas(); }
      const away = f.a === uid(), opp = teamOf(lg.m, away ? f.h : f.a), d = D(), C = window.PARADA_CORE;
      const TOUR = Object.assign({}, d.tournaments[0], { name: 'Liga de amigos · ' + lg.name });
      PARTIDO.start({ HT: my, AT: opp, TOUR, MX: { label: 'Liga de amigos', final: false }, HSQ: d.squad(my), ASQ: opp.sq, CFG: Object.assign({}, __parada.CFG), cb: res => {
        try { __parada.toMenu(); } catch (e) { } const tb = document.querySelector('.hubtabs [data-tab="online"]'); if (tb) tb.click();
        const gh = away ? res.gb : res.ga, ga = away ? res.ga : res.gb; saveResult(code, f, gh, ga).catch(e => lgMsg(e.message, true)); } });
    } catch (e) { lgMsg(e.message, true); }
  }
  function lgMsg(m, bad) { const el = $('lgMsg'); if (el) { el.textContent = m; el.className = 'olmsg ' + (bad ? 'bad' : ''); } }
  async function renderLigas() {
    const el = $('ligaBox'); if (!el) return;
    el.innerHTML = `<p class="hint">Crea una liga, pasa el código a tus amigos y que cada uno se una con su club. Cuando empiece, cada uno juega sus partidos cuando quiera (en 3D o simulados) y la tabla se actualiza sola en la nube. Hasta 8 equipos.</p>
      <div class="lgform"><input id="lgName" maxlength="30" placeholder="Nombre de la liga"><button type="button" class="go" id="lgNew">Crear liga</button></div>
      <div class="lgform"><input id="lgCode" maxlength="6" placeholder="Código (6 letras)" autocapitalize="characters" spellcheck="false"><button type="button" id="lgJoin">Unirme</button></div>
      <p id="lgMsg" class="olmsg" aria-live="polite"></p><div id="lgList">${LG.length ? '<p class="hint">Cargando tus ligas…</p>' : ''}</div>`;
    $('lgNew').onclick = createLiga; $('lgJoin').onclick = joinLiga;
    if (!LG.length) return;
    const out = [];
    for (const code of LG.slice(0, 6)) {
      let lg; try { lg = await NB().getDoc(`ligas/${code}`); } catch (e) { out.push(`<p class="bad">${esc(code)}: ${esc(e.message)}</p>`); continue; }
      if (!lg) { out.push(`<div class="lgcard"><b>${esc(code)}</b> <span class="hint">Esta liga ya no existe.</span> <button type="button" class="mini" data-lg="leave" data-c="${code}">Quitar</button></div>`); continue; }
      const m = lg.m || {}, n = Object.keys(m).length, nm = id => m[id] ? m[id].c : '?', owner = lg.owner === uid();
      let body = '';
      if (lg.st === 'open') body = `<p>${n} ${n === 1 ? 'equipo' : 'equipos'}: ${Object.values(m).map(x => `<span class="chip"><i class="dot" style="background:${esc(x.kp)}"></i>${esc(x.c)}</span>`).join(' ')}</p>${owner ? (n >= 2 ? `<button type="button" class="go mini" data-lg="start" data-c="${code}">Empezar la liga</button>` : '<p class="hint">Esperando a que se una alguien más…</p>') : '<p class="hint">Esperando a que el creador empiece la liga…</p>'}`;
      else {
        const st = standings(lg), fx = fixtures(lg), mine = fx.filter(f => (f.h === uid() || f.a === uid()) && !(lg.r && lg.r[f.k])), played = fx.filter(f => lg.r && lg.r[f.k]).length;
        body = `<div class="tscroll"><table class="mt"><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr>${st.map((r, i) => `<tr class="${r.id === uid() ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(nm(r.id))}</b><small>${esc(m[r.id].n)}</small></td><td>${r.pj}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table></div>
          <p class="hint">${played} de ${fx.length} partidos jugados.${played === fx.length ? ` 🏆 ¡Liga terminada! Campeón: <b>${esc(nm(st[0].id))}</b>.` : ''}</p>
          ${mine.map(f => `<div class="lgfx"><span>${esc(nm(f.h))} – ${esc(nm(f.a))}</span><button type="button" class="mini go" data-lg="play" data-c="${code}" data-k="${f.k}">Jugar en 3D</button><button type="button" class="mini" data-lg="sim" data-c="${code}" data-k="${f.k}">Simular</button></div>`).join('') || (played < fx.length ? '<p class="hint">Ya has jugado todos tus partidos: falta que jueguen los demás.</p>' : '')}`;
      }
      out.push(`<div class="lgcard"><div class="lghead"><b>${esc(lg.name)}</b><span class="code">${esc(code)}</span><button type="button" class="mini" data-lg="leave" data-c="${code}" title="Quitar de mi lista">✕</button></div>${body}</div>`);
    }
    const ls = $('lgList'); if (!ls) return; ls.innerHTML = out.join('');
    ls.querySelectorAll('[data-lg]').forEach(b => b.onclick = async () => {
      const c = b.dataset.c, k = b.dataset.lg;
      if (k === 'start') return startLiga(c); if (k === 'leave') return leaveLiga(c);
      const lg = await NB().getDoc(`ligas/${c}`).catch(() => null); if (!lg) return; const f = fixtures(lg).find(x => x.k === b.dataset.k); if (!f) return;
      if (k === 'play') playFix(c, f); else { b.disabled = true; simFix(c, f); }
    });
  }

  // ---------------------------------------------------------------- arranque
  async function renderAll() { if (!NB()) return; try { await NB().token(); } catch (e) { } pushProfile().catch(() => { }); renderReto(); renderSem(); renderGk(); renderLigas(); }
  function init() {
    const on = document.querySelector('.hubtabs [data-tab="online"]'); if (on) on.addEventListener('click', renderAll);
    document.addEventListener('click', e => { const tr = e.target.closest && e.target.closest('tr[data-uid]'); if (tr && tr.dataset.uid) openProfile(tr.dataset.uid); });
    const x = $('perfX'); if (x) x.onclick = () => { $('perfDlg').hidden = true; };
    const dl = $('perfDlg'); if (dl) dl.addEventListener('click', e => { if (e.target === dl) dl.hidden = true; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ONLINE = { renderAll, playReto, openProfile, weekId, dayId, fixtures, standings };
})();
