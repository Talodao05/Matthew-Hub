import { CROPS } from './config.js';
import { state, bedPrice } from './state.js';
import { cropProgress } from './crops.js';

const $ = selector => document.querySelector(selector);

export function render(onPlant, onCollect, onBuyBed) {
  $('#money').textContent = Math.floor(state.money).toLocaleString('ru-RU');
  $('#harvested').textContent = state.harvested.toLocaleString('ru-RU');
  $('#bed-count').textContent = state.beds.length;
  const price = bedPrice();
  const buyButton = $('#buy-bed');
  $('#bed-price').textContent = price.toLocaleString('ru-RU') + ' ●';
  buyButton.disabled = state.money < price;
  buyButton.onclick = onBuyBed;

  $('#beds').innerHTML = state.beds.map((bed, index) => {
    if (!bed.cropId) return `<article class="bed empty" data-bed="${index}">
      <span class="bed-number">${String(index + 1).padStart(2,'0')}</span>
      <button class="empty-slot" data-plant="${index}" aria-label="Посадить на грядку ${index + 1}"><span>＋</span></button>
    </article>`;
    const crop = CROPS[bed.cropId];
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    return `<article class="bed planted" data-bed="${index}">
      <span class="bed-number">${String(index + 1).padStart(2,'0')}</span>
      <div class="planted-slot"><span class="crop-emoji" style="--growth:${.55 + progress * .45}">${crop.emoji}</span></div>
      <div class="bed-details"><b>${crop.name}</b><span class="timer" data-timer="${index}">${ready ? 'Готово' : left + ' сек.'}</span></div>
      <div class="progress-track"><div class="progress-fill" data-progress="${index}" style="width:${Math.round(progress*100)}%"></div></div>
      <button class="collect" data-collect="${index}" ${ready ? '' : 'disabled'}>${ready ? 'Собрать +' + crop.harvestPrice + ' ●' : 'Растёт'}</button>
    </article>`;
  }).join('');

  $('#beds').querySelectorAll('[data-plant]').forEach(button => button.addEventListener('click', () => onPlant(Number(button.dataset.plant))));
  $('#beds').querySelectorAll('[data-collect]').forEach(button => button.addEventListener('click', () => onCollect(Number(button.dataset.collect))));

  $('#seed-list').innerHTML = Object.values(CROPS).map(crop => `<article class="seed-card">
    <div class="seed-icon">${crop.emoji}</div>
    <div class="seed-info"><b>${crop.name}</b><span>${crop.description} · сбор ${crop.harvestPrice} ●</span></div>
    <button class="seed-buy" data-seed="${crop.id}" ${state.money < crop.seedPrice ? 'disabled' : ''}>${crop.seedPrice} ●</button>
  </article>`).join('');
  $('#seed-list').querySelectorAll('[data-seed]').forEach(button => button.addEventListener('click', () => {
    const emptyBed = state.beds.findIndex(bed => !bed.cropId);
    if (emptyBed < 0) return window.dispatchEvent(new CustomEvent('farm-message', { detail: 'Нет свободных грядок — собери урожай или расширь ферму.' }));
    onPlant(emptyBed, button.dataset.seed);
  }));
}

// Частое обновление только чисел и полосы прогресса — DOM грядок не пересоздаётся,
// поэтому эмодзи растений не мигают и анимация роста не перезапускается.
export function updateGrowth() {
  state.beds.forEach((bed, index) => {
    if (!bed.cropId) return;
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    const fill = document.querySelector(`[data-progress="${index}"]`);
    const timer = document.querySelector(`[data-timer="${index}"]`);
    const button = document.querySelector(`[data-collect="${index}"]`);
    if (fill) fill.style.width = Math.round(progress * 100) + '%';
    if (timer) timer.textContent = ready ? 'Готово' : left + ' сек.';
    if (button && ready && button.disabled) {
      const crop = CROPS[bed.cropId];
      button.disabled = false;
      button.textContent = 'Собрать +' + crop.harvestPrice + ' ●';
    }
  });
}
