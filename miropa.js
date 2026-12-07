/* "Usar mi ropa": la persona sube UNA prenda, la IA reconoce qué es, viste a Lourdes
   y la prenda queda en las flechas para combinarla con el resto. */
(() => {
  'use strict';
  // Dirección del mini servidor (la carpeta servidor/ explica cómo crearlo). Vacía = todavía no conectado.
  const SERVIDOR = 'https://lourdes-ropa.amarmol.workers.dev';
  const POR_DIA = 5;
  const NOMBRE = { top:'top', dress:'vestido', bottom:'pantalón', shoes:'zapatos', bag:'accesorio' };
  const AVISO = {
    top: '¡Es un top! Quedó en las flechas de arriba.', dress: '¡Es un vestido! Quedó en las flechas de arriba.',
    bottom: '¡Es un pantalón! Quedó en las flechas de abajo.', shoes: '¡Son zapatos! Quedaron en las flechas de los pies.',
    bag: '¡Es un accesorio! Quedó en sus flechas.'
  };

  const L = window.Lourdes, W = 1024, H = 1536;
  const $ = (s) => document.querySelector(s);
  let foto = null, generando = false;
  const prendas = new Map();   // id -> { id, tipo, foto, dibujo }

  /* ---------- retoque del dibujo de la IA ---------- */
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

  // hasta qué fila llega la ropa en cada columna ("ancha": polleras y pantalones que se abren más que las piernas)
  function largoDeRopa(d, ancha) {
    const tela = new Uint8Array(W * H);
    // cuenta como tela todo lo que no es fondo ni piel; las manchas chicas (sombras de la piel) no valen
    for (let p = 0; p < W * H; p++) if (d[p*4+3] > 20 && !esPiel(d, p * 4)) tela[p] = 1;
    // solo quedan las zonas grandes: se achica cada mancha 2 px y se descartan las de menos de 1500 px
    const nucleo = new Uint8Array(W * H), x0 = ancha ? 260 : 300, x1 = ancha ? 764 : 724;
    for (let y = 780; y < H - 3; y++) for (let x = x0; x < x1; x++) {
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
    for (let x = x0 + 2; x <= x1 - 3; x++)
      for (let y = H - 4; y >= (!ancha && (x < 366 || x > 657) ? 1300 : 780); y--) if (tela[y * W + x]) { largo[x] = y + 2; break; }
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

  const lienzoCon = (d) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(d, W, H), 0, 0);
    return cv;
  };

  async function retocar(url, tipo) {
    const base = L.base();
    const alineada = L.alinear(await L.recortar(url, true));
    const gen = alineada.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const d = afinar(gen);
    const piel = pielDe(d), pielBase = [0, 1, 2].map(k => base[(1050 * W + 440) * 4 + k]);
    if (piel) for (let i = 0; i < d.length; i += 4)
      if (d[i+3] > 20 && cerca(d, i, piel, 16) && esPiel(d, i)) for (let k = 0; k < 3; k++) d[i+k] = pielBase[k];
    // de los zapatos solo se usa la parte de los pies, y de un accesorio solo el accesorio:
    // no hace falta tocar nada más (y las tiras finas no se pierden)
    if (tipo === 'shoes' || tipo === 'bag') return lienzoCon(d);

    const ancha = tipo === 'bottom' || tipo === 'dress';
    const ropa = largoDeRopa(d, ancha);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // cara y pañuelo originales
      let original = y < 236 || (y < 245 && x < 462) || (y < 268 && x < 425);
      // piernas y pies originales por debajo de la ropa
      if (!original) {
        if (x >= 366 && x <= 657 || (ancha && ropa[x]) || (y > 1300 && x >= 330 && x <= 694 && ropa[x])) {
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
    return lienzoCon(d);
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

  /* ---------- las prendas quedan guardadas en este teléfono o compu ---------- */
  function guardado(modo, accion) {
    return new Promise((ok, mal) => {
      const abrir = indexedDB.open('lourdes', 1);
      abrir.onupgradeneeded = () => abrir.result.createObjectStore('prendas', { keyPath: 'id' });
      abrir.onerror = () => mal(abrir.error);
      abrir.onsuccess = () => {
        const t = abrir.result.transaction('prendas', modo), pedido = accion(t.objectStore('prendas'));
        t.oncomplete = () => { abrir.result.close(); ok(pedido.result); };
        t.onerror = t.onabort = () => { abrir.result.close(); mal(t.error); };
      };
    });
  }
  async function abrirImagen(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, W, H);
      return cv;
    } finally { URL.revokeObjectURL(url); }
  }
  const cargadas = (async () => {
    try {
      await L.listo;
      const todas = await guardado('readonly', (s) => s.getAll());
      for (const p of todas) {   // vienen ordenadas por id: de la más vieja a la más nueva
        const item = await L.crear(p.tipo, await abrirImagen(p.dibujo));
        if (!item) continue;
        L.agregar(p.id, item); prendas.set(p.id, p);
      }
      listar();
    } catch (e) { /* sin almacenamiento: las prendas duran mientras la página esté abierta */ }
  })();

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
  const cuantas = () => `Te quedan ${quedan()} de ${POR_DIA} prendas por hoy.`;

  /* ---------- panel ---------- */
  const panel = $('#mi-ropa'), mensaje = $('#mi-mensaje'), vestir = $('#mi-vestir'), input = $('#mi-foto'), hueco = input.parentElement;
  const quitar = $('#mi-quitar'), pregunta = $('#mi-pregunta');
  function refrescar(texto) {
    mensaje.textContent = texto || cuantas();
    vestir.disabled = generando || !foto || quedan() < 1;
  }
  function ponerFoto(blob) {
    foto = blob;
    if (hueco.dataset.url) URL.revokeObjectURL(hueco.dataset.url);
    hueco.dataset.url = blob ? URL.createObjectURL(blob) : '';
    hueco.style.backgroundImage = blob ? `url(${hueco.dataset.url})` : '';
    hueco.classList.toggle('con-foto', !!blob);
    pregunta.hidden = true;
  }
  $('#abrir-mi-ropa').addEventListener('click', () => { panel.hidden = false; refrescar(); });
  $('#mi-cerrar').addEventListener('click', () => { panel.hidden = true; });
  input.addEventListener('change', async () => {
    const archivo = input.files[0];
    if (!archivo) return;
    try { ponerFoto(await achicar(archivo)); refrescar(); }
    catch (e) { refrescar('No pude abrir esa foto. Probá con otra.'); }
    input.value = '';
  });
  quitar.addEventListener('click', () => { ponerFoto(null); refrescar(); });

  // "Tus prendas": lo que ya subió, para ponérselo de nuevo o borrarlo
  function listar() {
    const caja = $('#mis-prendas'), fila = caja.querySelector('div');
    fila.querySelectorAll('img').forEach((im) => URL.revokeObjectURL(im.src));
    fila.innerHTML = '';
    for (const p of [...prendas.values()].reverse()) {
      const celda = document.createElement('div'); celda.className = 'prenda';
      const poner = document.createElement('button'); poner.type = 'button'; poner.className = 'ver';
      poner.setAttribute('aria-label', 'Ponerle este ' + NOMBRE[p.tipo]);
      const im = document.createElement('img'); im.alt = ''; im.src = URL.createObjectURL(p.foto);
      const nombre = document.createElement('span'); nombre.textContent = NOMBRE[p.tipo];
      poner.append(im, nombre);
      poner.addEventListener('click', () => { L.ponerse(p.id); panel.hidden = true; });
      const borrar = document.createElement('button'); borrar.type = 'button'; borrar.className = 'borrar'; borrar.textContent = '×';
      borrar.setAttribute('aria-label', 'Borrar este ' + NOMBRE[p.tipo]);
      borrar.addEventListener('click', () => {
        if (generando) return;
        L.sacar(p.id); prendas.delete(p.id); listar();
        guardado('readwrite', (s) => s.delete(p.id)).catch(() => {});
      });
      celda.append(poner, borrar); fila.append(celda);
    }
    caja.hidden = !prendas.size;
  }

  const otra = $('#otra-vez');
  // sube una foto y suma la prenda. "reemplaza": id de la prenda que se vuelve a dibujar ("Probar de nuevo")
  async function generar(foto, { tipo, reemplaza, decir }) {
    if (generando) return;
    if (!SERVIDOR) { decir('Todavía falta conectar el servidor.'); return; }
    generando = true; panel.classList.add('esperando'); pregunta.hidden = true;
    refrescar('Mirando tu prenda y vistiendo a Lourdes…');
    otra.disabled = true; otra.textContent = 'Vistiendo…';
    try {
      const datos = new FormData();
      datos.append('persona', persona());
      datos.append('modo', 'una');
      if (tipo) datos.append('tipo', tipo);
      datos.append('foto1', foto, 'foto1.jpg');
      await cargadas;
      const resp = await fetch(SERVIDOR, { method: 'POST', body: datos });
      const r = await resp.json().catch(() => ({}));
      if (r.preguntar) {   // la IA no la reconoció: la persona dice qué es
        panel.hidden = false; pregunta.hidden = false;
        refrescar('No me doy cuenta de qué es. Tocá una opción.');
        return;
      }
      if (!resp.ok || !r.imagen) throw new Error(r.error || 'Algo salió mal. Probá de nuevo.');
      anotar('lourdes-cupo', `${hoy()}:${typeof r.quedan === 'number' ? r.quedan : Math.max(0, quedan() - 1)}`);
      if (!NOMBRE[r.tipo]) throw new Error('El servidor todavía no sabe sumar una prenda sola.');
      const formato = r.imagen.startsWith('/9j/') ? 'jpeg' : 'png';
      const dibujo = await retocar(`data:image/${formato};base64,${r.imagen}`, r.tipo);
      const item = await L.crear(r.tipo, dibujo);
      if (!item) throw new Error('La IA no la dibujó bien. Probá con otra foto.');
      const prenda = { id: Date.now(), tipo: r.tipo, foto, dibujo: await new Promise(res => dibujo.toBlob(res, 'image/png')) };
      if (reemplaza) { L.sacar(reemplaza); prendas.delete(reemplaza); guardado('readwrite', (s) => s.delete(reemplaza)).catch(() => {}); }
      prendas.set(prenda.id, prenda); L.agregar(prenda.id, item); L.ponerse(prenda.id); listar();
      guardado('readwrite', (s) => s.put(prenda)).catch(() => {});
      ponerFoto(null); panel.hidden = true; refrescar();
      L.avisar(AVISO[r.tipo]);
    } catch (e) {
      decir(e.message === 'Failed to fetch' ? 'No hay conexión con el servidor.' : e.message);
    } finally {
      generando = false; panel.classList.remove('esperando'); vestir.disabled = !foto || quedan() < 1;
      otra.disabled = false; otra.textContent = 'Probar de nuevo';
    }
  }
  vestir.addEventListener('click', () => generar(foto, { decir: refrescar }));
  pregunta.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => generar(foto, { tipo: b.dataset.tipo, decir: refrescar })));
  // misma prenda, otro intento: la IA no dibuja siempre igual
  otra.addEventListener('click', () => {
    if (quedan() < 1) { L.avisar('Ya usaste tus prendas de hoy. Volvé mañana.'); return; }
    const prenda = prendas.get(L.puestas()[0]);
    if (!prenda) return;
    generar(prenda.foto, { tipo: prenda.tipo, reemplaza: prenda.id, decir: (texto) => L.avisar(texto) });
  });
})();
