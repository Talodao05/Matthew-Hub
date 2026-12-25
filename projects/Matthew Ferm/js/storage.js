const STORAGE_KEY = 'matthew-ferm-save-v1';
export function loadGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.beds)) return saved;
  } catch (error) { console.warn('Не удалось прочитать сохранение фермы', error); }
  return null;
}
export function saveGame(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}