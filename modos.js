// Modos extra del menú "Partido rápido": entrenamientos y tutorial, carrera de jugador (controlas a un solo futbolista)
// y celebraciones de gol que se compran con monedas.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const D = () => window.PARADA_DATA, C = () => window.PARADA_CORE, P = () => window.__parada;
  const ls = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const coins = () => (window.MGR && MGR.S ? MGR.S.cr : null);
  const pay = n => { if (!window.MGR || !MGR.S || MGR.S.cr < n) return false; MGR.S.cr -= n; MGR.save && MGR.save(); return true; };
  const earn = n => { if (window.MGR && MGR.S) { MGR.S.cr += n; MGR.save && MGR.save(); } };
  const toast = m => { try { C().toast(m); } catch (e) { } };
  const back = tab => { try { P().toMenu(); } catch (e) { } const tb = document.querySelector(`.hubtabs [data-tab="${tab || 'jugar'}"]`); if (tb) tb.click(); };
  const myTeam = () => { const d = D(); return (d.getUserClub && d.getUserClub()) || d.teams.find(t => t.id === (P().CFG && P().CFG.my)) || d.teams[0]; };
  const rivalFor = (team, pool) => { const d = D(), l = (pool || d.teams.filter(t => t.div === team.div && t.id !== team.id)); return l[Math.floor(Math.random() * l.length)] || d.teams.find(t => t.id !== team.id); };
  const TOUR = name => Object.assign({}, D().tournaments[0], { id: 'x', name, theme: ['#0b1b3d', '#c8f560'] });

  // ---------------------------------------------------------------- entrenamientos y tutorial
  const DRILLS = [
    ['tuto', '🎓 Tutorial', 'Aprende paso a paso: mover, sprint, pase, tiro, regate, rosca, vaselina y volea.'],
    ['dianas', '🎯 Tiro a dianas', '10 balones: apunta a las esquinas.'],
    ['faltas', '🧱 Faltas con barrera', '8 faltas directas: pásala por encima.'],
    ['conos', '🚧 Regate entre conos', 'Contrarreloj con el balón pegado al pie.'],
    ['centros', '📐 Centros y remates', 'Centra desde la banda y tu compañero remata.'],
  ];
  function renderTrain() {
    const el = $('trainBox'); if (!el) return; const best = ls.get('parada-train', {});
    el.innerHTML = `<h3>🏋️ Entrenamientos</h3><p class="hint">Minijuegos para practicar en el estadio. Sin presión y con tu récord guardado.</p>
      <div class="drills">${DRILLS.map(([k, n, d]) => `<button type="button" class="drill" data-drill="${k}"><b>${n}</b><small>${d}</small>${best[k] != null ? `<em>Récord: ${k === 'conos' ? best[k].toFixed(1) + ' s' : best[k]}</em>` : k === 'tuto' && best.tuto ? '<em>✔ Completado</em>' : ''}</button>`).join('')}</div>`;
  }
  function startDrill(k) {
    if (!window.PARTIDO) return toast('El partido 3D no está disponible.');
    const HT = myTeam(), AT = rivalFor(HT);
    P().startPartido({ wx: 'dia', train: { kind: k, onDone: r => { if (r && r.kind === 'tuto') { const b = ls.get('parada-train', {}); b.tuto = 1; ls.set('parada-train', b); earn(100); toast('🎓 Tutorial completado: +100 🪙'); } else if (r && r.rec) { earn(30); toast('🏆 ¡Nuevo récord de entrenamiento! +30 🪙'); } back('jugar'); renderTrain(); } } }, { HT, AT, label: 'Entrenamiento', TOUR: TOUR('Entrenamiento') });
  }

  // ---------------------------------------------------------------- carrera de jugador
  const POS = { DEL: 'Delantero', MED: 'Centrocampista', DEF: 'Defensa' };
  const ATN = { pac: 'Velocidad', sho: 'Tiro', pas: 'Pase', dri: 'Regate', def: 'Defensa', phy: 'Físico' };
  const W = { DEL: { sho: 0.3, pac: 0.2, dri: 0.25, pas: 0.1, phy: 0.1, def: 0.05 }, MED: { pas: 0.3, dri: 0.2, sho: 0.15, pac: 0.1, def: 0.15, phy: 0.1 }, DEF: { def: 0.4, phy: 0.2, pac: 0.15, pas: 0.15, dri: 0.05, sho: 0.05 } };
  const SEASON = 10;
  const pro = () => ls.get('parada-pro', null);
  const proSave = p => ls.set('parada-pro', p);
  const ovr = p => Math.round(Object.entries(W[p.pos]).reduce((s, [k, w]) => s + p.at[k] * w, 0));
  const teamOf = id => D().teams.find(t => t.id === id);
  const nat = () => teamOf('n_esp');
  let proMsg = '', proNew = false;
  function proCreate(f) {
    const name = String(f.name || '').trim().slice(0, 24) || 'Mi Jugador', pos = POS[f.pos] ? f.pos : 'DEL', club = teamOf(f.club) || D().teams.filter(t => t.div === 3)[0];
    const at = { pac: 58, sho: 55, pas: 55, dri: 56, def: 50, phy: 55 }; for (const k in W[pos]) if (W[pos][k] >= 0.2) at[k] += 6;
    const p = { v: 1, name, pos, num: clamp(+f.num || 9, 1, 99), age: 17, at, xp: 0, pts: 3, club: club.id, season: 1, mn: 0, st: { pj: 0, g: 0, a: 0, rt: 0, w: 0, d: 0, l: 0, pts: 0 }, tot: { pj: 0, g: 0, a: 0 }, hist: [], natc: 0, natNext: false, rep: 10, offers: null, tro: [], last: null };
    proSave(p); proNew = false; proMsg = `¡Bienvenido al ${club.name}! Empiezas en el filial: gana minutos y que te vean los grandes.`; renderPro();
  }
  function proPlay() {
    const p = pro(); if (!p || p.offers) return; const club = teamOf(p.club); if (!club) return;
    const isNat = p.natNext, HT = isNat ? nat() : club;
    const pool = isNat ? D().teams.filter(t => t.div === 20 && t.id !== 'n_esp' && (D().STRENGTH[t.id] || 70) >= 72) : null, AT = rivalFor(HT, pool && pool.length ? pool : null);
    const sk = ovr(p);
    P().startPartido({ pro: { name: p.name, pos: p.pos, num: isNat ? 10 + (p.num % 13) : p.num, skill: sk, pac: p.at.pac }, stadLvl: isNat ? 2 : null, cb: res => { back('jugar'); proAfter(res, isNat, AT); } },
      { HT, AT, label: isNat ? 'Selección · Amistoso internacional' : `Jornada ${p.mn + 1} de ${SEASON}`, TOUR: TOUR(isNat ? 'Selección española' : `Mi carrera · Temporada ${p.season}`) });
  }
  function proAfter(res, isNat, AT) {
    const p = pro(); if (!p || !res) return; const r = res.pro || { g: 0, a: 0, pas: 0, sh: 0, tk: 0 }, gf = res.ga, ga = res.gb, win = gf > ga, draw = gf === ga;
    const pos = p.pos, rt = clamp(Math.round((6 + r.g * (pos === 'DEF' ? 1.4 : 1.1) + r.a * 0.8 + r.pas * 0.05 + r.sh * 0.06 + r.tk * (pos === 'DEF' ? 0.35 : 0.2) + (win ? 0.5 : draw ? 0 : -0.4) + (pos === 'DEF' && ga === 0 ? 0.8 : 0)) * 10) / 10, 3, 10);
    const xp = Math.round(rt * 10 + r.g * 15 + r.a * 10 + (win ? 10 : 0)); p.xp += xp;
    let lv = 0; while (p.xp >= 100) { p.xp -= 100; p.pts += p.age <= 23 ? 2 : p.age <= 29 ? 1 : 1; lv++; }
    p.rep = clamp(p.rep + (rt - 6.3) * 1.2 + r.g * 0.6, 0, 100);
    p.last = { vs: AT.name, gf, ga, rt, g: r.g, a: r.a, nat: isNat }; p.tot.pj++; p.tot.g += r.g; p.tot.a += r.a;
    if (isNat) { p.natNext = false; p.natc++; p.natg = (p.natg || 0) + r.g; proMsg = `🇪🇸 Partido con la selección: ${gf}–${ga} contra ${AT.name}. Nota ${rt}.`; }
    else {
      const s = p.st; s.pj++; s.g += r.g; s.a += r.a; s.rt += rt; if (win) { s.w++; s.pts += 3; } else if (draw) { s.d++; s.pts++; } else s.l++; p.mn++;
      proMsg = `${win ? '✅ Victoria' : draw ? '🤝 Empate' : '❌ Derrota'} ${gf}–${ga} contra ${AT.name}. Tu nota: <b>${rt}</b> · ${r.g} gol${r.g === 1 ? '' : 'es'}, ${r.a} asist. · +${xp} XP${lv ? ` · ⬆️ +${lv} nivel${lv > 1 ? 'es' : ''}` : ''}`;
      if (ovr(p) >= 76 && rt >= 7.4 && !p.natNext && Math.random() < 0.35 + (ovr(p) - 76) * 0.05) { p.natNext = true; proMsg += '<br>📞 ¡Te han convocado con la selección española! Tu próximo partido es con España.'; }
      if (p.mn >= SEASON) proSeasonEnd(p);
    }
    earn(win ? 25 : 10); if (window.CUENTA && CUENTA.hit) { CUENTA.hit('pro'); if (r.g >= 3) CUENTA.hit('prohat'); }
    proSave(p); renderPro();
  }
  function proSeasonEnd(p) {
    const s = p.st, avg = s.pj ? s.rt / s.pj : 6, club = teamOf(p.club), champ = s.pts >= SEASON * 2.3;
    p.hist.push({ season: p.season, club: club.name, pj: s.pj, g: s.g, a: s.a, avg: Math.round(avg * 10) / 10, champ });
    if (champ) p.tro.push(`Liga ${club.div === 1 ? 'Primera' : club.div === 2 ? 'Segunda' : 'Primera RFEF'} ${p.season}`);
    // ofertas: clubes de nivel parecido o mejor según tu media y tu nivel
    const o = ovr(p), lvl = o >= 82 && avg >= 7 ? 1 : o >= 72 ? 2 : 3, cand = D().teams.filter(t => t.div >= 1 && t.div <= 3 && t.id !== p.club && t.div <= Math.max(lvl, club.div - (avg >= 7 ? 1 : 0)));
    const str = t => D().STRENGTH[t.id] || ({ 1: 78, 2: 72, 3: 66 }[t.div]);
    const pick = cand.sort((a, b) => Math.abs(str(a) - (o + 2)) - Math.abs(str(b) - (o + 2)) + (Math.random() - 0.5) * 6).slice(0, 3);
    p.offers = pick.map(t => t.id);
    p.age++; for (const k in p.at) { if (p.age >= 31) p.at[k] = clamp(p.at[k] - Math.round(Math.random() * 2), 30, 99); }
    proMsg += `<br>🏁 Fin de la temporada ${p.season}: media ${avg.toFixed(1)}, ${s.g} goles${champ ? ' · 🏆 ¡Campeones!' : ''}. Tienes ofertas: elige tu próximo club.`;
    p.season++; p.mn = 0; p.st = { pj: 0, g: 0, a: 0, rt: 0, w: 0, d: 0, l: 0, pts: 0 };
  }
  function proUp(k) { const p = pro(); if (!p || p.pts <= 0 || p.at[k] >= 99) return; const cost = p.at[k] >= 85 ? 2 : 1; if (p.pts < cost) return toast('Necesitas 2 puntos para subir un atributo por encima de 85.'); p.pts -= cost; p.at[k]++; proSave(p); renderPro(); }
  function proJoin(id) { const p = pro(); if (!p) return; if (id !== 'stay') { p.club = id; p.rep = clamp(p.rep + 3, 0, 100); proMsg = `✍️ Has fichado por el ${teamOf(id).name}.`; } else proMsg = `Te quedas en el ${teamOf(p.club).name}.`; p.offers = null; proSave(p); renderPro(); }
  function renderPro() {
    const el = $('proBox'); if (!el) return; const p = pro();
    if (!p || proNew) {
      const opts = D().teams.filter(t => t.div === 3 || t.div === 2).sort((a, b) => a.div - b.div || a.name.localeCompare(b.name));
      el.innerHTML = `<h3>⭐ Mi carrera de jugador</h3><p class="hint">Creas un futbolista, empiezas con 17 años en un club modesto y controlas <b>solo a tu jugador</b> en cada partido. Con buenas notas subes de nivel, te fichan clubes mejores y te llama la selección.</p>
        <div class="proform"><label>Nombre <input id="proName" maxlength="24" placeholder="Tu nombre de futbolista"></label>
        <label>Posición <select id="proPos">${Object.entries(POS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <label>Dorsal <input id="proNum" type="number" min="1" max="99" value="9"></label>
        <label>Club de inicio <select id="proClub">${opts.map(t => `<option value="${t.id}">${esc(t.name)} (${t.div === 2 ? 'Segunda' : 'Primera RFEF'})</option>`).join('')}</select></label></div>
        <div class="row"><button type="button" class="go" data-pro="create">Crear jugador</button>${p ? '<button type="button" class="mini" data-pro="cancel">Cancelar</button>' : ''}</div>`;
      return;
    }
    const club = teamOf(p.club), o = ovr(p), s = p.st;
    el.innerHTML = `<h3>⭐ ${esc(p.name)} <small>${POS[p.pos]} · ${p.age} años · ${p.num}</small></h3>
      <div class="prohead"><div class="ovr">${o}<small>media</small></div><div><b>${esc(club ? club.name : '')}</b><br><small>Temporada ${p.season} · jornada ${p.mn} de ${SEASON} · ${s.w}V ${s.d}E ${s.l}D · ${s.g} goles · ${s.a} asist.${s.pj ? ` · nota media ${(s.rt / s.pj).toFixed(1)}` : ''}</small><br><small>Fama ${Math.round(p.rep)} · Selección: ${p.natc} partidos${p.natg ? `, ${p.natg} goles` : ''} · Total: ${p.tot.pj} PJ, ${p.tot.g} goles</small></div></div>
      ${proMsg ? `<p class="promsg">${proMsg}</p>` : ''}
      <div class="xpbar"><i style="width:${p.xp}%"></i><span>XP ${p.xp}/100 · Puntos para mejorar: <b>${p.pts}</b></span></div>
      <div class="proat">${Object.keys(ATN).map(k => `<div><span>${ATN[k]}</span><b>${p.at[k]}</b><button type="button" class="mini" data-up="${k}" ${p.pts > 0 && p.at[k] < 99 ? '' : 'disabled'} aria-label="Mejorar ${ATN[k]}">+</button></div>`).join('')}</div>
      ${p.offers ? `<h4>Ofertas para la próxima temporada</h4><div class="row">${p.offers.map(id => { const t = teamOf(id); return `<button type="button" data-join="${id}">${esc(t.name)} <small>(${t.div === 1 ? 'Primera' : t.div === 2 ? 'Segunda' : 'Primera RFEF'})</small></button>`; }).join('')}<button type="button" class="mini" data-join="stay">Quedarme</button></div>`
        : `<div class="row"><button type="button" class="go" data-pro="play">${p.natNext ? '🇪🇸 Jugar con la selección' : '▶ Jugar la jornada'}</button></div>`}
      ${p.tro.length ? `<p class="hint">🏆 ${p.tro.map(esc).join(' · ')}</p>` : ''}
      ${p.hist.length ? `<details><summary>Historial</summary><table class="mini"><tr><th>Temp.</th><th>Club</th><th>PJ</th><th>G</th><th>A</th><th>Nota</th></tr>${p.hist.map(h => `<tr><td>${h.season}</td><td>${esc(h.club)}${h.champ ? ' 🏆' : ''}</td><td>${h.pj}</td><td>${h.g}</td><td>${h.a}</td><td>${h.avg}</td></tr>`).join('')}</table></details>` : ''}
      <p class="hint">En el partido solo controlas a tu jugador. Sin balón, <b>Pase</b> sirve para pedírsela al compañero que la lleva.</p>
      <div class="row"><button type="button" class="mini" data-pro="new">Nuevo jugador</button></div>`;
  }

  // ---------------------------------------------------------------- celebraciones
  const CELP = { abiertos: 0, cruzados: 0, corazon: 0, cielo: 150, escudo: 150, silencio: 200, telefono: 200, rodillas: 250, avion: 250, bebe: 300, baile: 350, voltereta: 450, siuu: 600 };
  const cels = () => ls.get('parada-cels', { own: [], sel: 'azar' });
  window.CELSEL = () => { const c = cels(); return c.sel && c.sel !== 'azar' && (CELP[c.sel] === 0 || c.own.includes(c.sel)) ? c.sel : null; };
  function renderCel() {
    const el = $('celBox'); if (!el || !C()) return; const c = cels(), cr = coins(), N = C().CELS || {};
    el.innerHTML = `<h3>🎉 Celebraciones de gol</h3><p class="hint">Elige cómo celebra tu jugador los goles en el partido 3D. Se compran con monedas 🪙 ${cr != null ? `(tienes <b>${cr}</b>)` : '(las ganas en el modo Manager)'}.</p>
      <div class="cels"><button type="button" data-cel="azar" class="${c.sel === 'azar' ? 'on' : ''}">🎲 Al azar</button>${Object.keys(CELP).filter(k => N[k]).map(k => { const own = CELP[k] === 0 || c.own.includes(k); return `<button type="button" data-cel="${k}" class="${c.sel === k ? 'on' : ''} ${own ? '' : 'lock'}">${esc(N[k])}${own ? '' : ` · ${CELP[k]} 🪙`}</button>`; }).join('')}</div>`;
  }
  function pickCel(k) {
    const c = cels();
    if (k !== 'azar' && CELP[k] > 0 && !c.own.includes(k)) { if (!pay(CELP[k])) return toast(coins() == null ? 'Necesitas monedas: créalas jugando el modo Manager.' : `Te faltan monedas: cuesta ${CELP[k]} 🪙.`); c.own.push(k); toast('¡Celebración comprada!'); }
    c.sel = k; ls.set('parada-cels', c); renderCel();
  }

  // ---------------------------------------------------------------- eventos
  function renderAll() { renderTrain(); renderPro(); renderCel(); }
  function init() {
    const pane = document.querySelector('[data-pane="jugar"]'); if (!pane) return;
    pane.addEventListener('click', e => {
      const d = e.target.closest('[data-drill]'); if (d) return startDrill(d.dataset.drill);
      const c = e.target.closest('[data-cel]'); if (c) return pickCel(c.dataset.cel);
      const u = e.target.closest('[data-up]'); if (u) return proUp(u.dataset.up);
      const j = e.target.closest('[data-join]'); if (j) return proJoin(j.dataset.join);
      const b = e.target.closest('[data-pro]'); if (!b) return; const k = b.dataset.pro;
      if (k === 'create') proCreate({ name: $('proName').value, pos: $('proPos').value, num: $('proNum').value, club: $('proClub').value });
      else if (k === 'play') proPlay();
      else if (k === 'new') { if (confirm('¿Empezar con un jugador nuevo? Perderás la carrera actual.')) { proNew = true; renderPro(); } }
      else if (k === 'cancel') { proNew = false; renderPro(); }
    });
    const tb = document.querySelector('.hubtabs [data-tab="jugar"]'); if (tb) tb.addEventListener('click', renderAll);
    renderAll();
  }
  window.MODOS = { startDrill, proPlay, render: renderAll, get pro() { return pro(); }, ovr };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})();
