// ---------- Обновление ----------
// ---------- Восточная поляна: открывается при выходе вправо с поверхности ----------
// тот же размер, что и поверхность; пустая поляна с деревьями и камнями; врагов и жителей нет
const EAST = { canvas: null, store: null };
const ZONE_KEYS = ['trees', 'obstacles', 'stones', 'bushes', 'cottons', 'decor', 'hides', 'groundLoot', 'logs', 'cacti'];
const zoneArr = () => ({ trees, obstacles, stones, bushes, cottons, decor, hides, groundLoot, logs, cacti });   // берём массивы уже после их объявления
const surfStash = {};
function stashZone(store) { const A = zoneArr(); for (const k of ZONE_KEYS) store[k] = A[k].splice(0); }
function fillZone(store) { const A = zoneArr(); for (const k of ZONE_KEYS) A[k].push(...store[k]); }
function mulberry(seed) {          // свой генератор: поляна одинаковая при каждом входе
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// ---------- Песчаная деревня в пустыне: 5 разных домов из песчаных кирпичей ----------
// Дома рисуются в той же проекции 2:1, что и дома первой деревни: видны две стены и крыша.
// (bx, by) — нижний передний угол дома на поляне. Рисуется один раз в холст поляны.
const SAND_BRICK = ['#d8b582', '#cca36f', '#d9b98a', '#c9a06c', '#d3ad7a'];
// точка дома: s — вдоль левой стены, t — вдоль правой, z — высота над землёй
function isoPt(bx, by, s, t, z) { return [bx - s + t, by - 0.5 * s - 0.5 * t - (z || 0)]; }
function isoPath(bx, by, pts) {
  tctx.beginPath();
  pts.forEach(([s, t, z], i) => {
    const [x, y] = isoPt(bx, by, s, t, z);
    if (i) tctx.lineTo(x, y); else tctx.moveTo(x, y);
  });
  tctx.closePath();
}
function isoFill(bx, by, pts, color) { isoPath(bx, by, pts); tctx.fillStyle = color; tctx.fill(); }
function isoLine(bx, by, p, q, color, lw) {
  const [x1, y1] = isoPt(bx, by, p[0], p[1], p[2]);
  const [x2, y2] = isoPt(bx, by, q[0], q[1], q[2]);
  tctx.strokeStyle = color; tctx.lineWidth = lw;
  tctx.beginPath(); tctx.moveTo(x1, y1); tctx.lineTo(x2, y2); tctx.stroke();
}
// кладка в локальных координатах стены: y от -h (верх) до 0 (земля); обрезку задаёт вызывающий
function isoBricks(len, h, rnd) {
  tctx.fillStyle = '#b28a58';
  tctx.fillRect(0, -h, len, h);
  const bh = 11, bw = 24;
  for (let r = 0, yy = -h; yy < 0; r++, yy += bh) {
    const off = r % 2 ? -bw / 2 : 0;
    for (let xx = off; xx < len; xx += bw) {
      tctx.fillStyle = SAND_BRICK[Math.floor(rnd() * SAND_BRICK.length)];
      tctx.fillRect(xx + 0.6, yy + 0.6, bw - 1.2, bh - 1.2);
    }
  }
  const sh = tctx.createLinearGradient(0, -18, 0, 0);
  sh.addColorStop(0, 'rgba(60, 35, 10, 0)');
  sh.addColorStop(1, 'rgba(60, 35, 10, 0.35)');
  tctx.fillStyle = sh;
  tctx.fillRect(0, -18, len, 18);
}
// мягкая тень под домом: размытие без смещения за край холста
function isoShadow(bx, by, a, b) {
  tctx.save();
  tctx.filter = 'blur(6px)';
  tctx.fillStyle = 'rgba(60, 36, 12, 0.38)';
  isoPath(bx + 14, by + 8, [[0, 0], [a, 0], [a, b], [0, b]]);
  tctx.fill();
  tctx.restore();
}
function sandWindow(ox, oy, x, y, w, h) {
  tctx.fillStyle = '#4a3320';
  tctx.fillRect(ox + x - 2, oy + y - 2, w + 4, h + 4);
  const gl = tctx.createLinearGradient(0, oy + y, 0, oy + y + h);
  gl.addColorStop(0, '#ffd27a');
  gl.addColorStop(1, '#e09a4a');
  tctx.fillStyle = gl;
  tctx.fillRect(ox + x, oy + y, w, h);
  tctx.fillStyle = '#4a3320';
  tctx.fillRect(ox + x + w / 2 - 0.5, oy + y, 1, h);
  const rg = tctx.createRadialGradient(ox + x + w / 2, oy + y + h / 2, 2, ox + x + w / 2, oy + y + h / 2, 34);
  rg.addColorStop(0, 'rgba(255, 200, 110, 0.28)');
  rg.addColorStop(1, 'rgba(255, 200, 110, 0)');
  tctx.fillStyle = rg;
  tctx.fillRect(ox + x - 34, oy + y - 34, w + 68, h + 68);
}
function sandDoor(ox, oy, x, y, w, h, color) {
  const arch = (dx, dy, ww, hh, fill) => {
    tctx.fillStyle = fill;
    tctx.beginPath();
    tctx.moveTo(ox + dx, oy + dy + hh);
    tctx.lineTo(ox + dx, oy + dy + ww / 2);
    tctx.arc(ox + dx + ww / 2, oy + dy + ww / 2, ww / 2, Math.PI, 0);
    tctx.lineTo(ox + dx + ww, oy + dy + hh);
    tctx.closePath();
    tctx.fill();
  };
  arch(x - 2, y - 2, w + 4, h + 2, '#2e1a0c');
  arch(x, y, w, h, color);
  tctx.strokeStyle = 'rgba(30, 16, 6, 0.5)';
  tctx.lineWidth = 1;
  for (let k = 1; k < 3; k++) {
    tctx.beginPath();
    tctx.moveTo(ox + x + (w / 3) * k, oy + y + w / 2);
    tctx.lineTo(ox + x + (w / 3) * k, oy + y + h);
    tctx.stroke();
  }
}
// прямоугольная дверь в локальных координатах стены
function isoDoorRect(u, w, hh, color) {
  tctx.fillStyle = '#2e1a0c'; tctx.fillRect(u - 2, -hh - 2, w + 4, hh + 2);
  tctx.fillStyle = color; tctx.fillRect(u, -hh, w, hh);
  tctx.fillStyle = 'rgba(40, 20, 8, 0.45)'; tctx.fillRect(u + w / 2 - 0.5, -hh, 1, hh);
  tctx.fillStyle = '#c9a06a'; tctx.fillRect(u - 4, -hh - 6, w + 8, 4);
}
function isoRoofFlat(bx, by, a, b, h, col, rim) {
  isoFill(bx, by, [[0, 0, h], [a, 0, h], [a, b, h], [0, b, h]], rim);
  isoFill(bx, by, [[4, 4, h], [a - 4, 4, h], [a - 4, b - 4, h], [4, b - 4, h]], col);
}
function isoRoofGable(bx, by, a, b, h, rh, colA, colB) {
  const m = b / 2, H = h + rh;
  isoFill(bx, by, [[0, 0, h], [a, 0, h], [a, m, H], [0, m, H]], colA);
  isoFill(bx, by, [[0, m, H], [a, m, H], [a, b, h], [0, b, h]], colB);
  for (let k = 1; k < 7; k++) {
    const t1 = (m * k) / 7, z1 = h + (rh * t1) / m;
    isoLine(bx, by, [0, t1, z1], [a, t1, z1], 'rgba(40, 15, 5, 0.35)', 1);
    const t2 = m + (m * k) / 7, z2 = H - (rh * (t2 - m)) / m;
    isoLine(bx, by, [0, t2, z2], [a, t2, z2], 'rgba(40, 15, 5, 0.35)', 1);
  }
  isoLine(bx, by, [0, m, H], [a, m, H], '#4d2011', 2);
}
function isoRoofShed(bx, by, a, b, h, rh, col) {
  isoFill(bx, by, [[0, 0, h], [a, 0, h], [a, b, h + rh], [0, b, h + rh]], col);
  for (let t = 9; t < b; t += 9) {
    const z = h + (rh * t) / b;
    isoLine(bx, by, [0, t, z], [a, t, z], 'rgba(40, 20, 8, 0.3)', 1);
  }
}
function isoRoofDome(bx, by, a, b, h, dh, col) {
  const [cx, cy] = isoPt(bx, by, a / 2, b / 2, h);
  const rx = (a + b) * 0.44, ry = (a + b) * 0.22;
  tctx.beginPath();
  tctx.moveTo(cx - rx, cy);
  tctx.bezierCurveTo(cx - rx, cy - dh * 1.4, cx + rx, cy - dh * 1.4, cx + rx, cy);
  tctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
  tctx.closePath();
  const g = tctx.createRadialGradient(cx - rx * 0.3, cy - dh * 0.6, 4, cx, cy - dh * 0.3, rx * 1.2);
  g.addColorStop(0, '#f0d6a8');
  g.addColorStop(0.7, col);
  g.addColorStop(1, '#b98f5c');
  tctx.fillStyle = g;
  tctx.fill();
  tctx.fillStyle = '#4a3320';
  tctx.beginPath(); tctx.ellipse(cx, cy - dh * 1.0, 6, 4, 0, 0, Math.PI * 2); tctx.fill();
}
function isoMerlons(bx, by, a, b, h, col) {
  tctx.save();
  tctx.transform(-1, -0.5, 0, 1, bx, by);
  for (let u = 0; u + 9 <= a; u += 16) { tctx.fillStyle = col; tctx.fillRect(u, -h - 12, 9, 12); }
  tctx.restore();
  tctx.save();
  tctx.transform(1, -0.5, 0, 1, bx, by);
  for (let u = 0; u + 9 <= b; u += 16) { tctx.fillStyle = col; tctx.fillRect(u, -h - 12, 9, 12); }
  tctx.restore();
}
// один дом-коробка под углом: левая стена (t = 0), правая стена (s = 0), крыша, пристройки
// o: roof 'flat' | 'dome' | gable | shed, rh — высота крыши, col/col2/rim — цвета, battle — зубцы,
//    left()/right() — окна и двери в локальных координатах стены, extra — пристройки на крыше
function isoBox(bx, by, a, b, h, o, rnd) {
  const rh = o.rh || 0;
  const H = (o.gable || o.shed) ? h + rh : h;
  // левая стена: вдоль s (t = 0)
  tctx.save();
  tctx.transform(-1, -0.5, 0, 1, bx, by);
  tctx.save();
  tctx.beginPath(); tctx.rect(0, -h, a, h); tctx.clip();
  isoBricks(a, h, rnd);
  tctx.restore();
  if (o.left) o.left();
  tctx.restore();
  // правая стена: вдоль t (s = 0), с фронтоном или скошенным верхом
  tctx.save();
  tctx.transform(1, -0.5, 0, 1, bx, by);
  tctx.save();
  tctx.beginPath();
  if (o.shed) {
    tctx.moveTo(0, 0); tctx.lineTo(0, -h); tctx.lineTo(b, -h - rh); tctx.lineTo(b, 0);
  } else {
    tctx.rect(0, -h, b, h);
    if (o.gable) { tctx.moveTo(0, -h); tctx.lineTo(b, -h); tctx.lineTo(b / 2, -h - rh); tctx.closePath(); }
  }
  tctx.clip();
  isoBricks(b, H, rnd);
  tctx.fillStyle = 'rgba(50, 25, 8, 0.2)';
  tctx.fillRect(0, -H, b, H);
  tctx.restore();
  if (o.right) o.right();
  tctx.restore();
  // крыша
  if (o.roof === 'flat') isoRoofFlat(bx, by, a, b, h, o.col, o.rim);
  if (o.roof === 'dome') { isoRoofFlat(bx, by, a, b, h, o.col, o.rim || '#b08752'); isoRoofDome(bx, by, a, b, h, o.dh, o.col); }
  if (o.gable) isoRoofGable(bx, by, a, b, h, rh, o.col, o.col2 || o.col);
  if (o.shed) isoRoofShed(bx, by, a, b, h, rh, o.col);
  // зубцы поверх крыши: иначе крыша закрывает их
  if (o.battle) isoMerlons(bx, by, a, b, h, o.col);
  // пристройки на крыше (лестничная будка, труба)
  for (const e of o.extra || []) {
    const [ex, ey] = isoPt(bx, by, e.s, e.t, e.z);
    isoBox(ex, ey, e.a, e.b, e.h, e, rnd);
  }
}
// основания домов (ромбы на земле) для проверки кактусов
const SAND_FOOT = [];
const SAND_HULLS = [];   // силуэты домов на экране (выпуклые оболочки), включая крышу
// выпуклая оболочка точек (цепочка Эндрю): силуэт дома на экране
function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// столкновения: весь силуэт дома на экране (основание + крыша). Игрок рисуется поверх домов,
// поэтому стоять можно только там, где дома нет на экране — иначе он визуально оказывается на крыше.
function rectFor(bx, by, a, b, tops) {
  SAND_FOOT.push([bx, by, a, b]);
  // точки силуэта: углы основания и реальные точки крыши (а не все углы на максимальной высоте)
  const pts = [[0, 0, 0], [a, 0, 0], [0, b, 0], [a, b, 0], ...tops].map(([s0, t0, z]) => isoPt(bx, by, s0, t0, z));
  const hull = convexHull(pts);
  SAND_HULLS.push(hull);
  // круги ставим чуть внутрь контура: их внешний край совпадает с корпусом дома
  const cx = hull.reduce((q, p) => q + p[0], 0) / hull.length, cy = hull.reduce((q, p) => q + p[1], 0) / hull.length;
  const inset = hull.map(([x, y]) => {
    const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1;
    return [x + (dx / d) * 6, y + (dy / d) * 6];
  });
  const out = [];
  const R = 8, STEP = 8;
  for (let i = 0; i < inset.length; i++) {
    const [x0, y0] = inset[i], [x1, y1] = inset[(i + 1) % inset.length];
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / STEP));
    for (let k = 0; k <= n; k++) out.push({ t: 'c', x: x0 + ((x1 - x0) * k) / n, y: y0 + ((y1 - y0) * k) / n, r: R });
  }
  return out;
}

