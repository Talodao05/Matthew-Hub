// ---------- Игрок ----------
const player = {
  x: 0, y: 0, vx: 0, vy: 0, radius: 16,
  maxSpeed: 280, sprintMul: 1.6,
  accel: 2400, decel: 3200,
  dirX: 0, dirY: 1,
  dashTime: 0, dashCooldown: 0,
  dashSpeed: 1050, dashDuration: 0.12, dashCD: 0.55,
  dashDx: 0, dashDy: 0,
  stats: { str: 0, dex: 0, vit: 0, sta: 0 }
};
const camera = { x: 0, y: 0 };
const trail = [];

function getInputDir() {
  if (dialogOpen || inventoryOpen || settingsOpen || mapOpen || furnaceOpen || profOpen || cookOpen || workbenchOpen || chestOpen || ritualOpen || hugoShopOpen || player.chopping) return null;
  let dx = 0, dy = 0;
  if (keys.has(binds.up) || keys.has('ArrowUp'))    dy -= 1;
  if (keys.has(binds.down) || keys.has('ArrowDown'))  dy += 1;
  if (keys.has(binds.left) || keys.has('ArrowLeft'))  dx -= 1;
  if (keys.has(binds.right) || keys.has('ArrowRight')) dx += 1;
  dx += mobileInput.x; dy += mobileInput.y;
  if (Math.abs(dx) < 0.12 && Math.abs(dy) < 0.12) return null;
  const len = Math.hypot(dx, dy);
  return { x: dx / Math.max(1, len), y: dy / Math.max(1, len) };
}

function tryDash() {
  if (dialogOpen || inventoryOpen || player.chopping || player.dashCooldown > 0 || player.dashTime > 0) return;
  if (player.stamina < DASH_COST) return;
  const input = getInputDir();
  const dx = input ? input.x : player.dirX;
  const dy = input ? input.y : player.dirY;
  player.dashTime = player.dashDuration;
  player.dashCooldown = player.dashCD;
  player.stamina -= DASH_COST;
  player.dashDx = dx; player.dashDy = dy;
  player.dirX = dx; player.dirY = dy;
  player.vx = dx * player.dashSpeed;
  player.vy = dy * player.dashSpeed;
  for (let i = 0; i < 8; i++) {
    const life = 0.28 - i * 0.02;
    trail.push({ x: player.x - dx * i * 8, y: player.y - dy * i * 8, life, maxLife: life, r: player.radius });
  }
}

function resolveCircle(o) {
  if (o.r <= 0) return;
  const dx = player.x - o.x, dy = player.y - o.y;
  const dSq = dx * dx + dy * dy;
  const minD = player.radius + o.r;
  if (dSq < minD * minD && dSq > 0.001) {
    const d = Math.sqrt(dSq);
    const nx = dx / d, ny = dy / d;
    player.x += nx * (minD - d);
    player.y += ny * (minD - d);
    const dot = player.vx * nx + player.vy * ny;
    if (dot < 0) { player.vx -= nx * dot; player.vy -= ny * dot; }
  }
}

function resolveRect(o) {
  const R = player.radius;
  const cx = clamp(player.x, o.x, o.x + o.w);
  const cy = clamp(player.y, o.y, o.y + o.h);
  const dx = player.x - cx, dy = player.y - cy;
  const dSq = dx * dx + dy * dy;
  if (dSq >= R * R) return;

  let nx, ny, pen;
  if (dSq > 1e-6) {
    const d = Math.sqrt(dSq);
    nx = dx / d; ny = dy / d; pen = R - d;
  } else {
    const left = player.x - o.x, right = o.x + o.w - player.x;
    const top = player.y - o.y, bottom = o.y + o.h - player.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left)       { nx = -1; ny = 0;  pen = left + R; }
    else if (m === right) { nx = 1;  ny = 0;  pen = right + R; }
    else if (m === top)   { nx = 0;  ny = -1; pen = top + R; }
    else                  { nx = 0;  ny = 1;  pen = bottom + R; }
  }
  player.x += nx * pen;
  player.y += ny * pen;
  const dot = player.vx * nx + player.vy * ny;
  if (dot < 0) { player.vx -= nx * dot; player.vy -= ny * dot; }
}

function resolveCollisions() {
  for (let it = 0; it < 2; it++) {
    for (const o of obstacles) {
      if (o.t === 'r') resolveRect(o);
      else resolveCircle(o);
    }
  }
}

function clampCamera() {
  if (WORLD_W <= VW) camera.x = (WORLD_W - VW) / 2;
  else camera.x = clamp(camera.x, 0, WORLD_W - VW);
  // в башне комната прижата к верху экрана: низ не перекрывает полоска HP
  if (WORLD_H <= VH) camera.y = loc === 'tower' ? 0 : (WORLD_H - VH) / 2;
  else camera.y = clamp(camera.y, 0, WORLD_H - VH);
}

// ---------- Дровосек и квесты ----------
const QUESTS = {
  chop: {
    id: 'chop', title: 'Помощь Вальтеру', objective: 'Нарубить дров', target: 10, collect: 'log',
    reward: { xp: 120, coins: 50 }, consume: 'log'
  },
  wolf: {
    id: 'wolf', title: 'Охота на волков', objective: 'Убить волков', target: 5,
    reward: { xp: 150, coins: 80 }, consume: null
  }
};
QUESTS.smith = {
  id: 'smith', title: 'Железо для Годфрида', objective: 'Добыть железной руды в шахте', target: 5,
  reward: { xp: 160, coins: 100 }, consume: 'ore', collect: 'ore', back: 'Годфриду'
};
QUESTS.forge = {
  id: 'forge', title: 'Железный набор', objective: 'Скрафтить железные кирку, топор и меч', target: 3,
  reward: { xp: 220, coins: 150 }, consume: null, collectAll: ['iron_pick', 'iron_axe', 'iron_sword'], back: 'Годфриду'
};
QUESTS.skel = {
  id: 'skel', title: 'Тьма в руинах', objective: 'Убить скелетов в руинах', target: 3,
  reward: { xp: 250, coins: 150 }, consume: null, back: 'Освальду'
};
QUESTS.scarf = {
  id: 'scarf', title: 'Потерянный платок', objective: 'Найти платок Матильды в лесу', target: 1,
  reward: { xp: 140, coins: 60 }, consume: null, collect: 'lost_scarf', back: 'Матильде'
};
QUESTS.boss = {
  id: 'boss', title: 'Король скелетов', objective: 'Победить Скелета-короля на арене', target: 1,
  reward: { xp: 400, coins: 250 }, consume: null, back: 'Освальду', onDone: grantHome
};
QUESTS.fish = {
  id: 'fish', title: 'Свежий улов', objective: 'Поймать тунца и принести Гансу', target: 1,
  reward: { xp: 110, coins: 70 }, consume: 'fish_eel', collect: 'fish_eel', back: 'Гансу'
};
QUESTS.gift = {
  id: 'gift', title: 'Подарок для Ульриха', objective: 'Отдать платок Ульриху', target: 1,
  reward: { xp: 80, coins: 40 }, consume: 'lost_scarf', collect: 'lost_scarf', back: 'Ульриху'
};
QUESTS.jam = {
  id: 'jam', title: 'Варенье для Матильды', objective: 'Собрать 20 ягод для варенья', target: 20,
  reward: { xp: 120, coins: 50 }, consume: 'berry', collect: 'berry', give: 'jam', back: 'Ульриху'
};
QUESTS.anniv = {
  id: 'anniv', title: 'Годовщина дружбы', objective: 'Отнести варенье Матильде', target: 1,
  reward: { xp: 200, coins: 120 }, consume: 'jam', collect: 'jam', back: 'Матильде'
};
QUESTS.letter = {
  id: 'letter', title: 'Письмо для Самира', objective: 'Передать письмо Самиру в песчаной деревне', target: 1,
  reward: { xp: 150, coins: 60 }, consume: 'desert_letter', collect: 'desert_letter', back: 'Самиру'
};
QUESTS.key = {
  id: 'key', title: 'Ключ от шахты', objective: 'Открыть заброшенную шахту в глубине пустыни', target: 1,
  reward: { xp: 200, coins: 100 }, consume: 'sand_key', back: 'Самиру'
};
QUESTS.lore = {
  id: 'lore', title: 'Магия в панцире', objective: 'Отнеси панцирь скорпиона Лейле на изучение', target: 1,
  reward: { xp: 200, coins: 120 }, consume: null, back: 'Лейле',
  objFn: st => st.until ? 'Лейла изучает панцирь, осталось ' + Math.max(1, Math.ceil((st.until - Date.now()) / 60000)) + ' мин' : 'Отнеси панцирь скорпиона Лейле на изучение',
  onDone: grantTower
};
QUESTS.tower = {
  id: 'tower', title: 'Башня магов', objective: 'Исследовать башню магов', target: 1,
  reward: { xp: 0, coins: 0 }, consume: null, back: null
};
function grantTower() { quest.act.tower = { progress: 0 }; renderQuest(); }
const quest = { act: {}, done: { chop: false, wolf: false, smith: false, iron: false } };
const qActive = id => !!quest.act[id];
const qReady = id => !!quest.act[id] && quest.act[id].progress >= QUESTS[id].target;
function addQuestProgress(id, n = 1) {
  const st = quest.act[id];
  if (!st) return;
  st.progress = Math.min(QUESTS[id].target, st.progress + n);
  renderQuest();
}
// для квестов на сбор предметов прогресс берём из инвентаря
function syncQuest() {
  for (const id in quest.act) {
    const q = QUESTS[id], st = quest.act[id];
    if (!q.collect && !q.collectAll) continue;
    const had = st.progress;
    st.progress = q.collectAll ? q.collectAll.filter(id => countOf(id) > 0).length : Math.min(q.target, countOf(q.collect));
    if (st.progress !== had) {
      renderQuest();
      if (st.progress >= q.target) toast(`Готово. Вернись к ${q.back || 'Вальтеру'}.`);
    }
  }
}
const lumberjack = { x: 0, y: 0, r: 16, name: 'Вальтер' };
const NPC_RANGE = 70;
let dialogOpen = false;

function placeLumberjack() {
  const { hx, hy, w, h } = HOUSE;
  const candidates = [[w + 70, h * 0.5], [-70, h * 0.5], [w * 0.5, h + 70], [w + 60, h + 40], [-60, h + 40]];
  lumberjack.x = hx + candidates[0][0];
  lumberjack.y = hy + candidates[0][1];
  for (const [cx, cy] of candidates) {
    const x = hx + cx, y = hy + cy;
    if (distToPath(x, y) < 90) continue;
    let ok = true;
    for (const o of obstacles) {
      if (o.t === 'c') {
        if (Math.hypot(x - o.x, y - o.y) < o.r + 40) { ok = false; break; }
      } else if (x > o.x - 40 && x < o.x + o.w + 40 && y > o.y - 40 && y < o.y + o.h + 40) {
        ok = false; break;
      }
    }
    if (ok) { lumberjack.x = x; lumberjack.y = y; break; }
  }
  obstacles.push({ t: 'c', x: lumberjack.x, y: lumberjack.y, r: lumberjack.r });
}

