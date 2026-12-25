// ---------- Мир ----------
const terrainCanvas = document.createElement('canvas');
let tctx = terrainCanvas.getContext('2d');   // переключается на спрайт при повороте построек
// препятствия: {t:'c', x, y, r} или {t:'r', x, y, w, h}
const obstacles = [];
let HOUSE = null;
let SMITHY = null;     // дом кузнеца
let COTTAGE = null;    // жилой дом с соломенной крышей
let HOUSE2 = null;
let HOUSE3 = null;
let HUT = null;        // низкая избушка с пологой крышей и поленницей     // третий деревянный дом деревни
let HALL = null;       // главное здание деревни: управа с колоннами и башенкой     // ещё один деревянный дом, такой же как первый

function pathY(t) {
  return WORLD_H * 0.5
       + Math.sin(t * Math.PI * 3) * 180
       + Math.sin(t * Math.PI * 7) * 60;
}
// боковая тропинка: отходит от центра основной тропы и уходит к нижнему краю карты
let BR_X0 = 0, BR_Y0 = 0;            // задаются в generateTerrain по текущему размеру мира
function branchX(y) {
  const k = (y - BR_Y0) / (WORLD_H - BR_Y0);
  return BR_X0 + Math.sin(k * Math.PI * 2.2) * 70 + k * 40;
}
function distToPath(x, y) {
  let d = Math.abs(y - pathY(x / WORLD_W));
  if (y > BR_Y0) d = Math.min(d, Math.abs(x - branchX(y)));
  return d;
}

// домик целиком лежит над тропой
function placeHouse() {
  const w = 193, h = 225;
  const hx = BR_X0 - 330;                 // деревня: дома стоят кучно у развилки
  let minPath = Infinity;
  for (let x = hx - 60; x <= hx + w + 60; x += 8) {
    minPath = Math.min(minPath, pathY(x / WORLD_W));
  }
  const hy = Math.max(120, Math.round(minPath - 60 - h));
  HOUSE = { hx, hy, w, h };
}
// кузница стоит над тропой, как и первый дом: дверь смотрит вниз, на тропу
function placeSmithy() {
  const w = 193, h = 225;
  const hx = BR_X0 + 40;
  let minPath = Infinity;
  for (let x = hx - 60; x <= hx + w + 60; x += 8) {
    minPath = Math.min(minPath, pathY(x / WORLD_W));
  }
  const hy = Math.max(120, Math.round(minPath - 60 - h));
  SMITHY = { hx, hy, w, h, kind: 'smithy' };
}
// второй деревянный дом: основной сруб с двускатной крышей и пристроенное крыло с односкатной крышей
const CABIN_W = 226, CABIN_H = 225;
function placeHouse2() {
  const hx = BR_X0 + 260;               // справа от боковой тропы, чтобы не стоять на ней
  let maxPath = -Infinity;
  for (let x = hx - 60; x <= hx + CABIN_W + 60; x += 8) {
    maxPath = Math.max(maxPath, pathY(x / WORLD_W));
  }
  const hy = Math.min(WORLD_H - CABIN_H - 120, Math.round(maxPath + 70));
  HOUSE2 = { hx, hy, w: CABIN_W, h: CABIN_H, kind: 'cabin' };
}
// третий деревянный дом: слева от второго, под тропой, тем же срубом
function placeHouse3() {
  const hx = BR_X0 - 820;
  let maxPath = -Infinity;
  for (let x = hx - 60; x <= hx + CABIN_W + 60; x += 8) {
    maxPath = Math.max(maxPath, pathY(x / WORLD_W));
  }
  const hy = Math.min(WORLD_H - CABIN_H - 120, Math.round(maxPath + 70));
  HOUSE3 = { hx, hy, w: CABIN_W, h: CABIN_H, kind: 'cabin', variant: 'red' };
}
// избушка: низкий сруб из брёвен, пологая двускатная крыша, поленница сбоку
const HUT_W = 193, HUT_H = 225;
function placeHut() {
  const hx = BR_X0 + 560;
  let minPath = Infinity;
  for (let x = hx - 60; x <= hx + HUT_W + 60; x += 8) {
    minPath = Math.min(minPath, pathY(x / WORLD_W));
  }
  const hy = Math.max(120, Math.round(minPath - 60 - HUT_H));
  HUT = { hx, hy, w: HUT_W, h: HUT_H, kind: 'hut' };
}
// избушка: копия дома дровосека с красной обшивкой
function drawHut(rng, B = HUT) {
  const smithy = false;   // избушка: копия дома дровосека с красной обшивкой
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
    R(0, 140, 200, 90, '#832f39');
    for (let y = 146; y < 226; y += 7) {
      R(0, y, 200, 7, rng() < 0.5 ? '#8a3540' : '#7d313a');
      R(0, y, 200, 1, 'rgba(40, 22, 8, 0.5)');
      R(0, y + 1, 200, 1, 'rgba(255, 210, 150, 0.07)');
    }
    R(0, 186, 9, 44, '#68262e');
    R(184, 186, 9, 44, '#68262e');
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
  R(40, 178, 43, 47, '#46181e');
  R(44, 182, 35, 43, '#662931');
  for (let x = 47; x < 79; x += 6) {
    R(x, 182, 1, 43, 'rgba(30, 16, 6, 0.55)');
  }
  R(44, 182, 35, 2, '#773039');
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 75.5, oy + 202, 2, 0, Math.PI * 2); tctx.fill();
  tctx.strokeStyle = '#46181e'; tctx.lineWidth = 0.8; tctx.stroke();

  // 5. Окно
  R(107, 176, 36, 34, '#46181e');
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
  tctx.fillStyle = smithy ? '#3a3d44' : '#392124';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 - 97 * 3, y + 54 * 3, 'rgba(15, 8, 4, 0.55)', 1.2);
    line(97, y + 2, 97 - 97 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.07)', 1);
  }
  tctx.restore();

  tctx.save();
  poly(ROOF_R);
  tctx.fillStyle = smithy ? '#2a2d33' : '#2a191b';
  tctx.fill();
  tctx.clip();
  for (let y = 6; y < 150; y += 9) {
    line(97, y, 97 + 96 * 3, y + 54 * 3, 'rgba(10, 5, 2, 0.6)', 1.2);
    line(97, y + 2, 97 + 96 * 3, y + 2 + 54 * 3, 'rgba(255, 220, 170, 0.05)', 1);
  }
  tctx.restore();

  tctx.strokeStyle = '#190d0e';
  tctx.lineWidth = 1.5;
  poly(ROOF_L); tctx.stroke();
  poly(ROOF_R); tctx.stroke();
  line(97, 0, 97, 145, '#1b0d0f', 2);
  line(0, 191, 97, 145, '#190b0d', 3);
  line(97, 145, 193, 191, '#190b0d', 3);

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

const CABIN_SHADOW = { ox: 12, oy: 16, blur: 16, color: 'rgba(30, 40, 20, 0.42)' };
// основной сруб шириной 136: контур, стена и скаты крыши
const C_MAIN_OUT = [[68, 0], [136, 50], [136, 190], [126, 225], [10, 225], [0, 190], [0, 50]];
const C_MAIN_WALL = [[2, 180], [68, 130], [134, 180], [126, 225], [10, 225]];
const C_ROOF_L = [[68, 0], [0, 50], [0, 180], [68, 130]];
const C_ROOF_R = [[68, 0], [136, 50], [136, 180], [68, 130]];
// крыло: стена от x=120 (под основным срубом) до 226, верх стены и низ крыши идут одним уклоном
// крыло: высокий сруб, крыша садится на основную по её правому скату
const WING_ROOF = [[120, 118], [226, 140], [226, 162], [120, 140]];
const LOG_C1 = '#bf8750', LOG_C2 = '#a86f3c';
// заброшенный дом на севере карты: разрушенные стены, без крыши, мох и обломки
const RUIN_W = 210, RUIN_H = 170;
let RUINS = [];
function obstacleHitsRect(x0, y0, x1, y1, pad) {
  return obstacles.some(o => {
    if (o.t === 'c') {
      const nx = clamp(o.x, x0, x1), ny = clamp(o.y, y0, y1);
      return Math.hypot(o.x - nx, o.y - ny) < o.r + pad;
    }
    return o.x < x1 + pad && o.x + o.w > x0 - pad && o.y < y1 + pad && o.y + o.h > y0 - pad;
  });
}
function placeRuins(rng) {
  RUINS = [];
  // одна первая руина в верхней части, остальные — вокруг неё
  const tryPlace = (cx, cy, minGap) => {
    const hx = cx - RUIN_W / 2, hy = cy - RUIN_H / 2;
    if (hy < 40 || hx < 40 || hx + RUIN_W > WORLD_W - 40 || hy + RUIN_H > WORLD_H - 40) return false;
    if (cx < WORLD_W * 0.3 && cy > WORLD_H * 0.6) return false;   // озеро в левом нижнем углу
    if (RUINS.some(r => Math.hypot(r.hx - hx, r.hy - hy) < minGap)) return false;
    if (inHouseArea(cx, cy, 60) || distToPath(cx, cy) < 140) return false;
    if (obstacleHitsRect(hx - 10, hy - 30, hx + RUIN_W + 10, hy + RUIN_H + 10, 0)) return false;
    const inside = (o) => o.x > hx - 20 && o.x < hx + RUIN_W + 20 && o.y > hy - 40 && o.y < hy + RUIN_H + 20;
    for (const arr of [trees, bushes, cottons, stones, decor]) {
      for (let i = arr.length - 1; i >= 0; i--) if (arr[i].x !== undefined && inside(arr[i])) arr.splice(i, 1);
    }
    const B = { hx, hy, w: RUIN_W, h: RUIN_H };
    RUINS.push(B);
    const W = RUIN_W, H = RUIN_H, T = 14;
    obstacles.push({ t: 'r', x: hx, y: hy - 26, w: 70, h: T + 26 });
    obstacles.push({ t: 'r', x: hx + 110, y: hy - 26, w: W - 110, h: T + 26 });
    obstacles.push({ t: 'r', x: hx, y: hy + 30, w: T, h: H - 30 });
    obstacles.push({ t: 'r', x: hx + W - T, y: hy, w: T, h: 50 });
    obstacles.push({ t: 'r', x: hx + W - T, y: hy + 110, w: T, h: H - 110 });
    obstacles.push({ t: 'r', x: hx, y: hy + H - 6, w: 90, h: 26 });
    obstacles.push({ t: 'r', x: hx + 120, y: hy + H - 6, w: W - 120, h: 26 });
    drawRuin(rng, B);
    return true;
  };
  let anchor = null;
  for (const [fx, fy] of [[0.72, 0.1], [0.5, 0.07], [0.3, 0.09]]) {
    if (tryPlace(WORLD_W * fx, WORLD_H * fy * (fy === 0.1 ? 1 : 1), 0)) { anchor = RUINS[0]; break; }
  }
  if (!anchor) return;
  const ax = anchor.hx + RUIN_W / 2, ay = anchor.hy + RUIN_H / 2;
  // ещё 4 руины по кольцу вокруг первой
  let tries = 0;
  while (RUINS.length < 5 && tries++ < 400) {
    const a = rng() * Math.PI * 2, d = 330 + rng() * 300;
    tryPlace(ax + Math.cos(a) * d, ay + Math.sin(a) * d, 300);
  }
}

