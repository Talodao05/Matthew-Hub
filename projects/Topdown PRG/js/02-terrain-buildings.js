// ---------- Шахта: отдельная локация ----------
// Вход в шахту — пещера в горе. Внутри свой мир (свой холст, размеры, стены, руда),
// поверхность (деревья, кусты, волки, постройки) откладывается в surf и возвращается при выходе.
const MINE_OLD_W = 1200;          // старая часть шахты
const MINE_OLD_H = 800;
const MINE_SKELETONS = 8;         // скелеты в новой части
let mineDoorOpen = false;         // дверь в новую часть открыта ключом (сохраняется)
const MINE = { W: 4200, H: 1600, wall: 70, shaft: null, exit: null, spawn: null, nodes: [], obs: null, canvas: null, built: false };
// статуи телепорта: одна в каждой деревне; E зажигает кристалл, на карте можно телепортироваться к зажжённым
const TELE_STATUES = [
  { id: 'surface', zone: 'surface', name: 'Деревня', x: 0, y: 0, lit: false },
  { id: 'east', zone: 'east', name: 'Песчаная деревня', x: 0, y: 0, lit: false }
];
let loc = 'surface';   // 'surface' — деревня и лес, 'mine' — шахта
let surf = null;       // отложенное состояние поверхности, пока игрок в шахте
function surfLists() {
  return { trees, bushes, cottons, stones, decor, wolves, skeletons, logs, hides, particles, floaters, smoke, trail, groundLoot };
}
function newSkeleton(hx, hy) {
  return { hx, hy, x: hx, y: hy, r: 12, hp: SKEL_HP, maxHp: SKEL_HP, alive: true, respawnAt: 0,
    state: 'idle', stateT: 0, attackCD: 1.0, lungeCD: 2.5, lungeHit: false, flash: 0, vx: 0, vy: 0, facing: 0, wa: 0 };
}
// тип руды по случайному числу r (0..1): алмаз 3%, золото 12% (только в новой части), уголь 30%, железо — остальное
function rollOreKind(x, r) {
  const kind = r < 0.03 ? 'diamond' : (x > MINE_OLD_W && r < 0.15) ? 'gold' : r < 0.45 ? 'coal' : 'ore';
  return { kind, hp: kind === 'diamond' ? 50 : kind === 'gold' ? 20 : 6 };
}
function buildMine() {
  const { W, H, wall } = MINE;
  MINE.shaft = { x: MOUNTAIN.cave.x, y: MOUNTAIN.cave.y + 60 };   // выход из шахты — перед входом в гору
  MINE.spawn = { x: 200, y: MINE_OLD_H / 2 };
  MINE.exit = { x: 112, y: MINE_OLD_H / 2 };                                 // лестница на выход
  MINE.obs = [
    { t: 'r', x: 0, y: 0, w: W, h: wall },
    { t: 'r', x: 0, y: 0, w: wall, h: H },
    { t: 'r', x: W - wall, y: 0, w: wall, h: H },
    { t: 'r', x: MINE_OLD_W, y: H - wall, w: W - MINE_OLD_W, h: wall },
    { t: 'r', x: 0, y: MINE_OLD_H - wall, w: MINE_OLD_W, h: wall },
    { t: 'r', x: 0, y: MINE_OLD_H, w: MINE_OLD_W - wall, h: H - MINE_OLD_H },
  ];
  // стена между старой шахтой и новой частью, в ней дверь
  const splitX = MINE_OLD_W - wall;
  const doorY = MINE_OLD_H / 2 - 45;
  MINE.obs.push(
    { t: 'r', x: splitX, y: 0, w: wall, h: doorY },
    { t: 'r', x: splitX, y: doorY + 90, w: wall, h: H - doorY - 90 });
  MINE.door = { t: 'r', x: splitX, y: doorY, w: wall, h: 90 };
  if (!mineDoorOpen) MINE.obs.push(MINE.door);
  MINE.canvas = document.createElement('canvas');
  MINE.canvas.width = W; MINE.canvas.height = H;
  const savedT = tctx;
  tctx = MINE.canvas.getContext('2d');
  drawMineRoom(mulberry32(4242));
  tctx = savedT;
  // жилы руды, не ближе к входу и лестнице
  const prng = mulberry32(777);
  MINE.nodes = [];
  for (const [zx0, zx1, zy1, want] of [[wall + 50, splitX - 50, MINE_OLD_H - wall - 50, 18], [splitX + wall + 50, W - wall - 50, H - wall - 50, 90]]) {
  const target = MINE.nodes.length + want;
  let tries = 0;
  while (MINE.nodes.length < target && tries++ < 4000) {
    const x = zx0 + prng() * (zx1 - zx0);
    const y = wall + 50 + prng() * (zy1 - wall - 50);
    if (Math.hypot(x - MINE.spawn.x, y - MINE.spawn.y) < 140 || Math.hypot(x - MINE.exit.x, y - MINE.exit.y) < 120) continue;
    if (MINE.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 90)) continue;
    const obs = { t: 'c', x, y, r: 24 };
    MINE.obs.push(obs);
    // тип руды выбирается случайно (от seed шахты, поэтому при каждом входе одинаково):
    // алмаз 3%, золото 12% (только в новой части), уголь 30%, железо — остальное
    const { kind, hp } = rollOreKind(x, prng());
    MINE.nodes.push({ x, y, r: 24, hp, maxHp: hp, left: 1, isOre: true, kind, cracks: [], flash: 0, lastHit: -99, regrowAt: 0, obs, rot: prng() * 3 });
  }
  }
  // скелеты в новой части: не ближе 60 к руде
  MINE.skeletons = [];
  let skTries = 0;
  while (MINE.skeletons.length < MINE_SKELETONS && skTries++ < 4000) {
    const x = splitX + wall + 90 + prng() * (W - splitX - wall * 2 - 180);
    const y = wall + 90 + prng() * (H - wall * 2 - 180);
    if (MINE.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 60)) continue;
    MINE.skeletons.push(newSkeleton(x, y));
  }
  MINE.built = true;
}
function drawMineRoom(rng) {
  const { W, H, wall } = MINE;
  tctx.fillStyle = '#16120f';
  tctx.fillRect(0, 0, W, H);
  // пол из каменных плит
  tctx.fillStyle = '#2d2722';
  tctx.fillRect(wall, wall, W - wall * 2, H - wall * 2);
  for (let y = wall, row = 0; y < H - wall; y += 40, row++) {
    for (let x = wall + (row % 2 ? -20 : 0); x < W - wall; x += 60) {
      tctx.fillStyle = rng() < 0.5 ? '#332b25' : '#28221d';
      const x0 = Math.max(wall, x), x1 = Math.min(x + 56, W - wall);
      if (x1 > x0 + 1) tctx.fillRect(x0 + 1, y + 1, x1 - x0 - 1, 36);
    }
  }
  // каменистая порода у стен
  for (let i = 0; i < 160; i++) {
    const px = rng() * W, py = rng() * H;
    if (px > wall && px < W - wall && py > wall && py < H - wall) continue;
    tctx.fillStyle = rng() < 0.5 ? '#2a241f' : '#0c0a08';
    tctx.beginPath(); tctx.arc(px, py, 4 + rng() * 10, 0, Math.PI * 2); tctx.fill();
  }
  tctx.fillStyle = '#16120f';
  tctx.fillRect(MINE_OLD_W - wall, 0, wall, H);   // стена у двери (сама дверь рисуется отдельно)
  // подпорки у стен
  for (let x = wall + 90; x < W - wall; x += 150) {
    tctx.fillStyle = '#4a2e18';
    tctx.fillRect(x, wall + 4, 10, 20);
    tctx.fillRect(x - 6, wall + 4, 22, 5);
    const yb = x < MINE_OLD_W ? MINE_OLD_H : H;
    tctx.fillRect(x, yb - wall - 24, 10, 20);
    tctx.fillRect(x - 6, yb - wall - 9, 22, 5);
  }
  // рельсы вдоль центра
  tctx.fillStyle = '#5a5f66';
  tctx.fillRect(wall + 150, MINE_OLD_H / 2 - 3, W - wall * 2 - 200, 2);
  tctx.fillRect(wall + 150, MINE_OLD_H / 2 + 3, W - wall * 2 - 200, 2);
  // деревянная лестница у левой стены — выход наверх
  const ly0 = MINE_OLD_H / 2 - 60, ly1 = MINE_OLD_H / 2 + 60, lx0 = 84, lx1 = 116;
  tctx.fillStyle = '#7a4e26';
  tctx.fillRect(lx0, ly0, 4, ly1 - ly0);
  tctx.fillRect(lx1 - 4, ly0, 4, ly1 - ly0);
  for (let y = ly0 + 8; y < ly1; y += 14) tctx.fillRect(lx0, y, lx1 - lx0, 3);
  // порода там, где нет ни старой шахты, ни новой части
  tctx.fillStyle = '#0c0a08';
  tctx.fillRect(0, MINE_OLD_H, MINE_OLD_W - wall, H - MINE_OLD_H);
  tctx.fillStyle = '#16120f';
  tctx.fillRect(0, MINE_OLD_H - wall, MINE_OLD_W - wall, wall);
}
function enterMine() {
  if (!MINE.built) buildMine();
  const lists = surfLists();
  const stash = {};
  for (const k in lists) stash[k] = lists[k].splice(0, lists[k].length);
  surf = { W: WORLD_W, H: WORLD_H, obs: obstacles.splice(0, obstacles.length), stash };
  skeletons.push(...MINE.skeletons);
  WORLD_W = MINE.W; WORLD_H = MINE.H;
  obstacles.push(...MINE.obs);
  loc = 'mine';
  enterLocation(MINE.spawn.x, MINE.spawn.y, 'Вы вошли в шахту.');
}
function leaveMine() {
  MINE.obs = obstacles.splice(0, obstacles.length);   // сохраняем, что добыто
  const lists = surfLists();
  MINE.skeletons = skeletons.splice(0, skeletons.length);
  for (const k in lists) { lists[k].length = 0; lists[k].push(...surf.stash[k]); }
  obstacles.push(...surf.obs);
  WORLD_W = surf.W; WORLD_H = surf.H;
  loc = 'surface';
  surf = null;
  enterLocation(MINE.shaft.x, MINE.shaft.y, 'Вы вышли из шахты.');
}

