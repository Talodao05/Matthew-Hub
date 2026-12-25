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
const TOWER_ROOM_FLOOR = ['#4a4742', '#5a3f28', '#2f4a3a', '#3b2a55', '#4a3d2e', '#2a1d3a'];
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

