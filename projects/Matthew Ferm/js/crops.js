import { CROPS } from './config.js';
import { state, persist } from './state.js';
export function plantCrop(bedIndex, cropId) {
  const crop = CROPS[cropId];
  const bed = state.beds[bedIndex];
  if (!crop || !bed || bed.cropId || (state.inventory[cropId] || 0) < 1) return false;
  state.inventory[cropId] -= 1;
  const now = Date.now();
  bed.cropId = cropId;
  bed.plantedAt = now;
  bed.readyAt = now + crop.growSeconds * 1000;
  persist();
  return true;
}
export function collectCrop(bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed?.cropId || Date.now() < bed.readyAt) return 0;
  const crop = CROPS[bed.cropId];
  state.money += crop.harvestPrice;
  state.harvested += 1;
  bed.cropId = null;
  bed.plantedAt = null;
  bed.readyAt = null;
  persist();
  return crop.harvestPrice;
}
export function cropProgress(bed) {
  if (!bed.cropId) return 0;
  const crop = CROPS[bed.cropId];
  return Math.min(1, Math.max(0, (Date.now() - bed.plantedAt) / (crop.growSeconds * 1000)));
}