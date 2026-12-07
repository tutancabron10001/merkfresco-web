// Importa los precios de la caja de Merkfresco (los mismos de la tienda en línea) a la página web.
//
//   node herramientas/importar-precios.mjs
//
// Lee el catálogo público de la tienda en línea y:
//   1. arma precios.html con todos los productos, por líneas, desde herramientas/precios.plantilla.html;
//   2. escribe datos/productos.json, del que leen el buscador y la foto que rota en index.html;
//   3. actualiza lo que index.html muestra sin JavaScript (entre las marcas <!-- precios:... -->).
// Los precios quedan fijos al momento de importar: para traer los del día hay que volver a correrlo.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TIENDA = 'https://pedidos.logicapura.com/merkfresco-cervantes';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

// Los destacados de la portada: código en la caja y la foto que se muestra al lado (img/productos/<foto>.webp).
const DESTACADOS = [
  { codigo: 'PAP', foto: 'papaya' },
  { codigo: 'MEL', foto: 'melon' },
  { codigo: 'PAT', foto: 'patilla' },
  { codigo: 'PIÑ', foto: 'pina' },
  { codigo: 'LUL', foto: 'lulo' },
  { codigo: 'FREB', foto: 'fresa' },
  { codigo: 'AGUH', foto: 'aguacate' },
  { codigo: 'MOR', foto: 'mora' },
  { codigo: 'CHO', foto: 'tomate' },
  { codigo: 'PAS', foto: 'papa' },
];

// ---------- formato, igual que la tienda en línea ----------
// Miles con punto y sin decimales: el peso colombiano no tiene centavos.
const pesos = (v) => '$' + Math.round(v).toLocaleString('es-CO');
// «3», «0,5»: sin ceros de más.
const cant = (n) => Number(n.toFixed(3)).toLocaleString('es-CO');
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// La caja guarda los nombres en mayúsculas y sin tildes; se muestran en minúsculas con sus tildes.
const TILDES = {
  limon: 'limón', melon: 'melón', platano: 'plátano', aji: 'ají', brocoli: 'brócoli', maracuya: 'maracuyá',
  guanabana: 'guanábana', arandanos: 'arándanos', curcuma: 'cúrcuma', pimenton: 'pimentón', anon: 'anón',
  raices: 'raíces', aromatica: 'aromática', aromaticas: 'aromáticas', maiz: 'maíz', azucar: 'azúcar',
  jabon: 'jabón', atun: 'atún', jamon: 'jamón', salmon: 'salmón', cafe: 'café', comun: 'común', pudin: 'pudín',
  accion: 'acción', domestico: 'doméstico', infusion: 'infusión', tradicion: 'tradición', higienico: 'higiénico',
  cilindrica: 'cilíndrica', limpido: 'límpido', algodon: 'algodón', mani: 'maní', heroes: 'héroes', postobon: 'Postobón',
  esponjillon: 'esponjillón', saltin: 'saltín', champinon: 'champiñón', champinones: 'champiñones', sabila: 'sábila', porcion: 'porción', pequena: 'pequeña',
};
const MENORES = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'x', 'en', 'con', 'por', 'para', 'sin', 'a', 'al']);
const UNIDAD_PEGADA = /^(x)?\d+([.,]\d+)?(ml|gr|grs|g|kg|lb|lbs|cc|und|oz|onz|l|lt|mts|m)?$/i;
const UNIDAD_SUELTA = new Set(['ml', 'gr', 'grs', 'g', 'kg', 'lb', 'lbs', 'cc', 'und', 'oz', 'onz', 'lt', 'mts', 'cm']);

// Fruver en minúscula corrida («Tomate chonto»); supermercado con mayúscula en cada palabra, por las marcas («Aceite Ideal 430ml»).
function nombreBonito(nombre, conMarcas) {
  const palabras = nombre.trim().toLowerCase().split(/\s+/).map((w, i) => {
    const base = TILDES[sinTildes(w)] ?? w;
    if (UNIDAD_PEGADA.test(base) || (i > 0 && UNIDAD_SUELTA.has(base))) return base.toLowerCase();
    if (i > 0 && MENORES.has(base)) return base;
    if (i === 0 || conMarcas) return base.charAt(0).toUpperCase() + base.slice(1);
    return base;
  });
  return palabras.join(' ');
}

const unidadLarga = { lb: 'Libra', und: 'Unidad', kg: 'Kilo' };