function tryMineDoor() {
  if (loc !== 'mine' || !MINE.door || mineDoorOpen) return false;
  const d = MINE.door;
  if (Math.hypot(player.x - (d.x + d.w / 2), player.y - (d.y + d.h / 2)) > 70) return false;
  if (countOf('bone_key') < 1) { toast('Требуется костяной ключ'); return true; }
  mineDoorOpen = true;
  removeObRef(obstacles, MINE.door);
  toast('Дверь открыта костяным ключом.');
  saveGame();
  return true;
}
function drawMineDoor() {
  const d = MINE.door;
  ctx.fillStyle = mineDoorOpen ? '#1a1410' : '#6b4424';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.strokeStyle = '#3b2412'; ctx.lineWidth = 3;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
  if (!mineDoorOpen) {
    ctx.fillStyle = '#c9a34a';
    ctx.fillRect(d.x + d.w / 2 - 5, d.y + d.h / 2 - 6, 10, 14);
  }
}

function inMountain(x, y, pad) {
  return MOUNTAIN && x > MOUNTAIN.cx - 330 - pad && x < MOUNTAIN.cx + 330 + pad &&
         y > MOUNTAIN.cy - 310 - pad && y < MOUNTAIN.cy + 220 + pad;
}
function inHouseArea(x, y, pad) {
  return inMountain(x, y, pad) || inBuildingArea(HOUSE, x, y, pad) || inBuildingArea(SMITHY, x, y, pad) || inBuildingArea(COTTAGE, x, y, pad) || inBuildingArea(HOUSE2, x, y, pad) || inBuildingArea(HOUSE3, x, y, pad) || inBuildingArea(HUT, x, y, pad) || inBuildingArea(HALL, x, y, pad);
}

// мягкая тень: круговой радиальный градиент
function softShadow(x, y, rx, ry, peakAlpha) {
  tctx.save();
  tctx.translate(x, y);
  tctx.scale(1, ry / rx);
  const g = tctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  g.addColorStop(0,   `rgba(45, 55, 30, ${peakAlpha})`);
  g.addColorStop(0.6, `rgba(45, 55, 30, ${peakAlpha * 0.55})`);
  g.addColorStop(1,   'rgba(45, 55, 30, 0)');
  tctx.fillStyle = g;
  tctx.beginPath();
  tctx.arc(0, 0, rx, 0, Math.PI * 2);
  tctx.fill();
  tctx.restore();
}

