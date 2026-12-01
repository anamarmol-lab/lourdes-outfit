/* Puntaje del look: cuánto coinciden los colores de la ropa con los colores de la escena de la fiesta. */
(() => {
  'use strict';
  const W = 1024, H = 1536;
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // de color de pantalla a "Lab", donde la distancia se parece a cómo vemos la diferencia
  function lab(r, g, b) {
    const f = (v) => (v /= 255) > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92;
    const [R, G, B] = [f(r), f(g), f(b)], k = (t) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const x = k((R * .4124 + G * .3576 + B * .1805) / .95047), y = k(R * .2126 + G * .7152 + B * .0722), z = k((R * .0193 + G * .1192 + B * .9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const distancia = (a, b) => Math.hypot((a[0] - b[0]) * .6, a[1] - b[1], a[2] - b[2]);

  // agrupa los pixeles en pocos colores principales, de mayor a menor presencia
  function paleta(pixeles, maximo) {
    const cajas = new Map();
    for (const [r, g, b] of pixeles) {
      const k = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4), c = cajas.get(k) || [0, 0, 0, 0];
      c[0] += r; c[1] += g; c[2] += b; c[3]++; cajas.set(k, c);
    }
    const grupos = [];
    for (const [r, g, b, n] of [...cajas.values()].sort((a, c) => c[3] - a[3])) {
      const rgb = [r / n, g / n, b / n], l = lab(...rgb);
      const cerca = grupos.find(q => distancia(q.lab, l) < 14);
      if (cerca) cerca.n += n; else grupos.push({ rgb, lab: l, n });
    }
    const total = pixeles.length || 1;
    return grupos.sort((a, b) => b.n - a.n).slice(0, maximo).map(g => ({ ...g, parte: g.n / total }));
  }

  // los pixeles que son ropa: lo que cambió respecto de Lourdes sin vestir, sin contar piel, cara ni líneas
  function ropaDe(figura, base) {
    const d = figura.getContext('2d').getImageData(0, 0, W, H).data, ropa = [];
    for (let y = 270; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) {
      const i = (y * W + x) * 4, r = d[i], g = d[i+1], b = d[i+2];
      if (d[i+3] < 200) continue;
      if (base[i+3] > 200 && Math.abs(r - base[i]) + Math.abs(g - base[i+1]) + Math.abs(b - base[i+2]) < 30) continue;
      if (r > 200 && r - g >= 28 && r - g <= 90 && g - b >= 15 && g - b <= 80) continue;   // piel
      if (r + g + b < 150 && (d[i-8] + d[i+8] > 300 || d[i - W*8] + d[i + W*8] > 300)) continue;   // contorno
      ropa.push([r, g, b]);
    }
    return ropa;
  }

  function puntuar(figura, escena, base) {
    const ropa = ropaDe(figura, base);
    if (ropa.length < 500) return null;
    const chica = lienzo(90, 64), ctx = chica.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(escena, 0, 0, 90, 64);
    const d = ctx.getImageData(0, 0, 90, 64).data, fondo = [];
    for (let i = 0; i < d.length; i += 4) fondo.push([d[i], d[i+1], d[i+2]]);
    const deRopa = paleta(ropa, 5).filter(c => c.parte >= .04), deEscena = paleta(fondo, 9).filter(c => c.parte >= .015);
    let suma = 0, peso = 0;
    for (const c of deRopa) {
      // el color de la escena que más se le parece; los colores muy presentes en la escena valen un poco más
      let mejor = 0;
      for (const s of deEscena) {
        const parecido = Math.max(0, Math.min(1, 1 - (distancia(c.lab, s.lab) - 6) / 36));
        mejor = Math.max(mejor, parecido * (.8 + .2 * Math.min(1, s.parte / .12)));
      }
      suma += mejor * c.parte; peso += c.parte;
    }
    const puntos = Math.round(Math.max(.1, Math.min(1, suma / peso)) * 100);
    const hex = (c) => 'rgb(' + c.rgb.map(Math.round).join(',') + ')';
    return { puntos, ropa: deRopa.slice(0, 4).map(hex), escena: deEscena.slice(0, 5).map(hex) };
  }

  const frase = (p) => p >= 80 ? '¡Combina perfecto!' : p >= 65 ? '¡Muy buena combinación!' : p >= 50 ? 'Combina bastante' : p >= 35 ? 'Le falta un toque' : 'Casi no combina';

  window.Puntaje = { puntuar, frase };
})();
