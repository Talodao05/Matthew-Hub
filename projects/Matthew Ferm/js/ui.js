import { CROPS } from './config.js';
import { state, bedPrice } from './state.js';
import { cropProgress } from './crops.js';

const $ = selector => document.querySelector(selector);
let activePanel = 'shop';
let pointerDrag = null;
let dragStarted = false;

function growthStage(progress) {
  if (progress < 0.25) return '🌱';
  if (progress < 0.6) return '🌿';
  if (progress < 1) return '🌾';
  return null;
}

function cropVisual(crop, progress) {
  return growthStage(progress) || crop.emoji;
}

export function render() {
  $('#money').textContent = Math.floor(state.money).toLocaleString('ru-RU');
  const price = bedPrice();

  $('#beds').innerHTML = state.beds.map((bed, index) => {
    if (!bed.cropId || !CROPS[bed.cropId]) return `<article class="bed empty-bed" data-drop-bed="${index}">
      <span class="bed-number">Грядка ${index + 1}</span>
    </article>`;
    const crop = CROPS[bed.cropId];
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    return `<article class="bed planted" data-bed="${index}">
      <span class="bed-number">Грядка ${index + 1}</span>
      <div class="planted-slot"><span class="crop-emoji" data-crop-growth="${index}" data-stage="${growthStage(progress) || crop.emoji}" style="--growth:${.35 + progress * .65}">${cropVisual(crop, progress)}</span></div>
      <div class="bed-details"><b>${crop.name}</b><span class="timer" data-timer="${index}">${ready ? 'Готово' : left + ' сек.'}</span></div>
      <div class="progress-track"><div class="progress-fill" data-progress="${index}" style="width:${Math.round(progress*100)}%"></div></div>
      <button class="collect" data-collect="${index}" ${ready ? '' : 'disabled'}>${ready ? 'Собрать +' + crop.harvestPrice + ' 🪙' : 'Растёт'}</button>
    </article>`;
  }).join('') + `<button class="bed add-bed-card" id="buy-bed" ${state.money < price ? 'disabled' : ''}>
    <span class="add-bed-plus">＋</span><b>Новая грядка</b><strong>${price.toLocaleString('ru-RU')} 🪙</strong>
  </button>`;

  const seedMarkup = crop => `<article class="seed-card">
    <div class="seed-icon">${crop.emoji}</div>
    <div class="seed-info"><b>${crop.name}</b><span>${crop.description} · сбор ${crop.harvestPrice} 🪙</span></div>
    <button class="seed-buy" data-seed-buy="${crop.id}" ${state.money < crop.seedPrice ? 'disabled' : ''}>${crop.seedPrice} 🪙</button>
  </article>`;
  $('#seed-list').innerHTML = Object.values(CROPS).map(seedMarkup).join('');
  $('#inventory-list').innerHTML = Object.values(CROPS).filter(crop => (state.inventory[crop.id] || 0) > 0).map(crop => `
    <article class="seed-card inventory-seed" draggable="true" data-drag-seed="${crop.id}">
      <div class="seed-icon">${crop.emoji}</div><div class="seed-info"><b>${crop.name}</b><span>Семян в запасе</span></div><strong class="seed-count">×${state.inventory[crop.id]}</strong>
    </article>`).join('') || '<p class="inventory-empty">Инвентарь пока пустой.</p>';
  $('#inventory-total').textContent = Object.values(state.inventory).reduce((sum, count) => sum + count, 0);
  $('#shop-panel').hidden = activePanel !== 'shop';
  $('#inventory-panel').hidden = activePanel !== 'inventory';
  $('#panel-title').textContent = activePanel === 'shop' ? 'Магазин' : 'Инвентарь';
  document.querySelectorAll('.panel-tab').forEach(button => {
    button.classList.toggle('active', button.dataset.panel === activePanel);
  });
}

function plantAt(bed, cropId) {
  if (!bed || !cropId) return;
  window.dispatchEvent(new CustomEvent('farm-plant-drop', {
    detail: { index: Number(bed.dataset.dropBed), cropId }
  }));
}

$('.seed-section')?.addEventListener('click', event => {
  const tab = event.target.closest('[data-panel]');
  if (tab) {
    activePanel = tab.dataset.panel;
    render();
    return;
  }
  const buy = event.target.closest('[data-seed-buy]');
  if (buy && !buy.disabled) window.dispatchEvent(new CustomEvent('farm-buy-seed', { detail: buy.dataset.seedBuy }));
});