// ---------- Земля: одно поле на обе локации ----------
// Трава, пятна, подстилка леса, травинки, цветы и камни считаются по мировым координатам
// (поверхность 0..GW, поляна GW..2GW), поэтому на стыке рисунок совпадает сам собой.
let GW = 0, GH = 0;
const GCELL = 256;
const G_CACHE = new Map();
const DUMMY_CTX = document.createElement('canvas').getContext('2d');   // старый проход травы пишет сюда и только тратит случайные числа
const G_PATCHES = ['#4a6b3c', '#3a5230', '#54753f', '#2f4626', '#5a7b45'];
const G_FLOWERS = ['#ffe066', '#ff8fab', '#f0f0f0', '#c084fc', '#ff6b6b'];
function gHash(i, j) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function eastPathY(t) { return WORLD_H * 0.5 + Math.sin(t * Math.PI * 2) * 140; }
function gPathY(x) { return x < GW ? pathY(x / GW) : eastPathY((x - GW) / GW); }
function gPathDist(x, y) {
  let d = Math.abs(y - gPathY(x));
  if (x < GW && y > BR_Y0) d = Math.min(d, Math.abs(x - branchX(y)));
  return d;
}
// лесная подстилка: полностью в лесу поверхности, на поляне плавно гаснет от левого края к центру
function gForestWeight(x, y) {
  if (y < FOREST.y0 - 30) return 0;
  if (x >= FOREST.x0 && x < GW) return 1;
  if (x >= GW && x < GW * 1.5) return 1 - (x - GW) / (GW * 0.5);
  return 0;
}
// пустыня: правая половина поляны; вес песка растёт плавно от 0 до 1 между 1.4 и 1.6 ширины поверхности
const G_SAND = ['#d9b77a', '#c9a464', '#e6c88e', '#b8924f'];
function gDesert(x) {
  const a = GW * 1.4, b = GW * 1.6;
  if (x <= a) return 0;
  if (x >= b) return 1;
  const t = (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}
// пальма в том же стиле, что и деревья: вид сверху, веер листьев от ствола, один раз в холст
function makePalmSprite(seed) {
  const rnd = mulberry32(seed);
  const R = 46;
  const size = Math.ceil(R * 2 + 24);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  const sg = g.createRadialGradient(cx + 8, cy + 8, 6, cx + 8, cy + 8, R * 1.1);
  sg.addColorStop(0, 'rgba(60, 40, 15, 0.32)');
  sg.addColorStop(1, 'rgba(60, 40, 15, 0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, size, size);
  const n = 9;
  const angles = [];
  for (let i = 0; i < n; i++) angles.push((i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3);
  const lens = angles.map(() => R * (0.78 + rnd() * 0.2));
  // сначала тёмный контур каждого листа, затем светлая заливка поверх
  const frond = (a, len, wid, col) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, -wid * 0.3);
    g.quadraticCurveTo(len * 0.5, -wid, len, 0);
    g.quadraticCurveTo(len * 0.5, wid, 0, wid * 0.3);
    g.closePath();
    g.fill();
    g.restore();
  };
  const pal = ['#2f5a24', '#3f6f2c', '#4f8236', '#5f9440'];
  angles.forEach((a, i) => frond(a, lens[i], 10, '#1f3d18'));
  angles.forEach((a, i) => frond(a, lens[i] * 0.94, 7.5, pal[i % pal.length]));
  // прожилки листьев
  g.strokeStyle = 'rgba(180, 220, 130, 0.35)';
  g.lineWidth = 1;
  angles.forEach((a, i) => {
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
    g.lineTo(cx + Math.cos(a) * lens[i] * 0.85, cy + Math.sin(a) * lens[i] * 0.85);
    g.stroke();
  });
  // ствол сверху: круг с кольцами
  g.fillStyle = '#1f3d18';
  g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8a6a3c';
  g.beginPath(); g.arc(cx, cy, 7.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5c4426';
  g.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * Math.PI * 2;
    g.beginPath(); g.arc(cx, cy, 3.5 + (k % 2) * 1.5, ang, ang + 0.9); g.stroke();
  }
  const hl = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx - R * 0.3, cy - R * 0.3, R * 0.7);
  hl.addColorStop(0, 'rgba(210, 240, 160, 0.35)');
  hl.addColorStop(1, 'rgba(210, 240, 160, 0)');
  g.fillStyle = hl;
  g.fillRect(0, 0, size, size);
  return { canvas: c, cx, cy };
}
function drawPalm(c) {
  if (!c.sprite) c.sprite = makePalmSprite(c.seed);
  ctx.drawImage(c.sprite.canvas, c.x - c.sprite.cx, c.y - c.sprite.cy);
}
function drawCactus(c) {
  if (c.palm) { drawPalm(c); return; }
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = 'rgba(60, 40, 15, 0.22)';
  ctx.beginPath(); ctx.ellipse(4, 6, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4f7a3a';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -30); ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(-10, -8); ctx.lineTo(-10, -20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(10, -14); ctx.lineTo(10, -26); ctx.stroke();
  ctx.strokeStyle = '#355a28';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-3, -30); ctx.lineTo(-3, 4); ctx.moveTo(3, -30); ctx.lineTo(3, 4); ctx.stroke();
  ctx.restore();
}
function gCell(i, j) {
  const key = i * 100003 + j;
  if (G_CACHE.has(key)) return G_CACHE.get(key);
  const r = mulberry32(gHash(i, j));
  const x0 = i * GCELL, y0 = j * GCELL;
  const c = { patches: [], forest: [], blades: [], flowers: [], rocks: [], grain: [], ripples: [] };
  for (let k = 0; k < 5; k++) {
    const px = x0 + r() * GCELL, py = y0 + r() * GCELL, rad = 40 + r() * 140, p = r();
    const dw = gDesert(px);
    const col = p < dw ? G_SAND[Math.floor((p / dw) * G_SAND.length)] : G_PATCHES[Math.floor(p * G_PATCHES.length)];
    c.patches.push({ x: px, y: py, rad, col });
  }
  for (let k = 0; k < 7; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL, rad = 60 + r() * 160, dark = r() < 0.5;
    const w = gForestWeight(x, y);
    if (r() < w) c.forest.push({ x, y, rad, dark, w });
  }
  for (let k = 0; k < 113; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL;
    const h = 3 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 0.9, light = r() < 0.5;
    if (gPathDist(x, y) < 42 || gDesert(x) > 0.5) continue;
    c.blades.push({ x, y, h, a, light });
  }
  for (let k = 0; k < 4; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL;
    const col = G_FLOWERS[Math.floor(r() * G_FLOWERS.length)], sz = 1.8 + r() * 1.2;
    if (r() < 0.9 && gPathDist(x, y) >= 55 && gDesert(x) <= 0.5) c.flowers.push({ x, y, col, sz });
  }
  for (let k = 0; k < 2; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL, size = 4 + r() * 12, seed = r() * 1e6;
    if (r() < 0.4 && gPathDist(x, y) <= 100 && gDesert(x) <= 0.5) c.rocks.push({ x, y, size, seed });
  }
  for (let k = 0; k < 70; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL, sz = 0.6 + r() * 1.4, tone = r();
    if (gDesert(x) > 0.3) c.grain.push({ x, y, sz, tone });
  }
  for (let k = 0; k < 4; k++) {
    const x = x0 + r() * GCELL, y = y0 + r() * GCELL, len = 10 + r() * 16, bend = (r() - 0.5) * 4;
    if (gDesert(x) > 0.3) c.ripples.push({ x, y, len, bend });
  }
  G_CACHE.set(key, c);
  return c;
}
// рисует землю холста cw x ch, левый край которого имеет мировую координату ox
function gPaintGround(ctx, ox, cw, ch, pathFn) {
  const prevT = tctx;
  tctx = ctx;
  const i0 = Math.floor((ox - 200) / GCELL), i1 = Math.floor((ox + cw + 200) / GCELL);
  const j0 = Math.floor(-200 / GCELL), j1 = Math.floor((ch + 200) / GCELL);
  const cells = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells.push(gCell(i, j));
  ctx.fillStyle = '#3b5631';
  ctx.fillRect(0, 0, cw, ch);
  ctx.save(); ctx.translate(-ox, 0);
  const dgr = ctx.createLinearGradient(GW * 1.4, 0, GW * 1.6, 0);
  dgr.addColorStop(0, 'rgba(214, 185, 130, 0)');
  dgr.addColorStop(1, 'rgba(214, 185, 130, 1)');
  ctx.fillStyle = dgr;
  ctx.fillRect(GW * 1.4, 0, GW * 2, ch);
  for (const c of cells) for (const p of c.patches) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.rad);
    g.addColorStop(0, p.col + 'cc');
    g.addColorStop(1, p.col + '00');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - p.rad, p.y - p.rad, p.rad * 2, p.rad * 2);
  }
  for (const c of cells) for (const f of c.forest) {
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.rad);
    g.addColorStop(0, f.dark ? 'rgba(28, 44, 22, 0.8)' : 'rgba(40, 58, 30, 0.7)');
    g.addColorStop(1, 'rgba(28, 44, 22, 0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = f.w;
    ctx.fillRect(f.x - f.rad, f.y - f.rad, f.rad * 2, f.rad * 2);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  pathFn();   // тропинка рисуется в координатах холста
  ctx.save(); ctx.translate(-ox, 0);
  ctx.lineWidth = 1;
  for (const c of cells) for (const b of c.blades) {
    ctx.strokeStyle = b.light ? 'rgba(96,140,72,0.55)' : 'rgba(38,64,28,0.55)';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(b.a) * b.h, b.y + Math.sin(b.a) * b.h);
    ctx.stroke();
  }
  for (const c of cells) for (const f of c.flowers) {
    ctx.fillStyle = f.col;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * f.sz * 0.8, f.y + Math.sin(a) * f.sz * 0.8, f.sz * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.sz * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of cells) for (const p of c.rocks) drawRock(p.x, p.y, p.size, mulberry32(p.seed));
  // пустыня: песчинки и волны ветра вместо размытых пятен
  for (const c of cells) for (const g of c.grain) {
    ctx.fillStyle = g.tone < 0.5 ? 'rgba(120, 88, 45, 0.38)' : 'rgba(255, 242, 205, 0.45)';
    ctx.fillRect(g.x, g.y, g.sz, g.sz);
  }
  for (const c of cells) for (const rp of c.ripples) {
    ctx.strokeStyle = 'rgba(150, 115, 65, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rp.x, rp.y);
    ctx.quadraticCurveTo(rp.x + rp.len / 2, rp.y + rp.bend, rp.x + rp.len, rp.y);
    ctx.stroke();
  }
  ctx.restore();
  tctx = prevT;
}
// виньетка и солнечный свет в общих координатах: на стыке локаций без затемнения
function gShade(ctx, ox, cw, ch) {
  const cx = GW - ox, W2 = GW * 2;
  const vg = ctx.createRadialGradient(cx, GH / 2, Math.min(W2, GH) * 0.40, cx, GH / 2, Math.max(W2, GH) * 0.80);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(22, 32, 18, 0.16)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, cw, ch);
  const sx = GW * 0.25 - ox, sy = GH * 0.25;
  const sun = ctx.createRadialGradient(sx, sy, Math.min(GW, GH) * 0.10, sx, sy, Math.max(GW, GH) * 0.85);
  sun.addColorStop(0, 'rgba(255, 248, 210, 0.20)');
  sun.addColorStop(0.45, 'rgba(255, 240, 195, 0.07)');
  sun.addColorStop(1, 'rgba(255, 235, 180, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, cw, ch);
}
// дерево ставится, только если его крона не лезет в уже стоящие
function treeSpotFree(x, y, r) {
  for (const t of trees) if (Math.hypot(t.x - x, t.y - y) < (t.r + r) * 0.95) return false;
  return true;
}