// 1. плоская крыша с парапетом, лестничной будкой и тканевым навесом
function sandHouseFlat(rnd) {
  const bx = 4420, by = 1720, a = 100, b = 100, h = 86;
  isoShadow(bx, by, a, b);
  isoBox(bx, by, a, b, h, {
    roof: 'flat', col: '#d0ab78', rim: '#9a7446',
    extra: [{ s: 58, t: 56, z: h, a: 30, b: 26, h: 18, roof: 'flat', col: '#c9a06a', rim: '#9a7446' }],
    left() {
      sandWindow(0, 0, 16, -76, 22, 30);
      sandWindow(0, 0, 62, -76, 22, 30);
      isoDoorRect(38, 28, 50, '#9a6230');
      tctx.fillStyle = '#a8452e'; tctx.fillRect(32, -58, 40, 6);
      for (let u = 34; u < 70; u += 9) { tctx.fillStyle = 'rgba(255, 220, 180, 0.4)'; tctx.fillRect(u, -52, 4, 6); }
    },
    right() {
      sandWindow(0, 0, 26, -76, 22, 30);
      sandWindow(0, 0, 70, -76, 22, 30);
    },
  }, rnd);
  return rectFor(bx, by, a, b, [[0, 0, h], [a, 0, h], [0, b, h], [a, b, h], [58, 56, h + 18], [88, 56, h + 18], [58, 82, h + 18], [88, 82, h + 18]]);
}
// 2. двускатная терракотовая крыша с коньком вдоль фасада и трубой
function sandHouseGable(rnd) {
  const bx = 5120, by = 1700, a = 96, b = 110, h = 74, rh = 44;
  isoShadow(bx, by, a, b);
  isoBox(bx, by, a, b, h, {
    gable: true, rh, col: '#9a4a2c', col2: '#6e2f1a',
    extra: [{ s: 70, t: 14, z: h + (rh * 14) / (b / 2), a: 12, b: 12, h: 26, roof: 'flat', col: '#8c6a44', rim: '#7a5a38' }],
    left() {
      sandWindow(0, 0, 14, -68, 26, 32);
      sandWindow(0, 0, 58, -68, 26, 32);
    },
    right() {
      sandWindow(0, 0, 14, -64, 24, 30);
      sandWindow(0, 0, 82, -64, 24, 30);
      isoDoorRect(48, 28, 54, '#7a4c26');
    },
  }, rnd);
  return rectFor(bx, by, a, b, [[0, 0, h], [a, 0, h], [0, b, h], [a, b, h], [0, b / 2, h + rh], [a, b / 2, h + rh]]);
}
// 3. высокая башня с зубцами и узкими окнами
function sandHouseTower(rnd) {
  const bx = 5760, by = 1760, a = 72, b = 72, h = 190;
  isoShadow(bx, by, a, b);
  isoBox(bx, by, a, b, h, {
    roof: 'flat', col: '#d6b585', rim: '#b08752', battle: true,
    left() {
      sandWindow(0, 0, 34, -156, 8, 26);
      sandWindow(0, 0, 34, -98, 14, 28);
      sandDoor(0, 0, 24, -40, 24, 40, '#7a4c26');
    },
    right() {
      sandWindow(0, 0, 30, -156, 8, 26);
      sandWindow(0, 0, 30, -98, 14, 28);
      sandWindow(0, 0, 52, -98, 14, 28);
    },
  }, rnd);
  return rectFor(bx, by, a, b, [[0, 0, h + 12], [a, 0, h + 12], [0, b, h + 12], [a, b, h + 12]]);
}
// 4. Г-образный дом: основной корпус с навесом-козырьком и низкое плоское крыло в глубине
function sandHouseWing(rnd) {
  const bx = 4470, by = 1990, a = 104, b = 96, h = 84;
  const [wbx, wby] = isoPt(bx, by, 104, 0, 0);
  isoShadow(bx, by, a, b);
  isoShadow(wbx, wby, 70, 70);
  isoBox(wbx, wby, 70, 70, 56, {
    roof: 'flat', col: '#d0ab78', rim: '#9a7446',
    left() {
      sandWindow(0, 0, 16, -44, 18, 24);
      sandWindow(0, 0, 44, -44, 18, 24);
    },
  }, rnd);
  isoBox(bx, by, a, b, h, {
    shed: true, rh: 22, col: '#8f5f35',
    left() {
      sandWindow(0, 0, 20, -70, 26, 30);
      sandWindow(0, 0, 64, -70, 26, 30);
    },
    right() {
      sandWindow(0, 0, 26, -70, 22, 30);
      sandWindow(0, 0, 70, -70, 22, 30);
      isoDoorRect(48, 26, 48, '#6d4424');
    },
  }, rnd);
  return [...rectFor(bx, by, a, b, [[0, 0, h], [a, 0, h], [0, b, h + 22], [a, b, h + 22]]), ...rectFor(wbx, wby, 70, 70, [[0, 0, 56], [70, 0, 56], [0, 70, 56], [70, 70, 56]])];
}
// 5. дом с глинобитным куполом и арочной дверью
function sandHouseDome(rnd) {
  const bx = 5620, by = 1960, a = 86, b = 86, h = 92;
  isoShadow(bx, by, a, b);
  isoBox(bx, by, a, b, h, {
    roof: 'dome', dh: 56, col: '#e6c593',
    left() {
      sandDoor(0, 0, 36, -44, 26, 44, '#7f5128');
      sandWindow(0, 0, 10, -68, 18, 26);
      sandWindow(0, 0, 66, -68, 18, 26);
    },
    right() {
      sandWindow(0, 0, 14, -68, 18, 26);
      sandWindow(0, 0, 58, -68, 18, 26);
    },
  }, rnd);
  return rectFor(bx, by, a, b, [[0, 0, h], [a, 0, h], [0, b, h], [a, b, h], [a / 2, b / 2, h + 56]]);
}
// тропинки: протоптанная дорожка от двери каждого дома к общей площадке в центре деревни
function sandTrail(p0, p1, bend, rnd) {
  const mx = (p0[0] + p1[0]) / 2 + bend[0], my = (p0[1] + p1[1]) / 2 + bend[1];
  const curve = () => { tctx.beginPath(); tctx.moveTo(p0[0], p0[1]); tctx.quadraticCurveTo(mx, my, p1[0], p1[1]); };
  tctx.save();
  tctx.lineCap = 'round';
  // мягкая тёмная кромка
  tctx.filter = 'blur(1px)';
  curve(); tctx.strokeStyle = 'rgba(120, 84, 44, 0.35)'; tctx.lineWidth = 15; tctx.stroke();
  tctx.filter = 'none';
  // тело тропы и светлая протоптанная середина
  curve(); tctx.strokeStyle = 'rgba(196, 158, 104, 0.8)'; tctx.lineWidth = 11; tctx.stroke();
  curve(); tctx.strokeStyle = 'rgba(226, 196, 146, 0.55)'; tctx.lineWidth = 4; tctx.stroke();
  // камешки вдоль тропы
  for (let i = 0; i < 26; i++) {
    const t = rnd();
    const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * mx + t * t * p1[0];
    const y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * my + t * t * p1[1];
    const off = (rnd() - 0.5) * 9;
    tctx.fillStyle = rnd() < 0.5 ? 'rgba(120, 84, 44, 0.45)' : 'rgba(240, 214, 170, 0.6)';
    tctx.beginPath(); tctx.arc(x + off, y + off * 0.6, 0.8 + rnd() * 0.9, 0, Math.PI * 2); tctx.fill();
  }
  tctx.restore();
}
function drawSandTrails() {
  const rnd = mulberry(777);   // отдельный генератор: цвета домов не меняются
  const HUB = [5040, 1800];
  // большое протоптанное пятно: несколько мягких слоёв, поверх них утоптанная крупа
  tctx.save();
  tctx.filter = 'blur(5px)';
  for (let k = 0; k < 4; k++) {
    const rx = 150 - k * 26 + rnd() * 8, ry = rx * 0.5;
    tctx.fillStyle = `rgba(176, 134, 84, ${0.3 + k * 0.08})`;
    tctx.beginPath();
    tctx.ellipse(HUB[0] + (rnd() - 0.5) * 12, HUB[1] + (rnd() - 0.5) * 6, rx, ry, 0, 0, Math.PI * 2);
    tctx.fill();
  }
  tctx.filter = 'none';
  for (let i = 0; i < 320; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 125;
    const x = HUB[0] + Math.cos(a) * r, y = HUB[1] + Math.sin(a) * r * 0.5;
    tctx.fillStyle = rnd() < 0.5 ? 'rgba(120, 84, 44, 0.4)' : 'rgba(236, 208, 160, 0.6)';
    tctx.beginPath(); tctx.arc(x, y, 0.6 + rnd() * 1.1, 0, Math.PI * 2); tctx.fill();
  }
  tctx.restore();
  // точки дверей на земле (по центру каждой двери)
  const doors = [[4368, 1694], [5182, 1669], [5724, 1742], [4531, 1960], [5571, 1936]];
  for (const d of doors) {
    // конец тропинки — на кольце радиуса 70 вокруг центра, в сторону своей двери
    const dx = d[0] - HUB[0], dy = d[1] - HUB[1], len = Math.hypot(dx, dy);
    const jit = (rnd() - 0.5) * 0.25;
    const ca = Math.cos(jit), sa = Math.sin(jit);
    const ux = (dx * ca - dy * sa) / len, uy = (dx * sa + dy * ca) / len;
    const end = [HUB[0] + ux * 70, HUB[1] + uy * 35];
    const bend = [(rnd() - 0.5) * 36, (rnd() - 0.5) * 36];
    sandTrail(d, end, bend, rnd);
  }
  // мягкий переход: тонкий слой поверх концов тропинок, чтобы они растворялись в пятне
  tctx.save();
  tctx.filter = 'blur(6px)';
  tctx.fillStyle = 'rgba(196, 158, 104, 0.55)';
  tctx.beginPath(); tctx.ellipse(HUB[0], HUB[1], 80, 40, 0, 0, Math.PI * 2); tctx.fill();
  tctx.restore();
}
function drawSandVillage() {
  drawSandTrails();
  const rnd = mulberry(31337);
  SAND_FOOT.length = 0;
  SAND_HULLS.length = 0;
  const colls = [
    ...sandHouseFlat(rnd), ...sandHouseGable(rnd), ...sandHouseTower(rnd),
    ...sandHouseWing(rnd), ...sandHouseDome(rnd),
  ].flat();
  for (const r of colls) obstacles.push(r);
  // кактусы и пальмы не должны стоять внутри домов
  for (let i = cacti.length - 1; i >= 0; i--) {
    const c = cacti[i];
    // точка на земле внутри основания дома (с запасом 20 px) — переводим в координаты дома s, t
    const inside = SAND_FOOT.some(([bx, by, a, b]) => {
      const dx = bx - c.x, dy = by - c.y;
      const sv = dy + dx / 2, tv = dy - dx / 2;
      return sv >= -20 && sv <= a + 20 && tv >= -20 && tv <= b + 20;
    });
    if (inside) {
      cacti.splice(i, 1);
      const oi = obstacles.findIndex(o => o.t === 'c' && o.x === c.x && o.y === c.y);
      if (oi >= 0) obstacles.splice(oi, 1);
    }
  }
}
function buildEast() {
  EAST.canvas = document.createElement('canvas');
  const eastScale = 0.5;
  EAST.canvas.width = Math.ceil(GW * eastScale); EAST.canvas.height = Math.ceil(GH * eastScale);
  const eastCtx = EAST.canvas.getContext('2d');
  eastCtx.setTransform(eastScale, 0, 0, eastScale, 0, 0);
  // земля поляны: тот же мировой рисунок, что и на поверхности
  gPaintGround(eastCtx, GW, GW, GH, () => drawPath(mulberry(4243), eastPathY, false));   // боковой ветки здесь нет
  const rng = mulberry(4242);
  const eastY = eastPathY;
  // деревья и камни: у краёв (где вход и выход) не ставим
  const inEdge = (x) => x < 160 || x > GW - 160;
  const kinds = Object.keys(TREE_KINDS);
  // лес продолжается: деревья в южной части слева, к центру поляны их становится меньше
  const EAST_FOREST_X1 = GW * 0.4;   // лес заканчивается у пустыни
  let forestPlaced = 0;
  for (let tries = 0; forestPlaced < 110 && tries < 40000; tries++) {
    const x = 160 + rng() * (EAST_FOREST_X1 - 160);
    const y = FOREST.y0 + 40 + rng() * (GH - FOREST.y0 - 120);
    if (rng() > 1 - x / EAST_FOREST_X1) continue;
    if (Math.abs(y - eastY(x / GW)) < 70) continue;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const tree = makeTree(x, y, kind, 30 + rng() * 22, 16000 + forestPlaced * 31);
    if (!treeSpotFree(x, y, tree.r)) continue;
    trees.push(tree); obstacles.push(tree.obs); forestPlaced++;
  }
  let placed = 0;
  for (let tries = 0; placed < 140 && tries < 40000; tries++) {
    const x = 80 + rng() * (GW - 160), y = 80 + rng() * (GH - 160);
    if (inEdge(x) || x > GW * 0.4 || Math.abs(y - eastY(x / GW)) < 70) continue;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const tree = makeTree(x, y, kind, 30 + rng() * 22, 15000 + placed * 31);
    if (!treeSpotFree(x, y, tree.r)) continue;
    trees.push(tree); obstacles.push(tree.obs); placed++;
  }
  let cactiN = 0;
  for (let tries = 0; cactiN < 45 && tries < 20000; tries++) {
    const x = GW * 0.45 + rng() * (GW * 0.5 - 80), y = 80 + rng() * (GH - 160);
    if (Math.abs(y - eastY(x / GW)) < 60) continue;
    if (trees.some(t => Math.hypot(t.x - x, t.y - y) < 40) || cacti.some(c => Math.hypot(c.x - x, c.y - y) < 60)) continue;
    const cc = { x, y, r: 12 };
    cacti.push(cc); obstacles.push({ t: 'c', x, y, r: 12 }); cactiN++;
  }
  let stonesN = 0;
  for (let tries = 0; stonesN < 120 && tries < 40000; tries++) {
    const x = 80 + rng() * (GW - 160), y = 80 + rng() * (GH - 160);
    if (inEdge(x) || x > GW * 0.4 || Math.abs(y - eastY(x / GW)) < 50 || trees.some(t => Math.hypot(t.x - x, t.y - y) < 40)) continue;
    stones.push({ x, y, t: 0, bob: rng() * 6, rot: rng() * 3, taken: false, idx: stones.length });
    stonesN++;
  }
  // редкие пальмы в пустыне (после всего остального, чтобы не сдвигать объекты)
  let palmN = 0;
  for (let tries = 0; palmN < 6 && tries < 20000; tries++) {
    const x = GW * 0.5 + rng() * (GW * 0.45 - 80), y = 100 + rng() * (GH - 200);
    if (Math.abs(y - eastY(x / GW)) < 80) continue;
    if (trees.some(t => Math.hypot(t.x - x, t.y - y) < 60) || cacti.some(c => Math.hypot(c.x - x, c.y - y) < 120)) continue;
    cacti.push({ x, y, r: 14, palm: true, seed: 9100 + palmN * 17 }); obstacles.push({ t: 'c', x, y, r: 14 }); palmN++;
  }
  // песчаная деревня рисуется поверх земли поляны
  const prevT = tctx;
  tctx = eastCtx;
  drawSandVillage();
  tctx = prevT;
  placeTeleStatue('east');
  placeMageTowerEast();
  placeAbandonedMine();
  placeSnakes();
  placeSandVillagers();
}
// поляну строим один раз; делается только с поверхности, поэтому текущие массивы — поверхностные
function ensureEast() {
  if (EAST.canvas) return;
  stashZone(surfStash);   // поверхность убираем, пока строим поляну
  buildEast();
  EAST.store = {}; stashZone(EAST.store);
  fillZone(surfStash);
}
// общая карта обеих локаций: поверхность слева, поляна справа; сжата в 4 раза для мини-карты и большой карты
let COMB = null;
const COMB_SCALE = 4;
function combinedBase() {
  if (COMB) return COMB;
  ensureEast();
  const w = Math.round(WORLD_W / COMB_SCALE), h = Math.round(WORLD_H / COMB_SCALE);
  COMB = document.createElement('canvas');
  COMB.width = w * 2; COMB.height = h;
  COMB._w = WORLD_W * 2;   // мировая ширина всей общей карты
  const g = COMB.getContext('2d');
  g.drawImage(terrainCanvas, 0, 0, terrainCanvas.width, terrainCanvas.height, 0, 0, w, h);
  g.drawImage(EAST.canvas, 0, 0, EAST.canvas.width, EAST.canvas.height, w, 0, w, h);
  return COMB;
}
function enterEast() {
  ensureEast();
  stashZone(surfStash);
  fillZone(EAST.store);
  loc = 'east';
  player.x = 60 + player.radius;
  fadeA = 1;
}
function leaveEast() {
  stashZone(EAST.store);
  fillZone(surfStash);
  loc = 'surface';
  player.x = WORLD_W - 60 - player.radius;
  fadeA = 1;
}
let uiRefreshTimer = 0;
function update(dt) {
  uiRefreshTimer += dt;
  if (uiRefreshTimer >= 0.1) {
    uiRefreshTimer = 0;
    renderStatusBar();
    if (cookOpen) updateCookUI();
    if (furnaceOpen) updateFurnaceUI();
    if (inventoryOpen && invTab === 'info') renderInfo();
    updateSkillBar();
  }
  // переход на восточную поляну и обратно по краям карты
  if (loc === 'surface' && player.x >= WORLD_W - player.radius - 2) { enterEast(); return; }
  if (loc === 'east' && player.x <= player.radius + 2) { leaveEast(); return; }
  // шаг в дверной проём дома — выход наружу автоматически
  if (loc === 'home' && player.y > HOME.RY + HOME.RH - 25 && Math.abs(player.x - HOME.exit.x) < 34) { leaveHome(); return; }
  if (updateTowerRoom()) return;
  fadeA = Math.max(0, fadeA - dt * 1.4);
  syncQuest();
  updateFurnace(dt);
  updateFishing(dt);
  updateCampfire(dt);
  updateStatuses(dt);
  const sprintHeld = keys.has(binds.sprint) || mobileInput.sprint;
  if (player.stamina <= 0) player.exhausted = true;
  else if (player.stamina >= 15) player.exhausted = false;
  player.sprinting = sprintHeld && !!getInputDir() && !player.exhausted && player.dashTime <= 0;
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - SPRINT_COST * dt);
  updateChopping(dt);
  updateTrees(dt);
  updatePickups(dt);
  updateParticles(dt);
  updateFloaters(dt);
  if (loc === 'east') { player.hurtT = Math.max(0, (player.hurtT || 0) - dt); decayShake(dt); }
  else updateWolves(dt);
  updateRegen(dt);
  updateBears(dt);
  updateSkeletons(dt);
  updateTowerMages(dt);
  updateQueen(dt);
  updateRain(dt);
  updateSummons(dt);
  updateTowerBolts(dt);
  if (loc === 'east' || loc === 'sandmine') updateSnakes(dt);
  updateSandVillagers(dt);
  updateVillagers(dt);
  updateBoss(dt);
  updateScorp(dt);
  tickEnemyPoison(dt);
  updateHides(dt);
  updateGroundLoot(dt);
  updateStones(dt);
  updateBushes(dt);
  updateFishUI();

  player.dashCooldown = Math.max(0, player.dashCooldown - dt);

  if (player.dashTime > 0) {
    player.dashTime -= dt;
    if (player.dashTime <= 0) {
      const s = Math.hypot(player.vx, player.vy);
      const cap = player.maxSpeed * player.sprintMul;
      if (s > cap) { const k = cap / s; player.vx *= k; player.vy *= k; }
    } else {
      player.vx = player.dashDx * player.dashSpeed;
      player.vy = player.dashDy * player.dashSpeed;
    }
  } else {
    const input = getInputDir();
    const sprint = player.sprinting;
    const top = player.maxSpeed * (sprint ? player.sprintMul : 1);
    if (player.exhausted && !sprint) {
      // без выносливости скорость с разгона сразу сбрасывается к обычной
      const sp = Math.hypot(player.vx, player.vy);
      if (sp > player.maxSpeed) { const k = player.maxSpeed / sp; player.vx *= k; player.vy *= k; }
    }
    if (input) {
      player.vx = approach(player.vx, input.x * top, player.accel * dt);
      player.vy = approach(player.vy, input.y * top, player.accel * dt);
    } else {
      const s = Math.hypot(player.vx, player.vy);
      if (s > 0.001) {
        const ns = Math.max(0, s - player.decel * dt);
        const k = ns / s;
        player.vx *= k; player.vy *= k;
      }
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const r = player.radius;
  if (player.x < r)            { player.x = r;            player.vx = 0; }
  if (player.x > WORLD_W - r)  { player.x = WORLD_W - r;  player.vx = 0; }
  if (player.y < r)            { player.y = r;            player.vy = 0; }
  if (player.y > WORLD_H - r)  { player.y = WORLD_H - r;  player.vy = 0; }

  resolveCollisions();

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 5) { player.dirX = player.vx / speed; player.dirY = player.vy / speed; }

  if (speed > player.maxSpeed * 1.05) {
    trail.push({ x: player.x, y: player.y, life: 0.2, maxLife: 0.2, r: player.radius });
  }
  for (let i = trail.length - 1; i >= 0; i--) {
    trail[i].life -= dt;
    if (trail[i].life <= 0) trail.splice(i, 1);
  }

  updateSmoke(dt);

  const k = 1 - Math.exp(-12 * dt);
  camera.x += (player.x - VW / 2 - camera.x) * k;
  camera.y += (player.y - VH / 2 - camera.y) * k;
  clampCamera();
}

