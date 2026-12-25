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

