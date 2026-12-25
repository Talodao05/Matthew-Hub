import { STARTING_BEDS } from './config.js';

const STORAGE_KEY = 'matthew-ferm-save-v1';
const BACKUP_KEY = 'matthew-ferm-save-backup-v1';

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && Array.isArray(value.beds) && value.beds.length >= STARTING_BEDS
      ? value
      : null;
  } catch (error) {
    console.warn('Не удалось прочитать сохранение фермы:', error);
    return null;
  }
}

export function loadGame() {
  return read(STORAGE_KEY) || read(BACKUP_KEY);
}

export function saveGame(state) {
  const serialized = JSON.stringify(state);
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(BACKUP_KEY, serialized);
  } catch (error) {
    console.error('Не удалось сохранить ферму:', error);
  }
}
