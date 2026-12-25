import { CROPS } from './config.js';
import { state, bedPrice } from './state.js';
import { cropProgress } from './crops.js';

export function render(onPlant, onCollect, onBuyBed) {
  document.querySelector('#money').textContent = Math.floor(state.money).toLocaleString('ru-RU');
  document.querySelector('#harvested').textContent = state.harvested.toLocaleString('ru-RU');
  document.querySelector('#bed-count').textContent = state.beds.length;
  const price = bedPrice();
  const buyButton = document.querySelector('#buy-bed');
  document.querySelector('#bed-price').textContent = price.toLocaleString('ru-RU') + ' ●';
  buyButton.disabled = state.money < price;
  buyButton.onclick = onBuyBed;

  document.querySelector('#beds').innerHTML = state.beds.map((bed, index) => {
    if (!bed.cropId) return `<article class="bed empty"><span class="bed-number">ГРЯДКА ${String(index + 1).padStart(2,'0')}</span><div class="soil"></div><b class="bed-name">Свободна</b><span class="bed-sub">Готова к посадке</span><button class="plant-button" data-plant="${index}">Посадить</button></article>`;
    const crop = CROPS[bed.cropId];
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    return `<article class="bed"><span class="bed-number">ГРЯДКА ${String(index + 1).padStart(2,'0')}</span><div class="soil"><span class="crop-emoji" style="transform:scale(${.55 + progress * .45})">${crop.emoji}</span></div><b class="bed-name">${crop.name}</b><span class="bed-sub">${ready ? 'Урожай готов!' : 'Растёт…'}</span><div class="progress-track"><div class="progress-fill" style="width:${Math.round(progress*100)}%"></div></div><span class="timer">${ready ? 'Можно собирать' : 'Осталось: ' + left + ' сек.'}</span><button class="collect" data-collect="${index}" ${ready ? '' : 'disabled'}>${ready ? 'Собрать +' + crop.harvestPrice + ' ●' : 'Растёт'}</button></article>`;
  }).join('');

  document.querySelectorAll('[data-plant]').forEach(button => button.addEventListener('click', () => onPlant(Number(button.dataset.plant))));
  document.querySelectorAll('[data-collect]').forEach(button => button.addEventListener('click', () => onCollect(Number(button.dataset.collect))));

  document.querySelector('#seed-list').innerHTML = Object.values(CROPS).map(crop => `<article class="seed-card"><div class="seed-icon">${crop.emoji}</div><div class="seed-info"><b>${crop.name}</b><span>${crop.description} · сбор ${crop.harvestPrice} ●</span></div><button class="seed-buy" data-seed="${crop.id}" ${state.money < crop.seedPrice ? 'disabled' : ''}>${crop.seedPrice} ●</button></article>`).join('');
  document.querySelectorAll('[data-seed]').forEach(button => button.addEventListener('click', () => {
    const emptyBed = state.beds.findIndex(bed => !bed.cropId);
    if (emptyBed < 0) return window.dispatchEvent(new CustomEvent('farm-message', { detail: 'Нет свободных грядок — собери урожай или расширь ферму.' }));
    onPlant(emptyBed, button.dataset.seed);
  }));
}