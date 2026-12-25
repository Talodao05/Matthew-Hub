const SAVE_KEY = "matthew-clicker-save";

export const state = {
  coins: 0,
  total: 0,
  clicks: 0,
  finger: 0,
  auto: 0,
  boost: 0
};

export const costs = {
  finger: () => Math.floor(15 * Math.pow(1.55, state.finger)),
  auto: () => Math.floor(50 * Math.pow(1.65, state.auto)),
  boost: () => Math.floor(250 * Math.pow(2.1, state.boost))
};

export const clickPower = () => 1 + state.finger + state.boost * 5;
export const coinsPerSecond = () => state.auto;
export const upgradeCount = () => state.finger + state.auto + state.boost;

export function format(value) {
  return Math.floor(value).toLocaleString("ru-RU");
}

export function saveState() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("Не удалось сохранить прогресс", error);
  }
}

export function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || typeof saved !== "object") return;
    for (const key of Object.keys(state)) {
      if (Number.isFinite(saved[key]) && saved[key] >= 0) state[key] = saved[key];
    }
  } catch (error) {
    console.warn("Сохранение не удалось прочитать", error);
  }
}

export function resetState() {
  for (const key of Object.keys(state)) state[key] = 0;
  saveState();
}