// Debajo del nombre solo va lo que no es obvio, con las mismas reglas de la tarjeta de la tienda en línea:
// lo que se pide por unidad y se pesa, y los descuentos como se anuncian en una plaza («3 lb por $6.000»).
function detalleCorto(p) {
  const partes = [];
  if (p.presentaciones.length > 1) partes.push('Por unidad: ' + p.presentaciones.map((x) => TILDES[sinTildes(x)] ?? x.toLowerCase()).join(', ') + '. Precio al pesar');
  else if (p.presentaciones.length === 1) partes.push('Por unidad. Precio al pesar');
  for (const e of p.escalas.filter((e) => e.desde > 0)) partes.push(`${cant(e.desde)} ${p.unidad} por ${pesos(e.desde * e.precio)}`);
  return partes.join('. ');
}

const fechaLarga = (d) => d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' });
const fechaCorta = (d) => d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long' });
const slug = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------- importar ----------
const resp = await fetch(`${TIENDA}/api/catalogo`);
if (!resp.ok) { console.error(`La tienda en línea respondió ${resp.status}; no se cambió nada.`); process.exit(1); }
const cat = await resp.json();
const ahora = new Date();
const productos = cat.productos.filter((p) => p.precio > 0);
const nombreLinea = (n) => ({ FRUVER: 'Fruver', JUGOS: 'Jugos', SUPERMERCADO: 'Supermercado' })[n] ?? nombreBonito(n, true);

const lineas = cat.categorias
  .map((c) => ({ id: slug(nombreLinea(c.nombre)), nombre: nombreLinea(c.nombre), conMarcas: c.nombre !== 'FRUVER' && c.nombre !== 'JUGOS', productos: productos.filter((p) => p.categoria === c.id) }))
  .filter((l) => l.productos.length);
const total = lineas.reduce((s, l) => s + l.productos.length, 0);
const deProductos = (n) => `${n.toLocaleString('es-CO')} ${n === 1 ? 'producto' : 'productos'}`;

// ---------- precios.html ----------
const fila = (p, linea) => {
  const nombre = nombreBonito(p.nombre, linea.conMarcas);
  const detalle = detalleCorto(p);
  const foto = p.imagen
    ? `<img class="lp-foto" src="${html(p.imagen)}" alt="" width="64" height="64" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='img/web/logo.webp';this.classList.add('lp-foto--logo')">`
    : `<img class="lp-foto lp-foto--logo" src="img/web/logo.webp" alt="" width="64" height="64" loading="lazy" decoding="async">`;
  const promo = p.en_promo && p.precio_normal > p.precio ? `<s>${pesos(p.precio_normal)}</s>` : '';
  return `<li class="lp-item" data-buscar="${html(sinTildes(nombre))}">${foto}<div class="lp-texto"><p class="lp-nombre">${html(nombre)}</p>${detalle ? `<p class="lp-detalle">${html(detalle)}</p>` : ''}</div><p class="lp-precio">${promo}${pesos(p.precio)}<span>/ ${html(p.unidad)}</span></p></li>`;
};
const pestanas = lineas.map((l, i) => `<a class="lp-pestana" href="#${l.id}" data-pestana="${l.id}"${i === 0 ? ' aria-current="true"' : ''}>${html(l.nombre)} <span>${l.productos.length.toLocaleString('es-CO')}</span></a>`).join('\n        ');
// La foto del local que encabeza cada línea (img/web/<foto>-800 y -1600.webp); una línea sin foto va sin ella.
const FOTOS_LINEA = {
  fruver: { foto: 'mostrador-frutas-2', ancho: 1600, alto: 1037, alt: 'Estante de frutas de Merkfresco' },
  supermercado: { foto: 'abarrotes', ancho: 1600, alto: 992, alt: 'Estantes de mercado de Merkfresco' },
};
const fotoLinea = (l) => {
  const f = FOTOS_LINEA[l.id];
  if (!f) return '';
  return `<figure class="lp-linea__foto"><img src="img/web/${f.foto}-1600.webp" srcset="img/web/${f.foto}-800.webp 800w, img/web/${f.foto}-1600.webp 1600w" sizes="(max-width: 900px) 92vw, 50vw" width="${f.ancho}" height="${f.alto}" alt="${html(f.alt)}" loading="lazy"></figure>`;
};
const secciones = lineas.map((l) => `<section class="lp-linea" id="${l.id}" data-linea="${l.id}" aria-labelledby="t-${l.id}">
      <div class="lp-linea__cabeza">
        <div class="lp-linea__nombre">
          <h2 class="lp-linea__titulo" id="t-${l.id}">${html(l.nombre)}</h2>
          <p class="lp-linea__cuenta">${deProductos(l.productos.length)}</p>
        </div>
        ${fotoLinea(l)}
      </div>
      <ul class="lp-lista">
        ${l.productos.map((p) => fila(p, l)).join('\n        ')}
      </ul>
    </section>`).join('\n    ');