const blacksmith = { x: 0, y: 0, r: 16, name: 'Годфрид' };
function placeBlacksmith() {
  const { hx, hy, w, h } = SMITHY;
  const candidates = [[w + 45, h * 0.6], [-45, h * 0.6], [w * 0.5, -55], [w + 60, -30], [-55, -30]];
  blacksmith.x = hx + candidates[0][0];
  blacksmith.y = hy + candidates[0][1];
  for (const [cx, cy] of candidates) {
    const x = hx + cx, y = hy + cy;
    if (distToPath(x, y) < 60) continue;
    let ok = true;
    for (const o of obstacles) {
      if (o.t === 'c') {
        if (Math.hypot(x - o.x, y - o.y) < o.r + 40) { ok = false; break; }
      } else if (x > o.x - 40 && x < o.x + o.w + 40 && y > o.y - 40 && y < o.y + o.h + 40) {
        ok = false; break;
      }
    }
    if (ok) { blacksmith.x = x; blacksmith.y = y; break; }
  }
  obstacles.push({ t: 'c', x: blacksmith.x, y: blacksmith.y, r: blacksmith.r });
}
// ---------- Декорации у домов ----------
const decor = [];
function decorObstacle(d) {
  switch (d.type) {
    case 'woodpile': return { t: 'r', x: d.x - 22, y: d.y - 14, w: 44, h: 28 };
    case 'stump':    return { t: 'c', x: d.x, y: d.y, r: 9 };
    case 'rack':     return { t: 'r', x: d.x - 13, y: d.y - 30, w: 26, h: 60 };
    case 'anvil':    return { t: 'r', x: d.x - 22, y: d.y - 6, w: 36, h: 14 };
    case 'barrel':   return { t: 'c', x: d.x, y: d.y, r: 10 };
    case 'well':     return { t: 'c', x: d.x, y: d.y, r: 18 };
    case 'bench':    return { t: 'r', x: d.x - 15, y: d.y - 5, w: 30, h: 10 };
    case 'crate':    return { t: 'r', x: d.x - 11, y: d.y - 9, w: 22, h: 18 };
    case 'lantern':  return { t: 'c', x: d.x, y: d.y, r: 4 };
    case 'cart':     return { t: 'r', x: d.x - 20, y: d.y - 9, w: 40, h: 22 };
    case 'haystack': return { t: 'c', x: d.x, y: d.y, r: 13 };
    case 'flowers':  return null;   // цветы без столкновения
  }
}
// дверь нарисована левее центра фасада (около 35 px); перед ней ничего не ставим
function inDoorZone(B, x, y) {
  const cx = B.hx + B.w / 2 - 35;
  return Math.abs(x - cx) < 34 && y > B.hy + B.h - 8 && y < B.hy + B.h + 46;
}
// не ставим внутрь здания и слишком близко к его стенам
function onBuilding(B, x, y) {
  return x > B.hx - 16 && x < B.hx + B.w + 16 && y > B.hy - 16 && y < B.hy + B.h + 16;
}
function placeDecor() {
  decor.length = 0;
  const L = HOUSE, S = SMITHY;
  const buildings = [L, S, COTTAGE, HOUSE2, HUT].filter(Boolean);
  const spots = [
    // дом дровосека: поленница у левой стены, колода с топором у правой, бочка с водой
    { type: 'woodpile', x: L.hx - 30, y: L.hy + L.h - 44 },
    { type: 'stump',    x: L.hx + L.w + 30, y: L.hy + L.h - 44 },
    { type: 'barrel',   x: L.hx + L.w + 16, y: L.hy + 80 },
    { type: 'flowers',  x: L.hx + L.w / 2 + 48, y: L.hy + L.h + 18 },
    // кузница: стойка с мечами у стены, наковальня перед дверью, бочка и ящики сбоку
    { type: 'rack',     x: S.hx - 22, y: S.hy + 110 },
    { type: 'anvil',    x: S.hx - 30, y: S.hy + S.h - 40 },   // наковальня у левой стены кузницы, подальше от тропы
    { type: 'barrel',   x: S.hx + S.w + 16, y: S.hy + 200 },
    { type: 'crate',    x: S.hx - 34, y: S.hy + S.h - 10 },
  ];
  // колодец на площади: первое свободное из запасных мест (колодец один)
  // колодец между домом игрока (HOUSE3) и домом Гуго (HOUSE2): берём первое свободное место у середины
  if (HOUSE2 && HOUSE3) {
    const mx = (HOUSE3.hx + HOUSE3.w / 2 + HOUSE2.hx + HOUSE2.w / 2) / 2;
    const my = (HOUSE3.hy + HOUSE3.h + HOUSE2.hy + HOUSE2.h) / 2;
    for (const dy of [0, -40, 40, -80, 80]) for (const dx of [0, -30, 30, -60, 60])
      spots.push({ type: 'well', x: mx + dx, y: my + dy });
  }
  // фонари вдоль тропы: по обе стороны, с шагом, на краю дороги (дальше 50 px от центра, иначе тропа их уберёт)
  if (HOUSE && HUT) {
    let k = 0;
    for (let x = 2900; x <= 4800; x += 170, k++) {
      const y0 = pathY(x / WORLD_W);
      spots.push({ type: 'lantern', x, y: y0 + (k % 2 ? 56 : -56) });
    }
  }
  if (COTTAGE) spots.push(
    { type: 'flowers', x: COTTAGE.hx + 26, y: COTTAGE.hy + COTTAGE.h + 16 },
    { type: 'bench',   x: COTTAGE.hx - 30, y: COTTAGE.hy + COTTAGE.h + 32 },
    { type: 'cart',    x: COTTAGE.hx + COTTAGE.w + 50, y: COTTAGE.hy + COTTAGE.h - 36 });
  if (HOUSE2) spots.push(
    { type: 'bench',   x: HOUSE2.hx + HOUSE2.w + 40, y: HOUSE2.hy + HOUSE2.h - 10 },
    null);
  if (HUT) spots.push(
    { type: 'crate',    x: HUT.hx - 30, y: HUT.hy + HUT.h - 10 },
    { type: 'haystack', x: HUT.hx + HUT.w + 36, y: HUT.hy + HUT.h + 30 });
  for (const sp of spots) {
    if (!sp) continue;
    if (sp.type === 'well' && decor.some(d => d.type === 'well')) continue;
    if (distToPath(sp.x, sp.y) < 26) continue;
    if (buildings.some(B => inDoorZone(B, sp.x, sp.y) || onBuilding(B, sp.x, sp.y))) continue;
    if (Math.hypot(sp.x - lumberjack.x, sp.y - lumberjack.y) < 40) continue;
    if (Math.hypot(sp.x - blacksmith.x, sp.y - blacksmith.y) < 40) continue;
    const ob = decorObstacle(sp);
    if (!ob) { decor.push(sp); continue; }   // цветы: без столкновения
    let free = true;
    for (const o of obstacles) {
      if (o.t === 'c' && ob.t === 'c') {
        if (Math.hypot(o.x - ob.x, o.y - ob.y) < o.r + ob.r + 6) free = false;
      } else if (o.t === 'r' && ob.t === 'r') {
        if (o.x < ob.x + ob.w + 6 && o.x + o.w > ob.x - 6 && o.y < ob.y + ob.h + 6 && o.y + o.h > ob.y - 6) free = false;
      } else {   // круг против прямоугольника
        const c = o.t === 'c' ? o : ob, Rb = o.t === 'c' ? ob : o;
        const nx = clamp(c.x, Rb.x, Rb.x + Rb.w), ny = clamp(c.y, Rb.y, Rb.y + Rb.h);
        if (Math.hypot(c.x - nx, c.y - ny) < c.r + 6) free = false;
      }
    }
    if (!free) continue;
    decor.push(sp);
    obstacles.push(ob);
  }
}
let decorAxeCache = null;
function decorAxeImg() {
  if (!decorAxeCache) {
    decorAxeCache = new Image();
    decorAxeCache.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(ICON.iron_axe.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  }
  return decorAxeCache;
}
// общий тёмный овал тени под предметом
function drawDecorShadow(x, y, rx = 16, ry = 6) {
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
  ctx.fill();
}
function drawDecor(d) {
  const { x, y } = d;
  ctx.save();
  if (d.type !== 'flowers' && d.type !== 'lantern' && d.type !== 'rack') drawDecorShadow(x, y, d.type === 'cart' ? 22 : d.type === 'bench' ? 17 : 15, 6);
  if (d.type === 'woodpile') {
    // поленница сверху: подложка и торцы брёвен в шахматном порядке
    ctx.fillStyle = '#4a2c14';
    ctx.fillRect(x - 21, y - 13, 42, 26);
    ctx.fillStyle = '#5e3a1c';
    ctx.fillRect(x - 19, y - 11, 38, 22);
    const cols = 4, rows = 3;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const lx = x - 15 + col * 10 + (row % 2 ? 5 : 0);
        const ly = y - 8 + row * 8;
        if (lx > x + 17) continue;
        ctx.beginPath();
        ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = '#c89a5c';
        ctx.fill();
        ctx.strokeStyle = '#6b4424'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath();
        ctx.arc(lx, ly, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#8a5a2b'; ctx.fill();
      }
    }
  } else if (d.type === 'stump') {
    // пенёк с железным топором из игры, повёрнут на 180 градусов и отзеркален
    ctx.beginPath(); ctx.ellipse(x, y, 9, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#6b4424'; ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - 1, 6, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d9b07a'; ctx.fill();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(x, y - 1, 3.5, 2.8, 0, 0, Math.PI * 2); ctx.stroke();
    const axe = decorAxeImg();
    if (axe.complete && axe.naturalWidth) {
      ctx.save();
      ctx.translate(x - 4, y - 14); ctx.rotate(Math.PI / 6); ctx.scale(1, -1);   // поворот на 30 градусов и отражение, сдвиг на 8 px влево от исходного
      ctx.drawImage(axe, -16, -16, 32, 32);
      ctx.restore();
    }
  } else if (d.type === 'rack') {
    // стойка для мечей: большая деревянная рама и три клинка в ножнах (масштаб 1.5)
    ctx.translate(x, y); ctx.scale(1.5, 1.5); ctx.translate(-x, -y);
    ctx.fillStyle = '#4a2c14';
    ctx.fillRect(x - 8, y - 20, 3, 40); ctx.fillRect(x + 5, y - 20, 3, 40); ctx.fillRect(x - 8, y - 20, 16, 3);
    for (const [sx, col] of [[-3, '#b9c2cc'], [0, '#a2abb5'], [3, '#c7cfd8']]) {
      ctx.fillStyle = col; ctx.fillRect(x + sx - 1, y - 16, 2, 26);
      ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x + sx - 2, y - 14, 4, 2);   // гарда
      ctx.fillStyle = '#3a2412'; ctx.fillRect(x + sx - 1, y + 8, 2, 4);      // рукоять
    }
  } else if (d.type === 'anvil') {
    // наковальня: тёмное железо, рог и основание
    ctx.fillStyle = '#2f343b'; ctx.fillRect(x - 6, y - 2, 12, 8);            // ножка
    ctx.fillRect(x - 11, y + 4, 22, 3);
    ctx.fillStyle = '#5d636c';
    ctx.beginPath(); ctx.moveTo(x - 14, y - 7); ctx.lineTo(x + 12, y - 7); ctx.lineTo(x + 14, y - 3); ctx.lineTo(x + 8, y - 1); ctx.lineTo(x - 12, y - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f343b'; ctx.beginPath(); ctx.moveTo(x - 14, y - 7); ctx.lineTo(x - 22, y - 5); ctx.lineTo(x - 14, y - 2); ctx.closePath(); ctx.fill();   // рог
    ctx.fillStyle = '#8a929c'; ctx.fillRect(x - 10, y - 7, 18, 1.5);            // блик
  } else if (d.type === 'barrel') {
    // бочка: клёпка, обручи и крышка
    ctx.beginPath(); ctx.ellipse(x, y, 10, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7a4d26'; ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = '#4a4f57'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x + 9, y - 4); ctx.moveTo(x - 9, y + 4); ctx.lineTo(x + 9, y + 4); ctx.stroke();
    ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - 4, y - 10); ctx.lineTo(x - 4, y + 10); ctx.moveTo(x + 4, y - 10); ctx.lineTo(x + 4, y + 10); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - 9, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#6fa8e0'; ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 0.8; ctx.stroke();   // вода сверху
  } else if (d.type === 'well') {
    // колодец: каменное кольцо, вода внутри, крыша на двух столбах с воротом (масштаб 1.6)
    ctx.translate(x, y); ctx.scale(1.6, 1.6); ctx.translate(-x, -y);
    ctx.beginPath(); ctx.ellipse(x, y, 12, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8a8c90'; ctx.fill(); ctx.strokeStyle = '#4a4d54'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, 7.5, 5.5, 0, 0, Math.PI * 2); ctx.fillStyle = '#1d3a4d'; ctx.fill();
    ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 10, y - 2); ctx.lineTo(x - 10, y - 20); ctx.moveTo(x + 10, y - 2); ctx.lineTo(x + 10, y - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 15, y - 20); ctx.lineTo(x, y - 30); ctx.lineTo(x + 15, y - 20); ctx.closePath();
    ctx.fillStyle = '#6b4a2a'; ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 10, y - 20); ctx.lineTo(x + 10, y - 20); ctx.stroke();
  } else if (d.type === 'bench') {
    ctx.fillStyle = '#3a2412'; ctx.fillRect(x - 14, y + 2, 3, 5); ctx.fillRect(x + 11, y + 2, 3, 5);
    ctx.fillStyle = '#8a5c2e'; ctx.fillRect(x - 15, y - 6, 30, 8);
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1; ctx.strokeRect(x - 15, y - 6, 30, 8);
    ctx.fillStyle = '#6e4620'; ctx.fillRect(x - 15, y - 12, 30, 4);   // спинка
  } else if (d.type === 'crate') {
    ctx.fillStyle = '#9a7040'; ctx.fillRect(x - 11, y - 9, 22, 18);
    ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 1.2; ctx.strokeRect(x - 11, y - 9, 22, 18);
    ctx.beginPath(); ctx.moveTo(x - 11, y - 9); ctx.lineTo(x + 11, y + 9); ctx.moveTo(x + 11, y - 9); ctx.lineTo(x - 11, y + 9); ctx.stroke();
  } else if (d.type === 'lantern') {
    // фонарь: тёплое мягкое свечение по земле и вокруг фонаря
    const g = ctx.createRadialGradient(x, y - 26, 2, x, y - 26, 58);
    g.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
    g.addColorStop(0.5, 'rgba(255, 190, 90, 0.18)');
    g.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 26, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 1.5, y - 22, 3, 22);   // столб
    ctx.beginPath(); ctx.ellipse(x, y, 4, 2.5, 0, 0, Math.PI * 2); ctx.fill();   // основание
    ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 5, y - 32, 10, 10);    // фонарь
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1; ctx.strokeRect(x - 5, y - 32, 10, 10);
    ctx.beginPath(); ctx.moveTo(x - 6, y - 32); ctx.lineTo(x, y - 37); ctx.lineTo(x + 6, y - 32); ctx.closePath();
    ctx.fillStyle = '#3a2a1a'; ctx.fill();
  } else if (d.type === 'cart') {
    ctx.fillStyle = '#7a5030'; ctx.fillRect(x - 18, y - 9, 36, 14);
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1; ctx.strokeRect(x - 18, y - 9, 36, 14);
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(x - 18, y - 11, 36, 3);
    ctx.fillStyle = '#c9b48a'; ctx.beginPath(); ctx.ellipse(x, y - 6, 8, 3, 0, 0, Math.PI * 2); ctx.fill();   // мешок
    ctx.fillStyle = '#3a2412';
    ctx.beginPath(); ctx.arc(x - 12, y + 7, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y + 7, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6a4a'; ctx.fillRect(x - 13, y + 6, 2, 2); ctx.fillRect(x + 11, y + 6, 2, 2);
  } else if (d.type === 'haystack') {
    // стог: округлая куча соломы, тёмная нижняя часть, перевязь
    ctx.beginPath(); ctx.ellipse(x, y - 5, 15, 12, 0, Math.PI, 0, false);
    ctx.lineTo(x + 15, y + 2); ctx.quadraticCurveTo(x, y + 6, x - 15, y + 2); ctx.closePath();
    ctx.fillStyle = '#e0b85c'; ctx.fill(); ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = '#b8914a'; ctx.lineWidth = 1;
    for (const [sx, sy, ex, ey] of [[-10, -12, -6, -3], [-3, -15, 0, -4], [4, -14, 8, -4], [10, -10, 13, -2], [-12, -5, -9, 0], [6, -6, 11, 1]]) {
      ctx.beginPath(); ctx.moveTo(x + sx, y + sy); ctx.lineTo(x + ex, y + ey); ctx.stroke();
    }
    ctx.fillStyle = '#7a5a2a'; ctx.fillRect(x - 15, y - 1, 30, 3);   // перевязь
  } else if (d.type === 'flowers') {
    // клумба: зелёные стебли и разноцветные головки
    const pts = [[-9, -3, '#e86a92'], [-3, 2, '#f2d14b'], [4, -4, '#ffffff'], [9, 2, '#e86a92'], [-6, 6, '#ffffff'], [1, 7, '#f2d14b'], [7, 8, '#e86a92']];
    ctx.fillStyle = '#4f7a3a';
    for (const [dx, dy] of pts) ctx.fillRect(x + dx - 1, y + dy, 2, 4);
    for (const [dx, dy, c] of pts) { ctx.beginPath(); ctx.arc(x + dx, y + dy - 1, 2.2, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); }
  }
  ctx.restore();
}

