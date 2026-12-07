// Merkfresco: el menú lateral. El botón fijo lo abre; la X, Esc, tocar afuera o elegir una sección lo cierran.
// La sección en la que va la persona queda marcada en rojo.
(() => {
  const menu = document.getElementById('menu');
  const abrir = document.querySelector('[data-menu-abrir]');
  if (!menu || !abrir || typeof menu.showModal !== 'function') return;
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)');
  const enlaces = [...menu.querySelectorAll('[data-menu-ir]')];
  const secciones = enlaces.map((a) => {
    const href = a.getAttribute('href');
    return href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
  });

  const marcarActual = () => {
    let actual = -1;
    if (/precios\.html$/.test(location.pathname)) actual = enlaces.findIndex((a) => a.getAttribute('href') === 'precios.html');
    else secciones.forEach((s, k) => { if (s && s.getBoundingClientRect().top < window.innerHeight * 0.4) actual = k; });
    enlaces.forEach((a, k) => (k === actual ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  };

  const cerrar = () => {
    if (!menu.open || menu.classList.contains('cerrando')) return;
    if (reducir.matches) { menu.close(); return; }
    menu.classList.add('cerrando');
    // solo cuenta la salida del panel, no las animaciones de los renglones de adentro
    const alSalir = (e) => {
      if (e.target !== menu) return;
      menu.removeEventListener('animationend', alSalir);
      menu.classList.remove('cerrando');
      menu.close();
    };
    menu.addEventListener('animationend', alSalir);
    setTimeout(() => { if (menu.open) { menu.classList.remove('cerrando'); menu.close(); } }, 600); // por si la animación no avisa
  };

  abrir.addEventListener('click', () => {
    marcarActual();
    menu.showModal();
    abrir.setAttribute('aria-expanded', 'true');
  });
  menu.addEventListener('close', () => {
    abrir.setAttribute('aria-expanded', 'false');
    abrir.focus({ preventScroll: true });
  });
  menu.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(); }); // Esc, con la misma salida animada
  menu.addEventListener('click', (e) => { if (e.target === menu) cerrar(); }); // tocar el fondo oscuro
  menu.querySelector('[data-menu-cerrar]').addEventListener('click', cerrar);
  enlaces.forEach((a) => a.addEventListener('click', () => menu.close())); // al elegir una sección va directo
})();
