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
  const estado = { fiesta:'praia', looks:{}, miRopa:{} };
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

  // borra el blanco que quedó encerrado entre los brazos y el cuerpo
  function vaciarHuecos(ctx) {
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
      if (zona.length > 60 && (cx < 440 || cx > 585) && cy > 430 && cy < 880) for (const p of zona) px[p*4+3] = 0;
    }
    ctx.putImageData(img, 0, 0);
  }

  // saca el fondo y devuelve la imagen en un lienzo, con la caja que ocupa la figura
  async function recortar(url) {
    const im = await loadImg(url);
    const cv = el('canvas'); cv.width = W0; cv.height = H0;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(im, 0, 0, W0, H0);
    const caja = removeBackground(ctx, W0, H0);
    vaciarHuecos(ctx);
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
    const top = capaDe(px, piel, (x, y) => sinCabeza(x, y) && (y < (clave === 'pool' ? 500 : CINTURA[clave] + (clave === 'obelisco' ? -4 : 8)) || (mangas && y < 860 && (x < borde(y, 0) || x > borde(y, 1)))));
    const bottom = capaDe(px, piel, (x, y) => y >= CINTURA[clave] + (clave === 'obelisco' ? 3 : -4) && y < DOBLADILLO[clave] + 6 && enCuerpo(x, y));
    for (const p of tirasFinas(px, piel)) top.push(p);
    const shoes = [];   // del calzado va todo lo que no sea piel: así no se pierden las tiras finas
    for (let p = CALZADO[clave] * W0; p < W0 * H0; p++) if (px[p*4+3] > 40 && !piel[p]) shoes.push(p);
    return { clave, px, top, bottom, shoes, enCuerpo };
  }

  // pixeles que no se parecen a nada de la base en el mismo lugar (para los accesorios)
  function capaNueva(px, piel) {
    const nuevo = new Uint8Array(W0 * H0);
    for (let p = 235 * W0; p < W0 * (H0 - 4); p++) {
      const i = p * 4;
      if (px[i+3] < 100 || piel[p]) continue;
      let parecido = false;
      for (let a = -3; a <= 3 && !parecido; a++) for (let b = -3; b <= 3; b++) {
        const j = (p + a * W0 + b) * 4;
        if (baseImg[j+3] > 100 && Math.abs(px[i] - baseImg[j]) + Math.abs(px[i+1] - baseImg[j+1]) + Math.abs(px[i+2] - baseImg[j+2]) < 80) { parecido = true; break; }
      }
      if (!parecido) nuevo[p] = 1;
    }
    // fuera las rayitas sueltas; al resto se le suma su contorno
    const visto = new Uint8Array(W0 * H0), grande = new Uint8Array(W0 * H0);
    for (let inicio = 0; inicio < W0 * H0; inicio++) {
      if (!nuevo[inicio] || visto[inicio]) continue;
      const zona = [inicio]; visto[inicio] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W0, zona[k]+W0, zona[k]-W0-1, zona[k]-W0+1, zona[k]+W0-1, zona[k]+W0+1])
        if (q >= 0 && q < W0*H0 && nuevo[q] && !visto[q]) { visto[q] = 1; zona.push(q); }
      if (zona.length >= 60) for (const p of zona) grande[p] = 1;
    }
    const cerca = dilatar(grande, 2), capa = [];
    for (let p = 0; p < W0 * H0; p++) if (cerca[p] && px[p*4+3] > 100 && !piel[p]) capa.push(p);
    return capa;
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
      const px = pixeles(alinear(await recortar(url)));
      sacarHalo(px);
      const piel = aplanarPiel(px);
      lista.bag.push({ px, capa: capaNueva(px, piel) });
    }
    pintar();
  })();

  function componer() {
    const cv = el('canvas'); cv.width = W0; cv.height = H0;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!baseImg) return cv;
    const propia = estado.miRopa[estado.fiesta];   // look hecho con la ropa de la persona
    if (propia) { ctx.drawImage(propia, 0, 0); return cv; }
    const l = look();
    const T = l.top ? lista.top[l.top - 1] : null, B = l.bottom ? lista.bottom[l.bottom - 1] : null, S = l.shoes ? lista.shoes[l.shoes - 1] : null;
    const out = new ImageData(new Uint8ClampedArray(baseImg), W0, H0), d = out.data;
    const copiar = (src, p) => d.set(src.subarray(p * 4, p * 4 + 4), p * 4);
    // 1. donde había ropa interior, lo que muestre la prenda
    if (T) for (let p = 0; p < W0 * H0; p++) if (interior.top[p]) copiar(T.px, p);
    if (B) for (let p = 0; p < W0 * H0; p++) if (interior.bottom[p]) {
      if (B.enCuerpo(p % W0, (p / W0) | 0)) copiar(B.px, p); else d[p*4+3] = 0;
    }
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
    if (l.bag) for (const p of lista.bag[l.bag - 1].capa) copiar(lista.bag[l.bag - 1].px, p);
    // borra las motas blancas que quedan pegadas al fondo
    const claro = (p) => d[p*4+3] > 20 && d[p*4] > 236 && d[p*4+1] > 236 && d[p*4+2] > 236;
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
    $('#otra-vez').hidden = !estado.miRopa[estado.fiesta];   // solo si el look salió de "Usar mi ropa"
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
    delete estado.miRopa[estado.fiesta];   // las flechas vuelven al juego
    const l = look(); l[cat.id] = (l[cat.id] + paso + n + 1) % (n + 1); pintar();
  }

  // lo que usa miropa.js
  window.Lourdes = {
    recortar, alinear,
    listo: cargando,
    base: () => baseImg,
    avisar,
    fiesta: () => estado.fiesta,
    mostrarMiRopa(fiesta, lienzo) { estado.miRopa[fiesta] = lienzo; pintar(); }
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
  function mostrar(id) {
    pantalla = id;
    $('#aviso').classList.remove('visible');
    document.querySelectorAll('.pantalla').forEach(p => p.classList.toggle('activa', p.id === id));
    const enFiesta = id === 'vestidor' || id === 'final';
    const f = $('#fondo'); f.style.display = enFiesta ? 'block' : 'none';
    if (enFiesta) f.style.backgroundImage = `url(${F}bg_${estado.fiesta}.jpg)`;
    const color = id === 'portada' ? '#e0dac4' : '#f7f4ea';
    document.documentElement.style.background = document.body.style.background = color;
    const nav = NAV[id];
    $('#barra').hidden = $('#pasos').hidden = !nav;
    if (!nav) return;
    document.querySelectorAll('#pasos li').forEach(li => {
      const n = Number(li.dataset.paso);
      li.className = n === nav.paso ? 'actual' : n < nav.paso ? 'hecho' : '';
      li.querySelector('b').textContent = n < nav.paso ? '✓' : n;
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
    const cuadros = (colores) => colores.map(c => `<i style="background:${c}"></i>`).join('');
    const estrellas = Math.max(1, Math.round(r.puntos / 20));
    $('#puntaje').innerHTML =
      `<div class="nota"><strong>${r.puntos}</strong><small>de 100</small></div>
       <div class="detalle">
         <p class="frase">${window.Puntaje.frase(r.puntos)}</p>
         <p class="estrellas" aria-label="${estrellas} de 5 estrellas">${'★'.repeat(estrellas)}<span>${'★'.repeat(5 - estrellas)}</span></p>
         <p class="muestras"><em>Su look</em>${cuadros(r.ropa)}</p>
         <p class="muestras"><em>La escena</em>${cuadros(r.escena)}</p>
       </div>`;
    mostrar('final');
  }

  function entrar(clave) {
    estado.fiesta = clave;
    const f = FIESTAS[clave];
    for (const s of ['#escena', '#escena-final']) $(s).src = `${F}bg_${clave}.jpg`;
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
  for (const [clave, texto, color, barras] of ENTRADAS) {
    const b = el('button', 'entrada' + (barras ? ' barras' : ''), `color:${color}`);
    b.type = 'button'; b.setAttribute('aria-label', FIESTAS[clave].nombre);
    b.innerHTML = `<img src="img/tickets/${clave}.png" alt=""><span>${texto}</span>`;
    b.addEventListener('click', () => entrar(clave));
    $('#entradas').appendChild(b);
  }

  /* ---------- flechas ---------- */
  for (const [fila, c] of CATS.entries()) {
    const et = el('span','etiqueta',`--fila:${fila}`); et.textContent = c.label; $('#flechas').appendChild(et);
    for (const [lado, x, paso] of [['izq',22,-1], ['der',292,1]]) {
      const b = el('button','flecha ' + lado,`left:${x}px;--fila:${fila}`); b.type = 'button';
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
    ctx.drawImage(componer(), 40, 360, 700, 1050);
    await document.fonts.load('80px "Dawning of a New Day"');
    ctx.textAlign = 'center'; ctx.shadowColor = '#f7f4ea'; ctx.shadowBlur = 18;
    ctx.fillStyle = FIESTAS[estado.fiesta].color; ctx.font = '84px "Dawning of a New Day", cursive'; ctx.fillText(FIESTAS[estado.fiesta].nombre, W / 2, 220);
    ctx.fillStyle = '#222'; ctx.font = '600 56px Fraunces, Georgia, serif'; ctx.fillText('Lourdes', W / 2, 1530);
    if (estado.puntaje) { ctx.font = '40px Fraunces, Georgia, serif'; ctx.fillText(`Combinación: ${estado.puntaje.puntos} de 100`, W / 2, 1600); }
    cv.toBlob((b) => { const a = el('a'); a.download = `lourdes-${estado.fiesta}.png`; a.href = URL.createObjectURL(b); document.body.appendChild(a); a.click(); a.remove(); }, 'image/png');
  }

  $('#ir-intro').addEventListener('click', () => mostrar('intro'));
  $('#jugar').addEventListener('click', () => { mostrar('calendario'); $('#ayuda').hidden = false; });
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
  if (window.visualViewport) window.visualViewport.addEventListener('resize', ajustar);
  ajustar(); mostrar('portada');
})();