function generateTerrain() {
  GW = WORLD_W; GH = WORLD_H; G_CACHE.clear();
  FOREST = { x0: WORLD_W * 0.6, y0: WORLD_H * 0.55, x1: WORLD_W - 40, y1: WORLD_H - 40 };
  WOLF_HOME = { x: WORLD_W - 1400, y: WORLD_H - 1200 };
  placeWolfPack();
  BR_X0 = Math.round(WORLD_W * 0.5);
  BR_Y0 = pathY(0.5);
  const terrainScale = 0.5;
  terrainCanvas.width = Math.ceil(WORLD_W * terrainScale);
  terrainCanvas.height = Math.ceil(WORLD_H * terrainScale);
  tctx.setTransform(terrainScale, 0, 0, terrainScale, 0, 0);
  obstacles.length = 0;
  const rng = mulberry32(20240101);
  placeHouse();
  placeSmithy();
  placeCottage();
  placeHouse2();
  placeHouse3();
  placeHut();
  placeHall();
  placeMountain();

  // старые шаги 1–6 только тратят случайные числа (расстановка объектов не меняется)
  const realT = tctx;
  tctx = DUMMY_CTX;
  // 1. База
  tctx.fillStyle = '#3b5631';
  tctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // 2. Пятна травы
  const patches = ['#4a6b3c', '#3a5230', '#54753f', '#2f4626', '#5a7b45'];
  for (let i = 0; i < 400 * MAP_SCALE * MAP_SCALE; i++) {
    const x = rng() * WORLD_W, y = rng() * WORLD_H;
    const r = 40 + rng() * 140;
    const c = patches[Math.floor(rng() * patches.length)];
    const g = tctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c + 'cc');
    g.addColorStop(1, c + '00');
    tctx.fillStyle = g;
    tctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 2b. Лесная подстилка: тёмные пятна только в лесу
  for (let i = 0; i < 300 * MAP_SCALE * MAP_SCALE / 3; i++) {
    const x = FOREST.x0 + rng() * (FOREST.x1 - FOREST.x0);
    const y = FOREST.y0 + rng() * (FOREST.y1 - FOREST.y0);
    const r = 60 + rng() * 160;
    const g = tctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() < 0.5 ? 'rgba(28, 44, 22, 0.8)' : 'rgba(40, 58, 30, 0.7)');
    g.addColorStop(1, 'rgba(28, 44, 22, 0)');
    tctx.fillStyle = g;
    tctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 3. Тропинка
  drawPath(rng);

  // 4. Травинки
  for (let i = 0; i < 9000 * MAP_SCALE * MAP_SCALE; i++) {
    const x = rng() * WORLD_W, y = rng() * WORLD_H;
    if (distToPath(x, y) < 42 || inHouseArea(x, y, 0)) continue;
    const h = 3 + rng() * 5;
    const a = -Math.PI / 2 + (rng() - 0.5) * 0.9;
    tctx.strokeStyle = rng() < 0.5 ? 'rgba(96,140,72,0.55)' : 'rgba(38,64,28,0.55)';
    tctx.lineWidth = 1;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + Math.cos(a) * h, y + Math.sin(a) * h);
    tctx.stroke();
  }

  // 5. Цветы
  const flowerColors = ['#ffe066', '#ff8fab', '#f0f0f0', '#c084fc', '#ff6b6b'];
  for (let i = 0; i < 280 * MAP_SCALE * MAP_SCALE; i++) {
    const x = rng() * WORLD_W, y = rng() * WORLD_H;
    if (distToPath(x, y) < 55 || inHouseArea(x, y, 0)) continue;
    const c = flowerColors[Math.floor(rng() * flowerColors.length)];
    const s = 1.8 + rng() * 1.2;
    tctx.fillStyle = c;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      tctx.beginPath();
      tctx.arc(x + Math.cos(a) * s * 0.8, y + Math.sin(a) * s * 0.8, s * 0.7, 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.fillStyle = '#ffd166';
    tctx.beginPath();
    tctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
    tctx.fill();
  }

  // 6. Мелкие камни
  for (let i = 0; i < 80 * MAP_SCALE * MAP_SCALE; i++) {
    const x = rng() * WORLD_W, y = rng() * WORLD_H;
    if (distToPath(x, y) > 100 || inHouseArea(x, y, 0)) continue;
    drawRock(x, y, 4 + rng() * 12, rng);
  }

  tctx = realT;
  gPaintGround(tctx, 0, GW, GH, () => drawPath(mulberry32(777)));
  // 7. Валуны (solid)
  for (let i = 0; i < 25 * MAP_SCALE * MAP_SCALE; i++) {
    const x = 120 + rng() * (WORLD_W - 240);
    const y = 120 + rng() * (WORLD_H - 240);
    if (distToPath(x, y) < 90 || inHouseArea(x, y, 30)) continue;
    const r = 14 + rng() * 16;
    drawRock(x, y, r, rng);
    obstacles.push({ t: 'c', x, y, r: r * 0.85 });
  }

  // 8. Кусты
  for (let i = 0; i < 50 * MAP_SCALE * MAP_SCALE; i++) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    if (distToPath(x, y) < 80 || inHouseArea(x, y, 0)) continue;
    drawGroundBush(x, y, 14 + rng() * 16, rng);
  }

  // 9. Деревья (рубятся и растут заново)
  trees.length = 0;
  for (let i = 0; i < 30 * MAP_SCALE * MAP_SCALE; i++) {
    let x, y;
    if (rng() < 0.5) {
      x = rng() < 0.5 ? 30 + rng() * 220 : WORLD_W - 250 + rng() * 220;
      y = 50 + rng() * (WORLD_H - 100);
    } else {
      x = 60 + rng() * (WORLD_W - 120);
      y = rng() < 0.5 ? 30 + rng() * 220 : WORLD_H - 250 + rng() * 220;
    }
    if (distToPath(x, y) < 120 || inHouseArea(x, y, 20)) continue;
    if (x < 60 || x > WORLD_W - 60 || y < 60 || y > WORLD_H - 60) continue;
    const base = 28 + rng() * 18;
    const roll = rng();
    const kind = roll < 0.35 ? 'birch' : roll < 0.75 ? 'pine' : 'oak';
    const tree = makeTree(x, y, kind, base, 777 + i * 31);
    if (!treeSpotFree(x, y, tree.r)) continue;
    trees.push(tree);
    obstacles.push(tree.obs);
  }

  // 9a. Лес: густые деревья в правом нижнем углу
  for (let i = 0; i < 550; i++) {
    const x = FOREST.x0 + 20 + rng() * (FOREST.x1 - FOREST.x0 - 40);
    const y = FOREST.y0 + 20 + rng() * (FOREST.y1 - FOREST.y0 - 40);
    if (distToPath(x, y) < 120 || inHouseArea(x, y, 20)) continue;
    const roll = rng();
    const kind = roll < 0.25 ? 'birch' : roll < 0.7 ? 'pine' : 'oak';
    const tree = makeTree(x, y, kind, 30 + rng() * 22, 9000 + i * 31);
    if (!treeSpotFree(x, y, tree.r)) continue;
    trees.push(tree);
    obstacles.push(tree.obs);
  }

  // 9b. Кусты с ягодами и россыпь камней: отдельный генератор, чтобы не сдвигать остальные объекты
  {
    const prng = mulberry32(777);
    bushes.length = 0; stones.length = 0;
    const blocked = (x, y, pad) => obstacles.some(o => o.t === 'c'
      ? Math.hypot(x - o.x, y - o.y) < o.r + pad
      : x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad);
    let tries = 0;
    while (bushes.length < 60 && tries++ < 40000) {
      const x = 80 + prng() * (WORLD_W - 160), y = 80 + prng() * (WORLD_H - 160);
      if (distToPath(x, y) < 60 || inHouseArea(x, y, 40) || blocked(x, y, 26)) continue;
      bushes.push({ x, y, r: 14, berries: 3, regrowT: 0 });
      obstacles.push({ t: 'c', x, y, r: 14 });
    }
    tries = 0;
    while (stones.length < 100 && tries++ < 40000) {
      const x = 80 + prng() * (WORLD_W - 160), y = 80 + prng() * (WORLD_H - 160);
      if (distToPath(x, y) < 40 || inHouseArea(x, y, 20) || blocked(x, y, 20)) continue;
      stones.push({ x, y, t: 0, bob: prng() * 6, rot: prng() * 3, taken: false, idx: stones.length });
    }
  }

  // 9c. Хлопок: растёт на лугу, собирается как ягоды (отдельный генератор, остальной мир не сдвигается)
  {
    const prng = mulberry32(9911);
    cottons.length = 0;
    let tries = 0;
    while (cottons.length < 36 && tries++ < 40000) {
      const x = 80 + prng() * (WORLD_W - 160), y = 80 + prng() * (WORLD_H - 160);
      if (distToPath(x, y) < 50 || inHouseArea(x, y, 40) || obstacles.some(o => o.t === 'c'
        ? Math.hypot(x - o.x, y - o.y) < o.r + 22
        : x > o.x - 22 && x < o.x + o.w + 22 && y > o.y - 22 && y < o.y + o.h + 22)) continue;
      if (cottons.some(c => Math.hypot(c.x - x, c.y - y) < 40)) continue;
      cottons.push({ x, y, puffs: 3, regrowT: 0, sway: prng() * 6 });
    }
  }

  // 10a. Гора с пещерой и шахтой
  drawMountain(rng);

  // 10. Домик и дровосек
  drawHouse(rng);
  drawHouse(rng, SMITHY);
  softShadow(COTTAGE.hx + 75, COTTAGE.hy + 184, 96, 14, 0.25);
  warpBuilding(drawCottage, rng, COTTAGE, COTTAGE_W, COTTAGE_H, 0.12);
  softShadow(HALL.hx + 180, HALL.hy + 272, 200, 22, 0.22);
  warpBuilding(drawHall, rng, HALL, HALL_W, HALL_H, 0.12);
  drawCabin(rng, HOUSE2);
  drawCabin(rng, HOUSE3);
  drawHut(rng, HUT);
  placeRuins(rng);
  placeArena(rng);
  placeBoss();
  placeVillagers();
  placeElder();
  placeScarf();
  placeLumberjack();
  placeBlacksmith();
  placeCampfire();
  placeTeleStatue('surface');
  placeSkeletons();
  placeDecor();

  // 11–12. Виньетка и солнце: общие для обеих локаций
  gShade(tctx, 0, GW, GH);
}