// жители деревни: гуляют вокруг своего места, по E говорят реплику
const VILLAGER_DEFS = [
  { name: 'Матильда', body: '#8a5f8f', hair: '#8f3b3b', apron: false, beard: false, lines: ['Ох, опять ветер унёс мой платок...', 'Берегись волков у тропы, путник.'] },
  { name: 'Гуго', body: '#7a5a3a', hair: '#5a3a1e', apron: true, beard: false, lines: ['Бочки в этом году вышли на славу!', 'Если нужна бочка — заходи, у нас есть.'] },
  { name: 'Ульрих', body: '#4f7a4a', hair: '#c9c9c9', apron: false, beard: true, lines: ['Овцы опять разбрелись к озеру...', 'Говорят, в руинах бродят скелеты.'] },
];
const villagers = [];
const MAIN_QUESTS = ['skel', 'boss', 'letter', 'key', 'lore', 'tower'];   // главная линия: жёлтые метки, остальные квесты — синие
let VILLAGE_B = null;
// жители песчаной деревни на поляне: та же внешность и реплики по E, что и у жителей поверхности
const SAND_VB = { x0: 4250, y0: 1480, x1: 5850, y1: 2000 };   // круг прогулки вокруг домов
const SAND_VILLAGER_DEFS = [
  { name: 'Азиз', body: '#b5653a', hair: '#1f1a17', apron: false, beard: true, lines: ['Песок забрался даже в мой чай.', 'Ночью тут холодно, держись ближе к огню.'] },
  { name: 'Лейла', body: '#3d6f8f', hair: '#2a1a12', apron: false, beard: false, lines: ['Воду теперь носим с озера, путь неблизкий.', 'Говорят, змеи любят тень за домами.'] },
  { name: 'Тарик', body: '#8a6a2e', hair: '#4a3420', apron: true, beard: false, lines: ['Глиняные кирпичи держат жару лучше дерева.', 'Если нужны кирпичи — спроси меня.'] },
  { name: 'Зарина', body: '#8f4f6f', hair: '#17110d', apron: false, beard: false, lines: ['Пальмы тут редкие, берегу каждую.', 'Шаги по песку тише, чем по тропе.'] },
  { name: 'Самир', body: '#5b5f3a', hair: '#d8cfc0', apron: false, beard: true, lines: ['Старики помнят, что здесь был оазис.', 'Не ходи один к дальним холмам.'] },
];
const sandVillagers = [];
// точка внутри основания дома нам не нужна: внутри домов стен-кругов нет, поэтому проверяем сами
function pointInConvex(poly, x, y) {
  let sgn = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const cr = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (cr === 0) continue;
    const sg = cr > 0 ? 1 : -1;
    if (sgn === 0) sgn = sg; else if (sg !== sgn) return false;
  }
  return true;
}
function sandInsideFoot(x, y, m = 10) {
  if (SAND_HULLS.some(h => pointInConvex(h, x, y))) return true;   // крыша и весь силуэт
  return SAND_FOOT.some(([bx, by, a, b]) => {
    const dx = bx - x, dy = by - y;
    const sv = dy + dx / 2, tv = dy - dx / 2;
    return sv >= -m && sv <= a + m && tv >= -m && tv <= b + m;
  });
}
function placeSandVillagers() {
  sandVillagers.length = 0;
  const rnd = mulberry(909);
  for (const d of SAND_VILLAGER_DEFS) {
    let spot = null;
    for (let tries = 0; tries < 400 && !spot; tries++) {
      const x = SAND_VB.x0 + rnd() * (SAND_VB.x1 - SAND_VB.x0), y = SAND_VB.y0 + rnd() * (SAND_VB.y1 - SAND_VB.y0);
      if (!freeAt(x, y, 12) || sandInsideFoot(x, y)) continue;
      if (sandVillagers.some(v => Math.hypot(v.x - x, v.y - y) < 90)) continue;
      spot = [x, y];
    }
    if (!spot) continue;
    sandVillagers.push({ ...d, hx: spot[0], hy: spot[1], x: spot[0], y: spot[1],
      state: 'wait', t: 1 + rnd() * 2, tx: spot[0], ty: spot[1], facing: 0, walkT: 0, li: 0 });
  }
}
function villageBounds() {
  const bl = [COTTAGE, HOUSE, HOUSE2, HUT, SMITHY, HALL].filter(Boolean);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of bl) {
    x0 = Math.min(x0, b.hx); y0 = Math.min(y0, b.hy);
    x1 = Math.max(x1, b.hx + b.w); y1 = Math.max(y1, b.hy + b.h);
  }
  return { x0: x0 - 120, y0: y0 - 120, x1: x1 + 120, y1: y1 + 120 };
}
function placeVillagers() {
  villagers.length = 0;
  VILLAGE_B = villageBounds();
  const spots = [];
  if (COTTAGE) spots.push([COTTAGE.hx + 75, COTTAGE.hy + COTTAGE.h + 40]);
  if (HOUSE2) spots.push([HOUSE2.hx + 113, HOUSE2.hy + HOUSE2.h + 50]);
  if (HUT) spots.push([HUT.hx + 60, HUT.hy + HUT.h + 40]);
  spots.push([BR_X0 - 180, BR_Y0 + 120], [BR_X0 + 120, BR_Y0 + 150], [BR_X0 - 420, BR_Y0 + 80]);
  for (const d of VILLAGER_DEFS) {
    const spot = spots.find(([x, y]) => freeAt(x, y, 12) && distToPath(x, y) > 45);
    if (!spot) continue;
    spots.splice(spots.indexOf(spot), 1);
    villagers.push({ ...d, hx: spot[0], hy: spot[1], x: spot[0], y: spot[1],
      state: 'wait', t: 1 + Math.random() * 2, tx: spot[0], ty: spot[1], facing: 0, walkT: 0, li: 0 });
  }
}
function pathClear(x0, y0, x1, y1) {
  // проверка прямой линии через препятствия (шаг 8 px)
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!freeAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 9)) return false;
  }
  return true;
}
function randomVillagePoint(fx, fy, B = VILLAGE_B) {
  // цель подальше от текущего места, чтобы жители обходили всю деревню
  let fallback = null;
  for (let i = 0; i < 20; i++) {
    const x = B.x0 + Math.random() * (B.x1 - B.x0);
    const y = B.y0 + Math.random() * (B.y1 - B.y0);
    if (!freeAt(x, y, 10)) continue;
    if (!pathClear(fx, fy, x, y)) continue;
    if (Math.hypot(x - fx, y - fy) > 160) return [x, y];
    fallback = [x, y];
  }
  return fallback;
}
function updateVillagers(dt) {
  if (loc !== 'surface' || !VILLAGE_B) return;
  walkVillagers(villagers, dt, VILLAGE_B);
}
function updateSandVillagers(dt) {
  if (loc !== 'east') return;
  walkVillagers(sandVillagers, dt, SAND_VB);
}
function walkVillagers(list, dt, B) {
  for (const v of list) {
    if (v.static) continue;
    if (v.state === 'wait') {
      v.t -= dt;
      if (v.t <= 0) {
        const pt = randomVillagePoint(v.x, v.y, B);
        if (pt) { v.tx = pt[0]; v.ty = pt[1]; v.state = 'walk'; }
        else v.t = 0.5;
      }
    } else {
      const dx = v.tx - v.x, dy = v.ty - v.y, d = Math.hypot(dx, dy);
      if (d < 3) { v.state = 'wait'; v.t = 2 + Math.random() * 3; continue; }
      const sp = 34 * dt, nx = v.x + dx / d * sp, ny = v.y + dy / d * sp;
      let moved = false;
      if (freeAt(nx, v.y, 9)) { v.x = nx; moved = true; }
      if (freeAt(v.x, ny, 9)) { v.y = ny; moved = true; }
      if (!moved) {
        // обход препятствия: пробуем боковые направления от цели
        const base = Math.atan2(dy, dx);
        for (const off of [0.7, -0.7, 1.4, -1.4]) {
          const sx = v.x + Math.cos(base + off) * sp, sy = v.y + Math.sin(base + off) * sp;
          if (freeAt(sx, sy, 9)) { v.x = sx; v.y = sy; moved = true; break; }
        }
      }
      if (!moved) {
        v.blocked = (v.blocked || 0) + dt;
        if (v.blocked > 0.4) { v.blocked = 0; v.state = 'wait'; v.t = 0.2; }
        v.walkT += dt * 0.3;
        continue;
      }
      v.blocked = 0;
      v.facing = Math.atan2(dy, dx);
      v.walkT += dt;
    }
  }
}
function talkVillager() {
  if (POND && inLake(player.x, player.y, 60)) return false;
  let best = null, bd = NPC_RANGE;
  for (const v of (loc === 'east' ? sandVillagers : villagers)) {
    const d = Math.hypot(player.x - v.x, player.y - v.y);
    if (d < bd) { bd = d; best = v; }
  }
  if (!best) return false;
  if (best.tree) { openDialog(best); return true; }
  const line = best.lines[best.li % best.lines.length];
  best.li++;
  toast(`${best.name}: «${line}»`);
  return true;
}
function drawVillager(v) {
  const { x, y } = v;
  const r = 14;
  const step = v.state === 'walk' ? Math.sin(v.walkT * 9) * 2 : 0;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 6, r * 1.1, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(45, 55, 30, 0.4)';
  ctx.fill();
  // ноги, шагают при ходьбе
  ctx.fillStyle = '#3a2a1a'; ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x - 5 + step, y + r - 2, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 5 - step, y + r - 2, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // круглое тело в одежде
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = v.body; ctx.fill();
  ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = 1.5; ctx.stroke();
  if (v.fisher) {
    // удочка в сторону воды, леска и качающийся поплавок
    const dx = Math.cos(v.a), dy = Math.sin(v.a);
    const hx = x + dx * 10, hy = y + dy * 10;
    const tipX = x + dx * 62, tipY = y + dy * 62;
    const bobY = Math.sin(gameTime * 2.5) * 2;
    const bx = x + dx * 92, by = y + dy * 92 + bobY;
    ctx.strokeStyle = '#7a4d26'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = 'rgba(235, 235, 235, 0.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(bx, by); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#d9534f'; ctx.fill();
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (v.apron) {
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 2); ctx.lineTo(x + 9, y - 2); ctx.lineTo(x + 10, y + 13); ctx.lineTo(x - 10, y + 13);
    ctx.closePath();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#6b4424'; ctx.fillRect(x - 12, y - 2, 24, 16);
    ctx.restore();
  }
  // круглая голова с волосами и лицом
  ctx.beginPath(); ctx.arc(x, y - 3, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#d9b48f'; ctx.fill();
  ctx.strokeStyle = '#2a1a10'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y - 4, 8.5, Math.PI, 0);
  ctx.fillStyle = v.hair; ctx.fill();
  if (v.beard) {
    ctx.beginPath(); ctx.arc(x, y + 1, 5, 0, Math.PI);
    ctx.fillStyle = v.hair; ctx.fill();
  }
  ctx.fillStyle = '#1a0e08';
  ctx.beginPath(); ctx.arc(x - 3, y - 4, 1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 3, y - 4, 1, 0, Math.PI * 2); ctx.fill();
  // подпись как у кузнеца и дровосека
  ctx.textAlign = 'center';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
  ctx.fillText(v.name, x, y - r - 12);
  let mark = null, col = v.quest === 'skel' ? '#ffd23f' : '#9fd0ff';
  if (v.turnIn) {
    if (qReady(v.turnIn)) { mark = '?'; if (MAIN_QUESTS.includes(v.turnIn)) col = '#ffd23f'; }   // получатель письма: только сдача
  } else if ((v.turnIns || []).some(id => qReady(id))) {
    mark = '?';                          // принимает квест, который взят у другого жителя
  } else if (v.quest) {
    const ids = v.quests || (v.quest === 'skel' ? ['skel', 'boss'] : [v.quest]);
    if (ids.some(id => qReady(id))) mark = '?';
    else if (!ids.some(id => qActive(id)) && ids.some(id => canAccept(id))) mark = '!';
  }
  // жительница, которой нужно отдать предмет квеста: жёлтый «!», пока предмет не сдан
  if (!mark && v.giveFor && qActive(v.giveFor) && !quest.act[v.giveFor].until) { mark = '!'; col = MAIN_QUESTS.includes(v.giveFor) ? '#ffd23f' : '#9fd0ff'; }
  if (!mark && v.accepts && !v.accepts.some(id => qActive(id)) && v.accepts.some(id => canAccept(id))) { mark = '!'; col = v.accepts.some(id => MAIN_QUESTS.includes(id)) ? '#ffd23f' : '#9fd0ff'; }
  if (mark) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = col;
    ctx.fillText(mark, x, y - r - 28);
  }
  // подсказка E рядом
  if (!dialogOpen && Math.hypot(player.x - x, player.y - y) < NPC_RANGE) {
    const label = `${keyName(binds.interact)} — поговорить`;
    ctx.font = '12px ui-monospace, monospace';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.strokeStyle = '#4a4a50'; ctx.lineWidth = 1;
    ctx.fillRect(x - tw / 2 - 8, y + r + 8, tw + 16, 20);
    ctx.strokeRect(x - tw / 2 - 8, y + r + 8, tw + 16, 20);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText(label, x, y + r + 22);
  }
  ctx.restore();
}


