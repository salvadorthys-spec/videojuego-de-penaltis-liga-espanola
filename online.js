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
    R.first[d] = s; saveR(); addPts(Math.max(1, Math.round(s / 10)), 'reto'); toast(`📅 Reto de hoy: ${r.saves} paradas · ${s} puntos. ¡Mira la clasificación en Online!`);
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
    await NB().patch(`ligas/${code}`, { r: { [f.k]: `${gh}-${ga}` } }, ['r.' + f.k], true); hit('liga'); { const me = f.h === uid() ? gh - ga : ga - gh; addPts(me > 0 ? 3 : me === 0 ? 1 : 0, me > 0 ? 'win' : ''); } lgMsg(`Resultado guardado: ${gh}–${ga}.`); renderLigas();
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


  // ---------------------------------------------------------------- temporada online (una por mes, con divisiones)
  const monthId = (d = new Date()) => d.toISOString().slice(0, 7);
  const lastMonthId = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return monthId(d); };
  const DIVS = [{ n: 'Bronce', min: 0, ic: '🥉', cr: 100 }, { n: 'Plata', min: 20, ic: '🥈', cr: 250 }, { n: 'Oro', min: 60, ic: '🥇', cr: 500 }, { n: 'Diamante', min: 120, ic: '💎', cr: 800 }, { n: 'Élite', min: 200, ic: '👑', cr: 1200 }];
  const divOf = p => { let d = DIVS[0]; for (const x of DIVS) if (p >= x.min) d = x; return d; };
  let TP = load('parada-temp', { m: {}, claimed: {} });
  const saveTP = () => store('parada-temp', TP);
  let CL = load('parada-club', null); const saveCL = () => store('parada-club', CL);
  async function addPts(n, why) {
    n = Math.max(0, n | 0); const m = monthId(), r = TP.m[m] = TP.m[m] || { p: 0, w: 0 }; r.p += n; if (why === 'win') r.w++; saveTP();
    if (n) toast(`📆 Temporada online: +${n} puntos (${r.p}, ${divOf(r.p).n})`);
    if (r.p >= 60) hit('tempo');
    if (!NB()) return;
    try {
      await NB().token(); await NB().setDoc(`temp/${m}/r/${uid()}`, { n: NB().name(), c: prof().c, p: r.p, w: r.w, cl: CL ? String(CL.name).slice(0, 30) : '', t: Date.now() });
      if (CL) { const me = { n: NB().name(), p: r.p, mes: m }; const c = await NB().getDoc(`clubes/${CL.code}`); if (c && c.m && c.m[uid()]) { const mm = Object.assign({}, c.m, { [uid()]: me }); await NB().patch(`clubes/${CL.code}`, { m: { [uid()]: me }, pts: clubPts(mm) }, ['m.' + uid(), 'pts'], true); } }
    } catch (e) { }
  }
  const clubPts = m => Object.values(m || {}).reduce((a, x) => a + (x && x.mes === monthId() ? x.p | 0 : 0), 0);
  function claimMonth() {
    const lm = lastMonthId(), r = TP.m[lm]; if (!r || TP.claimed[lm]) return; TP.claimed[lm] = true; saveTP();
    const d = divOf(r.p); if (window.MGR && MGR.S) { MGR.S.cr += d.cr; MGR.save(); toast(`📆 Temporada ${lm} terminada en ${d.ic} ${d.n}: +${d.cr} 🪙`); } else toast(`📆 Temporada ${lm}: ${d.ic} ${d.n}. Crea tu club en el modo Manager para cobrar los premios.`);
  }
  async function renderTemp() {
    const el = $('tempBox'); if (!el) return; claimMonth();
    const m = monthId(), r = TP.m[m] || { p: 0, w: 0 }, d = divOf(r.p), nx = DIVS[DIVS.indexOf(d) + 1];
    const end = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)), days = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
    el.innerHTML = `<p class="hint">Cada mes empieza una temporada nueva. Suma puntos ganando partidos online (3), empatando (1), en el reto diario y en las ligas entre amigos. Al acabar el mes cobras según tu división: ${DIVS.map(x => `${x.ic} ${x.n} ${x.cr} 🪙`).join(' · ')}.</p>
      <div class="tempme"><b class="tdiv">${d.ic} ${d.n}</b><span>${r.p} puntos · ${r.w} ${r.w === 1 ? "victoria" : "victorias"} online</span>${nx ? `<div class="xpbar"><i style="width:${Math.round((r.p - d.min) / (nx.min - d.min) * 100)}%"></i></div><small>${nx.min - r.p} puntos para ${nx.ic} ${nx.n}</small>` : '<small>¡División máxima!</small>'}<small>Quedan ${days} días de la temporada ${m}.</small></div>
      <div class="seg3" id="tempDiv">${DIVS.map((x, i) => `<button type="button" data-dv="${i}" class="${x === d ? 'on' : ''}">${x.ic} ${x.n}</button>`).join('')}</div><div id="tempTop"><p class="hint">Cargando…</p></div>`;
    let all = [];
    const show = i => { const x = DIVS[i], hi = DIVS[i + 1] ? DIVS[i + 1].min : 1e9, list = all.filter(y => y.p >= x.min && y.p < hi).slice(0, 30); $('tempTop').innerHTML = table(list, 'Puntos', y => `${y.p}${y.cl ? ` <small>🛡️ ${esc(y.cl)}</small>` : ''}`); el.querySelectorAll('#tempDiv button').forEach(b => b.classList.toggle('on', +b.dataset.dv === i)); };
    el.querySelectorAll('#tempDiv button').forEach(b => b.onclick = () => show(+b.dataset.dv));
    try { all = await NB().topIn(`temp/${m}`, 'r', 'p', 200); show(DIVS.indexOf(d)); } catch (e) { $('tempTop').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- clubes de jugadores
  const newCode5 = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => CODEC[b % 32]).join('');
  function clMsg(m, bad) { const el = $('clMsg'); if (el) { el.textContent = m; el.className = 'olmsg ' + (bad ? 'bad' : ''); } }
  const meCl = () => { const r = TP.m[monthId()] || { p: 0 }; return { n: NB().name(), p: r.p, mes: monthId() }; };
  async function createClub() {
    const nm = ($('clName').value || '').trim().slice(0, 30); if (!nm) return clMsg('Ponle un nombre al club.', true);
    try { await NB().token(); const code = newCode5(), me = meCl(); await NB().setDoc(`clubes/${code}`, { name: nm, owner: uid(), m: { [uid()]: me }, pts: clubPts({ x: me }), t: Date.now() }); CL = { code, name: nm }; saveCL(); hit('clubon'); renderClub(); }
    catch (e) { clMsg(e.message, true); }
  }
  async function joinClub() {
    const code = ($('clCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 5) return clMsg('El código del club tiene 5 letras o números.', true);
    try { await NB().token(); const c = await NB().getDoc(`clubes/${code}`); if (!c) return clMsg('No hay ningún club con ese código.', true);
      if (Object.keys(c.m || {}).length >= 20 && !(c.m || {})[uid()]) return clMsg('Ese club ya está lleno (20 jugadores).', true);
      const me = meCl(), mm = Object.assign({}, c.m, { [uid()]: me }); await NB().patch(`clubes/${code}`, { m: { [uid()]: me }, pts: clubPts(mm) }, ['m.' + uid(), 'pts'], true); CL = { code, name: c.name }; saveCL(); hit('clubon'); renderClub(); }
    catch (e) { clMsg(e.message, true); }
  }
  async function leaveClub() {
    if (!CL || !confirm('¿Salir del club?')) return; const code = CL.code;
    try { const c = await NB().getDoc(`clubes/${code}`); if (c) { if (c.owner === uid() && Object.keys(c.m || {}).length <= 1) await NB().api('DELETE', `/clubes/${code}`); else { const mm = Object.assign({}, c.m); delete mm[uid()]; await NB().patch(`clubes/${code}`, { pts: clubPts(mm) }, ['m.' + uid(), 'pts'], true); } } } catch (e) { }
    CL = null; saveCL(); renderClub();
  }
  async function renderClub() {
    const el = $('clubBox'); if (!el) return;
    el.innerHTML = `<p class="hint">Crea un club con tus amigos (hasta 20). Los puntos que cada uno gana en la temporada online suman para el club, y los clubes compiten en su propia clasificación mensual.</p>
      ${CL ? `<div id="clMine"><p class="hint">Cargando tu club…</p></div>` : `<div class="lgform"><input id="clName" maxlength="30" placeholder="Nombre del club"><button type="button" class="go" id="clNew">Crear club</button></div><div class="lgform"><input id="clCode" maxlength="5" placeholder="Código (5 letras)" autocapitalize="characters" spellcheck="false"><button type="button" id="clJoin">Unirme</button></div>`}
      <p id="clMsg" class="olmsg" aria-live="polite"></p><h4>Mejores clubes del mes</h4><div id="clTop"><p class="hint">Cargando…</p></div>`;
    if (!CL) { $('clNew').onclick = createClub; $('clJoin').onclick = joinClub; }
    try {
      if (CL) { const c = await NB().getDoc(`clubes/${CL.code}`); const box = $('clMine'); if (!c || !(c.m || {})[uid()]) { CL = null; saveCL(); return renderClub(); }
        const mem = Object.entries(c.m).map(([id, x]) => Object.assign({ id }, x, { p: x.mes === monthId() ? x.p : 0 })).sort((a, b) => b.p - a.p);
        box.innerHTML = `<div class="lgcard"><div class="lghead"><b>🛡️ ${esc(c.name)}</b><span class="code">${esc(CL.code)}</span><button type="button" class="mini" id="clLeave">Salir</button></div><p class="hint">Pasa el código <b>${esc(CL.code)}</b> a tus amigos. ${mem.length}/20 jugadores · <b>${clubPts(c.m)}</b> puntos este mes.</p>${table(mem, 'Puntos', x => x.p)}</div>`;
        $('clLeave').onclick = leaveClub; }
      const top = await NB().top('clubes', 'pts', 20);
      $('clTop').innerHTML = top.length ? `<div class="tscroll"><table class="mt"><tr><th>#</th><th>Club</th><th>Jugadores</th><th>Puntos</th></tr>${top.map((c, i) => `<tr class="${CL && c.id === CL.code ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(c.name)}</b></td><td>${Object.keys(c.m || {}).length}</td><td><b>${clubPts(c.m)}</b></td></tr>`).join('')}</table></div>` : '<p class="hint">Todavía no hay clubes. ¡Crea el primero!</p>';
    } catch (e) { $('clTop').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- mercado de traspasos entre amigos (con monedas 🪙)
  let MK = load('parada-mkt', { mine: {} }); const saveMK = () => store('parada-mkt', MK);
  function mkMsg(m, bad) { const el = $('mkMsg'); if (el) { el.textContent = m; el.className = 'olmsg ' + (bad ? 'bad' : ''); } }
  const mkId = () => uid().slice(0, 8) + Date.now().toString(36);
  async function mkSell() {
    const G = window.MGR; if (!G || !G.S) return mkMsg('Primero crea tu club en el modo Manager.', true);
    const pid = +$('mkPid').value, pr = Math.round(+$('mkPr').value); if (!pid) return mkMsg('Elige un jugador.', true); if (!(pr >= 1 && pr <= 100000)) return mkMsg('Pon un precio entre 1 y 100000 🪙.', true);
    const r = G.mktOut(pid); if (!r.ok) return mkMsg(r.why, true);
    try { await NB().token(); const id = mkId(); await NB().setDoc(`mercado/${id}`, { s: uid(), sn: NB().name(), sc: prof().c, p: r.o, pr, st: 'open', t: Date.now() }); MK.mine[id] = { pid, pr }; saveMK(); mkMsg(`${r.o.n} está a la venta por ${pr} 🪙. Cuando alguien lo compre, cobrarás aquí.`); renderMkt(); }
    catch (e) { G.mktBack(pid); mkMsg(e.message, true); }
  }
  async function mkBuy(id) {
    const G = window.MGR; if (!G || !G.S) return mkMsg('Primero crea tu club en el modo Manager.', true);
    try {
      await NB().token(); const o = await NB().getDoc(`mercado/${id}`); if (!o || o.st !== 'open') { mkMsg('Ese jugador ya no está a la venta.', true); return renderMkt(); }
      if (o.s === uid()) return mkMsg('No puedes comprar tu propio jugador.', true);
      if ((G.S.cr | 0) < o.pr) return mkMsg(`Te faltan monedas: cuesta ${o.pr} 🪙.`, true);
      await NB().patch(`mercado/${id}`, { st: 'sold', b: uid(), bn: NB().name() }, ['st', 'b', 'bn'], true);
      const r = G.mktIn(o.p, o.pr); hit('mercado'); mkMsg(r.ok ? `¡${o.p.n} ficha por tu club!` : r.why, !r.ok); renderMkt();
    } catch (e) { mkMsg(e.status === 403 ? 'Alguien lo ha comprado antes que tú.' : e.message, true); renderMkt(); }
  }
  async function mkCancel(id) {
    const G = window.MGR, x = MK.mine[id];
    try { await NB().token(); const o = await NB().getDoc(`mercado/${id}`); if (o && o.st === 'sold') return mkCollect(); await NB().api('DELETE', `/mercado/${id}`); } catch (e) { return mkMsg(e.message, true); }
    if (x && G) G.mktBack(x.pid); delete MK.mine[id]; saveMK(); mkMsg('Has retirado al jugador del mercado.'); renderMkt();
  }
  async function mkCollect() { // cobra las ventas hechas mientras no estabas
    const G = window.MGR; if (!G || !G.S) return; let n = 0;
    for (const id of Object.keys(MK.mine)) {
      let o; try { o = await NB().getDoc(`mercado/${id}`); } catch (e) { continue; }
      if (!o) { G.mktBack(MK.mine[id].pid); delete MK.mine[id]; continue; }
      if (o.st === 'sold') { G.mktSold(MK.mine[id].pid, o.pr); delete MK.mine[id]; n++; hit('mercado'); toast(`💱 ${o.bn || 'Alguien'} ha comprado a ${o.p.n}: +${o.pr} 🪙`); try { await NB().api('DELETE', `/mercado/${id}`); } catch (e) { } }
    }
    saveMK(); return n;
  }
  async function renderMkt() {
    const el = $('mktBox'); if (!el) return; const G = window.MGR, S = G && G.S;
    const sq = S ? G.squad(S.club).slice().sort((a, b) => G.ovr(b) - G.ovr(a)) : [];
    el.innerHTML = `<p class="hint">Vende jugadores de tu club del modo Manager a otros jugadores a cambio de monedas 🪙, o ficha a los que ellos venden. El dinero se cobra solo cuando alguien compra.</p>
      ${S ? `<div class="lgform"><select id="mkPid"><option value="">Elige un jugador…</option>${sq.map(p => `<option value="${p.id}">${esc(p.n)} · ${p.pos} · ${G.ovr(p)}</option>`).join('')}</select><input id="mkPr" type="number" min="1" max="100000" step="10" placeholder="Precio 🪙" inputmode="numeric"><button type="button" class="go" id="mkSell">Vender</button></div><p class="hint">Tienes ${S.cr} 🪙.</p>` : '<p class="hint">Crea tu club en el modo Manager para comprar y vender.</p>'}
      <p id="mkMsg" class="olmsg" aria-live="polite"></p><div id="mkList"><p class="hint">Cargando el mercado…</p></div>`;
    if (S) $('mkSell').onclick = mkSell;
    try {
      await NB().token(); await mkCollect();
      const all = (await NB().top('mercado', 't', 60)).filter(o => o.st === 'open');
      $('mkList').innerHTML = all.length ? `<div class="tscroll"><table class="mt"><tr><th>Jugador</th><th>Media</th><th>Vende</th><th>Precio</th><th></th></tr>${all.map(o => `<tr class="${o.s === uid() ? 'me' : ''}"><td><b>${esc(o.p.n)}</b><small>${esc(o.p.pos)} · ${o.p.age} años · pot. ${o.p.pot}</small></td><td><b>${o.p.o}</b></td><td>${esc(o.sn)}<small>${esc(o.sc || '')}</small></td><td><b>${o.pr} 🪙</b></td><td>${o.s === uid() ? `<button type="button" class="mini" data-mk="cancel" data-id="${esc(o.id)}">Retirar</button>` : `<button type="button" class="mini go" data-mk="buy" data-id="${esc(o.id)}">Comprar</button>`}</td></tr>`).join('')}</table></div>` : '<p class="hint">No hay nadie a la venta ahora mismo.</p>';
      $('mkList').querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { b.disabled = true; (b.dataset.mk === 'buy' ? mkBuy : mkCancel)(b.dataset.id); });
    } catch (e) { $('mkList').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }
  // ---------------------------------------------------------------- arranque
  async function renderAll() { if (!NB()) return; try { await NB().token(); } catch (e) { } pushProfile().catch(() => { }); renderReto(); renderSem(); renderGk(); renderLigas(); renderTemp(); renderClub(); renderMkt(); }
  function init() {
    const on = document.querySelector('.hubtabs [data-tab="online"]'); if (on) on.addEventListener('click', renderAll);
    document.addEventListener('click', e => { const tr = e.target.closest && e.target.closest('tr[data-uid]'); if (tr && tr.dataset.uid) openProfile(tr.dataset.uid); });
    const x = $('perfX'); if (x) x.onclick = () => { $('perfDlg').hidden = true; };
    const dl = $('perfDlg'); if (dl) dl.addEventListener('click', e => { if (e.target === dl) dl.hidden = true; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ONLINE = { renderAll, playReto, openProfile, weekId, dayId, monthId, fixtures, standings, addPts, divOf, DIVS };
})();