// ---------- Домик ----------
// Локальные координаты: (0,0) — левый верхний угол домика, размер 193 x 225.
const HOUSE_SHADOW = { ox: 14, oy: 18, blur: 18, color: 'rgba(30, 40, 20, 0.45)' };

const HOUSE_OUTLINE = [[97, 0], [193, 54], [193, 191], [181, 225], [12, 225], [0, 191], [0, 54]];
const WALL          = [[2, 191], [97, 145], [191, 191], [181, 225], [12, 225]];
const ROOF_L        = [[97, 0], [0, 54], [0, 191], [97, 145]];
const ROOF_R        = [[97, 0], [193, 54], [193, 191], [97, 145]];

function drawHouse(rng, B = HOUSE) {
  const smithy = B.kind === 'smithy';
  // перевёрнутый дом рисуем в системе координат, отражённой по вертикали
  const flip = false;
  const ox = flip ? 0 : B.hx, oy = flip ? 0 : B.hy;
  tctx.save();
  if (flip) {
    tctx.translate(B.hx, B.hy + B.h);
    tctx.scale(1, -1);
  }

  const R = (x, y, w, h, c) => { tctx.fillStyle = c; tctx.fillRect(ox + x, oy + y, w, h); };
  const poly = pts => {
    tctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i) tctx.lineTo(ox + x, oy + y);
      else tctx.moveTo(ox + x, oy + y);
    });
    tctx.closePath();
  };
  const cast = pts => {
    tctx.save();
    tctx.shadowColor = HOUSE_SHADOW.color;
    tctx.shadowBlur = HOUSE_SHADOW.blur;
    tctx.shadowOffsetX = HOUSE_SHADOW.ox;
    tctx.shadowOffsetY = HOUSE_SHADOW.oy;
    tctx.fillStyle = '#000';
    poly(pts);
    tctx.fill();
    tctx.restore();
  };
  const line = (x1, y1, x2, y2, color, lw) => {
    tctx.strokeStyle = color;
    tctx.lineWidth = lw;
    tctx.beginPath();
    tctx.moveTo(ox + x1, oy + y1);
    tctx.lineTo(ox + x2, oy + y2);
    tctx.stroke();
  };

  // колизии: нижняя часть и верхний конёк (у перевёрнутого — наоборот)
  if (flip) {
    obstacles.push({ t: 'r', x: B.hx, y: B.hy, w: 193, h: 171 });
    obstacles.push({ t: 'r', x: B.hx + 40, y: B.hy + 171, w: 113, h: 54 });
  } else {
    obstacles.push({ t: 'r', x: ox, y: oy + 54, w: 193, h: 171 });
    obstacles.push({ t: 'r', x: ox + 40, y: oy, w: 113, h: 54 });
  }

  // 1. Общая тень
  cast(HOUSE_OUTLINE);

  // 2. Стена с досками
  tctx.save();
  poly(WALL);
  tctx.clip();
  if (smithy) {
    // каменная кладка
    R(0, 140, 200, 90, '#5f5a55');
    for (let y = 140, row = 0; y < 226; y += 12, row++) {
      for (let x = (row % 2 ? -14 : 0); x < 200; x += 28) {
        R(x + 1, y + 1, 26, 10, rng() < 0.5 ? '#7d776f' : '#6a645d');
        R(x, y, 28, 1, 'rgba(30, 28, 25, 0.5)');
      }
    }
    R(0, 219, 200, 8, 'rgba(20, 18, 16, 0.4)');
  } else {
    R(0, 140, 200, 90, '#8a5628');
    for (let y = 146; y < 226; y += 7) {
      R(0, y, 200, 7, rng() < 0.5 ? '#915d2e' : '#84522a');
      R(0, y, 200, 1, 'rgba(40, 22, 8, 0.5)');
      R(0, y + 1, 200, 1, 'rgba(255, 210, 150, 0.07)');
    }
    R(0, 186, 9, 44, '#6e4420');
    R(184, 186, 9, 44, '#6e4420');
    R(0, 219, 200, 8, 'rgba(30, 18, 8, 0.35)');
  }
  tctx.restore();

  // 3. Свечение от окна
  const glow = tctx.createRadialGradient(ox + 125, oy + 193, 2, ox + 125, oy + 193, 40);
  glow.addColorStop(0, 'rgba(255, 200, 110, 0.28)');
  glow.addColorStop(1, 'rgba(255, 200, 110, 0)');
  tctx.fillStyle = glow;
  tctx.fillRect(ox + 85, oy + 153, 80, 80);

  // 4. Дверь
  R(40, 178, 43, 47, '#4a2c14');
  R(44, 182, 35, 43, '#6b4224');
  for (let x = 47; x < 79; x += 6) {
    R(x, 182, 1, 43, 'rgba(30, 16, 6, 0.55)');
  }
  R(44, 182, 35, 2, '#7d4e2a');
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 75.5, oy + 202, 2, 0, Math.PI * 2); tctx.fill();
  tctx.strokeStyle = '#4a2c14'; tctx.lineWidth = 0.8; tctx.stroke();

  // 5. Окно
  R(107, 176, 36, 34, '#4a2c14');
  const panes = [[110, 179], [126, 179], [110, 194], [126, 194]];
  for (const [px, py] of panes) {
    const g = tctx.createLinearGradient(ox + px, oy + py, ox + px + 14, oy + py + 13);
    g.addColorStop(0, '#ffe08a');
    g.addColorStop(1, '#f2a33a');
    tctx.fillStyle = g;
    tctx.fillRect(ox + px, oy + py, 14, 13);
    tctx.fillStyle = 'rgba(255, 255, 240, 0.55)';
    tctx.fillRect(ox + px + 2, oy + py + 2, 4, 1.5);
  }

  // 6. Крыша
  tctx.save();
  poly(ROOF_L);
  tctx.fillStyle = smithy ? '#3a3d44' : '#3b2a1f';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 - 97 * 3, y + 54 * 3, 'rgba(15, 8, 4, 0.55)', 1.2);
    line(97, y + 2, 97 - 97 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.07)', 1);
  }
  tctx.restore();

  tctx.save();
  poly(ROOF_R);
  tctx.fillStyle = smithy ? '#2a2d33' : '#2b1f17';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 + 96 * 3, y + 54 * 3, 'rgba(10, 5, 2, 0.6)', 1.2);
    line(97, y + 2, 97 + 96 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.05)', 1);
  }
  tctx.restore();

  tctx.strokeStyle = '#1a100c';
  tctx.lineWidth = 1.5;
  poly(ROOF_L); tctx.stroke();
  poly(ROOF_R); tctx.stroke();
  line(97, 0, 97, 145, '#1c120c', 2);
  line(0, 191, 97, 145, '#1a100a', 3);
  line(97, 145, 193, 191, '#1a100a', 3);

  // 7. Труба
  cast([[140, 50], [166, 50], [166, 74], [140, 74]]);
  R(140, 50, 26, 24, '#4b5058');
  R(140, 50, 26, 3, '#6b7179');
  R(146, 55, 14, 12, '#1e2024');
  tctx.fillStyle = '#3e434a';
  poly([[142, 74], [164, 74], [161, 101], [145, 101]]);
  tctx.fill();
  tctx.fillStyle = '#50565e';
  poly([[142, 74], [146, 74], [146, 101], [145, 101]]);
  tctx.fill();
  if (smithy) {                                  // жар горна над трубой
    const fire = tctx.createRadialGradient(ox + 153, oy + 52, 1, ox + 153, oy + 52, 22);
    fire.addColorStop(0, 'rgba(255, 150, 60, 0.55)');
    fire.addColorStop(1, 'rgba(255, 120, 40, 0)');
    tctx.fillStyle = fire;
    tctx.fillRect(ox + 125, oy + 25, 56, 52);
  }
  tctx.restore();
}