// скелеты в развалинах: круглые, с щитом, рывком и усилением при низком здоровье
const SKEL_HP = 16, SKEL_DMG = 12, SKEL_AGGRO = 200, SKEL_SPEED = 74, SKEL_RESPAWN = 90;
const SKEL_BLOCK = 0.3;      // шанс заблокировать удар щитом
const skeletons = [];
function placeSkeletons() {
  skeletons.length = 0;
  for (const r of RUINS) {
    for (const [fx, fy] of [[0.3, 0.5], [0.7, 0.5]]) {
      const hx = r.hx + r.w * fx, hy = r.hy + r.h * fy;
      skeletons.push({
        hx, hy, x: hx, y: hy, r: 12, hp: SKEL_HP, maxHp: SKEL_HP, alive: true, respawnAt: 0,
        state: 'idle', stateT: 0, attackCD: 1.0, lungeCD: 2.5, lungeHit: false,
        flash: 0, vx: 0, vy: 0, facing: 0, wa: 0,
      });
    }
  }
}
function moveSkeleton(s, vx, vy, dt) {
  const nx = clamp(s.x + vx * dt, 20, WORLD_W - 20), ny = clamp(s.y + vy * dt, 20, WORLD_H - 20);
  if (freeAt(nx, s.y, 10)) s.x = nx;
  if (freeAt(s.x, ny, 10)) s.y = ny;
}
function skelSpeed(s) { return SKEL_SPEED * (s.hp < s.maxHp / 2 ? 1.3 : 1); }   // злится при низком здоровье
// ---------- Скелет-король: босс арены ----------
const BOSS_BONES = [];   // костяные снаряды
let BOSS = null;
function placeBoss() {
  BOSS_BONES.length = 0;
  if (!ARENA) { BOSS = null; return; }
  BOSS = { hx: ARENA.cx, hy: ARENA.cy, x: ARENA.cx, y: ARENA.cy, r: 34, hp: 300, maxHp: 300, alive: true, defeated: false,
           state: 'dormant', stateT: 0, attackCD: 0, flash: 0, facing: 0, hitDone: false };
}
function bossActive() { return BOSS && !BOSS.defeated && BOSS.state !== 'dormant' && BOSS.state !== 'gone' && loc === 'surface'; }
function resetBoss() {
  if (!BOSS || BOSS.defeated) return;
  BOSS.hp = BOSS.maxHp; BOSS.state = 'dormant'; BOSS.x = BOSS.hx; BOSS.y = BOSS.hy; BOSS.stateT = 0; BOSS.summoned = false; BOSS.rushing = false;
  BOSS_BONES.length = 0;
}
function moveBoss(vx, vy, dt) {
  const nx = clamp(BOSS.x + vx * dt, 40, WORLD_W - 40), ny = clamp(BOSS.y + vy * dt, 40, WORLD_H - 40);
  if (freeAt(nx, BOSS.y, 26)) BOSS.x = nx;
  if (freeAt(BOSS.x, ny, 26)) BOSS.y = ny;
}
function bossHurt(dmg) {
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
    return;
  }
  playerHurt(dmg, BOSS.x, BOSS.y);
}
function startBossAttack(B) {
  const r = Math.random();
  if (r < 0.4) { B.state = 'bones'; B.stateT = 0.4; }
  else if (r < 0.7) { B.state = 'slam'; B.stateT = 0.8; }
  else { B.state = 'charge'; B.stateT = 0.5; B.hitDone = false; }
}
function updateBoss(dt) {
  const B = BOSS;
  if (!B || B.defeated || loc !== 'surface') return;
  const dA = dst(player.x, player.y, ARENA.cx, ARENA.cy);
  if (B.state === 'dormant') {
    if (dA < ARENA.r - 40 && player.hp > 0) {
      B.state = 'idle'; B.attackCD = 1.5; B.summoned = true;
      toast('Скелет-король пробуждается!');
    }
    updateBossBar();
    return;
  }
  if (dst(B.x, B.y, player.x, player.y) > 700 || player.hp <= 0) { resetBoss(); updateBossBar(); return; }
  B.flash = Math.max(0, B.flash - dt);
  B.stateT -= dt;
  B.attackCD = Math.max(0, B.attackCD - dt);
  const phase2 = B.hp < B.maxHp / 2;
  const dP = dst(B.x, B.y, player.x, player.y);
  if (B.state === 'idle') {
    B.facing = Math.atan2(player.y - B.y, player.x - B.x);
    if (dP > 110) {
      moveBoss((player.x - B.x) / dP * 95, (player.y - B.y) / dP * 95, dt);
    }
    if (B.attackCD <= 0) startBossAttack(B);
  } else if (B.state === 'bones') {
    B.facing = Math.atan2(player.y - B.y, player.x - B.x);
    if (B.stateT <= 0) {
      const n = phase2 ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = B.facing + (i - (n - 1) / 2) * 0.22;
        BOSS_BONES.push({ x: B.x, y: B.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290, life: 2.5 });
      }
      B.state = 'idle'; B.attackCD = phase2 ? 0.9 : 1.6;
    }
  } else if (B.state === 'slam') {
    if (B.stateT <= 0) {
      if (dP < 110) bossHurt(28);
      else floaters.push({ x: B.x, y: B.y - 40, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      addShake(12);
      spawnBurst(B.x, B.y, 16, ['#e8e2d6', '#c9783a'], 170);
      B.state = 'idle'; B.attackCD = phase2 ? 0.9 : 1.6;
    }
  } else if (B.state === 'charge') {
    if (B.stateT <= 0) {
      if (B.state === 'charge' && !B.rushing) {
        B.rushing = true; B.state = 'charge'; B.stateT = 0.6;
        const d = dP || 1;
        B.vx = (player.x - B.x) / d * 440; B.vy = (player.y - B.y) / d * 440;
      } else {
        B.rushing = false; B.state = 'idle'; B.attackCD = phase2 ? 0.9 : 1.6;
      }
    } else if (B.rushing) {
      moveBoss(B.vx, B.vy, dt);
      if (!B.hitDone && dst(B.x, B.y, player.x, player.y) < 52) { B.hitDone = true; bossHurt(34); addShake(8); }
    }
  }
  // костяные снаряды
  for (let i = BOSS_BONES.length - 1; i >= 0; i--) {
    const bn = BOSS_BONES[i];
    bn.x += bn.vx * dt; bn.y += bn.vy * dt; bn.life -= dt;
    if (dst(bn.x, bn.y, player.x, player.y) < 18) {
      bossHurt(12);
      BOSS_BONES.splice(i, 1);
    } else if (bn.life <= 0 || !freeAt(bn.x, bn.y, 2)) {
      BOSS_BONES.splice(i, 1);
    }
  }
  updateBossBar();
}
function bossTick() {
  scorpTick();
  if (!BOSS) return;
  if (!BOSS.defeated) { updateBossBar(); return; }
  const el = document.getElementById('bossBar');
  if (!el) return;
  const left = (BOSS.respawnAt || 0) - Date.now();
  if (left <= 0) {
    BOSS.defeated = false; BOSS.respawnAt = 0; BOSS.hp = BOSS.maxHp;
    BOSS.x = BOSS.hx; BOSS.y = BOSS.hy; BOSS.state = 'dormant'; BOSS.summoned = false; BOSS.rushing = false;
    document.querySelector('#bossBar .boss-name').textContent = 'Скелет-король';
    updateBossBar();
    saveGame();
    return;
  }
  if (!scorpActive()) el.classList.add('hidden');
}
function drawBossTimer() {
  if (!BOSS || !BOSS.defeated || !BOSS.respawnAt || !ARENA) return;
  const left = BOSS.respawnAt - Date.now();
  const cx = ARENA.cx, cy = ARENA.cy;
  ctx.save();
  ctx.fillStyle = 'rgba(30, 24, 20, 0.78)';
  ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - 120, cy - 34, 240, 68, 10); else ctx.rect(cx - 120, cy - 34, 240, 68);
  ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = '600 15px sans-serif';
  ctx.fillText('Скелет-король повержен', cx, cy - 14);
  ctx.fillStyle = '#f2ecdc'; ctx.font = '600 22px sans-serif';
  ctx.fillText('Возрождение: ' + (left > 0 ? fmtTimer(left) : '0:00'), cx, cy + 12);
  ctx.restore();
}
function fmtTimer(ms) {
  const t = Math.ceil(ms / 1000), m = Math.floor(t / 60), sec = t % 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec;
}
function updateBossBar() {
  if (scorpActive()) { updateScorpBar(); return; }
  updateSkelBar();
}
function updateScorpBar() {
  const el = document.getElementById('bossBar');
  if (!el) return;
  document.querySelector('#bossBar .boss-name').textContent = 'Песчаный скорпион';
  el.classList.remove('hidden');
  const ratio = Math.max(0, SCORP.hp) / SCORP.maxHp;
  const now = performance.now();
  const dt = Math.min(0.1, (now - ghostBars.bt) / 1000);
  ghostBars.bt = now;
  document.getElementById('bossFill').style.width = (ratio * 100) + '%';
  updateGhost('boss', ratio, dt, document.getElementById('bossGhost'));
}
function updateSkelBar() {
  const el = document.getElementById('bossBar');
  if (!el || !BOSS) return;
  const show = bossActive();
  document.querySelector('#bossBar .boss-name').textContent = 'Скелет-король';
  el.classList.toggle('hidden', !show);
  if (show) {
    const ratio = Math.max(0, BOSS.hp) / BOSS.maxHp;
    const now = performance.now();
    const dt = Math.min(0.1, (now - ghostBars.bt) / 1000);
    ghostBars.bt = now;
    document.getElementById('bossFill').style.width = (ratio * 100) + '%';
    updateGhost('boss', ratio, dt, document.getElementById('bossGhost'));
  }
}
function hitBoss(dmg, crit) {
  BOSS.hp -= dmg;
  BOSS.flash = 0.12;
  floaters.push({ x: BOSS.x, y: BOSS.y - 50, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#ffb0a0', t: 0, life: 0.9 });
  spawnBurst(BOSS.x, BOSS.y, 8, ['#e8e2d6', '#9aa0a8'], 130);
  hitStop = Math.max(hitStop, 0.03);
  addShake(3);
  if (BOSS.hp <= 0) killBoss();
  updateBossBar();
}
function killBoss() {
  BOSS.hp = 0;
  BOSS.defeated = true;
  BOSS.state = 'gone';
  BOSS.respawnAt = Date.now() + 5 * 60 * 1000;
  BOSS_BONES.length = 0;
  if (qActive('boss')) addQuestProgress('boss');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.3, rr = 26 + Math.random() * 14;
    groundLoot.push({ x: BOSS.x + Math.cos(a) * rr, y: BOSS.y + Math.sin(a) * rr, t: 0, bob: Math.random() * 6, id: 'bone' });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2 + Math.random() * 0.3, rr = 30 + Math.random() * 12;
    groundLoot.push({ x: BOSS.x + Math.cos(a) * rr, y: BOSS.y + Math.sin(a) * rr, t: 0, bob: Math.random() * 6, id: 'essence' });
  }
  if (Math.random() < 0.05) groundLoot.push({ x: BOSS.x, y: BOSS.y + 22, t: 0, bob: 0, id: 'bone_sword' });
  gainXp(150);
  player.coins += 100;
  toast('Скелет-король повержен! +150 XP, +100 монет');
  spawnBurst(BOSS.x, BOSS.y, 30, ['#f2ecdc', '#e8e2d6', '#c9783a'], 220);
  addShake(14);
  updateBossBar();
  saveGame();
}
function drawBossBone(bn) {
  ctx.save();
  ctx.translate(bn.x, bn.y);
  ctx.rotate(Math.atan2(bn.vy, bn.vx));
  ctx.fillStyle = '#e6e0cf'; ctx.strokeStyle = '#3b3d44'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 7, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-6, -2, 2, 0, Math.PI * 2); ctx.arc(-6, 2, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6, -2, 2, 0, Math.PI * 2); ctx.arc(6, 2, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawBoss() {
  const B = BOSS;
  if (!B || B.defeated || B.state === 'dormant') return;
  // телеграфы атак
  if (B.state === 'slam') {
    const k = Math.min(1, Math.max(0, 1 - B.stateT / 0.8));
    ctx.beginPath(); ctx.arc(B.x, B.y, 110 * k, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 90, 60, 0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 90, 60, 0.7)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (B.state === 'charge' && !B.rushing) {
    ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(player.x, player.y);
    ctx.strokeStyle = 'rgba(255, 90, 60, 0.6)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const bn of BOSS_BONES) drawBossBone(bn);
  // сам скелет крупнее обычного: масштаб 2.4, та же отрисовка
  ctx.save();
  ctx.translate(B.x, B.y);
  ctx.scale(2.4, 2.4);
  drawSkeleton({ x: 0, y: 0, hx: 0, hy: 0, alive: true, hp: 1, maxHp: 1, flash: B.flash, swordLen: 26, state: B.state === 'bones' || B.state === 'slam' || B.state === 'charge' ? 'windup' : B.state, stateT: B.stateT, facing: B.facing });
  ctx.restore();
}

// ---------- Песчаный скорпион: босс шахты (по образу Скелета-короля) ----------
const SCORP_SPITS = [];   // ядовитые плевки
// башня магов закрыта до этого момента (после зачистки данжа): epoch ms, сохраняется
let towerLockUntil = 0;
const fishStats = {};   // по каждому виду: { n: сколько поймано, best: рекорд веса в граммах }
const TOWER_LOCK_MS = 15 * 60 * 1000;
function towerLockLeft() { return Math.max(0, towerLockUntil - Date.now()); }
const scSnakes = [];      // змеи, призванные скорпионом (живут только в шахте)
function curSnakes() { return loc === 'sandmine' ? scSnakes : snakes; }
function summonScorpSnakes(n) {
  for (let i = 0; i < n; i++) {
    const a = SCORP.facing + (i - (n - 1) / 2) * 1.1 + (Math.random() - 0.5) * 0.3;
    const x = clamp(SCORP.x + Math.cos(a) * 80, 90, SANDMINE.W - 90), y = clamp(SCORP.y + Math.sin(a) * 80, 90, SANDMINE.H - 90);
    scSnakes.push({ hx: x, hy: y, x, y, alive: true, hp: SNAKE.hp, maxHp: SNAKE.hp, respawnAt: 0, summoned: true,
      state: 'idle', stateT: 0, vx: 0, vy: 0, orbitDir: Math.random() < 0.5 ? -1 : 1, lungeHit: false,
      strikeCD: 0, biteCD: 0, stun: 0, flash: 0, facing: a, ph: Math.random() * 6, wa: 0 });
  }
  spawnBurst(SCORP.x, SCORP.y, 18, ['#d9b070', '#7fbf3f'], 180);
}
const SCORP = { hx: 1250, hy: 600, x: 1250, y: 600, r: 34, hp: 420, maxHp: 420, defeated: false, respawnAt: 0,
  state: 'dormant', stateT: 0, attackCD: 0, flash: 0, facing: 0, hitDone: false, rushing: false, summoned: false, vx: 0, vy: 0, ph: 0, tx: 0, ty: 0 };
function scorpActive() { return !SCORP.defeated && SCORP.state !== 'dormant' && SCORP.state !== 'gone' && loc === 'sandmine'; }
function resetScorp() {
  scSnakes.length = 0;
  if (SCORP.defeated) return;
  SCORP.hp = SCORP.maxHp; SCORP.state = 'dormant'; SCORP.x = SCORP.hx; SCORP.y = SCORP.hy; SCORP.stateT = 0;
  SCORP.summoned = false; SCORP.rushing = false; SCORP.flash = 0;
  SCORP_SPITS.length = 0;
}
function moveScorp(vx, vy, dt) {
  const W = SANDMINE.W, H = SANDMINE.H;
  const nx = clamp(SCORP.x + vx * dt, 100, W - 100), ny = clamp(SCORP.y + vy * dt, 100, H - 100);
  if (freeAt(nx, SCORP.y, 26)) SCORP.x = nx;
  if (freeAt(SCORP.x, ny, 26)) SCORP.y = ny;
}
function scorpHurt(dmg, poison) {
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
    return;
  }
  playerHurt(dmg, SCORP.x, SCORP.y);
  if (poison) {
    applyStatus('poisoned');
    floaters.push({ x: player.x, y: player.y - 44, text: 'отравление', color: '#9be36b', t: 0, life: 1.0 });
  }
}
function startScorpAttack(B) {
  const r = Math.random();
  if (r < 0.2) { B.state = 'spit'; B.stateT = 0.25; }
  else if (r < 0.37) { B.state = 'sting'; B.stateT = 0.45; }
  else if (r < 0.52) { B.state = 'scuttle'; B.stateT = 0.3; B.rushing = false; B.hitDone = false; }
  else if (r < 0.66) { B.state = 'burrow'; B.stateT = 0.6; B.tx = player.x; B.ty = player.y; }
  else if (r < 0.78) { B.state = 'tail'; B.stateT = 0.4; }
  else if (scSnakes.filter(sn => sn.alive).length < 6) { B.state = 'summon'; B.stateT = 0.9; }
  else { B.state = 'spit'; B.stateT = 0.25; }
}
function updateScorp(dt) {
  const B = SCORP;
  if (B.defeated || loc !== 'sandmine') return;
  if (B.state === 'dormant') {
    if (dst(B.hx, B.hy, player.x, player.y) < 420 && player.hp > 0) {
      B.state = 'idle'; B.attackCD = 1.5; B.summoned = true;
      toast('Песчаный скорпион пробуждается!');
    }
    updateBossBar();
    return;
  }
  const dP = dst(B.x, B.y, player.x, player.y);
  if (player.hp <= 0) { resetScorp(); updateBossBar(); return; }
  B.flash = Math.max(0, B.flash - dt);
  B.stateT -= dt;
  B.attackCD = Math.max(0, B.attackCD - dt);
  B.ph += dt;
  const phase2 = B.hp < B.maxHp / 2;
  const cd = phase2 ? 0.3 : 0.6;
  if (B.state === 'idle') {
    B.facing = Math.atan2(player.y - B.y, player.x - B.x);
    if (dP > 110) moveScorp((player.x - B.x) / dP * 190, (player.y - B.y) / dP * 190, dt);
    if (B.attackCD <= 0) startScorpAttack(B);
  } else if (B.state === 'spit') {
    B.facing = Math.atan2(player.y - B.y, player.x - B.x);
    if (B.stateT <= 0) {
      const n = phase2 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const a = B.facing + (i - (n - 1) / 2) * 0.3;
        SCORP_SPITS.push({ x: B.x, y: B.y, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, life: 2.2 });
      }
      B.state = 'idle'; B.attackCD = cd;
    }
  } else if (B.state === 'sting') {
    B.facing = Math.atan2(player.y - B.y, player.x - B.x);
    if (B.stateT <= 0) {
      if (dP < 120) scorpHurt(30, true);
      else floaters.push({ x: B.x, y: B.y - 40, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      addShake(12);
      spawnBurst(B.x, B.y, 16, ['#e8d27a', '#7fbf3f'], 170);
      B.state = 'idle'; B.attackCD = cd;
    }
  } else if (B.state === 'scuttle') {
    if (!B.rushing) {
      if (B.stateT <= 0) {
        B.rushing = true; B.stateT = 0.6; B.hitDone = false;
        const d = dP || 1;
        B.vx = (player.x - B.x) / d * 680; B.vy = (player.y - B.y) / d * 680;
      }
    } else if (B.stateT <= 0) {
      B.rushing = false; B.state = 'idle'; B.attackCD = cd;
    } else {
      moveScorp(B.vx, B.vy, dt);
      if (!B.hitDone && dst(B.x, B.y, player.x, player.y) < 54) { B.hitDone = true; scorpHurt(34, false); addShake(8); }
    }
  }
  // подкоп: скорпион уходит под песок и выскакивает в отмеченной точке
  if (B.state === 'burrow') {
    if (B.stateT <= 0) {
      if (dst(B.tx, B.ty, player.x, player.y) < 70) scorpHurt(36, true);
      else floaters.push({ x: B.tx, y: B.ty - 30, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      addShake(16);
      spawnBurst(B.tx, B.ty, 22, ['#d9b070', '#8a6a3a', '#7fbf3f'], 200);
      B.state = 'idle'; B.attackCD = cd;
    }
  } else if (B.state === 'tail') {
    // удар хвостом веером перед собой
    if (B.stateT <= 0) {
      let diff = Math.atan2(player.y - B.y, player.x - B.x) - B.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (dP < 130 && Math.abs(diff) < 0.75) scorpHurt(26, true);
      else floaters.push({ x: B.x, y: B.y - 40, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      addShake(10);
      spawnBurst(B.x, B.y, 12, ['#e8d27a', '#7fbf3f'], 160);
      B.state = 'idle'; B.attackCD = cd;
    }
  }
  // призыв змей: скорпион роет песок и выпускает змей
  if (B.state === 'summon' && B.stateT <= 0) {
    const alive = scSnakes.filter(sn => sn.alive).length;
    const n = Math.min(phase2 ? 3 : 2, Math.max(0, 6 - alive));
    if (n > 0) summonScorpSnakes(n);
    addShake(8);
    B.state = 'idle'; B.attackCD = cd;
  }
  // ядовитые плевки
  for (let i = SCORP_SPITS.length - 1; i >= 0; i--) {
    const sp = SCORP_SPITS[i];
    sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt;
    if (dst(sp.x, sp.y, player.x, player.y) < 18) {
      scorpHurt(10, true);
      SCORP_SPITS.splice(i, 1);
    } else if (sp.life <= 0 || !freeAt(sp.x, sp.y, 2)) {
      SCORP_SPITS.splice(i, 1);
    }
  }
  updateBossBar();
}
function scorpTick() {
  if (!SCORP.defeated || !SCORP.respawnAt) return;
  if (Date.now() >= SCORP.respawnAt) {
    SCORP.defeated = false; SCORP.respawnAt = 0; SCORP.hp = SCORP.maxHp;
    SCORP.x = SCORP.hx; SCORP.y = SCORP.hy; SCORP.state = 'dormant'; SCORP.summoned = false; SCORP.rushing = false;
    updateBossBar();
    saveGame();
  }
}
function hitScorp(dmg, crit) {
  SCORP.hp -= dmg;
  SCORP.flash = 0.12;
  floaters.push({ x: SCORP.x, y: SCORP.y - 50, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#d6f0a0', t: 0, life: 0.9 });
  spawnBurst(SCORP.x, SCORP.y, 8, ['#e8d27a', '#8a6a3a'], 130);
  hitStop = Math.max(hitStop, 0.03);
  addShake(3);
  if (SCORP.hp <= 0) killScorp();
  updateBossBar();
}
// яд меча: враг теряет здоровье по 4 раз в секунду 5 секунд
function poisonEnemy(e) { e.poisonT = 5; e.poisonTick = 1; }
function poisonHit(e, d) {
  if (e === BOSS) return hitBoss(d, false);
  if (e.mage) return hitMage(e, d, false);
  if (e.queen) return hitQueen(e, d, false);
  if (e.summon) return hitSummon(e, d, false);
  if (e === SCORP) return hitScorp(d, false);
  if (wolves.includes(e)) return hitWolf(e, d, false);
  if (skeletons.includes(e)) return hitSkeleton(e, d, false);
  if (bears.includes(e)) return hitBear(e, d, false);
  if (snakes.includes(e) || scSnakes.includes(e)) return hitSnake(e, d, false);
}
function poisonTargets() {
  const out = [];
  if (loc === 'surface') { for (const w of wolves) out.push(w); for (const sk of skeletons) out.push(sk); for (const b of bears) out.push(b); if (BOSS) out.push(BOSS); }
  for (const m of towerMages()) if (m.alive) out.push(m);
  if (towerQueen() && towerQueen().alive) out.push(towerQueen());
  for (const sm of towerSummons()) if (sm.alive) out.push(sm);
  if (loc === 'mine') for (const sk of skeletons) out.push(sk);
  if (loc === 'east') for (const sn of snakes) out.push(sn);
  if (loc === 'sandmine') { for (const sn of scSnakes) out.push(sn); out.push(SCORP); }
  return out;
}
function tickEnemyPoison(dt) {
  for (const e of poisonTargets()) {
    if (!e.poisonT || e.poisonT <= 0) continue;
    if (e.alive === false || e.defeated) { e.poisonT = 0; continue; }
    e.poisonT -= dt;
    e.poisonTick -= dt;
    if (e.poisonTick <= 0) { e.poisonTick = 1; poisonHit(e, 4); }
    if (e.poisonT <= 0) e.poisonT = 0;
  }
}
function killScorp() {
  SCORP.hp = 0;
  quest.done.scorp = true;
  SCORP.defeated = true;
  SCORP.state = 'gone';
  SCORP.respawnAt = Date.now() + 5 * 60 * 1000;
  SCORP_SPITS.length = 0;
  scSnakes.length = 0;
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) groundLoot.push({ x: SCORP.x + (Math.random() - 0.5) * 30, y: SCORP.y + 18 + Math.random() * 12, t: 0, bob: Math.random() * 6, id: 'scorpion_shell' });
  if (Math.random() < 0.1) groundLoot.push({ x: SCORP.x, y: SCORP.y + 26, t: 0, bob: 0, id: 'scorpion_sword' });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, rr = 28 + Math.random() * 14;
    groundLoot.push({ x: SCORP.x + Math.cos(a) * rr, y: SCORP.y + Math.sin(a) * rr, t: 0, bob: Math.random() * 6, id: 'desert_essence' });
  }
  gainXp(170);
  player.coins += 120;
  toast('Песчаный скорпион повержен! +170 XP, +120 монет');
  spawnBurst(SCORP.x, SCORP.y, 30, ['#e8d27a', '#c9a25a', '#7fbf3f'], 220);
  addShake(14);
  updateBossBar();
  saveGame();
}
function drawScorpSpit(sp) {
  ctx.save();
  ctx.beginPath(); ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#9be36b'; ctx.fill();
  ctx.strokeStyle = '#2f5a1a'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(sp.x - 2, sp.y - 2, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
  ctx.restore();
}
function drawScorpTimer() {
  if (!SCORP.defeated || !SCORP.respawnAt) return;
  const left = SCORP.respawnAt - Date.now();
  const cx = SCORP.hx, cy = SCORP.hy;
  ctx.save();
  ctx.fillStyle = 'rgba(30, 24, 20, 0.78)';
  ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - 130, cy - 34, 260, 68, 10); else ctx.rect(cx - 130, cy - 34, 260, 68);
  ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = '600 15px sans-serif';
  ctx.fillText('Песчаный скорпион повержен', cx, cy - 14);
  ctx.fillStyle = '#f2ecdc'; ctx.font = '600 22px sans-serif';
  ctx.fillText('Возрождение: ' + (left > 0 ? fmtTimer(left) : '0:00'), cx, cy + 12);
  ctx.restore();
}
function drawScorpion() {
  const B = SCORP;
  if (!B || B.defeated || B.state === 'dormant') return;
  // телеграфы атак
  if (B.state === 'sting') {
    const k = Math.min(1, Math.max(0, 1 - B.stateT / 0.45));
    ctx.beginPath(); ctx.arc(B.x, B.y, 120 * k, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(140, 210, 60, 0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(140, 210, 60, 0.7)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (B.state === 'scuttle' && !B.rushing) {
    ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(player.x, player.y);
    ctx.strokeStyle = 'rgba(140, 210, 60, 0.6)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (B.state === 'burrow') {
    const k = Math.min(1, Math.max(0, 1 - B.stateT / 0.6));
    ctx.beginPath(); ctx.arc(B.tx, B.ty, 70 * k + 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(140, 210, 60, 0.10)'; ctx.fill();
    ctx.strokeStyle = 'rgba(140, 210, 60, 0.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (B.state === 'tail') {
    const k = Math.min(1, Math.max(0, 1 - B.stateT / 0.4));
    ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.arc(B.x, B.y, 130, B.facing - 0.75, B.facing + 0.75); ctx.closePath();
    ctx.fillStyle = 'rgba(140, 210, 60, ' + (0.1 + 0.15 * k) + ')'; ctx.fill();
    ctx.strokeStyle = 'rgba(140, 210, 60, 0.7)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (B.state === 'summon') {
    const k = Math.min(1, Math.max(0, 1 - B.stateT / 0.9));
    ctx.beginPath(); ctx.arc(B.x, B.y, 80 * k + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(217, 176, 112, 0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(217, 176, 112, 0.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const sp of SCORP_SPITS) drawScorpSpit(sp);
  const open = (B.state === 'sting' || B.state === 'spit') ? 0.9 : 0.35 + 0.12 * Math.sin(B.ph * 3);
  const wob = Math.sin(B.ph * 9);
  const body = B.flash > 0 ? '#e8c890' : '#b07a3e', head = B.flash > 0 ? '#f2dca8' : '#c99150';
  const ink = '#2a1808';
  ctx.save();
  if (B.state === 'burrow') ctx.globalAlpha = 0.3;   // под песком
  // тень
  ctx.beginPath(); ctx.ellipse(B.x + 4, B.y + 6, 42, 26, B.facing, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 12, 4, 0.28)'; ctx.fill();
  ctx.translate(B.x, B.y);
  ctx.rotate(B.facing);
  // ножки: по четыре с каждой стороны, покачиваются
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -16 + i * 9, w = Math.sin(B.ph * 12 + i * 1.3 + s) * 2.5;
      ctx.beginPath();
      ctx.moveTo(x, s * 10); ctx.lineTo(x + 2 + w, s * 22); ctx.lineTo(x - 6 + w * 0.5, s * 33);
      ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#5a3819'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
  // хвост с жалом: дугой над телом
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.bezierCurveTo(-46, -4, -50, -26, -34, -38); ctx.bezierCurveTo(-24, -46, -14, -42, -12, -34);
  ctx.strokeStyle = ink; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = body; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-12, -34); ctx.lineTo(-4, -40); ctx.lineTo(-8, -28); ctx.closePath();
  ctx.fillStyle = ink; ctx.fill();
  ctx.beginPath(); ctx.arc(-5, -38, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#9be36b'; ctx.fill();
  // брюшко с сегментами
  ctx.beginPath(); ctx.ellipse(-18, 0, 20, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  for (const x of [-30, -20, -10]) {
    ctx.beginPath(); ctx.moveTo(x, -13); ctx.quadraticCurveTo(x + 3, 0, x, 13);
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // головогрудь
  ctx.beginPath(); ctx.ellipse(12, 0, 15, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = head; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  // клешни
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(18, s * 9); ctx.quadraticCurveTo(30, s * 14, 36, s * 24);
    ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = head; ctx.lineWidth = 3; ctx.stroke();
    const tipY = s * (24 + open * 14);
    ctx.beginPath();
    ctx.moveTo(34, s * 24 - s * 5); ctx.quadraticCurveTo(50, s * 24 - s * 4, 56, tipY);
    ctx.quadraticCurveTo(46, s * 24 + s * 4, 34, s * 24 + s * 5);
    ctx.closePath();
    ctx.fillStyle = head; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  }
  // глаза
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(22, s * 6, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1a0a'; ctx.fill();
    ctx.beginPath(); ctx.arc(22.8, s * 6 - 0.8, 0.9, 0, Math.PI * 2);
    ctx.fillStyle = '#9be36b'; ctx.fill();
  }
  ctx.restore();
}

// ---------- Пустынные змеи: редкие, только в пустыне на поляне ----------
const SNAKE = {
  hp: 60, aggro: 240, leash: 320, speed: 100, wander: 30, respawn: 150, count: 5,
  orbitR: 70, orbitSpeed: 2.9, orbitT: 0.8,        // кружит быстрее и чаще меняет сторону
  windup: 0.25,                                     // замах почти незаметен
  lungeSpeed: 420, lungeT: 0.28, lungeReach: 80,    // рывок быстрый и с дальней дистанции
  lungeDmg: 14, bite: 10, biteCD: 0.8, strikeCD: 1.0, // укусы часто, каждый отравляет
  retreatT: 0.6, retreatSpeed: 130,                 // отскок короткий: сразу снова атакует
};
const snakes = [];   // живут только на поляне; на поверхности не обновляются и не рисуются
// случайная точка в пустыне: по всей её ширине, без деревни, дороги и кактусов
function desertSpot(rnd) {
  for (let tries = 0; tries < 200; tries++) {
    const x = GW * 0.42 + rnd() * (GW * 0.56 - 160), y = 120 + rnd() * (GH - 240);
    if (Math.abs(y - eastPathY(x / GW)) < 160) continue;
    if (Math.hypot(x - 5040, y - 1800) < 330) continue;
    if (cacti.some(c => Math.hypot(c.x - x, c.y - y) < 40)) continue;
    return { x, y };
  }
  return null;
}
function placeSnakes() {
  snakes.length = 0;
  const rnd = mulberry(555);   // отдельный генератор: остальная поляна не сдвигается
  for (let tries = 0; snakes.length < SNAKE.count && tries < 4000; tries++) {
    const p = desertSpot(rnd);
    if (!p) break;
    const { x, y } = p;
    if (snakes.some(sn => Math.hypot(sn.hx - x, sn.hy - y) < 240)) continue;
    snakes.push({ hx: x, hy: y, x, y, alive: true, hp: SNAKE.hp, maxHp: SNAKE.hp, respawnAt: 0,
      state: 'idle', stateT: 0, vx: 0, vy: 0, orbitDir: rnd() < 0.5 ? -1 : 1, lungeHit: false,
      strikeCD: 0, biteCD: 0, stun: 0, flash: 0, facing: rnd() * Math.PI * 2, ph: rnd() * 6, wa: 0 });
  }
}
function moveSnake(sn, vx, vy, dt) {
  sn.x = clamp(sn.x + vx * dt, 0, GW);
  sn.y = clamp(sn.y + vy * dt, 0, GH);
}
// игрок может увернуться: рывок или шанс уклона, как у скелетов
function snakeAttackPlayer(sn, dmg) {
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
  } else {
    playerHurt(dmg, sn.x, sn.y);
    applyStatus('poisoned');
    floaters.push({ x: player.x, y: player.y - 44, text: 'отравление', color: '#9be36b', t: 0, life: 1.0 });
  }
}
function updateSnakes(dt) {
  const list = curSnakes();
  for (let i = list.length - 1; i >= 0; i--) if (list[i].gone) list.splice(i, 1);
  for (const sn of list) {
    if (!sn.alive) {
      if (gameTime >= sn.respawnAt) {
        let p = null;
        for (let k = 0; k < 30 && !p; k++) {
          const c = desertSpot(Math.random);
          if (c && Math.hypot(c.x - player.x, c.y - player.y) > 400) p = c;
        }
        if (p) { sn.hx = p.x; sn.hy = p.y; }
        sn.alive = true; sn.hp = sn.maxHp; sn.x = sn.hx; sn.y = sn.hy; sn.state = 'idle'; sn.stun = 0;
      }
      continue;
    }
    sn.ph += dt;
    sn.flash = Math.max(0, sn.flash - dt);
    sn.stun = Math.max(0, sn.stun - dt);
    sn.biteCD = Math.max(0, sn.biteCD - dt);
    sn.strikeCD = Math.max(0, sn.strikeCD - dt);
    sn.stateT -= dt;
    const dP = dst(sn.x, sn.y, player.x, player.y);
    const homeD = dst(sn.x, sn.y, sn.hx, sn.hy);
    if (sn.stun > 0 && sn.state !== 'windup' && sn.state !== 'lunge' && sn.state !== 'retreat') {
      moveSnake(sn, sn.vx, sn.vy, dt);
      sn.vx *= Math.exp(-dt * 8); sn.vy *= Math.exp(-dt * 8);
      continue;
    }
    if (sn.state === 'idle') {
      if (dP < SNAKE.aggro && player.hp > 0) { sn.state = 'orbit'; sn.stateT = SNAKE.orbitT; continue; }
      if (sn.stateT <= 0) { sn.wa = Math.random() * Math.PI * 2; sn.stateT = 1.5 + Math.random() * 2; }
      let vx = Math.cos(sn.wa) * SNAKE.wander, vy = Math.sin(sn.wa) * SNAKE.wander;
      if (homeD > 60) { vx = (sn.hx - sn.x) / homeD * SNAKE.wander * 1.5; vy = (sn.hy - sn.y) / homeD * SNAKE.wander * 1.5; }
      moveSnake(sn, vx, vy, dt);
      if (Math.hypot(vx, vy) > 1) sn.facing = Math.atan2(vy, vx);
    } else if (sn.state === 'orbit') {
      if (player.hp <= 0 || dP > SNAKE.aggro * 1.5 || homeD > SNAKE.leash) { sn.state = 'idle'; continue; }
      // кружит по кольцу вокруг игрока и меняет направление
      const ang = Math.atan2(sn.y - player.y, sn.x - player.x) + sn.orbitDir * SNAKE.orbitSpeed * dt;
      const tx = player.x + Math.cos(ang) * SNAKE.orbitR, ty = player.y + Math.sin(ang) * SNAKE.orbitR;
      const ddx = tx - sn.x, ddy = ty - sn.y, dd = Math.hypot(ddx, ddy) || 1;
      const sp = SNAKE.speed * 1.2;
      sn.vx = (ddx / dd) * sp; sn.vy = (ddy / dd) * sp;
      moveSnake(sn, sn.vx, sn.vy, dt);
      sn.facing = Math.atan2(player.y - sn.y, player.x - sn.x);
      if (dP < 26 + player.radius && sn.biteCD <= 0) {
        sn.biteCD = SNAKE.biteCD;
        snakeAttackPlayer(sn, SNAKE.bite);
      } else if (sn.stateT <= 0 && sn.strikeCD <= 0 && dP < SNAKE.lungeReach + 40) {
        sn.state = 'windup'; sn.stateT = SNAKE.windup;
      } else if (sn.stateT <= 0) {
        sn.orbitDir = -sn.orbitDir; sn.stateT = SNAKE.orbitT;   // меняет сторону кружения
      }
    } else if (sn.state === 'windup') {
      // замах: жёлтое кольцо, игрок может отойти или сбить удар
      sn.facing = Math.atan2(player.y - sn.y, player.x - sn.x);
      if (dP > SNAKE.lungeReach + 90) { sn.state = 'orbit'; sn.stateT = SNAKE.orbitT; continue; }
      if (sn.stateT <= 0) {
        sn.state = 'lunge'; sn.stateT = SNAKE.lungeT; sn.lungeHit = false;
        sn.vx = Math.cos(sn.facing) * SNAKE.lungeSpeed; sn.vy = Math.sin(sn.facing) * SNAKE.lungeSpeed;
      }
    } else if (sn.state === 'lunge') {
      moveSnake(sn, sn.vx, sn.vy, dt);
      if (!sn.lungeHit && dst(sn.x, sn.y, player.x, player.y) < 26 + player.radius) {
        sn.lungeHit = true;
        snakeAttackPlayer(sn, SNAKE.lungeDmg);
      }
      if (sn.stateT <= 0) {
        // отскок: змея уходит от игрока, пока её не догнали
        sn.state = 'retreat'; sn.stateT = SNAKE.retreatT; sn.strikeCD = SNAKE.strikeCD;
        const away = Math.max(dP, 1);
        sn.vx = (sn.x - player.x) / away * SNAKE.retreatSpeed; sn.vy = (sn.y - player.y) / away * SNAKE.retreatSpeed;
      }
    } else if (sn.state === 'retreat') {
      moveSnake(sn, sn.vx, sn.vy, dt);
      sn.vx *= Math.exp(-dt * 3); sn.vy *= Math.exp(-dt * 3);
      if (sn.stateT <= 0) { sn.state = 'orbit'; sn.stateT = SNAKE.orbitT; sn.orbitDir = -sn.orbitDir; }
    }
  }
}
function hitSnake(sn, dmg, crit) {
  sn.hp -= dmg;
  sn.flash = 0.15;
  sn.stun = 0.3;
  const dx = sn.x - player.x, dy = sn.y - player.y, d = Math.hypot(dx, dy) || 1;
  if (sn.state === 'idle' || sn.state === 'orbit') { sn.vx = (dx / d) * 120; sn.vy = (dy / d) * 120; }
  floaters.push({ x: sn.x, y: sn.y - 24, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#eadcb0', t: 0, life: 0.9 });
  spawnBurst(sn.x, sn.y, 6, ['#e7d7a0', '#b89a5a'], 110);
  hitStop = Math.max(hitStop, 0.04);
  addShake(2.5);
  if (sn.hp <= 0) killSnake(sn);
}
function killSnake(sn) {
  if (sn.summoned) { sn.alive = false; sn.gone = true; groundLoot.push({ x: sn.x, y: sn.y, t: 0, bob: Math.random() * 6, id: 'snake_fang' }); spawnBurst(sn.x, sn.y, 12, ['#e7d7a0', '#8a6d3b'], 130); return; }
  sn.alive = false;
  sn.state = 'idle';
  sn.respawnAt = gameTime + SNAKE.respawn;
  groundLoot.push({ x: sn.x, y: sn.y, t: 0, bob: Math.random() * 6, id: 'snake_fang' });
  if (Math.random() < 0.2) groundLoot.push({ x: sn.x + 10, y: sn.y + 4, t: 0, bob: Math.random() * 6, id: 'desert_essence' });
  spawnBurst(sn.x, sn.y, 12, ['#e7d7a0', '#8a6d3b'], 130);
  saveGame();
}
// полоска здоровья над головой, как у скелетов и медведя
function drawSnakeHp(sn) {
  if (sn.hp >= sn.maxHp) return;
  const bw = 30, bx = sn.x - bw / 2, by = sn.y - 28;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(bx, by, bw, 4);
  ctx.fillStyle = 'rgba(255, 240, 240, 0.9)';
  ctx.fillRect(bx, by, bw * entGhost(sn, sn.hp / sn.maxHp), 4);
  ctx.fillStyle = '#e0787a';
  ctx.fillRect(bx, by, bw * Math.max(0, sn.hp / sn.maxHp), 4);
}
function drawSnake(sn) {
  drawSnakeHp(sn);
  ctx.save();
  ctx.translate(sn.x, sn.y);
  if (sn.state === 'windup') {
    const k = Math.min(1, Math.max(0, 1 - sn.stateT / SNAKE.windup));
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 + 0.5 * k})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 18 + 6 * (1 - k), 0, Math.PI * 2); ctx.stroke();
  }
  // тень на песке
  ctx.fillStyle = 'rgba(60, 36, 12, 0.28)';
  ctx.beginPath(); ctx.ellipse(2, 5, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(sn.dir);
  const body = sn.flash > 0 ? '#f0e4b8' : null;
  // тело: цепочка сегментов, от хвоста к голове, с волной
  for (let i = 11; i >= 1; i--) {
    const wave = sn.state === 'lunge' ? 0.4 : 1;
    const bx = -i * 5.2, by = Math.sin(sn.ph * 7 - i * 0.7) * (2 + i * 0.35) * wave;
    const r = 5.4 - i * 0.28;
    ctx.fillStyle = body || (i % 2 ? '#b9a05c' : '#9c8448');
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(70, 48, 20, 0.45)';
    ctx.beginPath(); ctx.arc(bx, by, r * 0.35, 0, Math.PI * 2); ctx.fill();
  }
  // голова
  ctx.fillStyle = body || '#c4ad66';
  ctx.beginPath(); ctx.ellipse(3, 0, 7, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d1a14';
  ctx.beginPath(); ctx.arc(6, -2.6, 1.3, 0, Math.PI * 2); ctx.arc(6, 2.6, 1.3, 0, Math.PI * 2); ctx.fill();
  // язык мелькает
  if (Math.sin(sn.ph * 5) > 0.2) {
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(14, 0); ctx.moveTo(14, 0); ctx.lineTo(16.5, -2); ctx.moveTo(14, 0); ctx.lineTo(16.5, 2); ctx.stroke();
  }
  ctx.restore();
}
function updateSkeletons(dt) {
  if (loc !== 'surface' && loc !== 'mine') return;
  for (const s of skeletons) {
    if (!s.alive) {
      if (gameTime >= s.respawnAt) { s.alive = true; s.hp = s.maxHp; s.x = s.hx; s.y = s.hy; s.state = 'idle'; s.lungeCD = 2.5; }
      continue;
    }
    s.flash = Math.max(0, s.flash - dt);
    s.attackCD = Math.max(0, s.attackCD - dt);
    s.lungeCD = Math.max(0, s.lungeCD - dt);
    s.stateT -= dt;
    const dP = dst(s.x, s.y, player.x, player.y);
    if (s.state === 'stun') {
      moveSkeleton(s, s.vx, s.vy, dt);
      s.vx *= Math.exp(-dt * 8); s.vy *= Math.exp(-dt * 8);
      if (s.stateT <= 0) s.state = 'idle';
      continue;
    }
    if (s.state === 'idle') {
      if (dP < SKEL_AGGRO && player.hp > 0) { s.state = 'chase'; continue; }
      if (s.stateT <= 0) { s.wa = Math.random() * Math.PI * 2; s.stateT = 1.5 + Math.random() * 2; }
      const toHome = dst(s.x, s.y, s.hx, s.hy);
      let vx = Math.cos(s.wa) * skelSpeed(s) * 0.35, vy = Math.sin(s.wa) * skelSpeed(s) * 0.35;
      if (toHome > 60) { vx = (s.hx - s.x) / toHome * skelSpeed(s) * 0.5; vy = (s.hy - s.y) / toHome * skelSpeed(s) * 0.5; }
      moveSkeleton(s, vx, vy, dt);
      if (Math.hypot(vx, vy) > 1) s.facing = Math.atan2(vy, vx);
    } else if (s.state === 'windup') {
      // замах: видно жёлтое кольцо, игрок может отойти
      s.facing = Math.atan2(player.y - s.y, player.x - s.x);
      if (s.stateT <= 0) {
        s.state = 'lunge'; s.stateT = 0.25; s.lungeHit = false;
        s.vx = Math.cos(s.facing) * 280; s.vy = Math.sin(s.facing) * 280;
      }
    } else if (s.state === 'lunge') {
      moveSkeleton(s, s.vx, s.vy, dt);
      if (!s.lungeHit && dst(s.x, s.y, player.x, player.y) < 26) {
        s.lungeHit = true;
        if (player.dashTime > 0 || Math.random() < dodgeChance()) {
          floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
        } else {
          playerHurt(SKEL_DMG, s.x, s.y);
        }
      }
      if (s.stateT <= 0) { s.state = 'chase'; s.lungeCD = 3; }
    } else if (s.state === 'chase') {
      if (dP > SKEL_AGGRO * 1.6 || dst(s.x, s.y, s.hx, s.hy) > 260 || player.hp <= 0) { s.state = 'idle'; continue; }
      if (dP > 130) {
        const vx = (player.x - s.x) / dP * skelSpeed(s), vy = (player.y - s.y) / dP * skelSpeed(s);
        moveSkeleton(s, vx, vy, dt);
        s.facing = Math.atan2(vy, vx);
      } else if (dP > 24) {
        const vx = (player.x - s.x) / dP * skelSpeed(s), vy = (player.y - s.y) / dP * skelSpeed(s);
        moveSkeleton(s, vx, vy, dt);
        s.facing = Math.atan2(vy, vx);
        if (s.lungeCD <= 0 && dP > 70) { s.state = 'windup'; s.stateT = 0.5; }   // подходит и готовит рывок
      } else if (s.attackCD <= 0) {
        s.attackCD = 1.1;
        if (player.dashTime > 0 || Math.random() < dodgeChance()) {
          floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
        } else {
          playerHurt(SKEL_DMG, s.x, s.y);
        }
      }
    }
  }
}
function hitSkeleton(s, dmg, crit) {
  if (Math.random() < SKEL_BLOCK) {
    floaters.push({ x: s.x, y: s.y - 24, text: 'блок', color: '#9fd0ff', t: 0, life: 0.8 });
    spawnBurst(s.x, s.y, 4, ['#c9d6e6', '#ffffff'], 90);
    return;
  }
  s.hp -= dmg;
  s.flash = 0.15;
  s.state = 'stun';
  s.stateT = 0.3;
  const dx = s.x - player.x, dy = s.y - player.y, d = Math.hypot(dx, dy) || 1;
  s.vx = dx / d * 150; s.vy = dy / d * 150;
  floaters.push({ x: s.x, y: s.y - 24, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#e8e2d6', t: 0, life: 0.9 });
  spawnBurst(s.x, s.y, 6, ['#f2ecdc', '#c9c2b0'], 110);
  hitStop = Math.max(hitStop, 0.04);
  addShake(2.5);
  if (s.hp <= 0) killSkeleton(s);
}
// монеты за убитого монстра: сумма + всплывающая надпись
function monsterCoins(x, y, n) {
  player.coins += n;
  document.getElementById('coinVal').textContent = player.coins;
  floaters.push({ x, y: y - 40, text: `+${n} монет`, color: '#ffd166', t: 0, life: 1.2 });
}
function killSkeleton(s) {
  s.alive = false;
  s.state = 'idle';
  s.respawnAt = gameTime + SKEL_RESPAWN;
  if (qActive('skel')) addQuestProgress('skel');
  player.coins += 10;
  gainXp(20);
  groundLoot.push({ x: s.x, y: s.y, t: 0, bob: Math.random() * 6, id: 'bone' });
  if (Math.random() < 0.2) groundLoot.push({ x: s.x + 10, y: s.y + 4, t: 0, bob: Math.random() * 6, id: 'essence' });
  floaters.push({ x: s.x, y: s.y - 40, text: '+10 монет', color: '#ffd166', t: 0, life: 1.2 });
  spawnBurst(s.x, s.y, 14, ['#f2ecdc', '#e8e2d6', '#9aa0a8'], 140);
  saveGame();
}
// костяной меч: рукоять, костяные набалдашники, клинок из кости
function drawBoneSword(hx, hy, ang, len) {
  const ux = Math.cos(ang), uy = Math.sin(ang), px = -uy, py = ux;
  const ex = hx + ux * len, ey = hy + uy * len;
  ctx.lineCap = 'round';
  // рукоять
  ctx.strokeStyle = '#3b3d44'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(hx - ux * 3, hy - uy * 3); ctx.lineTo(hx + ux * 3, hy + uy * 3); ctx.stroke();
  ctx.strokeStyle = '#8d7a58'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(hx - ux * 3, hy - uy * 3); ctx.lineTo(hx + ux * 3, hy + uy * 3); ctx.stroke();
  // перекрестье из двух костяных шариков
  ctx.fillStyle = '#e6e0cf'; ctx.strokeStyle = '#3b3d44'; ctx.lineWidth = 1.2;
  for (const sg of [-1, 1]) {
    ctx.beginPath(); ctx.arc(hx + px * 4 * sg, hy + py * 4 * sg, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // клинок: тонкая кость с расширением к концу
  ctx.beginPath();
  ctx.moveTo(hx + px * 2, hy + py * 2);
  ctx.lineTo(ex, ey);
  ctx.lineTo(hx - px * 2, hy - py * 2);
  ctx.closePath();
  ctx.fillStyle = '#e6e0cf'; ctx.fill(); ctx.stroke();
  // кончик-шарик, как у кости
  ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#e6e0cf'; ctx.fill(); ctx.stroke();
  ctx.lineCap = 'butt';
}
function drawSkeleton(s) {
  if (!s.alive) return;
  const bone = s.flash > 0 ? '#ffffff' : '#e6e0cf';
  const outline = '#3b3d44';
  const boneDark = '#b9b19b';
  const bob = s.state === 'lunge' ? 0 : Math.sin(gameTime * 8 + s.hx) * 1.2;
  // тень, как у волков
  ctx.beginPath();
  ctx.ellipse(s.x + 3, s.y + 7, 14, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
  ctx.fill();
  // замах: жёлтое кольцо, сжимается, как телеграф у волков
  if (s.state === 'windup') {
    const k = Math.min(1, Math.max(0, 1 - s.stateT / 0.5));
    ctx.beginPath();
    ctx.arc(s.x, s.y, 24 - 6 * k, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 + 0.6 * k})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(s.x, s.y);
  const sc = s.state === 'windup' ? 1 + 0.12 * Math.min(1, Math.max(0, 1 - s.stateT / 0.5)) : 1;
  ctx.scale(sc, sc);
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  // ноги (круглые, как у волков — лапы)
  ctx.fillStyle = boneDark;
  ctx.beginPath(); ctx.arc(-5 + bob, 10, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(5 - bob, 10, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // круглый корпус с рёбрами
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = bone; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = boneDark; ctx.lineWidth = 1.5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.arc(0, i * 3, 6 - Math.abs(i), Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  ctx.strokeStyle = outline; ctx.lineWidth = 2;
  // костяной меч в правой руке (сбоку от щита)
  const hAng = s.facing + 0.75;
  if (s.mage || s.queen) drawMageStaff(Math.cos(hAng) * 10, Math.sin(hAng) * 10);
  else drawBoneSword(Math.cos(hAng) * 10, Math.sin(hAng) * 10, hAng - 0.35, s.swordLen || 18);
  // круглый череп с глазами, как у волков
  ctx.beginPath(); ctx.arc(0, -13, 8, 0, Math.PI * 2);
  ctx.fillStyle = bone; ctx.fill(); ctx.stroke();
  ctx.fillStyle = s.state === 'chase' || s.state === 'windup' || s.state === 'lunge' ? '#ff5a4a' : '#ffd166';
  ctx.beginPath(); ctx.arc(-3, -14, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3, -14, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d1e22';
  ctx.beginPath(); ctx.arc(0, -9, 1.6, 0, Math.PI * 2); ctx.fill();
  if (s.mage || s.queen) drawMageHat();
  ctx.restore();
  if (s.hp < s.maxHp && !s.queen) {
    const bw = 30, bx = s.x - bw / 2, by = s.y - 28;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = 'rgba(255, 240, 240, 0.9)';
    ctx.fillRect(bx, by, bw * entGhost(s, s.hp / s.maxHp), 4);
    ctx.fillStyle = '#e0787a';
    ctx.fillRect(bx, by, bw * (s.hp / s.maxHp), 4);
  }
}
// круглая арена босса справа от руин: двор с колоннами, рунный круг, кольцевая стена с проёмом
const ARENA_R = 420;
let ARENA = null;
function placeArena(rng) {
  ARENA = null;
  if (!RUINS.length) return;
  const right = Math.max(...RUINS.map(r => r.hx + r.w));
  const midY = RUINS.reduce((n, r) => n + r.hy + r.h / 2, 0) / RUINS.length;
  const D = ARENA_R * 2;
  for (const dy of [0, -120, 120, -240, 240, -360, 360, -480, 480, -60, 60]) {
    for (const gap of [260, 320, 380, 440, 500, 560, 620, 680]) {
      const cx = right + gap + ARENA_R, cy = midY + dy;
      const hx = cx - ARENA_R, hy = cy - ARENA_R;
      if (hy < 40 || hx < 40 || hx + D > WORLD_W - 40 || hy + D > WORLD_H - 40) continue;
      if (inHouseArea(cx, cy, 60) || distToPath(cx, cy) < 140) continue;
      // постройки (прямоугольники) мешают, деревья и камни под ареной просто убираем
      if (obstacles.some(o => o.t !== 'c' && o.x < hx + D + 10 && o.x + o.w > hx - 10 && o.y < hy + D + 10 && o.y + o.h > hy - 30)) continue;
      if (RUINS.some(r => Math.hypot(r.hx - hx, r.hy - hy) < 330)) continue;
      const inside = (o) => Math.hypot(o.x - cx, o.y - cy) < ARENA_R + 30;
      for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].t === 'c' && inside(obstacles[i])) obstacles.splice(i, 1);
      for (const arr of [trees, bushes, cottons, stones, decor]) {
        for (let i = arr.length - 1; i >= 0; i--) if (arr[i].x !== undefined && inside(arr[i])) arr.splice(i, 1);
      }
      ARENA = { hx, hy, w: D, h: D, cx, cy, r: ARENA_R };
      // кольцевая стена из круглых камней с проёмом слева (к руинам)
      const WALL_R = ARENA_R - 10, GAP = 0.5;   // GAP — половина угла проёма, радианы
      for (let i = 0; i < 124; i++) {
        const ang = i / 124 * Math.PI * 2;
        const d = Math.abs(Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI)));
        if (d < GAP) continue;
        obstacles.push({ t: 'c', x: cx + Math.cos(ang) * WALL_R, y: cy + Math.sin(ang) * WALL_R, r: 15 });
      }
      // колонны внутри двора
      for (let i = 0; i < 8; i++) {
        const ang = i / 8 * Math.PI * 2 + Math.PI / 8;
        obstacles.push({ t: 'c', x: cx + Math.cos(ang) * 240, y: cy + Math.sin(ang) * 240, r: 15 });
      }
      drawArena(rng, ARENA);
      return;
    }
  }
}
function drawArena(rng, B) {
  const cx = B.cx, cy = B.cy, R = B.r;
  softShadow(cx + 10, cy + R * 0.6 + 6, R * 1.05, R * 0.3, 0.25);
  // пол: каменные плиты в круге
  tctx.save();
  tctx.beginPath(); tctx.arc(cx, cy, R - 4, 0, Math.PI * 2); tctx.clip();
  tctx.fillStyle = '#5a5246';
  tctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  const T = 28;
  for (let y = cy - R; y < cy + R; y += T) {
    for (let x = cx - R; x < cx + R; x += T) {
      tctx.fillStyle = ((Math.round(x / T) + Math.round(y / T)) % 2) ? '#625a4d' : '#554d42';
      tctx.fillRect(x + 1, y + 1, T - 2, T - 2);
    }
  }
  for (let i = 0; i < 400; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * (R - 10);
    tctx.fillStyle = 'rgba(30, 24, 16, 0.3)';
    tctx.beginPath(); tctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rng() * 2, 1 + rng(), 0, 0, Math.PI * 2); tctx.fill();
  }
  // рунный круг (место босса)
  tctx.lineWidth = 3; tctx.strokeStyle = 'rgba(190, 60, 40, 0.55)';
  tctx.beginPath(); tctx.arc(cx, cy, 225, 0, Math.PI * 2); tctx.stroke();
  tctx.lineWidth = 1.5; tctx.strokeStyle = 'rgba(230, 120, 60, 0.45)';
  tctx.beginPath(); tctx.arc(cx, cy, 190, 0, Math.PI * 2); tctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    tctx.beginPath();
    tctx.moveTo(cx + Math.cos(a) * 190, cy + Math.sin(a) * 190);
    tctx.lineTo(cx + Math.cos(a) * 225, cy + Math.sin(a) * 225);
    tctx.stroke();
  }
  tctx.restore();
  // кольцевая стена: тёмная грань, светлая верхняя кромка, проём слева
  const WALL_R = R - 10, GAP = 0.5;
  tctx.lineCap = 'butt';
  tctx.lineWidth = 30; tctx.strokeStyle = '#6f6a5f';
  tctx.beginPath(); tctx.arc(cx, cy, WALL_R, Math.PI + GAP, Math.PI - GAP + Math.PI * 2); tctx.stroke();
  tctx.lineWidth = 8; tctx.strokeStyle = '#9c9385';
  tctx.beginPath(); tctx.arc(cx, cy - 4, WALL_R - 6, Math.PI + GAP, Math.PI - GAP + Math.PI * 2); tctx.stroke();
  // трещины, мох
  tctx.strokeStyle = 'rgba(40, 38, 34, 0.6)'; tctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const x = cx + Math.cos(a) * WALL_R, y = cy + Math.sin(a) * WALL_R;
    tctx.beginPath(); tctx.moveTo(x, y); tctx.lineTo(x + (rng() - 0.5) * 12, y + 4 + rng() * 6); tctx.stroke();
  }
  for (let i = 0; i < 50; i++) {
    const a = rng() * Math.PI * 2;
    tctx.fillStyle = 'rgba(70, 110, 50, 0.85)';
    tctx.beginPath(); tctx.ellipse(cx + Math.cos(a) * (WALL_R + (rng() - 0.5) * 16), cy + Math.sin(a) * (WALL_R + (rng() - 0.5) * 16), 3 + rng() * 4, 2 + rng() * 2, 0, 0, Math.PI * 2); tctx.fill();
  }
  // колонны: круглые, как у персонажей
  for (let i = 0; i < 8; i++) {
    const ang = i / 8 * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(ang) * 240, y = cy + Math.sin(ang) * 240;
    tctx.beginPath(); tctx.ellipse(x + 3, y + 5, 19, 8, 0, 0, Math.PI * 2);
    tctx.fillStyle = 'rgba(30, 40, 20, 0.35)'; tctx.fill();
    tctx.beginPath(); tctx.arc(x, y, 16, 0, Math.PI * 2);
    tctx.fillStyle = '#9d978b'; tctx.fill();
    tctx.strokeStyle = '#3b3d44'; tctx.lineWidth = 2; tctx.stroke();
    tctx.beginPath(); tctx.arc(x - 4, y - 4, 5, 0, Math.PI * 2);
    tctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; tctx.fill();
  }
  // обломки у проёма
  for (let i = 0; i < 14; i++) {
    const x = cx - R - 6 - rng() * 40, y = cy + (rng() - 0.5) * 90;
    tctx.beginPath(); tctx.ellipse(x, y, 3 + rng() * 5, 2.5 + rng() * 3, 0, 0, Math.PI * 2);
    tctx.fillStyle = '#8d9096'; tctx.fill();
  }
}
function drawRuin(rng, B) {
  const ox = B.hx, oy = B.hy, W = B.w, H = B.h, T = 14;
  const R = (x, y, w, h, c) => { tctx.fillStyle = c; tctx.fillRect(ox + x, oy + y, w, h); };
  const ell = (x, y, rx, ry, c) => { tctx.fillStyle = c; tctx.beginPath(); tctx.ellipse(ox + x, oy + y, rx, ry, 0, 0, Math.PI * 2); tctx.fill(); };
  softShadow(ox + W / 2 + 8, oy + H + 6, W * 0.6, 16, 0.22);
  // земляной пол
  R(T, T, W - 2 * T, H - 2 * T, '#4f4536');
  for (let i = 0; i < 60; i++) ell(T + 4 + rng() * (W - 2 * T - 8), T + 4 + rng() * (H - 2 * T - 8), 2 + rng() * 3, 1.5 + rng(), 'rgba(30, 24, 16, 0.35)');
  // упавшая балка внутри
  tctx.strokeStyle = '#4a2f18'; tctx.lineWidth = 6; tctx.lineCap = 'round';
  tctx.beginPath(); tctx.moveTo(ox + 30, oy + 50); tctx.lineTo(ox + 120, oy + 96); tctx.stroke();
  tctx.strokeStyle = '#6b4a28'; tctx.lineWidth = 2;
  tctx.beginPath(); tctx.moveTo(ox + 30, oy + 48); tctx.lineTo(ox + 120, oy + 94); tctx.stroke();
  // каменные стены (тёмная грань сверху, светлая — верх)
  const wall = (x, y, w, h, top, face) => { R(x, y, w, h, face); R(x, y, w, Math.min(h, 6), top); };
  wall(0, -26, 70, T + 26, '#9a968c', '#6f6c64');
  wall(110, -26, W - 110, T + 26, '#9a968c', '#6f6c64');
  R(0, 30, T, H - 30, '#77736a');
  R(W - T, 0, T, 50, '#77736a');
  R(W - T, 110, T, H - 110, '#77736a');
  wall(0, H - 6, 90, 26, '#8a867c', '#5f5c55');
  wall(120, H - 6, W - 120, 26, '#8a867c', '#5f5c55');
  // трещины и щербины
  tctx.strokeStyle = 'rgba(40, 38, 34, 0.6)'; tctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const x = rng() * W, y = rng() * H;
    tctx.beginPath(); tctx.moveTo(ox + x, oy + y); tctx.lineTo(ox + x + (rng() - 0.5) * 12, oy + y + 4 + rng() * 6); tctx.stroke();
  }
  // мох и плющ
  for (let i = 0; i < 26; i++) ell(rng() * W, -20 + rng() * 40, 3 + rng() * 4, 2 + rng() * 2, 'rgba(70, 110, 50, 0.85)');
  for (let i = 0; i < 14; i++) ell(-4 + rng() * 6, 40 + rng() * (H - 60), 3 + rng() * 3, 2 + rng() * 2, 'rgba(60, 100, 45, 0.8)');
  tctx.strokeStyle = 'rgba(55, 100, 40, 0.9)'; tctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const x = 20 + i * 45;
    tctx.beginPath(); tctx.moveTo(ox + x, oy - 20); tctx.quadraticCurveTo(ox + x + 6, oy - 6, ox + x - 2, oy + 6); tctx.stroke();
  }
  // обломки камня у стен и внутри
  for (let i = 0; i < 22; i++) {
    const side = rng() < 0.5;
    const x = side ? -12 - rng() * 30 : W + rng() * 34;
    const y = rng() * H;
    ell(x, y, 3 + rng() * 5, 2.5 + rng() * 3, '#8d9096');
    ell(x - 1, y - 1.5, 2 + rng() * 2, 1.4, '#b4b7bc');
  }
  for (let i = 0; i < 8; i++) ell(60 + rng() * 80, 60 + rng() * 60, 2 + rng() * 3, 1.5 + rng(), '#8d9096');
  // дверной проём: выбитые доски
  R(100, H - 6, 12, 4, '#5a3a1a');
  tctx.strokeStyle = '#5a3a1a'; tctx.lineWidth = 3;
  tctx.beginPath(); tctx.moveTo(ox + 96, oy + H + 6); tctx.lineTo(ox + 124, oy + H + 4); tctx.stroke();
}
function drawCabin(rng, B) {
  const ox = B.hx, oy = B.hy;
  const red = B.variant === 'red';
  const cWingRoof = red ? '#8a4330' : '#2f4a35', cWingEdge = red ? '#5a2a1e' : '#1f3323';
  const cRoofL = red ? '#7a3b2a' : '#2f4a35', cRoofR = red ? '#6a3024' : '#26402c';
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
  // брёвна с одной и той же сеткой по высоте для обоих срубов, чтобы ряды совпадали
  const logRows = (x0, w, top, c1, c2) => {
    for (let y = 130; y < 225; y += 7) {
      if (y + 7 <= top) continue;
      R(x0, y, w, 7, Math.floor((y - 130) / 7) % 2 ? c2 : c1);
      R(x0, y, w, 1, 'rgba(50, 26, 10, 0.5)');
    }
    R(x0, 219, w, 6, 'rgba(30, 18, 8, 0.35)');
  };
  obstacles.push({ t: 'r', x: ox, y: oy + 54, w: 136, h: 171 });
  obstacles.push({ t: 'r', x: ox + 40, y: oy, w: 56, h: 54 });
  obstacles.push({ t: 'r', x: ox + 136, y: oy + 118, w: 90, h: 107 });

  // тень всей постройки (фигура уходит за кадр, видна только тень)
  tctx.save();
  tctx.shadowColor = CABIN_SHADOW.color; tctx.shadowBlur = CABIN_SHADOW.blur;
  tctx.shadowOffsetX = CABIN_SHADOW.ox + 5000; tctx.shadowOffsetY = CABIN_SHADOW.oy;
  tctx.translate(-5000, 0);
  tctx.fillStyle = '#000';
  poly(C_MAIN_OUT); tctx.fill();
  poly([[120, 120], [234, 146], [226, 225], [120, 225]]); tctx.fill();
  tctx.restore();

  // 1. крыло (рисуется первым, основной сруб перекрывает стык)
  tctx.save();
  poly([[120, 140], [226, 162], [226, 225], [120, 225]]); tctx.clip();
  logRows(120, 106, 140, LOG_C1, LOG_C2);
  tctx.restore();
  R(158, 164, 28, 20, '#3c2716');                 // окно крыла
  R(161, 167, 22, 14, '#ffd98a');
  R(171, 167, 2, 14, '#3c2716');
  R(161, 173, 22, 2, '#3c2716');

  // крыша крыла: тот же гонт, что у основной крыши, только односкатный
  tctx.save();
  poly(WING_ROOF); tctx.fillStyle = cWingRoof; tctx.fill(); tctx.clip();
  for (let k = 0; k < 7; k++) {
    const y0 = 118 + k * 5;
    line(120, y0, 226, y0 + 22, 'rgba(10, 24, 14, 0.55)', 1.2);
  }
  tctx.restore();
  tctx.save();
  poly([[120, 140], [226, 162], [226, 167], [120, 145]]);
  tctx.fillStyle = cWingEdge; tctx.fill();
  tctx.restore();

  // 2. основной сруб: стены, окно, дверь, навес
  tctx.save();
  poly(C_MAIN_WALL); tctx.clip();
  logRows(0, 136, 0, LOG_C1, LOG_C2);
  tctx.restore();
  R(88, 150, 30, 30, '#3c2716');
  R(91, 153, 24, 24, '#ffd98a');
  R(102, 153, 2, 24, '#3c2716');
  R(91, 164, 24, 2, '#3c2716');
  R(36, 176, 40, 49, '#4a2c14');
  R(40, 180, 32, 45, '#6b4224');
  for (let x = 43; x < 68; x += 7) R(x, 180, 1, 45, 'rgba(30, 16, 6, 0.55)');
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 66, oy + 202, 1.8, 0, Math.PI * 2); tctx.fill();
  R(32, 168, 48, 4, '#5b4530');
  R(32, 172, 3, 4, '#5b4530');
  R(77, 172, 3, 4, '#5b4530');

  // 3. крыша основного сруба: двускатная, гонт как у крыла
  tctx.save();
  poly(C_ROOF_L); tctx.fillStyle = cRoofL; tctx.fill(); tctx.clip();
  for (let y = 6; y < 140; y += 8) line(68, y, 68 - 68 * 3, y + 50 * 3, 'rgba(10, 24, 14, 0.55)', 1.2);
  tctx.restore();
  tctx.save();
  poly(C_ROOF_R); tctx.fillStyle = cRoofR; tctx.fill(); tctx.clip();
  for (let y = 6; y < 140; y += 8) line(68, y, 68 + 68 * 3, y + 50 * 3, 'rgba(8, 18, 10, 0.6)', 1.2);
  tctx.restore();
  tctx.strokeStyle = '#142016'; tctx.lineWidth = 1.5; tctx.lineJoin = 'round';
  poly(C_ROOF_L); tctx.stroke(); poly(C_ROOF_R); tctx.stroke();
  line(68, 0, 68, 130, '#142016', 2);
  if (red) {
    // каменная труба и цветочный ящик под окном: отличают дом от остальных
    R(98, 20, 14, 34, '#7d7468');
    R(98, 20, 14, 3, '#5a5349');
    R(86, 181, 34, 4, '#5b4530');
    for (let x = 90; x <= 116; x += 6) {
      tctx.fillStyle = (x / 6) % 2 ? '#e8788a' : '#f2c14e';
      tctx.beginPath(); tctx.arc(ox + x, oy + 179, 2.2, 0, Math.PI * 2); tctx.fill();
    }
  }
}
// коттедж: белые стены с балками, крыша из соломы, стоит над тропой на западе
const COTTAGE_W = 150, COTTAGE_H = 180;
function placeCottage() {
  const hx = BR_X0 - 600;
  let minPath = Infinity;
  for (let x = hx - 60; x <= hx + COTTAGE_W + 60; x += 8) {
    minPath = Math.min(minPath, pathY(x / WORLD_W));
  }
  const hy = Math.max(120, Math.round(minPath - 60 - COTTAGE_H));
  COTTAGE = { hx, hy, w: COTTAGE_W, h: COTTAGE_H, kind: 'cottage' };
}
function drawCottage(rng, B) {
  const ox = B.hx, oy = B.hy;
  const R = (x, y, w, h, c) => { tctx.fillStyle = c; tctx.fillRect(ox + x, oy + y, w, h); };
  const line = (x1, y1, x2, y2, color, lw) => {
    tctx.strokeStyle = color; tctx.lineWidth = lw;
    tctx.beginPath(); tctx.moveTo(ox + x1, oy + y1); tctx.lineTo(ox + x2, oy + y2); tctx.stroke();
  };
  // колизия: только стены
  obstacles.push({ t: 'r', x: ox, y: oy + 86, w: COTTAGE_W, h: COTTAGE_H - 86 });

  // тень: мягкая, от соломенной крыши
  tctx.save();
  tctx.shadowColor = 'rgba(30, 40, 20, 0.4)';
  tctx.shadowBlur = 16; tctx.shadowOffsetX = 12; tctx.shadowOffsetY = 14;
  tctx.fillStyle = '#000';
  tctx.beginPath();
  tctx.roundRect(ox - 10, oy - 6, COTTAGE_W + 20, 96, 16);
  tctx.fill();
  tctx.restore();

  // стены: побелка с пятнами
  tctx.save();
  tctx.beginPath(); tctx.rect(ox, oy + 80, COTTAGE_W, COTTAGE_H - 80); tctx.clip();
  R(0, 80, COTTAGE_W, COTTAGE_H - 80, '#e9dfc6');
  for (let i = 0; i < 18; i++) {
    tctx.fillStyle = 'rgba(160, 140, 110, 0.12)';
    tctx.beginPath(); tctx.arc(ox + rng() * COTTAGE_W, oy + 90 + rng() * 80, 3 + rng() * 6, 0, Math.PI * 2); tctx.fill();
  }
  // балки фахверка
  for (let x = 0; x <= COTTAGE_W; x += 37) line(x, 80, x, COTTAGE_H, '#5a3a22', 4);
  line(0, 122, COTTAGE_W, 122, '#5a3a22', 3);
  line(0, 80, COTTAGE_W, 80, '#4a2e1a', 4);
  tctx.restore();

  // окна с голубыми стёклами и цветочным ящиком
  for (const wx of [14, 102]) {
    R(wx - 2, 96, 34, 26, '#5a3a22');
    R(wx, 98, 30, 22, '#9fd0ff');
    line(wx + 15, 98, wx + 15, 120, '#5a3a22', 2);
    line(wx, 109, wx + 30, 109, '#5a3a22', 2);
    R(wx - 2, 122, 34, 4, '#6b4424');
    for (let k = 0; k < 6; k++) {
      tctx.fillStyle = ['#ff8fab', '#ffd166', '#ffffff'][k % 3];
      tctx.beginPath(); tctx.arc(ox + wx + 2 + k * 5.2, oy + 121, 2, 0, Math.PI * 2); tctx.fill();
    }
  }

  // дверь с полукруглой аркой
  R(60, 116, 30, 64, '#3e2817');
  tctx.fillStyle = '#3e2817';
  tctx.beginPath(); tctx.arc(ox + 75, oy + 116, 15, Math.PI, 0); tctx.fill();
  R(63, 120, 24, 60, '#7a4d2a');
  for (let x = 66; x < 84; x += 6) R(x, 120, 1, 60, 'rgba(30, 16, 6, 0.5)');
  tctx.fillStyle = '#d9a441';
  tctx.beginPath(); tctx.arc(ox + 82, oy + 152, 1.8, 0, Math.PI * 2); tctx.fill();
  // каменная дорожка к двери
  for (let i = 0; i < 6; i++) {
    tctx.fillStyle = i % 2 ? '#b8b0a0' : '#a39b8b';
    tctx.beginPath(); tctx.ellipse(ox + 75 + (i % 2 ? 6 : -6), oy + 186 + i * 4, 9, 3, 0, 0, Math.PI * 2); tctx.fill();
  }

  // соломенная крыша: скруглённый массив с пучками соломы
  tctx.save();
  tctx.beginPath(); tctx.roundRect(ox - 10, oy - 6, COTTAGE_W + 20, 96, 18);
  tctx.fillStyle = '#c9a85c'; tctx.fill();
  tctx.clip();
  for (let i = 0; i < 260; i++) {
    const x = ox - 14 + rng() * (COTTAGE_W + 28), y = oy - 10 + rng() * 100;
    const c = ['#e0c57a', '#b08d45', '#d6b464', '#8f6f35'][Math.floor(rng() * 4)];
    tctx.strokeStyle = c; tctx.lineWidth = 1.4;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + 5 + rng() * 3, y + 9 + rng() * 4);
    tctx.stroke();
  }
  tctx.fillStyle = 'rgba(70, 50, 20, 0.35)';                // край крыши
  tctx.fillRect(ox - 10, oy + 84, COTTAGE_W + 20, 6);
  tctx.restore();
  tctx.strokeStyle = '#6b5226'; tctx.lineWidth = 1.5;
  tctx.beginPath(); tctx.roundRect(ox - 10, oy - 6, COTTAGE_W + 20, 96, 18); tctx.stroke();
  line(-4, 42, COTTAGE_W + 4, 42, 'rgba(70, 50, 20, 0.45)', 2);   // коньковая линия

  // палисадник с цветами у стены
  for (let i = 0; i < 9; i++) {
    tctx.fillStyle = ['#ff8fab', '#ffe066', '#c084fc'][i % 3];
    tctx.beginPath(); tctx.arc(ox - 14 + i * 20, oy + 196 + (i % 2) * 4, 3.5, 0, Math.PI * 2); tctx.fill();
  }
}
function inBuildingArea(B, x, y, pad) {
  const { hx, hy, w, h } = B;
  return x > hx - 30 - pad && x < hx + w + 60 + pad &&
         y > hy - 20 - pad && y < hy + h + 30 + pad;
}
// гора с пещерой в левом верхнем углу карты
// силуэт горы в локальных координатах (центр основания по x=0, вершина y=-300, подошва y=200)
const MTN_SILHOUETTE = [
  [-310, 200], [-285, 80], [-215, 25], [-160, -150], [-120, -95], [-70, -200], [-20, -250], [0, -300],
  [30, -258], [75, -220], [125, -240], [175, -150], [215, -60], [275, 20], [315, 200],
];
let MOUNTAIN = null;
function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function placeMountain() {
  const cx = 950, cy = 560, R = 300;
  MOUNTAIN = { cx, cy, R, cave: { x: cx + 10, y: cy + 176 } };
  const world = MTN_SILHOUETTE.map(([x, y]) => [cx + x, cy + y]);
  // коллизия: сетка кругов по площади горы, у входа в пещеру оставлен проход
  for (let gy = -R; gy <= 220; gy += 70) {
    for (let gx = -340; gx <= 340; gx += 70) {
      const x = cx + gx, y = cy + gy;
      if (!pointInPoly(x, y, world)) continue;
      if (Math.hypot(x - MOUNTAIN.cave.x, y - MOUNTAIN.cave.y) < 110) continue;
      obstacles.push({ t: 'c', x, y, r: 42 });
    }
  }
}
