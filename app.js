// PARADA · app instalable (PWA), accesibilidad y vibración
(() => {
  const $ = id => document.getElementById(id);
  const K = 'parada-a11y';
  let A = { fs: 0, cb: false, vib: true, voz: false, rm: false };
  try { Object.assign(A, JSON.parse(localStorage.getItem(K)) || {}); } catch (e) { }
  const save = () => { try { localStorage.setItem(K, JSON.stringify(A)); localStorage.setItem('parada-voz', A.voz ? '1' : '0'); } catch (e) { } };
  function apply() {
    const b = document.body.classList;
    b.toggle('fs1', A.fs === 1); b.toggle('fs2', A.fs === 2); b.toggle('cb', !!A.cb); b.toggle('rm', !!A.rm);
  }
  window.VIB = p => { if (A.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } };
  const hit = k => { if (window.CUENTA && CUENTA.hit) CUENTA.hit(k); };

  // ---------------------------------------------------------------- app instalable
  let deferred = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; render(); });
  addEventListener('appinstalled', () => { deferred = null; hit('app'); render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && self === top) {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { }); });
  }

  // ---------------------------------------------------------------- ajustes
  function render() {
    const el = $('a11yBox'); if (!el) return;
    el.innerHTML = `<h4>Tamaño del texto</h4><div class="seg3">${['Normal', 'Grande', 'Muy grande'].map((n, i) => `<button type="button" data-fs="${i}" class="${A.fs === i ? 'on' : ''}">${n}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="a11yCb" ${A.cb ? 'checked' : ''}> Modo daltónico <small>(equipaciones con más contraste y colores fáciles de distinguir)</small></label>
      <label class="chk"><input type="checkbox" id="a11yVib" ${A.vib ? 'checked' : ''}> Vibración en paradas y goles <small>(en móviles que lo permiten)</small></label>
      <label class="chk"><input type="checkbox" id="a11yVoz" ${A.voz ? 'checked' : ''}> Comentarista con voz en los partidos 3D</label> <button type="button" class="mini" id="a11yTest">Probar la voz</button>
      <label class="chk"><input type="checkbox" id="a11yRm" ${A.rm ? 'checked' : ''}> Reducir animaciones</label>`;
    el.querySelectorAll('[data-fs]').forEach(b => { b.onclick = () => { A.fs = +b.dataset.fs; save(); apply(); render(); }; });
    $('a11yCb').onchange = e => { A.cb = e.target.checked; save(); apply(); };
    $('a11yVib').onchange = e => { A.vib = e.target.checked; save(); if (A.vib) VIB(60); };
    $('a11yVoz').onchange = e => { A.voz = e.target.checked; save(); };
    $('a11yRm').onchange = e => { A.rm = e.target.checked; save(); apply(); };
    $('a11yTest').onclick = () => { try { const u = new SpeechSynthesisUtterance('¡Gol! ¡Qué manera de definir!'); u.lang = 'es-ES'; u.rate = 1.1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } };
    const ap = $('appBox'); if (!ap) return;
    if (standalone()) { ap.innerHTML = '<p>✅ Ya estás usando PARADA como app.</p>'; hit('app'); }
    else if (deferred) { ap.innerHTML = '<p class="hint">Instálalo y tendrás PARADA con su icono en la pantalla de inicio, a pantalla completa y funcionando aunque no tengas conexión.</p><button type="button" class="go" id="appInst">📲 Instalar PARADA</button>'; $('appInst').onclick = async () => { const d = deferred; deferred = null; d.prompt(); try { const r = await d.userChoice; if (r.outcome === 'accepted') hit('app'); } catch (e) { } render(); }; }
    else if (ios) ap.innerHTML = '<p class="hint">En iPhone o iPad: abre el juego en <b>Safari</b>, pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba) y elige <b>«Añadir a pantalla de inicio»</b>.</p>';
    else ap.innerHTML = '<p class="hint">Abre el juego en Chrome o Edge (en el enlace de GitHub) y pulsa el icono de instalar de la barra de direcciones, o en el menú ⋮ elige <b>«Instalar aplicación»</b> / <b>«Añadir a pantalla de inicio»</b>.</p>';
  }
  function init() {
    apply(); render();
    const aj = document.querySelector('.hubtabs [data-tab="ajustes"]'); if (aj) aj.addEventListener('click', render);
    if (standalone()) hit('app');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.A11Y = { get: () => A, render };
})();

// iOS ignora user-scalable=no: bloquea el pellizco y, si la página quedó ampliada, la devuelve a su tamaño
(function () {
  ['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('dblclick', e => { if (!e.target.closest('input,textarea,select')) e.preventDefault(); }, { passive: false });
  const vp = document.querySelector('meta[name=viewport]');
  function unzoom() {
    if (!vp || !window.visualViewport || visualViewport.scale <= 1.01) return;
    const c = vp.content; vp.content = c.replace('maximum-scale=1', 'maximum-scale=1.01');
    setTimeout(() => { vp.content = c; }, 60);
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(unzoom, 250));
  addEventListener('orientationchange', () => setTimeout(unzoom, 400));
})();
