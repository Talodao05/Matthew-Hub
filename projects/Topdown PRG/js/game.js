const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function approach(cur, target, maxDelta) {
  return cur < target ? Math.min(cur + maxDelta, target) : Math.max(cur - maxDelta, target);
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- Размеры и HiDPI ----------
let VW = 0, VH = 0, DPR = 1;
const MAP_SCALE = 3;                 // карта больше базовой в 3 раза по каждой стороне
let WORLD_W = 2600 * MAP_SCALE, WORLD_H = 2000 * MAP_SCALE;
let worldInited = false;
function resize() {
  VW = window.innerWidth;
  VH = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.35 : 2);
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';
  if (!worldInited) {
    WORLD_W = Math.max(2600 * MAP_SCALE, VW + 400);
    WORLD_H = Math.max(2000 * MAP_SCALE, VH + 400);
    worldInited = true;
  }
}

// ---------- Подсказка по предмету при наведении ----------
const tipEl = document.getElementById('tip');
function hideTip() { tipEl.classList.add('hidden'); }
document.addEventListener('pointermove', e => {
  const sk = e.target && e.target.closest ? e.target.closest('[data-skk]') : null;
  if (sk && !dragState.on) { showSkillTip(e, sk.dataset.skk); return; }
  const el = e.target && e.target.closest ? e.target.closest('[data-bp],[data-hb],[data-eq],[data-chs],[data-chbp]') : null;
  if (!el || dragState.on) { hideTip(); return; }
  let st;
  if (el.hasAttribute('data-eq')) { const gid = player.gear[el.dataset.eq]; st = gid ? { id: gid, count: 1 } : null; }
  else if (el.hasAttribute('data-bp')) st = backpack[+el.dataset.bp];
  else if (el.hasAttribute('data-chs')) st = chestOpen ? chestOpen.items[+el.dataset.chs] : null;
  else if (el.hasAttribute('data-chbp')) st = backpack[+el.dataset.chbp];
  else st = hotbarItems[+el.dataset.hb];
  if (!st) { hideTip(); return; }
  const def = ITEMS[st.id];
  tipEl.innerHTML =
    `<div class="tip-name" style="color:${RARITY_COLOR[def.rarity] || ''}">${def.name}${def.stack && st.count > 1 ? ' ×' + st.count : ''}</div>` +
    (def.rarity ? `<div class="tip-rarity" style="color:${RARITY_COLOR[def.rarity] || ''}">${def.rarity}</div>` : '') +
    (def.desc ? `<div class="tip-desc">${def.desc}</div>` : '') +
    (Number.isFinite(st.w) ? `<div class="tip-stat">Вес: ${fmtWeight(st.w)}</div>` : '') +
    (def.damage ? `<div class="tip-stat">Урон: ${def.damage}</div>` : '') +
    (def.hpBonus ? `<div class="tip-stat">+${def.hpBonus} к макс. HP</div>` : '') +
    (def.def ? `<div class="tip-stat">Защита: ${def.def}</div>` : '') +
    (def.dmgBonus ? `<div class="tip-stat">+${Math.round(def.dmgBonus * 100)}% к урону</div>` : '');
  tipEl.classList.remove('hidden');
  const w = tipEl.offsetWidth;
  let left = e.clientX + 16;
  if (left + w > window.innerWidth - 8) left = e.clientX - w - 16;
  tipEl.style.left = left + 'px';
  tipEl.style.top = Math.min(e.clientY + 16, window.innerHeight - tipEl.offsetHeight - 8) + 'px';
});

let masterGain = null;
let volume = 1;   // общая громкость звука 0..1 (настройка)
// ---------- Ввод ----------
const DEFAULT_BINDS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', dash: 'Space',
  spin: 'KeyZ', heal: 'KeyC', interact: 'KeyE', furniture: 'KeyR', inventory: 'KeyI', map: 'KeyM' };
const BIND_LABELS = { up: 'Вверх', down: 'Вниз', left: 'Влево', right: 'Вправо', sprint: 'Бег', dash: 'Рывок',
  spin: 'Скилл (вращение)', heal: 'Скилл (исцеление)', interact: 'Взаимодействие', furniture: 'Мебель и сундук',
  inventory: 'Инвентарь', map: 'Карта' };
let binds = { ...DEFAULT_BINDS };
let rebindAction = null;   // действие, для которого ждём новую клавишу
try {
  const saved = JSON.parse(localStorage.getItem('topdown_settings') || '{}');
  if (saved.binds) for (const k of Object.keys(DEFAULT_BINDS)) if (typeof saved.binds[k] === 'string') binds[k] = saved.binds[k];
  if (typeof saved.volume === 'number') volume = clamp(saved.volume, 0, 1);
} catch (err) { /* настройки не прочитались — берём значения по умолчанию */ }
function saveSettings() {
  try { localStorage.setItem('topdown_settings', JSON.stringify({ binds, volume })); } catch (err) { /* без хранилища просто не сохраняем */ }
}
function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = { Space: 'Пробел', ShiftLeft: 'Shift (лев.)', ShiftRight: 'Shift (прав.)', ControlLeft: 'Ctrl (лев.)', ControlRight: 'Ctrl (прав.)',
    AltLeft: 'Alt (лев.)', AltRight: 'Alt (прав.)', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Backquote: '`' };
  return map[code] || code;
}
function bindAction(code) {
  return Object.keys(binds).find(k => binds[k] === code) || null;
}
function setBind(action, code) {
  const other = bindAction(code);
  if (other && other !== action) binds[other] = binds[action];   // менять местами с другим действием
  binds[action] = code;
  saveSettings();
}
const keys = new Set();
const mobileInput = { x: 0, y: 0, sprint: false };
function setupMobileControls() {
  const stick = document.getElementById('mobileStick');
  const knob = document.getElementById('mobileStickKnob');
  if (!stick || !knob) return;
  let pointerId = null;
  const radius = 43;
  const resetStick = () => { pointerId = null; mobileInput.x = 0; mobileInput.y = 0; knob.style.transform = 'translate(-50%, -50%)'; };
  const moveStick = e => {
    if (pointerId !== e.pointerId) return;
    const r = stick.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), scale = len > radius ? radius / len : 1;
    const x = dx * scale, y = dy * scale;
    mobileInput.x = x / radius; mobileInput.y = y / radius;
    knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  };
  stick.addEventListener('pointerdown', e => { if (pointerId !== null) return; e.preventDefault(); pointerId = e.pointerId; try { stick.setPointerCapture(pointerId); } catch (_) {} moveStick(e); });
  stick.addEventListener('pointermove', moveStick);
  stick.addEventListener('pointerup', e => { if (e.pointerId === pointerId) resetStick(); });
  stick.addEventListener('pointercancel', resetStick);
  document.querySelectorAll('[data-mobile-action]').forEach(btn => {
    const action = btn.dataset.mobileAction;
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); btn.classList.add('pressed'); try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      if (action === 'sprint') mobileInput.sprint = true;
      else if (action === 'dash') tryDash();
      else if (action === 'spin') castSpin();
      else if (action === 'heal') castHeal();
      else if (action === 'interact') performInteract();
    });
    const release = () => { btn.classList.remove('pressed'); if (action === 'sprint') mobileInput.sprint = false; };
    btn.addEventListener('pointerup', release); btn.addEventListener('pointercancel', release); btn.addEventListener('lostpointercapture', release);
  });
}
function performInteract() {
  const nearWater = POND && inLake(player.x, player.y, 60);
  if (dialogOpen || (loc === 'surface' && (nearLumberjack() || nearBlacksmith() || (!nearWater && nearQuestNpc())))) toggleDialog();
  else if (tryRitualCircle()) { /* ритуальный круг в доме */ }
  else if (tryTeleStatue()) { /* статуя телепорта */ }
  else if (tryAbandonedMine()) { /* заброшенная шахта */ }
  else if (trySandMineExit()) { /* лестница наверх */ }
  else if ((loc === 'surface' || loc === 'east') && talkVillager()) { /* реплика жителя */ }
  else if (tryHome()) { /* дверь дома */ }
  else if (tryTowerDoor()) { /* дверь башни магов */ }
  else if (tryTowerLock()) { /* ворота комнаты босса */ }
  else if (tryMineDoor()) { /* дверь в новую часть шахты */ }
  else if (!tryGather() && !tryFurnace() && !tryCampfire() && !tryFish() && !tryScarf() && !tryCave()) toggleDialog();
}
setupMobileControls();
window.addEventListener('keydown', e => {
  if (rebindAction) {
    // ждём новую клавишу для действия: Escape отменяет, цифры и Escape не назначаются
    e.preventDefault();
    if (e.code !== 'Escape' && !e.code.startsWith('Digit')) { setBind(rebindAction, e.code); }
    rebindAction = null;
    renderControls();
    return;
  }
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (mapOpen) { if (e.code === binds.map || e.code === 'Escape') closeMap(); return; }
  if ((settingsOpen || furnaceOpen || profOpen || cookOpen || workbenchOpen || chestOpen || ritualOpen || hugoShopOpen || inventoryOpen || dialogOpen) && e.code !== 'Escape') return;
  keys.add(e.code);
  if (e.code === binds.dash) tryDash();
  if (e.code === binds.spin) castSpin();
  if (e.code === binds.heal) castHeal();
  if (e.code === binds.interact) performInteract();
  if (e.code === binds.furniture) tryFurnitureKey();
  if (e.code === binds.inventory) toggleInventory();
  if (e.code === binds.map) toggleMap();
  if (e.code.startsWith('Digit')) {
    const n = Number(e.code.slice(5));
    if (n >= 1 && n <= 7) { selectedSlot = n - 1; renderHotbar(); }
  }
  if (e.code === 'Escape') {
    if (hugoShopOpen) closeHugoShop();
    else if (ritualOpen) closeRitual();
    else if (chestOpen) closeChest();
    else if (workbenchOpen) closeWorkbench();
    else if (settingsOpen) closeSettings();
    else if (profOpen) closeProfs();
    else if (cookOpen) closeCook();
    else if (furnaceOpen) closeFurnace();
    else if (dialogOpen) closeDialog();
    else if (inventoryOpen) closeInventory();
    else openSettings();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); mouseHeld = false; mobileInput.x = 0; mobileInput.y = 0; mobileInput.sprint = false; });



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



// ---------- Магазин Гуго: покупка и продажа ресурсов (продажа = 50% стоимости) ----------
const ITEM_VALUE = { scorpion_shell: 30, log: 3, coal: 4, berry: 2, cotton: 3, thread: 4, stone: 2, essence: 8, forest_essence: 8, snake_fang: 12, desert_essence: 8,
  bone: 3, jam: 10, wolf_hide: 6, cooked_fish: 8, ore: 6, iron_ingot: 15, gold_ore: 20, gold_ingot: 40, diamond: 120,
  // броня: Гуго покупает за 50% стоимости
  iron_helmet: 20, iron_chest: 40, iron_legs: 30, iron_boots: 15,
  gold_helmet: 60, gold_chest: 120, gold_legs: 90, gold_boots: 45, wolf_coat: 25,
  diamond_chest: 60, diamond_helmet: 30, diamond_legs: 40, diamond_boots: 20,
  scorpion_chest: 90, scorpion_helmet: 60, scorpion_legs: 75, scorpion_boots: 45 };
const HUGO_BUY_PRICE = { war_blade: 2000 };   // товары, которых нет в ITEM_VALUE: цена покупки у Гуго
const hugoBuyPrice = id => HUGO_BUY_PRICE[id] ?? ITEM_VALUE[id];
const HUGO_STOCK = ['log', 'coal', 'berry', 'cotton', 'thread', 'stone', 'war_blade'];   // что Гуго продаёт
const hugoSellPrice = id => Math.floor(ITEM_VALUE[id] / 2);
const HUGO_TREE = {
  start: {
    text: 'Привет! Я Гуго, торгую тем, что нужно деревне. Хочешь посмотреть товары?',
    options: [
      { label: 'Покажи товары.', shop: true },
      { label: 'Мне нужно идти, прощай.', close: true, muted: true }
    ]
  }
};
function hugoNodeId() { return 'start'; }
let hugoShopOpen = false;
let hugoTab = 'buy';
let shopMode = 'hugo';   // 'hugo' — магазин Гуго, 'fish' — продажа рыбы у Ганса
function openHugoShop(mode = 'hugo') {
  hugoShopOpen = true;
  shopMode = mode;
  hugoTab = mode === 'fish' ? 'sell' : 'buy';
  keys.clear();
  renderHugoShop();
  document.getElementById('hugoShop').classList.remove('hidden');
}
function closeHugoShop() {
  hugoShopOpen = false;
  document.getElementById('hugoShop').classList.add('hidden');
}
function hugoBuy(id, n) {
  const cost = hugoBuyPrice(id) * n;
  if (player.coins < cost) { toast(`Не хватает монет: нужно ${cost}`); return; }
  if (!addItem(id, n)) { toast('Нет места в инвентаре'); return; }
  player.coins -= cost;
  document.getElementById('coinVal').textContent = player.coins;
  renderHotbar();
  saveGame();
  renderHugoShop();
}
// цена рыбы зависит от веса: value — монет за кг, продажа идёт за 50%
const fishSellPrice = slot => Math.max(1, Math.floor(FISH_NEW[slot.id].value * (slot.w || 0) / 2000));
// все пойманные рыбы по слотам: key — 'b<индекс>' (рюкзак) или 'h<индекс>' (хотбар)
function fishSlotList() {
  const out = [];
  backpack.forEach((s, i) => { if (s && FISH_NEW[s.id]) out.push({ key: 'b' + i, s }); });
  hotbarItems.forEach((s, i) => { if (s && FISH_NEW[s.id]) out.push({ key: 'h' + i, s }); });
  return out;
}
function hugoSellFishKey(key) {
  const arr = key[0] === 'b' ? backpack : hotbarItems;
  const i = Number(key.slice(1));
  const sl = arr[i];
  if (!sl || !FISH_NEW[sl.id]) return;
  player.coins += fishSellPrice(sl);
  arr[i] = null;
  document.getElementById('coinVal').textContent = player.coins;
  renderHotbar(); saveGame(); renderHugoShop();
}
function hugoSellAllFish() {
  let gain = 0;
  for (const x of fishSlotList()) { gain += fishSellPrice(x.s); const arr = x.key[0] === 'b' ? backpack : hotbarItems; arr[Number(x.key.slice(1))] = null; }
  player.coins += gain;
  document.getElementById('coinVal').textContent = player.coins;
  renderHotbar(); saveGame(); renderHugoShop();
}
function hugoSell(id, n) {
  const have = countOf(id);
  n = Math.min(n, have);
  if (n <= 0) return;
  let gain = 0;
  if (FISH_NEW[id]) {
    // продаём первые n рыб по порядку слотов (тот же порядок, что у removeItem)
    const slots = backpack.concat(hotbarItems).filter(s => s && s.id === id).slice(0, n);
    for (const sl of slots) gain += fishSellPrice(sl);
    removeItem(id, n);
  } else {
    removeItem(id, n);
    gain = hugoSellPrice(id) * n;
  }
  player.coins += gain;
  document.getElementById('coinVal').textContent = player.coins;
  renderHotbar();
  saveGame();
  renderHugoShop();
}
function renderHugoShop() {
  const box = document.getElementById('hugoShop');
  const rowHtml = (id, price, count, btns) => `
    <div class="hs-row">
      <span class="hs-ico">${ICON[id] || ''}</span>
      <span class="hs-info"><b${rStyle(id)}>${ITEMS[id].name}</b><span>${price} монет${count !== null ? ` · у тебя ${count}` : ''}</span></span>
      <span class="hs-btns">${btns}</span>
    </div>`;
  let list = '';
  if (shopMode === 'fish') {
    const fish = fishSlotList();
    const fishTotal = fish.reduce((n, x) => n + fishSellPrice(x.s), 0);
    list = fish.length
      ? `<div class="hs-row"><span class="hs-info"><b>Вся рыба</b><span>${fish.length} шт. · ${fishTotal} монет</span></span><span class="hs-btns"><button class="adm-btn" data-hsall="1">Продать всю</button></span></div>`
        + fish.map(x => rowHtml(x.s.id, `${fmtWeight(x.s.w || 0)} · ${fishSellPrice(x.s)} монет`, null,
          `<button class="adm-btn" data-hsf="${x.key}">Продать</button>`)).join('')
      : '<div class="adm-hint">У тебя нет рыбы для продажи.</div>';
  } else if (hugoTab === 'buy') {
    list = HUGO_STOCK.map(id => rowHtml(id, hugoBuyPrice(id), countOf(id),
      `<button class="adm-btn" data-hb="${id}:1">×1</button><button class="adm-btn" data-hb="${id}:10">×10</button>`)).join('');
  } else {
    // у Гуго рыбу не продают: её покупает только Ганс
    const owned = Object.keys(ITEM_VALUE).filter(id => !FISH_NEW[id] && countOf(id) > 0);
    list = owned.length ? owned.map(id => rowHtml(id, hugoSellPrice(id), countOf(id),
      `<button class="adm-btn" data-hs="${id}:1">×1</button><button class="adm-btn" data-hs="${id}:all">Всё</button>`)).join('')
      : '<div class="adm-hint">У тебя нет ресурсов, которые можно продать.</div>';
  }
  const fishMode = shopMode === 'fish';
  box.innerHTML = `
    <div class="set-head"><div class="set-title">${fishMode ? 'Ганс — рыба' : 'Гуго — товары'}</div><button class="inv-close" id="hsClose">✕</button></div>
    <div class="hs-top">${fishMode ? '' : `<div class="hs-tabs"><button class="inv-tab${hugoTab === 'buy' ? ' active' : ''}" data-hstab="buy">Купить</button><button class="inv-tab${hugoTab === 'sell' ? ' active' : ''}" data-hstab="sell">Продать</button></div>`}
      <div class="hs-coins">Монеты: <b>${player.coins}</b></div></div>
    <div class="hs-list">${list}</div>
    <p class="set-note">${fishMode ? 'Рыба покупается за 50% от стоимости за кг, цена зависит от веса.' : 'Продажа идёт за 50% от стоимости предмета.'}</p>`;
  box.querySelectorAll('[data-hstab]').forEach(b => b.onclick = () => { hugoTab = b.dataset.hstab; renderHugoShop(); });
  box.querySelectorAll('[data-hb]').forEach(b => b.onclick = () => { const [id, n] = b.dataset.hb.split(':'); hugoBuy(id, Number(n)); });
  box.querySelectorAll('[data-hs]').forEach(b => b.onclick = () => {
    const [id, n] = b.dataset.hs.split(':');
    hugoSell(id, n === 'all' ? countOf(id) : Number(n));
  });
  box.querySelectorAll('[data-hsf]').forEach(b => b.onclick = () => hugoSellFishKey(b.dataset.hsf));
  box.querySelectorAll('[data-hsall]').forEach(b => b.onclick = () => hugoSellAllFish());
  document.getElementById('hsClose').onclick = closeHugoShop;
}
function buyRitualCircle() {
  if (ritualCircleOwned) { toast('Ритуальный круг уже куплен'); renderDialog('shop'); return; }
  if (player.coins < RITUAL_CIRCLE.price) { toast(`Не хватает монет: нужно ${RITUAL_CIRCLE.price}`); return; }
  player.coins -= RITUAL_CIRCLE.price;
  ritualCircleOwned = true;
  document.getElementById('coinVal').textContent = player.coins;
  toast('Ритуальный круг куплен: он появился во второй комнате дома');
  saveGame();
  renderDialog('shop');
}
function openDialog(npc = lumberjack) {
  activeNpc = npc;
  dialogOpen = true;
  keys.clear();
  renderDialog('start');
  document.getElementById('dialog').classList.remove('hidden');
}
function closeDialog() {
  dialogOpen = false;
  document.getElementById('dialog').classList.add('hidden');
}
function toggleDialog() {
  if (inventoryOpen) return;
  if (dialogOpen) closeDialog();
  else if (nearLumberjack()) openDialog(lumberjack);
  else if (nearBlacksmith()) openDialog(blacksmith);
  else if (nearQuestNpc()) openDialog(nearQuestNpc());
}

function renderQuest() {
  const box = document.getElementById('questBox');
  const ids = Object.keys(quest.act);
  if (!ids.length) { box.classList.add('hidden'); return; }
  box.innerHTML = ids.map(id => {
    const q = QUESTS[id], st = quest.act[id];
    const ready = st.progress >= q.target;
    const pct = Math.min(100, st.progress / q.target * 100);
    const obj = ready ? `Вернись к ${q.back || 'Вальтеру'}` : `${q.objFn ? q.objFn(st) : q.objective} — ${st.progress}/${q.target}`;
    return `<div class="q-item"><div class="q-title">${q.title}</div><div class="q-obj">${obj}</div>` +
           `<div class="q-bar"><div class="q-fill" style="width:${pct}%"></div></div></div>`;
  }).join('');
  box.classList.remove('hidden');
}

// опыт до следующего уровня: XP(L) = 100 * L^1.65
function xpToNext(lvl) { return Math.round(100 * Math.pow(lvl, 1.65)); }

function gainXp(n) {
  if (player.level >= MAX_LEVEL) return;
  player.xp += n;
  floaters.push({ x: player.x, y: player.y - 52, text: `+${n} XP`, color: '#9fd0ff', t: 0, life: 1.4 });
  while (player.level < MAX_LEVEL && player.xp >= xpToNext(player.level)) {
    player.xp -= xpToNext(player.level);
    player.level++;
    showBanner(`Новый уровень: ${player.level}`, `Очки характеристик: +${POINTS_PER_LEVEL}`);
  }
  if (player.level >= MAX_LEVEL) player.xp = 0;
  updateStatusBars();
  if (inventoryOpen && invTab === 'stats') renderStats();
}

function removeItem(id, count) {
  if (id === 'fish_any') {
    for (const fid of FISH_IDS) { const k = Math.min(count, countOf(fid)); if (k > 0) { removeItem(fid, k); count -= k; } if (count <= 0) break; }
    return;
  }
  for (const arr of [backpack, hotbarItems]) {
    for (let i = 0; i < arr.length && count > 0; i++) {
      const s = arr[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(s.count, count);
      s.count -= take;
      count -= take;
      if (s.count <= 0) arr[i] = null;
    }
  }
  syncQuest();
}

// сдача квеста: списываем предметы, выдаём награду
function completeQuest(id) {
  const q = QUESTS[id], st = quest.act[id];
  if (!st || st.progress < q.target) return;
  if (q.consume && countOf(q.consume) < q.target) { toast(`Нужно ${q.target} × ${ITEMS[q.consume].name}`); return; }
  if (q.consume) removeItem(q.consume, q.target);   // инструменты из квеста кузнеца остаются у игрока
  if (q.give && !addItem(q.give)) {
    if (q.consume) addItem(q.consume, q.target);
    toast('Освободи место в инвентаре для награды: ' + ITEMS[q.give].name.toLowerCase());
    return;
  }
  delete quest.act[id];
  quest.done[id] = true;
  player.coins += q.reward.coins;
  if (q.onDone) q.onDone();
  renderQuest();
  renderHotbar();
  gainXp(q.reward.xp);
  toast(`Квест выполнен: +${q.reward.xp} XP, +${q.reward.coins} монет`);
  closeDialog();
  saveGame();
}

function canAccept(id) {
  if (qActive(id)) return false;
  if (id === 'chop') return !quest.done.chop;
  if (id === 'wolf') return quest.done.chop && !quest.done.wolf;
  if (id === 'smith') return !quest.done.smith;
  if (id === 'forge') return quest.done.smith && !quest.done.forge;
  if (id === 'skel' || id === 'scarf' || id === 'fish') return !quest.done[id];
  if (id === 'boss') return quest.done.skel && !quest.done.boss;
  if (id === 'gift') return quest.done.scarf && !quest.done.gift;
  if (id === 'jam') return quest.done.gift && !quest.done.jam;
  if (id === 'anniv') return quest.done.jam && !quest.done.anniv;
  if (id === 'letter') return !quest.done.letter && quest.done.skel && quest.done.boss;
  if (id === 'key') return quest.done.letter && !quest.done.key;
  if (id === 'lore') return !!quest.done.scorp && !quest.done.lore;
  return false;
}

function acceptQuest(id) {
  if (!canAccept(id)) return;
  if (id === 'letter') {
    if (!addItem('desert_letter')) { toast('Нет места в инвентаре'); return; }
    showGain('Получено: Письмо для Самира');
  }
  if (id === 'key') {
    if (!addItem('sand_key')) { toast('Нет места в инвентаре'); return; }
    showGain('Получено: Ключ от шахты');
  }
  // варенье отдают при взятии, если его уже нет (например, потеряно)
  if (id === 'anniv' && countOf('jam') === 0) addItem('jam');
  quest.act[id] = { progress: 0 };
  syncQuest();
  if (id === 'smith' && addItem('rusty_pick')) showGain('Получено: Ржавая кирка');
  if (id === 'chop' && addItem('axe_worn')) {
    const idx = hotbarItems.findIndex(s => s && s.id === 'axe_worn');
    if (idx >= 0) selectedSlot = idx;
    showGain('Получено: Ржавый топор');
  }
  renderQuest();
  renderHotbar();
  closeDialog();
  saveGame();
}
// костёр в центре деревни: светит, искры, без взаимодействия
let CAMPFIRE = null;
function placeCampfire() {
  CAMPFIRE = null;
  if (!HALL) return;
  const cx = HALL.hx + HALL_W / 2, cy = HALL.hy + HALL_H + 90;
  for (let r = 0; r < 200; r += 20) {
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.6;
      if (freeAt(x, y, 34) && !inHouseArea(x, y, 20) && distToPath(x, y) > 40) {
        CAMPFIRE = { x, y, raw: 0, cooked: 0, prog: 0, rawId: null };
        obstacles.push({ t: 'c', x, y, r: 14 });
        return;
      }
    }
  }
}
function drawCampfire(c) {
  const { x, y } = c;
  const t = performance.now() / 1000;
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 8, 22, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.3)';
  ctx.fill();
  // свечение на земле
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.9 + 0.1 * Math.sin(t * 6);
  const g = ctx.createRadialGradient(x, y, 4, x, y, 120 * pulse);
  g.addColorStop(0, 'rgba(255, 150, 60, 0.32)');
  g.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 120 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // камни по кругу
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 9, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#7d8189' : '#9a9da4';
    ctx.fill();
  }
  // поленья крест-накрест
  ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 3); ctx.lineTo(x + 9, y - 2);
  ctx.moveTo(x + 9, y + 3); ctx.lineTo(x - 10, y - 2);
  ctx.stroke();
  // пламя
  for (let i = 0; i < 3; i++) {
    const h = 15 + 4 * Math.sin(t * 9 + i * 2) + (i === 1 ? 4 : 0);
    const bx = x + (i - 1) * 6, w = i === 1 ? 6 : 5;
    ctx.beginPath();
    ctx.moveTo(bx - w, y);
    ctx.quadraticCurveTo(bx - w * 0.6, y - h * 0.5, bx + Math.sin(t * 7 + i) * 1.5, y - h);
    ctx.quadraticCurveTo(bx + w * 0.6, y - h * 0.5, bx + w, y);
    ctx.closePath();
    ctx.fillStyle = i === 1 ? '#ffd166' : '#ff8a3d';
    ctx.fill();
  }
  // искры
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.6 + i * 0.27) % 1;
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 3 + t) * 6 + k * 6, y - 18 - k * 34, 1.4 * (1 - k), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 200, 110, ${0.9 * (1 - k)})`;
    ctx.fill();
  }
}
// готовка: 3 секунды на рыбу, огонь горит и когда окно закрыто
const COOK_TIME = 3, COOK_CAP = Infinity;
let cookOpen = false;
function updateCampfire(dt) {
  const c = CAMPFIRE;
  if (!c) return;
  if (c.raw <= 0) { c.raw = 0; c.prog = 0; return; }
  c.prog += dt;
  if (c.prog >= COOK_TIME) {
    c.prog = 0; c.raw -= 1; c.cooked += 1;
    toast('Рыба готова');
  }
}
// ---------- Статуи телепорта ----------
function findTeleSpot(cx, cy, ok) {
  for (let r = 0; r < 260; r += 20) {
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
      if (ok(x, y)) return [x, y];
    }
  }
  return null;
}
// ---------- Башня магов (снаружи): на поляне восточнее леса, между лесом и пустыней ----------
let MAGE_TOWER_E = null;
// точка из карты мира (локальные координаты поляны); если место занято, ищем рядом
function placeMageTowerEast() {
  MAGE_TOWER_E = null;
  const X0 = 1564, Y0 = 4590;   // выше прежнего: вход и подпись не перекрывает полоска HP внизу экрана
  for (let r = 0; r <= 320 && !MAGE_TOWER_E; r += 20) {
    for (let a = 0; a < 24 && !MAGE_TOWER_E; a++) {
      const ang = a / 24 * Math.PI * 2;
      const x = Math.round(X0 + Math.cos(ang) * r), y = Math.round(Y0 + Math.sin(ang) * r);
      if (x < 120 || x > GW - 120 || y < 120 || y > GH - 120) continue;
      if (!freeAt(x, y, 84)) continue;
      MAGE_TOWER_E = { x, y };
    }
  }
  if (!MAGE_TOWER_E) return;
  // опора по footprint основания: ширина как у каменного цоколя, глубина узкая
  obstacles.push({ t: 'r', x: MAGE_TOWER_E.x - 64, y: MAGE_TOWER_E.y - 12, w: 128, h: 24 });
}
function drawMageTowerG(GC, t) {
  const { x, y } = t;
  const tm = performance.now() / 1000;
  GC.save();
  GC.translate(x, y); GC.scale(1.5, 1.45); GC.translate(-x, -y);
  // контактная тень: плотная у самого основания, чтобы башня стояла на земле
  const shG = GC.createRadialGradient(x, y, 4, x, y, 64);
  shG.addColorStop(0, 'rgba(12, 18, 8, 0.7)');
  shG.addColorStop(0.6, 'rgba(12, 18, 8, 0.4)');
  shG.addColorStop(1, 'rgba(12, 18, 8, 0)');
  GC.beginPath();
  GC.ellipse(x + 8, y + 2, 64, 22, 0, 0, Math.PI * 2);
  GC.fillStyle = shG;
  GC.fill();
  // затемнение земли прямо у стен
  GC.beginPath();
  GC.ellipse(x, y, 46, 9, 0, 0, Math.PI * 2);
  GC.fillStyle = 'rgba(10, 14, 6, 0.55)';
  GC.fill();
  const bw = 80, tw = 62, h = 220, top = y - h;
  const hwAt = (yy) => tw / 2 + (bw - tw) / 2 * (yy - top) / h;
  // корпус: цилиндрическое освещение слева направо
  const bodyG = GC.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
  bodyG.addColorStop(0, '#4d4a46');
  bodyG.addColorStop(0.4, '#858079');
  bodyG.addColorStop(0.75, '#6a665f');
  bodyG.addColorStop(1, '#3c3a37');
  GC.beginPath();
  GC.moveTo(x - bw / 2, y); GC.lineTo(x - tw / 2, top); GC.lineTo(x + tw / 2, top); GC.lineTo(x + bw / 2, y);
  GC.closePath();
  GC.fillStyle = bodyG; GC.fill();
  // кладка: ряды камня с разными швами
  GC.save();
  GC.clip();
  const rows = 10, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const yy = top + r * rh;
    GC.strokeStyle = 'rgba(35, 32, 29, 0.55)'; GC.lineWidth = 1.2;
    GC.beginPath(); GC.moveTo(x - 60, yy); GC.lineTo(x + 60, yy); GC.stroke();
    const seg = 3 + (r % 2);
    for (let k = 0; k < seg; k++) {
      const f = (k + (r % 2 ? 0.5 : 0)) / seg * 2 - 1;
      const jx = x + f * 46;
      GC.beginPath(); GC.moveTo(jx, yy); GC.lineTo(jx, yy + rh); GC.stroke();
      // отдельные камни чуть темнее или светлее
      const tone = ((r * 7 + k * 13) % 5) / 5;
      GC.fillStyle = tone > 0.6 ? 'rgba(30, 28, 25, 0.10)' : 'rgba(255, 250, 240, 0.06)';
      GC.fillRect(jx + 2, yy + 2, 20, rh - 4);
    }
  }
  // потёки и трещины
  GC.strokeStyle = 'rgba(25, 30, 20, 0.35)'; GC.lineWidth = 1;
  GC.beginPath(); GC.moveTo(x - 22, top + 40); GC.lineTo(x - 18, top + 70); GC.lineTo(x - 24, top + 88); GC.stroke();
  GC.beginPath(); GC.moveTo(x + 20, top + 120); GC.lineTo(x + 26, top + 150); GC.stroke();
  // мох у основания
  const mossG = GC.createLinearGradient(0, y - 40, 0, y);
  mossG.addColorStop(0, 'rgba(60, 80, 40, 0)');
  mossG.addColorStop(1, 'rgba(60, 80, 40, 0.45)');
  GC.fillStyle = mossG; GC.fillRect(x - 50, y - 40, 100, 40);
  GC.restore();
  // контур корпуса
  GC.beginPath();
  GC.moveTo(x - bw / 2, y); GC.lineTo(x - tw / 2, top); GC.lineTo(x + tw / 2, top); GC.lineTo(x + bw / 2, y);
  GC.closePath();
  GC.strokeStyle = '#2b2925'; GC.lineWidth = 1.6; GC.stroke();
  // цоколь
  GC.fillStyle = '#5a564f';
  GC.fillRect(x - bw / 2 - 4, y - 12, bw + 8, 12);
  GC.strokeStyle = '#2b2925'; GC.lineWidth = 1.2;
  GC.strokeRect(x - bw / 2 - 4, y - 12, bw + 8, 12);
  // дверь с аркой
  GC.fillStyle = '#2a1f17';
  GC.beginPath(); GC.moveTo(x - 10, y - 12); GC.lineTo(x - 10, y - 32); GC.arc(x, y - 32, 10, Math.PI, 0); GC.lineTo(x + 10, y - 12); GC.closePath(); GC.fill();
  // бойницы
  GC.fillStyle = '#1f1d1b';
  for (const wy of [top + 50, top + 110]) {
    const hw = hwAt(wy);
    GC.fillRect(x - 3, wy, 6, 26);
    GC.fillRect(x - hw + 10, wy + 8, 4, 12);
    GC.fillRect(x + hw - 14, wy + 8, 4, 12);
  }
  // карниз под куполом и зубцы
  GC.fillStyle = '#6f6a62';
  GC.fillRect(x - tw / 2 - 8, top - 10, tw + 16, 10);
  GC.strokeStyle = '#2b2925'; GC.lineWidth = 1.2;
  GC.strokeRect(x - tw / 2 - 8, top - 10, tw + 16, 10);
  GC.fillStyle = '#6f6a62';
  for (let i = -2; i <= 2; i++) {
    GC.fillRect(x + i * 14 - 5, top - 20, 10, 10);
    GC.strokeRect(x + i * 14 - 5, top - 20, 10, 10);
  }
  // купол: тёмно-фиолетовый шифер с рёбрами
  const domeBase = top - 20, apexY = top - 100;
  GC.beginPath();
  GC.moveTo(x - tw / 2 - 6, domeBase);
  GC.bezierCurveTo(x - tw / 2 - 4, domeBase - 40, x - 18, apexY + 20, x, apexY);
  GC.bezierCurveTo(x + 18, apexY + 20, x + tw / 2 + 4, domeBase - 40, x + tw / 2 + 6, domeBase);
  GC.closePath();
  const domeG = GC.createLinearGradient(x - tw / 2, 0, x + tw / 2, 0);
  domeG.addColorStop(0, '#3a2251');
  domeG.addColorStop(0.45, '#5a3a7e');
  domeG.addColorStop(1, '#241433');
  GC.fillStyle = domeG; GC.fill();
  GC.strokeStyle = '#1a0e26'; GC.lineWidth = 1.4; GC.stroke();
  // рёбра купола
  GC.save(); GC.clip();
  GC.strokeStyle = 'rgba(20, 10, 30, 0.35)'; GC.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    GC.beginPath();
    GC.moveTo(x + i * 9, domeBase);
    GC.quadraticCurveTo(x + i * 14, domeBase - 50, x, apexY);
    GC.stroke();
  }
  GC.restore();
  // шпиль и тусклое свечение
  GC.fillStyle = '#3d3a36';
  GC.fillRect(x - 1.5, apexY - 26, 3, 28);
  const pulse = 0.9 + 0.1 * Math.sin(tm * 1.8);
  GC.save();
  GC.globalCompositeOperation = 'lighter';
  const g = GC.createRadialGradient(x, apexY - 28, 1, x, apexY - 28, 16 * pulse);
  g.addColorStop(0, 'rgba(180, 120, 230, 0.35)');
  g.addColorStop(1, 'rgba(180, 120, 230, 0)');
  GC.fillStyle = g;
  GC.beginPath(); GC.arc(x, apexY - 28, 16 * pulse, 0, Math.PI * 2); GC.fill();
  GC.restore();
  GC.beginPath(); GC.arc(x, apexY - 28, 2.5, 0, Math.PI * 2);
  GC.fillStyle = '#b993d6'; GC.fill();
  GC.restore();
}
function drawMageTower(t) { drawMageTowerG(ctx, t); }

// ---------- Интерьер башни магов: система комнат (без наград и врагов) ----------
// 5 комнат с разным видом; ветвящаяся схема, случайная при каждом входе. Вход — E у двери, выход — через южный проём входного зала
const TOWER_INT = { W: 1000, H: 620, T: 30, DOOR: 110, nodes: [], cur: 0, rooms: [], room: null, saved: null, from: null, doorOut: null, bolts: [] };
const TOWER_ROOM_NAMES = ['Входной зал', 'Библиотека', 'Алхимическая', 'Зал рун', 'Кладовая', 'Комната босса'];
const TOWER_DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const TOWER_OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
const TOWER_ARRIVE = {
  N: () => [TOWER_INT.W / 2, 110], S: () => [TOWER_INT.W / 2, TOWER_INT.H - 110],
  W: () => [110, TOWER_INT.H / 2], E: () => [TOWER_INT.W - 110, TOWER_INT.H / 2]
};
// случайная ветвящаяся схема из 5 комнат; вход (0) имеет выход на юг, поэтому туда соседей не ставим
function genTowerLayout() {
  const nodes = [{ gx: 0, gy: 0, type: 0, conn: {} }];
  const occ = new Set(['0,0']);
  const types = [1, 2, 3, 4].sort(() => Math.random() - 0.5);
  for (let guard = 0; nodes.length < 5 && guard < 1000; guard++) {
    const pi = Math.floor(Math.random() * nodes.length);
    const p = nodes[pi];
    for (const d of Object.keys(TOWER_DIRS).sort(() => Math.random() - 0.5)) {
      if (pi === 0 && d === 'S') continue;
      if (p.conn[d] !== undefined) continue;
      const gx = p.gx + TOWER_DIRS[d][0], gy = p.gy + TOWER_DIRS[d][1];
      if (occ.has(gx + ',' + gy)) continue;
      const type = types[nodes.length - 1];
      nodes.push({ gx, gy, type, conn: {} });
      occ.add(gx + ',' + gy);
      p.conn[d] = nodes.length - 1;
      nodes[nodes.length - 1].conn[TOWER_OPP[d]] = pi;
      break;
    }
  }
  // комната босса: тупик, пристроенный к случайной комнате со свободной стороной (кроме южного выхода входа)
  const cands = [];
  nodes.forEach((p, pi) => {
    for (const d of Object.keys(TOWER_DIRS)) {
      if (pi === 0 && d === 'S') continue;
      if (p.conn[d] !== undefined) continue;
      const gx = p.gx + TOWER_DIRS[d][0], gy = p.gy + TOWER_DIRS[d][1];
      if (occ.has(gx + ',' + gy)) continue;
      cands.push({ pi, d, gx, gy });
    }
  });
  if (cands.length) {
    const c = cands[Math.floor(Math.random() * cands.length)];
    const p = nodes[c.pi];
    nodes.push({ gx: c.gx, gy: c.gy, type: 5, conn: { [TOWER_OPP[c.d]]: c.pi } });
    p.conn[c.d] = nodes.length - 1;
  }
  return nodes;
}
// башенная графика: обтёсанный камень со светлыми швами, каменные карнизы, факелы на стенах
const TOWER_ROCK = '#23212a';
const TOWER_TILE = [['#4b4852', '#54515c', '#45424c'], ['#4e4138', '#574a40', '#453a32'], ['#3d4a44', '#46554e', '#36423c'], ['#3e3550', '#473d5c', '#352d45'], ['#4a4236', '#544b3e', '#403829'], ['#2e2440', '#372b4c', '#261c36']];
const TOWER_WALL = { base: '#5e5b68', light: '#7d7990', dark: '#3a3742', joint: '#2b2934' };
// мебель: геометрия (rect/круг) нужна для столкновений, а рисуется по виду (kind)
function towerDecor(type) {
  if (type === 5) return [   // арена босса: обсидиановые колонны с фиолетовыми кристаллами
    { t: 'c', x: 200, y: 180, r: 26, kind: 'obsidian' }, { t: 'c', x: 800, y: 180, r: 26, kind: 'obsidian' },
    { t: 'c', x: 200, y: 520, r: 26, kind: 'obsidian' }, { t: 'c', x: 800, y: 520, r: 26, kind: 'obsidian' }];
  if (type === 1) return [
    { t: 'r', x: 120, y: 90, w: 260, h: 40, kind: 'shelf' }, { t: 'r', x: 620, y: 90, w: 260, h: 40, kind: 'shelf' },
    { t: 'r', x: 420, y: 380, w: 160, h: 70, kind: 'readTable' }];
  if (type === 2) return [
    { t: 'r', x: 140, y: 260, w: 120, h: 60, kind: 'alchTable' }, { t: 'r', x: 740, y: 260, w: 120, h: 60, kind: 'alchTable' },
    { t: 'c', x: 360, y: 420, r: 36, kind: 'cauldron' }];
  if (type === 3) return [
    { t: 'c', x: 200, y: 200, r: 22, kind: 'pillar' }, { t: 'c', x: 800, y: 200, r: 22, kind: 'pillar' },
    { t: 'c', x: 200, y: 500, r: 22, kind: 'pillar' }, { t: 'c', x: 800, y: 500, r: 22, kind: 'pillar' }];
  if (type === 4) return [
    { t: 'r', x: 140, y: 140, w: 70, h: 70, kind: 'crate' }, { t: 'r', x: 760, y: 420, w: 70, h: 70, kind: 'crate' },
    { t: 'r', x: 720, y: 150, w: 90, h: 50, kind: 'chest' }, { t: 'c', x: 280, y: 520, r: 26, kind: 'barrel' }];
  return [
    { t: 'c', x: 250, y: 250, r: 20, kind: 'pillar' }, { t: 'c', x: 750, y: 250, r: 20, kind: 'pillar' },
    { t: 'c', x: 250, y: 450, r: 20, kind: 'pillar' }, { t: 'c', x: 750, y: 450, r: 20, kind: 'pillar' }];
}
function drawTowerProp(g, o) {
  if (o.t === 'c') {
    const { x, y, r } = o;
    if (o.kind === 'cauldron') {
      g.fillStyle = '#1c1c22'; g.beginPath(); g.arc(x, y, r + 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3a3a44'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a4a36'; g.beginPath(); g.ellipse(x, y, r - 7, r - 9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(140, 255, 170, 0.55)';
      [[-10, -4, 3], [6, 2, 4], [-2, 9, 2.5], [12, -10, 2]].forEach(([dx, dy, rr]) => { g.beginPath(); g.arc(x + dx, y + dy, rr, 0, Math.PI * 2); g.fill(); });
      g.strokeStyle = '#6a6a78'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      return;
    }
    if (o.kind === 'barrel') {
      g.fillStyle = '#6b4424'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2a190b'; g.lineWidth = 1.5;
      for (const rr of [r * 0.45, r * 0.8]) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = '#4a4a52'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r - 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#4a2e18'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
      return;
    }
    if (o.kind === 'obsidian') {
      g.fillStyle = '#17121f'; g.beginPath(); g.arc(x, y, r + 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b2238'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#4a3d60'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.6, 0, Math.PI * 2); g.stroke();
      const gg = g.createRadialGradient(x, y, 1, x, y, r * 1.3);
      gg.addColorStop(0, 'rgba(200, 160, 255, 0.95)'); gg.addColorStop(1, 'rgba(200, 160, 255, 0)');
      g.fillStyle = gg; g.beginPath(); g.arc(x, y, r * 1.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e9dcff'; g.beginPath(); g.arc(x, y, r * 0.3, 0, Math.PI * 2); g.fill();
      return;
    }
    // колонна: база, ствол с желобами, капитель, блик
    g.fillStyle = '#3a3742'; g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7d7990'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40, 36, 50, 0.5)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, r * 0.66, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x, y, r * 0.34, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, 0.14)'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2); g.fill();
    return;
  }
  const { x, y, w, h } = o;
  if (o.kind === 'gate') { drawTowerGate(g, o); return; }
  if (o.kind === 'shelf') {
    g.fillStyle = '#4a2e18'; g.fillRect(x, y, w, h);
    g.fillStyle = '#6b4424'; g.fillRect(x, y, w, 6); g.fillRect(x, y + h - 6, w, 6);
    for (let bx = x + 10; bx < x + w - 10; bx += 14) {
      const bh = 18 + ((bx * 7) % 9);
      g.fillStyle = ['#7a3a2a', '#3a5a6a', '#8a7a3a', '#5a3a6a'][Math.floor(bx) % 4];
      g.fillRect(bx, y + h - 6 - bh, 10, bh);
    }
    g.strokeStyle = '#1c1409'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    return;
  }
  if (o.kind === 'readTable' || o.kind === 'alchTable') {
    // столешница с каймой и ножками по углам
    g.fillStyle = '#2a1a0c';
    for (const [lx, ly] of [[x + 4, y + 4], [x + w - 10, y + 4], [x + 4, y + h - 10], [x + w - 10, y + h - 10]]) g.fillRect(lx, ly, 6, 6);
    g.fillStyle = o.kind === 'readTable' ? '#6b4424' : '#5a3a1e';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255, 255, 255, 0.06)'; g.fillRect(x + 6, y + 6, w - 12, h / 2 - 6);
    g.strokeStyle = '#1c1409'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    if (o.kind === 'readTable') {
      // открытая книга и свеча
      g.fillStyle = '#e8dcc0'; g.fillRect(x + w / 2 - 26, y + h / 2 - 14, 24, 28); g.fillRect(x + w / 2 + 2, y + h / 2 - 14, 24, 28);
      g.strokeStyle = '#8a7a5a'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + w / 2, y + h / 2 - 14); g.lineTo(x + w / 2, y + h / 2 + 14); g.stroke();
      g.fillStyle = '#f2e6c8'; g.beginPath(); g.arc(x + 16, y + 14, 4, 0, Math.PI * 2); g.fill();
    } else {
      // колбы и склянки
      [[x + 22, y + 20, '#7fd6a0'], [x + 46, y + 34, '#b07fe0'], [x + 80, y + 22, '#e0b07f'], [x + 96, y + 40, '#7fb0e0']].forEach(([bx, by, col]) => {
        g.fillStyle = '#c8d8d0'; g.beginPath(); g.arc(bx, by, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(bx, by + 1, 4.5, 0, Math.PI * 2); g.fill();
      });
    }
    return;
  }
  if (o.kind === 'crate' || o.kind === 'chest') {
    g.fillStyle = o.kind === 'crate' ? '#7a5a33' : '#6a4d2b';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#2a190b'; g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke();
    g.strokeStyle = '#2a190b'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
    // металлические уголки
    g.fillStyle = '#4a4a52';
    for (const [cx, cy] of [[x + 4, y + 4], [x + w - 8, y + 4], [x + 4, y + h - 8], [x + w - 8, y + h - 8]]) g.fillRect(cx, cy, 4, 4);
    return;
  }
}
// стена из обтёсанных блоков: светлый верх, тёмный низ, швы через неравные промежутки
function drawTowerWall(g, o, rng) {
  const horiz = o.w >= o.h;
  g.fillStyle = TOWER_WALL.base; g.fillRect(o.x, o.y, o.w, o.h);
  const len = horiz ? o.w : o.h, th = horiz ? o.h : o.w;
  let pos = 0, k = 0;
  while (pos < len) {
    const bl = 40 + Math.floor(rng() * 24);
    const seg = Math.min(bl, len - pos);
    g.fillStyle = k % 2 ? TOWER_WALL.dark : TOWER_WALL.base;
    if (horiz) g.fillRect(o.x + pos, o.y, seg, th); else g.fillRect(o.x, o.y + pos, th, seg);
    g.strokeStyle = TOWER_WALL.joint; g.lineWidth = 1.5;
    g.beginPath();
    if (horiz) { g.moveTo(o.x + pos, o.y); g.lineTo(o.x + pos, o.y + th); }
    else { g.moveTo(o.x, o.y + pos); g.lineTo(o.x + th, o.y + pos); }
    g.stroke();
    pos += seg; k++;
  }
  // фаска: светлая кромка и тёмная тень
  g.fillStyle = TOWER_WALL.light;
  if (horiz) g.fillRect(o.x, o.y, o.w, 3); else g.fillRect(o.x, o.y, 3, o.h);
  g.fillStyle = TOWER_WALL.dark;
  if (horiz) g.fillRect(o.x, o.y + th - 3, o.w, 3); else g.fillRect(o.x + th - 3, o.y, 3, o.h);
}
// арена босса: тёмный круг с рунами, пентаграмма, трещины и знамёна
function drawBossArena(g, W, H) {
  const cx = W / 2, cy = H / 2;
  const vg = g.createRadialGradient(cx, cy, 40, cx, cy, 460);
  vg.addColorStop(0, 'rgba(110, 60, 160, 0.45)'); vg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(170, 120, 255, 0.35)'; g.lineWidth = 3;
  for (const r of [250, 190, 130]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = 'rgba(200, 160, 255, 0.5)'; g.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    g.beginPath(); g.moveTo(cx + c * 236, cy + sn * 236); g.lineTo(cx + c * 252, cy + sn * 252); g.stroke();
    if (i % 3 === 0) { g.beginPath(); g.moveTo(cx + c * 200, cy + sn * 200); g.lineTo(cx + c * 186, cy + sn * 186); g.stroke(); }
  }
  // пентаграмма в центре
  g.strokeStyle = 'rgba(200, 160, 255, 0.45)'; g.lineWidth = 2.5;
  g.beginPath();
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + i * 4 * Math.PI / 5;
    const px = cx + Math.cos(a) * 110, py = cy + Math.sin(a) * 110;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.stroke();
  // трещины по полу
  g.strokeStyle = 'rgba(10, 6, 16, 0.6)'; g.lineWidth = 2;
  for (const [x0, y0, x1, y1, x2, y2] of [[150, 300, 210, 340, 260, 380], [820, 430, 770, 470, 830, 520], [420, 600, 450, 560, 520, 540]]) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  // знамёна на северной стене
  for (const x of [W * 0.3, W * 0.7]) {
    g.fillStyle = '#3a1650'; g.fillRect(x - 16, 34, 32, 70);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 2; g.strokeRect(x - 16, 34, 32, 70);
    g.fillStyle = '#c9a24a'; g.beginPath(); g.moveTo(x, 52); g.lineTo(x + 7, 70); g.lineTo(x, 88); g.lineTo(x - 7, 70); g.closePath(); g.fill();
  }
}
// светящийся круг арены: пульсирует поверх пола
function drawBossArenaPulse() {
  const room = TOWER_INT.room; if (!room) return;
  const cx = TOWER_INT.W / 2, cy = TOWER_INT.H / 2;
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 1000 * 2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 280);
  g.addColorStop(0, `rgba(150, 90, 230, ${0.22 * pulse})`); g.addColorStop(1, 'rgba(150, 90, 230, 0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 280, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(185, 147, 255, ${0.4 * pulse})`; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, 250, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
// ворота из тёмного железа с замком: решётка поперёк проёма
function drawTowerGate(g, o) {
  const horiz = o.w > o.h;
  g.fillStyle = '#2b2236'; g.fillRect(o.x, o.y, o.w, o.h);
  g.strokeStyle = '#8a7fa0'; g.lineWidth = 2;
  if (horiz) { for (let x = o.x + 6; x < o.x + o.w; x += 12) { g.beginPath(); g.moveTo(x, o.y); g.lineTo(x, o.y + o.h); g.stroke(); } }
  else { for (let y = o.y + 6; y < o.y + o.h; y += 12) { g.beginPath(); g.moveTo(o.x, y); g.lineTo(o.x + o.w, y); g.stroke(); } }
  g.strokeStyle = '#1a1424'; g.lineWidth = 2; g.strokeRect(o.x, o.y, o.w, o.h);
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  g.fillStyle = '#c9a24a'; g.fillRect(cx - 7, cy - 4, 14, 11);
  g.strokeStyle = '#c9a24a'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(cx, cy - 4, 5, Math.PI, 0); g.stroke();
}
function drawTowerTorch(g, x, y) {
  // кронштейн и пламя
  g.fillStyle = '#2a2630'; g.fillRect(x - 4, y - 2, 8, 14);
  g.fillStyle = '#4a4452'; g.fillRect(x - 6, y + 10, 12, 4);
  const fg = g.createRadialGradient(x, y - 6, 1, x, y - 6, 34);
  fg.addColorStop(0, 'rgba(255, 190, 90, 0.55)'); fg.addColorStop(1, 'rgba(255, 190, 90, 0)');
  g.fillStyle = fg; g.beginPath(); g.arc(x, y - 6, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffb347'; g.beginPath(); g.ellipse(x, y - 4, 4, 7, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff1b8'; g.beginPath(); g.ellipse(x, y - 3, 2, 4, 0, 0, Math.PI * 2); g.fill();
}
function buildTowerRoom(idx) {
  const { W, H, T, DOOR } = TOWER_INT;
  const node = TOWER_INT.nodes[idx];
  const rng = mulberry32(7700 + idx * 97 + node.type * 13);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = TOWER_ROCK; g.fillRect(0, 0, W, H);
  // пол из плит с швами
  const tiles = TOWER_TILE[node.type];
  g.fillStyle = tiles[0]; g.fillRect(T, T, W - T * 2, H - T * 2);
  for (let y = T, row = 0; y < H - T; y += 48, row++) {
    for (let x = T + (row % 2 ? -24 : 0); x < W - T; x += 64) {
      g.fillStyle = rng() < 0.5 ? tiles[1] : tiles[2];
      const x0 = Math.max(T, x), x1 = Math.min(x + 60, W - T);
      if (x1 > x0 + 1) g.fillRect(x0 + 1, y + 1, x1 - x0 - 1, 44);
    }
  }
  // внутренний контур пола: тонкая каменная окантовка
  g.strokeStyle = 'rgba(20, 18, 26, 0.55)'; g.lineWidth = 3;
  g.strokeRect(T + 6, T + 6, W - T * 2 - 12, H - T * 2 - 12);
  // стены с проёмами: проём есть у соединённых сторон и у южного выхода входного зала
  const obs = [];
  const solid = (x, y, w, h) => obs.push({ t: 'r', x, y, w, h, col: TOWER_WALL.base, wall: true });
  const hA = W / 2 - DOOR / 2, hB = W / 2 + DOOR / 2, vA = H / 2 - DOOR / 2, vB = H / 2 + DOOR / 2;
  const open = (s) => node.conn[s] !== undefined || (idx === 0 && s === 'S');
  // дверь в комнату босса: проём есть, но перекрыт воротами до ключа (на каждый визит)
  let lock = null;
  for (const s of ['N', 'E', 'S', 'W']) {
    if (node.conn[s] !== undefined && TOWER_INT.nodes[node.conn[s]].type === 5) lock = s;
  }
  if (open('N')) { solid(0, 0, hA, T); solid(hB, 0, W - hB, T); } else solid(0, 0, W, T);
  if (open('S')) { solid(0, H - T, hA, T); solid(hB, H - T, W - hB, T); } else solid(0, H - T, W, T);
  if (open('W')) { solid(0, T, T, vA - T); solid(0, vB, T, H - T - vB); } else solid(0, T, T, H - 2 * T);
  if (open('E')) { solid(W - T, T, T, vA - T); solid(W - T, vB, T, H - T - vB); } else solid(W - T, T, T, H - 2 * T);
  if (lock) {
    const gate = lock === 'N' ? { x: hA, y: 0, w: DOOR, h: T } : lock === 'S' ? { x: hA, y: H - T, w: DOOR, h: T }
      : lock === 'W' ? { x: 0, y: vA, w: T, h: DOOR } : { x: W - T, y: vA, w: T, h: DOOR };
    obs.push({ t: 'r', ...gate, kind: 'gate', lockSide: lock });
  }
  // колонны-полуколонны у стен между проёмами
  for (let x = T + 150; x < W - T; x += 300) {
    if (x > hA - 40 && x < hB + 40) continue;
    g.fillStyle = TOWER_WALL.dark; g.fillRect(x - 12, T, 24, 16);
    g.fillStyle = TOWER_WALL.light; g.fillRect(x - 12, T, 24, 3);
  }
  // особенности комнаты
  if (node.type === 5) drawBossArena(g, W, H);
  if (node.type === 3) {
    g.beginPath(); g.arc(W / 2, H / 2, 150, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(170, 130, 230, 0.4)'; g.lineWidth = 4; g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      g.beginPath(); g.arc(W / 2 + Math.cos(a) * 150, H / 2 + Math.sin(a) * 150, 5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(170, 130, 230, 0.5)'; g.fill();
    }
  }
  if (node.type === 0) {
    // ковёр: бордовая дорожка с золотой каймой
    g.fillStyle = '#6a2430'; g.fillRect(W / 2 - 60, H / 2 - 200, 120, 400);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 3; g.strokeRect(W / 2 - 54, H / 2 - 194, 108, 388);
  }
  // мебель и колонны
  for (const o of towerDecor(node.type)) obs.push(o);
  for (const o of obs) {
    if (o.wall) { drawTowerWall(g, o, rng); continue; }
    if (o.kind === 'gate') continue;   // ворота рисуются отдельно, чтобы исчезать после открытия
    drawTowerProp(g, o);
  }
  // факелы на стенах (по одному у каждой стены, вне проёмов)
  const torches = [[W * 0.3, T + 4], [W * 0.7, H - T - 4], [T + 4, H * 0.3], [W - T - 4, H * 0.7]];
  torches.forEach(([x, y], i) => {
    if (i === 0 && open('N')) return;
    if (i === 1 && open('S')) return;
    if (i === 2 && open('W')) return;
    if (i === 3 && open('E')) return;
    drawTowerTorch(g, x, y + (i === 0 || i === 1 ? 6 : 0));
  });
  if (node.type === 2) {
    g.beginPath(); g.arc(360, 420, 36, 0, Math.PI * 2); g.fillStyle = 'rgba(120, 255, 160, 0.22)'; g.fill();
  }
  // маги: 1–4 в каждой комнате, кроме входного зала
  const mages = [];
  if (idx !== 0 && node.type !== 5) {
    const n = 1 + Math.floor(rng() * 4);
    const arr = [[W / 2, 110], [W / 2, H - 110], [110, H / 2], [W - 110, H / 2]];
    let tries = 0;
    while (mages.length < n && tries++ < 4000) {
      const x = T + 50 + rng() * (W - 2 * T - 100), y = T + 50 + rng() * (H - 2 * T - 100);
      if (obs.some(o => o.t === 'c' ? Math.hypot(x - o.x, y - o.y) < o.r + 26 : (x > o.x - 26 && x < o.x + o.w + 26 && y > o.y - 26 && y < o.y + o.h + 26))) continue;
      if (arr.some(([ax, ay]) => Math.hypot(x - ax, y - ay) < 200)) continue;   // не агрятся сразу у входа
      if (mages.some(m => Math.hypot(m.x - x, m.y - y) < 90)) continue;
      mages.push(makeMage(x, y));
    }
  }
  const gateObj = obs.find(o => o.kind === 'gate') || null;
  const queen = node.type === 5 ? makeQueen(W / 2, H / 2 - 20) : null;
  return { canvas: c, obs, mages, gate: gateObj, locked: !!gateObj, loot: [], queen, summons: [], rain: [] };
}
function setTowerRoom(idx) {
  if (TOWER_INT.room) TOWER_INT.room.loot = groundLoot.splice(0, groundLoot.length);
  groundLoot.push(...(TOWER_INT.rooms[idx].loot || []));
  TOWER_INT.rooms[idx].loot = [];
  TOWER_INT.cur = idx;
  TOWER_INT.bolts = [];
  TOWER_INT.room = TOWER_INT.rooms[idx];
  // маги сразу агрятся при входе в комнату
  for (const m of TOWER_INT.room.mages) if (m.alive && player.hp > 0) m.state = 'chase';
  if (TOWER_INT.room.queen && TOWER_INT.room.queen.alive) TOWER_INT.room.queen.state = 'idle';
  if (!TOWER_INT.room.queen) hideQueenBar();
  obstacles.splice(0, obstacles.length);
  obstacles.push(...TOWER_INT.room.obs);
}
function enterTower() {
  TOWER_INT.nodes = genTowerLayout();
  TOWER_INT.keyDropped = false;
  TOWER_INT.rooms = TOWER_INT.nodes.map((_, i) => buildTowerRoom(i));
  TOWER_INT.from = loc;
  const lists = surfLists();
  const stash = {};
  for (const k in lists) stash[k] = lists[k].splice(0, lists[k].length);
  TOWER_INT.saved = { W: WORLD_W, H: WORLD_H, obs: obstacles.splice(0, obstacles.length), stash };
  TOWER_INT.bolts = [];
  TOWER_INT.doorOut = { x: MAGE_TOWER_E.x, y: MAGE_TOWER_E.y + 90 };
  WORLD_W = TOWER_INT.W; WORLD_H = TOWER_INT.H;
  loc = 'tower';
  setTowerRoom(0);
  enterLocation(TOWER_INT.W / 2, TOWER_INT.H - 100, 'Вы вошли в башню магов: ' + TOWER_ROOM_NAMES[TOWER_INT.nodes[0].type]);
}
function moveTowerRoom(side) {
  const node = TOWER_INT.nodes[TOWER_INT.cur];
  const next = node.conn[side];
  setTowerRoom(next);
  const [x, y] = TOWER_ARRIVE[TOWER_OPP[side]]();
  enterLocation(x, y, TOWER_ROOM_NAMES[TOWER_INT.nodes[next].type]);
}
function leaveTower() {
  const S = TOWER_INT.saved;
  const lists = surfLists();
  for (const k in lists) { lists[k].length = 0; lists[k].push(...S.stash[k]); }
  obstacles.splice(0, obstacles.length);
  obstacles.push(...S.obs);
  WORLD_W = S.W; WORLD_H = S.H;
  loc = TOWER_INT.from;
  TOWER_INT.saved = null; TOWER_INT.room = null; TOWER_INT.rooms = [];
  hideQueenBar();
  enterLocation(TOWER_INT.doorOut.x, TOWER_INT.doorOut.y, 'Вы вышли из башни.');
}
// переходы между комнатами и выход; возвращает true, если игрок перешёл
function updateTowerRoom() {
  if (loc !== 'tower' || !TOWER_INT.room) return false;
  const { W, H, DOOR } = TOWER_INT;
  const { x, y } = player;
  const mid = DOOR / 2 - 12;
  const node = TOWER_INT.nodes[TOWER_INT.cur];
  if (TOWER_INT.cur === 0 && y > H - 40 && Math.abs(x - W / 2) < mid) { leaveTower(); return true; }
  const hits = {
    N: y < 40 && Math.abs(x - W / 2) < mid, S: y > H - 40 && Math.abs(x - W / 2) < mid,
    W: x < 40 && Math.abs(y - H / 2) < mid, E: x > W - 40 && Math.abs(y - H / 2) < mid
  };
  for (const s of ['N', 'E', 'S', 'W']) {
    if (node.conn[s] !== undefined && hits[s]) { moveTowerRoom(s); return true; }
  }
  return false;
}
// ворота в комнату босса: ключ расходуется, ворота открываются на этот визит
function tryTowerLock() {
  const room = loc === 'tower' ? TOWER_INT.room : null;
  if (!room || !room.gate) return false;
  const gx = room.gate.x + room.gate.w / 2, gy = room.gate.y + room.gate.h / 2;
  if (Math.hypot(player.x - gx, player.y - gy) > 90) return false;
  if (!room.locked) return false;
  if (countOf('tower_key') < 1) { toast('Ворота заперты. Нужен ключ башни.'); return true; }
  removeItem('tower_key', 1);
  room.locked = false;
  room.obs = room.obs.filter(o => o !== room.gate);
  obstacles.splice(obstacles.indexOf(room.gate), 1);
  room.gate = null;
  toast('Ворота открыты.');
  return true;
}
// подсказка у двери башни, как у статуй телепорта
// таймер закрытой башни: та же плашка, что у таймеров боссов
function drawTowerTimer() {
  if (!MAGE_TOWER_E || loc !== 'east') return;
  const left = towerLockLeft();
  if (left <= 0) return;
  const cx = MAGE_TOWER_E.x, cy = MAGE_TOWER_E.y - 170;   // на корпусе башни
  ctx.save();
  ctx.fillStyle = 'rgba(30, 24, 20, 0.78)';
  ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - 130, cy - 34, 260, 68, 10); else ctx.rect(cx - 130, cy - 34, 260, 68);
  ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = '600 15px sans-serif';
  ctx.fillText('Башня магов зачищена', cx, cy - 14);
  ctx.fillStyle = '#f2ecdc'; ctx.font = '600 22px sans-serif';
  ctx.fillText('Возрождение: ' + fmtTimer(left), cx, cy + 12);
  ctx.restore();
}
function drawMageTowerHint() {
  if (!MAGE_TOWER_E || dialogOpen) return;
  if (towerLockLeft() > 0) return;   // пока закрыта, вместо подсказки показываем таймер
  const hx = MAGE_TOWER_E.x, hy = MAGE_TOWER_E.y + 24;
  if (Math.hypot(player.x - MAGE_TOWER_E.x, player.y - (MAGE_TOWER_E.y + 60)) >= 70) return;
  ctx.font = '12px ui-monospace, monospace';
  ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
  const left = towerLockLeft();
  const label = left > 0 ? `Закрыто: ${Math.ceil(left / 60000)} мин` : `${keyName(binds.interact)} — войти в башню`;
  ctx.fillText(label, hx - ctx.measureText(label).width / 2, hy);
}

// ---------- Скелет Маг (башня магов): стреляет магическими снарядами, в комнатах кроме входного зала, не возрождается ----------
const MAGE_E = { hp: 60, dmg: 30, speed: 74, aggro: 190, reach: 1500, cd: 1.8, boltSpeed: 460, boltLife: 3.2, dropChance: 0.2, keepMin: 420, keepMax: 520 };
function makeMage(x, y) {
  return { x, y, hx: x, hy: y, hp: MAGE_E.hp, maxHp: MAGE_E.hp, alive: true, flash: 0, state: 'idle', stateT: 0,
    attackCD: 1 + Math.random(), lungeCD: 0, wa: 0, vx: 0, vy: 0, facing: 0, mage: true, swordLen: 0 };
}
function towerMages() { return loc === 'tower' && TOWER_INT.room ? TOWER_INT.room.mages : []; }
function fireMageBolt(m) {
  const ang = Math.atan2(player.y - m.y, player.x - m.x);
  const sp = MAGE_E.boltSpeed;
  TOWER_INT.bolts.push({ x: m.x + Math.cos(ang) * 14, y: m.y + Math.sin(ang) * 14, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: MAGE_E.boltLife, dmg: MAGE_E.dmg });
}
function updateTowerMages(dt) {
  if (loc !== 'tower' || !TOWER_INT.room) return;
  for (const m of TOWER_INT.room.mages) {
    if (!m.alive) continue;
    m.flash = Math.max(0, m.flash - dt);
    m.attackCD = Math.max(0, m.attackCD - dt);
    m.stateT -= dt;
    const dP = dst(m.x, m.y, player.x, player.y);
    if (m.state === 'stun') {
      moveSkeleton(m, m.vx, m.vy, dt);
      m.vx *= Math.exp(-dt * 8); m.vy *= Math.exp(-dt * 8);
      if (m.stateT <= 0) m.state = 'chase';
      continue;
    }
    if (m.state === 'idle') {
      if (dP < MAGE_E.aggro && player.hp > 0) m.state = 'chase';
      continue;
    }
    m.facing = Math.atan2(player.y - m.y, player.x - m.x);
    if (m.state === 'windup') {
      if (m.stateT <= 0) { fireMageBolt(m); m.state = 'chase'; }
      continue;
    }
    // держит дистанцию: отходит, если игрок близко, и подходит, если далеко; кастует с любой точки комнаты
    if (dP < MAGE_E.keepMin) moveSkeleton(m, -Math.cos(m.facing) * MAGE_E.speed, -Math.sin(m.facing) * MAGE_E.speed, dt);
    else if (dP > MAGE_E.keepMax) moveSkeleton(m, Math.cos(m.facing) * MAGE_E.speed, Math.sin(m.facing) * MAGE_E.speed, dt);
    if (m.attackCD <= 0 && dP < MAGE_E.reach && player.hp > 0) { m.state = 'windup'; m.stateT = 0.6; m.attackCD = MAGE_E.cd; }
  }
}
function updateTowerBolts(dt) {
  if (loc !== 'tower' || !TOWER_INT.room) return;
  const B = TOWER_INT.bolts;
  for (let i = B.length - 1; i >= 0; i--) {
    const b = B[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (player.hp > 0 && Math.hypot(player.x - b.x, player.y - b.y) < 16) {
      if (b.boss) queenHurt(b.dmg, b.x, b.y); else playerHurt(b.dmg, b.x, b.y);
      spawnBurst(b.x, b.y, 8, ['#b993ff', '#e9dcff'], 100);
      B.splice(i, 1);
    } else if (b.life <= 0 || !freeAt(b.x, b.y, 2)) {
      spawnBurst(b.x, b.y, 6, ['#b993ff', '#e9dcff'], 90);
      B.splice(i, 1);
    }
  }
}
function drawMageBolt(b) {
  ctx.save();
  const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 12);
  g.addColorStop(0, 'rgba(185, 147, 255, 0.8)'); g.addColorStop(1, 'rgba(185, 147, 255, 0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#e9dcff'; ctx.fill();
  ctx.restore();
}
function hitMage(m, dmg, crit) {
  m.hp -= dmg;
  m.flash = 0.15;   // атака не сбрасывается: маг только дёргается от удара
  const dx = m.x - player.x, dy = m.y - player.y, d = Math.hypot(dx, dy) || 1;
  moveSkeleton(m, dx / d * 120, dy / d * 120, 0.08);
  floaters.push({ x: m.x, y: m.y - 24, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#d9c8ff', t: 0, life: 0.9 });
  spawnBurst(m.x, m.y, 6, ['#b993ff', '#e9dcff'], 110);
  hitStop = Math.max(hitStop, 0.04);
  addShake(2.5);
  if (m.hp <= 0) killMage(m);
}
function killMage(m) {
  m.alive = false;
  m.state = 'idle';
  player.coins += 10;
  gainXp(20);
  groundLoot.push({ x: m.x, y: m.y, t: 0, bob: Math.random() * 6, id: 'bone' });
  if (Math.random() < MAGE_E.dropChance) groundLoot.push({ x: m.x + 10, y: m.y + 4, t: 0, bob: Math.random() * 6, id: 'essence' });
  if (!TOWER_INT.keyDropped && TOWER_INT.rooms.every(r => r.mages.every(x => !x.alive))) {
    TOWER_INT.keyDropped = true;
    groundLoot.push({ x: m.x - 10, y: m.y + 4, t: 0, bob: Math.random() * 6, id: 'tower_key' });
  }
  floaters.push({ x: m.x, y: m.y - 40, text: '+10 монет', color: '#ffd166', t: 0, life: 1.2 });
  spawnBurst(m.x, m.y, 14, ['#b993ff', '#e9dcff', '#6a5a8a'], 140);
}
function drawMageStaff(hx, hy) {
  ctx.strokeStyle = '#2a190b'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 3, hy - 34); ctx.stroke();
  ctx.strokeStyle = '#3b3d44'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(hx + 3, hy - 36, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#b993ff'; ctx.fill(); ctx.stroke();
}
function drawMageHat() {
  ctx.strokeStyle = '#3b3d44'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-7, -19); ctx.lineTo(1, -37); ctx.lineTo(7, -19); ctx.closePath();
  ctx.fillStyle = '#3d2a5c'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -19, 10, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2b1d44'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(1, -28, 1.4, 0, Math.PI * 2); ctx.fillStyle = '#ffd166'; ctx.fill();
}

// ---------- Королева скелетов: босс арены башни (комната босса), сильнее скорпиона; призывает скелетов в фазе 2 ----------
const QUEEN_E = { hp: 600, speed: 62, dmg: 30, boltSpeed: 420, boltLife: 2.2, boltCD: 2.2, slamR: 110, slamDmg: 36, slamCD: 5, slamWind: 0.7,
  summonCD: 12, summonN: 2, summonCap: 4, summonDmg: 12, summonHp: 16, summonSpeed: 74, dropEss: 25, dropBone: 10, xp: 150,
  blinkCD: 9, blinkCD2: 6, blinkOut: 0.5, blinkIn: 0.3, rainCD: 10, rainCD2: 7, rainWind: 0.8, rainN: 9, rainN2: 14, rainDelay: 1.0, rainDmg: 30, rainR: 40, rainSpread: 260 };
function makeQueen(x, y) {
  return { x, y, hx: x, hy: y, hp: QUEEN_E.hp, maxHp: QUEEN_E.hp, alive: true, flash: 0, state: 'idle', stateT: 0,
    attackCD: 1.5, slamCD: 3, summonCD: 0, blinkCD: 5, rainCD: 8, alpha: 1, phase2: false, facing: 0, queen: true, swordLen: 0, lungeCD: 0, wa: 0, vx: 0, vy: 0 };
}
function makeSummon(x, y) {
  return { x, y, hx: x, hy: y, hp: QUEEN_E.summonHp, maxHp: QUEEN_E.summonHp, alive: true, flash: 0, state: 'chase', stateT: 0,
    attackCD: 0, lungeCD: 0, wa: 0, vx: 0, vy: 0, facing: 0, summon: true, swordLen: 18, cd: 0 };
}
function towerQueen() { return loc === 'tower' && TOWER_INT.room && TOWER_INT.room.queen ? TOWER_INT.room.queen : null; }
function towerSummons() { return loc === 'tower' && TOWER_INT.room && TOWER_INT.room.summons ? TOWER_INT.room.summons : []; }
function updateQueen(dt) {
  const q = towerQueen();
  if (!q || !q.alive) return;
  q.flash = Math.max(0, q.flash - dt);
  q.attackCD -= dt; q.slamCD -= dt; q.summonCD -= dt; q.stateT -= dt;
  q.blinkCD -= dt; q.rainCD -= dt;
  updateQueenBar(q);
  if (!q.phase2 && q.hp <= q.maxHp / 2) {
    q.phase2 = true; q.summonCD = 0;
    floaters.push({ x: q.x, y: q.y - 60, text: 'Фаза 2: призыв!', color: '#b993ff', t: 0, life: 1.6 });
    spawnBurst(q.x, q.y, 20, ['#b993ff', '#e9dcff'], 160);
  }
  const dP = dst(q.x, q.y, player.x, player.y);
  q.facing = Math.atan2(player.y - q.y, player.x - q.x);
  if (q.state === 'blinkOut') {
    q.alpha = Math.max(0, q.stateT / QUEEN_E.blinkOut);
    if (q.stateT <= 0) {
      const t = queenBlinkTarget();
      if (t) { q.x = t.x; q.y = t.y; q.hx = t.x; q.hy = t.y; }
      spawnBurst(q.x, q.y, 14, ['#b993ff', '#e9dcff'], 150);
      q.state = 'blinkIn'; q.stateT = QUEEN_E.blinkIn;
    }
    return;
  }
  if (q.state === 'blinkIn') {
    q.alpha = 1 - Math.max(0, q.stateT / QUEEN_E.blinkIn);
    if (q.stateT <= 0) { q.alpha = 1; q.state = 'chase'; }
    return;
  }
  if (q.state === 'rain') {
    if (q.stateT <= 0) { queenRain(q); q.state = 'chase'; }
    return;
  }
  if (q.state === 'slam') {
    if (q.stateT <= 0) {
      if (dst(q.x, q.y, player.x, player.y) <= QUEEN_E.slamR && player.hp > 0) queenHurt(QUEEN_E.slamDmg, q.x, q.y);
      else floaters.push({ x: q.x, y: q.y - 40, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      spawnBurst(q.x, q.y, 18, ['#b993ff', '#6a4a9a'], 170);
      addShake(8);
      q.state = 'chase';
    }
    return;
  }
  const sp = QUEEN_E.speed * (q.phase2 ? 1.2 : 1);
  if (dP < 240) moveSkeleton(q, -Math.cos(q.facing) * sp, -Math.sin(q.facing) * sp, dt);
  else if (dP > 320) moveSkeleton(q, Math.cos(q.facing) * sp, Math.sin(q.facing) * sp, dt);
  if (player.hp > 0 && q.blinkCD <= 0) {
    q.state = 'blinkOut'; q.stateT = QUEEN_E.blinkOut;
    q.blinkCD = q.phase2 ? QUEEN_E.blinkCD2 : QUEEN_E.blinkCD;
    return;
  }
  if (player.hp > 0 && q.rainCD <= 0) {
    q.state = 'rain'; q.stateT = QUEEN_E.rainWind;
    return;
  }
  if (q.attackCD <= 0 && player.hp > 0) {
    q.attackCD = QUEEN_E.boltCD;
    for (const a of [-0.22, 0, 0.22]) {
      const ang = q.facing + a;
      TOWER_INT.bolts.push({ x: q.x + Math.cos(ang) * 22, y: q.y + Math.sin(ang) * 22, vx: Math.cos(ang) * QUEEN_E.boltSpeed, vy: Math.sin(ang) * QUEEN_E.boltSpeed, life: QUEEN_E.boltLife, dmg: QUEEN_E.dmg, boss: true });
    }
  }
  if (q.slamCD <= 0 && dP < 150 && player.hp > 0) { q.state = 'slam'; q.stateT = QUEEN_E.slamWind; q.slamCD = QUEEN_E.slamCD; }
  if (q.phase2 && q.summonCD <= 0) {
    q.summonCD = QUEEN_E.summonCD;
    const room = TOWER_INT.room;
    for (let i = 0; i < QUEEN_E.summonN; i++) {
      const alive = room.summons.filter(x => x.alive).length;
      if (alive >= QUEEN_E.summonCap) break;
      // призывает только на свободное место (не внутрь колонн, стен и ворот)
      let spot = null;
      for (let k = 0; k < 40 && !spot; k++) {
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 70;
        const x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r;
        if (x < 50 || y < 50 || x > TOWER_INT.W - 50 || y > TOWER_INT.H - 50) continue;
        if (freeAt(x, y, 18)) spot = { x, y };
      }
      if (!spot) break;
      room.summons.push(makeSummon(spot.x, spot.y));
      spawnBurst(spot.x, spot.y, 8, ['#b993ff', '#e9dcff'], 100);
    }
  }
}
// удар королевы: уклон или рывок отменяют урон, как у скелета-короля
function queenHurt(dmg, sx, sy) {
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
    return;
  }
  playerHurt(dmg, sx, sy);
}
// телепорт: королева растворяется и появляется в случайной точке комнаты, далеко от игрока
function queenBlinkTarget() {
  const W = TOWER_INT.W, H = TOWER_INT.H;
  for (let i = 0; i < 300; i++) {
    const x = 70 + Math.random() * (W - 140), y = 70 + Math.random() * (H - 140);
    if (Math.hypot(x - player.x, y - player.y) < 220) continue;
    if (!freeAt(x, y, 40)) continue;
    return { x, y };
  }
  return null;
}
// дождь из магии: метки на земле вокруг игрока, через паузу падают снаряды
function queenRain(q) {
  const room = TOWER_INT.room;
  const n = q.phase2 ? QUEEN_E.rainN2 : QUEEN_E.rainN;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * QUEEN_E.rainSpread;
    const x = clamp(player.x + Math.cos(a) * r, 50, TOWER_INT.W - 50), y = clamp(player.y + Math.sin(a) * r, 50, TOWER_INT.H - 50);
    room.rain.push({ x, y, t: QUEEN_E.rainDelay, total: QUEEN_E.rainDelay });
  }
  q.rainCD = q.phase2 ? QUEEN_E.rainCD2 : QUEEN_E.rainCD;
}
function updateRain(dt) {
  if (loc !== 'tower' || !TOWER_INT.room) return;
  const room = TOWER_INT.room;
  for (let i = room.rain.length - 1; i >= 0; i--) {
    const z = room.rain[i];
    z.t -= dt;
    if (z.t > 0) continue;
    if (player.hp > 0 && Math.hypot(player.x - z.x, player.y - z.y) <= QUEEN_E.rainR) queenHurt(QUEEN_E.rainDmg, z.x, z.y);
    spawnBurst(z.x, z.y, 10, ['#b993ff', '#e9dcff', '#6a4a9a'], 130);
    room.rain.splice(i, 1);
  }
}
function drawRainZone(z) {
  const k = 1 - z.t / z.total;
  ctx.save();
  ctx.beginPath(); ctx.arc(z.x, z.y, QUEEN_E.rainR, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(150, 90, 230, ${0.1 + 0.2 * k})`; ctx.fill();
  ctx.strokeStyle = `rgba(200, 160, 255, ${0.3 + 0.5 * k})`; ctx.lineWidth = 2; ctx.stroke();
  // падающий снаряд: сжимается к центру
  const fr = QUEEN_E.rainR * (1 - k) + 4;
  ctx.beginPath(); ctx.arc(z.x, z.y, fr, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(233, 220, 255, ${0.4 + 0.5 * k})`; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}
function updateQueenBar(q) {
  const el = document.getElementById('bossBar');
  if (!el) return;
  document.querySelector('#bossBar .boss-name').textContent = 'Королева скелетов';
  el.classList.remove('hidden');
  document.getElementById('bossFill').style.width = (Math.max(0, q.hp) / q.maxHp * 100) + '%';
}
function hideQueenBar() {
  const el = document.getElementById('bossBar');
  if (el && !bossActive()) el.classList.add('hidden');
}
function updateSummons(dt) {
  if (loc !== 'tower' || !TOWER_INT.room) return;
  const q = towerQueen();
  for (const sm of TOWER_INT.room.summons) {
    if (!sm.alive) continue;
    if (!q || !q.alive) { sm.alive = false; continue; }
    sm.flash = Math.max(0, sm.flash - dt);
    sm.cd = Math.max(0, sm.cd - dt);
    const dP = dst(sm.x, sm.y, player.x, player.y);
    sm.facing = Math.atan2(player.y - sm.y, player.x - sm.x);
    if (dP > 24) moveSkeleton(sm, Math.cos(sm.facing) * QUEEN_E.summonSpeed, Math.sin(sm.facing) * QUEEN_E.summonSpeed, dt);
    else if (sm.cd <= 0 && player.hp > 0) { sm.cd = 1.2; playerHurt(QUEEN_E.summonDmg, sm.x, sm.y); }
  }
  TOWER_INT.room.summons = TOWER_INT.room.summons.filter(x => x.alive);
}
function hitQueen(q, dmg, crit) {
  q.hp -= dmg;
  q.flash = 0.15;
  floaters.push({ x: q.x, y: q.y - 50, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#d9c8ff', t: 0, life: 0.9 });
  spawnBurst(q.x, q.y, 6, ['#b993ff', '#e9dcff'], 110);
  hitStop = Math.max(hitStop, 0.04);
  addShake(3);
  if (q.hp <= 0) killQueen(q);
}
function hitSummon(sm, dmg, crit) {
  sm.hp -= dmg;
  sm.flash = 0.15;
  floaters.push({ x: sm.x, y: sm.y - 24, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#e8e2d6', t: 0, life: 0.9 });
  spawnBurst(sm.x, sm.y, 5, ['#f2ecdc', '#c9c2b0'], 100);
  hitStop = Math.max(hitStop, 0.03);
  if (sm.hp <= 0) { sm.alive = false; spawnBurst(sm.x, sm.y, 10, ['#f2ecdc', '#9aa0a8'], 120); }
}
function killQueen(q) {
  q.alive = false;
  q.state = 'idle';
  for (const sm of TOWER_INT.room.summons) sm.alive = false;
  TOWER_INT.room.summons = [];
  gainXp(QUEEN_E.xp);
  const scatter = (n, id) => { for (let i = 0; i < n; i++) groundLoot.push({ x: q.x + (Math.random() - 0.5) * 120, y: q.y + (Math.random() - 0.5) * 120, t: 0, bob: Math.random() * 6, id }); };
  scatter(QUEEN_E.dropEss, 'essence');
  scatter(QUEEN_E.dropBone, 'bone');
  groundLoot.push({ x: q.x, y: q.y, t: 0, bob: Math.random() * 6, id: 'magic_rune' });
  floaters.push({ x: q.x, y: q.y - 60, text: 'Королева повержена', color: '#ffd166', t: 0, life: 2 });
  showBanner('Данж зачищен', 'Королева скелетов повержена');
  towerLockUntil = Date.now() + TOWER_LOCK_MS;
  saveGame();
  hideQueenBar();
  spawnBurst(q.x, q.y, 30, ['#b993ff', '#e9dcff', '#6a4a9a'], 200);
  addShake(10);
}
function drawQueen(q) {
  if (!q.alive) return;
  // телеграф удара: кольцо растёт к радиусу
  if (q.state === 'slam') {
    const k = Math.min(1, Math.max(0, 1 - q.stateT / QUEEN_E.slamWind));
    ctx.beginPath(); ctx.arc(q.x, q.y, QUEEN_E.slamR * k, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(185, 147, 255, 0.12)'; ctx.fill();
    ctx.strokeStyle = `rgba(185, 147, 255, ${0.4 + 0.5 * k})`; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.save();
  ctx.globalAlpha = q.alpha === undefined ? 1 : q.alpha;
  ctx.translate(q.x, q.y); ctx.scale(1.8, 1.8); ctx.translate(-q.x, -q.y);
  drawSkeleton(q);
  ctx.restore();
  if (q.state === 'rain') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(q.x, q.y - 30, 2, q.x, q.y - 30, 26);
    g.addColorStop(0, 'rgba(200, 160, 255, 0.7)'); g.addColorStop(1, 'rgba(200, 160, 255, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y - 30, 26, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}
// E у двери башни (на поверхности восточной поляны)
function tryTowerDoor() {
  if (loc !== 'east' || !MAGE_TOWER_E) return false;
  if (Math.hypot(player.x - MAGE_TOWER_E.x, player.y - (MAGE_TOWER_E.y + 60)) > 70) return false;
  const left = towerLockLeft();
  if (left > 0) { toast(`Башня закрыта после зачистки. Откроется через ${Math.ceil(left / 60000)} мин`); return true; }
  enterTower();
  return true;
}
function placeTeleStatue(zone) {
  const st = TELE_STATUES.find(t => t.zone === zone);
  if (!st) return;
  let spot = null;
  if (zone === 'surface') {
    if (!HALL) return;
    spot = findTeleSpot(HALL.hx + HALL_W / 2 + 130, HALL.hy + HALL_H + 40, (x, y) =>
      freeAt(x, y, 34) && !inHouseArea(x, y, 20) && distToPath(x, y) > 40 &&
      (!CAMPFIRE || Math.hypot(x - CAMPFIRE.x, y - CAMPFIRE.y) > 80));
  } else {
    spot = findTeleSpot((SAND_VB.x0 + SAND_VB.x1) / 2, (SAND_VB.y0 + SAND_VB.y1) / 2, (x, y) =>
      freeAt(x, y, 34) && !sandInsideFoot(x, y));
  }
  if (!spot) return;
  st.x = spot[0]; st.y = spot[1];
  obstacles.push({ t: 'c', x: st.x, y: st.y, r: 14 });
}
function tryTeleStatue() {
  if (loc !== 'surface' && loc !== 'east') return false;
  const st = TELE_STATUES.find(t => t.zone === loc && Math.hypot(player.x - t.x, player.y - t.y) < 50);
  if (!st) return false;
  if (st.lit) { toast('Статуя уже активна. Открой карту (M), чтобы телепортироваться.'); return true; }
  st.lit = true;
  saveGame();
  showBanner('Статуя активирована', `${st.name}: кристалл горит. Телепорт открыт на карте (M).`);
  return true;
}
function teleportTo(st) {
  if (st.zone !== loc) { if (st.zone === 'east') enterEast(); else leaveEast(); }
  let spot = [st.x, st.y + 40];
  for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40], [40, 40], [-40, 40], [40, -40], [-40, -40]]) {
    if (freeAt(st.x + dx, st.y + dy, player.radius)) { spot = [st.x + dx, st.y + dy]; break; }
  }
  player.x = spot[0]; player.y = spot[1];
  player.vx = 0; player.vy = 0;
  fadeA = 1;
  closeMap();
  toast(`Телепорт: ${st.name}`);
}
function drawTeleStatue(st) {
  const { x, y } = st;
  const t = performance.now() / 1000;
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 8, 18, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.3)';
  ctx.fill();
  // постамент и колонна
  ctx.fillStyle = '#8a8478'; ctx.strokeStyle = '#4a463e'; ctx.lineWidth = 1.5;
  ctx.fillRect(x - 14, y + 2, 28, 8); ctx.strokeRect(x - 14, y + 2, 28, 8);
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 2); ctx.lineTo(x - 6, y - 26); ctx.lineTo(x + 6, y - 26); ctx.lineTo(x + 9, y + 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // кристалл над колонной
  const cy = y - 40;
  if (st.lit) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.85 + 0.15 * Math.sin(t * 3);
    const g = ctx.createRadialGradient(x, cy, 2, x, cy, 26 * pulse);
    g.addColorStop(0, 'rgba(127, 227, 255, 0.7)');
    g.addColorStop(1, 'rgba(127, 227, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, cy, 26 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(x, cy - 14); ctx.lineTo(x + 7, cy); ctx.lineTo(x, cy + 12); ctx.lineTo(x - 7, cy);
  ctx.closePath();
  ctx.fillStyle = st.lit ? '#7fe3ff' : '#5a6068';
  ctx.fill();
  ctx.strokeStyle = st.lit ? '#d8f7ff' : '#3a3f46'; ctx.lineWidth = 1.2; ctx.stroke();
  // подсказка рядом
  if (!st.lit && !dialogOpen && Math.hypot(player.x - x, player.y - y) < 50) {
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
    const label = `${keyName(binds.interact)} — активировать`;
    ctx.fillText(label, x - ctx.measureText(label).width / 2, y - 62);
  }
}
// ---------- Заброшенная шахта в пустыне (пока только текстура; вход завален) ----------
const ABANDONED_MINE = { x: 0, y: 0, mouthX: 0, mouthY: 0, r: 52 };
function placeAbandonedMine() {
  const spot = findTeleSpot(6500, 4400, (x, y) =>
    freeAt(x, y, 90) && !sandInsideFoot(x, y) && Math.abs(y - eastPathY(x / GW)) > 300 &&
    Math.hypot(x - 5050, y - 1740) > 900 && x > GW * 0.6 && x < GW - 400 && y > 500 && y < GH - 400);
  if (!spot) return;
  ABANDONED_MINE.x = spot[0]; ABANDONED_MINE.y = spot[1];
  ABANDONED_MINE.mouthX = spot[0]; ABANDONED_MINE.mouthY = spot[1] + 58;
  obstacles.push({ t: 'c', x: spot[0], y: spot[1], r: ABANDONED_MINE.r });
  const prevT = tctx;
  tctx = EAST.canvas.getContext('2d');
  drawAbandonedMine(ABANDONED_MINE.x, ABANDONED_MINE.y);
  tctx = prevT;
}
function tryAbandonedMine() {
  if (loc !== 'east') return false;
  const m = ABANDONED_MINE;
  if (!m.x || Math.hypot(player.x - m.mouthX, player.y - m.mouthY) > 70) return false;
  if (!SANDMINE.open) {
    if (!qActive('key') || countOf('sand_key') < 1) { toast('Вход заперт. Нужен ключ от шахты.'); return true; }
    SANDMINE.open = true;
    quest.act.key.progress = 1;
    completeQuest('key');    // ключ расходуется, квест выполнен
    toast('Замок открыт. Вход свободен.');
    saveGame();
    return true;
  }
  enterSandMine();
  return true;
}
function drawSandMineGate() {
  const mx = ABANDONED_MINE.mouthX, my = ABANDONED_MINE.mouthY;
  ctx.save();
  // тень под баррикадой
  ctx.beginPath(); ctx.ellipse(mx, my + 18, 38, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40, 25, 10, 0.3)'; ctx.fill();
  // вертикальные доски поперёк проёма
  ctx.fillStyle = '#7a5530'; ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1;
  for (let x = mx - 30; x < mx + 30; x += 9) {
    ctx.fillRect(x, my - 14, 8, 30);
    ctx.strokeRect(x, my - 14, 8, 30);
  }
  // столбы по краям, выходят ниже основания
  ctx.fillStyle = '#5a3a1f'; ctx.strokeStyle = '#24140a'; ctx.lineWidth = 1.5;
  ctx.fillRect(mx - 34, my - 16, 6, 38); ctx.strokeRect(mx - 34, my - 16, 6, 38);
  ctx.fillRect(mx + 28, my - 16, 6, 38); ctx.strokeRect(mx + 28, my - 16, 6, 38);
  // поперечный брус
  ctx.fillStyle = '#4a2c16';
  ctx.fillRect(mx - 32, my - 3, 64, 5); ctx.strokeRect(mx - 32, my - 3, 64, 5);
  // ржавый висячий замок: тёмное тело и толстая дужка
  ctx.fillStyle = '#9a4e22'; ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1.2;
  ctx.fillRect(mx - 7, my + 1, 14, 12); ctx.strokeRect(mx - 7, my + 1, 14, 12);
  ctx.strokeStyle = '#4a2a12'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(mx, my + 1, 4.5, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#2a1608'; ctx.beginPath(); ctx.arc(mx, my + 6, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawAbandonedMine(cx, cy) {
  const c = tctx;
  c.save();
  const mx = cx, my = cy + 58;               // проём на переднем краю холма: низ входа на линии основания
  // контактная тень холма и общая мягкая тень
  c.beginPath(); c.ellipse(cx + 16, cy + 36, 96, 42, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(70, 55, 30, 0.22)'; c.fill();
  c.beginPath(); c.ellipse(cx, cy + 40, 74, 26, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(50, 35, 15, 0.32)'; c.fill();
  // рельсы: от проёма к вагонетке
  const rx1 = cx + 150, ry1 = cy + 226;
  const ang = Math.atan2(ry1 - (my + 26), rx1 - mx), len = Math.hypot(rx1 - mx, ry1 - (my + 26));
  c.save(); c.translate(mx, my + 26); c.rotate(ang);
  c.fillStyle = '#4e3018';
  for (let d = 10; d < len - 10; d += 16) c.fillRect(d, -10, 6, 20);   // шпалы
  c.strokeStyle = '#6e6a63'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, -5); c.lineTo(len, -5); c.moveTo(0, 5); c.lineTo(len, 5); c.stroke();
  c.restore();
  // разбитая вагонетка в конце путей, ориентирована по рельсам
  // вагонетка сверху: короб вдоль путей, видна внутренность и колёса по бокам
  c.save(); c.translate(rx1, ry1); c.rotate(ang);
  c.fillStyle = 'rgba(50, 35, 15, 0.28)';
  c.fillRect(-20, -6, 42, 20);                                  // тень на земле
  c.fillStyle = '#2a2622';                                      // колёса торчат по бокам
  c.fillRect(-16, -13, 8, 5); c.fillRect(-16, 8, 8, 5);
  c.fillRect(8, -13, 8, 5); c.fillRect(8, 8, 8, 5);
  c.fillStyle = '#6b4424'; c.strokeStyle = '#2a190b'; c.lineWidth = 1.5;
  c.fillRect(-21, -10, 42, 20); c.strokeRect(-21, -10, 42, 20); // борта
  c.fillStyle = '#3a2412';
  c.fillRect(-16, -5, 32, 10);                                  // тёмное нутро
  c.fillStyle = '#5a3a1f';
  c.fillRect(-4, -5, 8, 10);                                    // остаток доски
  c.fillStyle = '#6b4424';
  c.fillRect(-21, -10, 42, 2); c.fillRect(-21, 8, 42, 2);       // доски бортов
  c.restore();
  // холм: несколько слоёв с тенью на южном краю и светом сверху-слева
  const layers = [
    { rx: 94, ry: 68, dy: 6, col: '#8a5f36' },
    { rx: 86, ry: 60, dy: 2, col: '#a57a4c' },
    { rx: 72, ry: 50, dy: -4, col: '#b8895a' },
    { rx: 56, ry: 38, dy: -9, col: '#c99c68' },
  ];
  for (const L of layers) {
    c.beginPath(); c.ellipse(cx, cy + L.dy, L.rx, L.ry, 0, 0, Math.PI * 2);
    c.fillStyle = L.col; c.fill();
    if (L === layers[0]) { c.strokeStyle = 'rgba(70, 45, 20, 0.4)'; c.lineWidth = 1.5; c.stroke(); }
  }
  const hl = c.createRadialGradient(cx - 30, cy - 30, 4, cx, cy, 80);
  hl.addColorStop(0, 'rgba(255, 236, 190, 0.22)');
  hl.addColorStop(1, 'rgba(255, 236, 190, 0)');
  c.beginPath(); c.ellipse(cx, cy - 4, 72, 50, 0, 0, Math.PI * 2);
  c.fillStyle = hl; c.fill();
  // утоптанная площадка перед входом: земля касается проёма
  c.beginPath(); c.ellipse(mx, my + 26, 34, 10, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(120, 88, 50, 0.45)'; c.fill();
  // трещины и камни на склоне
  c.strokeStyle = 'rgba(60, 40, 20, 0.5)'; c.lineWidth = 1.3;
  c.beginPath(); c.moveTo(cx - 60, cy - 22); c.lineTo(cx - 44, cy - 6); c.lineTo(cx - 52, cy + 6); c.stroke();
  c.beginPath(); c.moveTo(cx + 40, cy - 30); c.lineTo(cx + 58, cy - 14); c.stroke();
  for (const [x, y, r] of [[cx - 48, cy - 36, 7], [cx + 52, cy - 38, 5], [cx + 66, cy + 6, 5]]) {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#8a6a45'; c.fill(); c.strokeStyle = '#4a3320'; c.lineWidth = 1; c.stroke();
  }
  // вход: тёмный проём с деревянной рамой, обрезан по склону
  c.save();
  c.beginPath(); c.moveTo(mx - 28, my + 16); c.lineTo(mx - 28, my - 6);
  c.quadraticCurveTo(mx, my - 26, mx + 28, my - 6); c.lineTo(mx + 28, my + 16); c.closePath();
  c.fillStyle = '#1a120c'; c.fill();
  c.beginPath(); c.moveTo(mx - 22, my + 14); c.lineTo(mx - 22, my - 4);
  c.quadraticCurveTo(mx, my - 18, mx + 22, my - 4); c.lineTo(mx + 22, my + 14); c.closePath();
  c.fillStyle = 'rgba(40, 28, 18, 0.9)'; c.fill();
  c.restore();
  // деревянные стойки и перекладина
  c.fillStyle = '#4e3018'; c.strokeStyle = '#2a190b'; c.lineWidth = 2;
  c.fillRect(mx - 34, my - 4, 8, 26); c.strokeRect(mx - 34, my - 4, 8, 26);
  c.fillRect(mx + 26, my - 4, 8, 26); c.strokeRect(mx + 26, my - 4, 8, 26);
  c.fillRect(mx - 36, my - 14, 72, 9); c.strokeRect(mx - 36, my - 14, 72, 9);
  c.strokeStyle = 'rgba(30, 18, 8, 0.7)'; c.lineWidth = 1;
  for (let i = -30; i <= 30; i += 10) { c.beginPath(); c.moveTo(mx + i, my - 14); c.lineTo(mx + i, my - 5); c.stroke(); }
  // обвал: два крупных камня у входа, в стороне от путей
  for (const [x, y, r] of [[mx - 30, my + 28, 6], [mx + 32, my + 30, 7]]) {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#7a5a38'; c.fill(); c.strokeStyle = '#3a2716'; c.lineWidth = 1; c.stroke();
  }
  // перекати-поле: несколько штрихов
  c.strokeStyle = '#9a7a48'; c.lineWidth = 1.2;
  const tx = cx - 84, ty = cy + 70;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    c.beginPath(); c.moveTo(tx + Math.cos(a) * 1, ty + Math.sin(a) * 1);
    c.lineTo(tx + Math.cos(a + 1.9) * 8, ty + Math.sin(a + 1.9) * 8); c.stroke();
  }
  c.restore();
}
// ---------- Шахта в пустыне: интерьер ----------
const SANDMINE = { W: 1800, H: 1200, wall: 60, spawn: null, exit: null, obs: null, canvas: null, built: false, open: false, surf: null };
function buildSandMine() {
  const { W, H, wall } = SANDMINE;
  SANDMINE.spawn = { x: 170, y: H / 2 };
  SANDMINE.exit = { x: 120, y: H / 2 };
  SANDMINE.obs = [
    { t: 'r', x: 0, y: 0, w: W, h: wall },
    { t: 'r', x: 0, y: H - wall, w: W, h: wall },
    { t: 'r', x: 0, y: 0, w: wall, h: H },
    { t: 'r', x: W - wall, y: 0, w: wall, h: H },
  ];
  for (const [x, y, r] of [[420, 330, 26], [760, 880, 30], [1100, 360, 24], [1380, 820, 28]]) SANDMINE.obs.push({ t: 'c', x, y, r });
  for (const [x, y] of [[300, 170], [640, 1040], [1240, 170], [1560, 1000]]) SANDMINE.obs.push({ t: 'r', x: x - 22, y: y - 18, w: 44, h: 36 });
  SANDMINE.canvas = document.createElement('canvas');
  SANDMINE.canvas.width = W; SANDMINE.canvas.height = H;
  const prevT = tctx;
  tctx = SANDMINE.canvas.getContext('2d');
  drawSandMineRoom(mulberry32(5151));
  tctx = prevT;
  SANDMINE.built = true;
}
function drawSandMineRoom(rng) {
  const { W, H, wall } = SANDMINE;
  const c = tctx;
  c.fillStyle = '#16120f';
  c.fillRect(0, 0, W, H);
  // пол из каменных плит
  c.fillStyle = '#2d2722';
  c.fillRect(wall, wall, W - wall * 2, H - wall * 2);
  for (let y = wall, row = 0; y < H - wall; y += 40, row++) {
    for (let x = wall + (row % 2 ? -20 : 0); x < W - wall; x += 60) {
      c.fillStyle = rng() < 0.5 ? '#332b25' : '#28221d';
      const x0 = Math.max(wall, x), x1 = Math.min(x + 56, W - wall);
      if (x1 > x0 + 1) c.fillRect(x0 + 1, y + 1, x1 - x0 - 1, 36);
    }
  }
  // порода у стен
  for (let i = 0; i < 220; i++) {
    const px = rng() * W, py = rng() * H;
    if (px > wall + 6 && px < W - wall - 6 && py > wall + 6 && py < H - wall - 6) continue;
    c.fillStyle = rng() < 0.5 ? '#2a241f' : '#0c0a08';
    c.beginPath(); c.arc(px, py, 6 + rng() * 12, 0, Math.PI * 2); c.fill();
  }
  // подпорки вдоль стен
  for (let x = wall + 90; x < W - wall; x += 150) {
    c.fillStyle = '#4a2e18';
    c.fillRect(x, wall + 4, 10, 20); c.fillRect(x - 6, wall + 4, 22, 5);
    c.fillRect(x, H - wall - 24, 10, 20); c.fillRect(x - 6, H - wall - 9, 22, 5);
  }
  // рельсы вдоль центра
  c.fillStyle = '#5a5f66';
  c.fillRect(wall + 150, H / 2 - 3, W - wall * 2 - 200, 2);
  c.fillRect(wall + 150, H / 2 + 3, W - wall * 2 - 200, 2);
  // ящики и завалы из обзора
  for (const [x, y] of [[300, 170], [640, 1040], [1240, 170], [1560, 1000]]) {
    c.fillStyle = '#6b4424'; c.strokeStyle = '#2a190b'; c.lineWidth = 2;
    c.fillRect(x - 22, y - 18, 44, 36); c.strokeRect(x - 22, y - 18, 44, 36);
    c.beginPath(); c.moveTo(x - 22, y); c.lineTo(x + 22, y); c.stroke();
  }
  for (const [x, y, r] of [[420, 330, 26], [760, 880, 30], [1100, 360, 24], [1380, 820, 28]]) {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#5a4a3a'; c.fill(); c.strokeStyle = '#2a2018'; c.lineWidth = 2; c.stroke();
  }
  // тёплый свет от фонарей
  for (const [x, y] of [[600, 200], [1200, 1000]]) {
    const g = c.createRadialGradient(x, y, 4, x, y, 90);
    g.addColorStop(0, 'rgba(255, 200, 110, 0.35)'); g.addColorStop(1, 'rgba(255, 200, 110, 0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 90, 0, Math.PI * 2); c.fill();
  }
  // лестница наверх у левой стены
  const ly0 = H / 2 - 60, ly1 = H / 2 + 60, lx0 = 96, lx1 = 128;
  c.fillStyle = '#7a4e26';
  c.fillRect(lx0, ly0, 4, ly1 - ly0);
  c.fillRect(lx1 - 4, ly0, 4, ly1 - ly0);
  for (let y = ly0 + 8; y < ly1; y += 14) c.fillRect(lx0, y, lx1 - lx0, 3);
}
function enterSandMine() {
  if (!SANDMINE.built) buildSandMine();
  const lists = surfLists();
  const stash = {};
  for (const k in lists) stash[k] = lists[k].splice(0, lists[k].length);
  if (SANDMINE.inside) for (const k in lists) lists[k].push(...(SANDMINE.inside[k] || []));
  SANDMINE.surf = { W: WORLD_W, H: WORLD_H, obs: obstacles.splice(0, obstacles.length), stash, from: loc };
  WORLD_W = SANDMINE.W; WORLD_H = SANDMINE.H;
  obstacles.push(...SANDMINE.obs);
  loc = 'sandmine';
  enterLocation(SANDMINE.spawn.x, SANDMINE.spawn.y, 'Вы вошли в шахту.');
}
function leaveSandMine() {
  SANDMINE.obs = obstacles.splice(0, obstacles.length);
  const lists = surfLists();
  SANDMINE.inside = {};
  for (const k in lists) SANDMINE.inside[k] = lists[k].splice(0, lists[k].length);
  for (const k in lists) { lists[k].length = 0; lists[k].push(...SANDMINE.surf.stash[k]); }
  obstacles.push(...SANDMINE.surf.obs);
  WORLD_W = SANDMINE.surf.W; WORLD_H = SANDMINE.surf.H;
  loc = SANDMINE.surf.from;
  SANDMINE.surf = null;
  resetScorp();
  enterLocation(ABANDONED_MINE.mouthX, ABANDONED_MINE.mouthY + 96, 'Вы вышли из шахты.');
}
function trySandMineExit() {
  if (loc !== 'sandmine' || Math.hypot(player.x - SANDMINE.exit.x, player.y - SANDMINE.exit.y) > 70) return false;
  leaveSandMine();
  return true;
}
function tryCampfire() {
  if (loc !== 'surface' || !CAMPFIRE || dst(player.x, player.y, CAMPFIRE.x, CAMPFIRE.y) > 70) return false;
  openCook();
  return true;
}
function openCook() {
  if (dialogOpen || inventoryOpen || settingsOpen || profOpen || furnaceOpen) return;
  cookOpen = true;
  keys.clear();
  renderCookBag();
  updateCookUI();
  document.getElementById('cook').classList.remove('hidden');
}
function closeCook() {
  cookOpen = false;
  document.getElementById('cook').classList.add('hidden');
}
// рыба из рюкзака в огонь (можно перетащить или нажать на неё)
function cookFromBag(i, arr = backpack) {
  const st = arr[i];
  if (!st) return;
  if (!FISH_IDS.has(st.id) || st.id === 'iron_ingot' || st.id === 'gold_ingot') { toast('На огонь кладут только сырую рыбу'); return; }
  if (CAMPFIRE.raw > 0 && CAMPFIRE.rawId !== st.id) { toast('В огне уже другая рыба'); return; }
  CAMPFIRE.rawId = st.id;
  const n = st.count;
  st.count -= n;
  if (st.count <= 0) arr[i] = null;
  CAMPFIRE.raw += n;
  renderCookBag();
  renderHotbar();
  updateCookUI();
  saveGame();
}
// сырая рыба из огня обратно в рюкзак
function cookReturn() {
  let n = 0;
  while (CAMPFIRE.raw > 0 && addItem(CAMPFIRE.rawId || 'fish_perch')) { CAMPFIRE.raw--; n++; }
  if (!n && CAMPFIRE.raw > 0) toast('Нет места в рюкзаке');
  if (CAMPFIRE.raw <= 0) CAMPFIRE.prog = 0;
  renderCookBag();
  renderHotbar();
  updateCookUI();
  saveGame();
}
function takeCooked() {
  let got = 0;
  while (CAMPFIRE.cooked > 0 && addItem('cooked_fish')) { CAMPFIRE.cooked--; got++; }
  if (got) toast(`Получено жареной рыбы: ${got}`);
  else if (CAMPFIRE.cooked > 0) toast('Нет места в инвентаре');
  renderCookBag();
  renderHotbar();
  updateCookUI();
  saveGame();
}
let cookDrag = null;
function renderCookBag() {
  document.getElementById('cookBag').innerHTML = backpack.map((st, i) => {
    const ok = st && FISH_IDS.has(st.id) && st.id !== 'iron_ingot';
    return `<div class="slot fbag ${ok ? 'ok' : ''}" data-cbp="${i}">${slotHTML(st, false)}</div>`;
  }).join('');
}
function buildCookUI() {
  document.getElementById('cook').innerHTML = `
    <div class="set-head"><div class="set-title">Костёр</div><button class="inv-close" id="cookClose">✕</button></div>
    <div class="fur-main">
      <div class="fur-col">
        <div class="fur-lbl">Сырая рыба</div>
        <div class="fslot" data-cslot="raw" title="Нажми, чтобы вернуть рыбу в рюкзак">${ICON[CAMPFIRE.rawId] || ICON.fish_perch}<span class="cnt" id="cookRaw"></span></div>
      </div>
      <div class="fur-mid">
        <div class="fur-arrow">→</div>
        <div class="fur-bar"><div class="fur-fill" id="cookFill"></div></div>
        <div class="fur-status" id="cookStatus"></div>
      </div>
      <div class="fur-col">
        <div class="fur-lbl">Готово</div>
        <div class="fslot out" data-cslot="out" title="Нажми, чтобы забрать жареную рыбу">${ICON.cooked_fish}<span class="cnt" id="cookCooked"></span></div>
      </div>
    </div>
    <div class="fur-hint">Одна рыба жарится 3 секунды. Огонь работает и при закрытом окне. Перетащи рыбу из рюкзака в левый слот или просто нажми на неё.</div>
    <div class="sec-title">Рюкзак</div>
    <div class="fur-bag" id="cookBag"></div>`;
  document.getElementById('cookClose').onclick = closeCook;
  const panel = document.getElementById('cook');
  panel.addEventListener('click', e => {
    const cs = e.target.closest ? e.target.closest('[data-cslot]') : null;
    if (cs) { if (cs.dataset.cslot === 'out') takeCooked(); else cookReturn(); }
  });
  panel.addEventListener('pointerdown', e => {
    const el = e.target.closest ? e.target.closest('[data-cbp]') : null;
    if (!el || !backpack[+el.dataset.cbp]) return;
    cookDrag = { i: +el.dataset.cbp, sx: e.clientX, sy: e.clientY, moved: false, ghost: null };
  });
  window.addEventListener('pointermove', e => {
    if (!cookDrag) return;
    if (!cookDrag.moved && Math.hypot(e.clientX - cookDrag.sx, e.clientY - cookDrag.sy) > 6) {
      cookDrag.moved = true;
      const g = document.createElement('div');
      g.className = 'slot fur-ghost';
      g.innerHTML = slotHTML(backpack[cookDrag.i], false);
      document.body.appendChild(g);
      cookDrag.ghost = g;
    }
    if (cookDrag.ghost) { cookDrag.ghost.style.left = e.clientX + 'px'; cookDrag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!cookDrag) return;
    const d = cookDrag;
    cookDrag = null;
    if (d.ghost) d.ghost.remove();
    if (!cookOpen) return;
    if (!d.moved) { cookFromBag(d.i); return; }   // обычный клик по рыбе — в огонь
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const slot = target && target.closest ? target.closest('[data-cslot]') : null;
    if (slot && slot.dataset.cslot === 'raw') cookFromBag(d.i);
    else if (slot && slot.dataset.cslot === 'out') toast('Готовая рыба появляется сама. Забрать можно нажатием на результат.');
  });
}
function updateCookUI() {
  if (!cookOpen || !CAMPFIRE) return;
  const c = CAMPFIRE;
  document.getElementById('cookRaw').textContent = `${c.raw}`;
  document.getElementById('cookCooked').textContent = c.cooked;
  document.querySelector('[data-cslot="raw"]').classList.toggle('empty', c.raw === 0);
  document.querySelector('[data-cslot="out"]').classList.toggle('empty', c.cooked === 0);
  document.getElementById('cookFill').style.width = (c.raw > 0 ? c.prog / COOK_TIME * 100 : 0) + '%';
  document.getElementById('cookStatus').textContent = c.raw > 0 ? 'Жарится…' : 'Положи рыбу в огонь';
}
function drawBlacksmith() {
  const { x, y, r } = blacksmith;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 6, r * 1.1, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(45, 55, 30, 0.4)';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#5a5e66';                        // серая одежда
  ctx.fill();
  ctx.strokeStyle = '#2a2d33';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();                                   // кожаный фартук
  ctx.moveTo(x - 9, y - 2);
  ctx.lineTo(x + 9, y - 2);
  ctx.lineTo(x + 10, y + 13);
  ctx.lineTo(x - 10, y + 13);
  ctx.closePath();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#6b4424';
  ctx.fillRect(x - 12, y - 2, 24, 16);
  ctx.restore();
  ctx.beginPath();                                   // голова
  ctx.arc(x, y - 3, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#d9b48f';
  ctx.fill();
  ctx.strokeStyle = '#2a1a10';
  ctx.stroke();
  ctx.beginPath();                                   // борода
  ctx.arc(x, y + 1, 5, 0, Math.PI);
  ctx.fillStyle = '#8c9096';
  ctx.fill();
  ctx.fillStyle = '#1a0e08';
  ctx.beginPath(); ctx.arc(x - 3, y - 4, 1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 3, y - 4, 1, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
  ctx.fillText('Годфрид', x, y - r - 12);
  const qm = qReady('smith') || qReady('forge') ? '?'
    : ((!qActive('smith') && !quest.done.smith) || (quest.done.smith && !quest.done.forge && !qActive('forge')) ? '!' : null);
  if (qm) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText(qm, x, y - r - 28);
  }

  if (nearBlacksmith() && !dialogOpen) {
    const label = `${keyName(binds.interact)} — поговорить`;
    ctx.font = '12px ui-monospace, monospace';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.strokeStyle = '#4a4a50';
    ctx.lineWidth = 1;
    ctx.fillRect(x - tw / 2 - 8, y + r + 8, tw + 16, 20);
    ctx.strokeRect(x - tw / 2 - 8, y + r + 8, tw + 16, 20);
    ctx.fillStyle = '#e6e6ea';
    ctx.fillText(label, x, y + r + 22);
  }
}

function drawLumberjack() {
  const { x, y, r } = lumberjack;

  ctx.save();
  ctx.translate(x + 4, y + 5);
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
  sh.addColorStop(0, 'rgba(45, 55, 30, 0.4)');
  sh.addColorStop(1, 'rgba(45, 55, 30, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#b5523b';
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(40, 20, 10, 0.45)';
  ctx.lineWidth = 2;
  for (let k = -r; k <= r; k += 7) {
    ctx.beginPath(); ctx.moveTo(x + k, y - r); ctx.lineTo(x + k, y + r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - r, y + k); ctx.lineTo(x + r, y + k); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#2a1a10';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = '#7a4d26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.4, y - r * 0.2);
  ctx.lineTo(x + r + 10, y - r * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r + 10, y - r * 0.6, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#a9b2bb';
  ctx.fill();
  ctx.strokeStyle = '#4a5058';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#5a3a1e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 3, y - 3, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#7a5230';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230, 230, 234, 0.9)';
  ctx.fillText(lumberjack.name, x, y - r - 24);
  const marker = qReady('chop') || qReady('wolf') ? '?'
               : (!qActive('chop') && !qActive('wolf') && !quest.done.wolf ? '!' : null);
  if (marker) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText(marker, x, y - r - 6);
  }

  if (nearLumberjack() && !dialogOpen) {
    const label = `${keyName(binds.interact)} — поговорить`;
    ctx.font = '12px ui-monospace, monospace';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.strokeStyle = '#4a4a50';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(x - tw / 2 - 8, y + r + 10, tw + 16, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9fd0ff';
    ctx.fillText(label, x, y + r + 24);
  }
  ctx.textAlign = 'start';
}



// ---------- Инвентарь и быстрый доступ ----------
// ---------- Предметы ----------
const ICON = {
  chest: '<svg viewBox="0 0 48 48"><path d="M6 24 Q6 12 24 12 Q42 12 42 24 Z" fill="#a0703f" stroke="#4a2c14" stroke-width="1.5"/><rect x="6" y="24" width="36" height="16" rx="2" fill="#8a5d33" stroke="#4a2c14" stroke-width="1.5"/><path d="M6 24 H42" stroke="#4a2c14" stroke-width="1.5"/><rect x="21" y="23" width="6" height="8" rx="1" fill="#c9a34a" stroke="#6b4424"/></svg>',
  lost_scarf: '<svg viewBox="0 0 48 48"><path d="M8 14 L40 14 L24 42 Z" fill="#c2567a" stroke="#6a2a3e" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 19 L34 19" stroke="#f2c14e" stroke-width="1.5" stroke-dasharray="2 2"/></svg>',
  log: '<svg viewBox="0 0 48 48"><rect x="6" y="14" width="36" height="18" rx="8" fill="#8a5a2b"/><circle cx="12" cy="23" r="7" fill="#c89a5c"/><circle cx="12" cy="23" r="3" fill="#8a5a2b"/></svg>',
  axe_worn: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#6e4424" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L33 8 Q44 9 43 20 Q42 30 32 28 L26 25 L21 22 Z" fill="#a4603a" stroke="#4a2a16" stroke-width="1.6" stroke-linejoin="round"/><circle cx="34" cy="16" r="2" fill="#7a3c1c"/><circle cx="38" cy="22" r="1.6" fill="#7a3c1c"/><circle cx="29" cy="22" r="1.4" fill="#8e4e26"/><path d="M36 10 Q42 12 41 20" fill="none" stroke="#d08a58" stroke-width="1.4" stroke-linecap="round"/></svg>',
  wolf_coat: '<svg viewBox="0 0 48 48"><path d="M16 6 L22 12 L26 12 L32 6 L40 12 L42 40 L32 42 L30 20 L30 44 L18 44 L18 20 L16 42 L6 40 L8 12 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 16 L16 24 M34 16 L32 24 M20 30 L22 36 M28 30 L26 36" stroke="#b9ab9b" stroke-width="2" stroke-linecap="round"/></svg>',
  iron_pick: '<svg viewBox="0 0 48 48"><path d="M6 18 Q24 2 42 18 L38 22 Q24 12 10 22 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 18 L27 42" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></svg>',
  iron_axe: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L36 10 Q44 14 42 22 Q40 30 30 28 L22 24 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  iron_sword: '<svg viewBox="0 0 48 48"><path d="M34 6 L40 6 L40 12 L20 32 L14 32 L14 26 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 25 L20 34" stroke="#3d444c" stroke-width="3.5" stroke-linecap="round"/><path d="M16 30 L8 38" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
  coal: '<svg viewBox="0 0 48 48"><path d="M10 30 Q8 20 16 18 Q22 12 30 16 Q40 18 38 30 Q36 40 24 40 Q12 40 10 30 Z" fill="#2b2b30" stroke="#101013" stroke-width="1.5" stroke-linejoin="round"/><path d="M18 24 L22 28 M30 22 L26 30" stroke="#55555e" stroke-width="2" stroke-linecap="round"/></svg>',
  diamond_chest: '<svg viewBox="0 0 48 48"><path d="M17 5 Q20 8 24 8 Q28 8 31 5 L38 7 L44 36 L38 38 L36 22 L35 43 Q35 45 33 45 L15 45 Q13 45 13 43 L12 22 L10 38 L4 36 L10 7 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 9 L12 12 L14 9 L16 13 L18 9 M30 9 L32 13 L34 9 L36 12 L38 9" stroke="#eef5fb" stroke-width="1.3" fill="none"/><path d="M14 42 L16 39 L18 42 L20 39 L22 42 L24 39 L26 42 L28 39 L30 42 L32 39 L34 42" stroke="#eef5fb" stroke-width="1.3" fill="none"/><path d="M10 28 L12 31 M37 28 L38 31 M16 22 L15 28 M32 22 L33 28" stroke="#9fb3c6" stroke-width="1.5" stroke-linecap="round"/><path d="M24 16 L29 23 L24 31 L19 23 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.3" stroke-linejoin="round"/><path d="M24 16 L24 31 M19 23 L29 23" stroke="#e6fbff" stroke-width="0.9" opacity="0.85"/><circle cx="16" cy="34" r="1.1" fill="#8fe3ff"/><circle cx="32" cy="34" r="1.1" fill="#8fe3ff"/><circle cx="40" cy="20" r="1" fill="#8fe3ff"/></svg>',
  diamond_helmet: '<svg viewBox="0 0 48 48"><path d="M8 34 Q8 8 24 8 Q40 8 40 34 L40 40 L8 40 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L34 30 L34 36 L14 36 Z" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1"/><path d="M18 30 L18 36 M22 30 L22 36 M26 30 L26 36 M30 30 L30 36" stroke="#4a5a68" stroke-width="0.8"/><path d="M24 8 L24 22" stroke="#8fe3ff" stroke-width="2.5" stroke-linecap="round"/><path d="M21 22 L24 26 L27 22 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1"/></svg>',
  diamond_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="5" width="32" height="9" rx="2" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1.5"/><path d="M9 14 H22 L21 44 H13 Q9 44 9 38 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M26 14 H39 V38 Q39 44 35 44 H27 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H22 M26 24 H39" stroke="#9fb3c6" stroke-width="1.4"/><path d="M15.5 15 L17 19 L15.5 23 L14 19 Z M32.5 15 L34 19 L32.5 23 L31 19 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="0.9"/><path d="M14 30 L18 30 M30 30 L34 30" stroke="#4a5a68" stroke-width="1.2" stroke-linecap="round"/></svg>',
  diamond_boots: '<svg viewBox="0 0 48 48"><path d="M13 5 L24 5 L24 27 L40 31 Q43 39 37 42 L11 42 Q9 33 13 27 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M13 5 L24 5 L24 9 L13 9 Z" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1"/><path d="M11 36 L38 36" stroke="#4a5a68" stroke-width="2"/><path d="M18 18 L21 21 L18 24 L15 21 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="0.9"/><path d="M16 30 L20 32 M30 35 L34 35" stroke="#9fb3c6" stroke-width="1.3" stroke-linecap="round"/></svg>',
  gold_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#d9a93e" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#d9a93e" stroke-width="1.5"/></svg>',
  gold_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#c9962e"/><path d="M24 10 L24 28" stroke="#d9a93e" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#6b4e14"/></svg>',
  gold_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#d9a93e" stroke="#6b4e14" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#d9a93e" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#a57620"/><circle cx="34" cy="19" r="1.6" fill="#a57620"/><circle cx="14" cy="29" r="1.6" fill="#a57620"/><circle cx="34" cy="29" r="1.6" fill="#a57620"/></svg>',
  gold_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#d9a93e" stroke-width="2"/><path d="M12 40 L38 40" stroke="#6b4e14" stroke-width="2"/></svg>',
  gold_pick: '<svg viewBox="0 0 48 48"><path d="M6 18 Q24 2 42 18 L38 22 Q24 12 10 22 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 18 L27 42" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></svg>',
  gold_axe: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L36 10 Q44 14 42 22 Q40 30 30 28 L22 24 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  war_blade: '<svg viewBox="0 0 48 48"><path d="M34 5 L41 5 L41 11 L20 33 L14 33 L14 27 Z" fill="#c9d4e3" stroke="#27303d" stroke-width="1.4" stroke-linejoin="round"/><path d="M36 8 L38 8 L38 12" stroke="#ffffff" stroke-width="1" fill="none" opacity="0.7"/><path d="M11 26 L20 35" stroke="#a3262f" stroke-width="3.8" stroke-linecap="round"/><path d="M16 31 L8 39" stroke="#3a2418" stroke-width="4" stroke-linecap="round"/></svg>',
  gold_sword: '<svg viewBox="0 0 48 48"><path d="M34 6 L40 6 L40 12 L20 32 L14 32 L14 26 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 25 L20 34" stroke="#6b4e14" stroke-width="3.5" stroke-linecap="round"/><path d="M16 30 L8 38" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
  iron_ingot: '<svg viewBox="0 0 48 48"><path d="M10 20 L36 20 L40 34 L6 34 Z" fill="#8e98a3" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 20 L16 12 L42 12 L36 20 Z" fill="#e2e8ee" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M36 20 L42 12 L40 34 L36 34 Z" fill="#6a737e"/><path d="M14 27 L30 27" stroke="#c4ccd4" stroke-width="1.4" stroke-linecap="round"/></svg>',
  rusty_pick: '<svg viewBox="0 0 48 48"><path d="M6 16 Q22 4 42 16 L38 20 Q24 12 10 20 Z" fill="#8a4b2a" stroke="#4a2a18" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 17 L27 42" stroke="#7a5230" stroke-width="4" stroke-linecap="round"/><path d="M18 22 L26 19 L28 24 L19 27 Z" fill="#9a5a34"/><circle cx="32" cy="30" r="2" fill="#b5563a"/><circle cx="15" cy="32" r="1.6" fill="#b5563a"/></svg>',
  gold_ore: '<svg viewBox="0 0 48 48"><path d="M8 34 L12 18 L22 10 L34 12 L41 22 L40 34 Z" fill="#5f646b" stroke="#2a2d33" stroke-width="1.5" stroke-linejoin="round"/><circle cx="18" cy="24" r="3" fill="#f2c14e"/><circle cx="30" cy="20" r="3" fill="#f2c14e"/><circle cx="27" cy="30" r="2.5" fill="#f2c14e"/></svg>',
  gold_ring: '<svg viewBox="0 0 48 48"><circle cx="24" cy="28" r="13" fill="none" stroke="#c9962e" stroke-width="5"/><circle cx="24" cy="28" r="13" fill="none" stroke="#f7d774" stroke-width="1.5"/><path d="M18 13 L24 6 L30 13 L24 18 Z" fill="#5fd4f0" stroke="#2a6e80" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  gold_ingot: '<svg viewBox="0 0 48 48"><path d="M10 20 L36 20 L40 34 L6 34 Z" fill="#c9962e" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 20 L16 12 L42 12 L36 20 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M36 20 L42 12 L40 34 L36 34 Z" fill="#a57620"/><path d="M14 27 L30 27" stroke="#ffe9a8" stroke-width="1.4" stroke-linecap="round"/></svg>',
  diamond_hide: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 6 38 14 Q44 24 40 36 Q24 44 8 36 Q4 24 10 14 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5"/><path d="M16 20 L22 28 M28 18 L26 30 M34 24 L30 34" stroke="#5b4f46" stroke-width="2" stroke-linecap="round"/><path d="M24 16 L29 23 L24 31 L19 23 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.3" stroke-linejoin="round"/><path d="M24 16 L24 31 M19 23 L29 23" stroke="#e6fbff" stroke-width="0.9" opacity="0.85"/></svg>',
  diamond: '<svg viewBox="0 0 48 48"><path d="M14 14 L34 14 L42 22 L24 42 L6 22 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 22 L42 22 M14 14 L24 22 L34 14 M24 22 L24 42" stroke="#2a6f8a" stroke-width="1" fill="none"/><path d="M14 14 L24 22 L6 22 Z" fill="#d6f5ff"/></svg>',
  ore: '<svg viewBox="0 0 48 48"><path d="M8 34 L12 18 L22 10 L34 12 L41 22 L38 36 L24 41 Z" fill="#6b6f76" stroke="#2c2f35" stroke-width="1.6" stroke-linejoin="round"/><circle cx="20" cy="24" r="3" fill="#d9783a"/><circle cx="31" cy="28" r="2.6" fill="#e8955a"/><circle cx="26" cy="18" r="2" fill="#d9783a"/></svg>',
  cotton: '<svg viewBox="0 0 48 48"><path d="M24 44 L24 22" stroke="#4e7d3a" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="18" r="8" fill="#e9e6dc" stroke="#b9b4a4" stroke-width="1.2"/><circle cx="31" cy="16" r="8" fill="#f4f2ea" stroke="#b9b4a4" stroke-width="1.2"/><circle cx="24" cy="10" r="7" fill="#ffffff" stroke="#b9b4a4" stroke-width="1.2"/></svg>',
  thread: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 2 36 14 Q44 26 30 34 Q16 42 12 30 Q8 20 22 20 Q34 22 36 36" stroke="#d9d4c4" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 14 Q24 2 36 14 Q44 26 30 34 Q16 42 12 30 Q8 20 22 20 Q34 22 36 36" stroke="#9c9685" stroke-width="0.8" fill="none" stroke-dasharray="2 2"/></svg>',
  fishing_rod: '<svg viewBox="0 0 48 48"><path d="M10 40 L40 8" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/><path d="M40 8 Q42 20 38 34" stroke="#d9d4c4" stroke-width="1" fill="none"/><path d="M38 34 L34 40" stroke="#9c9685" stroke-width="1"/><circle cx="38" cy="36" r="2" fill="#d9783a"/><circle cx="10" cy="40" r="3" fill="#6b6f76"/></svg>',
  cooked_fish: '<svg viewBox="0 0 48 48"><path d="M7 24 Q17 11 30 24 Q17 37 7 24 Z" fill="#c9793a" stroke="#6b3a14" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 L42 14 L40 24 L42 34 Z" fill="#b5692f" stroke="#6b3a14" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 24 Q18 19 24 22" stroke="#f0b26a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="13" cy="22" r="1.6" fill="#3a1d08"/></svg>',
  iron_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#8d96a0" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#8d96a0" stroke-width="1.5"/></svg>',
  iron_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#7a838d"/><path d="M24 10 L24 28" stroke="#8d96a0" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#3d444c"/></svg>',
  iron_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#8d96a0" stroke="#3d444c" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#8d96a0" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#5a616b"/><circle cx="34" cy="19" r="1.6" fill="#5a616b"/><circle cx="14" cy="29" r="1.6" fill="#5a616b"/><circle cx="34" cy="29" r="1.6" fill="#5a616b"/></svg>',
  iron_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#8d96a0" stroke-width="2"/><path d="M12 40 L38 40" stroke="#3d444c" stroke-width="2"/></svg>',
  berry: '<svg viewBox="0 0 48 48"><path d="M22 14 Q26 8 32 10" stroke="#3f6b2f" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="18" cy="27" r="8" fill="#c8203a"/><circle cx="31" cy="25" r="8" fill="#d9304b"/><circle cx="24" cy="37" r="7" fill="#b01a33"/><circle cx="15" cy="24" r="2" fill="#ffd0d8"/><circle cx="28" cy="22" r="2" fill="#ffd0d8"/></svg>',
  stone: '<svg viewBox="0 0 48 48"><path d="M8 32 Q6 20 16 14 Q28 8 38 16 Q44 24 40 34 Q30 42 18 40 Q9 39 8 32 Z" fill="#8d9096" stroke="#3d4248" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 22 Q24 18 32 22" stroke="#c4c8ce" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  wolf_hide: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 6 38 14 Q44 24 40 36 Q24 44 8 36 Q4 24 10 14 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5"/><path d="M16 20 L22 28 M28 18 L26 30 M34 24 L30 34" stroke="#5b4f46" stroke-width="2" stroke-linecap="round"/></svg>',
  jam: '<svg viewBox="0 0 48 48"><rect x="12" y="14" width="24" height="26" rx="3" fill="#b8325a" stroke="#4a1424" stroke-width="1.5"/><rect x="10" y="9" width="28" height="7" rx="2" fill="#d9c28a" stroke="#6b5530" stroke-width="1.4"/><path d="M16 24 H32" stroke="#e9768f" stroke-width="2" stroke-linecap="round"/></svg>',
  bone: '<svg viewBox="0 0 48 48"><path d="M14 20 L34 20 L34 16 A5 5 0 1 1 42 20 A5 5 0 1 1 34 28 L34 24 L14 24 L14 28 A5 5 0 1 1 6 24 A5 5 0 1 1 14 16 Z" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  forest_essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#1d2e1f" stroke="#6bb07a" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#7fd68f" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#e6ffe9"/></svg>',
  snake_fang: '<svg viewBox="0 0 48 48"><path d="M16 10 Q24 7 32 10 Q30 24 24 40 Q18 24 16 10 Z" fill="#f1ead6" stroke="#8a7f66" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 14 Q25 24 24 34" stroke="#d9cfb4" stroke-width="1.2" fill="none"/></svg>',
  sand_key: '<svg viewBox="0 0 48 48"><g fill="#a0582c"><path d="M14 14.5 A9.5 9.5 0 1 1 13.9 14.5 Z" fill="none" stroke="#a0582c" stroke-width="5"/><rect x="21" y="22" width="23" height="4"/><rect x="36" y="26" width="4" height="5"/><rect x="41" y="26" width="4" height="4"/></g><circle cx="8" cy="16" r="1.3" fill="#5a2e14"/><circle cx="10" cy="33" r="1.1" fill="#5a2e14"/><circle cx="30" cy="18" r="1" fill="#5a2e14"/></svg>',
  tower_key: '<svg viewBox="0 0 48 48"><g fill="#8a6fd0"><path d="M14 14.5 A9.5 9.5 0 1 1 13.9 14.5 Z" fill="none" stroke="#8a6fd0" stroke-width="5"/><rect x="21" y="22" width="23" height="4"/><rect x="36" y="26" width="4" height="5"/><rect x="41" y="26" width="4" height="4"/></g><circle cx="8" cy="16" r="1.3" fill="#5a2e14"/><circle cx="10" cy="33" r="1.1" fill="#5a2e14"/><circle cx="30" cy="18" r="1" fill="#5a2e14"/></svg>',
  desert_letter: '<svg viewBox="0 0 48 48"><rect x="8" y="13" width="32" height="22" rx="2" fill="#f4ead2" stroke="#6b4a1f" stroke-width="1.5"/><path d="M8 14 L24 27 L40 14" fill="none" stroke="#6b4a1f" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="26" r="3" fill="#9b2c2c"/></svg>',
  desert_essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#6b4a1f" stroke="#d9a441" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#f0c15a" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#fff3cf"/></svg>',
  essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#2b1d3a" stroke="#8a6bb0" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#a57fd6" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#e9dcff"/></svg>',
  magic_rune: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#2b1d3a" stroke="#b993ff" stroke-width="2"/><path d="M24 12 L33 30 L24 36 L15 30 Z" fill="none" stroke="#e9dcff" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#b993ff"/></svg>',
  bone_key: '<svg viewBox="0 0 48 48"><circle cx="14" cy="24" r="8" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.5"/><circle cx="14" cy="24" r="3" fill="#3b3d44"/><path d="M22 24 L42 24 M36 24 L36 30 M30 24 L30 29" stroke="#e6e0cf" stroke-width="4" stroke-linecap="round"/><path d="M22 24 L42 24 M36 24 L36 30 M30 24 L30 29" stroke="#6b6250" stroke-width="1" fill="none"/></svg>',
  scorpion_shell: '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="27" rx="16" ry="14" fill="#8a5a2b" stroke="#2a1808" stroke-width="1.6"/><path d="M24 15 L24 40 M14 23 L34 23 M12 31 L36 31" stroke="#5a3819" stroke-width="1.6"/><circle cx="24" cy="11" r="4" fill="#c99150" stroke="#2a1808" stroke-width="1.4"/></svg>',
  scorpion_sword: '<svg viewBox="0 0 48 48"><path d="M34 5 L41 5 L41 11 L20 33 L14 33 L14 27 Z" fill="#b9c77a" stroke="#2a1808" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#2a1808" stroke-width="3.5" stroke-linecap="round"/><circle cx="12" cy="39" r="3" fill="#7fbf3f" stroke="#2a1808"/></svg>',
  scorpion_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#8d96a0" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#8d96a0" stroke-width="1.5"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#7a838d"/><path d="M24 10 L24 28" stroke="#8d96a0" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#2a1808"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#8d96a0" stroke="#2a1808" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#8d96a0" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#5a616b"/><circle cx="34" cy="19" r="1.6" fill="#5a616b"/><circle cx="14" cy="29" r="1.6" fill="#5a616b"/><circle cx="34" cy="29" r="1.6" fill="#5a616b"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#8d96a0" stroke-width="2"/><path d="M12 40 L38 40" stroke="#2a1808" stroke-width="2"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  bone_sword: '<svg viewBox="0 0 48 48"><path d="M34 8 L40 8 L40 14 L20 34 L14 34 L14 28 Z" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#3b3d44" stroke-width="3.5" stroke-linecap="round"/><path d="M17 31 L9 39" stroke="#8d7a58" stroke-width="4" stroke-linecap="round"/></svg>',
  wood_sword: '<svg viewBox="0 0 48 48"><path d="M34 8 L40 8 L40 14 L20 34 L14 34 L14 28 Z" fill="#d7a862" stroke="#5a3a1a" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#5a3a1a" stroke-width="3.5" stroke-linecap="round"/><path d="M17 31 L9 39" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
};
// цвета редкости: название и слово редкости в подсказке предмета
const RARITY_COLOR = { 'Обычный': '#8fa3b8', 'Необычный': '#4ea1ff', 'Редкий': '#4ade80' };
const rarityOf = id => (ITEMS[id] && ITEMS[id].rarity) || '';
const rStyle = id => (RARITY_COLOR[rarityOf(id)] ? ` style="color:${RARITY_COLOR[rarityOf(id)]}"` : '');
const ITEMS = {
  chest: { rarity: 'Обычный', name: 'Сундук', stack: true, furniture: true, desc: 'Деревянный сундук с 16 ячейками. Ставится и забирается клавишей R, открывается клавишей E.' },
  log:      { rarity: 'Обычный', name: 'Бревно', stack: true, desc: 'Ровный кусок дерева. Нужен для ремесла.' },
  axe_worn: { rarity: 'Обычный', name: 'Ржавый топор', tool: true, damage: 1, desc: 'Старый топор, покрытый ржавчиной. Рубит деревья.' },
  snake_fang: { rarity: 'Необычный', name: 'Клык змеи', stack: true, desc: 'Ядовитый клык пустынной змеи. Пригодится в ремесле.' },
  sand_key: { rarity: 'Редкий', name: 'Ключ от шахты', stack: false, desc: 'Ржавый ключ от заброшенной шахты в глубине пустыни. Самир сказал, что он откроет вход.' },
  magic_rune: { rarity: 'Редкий', name: 'Магическая руна', stack: true, desc: 'Руна, снятая с королевы скелетов. Пока без применения.' },
  tower_key: { rarity: 'Редкий', name: 'Ключ башни', stack: false, desc: 'Холодный ключ, выкованный магами башни. Открывает запертую дверь в комнату босса на этом визите.' },
  desert_letter: { rarity: 'Необычный', name: 'Письмо для Самира', stack: false, desc: 'Запечатанное письмо от Освальда. Его нужно передать Самиру в песчаной деревне.' },
  desert_essence: { rarity: 'Необычный', name: 'Эссенция песка', stack: true, desc: 'Тёплая сущность, оставшаяся от пустынных змей. Пригодится в ремесле.' },
  essence: { rarity: 'Необычный', name: 'Эссенция нежити', stack: true, desc: 'Тёмная сущность, оставшаяся от скелетов. Пригодится в ремесле.' },
  forest_essence: { rarity: 'Необычный', name: 'Эссенция леса', stack: true, desc: 'Зелёная сущность, оставшаяся от волков. Пригодится в ремесле.' },
  bone: { rarity: 'Обычный', name: 'Кость', stack: true, desc: 'Старая кость скелета. Пригодится в ремесле.' },
  jam: { rarity: 'Необычный', name: 'Варенье', stack: true, desc: 'Домашнее варенье из лесных ягод. Матильда будет рада.' },
  bone_key: { rarity: 'Необычный', name: 'Костяной ключ', desc: 'Ключ, выточенный из кости. Открывает дверь в новую часть шахты.' },
  bone_sword: { rarity: 'Необычный', name: 'Костяной меч', weapon: true, damage: 4, desc: 'Меч из костей Скелета-короля.' },
  scorpion_shell: { rarity: 'Редкий', name: 'Панцирь скорпиона', stack: true, desc: 'Твёрдый панцирь Песчаного скорпиона. Пригодится в ремесле.' },
  scorpion_chest: { rarity: 'Редкий', name: 'Нагрудник скорпиона', armor: true, slot: 'body', def: 6, hpBonus: 18, desc: 'Нагрудник из панциря скорпиона. +18 к макс. HP, защита 6.' },
  scorpion_helmet: { rarity: 'Редкий', name: 'Шлем скорпиона', armor: true, slot: 'head', def: 5, hpBonus: 10, desc: 'Шлем из панциря скорпиона. +10 к макс. HP, защита 5.' },
  scorpion_legs: { rarity: 'Редкий', name: 'Штаны скорпиона', armor: true, slot: 'legs', def: 5, hpBonus: 11, desc: 'Штаны из панциря скорпиона. +11 к макс. HP, защита 5.' },
  scorpion_boots: { rarity: 'Редкий', name: 'Ботинки скорпиона', armor: true, slot: 'feet', def: 4, hpBonus: 8, desc: 'Лёгкие ботинки из панциря скорпиона. +8 к макс. HP, защита 4.' },
  scorpion_sword: { rarity: 'Редкий', name: 'Меч скорпиона', weapon: true, damage: 8, poison: true, desc: 'Меч из хитинового жала скорпиона. Урон: 8. Отравляет врага при ударе.' },
  wood_sword: { rarity: 'Обычный', name: 'Деревянный меч', weapon: true, damage: 2, desc: 'Простой меч из дерева.' },
  wolf_hide:  { rarity: 'Обычный', name: 'Шкура', stack: true, desc: 'Ценный трофей. Пригодится в ремесле.' },
  wolf_coat:  { rarity: 'Обычный', name: 'Шуба из кожи волка', armor: true, slot: 'body', def: 1, hpBonus: 10, desc: 'Тёплая шуба из волчьих шкур.' },
  iron_pick:  { rarity: 'Обычный', name: 'Железная кирка', tool: true, pick: true, damage: 2, desc: 'Прочная кирка из железа.' },
  iron_axe:   { rarity: 'Обычный', name: 'Железный топор', tool: true, damage: 2, desc: 'Топор из железа.' },
  iron_sword: { rarity: 'Обычный', name: 'Железный меч', weapon: true, damage: 3, desc: 'Меч из железного слитка.' },
  gold_pick:  { rarity: 'Необычный', name: 'Золотая кирка', tool: true, pick: true, damage: 3, desc: 'Кирка для шахты из золота. Урон: 3.' },
  gold_axe:   { rarity: 'Необычный', name: 'Золотой топор', tool: true, damage: 3, desc: 'Топор для деревьев из золота. Урон: 3.' },
  gold_sword: { rarity: 'Необычный', name: 'Золотой меч', weapon: true, damage: 4, desc: 'Простое оружие из золота. Урон: 4.' },
  war_blade: { rarity: 'Редкий', name: 'Клинок войны', weapon: true, damage: 6, desc: 'Боевой клинок, сильнее золотого меча. Урон: 6.' },
  cooked_fish:{ rarity: 'Обычный', name: 'Жареная рыба', stack: true, food: { status: 'sated' }, desc: 'Сочная жареная рыба. Возьми в руку и нажми на слот — съешь: даёт сытость на 2 минуты.' },
  coal:       { rarity: 'Обычный', name: 'Уголь', stack: true, desc: 'Чёрный уголь из шахты. Топливо для печи.' },
  lost_scarf: { rarity: 'Необычный', name: 'Платок Матильды', stack: false, desc: 'Вышитый платок Матильды. Она обрадуется, если вернуть его.' },
  iron_ingot: { rarity: 'Обычный', name: 'Железный слиток', stack: true, desc: 'Слиток железа, выплавленный в печи. Пригодится в ремесле.' },
  rusty_pick: { rarity: 'Обычный', name: 'Ржавая кирка', tool: true, pick: true, damage: 1, desc: 'Старая кирка с ржавым железом.' },
  diamond:    { rarity: 'Редкий', name: 'Алмаз', stack: true, desc: 'Редкий драгоценный камень из шахты.' },
  diamond_hide: { rarity: 'Редкий', name: 'Алмазная кожа', stack: true, desc: 'Кожа, укреплённая алмазной крошкой. Пригодится в ремесле.' },
  diamond_chest: { rarity: 'Редкий', name: 'Алмазная шуба', armor: true, slot: 'body', def: 5, hpBonus: 15, desc: 'Шуба из алмазной кожи. +15 к макс. HP, защита 5.' },
  diamond_helmet: { rarity: 'Редкий', name: 'Алмазный шлем', armor: true, slot: 'head', def: 4, hpBonus: 8, desc: 'Шлем из алмазной кожи. +8 к макс. HP, защита 4.' },
  diamond_legs: { rarity: 'Редкий', name: 'Алмазные штаны', armor: true, slot: 'legs', def: 4, hpBonus: 9, desc: 'Штаны из алмазной кожи. +9 к макс. HP, защита 4.' },
  diamond_boots: { rarity: 'Редкий', name: 'Алмазные ботинки', armor: true, slot: 'feet', def: 3, hpBonus: 6, desc: 'Лёгкие ботинки из алмазной кожи. +6 к макс. HP, защита 3.' },
  gold_ore:   { rarity: 'Необычный', name: 'Золотая руда', stack: true, desc: 'Блестящая золотая руда из шахты. Её плавят в печи.' },
  gold_ingot: { rarity: 'Необычный', name: 'Золотой слиток', stack: true, desc: 'Слиток золота, выплавленный в печи.' },
  gold_ring: { rarity: 'Редкий', name: 'Золотое кольцо', armor: true, slot: 'ring', dmgBonus: 0.1, desc: 'Золотое кольцо с алмазом. +10% к урону.' },
  ore:        { rarity: 'Обычный', name: 'Железная руда', stack: true, desc: 'Бурая железная руда из шахты. Её плавят в кузнице.' },
  iron_chest: { rarity: 'Обычный', name: 'Железный нагрудник', armor: true, slot: 'body', def: 3, hpBonus: 8, desc: 'Нагрудник из железных слитков. +8 к макс. HP, защита 3: каждый удар по тебе слабее на 3.' },
  iron_helmet:{ rarity: 'Обычный', name: 'Железный шлем', armor: true, slot: 'head', def: 2, hpBonus: 4, desc: 'Шлем из железа. +4 к макс. HP, защита 2.' },
  iron_legs:  { rarity: 'Обычный', name: 'Железные штаны', armor: true, slot: 'legs', def: 2, hpBonus: 5, desc: 'Штаны из железных пластин. +5 к макс. HP, защита 2.' },
  gold_chest: { rarity: 'Необычный', name: 'Золотой нагрудник', armor: true, slot: 'body', def: 4, hpBonus: 12, desc: 'Нагрудник из золота. +12 к макс. HP, защита 4.' },
  gold_helmet:{ rarity: 'Необычный', name: 'Золотой шлем', armor: true, slot: 'head', def: 3, hpBonus: 6, desc: 'Шлем из золота. +6 к макс. HP, защита 3.' },
  gold_legs:  { rarity: 'Необычный', name: 'Золотые штаны', armor: true, slot: 'legs', def: 3, hpBonus: 7, desc: 'Штаны из золотых пластин. +7 к макс. HP, защита 3.' },
  gold_boots: { rarity: 'Обычный', name: 'Золотые ботинки', armor: true, slot: 'feet', def: 2, hpBonus: 5, desc: 'Лёгкие золотые ботинки. +5 к макс. HP, защита 2.' },
  iron_boots: { rarity: 'Обычный', name: 'Железные ботинки', armor: true, slot: 'feet', def: 1, hpBonus: 3, desc: 'Тяжёлые ботинки. +3 к макс. HP, защита 1.' },
  berry:      { rarity: 'Обычный', name: 'Ягоды', stack: true, desc: 'Лесные ягоды. Пригодится в ремесле.' },
  stone:      { rarity: 'Обычный', name: 'Камень', stack: true, desc: 'Тяжёлый камень. Может пригодиться в ремесле.' },
  cotton:     { rarity: 'Обычный', name: 'Хлопок', stack: true, desc: 'Пушистый хлопок с куста. Пригодится в ремесле.' },
  thread:     { rarity: 'Обычный', name: 'Нитки', stack: true, desc: 'Крепкие нитки из хлопка. Нужны для снастей.' },
  fishing_rod:{ rarity: 'Обычный', name: 'Удочка', rod: true, desc: 'Удочка из дерева, камня и ниток.' },
};
const backpack = Array(24).fill(null);      // { id, count }
const hotbarItems = Array(7).fill(null);    // { id, count }

// предмет кладётся в быстрый доступ (для инструментов) или в рюкзак
// предметы, которые игрок хотя бы раз получил: по ним открываются рецепты
const discoveredItems = new Set();
function recipeKnown(r) { return r.ingredients.some(ing => discoveredItems.has(ing.id)); }
const craftUnseen = new Set();   // рецепты, которые открылись и ещё не были показаны игроку
function addItem(id, count = 1, extra) {
  const firstTime = !discoveredItems.has(id);
  const ok = addItemRaw(id, count, extra);
  if (ok) {
    if (firstTime) {
      for (const r of CRAFT_RECIPES) {
        if (r.ingredients.some(i => i.id === id) && !recipeKnown(r)) craftUnseen.add(r.id);
      }
    }
    discoveredItems.add(id);
    syncQuest();
    renderHotbar();   // подбор с земли тоже сразу обновляет хотбар
    if (inventoryOpen && invTab === 'craft') renderCraft();
  }
  return ok;
}
function addItemRaw(id, count = 1, extra = {}) {
  // сначала хотбар (броня в хотбар не кладётся), потом рюкзак
  const def = ITEMS[id];
  const canHot = !def.armor;
  if (def.stack) {
    const hs = canHot ? hotbarItems.find(s => s && s.id === id) : null;
    if (hs) { hs.count += count; return true; }
    if (canHot) {
      const hb = hotbarItems.indexOf(null);
      if (hb !== -1) { hotbarItems[hb] = { id, count }; return true; }
    }
    const same = backpack.find(s => s && s.id === id);
    if (same) { same.count += count; return true; }
    const bp = backpack.indexOf(null);
    if (bp !== -1) { backpack[bp] = { id, count }; return true; }
    return false;
  }
  const freeHot = canHot ? hotbarItems.filter(s => !s).length : 0;
  const freeBp = backpack.filter(s => !s).length;
  if (freeHot + freeBp < count) return false;
  for (let n = 0; n < count; n++) {
    if (canHot) {
      const hb = hotbarItems.indexOf(null);
      if (hb !== -1) { hotbarItems[hb] = { id, count: 1, ...extra }; continue; }
    }
    backpack[backpack.indexOf(null)] = { id, count: 1, ...extra };
  }
  return true;
}

let inventoryOpen = false;
let selectedSlot = 0;

const SKILL_ICON = {
  sprint: '<svg viewBox="0 0 48 48"><circle cx="28" cy="12" r="4" fill="#bfe3ff"/><path d="M26 20 L30 30 L24 38 M30 30 L38 34 M26 20 L16 26 M26 22 L20 26" stroke="#bfe3ff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heal: '<svg viewBox="0 0 48 48"><path d="M20 8 L28 8 L28 20 L40 20 L40 28 L28 28 L28 40 L20 40 L20 28 L8 28 L8 20 L20 20 Z" fill="#4ade80" stroke="#c8f7d6" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  spin: '<svg viewBox="0 0 48 48"><path d="M10 38 A20 20 0 0 1 38 10" fill="none" stroke="#7fd0ff" stroke-width="3" stroke-linecap="round"/><path d="M24 24 L40 8" stroke="#e6eef5" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#7fd0ff"/></svg>',
  shield: '<svg viewBox="0 0 48 48"><path d="M24 8 L38 13 L38 24 Q38 36 24 42 Q10 36 10 24 L10 13 Z" fill="#6fa8e0" stroke="#cfe6ff" stroke-width="2"/></svg>',
  dash: '<svg viewBox="0 0 48 48"><path d="M8 18 L30 18 M12 26 L36 26 M10 34 L28 34" stroke="#e8f2ff" stroke-width="3" stroke-linecap="round"/><path d="M34 10 L42 24 L34 38" stroke="#fff" stroke-width="2" fill="none"/></svg>',
};
const BACKPACK_ICON = '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M16 16 Q16 6 24 6 Q32 6 32 16" stroke="#8a5a2b" stroke-width="3" fill="none"/><rect x="10" y="16" width="28" height="26" rx="6" fill="#c08a52"/><rect x="14" y="26" width="20" height="10" rx="2" fill="#8a5a2b"/></svg>';
const SILHOUETTE = '<svg viewBox="0 0 160 320" xmlns="http://www.w3.org/2000/svg"><circle cx="80" cy="42" r="30" fill="#0d0d0f"/><path d="M48 84 Q80 70 112 84 L128 120 L132 200 L118 200 L112 150 L108 200 L112 300 L92 304 L84 236 L76 236 L68 304 L48 300 L52 200 L48 150 L42 200 L28 200 L32 120 Z" fill="#0d0d0f"/></svg>';

function slotHTML(st, isHotbar, key) {
  let h = isHotbar ? `<span class="hk">${key}</span>` : '';
  if (st) {
    h += ICON[st.id];
    if (ITEMS[st.id].stack) h += `<span class="cnt">${st.count}</span>`;
  }
  return h;
}

function renderHotbar() {
  document.querySelectorAll('[data-bp]').forEach(el => {
    el.innerHTML = slotHTML(backpack[+el.dataset.bp], false);
  });
  document.querySelectorAll('[data-eq]').forEach(el => {
    const id = player.gear[el.dataset.eq];
    el.innerHTML = id ? slotHTML({ id, count: 1 }, false) : '';
  });
  document.querySelectorAll('[data-hb]').forEach(el => {
    const i = +el.dataset.hb;
    el.innerHTML = slotHTML(hotbarItems[i], true, i + 1);
    el.classList.toggle('sel', i === selectedSlot);
  });
}

function buildHotbar() {
  document.getElementById('hotbar').innerHTML =
    Array.from({ length: 7 }, (_, i) =>
      `<div class="slot panel" data-hb="${i}"><span class="hk">${i + 1}</span></div>`
    ).join('');
  renderHotbar();
}

function buildInventoryUI() {
  const skill = (key, icon) =>
    `<div class="skill"><div class="skill-key">${key}</div><div class="skill-btn">${icon}</div></div>`;
  const empty = (cls) => `<div class="slot ${cls || ''}"></div>`;
  document.getElementById('inv').innerHTML = `
    <div class="inv-head">
      ${BACKPACK_ICON}
      <div class="inv-tabs">
        <button class="inv-tab active" id="invTabInv">Инвентарь</button>
        <button class="inv-tab" id="invTabStats">Прокачка<span class="tab-badge hidden" id="statBadge"></span></button>
        <button class="inv-tab" id="invTabInfo">Статы</button>
        <button class="inv-tab" id="craftTab">Крафт</button>
      </div>
      <button class="inv-close" id="invClose">✕</button>
    </div>
    <div class="inv-grid" id="invGrid">
      <div class="col-left">
        <div class="equip-area">
          <div class="equip-col">
            <div class="slot" data-eq="head"></div><div class="slot" data-eq="body"></div><div class="slot" data-eq="legs"></div><div class="slot" data-eq="feet"></div>
          </div>
          <div class="silhouette">${SILHOUETTE}</div>
          <div class="rings-col">
            <div class="slot ring" data-eq="ring"></div>
            <div class="slot ring"></div>
          </div>
        </div>
        <div class="sec-title">Скиллы</div>
        <div class="skill-row" id="skillRow">
        </div>
      </div>
      <div class="col-right">
        <div class="sec-title">Рюкзак</div>
        <div class="grid6">${Array.from({ length: 24 }, (_, i) => `<div class="slot" data-bp="${i}"></div>`).join('')}</div>
        <div class="sec-title">Быстрый доступ</div>
        <div class="grid7">${Array.from({ length: 7 }, (_, i) =>
          `<div class="slot" data-hb="${i}"><span class="hk">${i + 1}</span></div>`).join('')}</div>
      </div>
    </div>`;
  document.getElementById('invClose').addEventListener('click', closeInventory);
  document.getElementById('craftTab').addEventListener('click', () => setInvTab('craft'));
  document.getElementById('invTabInv').addEventListener('click', () => setInvTab('inv'));
  document.getElementById('invTabStats').addEventListener('click', () => setInvTab('stats'));
  document.getElementById('invTabInfo').addEventListener('click', () => setInvTab('info'));
  document.getElementById('inv').insertAdjacentHTML('beforeend', '<div class="stats-view hidden" id="statsView"></div>');
  document.getElementById('inv').insertAdjacentHTML('beforeend', '<div class="stats-view hidden" id="infoView"></div>');
  renderHotbar();
}

let invTab = 'inv';
function setInvTab(tab) {
  invTab = tab;
  document.getElementById('invGrid').classList.toggle('hidden', tab !== 'inv');
  document.getElementById('statsView').classList.toggle('hidden', tab !== 'stats');
  document.getElementById('craftView').classList.toggle('hidden', tab !== 'craft');
  document.getElementById('infoView').classList.toggle('hidden', tab !== 'info');
  document.getElementById('invTabInfo').classList.toggle('active', tab === 'info');
  document.getElementById('invTabInv').classList.toggle('active', tab === 'inv');
  document.getElementById('invTabStats').classList.toggle('active', tab === 'stats');
  document.getElementById('craftTab').classList.toggle('active', tab === 'craft');
  if (tab === 'stats') renderStats();
  document.getElementById('inv').classList.toggle('craft-active', tab === 'craft');
  if (tab === 'craft') renderCraft();
  if (tab === 'info') renderInfo();
}
function spendPoint(k) {
  const d = STAT_DEFS.find(x => x.key === k);
  if (!d || freePoints() <= 0 || player.stats[k] >= d.max) return;
  player.stats[k]++;
  recalcMaxHp();
  if (k === 'vit') player.hp += 10;
  player.stamina = Math.min(player.stamina, maxStamina());
  renderStats();
  updateStatusBars();
  saveGame();
}
function renderStats() {
  const view = document.getElementById('statsView');
  if (!view) return;
  const free = freePoints();
  const max = player.level >= MAX_LEVEL;
  const need = max ? 0 : xpToNext(player.level);
  view.innerHTML = `
    <div class="st-head">
      <div class="st-lvl">Уровень <b>${player.level}</b><span> / ${MAX_LEVEL}</span></div>
      <div class="st-xp">
        <div class="st-xp-txt">${max ? 'Максимальный уровень' : `${player.xp} / ${need} XP`}</div>
        <div class="st-xp-bar"><div style="width:${max ? 100 : Math.min(100, player.xp / need * 100)}%"></div></div>
      </div>
    </div>
    <div class="st-points">Очки характеристик: <b>${free}</b></div>
    <div class="st-list">
      ${STAT_DEFS.map(d => `
        <div class="st-row">
          <div class="st-info">
            <div class="st-name">${d.name}</div>
            <div class="st-desc">${d.desc}</div>
          </div>
          <div class="st-val">${statText(d.key)}</div>
          <div class="st-pts">${player.stats[d.key]}/${d.max}</div>
          <button class="st-plus" data-stat="${d.key}" ${free <= 0 || player.stats[d.key] >= d.max ? 'disabled' : ''}>+</button>
        </div>`).join('')}
    </div>`;
  view.querySelectorAll('.st-plus').forEach(b => b.addEventListener('click', () => spendPoint(b.dataset.stat)));
}

// ---------- Статы (сводка всех бонусов) ----------
let infoHtmlCache = '';
function renderInfo() {
  const el = document.getElementById('infoView');
  if (!el) return;
  const html = buildInfoHtml();
  if (html !== infoHtmlCache) { infoHtmlCache = html; el.innerHTML = html; }
}
function buildInfoHtml() {
  const fmt = x => String(Math.round(x * 10) / 10);
  const pctOf = m => Math.round((m - 1) * 100);
  const held = heldWeapon();
  const w = held && !held.tool ? held : null;     // топор и кирка показываются в своих строках
  const hst = hotbarItems[selectedSlot];
  const tool = hst && ITEMS[hst.id].tool ? ITEMS[hst.id] : null;   // любой инструмент в руке, без привязки к локации
  const axe = tool && !tool.pick ? tool : null;
  const pick = tool && tool.pick ? tool : null;
  const sated = statuses.sated > 0;
  const dm = dmgMult() * satiatedMul();
  const wParts = [];
  if (statVal('str')) wParts.push(`сила +${statVal('str') * 10}%`);
  if (player.gear.ring) wParts.push(`кольцо +${Math.round(ringDmgBonus() * 100)}%`);
  if (sated) wParts.push('сытость ×1.2');
  const row = (name, val, desc) => `<div class="info-row"><div class="st-info"><div class="st-name">${name}</div>${desc ? `<div class="st-desc">${desc}</div>` : ''}</div><div class="info-val">${val}</div></div>`;
  const title = t => `<div class="sec-title">${t}</div>`;
  const toolRow = (name, t, prof, pid, where) => t
    ? row(name, `${fmt(t.damage * profMult(pid) * satiatedMul())} (+${pctOf(profMult(pid) * satiatedMul())}%)`,
        `база ${t.damage}; ${prof} ур. ${prey(pid)}${sated ? '; сытость ×1.2' : ''}${loc === where ? '' : `; работает ${where === 'mine' ? 'в шахте' : 'на поверхности'}`}`)
    : row(name, '—', 'нет в руке');
  const prey = pid => prof[pid].lvl;
  return [
    title('Бой'),
    row('Урон оружия', w ? `${fmt(w.damage * dm)}${pctOf(dm) ? ` (+${pctOf(dm)}%)` : ''}` : '—',
        w ? (wParts.join(', ') || 'без бонусов') : 'оружие не в руке'),
    toolRow('Урон топора', axe, 'дровосек', 'lumber', 'surface'),
    toolRow('Урон кирки', pick, 'шахтёр', 'miner', 'mine'),
    row('Шанс крита', `${Math.round(critChance() * 100)}%`, `урон ×2 при крите; ловкость ${statVal('dex')}`),
    row('Шанс уклона', `${Math.round(dodgeChance() * 100)}%`, `ловкость ${statVal('dex')}, максимум 25%`),
    row('Защита', `${armorDef()}`, 'снижает каждый удар, минимум 1 урон'),
    title('Здоровье и выносливость'),
    row('Макс. HP', `${player.maxHp}`, `100 база + ${statVal('vit') * 10} живучесть + ${armorHpBonus()} броня`),
    row('Регенерация HP', `${hpRegen().toFixed(2)}/с`, `0.5 база + ${(statVal('vit') * 0.08).toFixed(2)} живучесть${sated ? ' + 0.5 сытость' : ''}`),
    row('Макс. стамина', `${maxStamina()}`, `100 база + ${statVal('sta') * 5} стамина`),
    row('Регенерация стамины', `${stRegen()}/с`, `14 база + ${statVal('sta')} стамина${sated ? ' + 4 сытость' : ''}`),
    title('Добыча'),
    row('Шанс двойного сбора', `${Math.round(gatherBonusChance() * 100)}%`, `собиратель ур. ${prof.gather.lvl}`),
  ].join('');
}

// ---------- Крафт ----------
const CRAFT_CATS = ['Инструменты', 'Броня', 'Предметы', 'Ресурсы'];
let craftCat = 'Инструменты', craftSel = 0;
const CRAFT_RECIPES = [
  {
    id: 'wood_sword', cat: 'Инструменты', name: 'Деревянный меч',
    desc: 'Простое оружие из дерева. Урон: 2.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 15 }],
  },
  {
    id: 'iron_pick', cat: 'Инструменты', name: 'Железная кирка',
    desc: 'Кирка для шахты. Урон: 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'iron_axe', cat: 'Инструменты', name: 'Железный топор',
    desc: 'Топор для деревьев на поверхности. Урон: 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'iron_sword', cat: 'Инструменты', name: 'Железный меч',
    desc: 'Простое оружие из железа. Урон: 3.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 1 }],
  },
  {
    id: 'gold_pick', cat: 'Инструменты', name: 'Золотая кирка',
    desc: 'Кирка для шахты из золота. Урон: 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'gold_axe', cat: 'Инструменты', name: 'Золотой топор',
    desc: 'Топор для деревьев из золота. Урон: 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'gold_sword', cat: 'Инструменты', name: 'Золотой меч',
    desc: 'Простое оружие из золота. Урон: 4.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 5 }, { id: 'log', name: 'Бревно', need: 1 }],
  },
  {
    id: 'bone_sword', cat: 'Инструменты', name: 'Костяной меч',
    desc: 'Меч из костей. Урон: 4.',
    ingredients: [{ id: 'bone', name: 'Кость', need: 20 }, { id: 'iron_ingot', name: 'Железный слиток', need: 5 }],
  },
  {
    id: 'thread', cat: 'Ресурсы', name: 'Нитки',
    desc: 'Нитки из хлопка.',
    ingredients: [{ id: 'cotton', name: 'Хлопок', need: 3 }],
  },
  {
    id: 'diamond_hide', cat: 'Ресурсы', name: 'Алмазная кожа X15', yield: 15,
    desc: 'Крафт за раз выдаёт 15 алмазной кожи: нужны 30 шкур и 1 алмаз.',
    ingredients: [{ id: 'wolf_hide', name: 'Шкура', need: 30 }, { id: 'diamond', name: 'Алмаз', need: 1 }],
  },
  {
    id: 'fishing_rod', cat: 'Инструменты', name: 'Удочка',
    desc: 'Удочка из дерева, камня и ниток.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 3 }, { id: 'stone', name: 'Камень', need: 2 }, { id: 'thread', name: 'Нитки', need: 3 }],
  },
  {
    id: 'iron_chest', cat: 'Броня', name: 'Железный нагрудник',
    desc: 'Нагрудник из железа: +8 к макс. HP, защита 3.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 8 }],
  },
  {
    id: 'iron_helmet', cat: 'Броня', name: 'Железный шлем',
    desc: 'Шлем из железа: +4 к макс. HP, защита 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 5 }],
  },
  {
    id: 'iron_legs', cat: 'Броня', name: 'Железные штаны',
    desc: 'Штаны из железных пластин: +5 к макс. HP, защита 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 6 }],
  },
  {
    id: 'iron_boots', cat: 'Броня', name: 'Железные ботинки',
    desc: 'Тяжёлые ботинки: +3 к макс. HP, защита 1.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 4 }],
  },
  {
    id: 'gold_chest', cat: 'Броня', name: 'Золотой нагрудник',
    desc: 'Нагрудник из золота: +12 к макс. HP, защита 4.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 12 }],
  },
  {
    id: 'gold_helmet', cat: 'Броня', name: 'Золотой шлем',
    desc: 'Шлем из золота: +6 к макс. HP, защита 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 7 }],
  },
  {
    id: 'gold_legs', cat: 'Броня', name: 'Золотые штаны',
    desc: 'Штаны из золотых пластин: +7 к макс. HP, защита 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 8 }],
  },
  {
    id: 'diamond_chest', cat: 'Броня', name: 'Алмазная шуба',
    desc: 'Шуба из алмазной кожи: +15 к макс. HP, защита 5.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 12 }, { id: 'iron_ingot', name: 'Железный слиток', need: 6 }],
  },
  {
    id: 'diamond_helmet', cat: 'Броня', name: 'Алмазный шлем',
    desc: 'Шлем из алмазной кожи: +8 к макс. HP, защита 4.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 6 }, { id: 'iron_ingot', name: 'Железный слиток', need: 3 }],
  },
  {
    id: 'diamond_legs', cat: 'Броня', name: 'Алмазные штаны',
    desc: 'Штаны из алмазной кожи: +9 к макс. HP, защита 4.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 8 }, { id: 'iron_ingot', name: 'Железный слиток', need: 4 }],
  },
  {
    id: 'diamond_boots', cat: 'Броня', name: 'Алмазные ботинки',
    desc: 'Лёгкие ботинки из алмазной кожи: +6 к макс. HP, защита 3.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 4 }, { id: 'iron_ingot', name: 'Железный слиток', need: 2 }],
  },
  {
    id: 'gold_boots', cat: 'Броня', name: 'Золотые ботинки',
    desc: 'Лёгкие золотые ботинки: +5 к макс. HP, защита 2.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 5 }],
  },
  {
    id: 'bone_key', cat: 'Предметы', name: 'Костяной ключ',
    desc: 'Ключ из костей. Открывает дверь в новую часть шахты.',
    ingredients: [{ id: 'essence', name: 'Эссенция нежити', need: 15 }, { id: 'bone', name: 'Кость', need: 10 }],
  },
  {
    id: 'wolf_coat', cat: 'Броня', name: 'Шуба из кожи волка',
    desc: 'Тёплая шуба из волчьих шкур.',
    ingredients: [{ id: 'wolf_hide', name: 'Шкура', need: 4 }],
  },
  {
    id: 'scorpion_chest', cat: 'Броня', name: 'Нагрудник скорпиона',
    desc: 'Нагрудник из панциря скорпиона: +18 к макс. HP, защита 6.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 3 }, { id: 'iron_ingot', name: 'Железный слиток', need: 8 }, { id: 'desert_essence', name: 'Эссенция песка', need: 5 }],
  },
  {
    id: 'scorpion_helmet', cat: 'Броня', name: 'Шлем скорпиона',
    desc: 'Шлем из панциря скорпиона: +10 к макс. HP, защита 5.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 2 }, { id: 'iron_ingot', name: 'Железный слиток', need: 4 }, { id: 'desert_essence', name: 'Эссенция песка', need: 3 }],
  },
  {
    id: 'scorpion_legs', cat: 'Броня', name: 'Штаны скорпиона',
    desc: 'Штаны из панциря скорпиона: +11 к макс. HP, защита 5.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 2 }, { id: 'iron_ingot', name: 'Железный слиток', need: 5 }, { id: 'desert_essence', name: 'Эссенция песка', need: 4 }],
  },
  {
    id: 'scorpion_boots', cat: 'Броня', name: 'Ботинки скорпиона',
    desc: 'Ботинки из панциря скорпиона: +8 к макс. HP, защита 4.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 1 }, { id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'desert_essence', name: 'Эссенция песка', need: 2 }],
  },
  {
    id: 'chest', cat: 'Мебель', station: 'bench', name: 'Сундук',
    desc: 'Деревянный сундук для дома. Ставится в доме клавишей R.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 50 }],
  },
  {
    id: 'gold_ring', cat: 'Броня', name: 'Золотое кольцо',
    desc: 'Кольцо с алмазом. +10% к урону.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 20 }, { id: 'diamond', name: 'Алмаз', need: 1 }],
  },
];
function craftList() { return CRAFT_RECIPES.filter(r => r.cat === craftCat && !r.station && recipeKnown(r)); }
function curRecipe() { return craftList()[craftSel] || null; }
function countOf(id) {
  if (id === 'fish_any') return [...FISH_IDS].reduce((n, fid) => n + countOf(fid), 0);
  let n = 0;
  for (const s of backpack.concat(hotbarItems)) if (s && s.id === id) n += s.count;
  return n;
}
function canMake(r) { return r.ingredients.every(ing => countOf(ing.id) >= ing.need); }
function renderCraft() {
  craftList().forEach(r => craftUnseen.delete(r.id));   // открытая категория просмотрена
  document.querySelectorAll('.craft-cats .cat').forEach(b => {
    b.classList.toggle('active', b.dataset.cat === craftCat);
    b.classList.toggle('has-new', CRAFT_RECIPES.some(r => r.cat === b.dataset.cat && !r.station && craftUnseen.has(r.id)));
  });
  document.getElementById('craftList').innerHTML = craftList().map((r, i) =>
    `<button class="craft-item ${i === craftSel ? 'active' : ''}" data-sel="${i}"><span class="ci-ico">${ICON[r.id]}</span><span${rStyle(r.id)}>${r.name}</span></button>`
  ).join('');
  const detail = document.getElementById('craftDetail');
  const r = curRecipe();
  if (!r) { detail.innerHTML = '<div class="cd-desc">Здесь пока пусто.</div>'; return; }
  detail.innerHTML = `
    <div class="cd-name"${rStyle(r.id)}>${r.name}</div>
    ${rarityOf(r.id) ? `<div class="cd-rarity"${rStyle(r.id)}>${rarityOf(r.id)}</div>` : ''}
    <div class="cd-desc">${r.desc}</div>
    <div class="cd-preview">${ICON[r.id]}</div>
    <div class="cd-sec">Рецепт:</div>
    <div id="craftIng">${r.ingredients.map(ing => {
      const have = countOf(ing.id);
      const ok = have >= ing.need;
      return `<div class="ing"><span class="ing-ico">${ICON[ing.id]}</span>
        <span class="ing-name">${ing.name}</span>
        <span class="ing-cnt ${ok ? 'ok' : ''}">${have} / ${ing.need}</span></div>`;
    }).join('')}</div>
    <button class="cd-make" id="craftMake" ${canMake(r) ? '' : 'disabled'}>Создать</button>`;
  document.getElementById('craftMake').addEventListener('click', () => doCraft());
}
function buildCraftUI() {
  document.getElementById('inv').insertAdjacentHTML('beforeend', `
    <div class="craft-view hidden" id="craftView">
      <div class="craft-body">
        <div class="craft-cats">
          ${CRAFT_CATS.map(c => `<button class="cat" data-cat="${c}" ${CRAFT_RECIPES.some(r => r.cat === c && !r.station) ? '' : 'disabled'}>${c}</button>`).join('')}
        </div>
        <div class="craft-list" id="craftList"></div>
        <div class="craft-detail" id="craftDetail"></div>
      </div>
    </div>`);
  document.querySelector('.craft-cats').addEventListener('click', e => {
    const b = e.target.closest('.cat');
    if (!b || b.disabled) return;
    craftCat = b.dataset.cat; craftSel = 0; renderCraft();
  });
  document.getElementById('craftList').addEventListener('click', e => {
    const b = e.target.closest('[data-sel]');
    if (!b) return;
    craftSel = +b.dataset.sel; renderCraft();
  });
}
function doCraft(recipe) {
  const r = recipe || curRecipe();
  if (!r || !canMake(r)) return;
  for (const ing of r.ingredients) removeItem(ing.id, ing.need);
  if (addItem(r.id, r.yield || 1)) {
    toast(`Создано: ${ITEMS[r.id].name}${r.yield ? ` ×${r.yield}` : ''}`);
  } else {
    for (const ing of r.ingredients) addItem(ing.id, ing.need);   // нет места — возвращаем материалы
    toast('Нет места в инвентаре');
  }
  renderCraft();
  renderBench();
  renderHotbar();
  saveGame();
}

// ---------- Броня: четыре слота — голова, тело, ноги, ступни ----------
player.gear = { head: null, body: null, legs: null, feet: null, ring: null };
function armorHpBonus() {
  return Object.values(player.gear).reduce((n, id) => n + (id ? (ITEMS[id].hpBonus || 0) : 0), 0);
}
function armorDef() {
  return Object.values(player.gear).reduce((n, id) => n + (id ? (ITEMS[id].def || 0) : 0), 0);
}
function equipArmor(i) {
  const st = backpack[i];
  if (!st || !ITEMS[st.id].armor) return;
  const slot = ITEMS[st.id].slot;
  const old = player.gear[slot];
  player.gear[slot] = st.id;
  backpack[i] = old ? { id: old, count: 1 } : null;   // старая вещь занимает освободившийся слот
  recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp);
  toast(`Надето: ${ITEMS[st.id].name}`);
  renderHotbar();
  saveGame();
}
function unequipArmor(slot) {
  const id = player.gear[slot];
  if (!id) return;
  if (!addItem(id)) { toast('Нет места в инвентаре'); return; }
  toast(`Снято: ${ITEMS[id].name}`);
  player.gear[slot] = null;
  recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp);
  renderHotbar();
  saveGame();
}
function eatFood(arr, i) {
  const st = arr[i];
  if (!st) return false;
  const def = ITEMS[st.id];
  if (!def.food) return false;
  if (--st.count <= 0) arr[i] = null;
  applyStatus(def.food.status);
  toast(`Ты съел: ${def.name}`);
  renderHotbar();
  saveGame();
  return true;
}
// рыба в руке (выбранный слот хотбара) съедается одним нажатием; рыба в хотбаре при открытом костре жарится
document.addEventListener('click', e => {
  const hb = e.target.closest ? e.target.closest('[data-hb]') : null;
  if (!hb) return;
  const i = +hb.dataset.hb;
  if (cookOpen && CAMPFIRE && hotbarItems[i] && FISH_IDS.has(hotbarItems[i].id)) { cookFromBag(i, hotbarItems); return; }
  if (i === selectedSlot && hotbarItems[i] && ITEMS[hotbarItems[i].id].food) eatFood(hotbarItems, i);
});
document.addEventListener('dblclick', e => {
  const bp = e.target.closest ? e.target.closest('[data-bp]') : null;
  if (bp) { if (eatFood(backpack, +bp.dataset.bp)) return; equipArmor(+bp.dataset.bp); return; }
  const eq = e.target.closest ? e.target.closest('[data-eq]') : null;
  if (eq) unequipArmor(eq.dataset.eq);
});

// панель скиллов над хотбаром: иконка экипированного скилла и оставшаяся перезарядка
let sbSig = '';
function renderSkillBar() {
  const bar = document.getElementById('skillBar');
  if (!bar) return;
  bar.innerHTML = ['Z', 'X', 'C'].map(k => {
    const id = skillEquipped[k];
    return `<div class="sb-slot${id ? '' : ' empty'}" data-sbk="${k}"><div class="sb-ico">${id ? SKILL_ICON[RITUAL_SKILLS[id].icon] : ''}</div><div class="sb-cd"></div><div class="sb-num"></div><div class="sb-key">${k}</div></div>`;
  }).join('');
  sbSig = JSON.stringify(skillEquipped);
}
function updateSkillBar() {
  if (JSON.stringify(skillEquipped) !== sbSig) renderSkillBar();
  for (const k of ['Z', 'X', 'C']) {
    const id = skillEquipped[k];
    const el = document.querySelector(`[data-sbk="${k}"]`);
    if (!id || !el) continue;
    const rem = id === 'spin' ? spinFx.cd : id === 'heal' ? healFx.cd : 0;
    const cdEl = el.querySelector('.sb-cd');
    const num = el.querySelector('.sb-num');
    const txt = rem > 0 ? String(Math.ceil(rem)) : '';
    if (num.textContent !== txt) num.textContent = txt;
    cdEl.style.height = rem > 0 ? (rem / RITUAL_SKILLS[id].cd * 100).toFixed(1) + '%' : '0';
  }
}
// строка скиллов в инвентаре: экипированные скиллы Z, X, C
function renderSkillRow() {
  const row = document.getElementById('skillRow');
  if (!row) return;
  row.innerHTML = ['Z', 'X', 'C'].map(k => {
    const id = skillEquipped[k];
    return `<div class="skill"><div class="skill-key">${k}</div><div class="skill-btn${id ? '' : ' empty'}" data-skk="${k}">${id ? SKILL_ICON[RITUAL_SKILLS[id].icon] : ''}</div></div>`;
  }).join('');
}
function showSkillTip(e, key) {
  const id = skillEquipped[key];
  if (!id) { hideTip(); return; }
  const def = RITUAL_SKILLS[id];
  tipEl.innerHTML =
    `<div class="tip-name">${def.name}</div>` +
    `<div class="tip-stat">Клавиша ${key}</div>` +
    `<div class="tip-desc">${def.desc}</div>`;
  tipEl.classList.remove('hidden');
  const w = tipEl.offsetWidth;
  let left = e.clientX + 16;
  if (left + w > window.innerWidth - 8) left = e.clientX - w - 16;
  tipEl.style.left = left + 'px';
  tipEl.style.top = Math.min(e.clientY + 16, window.innerHeight - tipEl.offsetHeight - 8) + 'px';
}
function openInventory() {
  if (dialogOpen) return;
  inventoryOpen = true;
  keys.clear();
  renderHotbar();
  renderSkillRow();
  setInvTab(invTab);
  document.getElementById('inv').classList.remove('hidden');
}
function closeInventory() {
  inventoryOpen = false;
  document.getElementById('inv').classList.add('hidden');
}
function toggleInventory() {
  if (inventoryOpen) closeInventory();
  else openInventory();
}

// ---------- Рубка деревьев ----------
const SWING_INTERVAL = 0.55;   // секунд между ударами
const SWING_COST = 12;         // выносливость за удар
// ---------- Характеристики и прокачка ----------
const MAX_LEVEL = 80;
const POINTS_PER_LEVEL = 3;
const STAT_DEFS = [
  { key: 'str', name: 'Сила',      desc: '+10% к урону мечей и другого оружия за очко (топор не учитывается)', max: 40 },
  { key: 'dex', name: 'Ловкость',  desc: '+1% шанса крита (×2 урон) и +0.5% шанса уклона за очко, максимум 25% при 50 очках', max: 50 },
  { key: 'vit', name: 'Живучесть', desc: '+10 макс. HP и +0.08 HP/с регенерации за очко', max: 40 },
  { key: 'sta', name: 'Стамина',   desc: '+5 макс. стамины и +1 восстановления в секунду за очко', max: 40 },
];
const statVal = k => player.stats[k];
const ringDmgBonus = () => (player.gear.ring ? (ITEMS[player.gear.ring].dmgBonus || 0) : 0);
const dmgMult = () => 1 + 0.1 * statVal('str') + ringDmgBonus();
const critChance = () => 0.02 + 0.01 * statVal('dex');
const dodgeChance = () => Math.min(0.5, 0.005 * statVal('dex'));
const maxStamina = () => 100 + 5 * statVal('sta');
// ---------- Состояния персонажа (сытость и т.п.) ----------
const STATUS_DEFS = {
  sated: { name: 'Сытость', icon: 'cooked_fish', dur: 120, desc: 'После жареной рыбы: регенерация здоровья +0.5/с, выносливости +4/с, урон +20%.' },
  poisoned: { name: 'Отравление', icon: 'snake_fang', dur: 20, desc: 'Яд змеи: здоровье уходит по 1.5/с, регенерация остановлена. Яд не убивает, оставляет 1 HP.' },
};
const POISON_DPS = 1.5;
const statuses = {};   // id -> оставшиеся секунды
const satiatedMul = () => (statuses.sated > 0 ? 1.2 : 1);
function applyStatus(id) { statuses[id] = STATUS_DEFS[id].dur; }
function updateStatuses(dt) {
  for (const id in statuses) {
    statuses[id] -= dt;
    if (statuses[id] <= 0) { delete statuses[id]; toast(`${STATUS_DEFS[id].name}: прошло`); }
  }
  if (statuses.poisoned > 0 && player.hp > 1) player.hp = Math.max(1, player.hp - POISON_DPS * dt);
}
let statusKey = '';
let statusTipId = null;
function statusTipText(id) {
  const def = STATUS_DEFS[id];
  const left = Math.ceil(statuses[id] || 0);
  return `<div class="st-name">${def.name}</div><div>${def.desc}</div><div class="st-time">Осталось: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div>`;
}
function renderStatusBar() {
  const bar = document.getElementById('statusBar');
  if (!bar) return;
  const ids = Object.keys(statuses).filter(id => statuses[id] > 0);
  const key = ids.join(',');
  if (key !== statusKey) {
    statusKey = key;
    bar.innerHTML = ids.map(id => `<div class="st-icon" data-st="${id}"><div class="st-in">${ICON[STATUS_DEFS[id].icon]}</div></div>`).join('');
    if (statusTipId && !ids.includes(statusTipId)) hideStatusTip();
  }
  for (const id of ids) {
    const el = bar.querySelector(`[data-st="${id}"]`);
    if (el) el.style.background = `conic-gradient(#ffb347 ${(statuses[id] / STATUS_DEFS[id].dur * 100).toFixed(1)}%, #2a3038 0)`;
  }
  if (statusTipId) document.getElementById('statusTip').innerHTML = statusTipText(statusTipId);
}
function hideStatusTip() { statusTipId = null; document.getElementById('statusTip').classList.add('hidden'); }
document.getElementById('statusBar').addEventListener('mouseover', e => {
  const el = e.target.closest ? e.target.closest('[data-st]') : null;
  if (!el) return;
  statusTipId = el.dataset.st;
  const tip = document.getElementById('statusTip');
  tip.innerHTML = statusTipText(statusTipId);
  tip.classList.remove('hidden');
});
document.getElementById('statusBar').addEventListener('mouseleave', hideStatusTip);
document.addEventListener('mousemove', e => {
  if (!statusTipId) return;
  const tip = document.getElementById('statusTip');
  const w = tip.offsetWidth;
  let left = e.clientX + 14;
  if (left + w > window.innerWidth - 8) left = e.clientX - w - 14;
  tip.style.left = left + 'px';
  tip.style.top = (e.clientY + 16) + 'px';
});

const hpRegen = () => (statuses.poisoned > 0 ? 0 : 0.5 + 0.08 * statVal('vit') + (statuses.sated > 0 ? 0.5 : 0));
const stRegen = () => 14 + statVal('sta') + (statuses.sated > 0 ? 4 : 0);
function recalcMaxHp() { player.maxHp = 100 + 10 * statVal('vit') + armorHpBonus(); }
function spentPoints() { return STAT_DEFS.reduce((a, d) => a + player.stats[d.key], 0); }
function freePoints() { return POINTS_PER_LEVEL * (player.level - 1) - spentPoints(); }
function statText(k) {
  switch (k) {
    case 'str': return `×${dmgMult().toFixed(1)}`;
    case 'dex': return `${Math.round(critChance() * 100)}% / ${Math.round(dodgeChance() * 100)}%`;
    case 'vit': return `${player.maxHp} · ${hpRegen().toFixed(1)}/с`;
    case 'sta': return `${maxStamina()} · ${stRegen()}/с`;
  }
}
const REGROW_TIME = 40;        // через сколько секунд дерево вырастет заново
const TREE_KINDS = {
  birch: { hp: 4,  logs: 2, scale: 0.8,  palette: ['#9bb571', '#86a060', '#b0c886', '#73904f'] },
  pine:  { hp: 7,  logs: 3, scale: 1.0,  palette: ['#1a2f0e', '#294418', '#3a5a22', '#4e7030'] },
  oak:   { hp: 12, logs: 4, scale: 1.25, palette: ['#22380f', '#33501a', '#456b28', '#5a8238'] },
};
const trees = [];
const logs = [];         // брёвна на земле
const particles = [];    // щепки
const floaters = [];     // всплывающие числа урона и подписи в мире
let gameTime = 0;
let mouseHeld = false;
const chop = { swingCD: 0, swingT: 1, attacking: false, aimAng: 0, trails: [] };
player.stamina = maxStamina();
player.chopping = false;
player.maxHp = 100;
player.hp = 100;
player.level = 1;
player.xp = 0;
player.coins = 0;
player.deadT = 0;

// призрачная полоска: после потери HP/выносливости держится пару десятых секунды и плавно догоняет
const ghostBars = { hp: { v: 1, last: 1, hold: 0 }, stam: { v: 1, last: 1, hold: 0 }, boss: { v: 1, last: 1, hold: 0 }, t: 0, bt: 0 };
// один шаг призрачной полоски: держится 0.45 с после потери, потом плавно догоняет
function ghostStep(g, ratio, dt) {
  if (ratio > g.v) g.v = ratio;               // лечение догоняется сразу
  else if (ratio < g.v) {
    if (ratio < g.last) g.hold = 0.45;        // только что потеряли
    if (g.hold > 0) g.hold -= dt;
    else g.v = Math.max(ratio, g.v - dt * 0.7);
  }
  g.last = ratio;
  return g.v;
}
function updateGhost(key, ratio, dt, el) {
  el.style.width = (ghostStep(ghostBars[key], ratio, dt) * 100) + '%';
}
// призрачная полоска врага: состояние хранится у самого врага
function entGhost(e, ratio) {
  const now = performance.now();
  if (e.gT === undefined) { e.gT = now; e.gV = 1; e.gLast = 1; e.gHold = 0; }   // призрак начинается от полной полоски
  const dt = Math.min(0.1, (now - e.gT) / 1000);
  e.gT = now;
  const g = { v: e.gV, last: e.gLast, hold: e.gHold };
  const v = ghostStep(g, ratio, dt);
  e.gV = g.v; e.gLast = g.last; e.gHold = g.hold;
  return v;
}
function updateStatusBars() {
  updateStatBadge();
  const max = player.level >= MAX_LEVEL;
  const need = max ? 0 : xpToNext(player.level);
  const now = performance.now();
  const gdt = Math.min(0.1, (now - (ghostBars.t || now)) / 1000);
  ghostBars.t = now;
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  const stRatio = Math.max(0, player.stamina / maxStamina());
  document.getElementById('hpFill').style.width = (hpRatio * 100) + '%';
  document.getElementById('stFill').style.width = (stRatio * 100) + '%';
  updateGhost('hp', hpRatio, gdt, document.getElementById('hpGhost'));
  updateGhost('stam', stRatio, gdt, document.getElementById('stGhost'));
  document.getElementById('xpFill').style.width = (max ? 100 : player.xp / need * 100) + '%';
  document.getElementById('hpTxt').textContent = `${Math.round(player.hp)}/${player.maxHp}`;
  document.getElementById('stTxt').textContent = `${Math.round(player.stamina)}/${maxStamina()}`;
  document.getElementById('xpTxt').textContent = max ? 'MAX' : `${player.xp}/${need}`;
  document.getElementById('lvlTxt').textContent = player.level;
  document.getElementById('coinVal').textContent = player.coins;
}

canvas.addEventListener('mousedown', e => {
  if (e.button !== 0 || dialogOpen || inventoryOpen) return;
  mouseHeld = true;
  getAudio();
});
window.addEventListener('mouseup', e => { if (e.button === 0) mouseHeld = false; });

function makeTree(x, y, kind, baseR, seed) {
  const k = TREE_KINDS[kind];
  const r = baseR * k.scale;
  const t = {
    kind, x, y, r,
    hp: k.hp, maxHp: k.hp, logs: k.logs,
    state: 'standing',           // standing | falling | stump | growing
    fallT: 0, fallSign: 1,
    regrowAt: 0, growStart: 0,
    lastHit: -99, flash: 0, cracks: []
  };
  t.obs = { t: 'c', x, y, r: r * 0.55, tree: t };
  t.sprite = makeTreeSprite(t, seed);
  return t;
}

// крона дерева рисуется один раз в отдельный холст
function makeTreeSprite(t, seed) {
  const rnd = mulberry32(seed);
  const r = t.r;
  const size = Math.ceil(r * 3.6 + 24);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2, cy = size / 2;

  const sg = g.createRadialGradient(cx + 7, cy + 7, r * 0.2, cx + 7, cy + 7, r * 1.6);
  sg.addColorStop(0, 'rgba(45, 55, 30, 0.25)');
  sg.addColorStop(1, 'rgba(45, 55, 30, 0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, size, size);

  const pal = TREE_KINDS[t.kind].palette;
  [1, 0.82, 0.6, 0.35].forEach((s, i) => {
    g.fillStyle = pal[i];
    g.beginPath(); g.arc(cx, cy, r * s, 0, Math.PI * 2); g.fill();
  });
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * r * 0.9;
    g.fillStyle = rnd() < 0.5 ? 'rgba(41,68,24,0.8)' : 'rgba(78,112,48,0.8)';
    g.beginPath();
    g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rnd() * 2.5, 0, Math.PI * 2);
    g.fill();
  }
  const hl = g.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 0, cx - r * 0.35, cy - r * 0.35, r * 0.75);
  hl.addColorStop(0, 'rgba(210, 240, 160, 0.45)');
  hl.addColorStop(1, 'rgba(210, 240, 160, 0)');
  g.fillStyle = hl;
  g.beginPath(); g.arc(cx - r * 0.35, cy - r * 0.35, r * 0.75, 0, Math.PI * 2); g.fill();
  return { canvas: c, cx, cy };
}

function heldTool() {
  const st = hotbarItems[selectedSlot];
  const d = st && ITEMS[st.id].tool ? ITEMS[st.id] : null;
  if (!d) return null;
  return (loc === 'mine') === !!d.pick ? d : null;   // кирка работает в шахте, топор — на поверхности
}

function findChopTarget() {
  let best = null, bestD = Infinity;
  const list = loc === 'mine' ? MINE.nodes.filter(n => n.left > 0) : trees;
  for (const t of list) {
    if (loc !== 'mine' && t.state !== 'standing') continue;
    const d = Math.hypot(player.x - t.x, player.y - t.y);
    if (d < t.r + 30 && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

function updateChopping(dt) {
  gameTime += dt;
  if (spinFx.cd > 0) spinFx.cd = Math.max(0, spinFx.cd - dt);
  if (healFx.cd > 0) healFx.cd = Math.max(0, healFx.cd - dt);
  if (spinFx.t >= 0) {
    spinFx.t += dt;
    // 4 удара за каст: в начале и затем каждую четверть вращения
    while (spinFx.hits < 4 && spinFx.t >= spinFx.hits * SPIN_SKILL.dur / 4) { spinFx.hits++; spinHit(); }
    if (spinFx.t >= SPIN_SKILL.dur) spinFx.t = -1;
  }
  chop.swingCD = Math.max(0, chop.swingCD - dt);
  chop.swingT = Math.min(1, chop.swingT + dt / 0.45);
  for (const tr of chop.trails) tr.life -= dt;
  chop.trails = chop.trails.filter(tr => tr.life > 0);

  for (const n of MINE.nodes) if (n.flash > 0) n.flash -= dt;
  if (loc === 'mine') {
    for (const n of MINE.nodes) {
      if (n.left === 0 && gameTime >= n.regrowAt) {
        // жила вырастает заново с новым случайным типом (алмаз не появляется на том же месте)
        const k = rollOreKind(n.x, Math.random());
        n.kind = k.kind; n.hp = n.maxHp = k.hp;
        n.left = 1; n.cracks = []; obstacles.push(n.obs);
      }
    }
  }
  const busy = mouseHeld && !dialogOpen && !inventoryOpen && !furnaceOpen && !cookOpen && !settingsOpen && !profOpen && !chestOpen;
  const tool = heldTool();
  const weapon = heldWeapon();
  const target = (busy && tool) ? findChopTarget() : null;
  const attacking = busy && !target && !!weapon;   // оружие бьёт в сторону курсора в любой момент
  chop.attacking = attacking;
  if (attacking) chop.aimAng = Math.atan2(mouse.y + camera.y - player.y, mouse.x + camera.x - player.x);
  const swinging = (!!target || attacking) && player.stamina >= SWING_COST;
  player.chopping = !!target && swinging;          // при рубке дерева стоим на месте

  if (swinging) {
    if (chop.swingCD <= 0) {
      if (target) swing(target, tool);
      else strikeArc(weapon);
    }
  } else if (!player.sprinting) {
    player.stamina = Math.min(maxStamina(), player.stamina + stRegen() * dt);
  }
  updateStatusBars();
}

function swing(t, tool) {
  chop.swingCD = SWING_INTERVAL;
  chop.swingT = 0;
  player.stamina -= SWING_COST;

  const dx = t.x - player.x, dy = t.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;          // от игрока к дереву
  player.dirX = ux; player.dirY = uy;
  chop.trails.push({ ang: Math.atan2(uy, ux), life: 0.16, max: 0.16 });

  const tCrit = Math.random() < critChance();
  const tDmg = tool.damage * (tCrit ? 2 : 1) * profMult(tool.pick ? 'miner' : 'lumber') * satiatedMul();   // урон растёт от профессии
  t.hp -= tDmg;
  t.flash = 0.12;
  t.lastHit = gameTime;
  t.cracks.push({
    a: Math.random() * Math.PI * 2,
    len: t.r * (0.25 + Math.random() * 0.2),
    ox: (Math.random() - 0.5) * t.r * 0.5,
    oy: (Math.random() - 0.5) * t.r * 0.5
  });
  if (t.cracks.length > 6) t.cracks.shift();

  // щепки летят со стороны игрока
  const ix = t.x - ux * t.r * 0.6, iy = t.y - uy * t.r * 0.6;
  const back = Math.atan2(-uy, -ux);
  for (let i = 0; i < 7; i++) {
    const a = back + (Math.random() - 0.5) * 1.6;
    const sp = 60 + Math.random() * 120;
    particles.push({
      x: ix, y: iy,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.5 + Math.random() * 0.3, max: 0.8,
      size: 2 + Math.random() * 2.5,
      color: ['#c8a46a', '#8a5a2b', '#e6c48a'][i % 3]
    });
  }
  floaters.push({ x: ix, y: iy - 18, text: (tCrit ? 'КРИТ -' : '-') + Math.max(1, Math.round(tDmg)), color: tCrit ? '#ffd166' : '#ff9b8a', t: 0, life: 0.9 });
  playChop();
  if (t.hp <= 0) { if (t.isOre) breakOre(t); else fellTree(t, ux); }
}

function fellTree(t, ux) {
  const xp = TREE_KINDS[t.kind].hp;   // опыт равен прочности дерева (сколько ударов)
  gainXp(xp);
  profGain('lumber', xp);
  t.state = 'falling';
  t.fallT = 0;
  t.fallSign = ux >= 0 ? 1 : -1;   // падает от игрока
}

function spawnLogs(t) {
  for (let i = 0; i < t.logs; i++) {
    logs.push({
      x: t.x + t.fallSign * (t.r * 0.9 + Math.random() * t.r * 0.6),
      y: t.y + (Math.random() - 0.5) * t.r * 1.2,
      bob: Math.random() * 6,
      t: 0
    });
  }
}

function updateTrees(dt) {
  for (const t of trees) {
    if (t.flash > 0) t.flash -= dt;
    if (t.state === 'falling') {
      t.fallT += dt / 0.6;
      if (t.fallT >= 1) {
        t.fallT = 1;
        t.state = 'stump';
        t.regrowAt = gameTime + REGROW_TIME;
        spawnLogs(t);
        playFall();
      }
    } else if (t.state === 'stump' && gameTime >= t.regrowAt) {
      t.state = 'growing';
      t.growStart = gameTime;
      t.hp = t.maxHp;
      t.cracks = [];
    } else if (t.state === 'growing' && gameTime - t.growStart >= 2) {
      t.state = 'standing';
    }
    // коллизия: крона — стоячее дерево, пень — маленький круг, падающее/растущее — проходимо
    if (t.state === 'standing') t.obs.r = t.r * 0.55;
    else if (t.state === 'stump') t.obs.r = 9;
    else t.obs.r = 0;
  }
}

function updatePickups(dt) {
  for (let i = logs.length - 1; i >= 0; i--) {
    const l = logs[i];
    l.t += dt;
    if (Math.hypot(player.x - l.x, player.y - l.y) < 28 && addItem('log')) {
      logs.splice(i, 1);
      floaters.push({ x: l.x, y: l.y - 8, text: '+1 ' + ITEMS.log.name, color: '#f3dfb8', t: 0, life: 1.1 });
    }
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += 700 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function drawTreeEntity(t) {
  if (t.state === 'stump') { drawStump(t.x, t.y); return; }
  const sp = t.sprite;
  ctx.save();
  ctx.translate(t.x, t.y);
  if (t.state === 'falling') {
    const k = t.fallT * t.fallT * (3 - 2 * t.fallT);
    ctx.rotate(t.fallSign * k * 1.45);
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
  } else if (t.state === 'growing') {
    const k = Math.min(1, (gameTime - t.growStart) / 2);
    ctx.globalAlpha = 0.4 + 0.6 * k;
    ctx.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k);
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
  } else {
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
    // трещины от ударов
    ctx.strokeStyle = 'rgba(20, 12, 4, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const c of t.cracks) {
      ctx.moveTo(c.ox, c.oy);
      ctx.lineTo(c.ox + Math.cos(c.a) * c.len, c.oy + Math.sin(c.a) * c.len);
    }
    ctx.stroke();
    if (t.flash > 0) {
      ctx.fillStyle = `rgba(255, 240, 200, ${t.flash * 2})`;
      ctx.beginPath(); ctx.arc(0, 0, t.r * 0.9, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // полоска прочности, пока дерево рубят
  if (t.state === 'standing' && t.hp < t.maxHp && gameTime - t.lastHit < 2.5) {
    const w = 40, x = t.x - w / 2, y = t.y - t.r - 16;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillRect(x, y, w * t.hp / t.maxHp, 5);
  }
}

function drawStump(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(2, 3, 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#7a5530'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#c49a62'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.strokeStyle = '#8a6038'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

function drawGroundItems() {
  for (const l of logs) {
    const bob = Math.sin(l.t * 3 + l.bob) * 1.2;
    ctx.beginPath();
    ctx.ellipse(l.x + 2, l.y + 5, 10, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
    ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(l.x - 8, l.y - 4 + bob, 16, 8);
    ctx.beginPath(); ctx.arc(l.x + 8, l.y + bob, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c89a5c'; ctx.fill();
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// объекты сортируются по y, чтобы перекрытия выглядели правильно
function drawEntities() {
  const list = [];
  for (const t of trees) {
    if (t.x < camera.x - 140 || t.x > camera.x + VW + 140 || t.y < camera.y - 180 || t.y > camera.y + VH + 180) continue;
    list.push({ y: t.y, fn: () => drawTreeEntity(t) });
  }
  if (loc === 'surface') {
    list.push({ y: furnace.y, fn: drawFurnace });
    list.push({ y: lumberjack.y, fn: drawLumberjack });
    if (CAMPFIRE) list.push({ y: CAMPFIRE.y, fn: () => drawCampfire(CAMPFIRE) });
    list.push({ y: blacksmith.y, fn: drawBlacksmith });
  }
  for (const st of TELE_STATUES) if (st.zone === loc) list.push({ y: st.y, fn: () => drawTeleStatue(st) });
  if (loc === 'east' && MAGE_TOWER_E) {
    list.push({ y: MAGE_TOWER_E.y, fn: () => drawMageTower(MAGE_TOWER_E) });
    list.push({ y: MAGE_TOWER_E.y + 1, fn: drawMageTowerHint });
    list.push({ y: MAGE_TOWER_E.y + 2, fn: drawTowerTimer });
  }
  for (const d of decor) list.push({ y: d.y, fn: () => drawDecor(d) });
  if (loc === 'surface') for (const w of wolves) list.push({ y: w.y, fn: () => drawWolf(w) });
  if (loc === 'surface') for (const b of bears) list.push({ y: b.y, fn: () => drawBear(b) });
  if (loc === 'surface' || loc === 'mine') for (const sk of skeletons) if (sk.alive) list.push({ y: sk.y, fn: () => drawSkeleton(sk) });
  for (const m of towerMages()) if (m.alive) list.push({ y: m.y, fn: () => drawSkeleton(m) });
  if (loc === 'tower' && TOWER_INT.room) for (const b of TOWER_INT.bolts) list.push({ y: b.y, fn: () => drawMageBolt(b) });
  if (towerQueen()) list.push({ y: towerQueen().y, fn: () => drawQueen(towerQueen()) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.room.rain) for (const z of TOWER_INT.room.rain) list.push({ y: -1e8, fn: () => drawRainZone(z) });
  for (const sm of towerSummons()) if (sm.alive) list.push({ y: sm.y, fn: () => drawSkeleton(sm) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.room.gate) list.push({ y: TOWER_INT.room.gate.y + TOWER_INT.room.gate.h, fn: () => drawTowerGate(ctx, TOWER_INT.room.gate) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.nodes[TOWER_INT.cur] && TOWER_INT.nodes[TOWER_INT.cur].type === 5) list.push({ y: -1e9, fn: drawBossArenaPulse });
  if (loc === 'east' || loc === 'sandmine') for (const sn of curSnakes()) if (sn.alive) list.push({ y: sn.y, fn: () => drawSnake(sn) });
  if (loc === 'east' && ABANDONED_MINE.x && !SANDMINE.open) list.push({ y: ABANDONED_MINE.mouthY + 2, fn: drawSandMineGate });
  if (loc === 'surface' && BOSS && !BOSS.defeated && BOSS.state !== 'dormant') list.push({ y: BOSS.y, fn: drawBoss });
  if (loc === 'surface' && BOSS && BOSS.defeated) list.push({ y: 1e9, fn: drawBossTimer });
  if (loc === 'sandmine' && !SCORP.defeated && SCORP.state !== 'dormant') list.push({ y: SCORP.y, fn: drawScorpion });
  if (loc === 'sandmine' && SCORP.defeated) list.push({ y: 1e9, fn: drawScorpTimer });
  if (loc === 'surface') for (const v of villagers) list.push({ y: v.y, fn: () => drawVillager(v) });
  if (loc === 'east') for (const v of sandVillagers) list.push({ y: v.y, fn: () => drawVillager(v) });
  if (scarfVisible()) list.push({ y: LOST_SCARF.y, fn: drawScarf });
  for (const b of bushes) list.push({ y: b.y, fn: () => drawBush(b) });
  for (const c of cacti) list.push({ y: c.y, fn: () => drawCactus(c) });
  for (const c of cottons) list.push({ y: c.y, fn: () => drawCotton(c) });
  if (loc === 'mine') for (const n of MINE.nodes) if (n.left > 0) list.push({ y: n.y, fn: () => drawOre(n) });
  list.push({ y: player.y, fn: drawPlayer });
  list.sort((a, b) => a.y - b.y);
  for (const e of list) e.fn();
}

// звуки, сгенерированные процедурно
let audioCtx = null;
function masterOut(ac) {
  if (!masterGain) { masterGain = ac.createGain(); masterGain.gain.value = volume; masterGain.connect(ac.destination); }
  return masterGain;
}
function getAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function noiseBurst(ac, dur, freq, q, gainVal) {
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.value = gainVal;
  src.connect(f); f.connect(g); g.connect(masterOut(ac));
  src.start();
}
function thud(ac, f0, f1, dur, gainVal) {
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gainVal, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g); g.connect(masterOut(ac));
  o.start();
  o.stop(ac.currentTime + dur + 0.02);
}
function playChop() {
  const ac = getAudio(); if (!ac) return;
  noiseBurst(ac, 0.1, 900 + Math.random() * 500, 1.2, 0.5);
  thud(ac, 200, 80, 0.12, 0.25);
}
function playFall() {
  const ac = getAudio(); if (!ac) return;
  noiseBurst(ac, 0.5, 300, 0.8, 0.35);
  thud(ac, 120, 45, 0.4, 0.4);
}

// всплывающее сообщение
let toastTimer = 0;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}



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
    const bgCanvas = loc === 'sandmine' ? SANDMINE.canvas : loc === 'mine' ? MINE.canvas : loc === 'home' ? HOME.canvas : loc === 'tower' ? TOWER_INT.room.canvas : loc === 'east' ? EAST.canvas : terrainCanvas;
    // Поверхность и восточная поляна хранятся в половинном разрешении.
    // Переводим мировые координаты камеры в реальные координаты исходной текстуры.
    const scaledWorld = loc === 'surface' || loc === 'east';
    const srcScaleX = scaledWorld ? bgCanvas.width / WORLD_W : 1;
    const srcScaleY = scaledWorld ? bgCanvas.height / WORLD_H : 1;
    ctx.drawImage(
      bgCanvas,
      x0 * srcScaleX, y0 * srcScaleY,
      (x1 - x0) * srcScaleX, (y1 - y0) * srcScaleY,
      x0, y0, x1 - x0, y1 - y0
    );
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


// Рыбалка: поплавок ждёт поклёвки, подсечка E, затем борьба. Леска натянута, если E удержана;
// рыба тянет рывками. Пока натяжение в зелёной зоне, сила рыбы падает. Перетянул — леска рвётся.
const FISH_PROG_RATE = 0.22;                                                 // скорость прогресса в единицах в секунду, вверх и вниз одинаковая
const FISH_HOOK_WIN = 0.9;                                                  // секунд на подсечку
function bobberSpot() {
  const dx = POND.x - player.x, dy = POND.y - player.y, d = Math.hypot(dx, dy) || 1;
  return { x: player.x + dx / d * 60, y: player.y + dy / d * 60 };   // поплавок на 60 px от игрока в сторону воды
}
function tryFish() {
  if (loc !== 'surface' || !POND) return false;
  if (!inLake(player.x, player.y, 60)) return false;
  if (countOf('fishing_rod') < 1) { toast('Нужна удочка. Сделай её в «Крафт» → «Инструменты»'); return true; }
  if (!fishing.on) {
    const bp = bobberSpot();
    Object.assign(fishing, { on: true, phase: 'wait', t: 0, biteAt: 2 + Math.random() * 3.5, bx: bp.x, by: bp.y });
    toast('Закидываешь удочку…');
    return true;
  }
  if (fishing.phase === 'wait') { toast('Жди поклёвки…'); return true; }
  if (fishing.phase === 'bite') {
    Object.assign(fishing, { phase: 'fight', t: 0, box: 0.1, vel: 0, fish: 0.5, target: 0.5, fishT: 0, prog: 0.3, good: 0, fightT: 0, sp: rollCatch(), pmul: 1, sweepSide: false });
    return true;
  }
  return true;
}
function endFishing(result) {
  fishing.on = false;
  fishing.phase = 'idle';
  if (result === 'catch') {
    const perfect = fishing.good / Math.max(0.01, fishing.fightT) >= 0.75;   // почти всё время леска была в зоне
    const id = fishing.sp ? fishing.sp.id : 'iron_ingot';
    const isFish = FISH_IDS.has(id);
    let got = 0;
    const wts = [];
    for (let i = 0; i < (isFish && perfect ? 2 : 1); i++) {
      const w = isFish ? rollFishWeight(id) : 0;
      if (!addItem(id, 1, isFish ? { w } : undefined)) break;
      got++; wts.push(w);
      if (isFish) { const rec = fishStats[id] || (fishStats[id] = { n: 0, best: 0 }); rec.n++; rec.best = Math.max(rec.best, w); }
    }
    if (got) {
      const wtxt = isFish ? ' · ' + wts.map(fmtWeight).join(', ') : '';
      floaters.push({ x: player.x, y: player.y - 30, text: (isFish && perfect ? 'Идеально! ' : '') + '+' + got + ' ' + ITEMS[id].name + wtxt, color: '#9fd0ff', t: 0, life: 1.6 });
      const catchXp = got * (FISH_XP[id] || 12) + (isFish && perfect ? 6 : 0);
      profGain('fisher', catchXp);
      gainXp(catchXp);
      gainXp(got * (isFish && perfect ? 10 : 6));
    } else {
      toast('Рюкзак полон');
    }
  } else if (result === 'break') {
    toast('Леска порвалась');
    profGain('fisher', 4);
  } else if (result === 'miss') {
    toast('Рыба сорвалась');
    profGain('fisher', 3);
  } else {
    toast('Не успел подсечь, рыба ушла');
    profGain('fisher', 2);
  }
  saveGame();
}
// Борьба как в Stardew Valley: ловушка (зелёная) поднимается, пока удержана E, и падает, когда отпустили.
// Рыба плавает внутри полосы сама. Пока рыба в ловушке, прогресс растёт, иначе падает.
// прокачка рыбалки: 3 очка за каждый новый уровень рыбалки, каждый навык до 10
const FISH_SKILLS = [
  { key: 'trap',  name: 'Мастерство', desc: 'больше размер ловушки' },
  { key: 'luck',  name: 'Удача',      desc: 'больше шансов поймать редкую рыбу' },
  { key: 'calm',  name: 'Усмирение',  desc: 'рыба становится медленней и послушней' },
  { key: 'heavy', name: 'Глубина',    desc: 'больше шанс выловить тяжелую рыбу' },
];
const FISH_SKILL_MAX = 40;   // 147 очков на 50 уровне: все очки можно потратить
const FISH_POINTS_PER_LVL = 3;
const fishSkills = { trap: 0, luck: 0, calm: 0, heavy: 0 };
function fishPointsTotal() { return FISH_POINTS_PER_LVL * (prof.fisher.lvl - 1); }
function fishPointsFree() { return fishPointsTotal() - Object.values(fishSkills).reduce((n, v) => n + v, 0); }
function spendFishPoint(key) {
  if (fishPointsFree() <= 0 || fishSkills[key] >= FISH_SKILL_MAX) return;
  fishSkills[key]++;
  saveGame();
  renderFishDex();
}
function fishBoxH() { return Math.min(0.6, 0.2 + 0.01 * fishSkills.trap); }   // высота ловушки: только от очков Мастерства
function updateFight(dt) {
  const f = fishing;
  const holding = keys.has(binds.interact);
  f.fightT += dt;
  f.vel = clamp(f.vel + (holding ? 3.0 : -2.2) * dt - (f.sp.pull || 0) * dt, -1.0, 1.0);
  const h = fishBoxH();
  f.box += f.vel * dt;
  if (f.box <= 0) { f.box = 0; f.vel = 0; }
  if (f.box >= 1 - h) { f.box = 1 - h; f.vel = 0; }
  f.fishT -= dt;
  if (f.fishT <= 0) {   // рыба выбирает новую точку по своей манере и плывёт к ней
    const nx = nextFishTarget(f, f.sp.pattern);
    f.target = nx.target; f.fishT = nx.hold; f.pmul = nx.mul;
  }
  const calmK = Math.max(0.5, 1 - 0.01 * fishSkills.calm);   // каждое очко Усмирения −1% скорости рыбы, не ниже половины
  const pm = 1 + ((f.pmul || 1) - 1) * calmK;
  const speed = fishSpeed() * (f.sp.speed || 1) * calmK * pm;
  f.fish += (f.target - f.fish) * Math.min(1, speed * dt);
  const inside = f.fish >= f.box && f.fish <= f.box + h;
  // прогресс растёт и падает с одинаковой скоростью
  if (inside) f.good += dt;
  f.prog += (inside ? 1 : -1) * FISH_PROG_RATE * dt;
  f.prog = clamp(f.prog, 0, 1);
  if (f.prog >= 1) endFishing('catch');
  else if (f.prog <= 0) endFishing('miss');
  else if (f.fightT > 40) endFishing('miss');
}
function updateFishing(dt) {
  if (!fishing.on) return;
  if (!POND || loc !== 'surface' || !inLake(player.x, player.y, 110)) {
    fishing.on = false;
    fishing.phase = 'idle';
    toast('Рыбалка прервана');
    return;
  }
  fishing.t += dt;
  if (fishing.phase === 'wait' && fishing.t >= fishing.biteAt) {
    Object.assign(fishing, { phase: 'bite', t: 0 });
  } else if (fishing.phase === 'bite' && fishing.t > FISH_HOOK_WIN) {
    endFishing('lost');
  } else if (fishing.phase === 'fight') {
    updateFight(dt);
  }
}
function drawBobber() {
  const t = fishing.t;
  const dip = fishing.phase === 'bite' ? 4 + Math.sin(t * 40) * 2 : fishing.phase === 'fight' ? 2 : 0;
  ctx.save();
  ctx.strokeStyle = 'rgba(220, 235, 245, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y - 14);
  ctx.lineTo(fishing.bx, fishing.by + dip);
  ctx.stroke();
  const ph = (t * 0.6) % 1;
  ctx.strokeStyle = `rgba(220, 240, 255, ${0.35 * (1 - ph)})`;
  ctx.beginPath();
  ctx.ellipse(fishing.bx, fishing.by, 6 + ph * 18, 3 + ph * 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8462b';
  ctx.beginPath(); ctx.arc(fishing.bx, fishing.by + dip, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath(); ctx.arc(fishing.bx, fishing.by + dip + 4, 2.4, 0, Math.PI * 2); ctx.fill();
  if (fishing.phase === 'bite') {
    ctx.fillStyle = '#ff4d4d';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', fishing.bx, fishing.by - 14);
  }
  ctx.restore();
}

// ---------- Виды рыб и улов: 10 видов с разным движением и шансом, иногда вместо рыбы слиток ----------
// pattern: как рыба выбирает точку в полосе (steady, dart, slow, sweep, edge, center, jitter, teleport)
// speed — множитель скорости рыбы; pull — сила, с которой рыба тянет ловушку вниз
const FISH_CATCH = [
  { id: 'fish_perch',      weight: 14,  pattern: 'steady',   speed: 1,   pull: 0 },
  { id: 'fish_pike',       weight: 7,   pattern: 'dart',     speed: 1,   pull: 0 },
  { id: 'fish_carp',       weight: 10,  pattern: 'slow',     speed: 1,   pull: 0 },
  { id: 'fish_eel',        weight: 6,   pattern: 'sweep',    speed: 1,   pull: 0 },
  { id: 'fish_trout',      weight: 8,   pattern: 'jitter',   speed: 1,   pull: 0 },
  { id: 'fish_catfish',    weight: 4,   pattern: 'slow',     speed: 0.8, pull: 0.45 },
  { id: 'fish_sturgeon',   weight: 2,   pattern: 'center',   speed: 0.7, pull: 0.6 },
  { id: 'fish_bream',      weight: 9,   pattern: 'center',   speed: 1,   pull: 0 },
  { id: 'fish_ruff',       weight: 7,   pattern: 'edge',     speed: 1.2, pull: 0 },
  { id: 'fish_goldcrucian',weight: 2,   pattern: 'teleport', speed: 1,   pull: 0 },
  { id: 'iron_ingot',      weight: 4,   pattern: 'slow',     speed: 0.6, pull: 0.3 },
  { id: 'gold_ingot',      weight: 1,   pattern: 'slow',     speed: 0.6, pull: 0.5 },
];
const FISH_CATCH_IDS = ['fish_perch', 'fish_pike', 'fish_carp', 'fish_eel', 'fish_trout', 'fish_catfish', 'fish_sturgeon', 'fish_bream', 'fish_ruff', 'fish_goldcrucian'];
// опыт за одну пойманную рыбу (и профессии рыбалки, и персонажу): чем редче вид, тем больше
const FISH_XP = {
  fish_perch: 20, fish_pike: 30, fish_carp: 40, fish_eel: 40, fish_trout: 40,
  fish_catfish: 70, fish_sturgeon: 120, fish_bream: 50, fish_ruff: 30, fish_goldcrucian: 200,
  iron_ingot: 60, gold_ingot: 250,
};
const FISH_IDS = new Set(FISH_CATCH.map(c => c.id).filter(id => id.startsWith('fish_')));
const FISH_NEW = {
  fish_perch:       { name: 'Окунь',          rarity: 'Обычный', body: '#b8a25a', fin: '#6b5a22', stripes: true, value: 20,  wmin: 150,   wmax: 900,
                      desc: 'Полосатый хищник с колючими плавниками. Держится стаями у коряг, плывёт ровно и резко сворачивает, почуяв приманку.' },
  fish_pike:        { name: 'Сом',           rarity: 'Обычный', body: '#7d8f5a', fin: '#3e4d2a', value: 25,  wmin: 800,   wmax: 6000,
                      desc: 'Массивный сом с усами-барбелями. Бьёт короткими рывками и после каждого замирает: ловите момент, когда он остановился.' },
  fish_carp:        { name: 'Летающая рыба',           rarity: 'Обычный', body: '#c08a4a', fin: '#6b4a22', value: 20,  wmin: 1500,  wmax: 9000,
                      desc: 'Серебристая рыба с широкими крыльями-плавниками. Парит медленно и плавно, но тянет леску долго и упорно.' },
  fish_eel:         { name: 'Тунец',          rarity: 'Обычный', body: '#3e4a3a', fin: '#1e261c', value: 30, wmin: 300,   wmax: 2500,
                      desc: 'Быстрый торпедообразный хищник. Метается от края до края, поэтому леску нужно вести за ним.' },
  fish_trout:       { name: 'Рыба меч',         rarity: 'Обычный', body: '#9bb0c9', fin: '#4f6780', spots: true, value: 30, wmin: 200, wmax: 1500,
                      desc: 'С длинным мечом-клювом и высоким спинным плавником. Нервно дрожит на месте, но далеко не уплывает.' },
  fish_catfish:     { name: 'Акула',            rarity: 'Редкий',  body: '#5a5a52', fin: '#2c2c28', value: 40, wmin: 3000,  wmax: 18000,
                      desc: 'Хищница с высоким плавником и серой спиной. Тянет леску вниз, поэтому держать ловушку в зелёной зоне тяжело.' },
  fish_sturgeon:    { name: 'Психоделическая рыба-лягушка',          rarity: 'Редкий',  body: '#8c8a86', fin: '#4a4a46', value: 60, wmin: 8000,  wmax: 35000,
                      desc: 'Пёстрая рыба с выпученными глазами и яркими пятнами. Держится в центре и сильно тянет вниз: нужна выносливость.' },
  fish_bream:       { name: 'Глубоководный дракон',            rarity: 'Обычный', body: '#b9a88a', fin: '#6e6250', value: 35,  wmin: 400,   wmax: 2200,
                      desc: 'Тёмный глубоководный хищник с шипами и светящимися огоньками. Держится в середине полосы и плавно ходит туда-сюда.' },
  fish_ruff:        { name: 'Мегаладон',            rarity: 'Обычный', body: '#8a7a5a', fin: '#4a3e2a', value: 50,  wmin: 30,    wmax: 250,
                      desc: 'Гигантская древняя акула с огромной пастью. Жмётся к краям полосы, поэтому ловушку держите у кромки.' },
  fish_goldcrucian: { name: 'Чёрный пожиратель', rarity: 'Редкий',  body: '#f0c040', fin: '#b07e10', value: 200, wmin: 80,    wmax: 600,
                      desc: 'Редкий хищник с красными глазами. Резко телепортируется по всей полосе: удержать почти невозможно, но ловить стоит.' },
};
function rollFishWeight(id) {
  const f = FISH_NEW[id];
  if (!f) return 0;
  const r = Math.pow(Math.random(), 2);   // лёгкие рыбы попадаются чаще
  return Math.round(f.wmin + (f.wmax - f.wmin) * r);
}
function fmtWeight(g) {
  return g < 1000 ? `${g} г` : `${(g / 1000).toFixed(1).replace('.', ',')} кг`;
}
ITEMS.fish_any = { rarity: 'Обычный', name: 'Любая рыба', stack: false, desc: 'Рыба из озера.' };
const S = '#2b2b2b';
const FISH_ART = {
  fish_perch: `<svg viewBox="0 0 48 48"><path d="M8 24 Q18 12 30 24 Q18 36 8 24 Z" fill="#b8a25a" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 L42 14 L40 24 L42 34 Z" fill="#6b5a22" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><path d="M14 16 Q19 10 25 15" fill="none" stroke="#c4372b" stroke-width="2.2" stroke-linecap="round"/><path d="M17 17 V31 M22 15 V33 M27 17 V31" stroke="#3a3014" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="13" cy="22" r="2" fill="#1b1b1b"/></svg>`,
  fish_pike: `<svg viewBox="0 0 48 48"><path d="M7 25 L2 29 M7 22 L2 19" stroke="#c9d3b0" stroke-width="1.6" stroke-linecap="round"/><path d="M6 24 Q8 15 20 16 Q32 17 36 24 Q32 31 20 31 Q8 32 6 24 Z" fill="#7d8f5a" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M36 24 L45 16 L43 24 L45 32 Z" fill="#3e4d2a" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><path d="M19 16 L22 11 L27 17" fill="#3e4d2a" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="24" cy="25" r="1.8" fill="#3e4d2a"/><circle cx="29" cy="22" r="1.5" fill="#3e4d2a"/><circle cx="20" cy="28" r="1.4" fill="#3e4d2a"/><circle cx="13" cy="22" r="2" fill="#1b1b1b"/></svg>`,
  fish_carp: `<svg viewBox="0 0 48 48"><path d="M18 22 Q22 6 42 6 Q32 15 27 22 Z" fill="#e6f2ff" stroke="${S}" stroke-width="1.3" stroke-linejoin="round"/><path d="M18 26 Q24 36 40 40 Q30 32 27 26 Z" fill="#9fc3e0" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 24 Q14 16 28 22 Q36 24 30 26 Q14 32 6 24 Z" fill="#8fb6d6" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 L44 16 L41 24 L44 32 Z" fill="#4f7aa0" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="13" cy="22" r="2" fill="#1b1b1b"/></svg>`,
  fish_eel: `<svg viewBox="0 0 48 48"><path d="M4 24 Q12 16 26 19 Q34 20 38 24 Q34 28 26 29 Q12 32 4 24 Z" fill="#3e4a3a" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M38 24 L46 16 Q42 24 46 32 Z" fill="#1e261c" stroke="${S}" stroke-width="1.3" stroke-linejoin="round"/><path d="M26 19 L28 15 L31 19 M31 20 L33 16 L35 20" fill="#1e261c" stroke="${S}" stroke-width="1"/><path d="M8 26 Q18 29 30 27" fill="none" stroke="#8fa37f" stroke-width="1.2" stroke-linecap="round"/><circle cx="11" cy="22" r="2" fill="#1b1b1b"/></svg>`,
  fish_trout: `<svg viewBox="0 0 48 48"><path d="M2 24 L16 21 L16 27 Z" fill="#c9d6e6" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><path d="M14 24 Q22 17 34 22 Q40 24 36 26 Q28 32 14 26 Z" fill="#9bb0c9" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M22 18 L27 8 L31 19 Z" fill="#4f6780" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><path d="M34 24 L44 16 L42 24 L44 32 Z" fill="#4f6780" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="19" cy="24" r="1.3" fill="#2a3a4c"/><circle cx="25" cy="27" r="1.3" fill="#2a3a4c"/><circle cx="29" cy="23" r="1.3" fill="#2a3a4c"/><circle cx="16" cy="22" r="1.9" fill="#1b1b1b"/></svg>`,
  fish_catfish: `<svg viewBox="0 0 48 48"><path d="M3 26 Q12 17 26 18 Q34 19 38 24 Q34 31 24 31 Q12 32 3 26 Z" fill="#5a5a52" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 Q20 34 36 26 Q30 31 22 31 Q12 31 8 28 Z" fill="#e9e6dc"/><path d="M22 18 L28 7 L32 19 Z" fill="#2c2c28" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><path d="M38 24 L47 14 L44 24 L47 34 Z" fill="#2c2c28" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><path d="M17 22 L17 27 M20 22 L20 27 M23 22 L23 27" stroke="${S}" stroke-width="1" stroke-linecap="round"/><path d="M11 26 L16 30 M10 24 L15 22" stroke="#e9e6dc" stroke-width="1.2" stroke-linecap="round"/><circle cx="10" cy="22" r="2" fill="#1b1b1b"/></svg>`,
  fish_sturgeon: `<svg viewBox="0 0 48 48"><path d="M40 24 L46 18 L45 30 Z" fill="#c74bb8" stroke="${S}" stroke-width="1.2" stroke-linejoin="round"/><ellipse cx="23" cy="25" rx="16" ry="12" fill="#8c58d6" stroke="${S}" stroke-width="1.5"/><ellipse cx="23" cy="21" rx="12" ry="7" fill="#42c3c9" opacity="0.55"/><circle cx="14" cy="28" r="2.4" fill="#ffd34d"/><circle cx="22" cy="31" r="2.2" fill="#ff5fa2"/><circle cx="30" cy="27" r="2.4" fill="#7dff8a"/><circle cx="26" cy="20" r="1.8" fill="#ffd34d"/><circle cx="18" cy="21" r="1.5" fill="#ff5fa2"/><circle cx="11" cy="16" r="4.6" fill="#f4f4f4" stroke="${S}" stroke-width="1.2"/><circle cx="20" cy="15" r="4.6" fill="#f4f4f4" stroke="${S}" stroke-width="1.2"/><circle cx="10" cy="17" r="2" fill="#1b1b1b"/><circle cx="21" cy="16" r="2" fill="#1b1b1b"/></svg>`,
  fish_bream: `<svg viewBox="0 0 48 48"><path d="M10 20 Q9 12 6 9" fill="none" stroke="${S}" stroke-width="1.2" stroke-linecap="round"/><circle cx="6" cy="8" r="2.2" fill="#7CFFB2" stroke="${S}" stroke-width="0.8"/><path d="M6 26 Q14 14 30 20 Q38 22 38 25 Q30 33 14 31 Q8 29 6 26 Z" fill="#2a1f3d" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 18 L16 12 L19 18 M20 18 L23 12 L25 18 M26 19 L29 13 L31 19" fill="#3d2d55" stroke="${S}" stroke-width="1" stroke-linejoin="round"/><path d="M34 26 L40 21 L40 31 Z" fill="#3d2d55" stroke="${S}" stroke-width="1.3" stroke-linejoin="round"/><circle cx="18" cy="25" r="1.2" fill="#7CFFB2"/><circle cx="24" cy="27" r="1.2" fill="#7CFFB2"/><circle cx="28" cy="24" r="1" fill="#7CFFB2"/><path d="M6 27 L9 29 L6 30 L9 31 L7 32" fill="#f4f4f4" stroke="${S}" stroke-width="0.6"/><circle cx="12" cy="22" r="2" fill="#7CFFB2"/></svg>`,
  fish_ruff: `<svg viewBox="0 0 48 48"><path d="M2 24 Q6 12 24 13 Q38 15 42 24 Q38 33 24 35 Q8 36 2 24 Z" fill="#4a5260" stroke="${S}" stroke-width="1.5" stroke-linejoin="round"/><path d="M2 24 L14 20 L14 28 Z" fill="#e9e6dc" stroke="${S}" stroke-width="1"/><path d="M4 22 L9 24 L4 26 M6 27 L11 25 L8 29" fill="#e9e6dc"/><path d="M14 27 L19 22 L19 30 Z M19 27 L24 22 L24 30 Z" fill="#fff" stroke="${S}" stroke-width="0.6"/><path d="M26 16 L30 10 L34 16 Z" fill="#3a404c" stroke="${S}" stroke-width="1.1" stroke-linejoin="round"/><path d="M36 24 L46 14 L44 24 L46 34 Z" fill="#3a404c" stroke="${S}" stroke-width="1.4" stroke-linejoin="round"/><path d="M26 29 Q32 30 36 28" fill="none" stroke="#8a93a3" stroke-width="1"/><circle cx="11" cy="20" r="1.8" fill="#1b1b1b"/></svg>`,
  fish_goldcrucian: `<svg viewBox="0 0 48 48"><circle cx="13" cy="22" r="5.5" fill="#ff3b30" opacity="0.35"/><path d="M6 24 Q14 14 30 20 Q38 24 30 28 Q14 34 6 24 Z" fill="#141414" stroke="#7a2bd6" stroke-width="1.6" stroke-linejoin="round"/><path d="M18 18 L22 9 L26 18 L30 11 L32 19 Z" fill="#1f1f1f" stroke="#7a2bd6" stroke-width="1.1" stroke-linejoin="round"/><path d="M30 24 L44 15 L40 24 L44 33 Z" fill="#1f1f1f" stroke="#7a2bd6" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 25 L11 28 L13 25 L16 28 L18 25" fill="#f4f4f4" stroke="${S}" stroke-width="0.6"/><circle cx="13" cy="21" r="2.6" fill="#ff3b30"/><circle cx="13" cy="21" r="1" fill="#1b1b1b"/></svg>`,
};

function fishIconSvg(f) {
  const stripes = f.stripes ? '<path d="M17 17 V31 M22 15 V33 M27 17 V31" stroke="#3a3014" stroke-width="1.6" fill="none" stroke-linecap="round"/>' : '';
  const spots = f.spots ? '<circle cx="18" cy="20" r="1.4" fill="#2a3a4c"/><circle cx="22" cy="27" r="1.4" fill="#2a3a4c"/><circle cx="26" cy="21" r="1.4" fill="#2a3a4c"/>' : '';
  return `<svg viewBox="0 0 48 48"><path d="M8 24 Q18 12 30 24 Q18 36 8 24 Z" fill="${f.body}" stroke="#2b2b2b" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 L42 14 L40 24 L42 34 Z" fill="${f.fin}" stroke="#2b2b2b" stroke-width="1.4" stroke-linejoin="round"/>${stripes}${spots}<circle cx="13" cy="22" r="2" fill="#1b1b1b"/></svg>`;
}
for (const id in FISH_NEW) {
  const f = FISH_NEW[id];
  ICON[id] = FISH_ART[id] || fishIconSvg(f);
  ITEMS[id] = { rarity: f.rarity, name: f.name, stack: false, desc: '' };   // в инвентаре только вес; характер — в справочнике рыбалки   // каждая рыба — отдельный слот со своим весом
  ICON.fish_any = ICON.fish_perch;
  ITEM_VALUE[id] = f.value;
}
// отдельный текст для слитков, которые могут попасться на крючок
ITEM_VALUE.iron_ingot = ITEM_VALUE.iron_ingot || 15;
ITEM_VALUE.gold_ingot = ITEM_VALUE.gold_ingot || 40;
// выбор того, что попалось: по весам из FISH_CATCH
const FISH_HEAVY_IDS = new Set(['fish_carp', 'fish_pike', 'fish_catfish', 'fish_sturgeon', 'iron_ingot', 'gold_ingot']);
const FISH_RARE_IDS = new Set(['fish_catfish', 'fish_sturgeon', 'fish_goldcrucian', 'gold_ingot']);
// слитки падают с постоянным шансом, от уровня рыбалки не зависят
const INGOT_CHANCE = { iron_ingot: 0.03, gold_ingot: 0.002 };
// главная рыба по уровню: 1–4 ур. — 1 окунь, 5–9 — 2 щука, 10–14 — 3 карп, ..., 45–50 — 10 золотой карась
function fishDominant(L) { return Math.min(10, Math.floor(L / 5) + 1); }
// главная рыба зависит от очков Удачи: 0 очков — окунь, 40 очков (максимум) — золотой карась
function luckLevel() { return fishSkills.luck * 50 / FISH_SKILL_MAX; }
// вес вида: главная рыба — 1, соседние по номеру реже (exp(−|номер − главная|)); главная рыба зависит от Удачи
function fishW(id) {
  const idx = FISH_CATCH_IDS.indexOf(id) + 1;
  let w = Math.exp(-Math.abs(idx - fishDominant(luckLevel())));
  if (FISH_HEAVY_IDS.has(id)) w *= 1 + 0.05 * fishSkills.heavy;
  if (FISH_RARE_IDS.has(id)) w *= 1 + 0.04 * fishSkills.luck;
  return w;
}
function ingotProb(id) { return INGOT_CHANCE[id] * (FISH_HEAVY_IDS.has(id) ? 1 + 0.05 * fishSkills.heavy : 1); }
function fishProb(c) {
  if (INGOT_CHANCE[c.id] !== undefined) return ingotProb(c.id);
  const ingotTotal = Object.keys(INGOT_CHANCE).reduce((n, id) => n + ingotProb(id), 0);
  const sum = FISH_CATCH_IDS.reduce((n, id) => n + fishW(id), 0);
  return (1 - ingotTotal) * fishW(c.id) / sum;
}
function rollCatch() {
  let r = Math.random();
  for (const id of Object.keys(INGOT_CHANCE)) {
    const p = ingotProb(id);
    if (r < p) return FISH_CATCH.find(c => c.id === id);
    r -= p;
  }
  const sum = FISH_CATCH_IDS.reduce((n, id) => n + fishW(id), 0);
  let x = Math.random() * sum;
  for (const id of FISH_CATCH_IDS) { x -= fishW(id); if (x < 0) return FISH_CATCH.find(c => c.id === id); }
  return FISH_CATCH.find(c => c.id === FISH_CATCH_IDS[0]);
}
// следующая точка для рыбы по её манере плавания: { target, hold, mul }
function nextFishTarget(f, pat) {
  const rnd = Math.random();
  switch (pat) {
    case 'dart':     return { target: rnd, hold: 0.25 + Math.random() * 0.35, mul: 3.0 };
    case 'slow':     return { target: rnd, hold: 2 + Math.random() * 1.5, mul: 0.5 };
    case 'sweep':    f.sweepSide = !f.sweepSide;
                     return { target: f.sweepSide ? 0.04 + rnd * 0.1 : 0.86 + rnd * 0.1, hold: 0.9 + Math.random() * 0.4, mul: 1.8 };
    case 'edge':     return { target: rnd < 0.5 ? Math.random() * 0.18 : 0.82 + Math.random() * 0.18, hold: 0.8 + Math.random() * 0.8, mul: 1 };
    case 'center':   return { target: 0.5 + (rnd - 0.5) * 0.36, hold: 0.6 + Math.random() * 0.6, mul: 1 };
    case 'jitter':   return { target: clamp(f.fish + (rnd - 0.5) * 0.16, 0, 1), hold: 0.12 + Math.random() * 0.1, mul: 2.5 };
    case 'teleport': return { target: rnd, hold: 1.6 + Math.random() * 1.4, mul: 8 };
    default:         return { target: rnd, hold: 0.9 + Math.random() * 1.6, mul: 1 };   // steady
  }
}
let fishPanel = null;
// мини-игра: по центру экрана, шкала горизонтальная. Ловушка (зелёная) ездит слева направо, рыба внутри неё — прогресс растёт.
function ensureFishPanel() {
  if (fishPanel) return fishPanel;
  fishPanel = document.createElement('div');
  fishPanel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(540px,92vw);padding:14px 18px 14px;box-sizing:border-box;background:var(--panel-bg);border:1px solid var(--panel-border);border-radius:6px;box-shadow:var(--panel-shadow);display:none;z-index:50;pointer-events:none;text-align:center;';
  fishPanel.innerHTML =
    '<div style="font:600 11px var(--font);letter-spacing:1px;text-transform:uppercase;color:#9fc7e6;margin-bottom:6px;">Рыба на крючке</div>'
    + '<div id="fpMsg" style="font:600 15px var(--font);color:#cfe9ff;margin-bottom:12px;"></div>'
    + '<div style="position:relative;height:40px;border-radius:6px;overflow:hidden;border:1px solid #2c4a5c;background:linear-gradient(90deg,#24506a 0%,#183a50 55%,#10283a 100%);box-shadow:inset 0 2px 8px rgba(0,0,0,0.5);">'
    +   '<div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,0.05) 0 1px,transparent 1px 14px);"></div>'
    +   '<div id="fpBox" style="position:absolute;top:0;bottom:0;left:0;width:20%;transition:left 0.12s linear, width 0.12s linear;border-left:2px solid #cbf7d3;border-right:2px solid #cbf7d3;background:linear-gradient(90deg,rgba(160,235,170,0.95),rgba(56,140,76,0.9));box-shadow:0 0 10px rgba(160,235,170,0.55), inset 0 0 6px rgba(255,255,255,0.35);"></div>'
    +   '<div id="fpFish" style="position:absolute;top:50%;left:50%;transition:left 0.12s linear;margin-left:-12px;margin-top:-7px;width:24px;height:14px;">' + '<svg viewBox="0 0 24 14" width="24" height="14" style="display:block;overflow:visible;"><path d="M2 7 Q8 0 15 4 L23 1 L20 7 L23 13 L15 10 Q8 14 2 7 Z" fill="#ffb347" stroke="#7a4a12" stroke-width="0.8"/><circle cx="7" cy="6" r="1.2" fill="#2a1a08"/></svg>' + '</div>'
    + '</div>'
    + '<div style="position:relative;height:12px;margin-top:12px;border-radius:6px;overflow:hidden;background:#2a2f36;border:1px solid #4a5560;"><div id="fpProg" style="position:absolute;top:0;bottom:0;left:0;width:0;transition:width 0.25s linear;background:linear-gradient(90deg,#ff8a5c,#ffd166);box-shadow:0 0 6px rgba(255,209,102,0.6);"></div></div>'
    + '<div id="fpPct" style="font:600 12px var(--font);color:#ffd166;margin-top:6px;">0%</div>';
  document.body.appendChild(fishPanel);
  return fishPanel;
}
function updateFishUI() {
  const ui = document.getElementById('fishUI');
  if (!ui) return;
  const fighting = fishing.on && fishing.phase === 'fight';
  ui.classList.toggle('hidden', !fishing.on || fighting);
  const panel = ensureFishPanel();
  panel.style.display = fighting ? 'block' : 'none';
  if (!fishing.on) return;
  const msg = document.getElementById('fishMsg');
  document.getElementById('fishBar').classList.add('hidden');
  const msgs = { wait: 'Ждём поклёвки…', bite: `Клюёт! Жми ${keyName(binds.interact)}` };
  msg.textContent = msgs[fishing.phase] || '';
  if (fighting) {
    const h = fishBoxH();
    const onHook = fishing.sp ? ITEMS[fishing.sp.id].name : 'Рыба';
    document.getElementById('fpMsg').textContent = `${onHook} на крючке: держи ${keyName(binds.interact)}, чтобы поднять ловушку`;
    const box = document.getElementById('fpBox'), fish = document.getElementById('fpFish');
    box.style.width = (h * 100) + '%';
    box.style.left = (fishing.box * 100) + '%';
    fish.style.left = (fishing.fish * 100) + '%';
    fish.style.transform = 'scaleX(' + (fishing.target >= fishing.fish ? -1 : 1) + ')';   // голова смотрит в сторону движения
    const pct = Math.round(fishing.prog * 100);
    document.getElementById('fpProg').style.width = pct + '%';
    document.getElementById('fpPct').textContent = pct + '%';
  }
}

// ---------- Уведомления: опыт над персонажем, уровни и значок очков ----------
let bannerT = 0;
function showBanner(title, sub) {
  const el = document.getElementById('banner');
  el.innerHTML = `<div class="ban-title">${title}</div>${sub ? `<div class="ban-sub">${sub}</div>` : ''}`;
  el.classList.add('show');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => el.classList.remove('show'), 2600);
}
function updateStatBadge() {
  const n = freePoints();
  const el = document.getElementById('statBadge');
  if (!el) return;
  el.textContent = n > 0 ? n : '';
  el.classList.toggle('hidden', n <= 0);
}

// ---------- Настройки ----------
let settingsOpen = false;
let settingsStep = 'main';   // 'main' или 'confirm' (подтверждение сброса)
let resumeEast = null;        // позиция на поляне, если игра закрыта там
let saveBlocked = false;      // загрузка не удалась — не перезаписываем сохранение частичным состоянием
let resetting = false;       // во время сброса сохранение отключено, иначе игра запишет старые данные обратно
function renderSettings() {
  const box = document.getElementById('settings');
  if (settingsStep === 'admin') { renderAdmin(); return; }
  box.classList.remove('admin');
  if (settingsStep === 'sound') { renderSound(); return; }
  if (settingsStep === 'controls') { renderControls(); return; }
  if (settingsStep === 'confirm') {
    box.innerHTML = `
      <div class="set-head"><div class="set-title">Сбросить прогресс?</div><button class="inv-close" id="setClose">✕</button></div>
      <p class="set-text">Будет удалено всё: уровень, очки, инвентарь, монеты, квесты и изменения в мире. Отменить это нельзя.</p>
      <div class="set-row">
        <button class="set-btn" id="setCancel">Отмена</button>
        <button class="set-btn danger" id="setConfirm">Сбросить</button>
      </div>`;
    document.getElementById('setCancel').onclick = () => { settingsStep = 'main'; renderSettings(); };
    document.getElementById('setConfirm').onclick = resetProgress;
  } else {
    box.innerHTML = `
      <div class="set-head"><div class="set-title">Настройки</div><button class="inv-close" id="setClose">✕</button></div>
      <div class="set-menu">
        <button class="set-item" id="setSound"><span class="set-item-ico">🔊</span><span class="set-item-txt"><b>Звук</b><span>Громкость игры</span></span><span class="set-item-arrow">›</span></button>
        <button class="set-item" id="setControls"><span class="set-item-ico">⌨</span><span class="set-item-txt"><b>Управление</b><span>Клавиши движения и действий</span></span><span class="set-item-arrow">›</span></button>
        <button class="set-item" id="setAdmin"><span class="set-item-ico">🛠</span><span class="set-item-txt"><b>Админ-панель</b><span>Предметы, опыт, квесты</span></span><span class="set-item-arrow">›</span></button>
        <button class="set-item danger" id="setReset"><span class="set-item-ico">⚠</span><span class="set-item-txt"><b>Сбросить прогресс</b><span>Удалить всё и начать заново</span></span><span class="set-item-arrow">›</span></button>
      </div>`;
    document.getElementById('setReset').onclick = () => { settingsStep = 'confirm'; renderSettings(); };
    document.getElementById('setAdmin').onclick = () => { settingsStep = 'admin'; adminTab = 'items'; renderSettings(); };
    document.getElementById('setSound').onclick = () => { settingsStep = 'sound'; renderSettings(); };
    document.getElementById('setControls').onclick = () => { settingsStep = 'controls'; renderSettings(); };
  }
  document.getElementById('setClose').onclick = closeSettings;
}
function renderSound() {
  const box = document.getElementById('settings');
  box.classList.remove('admin');
  const pct = Math.round(volume * 100);
  box.innerHTML = `
    <div class="set-head"><button class="set-btn set-back" id="setBack">‹ Назад</button><div class="set-title">Звук</div><button class="inv-close" id="setClose">✕</button></div>
    <div class="set-card">
      <div class="set-card-title">Громкость звуков</div>
      <div class="vol-row"><input type="range" id="setVol" min="0" max="100" step="1" value="${pct}"><span class="vol-val" id="volVal">${pct}%</span></div>
      <p class="set-note">Удары, падение дерева, крафт и остальные звуки игры.</p>
    </div>`;
  document.getElementById('setVol').oninput = e => {
    volume = Number(e.target.value) / 100;
    if (masterGain) masterGain.gain.value = volume;
    document.getElementById('volVal').textContent = e.target.value + '%';
    saveSettings();
  };
  document.getElementById('setBack').onclick = () => { settingsStep = 'main'; renderSettings(); };
  document.getElementById('setClose').onclick = closeSettings;
}
function renderControls() {
  const box = document.getElementById('settings');
  box.classList.remove('admin');
  const rows = Object.keys(DEFAULT_BINDS).map(a => `
    <div class="bind-row"><span>${BIND_LABELS[a]}</span>
      <button class="set-btn bind-btn${rebindAction === a ? ' waiting' : ''}" data-bind="${a}">${rebindAction === a ? 'Нажмите клавишу…' : keyName(binds[a])}</button></div>`).join('');
  box.innerHTML = `
    <div class="set-head"><button class="set-btn set-back" id="setBack">‹ Назад</button><div class="set-title">Управление</div><button class="inv-close" id="setClose">✕</button></div>
    <div class="set-card">
      <div class="bind-table">${rows}</div>
    </div>
    <div class="set-foot"><button class="set-btn" id="bindReset">Сбросить управление</button></div>
    <p class="set-note">Нажми на кнопку и затем на новую клавишу. Если клавиша занята, действия меняются местами. Escape отменяет. Стрелки и цифры 1–7 работают всегда.</p>`;
  box.querySelectorAll('[data-bind]').forEach(btn => btn.onclick = () => { rebindAction = btn.dataset.bind; renderControls(); });
  document.getElementById('bindReset').onclick = () => { binds = { ...DEFAULT_BINDS }; rebindAction = null; saveSettings(); renderControls(); };
  document.getElementById('setBack').onclick = () => { rebindAction = null; settingsStep = 'main'; renderSettings(); };
  document.getElementById('setClose').onclick = closeSettings;
}
// ---------- Админ-панель (в настройках) ----------
let adminTab = 'items';
const ADMIN_TABS = [['items', 'Предметы'], ['xp', 'Опыт'], ['player', 'Игрок'], ['quests', 'Квесты']];
const admEsc = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function renderAdmin() {
  const box = document.getElementById('settings');
  box.classList.add('admin');
  box.innerHTML = `
    <div class="set-head"><button class="set-btn" id="admBack" style="flex:0 0 auto;width:auto;padding:0 12px">← Назад</button><div class="set-title">Админ-панель</div><button class="inv-close" id="setClose">✕</button></div>
    <div class="adm-tabs">${ADMIN_TABS.map(([k, n]) => `<button class="inv-tab${adminTab === k ? ' active' : ''}" data-atab="${k}">${n}</button>`).join('')}</div>
    <div class="adm-body" id="admBody"></div>`;
  box.querySelectorAll('[data-atab]').forEach(btn => btn.onclick = () => { adminTab = btn.dataset.atab; renderAdmin(); });
  document.getElementById('admBack').onclick = () => { settingsStep = 'main'; renderSettings(); };
  document.getElementById('setClose').onclick = closeSettings;
  if (adminTab === 'items') renderAdminItems();
  else if (adminTab === 'xp') renderAdminXp();
  else if (adminTab === 'player') renderAdminPlayer();
  else renderAdminQuests();
}
// ---- Предметы: сетка карточек с поиском и количеством ----
function adminGiveItem(id, n) {
  const def = ITEMS[id];
  let got = 0;
  if (def.stack) { if (addItem(id, n)) got = n; }
  else for (let i = 0; i < n; i++) { if (!addItem(id)) break; got++; }
  toast(got ? `Выдано: ${def.name} ×${got}` : 'Нет места в инвентаре');
  if (got) saveGame();
}
function renderAdminItems(filter = '') {
  const body = document.getElementById('admBody');
  body.innerHTML = `<input class="adm-search" id="admSearch" placeholder="Поиск предмета по названию или id" value="${admEsc(filter)}"><div class="a2-note" id="admCount"></div><div class="a2-items" id="admList"></div>`;
  const draw = f => {
    const q = f.trim().toLowerCase();
    const ids = Object.keys(ITEMS).filter(id => !q || ITEMS[id].name.toLowerCase().includes(q) || id.includes(q));
    document.getElementById('admCount').textContent = `Найдено: ${ids.length} из ${Object.keys(ITEMS).length}`;
    document.getElementById('admList').innerHTML = ids.length ? ids.map(id => `
      <div class="a2-item">
        <div class="a2-ico">${ICON[id] || ''}</div>
        <div class="a2-info"><b>${ITEMS[id].name}</b><span>${id}</span></div>
        <input class="adm-num a2-qty" type="number" min="1" max="999" value="1" data-qty="${id}">
        <button class="adm-btn" data-give="${id}">Выдать</button>
      </div>`).join('') : '<div class="a2-note">Ничего не найдено</div>';
  };
  draw(filter);
  document.getElementById('admSearch').oninput = e => draw(e.target.value);
  document.getElementById('admList').onclick = e => {
    const btn = e.target.closest('[data-give]');
    if (!btn) return;
    const id = btn.dataset.give;
    const inp = btn.parentElement.querySelector('[data-qty]');
    const n = Math.max(1, Math.min(999, parseInt(inp.value, 10) || 1));
    adminGiveItem(id, n);
  };
}
// ---- Опыт: прогресс уровня, быстрые кнопки и произвольное число ----
function renderAdminXp() {
  const body = document.getElementById('admBody');
  const max = player.level >= MAX_LEVEL;
  const need = max ? 1 : xpToNext(player.level);
  const pct = max ? 100 : Math.min(100, player.xp / need * 100);
  body.innerHTML = `
    <div class="a2-card">
      <div class="a2-stats">
        <div class="a2-stat"><b>${player.level}</b><span>уровень${max ? ' (макс.)' : ''}</span></div>
        <div class="a2-stat"><b>${player.xp}</b><span>опыт${max ? '' : ' из ' + need}</span></div>
      </div>
      <div class="a2-bar"><div style="width:${pct}%"></div></div>
    </div>
    <div class="a2-sec">Быстрые действия</div>
    <div class="a2-grid3">
      <button class="adm-btn" data-xp="100">+100 XP</button>
      <button class="adm-btn" data-xp="1000">+1000 XP</button>
      <button class="adm-btn" data-xp="next">До уровня</button>
      <button class="adm-btn off" data-xp="-100">−100 XP</button>
      <button class="adm-btn off" data-xp="-1000">−1000 XP</button>
    </div>
    <div class="a2-sec">Своё число</div>
    <div class="a2-custom">
      <input class="adm-num" id="admXpIn" type="number" min="1" max="100000" value="500">
      <button class="adm-btn" id="admXpGive">Выдать</button>
      <button class="adm-btn off" id="admXpTake">Забрать</button>
    </div>
    <div class="adm-hint">Опыт начисляется как обычно: уровни и очки характеристик растут сами. При «Забрать» опыт может снизить уровень; очки характеристик не отбираются.</div>`;
  const give = n => {
    if (n <= 0) { toast('Уже максимальный уровень'); return; }
    gainXp(n);
    saveGame();
    renderAdminXp();
  };
  const take = n => {
    if (n <= 0) return;
    player.xp -= n;
    while (player.xp < 0 && player.level > 1) {
      player.level--;
      player.xp += xpToNext(player.level);
    }
    if (player.xp < 0) player.xp = 0;
    updateStatusBars();
    if (inventoryOpen && invTab === 'stats') renderStats();
    saveGame();
    renderAdminXp();
  };
  body.querySelectorAll('[data-xp]').forEach(btn => btn.onclick = () => {
    const v = btn.dataset.xp;
    if (v[0] === '-') { take(-Number(v)); return; }
    give(v === 'next' ? (player.level >= MAX_LEVEL ? 0 : xpToNext(player.level) - player.xp) : Number(v));
  });
  const amount = () => Math.max(1, Math.min(100000, parseInt(document.getElementById('admXpIn').value, 10) || 0));
  document.getElementById('admXpGive').onclick = () => give(amount());
  document.getElementById('admXpTake').onclick = () => take(amount());
}
// ---- Игрок: возрождения, боссы и скиллы ----
function renderAdminPlayer() {
  const body = document.getElementById('admBody');
  const skills = Object.values(RITUAL_SKILLS);
  const learnedN = skills.filter(d => skillLearned[d.id]).length;
  body.innerHTML = `
    <div class="a2-sec">Возрождение</div>
    <div class="a2-card a2-row">
      <div class="a2-txt"><b>Игрок</b><span>Здоровье и выносливость полностью, появление на безопасном месте локации</span></div>
      <button class="adm-btn" id="admRevive">Возродить</button>
    </div>
    <div class="a2-sec">Боссы</div>
    <div class="a2-card a2-row">
      <div class="a2-txt"><b>Скелет-король</b><span>Босс арены на поверхности</span></div>
      <button class="adm-btn" id="admReviveBoss">Возродить</button>
    </div>
    <div class="a2-card a2-row">
      <div class="a2-txt"><b>Песчаный скорпион</b><span>Босс заброшенной шахты</span></div>
      <button class="adm-btn" id="admReviveScorp">Возродить</button>
    </div>
    <div class="a2-sec">Данжи</div>
    <div class="a2-card a2-row">
      <div class="a2-txt"><b>Башня магов</b><span>Снимает кулдаун 15 минут после зачистки</span></div>
      <button class="adm-btn" id="admOpenTower">Открыть</button>
    </div>
    <div class="a2-sec">Профессии</div>
    ${PROFS.map(p => `<div class="a2-card a2-row">
      <div class="a2-txt"><b>${p.name}</b><span>Уровень ${prof[p.id].lvl} из ${profMax(p.id)} · опыт ${prof[p.id].xp}</span></div>
      <div class="a2-btns">
        <input class="adm-in" type="number" min="1" max="${profMax(p.id)}" value="${prof[p.id].lvl}" data-pl-lvl="${p.id}" title="Уровень">
        <input class="adm-in" type="number" min="0" value="${prof[p.id].xp}" data-pl-xp="${p.id}" title="Опыт">
        <button class="adm-btn" data-pl-save="${p.id}">Сохранить</button>
      </div>
    </div>`).join('')}
    <div class="a2-sec">Скиллы · изучено ${learnedN} из ${skills.length}</div>
    ${skills.map(def => {
      const learned = !!skillLearned[def.id];
      return `<div class="a2-card a2-row">
        <div class="a2-txt"><b>${def.name}</b><span>${learned ? 'изучен' : 'не изучен'}</span></div>
        <div class="a2-btns">
          <button class="adm-btn" data-skl="${def.id}" ${learned ? 'disabled' : ''}>Изучить</button>
          <button class="adm-btn off" data-skf="${def.id}" ${learned ? '' : 'disabled'}>Забыть</button>
        </div>
      </div>`;
    }).join('')}
    <div class="adm-hint">«Изучить» не списывает эссенции и не проверяет уровень. «Забыть» снимает скилл со слотов, эссенции не возвращаются.</div>`;
  document.getElementById('admRevive').onclick = adminRevive;
  document.getElementById('admReviveBoss').onclick = adminReviveBoss;
  document.getElementById('admReviveScorp').onclick = adminReviveScorp;
  document.getElementById('admOpenTower').onclick = adminOpenTower;
  body.querySelectorAll('[data-pl-save]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.plSave, max = profMax(id);
    const lvl = clamp(Math.floor(Number(body.querySelector(`[data-pl-lvl="${id}"]`).value) || 1), 1, max);
    const xpIn = Math.max(0, Math.floor(Number(body.querySelector(`[data-pl-xp="${id}"]`).value) || 0));
    prof[id].lvl = lvl;
    prof[id].xp = lvl >= max ? 0 : Math.min(xpIn, profNeed(lvl, id) - 1);
    saveGame();
    toast(`${PROFS.find(x => x.id === id).name}: уровень ${lvl}`);
    renderAdminPlayer();
  });
  body.querySelectorAll('[data-skl]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.skl;
    skillLearned[id] = true; saveGame(); toast(`Изучено: ${RITUAL_SKILLS[id].name}`); renderAdminPlayer();
  });
  body.querySelectorAll('[data-skf]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.skf;
    skillLearned[id] = false;
    for (const k of Object.keys(skillEquipped)) if (skillEquipped[k] === id) skillEquipped[k] = null;
    if (ritualSel === id) ritualSel = null;
    saveGame(); toast(`Забыто: ${RITUAL_SKILLS[id].name}`); renderAdminPlayer();
  });
}
function adminReviveScorp() {
  if (!SCORP.defeated && SCORP.state !== 'gone') { toast('Скорпион уже жив'); return; }
  SCORP.defeated = false; SCORP.respawnAt = 0; SCORP.hp = SCORP.maxHp;
  SCORP.x = SCORP.hx; SCORP.y = SCORP.hy; SCORP.state = 'dormant'; SCORP.stateT = 0; SCORP.summoned = false;
  SCORP.rushing = false; SCORP.attackCD = 0; SCORP.flash = 0; SCORP_SPITS.length = 0;
  updateBossBar();
  saveGame();
  toast('Песчаный скорпион возрождён.');
}
function adminOpenTower() {
  if (towerLockLeft() <= 0) { toast('Башня уже открыта'); return; }
  towerLockUntil = 0;
  saveGame();
  toast('Башня магов открыта.');
}
function adminReviveBoss() {
  if (!BOSS) { toast('Босс ещё не создан'); return; }
  if (!BOSS.defeated && BOSS.state !== 'gone') { toast('Босс уже жив'); return; }
  BOSS.defeated = false; BOSS.respawnAt = 0; BOSS.hp = BOSS.maxHp;
  BOSS.x = BOSS.hx; BOSS.y = BOSS.hy; BOSS.state = 'dormant'; BOSS.stateT = 0; BOSS.summoned = false;
  BOSS.attackCD = 0; BOSS.flash = 0; BOSS_BONES.length = 0;
  const nm = document.querySelector('#bossBar .boss-name'); if (nm) nm.textContent = 'Скелет-король';
  updateBossBar();
  saveGame();
  toast('Скелет-король возрождён.');
}
function adminRevive() {
  const p = loc === 'mine' ? MINE.spawn : loc === 'home' ? HOME.spawn : { x: 300, y: pathY(300 / WORLD_W) };
  player.deadT = 0;
  document.getElementById('deathOv').classList.add('hidden');
  player.hp = player.maxHp;
  player.stamina = maxStamina();
  player.vx = 0; player.vy = 0; player.hurtT = 0;
  player.x = p.x; player.y = p.y;
  updateStatusBars();
  toast('Игрок возрождён.');
  saveGame();
}
let admQFilter = 'all', admQSearch = '';
const Q_STATUS_TXT = { done: 'выполнен', ready: 'готов к сдаче', active: 'в процессе', new: 'не начат' };
function questStatus(id) {
  if (quest.done[id]) return 'done';
  const st = quest.act[id];
  if (st) return st.progress >= QUESTS[id].target ? 'ready' : 'active';
  return 'new';
}
function renderAdminQuests() {
  const body = document.getElementById('admBody');
  const ids = Object.keys(QUESTS);
  const count = k => ids.filter(id => questStatus(id) === k).length;
  const esc = t => String(t).replace(/"/g, '&quot;');
  body.innerHTML = `
    <div class="adm-qsum">Выполнено <b>${count('done')}</b> из ${ids.length} · в процессе <b>${count('active') + count('ready')}</b> · не начато <b>${count('new')}</b></div>
    <input class="adm-search" id="admQSearch" placeholder="Поиск по названию, заданию или сдаче" value="${esc(admQSearch)}">
    <div class="adm-chips">${[['all', 'Все'], ['active', 'В процессе'], ['ready', 'К сдаче'], ['new', 'Не начаты'], ['done', 'Выполнены']]
      .map(([k, n]) => `<button class="adm-chip${admQFilter === k ? ' on' : ''}" data-qf="${k}">${n}</button>`).join('')}</div>
    <div class="adm-hint">«Выполнен» не даёт награду, но запускает действие квеста (у квеста босса открывает дом) и считает квест сданным.</div>
    <div class="adm-list" id="admList"></div>`;
  body.querySelectorAll('[data-qf]').forEach(btn => btn.onclick = () => { admQFilter = btn.dataset.qf; renderAdminQuests(); });
  document.getElementById('admQSearch').oninput = e => { admQSearch = e.target.value; renderAdminQuestList(); };
  renderAdminQuestList();
}
function renderAdminQuestList() {
  const list = document.getElementById('admList');
  const needle = admQSearch.trim().toLowerCase();
  const ids = Object.keys(QUESTS).filter(id => {
    const q = QUESTS[id];
    if (admQFilter !== 'all' && questStatus(id) !== admQFilter) return false;
    if (needle && !(q.title + ' ' + q.objective + ' ' + (q.back || '')).toLowerCase().includes(needle)) return false;
    return true;
  });
  if (!ids.length) { list.innerHTML = '<div class="adm-hint">Ничего не найдено</div>'; list.onclick = null; return; }
  list.innerHTML = ids.map(id => {
    const q = QUESTS[id], st = quest.act[id], status = questStatus(id);
    const cur = status === 'done' ? q.target : st ? Math.min(st.progress, q.target) : 0;
    const pct = Math.round(cur / q.target * 100);
    const main = MAIN_QUESTS.includes(id);
    return `<div class="adm-q s-${status}">
      <div class="adm-q-top"><span class="adm-q-title">${q.title}</span><span class="adm-q-st ${status}">${Q_STATUS_TXT[status]} · ${cur}/${q.target}</span></div>
      <div class="adm-q-meta"><span class="adm-tag ${main ? 'main' : 'side'}">${main ? 'главный' : 'побочный'}</span>${q.back ? `<span>сдача: ${q.back}</span>` : ''}<span>${q.reward.xp} XP · ${q.reward.coins} монет</span></div>
      <div class="adm-q-obj">${q.objective}</div>
      <div class="adm-qbar"><div style="width:${pct}%"></div></div>
      <div class="adm-q-btns">
        ${status === 'done' ? '' : `<button class="adm-btn${st ? ' on' : ''}" data-qact="${id}">${st ? 'Отменить квест' : 'Начать квест'}</button>`}
        <button class="adm-btn${status === 'done' ? ' off' : ' on'}" data-qdone="${id}">${status === 'done' ? 'Сделать невыполненным' : 'Отметить выполненным'}</button>
      </div>
    </div>`;
  }).join('');
  list.onclick = e => {
    const act = e.target.closest('[data-qact]'), done = e.target.closest('[data-qdone]');
    if (act) {
      const id = act.dataset.qact;
      if (quest.act[id]) delete quest.act[id];
      else quest.act[id] = { progress: 0 };
      syncQuest();
    } else if (done) {
      const id = done.dataset.qdone;
      if (quest.done[id]) {
        quest.done[id] = false;
        if (id === 'boss') homeOwned = false;
      } else {
        quest.done[id] = true;
        delete quest.act[id];
        if (QUESTS[id].onDone) QUESTS[id].onDone();
      }
    }
    // перерисовка не должна сбрасывать прокрутку списка и панели
    const box = document.getElementById('settings');
    const listTop = list.scrollTop, boxTop = box.scrollTop;
    renderQuest();
    saveGame();
    renderAdminQuests();
    const newList = document.getElementById('admList');
    if (newList) newList.scrollTop = listTop;
    box.scrollTop = boxTop;
  };
}
// ---------- Верстак (мебель, пока без рецептов) ----------
let workbenchOpen = false;
function buildWorkbenchUI() {
  document.body.insertAdjacentHTML('beforeend', `
    <div class="inv panel hidden" id="bench">
      <div class="inv-head">
        <div class="inv-tabs"><button class="inv-tab active">Верстак</button></div>
        <button class="inv-close" id="benchClose">✕</button>
      </div>
      <div class="craft-view">
        <div class="craft-body">
          <div class="craft-cats"><button class="cat active">Мебель</button></div>
          <div class="craft-list" id="benchList"></div>
          <div class="craft-detail" id="benchDetail"></div>
        </div>
      </div>
    </div>`);
  document.getElementById('benchClose').onclick = closeWorkbench;
  document.getElementById('benchList').addEventListener('click', e => {
    const b = e.target.closest('[data-sel]');
    if (!b) return;
    benchSel = +b.dataset.sel; renderBench();
  });
}
let benchSel = 0;
function benchRecipes() { return CRAFT_RECIPES.filter(r => r.station === 'bench' && recipeKnown(r)); }
function renderBench() {
  const list = benchRecipes();
  if (benchSel >= list.length) benchSel = 0;
  document.getElementById('benchList').innerHTML = list.map((r, i) =>
    `<button class="craft-item ${i === benchSel ? 'active' : ''}" data-sel="${i}"><span class="ci-ico">${ICON[r.id]}</span><span${rStyle(r.id)}>${r.name}</span></button>`
  ).join('');
  const detail = document.getElementById('benchDetail');
  const r = list[benchSel];
  if (!r) { detail.innerHTML = '<div class="cd-name">Мебель</div><div class="cd-desc">Рецептов пока нет.</div>'; return; }
  detail.innerHTML = `
    <div class="cd-name"${rStyle(r.id)}>${r.name}</div>
    ${rarityOf(r.id) ? `<div class="cd-rarity"${rStyle(r.id)}>${rarityOf(r.id)}</div>` : ''}
    <div class="cd-desc">${r.desc}</div>
    <div class="cd-preview">${ICON[r.id]}</div>
    <div class="cd-sec">Рецепт:</div>
    <div>${r.ingredients.map(ing => {
      const have = countOf(ing.id);
      const ok = have >= ing.need;
      return `<div class="ing"><span class="ing-ico">${ICON[ing.id]}</span>
        <span class="ing-name">${ing.name}</span>
        <span class="ing-cnt ${ok ? 'ok' : ''}">${have} / ${ing.need}</span></div>`;
    }).join('')}</div>
    <button class="cd-make" id="benchMake" ${canMake(r) ? '' : 'disabled'}>Создать</button>`;
  document.getElementById('benchMake').addEventListener('click', () => doCraft(r));
}
function openWorkbench() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen || mapOpen || workbenchOpen) return;
  workbenchOpen = true;
  keys.clear();
  renderBench();
  document.getElementById('bench').classList.remove('hidden');
}
function closeWorkbench() {
  workbenchOpen = false;
  document.getElementById('bench').classList.add('hidden');
}
buildWorkbenchUI();

function openSettings() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen || mapOpen || workbenchOpen || chestOpen || ritualOpen || hugoShopOpen) return;
  settingsOpen = true;
  settingsStep = 'main';
  keys.clear();
  renderSettings();
  document.getElementById('settings').classList.remove('hidden');
}
function closeSettings() {
  settingsOpen = false;
  rebindAction = null;
  document.getElementById('settings').classList.remove('admin');
  document.getElementById('settings').classList.add('hidden');
}
// сброс: стираем сохранение и перезапускаем игру с чистого листа
function resetProgress() {
  homeOwned = false;
  for (const t of TELE_STATUES) t.lit = false;
  SANDMINE.open = false;
  resetting = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* хранилища нет — просто перезагрузим */ }
  location.reload();
}
document.getElementById('mapBtn').addEventListener('click', toggleMap);
document.getElementById('invBtn').addEventListener('click', toggleInventory);
document.getElementById('settingsBtn').addEventListener('click', () => {
  if (settingsOpen) closeSettings();
  else openSettings();
});



// ---------- Цикл ----------
document.getElementById('mmZoomIn').addEventListener('click', () => { mmZoomIdx = Math.max(0, mmZoomIdx - 1); });
document.getElementById('mmZoomOut').addEventListener('click', () => { mmZoomIdx = Math.min(MM_ZOOMS.length - 1, mmZoomIdx + 1); });

// ---------- Карта мира (M) ----------
let mapOpen = false, bigMapBase = null;
const BIG_MAP_W = 900;
const bigMapCanvas = document.getElementById('bigMap');
const bigMapCtx = bigMapCanvas.getContext('2d');
let bigView = null;   // видимая область большой карты (мировые координаты), меняется колесом
function openMap() {
  if (loc !== 'surface' && loc !== 'east') { toast('Карта доступна на поверхности'); return; }
  if (dialogOpen || inventoryOpen || settingsOpen || furnaceOpen || profOpen || cookOpen) return;
  if (!bigMapBase) {
    bigMapBase = combinedBase();
    bigMapCanvas.width = BIG_MAP_W * 2;
    bigMapCanvas.height = Math.round(BIG_MAP_W * 2 * WORLD_H / (WORLD_W * 2));
    bigView = { x: 0, y: 0, w: bigMapBase._w, h: WORLD_H };
  }
  keys.clear();
  mapOpen = true;
  document.getElementById('worldMap').classList.remove('hidden');
}
function closeMap() {
  mapOpen = false;
  document.getElementById('worldMap').classList.add('hidden');
}
function toggleMap() {
  if (mapOpen) closeMap(); else openMap();
}
document.getElementById('worldMap').addEventListener('click', e => { if (e.target.id === 'worldMap') closeMap(); });
// статуя под курсором на большой карте (или null)
function teleStatueAt(e) {
  if (!mapOpen || !bigMapBase || !bigMapBase._w) return null;
  const r = bigMapCanvas.getBoundingClientRect();
  const v = bigView || { x: 0, y: 0, w: bigMapBase._w, h: WORLD_H };
  const wx = v.x + (e.clientX - r.left) / r.width * v.w;
  const wy = v.y + (e.clientY - r.top) / r.height * v.h;
  const rad = 22 * v.w / bigMapCanvas.width;
  return TELE_STATUES.find(t => Math.hypot(wx - (t.zone === 'east' ? t.x + WORLD_W : t.x), wy - t.y) < rad) || null;
}
const mapTip = document.createElement('div');
mapTip.className = 'map-tip hidden';
mapTip.style.cssText = 'position:fixed;pointer-events:none;z-index:300;padding:6px 10px;border-radius:6px;background:rgba(10,20,30,0.92);color:#e6f7ff;border:1px solid #7fe3ff;font:13px system-ui,sans-serif;white-space:nowrap';
document.body.appendChild(mapTip);
bigMapCanvas.addEventListener('mousemove', e => {
  const st = teleStatueAt(e);
  if (!st) { mapTip.classList.add('hidden'); bigMapCanvas.style.cursor = ''; return; }
  mapTip.textContent = st.lit ? `Телепорт: ${st.name}` : `${st.name}: статуя не активна`;
  mapTip.style.left = (e.clientX + 14) + 'px';
  mapTip.style.top = (e.clientY + 14) + 'px';
  mapTip.classList.remove('hidden');
  bigMapCanvas.style.cursor = st.lit ? 'pointer' : 'default';
});
bigMapCanvas.addEventListener('mouseleave', () => { mapTip.classList.add('hidden'); });
// колесо мыши: приближение и отдаление к месту под курсором
function zoomBigMap(factor, fx, fy) {
  if (!bigMapBase || !bigView) return;
  const TW = bigMapBase._w, v = bigView;
  const nw = clamp(v.w * factor, TW / 6, TW), nh = nw * WORLD_H / TW;
  const px = v.x + fx * v.w, py = v.y + fy * v.h;
  bigView = { x: clamp(px - fx * nw, 0, TW - nw), y: clamp(py - fy * nh, 0, WORLD_H - nh), w: nw, h: nh };
}
bigMapCanvas.addEventListener('wheel', e => {
  if (!mapOpen) return;
  e.preventDefault();
  const r = bigMapCanvas.getBoundingClientRect();
  zoomBigMap(e.deltaY < 0 ? 0.8 : 1.25, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}, { passive: false });
bigMapCanvas.addEventListener('click', e => {
  const near = teleStatueAt(e);
  if (!near) return;
  if (near.lit) teleportTo(near);
  else toast('Статуя не активна. Подойди и нажми E, чтобы зажечь кристалл.');
});
document.querySelectorAll('#worldMap input[data-layer]').forEach(inp => {
  const key = inp.dataset.layer;
  inp.checked = mapLayers[key];
  inp.addEventListener('change', () => {
    mapLayers[key] = inp.checked;
    try { localStorage.setItem(MAP_LAYERS_KEY, JSON.stringify(mapLayers)); } catch (e) { /* без сохранения */ }
  });
});

let last = 0;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (player.deadT > 0) updateDeath(dt);
  else if (hitStop > 0) hitStop -= dt;   // короткая пауза на попадании — сочнее удар
  else if (!settingsOpen && !mapOpen && !workbenchOpen && !chestOpen && !inventoryOpen && !dialogOpen && !furnaceOpen && !profOpen && !cookOpen && !ritualOpen && !hugoShopOpen) update(dt);
  draw();
  const mmOn = loc === 'surface' || loc === 'east';
  mmCanvas.style.display = mmOn ? '' : 'none';
  document.querySelector('.mm-zoom').style.display = mmOn ? '' : 'none';
  if (mmOn) drawMinimap();
  if (mapOpen) paintMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, bigMapBase, 1.8, true, bigView);
  requestAnimationFrame(loop);
}

function init() {
  resize();
  buildHotbar();
  buildInventoryUI();
  buildCraftUI();
  generateTerrain();
  placeFurnace();
  buildFurnaceUI();
  placePond();
  placeFisherman();
  recalcMaxHp();
  buildCookUI();
  if (!loadGame()) {
    player.x = 300;
    player.y = pathY(300 / WORLD_W);
  }
  if (resumeEast) { const ep = resumeEast; resumeEast = null; enterEast(); player.x = ep.x; player.y = ep.y; }
  renderHotbar();
  renderQuest();
  updateStatusBars();
  setInterval(saveGame, 2000);
  window.addEventListener('beforeunload', saveGame);
  camera.x = player.x - VW / 2;
  camera.y = player.y - VH / 2;
  clampCamera();
  last = performance.now();
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => {
  resize();
  clampCamera();
});

// ---------- Подписи в мире ----------
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.t += dt;
    f.y -= 26 * dt;
    if (f.t >= f.life) floaters.splice(i, 1);
  }
}
function drawFloaters() {
  if (!floaters.length) return;
  ctx.save();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(12, 14, 16, 0.85)';
  for (const f of floaters) {
    const fade = f.t < f.life * 0.6 ? 1 : Math.max(0, 1 - (f.t - f.life * 0.6) / (f.life * 0.4));
    ctx.globalAlpha = fade;
    ctx.fillStyle = f.color;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}
function showGain(text) {
  const el = document.getElementById('gain');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(showGain.timer);
  showGain.timer = setTimeout(() => el.classList.remove('show'), 2400);
}

// ---------- Предметы в руке (та же иконка, что в слотах) ----------
// ax/ay — точка рукояти в координатах иконки 48x48, ang — направление от рукояти к головке/клинку
const HELD = {
  axe_worn:   { ax: 13, ay: 43, ang: Math.atan2(-25, 15), size: 44 },
  rusty_pick: { ax: 27, ay: 42, ang: Math.atan2(-24, -3), size: 48 },
  wood_sword: { ax: 7,  ay: 40, ang: Math.atan2(-32, 33), size: 48 },
  bone_sword: { ax: 8,  ay: 38, ang: Math.atan2(-32, 32), size: 48 },
  iron_axe:   { ax: 13, ay: 43, ang: Math.atan2(-25, 15), size: 44 },

  gold_axe:   { ax: 13, ay: 43, ang: Math.atan2(-25, 15), size: 44 },
  iron_pick:  { ax: 27, ay: 42, ang: Math.atan2(-24, -3), size: 48 },

  gold_pick:  { ax: 27, ay: 42, ang: Math.atan2(-24, -3), size: 48 },
  iron_sword: { ax: 8,  ay: 38, ang: Math.atan2(-32, 32), size: 48 },

  gold_sword: { ax: 8,  ay: 38, ang: Math.atan2(-32, 32), size: 48 },
  war_blade: { ax: 8,  ay: 38, ang: Math.atan2(-32, 32), size: 48 },
  scorpion_sword: { ax: 8, ay: 38, ang: Math.atan2(-32, 32), size: 48 },
  fishing_rod: { ax: 10, ay: 40, ang: Math.atan2(-32, 30), size: 48 },
};
// всё остальное (ресурсы, шкуры, слитки, уголь, ягоды, броня) — маленькая иконка в руке
const HELD_GENERIC = { ax: 12, ay: 36, ang: Math.atan2(-1, 1), size: 30 };
const iconImgs = {};
function getIconImg(id) {
  if (!iconImgs[id]) {
    const im = new Image();
    const svg = ICON[id].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    iconImgs[id] = im;
  }
  return iconImgs[id];
}
function drawHeld(px, py, a, id) {
  const h = HELD[id] || HELD_GENERIC;
  const img = getIconImg(id);
  if (!h || !img.complete || !img.naturalWidth) return;
  const k = h.size / 48;
  ctx.save();
  ctx.translate(px + Math.cos(a) * 3, py + Math.sin(a) * 3);
  ctx.rotate(a - h.ang);
  ctx.drawImage(img, -h.ax * k, -h.ay * k, h.size, h.size);
  ctx.restore();
}

// ---------- Перетаскивание предметов ----------
const dragState = { src: null, item: null, sx: 0, sy: 0, on: false, ghost: null, srcEls: null };
// слот брони: обращается как массив из одной ячейки, поэтому перетаскивание работает так же, как с остальными
const equipArr = new Proxy({}, {
  get: (_, k) => (player.gear[k] ? { id: player.gear[k], count: 1 } : null),
  set: (_, k, v) => { player.gear[k] = v ? v.id : null; return true; },
});
function slotRef(el) {
  if (!el) return null;
  if (el.dataset.eq !== undefined) return { arr: equipArr, i: el.dataset.eq };
  if (el.dataset.bp !== undefined) return { arr: backpack, i: +el.dataset.bp };
  if (el.dataset.hb !== undefined) return { arr: hotbarItems, i: +el.dataset.hb };
  return null;
}
function slotElsOf(ref) {
  if (ref.arr === equipArr) return document.querySelectorAll('[data-eq]');
  return document.querySelectorAll(ref.arr === backpack ? `[data-bp="${ref.i}"]` : `[data-hb="${ref.i}"]`);
}
function moveItem(src, dst) {
  if (src.arr === dst.arr && src.i === dst.i) return;
  const a = src.arr[src.i], b = dst.arr[dst.i];
  if (dst.arr === equipArr && a && (!ITEMS[a.id].armor || ITEMS[a.id].slot !== dst.i)) { toast('Это не для этого слота'); return; }
  if (src.arr === equipArr && b && (!ITEMS[b.id].armor || ITEMS[b.id].slot !== src.i)) { toast('Это не для этого слота'); return; }
  if (b && a.id === b.id && ITEMS[a.id].stack) {   // одинаковые стакающиеся предметы объединяем
    b.count += a.count;
    src.arr[src.i] = null;
    return;
  }
  src.arr[src.i] = b;
  dst.arr[dst.i] = a;
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.target.closest) return;
  const ref = slotRef(e.target.closest('[data-bp],[data-hb],[data-eq]'));
  if (!ref || !ref.arr[ref.i]) return;
  e.preventDefault();                       // без выделения текста под курсором
  dragState.src = ref;
  dragState.sx = e.clientX;
  dragState.sy = e.clientY;
  dragState.on = false;
});
document.addEventListener('pointermove', e => {
  const d = dragState;
  if (!d.src) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    d.on = true;
    d.item = d.src.arr[d.src.i];
    window.getSelection().removeAllRanges();
    const g = document.createElement('div');
    g.className = 'drag-ghost';
    g.innerHTML = ICON[d.item.id];
    document.body.appendChild(g);
    d.ghost = g;
    d.srcEls = slotElsOf(d.src);
    d.srcEls.forEach(el => el.classList.add('dragging'));
  }
  d.ghost.style.transform = `translate(${e.clientX - 26}px, ${e.clientY - 26}px)`;
});
function endDrag(e, drop) {
  const d = dragState;
  if (!d.src) return;
  if (d.on) {
    if (drop) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dst = anyRef(el);
      if (dst) moveItem(d.src, dst);
    }
    if (chestOpen) renderChest();
    recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp);
    d.ghost.remove();
    if (d.srcEls) d.srcEls.forEach(el => el.classList.remove('dragging'));
    renderHotbar();
    renderCraft();
    saveGame();
  }
  d.src = null; d.on = false; d.ghost = null; d.srcEls = null;
}
document.addEventListener('selectstart', e => { if (dragState.src) e.preventDefault(); });
document.addEventListener('pointerup', e => endDrag(e, true));
document.addEventListener('pointercancel', e => endDrag(e, false));

// ---------- Сохранение (localStorage) ----------
const SAVE_KEY = 'topdown_save_v1';
const SAVE_BACKUP_KEY = SAVE_KEY + '_backup';
function saveGame() {
  if (resetting) return;
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    const snapshot = {
      v: 1,
      loc: loc === 'tower' ? (TOWER_INT.from === 'east' ? 'east' : 'surface') : (loc === 'east' || (loc === 'sandmine' && SANDMINE.surf?.from === 'east')) ? 'east' : 'surface',
      backpack, hotbarItems, selectedSlot,
      player: { x: loc === 'sandmine' ? ABANDONED_MINE.mouthX : loc === 'mine' ? MINE.shaft.x : loc === 'home' ? homeDoorOut().x : loc === 'tower' ? TOWER_INT.doorOut.x : player.x, y: loc === 'sandmine' ? ABANDONED_MINE.mouthY + 96 : loc === 'mine' ? MINE.shaft.y : loc === 'home' ? homeDoorOut().y : loc === 'tower' ? TOWER_INT.doorOut.y : player.y, hp: player.hp, stamina: player.stamina,
                xp: player.xp, level: player.level, coins: player.coins, stats: player.stats },
      quest: { act: Object.fromEntries(Object.entries(quest.act).map(([k, v]) => [k, v.until ? { p: v.progress, u: v.until } : v.progress])), done: { ...quest.done } },
      scorpKilled: !!quest.done.scorp,
      stonesTaken: stones.filter(st => st.taken).map(st => st.idx),
      gear: { ...player.gear },
      profs: prof,
      furnace: { ore: furnace.ore, coal: furnace.coal, ingots: furnace.ingots, prog: furnace.prog, oreKind: furnace.oreKind, resKind: furnace.resKind },
      statuses: { ...statuses },
      bossDefeated: !!(BOSS && BOSS.defeated),
      scorpDefeated: !!SCORP.defeated,
      scorpRespawnAt: SCORP.respawnAt || 0,
      towerLockUntil: towerLockUntil || 0,
      fishStats,
      fishSkills,
      teleLit: Object.fromEntries(TELE_STATUES.map(t => [t.id, t.lit])),
      sandMineOpen: SANDMINE.open,
      homeOwned: !!homeOwned,
      ritualCircle: !!ritualCircleOwned,
      discovered: [...discoveredItems],
      craftUnseen: [...craftUnseen],
      skills: { learned: { ...skillLearned }, equipped: { ...skillEquipped } },
      mineDoorOpen: !!mineDoorOpen,
      homeFurniture: homeFurniture.map(f => ({ id: f.id, x: f.x, y: f.y, items: f.items || null })),
      bossRespawnAt: BOSS ? (BOSS.respawnAt || 0) : 0,
      campfire: CAMPFIRE ? { raw: CAMPFIRE.raw, cooked: CAMPFIRE.cooked, prog: CAMPFIRE.prog, rawId: CAMPFIRE.rawId } : null,
      groundLoot: groundLoot.map(({x,y,t,bob,id}) => ({x,y,t,bob,id})),
      zoneStones: { active: stones.filter(st => st.taken).map(st => st.idx) },
      savedAt: Date.now()
    };
    const serialized = JSON.stringify(snapshot);
    if (previous && previous !== serialized) localStorage.setItem(SAVE_BACKUP_KEY, previous);
    localStorage.setItem(SAVE_KEY, serialized);
  } catch (e) { console.warn('Не удалось сохранить игру:', e); }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    let d;
    try { d = JSON.parse(raw); }
    catch (primaryError) {
      try { localStorage.setItem(SAVE_KEY + '_corrupt_' + Date.now(), raw); } catch (_) {}
      const backup = localStorage.getItem(SAVE_BACKUP_KEY);
      if (!backup) throw primaryError;
      d = JSON.parse(backup);
      toast('Основное сохранение повреждено: восстановлена резервная копия.');
    }
    if (!d || typeof d !== 'object') throw new Error('Некорректное сохранение');
    const num = (v, def) => Number.isFinite(v) ? v : def;
    const clean = (arr, n) => Array.from({ length: n }, (_, i) => {
      const st = Array.isArray(arr) ? arr[i] : null;
      if (st && st.id === 'fish') { const sid = FISH_CATCH_IDS[Math.floor(Math.random() * FISH_CATCH_IDS.length)]; return { id: sid, count: 1, w: rollFishWeight(sid) }; }   // старая обычная рыба из сохранения
      if (!st || !ITEMS[st.id]) return null;
      const o = { id: st.id, count: Math.max(1, Number(st.count) || 1) };
      if (Number.isFinite(st.w)) o.w = st.w;
      return o;
    });
    backpack.splice(0, backpack.length, ...clean(d.backpack, 24));
    for (const k in player.gear) player.gear[k] = null;
    if (d.gear && typeof d.gear === 'object') {
      for (const k in player.gear) if (d.gear[k] && ITEMS[d.gear[k]] && ITEMS[d.gear[k]].slot === k) player.gear[k] = d.gear[k];
    } else if (d.armor && ITEMS[d.armor] && ITEMS[d.armor].armor) {
      player.gear[ITEMS[d.armor].slot || 'body'] = d.armor;   // старое сохранение с одним слотом
    }
    const pf = d.profs || {};
    for (const id in prof) if (pf[id]) { prof[id].lvl = clamp(Math.floor(num(pf[id].lvl, 1)), 1, profMax(id)); prof[id].xp = Math.max(0, num(pf[id].xp, 0)); }
    const fu = d.furnace || {};
    furnace.ore = Math.max(0, Math.floor(num(fu.ore, 0)));
    furnace.coal = Math.max(0, Math.floor(num(fu.coal, 0)));
    furnace.ingots = Math.max(0, Math.floor(num(fu.ingots, 0)));
    furnace.prog = Math.max(0, num(fu.prog, 0));
    furnace.oreKind = (fu.oreKind === 'gold_ore' || fu.oreKind === 'ore') ? fu.oreKind : (furnace.ore > 0 ? 'ore' : null);
    furnace.resKind = (fu.resKind === 'gold_ingot' || fu.resKind === 'iron_ingot') ? fu.resKind : (furnace.ingots > 0 ? 'iron_ingot' : null);
    const takenStones = Array.isArray(d.zoneStones?.active) ? d.zoneStones.active : d.stonesTaken;
    if (Array.isArray(takenStones)) for (const i of takenStones) if (stones[i]) stones[i].taken = true;
    groundLoot.length = 0;
    if (Array.isArray(d.groundLoot)) for (const item of d.groundLoot) {
      if (item && ITEMS[item.id] && Number.isFinite(item.x) && Number.isFinite(item.y)) groundLoot.push({x:item.x,y:item.y,t:num(item.t,0),bob:num(item.bob,0),id:item.id});
    }
    hotbarItems.splice(0, hotbarItems.length, ...clean(d.hotbarItems, 7));
    selectedSlot = clamp(num(d.selectedSlot, 0), 0, 6);
    const p = d.player || {};
    for (const d of STAT_DEFS) player.stats[d.key] = clamp(Math.floor(num((p.stats || {})[d.key], 0)), 0, d.max);
    recalcMaxHp();
    player.hp = clamp(num(p.hp, player.hp), 1, player.maxHp);
    player.stamina = clamp(num(p.stamina, maxStamina()), 0, maxStamina());
    player.xp = Math.max(0, num(p.xp, 0));
    player.level = clamp(Math.floor(num(p.level, 1)), 1, MAX_LEVEL);
    player.coins = Math.max(0, num(p.coins, 0));
    if (freePoints() < 0) for (const d of STAT_DEFS) player.stats[d.key] = 0;   // несовместимое сохранение — сбрасываем вложения
    recalcMaxHp();
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
      player.x = clamp(p.x, 0, WORLD_W);
      player.y = clamp(p.y, 0, WORLD_H);
    }
    resumeEast = d.loc === 'east' ? { x: player.x, y: player.y } : null;
    if (d.loc === 'east') {
      ensureEast();
      const savedStones = Array.isArray(d.zoneStones?.active) ? d.zoneStones.active : d.stonesTaken;
      if (Array.isArray(savedStones)) for (const i of savedStones) if (EAST.store?.stones?.[i]) EAST.store.stones[i].taken = true;
      if (Array.isArray(d.groundLoot)) EAST.store.groundLoot = d.groundLoot.filter(item => item && ITEMS[item.id] && Number.isFinite(item.x) && Number.isFinite(item.y)).map(item => ({x:item.x,y:item.y,t:num(item.t,0),bob:num(item.bob,0),id:item.id}));
    }
    mineDoorOpen = !!d.mineDoorOpen;
    homeOwned = !!d.homeOwned || !!(d.quest && d.quest.done && d.quest.done.boss);   // старые сохранения: квест босса уже выполнен
    ritualCircleOwned = !!d.ritualCircle;
    for (const t of TELE_STATUES) t.lit = !!(d.teleLit && d.teleLit[t.id]);
    SANDMINE.open = !!d.sandMineOpen;
    discoveredItems.clear();
    for (const id of (Array.isArray(d.discovered) ? d.discovered : [])) if (ITEMS[id]) discoveredItems.add(id);
    // старые сохранения: всё, что уже лежит в инвентаре, тоже считаем найденным
    for (const st of [...backpack, ...hotbarItems]) if (st && ITEMS[st.id]) discoveredItems.add(st.id);
    for (const id of Object.values(player.gear)) if (id) discoveredItems.add(id);
    craftUnseen.clear();
    for (const id of (Array.isArray(d.craftUnseen) ? d.craftUnseen : [])) if (CRAFT_RECIPES.some(r => r.id === id)) craftUnseen.add(id);
    for (const id of Object.keys(skillLearned)) skillLearned[id] = !!(d.skills && d.skills.learned && d.skills.learned[id]);
    for (const k of Object.keys(skillEquipped)) { const v = d.skills && d.skills.equipped ? d.skills.equipped[k] : null; skillEquipped[k] = (v && SKILL_COLUMNS[k].includes(v) && skillLearned[v]) ? v : null; }
    homeFurniture = Array.isArray(d.homeFurniture)
      ? d.homeFurniture.filter(f => f && FURN[f.id] && Number.isFinite(f.x) && Number.isFinite(f.y))
          .map(f => ({ t: 'r', x: f.x, y: f.y, w: FURN[f.id].w, h: FURN[f.id].h, id: f.id,
                       items: FURN[f.id].storage ? cleanChest(f.items, FURN[f.id].slots) : undefined }))
      : [];
    if (BOSS && d.bossDefeated) { BOSS.defeated = true; BOSS.state = 'gone'; BOSS.hp = 0; BOSS.respawnAt = d.bossRespawnAt || 0; }
    if (Number.isFinite(d.towerLockUntil)) towerLockUntil = d.towerLockUntil;
    if (d.fishSkills && typeof d.fishSkills === 'object') {
      for (const k of FISH_SKILLS.map(x => x.key)) fishSkills[k] = clamp(Math.floor(num(d.fishSkills[k], 0)), 0, FISH_SKILL_MAX);
    }
    if (d.fishStats && typeof d.fishStats === 'object') {
      for (const k of FISH_CATCH_IDS) {
        const v = d.fishStats[k];
        if (v && Number.isFinite(v.n)) fishStats[k] = { n: Math.max(0, Math.floor(v.n)), best: Number.isFinite(v.best) ? v.best : 0 };
      }
    }
    if (d.scorpDefeated) { SCORP.defeated = true; SCORP.state = 'gone'; SCORP.hp = 0; SCORP.respawnAt = d.scorpRespawnAt || 0; }
    for (const id in STATUS_DEFS) if (d.statuses && Number.isFinite(d.statuses[id]) && d.statuses[id] > 0) statuses[id] = clamp(d.statuses[id], 0, STATUS_DEFS[id].dur);
    if (CAMPFIRE && d.campfire) {
      CAMPFIRE.raw = clamp(Math.floor(num(d.campfire.raw, 0)), 0, COOK_CAP);
      if (d.campfire.rawId && FISH_IDS.has(d.campfire.rawId)) CAMPFIRE.rawId = d.campfire.rawId;
      else if (CAMPFIRE.raw > 0) CAMPFIRE.rawId = 'fish_perch';   // старая сырая рыба из сохранения
      CAMPFIRE.cooked = Math.max(0, Math.floor(num(d.campfire.cooked, 0)));
      CAMPFIRE.prog = Math.max(0, num(d.campfire.prog, 0));
    }
    const q = d.quest || {};
    const done = q.done || {};
    quest.done = { iron: !!done.iron };
    for (const id in QUESTS) quest.done[id] = !!done[id];   // все квесты, включая forge
    quest.done.chop = quest.done.chop || !!q.completed;
    quest.done.scorp = !!d.scorpKilled;   // q.completed — старый формат сохранения
    quest.act = {};
    if (q.act && typeof q.act === 'object') {
      for (const id in q.act) if (QUESTS[id] && !quest.done[id]) { const raw = q.act[id]; const obj = raw && typeof raw === 'object'; quest.act[id] = { progress: clamp(num(obj ? raw.p : raw, 0), 0, QUESTS[id].target), until: obj ? (raw.u || 0) : 0 }; }
    }
    // старый формат: один активный квест
    const oldId = q.active === true ? 'chop' : q.active;
    if (oldId && QUESTS[oldId] && !quest.done[oldId] && !quest.act[oldId]) {
      quest.act[oldId] = { progress: clamp(num(q.progress, 0), 0, QUESTS[oldId].target) };
    }
    return true;
  } catch (e) {
    console.error('Не удалось загрузить сохранение:', e);
    try { const raw = localStorage.getItem(SAVE_KEY); if (raw) localStorage.setItem(SAVE_KEY + '_corrupt_' + Date.now(), raw); } catch (_) {}
    const backup = (() => { try { return localStorage.getItem(SAVE_BACKUP_KEY); } catch (_) { return null; } })();
    if (backup) {
      try { localStorage.setItem(SAVE_KEY, backup); toast('Сохранение повреждено. Восстановлена резервная копия.'); return loadGame(); }
      catch (restoreError) { console.error('Резервная копия повреждена:', restoreError); }
    }
    toast('Сохранение повреждено. Начата новая игра; автосохранение продолжит работать.');
    return false;
  }
}

// ---------- Волки ----------
let WOLF_HOME = { x: 0, y: 0 };   // логово стаи в лесу, задаётся в generateTerrain
let FOREST = { x0: 0, y0: 0, x1: 0, y1: 0 };  // лесной биом справа снизу
const WOLF_AGGRO = 200;      // стая замечает игрока на таком расстоянии
const WOLF_LEASH = 340;      // дальше от дома волки за игроком не гонятся
const WOLF_RING = 74;        // кольцо, по которому волки обходят игрока
const WOLF_STALK_SPEED = 130;
const WOLF_WINDUP = 0.3;     // замах перед прыжком: видно заранее, можно уклониться рывком
const WOLF_POUNCE_T = 0.32;
const WOLF_POUNCE_SPEED = 300;
const WOLF_RETREAT_T = 0.7;
const WOLF_MAX_ATTACKERS = 2; // одновременно прыгают не больше двух волков
const WOLF_BITE = 5;
const WOLF_REACH = 26;
const SPRINT_COST = 22;      // стамина в секунду при беге
const DASH_COST = 25;        // стамина за рывок (во время рывка волки промахиваются)
const SWING_ARC = 1.0;       // полуугол дуги удара, рад
const SWING_REACH = 80;      // дальность удара оружием
const ARC_INTERVAL = 0.4;    // оружие бьёт чаще, чем рубит дерево
const mouse = { x: 0, y: 0 };
window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });

let packAng = 0, packAlertT = 0, hitStop = 0;
let fadeA = 0;               // затемнение при переходе между локациями
// одиночные волки: появляются иногда по всему лесу и не возвращаются после смерти
let soloSpawnT = 6;
const SOLO_CAP = 4;
function spawnSoloWolf() {
  for (let tries = 0; tries < 60; tries++) {
    const x = FOREST.x0 + 60 + Math.random() * (FOREST.x1 - FOREST.x0 - 120);
    const y = FOREST.y0 + 60 + Math.random() * (FOREST.y1 - FOREST.y0 - 120);
    if (dst(x, y, player.x, player.y) < 500 || dst(x, y, WOLF_HOME.x, WOLF_HOME.y) < 320) continue;
    let free = true;
    for (const o of obstacles) {
      if (o.t === 'c' ? dst(x, y, o.x, o.y) < o.r + 30
                      : (x > o.x - 30 && x < o.x + o.w + 30 && y > o.y - 30 && y < o.y + o.h + 30)) { free = false; break; }
    }
    if (!free) continue;
    const a = Math.random() * Math.PI * 2;
    wolves.push({
      hx: x, hy: y, x, y, r: 14, hp: 6, maxHp: 6, alive: true, solo: true, gone: false,
      flash: 0, facing: a, vx: 0, vy: 0, wanderT: 0, respawnAt: 0,
      slot: a, state: 'home', stateT: 0, attackCD: 0, pdx: 0, pdy: 0,
    });
    return true;
  }
  return false;
}
const shake = { amp: 0 };
function addShake(a) { shake.amp = Math.max(shake.amp, a); }
function decayShake(dt) { shake.amp *= Math.exp(-dt * 12); if (shake.amp < 0.05) shake.amp = 0; }
const dst = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const wolves = [];
function placeWolfPack() {
  wolves.length = 0;
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const hx = WOLF_HOME.x + Math.cos(a) * 46, hy = WOLF_HOME.y + Math.sin(a) * 46;
    wolves.push({
      hx, hy, x: hx, y: hy, r: 14, hp: 6, maxHp: 6, alive: true,
      flash: 0, facing: a, vx: 0, vy: 0, wanderT: 0, respawnAt: 0,
      slot: a, state: 'home', stateT: 0, attackCD: 0, pdx: 0, pdy: 0,
    });
  }
}
const bushes = [];         // кусты с ягодами
const cottons = [];        // кусты хлопка
const stones = [];         // камни на земле, подбираются ходьбой
const hides = [];          // шкуры на земле
const groundLoot = [];
const cacti = [];          // кактусы пустыни (только на поляне)     // кости и редкие предметы, упавшие с врагов
let lastBiteT = -10;

function heldWeapon() {
  const st = hotbarItems[selectedSlot];
  return st && ITEMS[st.id].damage ? ITEMS[st.id] : null;
}

function spawnBurst(x, y, n, colors, sp) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.6);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.3 + Math.random() * 0.25, max: 0.55,
      size: 2 + Math.random() * 2, color: colors[i % colors.length]
    });
  }
}

function playerHurt(dmg, sx, sy) {
  dmg = Math.max(1, dmg - armorDef());   // броня снижает каждый удар
  player.hp -= dmg;
  player.hurtT = 0.25;
  lastBiteT = gameTime;
  const d = dst(player.x, player.y, sx, sy) || 1;
  player.vx = (player.x - sx) / d * 320;          // отбрасывает от укуса
  player.vy = (player.y - sy) / d * 320;
  addShake(7);
  hitStop = Math.max(hitStop, 0.05);
  spawnBurst(player.x, player.y, 8, ['#c94a4a', '#ff8a80', '#ffd0c8'], 110);
  floaters.push({ x: player.x, y: player.y - 30, text: '-' + dmg, color: '#ff6b6b', t: 0, life: 0.9 });
  if (player.hp <= 0) playerDied();
}
function playerDied() {
  if (player.deadT > 0) return;
  const lost = Math.floor(player.coins * 0.2);
  player.coins -= lost;
  document.getElementById('coinVal').textContent = player.coins;
  player.deadT = 3;
  player.vx = 0; player.vy = 0;
  document.getElementById('deathOv').classList.remove('hidden');
  toast(lost > 0 ? `Ты потерял ${lost} монет (20%)` : 'Ты потерял сознание');
}
function updateDeath(dt) {
  player.deadT -= dt;
  const ov = document.getElementById('deathOv');
  ov.textContent = 'Возрождение через ' + Math.max(1, Math.ceil(player.deadT));
  if (player.deadT <= 0) respawnPlayer();
}
function respawnPlayer() {
  player.deadT = 0;
  document.getElementById('deathOv').classList.add('hidden');
  player.hp = player.maxHp;
  player.stamina = maxStamina();
  player.vx = 0; player.vy = 0;
  player.hurtT = 0;
  const rp = loc === 'mine' ? MINE.spawn : loc === 'home' ? HOME.spawn : { x: 300, y: pathY(300 / WORLD_W) };
  player.x = rp.x; player.y = rp.y;
  packAlertT = 0;
  for (const w of wolves) if (w.alive) { w.x = w.hx; w.y = w.hy; w.state = 'home'; }
  for (const sk of skeletons) if (sk.alive) { sk.x = sk.hx; sk.y = sk.hy; sk.state = 'idle'; }
  resetBoss();
  toast('Волки отогнали тебя. Ты очнулся у дома.');
}
function wolfBite(w) {
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
    return;
  }
  playerHurt(WOLF_BITE, w.x, w.y);
}
function startRetreat(w) {
  const d = dst(w.x, w.y, player.x, player.y) || 1;
  w.state = 'retreat';
  w.stateT = WOLF_RETREAT_T;
  w.vx = -(player.x - w.x) / d * 140;             // отскакивает после укуса или промаха
  w.vy = -(player.y - w.y) / d * 140;
}

function hitWolf(w, dmg, crit) {
  w.hp -= dmg;
  w.flash = 0.15;
  w.state = 'stun';                               // удар сбивает с прыжка и отбрасывает
  w.stateT = 0.35;
  const dx = w.x - player.x, dy = w.y - player.y, d = Math.hypot(dx, dy) || 1;
  w.vx = dx / d * 170; w.vy = dy / d * 170;
  floaters.push({ x: w.x, y: w.y - 24, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#ff9b8a', t: 0, life: 0.9 });
  spawnBurst(w.x, w.y, 6, ['#e8e2d6', '#9aa0a8'], 110);
  hitStop = Math.max(hitStop, 0.04);
  addShake(2.5);
  if (w.hp <= 0) killWolf(w);
}
// удар оружием по дуге в сторону курсора
function strikeArc(weapon) {
  chop.swingCD = ARC_INTERVAL;
  chop.swingT = 0;
  player.stamina -= SWING_COST;
  chop.trails.push({ ang: chop.aimAng, life: 0.16, max: 0.16 });
  let hit = false;
  for (const w of wolves) {
    if (!w.alive) continue;
    const dx = w.x - player.x, dy = w.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitWolf(w, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(w);
    hit = true;
  }
  if (loc === 'surface' || loc === 'mine') for (const sk of skeletons) {
    if (!sk.alive) continue;
    const dx = sk.x - player.x, dy = sk.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitSkeleton(sk, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(sk);
    hit = true;
  }
  for (const q of [towerQueen()].filter(Boolean)) {
    if (!q.alive) continue;
    const dx = q.x - player.x, dy = q.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH + 30) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitQueen(q, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(q);
    hit = true;
  }
  for (const sm of towerSummons()) {
    if (!sm.alive) continue;
    const dx = sm.x - player.x, dy = sm.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitSummon(sm, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(sm);
    hit = true;
  }
  for (const m of towerMages()) {
    if (!m.alive) continue;
    const dx = m.x - player.x, dy = m.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitMage(m, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(m);
    hit = true;
  }
  if (loc === 'east' || loc === 'sandmine') for (const sn of curSnakes()) {
    if (!sn.alive) continue;
    const dx = sn.x - player.x, dy = sn.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitSnake(sn, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(sn);
  }
  if (loc === 'surface') for (const b of bears.slice()) {
    const dx = b.x - player.x, dy = b.y - player.y;
    if (Math.hypot(dx, dy) > SWING_REACH + BEAR.r) continue;
    let diff = Math.atan2(dy, dx) - chop.aimAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > SWING_ARC) continue;
    const crit = Math.random() < critChance();
    hitBear(b, weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(b);
    hit = true;
  }
  if (bossActive()) {
    const dx = BOSS.x - player.x, dy = BOSS.y - player.y;
    if (Math.hypot(dx, dy) < SWING_REACH + 40) {
      let diff = Math.atan2(dy, dx) - chop.aimAng;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) < SWING_ARC + 0.3) {
        const crit = Math.random() < critChance();
        hitBoss(weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(BOSS);
        hit = true;
      }
    }
  }
  if (scorpActive()) {
    const dx = SCORP.x - player.x, dy = SCORP.y - player.y;
    if (Math.hypot(dx, dy) < SWING_REACH + 44) {
      let diff = Math.atan2(dy, dx) - chop.aimAng;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) < SWING_ARC + 0.3) {
        const crit = Math.random() < critChance();
        hitScorp(weapon.damage * (weapon.tool ? 1 : dmgMult()) * (crit ? 2 : 1) * satiatedMul(), crit); if (weapon.poison) poisonEnemy(SCORP);
        hit = true;
      }
    }
  }
  if (hit) playChop();
}
function killWolf(w) {
  w.alive = false;
  monsterCoins(w.x, w.y, 5);
  if (w.solo) w.gone = true;
  w.state = 'home';
  w.respawnAt = gameTime + 60;
  gainXp(15);
  hides.push({ x: w.x, y: w.y, t: 0, bob: Math.random() * 6 });
  if (Math.random() < 0.2) groundLoot.push({ x: w.x + 10, y: w.y + 4, t: 0, bob: Math.random() * 6, id: 'forest_essence' });
  spawnBurst(w.x, w.y, 12, ['#e8e2d6', '#9aa0a8', '#c9b49a'], 150);
  hitStop = Math.max(hitStop, 0.09);
  addShake(6);
  if (qActive('wolf')) {
    addQuestProgress('wolf');
    const st = quest.act.wolf;
    toast(st.progress >= QUESTS.wolf.target
      ? 'Все волки повержены. Вернись к Вальтеру.'
      : `Волков убито: ${st.progress}/${QUESTS.wolf.target}`);
  }
  saveGame();
}

function activeAttackers() {
  let n = 0;
  for (const w of wolves) if (w.alive && (w.state === 'windup' || w.state === 'pounce')) n++;
  return n;
}
function wolfSeparation(w) {                       // волки не слипаются в один комок
  let x = 0, y = 0;
  for (const o of wolves) {
    if (o === w || !o.alive) continue;
    const dx = w.x - o.x, dy = w.y - o.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 34) { x += dx / d * (34 - d); y += dy / d * (34 - d); }
  }
  return { x, y };
}
function wolfWander(w, dt) {                       // спокойствие: бродят возле логова
  const dh = dst(w.x, w.y, w.hx, w.hy);
  w.wanderT -= dt;
  if (dh > 60) {
    w.vx = (w.hx - w.x) / dh * 45;
    w.vy = (w.hy - w.y) / dh * 45;
  } else if (w.wanderT <= 0) {
    w.wanderT = 1.5 + Math.random() * 2.5;
    const a = Math.random() * Math.PI * 2;
    const sp = Math.random() < 0.4 ? 0 : 35;
    w.vx = Math.cos(a) * sp; w.vy = Math.sin(a) * sp;
  }
}
// охота: обходят игрока по кольцу, ждут удобного момента и прыгают
function wolfStalk(w) {
  const a = w.slot + packAng;
  const tx = player.x + Math.cos(a) * WOLF_RING, ty = player.y + Math.sin(a) * WOLF_RING;
  const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(WOLF_STALK_SPEED * 1.6, d * 5 + 20);
  const sep = wolfSeparation(w);
  w.vx = dx / d * sp + sep.x * 2;
  w.vy = dy / d * sp + sep.y * 2;
  if (dst(w.x, w.y, player.x, player.y) < WOLF_RING + 16 && w.attackCD <= 0 && activeAttackers() < WOLF_MAX_ATTACKERS) {
    w.state = 'windup';
    w.stateT = WOLF_WINDUP;
    w.vx = 0; w.vy = 0;
  }
}

// ---------- Медведь в лесу: сильнее скелетов, бродит по лесу ----------
const BEAR = { hp: 100, dmg: 24, r: 22, aggro: 200, speed: 115, wander: 35, reach: 44, cd: 1.4, count: 1, respawn: 60, windupT: 0.6, charge: 240 };
let bearPlayerV = { x: 0, y: 0 };   // скорость игрока по его перемещению, для упреждения
const bears = [];
let bearT = 0;   // отсчёт до появления нового медведя
function spawnBear() {
  for (let tries = 0; tries < 80; tries++) {
    const x = FOREST.x0 + 60 + Math.random() * (FOREST.x1 - FOREST.x0 - 120);
    const y = FOREST.y0 + 60 + Math.random() * (FOREST.y1 - FOREST.y0 - 120);
    if (dst(x, y, player.x, player.y) < 400 || !freeAt(x, y, BEAR.r + 4)) continue;
    bears.push({ x, y, vx: 0, vy: 0, hp: BEAR.hp, maxHp: BEAR.hp, flash: 0, stun: 0, attackCD: 0, wanderT: 0, facing: Math.random() * 6.28 });
    return;
  }
}
function bearAttack(b) {
  b.attackCD = BEAR.cd;
  if (player.dashTime > 0 || Math.random() < dodgeChance()) {
    floaters.push({ x: player.x, y: player.y - 30, text: 'уклон', color: '#9fd0ff', t: 0, life: 0.8 });
    return;
  }
  playerHurt(BEAR.dmg, b.x, b.y);
  lastBiteT = gameTime;
}
function hitBear(b, dmg, crit) {
  b.hp -= dmg;
  b.flash = 0.15;
  b.stun = 0.2;
  const dx = b.x - player.x, dy = b.y - player.y, d = Math.hypot(dx, dy) || 1;
  b.vx = dx / d * 110; b.vy = dy / d * 110;
  floaters.push({ x: b.x, y: b.y - 30, text: (crit ? 'КРИТ -' : '-') + Math.max(1, Math.round(dmg)), color: crit ? '#ffd166' : '#ff9b8a', t: 0, life: 0.9 });
  spawnBurst(b.x, b.y, 8, ['#6b4a2e', '#3a2616'], 130);
  hitStop = Math.max(hitStop, 0.05);
  addShake(3);
  if (b.hp <= 0) killBear(b);
}
function killBear(b) {
  bears.splice(bears.indexOf(b), 1);
  monsterCoins(b.x, b.y, 25);
  bearT = BEAR.respawn;
  gainXp(40);
  // добыча: 1–5 эссенций леса и 1–3 шкуры
  const ess = 1 + Math.floor(Math.random() * 5), hide = 1 + Math.floor(Math.random() * 3);
  const drop = (id) => groundLoot.push({ x: b.x + (Math.random() * 30 - 15), y: b.y + (Math.random() * 30 - 15), t: 0, bob: Math.random() * 6, id });
  for (let i = 0; i < ess; i++) drop('forest_essence');
  for (let i = 0; i < hide; i++) drop('wolf_hide');
  spawnBurst(b.x, b.y, 20, ['#6b4a2e', '#3a2616', '#c9b49a'], 170);
  playFall();
  toast('Медведь повержен');
}
function updateBears(dt) {
  if (loc !== 'surface') return;
  if (dt > 0) { bearPlayerV = { x: (player.x - (bearPlayerV.px ?? player.x)) / dt, y: (player.y - (bearPlayerV.py ?? player.y)) / dt, px: player.x, py: player.y }; }
  if (bears.length < BEAR.count) {
    bearT -= dt;
    if (bearT <= 0) { spawnBear(); bearT = 30; }
  }
  for (const b of bears) {
    b.flash = Math.max(0, b.flash - dt);
    b.attackCD = Math.max(0, b.attackCD - dt);
    const dp = dst(b.x, b.y, player.x, player.y);
    if (b.state === 'charge') {
      // рывок к игроку: если доскочил — бьёт, если нет — останавливается
      b.stateT -= dt;
      const nx = b.x + b.cvx * dt, ny = b.y + b.cvy * dt;
      if (freeAt(nx, b.y, BEAR.r)) b.x = nx;
      if (freeAt(b.x, ny, BEAR.r)) b.y = ny;
      b.facing = Math.atan2(b.cvy, b.cvx);
      if (dst(b.x, b.y, player.x, player.y) <= BEAR.reach) { b.state = 'idle'; bearAttack(b); }
      else if (b.stateT <= 0) { b.state = 'idle'; floaters.push({ x: b.x, y: b.y - 30, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 }); }
      continue;
    }
    if (b.state === 'windup') {
      // замах: жёлтое кольцо, медведь стоит и целится; удар решается в конце замаха
      b.stateT -= dt;
      b.vx = 0; b.vy = 0;
      b.facing = Math.atan2(player.y - b.y, player.x - b.x);
      if (b.stateT <= 0) {
        b.state = 'idle';
        if (dp <= BEAR.reach + 14) bearAttack(b);
        else if (dp <= BEAR.reach + 110) {
          // игрок чуть отошёл: медведь бросается вдогонку
          const spd = BEAR.charge;
          b.state = 'charge'; b.stateT = 0.35;
          b.cvx = (player.x - b.x) / (dp || 1) * spd; b.cvy = (player.y - b.y) / (dp || 1) * spd;
        } else floaters.push({ x: b.x, y: b.y - 30, text: 'мимо', color: '#9fd0ff', t: 0, life: 0.8 });
      }
      continue;
    }
    if (b.stun > 0) {
      b.stun -= dt;
      b.vx *= Math.max(0, 1 - 6 * dt); b.vy *= Math.max(0, 1 - 6 * dt);
    } else if (dp < BEAR.aggro) {
      // умнее: целится туда, где игрок будет, кружит у дистанции удара и ждёт момент
      const enraged = b.hp < b.maxHp * 0.5;
      const spd = enraged ? BEAR.speed * 1.2 : BEAR.speed;
      const pvx = bearPlayerV.x, pvy = bearPlayerV.y;
      const lead = 0.35;
      const tx = player.x + pvx * lead, ty = player.y + pvy * lead;
      if (dp > BEAR.reach + 70) {
        const td = dst(b.x, b.y, tx, ty) || 1;
        b.vx = (tx - b.x) / td * spd; b.vy = (ty - b.y) / td * spd;
      } else if (dp > BEAR.reach - 8) {
        // кружит вокруг игрока, меняя сторону
        b.orbitT = (b.orbitT || 0) - dt;
        if (!b.orbitDir || b.orbitT <= 0) { b.orbitDir = Math.random() < 0.5 ? -1 : 1; b.orbitT = 1 + Math.random() * 1.5; }
        const ang = Math.atan2(b.y - player.y, b.x - player.x) + b.orbitDir * 1.1 * dt;
        const ox = player.x + Math.cos(ang) * (BEAR.reach - 4), oy = player.y + Math.sin(ang) * (BEAR.reach - 4);
        const od = dst(b.x, b.y, ox, oy) || 1;
        b.vx = (ox - b.x) / od * spd * 0.8; b.vy = (oy - b.y) / od * spd * 0.8;
      } else {
        // слишком близко: отходит, чтобы не получить удар в упор
        b.vx = -(player.x - b.x) / (dp || 1) * spd * 0.4; b.vy = -(player.y - b.y) / (dp || 1) * spd * 0.4;
      }
      if (dp <= BEAR.reach + 4 && b.attackCD <= 0) {
        b.state = 'windup';
        b.stateT = BEAR.windupT * (enraged ? 0.7 : 1);
        b.attackCD = BEAR.cd * (enraged ? 0.6 : 1);
        b.vx = 0; b.vy = 0;
      }
    } else {
      // бродит по лесу
      b.wanderT -= dt;
      if (b.wanderT <= 0) {
        b.wanderT = 2 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() < 0.3 ? 0 : BEAR.wander;
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
      }
    }
    // держимся в лесу, сквозь деревья и постройки не ходим
    const nx = clamp(b.x + b.vx * dt, FOREST.x0, FOREST.x1), ny = clamp(b.y + b.vy * dt, FOREST.y0, FOREST.y1);
    if (freeAt(nx, b.y, BEAR.r)) b.x = nx; else b.vx = 0;
    if (freeAt(b.x, ny, BEAR.r)) b.y = ny; else b.vy = 0;
    if (Math.hypot(b.vx, b.vy) > 1) b.facing = Math.atan2(b.vy, b.vx);
    if (dp < BEAR.aggro && dp <= BEAR.reach) b.facing = Math.atan2(player.y - b.y, player.x - b.x);
  }
}
function drawBear(b) {
  const f = b.facing;
  const step = Math.hypot(b.vx, b.vy) > 1 ? Math.sin(performance.now() / 120) * 2 : 0;
  ctx.save();
  if (b.state === 'windup') {
    const k = Math.min(1, Math.max(0, 1 - b.stateT / BEAR.windupT));
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 + 0.5 * k})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(b.x, b.y, 44 + 8 * (1 - k), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(b.x + 4, b.y + 12, 24, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.4)'; ctx.fill();
  const body = b.flash > 0 ? '#c9b49a' : '#5a3d26';
  // ноги
  ctx.fillStyle = '#2a1a0e';
  ctx.beginPath(); ctx.ellipse(b.x - 10 + step, b.y + 12, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(b.x + 10 - step, b.y + 12, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
  // туловище
  ctx.beginPath(); ctx.ellipse(b.x, b.y, 20, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = '#2a1a0e'; ctx.lineWidth = 2; ctx.stroke();
  // голова смотрит в сторону движения
  const hx = b.x + Math.cos(f) * 14, hy = b.y - 6 + Math.sin(f) * 8;
  ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx - 7, hy - 9, 4, 0, Math.PI * 2); ctx.fillStyle = '#2a1a0e'; ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 7, hy - 9, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(hx + Math.cos(f) * 5, hy + 4, 5, 3.5, 0, 0, Math.PI * 2); ctx.fillStyle = '#c9a77c'; ctx.fill();
  ctx.fillStyle = '#ff5c4d';
  ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 3 - 4, hy - 2, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 3 + 4, hy - 2, 1.8, 0, Math.PI * 2); ctx.fill();
  // полоска здоровья, когда ранен
  if (b.hp < b.maxHp) {
    const w = 40, ratio = Math.max(0, b.hp) / b.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(b.x - w / 2, b.y - 34, w, 5);
    ctx.fillStyle = '#c94a3a'; ctx.fillRect(b.x - w / 2, b.y - 34, w * ratio, 5);
  }
  ctx.restore();
}
// регенерация здоровья работает везде, включая вторую локацию
function updateRegen(dt) {
  if (player.hp < player.maxHp && gameTime - lastBiteT > 5) {
    player.hp = Math.min(player.maxHp, player.hp + hpRegen() * dt);
  }
}
function updateWolves(dt) {
  player.hurtT = Math.max(0, (player.hurtT || 0) - dt);
  decayShake(dt);
  const canChase = dst(player.x, player.y, WOLF_HOME.x, WOLF_HOME.y) < WOLF_LEASH;
  // одного заметили — вся стая поднимается
  if (canChase && wolves.some(w => w.alive && dst(w.x, w.y, player.x, player.y) < WOLF_AGGRO)) packAlertT = 4;
  packAlertT = Math.max(0, packAlertT - dt);
  const hunting = canChase && packAlertT > 0;
  packAng += dt * 0.5;

  // иногда появляется новый одиночный волк, пока их меньше лимита
  if (loc === 'surface') soloSpawnT -= dt;
  if (loc === 'surface' && soloSpawnT <= 0) {
    soloSpawnT = 12 + Math.random() * 18;
    for (let i = wolves.length - 1; i >= 0; i--) if (wolves[i].gone) wolves.splice(i, 1);
    if (wolves.filter(w => w.solo).length < SOLO_CAP) spawnSoloWolf();
  }

  for (const w of wolves) {
    if (!w.alive) {
      if (w.solo) continue;
      if (gameTime >= w.respawnAt) { w.alive = true; w.hp = w.maxHp; w.x = w.hx; w.y = w.hy; w.state = 'home'; }
      continue;
    }
    w.flash = Math.max(0, w.flash - dt);
    w.attackCD = Math.max(0, w.attackCD - dt);
    w.stateT -= dt;
    // одиночный волк реагирует сам за себя и тоже держится у своего места
    const hunt = w.solo
      ? dst(w.x, w.y, player.x, player.y) < WOLF_AGGRO && dst(player.x, player.y, w.hx, w.hy) < WOLF_LEASH
      : hunting;
    if (!hunt) {
      w.state = 'home';
      wolfWander(w, dt);
    } else if (w.state === 'stun') {
      w.vx *= Math.max(0, 1 - 6 * dt);
      w.vy *= Math.max(0, 1 - 6 * dt);
      if (w.stateT <= 0) w.state = 'stalk';
    } else if (w.state === 'windup') {
      w.vx = 0; w.vy = 0;
      if (w.stateT <= 0) {
        const d = dst(w.x, w.y, player.x, player.y) || 1;
        w.pdx = (player.x - w.x) / d;             // прыжок в тот момент, где игрок был в конце замаха
        w.pdy = (player.y - w.y) / d;
        w.state = 'pounce';
        w.stateT = WOLF_POUNCE_T;
      }
    } else if (w.state === 'pounce') {
      w.vx = w.pdx * WOLF_POUNCE_SPEED;
      w.vy = w.pdy * WOLF_POUNCE_SPEED;
      if (dst(w.x, w.y, player.x, player.y) < WOLF_REACH + player.radius) {
        wolfBite(w);
        startRetreat(w);
      } else if (w.stateT <= 0) {
        startRetreat(w);
      }
    } else if (w.state === 'retreat') {
      w.vx *= Math.max(0, 1 - 4 * dt);
      w.vy *= Math.max(0, 1 - 4 * dt);
      if (w.stateT <= 0) { w.state = 'stalk'; w.attackCD = 0.7 + Math.random() * 0.9; }
    } else {
      wolfStalk(w);
    }
    w.x = clamp(w.x + w.vx * dt, 20, WORLD_W - 20);
    w.y = clamp(w.y + w.vy * dt, 20, WORLD_H - 20);
    if (Math.hypot(w.vx, w.vy) > 1) w.facing = Math.atan2(w.vy, w.vx);
  }
}

function updateBushes(dt) {
  for (const c of cottons) {
    if (c.puffs >= 3) continue;
    c.regrowT += dt;
    if (c.regrowT >= 40) { c.puffs++; c.regrowT = 0; }
  }
  for (const b of bushes) {
    if (b.berries >= 3) continue;
    b.regrowT += dt;
    if (b.regrowT >= 40) { b.berries++; b.regrowT = 0; }
  }
}
// E у входа в гору: входит в отдельную локацию — шахту; у лестницы внутри — выходит обратно
function enterLocation(x, y, msg) {
  player.x = x; player.y = y;
  player.vx = 0; player.vy = 0;
  fadeA = 1;
  toast(msg);
}

// ---------- Дом с красной крышей (после квеста Освальда) ----------
// внутри — пустая комната с кроватью; вход по E у двери, выход по E у порога
const HOME = { W: 1200, H: 700, RX: 80, RY: 110, RW: 740, RH: 480, canvas: null, built: false, obs: null, spawn: null, exit: null };
let homeOwned = false;
function homeDoorOut() { return { x: HOUSE3.hx + 56, y: HOUSE3.hy + 252 }; }
function buildHome() {
  const { W, H, RX, RY, RW, RH } = HOME;
  const T = 30;
  // малая комната справа: её левая стена — правая стена большой комнаты, с проёмом посередине
  const SX = RX + RW - T, SY = RY + 120, SW = 300, SH = 300;
  HOME.canvas = document.createElement('canvas');
  HOME.canvas.width = W; HOME.canvas.height = H;
  const g = HOME.canvas.getContext('2d');
  g.fillStyle = '#16120e';
  g.fillRect(0, 0, W, H);
  // пол из досок
  const floor = (x, y, w, h) => {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let xx = x; xx < x + w; xx += 40) {
      g.fillStyle = ((xx - x) / 40) % 2 ? '#6b4a2b' : '#63432a';
      g.fillRect(xx, y, 40, h);
    }
    g.strokeStyle = 'rgba(30, 18, 8, 0.45)'; g.lineWidth = 1;
    for (let xx = x; xx <= x + w; xx += 40) { g.beginPath(); g.moveTo(xx + 0.5, y); g.lineTo(xx + 0.5, y + h); g.stroke(); }
    g.restore();
  };
  floor(RX, RY, RW, RH);
  floor(SX, SY, SW, SH);
  // коврик у входа
  g.fillStyle = '#7a3b2a'; g.fillRect(RX + RW / 2 - 40, RY + RH - 80, 80, 44);
  g.strokeStyle = '#d9a441'; g.lineWidth = 2; g.strokeRect(RX + RW / 2 - 36, RY + RH - 76, 72, 36);
  // стены из брёвен
  const logWall = (x, y, w, h) => {
    g.fillStyle = '#5b3a1e'; g.fillRect(x, y, w, h);
    g.fillStyle = '#4a2c14';
    for (let yy = y; yy < y + h; yy += 10) g.fillRect(x, yy, w, 1);
    g.fillStyle = 'rgba(255, 220, 160, 0.08)';
    g.fillRect(x, y, w, 3);
  };
  // большая комната
  logWall(RX, RY, RW, T);
  logWall(RX, RY, T, RH);
  logWall(RX + RW - T, RY, T, 230);                 // правая стена до проёма
  logWall(RX + RW - T, 400, T, RY + RH - 400);       // правая стена после проёма
  logWall(RX, RY + RH - T, RW / 2 - 30, T);
  logWall(RX + RW / 2 + 30, RY + RH - T, RW / 2 - 30, T);
  // косяки входной двери
  g.fillStyle = '#3c2716';
  g.fillRect(RX + RW / 2 - 34, RY + RH - T, 4, T);
  g.fillRect(RX + RW / 2 + 30, RY + RH - T, 4, T);
  // малая комната
  logWall(SX, SY, SW, T);
  logWall(SX, SY + SH - T, SW, T);
  logWall(SX + SW - T, SY, T, SH);
  // кровать в большой комнате, в левом верхнем углу
  const bx = RX + 60, by = RY + 50;
  g.fillStyle = '#4a2c14'; g.fillRect(bx - 3, by - 3, 102, 156);
  g.fillStyle = '#5b3a1e'; g.fillRect(bx, by, 96, 150);
  g.fillStyle = '#e8e2d6'; g.fillRect(bx + 8, by + 8, 80, 34);       // подушка
  g.fillStyle = 'rgba(0, 0, 0, 0.12)'; g.fillRect(bx + 8, by + 40, 80, 3);
  g.fillStyle = '#8f3b3b'; g.fillRect(bx + 6, by + 52, 84, 92);      // одеяло
  g.fillStyle = '#a84a4a'; g.fillRect(bx + 6, by + 52, 84, 6);
  g.fillStyle = 'rgba(0, 0, 0, 0.18)'; g.fillRect(bx + 6, by + 140, 84, 4);
  // верстак у правой стены большой комнаты
  HOME.bench = { x: RX + RW - 150, y: RY + 70, w: 100, h: 46 };
  HOME.bench.cx = HOME.bench.x + HOME.bench.w / 2;
  HOME.bench.cy = HOME.bench.y + HOME.bench.h / 2;
  const bn = HOME.bench;
  g.fillStyle = 'rgba(0, 0, 0, 0.3)'; g.fillRect(bn.x + 4, bn.y + 6, bn.w, bn.h);
  g.fillStyle = '#4a2c14'; g.fillRect(bn.x - 2, bn.y - 2, bn.w + 4, bn.h + 4);
  g.fillStyle = '#8a5d33'; g.fillRect(bn.x, bn.y, bn.w, bn.h);
  g.fillStyle = '#a0703f'; g.fillRect(bn.x + 4, bn.y + 4, bn.w - 8, 6);
  g.fillStyle = '#5a3a1e'; g.fillRect(bn.x + 8, bn.y + bn.h - 4, 8, 6); g.fillRect(bn.x + bn.w - 16, bn.y + bn.h - 4, 8, 6);
  g.fillStyle = '#8f9399'; g.fillRect(bn.x + 30, bn.y + 14, 18, 6);   // молоток
  g.fillStyle = '#5a3a1e'; g.fillRect(bn.x + 44, bn.y + 16, 4, 14);
  g.fillStyle = '#9aa0a8'; g.fillRect(bn.x + 62, bn.y + 14, 22, 3);   // пила
  // мягкое затемнение по краям
  const vg = g.createRadialGradient(RX + RW / 2, H / 2, 200, RX + RW / 2, H / 2, 620);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vg.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  g.fillStyle = vg;
  g.fillRect(RX, RY, SX + SW - RX, RH);
  HOME.obs = [
    { t: 'r', x: RX, y: RY, w: RW, h: T },
    { t: 'r', x: RX, y: RY, w: T, h: RH },
    { t: 'r', x: RX + RW - T, y: RY, w: T, h: 230 },
    { t: 'r', x: RX + RW - T, y: 400, w: T, h: RY + RH - 400 },
    { t: 'r', x: RX, y: RY + RH - T, w: RW / 2 - 30, h: T },
    { t: 'r', x: RX + RW / 2 + 30, y: RY + RH - T, w: RW / 2 - 30, h: T },
    { t: 'r', x: bx, y: by, w: 96, h: 150 },
    { t: 'r', x: SX, y: SY, w: SW, h: T },
    { t: 'r', x: SX, y: SY + SH - T, w: SW, h: T },
    { t: 'r', x: SX + SW - T, y: SY, w: T, h: SH },
    { t: 'r', x: HOME.bench.x, y: HOME.bench.y, w: HOME.bench.w, h: HOME.bench.h },
    ...homeFurniture
  ];
  HOME.spawn = { x: RX + RW / 2, y: RY + RH - 110 };
  HOME.exit = { x: RX + RW / 2, y: RY + RH + 6 };
  HOME.built = true;
}
function enterHome() {
  if (!HOME.built) buildHome();
  const lists = surfLists();
  const stash = {};
  for (const k in lists) stash[k] = lists[k].splice(0, lists[k].length);
  surf = { W: WORLD_W, H: WORLD_H, obs: obstacles.splice(0, obstacles.length), stash };
  WORLD_W = HOME.W; WORLD_H = HOME.H;
  obstacles.push(...HOME.obs);
  loc = 'home';
  enterLocation(HOME.spawn.x, HOME.spawn.y, 'Вы вошли в дом.');
}
function leaveHome() {
  const lists = surfLists();
  for (const k in lists) { lists[k].length = 0; lists[k].push(...surf.stash[k]); }
  obstacles.splice(0, obstacles.length);
  obstacles.push(...surf.obs);
  WORLD_W = surf.W; WORLD_H = surf.H;
  loc = 'surface';
  surf = null;
  const d = homeDoorOut();
  enterLocation(d.x, d.y, 'Вы вышли из дома.');
}
function grantHome() {
  if (homeOwned) return;
  homeOwned = true;
  showBanner('Открыт новый дом', 'Дом с красной крышей теперь твой. Дверь у пристройки.');
}
// подсказки «E - ...» над интерактивными местами (рисуются в мировых координатах)
function drawHint(x, top, text, dim) {
  ctx.save();
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(20, 22, 26, 0.92)';
  ctx.strokeStyle = dim ? '#5a5a62' : '#9fd0ff';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.rect(x - w / 2, top, w, 20); ctx.fill(); ctx.stroke();
  ctx.fillStyle = dim ? '#9a9aa3' : '#e6e6ea';
  ctx.fillText(text, x, top + 10);
  ctx.restore();
}
function drawWorldHints() {
  if (loc === 'mine' && MINE.door) {
    const d = MINE.door;
    drawMineDoor();
    if (!mineDoorOpen && Math.hypot(player.x - (d.x + d.w / 2), player.y - (d.y + d.h / 2)) < 90) {
      const hasKey = countOf('bone_key') > 0;
      drawHint(d.x - 80, d.y - 26, hasKey ? 'E - Открыть' : 'Требуется костяной ключ', !hasKey);
    }
  }
  if (loc === 'surface' && HOUSE3) {
    const d = homeDoorOut();
    if (Math.hypot(player.x - d.x, player.y - d.y) < 90) {
      drawHint(d.x, d.y + 8, homeOwned ? 'E - Войти' : 'Заперто', !homeOwned);
    }
  }
  if (loc === 'surface' && MOUNTAIN && MOUNTAIN.cave) {
    const c = MOUNTAIN.cave;
    if (Math.hypot(player.x - c.x, player.y - c.y) < 90) drawHint(c.x, c.y - 44, 'E - Войти');
  }
  if (loc === 'home') {
    const bn = HOME.bench;
    if (Math.hypot(player.x - bn.cx, player.y - bn.cy) < 70) drawHint(bn.cx, bn.y - 28, 'E - Верстак');
    if (ritualCircleOwned && Math.hypot(player.x - RITUAL_CIRCLE.x, player.y - RITUAL_CIRCLE.y) < 110) drawHint(RITUAL_CIRCLE.x, RITUAL_CIRCLE.y - 104, 'E - Открыть ритуальный круг');
    drawHomeFurniture();
    if (furnTarget()) drawFurnPreview();
    else for (const f of homeFurniture) {
      if (Math.hypot(player.x - (f.x + f.w / 2), player.y - (f.y + f.h / 2)) < 56) drawHint(f.x + f.w / 2, f.y - 26, FURN[f.id].storage ? 'E - Открыть · R - Забрать' : 'R - Забрать');
    }
  }
}
// ---------- Мебель в доме: R — поставить перед собой, E — забрать ----------
const FURN = { chest: { w: 44, h: 30, name: 'Сундук', storage: true, slots: 16 } };
let homeFurniture = [];   // { t, x, y, w, h, id } — те же объекты лежат в препятствиях дома
function rectsHit(a, b, m = 0) {
  return a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
}
// ---------- Окно сундука: 16 ячеек внутри, рюкзак снизу ----------
let chestOpen = null;   // открытый сундук (объект из homeFurniture) или null
function nearChest() {
  let best = null, bd = 56;
  for (const f of homeFurniture) {
    if (!FURN[f.id].storage) continue;
    const dd = Math.hypot(player.x - (f.x + f.w / 2), player.y - (f.y + f.h / 2));
    if (dd < bd) { bd = dd; best = f; }
  }
  return best;
}
function cleanChest(arr, n) {
  return Array.from({ length: n }, (_, i) => {
    const st = Array.isArray(arr) ? arr[i] : null;
    return st && ITEMS[st.id] ? { id: st.id, count: Math.max(1, Number(st.count) || 1) } : null;
  });
}
function openChest(f) {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen || mapOpen || workbenchOpen || chestOpen) return;
  if (!f.items) f.items = cleanChest([], FURN[f.id].slots);
  chestOpen = f;
  keys.clear();
  renderChest();
  document.getElementById('chest').classList.remove('hidden');
}
function closeChest() {
  chestOpen = null;
  document.getElementById('chest').classList.add('hidden');
  saveGame();
}
function renderChest() {
  if (!chestOpen) return;
  document.getElementById('chestSlots').innerHTML = chestOpen.items.map((st, i) =>
    `<div class="slot fbag" data-chs="${i}">${slotHTML(st, false)}</div>`).join('');
  document.getElementById('chestBag').innerHTML = backpack.map((st, i) =>
    `<div class="slot fbag" data-chbp="${i}">${slotHTML(st, false)}</div>`).join('');
}
function chestMoveOut(i) {
  const st = chestOpen.items[i];
  if (!st) return;
  if (addItem(st.id, st.count)) chestOpen.items[i] = null;
  else toast('Нет места в инвентаре');
  finishChest();
}
function chestMoveIn(bi) {
  const st = backpack[bi];
  if (!st) return;
  const items = chestOpen.items;
  const stackable = ITEMS[st.id].stack;
  let left = st.count;
  if (stackable) for (const c of items) if (c && c.id === st.id && left > 0) { c.count += left; left = 0; }
  for (let i = 0; i < items.length && left > 0; i++) {
    if (items[i]) continue;
    const take = stackable ? left : 1;
    items[i] = { id: st.id, count: take };
    left -= take;
  }
  backpack[bi] = left > 0 ? { id: st.id, count: left } : null;
  if (left > 0) toast('В сундуке нет места');
  finishChest();
}
function finishChest() {
  renderChest();
  renderHotbar();
  saveGame();
}
// перетаскивание: сундук ↔ рюкзак, внутри сундука и рюкзака — перестановка
let chestDrag = null, chestJustDragged = false;
function chestRef(el) {
  const c = el.closest('[data-chs],[data-chbp]');
  if (!c) return null;
  return c.dataset.chs !== undefined ? { arr: chestOpen.items, i: +c.dataset.chs } : { arr: backpack, i: +c.dataset.chbp };
}
function anyRef(el) {
  if (!el || !el.closest) return null;
  return chestRef(el) || slotRef(el.closest('[data-bp],[data-hb],[data-eq]'));
}
// ---------- Ритуальный круг: изучение и экипировка скиллов ----------
let ritualOpen = false;
function tryRitualCircle() {
  if (loc !== 'home' || !ritualCircleOwned) return false;
  if (Math.hypot(player.x - RITUAL_CIRCLE.x, player.y - RITUAL_CIRCLE.y) > 110) return false;
  openRitual();
  return true;
}
function openRitual() {
  if (settingsOpen || dialogOpen || inventoryOpen || furnaceOpen || cookOpen || profOpen || mapOpen || workbenchOpen || chestOpen || ritualOpen) return;
  ritualOpen = true;
  ritualSel = null;
  keys.clear();
  renderRitual();
  document.getElementById('ritual').classList.remove('hidden');
}
function closeRitual() {
  ritualOpen = false;
  ritualSel = null;
  document.getElementById('ritual').classList.add('hidden');
  saveGame();
}
function buildRitualUI() {
  document.getElementById('ritual').innerHTML = `
    <div class="set-head"><div class="set-title">Ритуальный круг</div><button class="inv-close" id="ritualClose">✕</button></div>
    <div id="ritualBody"></div>`;
  document.getElementById('ritualClose').onclick = closeRitual;
}
const SKILL_EMPTY_ICON = '<svg viewBox="0 0 48 48"><path d="M24 22 L24 36 M18 36 L30 36" stroke="none"/><path d="M14 34 L30 12 L34 14 L18 36 Z" fill="#8a8f96" stroke="#6a6f76" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 22 L20 30" stroke="#8a8f96" stroke-width="3" stroke-linecap="round"/><path d="M28 34 L36 26" stroke="#8a8f96" stroke-width="3" stroke-linecap="round"/><path d="M14 14 L34 34 M34 14 L14 34" stroke="#c0392b" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/></svg>';
function renderRitual() {
  const body = document.getElementById('ritualBody');
  let top = `<div class="sk-top"><div class="sk-icon empty">${SKILL_EMPTY_ICON}</div>
      <div class="sk-info"><div class="st-desc">Скилл не выбран</div></div></div>`;
  if (ritualSel) {
    const def = RITUAL_SKILLS[ritualSel];
    const learned = !!skillLearned[ritualSel];
    const canLearn = player.level >= def.level && countOf(def.cost.id) >= def.cost.count;
    const status = learned
      ? '<span class="learned-tag">Изучен</span>'
      : `<button class="learn-btn" id="ritualLearn" ${canLearn ? '' : 'disabled'}>изучить</button>
         <div class="cost">${ICON[def.cost.id]}<span>${def.cost.count}</span></div>`;
    top = `<div class="sk-top"><div class="sk-icon${learned ? '' : ' empty'}">${SKILL_ICON[def.icon]}<span class="sk-lvl">${def.level}</span></div>
      <div class="sk-info"><div class="sk-name-row"><div class="st-name">${def.name}</div><div class="sk-status">${status}</div></div>
      <div class="st-desc">${def.desc}</div></div></div>`;
  }
  const cols = ['Z', 'X', 'C'].map(k => `
    <div class="skill-col">
      <div class="skill-col-key">${k}</div>
      ${SKILL_COLUMNS[k].map((id, i) => {
        if (!id) return '<div class="skill-col-slot"></div>';
        const def = RITUAL_SKILLS[id];
        const isLearned = !!skillLearned[id];
        const isEq = skillEquipped[k] === id;
        const isSel = ritualSel === id;
        return `<div class="skill-col-slot${isEq ? ' eq' : ''}${isSel ? ' sel' : ''}${isLearned ? '' : ' locked'}" data-key="${k}" data-i="${i}">${SKILL_ICON[def.icon]}<span class="sk-lvl">${def.level}</span></div>`;
      }).join('')}
    </div>`).join('');
  body.innerHTML = `
    ${top}
    <div class="sec-title">Экипировано</div>
    <div class="skill-cols">${cols}</div>
    <div class="fur-hint">Клик по скиллу открывает его описание. Клик по изученному скиллу экипирует его (синяя рамка), повторный клик снимает. Z и C запускают экипированные скиллы своих колонок.</div>`;
  const l = document.getElementById('ritualLearn');
  if (l) l.onclick = () => learnSkill(ritualSel);
  body.querySelectorAll('.skill-col-slot[data-key]').forEach(el => el.onclick = () => clickRitualCell(el.dataset.key, +el.dataset.i));
}
function clickRitualCell(key, i) {
  const id = SKILL_COLUMNS[key][i];
  if (!id) return;
  ritualSel = id;
  if (skillLearned[id]) {
    if (skillEquipped[key] === id) { skillEquipped[key] = null; toast(`Снято: ${RITUAL_SKILLS[id].name}`); }
    else { skillEquipped[key] = id; toast(`Экипировано в ${key}: ${RITUAL_SKILLS[id].name}`); }
  }
  saveGame();
  renderRitual();
}
function learnSkill(id) {
  const def = RITUAL_SKILLS[id];
  if (!def || skillLearned[id]) return;
  if (player.level < def.level) { toast(`Нужен ${def.level} уровень`); return; }
  if (countOf(def.cost.id) < def.cost.count) { toast(`Нужно: ${def.cost.count} × ${ITEMS[def.cost.id].name}`); return; }
  removeItem(def.cost.id, def.cost.count);
  skillLearned[id] = true;
  toast(`Изучено: ${def.name}`);
  saveGame();
  renderRitual();
}
// C: исцеление — восстанавливает часть макс. HP
function castHeal() {
  if (dialogOpen || inventoryOpen || ritualOpen || healFx.cd > 0) return;
  if (skillEquipped.C !== 'heal') return;
  if (player.hp >= player.maxHp) { toast('Здоровье уже полное'); return; }
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + player.maxHp * HEAL_SKILL.heal);
  healFx.cd = HEAL_SKILL.cd;
  floaters.push({ x: player.x, y: player.y - 70, text: `+${Math.round(player.hp - before)} HP`, color: '#4ade80', t: 0, life: 1.2 });
  updateStatusBars();
}
// Z: вращение — удар по всем врагам вокруг, один раз за каст
function castSpin() {
  if (dialogOpen || inventoryOpen || ritualOpen || spinFx.t >= 0 || spinFx.cd > 0) return;
  if (skillEquipped.Z !== 'spin') return;
  const wpn = heldWeapon();
  if (!wpn || wpn.tool) { toast('Для вращения нужен меч в руке'); return; }
  spinFx.t = 0;
  spinFx.hits = 0;
  spinFx.cd = SPIN_SKILL.cd;
  spinFx.base = wpn.damage * dmgMult() * satiatedMul() * SPIN_SKILL.mult;
}
function spinHit() {
  const base = spinFx.base;
  const roll = () => { const crit = Math.random() < critChance(); return [base * (crit ? 2 : 1), crit]; };
  for (const wf of wolves) {
    if (!wf.alive || Math.hypot(wf.x - player.x, wf.y - player.y) > SPIN_SKILL.reach) continue;
    const [d, c] = roll(); hitWolf(wf, d, c);
  }
  if (loc === 'surface' || loc === 'mine') for (const sk of skeletons) {
    if (!sk.alive || Math.hypot(sk.x - player.x, sk.y - player.y) > SPIN_SKILL.reach) continue;
    const [d, c] = roll(); hitSkeleton(sk, d, c);
  }
  for (const q of [towerQueen()].filter(Boolean)) {
    if (!q.alive || Math.hypot(q.x - player.x, q.y - player.y) > SPIN_SKILL.reach + 30) continue;
    const [d, c] = roll(); hitQueen(q, d, c);
  }
  for (const sm of towerSummons()) {
    if (!sm.alive || Math.hypot(sm.x - player.x, sm.y - player.y) > SPIN_SKILL.reach) continue;
    const [d, c] = roll(); hitSummon(sm, d, c);
  }
  for (const m of towerMages()) {
    if (!m.alive || Math.hypot(m.x - player.x, m.y - player.y) > SPIN_SKILL.reach) continue;
    const [d, c] = roll(); hitMage(m, d, c);
  }
  if (loc === 'east' || loc === 'sandmine') for (const sn of curSnakes()) {
    if (!sn.alive || Math.hypot(sn.x - player.x, sn.y - player.y) > SPIN_SKILL.reach) continue;
    const [d, c] = roll(); hitSnake(sn, d, c);
  }
  if (loc === 'surface') for (const b of bears.slice()) {
    if (Math.hypot(b.x - player.x, b.y - player.y) > SPIN_SKILL.reach + BEAR.r) continue;
    const [d, c] = roll(); hitBear(b, d, c);
  }
  if (bossActive() && Math.hypot(BOSS.x - player.x, BOSS.y - player.y) < SPIN_SKILL.reach + 40) {
    const [d, c] = roll(); hitBoss(d, c);
  }
  if (scorpActive() && Math.hypot(SCORP.x - player.x, SCORP.y - player.y) < SPIN_SKILL.reach + 44) {
    const [d, c] = roll(); hitScorp(d, c);
  }
  playChop();
}
function drawSpin() {
  if (spinFx.t < 0) return;
  const p = spinFx.t / SPIN_SKILL.dur;
  const ang = p * Math.PI * 4 - Math.PI / 2;   // два полных оборота за время вращения
  const R = SPIN_SKILL.reach * 0.8;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(190, 230, 255, 0.45)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(0, 0, R, ang - Math.PI * 1.2, ang); ctx.stroke();
  ctx.strokeStyle = '#e6eef5'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(Math.cos(ang) * 12, Math.sin(ang) * 12); ctx.lineTo(Math.cos(ang) * R, Math.sin(ang) * R); ctx.stroke();
  ctx.restore();
}
function buildChestUI() {
  document.getElementById('chest').innerHTML = `
    <div class="set-head"><div class="set-title">Сундук</div><button class="inv-close" id="chestClose">✕</button></div>
    <div class="sec-title">В сундуке</div>
    <div class="fur-bag" id="chestSlots"></div>
    <div class="fur-hint">Нажми на предмет, чтобы переложить его между сундуком и рюкзаком.</div>
    <div class="sec-title">Рюкзак</div>
    <div class="fur-bag" id="chestBag"></div>`;
  document.getElementById('chestClose').onclick = closeChest;
  const chestPanel = document.getElementById('chest');
  chestPanel.addEventListener('pointerdown', e => {
    if (!chestOpen) return;
    const src = chestRef(e.target);
    if (!src || !src.arr[src.i]) return;
    chestDrag = { src, sx: e.clientX, sy: e.clientY, moved: false, ghost: null };
  });
  window.addEventListener('pointermove', e => {
    if (!chestDrag) return;
    if (!chestDrag.moved && Math.hypot(e.clientX - chestDrag.sx, e.clientY - chestDrag.sy) > 6) {
      chestDrag.moved = true;
      const g = document.createElement('div');
      g.className = 'slot fur-ghost';
      g.innerHTML = slotHTML(chestDrag.src.arr[chestDrag.src.i], false);
      document.body.appendChild(g);
      chestDrag.ghost = g;
    }
    if (chestDrag.ghost) { chestDrag.ghost.style.left = e.clientX + 'px'; chestDrag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!chestDrag) return;
    const d = chestDrag;
    chestDrag = null;
    if (d.ghost) d.ghost.remove();
    if (!d.moved || !chestOpen) return;
    chestJustDragged = true;
    setTimeout(() => { chestJustDragged = false; }, 0);
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const dst = anyRef(target);
    if (dst) { moveItem(d.src, dst); recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp); finishChest(); }
  });
  chestPanel.addEventListener('click', e => {
    if (chestJustDragged) return;
    const a = e.target.closest ? e.target.closest('[data-chs]') : null;
    if (a) { chestMoveOut(+a.dataset.chs); return; }
    const b = e.target.closest ? e.target.closest('[data-chbp]') : null;
    if (b) chestMoveIn(+b.dataset.chbp);
  });
}
buildChestUI();
buildRitualUI();
function removeObRef(arr, o) { const i = arr.indexOf(o); if (i >= 0) arr.splice(i, 1); }
function furnTarget() {
  const st = hotbarItems[selectedSlot];
  if (!st || !FURN[st.id]) return null;
  const d = FURN[st.id];
  let fdx = player.dirX || 0, fdy = player.dirY || 0;
  if (!fdx && !fdy) fdy = 1;   // стоим на месте — ставим вниз
  const len = Math.hypot(fdx, fdy);
  const cx = player.x + (fdx / len) * 46;
  const cy = player.y + (fdy / len) * 46;
  const r = { t: 'r', x: cx - d.w / 2, y: cy - d.h / 2, w: d.w, h: d.h, id: st.id };
  const inRoom = r.x >= HOME.RX + 20 && r.x + r.w <= HOME.RX + HOME.RW - 20 && r.y >= HOME.RY + 20 && r.y + r.h <= HOME.RY + HOME.RH - 20;
  const blockDoor = cy > HOME.RY + HOME.RH - 80 && Math.abs(cx - HOME.exit.x) < 70;
  const pBox = { x: player.x - 12, y: player.y - 12, w: 24, h: 24 };
  const busy = HOME.obs.some(o => rectsHit(r, o, 4)) || rectsHit(r, pBox, 0);
  return { r, ok: inRoom && !blockDoor && !busy };
}
// R: если в руке мебель — поставить на превью; иначе забрать ближайшую установленную
function tryFurnitureKey() {
  if (loc !== 'home') return false;
  const st = hotbarItems[selectedSlot];
  if (st && FURN[st.id]) return tryPlaceFurniture();
  return tryPickFurniture();
}
function tryPlaceFurniture() {
  const t = furnTarget();
  if (!t) return false;
  if (!t.ok) { toast('Здесь нельзя поставить. Встаньте свободнее.'); return true; }
  homeFurniture.push(t.r); HOME.obs.push(t.r); obstacles.push(t.r);
  removeItem(t.r.id, 1);
  toast(`Установлено: ${FURN[t.r.id].name}. R — забрать.`);
  renderHotbar();
  saveGame();
  return true;
}
function tryPickFurniture() {
  let best = null, bd = 56;
  for (const f of homeFurniture) {
    const dd = Math.hypot(player.x - (f.x + f.w / 2), player.y - (f.y + f.h / 2));
    if (dd < bd) { bd = dd; best = f; }
  }
  if (!best) return false;
  if (best.items && best.items.some(st => st)) { toast('Сначала освободи сундук: в нём есть предметы'); return true; }
  if (!addItem(best.id)) { toast('Нет места в инвентаре'); return true; }
  homeFurniture.splice(homeFurniture.indexOf(best), 1);
  removeObRef(HOME.obs, best); removeObRef(obstacles, best);
  toast(`Забрано: ${FURN[best.id].name}`);
  renderHotbar();
  saveGame();
  return true;
}
// превью места установки: зелёный — можно, красный — нельзя
function drawFurnPreview() {
  const t = furnTarget();
  if (!t) return;
  const { r, ok } = t;
  ctx.fillStyle = ok ? 'rgba(120, 220, 140, 0.35)' : 'rgba(230, 90, 90, 0.35)';
  ctx.strokeStyle = ok ? '#8fe0a0' : '#e07070';
  ctx.lineWidth = 2;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  drawHint(r.x + r.w / 2, r.y - 26, ok ? 'R - Поставить' : 'Нельзя', !ok);
}
function drawRitualCircle() {
  const { x, y, r } = RITUAL_CIRCLE;
  const pulse = 0.85 + 0.15 * Math.sin(gameTime * 2);
  const BLUE = '#4ea1ff';
  ctx.save();
  // свечение на полу
  const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
  halo.addColorStop(0, `rgba(78, 161, 255, ${0.35 * pulse})`);
  halo.addColorStop(1, 'rgba(78, 161, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.fill();
  // линии круга с синим свечением
  ctx.shadowColor = BLUE; ctx.shadowBlur = 18 * pulse;
  ctx.strokeStyle = `rgba(78, 161, 255, ${0.95 * pulse})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = BLUE;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
  // свечи по кругу
  const CANDLES = 6, cr = r + 26;
  for (let i = 0; i < CANDLES; i++) {
    const a = i / CANDLES * Math.PI * 2 - Math.PI / 2;
    const cx = x + Math.cos(a) * cr, cy = y + Math.sin(a) * cr;
    // воск
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(cx - 4, cy - 10, 8, 14);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(cx + 2, cy - 10, 2, 14);
    // пламя с мерцанием
    const flick = 1 + 0.12 * Math.sin(gameTime * 10 + i * 1.7) + 0.06 * Math.sin(gameTime * 23 + i);
    const fy = cy - 10;
    const glow = ctx.createRadialGradient(cx, fy - 4, 1, cx, fy - 4, 22 * flick);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, fy - 4, 22 * flick, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.ellipse(cx, fy - 6, 3.2, 6 * flick, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.ellipse(cx, fy - 4, 1.6, 3 * flick, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawHomeFurniture() {
  for (const f of homeFurniture) {
    const { x, y, w, h } = f;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'; ctx.fillRect(x + 3, y + 5, w, h);
    ctx.fillStyle = '#4a2c14'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#8a5d33'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#a0703f'; ctx.fillRect(x, y, w, 6);
    ctx.fillStyle = '#4a2c14'; ctx.fillRect(x, y + h / 2 - 1, w, 2);
    ctx.fillStyle = '#c9a34a'; ctx.fillRect(x + w / 2 - 4, y + h / 2 - 5, 8, 9);
  }
}

function tryHome() {
  if (loc === 'home') {
    if (Math.hypot(player.x - HOME.exit.x, player.y - HOME.exit.y) < 60) { leaveHome(); return true; }
    if (Math.hypot(player.x - HOME.bench.cx, player.y - HOME.bench.cy) < 70) { openWorkbench(); return true; }
    const ch = nearChest();
    if (ch) { openChest(ch); return true; }
    return false;
  }
  if (loc !== 'surface' || !HOUSE3) return false;
  const d = homeDoorOut();
  if (Math.hypot(player.x - d.x, player.y - d.y) > 60) return false;
  if (!homeOwned) { toast('Дверь заперта. Этот дом пока не твой.'); return true; }
  enterHome();
  return true;
}
function tryCave() {
  if (!MOUNTAIN) return false;
  if (loc === 'mine') {
    if (Math.hypot(player.x - MINE.exit.x, player.y - MINE.exit.y) < 70) { leaveMine(); return true; }
    return false;
  }
  const c = MOUNTAIN.cave;
  if (Math.hypot(player.x - c.x, player.y - c.y) > 80) return false;
  enterMine();
  return true;
}
// E рядом с кустом или камнем: собрать ягоды / подобрать камень. Возвращает true, если что-то сделано
function tryGather() {
  let best = null, bd = Infinity, kind = null;
  for (const b of bushes) {
    const d = Math.hypot(player.x - b.x, player.y - b.y);
    if (d < 46 && d < bd) { best = b; bd = d; kind = 'bush'; }
  }
  for (const c of cottons) {
    const d = Math.hypot(player.x - c.x, player.y - c.y);
    if (d < 40 && d < bd) { best = c; bd = d; kind = 'cotton'; }
  }
  for (const st of stones) {
    if (st.taken) continue;
    const d = Math.hypot(player.x - st.x, player.y - st.y);
    if (d < 30 && d < bd) { best = st; bd = d; kind = 'stone'; }
  }
  if (!best) return false;
  if (kind === 'cotton') {
    if (best.puffs <= 0) {
      floaters.push({ x: best.x, y: best.y - 20, text: 'Хлопка нет', color: '#c9b98a', t: 0, life: 1.0 });
      return true;
    }
    const want = Math.min(best.puffs, 1 + Math.floor(Math.random() * 2));
    let got = 0;
    for (let i = 0; i < want && addItem('cotton'); i++) { got++; best.puffs--; }
    if (got) {
      if (best.regrowT === 0) best.regrowT = 0.001;
      profGain('gather', 3 * got);
      floaters.push({ x: best.x, y: best.y - 20, text: '+' + got + ' ' + ITEMS.cotton.name, color: '#f4f4f0', t: 0, life: 1.2 });
      saveGame();
    } else {
      floaters.push({ x: best.x, y: best.y - 20, text: 'Рюкзак полон', color: '#c9b98a', t: 0, life: 1.0 });
    }
    return true;
  }
  if (kind === 'stone') {
    if (addItem('stone')) {
      best.taken = true;
      profGain('gather', 4);
      floaters.push({ x: best.x, y: best.y - 8, text: '+1 ' + ITEMS.stone.name, color: '#d6dade', t: 0, life: 1.2 });
      saveGame();
    } else {
      floaters.push({ x: best.x, y: best.y - 8, text: 'Рюкзак полон', color: '#c9b98a', t: 0, life: 1.0 });
    }
    return true;
  }
  if (best.berries <= 0) {
    floaters.push({ x: best.x, y: best.y - 26, text: 'Ягод нет', color: '#c9b98a', t: 0, life: 1.0 });
    return true;
  }
  const want = Math.min(best.berries, 1 + Math.floor(Math.random() * 2));
  let got = 0;
  for (let i = 0; i < want && addItem('berry'); i++) { got++; best.berries--; }
  if (got && Math.random() < gatherBonusChance() && addItem('berry')) got++;   // иногда собиратель берёт вдвое больше
  if (got) profGain('gather', 3 * got);
  if (got) {
    if (best.regrowT === 0) best.regrowT = 0.001;
    floaters.push({ x: best.x, y: best.y - 26, text: '+' + got + ' ' + ITEMS.berry.name, color: '#ff9bb0', t: 0, life: 1.2 });
  } else {
    floaters.push({ x: best.x, y: best.y - 26, text: 'Рюкзак полон', color: '#c9b98a', t: 0, life: 1.0 });
  }
  saveGame();
  return true;
}
function updateStones(dt) {
  for (const st of stones) {
    if (st.taken) continue;
    st.t += dt;
  }
}
function drawStones() {
  for (const st of stones) {
    if (st.taken) continue;
    ctx.beginPath();
    ctx.ellipse(st.x + 2, st.y + 4, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 40, 20, 0.3)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(st.x, st.y, 7, 5, st.rot, 0, Math.PI * 2);
    ctx.fillStyle = '#8d9096';
    ctx.fill();
    ctx.strokeStyle = '#3d4248'; ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(st.x - 2, st.y - 2, 2.5, 1.5, st.rot, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230, 234, 238, 0.7)';
    ctx.fill();
  }
}
const ORE_REGROW = 60;   // через сколько секунд жила вырастет заново
// жила разбита: убираем препятствие и выдаём руду
function breakOre(n) {
  n.left = 0;
  profGain('miner', n.kind === 'diamond' ? 40 : n.kind === 'gold' ? 15 : 6);
  n.regrowAt = gameTime + ORE_REGROW;
  { const oi = obstacles.indexOf(n.obs); if (oi >= 0) obstacles.splice(oi, 1); }
  gainXp(n.kind === 'diamond' ? 40 : n.kind === 'gold' ? 15 : 6);
  const item = n.kind === 'coal' ? 'coal' : n.kind === 'gold' ? 'gold_ore' : n.kind === 'diamond' ? 'diamond' : 'ore';
  let got = 0;
  const amount = n.kind === 'diamond' ? 1 : 2;
  for (let i = 0; i < amount; i++) if (addItem(item)) got++;
  floaters.push({ x: n.x, y: n.y - 30, text: got ? `+${got} ${ITEMS[item].name}` : 'Рюкзак полон', color: got ? '#f0a060' : '#ff9b8a', t: 0, life: 1.2 });
  const cols = ['#6b6f76', '#d9783a', '#8a9099'];
  for (let i = 0; i < 9; i++) {
    particles.push({ x: n.x, y: n.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 180 - 40,
      life: 0.5 + Math.random() * 0.3, max: 0.8, size: 2 + Math.random() * 2.5, color: cols[i % 3] });
  }
  saveGame();
}
function drawOre(n) {
  ctx.beginPath();
  ctx.ellipse(n.x + 4, n.y + 12, 22, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(n.x - 24, n.y + 10); ctx.lineTo(n.x - 18, n.y - 14); ctx.lineTo(n.x - 2, n.y - 24);
  ctx.lineTo(n.x + 18, n.y - 16); ctx.lineTo(n.x + 25, n.y + 6); ctx.lineTo(n.x + 14, n.y + 16); ctx.lineTo(n.x - 14, n.y + 16);
  ctx.closePath();
  ctx.fillStyle = n.flash > 0 ? '#8a9099' : (n.kind === 'coal' ? '#34353b' : n.kind === 'diamond' ? '#4b5a68' : '#5f646b'); ctx.fill();
  ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = 1.5; ctx.stroke();
  // трещины от ударов, как у дерева
  ctx.strokeStyle = '#1e2126'; ctx.lineWidth = 1.2;
  for (const c of n.cracks) {
    const x0 = n.x + c.ox, y0 = n.y + c.oy;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(c.a) * c.len, y0 + Math.sin(c.a) * c.len); ctx.stroke();
  }
  // медные вкрапления: их меньше, когда жила истощена
  const dots = [[-6, -4], [8, -8], [2, 6], [14, 4]].slice(0, Math.max(1, n.hp + 1));
  for (const [dx, dy] of dots) {
    ctx.beginPath(); ctx.arc(n.x + dx, n.y + dy, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = n.kind === 'coal' ? '#101013' : n.kind === 'gold' ? '#f2c14e' : n.kind === 'diamond' ? '#9fe8ff' : '#d9783a'; ctx.fill();
  }
  // полоска прочности, пока жилу бьют
  if (n.hp < n.maxHp && gameTime - n.lastHit < 2.5) {
    const w = 40, x = n.x - w / 2, y = n.y - n.r - 16;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillRect(x, y, w * n.hp / n.maxHp, 5);
  }
}
function drawMineLight() {
  // в шахте темно: вокруг игрока светлый круг от фонаря
  const px = player.x - camera.x, py = player.y - camera.y;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);          // экранные координаты, без камеры
  const g = ctx.createRadialGradient(px, py, 90, px, py, 320);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(4, 3, 2, 0.78)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  ctx.restore();
}

function drawCotton(c) {
  ctx.beginPath();
  ctx.ellipse(c.x + 3, c.y + 7, 13, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.3)';
  ctx.fill();
  const sw = Math.sin(performance.now() / 900 + c.sway) * 0.8;
  // стебли и листья
  ctx.strokeStyle = '#4e7d3a'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.x - 6, c.y + 6); ctx.quadraticCurveTo(c.x - 8 + sw, c.y - 2, c.x - 5 + sw, c.y - 8);
  ctx.moveTo(c.x + 6, c.y + 6); ctx.quadraticCurveTo(c.x + 8 + sw, c.y - 2, c.x + 5 + sw, c.y - 8);
  ctx.moveTo(c.x, c.y + 6); ctx.lineTo(c.x + sw, c.y - 10);
  ctx.stroke();
  ctx.fillStyle = '#5f8f45';
  ctx.beginPath(); ctx.ellipse(c.x - 9, c.y + 2, 4, 2, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(c.x + 9, c.y + 2, 4, 2, 0.5, 0, Math.PI * 2); ctx.fill();
  // пушистые коробочки с хлопком
  const boll = [[-6, -9], [5, -11], [0, -4]];
  boll.forEach(([dx, dy], i) => {
    if (i >= c.puffs) return;
    const x = c.x + dx + sw, y = c.y + dy;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#e9e6dc';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 2, y - 2, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });
}
function drawBush(b) {
  ctx.beginPath();
  ctx.ellipse(b.x + 4, b.y + 8, 18, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
  ctx.fill();
  const leaves = [[-7, -4, 11], [7, -4, 11], [0, -10, 12], [-9, 4, 9], [9, 4, 9], [0, 3, 12]];
  const cols = ['#3f6b2f', '#4e7d3a', '#5f8f45'];
  leaves.forEach(([dx, dy, r], i) => {
    ctx.beginPath();
    ctx.arc(b.x + dx, b.y + dy, r, 0, Math.PI * 2);
    ctx.fillStyle = cols[i % 3];
    ctx.fill();
  });
  const n = Math.min(6, b.berries * 2);
  for (let i = 0; i < n; i++) {
    const a = i * 2.1 + 0.5;
    const rr = 8 + (i % 2) * 2;
    const bx = b.x + Math.cos(a) * rr * 0.9, by = b.y - 2 + Math.sin(a) * rr * 0.7;
    ctx.beginPath();
    ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#d6344b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx - 0.8, by - 0.8, 0.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd0d8';
    ctx.fill();
  }
}

function updateHides(dt) {
  for (let i = hides.length - 1; i >= 0; i--) {
    const h = hides[i];
    h.t += dt;
    if (Math.hypot(player.x - h.x, player.y - h.y) < 28 && addItem('wolf_hide')) {
      hides.splice(i, 1);
      floaters.push({ x: h.x, y: h.y - 8, text: '+1 ' + ITEMS.wolf_hide.name, color: '#e0d2c4', t: 0, life: 1.2 });
      saveGame();
    }
  }
}

function updateGroundLoot(dt) {
  for (let i = groundLoot.length - 1; i >= 0; i--) {
    const l = groundLoot[i];
    l.t += dt;
    if (Math.hypot(player.x - l.x, player.y - l.y) < 28 && addItem(l.id)) {
      groundLoot.splice(i, 1);
      floaters.push({ x: l.x, y: l.y - 8, text: '+1 ' + ITEMS[l.id].name, color: '#e6e0cf', t: 0, life: 1.2 });
      saveGame();
    }
  }
}
function drawGroundLoot() {
  for (const l of groundLoot) {
    const bob = Math.sin(l.t * 3 + l.bob) * 1;
    ctx.beginPath();
    ctx.ellipse(l.x + 2, l.y + 6, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
    ctx.fill();
    const im = getIconImg(l.id);
    if (im.complete && im.naturalWidth) ctx.drawImage(im, l.x - 12, l.y - 12 + bob, 24, 24);
  }
}
function drawHides() {
  for (const h of hides) {
    const bob = Math.sin(h.t * 3 + h.bob) * 1;
    ctx.beginPath();
    ctx.ellipse(h.x + 2, h.y + 5, 11, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + bob, 11, 8, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#7d6f63';
    ctx.fill();
    ctx.strokeStyle = '#3d3530';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = '#5b4f46';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(h.x - 6, h.y + bob - 2); ctx.lineTo(h.x - 2, h.y + bob + 3);
    ctx.moveTo(h.x + 1, h.y + bob - 3); ctx.lineTo(h.x + 4, h.y + bob + 3);
    ctx.stroke();
  }
}

function drawWolf(w) {
  if (!w.alive) return;
  const aggressive = w.state === 'windup' || w.state === 'pounce' || w.state === 'stalk';
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w.x + 3, w.y + 6, 15, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
  ctx.fill();
  if (w.state === 'windup') {                         // телеграф: красное кольцо сжимается
    const k = Math.min(1, Math.max(0, 1 - w.stateT / WOLF_WINDUP));
    ctx.beginPath();
    ctx.arc(w.x, w.y, 24 - 6 * k, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 80, 60, ${0.3 + 0.6 * k})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.translate(w.x, w.y);
  const sc = w.state === 'windup' ? 1 + 0.18 * Math.min(1, Math.max(0, 1 - w.stateT / WOLF_WINDUP)) : 1;
  ctx.scale(sc, sc);
  const body = w.flash > 0 ? '#ffb4a8' : '#8e9097';
  ctx.strokeStyle = '#3b3d44';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#6d6f77';                          // уши
  ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(-10, -17); ctx.lineTo(-2, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(10, -17); ctx.lineTo(2, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2);   // круглый корпус, как у дровосека
  ctx.fillStyle = body; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b9bbc2';                          // морда
  ctx.beginPath(); ctx.ellipse(0, 5, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = aggressive ? '#ff5a4a' : '#ffd166';  // глаза краснеют, когда охотятся
  ctx.beginPath(); ctx.arc(-5, -2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(5, -2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d1e22';                          // нос
  ctx.beginPath(); ctx.ellipse(0, 3, 1.8, 1.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (w.hp < w.maxHp) {
    const bw = 30, bx = w.x - bw / 2, by = w.y - 28;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = 'rgba(255, 240, 240, 0.9)';
    ctx.fillRect(bx, by, bw * entGhost(w, w.hp / w.maxHp), 4);
    ctx.fillStyle = '#e0787a';
    ctx.fillRect(bx, by, bw * (w.hp / w.maxHp), 4);
  }
}

(async()=>{
  try {
    const { connectCloud } = await import('../shared/cloud.js?v=0.1.9');
    await connectCloud({ appId: 'topdown-rpg', storageKeys: ['topdown_save_v1', 'topdown_settings'] });
  } catch (error) {
    console.error('Matthew Cloud connection failed:', error);
  }
  init();
  setInterval(bossTick, 500);
})();
