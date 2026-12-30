/** Tarayıcıda çalışır: kapağın fırça kenarını, altın yayı, eğik kesilmiş şeritleri ve "nasıl çalışıyor" çizimini boyar. `uret.mjs` sayfayı kurar ve resmini çeker. */
/** Aynı tohum aynı fırçayı verir; ad değişince yalnız ad değişir. */
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 0..1 arası yumuşak gürültü; `step` tepeler arası uzaklık. */
function wave(rand, length, step) {
  const knots = Array.from({ length: Math.ceil(length / step) + 2 }, rand);
  return (x) => { const i = Math.max(0, x) / step, k = Math.floor(i), f = i - k, e = f * f * (3 - 2 * f); return (knots[k] ?? 0) * (1 - e) + (knots[k + 1] ?? 0) * e; };
}
const canvas = (host, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; host.append(c); return c.getContext('2d'); };

/** Resmin iki yanı fırça vuruşu gibi biter: birkaç geniş vuruş, uçları yuvarlak ve hafif taraklı. */
export function brushEdges(host, { w, h, seed = 7, reach = 58 }) {
  const rand = seeded(seed), g = canvas(host, w, h), top = wave(rand, w, 150), low = wave(rand, w, 190), fine = wave(rand, w, 19);
  const side = () => {
    const cuts = [0]; while (cuts.at(-1) < h) cuts.push(cuts.at(-1) + 120 + rand() * 190);
    const depth = cuts.map(() => rand() * reach), comb = wave(rand, h, 13), hair = wave(rand, h, 4);
    // Her vuruşun ucu ortada ileride, kenarında geride durur.
    return (y) => { const k = cuts.findLastIndex((c) => c <= y), t = (y - cuts[k]) / ((cuts[k + 1] ?? h) - cuts[k]); return 6 + depth[k] + (2 * t - 1) ** 4 * 30 + comb(y) * 13 + hair(y) * 6; };
  };
  const left = side(), right = side(), up = (x) => 3 + top(x) * 14 + fine(x) * 4, down = (x) => h - 3 - low(x) * 16 - fine(x) * 4;
  g.beginPath(); for (let x = 60; x <= w - 60; x += 6) g.lineTo(x, up(x)); for (let y = up(w - 60) + 4; y < down(w - 60); y += 3) g.lineTo(w - right(y), y); for (let x = w - 60; x >= 60; x -= 6) g.lineTo(x, down(x)); for (let y = down(60) - 4; y > up(60); y -= 3) g.lineTo(left(y), y); g.closePath(); g.fill();
  // Boya biterken kıllar ayrılır: uçta geniş, içeri doğru kapanan kısa yarıklar.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 44; i++) {
    const y = 30 + rand() * (h - 60), flip = i % 2, way = flip ? -1 : 1, edge = (flip ? w - right(y) : left(y)) - way * 12, long = 34 + rand() ** 2 * 44, half = 1.5 + rand() * 3.5;
    g.beginPath(); g.moveTo(edge, y - half); g.quadraticCurveTo(edge + way * long * .5, y - half * .8, edge + way * long, y); g.quadraticCurveTo(edge + way * long * .5, y + half * .8, edge, y + half); g.fill();
  }
  host.style.maskImage = `url(${g.canvas.toDataURL()})`; host.style.maskSize = '100% 100%'; g.canvas.remove();
}

/** Fırçayla çekilmiş yay: her kıl kendi yarıçapında ve kendi yerinde başlar, ortada dolar, sonda kurur. */
export function brushArc(g, { x, y, r, from, to, width, color, seed = 3, dry = .55, light = null }) {
  const rand = seeded(seed), hairs = Math.round(width * 1.5), span = to - from, sway = wave(rand, 400, 90);
  g.lineCap = 'round';
  for (let i = 0; i < hairs; i++) {
    const across = (i / (hairs - 1) - .5) * 2, edge = Math.abs(across), late = rand() ** 2 * .05 + edge * .02, early = rand() ** 1.6 * dry * (.35 + edge * .65), parts = 60;
    g.strokeStyle = light && rand() < .3 ? light : color; g.globalAlpha = .55 + rand() * .45;
    for (let k = 0; k < parts; k++) {
      const t = k / parts; if (t < late || t > 1 - early) continue;
      const swell = Math.min(1, .3 + t * 5) * (1 - t * .55), rr = r + across * width * .5 * swell + (sway(t * 400) - .5) * width * .3, a = from + span * t, b = from + span * (t + 1.15 / parts);
      g.lineWidth = 1 + rand() * 1.4; g.beginPath(); g.arc(x, y, rr, Math.min(a, b), Math.max(a, b)); g.stroke();
    }
  }
  g.globalAlpha = 1;
}
export const starPath = (x, y, s) => { const k = s * .13; return `M${x} ${y - s}C${x + k} ${y - k * 1.6} ${x + k * 1.6} ${y - k} ${x + s} ${y}C${x + k * 1.6} ${y + k} ${x + k} ${y + k * 1.6} ${x} ${y + s}C${x - k} ${y + k * 1.6} ${x - k * 1.6} ${y + k} ${x - s} ${y}C${x - k * 1.6} ${y - k} ${x - k} ${y - k * 1.6} ${x} ${y - s}Z`; };
export function star(g, x, y, s, color, glow = 0) { g.save(); g.fillStyle = color; if (glow) { g.shadowColor = color; g.shadowBlur = glow; } g.fill(new Path2D(starPath(x, y, s))); g.restore(); }