// ---------- Гора и вход в пещеру ----------
function drawMountain(rng) {
  const { cx, cy, cave } = MOUNTAIN;
  const P = (pts) => {
    tctx.beginPath();
    pts.forEach(([x, y], i) => (i ? tctx.lineTo(cx + x, cy + y) : tctx.moveTo(cx + x, cy + y)));
    tctx.closePath();
  };
  // мягкая тень у подножия, смещена вправо-вниз
  softShadow(cx + 60, cy + 215, 360, 60, 0.32);

  // общий силуэт: тёмная грань справа
  P(MTN_SILHOUETTE);
  tctx.fillStyle = '#4f555c'; tctx.fill();

  // освещённая левая грань: от вершины вниз к центру подошвы
  P([[0, -300], [-70, -200], [-120, -95], [-160, -150], [-215, 25], [-285, 80], [-310, 200],
     [-40, 200], [-10, 40], [-40, -80]]);
  tctx.fillStyle = '#868d95'; tctx.fill();

  // пласты породы: тонкие полосы по склону, обрезаны силуэтом
  tctx.save();
  P(MTN_SILHOUETTE); tctx.clip();
  for (let y = -150; y < 200; y += 34) {
    const off = rng() * 20;
    tctx.strokeStyle = 'rgba(40, 44, 50, 0.45)';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(cx - 330, cy + y + off);
    tctx.lineTo(cx + 330, cy + y + off + 18);
    tctx.stroke();
    tctx.strokeStyle = 'rgba(210, 216, 222, 0.22)';
    tctx.lineWidth = 1;
    tctx.beginPath();
    tctx.moveTo(cx - 330, cy + y + off + 3);
    tctx.lineTo(cx + 330, cy + y + off + 21);
    tctx.stroke();
  }
  // тёмные трещины в тени правой грани
  tctx.strokeStyle = 'rgba(25, 28, 32, 0.6)';
  tctx.lineWidth = 2;
  for (const [x1, y1, x2, y2] of [[80, -200, 120, -60], [150, -120, 190, 10], [200, -20, 240, 120], [-60, 20, -90, 150], [-180, -20, -150, 60]]) {
    tctx.beginPath(); tctx.moveTo(cx + x1, cy + y1); tctx.lineTo(cx + x2, cy + y2); tctx.stroke();
  }
  // подножие: осыпь из камней
  tctx.fillStyle = 'rgba(70, 74, 80, 0.85)';
  tctx.fillRect(cx - 340, cy + 176, 680, 36);
  for (let i = 0; i < 90; i++) {
    const x = cx - 330 + rng() * 660, y = cy + 180 + rng() * 30;
    tctx.fillStyle = rng() < 0.5 ? '#6e737a' : '#8a9097';
    tctx.beginPath(); tctx.ellipse(x, y, 2 + rng() * 4, 1.5 + rng() * 2.5, rng() * 3, 0, Math.PI * 2); tctx.fill();
  }
  tctx.restore();

  // снежная шапка с рваным нижним краем
  P([[-80, -190], [-55, -212], [-20, -250], [0, -300], [30, -258], [60, -226], [78, -214],
     [58, -204], [36, -222], [18, -206], [4, -226], [-14, -204], [-34, -224], [-54, -196]]);
  tctx.fillStyle = '#eef2f5'; tctx.fill();
  P([[-80, -190], [-55, -212], [-20, -250], [0, -300], [-14, -250], [-26, -208], [-54, -196]]);
  tctx.fillStyle = 'rgba(190, 200, 210, 0.9)'; tctx.fill();

  // контур силуэта
  tctx.strokeStyle = '#2f3338'; tctx.lineWidth = 2; tctx.lineJoin = 'round';
  P(MTN_SILHOUETTE); tctx.stroke();

  // вход в пещеру у подножия: каменная арка и тёмный проём
  const kx = cave.x, ky = cave.y;
  tctx.fillStyle = '#4e5259';
  tctx.beginPath(); tctx.ellipse(kx, ky + 6, 58, 24, 0, 0, Math.PI * 2); tctx.fill();
  tctx.fillStyle = '#9a9fa6';
  tctx.beginPath();
  tctx.moveTo(kx - 42, ky + 12); tctx.lineTo(kx - 42, ky - 6);
  tctx.arc(kx, ky - 6, 42, Math.PI, 0);
  tctx.lineTo(kx + 42, ky + 12); tctx.closePath(); tctx.fill();
  const inner = tctx.createRadialGradient(kx, ky, 4, kx, ky, 34);
  inner.addColorStop(0, '#040302');
  inner.addColorStop(1, '#2b2219');
  tctx.fillStyle = inner;
  tctx.beginPath();
  tctx.moveTo(kx - 30, ky + 12); tctx.lineTo(kx - 30, ky - 4);
  tctx.arc(kx, ky - 4, 30, Math.PI, 0);
  tctx.lineTo(kx + 30, ky + 12); tctx.closePath(); tctx.fill();
  for (const [dx, dy, r] of [[-54, 14, 8], [50, 12, 6], [-38, 26, 6], [44, 28, 7]]) {
    tctx.fillStyle = '#6e737a';
    tctx.beginPath(); tctx.arc(kx + dx, ky + dy, r, 0, Math.PI * 2); tctx.fill();
  }
  // тропа к входу
  tctx.fillStyle = '#7d6545';
  tctx.beginPath(); tctx.ellipse(kx, ky + 46, 44, 12, 0, 0, Math.PI * 2); tctx.fill();
  // табличка на арке пещеры — это и есть вход в шахту
  tctx.fillStyle = '#c9a25c';
  tctx.fillRect(kx - 22, ky - 58, 44, 12);
  tctx.fillStyle = '#2b1f14';
  tctx.font = '700 9px Georgia, serif';
  tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
  tctx.fillText('Шахта', kx, ky - 52);
  tctx.textAlign = 'start';
}