$('#beds')?.addEventListener('click', event => {
  const collect = event.target.closest('[data-collect]');
  if (collect && !collect.disabled) window.dispatchEvent(new CustomEvent('farm-collect', { detail: Number(collect.dataset.collect) }));
  if (event.target.closest('#buy-bed')) window.dispatchEvent(new CustomEvent('farm-buy-bed'));
});

$('#inventory-list')?.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-drag-seed]');
  if (!card || !event.dataTransfer) return;
  event.dataTransfer.setData('application/x-matthew-seed', card.dataset.dragSeed);
  event.dataTransfer.setData('text/plain', card.dataset.dragSeed);
  event.dataTransfer.effectAllowed = 'copy';
  window.__draggedSeedId = card.dataset.dragSeed;
});
$('#inventory-list')?.addEventListener('dragend', () => { window.__draggedSeedId = null; });
$('#beds')?.addEventListener('dragover', event => {
  const bed = event.target.closest('[data-drop-bed]');
  if (!bed) return;
  event.preventDefault();
  bed.classList.add('drop-target');
});
$('#beds')?.addEventListener('dragleave', event => {
  const bed = event.target.closest('[data-drop-bed]');
  if (bed && !bed.contains(event.relatedTarget)) bed.classList.remove('drop-target');
});
$('#beds')?.addEventListener('drop', event => {
  const bed = event.target.closest('[data-drop-bed]');
  if (!bed) return;
  event.preventDefault();
  bed.classList.remove('drop-target');
  const cropId = event.dataTransfer?.getData('application/x-matthew-seed') || event.dataTransfer?.getData('text/plain') || window.__draggedSeedId;
  plantAt(bed, cropId);
});

$('#inventory-list')?.addEventListener('pointerdown', event => {
  const card = event.target.closest('[data-drag-seed]');
  if (!card || event.pointerType === 'mouse') return;
  pointerDrag = { cropId: card.dataset.dragSeed, x: event.clientX, y: event.clientY, ghost: null, pointerId: event.pointerId };
  dragStarted = false;
});
document.addEventListener('pointermove', event => {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
  const distance = Math.hypot(event.clientX - pointerDrag.x, event.clientY - pointerDrag.y);
  if (!pointerDrag.ghost && distance < 10) return;
  event.preventDefault();
  if (!pointerDrag.ghost) {
    const crop = CROPS[pointerDrag.cropId];
    pointerDrag.ghost = document.createElement('div');
    pointerDrag.ghost.className = 'drag-ghost';
    pointerDrag.ghost.textContent = crop?.emoji || '🌱';
    document.body.append(pointerDrag.ghost);
    dragStarted = true;
  }
  pointerDrag.ghost.style.left = event.clientX + 'px';
  pointerDrag.ghost.style.top = event.clientY + 'px';
  document.querySelectorAll('[data-drop-bed]').forEach(bed => {
    const rect = bed.getBoundingClientRect();
    bed.classList.toggle('drop-target', event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom);
  });
}, { passive: false });

function finishPointerDrag(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
  const drag = pointerDrag;
  pointerDrag = null;
  drag.ghost?.remove();
  document.querySelectorAll('.drop-target').forEach(bed => bed.classList.remove('drop-target'));
  if (!drag.ghost) return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop-bed]');
  if (target) plantAt(target, drag.cropId);
}
document.addEventListener('pointerup', finishPointerDrag);
document.addEventListener('pointercancel', finishPointerDrag);

export function updateGrowth() {
  state.beds.forEach((bed, index) => {
    if (!bed.cropId || !CROPS[bed.cropId]) return;
    const progress = cropProgress(bed);
    const ready = progress >= 1;
    const left = Math.max(0, Math.ceil((bed.readyAt - Date.now()) / 1000));
    const fill = document.querySelector(`[data-progress="${index}"]`);
    const timer = document.querySelector(`[data-timer="${index}"]`);
    const button = document.querySelector(`[data-collect="${index}"]`);
    if (fill) fill.style.width = Math.round(progress * 100) + '%';
    const plant = document.querySelector(`[data-crop-growth="${index}"]`);
    if (plant) {
      plant.style.setProperty('--growth', (.35 + progress * .65).toFixed(3));
      const nextStage = growthStage(progress) || CROPS[bed.cropId].emoji;
      if (plant.dataset.stage !== nextStage) {
        plant.dataset.stage = nextStage;
        plant.textContent = nextStage;
        plant.classList.remove('stage-change');
        void plant.offsetWidth;
        plant.classList.add('stage-change');
      }
    }
    if (timer) timer.textContent = ready ? 'Готово' : left + ' сек.';
    if (button && ready && button.disabled) {
      button.disabled = false;
      button.textContent = 'Собрать +' + CROPS[bed.cropId].harvestPrice + ' ●';
    }
  });
}
