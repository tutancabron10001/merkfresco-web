// Merkfresco: el video, las fotos que rotan en la portada, la franja y las apariciones.
// Todo el contenido está en el HTML; esto solo agrega movimiento.

(() => {
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- portada: las fotos rotan solas hacia la derecha, acercándose y alejándose ---------- */
  const carrete = document.querySelector('[data-carrete]');
  if (carrete) {
    const ROTAR_CADA = 4500;
    const pista = carrete.querySelector('.carrete__pista');
    const marcos = [...pista.querySelectorAll('.marco')];
    const mandos = document.querySelector('.carrete__controles');
    const botonPausa = mandos.querySelector('[data-pausa]');
    const n = marcos.length;
    // una copia de la primera foto al final: así de la última se sigue a la derecha sin devolverse
    const copia = marcos[0].cloneNode(true);
    copia.classList.remove('es-activo');
    copia.setAttribute('aria-hidden', 'true');
    copia.removeAttribute('aria-label');
    copia.querySelector('img').setAttribute('alt', '');
    pista.append(copia);
    const todos = [...marcos, copia];

    let i = 0;
    let temporizador = null;
    const motivos = new Set(); // por qué está quieta: usuario, foco, oculta, fuera
    if (reducir.matches) motivos.add('usuario');

    // arranca el acercamiento de una foto desde el principio (o desde «desfase» ms, para empalmar la copia)
    const arrancar = (marco, desfase = 0) => {
      const img = marco.querySelector('img');
      img.style.animation = 'none';
      void img.offsetWidth;
      img.style.animation = '';
      img.style.animationDelay = desfase ? `-${Math.round(desfase)}ms` : '';
      marco.dataset.desde = String(performance.now() - desfase);
    };
    const pintar = (sinTransicion, desfase = 0) => {
      pista.classList.toggle('sin-transicion', !!sinTransicion);
      pista.style.transform = `translate3d(${-i * 100}%, 0, 0)`;
      const activo = todos[i];
      // la que sale se queda donde iba (su animación se pausa), así no salta mientras se va
      todos.forEach((m) => { if (m !== activo) m.classList.remove('es-activo'); });
      if (!activo.classList.contains('es-activo')) { arrancar(activo, desfase); activo.classList.add('es-activo'); }
    };
    const ir = (destino) => {
      if (destino < 0) { i = n; pintar(true); void pista.offsetWidth; destino = n - 1; }
      i = destino;
      pintar(false);
      programar();
    };
    pista.addEventListener('transitionend', (e) => {
      if (e.target !== pista || i !== n) return;
      // llegó a la copia de la primera: se cambia a la original sin que se note, con el mismo punto del acercamiento
      const recorrido = performance.now() - Number(copia.dataset.desde || performance.now());
      i = 0;
      pintar(true, recorrido);
      void pista.offsetWidth;
      pista.classList.remove('sin-transicion');
    });

    const siguiente = () => ir(i >= n ? 1 : i + 1);
    const anterior = () => ir(i <= 0 ? -1 : i - 1);
    const programar = () => {
      clearTimeout(temporizador);
      if (motivos.size) return;
      temporizador = setTimeout(siguiente, ROTAR_CADA);
    };
    const quieta = (motivo, si) => { si ? motivos.add(motivo) : motivos.delete(motivo); programar(); };

    mandos.querySelector('[data-siguiente]').addEventListener('click', siguiente);
    mandos.querySelector('[data-anterior]').addEventListener('click', anterior);
    const pintarPausa = () => {
      const pausada = motivos.has('usuario');
      carrete.classList.toggle('en-pausa', pausada);
      botonPausa.setAttribute('aria-pressed', String(pausada));
      botonPausa.setAttribute('aria-label', pausada ? 'Seguir rotando las fotos' : 'Pausar las fotos');
    };
    botonPausa.addEventListener('click', () => { quieta('usuario', !motivos.has('usuario')); pintarPausa(); });
    pintarPausa();

    // deslizar con el dedo va para un lado o para el otro
    let inicio = null;
    pista.addEventListener('pointerdown', (e) => { inicio = { x: e.clientX, y: e.clientY }; });
    pista.addEventListener('pointerup', (e) => {
      if (!inicio) return;
      const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y;
      inicio = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? siguiente : anterior)();
    });
    pista.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); siguiente(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
    });

    // se queda quieta si se llega con el teclado, si la pestaña no se ve o si la portada salió de la pantalla
    for (const zona of [pista, mandos]) {
      zona.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) quieta('foco', true); });
      zona.addEventListener('focusout', (e) => { if (!pista.contains(e.relatedTarget) && !mandos.contains(e.relatedTarget)) quieta('foco', false); });
    }
    document.addEventListener('visibilitychange', () => quieta('oculta', document.hidden));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => quieta('fuera', !e.isIntersecting), { threshold: 0.2 }).observe(carrete);
    }
    marcos[0].classList.remove('es-activo');
    pintar(true);
    void pista.offsetWidth;
    pista.classList.remove('sin-transicion');
    programar();
  }

  /* ---------- el video de Merkfresco: siempre con sonido, sin botón para silenciarlo ----------
     Arranca con voz y música cuando se ve. En la primera visita el toque de «Entrar» lo deja sonar desde el inicio.
     Si el navegador aun así lo obliga a empezar sin sonido, el primer toque en cualquier parte activa el sonido
     y lo devuelve al principio para que se escuche completo. */
  const video = document.getElementById('video-merkfresco');
  if (video) {
    const pausa = document.querySelector('[data-video-pausa]');
    let pausadoPorUsuario = false;
    let visible = false;
    const pintarVideo = () => { pausa.textContent = video.paused ? 'Reproducir' : 'Pausar'; };
    // siempre con sonido; si el navegador no deja, sigue sin sonido hasta el primer toque
    const reproducir = () => {
      video.muted = false;
      return video.play().catch(() => { video.muted = true; return video.play().catch(() => {}); });
    };
    const activarSonido = () => {
      if (video.currentTime > 1) video.currentTime = 0; // que se oiga desde el principio
      video.muted = false;
      pausadoPorUsuario = false;
      video.play().catch(() => {});
    };
    let recienActivado = 0; // el toque que activó el sonido no debe además pausar el video
    const alternar = (e) => {
      e.stopPropagation();
      if (performance.now() - recienActivado < 700) return;
      if (video.paused) { pausadoPorUsuario = false; reproducir(); }
      else { pausadoPorUsuario = true; video.pause(); }
    };
    pausa.addEventListener('click', alternar);
    video.addEventListener('click', alternar);
    const alPrimerToque = () => {
      if (video.muted && visible && !pausadoPorUsuario) { recienActivado = performance.now(); activarSonido(); }
    };
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, alPrimerToque, { passive: true });
    for (const ev of ['play', 'pause']) video.addEventListener(ev, pintarVideo);
    // mientras corre la entrada del logo, el video espera; arranca cuando el logo llega a la barra
    const enIntro = () => document.documentElement.classList.contains('intro-logo');
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) { if (!pausadoPorUsuario && !enIntro()) reproducir(); }
        else if (!video.paused) video.pause();
      }, { threshold: 0.4 }).observe(video);
    }
    if (enIntro()) {
      const esperar = new MutationObserver(() => {
        if (enIntro()) return;
        esperar.disconnect();
        if (visible && !pausadoPorUsuario) reproducir();
      });
      esperar.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    pintarVideo();
  }

  /* ---------- la franja: un toque la pausa, otro la sigue ---------- */
  const franja = document.querySelector('.franja');
  if (franja) {
    franja.addEventListener('click', () => {
      const pausada = franja.getAttribute('aria-pressed') !== 'true';
      franja.setAttribute('aria-pressed', String(pausada));
      franja.setAttribute('aria-label', (pausada ? 'Seguir' : 'Pausar') + ' la franja de Merkfresco, frutas y verduras, lo mejor para ti');
    });
  }

  /* ---------- apariciones, una sola vez ---------- */
  const aparecer = (sel, opciones) => {
    const els = document.querySelectorAll(sel);
    if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, opciones || { rootMargin: '0px 0px -12% 0px', threshold: 0.1 });
    els.forEach((el) => io.observe(el));
    window.addEventListener('load', () => setTimeout(() => {
      els.forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in'); });
    }, 2500));
  };
  aparecer('[data-reveal], [data-sube]');

})();
