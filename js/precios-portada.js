// Merkfresco, los precios de la portada: un buscador sobre todos los productos de la tienda en línea y una
// foto que rota con un producto al azar y su precio. Los datos salen de datos/productos.json, que arma
// herramientas/importar-precios.mjs. Sin JavaScript (o si el archivo no llega) se ve la lista corta del HTML
// y el buscador lleva a precios.html.
(() => {
  const seccion = document.getElementById('precios');
  const campo = document.querySelector('[data-buscador]');
  const lista = document.querySelector('[data-resultados]');
  const estado = document.querySelector('[data-estado]');
  const giro = document.querySelector('[data-giro]');
  if (!seccion || !campo || !lista || !estado || !giro) return;
  const cuadro = giro.querySelector('.giro__cuadro');
  const pie = giro.querySelector('[data-giro-pie]');
  const mandos = giro.querySelector('[data-giro-mandos]');
  const tiempo = giro.querySelector('[data-giro-tiempo]');
  const botonPausa = giro.querySelector('[data-giro-pausa]');
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const EN_RONDA = 6; // productos al azar que se ven sin buscar
  const MAXIMO = 8; // resultados que se muestran al buscar; el resto, en precios.html
  const UNIDAD = { lb: 'Libra', und: 'Unidad', kg: 'Kilo' };

  const pesos = (v) => '$' + Math.round(v).toLocaleString('es-CO');
  const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const deProductos = (n) => `${n.toLocaleString('es-CO')} ${n === 1 ? 'producto' : 'productos'}`;

  let datos = null;
  let todos = [];
  let conFoto = [];
  let ronda = [];
  let k = 0;
  let mostrados = [];
  let activo = null;

  // ---------- cómo se pinta un producto: igual que la lista de precios.html ----------
  const foto = (p) => (p.i.startsWith('http') ? p.i : datos.base + p.i);
  const detalle = (p) => [datos.lineas[p.l], p.d].filter(Boolean).join(' · ');
  const cartel = (p) => `<p class="cartel"><span class="cartel__unidad">${UNIDAD[p.u] ?? esc(p.u)}</span><span class="cartel__precio">${p.a ? `<s>${pesos(p.a)}</s> ` : ''}${pesos(p.p)}</span></p>`;
  const fila = (p, j) => {
    const img = p.i
      ? `<img class="resultado__foto" src="${esc(foto(p))}" alt="" width="56" height="56" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='img/web/logo.webp';this.classList.add('resultado__foto--logo')">`
      : `<img class="resultado__foto resultado__foto--logo" src="img/web/logo.webp" alt="" width="56" height="56" loading="lazy" decoding="async">`;
    return `<li class="resultado" data-j="${j}">${img}<div class="resultado__texto"><p class="resultado__nombre">${esc(p.n)}</p><p class="resultado__detalle">${esc(detalle(p))}</p></div>${cartel(p)}</li>`;
  };
  const pintarLista = (productos) => {
    mostrados = productos;
    lista.innerHTML = productos.map(fila).join('');
    if (!reducir) [...lista.children].forEach((li, j) => { li.style.setProperty('--k', j); li.classList.add('entra'); });
    marcar();
  };
  const marcar = () => {
    for (const li of lista.children) li.classList.toggle('es-activo', !!activo && mostrados[li.dataset.j] === activo);
  };

  // ---------- la foto que rota ----------
  // El tiempo lo lleva la barrita roja: cuando se llena, pasa al siguiente. Pausarla es pausar la rotación.
  const motivos = new Set(); // por qué está quieta: usuario, buscando, lista, foto, fuera, oculta
  if (reducir) motivos.add('usuario');
  let termino = false;
  const correr = () => {
    termino = false;
    tiempo.classList.remove('corre');
    void tiempo.offsetWidth;
    if (!reducir) tiempo.classList.add('corre');
  };
  const quieto = (motivo, si) => {
    const antes = motivos.size;
    if (si) motivos.add(motivo); else motivos.delete(motivo);
    giro.classList.toggle('en-pausa', motivos.size > 0);
    if (antes && !motivos.size && termino) siguiente();
  };
  tiempo.addEventListener('animationend', () => { termino = true; if (!motivos.size) siguiente(); });

  let pedido = 0;
  let fallas = 0;
  const mostrar = (p) => {
    if (!p || !p.i) return;
    if (p === activo) { marcar(); correr(); return; }
    activo = p;
    const n = ++pedido;
    const img = new Image();
    img.className = 'giro__img';
    img.alt = '';
    img.width = 600;
    img.height = 600;
    img.decoding = 'async';
    // se cambia cuando la foto ya llegó, para que nunca quede el cuadro en blanco
    img.onload = () => {
      if (n !== pedido) return;
      fallas = 0;
      const viejas = [...cuadro.querySelectorAll('.giro__img')];
      cuadro.append(img);
      requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('es-activa')));
      viejas.forEach((v) => { v.classList.remove('es-activa'); setTimeout(() => v.remove(), 700); });
      pie.innerHTML = `<p class="giro__nombre">${esc(p.n)}</p>${cartel(p)}`;
      pie.classList.remove('cambia');
      void pie.offsetWidth;
      pie.classList.add('cambia');
      marcar();
      correr();
    };
    img.onerror = () => {
      if (n !== pedido) return;
      activo = null;
      if (++fallas < 5) siguiente();
    };
    img.src = foto(p);
  };

  const azar = (n) => {
    const bolsa = conFoto.slice();
    for (let i = 0; i < Math.min(n, bolsa.length); i++) {
      const j = i + Math.floor(Math.random() * (bolsa.length - i));
      [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]];
    }
    return bolsa.slice(0, n);
  };
  const buscando = () => sinTildes(campo.value).length > 0;
  const siguiente = () => {
    k++;
    if (k >= ronda.length) {
      // terminó la ronda: seis productos nuevos
      ronda = azar(EN_RONDA);
      k = 0;
      if (!buscando()) { pintarLista(ronda); pintarEstado(); }
    }
    mostrar(ronda[k]);
  };

  // ---------- el buscador ----------
  const pintarEstado = (q, hallados) => {
    if (!q) { estado.textContent = `Seis productos al azar de los ${deProductos(todos.length)}. Escribe para buscar el tuyo.`; return; }
    const enlace = `precios.html?q=${encodeURIComponent(q)}`;
    if (!hallados) estado.innerHTML = `No hay productos con «${esc(q)}». <a href="precios.html">Ver la lista completa</a>`;
    else if (hallados > MAXIMO) estado.innerHTML = `${deProductos(hallados)} con «${esc(q)}». <a href="${enlace}">Verlos todos</a>`;
    else estado.textContent = `${deProductos(hallados)} con «${q}».`;
  };
  const buscar = () => {
    const q = campo.value.trim();
    const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
    if (!palabras.length) {
      quieto('buscando', false);
    giro.classList.remove('buscando');
      pintarLista(ronda);
      pintarEstado();
      return;
    }
    quieto('buscando', true);
    giro.classList.add('buscando');
    const hallados = todos.filter((p) => palabras.every((w) => p.b.includes(w)));
    // primero los que empiezan como se escribió, luego los que tienen una palabra que empieza así
    const peso = (p) => (p.b.startsWith(palabras[0]) ? 0 : (' ' + p.b).includes(' ' + palabras[0]) ? 1 : 2);
    hallados.sort((x, y) => peso(x) - peso(y) || x.l - y.l || x.n.localeCompare(y.n, 'es'));
    pintarLista(hallados.slice(0, MAXIMO));
    pintarEstado(q, hallados.length);
    // la foto muestra el primero que tenga foto
    mostrar(hallados.slice(0, MAXIMO).find((p) => p.i));
  };

  let espera;
  campo.addEventListener('input', () => { if (!datos) return; clearTimeout(espera); espera = setTimeout(buscar, 110); });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Escape' && campo.value) { campo.value = ''; if (datos) buscar(); } });
  // con los datos, Enter solo cierra el teclado del celular; sin ellos, lleva a la lista completa
  campo.form.addEventListener('submit', (e) => { if (datos) { e.preventDefault(); campo.blur(); } });

  // pasar el mouse (o tocar) un producto de la lista lo pone en la foto
  const deFila = (e) => { const li = e.target.closest('.resultado'); return li && li.dataset.j !== undefined ? mostrados[li.dataset.j] : null; };
  lista.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = deFila(e);
    if (!p) return;
    quieto('lista', true);
    if (ronda.includes(p)) k = ronda.indexOf(p);
    mostrar(p);
  });
  lista.addEventListener('pointerleave', () => quieto('lista', false));
  lista.addEventListener('click', (e) => { const p = deFila(e); if (p) { if (ronda.includes(p)) k = ronda.indexOf(p); mostrar(p); } });
  giro.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') quieto('foto', true); });
  giro.addEventListener('pointerleave', () => quieto('foto', false));
  botonPausa.addEventListener('click', () => {
    const pausar = !motivos.has('usuario');
    quieto('usuario', pausar);
    botonPausa.textContent = pausar ? 'Seguir' : 'Pausar';
  });
  document.addEventListener('visibilitychange', () => quieto('oculta', document.hidden));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => quieto('fuera', !e.isIntersecting), { threshold: 0.15 }).observe(giro);
  }

  // ---------- los datos: se bajan cuando la sección se acerca, o al tocar el buscador ----------
  let carga = null;
  const cargar = () => (carga ??= fetch('datos/productos.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => {
      datos = d;
      todos = d.productos;
      for (const p of todos) p.b = sinTildes(p.n);
      conFoto = todos.filter((p) => p.i);
      if (!conFoto.length) return;
      mandos.hidden = reducir;
      ronda = azar(EN_RONDA);
      k = 0;
      buscar(); // pinta la ronda, o lo que ya se haya escrito mientras llegaban los datos
      if (!buscando()) mostrar(ronda[0]);
    })
    .catch(() => {})); // sin datos queda la lista corta del HTML
  if ('IntersectionObserver' in window) {
    const cerca = new IntersectionObserver(([e]) => { if (e.isIntersecting) { cerca.disconnect(); cargar(); } }, { rootMargin: '600px 0px' });
    cerca.observe(seccion);
  } else cargar();
  campo.addEventListener('focus', cargar, { once: true });
})();