// ---------- Дом рыбака у озера, тропинка и рыбак с удочкой ----------
let FISH_HOUSE = null;
let FISH_PATH = [];
function drawFisherHouse(rng, B = FISH_HOUSE) {
  const smithy = false;   // дом рыбака: выцветшие доски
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
    R(0, 140, 200, 90, '#496a48');
    for (let y = 146; y < 226; y += 7) {
      R(0, y, 200, 7, rng() < 0.5 ? '#4f714e' : '#486747');
      R(0, y, 200, 1, 'rgba(40, 22, 8, 0.5)');
      R(0, y + 1, 200, 1, 'rgba(255, 210, 150, 0.07)');
    }
    R(0, 186, 9, 44, '#3a5539');
    R(184, 186, 9, 44, '#3a5539');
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
  R(40, 178, 43, 47, '#263826');
  R(44, 182, 35, 43, '#3c543b');
  for (let x = 47; x < 79; x += 6) {
    R(x, 182, 1, 43, 'rgba(30, 16, 6, 0.55)');
  }
  R(44, 182, 35, 2, '#466245');
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 75.5, oy + 202, 2, 0, Math.PI * 2); tctx.fill();
  tctx.strokeStyle = '#263826'; tctx.lineWidth = 0.8; tctx.stroke();

  // 5. Окно
  R(107, 176, 36, 34, '#263826');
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
  tctx.fillStyle = smithy ? '#3a3d44' : '#283228';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 - 97 * 3, y + 54 * 3, 'rgba(15, 8, 4, 0.55)', 1.2);
    line(97, y + 2, 97 - 97 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.07)', 1);
  }
  tctx.restore();

  tctx.save();
  poly(ROOF_R);
  tctx.fillStyle = smithy ? '#2a2d33' : '#1e241e';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 + 96 * 3, y + 54 * 3, 'rgba(10, 5, 2, 0.6)', 1.2);
    line(97, y + 2, 97 + 96 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.05)', 1);
  }
  tctx.restore();

  tctx.strokeStyle = '#111511';
  tctx.lineWidth = 1.5;
  poly(ROOF_L); tctx.stroke();
  poly(ROOF_R); tctx.stroke();
  line(97, 0, 97, 145, '#111711', 2);
  line(0, 191, 97, 145, '#0f150f', 3);
  line(97, 145, 193, 191, '#0f150f', 3);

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

