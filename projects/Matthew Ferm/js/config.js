// Баланс, культуры и цены удобно настраивать здесь.
export const STARTING_MONEY = 100;
export const STARTING_BEDS = 5;
export const FIRST_BED_PRICE = 100;
export const BED_PRICE_MULTIPLIER = 1.25;

export const CROPS = {
  potato: { id: 'potato', name: 'Картошка', emoji: '🥔', seedPrice: 10, growSeconds: 5, harvestPrice: 14, description: 'Быстро растёт · 5 секунд' },
  carrot: { id: 'carrot', name: 'Морковка', emoji: '🥕', seedPrice: 25, growSeconds: 30, harvestPrice: 36, description: 'Растёт дольше · 30 секунд' }
};