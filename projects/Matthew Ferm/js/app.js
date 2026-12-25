import { CROPS } from './config.js';
import { state, persist, addBed } from './state.js';
import { plantCrop, collectCrop } from './crops.js';
import { render, updateGrowth } from './ui.js?v=0.1.3';

let toastTimer;
function notify(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}
function refresh() { render(); }
function handlePlant(index, cropId) {
  const crop = CROPS[cropId];
  if (!crop || index < 0 || index >= state.beds.length) return;
  if (state.beds[index]?.cropId) return notify('Эта грядка уже занята.');
  if (!(state.inventory[cropId] > 0)) return notify('В инвентаре нет этих семян.');
  if (!plantCrop(index, cropId)) return;
  refresh();
  notify(crop.name + ' посажена!');
}
function handleBuySeed(cropId) {
  const crop = CROPS[cropId];
  if (!crop || state.money < crop.seedPrice) return notify('Не хватает монет на семена.');
  state.money -= crop.seedPrice;
  state.inventory[cropId] = (state.inventory[cropId] || 0) + 1;
  persist();
  refresh();
  notify('Куплено: ' + crop.name + ' ×1');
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
window.addEventListener('farm-plant-drop', event => handlePlant(event.detail.index, event.detail.cropId));
window.addEventListener('farm-buy-seed', event => handleBuySeed(event.detail));
window.addEventListener('farm-collect', event => handleCollect(event.detail));
window.addEventListener('farm-buy-bed', handleBuyBed);
refresh();
setInterval(updateGrowth, 250);