function nearestTrailPoint(x, y) {
  let best = null, bd = Infinity;
  for (let px = 0; px <= WORLD_W; px += 6) {
    const py = pathY(px / WORLD_W);
    const d = Math.hypot(px - x, py - y);
    if (d < bd) { bd = d; best = [px, py]; }
  }
  for (let py = BR_Y0; py <= WORLD_H; py += 6) {
    const px = branchX(py);
    const d = Math.hypot(px - x, py - y);
    if (d < bd) { bd = d; best = [px, py]; }
  }
  return best;
}
function drawFisherPath(wps) {
  // ломаная по точкам: от двери вдоль фасада и дальше к тропе, обходя дом
  // рисуется тем же способом, что и основная тропа: тень, три слоя земли, россыпь камешков
  const step = 3;
  const pts = [];
  for (let k = 0; k < wps.length - 1; k++) {
    const [ax, ay] = wps[k], [bx, by] = wps[k + 1];
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let i = 0; i < n; i++) pts.push({ x: ax + (bx - ax) * i / n, y: ay + (by - ay) * i / n });
  }
  pts.push({ x: wps[wps.length - 1][0], y: wps[wps.length - 1][1] });
  const rng = mulberry32(4242);
  const [ex0, ey0] = wps[wps.length - 1];
  for (const p of pts) if (Math.hypot(p.x - ex0, p.y - ey0) > 90) softShadow(p.x, p.y + 5, 52, 46, 0.20);
  // у стыка с основной тропой внешние тёмные круги не рисуем: иначе видна дуга внутри дороги
  const endX = wps[wps.length - 1][0], endY = wps[wps.length - 1][1];
  const dEnd = (p) => Math.hypot(p.x - endX, p.y - endY);
  tctx.fillStyle = '#5e4d30';
  for (const p of pts) { if (dEnd(p) <= 44) continue; tctx.beginPath(); tctx.arc(p.x, p.y, 44, 0, Math.PI * 2); tctx.fill(); }
  tctx.fillStyle = '#7d6545';
  for (const p of pts) { if (dEnd(p) <= 30) continue; tctx.beginPath(); tctx.arc(p.x, p.y, 38, 0, Math.PI * 2); tctx.fill(); }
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
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    const r = 1 + rng() * 2.5;
    tctx.fillStyle = '#5a4a35';
    tctx.beginPath(); tctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2); tctx.fill();
    tctx.fillStyle = '#a89878';
    tctx.beginPath(); tctx.arc(x, y, r * 0.8, 0, Math.PI * 2); tctx.fill();
  }
  FISH_PATH = pts.map(p => [p.x, p.y]);
}
// тот же свет (виньетка и солнце), что накладывается на всю карту в конце генерации: применяем только к новым объектам
function relightClipped(addPath) {
  tctx.save();
  tctx.beginPath();
  addPath();
  tctx.clip();
  const vg = tctx.createRadialGradient(
    WORLD_W / 2, WORLD_H / 2, Math.min(WORLD_W, WORLD_H) * 0.40,
    WORLD_W / 2, WORLD_H / 2, Math.max(WORLD_W, WORLD_H) * 0.80
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(22, 32, 18, 0.16)');
  tctx.fillStyle = vg;
  tctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const sun = tctx.createRadialGradient(
    WORLD_W * 0.25, WORLD_H * 0.25, Math.min(WORLD_W, WORLD_H) * 0.10,
    WORLD_W * 0.25, WORLD_H * 0.25, Math.max(WORLD_W, WORLD_H) * 0.85
  );
  sun.addColorStop(0,    'rgba(255, 248, 210, 0.20)');
  sun.addColorStop(0.45, 'rgba(255, 240, 195, 0.07)');
  sun.addColorStop(1,    'rgba(255, 235, 180, 0)');
  tctx.fillStyle = sun;
  tctx.fillRect(0, 0, WORLD_W, WORLD_H);
  tctx.restore();
}
// на тропе не должно быть препятствий: деревья, кусты, камни, декор и круглые препятствия убираем
function clearTrailObstacles() {
  const onTrail = (x, y) => distToPath(x, y) < 50 || FISH_PATH.some(([px, py]) => Math.hypot(px - x, py - y) < 50);
  const decorBlocks = decor.filter(d => onTrail(d.x, d.y)).map(decorObstacle);
  for (const arr of [trees, bushes, cottons, stones, decor]) {
    for (let i = arr.length - 1; i >= 0; i--) {
      const o = arr[i];
      if (o.x !== undefined && onTrail(o.x, o.y)) arr.splice(i, 1);
    }
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if ((o.t === 'c' && onTrail(o.x, o.y) && !(CAMPFIRE && o.x === CAMPFIRE.x && o.y === CAMPFIRE.y)) || (o.t === 'r' && decorBlocks.some(b => b.x === o.x && b.y === o.y))) obstacles.splice(i, 1);
  }
}
function placeFisherman() {
  if (!POND) return;
  const R = POND.r;
  let spot = null;
  for (const a of [-0.9, -0.6, -1.2, -0.3, -1.5, -1.8]) {
    const L = lakeEdge(a);
    const ex = POND.x + Math.cos(a) * R * L, ey = POND.y + Math.sin(a) * R * 0.7 * L;
    const fx = ex + Math.cos(a) * 70, fy = ey + Math.sin(a) * 70;
    const hx = Math.round(fx - 120), hy = Math.round(fy - 255);
    const corners = [[hx, hy], [hx + 193, hy], [hx, hy + 225], [hx + 193, hy + 225], [hx + 96, hy + 112]];
    const ok = corners.every(([x, y]) => x > 60 && y > 60 && x < WORLD_W - 60 && y < WORLD_H - 60 && !inLake(x, y, 30) && distToPath(x, y) > 130);
    if (ok) { spot = { fx, fy, a, hx, hy }; break; }
  }
  if (!spot) return;
  FISH_HOUSE = { hx: spot.hx, hy: spot.hy, w: 193, h: 225, kind: 'fisher' };
  // очищаем место под дом, чтобы деревья и камни не торчали из стен (и их коллизии тоже)
  const inFisherBox = (x, y) => x > FISH_HOUSE.hx - 30 && x < FISH_HOUSE.hx + 223 && y > FISH_HOUSE.hy - 30 && y < FISH_HOUSE.hy + 255;
  for (const arr of [trees, bushes, cottons, stones, decor]) {
    for (let i = arr.length - 1; i >= 0; i--) {
      const o = arr[i];
      if (o.x !== undefined && inFisherBox(o.x, o.y)) arr.splice(i, 1);
    }
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (o.t === 'c' ? inFisherBox(o.x, o.y) : (o.t === 'r' && inFisherBox(o.x + o.w / 2, o.y + o.h / 2))) obstacles.splice(i, 1);
  }
  // тропинка от двери к основной тропе: сначала тропа, потом дом поверх, чтобы тропа не лежала на доме
  const sx = FISH_HOUSE.hx + 61, sy = FISH_HOUSE.hy + 232;   // от двери
  const wx = FISH_HOUSE.hx + 250, wy = FISH_HOUSE.hy + 262;  // вдоль фасада на восток, мимо дома
  const end = nearestTrailPoint(wx, wy);
  if (end) drawFisherPath([[sx, sy], [sx, wy], [wx, wy], end]);
  // осветление тропы делаем до дома: дом рисуется поверх тропы и сам не получает лишний свет
  relightClipped(() => {
    // у стыка радиус осветления такой же, как у нарисованных кругов (иначе видно светлое пятно на дороге)
    const [ex, ey] = FISH_PATH[FISH_PATH.length - 1];
    for (const [x, y] of FISH_PATH) {
      const d = Math.hypot(x - ex, y - ey);
      const r = d <= 30 ? 26 : d <= 44 ? 38 : 44;
      tctx.moveTo(x + r, y); tctx.arc(x, y, r, 0, Math.PI * 2);
    }
  });
  drawFisherHouse(mulberry32(777), FISH_HOUSE);
  // свет дома только по его контуру, а не по прямоугольнику вокруг
  relightClipped(() => {
    const hx = FISH_HOUSE.hx, hy = FISH_HOUSE.hy;
    HOUSE_OUTLINE.forEach(([x, y], i) => (i ? tctx.lineTo(hx + x, hy + y) : tctx.moveTo(hx + x, hy + y)));
    tctx.closePath();
  });
  clearTrailObstacles();
  // рыбак: стоит на берегу и смотрит на воду
  villagers.push({ name: 'Ганс', body: '#3f6e7a', hair: '#6b4a2a', apron: false, beard: true, static: true, fisher: true, quest: 'fish', tree: FISHER_TREE, nodeFn: fisherNodeId,
    x: spot.fx, y: spot.fy, hx: spot.fx, hy: spot.fy, a: spot.a + Math.PI,
    state: 'fish', t: 0, walkT: 0, tx: spot.fx, ty: spot.fy, li: 0,
    lines: ['Рыба сегодня не клюёт, но терпение — половина улова.', 'Хочешь попробовать? Удочку можно сделать из дерева, камня и ниток.'] });
}

// ---------- Основной квест: староста у управы, и квест Матильды про платок ----------
let LOST_SCARF = null;
function placeElder() {
  // (см. ниже: деревья реплик назначаются после создания жителей)
  if (!HALL) return;
  const H = HALL;
  const spots = [[H.hx - 70, H.hy + H.h - 40], [H.hx + H.w + 60, H.hy + H.h - 40], [H.hx + H.w / 2, H.hy + H.h + 60], [H.hx - 120, H.hy + H.h / 2]];
  const spot = spots.find(([x, y]) => freeAt(x, y, 14) && distToPath(x, y) > 40) || spots[0];
  villagers.push({ name: 'Освальд', body: '#7a3b3b', hair: '#d9d2c0', apron: false, beard: true, static: true, quest: 'skel', tree: ELDER_TREE, nodeFn: elderNodeId, accepts: ['letter'],
    x: spot[0], y: spot[1], hx: spot[0], hy: spot[1], state: 'wait', t: 0, tx: spot[0], ty: spot[1], walkT: 0, li: 0,
    lines: ['Деревня в опасности, путник.'] });
  const mat = villagers.find(v => v.name === 'Матильда');
  if (mat) { mat.quest = 'scarf'; mat.quests = ['scarf']; mat.turnIns = ['anniv']; mat.tree = MATILDA_TREE; mat.nodeFn = matildaNodeId; }
  const ulrich = villagers.find(v => v.name === 'Ульрих');
  if (ulrich) { ulrich.quest = 'gift'; ulrich.quests = ['gift', 'jam']; ulrich.accepts = ['anniv']; ulrich.tree = ULRICH_TREE; ulrich.nodeFn = ulrichNodeId; }
  const hugo = villagers.find(v => v.name === 'Гуго');
  if (hugo) { hugo.tree = HUGO_TREE; hugo.nodeFn = hugoNodeId; }
}
function placeScarf() {
  // платок лежит в лесу; место фиксированное (свой генератор), поэтому одинаковое после перезагрузки
  LOST_SCARF = null;
  const rng = mulberry32(31337);
  for (let i = 0; i < 2000; i++) {
    const x = FOREST.x0 + 60 + rng() * (FOREST.x1 - FOREST.x0 - 120);
    const y = FOREST.y0 + 60 + rng() * (FOREST.y1 - FOREST.y0 - 120);
    if (freeAt(x, y, 12) && !inHouseArea(x, y, 60) && distToPath(x, y) > 80 && !inLake(x, y, 60)) { LOST_SCARF = { x, y }; return; }
  }
}
function scarfVisible() {
  return !!LOST_SCARF && loc === 'surface' && !quest.done.scarf && countOf('lost_scarf') === 0;
}
function drawScarf() {
  if (!scarfVisible()) return;
  const { x, y } = LOST_SCARF;
  const bob = Math.sin(gameTime * 2) * 1.2;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x + 3, y + 6, 10, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 4 + bob); ctx.lineTo(x + 10, y - 4 + bob); ctx.lineTo(x, y + 9 + bob); ctx.closePath();
  ctx.fillStyle = '#c2567a'; ctx.fill(); ctx.strokeStyle = '#6a2a3e'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 6, y - 1 + bob); ctx.lineTo(x + 6, y - 1 + bob);
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.setLineDash([]);
  if (Math.hypot(player.x - x, player.y - y) < NPC_RANGE && !dialogOpen) {
    const label = `${keyName(binds.interact)} — подобрать`;
    ctx.font = '12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.fillRect(x - tw / 2 - 8, y + 14, tw + 16, 20);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText(label, x, y + 28);
  }
  ctx.restore();
}
function tryScarf() {
  if (!scarfVisible()) return false;
  if (Math.hypot(player.x - LOST_SCARF.x, player.y - LOST_SCARF.y) > NPC_RANGE) return false;
  if (!addItem('lost_scarf')) { toast('Нет места в инвентаре'); return true; }
  LOST_SCARF = null;
  showGain('Получено: Платок Матильды');
  syncQuest();
  renderQuest();
  saveGame();
  return true;
}
// ---- реплики старосты Освальда (основной квест) ----
const ELDER_TREE = {
  offer: {
    questId: 'skel', showReward: true,
    text: 'Из руин на востоке вышли скелеты. Они нападают на путников у самого леса, и никто не знает, кто их поднял. Что-то будит мертвецов, и я не могу понять, что именно. Убей троих и вернись ко мне.',
    options: [
      { label: 'Я разберусь со скелетами.', accept: 'skel' },
      { label: 'Что это за руины?', next: 'ruins' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  ruins: {
    text: 'Руины остались от старого замка. Раньше там несли стражу, а теперь их кости поднимаются по ночам. Кости сами не встают. За этим стоит сила, которой я не знаю. Может, ты найдёшь её следы.',
    options: [{ label: 'Назад.', next: 'offer' }]
  },
  busy: {
    questId: 'skel',
    text: 'Скелеты ещё бродят в руинах, и сила, что их поднимает, никуда не ушла. Иди, путник, и возвращайся, когда управишься.',
    options: [{ label: 'Понял, иду.', close: true, muted: true }]
  },
  ready: {
    questId: 'skel', showReward: true,
    text: 'Деревня в безопасности! Ты настоящий герой. Но откуда пришли скелеты и кто их поднял, я так и не понял. Вот твоя награда.',
    options: [
      { label: 'Сдать работу.', turnIn: 'skel' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Благодарю тебя, путник. Деревня спокойна, но тишина меня не успокаивает. Неизвестная сила, что подняла скелетов, всё ещё где-то рядом.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  }
};
const ELDER_BOSS_TREE = {
  bossOffer: {
    text: 'Скелеты в руинах — лишь слуги неизвестной силы. Их повелитель, Скелет-король, поднялся на арене справа от руин. Кто поднял и его, я не знаю. Победи его, и, может, мы выйдем на след.',
    options: [
      { label: 'Я найду короля.', accept: 'boss' },
      { label: 'Где арена?', next: 'bossArena' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  bossArena: {
    text: 'Арена лежит справа от руин, за старыми колоннами. Там ты его и найдёшь.',
    options: [{ label: 'Назад.', next: 'bossOffer' }]
  },
  bossBusy: {
    questId: 'boss',
    text: 'Скелет-король ещё жив. Вызови его на арене и одолей.',
    options: [{ label: 'Понял, иду.', close: true, muted: true }]
  },
  bossReady: {
    questId: 'boss', showReward: true,
    text: 'Король повержен! Ты спас деревню. Вот твоя награда. А ещё, дом с красной крышей теперь твой. Зайди в него через дверь (E). Но сила, что подняла короля, осталась неизвестной.',
    options: [
      { label: 'Сдать работу.', turnIn: 'boss' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  bossDone: {
    text: 'Король скелетов повержен, и руины снова тихи. Но тишина обманчива. Кто-то или что-то всё ещё тянет мертвецов из земли. Спасибо тебе, герой.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  }
};
Object.assign(ELDER_TREE, ELDER_BOSS_TREE);
const ELDER_LETTER_TREE = {
  letterOffer: {
    text: 'Скелеты поднимаются из руин не сами по себе. Кто-то или что-то будит их, и я до сих пор не знаю, что это за сила. Она добралась и до песков. Когда-то я закрыл ворота перед людьми из пустыни и теперь жалею об этом. Возьми письмо и передай его Самиру. Против неизвестной силы нам нужны общие руки.',
    options: [
      { label: 'Я передам письмо.', accept: 'letter' },
      { label: 'Назад.', next: 'start' }
    ]
  }
};
Object.assign(ELDER_TREE, ELDER_LETTER_TREE);
// ---- Освальд рассказывает про жителей деревни ----
const PEOPLE_TREE = {
  people: {
    text: 'Про кого из жителей тебе рассказать?',
    options: [
      { label: 'Ульрих.', next: 'pUlrich' },
      { label: 'Матильда.', next: 'pMatilda' },
      { label: 'Гуго.', next: 'pHugo' },
      { label: 'Вальтер.', next: 'pWalter' },
      { label: 'Годфрид.', next: 'pGodfrid' },
      { label: 'Ганс.', next: 'pHans' },
      { label: 'Назад.', next: 'start', muted: true }
    ]
  },
  pUlrich: { text: 'Ульрих — наш строитель. Он ставит дома и чинит всё, что ломается в деревне.', options: [{ label: 'Назад.', next: 'people' }] },
  pMatilda: { text: 'Матильда — горожанка. Её платок дорог ей как подарок, и она очень его бережёт.', options: [{ label: 'Назад.', next: 'people' }] },
  pHugo: { text: 'Гуго — продавец. Торгует тем, что нужно деревне. Если нужны ресурсы или хочешь что-то продать, загляни к нему.', options: [{ label: 'Назад.', next: 'people' }] },
  pWalter: { text: 'Вальтер — дровосек. Целыми днями рубит лес за деревней. Дрова нужны всем, так что его работа очень важна.', options: [{ label: 'Назад.', next: 'people' }] },
  pGodfrid: { text: 'Годфрид — кузнец. Делает инструменты и оружие из железа, которое приносят из шахты.', options: [{ label: 'Назад.', next: 'people' }] },
  pHomeYes: { text: 'Дом с красной крышей теперь твой. Это деревянная избушка с красной обшивкой, стоит в деревне под тропой, слева от соседних домов. Внутри две комнаты: в большой стоит кровать, в маленькой можно установить ритуальный круг. Сундук для вещей ставится клавишей R, открывается клавишей E. Дверь у пристройки.', options: [{ label: 'Назад.', next: 'start' }] },
  pHomeNo: { text: 'В деревне есть пустой домик. Если поможешь деревне, он будет твой.', options: [{ label: 'Назад.', next: 'start' }] },
  pHans: { text: 'Ганс — рыбак. Ловит рыбу в озере у деревни. Если хочешь помочь с уловом, он будет рад.', options: [{ label: 'Назад.', next: 'people' }] }
};
Object.assign(ELDER_TREE, PEOPLE_TREE);
function elderNodeId(id) {
  if (id === 'pHome') return homeOwned ? 'pHomeYes' : 'pHomeNo';
  if (id !== 'start') return id;
  if (qReady('skel')) return 'ready';
  if (qActive('skel')) return 'busy';
  if (qReady('boss')) return 'bossReady';
  if (qActive('boss')) return 'bossBusy';
  if (quest.done.boss) return 'bossDone';
  if (quest.done.skel) return canAccept('boss') ? 'bossOffer' : 'done';
  return 'offer';
}
// ---- письмо Самиру (пустынная деревня) ----
const SAMIR_TREE = {
  idle: {
    text: 'Так вот кто пришёл. Из той деревни, что закрыла ворота в бурю? Что тебе нужно?',
    options: [
      { label: 'Меня прислал Освальд.', next: 'talk' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  talk: {
    text: 'Освальд... Значит, он наконец понял, что был неправ. Что он написал?',
    options: [
      { label: 'Что случилось между вами?', next: 'feud' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  feud: {
    text: 'Тогда в пустыне поднялась буря, и нас было больше сорока. Мы два дня стояли у ваших ворот с детьми и стариками. Освальд не открыл. Мы ушли в пески, и с тех пор наши тропы разошлись. Пусть письмо скажет то, что он не сказал тогда.',
    options: [{ label: 'Назад.', next: 'talk' }]
  },
  lost: {
    text: 'Письмо от Освальда ты где-то потерял. Без него я не стану говорить о примирении. Вернись к Освальду, если сможешь.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  },
  got: {
    questId: 'letter', showReward: true,
    text: 'Письмо... Наконец-то. Скажи Освальду, что мы помним и то, что было, и то, что он решил изменить. Скелеты добрались и до наших холмов, хотя руины были далеко. Никто из нас не знает, что их поднимает. Поэтому мы готовы говорить.',
    options: [
      { label: 'Отдать письмо Самиру.', turnIn: 'letter' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Письмо прочитано, и старый спор понемногу уходит в песок. Передай Освальду: ворота пустынной деревни снова открыты. Если скелеты придут к вам, мы поможем.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  }
};
Object.assign(SAMIR_TREE, {
  keyOffer: {
    text: 'Письмо прочитано, и старый спор уходит в песок. Передай Освальду: ворота пустынной деревни открыты. Теперь о другом. В глубине пустыни, на юго-востоке, есть старая шахта. Её вход заперт, а ключ остался у меня. Возьмёшь его?',
    options: [
      { label: 'Возьму ключ.', accept: 'key' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  keyBusy: {
    text: 'Ключ от шахты у тебя? Шахта лежит на холме с рельсами. Вход откроется ключом.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  },
  keyDone: {
    text: 'Шахта открыта. Если найдёшь там ответы о том, что поднимает скелетов, расскажи нам.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  }
});
// ---- квест «Магия в панцире»: Самир -> Лейла (изучение 5 минут) -> башня магов ----
Object.assign(SAMIR_TREE, {
  loreOffer: {
    text: 'Ты вернулся из шахты живым? Расскажи, что там нашёл.',
    options: [
      { label: 'Я убил скорпиона в шахте. Он вылез из песка.', next: 'loreTell' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  loreTell: {
    text: 'Скорпион в шахте... Значит, скелеты и скорпионы не сами по себе. Отдай 1 панцирь скорпиона Лейле: она маг, пусть изучит его.',
    options: [
      { label: 'Хорошо, возьму задание.', accept: 'lore' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  loreWait: {
    text: 'Панцирь ещё у тебя? Отнеси его Лейле, она живёт в своём доме в деревне.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  }
});
const LEYLA_TREE = {
  idle: {
    text: 'Я маг. Смотрю на песок и на то, что из него выходит. Что тебе нужно?',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  },
  give: {
    text: 'Самир сказал, что ты принёс что-то из шахты. Покажи, я посмотрю.',
    options: [
      { label: 'Отдать 1 панцирь скорпиона на изучение.', run: loreGive },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  studying: {
    textFn: () => 'Я пока изучаю твою находку, подожди ' + Math.max(1, Math.ceil((quest.act.lore.until - Date.now()) / 60000)) + ' мин.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  },
  ready: {
    text: 'Я изучила панцирь. На нём магические следы: кто-то управляет магией, и он призвал и скелетов, и скорпиона. Ищи его в башне магов.',
    options: [
      { label: 'Понятно, я отправлюсь туда.', turnIn: 'lore' },
      { label: 'Мне пора, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Башня магов ждёт тебя. Будь осторожен.',
    options: [{ label: 'Мне пора, прощай.', close: true, muted: true }]
  }
};
function leyNodeId(id) {
  if (id !== 'start') return id;
  if (qReady('lore')) return 'ready';
  if (quest.act.lore && quest.act.lore.until) return 'studying';
  if (qActive('lore')) return 'give';
  if (quest.done.lore) return 'done';
  return 'idle';
}
function loreGive() {
  const st = quest.act.lore;
  if (!st || st.until) return;
  if (countOf('scorpion_shell') < 1) { toast('Нужен панцирь скорпиона'); return; }
  removeItem('scorpion_shell', 1);
  st.until = Date.now() + 5 * 60 * 1000;
  renderQuest(); renderHotbar(); closeDialog(); saveGame();
  toast('Лейла начала изучать панцирь: 5 минут');
}
// таймер изучения: по истечении 5 минут квест становится готовым к сдаче
function loreTick() {
  const st = quest.act.lore;
  if (!st || !st.until) return;
  if (Date.now() >= st.until) {
    st.until = 0; st.progress = 1;
    toast('Лейла закончила изучение панциря. Вернись к ней.');
    saveGame();
  }
  renderQuest();
}
setInterval(loreTick, 1000);
Object.assign(SAND_VILLAGER_DEFS.find(d => d.name === 'Лейла'), { tree: LEYLA_TREE, nodeFn: leyNodeId, turnIn: 'lore', giveFor: 'lore' });
function samirNodeId(id) {
  if (id !== 'start') return id;
  if (canAccept('lore')) return 'loreOffer';
  if (qActive('lore') && !quest.act.lore.until) return 'loreWait';
  if (qReady('letter')) return 'got';
  if (qActive('letter')) return 'lost';
  if (!quest.done.letter) return 'idle';
  if (qActive('key')) return 'keyBusy';
  if (quest.done.key) return 'keyDone';
  return 'keyOffer';
}
Object.assign(SAND_VILLAGER_DEFS.find(d => d.name === 'Самир'), { tree: SAMIR_TREE, nodeFn: samirNodeId, turnIn: 'letter', accepts: ['key', 'lore'] });
// ---- реплики Матильды (платок) ----
const MATILDA_TREE = {
  offer: {
    questId: 'scarf', showReward: true,
    text: 'Ох, я потеряла свой платок где-то в лесу. Это подарок мужа, очень его берегу. Не найдёшь?',
    options: [
      { label: 'Я поищу его.', accept: 'scarf' },
      { label: 'Где его искать?', next: 'hint' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  hint: {
    text: 'Я гуляла по лесу на юго-востоке, за большими деревьями. Скорее всего, он зацепился где-то там.',
    options: [{ label: 'Назад.', next: 'offer' }]
  },
  busy: {
    questId: 'scarf',
    text: 'Платок где-то в лесу на юго-востоке. Поищи, пожалуйста.',
    options: [{ label: 'Хорошо, поищу.', close: true, muted: true }]
  },
  ready: {
    questId: 'scarf', showReward: true,
    text: 'Мой платок! Спасибо тебе, ты очень добрый человек.',
    options: [
      { label: 'Отдать платок.', turnIn: 'scarf' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Спасибо, что вернул платок. Теперь я снова спокойна.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  }
};
Object.assign(MATILDA_TREE, {
  ready: {
    questId: 'scarf', showReward: true,
    text: 'Мой платок! Спасибо тебе. Сегодня годовщина нашей дружбы с Ульрихом. Подари ему этот платок, пожалуйста.',
    options: [
      { label: 'Передам Ульриху.', turnIn: 'scarf' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  afterScarf: {
    text: 'Ты уже отдал платок Ульриху? Жду от него варенье.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  },
  annivOffer: {
    text: 'Ульрих обещал сварить варенье. Жду его, а потом отнеси мне.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  },
  annivBusy: {
    text: 'Варенье ещё у тебя? Неси его ко мне.',
    options: [{ label: 'Хорошо, принесу.', close: true, muted: true }]
  },
  annivReady: {
    questId: 'anniv', showReward: true,
    text: 'Варенье! Какой сладкий подарок. Спасибо тебе, что помог нам.',
    options: [
      { label: 'Отдать варенье.', turnIn: 'anniv' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  annivDone: {
    text: 'Мы с Ульрихом очень рады. Спасибо тебе за дружбу.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  }
});
function matildaNodeId(id) {
  if (id !== 'start') return id;
  if (qReady('scarf')) return 'ready';
  if (qActive('scarf')) return 'busy';
  if (qReady('anniv')) return 'annivReady';
  if (qActive('anniv')) return 'annivBusy';
  if (quest.done.anniv) return 'annivDone';
  if (quest.done.scarf) return quest.done.jam ? 'annivOffer' : 'afterScarf';
  return 'offer';
}
// ---- реплики Ульриха (подарок Матильде и варенье) ----
// Ритуальный круг: продаёт Ульрих, появляется в малой комнате дома (пока без функционала)
const RITUAL_CIRCLE = { price: 600, x: 925, y: 380, r: 62 };
let ritualCircleOwned = false;
// Скиллы у ритуального круга: изучение за эссенции и уровень, слоты Z/X/C
const SPIN_SKILL = { id: 'spin', name: 'Вращение клинка', cost: { id: 'essence', count: 20 }, level: 5, icon: 'spin', cd: 10, dur: 2, mult: 1.5, reach: 90,
  desc: 'Вращаясь, бьёт всех врагов рядом с повышенным уроном (×2.5). Перезарядка 5 с. Нужен меч в руке.' };
const HEAL_SKILL = { id: 'heal', name: 'Исцеление', cost: { id: 'forest_essence', count: 15 }, level: 1, icon: 'heal', cd: 10, heal: 0.2,
  desc: 'Восстанавливает 20% макс. HP. Перезарядка 10 с.' };
const RITUAL_SKILLS = { spin: SPIN_SKILL, heal: HEAL_SKILL };
const skillLearned = { spin: false, heal: false };
const SKILL_COLUMNS = { Z: ['spin', null], X: [null, null], C: ['heal', null] };   // какие скиллы доступны на клавишу (null — пустая ячейка)
const skillEquipped = { Z: null, X: null, C: null };   // экипированный скилл клавиши
let ritualSel = null;   // скилл, показанный в верхней панели (только после клика) или null
const spinFx = { t: -1, cd: 0, hits: 0, base: 0 };   // t: время анимации (-1 — не крутится), cd: перезарядка
const healFx = { cd: 0 };          // перезарядка исцеления
const ULRICH_TREE = {
  offer: {
    questId: 'gift', showReward: true,
    text: 'Матильда прислала тебя? Сегодня годовщина нашей дружбы. Если у тебя её платок, отдай его мне, пожалуйста.',
    options: [
      { label: 'Вот платок.', accept: 'gift' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  busy: {
    questId: 'gift',
    text: 'Платок Матильды у тебя? Принеси его мне.',
    options: [{ label: 'Хорошо, принесу.', close: true, muted: true }]
  },
  ready: {
    questId: 'gift', showReward: true,
    text: 'Какой чудесный платок! Спасибо. Теперь собери двадцать ягод, чтобы я сварил варенье для Матильды.',
    options: [
      { label: 'Отдать платок.', turnIn: 'gift' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  jamOffer: {
    questId: 'jam', showReward: true,
    text: 'Собери двадцать ягод в лесу и принеси мне. Я сварю из них варенье, которое ты отнесёшь Матильде.',
    options: [
      { label: 'Соберу ягоды.', accept: 'jam' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  jamBusy: {
    questId: 'jam',
    text: 'Ягод пока мало. Собери двадцать штук и возвращайся.',
    options: [{ label: 'Хорошо, соберу.', close: true, muted: true }]
  },
  jamReady: {
    questId: 'jam', showReward: true,
    text: 'Ягоды собраны! Я быстро сварю варенье. Вот, держи, отнеси его Матильде.',
    options: [
      { label: 'Забрать варенье.', turnIn: 'jam' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  jamDone: {
    text: 'Варенье уже у Матильды? Надеюсь, ей понравится.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  },
  annivOffer: {
    text: 'Варенье готово! Отнеси его Матильде, она ждёт сладкого подарка.',
    options: [
      { label: 'Возьму варенье, отнесу Матильде.', accept: 'anniv' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  annivBusy: {
    text: 'Варенье ещё у тебя? Отнеси его Матильде.',
    options: [{ label: 'Хорошо, отнесу.', close: true, muted: true }]
  },
  annivDone: {
    text: 'Матильда довольна вареньем? Передай ей от меня привет.',
    options: [{ label: 'Мне нужно идти, прощай.', close: true, muted: true }]
  },
  shopOffer: {
    text: `У меня есть ритуальный круг. Его можно установить в доме. Стоит он ${RITUAL_CIRCLE.price} монет.`,
    options: [
      { label: `Купить ритуальный круг (${RITUAL_CIRCLE.price} монет).`, buy: 'ritual' },
      { label: 'Назад.', next: 'start' }
    ]
  },
  shopOwned: {
    text: 'Ритуальный круг уже стоит в твоём доме.',
    options: [{ label: 'Назад.', next: 'start' }]
  }
};
// пункт «магазин» есть во всех репликах Ульриха, перед последним пунктом (обычно «прощай»)
for (const k of Object.keys(ULRICH_TREE)) {
  if (k.startsWith('shop')) continue;
  const opts = ULRICH_TREE[k].options;
  opts.splice(opts.length - 1, 0, { label: 'Покажи товары.', next: 'shop' });
}
function ulrichNodeId(id) {
  if (id === 'shop') return ritualCircleOwned ? 'shopOwned' : 'shopOffer';
  if (id !== 'start') return id;
  if (qReady('jam')) return 'jamReady';
  if (qActive('jam')) return 'jamBusy';
  if (qActive('anniv')) return 'annivBusy';
  if (quest.done.anniv) return 'annivDone';
  if (quest.done.jam) return 'annivOffer';
  if (quest.done.gift) return 'jamOffer';
  if (qReady('gift')) return 'ready';
  if (qActive('gift')) return 'busy';
  return 'offer';
}
const FISHER_TREE = {
  offer: {
    questId: 'fish', showReward: true,
    text: 'Озеро сегодня клюёт плохо, но терпение всё равно окупается. Принеси мне одного тунца, и я заплачу за труды.',
    options: [
      { label: 'Я наловлю рыбы.', accept: 'fish' },
      { label: 'Как ловить рыбу?', next: 'how' },
      { label: 'Я хочу продать рыбу.', shop: 'fish' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  how: {
    text: 'Сделай удочку в «Крафт» → «Инструменты», подойди к воде у озера и нажми E. Пойманная рыба сразу попадёт в рюкзак.',
    options: [{ label: 'Назад.', next: 'offer' }]
  },
  busy: {
    questId: 'fish',
    text: 'Рыбы пока мало. Закидывай удочку и возвращайся.',
    options: [
      { label: 'Хорошо, попробую.', close: true, muted: true },
      { label: 'Я хочу продать рыбу.', shop: 'fish' }
    ]
  },
  ready: {
    questId: 'fish', showReward: true,
    text: 'Отличный улов! Вот твоя плата.',
    options: [
      { label: 'Отдать рыбу.', turnIn: 'fish' },
      { label: 'Я хочу продать рыбу.', shop: 'fish' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Спасибо за рыбу. Озеро щедро к тем, кто терпелив.',
    options: [
      { label: 'Я хочу продать рыбу.', shop: 'fish' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  }
};
function fisherNodeId(id) {
  if (id !== 'start') return id;
  if (qReady('fish')) return 'ready';
  if (qActive('fish')) return 'busy';
  if (quest.done.fish) return 'done';
  return 'offer';
}
// ближайший житель с квестом, к которому можно подойти и открыть окно
function nearQuestNpc() {
  if (loc !== 'surface') return null;
  let best = null, bd = NPC_RANGE;
  for (const v of villagers) {
    if (!v.tree) continue;
    const d = Math.hypot(player.x - v.x, player.y - v.y);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
let activeNpc = null;
function nearBlacksmith() {
  return Math.hypot(player.x - blacksmith.x, player.y - blacksmith.y) < NPC_RANGE;
}
function nearLumberjack() {
  return Math.hypot(player.x - lumberjack.x, player.y - lumberjack.y) < NPC_RANGE;
}

// дерево диалога
const DIALOG_TREE = {
  start: {
    text: 'Приветствую, путник! Мне нужна твоя помощь с заготовкой леса на зиму.',
    options: [
      { label: 'Чем я могу помочь?', next: 'help' },
      { label: 'Расскажи подробнее о лесе.', next: 'forest' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  ready: {
    text: 'Вижу, дрова уже у тебя! Десять поленьев — отличная работа.',
    options: [
      { label: 'Сдать дрова.', turnIn: 'chop' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  done: {
    text: 'Спасибо за помощь, путник. Этой зимой в доме будет тепло.',
    options: [
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  busy: {
    text: 'Ты уже взял задание. Как только закончишь, возвращайся ко мне.',
    options: [
      { label: 'Расскажи подробнее о лесе.', next: 'forest' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  help: {
    text: 'Нужно нарубить 10 дров для зимнего запаса. Возьми мой старый топор. Он ржавый, но справится.',
    options: [
      { label: 'Я возьмусь за это.', accept: 'chop' },
      { label: 'Назад.', next: 'start' }
    ]
  },
  wolfOffer: {
    text: 'Справа, за деревьями, поселилась стая волков. Ребятишек пугают у самой тропы. Перебей пятерых, и я заплачу.',
    options: [
      { label: 'Я займусь волком.', accept: 'wolf' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  readyWolf: {
    text: 'Все пятеро? Вот это работа. Теперь на тропе снова спокойно.',
    options: [
      { label: 'Сдать работу.', turnIn: 'wolf' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  forest: {
    text: 'Лес за тропой старый и густой. Деревьев много, так что руби смело.',
    options: [
      { label: 'Назад.', next: 'start' }
    ]
  }
};

function dialogNodeId(id) {
  if (id !== 'start') return id;
  if (qReady('chop')) return 'ready';
  if (qReady('wolf')) return 'readyWolf';
  if (qActive('chop') || qActive('wolf')) return 'busy';
  if (quest.done.wolf) return 'done';
  if (quest.done.chop) return 'wolfOffer';
  return 'start';
}

function smithNodeId(id) {
  if (id !== 'start') return id;
  if (qReady('smith')) return 'smithReady';
  if (qActive('smith')) return 'smithBusy';
  if (!quest.done.smith) return 'smithOffer';
  if (qReady('forge')) return 'forgeReady';
  if (qActive('forge')) return 'forgeBusy';
  if (!quest.done.forge) return 'forgeOffer';
  return 'smithDone';
}
const SMITH_TREE = {
  smithOffer: {
    text: 'Горн гаснет, а железа у меня нет. Возьми старую кирку, она ржавая, но крепкая. Сходи в шахту и принеси мне пять штук железной руды.',
    options: [
      { label: 'Я возьмусь за это.', accept: 'smith' },
      { label: 'Что ты куёшь?', next: 'work' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  smithBusy: {
    text: 'Руда сама не придёт. Иди в шахту с киркой и принеси пять штук.',
    options: [
      { label: 'Понял, пойду в шахту.', close: true, muted: true }
    ]
  },
  smithReady: {
    text: 'Вот это железо! Из такой руды выкую хороший клинок. Спасибо, путник.',
    options: [
      { label: 'Сдать руду.', turnIn: 'smith' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  forgeOffer: {
    text: 'Хороший инструмент стоит дорого. Скуй мне железную кирку, железный топор и железный меч. Покажи их мне, я оценю работу и заплачу.',
    options: [
      { label: 'Я сделаю их.', accept: 'forge' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  forgeBusy: {
    text: 'Все три инструмента должны лежать у тебя в рюкзаке или на быстром доступе.',
    options: [
      { label: 'Понял, займусь.', close: true, muted: true }
    ]
  },
  forgeReady: {
    text: 'Кирка, топор и меч, и все из железа! Отличная работа. Вот твоя плата.',
    options: [
      { label: 'Сдать инструменты.', turnIn: 'forge' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  smithDone: {
    text: 'Клинок я уже выковал. Береги себя в лесу.',
    options: [
      { label: 'Спасибо, прощай.', close: true, muted: true }
    ]
  },
  busy: {
    text: 'Сначала закончи дело, за которое взялся. Потом поговорим о железе.',
    options: [
      { label: 'Хорошо, прощай.', close: true, muted: true }
    ]
  },
  start: {
    text: 'Тут жарко, как в аду, но работа не ждёт. Чем могу помочь?',
    options: [
      { label: 'Что ты куёшь?', next: 'work' },
      { label: 'Как здесь живётся?', next: 'life' },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  },
  work: {
    text: 'Пока у меня простые заказы. Деревянный меч ты можешь сделать сам во вкладке «Крафт», а для железа я жду хорошую руду.',
    options: [
      { label: 'Назад.', next: 'start' }
    ]
  },
  life: {
    text: 'Вальтер привозит уголь, а волки по ночам шалят у тропы. Береги себя, путник.',
    options: [
      { label: 'Назад.', next: 'start' }
    ]
  }
};
const dlgDefaultAvatar = document.querySelector('.dlg-avatar').innerHTML;
const SMITH_AVATAR = `<svg viewBox="0 0 56 56" width="56" height="56">
  <rect width="56" height="56" fill="#1f1f22"/>
  <circle cx="28" cy="25" r="13" fill="#d9b48f"/>
  <path d="M14 30 Q18 46 28 46 Q38 46 42 30 Q38 40 28 40 Q18 40 14 30 Z" fill="#8c9096"/>
  <path d="M15 22 Q28 8 41 22 L40 19 Q28 12 16 19 Z" fill="#5a5e66"/>
  <circle cx="23" cy="25" r="1.6" fill="#1a0e08"/>
  <circle cx="33" cy="25" r="1.6" fill="#1a0e08"/>
</svg>`;

function npcAvatar(v) {
  const beard = v.beard ? `<path d="M19 31 Q28 44 37 31 Q35 39 28 40 Q21 39 19 31 Z" fill="${v.hair}"/>` : '';
  return `<svg viewBox="0 0 56 56" width="56" height="56">
  <rect width="56" height="56" fill="#1f1f22"/>
  <path d="M10 56 Q12 38 28 37 Q44 38 46 56 Z" fill="${v.body}"/>
  <circle cx="28" cy="24" r="12" fill="#d9b48f"/>
  <path d="M15 22 Q28 8 41 22 L40 18 Q28 11 16 18 Z" fill="${v.hair}"/>
  <circle cx="23" cy="25" r="1.6" fill="#1a0e08"/>
  <circle cx="33" cy="25" r="1.6" fill="#1a0e08"/>
  ${beard}</svg>`;
}
function renderDialog(id) {
  const npc = activeNpc;
  const isSmith = npc === blacksmith;
  const tree = npc.tree || (isSmith ? SMITH_TREE : DIALOG_TREE);
  const nodeId = npc.nodeFn ? npc.nodeFn(id) : (isSmith ? smithNodeId(id) : dialogNodeId(id));
  const node = tree[nodeId];
  document.querySelector('.dlg-name').textContent = npc.name;
  document.querySelector('.dlg-avatar').innerHTML = isSmith ? SMITH_AVATAR : (npc.tree ? npcAvatar(npc) : dlgDefaultAvatar);
  let text = node.textFn ? node.textFn() : node.text;
  if (node.questId) {
    const q = QUESTS[node.questId], st = quest.act[node.questId];
    if (node.showReward) text += `\n\nНаграда: ${q.reward.xp} XP и ${q.reward.coins} монет.`;
    if (st) text += `\n\nЗадание «${q.title}»: ${Math.min(st.progress, q.target)} из ${q.target}.`;
  }
  document.getElementById('dlgText').textContent = text;
  const box = document.getElementById('dlgOptions');
  box.innerHTML = '';
  const opts = node.options.slice();
  // у Освальда в главных ответах есть пункт про жителей, он идёт перед «прощай»
  if (npc.name === 'Освальд' && opts.some(o => o.close)) {
    const at = opts.findIndex(o => o.close);
    const extra = [{ label: 'Расскажи мне про людей.', next: 'people' }, { label: 'Расскажи про дом.', next: 'pHome' }];
    if (canAccept('letter')) extra.push({ label: 'Есть вести из пустынной деревни?', next: 'letterOffer' });
    opts.splice(at, 0, ...extra);
  }
  for (const opt of opts) {
    if (opt.accept && !canAccept(opt.accept)) continue;
    const b = document.createElement('button');
    b.className = 'dlg-opt' + (opt.muted ? ' muted' : '');
    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    arrow.textContent = '›';
    const label = document.createElement('span');
    label.textContent = opt.label;
    if (opt.accept) {
      // ответ, после которого берётся квест, помечаем восклицательным знаком
      const qm = document.createElement('span');
      // главный квест (скелеты и босс) — жёлтым, побочные — синим
      qm.className = MAIN_QUESTS.includes(opt.accept) ? 'qmark main' : 'qmark';
      qm.textContent = '!';
      b.append(qm);
    }
    b.append(arrow, label);
    b.addEventListener('click', () => {
      if (opt.accept) acceptQuest(opt.accept);
      else if (opt.turnIn) completeQuest(opt.turnIn);
      else if (opt.run) opt.run();
      else if (opt.buy) buyRitualCircle();
      else if (opt.shop) { closeDialog(); openHugoShop(typeof opt.shop === 'string' ? opt.shop : 'hugo'); }
      else if (opt.close) closeDialog();
      else renderDialog(opt.next);
    });
    box.appendChild(b);
  }
}

