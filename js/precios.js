// Merkfresco, lista de precios: una línea a la vez con sus pestañas, y un buscador que mira en todas.
// Sin JavaScript se ven todas las líneas seguidas y las pestañas llevan a cada una.

(() => {
  const pestanas = [...document.querySelectorAll('[data-pestana]')];
  const lineas = [...document.querySelectorAll('section.lp-linea[data-linea]')];
  const campo = document.querySelector('[data-buscar-campo]');
  const cuenta = document.querySelector('[data-cuenta]');
  const vacio = document.querySelector('[data-vacio]');
  const herramientas = document.querySelector('.lp-herramientas');
  if (!pestanas.length || !lineas.length) return;

  const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const items = new Map(lineas.map((l) => [l, [...l.querySelectorAll('.lp-item')]]));
  const nombreDe = (l) => pestanas.find((p) => p.dataset.pestana === l.dataset.linea)?.firstChild.textContent.trim() ?? '';
  const deProductos = (n) => `${n.toLocaleString('es-CO')} ${n === 1 ? 'producto' : 'productos'}`;

  let activa = lineas.find((l) => '#' + l.id === location.hash) ?? lineas[0];
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)');

  // al mostrar una línea, sus primeras filas entran una tras otra; las demás ya están quietas
  const entrar = (l) => {
    if (reducir.matches) return;
    l.classList.remove('entra');
    void l.offsetWidth;
    l.classList.add('entra');
    let k = 0;
    for (const it of items.get(l)) {
      if (it.hidden) continue;
      it.classList.remove('entra');
      if (k < 40) { it.style.setProperty('--k', k++); void it.offsetWidth; it.classList.add('entra'); }
    }
    clearTimeout(l._quieta);
    l._quieta = setTimeout(() => { l.classList.remove('entra'); items.get(l).forEach((it) => it.classList.remove('entra')); }, 1800);
  };

  const pintar = () => {
    const palabras = sinTildes(campo.value).split(/\s+/).filter(Boolean);
    let encontrados = 0;
    for (const l of lineas) {
      let enEsta = 0;
      for (const it of items.get(l)) {
        const si = palabras.every((w) => it.dataset.buscar.includes(w));
        it.hidden = !si;
        if (si) enEsta++;
      }
      // buscando: se ven todas las líneas que tengan algo; sin buscar: solo la pestaña elegida
      l.hidden = palabras.length ? enEsta === 0 : l !== activa;
      if (palabras.length) encontrados += enEsta;
    }
    pestanas.forEach((p) => {
      const esta = p.dataset.pestana === activa.dataset.linea && !palabras.length;
      if (esta) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
    });
    vacio.hidden = !(palabras.length && encontrados === 0);
    cuenta.textContent = palabras.length
      ? (encontrados ? `${deProductos(encontrados)} con «${campo.value.trim()}»` : '')
      : `${deProductos(items.get(activa).length)} en ${nombreDe(activa)}`;
  };

  pestanas.forEach((p) => {
    p.addEventListener('click', (e) => {
      e.preventDefault();
      activa = lineas.find((l) => l.dataset.linea === p.dataset.pestana) ?? activa;
      campo.value = '';
      history.replaceState(null, '', '#' + activa.id);
      pintar();
      entrar(activa);
      // si la lista ya bajó, vuelve al principio de la línea
      const arriba = herramientas.getBoundingClientRect().top;
      if (arriba < 0) herramientas.scrollIntoView({ block: 'start' });
    });
  });

  let espera;
  campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pintar, 90); });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { campo.value = ''; pintar(); } });

  // desde el buscador de la portada llega con ?q=: la lista abre ya filtrada
  const q = new URLSearchParams(location.search).get('q');
  if (q) campo.value = q;

  document.documentElement.classList.add('lp-con-pestanas');
  pintar();

  // la lista entra cuando llega a la pantalla; las fotos y el cierre aparecen una sola vez
  const aparecer = (els, alEntrar) => {
    if (!('IntersectionObserver' in window)) { els.forEach((el) => alEntrar(el)); return; }
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) { alEntrar(e.target); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.1 });
    els.forEach((el) => io.observe(el));
  };
  aparecer([document.querySelector('.lp-lineas')], () => entrar(activa));
  aparecer([...document.querySelectorAll('[data-reveal], .lp-linea__foto')], (el) => el.classList.add('is-in'));
})();
