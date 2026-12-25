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