/** Kahramanın elinden çıkan yay: göğün eksik çizgisi. Kalanı soluk noktalardır. */
export function skyArc(host, { w, h, x, y, r, hand, end }) {
  const g = canvas(host, w, h);
  brushArc(g, { x, y, r, from: hand, to: end, width: 34, color: '#F6C75A', light: '#FFF3C9', dry: .42 });
  g.fillStyle = '#FFF3C9';
  for (let a = end - .1; a < hand + Math.PI * 2 - .12; a += .05) { g.globalAlpha = .8; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 3.4, 0, 7); g.fill(); }
  g.globalAlpha = 1; star(g, x + Math.cos(hand) * r, y + Math.sin(hand) * r, 60, '#FFF9E3', 14);
}

/** Eğik kesilmiş panolar: aralarında boşluk, kenarları elle kesilmiş gibi. `focus` panonun ortasına gelen yer (0..1). */
export async function panels(host, shots, { w, h, lean, gap, seed = 11 }) {
  const rand = seeded(seed), g = canvas(host, w, h), n = shots.length, step = (w + Math.abs(lean)) / n;
  const rough = (points) => { const out = []; points.forEach(([x0, y0], i) => { const [x1, y1] = points[(i + 1) % points.length], parts = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 34)); for (let k = 0; k < parts; k++) out.push([x0 + (x1 - x0) * k / parts + (rand() - .5) * 5, y0 + (y1 - y0) * k / parts + (rand() - .5) * 5]); }); return out; };
  for (const [i, { src, focus = .5, zoom = 1, rise = .5 }] of shots.entries()) {
    const image = new Image(); image.src = src; await image.decode();
    const up = Math.max(0, lean), down = Math.max(0, -lean), a = i * step + gap / 2, b = (i + 1) * step - gap / 2, first = i === 0, last = i === n - 1;
    const shape = rough([[first ? 4 : a - down, 4], [last ? w - 4 : b - down, 4], [last ? w - 4 : b - up, h - 4], [first ? 4 : a - up, h - 4]]);
    const left = Math.min(...shape.map(([x]) => x)), right = Math.max(...shape.map(([x]) => x)), scale = Math.max(h / image.height, (right - left) / image.width) * zoom, iw = image.width * scale, ih = image.height * scale;
    const px = Math.min(left, Math.max(right - iw, (left + right) / 2 - focus * iw)), py = (h - ih) * rise;
    g.save(); g.beginPath(); shape.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); g.drawImage(image, px, py, iw, ih); g.restore();
  }
}

