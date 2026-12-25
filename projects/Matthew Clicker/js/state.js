const SAVE_KEY = "matthew-clicker-save";

export const state = {
  coins: 0,
  total: 0,
  clicks: 0,
  ramonesLevel: 0
};

export function clickPower() {
  return 1 + state.ramonesLevel;
}

export function ramonesCost() {
  return 50 * (state.ramonesLevel + 1);
}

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
