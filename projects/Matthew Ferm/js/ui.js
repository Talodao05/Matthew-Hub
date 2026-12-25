import { CROPS } from './config.js';
import { state, bedPrice } from './state.js';
import { cropProgress } from './crops.js';

const $ = selector => document.querySelector(selector);
let activePanel = 'shop';
let pointerDrag = null;

export function render(onPlant, onCollect, onBuyBed, onBuySeed) {
  $('#money').textContent = Math.floor(state.money).toLocaleString('ru-RU');
  $('#harvested').textContent = state.harvested.toLocaleString('ru-RU');
  $('#bed-count').textContent = state.beds.length;
  const price = bedPrice();

  $('#beds').innerHTML = state.beds.map((bed, index) => {
    if (!bed.cropId) return `<article class="bed empty-bed" data-bed="${index}" data-drop-bed="${index}">
      <span class="bed-number">Грядка ${index + 1}</span>
    </article>`;
    const crop = CROPS[bed.cropId];
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    return `<article class="bed planted" data-bed="${index}">
      <span class="bed-number">Грядка ${index + 1}</span>
      <div class="planted-slot"><span class="crop-emoji" style="--growth:${.55 + progress * .45}">${crop.emoji}</span></div>
      <div class="bed-details"><b>${crop.name}</b><span class="timer" data-timer="${index}">${ready ? 'Готово' : left + ' сек.'}</span></div>
      <div class="progress-track"><div class="progress-fill" data-progress="${index}" style="width:${Math.round(progress*100)}%"></div></div>
      <button class="collect" data-collect="${index}" ${ready ? '' : 'disabled'}>${ready ? 'Собрать +' + crop.harvestPrice + ' ●' : 'Растёт'}</button>
    </article>`;
  }).join('') + `<button class="bed add-bed-card" id="buy-bed" ${state.money < price ? 'disabled' : ''}>
      <span class="add-bed-plus">＋</span><b>Новая грядка</b><strong>${price.toLocaleString('ru-RU')} ●</strong>
    </button>`;

  $('#beds').querySelectorAll('[data-collect]').forEach(button => button.addEventListener('click', () => onCollect(Number(button.dataset.collect))));
  $('#buy-bed').addEventListener('click', onBuyBed);

  const seedMarkup = crop => `<article class="seed-card" draggable="true" data-drag-seed="${crop.id}">
    <div class="seed-icon">${crop.emoji}</div>
    <div class="seed-info"><b>${crop.name}</b><span>${crop.description} · сбор ${crop.harvestPrice} ●</span></div>
    <button class="seed-buy" data-seed-buy="${crop.id}" ${state.money < crop.seedPrice ? 'disabled' : ''}>${crop.seedPrice} ●</button>
  </article>`;
  $('#seed-list').innerHTML = Object.values(CROPS).map(seedMarkup).join('');
  $('#inventory-list').innerHTML = Object.values(CROPS).filter(crop => (state.inventory[crop.id] || 0) > 0).map(crop => `
    <article class="seed-card inventory-seed" draggable="true" data-drag-seed="${crop.id}">
      <div class="seed-icon">${crop.emoji}</div><div class="seed-info"><b>${crop.name}</b><span>Семян в запасе</span></div><strong class="seed-count">×${state.inventory[crop.id]}</strong>
    </article>`).join('') || '<p class="inventory-empty">Инвентарь пока пустой.</p>';
  const total = Object.values(state.inventory).reduce((sum, count) => sum + count, 0);
  $('#inventory-total').textContent = total;

  document.querySelectorAll('.panel-tab').forEach(button => {
    button.classList.toggle('active', button.dataset.panel === activePanel);
    button.onclick = () => {
      activePanel = button.dataset.panel;
      $('#panel-title').textContent = activePanel === 'shop' ? 'Магазин' : 'Инвентарь';
      $('#shop-panel').hidden = activePanel !== 'shop';
      $('#inventory-panel').hidden = activePanel !== 'inventory';
      document.querySelectorAll('.panel-tab').forEach(tab => tab.classList.toggle('active', tab === button));
    };
  });

  document.querySelectorAll('[data-seed-buy]').forEach(button => button.onclick = () => onBuySeed(button.dataset.seedBuy));
  document.querySelectorAll('[data-drag-seed]').forEach(card => {
    card.addEventListener('dragstart', event => {
      event.dataTransfer.setData('text/plain', card.dataset.dragSeed);
      event.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('pointerdown', event => {
      if (event.target.closest('button')) return;
      if (event.pointerType === 'mouse') return;
      pointerDrag = { cropId: card.dataset.dragSeed, x: event.clientX, y: event.clientY, ghost: null };
    });
  });
  $('#beds').querySelectorAll('[data-drop-bed]').forEach(bed => {
    bed.addEventListener('dragover', event => { event.preventDefault(); bed.classList.add('drop-target'); });
    bed.addEventListener('dragleave', () => bed.classList.remove('drop-target'));
    bed.addEventListener('drop', event => {
      event.preventDefault();
      bed.classList.remove('drop-target');
      const cropId = event.dataTransfer.getData('text/plain');
      if (cropId) onPlant(Number(bed.dataset.dropBed), cropId);
    });
  });
}

document.addEventListener('pointermove', event => {
  if (!pointerDrag) return;
  if (!pointerDrag.ghost) {
    if (Math.hypot(event.clientX - pointerDrag.x, event.clientY - pointerDrag.y) < 8) return;
    const crop = CROPS[pointerDrag.cropId];
    pointerDrag.ghost = document.createElement('div');
    pointerDrag.ghost.className = 'drag-ghost';
    pointerDrag.ghost.textContent = crop.emoji;
    document.body.append(pointerDrag.ghost);
  }
  pointerDrag.ghost.style.left = event.clientX + 'px';
  pointerDrag.ghost.style.top = event.clientY + 'px';
  document.querySelectorAll('[data-drop-bed]').forEach(bed => {
    const r = bed.getBoundingClientRect();
    bed.classList.toggle('drop-target', event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom);
  });
});
document.addEventListener('pointerup', event => {
  if (!pointerDrag) return;
  const drag = pointerDrag;
  pointerDrag = null;
  drag.ghost?.remove();
  document.querySelectorAll('.drop-target').forEach(bed => bed.classList.remove('drop-target'));
  if (!drag.ghost) return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop-bed]');
  if (target) window.dispatchEvent(new CustomEvent('farm-plant-drop', { detail: { index: Number(target.dataset.dropBed), cropId: drag.cropId } }));
});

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
