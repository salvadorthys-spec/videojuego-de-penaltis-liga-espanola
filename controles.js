// PARADA · controles personalizables: botones táctiles (nombre, posición, tamaño y acción), teclado y mando,
// con formatos ya hechos. Se guarda en este dispositivo ('parada-ctl').
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ACTIONS = {
    pass: { n: 'Pase', alt: 'Cambiar', d: 'Pase al pie. Sin balón cambia de jugador.' },
    shoot: { n: 'Tiro', alt: 'Entrada', d: 'Tiro potente (mantén para cargar). Sin balón, entrada.' },
    finesse: { n: 'Colocado', d: 'Tiro colocado: menos fuerza y más precisión, al palo largo.' },
    lob: { n: 'Largo', d: 'Pase largo o centro por alto.' },
    through: { n: 'Al hueco', d: 'Pase al espacio, por delante del compañero.' },
    skill: { n: 'Regate', d: 'Amago y arrancada: durante un momento es muy difícil quitarte el balón.' },
    sprint: { n: 'Sprint', d: 'Correr más rápido (gasta más energía).' },
    press: { n: 'Presión', d: 'Mantén pulsado: tu jugador y los compañeros más cercanos presionan al rival que lleva el balón.' },
    sw: { n: 'Cambiar', d: 'Cambia al jugador más cercano al balón.' },
  };
  const COLORS = { pass: '#c8f560', shoot: '#ff3d7f', finesse: '#ffb43d', lob: '#58b7ff', through: '#3de0c0', skill: '#c78bff', sprint: '#2b3a52', press: '#e0573d', sw: '#5b6b82' };
  // x, y: distancia del centro del botón al borde derecho y al de abajo, en % del ancho/alto de la pantalla
  const B = (a, x, y, s, label) => ({ a, x, y, s: s || 1, label: label || '' });
  const PRESETS = {
    clasico: { n: 'Clásico', d: 'Pase, tiro y sprint, más pase largo y regate.', btns: [B('shoot', 9, 17, 1.15), B('pass', 22, 11), B('sprint', 22, 30, 0.8), B('lob', 9, 39, 0.8), B('skill', 34, 22, 0.75)] },
    simple: { n: 'Simple', d: 'Solo tres botones grandes: ideal para empezar.', btns: [B('shoot', 9, 17, 1.2), B('pass', 23, 12, 1.05), B('sprint', 21, 33, 0.85)] },
    completo: { n: 'Completo', d: 'Todas las acciones: al hueco, colocado, regate y presión.', btns: [B('shoot', 7, 16, 1.05), B('pass', 18, 11, 0.95), B('finesse', 7, 44, 0.8), B('through', 29, 11, 0.8), B('lob', 18, 37, 0.8), B('skill', 29, 37, 0.8), B('sprint', 40, 13, 0.75), B('press', 40, 37, 0.75)] },
    zurdo: { n: 'Zurdo', d: 'Botones a la izquierda y joystick a la derecha.', mirror: true, btns: [B('shoot', 9, 17, 1.15), B('pass', 22, 11), B('sprint', 22, 30, 0.8), B('lob', 9, 39, 0.8), B('skill', 34, 22, 0.75)] },
  };
  const KEYS0 = { j: 'pass', ' ': 'pass', k: 'shoot', enter: 'shoot', u: 'finesse', l: 'lob', i: 'through', o: 'skill', shift: 'sprint', f: 'press', q: 'sw', e: 'sw' };
  const PAD0 = { 0: 'pass', 1: 'shoot', 2: 'lob', 3: 'through', 4: 'sw', 5: 'sprint', 6: 'press', 7: 'finesse', 10: 'skill', 11: 'skill' };
  const PADN = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 10: 'L3', 11: 'R3' };
  const clone = o => JSON.parse(JSON.stringify(o));
  function fresh(p) { const P = PRESETS[p] || PRESETS.clasico; return { preset: p, mirror: !!P.mirror, btns: clone(P.btns), keys: Object.assign({}, KEYS0), pad: Object.assign({}, PAD0) }; }
  let cfg; try { cfg = JSON.parse(localStorage.getItem('parada-ctl')); } catch (e) { }
  if (!cfg || !cfg.btns) cfg = fresh('clasico');
  const save = () => { try { localStorage.setItem('parada-ctl', JSON.stringify(cfg)); } catch (e) { } };
  const press = (a, d) => { if (window.PARTIDO && PARTIDO.press) PARTIDO.press(a, d); };
  const labelOf = b => b.label || ACTIONS[b.a].n;

  // ---- botones táctiles del partido
  function place(el, b) {
    const sz = Math.round(Math.min(88, Math.max(56, Math.min(innerHeight * 0.19, innerWidth * 0.11))) * (b.s || 1));
    Object.assign(el.style, { width: sz + 'px', height: sz + 'px', bottom: `calc(${b.y}% - ${sz / 2}px)`, background: COLORS[b.a] || '#333', color: ['sprint', 'sw', 'press', 'skill'].includes(b.a) ? '#fff' : '#111', fontSize: Math.max(10, Math.round(sz * 0.18)) + 'px' });
    if (cfg.mirror) { el.style.left = `calc(${b.x}% - ${sz / 2}px)`; el.style.right = ''; } else { el.style.right = `calc(${b.x}% - ${sz / 2}px)`; el.style.left = ''; }
  }
  function render() {
    const box = $('pbtns'); if (!box) return;
    box.innerHTML = ''; document.body.classList.toggle('mirror', !!cfg.mirror);
    cfg.btns.forEach((b, i) => {
      const el = document.createElement('button'); el.type = 'button'; el.className = 'cb'; el.dataset.a = b.a; el.dataset.i = i;
      if (b.a === 'pass') el.id = 'pbPass'; else if (b.a === 'shoot') el.id = 'pbShoot'; else if (b.a === 'sprint') el.id = 'pbSprint';
      el.textContent = labelOf(b); place(el, b);
      el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (er) { } el.classList.add('dn'); press(b.a, true); });
      const up = () => { el.classList.remove('dn'); press(b.a, false); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      box.appendChild(el);
    });
  }
  // el partido llama a esto en cada fotograma: con o sin balón cambia el texto de pase y tiro (si no lo has renombrado)
  let lastCtx = '';
  function ctx(have, thr) {
    const k = (have ? 1 : 0) + (thr ? 2 : 0); if (k + '' === lastCtx) return; lastCtx = k + '';
    document.querySelectorAll('#pbtns .cb').forEach(el => {
      const b = cfg.btns[+el.dataset.i]; if (!b || b.label) return; const A = ACTIONS[b.a];
      el.textContent = b.a === 'pass' && thr ? 'Sacar' : !have && A.alt ? A.alt : A.n;
    });
  }
  const keyAction = k => cfg.keys[k] || null;
  const padMap = () => Object.entries(cfg.pad).map(([i, a]) => [+i, a]);

  // ---- editor (en Ajustes)
  let sel = -1, listening = null;
  function editor() {
    const box = $('ctlEditor'); if (!box) return;
    const P = cfg.preset;
    box.innerHTML = `<div class="ctlpre">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}" class="${P === k ? 'on' : ''}"><b>${esc(p.n)}</b><small>${esc(p.d)}</small></button>`).join('')}</div>
      <p class="hint">Toca un botón de la pantalla de ejemplo para renombrarlo, cambiar su acción o su tamaño. Arrástralo para moverlo.</p>
      <div class="ctlprev${cfg.mirror ? ' mirror' : ''}" id="ctlPrev"><div class="joyp"></div>${cfg.btns.map((b, i) => `<span class="pb${i === sel ? ' sel' : ''}" data-i="${i}" style="${prevStyle(b)}">${esc(labelOf(b))}</span>`).join('')}</div>
      <div class="ctlrow"><label><input type="checkbox" id="ctlMirror" ${cfg.mirror ? 'checked' : ''}> Joystick a la derecha (zurdo)</label><button type="button" class="mini" data-cadd>+ Añadir botón</button><button type="button" class="mini" data-creset>Restablecer</button></div>
      ${sel >= 0 && cfg.btns[sel] ? selPanel(cfg.btns[sel]) : ''}
      <h4>Teclado</h4><div class="ctlmap">${Object.keys(ACTIONS).map(a => `<div><span>${esc(ACTIONS[a].n)}</span><span>${Object.entries(cfg.keys).filter(([, v]) => v === a).map(([k]) => `<kbd>${esc(kname(k))}</kbd>`).join(' ') || '—'}</span><button type="button" class="mini" data-kbind="${a}">${listening === a ? 'Pulsa una tecla…' : 'Asignar tecla'}</button></div>`).join('')}</div>
      <p class="hint">Moverse: WASD o flechas · Pausa: P o Esc.</p>
      <h4>Mando</h4><div class="ctlmap">${Object.entries(PADN).map(([i, n]) => `<div><span><kbd>${n}</kbd></span><select data-pad="${i}"><option value="">(nada)</option>${Object.keys(ACTIONS).map(a => `<option value="${a}" ${cfg.pad[i] === a ? 'selected' : ''}>${esc(ACTIONS[a].n)}</option>`).join('')}</select></div>`).join('')}</div>
      <h4>Qué hace cada acción</h4><ul class="ctlhelp">${Object.values(ACTIONS).map(A => `<li><b>${esc(A.n)}:</b> ${esc(A.d)}</li>`).join('')}</ul>`;
  }
  const kname = k => ({ ' ': 'Espacio', enter: 'Enter', shift: 'Shift', control: 'Ctrl', alt: 'Alt', tab: 'Tab' }[k] || k.toUpperCase());
  const prevStyle = b => { const s = +(9 * (b.s || 1)).toFixed(2); return `width:${s}%;aspect-ratio:1;transform:translate(${cfg.mirror ? '-50%' : '50%'},50%);bottom:${b.y}%;${cfg.mirror ? 'left' : 'right'}:${b.x}%;background:${COLORS[b.a]};color:${['sprint', 'sw', 'press', 'skill'].includes(b.a) ? '#fff' : '#111'}`; };
  const selPanel = b => `<div class="ctlsel"><label>Nombre <input data-cl maxlength="10" value="${esc(b.label)}" placeholder="${esc(ACTIONS[b.a].n)}"></label>
    <label>Acción <select data-ca>${Object.keys(ACTIONS).map(a => `<option value="${a}" ${b.a === a ? 'selected' : ''}>${esc(ACTIONS[a].n)}</option>`).join('')}</select></label>
    <label>Tamaño <input type="range" data-cs min="0.6" max="1.4" step="0.05" value="${b.s || 1}"></label><button type="button" class="mini" data-cdel>Quitar botón</button></div>`;
  function changed() { cfg.preset = 'custom'; save(); render(); }
  function initEditor() {
    const box = $('ctlEditor'); if (!box) return;
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.preset) { cfg = fresh(t.dataset.preset); sel = -1; save(); render(); editor(); }
      else if (t.hasAttribute('data-cadd')) { if (cfg.btns.length >= 10) return; cfg.btns.push(B('press', 50, 50, 0.8)); sel = cfg.btns.length - 1; changed(); editor(); }
      else if (t.hasAttribute('data-creset')) { cfg = fresh('clasico'); sel = -1; save(); render(); editor(); }
      else if (t.hasAttribute('data-cdel')) { cfg.btns.splice(sel, 1); sel = -1; changed(); editor(); }
      else if (t.dataset.kbind) { listening = listening === t.dataset.kbind ? null : t.dataset.kbind; editor(); }
    });
    box.addEventListener('input', e => {
      const t = e.target, b = cfg.btns[sel];
      if (t.id === 'ctlMirror') { cfg.mirror = t.checked; changed(); editor(); return; }
      if (t.dataset.pad != null) { if (t.value) cfg.pad[t.dataset.pad] = t.value; else delete cfg.pad[t.dataset.pad]; save(); return; }
      if (!b) return;
      if (t.hasAttribute('data-cl')) { b.label = t.value.trim(); changed(); const pv = box.querySelector(`.pb[data-i="${sel}"]`); if (pv) pv.textContent = labelOf(b); }
      else if (t.hasAttribute('data-ca')) { b.a = t.value; changed(); editor(); }
      else if (t.hasAttribute('data-cs')) { b.s = +t.value; changed(); const pv = box.querySelector(`.pb[data-i="${sel}"]`); if (pv) pv.setAttribute('style', prevStyle(b)); }
    });
    // arrastrar los botones en la pantalla de ejemplo
    let drag = null;
    box.addEventListener('pointerdown', e => {
      const pb = e.target.closest('.pb'); if (!pb) return; e.preventDefault();
      const i = +pb.dataset.i, r = $('ctlPrev').getBoundingClientRect(); drag = { i, r, moved: false, x0: e.clientX, y0: e.clientY, el: pb };
      try { pb.setPointerCapture(e.pointerId); } catch (er) { }
    });
    box.addEventListener('pointermove', e => {
      if (!drag) return; if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4) drag.moved = true; if (!drag.moved) return;
      const b = cfg.btns[drag.i], r = drag.r, fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      b.x = Math.round(Math.max(4, Math.min(96, (cfg.mirror ? fx : 1 - fx) * 100))); b.y = Math.round(Math.max(6, Math.min(94, (1 - fy) * 100)));
      drag.el.setAttribute('style', prevStyle(b));
    });
    const end = () => { if (!drag) return; const d = drag; drag = null; if (d.moved) changed(); else sel = sel === d.i ? -1 : d.i; editor(); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    addEventListener('keydown', e => {
      if (!listening) return; e.preventDefault(); e.stopPropagation();
      const k = e.key.toLowerCase(); if (k === 'escape') { listening = null; editor(); return; }
      if (['w', 'a', 's', 'd', 'p', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
      for (const kk in cfg.keys) if (cfg.keys[kk] === listening) delete cfg.keys[kk];
      cfg.keys[k] = listening; listening = null; save(); editor();
    }, true);
    editor();
  }

  // ---- modo claro / oscuro
  function theme(t) {
    if (t) { try { localStorage.setItem('parada-tema', t); } catch (e) { } }
    const v = t || (() => { try { return localStorage.getItem('parada-tema'); } catch (e) { return null; } })() || 'oscuro';
    const light = v === 'claro' || (v === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
    document.body.classList.toggle('light', light);
    document.querySelectorAll('#themeSeg button').forEach(b => b.setAttribute('aria-checked', b.dataset.theme === v));
  }

  function init() {
    render(); initEditor(); theme();
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 200); });
    const ts = $('themeSeg'); if (ts) ts.addEventListener('click', e => { const b = e.target.closest('button'); if (b) theme(b.dataset.theme); });
    try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => theme()); } catch (e) { }
  }
  window.CONTROLS = { ACTIONS, PRESETS, render, ctx, keyAction, padMap, theme, get cfg() { return cfg; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
