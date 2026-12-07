// Merkfresco: la entrada del logo (solo la primera visita; la decide el script de la cabeza).
// Las letras arman el logo en el centro (CSS). Cuando está armado aparece «Entrar»: ese toque es el que deja
// a los navegadores arrancar el video con sonido. Al tocar (el botón o cualquier parte), el logo baja a su
// lugar en la barra, la escena se quita y el video empieza con voz y música.
(() => {
  const d = document.documentElement;
  const escena = document.querySelector('.intro');
  if (!escena) return;
  if (!d.classList.contains('intro-logo')) { escena.remove(); return; }

  const logo = escena.querySelector('.intro__logo');
  const entrar = escena.querySelector('[data-intro-entrar]');
  const destino = document.querySelector('.barra__marca .marca__entera');
  let estado = 'armando';

  const terminar = () => {
    if (estado === 'fin') return;
    estado = 'fin';
    d.classList.remove('intro-logo');
    escena.remove();
  };

  const volar = () => {
    if (estado === 'volando' || estado === 'fin') return;
    estado = 'volando';
    if (!destino) { terminar(); return; }
    const a = logo.getBoundingClientRect();
    const b = destino.getBoundingClientRect();
    logo.style.setProperty('--a-x', `${b.left - a.left}px`);
    logo.style.setProperty('--a-y', `${b.top - a.top}px`);
    logo.style.setProperty('--a-escala', String(b.width / a.width));
    escena.classList.add('vuela');
    logo.addEventListener('transitionend', (e) => { if (e.target === logo && e.propertyName === 'transform') terminar(); });
    setTimeout(terminar, 1300);
  };

  // cuando termina de subir «FRUTAS Y VERDURAS», aparece «Entrar»
  const lista = () => {
    if (estado !== 'armando') return;
    escena.classList.add('lista'); // con el teclado basta cualquier tecla, así que no se le pasa el foco
  };
  const ultima = escena.querySelector('.pieza--frutas');
  const animacion = ultima && ultima.getAnimations ? ultima.getAnimations()[0] : null;
  if (animacion) animacion.finished.then(lista, () => {});
  setTimeout(lista, 2600); // por si la animación no avisa

  // un toque (el botón o cualquier parte de la pantalla) o una tecla: el logo baja y la página queda con sonido
  escena.addEventListener('click', volar);
  addEventListener('keydown', volar, { once: true });
  // si en vez de tocar intenta bajar por la página, también entra (el sonido llega con su primer toque)
  for (const evento of ['wheel', 'touchmove']) escena.addEventListener(evento, volar, { passive: true });
})();
