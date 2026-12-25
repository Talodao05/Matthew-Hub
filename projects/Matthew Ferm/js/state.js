import { STARTING_MONEY, STARTING_BEDS, FIRST_BED_PRICE, BED_PRICE_MULTIPLIER } from './config.js';
import { loadGame, saveGame } from './storage.js';

const saved = loadGame();
// Переводим только нетронутое стартовое сохранение на новую стартовую сумму.
if (saved && saved.harvested === 0 && saved.money === 100 && saved.beds.every(bed => !bed.cropId)) saved.money = STARTING_MONEY;
export const state = saved || {
  money: STARTING_MONEY,
  harvested: 0,
  inventory: {},
  beds: Array.from({ length: STARTING_BEDS }, () => ({ cropId: null, plantedAt: null, readyAt: null }))
};
state.inventory ||= {};
export function persist() { saveGame(state); }
export function bedPrice() {
  const extraBeds = Math.max(0, state.beds.length - STARTING_BEDS);
  return Math.round(FIRST_BED_PRICE * Math.pow(BED_PRICE_MULTIPLIER, extraBeds));
}
export function addBed() {
  const price = bedPrice();
  if (state.money < price) return false;
  state.money -= price;
  state.beds.push({ cropId: null, plantedAt: null, readyAt: null });
  persist();
  return true;
}