/** Elle çekilmiş düz çizgi ya da kesikli iz. */
export function brushLine(g, x0, y0, x1, y1, { width = 7, color, seed = 5, dots = false }) {
  const rand = seeded(seed), long = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / long, uy = (y1 - y0) / long, sway = wave(rand, long + 200, 110);
  g.lineCap = 'round';
  if (dots) { g.fillStyle = color; for (let d = 0; d <= long; d += width * 2.6) { g.beginPath(); g.arc(x0 + ux * d, y0 + uy * d, width / 2, 0, 7); g.fill(); } return; }
  g.strokeStyle = color;
  for (let i = 0; i < width * 1.6; i++) {
    const off = (i / (width * 1.6) - .5) * width, s = rand() * 9, e = long - rand() ** 2 * 60; g.globalAlpha = .6 + rand() * .4; g.lineWidth = 1.2 + rand(); g.beginPath();
    for (let d = s; d <= e; d += 14) { const o = off + (sway(d) - .5) * 4, x = x0 + ux * d - uy * o, y = y0 + uy * d + ux * o; if (d === s) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
}
const place = (host, className, x, y, w, html) => { const el = document.createElement('div'); el.className = className; el.style.cssText = `left:${x}px;top:${y}px;width:${w}px`; el.innerHTML = html; host.append(el); return el; };

/** Bir kare: yarım mühür biçimli yay, üstünde altı durak; noktalı kısım başa dönüştür. */
function frameLoop(host, g, { stops, again }, { x, y, ink, gold }) {
  /* Alt yarıda yay sağa kıvrılır; yazı yukarı alınır ki üstünden geçmesin. */
  const lift = 24, r = 430, cx = x + 478, cy = y + 482, spread = 1.06;
  brushArc(g, { x: cx, y: cy, r, from: Math.PI + spread, to: Math.PI - spread, width: 17, color: gold, seed: 9, dry: .25 });
  g.fillStyle = ink; g.globalAlpha = .42; /* Yazıların önünü kesmesin. */ for (let a = -.7; a < .86; a += .055) { g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 0, 7); g.fill(); } g.globalAlpha = 1;
  stops.forEach(([title, text], i) => {
    const a = Math.PI + spread - (i / (stops.length - 1)) * spread * 2, sx = cx + Math.cos(a) * r, sy = cy + Math.sin(a) * r;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(sx, sy, 30, 0, 7); g.fill(); g.restore(); star(g, sx, sy, 31, gold);
    place(host, 'durak', sx + 52, sy - 25 - (i < stops.length / 2 ? 0 : lift), 620, `<b>${title}</b><span>${text}</span>`);
  });
  place(host, 'don', cx + 212, cy - 34, 190, again);
}
/** 1v1: aynı anın iki ekranı, aralarında iki yönlü hat, hakem odayı kuranın tarayıcısında. */
async function duelLink(host, g, { mine, his, up, down, judge, judgeText, spare }, { x, y, ink, gold, shots }) {
  const W = 420, H = 236, top = y + 92, far = x + 460;
  for (const [i, src] of shots.entries()) {
    const image = new Image(); image.src = src; await image.decode(); const left = i ? far : x, rand = seeded(21 + i); g.save(); g.beginPath();
    const corners = [[left, top], [left + W, top], [left + W, top + H], [left, top + H]]; corners.forEach(([ax, ay], k) => { const [bx, by] = corners[(k + 1) % 4]; for (let t = 0; t < 1; t += .08) { const px = ax + (bx - ax) * t + (rand() - .5) * 4, py = ay + (by - ay) * t + (rand() - .5) * 4; if (k || t) g.lineTo(px, py); else g.moveTo(px, py); } });
    g.closePath(); g.clip(); g.drawImage(image, left - 3, top - 3, W + 6, H + 6); g.restore();
    place(host, 'ekran', left, y + 34, W, i ? his : mine);
  }
  const l1 = top + H + 88, l2 = l1 + 122, a = x + 60, b = far + W - 60;
  brushLine(g, b, l1, a, l1, { color: gold, seed: 31, width: 9 }); star(g, a - 6, l1, 23, gold); place(host, 'hat', a + 40, l1 + 9, b - a - 40, up);
  brushLine(g, a, l2, b, l2, { color: ink, seed: 32, width: 5 }); star(g, b + 6, l2, 19, ink); place(host, 'hat', a, l2 + 7, b - a - 40, down);
  const j = l2 + 122; star(g, x + 30, j + 28, 31, gold); place(host, 'durak', x + 80, j + 3, 790, `<b>${judge}</b><span>${judgeText}</span>`);
  const s = j + 184; brushLine(g, x + 80, s, x + 850, s, { color: ink, width: 4, dots: true }); place(host, 'yedek', x + 80, s + 20, 790, spare);
}
/** `narrow` telefonda iki parçayı alt alta koyar. */
export async function flow(host, words, { w, h, narrow, ink, gold, shots }) {
  const g = canvas(host, w, h), left = 28;
  place(host, 'baslik', left, 0, 860, words.frame); frameLoop(host, g, words, { x: 0, y: 72, ink, gold });
  const at = narrow ? { x: left, y: 1130 } : { x: 1080, y: 72 };
  place(host, 'baslik', at.x, at.y - 72, 860, words.duel); await duelLink(host, g, words, { ...at, ink, gold, shots });
}