// ---------- Главное здание (управа) ----------
// Локальные координаты: (0,0) — левый верхний угол основного корпуса, ширина 360, высота 280; башенка выше на 86
const HALL_W = 360, HALL_H = 280;
function placeHall() {
  const hx = BR_X0 - 1050;
  let minPath = Infinity;
  for (let x = hx - 60; x <= hx + HALL_W + 60; x += 8) {
    minPath = Math.min(minPath, pathY(x / WORLD_W));
  }
  const hy = Math.max(160, Math.round(minPath - 80 - HALL_H));
  HALL = { hx, hy, w: HALL_W, h: HALL_H, kind: 'hall' };
}
function drawHall(rng, B) {
  const ox = B.hx, oy = B.hy;
  const R = (x, y, w, h, c) => { tctx.fillStyle = c; tctx.fillRect(ox + x, oy + y, w, h); };
  const poly = pts => {
    tctx.beginPath();
    pts.forEach(([x, y], i) => (i ? tctx.lineTo(ox + x, oy + y) : tctx.moveTo(ox + x, oy + y)));
    tctx.closePath();
  };
  const line = (x1, y1, x2, y2, color, lw) => {
    tctx.strokeStyle = color; tctx.lineWidth = lw;
    tctx.beginPath(); tctx.moveTo(ox + x1, oy + y1); tctx.lineTo(ox + x2, oy + y2); tctx.stroke();
  };
  const glow = (x, y, r, a) => {
    const g = tctx.createRadialGradient(ox + x, oy + y, 1, ox + x, oy + y, r);
    g.addColorStop(0, `rgba(255, 200, 110, ${a})`);
    g.addColorStop(1, 'rgba(255, 200, 110, 0)');
    tctx.fillStyle = g;
    tctx.fillRect(ox + x - r, oy + y - r, r * 2, r * 2);
  };
  // коллизии: корпус и башенка
  obstacles.push({ t: 'r', x: ox, y: oy + 118, w: HALL_W, h: 132 });
  obstacles.push({ t: 'r', x: ox + 70, y: oy + 6, w: 220, h: 112 });

  // тень: фигура за кадром, видна только мягкая тень
  tctx.save();
  tctx.shadowColor = 'rgba(30, 40, 20, 0.45)'; tctx.shadowBlur = 26;
  tctx.shadowOffsetX = 18 + 5000; tctx.shadowOffsetY = 22;
  tctx.translate(-5000, 0);
  tctx.fillStyle = '#000';
  poly([[-14, 122], [180, -6], [374, 122], [374, 280], [-14, 280]]); tctx.fill();
  tctx.restore();

  // стены: побелка в каркасе из тёмных балок
  tctx.save();
  poly([[0, 118], [360, 118], [360, 250], [0, 250]]); tctx.clip();
  R(0, 118, 360, 132, '#e9dfc7');
  for (let i = 0; i < 26; i++) {
    tctx.fillStyle = 'rgba(160, 140, 110, 0.10)';
    tctx.beginPath(); tctx.arc(ox + rng() * 360, oy + 124 + rng() * 120, 4 + rng() * 9, 0, Math.PI * 2); tctx.fill();
  }
  for (let x = 0; x <= 360; x += 60) R(x, 118, 7, 132, '#4a2e18');
  R(0, 118, 360, 7, '#4a2e18');
  R(0, 176, 360, 6, '#4a2e18');
  R(0, 242, 360, 7, '#4a2e18');
  // раскосы в простенках
  for (const x0 of [7, 127, 247]) {
    line(x0, 124, x0 + 46, 170, '#4a2e18', 3);
    line(x0 + 46, 124, x0, 170, '#4a2e18', 3);
  }
  tctx.restore();

  // фундамент из камня
  tctx.save();
  poly([[-4, 248], [364, 248], [364, 280], [-4, 280]]); tctx.clip();
  R(-4, 248, 368, 32, '#7d776d');
  for (let y = 250, row = 0; y < 280; y += 10, row++) {
    for (let x = (row % 2 ? -15 : 0); x < 364; x += 30) {
      R(x + 1, y + 1, 28, 8, rng() < 0.5 ? '#8a847a' : '#726c62');
      R(x, y, 30, 1, 'rgba(30, 28, 25, 0.5)');
    }
  }
  tctx.restore();

  // окна: два ряда, тёплый свет и цветочные ящики
  const win = (x, y, w, h) => {
    R(x - 3, y - 3, w + 6, h + 6, '#4a2e18');
    R(x, y, w, h, '#ffd98a');
    R(x + w / 2 - 1, y, 2, h, '#4a2e18');
    R(x, y + h * 0.45, w, 2, '#4a2e18');
    glow(x + w / 2, y + h / 2, 34, 0.3);
  };
  for (const x of [30, 92, 236, 298]) win(x, 138, 36, 34);
  for (const x of [30, 92, 236, 298]) {
    win(x, 190, 36, 42);
    R(x - 5, 233, 46, 5, '#6b4424');
    for (let k = 0; k < 7; k++) {
      tctx.fillStyle = ['#ff8fab', '#ffd166', '#ffffff'][k % 3];
      tctx.beginPath(); tctx.arc(ox + x - 2 + k * 6.5, oy + 232, 2.2, 0, Math.PI * 2); tctx.fill();
    }
  }

  // портик: колонны, фронтон с табличкой
  for (const cx of [148, 204]) {
    R(cx, 176, 10, 74, '#f1ead8');
    R(cx + 7, 176, 3, 74, '#c9bfa6');
    R(cx - 3, 172, 16, 5, '#f1ead8');
    R(cx - 3, 248, 16, 4, '#c9bfa6');
  }
  tctx.fillStyle = '#e6dcc4';
  poly([[136, 178], [180, 146], [224, 178]]); tctx.fill();
  tctx.strokeStyle = '#4a2e18'; tctx.lineWidth = 2;
  poly([[136, 178], [180, 146], [224, 178]]); tctx.stroke();
  R(160, 158, 40, 13, '#4a2e18');
  tctx.fillStyle = '#ffd98a';
  tctx.font = '600 10px Georgia, serif';
  tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
  tctx.fillText('Управа', ox + 180, oy + 165);
  R(136, 172, 88, 5, '#4a4f5a');

  // двойная дверь с кольцами и фонари по бокам
  R(160, 200, 40, 50, '#3e2817');
  R(162, 202, 17, 48, '#7a4d2a');
  R(181, 202, 17, 48, '#7a4d2a');
  for (let x = 165; x < 178; x += 4) R(x, 202, 1, 48, 'rgba(30, 16, 6, 0.5)');
  for (let x = 184; x < 197; x += 4) R(x, 202, 1, 48, 'rgba(30, 16, 6, 0.5)');
  tctx.fillStyle = '#c9c9c9';
  for (const cx of [176, 184]) { tctx.beginPath(); tctx.arc(ox + cx, oy + 226, 1.6, 0, Math.PI * 2); tctx.fill(); }
  for (const lx of [136, 216]) {
    R(lx, 200, 6, 12, '#3c2716');
    glow(lx + 3, 206, 22, 0.45);
    tctx.fillStyle = '#ffd98a';
    tctx.beginPath(); tctx.arc(ox + lx + 3, oy + 205, 2.2, 0, Math.PI * 2); tctx.fill();
  }

  // ступени
  R(128, 250, 104, 5, '#8d8577');
  R(120, 255, 120, 5, '#7d776d');
  R(112, 260, 136, 5, '#6d675d');

  // труба
  R(300, 40, 22, 74, '#7d776d');
  R(296, 36, 30, 6, '#4a4f5a');
  for (let y = 44; y < 112; y += 10) R(300, y, 22, 1, 'rgba(30, 28, 25, 0.4)');

  // крыша: два ската, горизонтальные ряды гонта
  tctx.save();
  poly([[-14, 122], [180, -6], [180, 122]]); tctx.fillStyle = '#4a4f5a'; tctx.fill(); tctx.clip();
  for (let y = 4; y < 122; y += 9) line(-20, y, 380, y, 'rgba(15, 18, 24, 0.55)', 1.3);
  tctx.restore();
  tctx.save();
  poly([[180, -6], [374, 122], [180, 122]]); tctx.fillStyle = '#3d424c'; tctx.fill(); tctx.clip();
  for (let y = 4; y < 122; y += 9) line(-20, y, 380, y, 'rgba(10, 12, 16, 0.6)', 1.3);
  tctx.restore();
  tctx.strokeStyle = '#1c1f26'; tctx.lineWidth = 1.5; tctx.lineJoin = 'round';
  poly([[-14, 122], [180, -6], [374, 122]]); tctx.stroke();
  R(-14, 120, 388, 6, 'rgba(0, 0, 0, 0.35)');

  // башенка с колоколом и флагом
  R(164, -40, 32, 36, '#e6dcc4');
  R(164, -40, 32, 4, '#4a2e18');
  R(158, -44, 44, 5, '#4a4f5a');
  tctx.fillStyle = '#2b2f38';
  poly([[156, -44], [180, -70], [204, -44]]); tctx.fill();
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 180, oy - 22, 5, 0, Math.PI * 2); tctx.fill();
  R(178, -22, 4, 3, '#8a6a2a');
  line(180, -70, 180, -94, '#3c2716', 2);
  tctx.fillStyle = '#b5352b';
  poly([[180, -94], [202, -88], [180, -82]]); tctx.fill();
}

