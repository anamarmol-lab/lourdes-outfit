/* "Usar mi ropa": la persona sube hasta 3 fotos de prendas y una IA viste a Lourdes. */
(() => {
  'use strict';
  // Dirección del mini servidor (la carpeta servidor/ explica cómo crearlo). Vacía = todavía no conectado.
  const SERVIDOR = 'https://lourdes-ropa.amarmol.workers.dev';
  const POR_DIA = 5;

  const L = window.Lourdes, W = 1024, H = 1536;
  const $ = (s) => document.querySelector(s);
  const fotos = [null, null, null];
  let generando = false;

  /* ---------- retoque del resultado ---------- */
  const lum = (d, i) => (d[i] * 3 + d[i+1] * 6 + d[i+2]) / 10;
  const cerca = (d, i, c, t) => Math.abs(d[i] - c[0]) < t && Math.abs(d[i+1] - c[1]) < t && Math.abs(d[i+2] - c[2]) < t;
  // piel: se distingue del beige porque el rojo le gana al verde por bastante más
  const esPiel = (d, i) => d[i] > 200 && d[i] - d[i+1] >= 31 && d[i] - d[i+1] <= 90 && d[i+1] - d[i+2] >= 15 && d[i+1] - d[i+2] <= 80;

  // afina el contorno: cada pixel oscuro toma el vecino más claro (el fondo cuenta como blanco)
  function afinar(a) {
    const f = new Uint8ClampedArray(a);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4;
      if (a[i+3] < 20 || lum(a, i) >= 170) continue;
      let mejor = i, valor = lum(a, i);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const j = ((y + oy) * W + x + ox) * 4, v = a[j+3] < 20 ? 256 : lum(a, j);
        if (v > valor) { valor = v; mejor = j; }
      }
      for (let k = 0; k < 4; k++) f[i+k] = a[mejor+k];
    }
    return f;
  }

  // el tono de piel que usó la IA (el más repetido entre los colores de piel)
  function pielDe(d) {
    const cuenta = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i+1], b = d[i+2];
      if (d[i+3] < 20 || r < 225 || r - g < 38 || r - g > 75 || g - b < 20 || g - b > 70) continue;
      const k = (r >> 3) + ',' + (g >> 3) + ',' + (b >> 3);
      cuenta.set(k, (cuenta.get(k) || 0) + 1);
    }
    let top = null, n = 500;
    for (const [k, v] of cuenta) if (v > n) { n = v; top = k; }
    return top && top.split(',').map(x => x * 8 + 4);
  }

  // hasta qué fila llega la ropa en cada columna
  function largoDeRopa(d) {
    const tela = new Uint8Array(W * H);
    // cuenta como tela todo lo que no es fondo ni piel; las manchas chicas (sombras de la piel) no valen
    for (let p = 0; p < W * H; p++) if (d[p*4+3] > 20 && !esPiel(d, p * 4)) tela[p] = 1;
    // solo quedan las zonas grandes: se achica cada mancha 2 px y se descartan las de menos de 1500 px
    const nucleo = new Uint8Array(W * H);
    for (let y = 780; y < H - 3; y++) for (let x = 300; x < 724; x++) {
      let todo = 1;
      for (let oy = -2; oy <= 2 && todo; oy++) for (let ox = -2; ox <= 2; ox++) if (!tela[(y + oy) * W + x + ox]) { todo = 0; break; }
      nucleo[y * W + x] = todo;
    }
    const visto = new Uint8Array(W * H); tela.fill(0, 780 * W);
    for (let i = 780 * W; i < W * H; i++) {
      if (visto[i] || !nucleo[i]) continue;
      const zona = [i]; visto[i] = 1;
      for (let k = 0; k < zona.length; k++) for (const q of [zona[k]-1, zona[k]+1, zona[k]-W, zona[k]+W]) if (q < W*H && !visto[q] && nucleo[q]) { visto[q] = 1; zona.push(q); }
      // en los pies las manchas son más chicas: un zapato también cuenta
      if (zona.length >= (i > 1300 * W ? 300 : 1500)) for (const p of zona) tela[p] = 1;
    }
    const largo = new Int32Array(W);
    for (let x = 330; x <= 694; x++) for (let y = H - 4; y >= (x < 366 || x > 657 ? 1300 : 780); y--) if (tela[y * W + x]) { largo[x] = y + 2; break; }
    return largo;
  }

  // borra rayitas sueltas que quedan en los empalmes
  function sacarMotas(d) {
    const visto = new Uint8Array(W * H), opaco = (p) => d[p*4+3] > 20 && !(d[p*4] > 246 && d[p*4+1] > 246 && d[p*4+2] > 246);
    for (let i = 200 * W; i < W * H; i++) {
      if (visto[i] || !opaco(i)) continue;
      const zona = [i]; visto[i] = 1;
      for (let k = 0; k < zona.length; k++) {
        const p = zona[k];
        for (const q of [p-1, p+1, p-W, p+W]) if (q >= 0 && q < W*H && !visto[q] && opaco(q)) { visto[q] = 1; zona.push(q); }
      }
      if (zona.length < 300) for (const p of zona) d[p*4+3] = 0;
    }
  }

  async function retocar(url) {
    const base = L.base();
    const gen = L.alinear(await L.recortar(url)).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const d = afinar(gen);
    const piel = pielDe(d), pielBase = [0, 1, 2].map(k => base[(1050 * W + 440) * 4 + k]);
    if (piel) for (let i = 0; i < d.length; i += 4)
      if (d[i+3] > 20 && cerca(d, i, piel, 16) && esPiel(d, i)) for (let k = 0; k < 3; k++) d[i+k] = pielBase[k];

    const ropa = largoDeRopa(d);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // cara y pañuelo originales
      let original = y < 236 || (y < 245 && x < 462) || (y < 268 && x < 425);
      // piernas y pies originales por debajo de la ropa
      if (!original) {
        if (x >= 366 && x <= 657 || (y > 1300 && x >= 330 && x <= 694 && ropa[x])) {
          let fin = 780;
          for (let k = -3; k <= 3; k++) fin = Math.max(fin, ropa[x + k] || 0);
          original = y > fin + 5;
        } else original = y >= 884;
      }
      if (original) for (let k = 0; k < 4; k++) d[i+k] = base[i+k];
    }
    sacarMotas(d);
    // une el tono del cuello
    const cuello = [0, 1, 2].map(k => base[(233 * W + 505) * 4 + k]);
    for (let y = 236; y < 266; y++) for (let x = 470; x < 548; x++) {
      const i = (y * W + x) * 4;
      if (d[i+3] > 20 && cerca(d, i, pielBase, 20)) {
        const t = 1 - (y - 236) / 30;
        for (let k = 0; k < 3; k++) d[i+k] = d[i+k] * (1 - t) + cuello[k] * t;
      }
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(d, W, H), 0, 0);
    return cv;
  }

  /* ---------- fotos ---------- */
  // achica la foto antes de mandarla (el modelo pide menos de 512 px)
  async function achicar(archivo) {
    const url = URL.createObjectURL(archivo);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const e = Math.min(1, 511 / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.naturalWidth * e); cv.height = Math.round(im.naturalHeight * e);
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      return await new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- cupo y persona ---------- */
  const leer = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const anotar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  let idSesion;
  function persona() {
    idSesion = idSesion || leer('lourdes-persona') || Math.random().toString(36).slice(2) + Date.now().toString(36);
    anotar('lourdes-persona', idSesion); return idSesion;
  }
  const hoy = () => new Date().toISOString().slice(0, 10);   // el cupo se renueva a las 0 h UTC (21 h de Argentina)
  function quedan() {
    const [dia, n] = (leer('lourdes-cupo') || '').split(':');
    return dia === hoy() ? Number(n) : POR_DIA;
  }

  /* ---------- panel ---------- */
  const panel = $('#mi-ropa'), mensaje = $('#mi-mensaje'), vestir = $('#mi-vestir');
  function refrescar(texto) {
    mensaje.textContent = texto || `Te quedan ${quedan()} de ${POR_DIA} looks por hoy.`;
    vestir.disabled = generando || !fotos.some(Boolean) || quedan() < 1;
  }
  $('#abrir-mi-ropa').addEventListener('click', () => { panel.hidden = false; refrescar(); });
  $('#mi-cerrar').addEventListener('click', () => { panel.hidden = true; });

  panel.querySelectorAll('input[type=file]').forEach((input, n) => {
    input.addEventListener('change', async () => {
      const archivo = input.files[0], hueco = input.parentElement;
      if (!archivo) return;
      try {
        fotos[n] = await achicar(archivo);
        hueco.style.backgroundImage = `url(${URL.createObjectURL(fotos[n])})`;
        hueco.classList.add('con-foto'); refrescar();
      } catch (e) { refrescar('No pude abrir esa foto. Probá con otra.'); }
      input.value = '';
    });
  });
  panel.querySelectorAll('.quitar').forEach((b, n) => b.addEventListener('click', () => {
    fotos[n] = null; const hueco = b.previousElementSibling; hueco.style.backgroundImage = ''; hueco.classList.remove('con-foto'); refrescar();
  }));

  const otra = $('#otra-vez');
  // genera el look con las fotos elegidas; "decir" muestra los mensajes donde corresponda
  async function generar(decir) {
    if (generando) return;
    if (!SERVIDOR) { decir('Todavía falta conectar el servidor.'); return; }
    const fiesta = L.fiesta();
    generando = true; panel.classList.add('esperando'); refrescar('Vistiendo a Lourdes… puede tardar un ratito.');
    otra.disabled = true; otra.textContent = 'Vistiendo…';
    try {
      const datos = new FormData();
      datos.append('persona', persona());
      fotos.filter(Boolean).forEach((f, i) => datos.append('foto' + (i + 1), f, `foto${i + 1}.jpg`));
      await L.listo;
      const resp = await fetch(SERVIDOR, { method: 'POST', body: datos });
      const r = await resp.json().catch(() => ({}));
      if (!resp.ok || !r.imagen) throw new Error(r.error || 'Algo salió mal. Probá de nuevo.');
      const tipo = r.imagen.startsWith('/9j/') ? 'jpeg' : 'png';
      L.mostrarMiRopa(fiesta, await retocar(`data:image/${tipo};base64,${r.imagen}`));
      anotar('lourdes-cupo', `${hoy()}:${typeof r.quedan === 'number' ? r.quedan : Math.max(0, quedan() - 1)}`);
      panel.hidden = true; refrescar();
      L.avisar(quedan() ? `Te quedan ${quedan()} de ${POR_DIA} looks por hoy.` : 'Ese fue tu último look de hoy.');
    } catch (e) {
      decir(e.message === 'Failed to fetch' ? 'No hay conexión con el servidor.' : e.message);
    } finally {
      generando = false; panel.classList.remove('esperando'); vestir.disabled = !fotos.some(Boolean) || quedan() < 1;
      otra.disabled = false; otra.textContent = 'Probar de nuevo';
    }
  }
  vestir.addEventListener('click', () => generar(refrescar));
  // mismo look, otro intento: la IA no sale siempre igual
  otra.addEventListener('click', () => {
    if (quedan() < 1) { L.avisar('Ya usaste tus looks de hoy. Volvé mañana.'); return; }
    if (!fotos.some(Boolean)) { panel.hidden = false; refrescar(); return; }
    generar((texto) => L.avisar(texto));
  });
})();
