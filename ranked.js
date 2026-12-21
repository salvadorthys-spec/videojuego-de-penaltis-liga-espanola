// PARADA · modo competitivo: rangos por puntos (PR) y emparejamiento automático con gente de tu nivel.
// Sin servidor propio: el emparejamiento usa el mismo servicio de PeerJS que el online. Quien espera en una
// "fila" de su rango crea la sala y le pasa el código al que llega; después es un partido online normal.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TIERS = [['Bronce', 0, '#b0773f'], ['Plata', 300, '#b9c3cf'], ['Oro', 700, '#f2c230'], ['Platino', 1200, '#5fd0c4'], ['Diamante', 1800, '#7aa8ff'], ['Élite', 2500, '#c78bff'], ['Leyenda', 3300, '#ff3d7f']];
  const K = 'parada-rk';
  let R; try { R = JSON.parse(localStorage.getItem(K)); } catch (e) { }
  if (!R || typeof R.rp !== 'number') R = { rp: 100, best: 100, w: 0, d: 0, l: 0, hist: [] };
  const save = () => { try { localStorage.setItem(K, JSON.stringify(R)); } catch (e) { } };
  const tierOf = rp => { let i = 0; TIERS.forEach((t, j) => { if (rp >= t[1]) i = j; }); return i; };
  const tierName = rp => { const i = tierOf(rp), t = TIERS[i], nx = TIERS[i + 1]; if (!nx) return t[0]; const div = 3 - Math.min(2, Math.floor((rp - t[1]) / ((nx[1] - t[1]) / 3))); return `${t[0]} ${'I'.repeat(div)}`; };
  const badge = (rp, big) => { const t = TIERS[tierOf(rp)]; return `<span class="rkb${big ? ' big' : ''}" style="--rk:${t[2]}"><i>${['🥉', '🥈', '🥇', '💠', '💎', '👑', '🔥'][tierOf(rp)]}</i>${esc(tierName(rp))}<small>${rp} PR</small></span>`; };

  // ---- resultado: tipo Elo, con mínimo y máximo
  function result(ctx, gf, ga) {
    const opp = ctx && typeof ctx.opp === 'number' ? ctx.opp : R.rp, exp = 1 / (1 + Math.pow(10, (opp - R.rp) / 400));
    const s = gf > ga ? 1 : gf === ga ? 0.5 : 0;
    let d = Math.round(40 * (s - exp)); if (s === 1) d = Math.max(12, d); if (s === 0) d = Math.min(-8, d); if (s === 0.5) d = Math.max(-6, Math.min(8, d));
    if (s === 0 && R.rp < 300) d = Math.round(d / 2); // en Bronce se pierde menos
    const before = tierOf(R.rp); R.rp = Math.max(0, R.rp + d); R.best = Math.max(R.best, R.rp);
    if (s === 1) R.w++; else if (s === 0) R.l++; else R.d++;
    R.hist.unshift({ t: Date.now(), gf, ga, d, opp: ctx && ctx.oppName || 'Rival', rp: R.rp }); R.hist = R.hist.slice(0, 20); save();
    const after = tierOf(R.rp);
    setTimeout(() => {
      if (window.__parada && window.__parada.C) { }
      const C = window.PARADA_CORE; if (C && C.toast) C.toast(`Competitivo: ${d >= 0 ? '+' : ''}${d} PR · ${tierName(R.rp)}${after > before ? ' · ¡ASCIENDES!' : after < before ? ' · bajas de rango' : ''}`);
      render();
    }, 3600);
    if (window.CUENTA) try { CUENTA.record({ mode: 'competitivo', gf, ga }); } catch (e) { }
  }

  // ---- emparejamiento
  const MM = { on: false, peer: null, t0: 0, timer: null };
  const say = m => { const el = $('rkMsg'); if (el) el.textContent = m; };
  function stopMM(msg) { MM.on = false; clearTimeout(MM.timer); try { MM.peer && MM.peer.destroy(); } catch (e) { } MM.peer = null; if (msg != null) say(msg); render(); }
  const tryOpen = (peer, id, ms) => new Promise(res => { let done = false; const c = peer.connect(id, { reliable: true }); const onErr = e => { if (e && e.type === 'peer-unavailable') fin(null); };
    const fin = v => { if (!done) { done = true; peer.off && peer.off('error', onErr); if (!v) try { c.close(); } catch (e) { } res(v); } };
    c.on('open', () => fin(c)); c.on('error', () => fin(null)); setTimeout(() => fin(null), ms); peer.on('error', onErr); });
  // conecta con quien espera en una fila y le pide la sala; true si ya estás entrando al partido
  async function askRoom(peer, id, me) {
    const c = await tryOpen(peer, id, 25000); (MM.log = MM.log || []).push(id + (c ? ' ok' : ' no')); if (MM.log.length > 12) MM.log.shift(); if (!c || !MM.on) return false;
    say('¡Rival encontrado! Preparando la sala…');
    const room = await new Promise(r => { c.on('data', d => { if (d && d.t === 'rk-room') r(d); else if (d && d.t === 'rk-busy') r(null); }); c.send({ t: 'rk-hi', rp: R.rp, name: me && me.user }); setTimeout(() => r(null), 15000); });
    if (!room || !MM.on) { try { c.close(); } catch (e) { } return false; }
    stopMM('Entrando en el partido…');
    PARTIDO.net.ctx = { ranked: true, opp: room.rp, oppName: room.name };
    PARTIDO.net.join(room.code); return true;
  }
  async function search() {
    if (MM.on || !window.PARTIDO) return;
    if (PARTIDO.net.busy) return say('Ya estás en una sala online.');
    try { await PARTIDO.net.loadPeer(); } catch (e) { return say(e.message); }
    MM.on = true; MM.t0 = Date.now(); render(); say('Buscando rival de tu nivel…');
    MM.timer = setTimeout(() => { if (MM.on) stopMM('No hemos encontrado a nadie ahora mismo. Vuelve a probar en un rato (o reta a un amigo).'); }, 180000);
    const my = tierOf(R.rp), near = [Math.max(0, my - 1), my, Math.min(TIERS.length - 1, my + 1)].filter((v, i, a) => a.indexOf(v) === i);
    const me = window.CUENTA && CUENTA.pub ? CUENTA.pub() : null, SLOTS = 3;
    // te pones en la primera fila libre de tu rango; mientras esperas buscas a quien espere en una fila "anterior"
    // (rango más bajo, o el tuyo con número menor). Así dos que buscan a la vez siempre acaban encontrándose.
    for (let n = 1; n <= SLOTS && MM.on; n++) {
      const p = MM.peer = new window.Peer(`parada-rk-${my}-${n}`, PARTIDO.net.PEER_OPT);
      const got = await new Promise(r => { p.on('open', () => r(true)); p.on('error', () => r(false)); setTimeout(() => r(false), 10000); });
      if (!got) { try { p.destroy(); } catch (e) { } continue; }
      if (!MM.on) { try { p.destroy(); } catch (e) { } return; }
      let busy = false;
      p.on('connection', c => {
        c.on('data', d => {
          if (!d || d.t !== 'rk-hi' || !MM.on) return;
          if (busy) { try { c.send({ t: 'rk-busy' }); } catch (e) { } return; }
          busy = true; say('¡Rival encontrado! Creando la sala…');
          PARTIDO.net.ctx = { ranked: true, opp: d.rp, oppName: d.name };
          PARTIDO.net.host(code => { const nm = $('netMsg'); if (nm) nm.textContent = 'Competitivo: rival encontrado, entrando en el partido…'; try { c.send({ t: 'rk-room', code, rp: R.rp, name: me && me.user }); } catch (e) { } setTimeout(() => stopMM(''), 1500); });
        });
      });
      say(`En la fila de ${TIERS[my][0]}: buscando rival… (puedes seguir mirando el menú)`);
      const before = [];
      for (const b of near) for (let m = 1; m <= SLOTS; m++) if (b < my || (b === my && m < n)) before.push(`parada-rk-${b}-${m}`);
      while (MM.on && !busy && MM.peer === p) {
        for (const id of before) { if (!MM.on || busy) return; if (await askRoom(p, id, me)) return; }
        await new Promise(r => setTimeout(r, 4000));
      }
      return;
    }
    if (MM.on) stopMM('Las filas de tu rango están llenas. Vuelve a probar en un momento.');
  }

  // ---- pantalla
  function render() {
    const box = $('rkBox'); if (!box) return;
    const tot = R.w + R.d + R.l, t = tierOf(R.rp), nx = TIERS[t + 1];
    const fr = window.CUENTA ? Object.values(CUENTA.friends || {}).filter(f => f.rk && typeof f.rk.rp === 'number') : [];
    const me = window.CUENTA && CUENTA.pub ? CUENTA.pub() : { user: 'Tú' };
    const rows = [{ user: (me && me.user) || 'Tú', rp: R.rp, me: true }].concat(fr.map(f => ({ user: f.user, rp: f.rk.rp }))).sort((a, b) => b.rp - a.rp);
    box.innerHTML = `<div class="rktop">${badge(R.rp, true)}<div><p>${tot ? `${R.w} V · ${R.d} E · ${R.l} D · mejor: ${esc(tierName(R.best))}` : 'Aún no has jugado partidos competitivos.'}</p>
      ${nx ? `<div class="rkbar"><i style="width:${Math.round((R.rp - TIERS[t][1]) / (nx[1] - TIERS[t][1]) * 100)}%"></i></div><small class="hint">${nx[1] - R.rp} PR para ${nx[0]}</small>` : '<small class="hint">Rango máximo</small>'}</div>
      <button type="button" id="rkGo" class="go">${MM.on ? 'Cancelar búsqueda' : 'Buscar partida'}</button></div>
      <p id="rkMsg" class="olmsg" aria-live="polite"></p>
      <div class="rkcols"><div><h4>Clasificación con tus amigos</h4><ol class="rklist">${rows.map(r => `<li class="${r.me ? 'me' : ''}"><b>${esc(r.user)}</b>${badge(r.rp)}</li>`).join('')}</ol></div>
      <div><h4>Últimos partidos</h4><ul class="rkhist">${R.hist.slice(0, 6).map(h => `<li class="${h.gf > h.ga ? 'w' : h.gf < h.ga ? 'l' : 'd'}">${h.gf}–${h.ga} vs ${esc(h.opp)} <b>${h.d >= 0 ? '+' : ''}${h.d}</b></li>`).join('') || '<li class="hint">—</li>'}</ul></div></div>
      <p class="hint">Rangos: ${TIERS.map(x => x[0]).join(' → ')}. Ganar a alguien de más nivel da más puntos. Se juega con el equipo que tengas elegido en Jugar.</p>`;
  }
  document.addEventListener('click', e => { if (e.target.closest('#rkGo')) { if (MM.on) stopMM('Búsqueda cancelada.'); else search(); } });

  // ---- copia de seguridad de todo lo guardado en este dispositivo
  function backup() {
    const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('parada-')) data[k] = localStorage.getItem(k); }
    const blob = new Blob([JSON.stringify({ app: 'PARADA', v: 1, at: new Date().toISOString(), data })], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `parada-copia-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); const m = $('bkMsg'); if (m) m.textContent = 'Copia descargada. Guárdala en un sitio seguro.';
  }
  function restore(file) {
    const m = $('bkMsg'), r = new FileReader();
    r.onload = () => {
      try { const o = JSON.parse(r.result); if (!o || o.app !== 'PARADA' || !o.data) throw 0;
        if (!confirm('Esto sustituye la cuenta, amigos, torneos y la carrera de manager de este dispositivo por los de la copia. ¿Seguir?')) return;
        Object.keys(o.data).forEach(k => { if (k.startsWith('parada-')) localStorage.setItem(k, o.data[k]); });
        if (m) m.textContent = 'Copia cargada. Recargando…'; setTimeout(() => location.reload(), 600);
      } catch (e) { if (m) m.textContent = 'Ese archivo no es una copia de PARADA.'; }
    };
    r.readAsText(file);
  }
  function init() {
    render();
    const s = $('bkSave'), l = $('bkLoad'); if (s) s.onclick = backup; if (l) l.onchange = e => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; };
    document.addEventListener('click', e => { const t = e.target.closest('[data-tab="online"]'); if (t) setTimeout(render, 50); });
  }
  window.RANKED = { result, render, tierName, tierOf, badge, get R() { return R; }, search, cancel: () => stopMM(''), get mm() { return { on: MM.on, id: MM.peer && MM.peer.id, open: MM.peer && MM.peer.open, log: MM.log }; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
