// PARADA · la nube (Firebase): partida guardada en la nube con un código para pasarla a otro dispositivo,
// y clasificaciones mundiales del modo competitivo y de los managers.
// Se habla directamente con la API web de Firebase (sin librerías): cuenta anónima + base de datos Firestore.
// Los datos de configuración de abajo son públicos por diseño: van dentro de cualquier web que use Firebase.
// La seguridad la ponen las reglas de la base de datos (ver README).
(function () {
  const CFG = { apiKey: 'AIzaSyCW91Ob1pSnrRqOcPJAvTTQYxyr0JkJOTU', projectId: 'parada-futbol' };
  const FS = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
  const K_AUTH = 'parada-nube-auth', K_NUBE = 'parada-nube';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const toast = m => { const C = window.PARADA_CORE; if (C && C.toast) C.toast(m); };
  let N = load(K_NUBE, {}) || {};
  const saveN = () => store(K_NUBE, N);

  // ---------------------------------------------------------------- cuenta anónima
  let tok = null, exp = 0, uid = null;
  async function token() {
    if (tok && Date.now() < exp - 60000) return tok;
    const a = load(K_AUTH, null);
    if (a && a.rt) {
      const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt) });
      if (r.ok) { const j = await r.json(); tok = j.id_token; exp = Date.now() + (+j.expires_in || 3600) * 1000; uid = j.user_id; store(K_AUTH, { uid, rt: j.refresh_token }); return tok; }
    }
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error && j.error.message === 'CONFIGURATION_NOT_FOUND' ? 'La nube todavía no está activada.' : 'No se pudo conectar con la nube.');
    tok = j.idToken; exp = Date.now() + (+j.expiresIn || 3600) * 1000; uid = j.localId; store(K_AUTH, { uid, rt: j.refreshToken });
    return tok;
  }
  // ---------------------------------------------------------------- base de datos (Firestore por REST)
  const enc = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : v == null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: encF(v) } };
  const encF = o => { const f = {}; for (const k in o) if (o[k] !== undefined) f[k] = enc(o[k]); return f; };
  const dec = x => !x ? null : 'stringValue' in x ? x.stringValue : 'integerValue' in x ? +x.integerValue : 'doubleValue' in x ? x.doubleValue : 'booleanValue' in x ? x.booleanValue : 'arrayValue' in x ? (x.arrayValue.values || []).map(dec) : 'mapValue' in x ? decF(x.mapValue.fields || {}) : null;
  const decF = f => { const o = {}; for (const k in f) o[k] = dec(f[k]); return o; };
  async function api(method, path, body) {
    const t = await token();
    const r = await fetch(FS + path, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(r.status === 403 ? 'La base de datos no deja hacer esto (revisa las reglas).' : (j.error && j.error.message) || 'Error de la nube'); e.status = r.status; throw e; }
    return j;
  }
  const setDoc = (path, o) => api('PATCH', '/' + path, { fields: encF(o) });
  const getDoc = async path => { const j = await api('GET', '/' + path); return j && j.fields ? decF(j.fields) : null; };
  // consulta en una subcolección (p. ej. retos/2026-12-21/r) ordenada por un campo
  async function topIn(parent, coll, field, n) {
    const t = await token(); const r = await fetch(`${FS}/${parent}:runQuery`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit: n } }) });
    const j = await r.json().catch(() => []); if (!r.ok) throw new Error(r.status === 403 ? 'La base de datos no deja hacer esto (revisa las reglas).' : 'Error de la nube');
    return (j || []).filter(x => x.document).map(x => Object.assign(decF(x.document.fields || {}), { id: x.document.name.split('/').pop() }));
  }
  // cambia solo algunos campos (también dentro de mapas: 'm.`uid`'); exists: el documento tiene que existir ya
  const fp = f => f.split('.').map(x => /^[A-Za-z_][A-Za-z_0-9]*$/.test(x) ? x : '`' + x + '`').join('.');
  async function patch(path, o, fields, exists) {
    const q = fields.map(f => 'updateMask.fieldPaths=' + encodeURIComponent(fp(f))).join('&') + (exists ? '&currentDocument.exists=true' : '');
    return api('PATCH', '/' + path + '?' + q, { fields: encF(o) });
  }
  async function top(coll, field, n) {
    const j = await api('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: coll }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit: n } });
    return (j || []).filter(x => x.document).map(x => Object.assign(decF(x.document.fields || {}), { id: x.document.name.split('/').pop() }));
  }

  // ---------------------------------------------------------------- partida en la nube
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newKey = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => ABC[b % 32]).join(''); };
  const fmtKey = k => k.replace(/(.{4})(?=.)/g, '$1-');
  const cleanKey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  function snapshot() {
    if (window.MGR && MGR.saveNow) try { MGR.saveNow(); } catch (e) { }
    const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('parada-') && k !== K_NUBE) data[k] = localStorage.getItem(k); }
    return JSON.stringify(data);
  }
  async function pack(json) {
    if (window.CompressionStream) { const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); return { z: 1, s: b64(buf) }; }
    return { z: 0, s: json };
  }
  async function unpack(z, s) {
    if (!z) return s;
    if (!window.DecompressionStream) throw new Error('Este navegador es demasiado antiguo para cargar la copia. Actualízalo.');
    return await new Response(new Blob([unb64(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i += 7) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + s.length; };
  let busy = false;
  async function upload(manual) {
    if (busy) return; busy = true;
    try {
      if (!N.key) { N.key = newKey(); saveN(); }
      const json = snapshot(), h = hash(json);
      if (!manual && h === N.hash) return;
      const p = await pack(json), CH = 700000, parts = [];
      for (let i = 0; i < p.s.length; i += CH) parts.push(p.s.slice(i, i + CH));
      if (parts.length > 8) throw new Error('La partida es demasiado grande para la nube.');
      for (let i = 0; i < parts.length; i++) await setDoc(`saves/${N.key}/p/${i}`, { d: parts[i] });
      const who = (window.CUENTA && CUENTA.acc && CUENTA.acc.user) || '';
      await setDoc(`saves/${N.key}`, { n: parts.length, z: p.z, at: Date.now(), v: 1, who: String(who).slice(0, 20) });
      N.hash = h; N.at = Date.now(); N.err = ''; saveN(); if (window.CUENTA && CUENTA.hit && !N.achd) { N.achd = 1; saveN(); CUENTA.hit('nube'); }
      if (manual) toast('☁️ Partida guardada en la nube');
      pushBoards().catch(() => { });
    } catch (e) { N.err = e.message; saveN(); if (manual) toast('☁️ ' + e.message); }
    finally { busy = false; render(); }
  }
  async function download(code) {
    const key = cleanKey(code); if (key.length < 16) throw new Error('El código tiene 16 letras y números. Revísalo.');
    const h = await getDoc(`saves/${key}`); if (!h) throw new Error('No hay ninguna partida con ese código.');
    const parts = []; for (let i = 0; i < h.n; i++) { const d = await getDoc(`saves/${key}/p/${i}`); if (!d) throw new Error('La copia está incompleta. Vuelve a guardarla desde el otro dispositivo.'); parts.push(d.d); }
    const data = JSON.parse(await unpack(h.z, parts.join('')));
    return { key, h, data };
  }
  function apply(r) {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('parada-') && k !== K_NUBE) localStorage.removeItem(k); }
    for (const k in r.data) if (k.startsWith('parada-') && k !== K_NUBE) try { localStorage.setItem(k, r.data[k]); } catch (e) { }
    N = { key: r.key, auto: true, at: Date.now(), hash: '' }; saveN();
    location.reload();
  }

  // ---------------------------------------------------------------- clasificaciones mundiales
  const name = () => String((window.CUENTA && CUENTA.acc && CUENTA.acc.user) || (window.MGR && MGR.S && MGR.S.mgr && MGR.S.mgr.name) || 'Jugador').slice(0, 20);
  async function pushBoards() {
    await token();
    const jobs = [];
    const R = window.RANKED && RANKED.R;
    if (R && (R.w + R.d + R.l) > 0) jobs.push(setDoc(`rank/${uid}`, { n: name(), c: clubName(), rp: Math.round(R.rp), w: R.w, d: R.d, l: R.l, t: Date.now() }));
    const S = window.MGR && MGR.S;
    if (S && S.mgr) {
      const t = MGR.T(S.club) || {}, tit = (S.mgr.trophies || []).length, div = t.div || 2;
      const pts = Math.round(tit * 100 + (div === 1 ? 60 : 0) + (S.mgr.rep || 0) + (S.mgr.w || 0) * 2);
      jobs.push(setDoc(`mgr/${uid}`, { n: name(), c: String(t.name || '').slice(0, 30), div, temp: (S.mgr.seasons || 0) + 1, rep: Math.round(S.mgr.rep || 0), tit, pts, t: Date.now() }));
    }
    await Promise.all(jobs);
  }
  const clubName = () => { const S = window.MGR && MGR.S; return String(S ? (MGR.T(S.club) || {}).name || '' : '').slice(0, 30); };
  let board = 'rank', boardData = {}, boardErr = '';
  async function loadBoard(k) {
    board = k || board; boardErr = ''; renderWorld();
    try { await pushBoards().catch(() => { }); boardData[board] = await top(board, board === 'rank' ? 'rp' : 'pts', 50); if (uid && boardData[board].some(x => x.id === uid) && window.CUENTA && CUENTA.hit && !N.topd) { N.topd = 1; saveN(); CUENTA.hit('top50'); } }
    catch (e) { boardErr = e.message; }
    renderWorld();
  }

  // ---------------------------------------------------------------- interfaz
  const ago = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
  function render() {
    const el = $('nubeBox'); if (!el) return;
    el.innerHTML = `<p class="hint">Guarda tu partida en internet (carrera de manager, cuenta, amigos, torneos y competitivo) para no perderla y para seguir jugando en otro dispositivo.</p>
      ${N.key ? `<p>Tu código de la nube: <b class="nkey">${fmtKey(N.key)}</b> <button type="button" class="mini" id="nbCopy">Copiar</button></p><p class="hint">Apúntalo o guárdalo: con este código cargas tu partida en el móvil, la tablet o el ordenador. No se lo des a nadie.</p>
        <p class="hint">Última vez guardada: <b>${ago(N.at)}</b>${N.err ? ` · <span class="bad">${esc(N.err)}</span>` : ''}</p>` : ''}
      <div class="ctlrow"><button type="button" id="nbSave" class="go">${N.key ? 'Guardar ahora' : 'Activar la nube y guardar'}</button>${N.key ? `<label class="chk"><input type="checkbox" id="nbAuto" ${N.auto !== false ? 'checked' : ''}> Guardar sola cada pocos minutos</label>` : ''}</div>
      <h4>Cargar una partida de otro dispositivo</h4><div class="ctlrow"><input id="nbCode" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" aria-label="Código de la nube" maxlength="24"><button type="button" id="nbLoad">Cargar</button></div>
      <p id="nbMsg" class="hint" aria-live="polite"></p>`;
    $('nbSave').onclick = () => { $('nbMsg').textContent = 'Guardando…'; N.auto = N.auto !== false; saveN(); upload(true); };
    if ($('nbAuto')) $('nbAuto').onchange = e => { N.auto = e.target.checked; saveN(); };
    if ($('nbCopy')) $('nbCopy').onclick = () => { try { navigator.clipboard.writeText(fmtKey(N.key)); toast('Código copiado'); } catch (e) { } };
    $('nbLoad').onclick = async () => {
      const m = $('nbMsg'); m.textContent = 'Buscando la partida…';
      try { const r = await download($('nbCode').value); m.textContent = '';
        if (!confirm(`Se ha encontrado la partida${r.h.who ? ' de ' + r.h.who : ''} guardada ${ago(r.h.at)}. Se cambiará por la de este dispositivo. ¿Cargarla?`)) return;
        apply(r);
      } catch (e) { m.textContent = e.message; }
    };
  }
  function renderWorld() {
    const el = $('mundoBox'); if (!el) return;
    const me = uid || (load(K_AUTH, {}) || {}).uid, list = boardData[board];
    const row = (x, i) => board === 'rank'
      ? `<tr data-uid="${esc(x.id)}" class="${x.id === me ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(x.n)}</b><small>${esc(x.c || '')}</small></td><td>${window.RANKED ? RANKED.badge(x.rp) : x.rp}</td><td>${x.w}-${x.d}-${x.l}</td></tr>`
      : `<tr data-uid="${esc(x.id)}" class="${x.id === me ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(x.n)}</b><small>${esc(x.c)} · ${x.div === 1 ? 'Primera' : 'Segunda'} · temporada ${x.temp}</small></td><td>🏆 ${x.tit}</td><td><b>${x.pts}</b></td></tr>`;
    el.innerHTML = `<div class="seg3 wtabs"><button type="button" data-w="rank" class="${board === 'rank' ? 'on' : ''}">Competitivo</button><button type="button" data-w="mgr" class="${board === 'mgr' ? 'on' : ''}">Managers</button></div>
      ${boardErr ? `<p class="bad">${esc(boardErr)}</p>` : !list ? '<p class="hint">Cargando la clasificación…</p>' : !list.length ? '<p class="hint">Todavía no hay nadie. ¡Sé el primero!</p>'
        : `<div class="tscroll"><table class="mt wtab"><tr><th>#</th><th>${board === 'rank' ? 'Jugador' : 'Manager'}</th><th>${board === 'rank' ? 'Rango' : 'Títulos'}</th><th>${board === 'rank' ? 'G-E-P' : 'Puntos'}</th></tr>${list.map(row).join('')}</table></div>`}
      <p class="hint">${board === 'rank' ? 'Los 50 mejores del modo competitivo de todo el mundo.' : 'Los 50 mejores managers: puntos por títulos, reputación, victorias y estar en Primera.'} <button type="button" class="mini" id="wRef">Actualizar</button></p>`;
    el.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => loadBoard(b.dataset.w); });
    $('wRef').onclick = () => loadBoard();
  }
  function init() {
    render(); renderWorld();
    const on = document.querySelector('.hubtabs [data-tab="online"]'); if (on) on.addEventListener('click', () => loadBoard());
    const aj = document.querySelector('.hubtabs [data-tab="ajustes"]'); if (aj) aj.addEventListener('click', render);
    // guardado automático: cada 3 minutos si algo ha cambiado, y al salir de la página
    setInterval(() => { if (N.key && N.auto !== false && !document.hidden && !(window.PARTIDO && PARTIDO.active)) upload(false); }, 180000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && N.key && N.auto !== false) upload(false); });
    // el competitivo sube tu puntuación al acabar cada partida
    if (window.RANKED && RANKED.result) { const r0 = RANKED.result; RANKED.result = function () { const v = r0.apply(this, arguments); setTimeout(() => pushBoards().catch(() => { }), 500); return v; }; }
  }
  window.NUBE = { api, setDoc, getDoc, topIn, patch, name: () => name(), clubName: () => clubName(), boardRows: () => boardData, upload, download, pushBoards, top, token, get key() { return N.key; }, get uid() { return uid; }, render, loadBoard };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