// ---------- Миникарта (справа сверху) ----------
const MM_W = 220, MM_H = 150;
// сколько мира видно на мини-карте вокруг игрока (в пикселях игры, не зависит от окна)
const MINIMAP_VIEW_W = 1400, MINIMAP_VIEW_H = 950;
// масштаб мини-карты: меньше множитель — крупнее вид (приближено)
const MM_ZOOMS = [0.5, 0.7, 1, 1.4, 2];
let mmZoomIdx = 2;
const mmCanvas = document.getElementById('minimap');
const mm = mmCanvas.getContext('2d');
const MAP_LAYERS_KEY = 'topdown_map_layers_v1';
const mapLayers = { villagers: true, enemies: true, labels: true };
const ALL_LAYERS = { villagers: true, enemies: true, labels: true };
try { Object.assign(mapLayers, JSON.parse(localStorage.getItem(MAP_LAYERS_KEY) || '{}')); } catch (e) { /* нет доступа к хранилищу */ }
function paintMap(c, W, H, base, k, big = false, view = null) {
  const L = big ? mapLayers : ALL_LAYERS;
  const TW = base._w || WORLD_W;                       // ширина всего, что нарисовано в base
  const off = (base._w && loc === 'east') ? WORLD_W : 0; // игрок на поляне: её координаты начинаются с WORLD_W
  const v = view || { x: 0, y: 0, w: TW, h: WORLD_H };
  const sx = W / v.w, sy = H / v.h;
  const bx = base.width / TW, by = base.height / WORLD_H;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.drawImage(base, v.x * bx, v.y * by, v.w * bx, v.h * by, 0, 0, W, H);
  // дальше все координаты мира умножаются на масштаб; сдвигаем начало на левый верхний угол области
  c.save();
  c.translate(-v.x * sx, -v.y * sy);
  // прямоугольник текущего вида камеры
  c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  c.lineWidth = k;
  if (big) c.strokeRect((camera.x + off) * sx, camera.y * sy, VW * sx, VH * sy);
  const dot = (x, y, color, r) => {
    c.fillStyle = color;
    c.beginPath(); c.arc(x * sx, y * sy, r * k, 0, Math.PI * 2); c.fill();
  };
  for (const r of RUINS) {
    c.fillStyle = '#9a968c';
    c.fillRect(r.hx * sx, r.hy * sy, r.w * sx, r.h * sy);
  }
  if (ARENA) {
    c.beginPath();
    c.arc(ARENA.cx * sx, ARENA.cy * sy, ARENA.r * sx, 0, Math.PI * 2);
    c.fillStyle = 'rgba(181, 82, 58, 0.32)';
    c.fill();
    c.strokeStyle = '#d9825f';
    c.lineWidth = 2 * k;
    c.stroke();
    c.beginPath();
    c.arc(ARENA.cx * sx, ARENA.cy * sy, ARENA.r * sx * 0.55, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(217, 130, 95, 0.55)';
    c.lineWidth = 1 * k;
    c.setLineDash([4 * k, 3 * k]);
    c.stroke();
    c.setLineDash([]);
  }
  if (POND) {
    c.beginPath();
    c.ellipse(POND.x * sx, POND.y * sy, POND.r * sx, POND.r * 0.7 * sy, 0, 0, Math.PI * 2);
    c.fillStyle = '#2f7fb0';
    c.fill();
    c.strokeStyle = '#7a6040';
    c.lineWidth = k;
    c.stroke();
  }
  if (big && L.labels) {
    const label = (x, y, text, color) => {
      c.font = `bold ${Math.round(13 * k)}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 4 * k; c.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      c.strokeText(text, x, y);
      c.fillStyle = color; c.fillText(text, x, y);
    };
    if (MOUNTAIN) label(MOUNTAIN.cx * sx, MOUNTAIN.cy * sy, 'Шахта', '#e8e2d6');
    if (VILLAGE_B) label(((VILLAGE_B.x0 + VILLAGE_B.x1) / 2) * sx, ((VILLAGE_B.y0 + VILLAGE_B.y1) / 2) * sy, 'Деревня', '#fff3d6');
    if (POND) label(POND.x * sx, POND.y * sy, 'Озеро', '#cfe9ff');
    if (typeof SAND_VB !== 'undefined' && SAND_VB) label(((SAND_VB.x0 + SAND_VB.x1) / 2) * sx, ((SAND_VB.y0 + SAND_VB.y1) / 2) * sy, 'Песчаная деревня', '#fff0c8');
    if (typeof ABANDONED_MINE !== 'undefined' && ABANDONED_MINE.r) label(ABANDONED_MINE.x * sx, ABANDONED_MINE.y * sy, 'Заброшенная шахта', '#e8d3a8');
    if (ARENA) label(ARENA.cx * sx, ARENA.cy * sy, 'Руины', '#ffd9c7');
    if (MAGE_TOWER_E && base._w) label((MAGE_TOWER_E.x + WORLD_W) * sx, (MAGE_TOWER_E.y + 120) * sy, 'Башня магов', '#d9c2ff');
  }
  // точки существ и жителей рисуются поверх руин, арены и озера
  if (L.villagers) {
    dot(lumberjack.x, lumberjack.y, '#ffd166', 2.5);
    dot(blacksmith.x, blacksmith.y, '#ffd166', 2.5);
  }
  // существа: как волки
  if (L.enemies) {
    for (const w of wolves) if (w.alive) dot(w.x, w.y, '#e76f51', 2);
    for (const sk of skeletons) if (sk.alive) dot(sk.x, sk.y, '#e76f51', 2);
    // змеи живут на поляне: на общей карте сдвигаются к правой половине
    if (base._w) for (const sn of snakes) if (sn.alive) dot(sn.x + WORLD_W, sn.y, '#e76f51', 2);
    if (BOSS && BOSS.summoned && !BOSS.defeated) dot(BOSS.x, BOSS.y, '#e76f51', 2);
  }
  // жители: как дровосек и кузнец
  if (L.villagers) for (const v of villagers) dot(v.x, v.y, '#ffd166', 2.5);
  if (L.villagers && base._w) for (const v of sandVillagers) dot(v.x + WORLD_W, v.y, '#ffd166', 2.5);
  if (big && base._w) for (const st of TELE_STATUES) {
    const px = (st.zone === 'east' ? st.x + WORLD_W : st.x) * sx, py = st.y * sy;
    const R = 9 * k;
    c.beginPath(); c.arc(px, py, R * 2.2, 0, Math.PI * 2);
    c.fillStyle = st.lit ? 'rgba(127, 227, 255, 0.35)' : 'rgba(150, 155, 160, 0.22)';
    c.fill();
    c.beginPath();
    c.moveTo(px, py - R * 1.3); c.lineTo(px + R * 0.8, py); c.lineTo(px, py + R * 1.4); c.lineTo(px - R * 0.8, py);
    c.closePath();
    c.fillStyle = st.lit ? '#7fe3ff' : '#7a7f88'; c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2 * k; c.stroke();
  }
  // башня магов: та же картинка, что в игре (масштаб от зума карты)
  if (base._w && MAGE_TOWER_E) {
    const sc = sx;   // тот же размер, что в игре
    c.save();
    c.translate((MAGE_TOWER_E.x + WORLD_W) * sx, MAGE_TOWER_E.y * sy);
    c.scale(sc, sc);
    drawMageTowerG(c, { x: 0, y: 0 });
    c.restore();
  }
  dot(player.x + off, player.y, '#4da3ff', 3.5);
  c.restore();
}
function drawMinimap() {
  if (mmCanvas.width !== MM_W) { mmCanvas.width = MM_W; mmCanvas.height = MM_H; }
  // мини-карта следует за игроком: показывает область вокруг него
  const zoom = MM_ZOOMS[mmZoomIdx];
  // поверхность и поляна — одна карта: у правого края поверхности видно и поляну
  const overworld = loc === 'surface' || loc === 'east';
  const base = overworld ? combinedBase() : terrainCanvas;
  const TW = overworld ? base._w : WORLD_W;
  const px = player.x + (loc === 'east' ? WORLD_W : 0);
  const vw = Math.min(MINIMAP_VIEW_W * zoom, TW), vh = Math.min(MINIMAP_VIEW_H * zoom, WORLD_H);
  const view = {
    x: Math.min(Math.max(px - vw / 2, 0), Math.max(0, TW - vw)),
    y: Math.min(Math.max(player.y - vh / 2, 0), Math.max(0, WORLD_H - vh)),
    w: vw, h: vh
  };
  paintMap(mm, MM_W, MM_H, base, 1, false, view);
}

// ---------- Отрисовка ----------
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#0f1214';
  ctx.fillRect(0, 0, VW, VH);

  ctx.save();
  const shk = shake.amp > 0.2 ? shake.amp : 0;
  ctx.translate(-camera.x + (Math.random() - 0.5) * shk * 2, -camera.y + (Math.random() - 0.5) * shk * 2);

  const x0 = Math.max(0, camera.x), y0 = Math.max(0, camera.y);
  const x1 = Math.min(WORLD_W, camera.x + VW), y1 = Math.min(WORLD_H, camera.y + VH);
  if (x1 > x0 && y1 > y0) {
    ctx.drawImage(loc === 'sandmine' ? SANDMINE.canvas : loc === 'mine' ? MINE.canvas : loc === 'home' ? HOME.canvas : loc === 'tower' ? TOWER_INT.room.canvas : loc === 'east' ? EAST.canvas : terrainCanvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  }

  for (const t of trail) {
    const a = t.life / t.maxLife;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * (0.55 + 0.45 * a), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(78,161,255,${0.22 * a})`;
    ctx.fill();
  }

  if (loc === 'surface' && POND) drawPond();
  if (fishing.on && loc === 'surface') drawBobber();
  if (loc === 'home' && ritualCircleOwned) drawRitualCircle();   // пол: под игроком и сущностями
  drawGroundItems();
  drawHides();
  drawGroundLoot();
  drawStones();
  drawSmoke();
  drawEntities();
  drawSpin();
  drawWorldHints();
  drawParticles();
  if (loc === 'mine') drawMineLight();
  if (fadeA > 0) {
    ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = `rgba(0, 0, 0, ${fadeA})`;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
  drawFloaters();
  ctx.restore();
}

function drawPlayer() {
  const speed = Math.hypot(player.vx, player.vy);
  const sr = Math.min(1, speed / (player.maxSpeed * player.sprintMul));
  const dashing = player.dashTime > 0;

  ctx.save();
  ctx.translate(player.x + 3, player.y + 4);
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, player.radius * 1.4);
  sh.addColorStop(0, 'rgba(45, 55, 30, 0.35)');
  sh.addColorStop(1, 'rgba(45, 55, 30, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius * 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 4 + 6 * sr, 0, Math.PI * 2);
  ctx.fillStyle = dashing
    ? `rgba(255,209,102,${0.2 + 0.3 * sr})`
    : `rgba(78,161,255,${0.12 + 0.18 * sr})`;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = dashing ? '#ffd166' : '#4ea1ff';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  const e = player.radius * 0.5;
  ctx.beginPath();
  ctx.arc(player.x + player.dirX * e, player.y + player.dirY * e, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // топор в руке: при ударе замахивается
  if (player.hurtT > 0) {                              // красная вспышка при укусе
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 60, 60, ${0.55 * player.hurtT / 0.25})`;
    ctx.fill();
  }
  // оружие в руке — та же иконка, что в слоте; при ударе выбрасывается вперёд и по дуге
  const heldSt = hotbarItems[selectedSlot];
  if (heldSt && ITEMS[heldSt.id]) {
    const base = chop.attacking ? chop.aimAng : Math.atan2(player.dirY, player.dirX);
    const k = 1 - Math.pow(1 - chop.swingT, 3);
    const lunge = chop.attacking ? Math.sin(Math.min(1, chop.swingT) * Math.PI) * 6 : 0;
    drawHeld(player.x + Math.cos(base) * lunge, player.y + Math.sin(base) * lunge, base + (-1.1 + 2.0 * k), heldSt.id);
  }
  for (const tr of chop.trails) {                     // след удара
    const a = tr.life / tr.max;
    ctx.beginPath();
    ctx.arc(player.x, player.y, SWING_REACH * 0.8, tr.ang - SWING_ARC, tr.ang + SWING_ARC);
    ctx.strokeStyle = `rgba(235, 244, 255, ${0.55 * a})`;
    ctx.lineWidth = 3 + 5 * a;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  if (player.dashCooldown > 0) {
    const t = 1 - player.dashCooldown / player.dashCD;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 9, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,209,102,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// ---------- Печь у кузницы: переплавка руды в слитки ----------
const FURNACE_TIME = 4;      // секунд на один слиток
const furnace = { x: 0, y: 0, ore: 0, coal: 0, ingots: 0, prog: 0, lit: false, oreKind: null, resKind: null };
let furnaceOpen = false;
// место свободно: нет препятствий и построек рядом
function freeAt(x, y, r) {
  for (const o of obstacles) {
    if (o.t === 'c' ? dst(x, y, o.x, o.y) < o.r + r
                    : (x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r)) return false;
  }
  return true;
}
function placeFurnace() {
  // далеко от кузнеца, чтобы E у печи не открывало диалог с Годфридом
  const cand = [[-150, 30], [150, 30], [-150, -50], [150, -50], [0, 150], [0, -150], [-160, 120], [160, 120]];
  for (const [dx, dy] of cand) {
    const x = blacksmith.x + dx, y = blacksmith.y + dy;
    if (freeAt(x, y, 30) && !inHouseArea(x, y, 30)) {
      furnace.x = x; furnace.y = y;
      obstacles.push({ t: 'c', x, y, r: 22 });
      return;
    }
  }
  furnace.x = blacksmith.x + 150; furnace.y = blacksmith.y + 30;
}
// 2 руды + 1 уголь = 1 слиток. Железная руда даёт железный слиток, золотая — золотой.
// Оба слитка идут в один слот результата: пока там один тип, другой тип не плавится.
const ORE_OUT = { ore: 'iron_ingot', gold_ore: 'gold_ingot' };
function furnaceBlocked() {
  const f = furnace;
  return !!f.oreKind && f.ingots > 0 && f.resKind !== ORE_OUT[f.oreKind];
}
function updateFurnace(dt) {
  const f = furnace;
  f.lit = f.ore >= 2 && f.coal >= 1 && !furnaceBlocked();
  if (!f.lit) { f.prog = 0; return; }
  f.prog += dt;
  if (f.prog >= FURNACE_TIME) {
    const id = ORE_OUT[f.oreKind];
    f.prog = 0; f.ore -= 2; f.coal -= 1; f.ingots += 1; f.resKind = id;
    if (f.ore === 0) f.oreKind = null;
    toast(id === 'gold_ingot' ? 'Золотой слиток готов' : 'Железный слиток готов');
  }
}
function tryFurnace() {
  if (loc !== 'surface' || dst(player.x, player.y, furnace.x, furnace.y) > 70) return false;
  openFurnace();
  return true;
}
function openFurnace() {
  if (dialogOpen || inventoryOpen || settingsOpen || profOpen) return;
  furnaceOpen = true;
  keys.clear();
  renderFurBag();
  updateFurnaceUI();
  document.getElementById('furnace').classList.remove('hidden');
}
function closeFurnace() {
  furnaceOpen = false;
  document.getElementById('furnace').classList.add('hidden');
}
function buildFurnaceUI() {
  document.getElementById('furnace').innerHTML = `
    <div class="set-head"><div class="set-title">Печь</div><button class="inv-close" id="furClose">✕</button></div>
    <div class="fur-main">
      <div class="fur-col">
        <div class="fur-lbl">Руда</div>
        <div class="fslot" data-fslot="ore" title="Сюда кладут руду">${ICON.ore}<span class="cnt" id="furOre"></span></div>
        <div class="fur-lbl">Топливо</div>
        <div class="fslot" data-fslot="coal" title="Сюда кладут уголь">${ICON.coal}<span class="cnt" id="furCoal"></span></div>
      </div>
      <div class="fur-mid">
        <div class="fur-arrow">→</div>
        <div class="fur-bar"><div class="fur-fill" id="furFill"></div></div>
        <div class="fur-status" id="furStatus"></div>
      </div>
      <div class="fur-col">
        <div class="fur-lbl">Результат</div>
        <div class="fslot out" data-fslot="out" title="Нажми, чтобы забрать слитки">${ICON.iron_ingot}<span class="cnt" id="furIngots"></span></div>
      </div>
    </div>
    <div class="sec-title">Рюкзак</div>
    <div class="fur-bag" id="furBag"></div>`;
  document.getElementById('furClose').onclick = closeFurnace;
  const panel = document.getElementById('furnace');
  // клик по слоту печи: вернуть руду/уголь в рюкзак или забрать слитки
  panel.addEventListener('click', e => {
    const fs = e.target.closest ? e.target.closest('[data-fslot]') : null;
    if (!fs) return;
    const kind = fs.dataset.fslot;
    if (kind === 'out') {
      if (outJustDragged) return;
      if (e.shiftKey) dropIngotsToBag(); else takeIngots();
    }
    else returnToBag(kind);
  });
  // перетаскивание из рюкзака печи; обычный клик по предмету кладёт его в подходящий слот
  panel.addEventListener('pointerdown', e => {
    const el = e.target.closest ? e.target.closest('[data-fbp]') : null;
    if (!el || !backpack[+el.dataset.fbp]) return;
    furDrag = { i: +el.dataset.fbp, sx: e.clientX, sy: e.clientY, moved: false, ghost: null };
  });
  window.addEventListener('pointermove', e => {
    if (!furDrag) return;
    if (!furDrag.moved && Math.hypot(e.clientX - furDrag.sx, e.clientY - furDrag.sy) > 6) {
      furDrag.moved = true;
      const g = document.createElement('div');
      g.className = 'slot fur-ghost';
      g.innerHTML = slotHTML(backpack[furDrag.i], false);
      document.body.appendChild(g);
      furDrag.ghost = g;
    }
    if (furDrag.ghost) { furDrag.ghost.style.left = e.clientX + 'px'; furDrag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!furDrag) return;
    const d = furDrag;
    furDrag = null;
    if (d.ghost) d.ghost.remove();
    if (!furnaceOpen) return;
    const id = backpack[d.i] ? backpack[d.i].id : null;
    if (d.moved) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const slot = target && target.closest ? target.closest('[data-fslot]') : null;
      if (!slot) return;
      if (slot.dataset.fslot === 'out') toast('Слитки появляются сами. Забрать можно нажатием на результат.');
      else moveFromBag(d.i, slot.dataset.fslot);
    } else if (id === 'ore' || id === 'gold_ore' || id === 'coal') {
      moveFromBag(d.i, id === 'coal' ? 'coal' : 'ore');
    } else if (id) {
      toast('В печь кладут только руду и уголь');
    }
  });
}
let furDrag = null;
let outDrag = null, outJustDragged = false;
// перетаскивание результата печи (слитков) в инвентарь
function buildOutDrag() {
  const panel = document.getElementById('furnace');
  panel.addEventListener('pointerdown', e => {
    const el = e.target.closest ? e.target.closest('[data-fslot="out"]') : null;
    if (!el || furnace.ingots <= 0) return;
    outDrag = { sx: e.clientX, sy: e.clientY, moved: false, ghost: null };
  });
  window.addEventListener('pointermove', e => {
    if (!outDrag) return;
    if (!outDrag.moved && Math.hypot(e.clientX - outDrag.sx, e.clientY - outDrag.sy) > 6) {
      outDrag.moved = true;
      const g = document.createElement('div');
      g.className = 'slot fur-ghost';
      g.innerHTML = ICON[furnace.resKind || 'iron_ingot'];
      document.body.appendChild(g);
      outDrag.ghost = g;
    }
    if (outDrag.ghost) { outDrag.ghost.style.left = e.clientX + 'px'; outDrag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!outDrag) return;
    const d = outDrag;
    outDrag = null;
    if (d.ghost) d.ghost.remove();
    if (!d.moved) return;
    outJustDragged = true;
    setTimeout(() => { outJustDragged = false; }, 0);
    if (!furnaceOpen) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || !target.closest || !target.closest('#furBag,[data-fbp],[data-bp],[data-hb],#inv,#hotbar')) return;
    dropIngotsToBag();
  });
}
function dropIngotsToBag() {
  const f = furnace;
  if (f.ingots <= 0) return;
  if (!addItem(f.resKind, f.ingots)) { toast('Нет места в инвентаре'); return; }
  toast(`Перенесено слитков: ${f.ingots}`);
  f.ingots = 0; f.resKind = null;
  renderFurBag();
  renderHotbar();
  updateFurnaceUI();
  saveGame();
}
buildOutDrag();
// предмет из рюкзака в слот печи: руда только в слот руды, уголь только в слот топлива
function moveFromBag(i, kind) {
  const st = backpack[i];
  if (!st) return;
  const isOre = st.id === 'ore' || st.id === 'gold_ore';
  if (kind === 'ore' ? !isOre : st.id !== kind) {
    toast(kind === 'ore' ? 'В слот руды кладут руду' : 'В слот топлива кладут уголь');
    return;
  }
  const f = furnace;
  if (kind === 'ore') {
    if (f.ore > 0 && f.oreKind !== st.id) { toast('В печи уже другая руда. Сначала достаньте её.'); return; }
    f.oreKind = st.id;
  }
  const n = st.count;   // в печь помещается без ограничения
  if (n <= 0) return;
  st.count -= n;
  if (st.count <= 0) backpack[i] = null;
  f[kind] += n;
  renderFurBag();
  updateFurnaceUI();
  saveGame();
}
// содержимое слота печи обратно в рюкзак
function returnToBag(kind) {
  const n = furnace[kind];
  if (!n) return;
  const id = kind === 'ore' ? furnace.oreKind : kind;
  if (!addItem(id, n)) { toast('Нет места в рюкзаке'); return; }
  furnace[kind] = 0;
  if (kind === 'ore') furnace.oreKind = null;
  renderFurBag();
  updateFurnaceUI();
  saveGame();
}
function renderFurBag() {
  document.getElementById('furBag').innerHTML = backpack.map((st, i) => {
    const ok = st && (st.id === 'ore' || st.id === 'gold_ore' || st.id === 'coal');
    return `<div class="slot fbag ${ok ? 'ok' : ''}" data-fbp="${i}">${slotHTML(st, false)}</div>`;
  }).join('');
}
function takeIngots() {
  const f = furnace;
  let got = 0;
  while (f.ingots > 0 && addItem(f.resKind)) { f.ingots--; got++; }
  if (f.ingots === 0) f.resKind = null;
  if (got) toast(`Получено слитков: ${got}`);
  else if (f.ingots > 0) toast('Нет места в инвентаре');
  renderFurBag();
  updateFurnaceUI();
  saveGame();
}
function updateFurnaceUI() {
  const f = furnace;
  // содержимое слотов меняем только при смене типа, иначе клик теряется между нажатием и отпусканием
  const oreSlot = document.querySelector('[data-fslot="ore"]');
  const oreKey = f.oreKind || 'ore';
  if (oreSlot.dataset.kind !== oreKey) { oreSlot.dataset.kind = oreKey; oreSlot.innerHTML = ICON[oreKey] + '<span class="cnt" id="furOre"></span>'; }
  document.getElementById('furOre').textContent = `${f.ore}`;
  document.getElementById('furCoal').textContent = `${f.coal}`;
  const outSlot = document.querySelector('[data-fslot="out"]');
  const outKey = f.resKind || 'iron_ingot';
  if (outSlot.dataset.kind !== outKey) { outSlot.dataset.kind = outKey; outSlot.innerHTML = ICON[outKey] + '<span class="cnt" id="furIngots"></span>'; }
  document.getElementById('furIngots').textContent = f.ingots;
  document.querySelector('[data-fslot="ore"]').classList.toggle('empty', f.ore === 0);
  document.querySelector('[data-fslot="coal"]').classList.toggle('empty', f.coal === 0);
  document.querySelector('[data-fslot="out"]').classList.toggle('empty', f.ingots === 0);
  document.getElementById('furFill').style.width = (f.lit ? f.prog / FURNACE_TIME * 100 : 0) + '%';
  let status = '';
  if (f.lit) status = 'Плавится…';
  else if (furnaceBlocked()) status = 'Заберите слитки другого типа';
  else if (f.ore < 2) status = 'Нужно минимум 2 руды';
  else if (f.coal < 1) status = 'Нужен уголь';
  document.getElementById('furStatus').textContent = status;
}
function drawFurnace() {
  const f = furnace, x = f.x, y = f.y;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 16, 26, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
  ctx.fill();
  ctx.fillStyle = '#6e6862'; ctx.fillRect(x - 20, y - 26, 40, 42);
  ctx.fillStyle = '#4f4a46'; ctx.fillRect(x - 20, y + 10, 40, 6);
  ctx.fillStyle = '#58534f'; ctx.fillRect(x + 8, y - 40, 9, 18);
  ctx.strokeStyle = '#3a3531'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 20, y - 26, 40, 42);
  if (f.lit) {
    const g = ctx.createRadialGradient(x, y - 4, 4, x, y - 4, 60);
    g.addColorStop(0, 'rgba(255, 150, 60, 0.45)');
    g.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - 4, 60, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 10); ctx.lineTo(x - 10, y - 4);
  ctx.arc(x, y - 4, 10, Math.PI, 0);
  ctx.lineTo(x + 10, y + 10); ctx.closePath();
  ctx.fillStyle = f.lit ? '#ff9a3c' : '#221d1a';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
  if (!furnaceOpen && dst(player.x, player.y, x, y) < 70) {
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillText(`${keyName(binds.interact)} — открыть печь`, x, y + 36);
  }
}

// ---------- Профессии: растут от действий и дают бонусы ----------
const PROF_MAX = 20;
const profMax = id => (id === 'fisher' ? 50 : PROF_MAX);   // рыбалка растянута до 50 уровней
const PROFS = [
  { id: 'lumber', name: 'Дровосек', desc: 'Топор бьёт сильнее: +5% урона за уровень.', now: () => `Урон топора ×${profMult('lumber').toFixed(2)}` },
  { id: 'miner', name: 'Шахтер', desc: 'Кирка бьёт сильнее: +5% урона за уровень.', now: () => `Урон кирки ×${profMult('miner').toFixed(2)}` },
  { id: 'fisher', name: 'Рыбак', desc: 'Рыба плывёт медленнее, ловушка шире с каждым уровнем.', now: () => `Скорость рыбы ×${fishSpeed().toFixed(2)}` },
  { id: 'gather', name: 'Собиратель', desc: 'Иногда сбор даёт вдвое больше ресурсов.', now: () => `Шанс двойного сбора ${Math.round(gatherBonusChance() * 100)}%` },
];
const prof = Object.fromEntries(PROFS.map(p => [p.id, { lvl: 1, xp: 0 }]));
const profNeed = (l, id = 'lumber') => (id === 'fisher' ? 60 + 35 * l : 30 + 15 * l);   // рыбалка требует больше опыта на уровень
const profMult = id => 1 + 0.05 * (prof[id].lvl - 1);
const fishSpeed = () => 1.6;   // скорость рыбы не зависит от уровня рыбалки (только от Усмирения)
const gatherBonusChance = () => Math.min(0.5, 0.03 * (prof.gather.lvl - 1));
function profGain(id, n) {
  const p = prof[id];
  if (p.lvl >= profMax(id)) return;
  p.xp += n;
  const name = PROFS.find(x => x.id === id).name;
  floaters.push({ x: player.x, y: player.y - 70, text: `+${n} ${name}`, color: '#ffd166', t: 0, life: 1.4 });
  while (p.lvl < profMax(id) && p.xp >= profNeed(p.lvl, id)) {
    p.xp -= profNeed(p.lvl, id);
    p.lvl++;
    showBanner(`${name}: уровень ${p.lvl}`, 'Профессия выросла');
  }
  if (p.lvl >= profMax(id)) p.xp = 0;
  if (profOpen) renderProfs();
}
let profOpen = false;
function openProfs() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen) return;
  profOpen = true;
  keys.clear();
  renderProfs();
  document.getElementById('profs').classList.remove('hidden');
}
function closeProfs() {
  profOpen = false;
  document.getElementById('profs').classList.add('hidden');
}
const PROF_ICON = { lumber: 'axe_worn', miner: 'rusty_pick', fisher: 'fishing_rod', gather: 'berry' };
function renderProfs() {
  const box = document.getElementById('profs');
  const total = PROFS.reduce((n, p) => n + prof[p.id].lvl, 0);
  box.innerHTML = `
    <div class="set-head"><div class="set-title">Профессии</div><button class="inv-close" id="profClose">✕</button></div>
    <div class="prof-sum">Суммарный уровень профессий: <b>${total}</b></div>
    <div class="prof-grid">` +
    PROFS.map(p => {
      const st = prof[p.id];
      const max = st.lvl >= profMax(p.id);
      const pct = max ? 100 : st.xp / profNeed(st.lvl, p.id) * 100;
      return `<div class="prof-card">
        <div class="prof-top">
          <div class="prof-ico">${ICON[PROF_ICON[p.id]]}</div>
          <div class="prof-titles"><div class="prof-name">${p.name}</div><div class="prof-lvl">${max ? 'Максимальный уровень' : 'Уровень ' + st.lvl + ' из ' + profMax(p.id)}</div></div>
          <div class="prof-badge">${st.lvl}</div>
        </div>
        <div class="prof-desc">${p.desc}</div>
        <div class="prof-effect">${p.now()}</div>
        <div class="prof-xp"><div class="prof-fill" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="prof-xptxt">${max ? 'Опыт не нужен' : `${st.xp} / ${profNeed(st.lvl, p.id)} опыта до уровня ${st.lvl + 1}`}</div>
      </div>`;
    }).join('') + `</div>`;
  document.getElementById('profClose').onclick = closeProfs;
}
// ---------- Рыбалка: справочник видов ----------
let fishDexOpen = false;
function fishChance(id) {
  const c = FISH_CATCH.find(x => x.id === id);
  return c ? fishProb(c) * 100 : 0;
}
let fishTab = 'dex';   // 'dex' — справочник, 'skills' — прокачка
function renderFishDex() {
  const el = document.getElementById('fishDex');
  const head = `
    <div class="inv-head">
      <svg class="fd-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M3 12 Q8 5 14 12 Q8 19 3 12 Z"/><path d="M14 12 L21 7 L20 12 L21 17 Z"/><circle cx="7" cy="11" r="1.1" fill="#1f1f24"/></svg>
      <div class="inv-tabs">
        <button class="inv-tab ${fishTab === 'dex' ? 'active' : ''}" data-fd-tab="dex">Рыбалка</button>
        <button class="inv-tab ${fishTab === 'skills' ? 'active' : ''}" data-fd-tab="skills">Прокачка</button>
      </div>
      <button class="inv-close" data-fd-close>✕</button>
    </div>`;
  el.innerHTML = head + (fishTab === 'skills' ? fishSkillsHtml() : fishDexHtml());
}
function fishDexHtml() {
  const found = FISH_CATCH_IDS.filter(id => fishStats[id] && fishStats[id].n > 0).length;
  const sorted = FISH_CATCH_IDS.slice().sort((a, b) => fishChance(b) - fishChance(a));   // от самого частого к самому редкому
  const cards = sorted.map(id => {
    const f = FISH_NEW[id];
    const st = fishStats[id];
    if (!st || st.n <= 0) {
      return `<div class="prof-card"><div class="prof-top"><div class="prof-ico"><span class="fd-unknown">?</span></div></div></div>`;
    }
    const pct = fishChance(id).toFixed(1).replace('.', ',');
    return `<div class="prof-card"><div class="prof-top">
        <div class="prof-ico">${ICON[id]}</div>
        <div class="prof-titles"><div class="prof-name">${f.name}</div><div class="prof-lvl">${f.rarity}</div></div>
        <div class="prof-badge">${st.n}</div>
      </div>
      <div class="prof-desc">${f.desc}</div>
      <div class="prof-effect">Шанс ${pct}% · рекорд ${fmtWeight(st.best)}</div>
    </div>`;
  }).join('');
  return `<div class="prof-sum">Поймано видов: <b>${found}</b> из ${FISH_CATCH_IDS.length}</div>
    <div class="prof-grid" style="align-items:start">${cards}</div>`;
}
function fishSkillsHtml() {
  const lvl = prof.fisher.lvl, max = lvl >= profMax('fisher');
  const need = max ? 0 : profNeed(lvl, 'fisher');
  const free = fishPointsFree();
  const vals = {
    trap: `${Math.round(fishBoxH() * 100)}%`,
    luck: `+${fishSkills.luck * 4}% редких`,
    calm: `−${fishSkills.calm}% скорости`,
    heavy: `+${fishSkills.heavy * 5}% тяжёлых`,
  };
  return `
    <div class="st-head">
      <div class="st-lvl">Уровень рыбалки <b>${lvl}</b><span> / ${profMax('fisher')}</span></div>
      <div class="st-xp">
        <div class="st-xp-txt">${max ? 'Максимальный уровень' : `${prof.fisher.xp} / ${need} XP`}</div>
        <div class="st-xp-bar"><div style="width:${max ? 100 : Math.min(100, prof.fisher.xp / need * 100)}%"></div></div>
      </div>
    </div>
    <div class="st-points">Очки рыбалки: <b>${free}</b></div>
    <div class="st-list">
      ${FISH_SKILLS.map(d => `
        <div class="st-row">
          <div class="st-info">
            <div class="st-name">${d.name}</div>
            <div class="st-desc">${d.desc}</div>
          </div>
          <div class="st-val">${vals[d.key]}</div>
          <div class="st-pts">${fishSkills[d.key]}/${FISH_SKILL_MAX}</div>
          <button class="st-plus" data-fs-plus="${d.key}" ${free <= 0 || fishSkills[d.key] >= FISH_SKILL_MAX ? 'disabled' : ''}>+</button>
        </div>`).join('')}
    </div>`;
}
function openFishDex() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen || dungeonsOpen) return;
  fishDexOpen = true;
  keys.clear();
  renderFishDex();
  document.getElementById('fishDex').classList.remove('hidden');
}
function closeFishDex() {
  fishDexOpen = false;
  document.getElementById('fishDex').classList.add('hidden');
}
document.getElementById('fishDex').addEventListener('click', e => {
  if (e.target.closest('[data-fd-close]')) { closeFishDex(); return; }
  const tab = e.target.closest('[data-fd-tab]');
  if (tab) { fishTab = tab.dataset.fdTab; renderFishDex(); return; }
  const plus = e.target.closest('[data-fs-plus]');
  if (plus) spendFishPoint(plus.dataset.fsPlus);
});
setInterval(() => { if (fishDexOpen) renderFishDex(); }, 1000);
document.getElementById('fishBtn').addEventListener('click', () => { if (fishDexOpen) closeFishDex(); else openFishDex(); });
// ---------- Данжи: список с таймерами открытия и отметкой «зачищен» ----------
let dungeonsOpen = false;
const TOWER_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 21 V8 L9 6 V3 H11 V5 H13 V3 H15 V6 L17 8 V21 Z"/><path d="M10.5 21 V17.5 Q10.5 15.5 12 15.5 Q13.5 15.5 13.5 17.5 V21 Z" fill="#1f1f24"/><rect x="11" y="10" width="2" height="3" fill="#1f1f24"/></svg>';
function renderDungeons() {
  const el = document.getElementById('dungeons');
  const left = towerLockLeft();
  const cleared = left > 0;
  const pct = cleared ? (1 - left / TOWER_LOCK_MS) * 100 : 100;
  el.innerHTML = `
    <div class="set-head"><div class="set-title">Данжи</div><button class="inv-close" data-dg-close>✕</button></div>
    <div class="prof-sum">Всего данжей: <b>1</b> · зачищено сейчас: <b>${cleared ? 1 : 0}</b></div>
    <div class="dg-grid">
      <div class="prof-card">
        <div class="prof-top">
          <div class="prof-ico">${TOWER_ICON}</div>
          <div class="prof-titles"><div class="prof-name">Башня магов</div></div>
          <div class="dg-chip ${cleared ? 'cleared' : 'open'}">${cleared ? 'Зачищен' : 'Не зачищен'}</div>
        </div>
        <div class="prof-xp"><div class="prof-fill${cleared ? '' : ' dg-fill-open'}" style="width:${pct.toFixed(1)}%"></div></div>
        ${cleared ? `<div class="dg-timer">${fmtTimer(left)}</div>` : ''}
      </div>
    </div>`;
}
function openDungeons() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen) return;
  dungeonsOpen = true;
  keys.clear();
  renderDungeons();
  document.getElementById('dungeons').classList.remove('hidden');
}
function closeDungeons() {
  dungeonsOpen = false;
  document.getElementById('dungeons').classList.add('hidden');
}
document.getElementById('dungeons').addEventListener('click', e => { if (e.target.closest('[data-dg-close]')) closeDungeons(); });
document.getElementById('dungeonBtn').addEventListener('click', () => { if (dungeonsOpen) closeDungeons(); else openDungeons(); });
setInterval(() => { if (dungeonsOpen) renderDungeons(); }, 1000);
document.getElementById('profBtn').addEventListener('click', () => {
  if (profOpen) closeProfs();
  else openProfs();
});

// озеро на карте (слева снизу): рыбалка по E у берега
let POND = null;           // { x, y, r } — центр и радиус большой оси
const fishing = { on: false, phase: 'idle', t: 0, biteAt: 0, bx: 0, by: 0, box: 0, vel: 0, fish: 0.5, target: 0.5, fishT: 0, prog: 0.3, good: 0, fightT: 0 };   // фазы: wait → bite → fight (как в Stardew Valley)
// форма берега: неровный овал, чтобы озеро не выглядело циркулем
function lakeEdge(a) {
  return 1 + 0.10 * Math.sin(3 * a + 1.3) + 0.07 * Math.sin(5 * a + 0.4) + 0.04 * Math.sin(9 * a + 2.1);
}
// точка внутри озера (pad > 0 — запас за берегом, pad < 0 — отступ внутрь)
function inLake(x, y, pad) {
  if (!POND) return false;
  const dx = x - POND.x, dy = (y - POND.y) / 0.7;
  const a = Math.atan2(dy, dx);
  return Math.hypot(dx, dy) <= POND.r * lakeEdge(a) + pad;
}
function placePond() {
  const R = 250;
  const cand = [[1000, 4900], [1250, 4800], [800, 5100], [1400, 5150], [700, 4650], [1600, 4650], [1100, 5350]];
  for (const [x, y] of cand) {
    if (x - R * 1.2 < 30 || x + R * 1.2 > WORLD_W - 30 || y - R * 0.85 < 30 || y + R * 0.85 > WORLD_H - 30) continue;
    if (inHouseArea(x, y, R * 1.1)) continue;
    // прямоугольные постройки (дома, ворота) не должны попадать в озеро
    if (obstacles.some(o => o.t !== 'c' && o.x < x + R * 1.2 && o.x + o.w > x - R * 1.2 && o.y < y + R && o.y + o.h > y - R)) continue;
    POND = { x, y, r: R };
    // очищаем место под водой: деревья, кусты, камни, хлопок, декор и круглые препятствия
    const pad = 30;
    for (const arr of [trees, bushes, cottons, stones, decor]) {
      for (let i = arr.length - 1; i >= 0; i--) if (arr[i].x !== undefined && inLake(arr[i].x, arr[i].y, pad)) arr.splice(i, 1);
    }
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      if (o.t === 'c' && inLake(o.x, o.y, pad)) obstacles.splice(i, 1);
    }
    // вода непроходима: сетка круглых препятствий внутри берега
    for (let gx = x - R * 1.2; gx <= x + R * 1.2; gx += 36) {
      for (let gy = y - R; gy <= y + R; gy += 36) {
        if (inLake(gx, gy, -16)) obstacles.push({ t: 'c', x: gx, y: gy, r: 20 });
      }
    }
    return;
  }
}
function drawPond() {
  const { x, y, r } = POND;
  const shore = (k) => {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2, rr = r * k * lakeEdge(a);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.7;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(6, 12);
  shore(1.04);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.3)';
  ctx.fill();
  ctx.restore();
  shore(1.05);
  ctx.fillStyle = '#6b5a3a';
  ctx.fill();
  shore(1);
  const g = ctx.createRadialGradient(x, y, 10, x, y, r * 1.1);
  g.addColorStop(0, '#3f8fb8');
  g.addColorStop(1, '#2a6a8e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 235, 255, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const a = gameTime * 0.5 + i * 1.3;
    const bx = x + Math.cos(a * 0.7 + i) * r * 0.55, by = y + Math.sin(a * 0.9 + i * 2) * r * 0.3;
    ctx.beginPath();
    ctx.ellipse(bx, by, 12 + (i % 2) * 6, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#4f7a3a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + 0.2, rr = r * lakeEdge(a) * 1.06;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.7;
    ctx.beginPath();
    ctx.moveTo(px, py + 4); ctx.lineTo(px - 3, py - 10);
    ctx.moveTo(px, py + 4); ctx.lineTo(px + 3, py - 8);
    ctx.stroke();
  }
}
// мини-игра рыбалки: закинуть → ждать поклёвку → подсечь (E) → поймать, нажав E в зелёной зоне
