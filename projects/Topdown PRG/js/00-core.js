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