let pagina = readFileSync(join(raiz, 'herramientas', 'precios.plantilla.html'), 'utf8');
pagina = pagina
  .replaceAll('{{FECHA}}', fechaLarga(ahora))
  .replaceAll('{{TOTAL}}', deProductos(total))
  .replaceAll('{{LINEAS_TEXTO}}', lineas.map((l) => l.nombre.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' y $1'))
  .replace('{{PESTANAS}}', () => pestanas)
  .replace('{{SECCIONES}}', () => secciones);
writeFileSync(join(raiz, 'precios.html'), pagina);

// ---------- datos/productos.json: lo que usan el buscador y la foto que rota en index.html ----------
// Corto a propósito (se baja en el celular): la dirección de las fotos va una sola vez en «base».
const BASE_FOTOS = 'https://img.logicapura.com/merkfresco-cervantes/productos/';
const datos = {
  fecha: fechaCorta(ahora),
  base: BASE_FOTOS,
  lineas: lineas.map((l) => l.nombre),
  productos: lineas.flatMap((l, li) => l.productos.map((p) => {
    const x = { n: nombreBonito(p.nombre, l.conMarcas), p: p.precio, u: p.unidad, l: li };
    if (p.en_promo && p.precio_normal > p.precio) x.a = p.precio_normal;
    if (p.imagen) x.i = p.imagen.startsWith(BASE_FOTOS) ? p.imagen.slice(BASE_FOTOS.length) : p.imagen;
    const d = detalleCorto(p);
    if (d) x.d = d;
    return x;
  })),
};
mkdirSync(join(raiz, 'datos'), { recursive: true });
writeFileSync(join(raiz, 'datos', 'productos.json'), JSON.stringify(datos));

// ---------- destacados de index.html: lo que se ve sin JavaScript, antes de que llegue la lista ----------
let indice = readFileSync(join(raiz, 'index.html'), 'utf8');
const porCodigo = new Map(cat.productos.map((p) => [p.codigo, p]));
const destacados = DESTACADOS.map((d) => ({ ...d, p: porCodigo.get(d.codigo) })).filter((d) => d.p && d.p.precio > 0);
const faltan = DESTACADOS.filter((d) => !destacados.some((x) => x.codigo === d.codigo)).map((d) => d.codigo);
// El cartelito verde de los estantes; js/precios-portada.js arma el mismo.
const cartel = (p) => `<p class="cartel"><span class="cartel__unidad">${unidadLarga[p.unidad] ?? html(p.unidad)}</span><span class="cartel__precio">${p.en_promo && p.precio_normal > p.precio ? `<s>${pesos(p.precio_normal)}</s> ` : ''}${pesos(p.precio)}</span></p>`;
const filasDestacadas = destacados.map(({ p, foto }) => {
  const nombre = nombreBonito(p.nombre, false);
  const detalle = detalleCorto(p);
  return `<li class="resultado"><img class="resultado__foto" src="img/productos/${foto}.webp" alt="" width="56" height="56" loading="lazy" decoding="async"><div class="resultado__texto"><p class="resultado__nombre">${html(nombre)}</p>${detalle ? `<p class="resultado__detalle">${html(detalle)}</p>` : ''}</div>${cartel(p)}</li>`;
}).join('\n        ');
const primero = destacados[0];
// Reemplaza todo lo que haya entre la primera marca de inicio y la última de cierre.
// Con función, y no con texto: un precio como «$1.600» se leería como «$1», la primera captura.
const reemplazar = (marca, contenido) => {
  const inicio = `<!-- precios:${marca} -->`, fin = `<!-- /precios:${marca} -->`;
  const a = indice.indexOf(inicio), b = indice.lastIndexOf(fin);
  if (a < 0 || b < a) throw new Error(`index.html no tiene la marca precios:${marca}`);
  indice = indice.slice(0, a + inicio.length) + contenido + indice.slice(b);
};
reemplazar('destacados', `\n        ${filasDestacadas}\n        `);
if (primero) {
  reemplazar('giro-foto', `<img class="giro__img es-activa" src="img/productos/${primero.foto}.webp" alt="" width="600" height="600" decoding="async">`);
  reemplazar('giro-pie', `<p class="giro__nombre">${html(nombreBonito(primero.p.nombre, false))}</p>${cartel(primero.p)}`);
}
reemplazar('fecha', fechaCorta(ahora));
reemplazar('total', deProductos(total));
writeFileSync(join(raiz, 'index.html'), indice);

console.log(`Listo: ${deProductos(total)} en ${lineas.length} líneas (${lineas.map((l) => `${l.nombre} ${l.productos.length}`).join(', ')}), precios del ${fechaLarga(ahora)}.`);
console.log(`Destacados actualizados: ${destacados.length}.` + (faltan.length ? ` No están en la tienda o tienen precio 0: ${faltan.join(', ')}.` : ''));
