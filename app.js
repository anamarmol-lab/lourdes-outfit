/* Lourdes — De fiesta en fiesta (según el Figma "Final - prototipo") */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const F = 'img/figma/';
  const el = (tag, cls, css) => { const e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; return e; };

  const FIESTAS = {
    praia:     { nombre:'Festa na praia', color:'#24584a' },
    carnaval:  { nombre:'Carnaval',       color:'#1f3c7d' },
    concierto: { nombre:'Concierto',      color:'#1d4569' },
    skybar:    { nombre:'Skybar Party',   color:'#6e440d' },
    garden:    { nombre:'Garden Party',   color:'#8c3d0a' },
    obelisco:  { nombre:'Obelisco',       color:'#102c6a' },
    altamar:   { nombre:'Alta Mar',       color:'#16324a' },
    pool:      { nombre:'Pool Party',     color:'#a30056' }
  };

  /* flechas: nombre y posición en el Figma.
     top, pantalón y zapatos se recortan de las imágenes de Lourdes ya vestida (img/look_<fiesta>.png).
     El accesorio es un dibujo aparte (img/bag_N_xxx.png). */
  const CATS = [
    { id:'top',    label:'top',       plural:'tops',       ly:309, iy:329, dy:334 },
    { id:'bag',    label:'accesorio', plural:'accesorios', ly:387, iy:402, dy:407, tags:['garden','carnaval','mar','rooftop','playa'] },
    { id:'bottom', label:'pantalón',  plural:'pantalones', ly:468, iy:485, dy:471 },
    { id:'shoes',  label:'zapatos',   plural:'zapatos',    ly:610, iy:630, dy:635 }
  ];
  /* Capas sobre el lienzo de 1024 x 1536: un solo cuerpo (la imagen base) y encima solo la tela de cada prenda */
  // dónde termina la tela de cada parte de abajo, dónde empieza cada calzado y dónde empieza cada pantalón o pollera
  const DOBLADILLO = { praia:1296, carnaval:1294, concierto:1325, skybar:1302, garden:1314, obelisco:900, altamar:1343, pool:900 };
  const CALZADO = { praia:1305, carnaval:1360, concierto:1350, skybar:1320, garden:1355, obelisco:1322, altamar:1350, pool:1380 };
  const CINTURA = { praia:555, carnaval:542, concierto:554, skybar:550, garden:555, obelisco:557, altamar:553, pool:580 };
  const PIE = 1390;   // desde acá se cambia el pie entero (los tacos tienen otra forma que el pie descalzo)
  // límite entre los brazos y el cuerpo: [alto, izquierda, derecha]
  const BORDE = [[500,415,608],[560,410,612],[660,392,630],[740,372,650],[860,366,656]];
  const borde = (y, lado) => {
    let k = 1; while (k < BORDE.length - 1 && BORDE[k][0] < y) k++;
    const [y0, ...a] = BORDE[k-1], [y1, ...b] = BORDE[k], t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
    return Math.round(a[lado] + (b[lado] - a[lado]) * t);
  };
  const estado = { fiesta:'praia', looks:{} };
  const look = () => estado.looks[estado.fiesta] || (estado.looks[estado.fiesta] = { top:0, bag:0, bottom:0, shoes:0 });

  const W0 = 1024, H0 = 1536; // lienzo de la imagen base
  // dónde va cada categoría sobre el cuerpo (en píxeles del lienzo 1024 x 1536)
  const FIT = {
    top:    { by:'w',   size:285, ax:512, ay:272,  anchor:'top',    maxH:345 },
    bottom: { by:'h',   size:880, ax:512, ay:560,  anchor:'top' },
    shoes:  { by:'w',   size:350, ax:540, ay:1512, anchor:'bottom' },
    bag:    { by:'max', size:240, ax:650, ay:760,  anchor:'center' },
    obj:    { by:'max', size:260, ax:690, ay:830,  anchor:'center' }
  };
  const FIT_ITEM = {};

  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  const probe = (url) => loadImg(url).then(() => true, () => false);

  // saca el fondo claro que toca los bordes (si ya es transparente, no hace nada)
  function removeBackground(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h), px = img.data;
    // color del fondo: promedio de las 4 esquinas (puede ser blanco o gris claro)
    const corners = [[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([x,y]) => { const i = (y*w+x)*4; return [px[i],px[i+1],px[i+2]]; });
    const bg = [0,1,2].map(k => corners.reduce((a,v) => a + v[k], 0) / 4);
    const light = (i) => px[i+3] < 10 || (px[i] > 228 && px[i+1] > 228 && px[i+2] > 228) ||
      ((px[i]-bg[0])**2 + (px[i+1]-bg[1])**2 + (px[i+2]-bg[2])**2 < 45*45 && bg[0] > 170);
    const seen = new Uint8Array(w * h), stack = [];
    const push = (x, y) => { const p = y * w + x; if (!seen[p] && light(p * 4)) { seen[p] = 1; stack.push(p); } };
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
    }
    for (let p = 0; p < seen.length; p++) if (seen[p]) px[p * 4 + 3] = 0;
    // borde suave: saca el halo claro pegado al fondo
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, i = p * 4;
      if (px[i+3] && px[i] > 205 && px[i+1] > 205 && px[i+2] > 205 &&
          (px[(p-1)*4+3] === 0 || px[(p+1)*4+3] === 0 || px[(p-w)*4+3] === 0 || px[(p+w)*4+3] === 0)) px[i+3] = 0;
    }
    ctx.putImageData(img, 0, 0);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  async function prepare(url, cat, num) {
    const im = await loadImg(url);
    const src = document.createElement('canvas'); src.width = im.naturalWidth; src.height = im.naturalHeight;
    const sctx = src.getContext('2d', { willReadFrequently: true }); sctx.drawImage(im, 0, 0);
    const bb = removeBackground(sctx, src.width, src.height);
    const out = document.createElement('canvas'); out.width = W0; out.height = H0; const octx = out.getContext('2d');
    if (!bb) return url;
    if (!cat) { // imagen base: solo fondo transparente, mismo lienzo
      octx.drawImage(src, 0, 0, W0, H0); return out.toDataURL('image/png');
    }
    const f = Object.assign({}, FIT[cat], FIT_ITEM[cat + ':' + num] || {});
    let sc = f.by === 'w' ? f.size / bb.w : f.by === 'h' ? f.size / bb.h : f.size / Math.max(bb.w, bb.h);
    if (f.maxH) sc = Math.min(sc, f.maxH / bb.h);
    const dw = bb.w * sc, dh = bb.h * sc, dx = f.ax - dw / 2;
    const dy = f.anchor === 'top' ? f.ay : f.anchor === 'bottom' ? f.ay - dh : f.ay - dh / 2;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(src, bb.x, bb.y, bb.w, bb.h, dx, dy, dw, dh);
    return out.toDataURL('image/png');
  }


  /* ---------- imágenes disponibles ---------- */
  const lista = { top:[], bottom:[], shoes:[], bag:[] };
  // img/acc_<nombre>.png, en el orden en que aparecen con las flechas
  const ACCESORIOS = ['cartera_cuero','cartera_paja','cartera_marina','cartera_negra','bolso_playa','collar_dorado','collar_caracoles'];
  const sueltos = { top:{}, bottom:{} };   // recortes propios (img/recortes/), opcionales
  let baseImg = null, cajaBase = null;

  // borra el blanco que quedó encerrado entre los brazos y el cuerpo.
  // "soloFondo" (prendas subidas): solo si ahí la base no tiene cuerpo, para no comerse una prenda blanca
  function vaciarHuecos(ctx, soloFondo) {
    const img = ctx.getImageData(0, 0, W0, H0), px = img.data;
    const blanco = (p) => px[p*4+3] > 20 && px[p*4] >= 249 && px[p*4+1] >= 249 && px[p*4+2] >= 249;
    const visto = new Uint8Array(W0 * H0);
    for (let y = 430; y < 900; y++) for (let x = 300; x < 730; x++) {
      const inicio = y * W0 + x; if (visto[inicio] || !blanco(inicio)) continue;
      const zona = [inicio]; visto[inicio] = 1; let sx = 0, sy = 0;
      for (let k = 0; k < zona.length; k++) {
        const p = zona[k]; sx += p % W0; sy += (p / W0) | 0;
        for (const q of [p-1, p+1, p-W0, p+W0]) if (q >= 0 && q < W0*H0 && !visto[q] && blanco(q)) { visto[q] = 1; zona.push(q); }
      }
      const cx = sx / zona.length, cy = sy / zona.length;
      if (soloFondo && zona.filter((p) => baseImg[p*4+3] < 20).length < zona.length * .5) continue;
      if (zona.length > 60 && (cx < 440 || cx > 585) && cy > 430 && cy < 880) for (const p of zona) px[p*4+3] = 0;
    }
    ctx.putImageData(img, 0, 0);
  }

  // saca el fondo y devuelve la imagen en un lienzo, con la caja que ocupa la figura
  async function recortar(url, soloFondo) {
    const im = await loadImg(url);
    const cv = el('canvas'); cv.width = W0; cv.height = H0;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(im, 0, 0, W0, H0);
    const caja = removeBackground(ctx, W0, H0);
    vaciarHuecos(ctx, soloFondo);
    // centro de la cabeza, para alinear
    const alto = Math.round(caja.h * .1), d = ctx.getImageData(0, caja.y, W0, alto).data;
    let suma = 0, n = 0;
    for (let p = 0; p < W0 * alto; p++) if (d[p * 4 + 3] > 20) { suma += p % W0; n++; }
    caja.cabeza = n ? suma / n : caja.x + caja.w / 2;
    return { cv, caja };
  }
  // acomoda una Lourdes vestida para que coincida con la base (misma altura, cabeza y pies)
  function alinear({ cv, caja }) {
    const out = el('canvas'); out.width = W0; out.height = H0;
    const e = cajaBase.h / caja.h;
    out.getContext('2d').drawImage(cv, cajaBase.cabeza - caja.cabeza * e, (cajaBase.y + cajaBase.h) - (caja.y + caja.h) * e, W0 * e, H0 * e);
    return out;
  }
  const pixeles = (cv) => cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W0, H0).data;

  /* ---------- piel: un solo tono en todo el cuerpo ---------- */
  let PIEL = [244, 195, 156];
  const esPiel = (d, i) => d[i+3] > 200 && d[i] > 195 && Math.abs(d[i] - PIEL[0]) < 30 && Math.abs(d[i+1] - PIEL[1]) < 30 &&
    Math.abs(d[i+2] - PIEL[2]) < 36 && d[i] - d[i+1] >= 28 && d[i+1] - d[i+2] >= 12;
  // marca la piel y la deja de un solo color. Solo valen las zonas grandes: las flores claras de una pollera no son piel
  function aplanarPiel(px) {
    const piel = new Uint8Array(W0 * H0), visto = new Uint8Array(W0 * H0), candidato = new Uint8Array(W0 * H0);
    for (let p = 0; p < W0 * H0; p++) if (esPiel(px, p * 4)) candidato[p] = 1;
    for (let inicio = 0; inicio < W0 * H0; inicio++) {
      if (!candidato[inicio] || visto[inicio]) continue;
      const zona = [inicio]; visto[inicio] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0])
        if (q >= 0 && q < W0*H0 && candidato[q] && !visto[q]) { visto[q] = 1; zona.push(q); }
      // en los pies también cuentan los huecos chicos entre las tiras
      if (zona.length < 2500 && inicio < 1300 * W0) continue;
      for (const p of zona) { piel[p] = 1; px[p*4] = PIEL[0]; px[p*4+1] = PIEL[1]; px[p*4+2] = PIEL[2]; }
    }
    return piel;
  }

  /* ---------- capas ---------- */
  // dónde la base tiene ropa interior blanca (con su contorno): ahí se ve lo que muestre la prenda elegida
  const interior = { top:null, bottom:null };
  function dilatar(m, radio) {
    const paso = (origen, salto) => {
      const s = new Uint8Array(W0 * H0);
      for (let p = 0; p < W0 * H0; p++) if (origen[p]) for (let k = -radio; k <= radio; k++) { const q = p + k * salto; if (q >= 0 && q < W0 * H0) s[q] = 1; }
      return s;
    };
    return paso(paso(m, 1), W0);
  }
  function marcarInterior(px) {
    for (const [zona, x0, x1, y0, y1] of [['top', 405, 620, 368, 478], ['bottom', 366, 660, 556, 780]]) {
      const m = new Uint8Array(W0 * H0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * W0 + x) * 4;
        if (px[i+3] > 200 && px[i] > 240 && px[i+1] > 240 && px[i+2] > 240) m[y * W0 + x] = 1;
      }
      interior[zona] = dilatar(m, 4);
    }
  }

  // la tela de un look, sin piel ni fondo, dentro de la zona que diga "sirve(x, y)"
  function capaDe(px, piel, sirve) {
    const posible = new Uint8Array(W0 * H0), oscuro = new Uint8Array(W0 * H0);
    for (let p = 0; p < W0 * H0; p++) {
      const i = p * 4;
      if (px[i+3] < 40 || piel[p] || !sirve(p % W0, (p / W0) | 0)) continue;
      if (px[i] + px[i+1] + px[i+2] < 210) oscuro[p] = 1; else posible[p] = 1;
    }
    // solo cuentan las manchas: las líneas finas del cuerpo no son tela
    const todos = (m, p, r) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (!m[p + a * W0 + b]) return false; return true; };
    const nucleo = new Uint8Array(W0 * H0);
    for (let p = W0 * 4; p < W0 * (H0 - 4); p++)
      if ((posible[p] && todos(posible, p, 1)) || (oscuro[p] && todos(oscuro, p, 3))) nucleo[p] = 1;
    const cerca = dilatar(nucleo, 5);   // la tela más su contorno
    const capa = [];
    for (let p = 0; p < W0 * H0; p++) if (cerca[p] && (posible[p] || oscuro[p])) capa.push(p);
    return capa;
  }

  // saca el halo blanco que quedó entre los brazos y el cuerpo
  function sacarHalo(px) {
    const claro = (p) => px[p*4+3] > 20 && px[p*4] > 234 && px[p*4+1] > 234 && px[p*4+2] > 234;
    const pila = [];
    for (let p = 300 * W0; p < 950 * W0; p++) if (claro(p) && (!px[(p-1)*4+3] || !px[(p+1)*4+3] || !px[(p-W0)*4+3] || !px[(p+W0)*4+3])) pila.push(p);
    while (pila.length) { const p = pila.pop(); if (!claro(p)) continue; px[p*4+3] = 0; pila.push(p-1, p+1, p-W0, p+W0); }
  }
  // tiras y breteles: son finos, así que se reconocen porque la base no tiene nada parecido ahí
  function tirasFinas(px, piel) {
    const tiras = [];
    for (let y = 252; y < 500; y++) for (let x = 425; x < 600; x++) {
      const p = y * W0 + x, i = p * 4;
      if (px[i+3] < 100 || piel[p]) continue;
      let parecido = false;
      for (let a = -3; a <= 3 && !parecido; a++) for (let b = -3; b <= 3; b++) {
        const j = (p + a * W0 + b) * 4;
        if (baseImg[j+3] > 100 && Math.abs(px[i] - baseImg[j]) + Math.abs(px[i+1] - baseImg[j+1]) + Math.abs(px[i+2] - baseImg[j+2]) < 90) { parecido = true; break; }
      }
      // con un margen de 2 px, para que la tira no quede cortada donde cruza una línea
      if (!parecido) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (px[(p + a * W0 + b) * 4 + 3] > 100) tiras.push(p + a * W0 + b);
    }
    return tiras;
  }

  function capas(clave, px, piel) {
    const sinCabeza = (x, y) => y > 250 && !(y < 275 && x < 440);
    const mangas = clave === 'carnaval';
    const enCuerpo = (x, y) => {   // el pantalón de carnaval no puede traer pegados los puños de su blusa
      if (!mangas || y >= 720) return true;
      const abre = Math.max(0, y - 575) * .36;
      return x >= 427 - abre && x <= 596 + abre;
    };
    // Garden y Obelisco tienen la remera metida adentro: al separarlas quedaba un borde mellado en la cintura.
    // Se corta parejo y se le dibuja el contorno
    const rematar = (y0, y1) => {
      for (let y = y0; y < y1; y++) for (let x = 425; x < 605; x++) {
        const i = (y * W0 + x) * 4;
        if (px[i+3] > 40 && !esPiel(px, i)) { px[i] = 28; px[i+1] = 20; px[i+2] = 18; px[i+3] = 255; }
      }
    };
    const corte = clave === 'obelisco' ? 566 : CINTURA[clave] - 4;
    if (clave === 'obelisco' || clave === 'garden') {
      // arriba del corte va la panza de la base: se repite la fila de la cintura, que no tiene ropa interior
      for (let y = CINTURA[clave] - 4; y < corte; y++) px.set(baseImg.subarray((546 * W0 + 400) * 4, (546 * W0 + 625) * 4), (y * W0 + 400) * 4);
      rematar(corte, corte + 2); rematar(CINTURA[clave] - 8, CINTURA[clave] - 6);
    }
    const top = capaDe(px, piel, (x, y) => sinCabeza(x, y) && (y < (clave === 'pool' ? 500 : CINTURA[clave] - 6) || (mangas && y < 860 && (x < borde(y, 0) || x > borde(y, 1)))));
    const bottom = capaDe(px, piel, (x, y) => y >= corte && y < DOBLADILLO[clave] + 6 && enCuerpo(x, y));
    // junto al ruedo quedaban rectangulitos de piel de otro tono: son manchas de piel que llegan hasta el corte
    // (las flores claras de la tela no llegan, así que se quedan)
    const piernas = new Set(bottom.filter((p) => p >= (DOBLADILLO[clave] - 45) * W0 && esPiel(px, p * 4)));
    const sobran = new Set(), pila = [...piernas].filter((p) => p >= (DOBLADILLO[clave] - 1) * W0);
    while (pila.length) {
      const p = pila.pop(); if (sobran.has(p) || !piernas.has(p)) continue;
      sobran.add(p); pila.push(p - 1, p + 1, p - W0, p + W0);
    }
    if (sobran.size) for (let k = bottom.length - 1; k >= 0; k--) if (sobran.has(bottom[k])) bottom.splice(k, 1);
    const tiras = new Set(tirasFinas(px, piel)), vistas = new Set();
    for (const inicio of tiras) {
      if (vistas.has(inicio)) continue;
      const zona = [inicio]; vistas.add(inicio); let arriba = H0, abajo = 0, color = 0;
      for (let k = 0; k < zona.length; k++) {
        const p = zona[k], y = (p / W0) | 0, i = p * 4;
        arriba = Math.min(arriba, y); abajo = Math.max(abajo, y);
        if (px[i+1] < px[i] * .6 && px[i] - px[i+2] > 60) color++;
        for (const q of [p-1, p+1, p-W0, p+W0, p-W0-1, p-W0+1, p+W0-1, p+W0+1]) if (tiras.has(q) && !vistas.has(q)) { vistas.add(q); zona.push(q); }
      }
      if (abajo - arriba >= 28 || color > 20) for (const p of zona) top.push(p);   // un bretel es largo; un moño, de color
    }
    // donde la remera es un poco más angosta que el cuerpo, asoma el contorno del hombro como una segunda línea
    const cerca = new Uint8Array(W0 * H0); for (const p of top) cerca[p] = 1;
    const junto = dilatar(cerca, 7), asoma = [];
    for (let p = 270 * W0; p < 430 * W0; p++) if (junto[p] && px[p*4+3] < 40 && baseImg[p*4+3] > 0) asoma.push(p);
    const shoes = [];   // del calzado va todo lo que no sea piel: así no se pierden las tiras finas
    const dePiel = (i) => px[i] > 195 && px[i] - px[i+1] >= 18 && px[i] - px[i+1] <= 68 && px[i+1] - px[i+2] >= 8 && px[i+1] - px[i+2] <= 52 && px[i+2] > 115;
    const oscuro = (p) => Math.max(px[p*4], px[p*4+1], px[p*4+2]) < 95;
    // el borde suavizado entre la piel y un contorno es del color de la piel pero más apagado: tampoco es calzado
    const sombra = (i) => px[i+1] > px[i] * .7 && px[i+1] < px[i] * .87 && px[i+2] > px[i] * .53 && px[i+2] < px[i] * .74;
    const cuerpo = (p) => px[p*4+3] > 40 && !piel[p] && !dePiel(p * 4) && !oscuro(p) && !sombra(p * 4);
    const prenda = new Uint8Array(W0 * H0);   // lo que seguro es calzado o media: color, blanco, o una mancha oscura gruesa
    for (let p = CALZADO[clave] * W0; p < W0 * (H0 - 4); p++) {
      // un cordón o una tira marrón, naranja o rosa cuenta aunque sea finita: la piel y sus contornos no tienen ese color
      const i = p * 4;
      if (px[i+3] > 40 && px[i+1] < px[i] * .68 && Math.max(px[i], px[i+1], px[i+2]) - Math.min(px[i], px[i+1], px[i+2]) > 38) { prenda[p] = 1; continue; }
      const r = oscuro(p) ? 3 : 1, sirve = oscuro(p) ? (q) => px[q*4+3] > 40 && oscuro(q) : cuerpo;
      if (!sirve(p)) continue;
      let grueso = true;
      for (let a = -r; a <= r && grueso; a++) for (let b = -r; b <= r; b++) if (!sirve(p + a * W0 + b)) { grueso = false; break; }
      if (grueso) prenda[p] = 1;
    }
    const juntoA = dilatar(prenda, 4);
    for (let p = CALZADO[clave] * W0; p < W0 * H0; p++)
      if (px[p*4+3] > 40 && !piel[p] && (p >= PIE * W0 || (juntoA[p] && !dePiel(p * 4)))) shoes.push(p);
    return { clave, px, top, bottom, shoes, enCuerpo, asoma };
  }
  // piel clara y sin brillo: los pedazos que no se pudieron emparejar con el tono de la base
  const esPielClara = (d, i) => d[i] > 236 && d[i] - d[i+1] >= 24 && d[i] - d[i+1] <= 60 && d[i+1] - d[i+2] >= 14 && d[i+1] - d[i+2] <= 42 && d[i+2] > 160;
  // una zona es lisa si los píxeles de alrededor casi no cambian de color (la piel); la paja tiene líneas oscuras de trama
  const lisa = (d, p) => { const i = p * 4; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const j = (p + a * W0 + b) * 4; if (Math.abs(d[i] - d[j]) + Math.abs(d[i+1] - d[j+1]) + Math.abs(d[i+2] - d[j+2]) > 45) return false; } return true; };
  // deja la piel pareja para comparar con la base. A diferencia de aplanarPiel, también cuenta los pedazos chicos y compactos
  // (la correa parte el abdomen en dos), pero no las líneas largas y finas, como una correa de paja, que tiene color de piel
  function aplanarParaComparar(px) {
    const candidato = new Uint8Array(W0 * H0), visto = new Uint8Array(W0 * H0);
    for (let p = 0; p < W0 * H0; p++) if (esPiel(px, p * 4)) candidato[p] = 1;
    for (let inicio = 0; inicio < W0 * H0; inicio++) {
      if (!candidato[inicio] || visto[inicio]) continue;
      const zona = [inicio]; visto[inicio] = 1; let x0 = W0, x1 = 0, y0 = H0, y1 = 0;
      for (let k = 0; k < zona.length; k++) {
        const p = zona[k], x = p % W0, y = (p / W0) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const q of [p - 1, p + 1, p - W0, p + W0]) if (q >= 0 && q < W0 * H0 && candidato[q] && !visto[q]) { visto[q] = 1; zona.push(q); }
      }
      const compacto = zona.length / ((x1 - x0 + 1) * (y1 - y0 + 1)) > 0.22;
      if (zona.length < 2500 && !(zona.length >= 250 && compacto) && inicio < 1300 * W0) continue;
      for (const p of zona) { px[p*4] = PIEL[0]; px[p*4+1] = PIEL[1]; px[p*4+2] = PIEL[2]; }
    }
  }

  // la imagen de un accesorio tiene el cuerpo corrido unos píxeles respecto de la base: se busca cuánto y se la corre de vuelta
  function alinearFino(px) {
    let mejor = [0, 0], menor = Infinity;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
      let suma = 0;
      for (let y = 250; y < 830; y += 4) for (let x = 380; x < 670; x += 4) {
        const i = (y * W0 + x) * 4, j = ((y + dy) * W0 + x + dx) * 4;
        suma += Math.abs(baseImg[i] - px[j]) + Math.abs(baseImg[i+1] - px[j+1]) + Math.abs(baseImg[i+2] - px[j+2]);
      }
      if (suma < menor) { menor = suma; mejor = [dx, dy]; }
    }
    const [dx, dy] = mejor;
    if (!dx && !dy) return px;
    const salida = new Uint8ClampedArray(px.length);
    for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
      const sx = x + dx, sy = y + dy;
      if (sx < 0 || sx >= W0 || sy < 0 || sy >= H0) continue;
      salida.set(px.subarray((sy * W0 + sx) * 4, (sy * W0 + sx) * 4 + 4), (y * W0 + x) * 4);
    }
    return salida;
  }

  // la capa de un accesorio: lo que la imagen tiene de más respecto de la base, con todo lo que queda encerrado en su contorno
  function capaNueva(px, original) {
    const enZona = (p) => { const x = p % W0, y = (p / W0) | 0; return x >= 385 && x <= 715 && y >= 240 && y <= 830; };
    const fuerte = new Uint8Array(W0 * H0);
    for (let y = 240; y <= 830; y++) for (let x = 385; x <= 715; x++) {
      const p = y * W0 + x, i = p * 4;
      if (px[i+3] < 100) continue;
      // el blanco del top y del short de la base no es parte del accesorio (ni los bordes que quedan corridos alrededor)
      const blanco = px[i] > 232 && px[i+1] > 232 && px[i+2] > 232;
      if (blanco && ((interior.top[p] || interior.bottom[p]) || (x >= 392 && x <= 635 && y >= 350 && y <= 495) || (y >= 540 && y <= 800))) continue;
      // la piel clara y lisa que sobra (por el abdomen partido) no es accesorio; la paja, en cambio, tiene trama
      if (esPielClara(original, i) && lisa(original, p)) continue;
      // el borde inferior del top blanco de la base queda corrido en la imagen: sus líneas oscuras no son accesorio
      if (y >= 436 && y <= 490 && x >= 392 && x <= 642 && Math.max(px[i], px[i+1], px[i+2]) < 120 && Math.max(px[i], px[i+1], px[i+2]) - Math.min(px[i], px[i+1], px[i+2]) < 20) continue;
      const hayBase = baseImg[i+3] > 100;
      if (!hayBase || Math.abs(px[i] - baseImg[i]) + Math.abs(px[i+1] - baseImg[i+1]) + Math.abs(px[i+2] - baseImg[i+2]) > 32) fuerte[p] = 1;
    }
    // se borran las líneas finas (de 1 a 3 px): son contornos del cuerpo corridos un pelito en la imagen, no la cartera.
    // Si quedaran, se pegarían a la correa y se tomaría como cartera una parte enorme del torso.
    // Lo blanco, negro o gris (como los contornos del cuerpo) tiene que ser más grueso para valer; lo de color (correa, cartera) no.
    const macizo = new Uint8Array(W0 * H0);
    for (let y = 243; y < 828; y++) for (let x = 388; x < 712; x++) {
      const p = y * W0 + x;
      if (!fuerte[p]) continue;
      const i = p * 4, neutro = Math.max(px[i], px[i+1], px[i+2]) - Math.min(px[i], px[i+1], px[i+2]) < 45, r = neutro ? 2 : 1;
      let todo = true;
      for (let a = -r; a <= r && todo; a++) for (let b = -r; b <= r; b++) if (!fuerte[p + a * W0 + b]) { todo = false; break; }
      if (todo) macizo[p] = 1;
    }
    const abierto = dilatar(macizo, 2);
    for (let p = 0; p < W0 * H0; p++) if (!abierto[p]) fuerte[p] = 0;
    // solo valen las manchas con cuerpo (una cartera, una correa)
    const visto = new Uint8Array(W0 * H0), valido = new Uint8Array(W0 * H0);
    for (let inicio = 0; inicio < W0 * H0; inicio++) {
      if (!fuerte[inicio] || visto[inicio]) continue;
      const zona = [inicio]; visto[inicio] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0, zona[k]-W0-1, zona[k]-W0+1, zona[k]+W0-1, zona[k]+W0+1])
        if (q >= 0 && q < W0*H0 && fuerte[q] && !visto[q]) { visto[q] = 1; zona.push(q); }
      const conCuerpo = zona.some((p) => macizo[p]);
      if (zona.length >= 60 && conCuerpo) for (const p of zona) valido[p] = 1;
    }
    // donde la paja se parece a la piel la correa queda cortada en tramos: se cierran esos huecos (dilatar y volver a achicar)
    const ancha = dilatar(valido, 11), negativo = new Uint8Array(W0 * H0);
    for (let p = 0; p < W0 * H0; p++) negativo[p] = ancha[p] ? 0 : 1;
    const comida = dilatar(negativo, 11);
    const cierre = new Uint8Array(W0 * H0);   // lo que agregó el cierre: se revisa aparte
    for (let p = 0; p < W0 * H0; p++) if (!comida[p] && px[p*4+3] > 100 && !valido[p]) { valido[p] = 1; cierre[p] = 1; }
    const borde = dilatar(valido, 2);
    // lo que queda encerrado por el contorno también es del accesorio (la paja se parece a la piel, pero está adentro)
    const fuera = new Uint8Array(W0 * H0), pila = [0];
    fuera[0] = 1;
    while (pila.length) {
      const p = pila.pop(), x = p % W0;
      for (const q of [x > 0 ? p - 1 : -1, x < W0 - 1 ? p + 1 : -1, p - W0, p + W0]) if (q >= 0 && q < W0 * H0 && !fuera[q] && !borde[q]) { fuera[q] = 1; pila.push(q); }
    }
    // solo se rellenan los huecos chicos (el interior de una cartera): una zona enorme encerrada no es un accesorio
    const hueco = new Uint8Array(W0 * H0), mirado = new Uint8Array(W0 * H0);
    for (let inicio = 0; inicio < W0 * H0; inicio++) {
      if (fuera[inicio] || borde[inicio] || mirado[inicio]) continue;
      const zona = [inicio]; mirado[inicio] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0])
        if (q >= 0 && q < W0 * H0 && !fuera[q] && !borde[q] && !mirado[q]) { mirado[q] = 1; zona.push(q); }
      if (zona.length <= 9000) for (const p of zona) hueco[p] = 1;
    }
    const capa = [];
    // lo que se rellena por estar encerrado no puede ser piel de verdad (esa es del cuerpo, no del accesorio)
    const esCuerpo = (p) => { const i = p * 4; return [[0, 0, 0].map((_, k) => PIEL[k]), [251, 213, 184]].some((c) => Math.abs(original[i] - c[0]) < 14 && Math.abs(original[i+1] - c[1]) < 14 && Math.abs(original[i+2] - c[2]) < 14); };
    // el contorno que se le suma al accesorio no debe traer blanco del top o del short de la base, ni piel
    const sobra = (p) => {
      const i = p * 4, x = p % W0, y = (p / W0) | 0;
      const blanco = original[i] > 240 && original[i+1] > 240 && original[i+2] > 240;
      return (blanco && ((x >= 385 && x <= 640 && y >= 340 && y <= 500) || y >= 530)) || esCuerpo(p) || (esPielClara(original, i) && lisa(original, p));
    };
    for (let p = 0; p < W0 * H0; p++) {
      if (px[p*4+3] <= 100 || !enZona(p)) continue;
      if ((valido[p] && !(cierre[p] && sobra(p))) || (borde[p] && !sobra(p)) || (hueco[p] && !esCuerpo(p))) capa.push(p);
    }
    return capa;
  }

  /* La forma exacta de cada accesorio sobre el lienzo (medida sobre su dibujo). Lo que quede afuera es ruido de la
     imagen (contornos del cuerpo corridos, manchitas de piel) y no se dibuja: así no aparecen puntitos sobre la ropa.
     tira: recorrido de la correa y su medio ancho · asas: líneas gruesas · cuerpo: contornos del bolso o del collar */
  // un collar se reconoce por su color: así no vienen pegadas las clavículas ni la piel de su dibujo
  const CAJA = [[[455,255],[568,255],[568,345],[455,345]]];
  const ORO = (r, g, b) => r - b > 80 && g - b > 50;
  const CARACOL = (r, g, b) => (Math.min(r, g, b) > 185 && Math.max(r, g, b) - Math.min(r, g, b) < 42) || (r < 145 && r - b > 35 && g < r * .66);   // caracol o cordón
  const FORMA = {
    cartera_cuero: { medio:6, tira:[[440,284],[450,310],[459,330],[468,350],[491,400],[500,420],[546,520],[554,540],[566,560],[574,580],[582,598]],
      cuerpo:[[[573,598],[586,593],[642,590],[648,600],[652,680],[644,687],[580,689],[573,680]], [[628,570],[633,570],[642,592],[635,594]]] },
    cartera_paja: { medio:5.5, tira:[[422,284],[433,310],[441,330],[449,350],[471,400],[479,420],[526,520],[537,540],[545,560],[554,580],[569,612]],
      ovalo:[604,657,55,61] },
    cartera_marina: { medio:6.5, tira:[[424,284],[435,310],[443,330],[451,350],[470,400],[478,420],[519,520],[526,540],[534,560],[541,580],[555,620]],
      cuerpo:[[[548,623],[560,618],[630,616],[638,630],[642,702],[630,710],[560,712],[549,702]]] },
    cartera_negra: { medio:5, tira:[[427,284],[436,310],[444,330],[453,350],[474,400],[484,420],[534,520],[544,540],[553,560],[563,580],[578,614]],
      cuerpo:[[[570,625],[585,618],[645,616],[652,625],[662,700],[650,706],[585,710],[575,702]], [[608,595],[616,595],[630,618],[620,620]]] },
    bolso_playa: { medio:7.5, tira:[[429,284],[440,310],[450,330],[458,350],[479,400],[488,420],[525,507],[545,560],[562,610]],
      asas:[[[573,607],[573,573],[577,552],[587,543],[598,541],[612,547],[623,563],[631,585],[632,602]], [[584,607],[583,577],[585,557],[592,548],[602,549],[612,560],[618,578],[621,602]]],
      cuerpo:[[[527,619],[557,610],[617,600],[668,596],[671,603],[673,693],[671,727],[660,738],[617,747],[580,745],[565,733],[553,703],[540,657]]] },
    collar_dorado: { cuerpo:CAJA, color:ORO, margen:1 }, collar_caracoles: { cuerpo:CAJA, color:CARACOL, margen:2 }
  };
  const aLinea = (x, y, linea) => {   // distancia de un punto a una línea quebrada
    let menor = Infinity;
    for (let k = 1; k < linea.length; k++) {
      const [ax, ay] = linea[k-1], [bx, by] = linea[k], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      menor = Math.min(menor, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    return menor;
  };
  const adentro = (x, y, c) => {   // adentro del contorno, o pegado a su borde
    let dentro = false;
    for (let a = 0, b = c.length - 1; a < c.length; b = a++)
      if ((c[a][1] > y) !== (c[b][1] > y) && x < (c[b][0] - c[a][0]) * (y - c[a][1]) / (c[b][1] - c[a][1]) + c[a][0]) dentro = !dentro;
    return dentro || aLinea(x, y, [...c, c[0]]) <= 3;
  };
  function darForma(capa, px, forma) {
    if (!forma) return capa;
    const marcado = new Uint8Array(W0 * H0); for (const p of capa) marcado[p] = 1;
    const casi = (i, c) => Math.abs(px[i] - c[0]) < 14 && Math.abs(px[i+1] - c[1]) < 14 && Math.abs(px[i+2] - c[2]) < 14;
    const fondo = (i) => casi(i, PIEL) || casi(i, [251, 213, 184]) || (px[i] > 215 && px[i+1] > 195 && px[i+2] > 180);
    let suyo = null;
    if (forma.color) {
      const nucleo = new Uint8Array(W0 * H0);
      for (let p = 255 * W0; p < 345 * W0; p++) if (marcado[p] && forma.color(px[p*4], px[p*4+1], px[p*4+2])) nucleo[p] = 1;
      suyo = dilatar(nucleo, forma.margen);
    }
    const salida = [];
    for (let y = 240; y <= 830; y++) for (let x = 385; x <= 715; x++) {
      const p = y * W0 + x, i = p * 4;
      if (px[i+3] <= 100) continue;
      const bolso = (forma.cuerpo && forma.cuerpo.some((c) => adentro(x, y, c))) ||
        (forma.ovalo && ((x - forma.ovalo[0]) / forma.ovalo[2]) ** 2 + ((y - forma.ovalo[1]) / forma.ovalo[3]) ** 2 <= 1) ||
        (forma.asas && forma.asas.some((a) => aLinea(x, y, a) <= 6));
      if (bolso) { if (marcado[p] && (!suyo || suyo[p])) salida.push(p); continue; }
      if (!forma.tira || y < forma.tira[0][1] - 3) continue;
      const d = aLinea(x, y, forma.tira);
      if (d > forma.medio + .5) continue;
      const borde = d > forma.medio - 2;
      // donde la correa cruza un contorno del cuerpo queda una rayita atravesada: se nota porque es mucho más
      // oscura que lo que hay un poco más arriba y más abajo siguiendo la correa
      if (borde) {
        let k = 1; while (k < forma.tira.length - 1 && forma.tira[k][1] < y) k++;
        const [ax, ay] = forma.tira[k-1], [bx, by] = forma.tira[k], largo = Math.hypot(bx - ax, by - ay);
        const cerca = [-8, -5, 5, 8].map((n) => (Math.round(y + (by - ay) / largo * n) * W0 + Math.round(x + (bx - ax) / largo * n)) * 4)
          .sort((m, n) => (px[m] + px[m+1] + px[m+2]) - (px[n] + px[n+1] + px[n+2]));
        const medio = cerca[2];
        if (px[medio] + px[medio+1] + px[medio+2] - px[i] - px[i+1] - px[i+2] > 60) {
          // si arriba y abajo hay piel o blanco, no es la correa: en el borde la rayita se descarta
          if (!fondo(medio)) px.copyWithin(i, medio, medio + 4); else if (borde) continue;
        }
      }
      const palido = (j) => { const min = Math.min(px[j], px[j+1], px[j+2]); return min > 185 && Math.max(px[j], px[j+1], px[j+2]) - min < 45; };
      if (palido(i)) {
        let k = 1; while (k < forma.tira.length - 1 && forma.tira[k][1] < y) k++;
        const [ax, ay] = forma.tira[k-1], [bx, by] = forma.tira[k], largo = Math.hypot(bx - ax, by - ay);
        const otro = [-5, 5, -9, 9, -13, 13].map((n) => (Math.round(y + (by - ay) / largo * n) * W0 + Math.round(x + (bx - ax) / largo * n)) * 4)
          .find((j) => px[j+3] > 100 && !palido(j) && !fondo(j));
        if (otro === undefined) continue;
        px.copyWithin(i, otro, otro + 4);
      }
      // el centro de la correa va entero (así no queda cortada); el borde, sin la piel ni el blanco que se le pegan
      if (!borde || (marcado[p] && px[i+3] > 100 && !casi(i, PIEL) && !casi(i, [251, 213, 184]) && !(px[i] > 232 && px[i+1] > 232 && px[i+2] > 232))) salida.push(p);
    }
    if (!forma.tira) return salida;
    // el filito blanco del top y del short que quedó pegado al borde (sobre ropa oscura se ve como puntitos)
    const queda = new Set(salida), blanco = (p) => { const i = p * 4, min = Math.min(px[i], px[i+1], px[i+2]); return min > 125 && Math.max(px[i], px[i+1], px[i+2]) - min < 42; };
    const pila = salida.filter((p) => blanco(p) && [p-1, p+1, p-W0, p+W0].some((q) => !queda.has(q)));
    while (pila.length) {
      const p = pila.pop(); if (!queda.has(p) || !blanco(p)) continue;
      queda.delete(p); pila.push(p - 1, p + 1, p - W0, p + W0);
    }
    return [...queda];
  }

  // corrimiento de cada pierna para que el pie del calzado empalme justo con la de la base
  function centro(px, y, x0, x1) {
    let suma = 0, n = 0;
    for (let x = x0; x < x1; x++) if (px[(y * W0 + x) * 4 + 3] > 100) { suma += x; n++; }
    return n ? suma / n : null;
  }
  function ponerCalzado(d, S) {
    const medio = 512, corr = [[0, medio], [medio, W0]].map(([a, b]) => {
      const x = centro(baseImg, PIE, a, b), z = centro(S.px, PIE, a, b);
      return x === null || z === null ? 0 : Math.round(x - z);
    });
    for (let y = PIE; y < H0; y++) d.fill(0, y * W0 * 4, (y + 1) * W0 * 4);
    const poner = (p) => {
      const x = p % W0, nx = x + corr[x < medio ? 0 : 1];
      if (nx >= 0 && nx < W0) d.set(S.px.subarray(p * 4, p * 4 + 4), (p + nx - x) * 4);
    };
    for (let p = PIE * W0; p < W0 * H0; p++) if (S.px[p*4+3]) poner(p);
    for (const p of S.shoes) if (p < PIE * W0) poner(p);   // tiras y medias por encima del tobillo
  }

  const cargando = (async () => {
    const b = await recortar('img/lourdes_base.png'); cajaBase = b.caja;
    const original = pixeles(b.cv);
    PIEL = [0, 1, 2].map(k => original[(1050 * W0 + 440) * 4 + k]);
    marcarInterior(original); aplanarPiel(original); baseImg = original;
    pintar();
    for (const clave of Object.keys(FIESTAS)) {
      const url = `img/look_${clave}.png`;
      if (!await probe(url)) continue;
      const px = pixeles(alinear(await recortar(url)));
      sacarHalo(px);
      const item = capas(clave, px, aplanarPiel(px));
      for (const z of ['top','bottom','shoes']) lista[z].push(item);
      for (const z of ['top','bottom']) {
        const propio = `img/recortes/${z}_${clave}.png`;
        if (await probe(propio)) sueltos[z][clave] = await loadImg(propio);
      }
    }
    // accesorios: cada imagen es Lourdes con una sola cosa puesta; la capa es lo que la base no tiene
    for (const nombre of ACCESORIOS) {
      const url = `img/acc_${nombre}.png`;
      if (!await probe(url)) continue;
      const px0 = pixeles(alinear(await recortar(url)));
      sacarHalo(px0); const px = alinearFino(px0);          // con los colores originales, que es lo que se dibuja
      const plano = new Uint8ClampedArray(px); aplanarParaComparar(plano);   // con la piel pareja, para comparar con la base
      lista.bag.push({ px, capa: darForma(capaNueva(plano, px), px, FORMA[nombre]) });
    }
    pintar();
  })();

  /* ---------- prendas subidas por la persona ---------- */
  // cada una es un dibujo de Lourdes con esa sola prenda puesta; la capa es lo que la base no tiene
  const FLECHA = { top:'top', dress:'top', bottom:'bottom', shoes:'shoes', bag:'bag' };   // un vestido va con los tops
  const ZONA = { top:[250,1250], dress:[250,1430], bottom:[470,1430], shoes:[1150,H0] };
  function capaPropia(px, piel, tipo) {
    const [y0, y1] = ZONA[tipo], desde = Math.max(y0, 4), hasta = Math.min(y1, H0 - 4);
    // "nuevo": en la base no hay nada parecido ahí cerca (así no cuentan las líneas del cuerpo corridas un pelito)
    const nuevo = new Uint8Array(W0 * H0);
    for (let y = desde; y < hasta; y++) for (let x = 4; x < W0 - 4; x++) {
      const p = y * W0 + x, i = p * 4;
      if (px[i+3] < 100 || piel[p]) continue;
      let parecido = false;
      for (let a = -3; a <= 3 && !parecido; a++) for (let b = -3; b <= 3; b++) {
        const j = (p + a * W0 + b) * 4;
        if (baseImg[j+3] > 100 && Math.abs(px[i] - baseImg[j]) + Math.abs(px[i+1] - baseImg[j+1]) + Math.abs(px[i+2] - baseImg[j+2]) < 70) { parecido = true; break; }
      }
      if (!parecido) nuevo[p] = 1;
    }
    // solo las manchas con cuerpo
    const nucleo = new Uint8Array(W0 * H0), visto = new Uint8Array(W0 * H0);
    const lleno = (p) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!nuevo[p + a * W0 + b]) return false; return true; };
    for (let p = desde * W0; p < hasta * W0; p++) {
      if (visto[p] || !nuevo[p] || !lleno(p)) continue;
      const zona = [p]; visto[p] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0])
        if (!visto[q] && nuevo[q] && lleno(q)) { visto[q] = 1; zona.push(q); }
      if (zona.length >= (tipo === 'shoes' ? 60 : 500)) for (const q of zona) nucleo[q] = 1;
    }
    const cerca = dilatar(nucleo, 5);
    // donde estaba la ropa interior que la prenda reemplaza, va todo lo que no sea piel (aunque la prenda sea blanca)
    const reemplaza = tipo === 'top' ? [interior.top] : tipo === 'bottom' ? [interior.bottom] : tipo === 'dress' ? [interior.top, interior.bottom] : [];
    // la ropa interior blanca que la IA dejó puesta (el short debajo de un top, o al revés) no es parte de la prenda:
    // si no se saca, aparece pintada encima de lo que la persona combine
    const otra = tipo === 'top' ? interior.bottom : tipo === 'bottom' ? interior.top : null;
    let resto = null;
    if (otra) {
      const blanco = (p) => px[p*4+3] > 40 && px[p*4] > 225 && px[p*4+1] > 225 && px[p*4+2] > 225;
      const mirado = new Uint8Array(W0 * H0), sobra = new Uint8Array(W0 * H0);
      for (let p = 250 * W0; p < W0 * (H0 - 4); p++) {
        if (mirado[p] || !blanco(p)) continue;
        const zona = [p]; mirado[p] = 1; let dentro = 0;
        for (let k = 0; k < zona.length; k++) {
          if (otra[zona[k]]) dentro++;
          for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0]) if (q >= 0 && q < W0 * H0 && !mirado[q] && blanco(q)) { mirado[q] = 1; zona.push(q); }
        }
        if (dentro > zona.length * .5) for (const q of zona) sobra[q] = 1;
      }
      resto = dilatar(sobra, 5);
    }
    // junto a esa ropa interior se descartan el blanco y las líneas oscuras, pero no los colores de la prenda
    const neutro = (p) => { const i = p * 4; return Math.max(px[i], px[i+1], px[i+2]) - Math.min(px[i], px[i+1], px[i+2]) < 40; };
    const capa = [];
    for (let p = desde * W0; p < hasta * W0; p++)
      if (px[p*4+3] > 40 && !piel[p] && (cerca[p] || reemplaza.some((m) => m[p])) && !(resto && resto[p] && neutro(p))) capa.push(p);
    return { capa, nuevos: nucleo.reduce((a, v) => a + v, 0) };
  }
  // cartera o collar subidos: la IA redibuja el cuerpo un poco corrido y con la línea más gruesa, así que
  // "nuevo" se mide con más tolerancia y solo quedan las manchas grandes (la cartera, o el collar si es lo único)
  function capaBolso(px, piel) {
    const nuevo = new Uint8Array(W0 * H0);
    for (let y = 240; y < 900; y++) for (let x = 300; x < 760; x++) {
      const p = y * W0 + x, i = p * 4;
      if (px[i+3] < 100 || piel[p] || esPiel(px, i)) continue;
      // un color oscuro y marcado (marrón, rojo, azul) no existe en el cuerpo: es del accesorio aunque pase cerca de un contorno
      const propio = px[i] < 175 && Math.max(px[i], px[i+1], px[i+2]) - Math.min(px[i], px[i+1], px[i+2]) > 45;
      let parecido = false;
      for (let a = -6; a <= 6 && !parecido && !propio; a++) for (let b = -6; b <= 6; b++) {
        const j = (p + a * W0 + b) * 4;
        if (baseImg[j+3] > 100 && Math.abs(px[i] - baseImg[j]) + Math.abs(px[i+1] - baseImg[j+1]) + Math.abs(px[i+2] - baseImg[j+2]) < 70) { parecido = true; break; }
      }
      if (!parecido) nuevo[p] = 1;
    }
    const clarito = (p) => { const i = p * 4, min = Math.min(px[i], px[i+1], px[i+2]); return min > 180 && Math.max(px[i], px[i+1], px[i+2]) - min < 24; };
    // las líneas del cuerpo que la IA corre un poco son finas: solo cuenta lo que tiene cuerpo (7 píxeles o más)
    const buscarZonas = (sirve) => {
      const visto = new Uint8Array(W0 * H0), zonas = [];
      const lleno = (p) => {
        for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const q = p + a * W0 + b; if (!nuevo[q] || !sirve(q)) return false; }
        return true;
      };
      for (let p = 240 * W0; p < 900 * W0; p++) {
        if (visto[p] || !nuevo[p] || !lleno(p)) continue;
        const zona = [p]; visto[p] = 1;
        for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0, zona[k]-W0-1, zona[k]-W0+1, zona[k]+W0-1, zona[k]+W0+1])
          if (!visto[q] && nuevo[q] && lleno(q)) { visto[q] = 1; zona.push(q); }
        zonas.push(zona);
      }
      return zonas;
    };
    // primero se busca sin los blancos (la ropa interior corrida y la sombra gris que agrega la IA);
    // si así no queda casi nada, es que el accesorio es claro y los blancos cuentan
    let zonas = buscarZonas((p) => !clarito(p));
    const sinSombra = zonas.reduce((n, z) => n + z.length, 0) > 1200;
    if (!sinSombra) zonas = buscarZonas(() => true);
    const mayor = Math.max(0, ...zonas.map((z) => z.length));
    const nucleo = new Uint8Array(W0 * H0);
    for (const zona of zonas) if (zona.length >= Math.max(150, mayor * .12)) for (const p of zona) nucleo[p] = 1;
    const cerca = dilatar(nucleo, 5), capa = [];
    for (let p = 240 * W0; p < 900 * W0; p++)
      if (cerca[p] && px[p*4+3] > 40 && !piel[p] && !esPiel(px, p * 4) && !(sinSombra && clarito(p))) capa.push(p);
    return capa;
  }
  // arma la capa de una prenda subida a partir del dibujo; devuelve null si la IA no dibujó nada nuevo
  async function crear(tipo, lienzo) {
    await cargando;
    const px0 = new Uint8ClampedArray(pixeles(lienzo));
    // (a la ropa no se le saca el "halo" blanco como a los dibujos de la app: se comería las rayas o prendas blancas)
    if (tipo === 'bag') {
      const px = alinearFino(px0);
      const capa = capaBolso(px, aplanarPiel(px));
      return capa.length > 300 ? { tipo, px, capa } : null;
    }
    const { capa, nuevos } = capaPropia(px0, aplanarPiel(px0), tipo);
    // un top o un pantalón blancos casi no se distinguen de la ropa interior: alcanza con que la capa tenga cuerpo
    if (nuevos < (tipo === 'shoes' ? 60 : 150) && capa.length < 3000) return null;
    if (tipo === 'shoes') return { tipo, px: px0, shoes: capa };
    if (tipo === 'bottom') return { tipo, px: px0, bottom: capa, enCuerpo: () => true };
    return { tipo, px: px0, top: capa, vestido: tipo === 'dress' };
  }
  // las prendas subidas que tiene puestas ahora (de la más nueva a la más vieja)
  function puestas() {
    const l = look();
    return Object.keys(lista).map((cat) => l[cat] ? lista[cat][l[cat] - 1] : null)
      .filter((item) => item && item.id).map((item) => item.id).sort((a, b) => b - a);
  }
  const buscar = (id) => { for (const cat of Object.keys(lista)) { const i = lista[cat].findIndex((x) => x.id === id); if (i >= 0) return [cat, i]; } return null; };
  function agregar(id, item) { item.id = id; lista[FLECHA[item.tipo]].push(item); }
  function ponerse(id) {
    const donde = buscar(id); if (!donde) return;
    const [cat, i] = donde, l = look();
    l[cat] = i + 1;
    if (lista[cat][i].vestido) l.bottom = 0;
    pintar(); saltar();
  }
  function sacar(id) {
    const donde = buscar(id); if (!donde) return;
    const [cat, i] = donde;
    lista[cat].splice(i, 1);
    for (const l of Object.values(estado.looks)) { if (l[cat] === i + 1) l[cat] = 0; else if (l[cat] > i + 1) l[cat]--; }
    pintar();
  }
  // la figura "salta" un poquito cada vez que cambia la ropa
  function saltar() { const f = $('#figura'); f.classList.remove('cambio'); void f.offsetWidth; f.classList.add('cambio'); }

  function componer() {
    const cv = el('canvas'); cv.width = W0; cv.height = H0;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!baseImg) return cv;
    const l = look();
    const T = l.top ? lista.top[l.top - 1] : null, B = l.bottom ? lista.bottom[l.bottom - 1] : null, S = l.shoes ? lista.shoes[l.shoes - 1] : null;
    const out = new ImageData(new Uint8ClampedArray(baseImg), W0, H0), d = out.data;
    const copiar = (src, p) => d.set(src.subarray(p * 4, p * 4 + 4), p * 4);
    // 1. donde había ropa interior, lo que muestre la prenda
    if (T) for (let p = 0; p < W0 * H0; p++) if (interior.top[p]) copiar(T.px, p);
    if (B) for (let p = 0; p < W0 * H0; p++) if (interior.bottom[p]) {
      if (B.enCuerpo(p % W0, (p / W0) | 0)) copiar(B.px, p); else d[p*4+3] = 0;
    }
    if (T && T.vestido && !B) for (let p = 0; p < W0 * H0; p++) if (interior.bottom[p]) copiar(T.px, p);
    // la panza queda de un solo tono: se emparejan los brillos que dejaba la ropa interior
    for (let y = 440; y < 640; y++) for (let x = 425; x < 600; x++) {
      const p = y * W0 + x, i = p * 4;
      if ((!T && interior.top[p]) || (!B && interior.bottom[p])) continue;
      if (d[i+3] > 20 && d[i] > 205 && d[i+1] > 165 && d[i+2] > 135) { d[i] = PIEL[0]; d[i+1] = PIEL[1]; d[i+2] = PIEL[2]; d[i+3] = 255; }
    }
    // 2. calzado, 3. parte de abajo (puede taparlo) y 4. top
    if (S) ponerCalzado(d, S);
    if (B) for (const p of B.bottom) copiar(B.px, p);
    if (T) for (const p of T.top) copiar(T.px, p);
    if (T && T.asoma) for (const p of T.asoma) d[p*4+3] = 0;
    if (l.bag) for (const p of lista.bag[l.bag - 1].capa) copiar(lista.bag[l.bag - 1].px, p);
    // borra las motas blancas que quedan pegadas al fondo.
    // Con una prenda subida puesta, se protegen la prenda y la ropa interior: si no, una prenda blanca desaparecería
    const A = l.bag ? lista.bag[l.bag - 1] : null;
    const propias = [T && T.id && T.top, B && B.id && B.bottom, A && A.id && A.capa].filter(Boolean);
    let protegido = null;
    if (propias.length) {
      protegido = new Uint8Array(W0 * H0);
      for (const capa of propias) for (const p of capa) protegido[p] = 1;
      for (let p = 0; p < W0 * H0; p++) if (interior.top[p] || interior.bottom[p]) protegido[p] = 1;
    }
    const claro = (p) => !(protegido && protegido[p]) && d[p*4+3] > 20 && d[p*4] > 236 && d[p*4+1] > 236 && d[p*4+2] > 236;
    const pila = [];
    for (let p = 400 * W0; p < 950 * W0; p++) if (claro(p) && (!d[(p-1)*4+3] || !d[(p+1)*4+3] || !d[(p-W0)*4+3] || !d[(p+W0)*4+3])) pila.push(p);
    while (pila.length) { const p = pila.pop(); if (!claro(p)) continue; d[p*4+3] = 0; pila.push(p-1, p+1, p-W0, p+W0); }
    ctx.putImageData(out, 0, 0);
    // recortes propios: van encima, sin mover ni cambiar de tamaño
    if (B && sueltos.bottom[B.clave]) ctx.drawImage(sueltos.bottom[B.clave], 0, 0, W0, H0);
    if (T && sueltos.top[T.clave]) ctx.drawImage(sueltos.top[T.clave], 0, 0, W0, H0);
    return cv;
  }
  function pintarFigura(cont) { cont.innerHTML = ''; cont.appendChild(componer()); }
  function pintar() {
    pintarFigura($('#figura')); pintarFigura($('#figura-final'));
    $('#otra-vez').hidden = !puestas().length;   // solo si tiene puesta alguna prenda subida
  }

  let t;
  function avisar(texto) {
    const a = $('#aviso'); a.textContent = texto; a.classList.add('visible');
    clearTimeout(t); t = setTimeout(() => a.classList.remove('visible'), 2200);
  }
  async function cambiar(cat, paso) {
    if (!baseImg || !lista[cat.id].length) { avisar('Cargando la ropa…'); await cargando; $('#aviso').classList.remove('visible'); }
    const n = lista[cat.id].length;
    if (!n) { avisar(`Todavía faltan los dibujos de ${cat.plural}.`); return; }
    const l = look(); l[cat.id] = (l[cat.id] + paso + n + 1) % (n + 1);
    if (cat.id === 'top' && l.top && lista.top[l.top - 1].vestido) l.bottom = 0;   // un vestido no lleva pantalón abajo
    pintar(); saltar();
  }

  // lo que usa miropa.js
  window.Lourdes = {
    recortar, alinear,
    listo: cargando,
    base: () => baseImg,
    avisar,
    crear, agregar, ponerse, sacar, puestas
  };

  /* ---------- pantallas ---------- */
  // paso del juego, a dónde vuelve "Atrás" y qué hace el botón principal de cada pantalla
  const NAV = {
    portada:    null,
    intro:      null,   // la presentación solo tiene el botón grande de Jugar
    calendario: { paso:1, atras:'intro',      seguir:null },
    vestidor:   { paso:2, atras:'calendario', seguir:['¡Listo!', () => terminar()] },
    final:      { paso:3, atras:'vestidor',   seguir:['Otra fiesta', () => mostrar('calendario')] }
  };
  let pantalla = 'portada';
  const ORDEN = ['portada', 'intro', 'calendario', 'vestidor', 'final'];
  function mostrar(id) {
    // la pantalla entra desde la derecha si avanzás y desde la izquierda si volvés
    $('#lienzo').dataset.dir = ORDEN.indexOf(id) >= ORDEN.indexOf(pantalla) ? 'adelante' : 'atras';
    pantalla = id;
    // el video de Lourdes saludando solo se reproduce mientras se ve la presentación
    if (typeof saluda !== 'undefined' && saluda.isConnected) { if (id === 'intro') { saluda.currentTime = 0; saluda.play().catch(() => {}); } else saluda.pause(); }
    $('#aviso').classList.remove('visible');
    document.querySelectorAll('.pantalla').forEach(p => p.classList.toggle('activa', p.id === id));
    const enFiesta = id === 'vestidor' || id === 'final';
    const f = $('#fondo'); f.style.display = enFiesta ? 'block' : 'none';
    if (enFiesta) f.style.backgroundImage = `url(${id === 'vestidor' && estado.fondo ? estado.fondo : `${F}bg_${estado.fiesta}.jpg`})`;
    const color = id === 'portada' ? '#e0dac4' : '#f7f4ea';
    document.documentElement.style.background = document.body.style.background = color;
    const nav = NAV[id];
    $('#mi-ropa').hidden = true;   // el panel está fuera de la pantalla: se cierra al cambiar de pantalla
    $('#barra').hidden = $('#pasos').hidden = !nav;
    if (!nav) return;
    document.querySelectorAll('#pasos li').forEach(li => {
      const n = Number(li.dataset.paso);
      li.className = n === nav.paso ? 'actual' : n < nav.paso ? 'hecho' : '';
      li.querySelector('b').textContent = n < nav.paso ? '✓' : n;
      li.querySelector('button').disabled = !(n < nav.paso);   // solo se puede volver a un paso que ya pasaste
      if (n === nav.paso) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    const s = $('#nav-seguir');
    s.style.visibility = nav.seguir ? 'visible' : 'hidden';
    s.textContent = nav.seguir ? nav.seguir[0] : '';
  }

  // ¡Listo!: muestra el look con su puntaje
  async function terminar() {
    await cargando;
    const escena = await loadImg(`${F}bg_${estado.fiesta}.jpg`);
    const r = window.Puntaje.puntuar(componer(), escena, baseImg);
    if (!r) { avisar('Primero vestila: usá las flechas.'); return; }
    estado.puntaje = r;
    pintar();
    const estrellas = Math.max(1, Math.round(r.puntos / 20));
    $('#puntaje').innerHTML =
      `<div class="nota"><strong>${r.puntos}</strong><small>de 100</small></div>
       <div class="detalle">
         <p class="frase">${window.Puntaje.frase(r.puntos)}</p>
         <p class="estrellas" aria-label="${estrellas} de 5 estrellas">${Array.from({ length: 5 }, (_, k) => k < estrellas
           ? `<span class="e" style="animation-delay:${.5 + k * .15}s">★</span>` : '<span class="v">★</span>').join('')}</p>
       </div>`;
    mostrar('final');
    // el número sube contando hasta el puntaje
    const numero = $('#puntaje strong'), quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!quieto) {
      let t0 = null; numero.textContent = '0';
      const contar = (t) => {
        t0 = t0 === null ? t : t0;
        const k = Math.min(1, (t - t0) / 1000);
        numero.textContent = Math.round(r.puntos * (1 - (1 - k) ** 3));
        if (k < 1) requestAnimationFrame(contar);
      };
      requestAnimationFrame(contar);
    }
  }

  function entrar(clave) {
    estado.fiesta = clave;
    const f = FIESTAS[clave];
    for (const s of ['#escena', '#escena-final']) $(s).src = `${F}bg_${clave}.jpg`;
    $('#escena').classList.remove('estampado'); delete estado.fondo;
    probe(`img/fondo_${clave}.png`).then((hay) => {   // el estampado de la fiesta reemplaza a la escena desenfocada en el paso 2
      if (!hay || estado.fiesta !== clave) return;
      estado.fondo = `img/fondo_${clave}.png`; $('#escena').src = estado.fondo; $('#escena').classList.add('estampado');
      if (pantalla === 'vestidor') $('#fondo').style.backgroundImage = `url(${estado.fondo})`;
    });
    for (const s of ['#nombre', '#nombre-final']) { $(s).textContent = f.nombre; $(s).style.color = f.color; }
    for (const s of ['#ticket', '#ticket-final']) { $(s).src = `img/tickets/${clave}.png`; $(s).parentElement.classList.toggle('barras', ['praia','obelisco','altamar'].includes(clave)); }
    pintar(); mostrar('vestidor');
  }

  /* ---------- portada: lunares ---------- */
  [[1,10,11],[2,10,246.18],[3,226.93,11],[4,226.93,246.18],[1,10,486],[2,10,721.18],[3,226.93,486],[4,226.93,721.18]].forEach(([n,x,y]) => {
    const im = el('img', '', `left:${x}px;top:${y}px`); im.src = `${F}lunares_${n}.svg`; im.alt = ''; $('#lunares').appendChild(im);
  });

  /* ---------- paso 1: las entradas en grande ---------- */
  // nombre, color del texto y si el dibujo tiene código de barras a la derecha
  const ENTRADAS = [
    ['praia', 'Festa na<br>praia', '#3f7565', true], ['carnaval', 'Carnaval!', '#385999'],
    ['concierto', 'Concierto!', '#2f5f86'], ['skybar', 'Skybar<br>Party', '#8a5d22'],
    ['garden', 'Garden<br>Party', '#b85a1e'], ['obelisco', 'Obelisco', '#123378', true],
    ['altamar', 'Alta Mar', '#1e425d', true], ['pool', 'Pool<br>Party', '#c4006b']
  ];
  for (const [n, [clave, texto, color, barras]] of ENTRADAS.entries()) {
    const b = el('button', 'entrada' + (barras ? ' barras' : ''), `color:${color};--n:${n}`);
    b.type = 'button'; b.setAttribute('aria-label', FIESTAS[clave].nombre);
    b.innerHTML = `<img src="img/tickets/${clave}.png" alt=""><span>${texto}</span>`;
    b.addEventListener('click', () => entrar(clave));
    $('#entradas').appendChild(b);
  }

  /* ---------- flechas ---------- */
  const ALTURA = { top:.25, bag:.42, bottom:.60, shoes:.88 };   // a qué altura del cuerpo va cada flecha
  for (const c of CATS) {
    for (const [lado, x, paso] of [['izq',22,-1], ['der',292,1]]) {
      const b = el('button','flecha ' + lado,`left:${x}px;--pos:${ALTURA[c.id]}`); b.type = 'button';
      b.setAttribute('aria-label', `${paso < 0 ? 'Anterior' : 'Siguiente'} ${c.label}`);
      b.innerHTML = `<span class="mitad a"></span><span class="mitad b"></span><img class="punta" src="${F}volver.svg" alt="">`;
      b.addEventListener('click', () => cambiar(c, paso)); $('#flechas').appendChild(b);
    }
  }

  /* ---------- guardar imagen ---------- */
  async function guardar() {
    const W = 780, H = 1688, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    const bg = await loadImg(`${F}bg_${estado.fiesta}.jpg`);
    // fondo suave: se achica y se vuelve a agrandar (funciona en todos los celulares)
    const chico = document.createElement('canvas'); chico.width = W / 5; chico.height = H / 5;
    const r = Math.max(chico.width / bg.width, chico.height / bg.height);
    chico.getContext('2d').drawImage(bg, (chico.width - bg.width * r) / 2, 0, bg.width * r, bg.height * r);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(chico, 0, 0, W, H);
    ctx.drawImage(componer(), 40, 300, 700, 1050);
    await document.fonts.load('80px "Dawning of a New Day"');
    await document.fonts.load('600 56px Fraunces');
    const redondo = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };

    // arriba: el nombre de la fiesta sobre su entrada, como en el juego
    const clave = estado.fiesta, barras = ['praia', 'obelisco', 'altamar'].includes(clave);
    const entrada = await loadImg(`img/tickets/${clave}.png`).catch(() => null);
    const nombre = FIESTAS[clave].nombre;
    if (entrada) {
      const ancho = 560, alto = ancho * entrada.naturalHeight / entrada.naturalWidth, x0 = (W - ancho) / 2, y0 = 56;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; ctx.drawImage(entrada, x0, y0, ancho, alto); ctx.restore();
      const util = ancho * (barras ? .56 : .70); let px = 92;
      ctx.font = `700 ${px}px "Dawning of a New Day", cursive`;
      while (ctx.measureText(nombre).width > util && px > 30) { px -= 3; ctx.font = `700 ${px}px "Dawning of a New Day", cursive`; }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = FIESTAS[clave].color;
      ctx.fillText(nombre, x0 + ancho * (barras ? .39 : .5), y0 + alto / 2 + 4);
    } else {   // si falta el dibujo de la entrada, el nombre va sobre una tarjeta clara
      redondo(120, 70, 540, 150, 40); ctx.fillStyle = 'rgba(247,244,234,.95)'; ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = FIESTAS[clave].color; ctx.font = '700 84px "Dawning of a New Day", cursive'; ctx.fillText(nombre, W / 2, 148);
    }

    // abajo: tarjeta clara con el nombre, el puntaje y el QR para jugar
    const ty = 1380, th = 270;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
    redondo(36, ty, W - 72, th, 44); ctx.fillStyle = 'rgba(247,244,234,.97)'; ctx.fill(); ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = '#444'; redondo(36, ty, W - 72, th, 44); ctx.stroke();
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#111';
    ctx.font = '600 68px Fraunces, Georgia, serif'; ctx.fillText('Lourdes', 84, ty + 100);
    ctx.fillStyle = '#222'; ctx.font = '40px Fraunces, Georgia, serif';
    ctx.fillText(estado.puntaje ? `Puntaje: ${estado.puntaje.puntos} de 100` : 'De fiesta en fiesta', 84, ty + 160);
    ctx.fillStyle = '#444'; ctx.font = '30px Fraunces, Georgia, serif'; ctx.fillText('Armá el tuyo, escaneá el QR', 84, ty + 214);
    const qr = await loadImg('img/qr.png').catch(() => null);
    if (qr) { ctx.drawImage(qr, W - 36 - 44 - 200, ty + 35, 200, 200); }
    ctx.textAlign = 'center';
    cv.toBlob((b) => { const a = el('a'); a.download = `lourdes-${estado.fiesta}.png`; a.href = URL.createObjectURL(b); document.body.appendChild(a); a.click(); a.remove(); }, 'image/png');
  }

  $('#ir-intro').addEventListener('click', () => mostrar('intro'));
  $('#jugar').addEventListener('click', () => { mostrar('calendario'); $('#ayuda').hidden = false; });
  // tocar un paso ya hecho vuelve a esa pantalla (los que faltan no se pueden tocar)
  const DESTINO = { 1:'calendario', 2:'vestidor' };
  document.querySelectorAll('#pasos li').forEach((li) => li.querySelector('button').addEventListener('click', () => {
    const paso = Number(li.dataset.paso), actual = NAV[pantalla];
    if (actual && paso < actual.paso) mostrar(DESTINO[paso]);
  }));
  // "Hacer otro look": vuelve a vestirla desde cero en la misma fiesta
  $('#otro-look').addEventListener('click', () => {
    delete estado.looks[estado.fiesta]; estado.puntaje = null;
    pintar(); mostrar('vestidor');
  });
  $('#nav-atras').addEventListener('click', () => mostrar(NAV[pantalla].atras));
  $('#nav-inicio').addEventListener('click', () => mostrar('portada'));
  $('#nav-seguir').addEventListener('click', () => NAV[pantalla].seguir[1]());
  $('#abrir-ayuda').addEventListener('click', () => { $('#ayuda').hidden = false; $('#cerrar-ayuda').focus(); });
  $('#cerrar-ayuda').addEventListener('click', () => { $('#ayuda').hidden = true; });
  $('#guardar').addEventListener('click', () => guardar().catch(() => alert('No pude guardar la imagen. Probá con una captura de pantalla.')));

  // El juego mide 390 de ancho. En el celular ocupa todo el ancho y se acomoda al alto que quede libre;
  // en la compu se ve como un teléfono de 390 x 844 en el medio.
  function ajustar() {
    const zona = $('#marco'), lienzo = $('#lienzo');   // la zona ya descuenta la isla y la barra de inicio
    const w = zona.clientWidth, h = zona.clientHeight;
    let e, alto;
    if (w < 600) {
      e = w / 390; alto = h / e;
      if (alto < 640) { alto = 640; e = h / 640; }
      alto = Math.min(alto, 920);
    } else { alto = 844; e = Math.min((w - 32) / 390, (h - 32) / 844); }
    const corto = alto < 760, figura = Math.min(480, alto - 296);
    lienzo.style.height = alto + 'px';
    lienzo.classList.toggle('corto', corto);
    const poner = (nombre, valor) => lienzo.style.setProperty(nombre, valor);
    poner('--figura', figura + 'px');
    poner('--paso', figura / 4 + 'px');
    poner('--flecha', Math.min(1, figura / 400));
    poner('--contenido', Math.min(1, alto / 844));
    poner('--figura-final', Math.min(405, alto - (corto ? 384 : 414)) + 'px');
    lienzo.style.transform = `translate(-50%,-50%) scale(${e})`;
  }
  window.addEventListener('resize', ajustar);
  window.addEventListener('orientationchange', ajustar);
  window.addEventListener('pageshow', ajustar);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', ajustar);
  // cualquier cambio del espacio disponible (barras de Safari, cambiar el tamaño del panel) vuelve a acomodar el juego
  if (window.ResizeObserver) new ResizeObserver(ajustar).observe($('#marco'));
  /* ---------- "Ella es Lourdes": si existe img/lourdes_sentada.png, reemplaza a la imagen de la hoja de poses ---------- */
  probe('img/lourdes_sentada.png').then(async (hay) => {
    if (!hay) return;
    // se le saca el fondo, así no importa si el blanco no es perfecto
    const im = await loadImg('img/lourdes_sentada.png'), cv = el('canvas');
    cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(im, 0, 0);
    removeBackground(ctx, cv.width, cv.height);
    $('.sentada img').src = cv.toDataURL('image/png'); $('.sentada').classList.add('nueva');
  });

  /* ---------- si existe img/lourdes_saluda.mp4, el video reemplaza a la imagen ---------- */
  const saluda = document.createElement('video');
  saluda.className = 'saluda'; saluda.muted = true; saluda.loop = true; saluda.playsInline = true; saluda.preload = 'auto';
  saluda.setAttribute('playsinline', ''); saluda.setAttribute('muted', ''); saluda.setAttribute('aria-label', 'Lourdes saludando');
  saluda.addEventListener('canplay', () => {   // solo se muestra cuando ya puede reproducirse; si no hay video, queda la imagen
    $('.sentada').appendChild(saluda); $('.sentada').classList.add('con-video');
    if (pantalla === 'intro') saluda.play().catch(() => {});
  }, { once: true });
  saluda.src = 'img/lourdes_saluda.mp4';

  ajustar(); mostrar('portada');
})();
