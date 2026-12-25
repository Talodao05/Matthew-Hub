import { STARTING_MONEY, STARTING_BEDS, FIRST_BED_PRICE, BED_PRICE_MULTIPLIER } from './config.js';
import { loadGame, saveGame } from './storage.js';

const saved = loadGame();
const freshState = () => ({
  money: STARTING_MONEY,
  harvested: 0,
  inventory: {},
  beds: Array.from({ length: STARTING_BEDS }, () => ({ cropId: null, plantedAt: null, readyAt: null }))
});

export const state = saved || freshState();
state.money = Number.isFinite(Number(state.money)) ? Number(state.money) : STARTING_MONEY;
state.harvested = Number.isFinite(Number(state.harvested)) ? Number(state.harvested) : 0;
state.inventory = state.inventory && typeof state.inventory === 'object' ? state.inventory : {};
for (const [id, count] of Object.entries(state.inventory)) {
  state.inventory[id] = Math.max(0, Math.floor(Number(count) || 0));
}
state.beds = Array.isArray(state.beds) ? state.beds.map(bed => ({
  cropId: bed && typeof bed.cropId === 'string' ? bed.cropId : null,
  plantedAt: Number.isFinite(Number(bed?.plantedAt)) ? Number(bed.plantedAt) : null,
  readyAt: Number.isFinite(Number(bed?.readyAt)) ? Number(bed.readyAt) : null
})) : freshState().beds;
if (!state.beds.length) state.beds = freshState().beds;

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
