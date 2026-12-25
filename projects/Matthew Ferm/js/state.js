import { STARTING_MONEY, STARTING_BEDS, FIRST_BED_PRICE, BED_PRICE_MULTIPLIER, CROPS } from './config.js';
import { loadGame, saveGame } from './storage.js';

const saved = loadGame();
const freshState = () => ({
  money: STARTING_MONEY,
  harvested: 0,
  inventory: {},
  beds: Array.from({ length: STARTING_BEDS }, () => ({ cropId: null, plantedAt: null, readyAt: null }))
});

export const state = saved ? {
  money: Number.isFinite(Number(saved.money)) ? Math.max(0, Number(saved.money)) : STARTING_MONEY,
  harvested: Number.isFinite(Number(saved.harvested)) ? Math.max(0, Number(saved.harvested)) : 0,
  inventory: Object.fromEntries(Object.keys(CROPS).map(id => [id, Math.max(0, Math.floor(Number(saved.inventory?.[id]) || 0))])),
  beds: saved.beds.map(bed => {
    const cropId = bed && Object.hasOwn(CROPS, bed.cropId) ? bed.cropId : null;
    const plantedAt = Number.isFinite(Number(bed?.plantedAt)) && bed?.plantedAt != null ? Number(bed.plantedAt) : null;
    const readyAt = Number.isFinite(Number(bed?.readyAt)) && bed?.readyAt != null ? Number(bed.readyAt) : null;
    return cropId ? { cropId, plantedAt, readyAt } : { cropId: null, plantedAt: null, readyAt: null };
  })
} : freshState();

while (state.beds.length < STARTING_BEDS) {
  state.beds.push({ cropId: null, plantedAt: null, readyAt: null });
}

export function persist() { saveGame(state); }
persist();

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
