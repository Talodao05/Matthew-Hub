import { CROPS } from './config.js';
import { state, persist, addBed } from './state.js';
import { plantCrop, collectCrop } from './crops.js';
import { render, updateGrowth } from './ui.js';

let toastTimer;
function notify(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}
function refresh() { render(handlePlant, handleCollect, handleBuyBed); }
function handlePlant(index, cropId = 'potato') {
  const crop = CROPS[cropId];
  if (!crop) return;
  if (index === undefined || index === null) index = state.beds.findIndex(bed => !bed.cropId);
  if (index < 0) return notify('Нет свободных грядок. Купи ещё одну!');
  if (state.beds[index]?.cropId) return notify('Эта грядка уже занята.');
  if (state.money < crop.seedPrice) return notify('Не хватает монет на семена.');
  if (!plantCrop(index, cropId)) return;
  refresh();
  notify(crop.name + ' посажена!');
}
function handleCollect(index) {
  const earned = collectCrop(index);
  if (!earned) return;
  refresh();
  notify('Урожай собран: +' + earned + ' монет!');
}
function handleBuyBed() {
  if (!addBed()) return notify('Пока не хватает монет на новую грядку.');
  refresh();
  notify('Новая грядка куплена!');
}
window.addEventListener('farm-message', event => notify(event.detail));
refresh();
setInterval(updateGrowth, 150);