// постройку рисуем в спрайт, а потом выкладываем построчно с сужением к низу: получается объёмный ракурс
function warpBuilding(fn, rng, B, W, H, taper, padTop = 110) {
  const padX = 70, padB = 50;
  const SW = W + padX * 2, SH = H + padTop + padB;
  const spr = document.createElement('canvas');
  spr.width = SW; spr.height = SH;
  const sctx = spr.getContext('2d');
  const B2 = { hx: padX, hy: padTop, w: B.w, h: B.h, kind: B.kind };
  const mainCtx = tctx;
  const n0 = obstacles.length;
  tctx = sctx;
  try { fn(rng, B2); } finally { tctx = mainCtx; }
  // коллизии, добавленные функцией, переносим из системы спрайта в мир
  for (let i = n0; i < obstacles.length; i++) {
    obstacles[i].x += B.hx - padX;
    obstacles[i].y += B.hy - padTop;
  }
  for (let r = 0; r < SH; r++) {
    const t = Math.min(1, Math.max(0, (r - padTop) / H));
    const f = 1 - taper * t;
    const dw = SW * f;
    tctx.drawImage(spr, 0, r, SW, 1, B.hx - padX + (SW - dw) / 2, B.hy - padTop + r, dw, 1);
  }
}

function drawPath(rng, yFn = pathY, branch = true) {
  const step = 3;
  const pts = [];
  for (let x = 0; x <= WORLD_W; x += step) pts.push({ x, y: yFn(x / WORLD_W) });
  if (branch) for (let y = BR_Y0; y <= WORLD_H + 40; y += step) pts.push({ x: branchX(y), y });

  for (const p of pts) {
    softShadow(p.x, p.y + 5, 52, 46, 0.20);
  }
  tctx.fillStyle = '#5e4d30';
  for (const p of pts) {
    tctx.beginPath();
    tctx.arc(p.x, p.y, 44, 0, Math.PI * 2);
    tctx.fill();
  }
  tctx.fillStyle = '#7d6545';
  for (const p of pts) {
    tctx.beginPath();
    tctx.arc(p.x, p.y, 38, 0, Math.PI * 2);
    tctx.fill();
  }
  tctx.fillStyle = '#8f7654';
  for (const p of pts) {
    tctx.beginPath();
    tctx.arc(p.x + (rng() - 0.5) * 6, p.y + (rng() - 0.5) * 6, 26, 0, Math.PI * 2);
    tctx.fill();
  }
  for (const p of pts) {
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 36;
      tctx.fillStyle = rng() < 0.5 ? '#6a5538' : '#a08a68';
      tctx.beginPath();
      tctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.4 + rng() * 1.4, 0, Math.PI * 2);
      tctx.fill();
    }
  }
  for (const p of pts) {
    if (rng() > 0.15) continue;
    const a = rng() * Math.PI * 2;
    const d = rng() * 30;
    const x = p.x + Math.cos(a) * d;
    const y = p.y + Math.sin(a) * d;
    const r = 1 + rng() * 2.5;
    tctx.fillStyle = '#5a4a35';
    tctx.beginPath();
    tctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2);
    tctx.fill();
    tctx.fillStyle = '#a89878';
    tctx.beginPath();
    tctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    tctx.fill();
  }
}

function drawRock(x, y, r, rng) {
  softShadow(x + 2.5, y + 3.5, r * 1.35, r * 1.15, 0.22);

  const shades = ['#5a5f66', '#6a6f76', '#7a7f86', '#4a4f56'];
  tctx.fillStyle = shades[Math.floor(rng() * shades.length)];
  tctx.beginPath();
  tctx.arc(x, y, r, 0, Math.PI * 2);
  tctx.fill();

  tctx.fillStyle = 'rgba(255, 245, 210, 0.28)';
  tctx.beginPath();
  tctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
  tctx.fill();

  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * r * 0.6;
    tctx.fillStyle = 'rgba(0,0,0,0.18)';
    tctx.beginPath();
    tctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.15, 0, Math.PI * 2);
    tctx.fill();
  }

  if (rng() < 0.4) {
    tctx.fillStyle = 'rgba(74,107,60,0.7)';
    tctx.beginPath();
    tctx.arc(x + r * 0.3, y + r * 0.3, r * 0.35, 0, Math.PI * 2);
    tctx.fill();
  }
}

function drawGroundBush(x, y, r, rng) {
  softShadow(x + 3, y + 4, r * 1.25, r * 1.0, 0.18);

  const cols = ['#2d4a1e', '#3a5a26', '#4a6b30', '#5a7b3a'];
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * r * 0.5;
    const cr = r * (0.5 + rng() * 0.5);
    tctx.fillStyle = cols[Math.floor(rng() * cols.length)];
    tctx.beginPath();
    tctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, cr, 0, Math.PI * 2);
    tctx.fill();
  }

  tctx.fillStyle = 'rgba(200, 230, 150, 0.22)';
  tctx.beginPath();
  tctx.arc(x - r * 0.3, y - r * 0.35, r * 0.45, 0, Math.PI * 2);
  tctx.fill();

  if (rng() < 0.4) {
    for (let i = 0; i < 4; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * r * 0.7;
      tctx.fillStyle = rng() < 0.5 ? '#c03030' : '#e0a020';
      tctx.beginPath();
      tctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.8, 0, Math.PI * 2);
      tctx.fill();
    }
  }
}


// ---------- Дым из трубы ----------
const smoke = [];
let smokeTimer = 0;
function chimneyMouth(B = HOUSE) {
  return { x: B.hx + 153, y: B.hy + (B.flip ? B.h - 60 : 60) };
}
function updateSmoke(dt) {
  smokeTimer -= dt;
  if (smokeTimer <= 0) {
    smokeTimer = 0.28;
    for (const B of [HOUSE, SMITHY]) {
      const m = chimneyMouth(B);
      smoke.push({
        x: m.x + (Math.random() - 0.5) * 4, y: m.y,
        vx: 9 + Math.random() * 5, vy: -16 - Math.random() * 6,
        life: 0, max: 3.4, r: 3.5
      });
    }
  }
  for (let i = smoke.length - 1; i >= 0; i--) {
    const s = smoke[i];
    s.life += dt;
    if (s.life >= s.max) { smoke.splice(i, 1); continue; }
    s.x += (s.vx + Math.sin(s.life * 2.2) * 5) * dt;
    s.y += s.vy * dt;
    s.r += dt * 6;
  }
}
function drawSmoke() {
  for (const s of smoke) {
    const a = 1 - s.life / s.max;
    const fade = Math.min(1, s.life * 2);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(235, 238, 240, ${0.32 * a * fade})`;
    ctx.fill();
  }
}

