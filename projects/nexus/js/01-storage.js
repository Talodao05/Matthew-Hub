"use strict";

class Settings {
  constructor() { this.key = 'nexus_settings'; this.data = this._load(); }
  _defaults() { return { mode: 'live', sortBy: 'updatedAt', expanded: [], lastNoteId: null, recent: [], tabs: [], panel: true, sidebar: true, welcomed: false, filesView: 'grid', filesSort: 'createdAt', recentColors: [], underscore: 'underline' }; }
  _load() { try { return { ...this._defaults(), ...(JSON.parse(localStorage.getItem(this.key)) || {}) }; } catch (e) { return this._defaults(); } }
  get(k) { return this.data[k]; }
  set(k, v) { this.data[k] = v; try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) {} }
}

class DB {
  constructor() { this.db = null; }
  open() {
    if (this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open('nexus_db', 2); }
      catch (e) { reject(new Error('IndexedDB недоступен в этом браузере')); return; }
      req.onupgradeneeded = e => {
        const db = e.target.result;
        const oldVersion = e.oldVersion || 0;
        if (!db.objectStoreNames.contains('notes')) {
          const s = db.createObjectStore('notes', { keyPath: 'id' });
          s.createIndex('parentId', 'parentId'); s.createIndex('updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('folders')) {
          const s = db.createObjectStore('folders', { keyPath: 'id' });
          s.createIndex('parentId', 'parentId');
        }
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains('files')) {
            const s = db.createObjectStore('files', { keyPath: 'id' });
            s.createIndex('createdAt', 'createdAt'); s.createIndex('name', 'name');
          }
          if (!db.objectStoreNames.contains('variables')) {
            const s = db.createObjectStore('variables', { keyPath: 'id' });
            s.createIndex('scope', 'scope'); s.createIndex('groupId', 'groupId');
          }
          if (!db.objectStoreNames.contains('varGroups')) db.createObjectStore('varGroups', { keyPath: 'id' });
        }
      };
      req.onsuccess = e => {
        this.db = e.target.result;
        this.db.onversionchange = () => { this.db.close(); this.db = null; Toast.warn('База обновлена в другой вкладке.'); };
        resolve();
      };
      req.onerror = () => reject(req.error || new Error('Не удалось открыть базу'));
      req.onblocked = () => reject(new Error('База заблокирована другой вкладкой.'));
    });
  }
  _tx(stores, mode) { if (!this.db) throw new Error('База данных недоступна.'); return this.db.transaction(stores, mode); }
  _done(tx) { return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error || new Error('Ошибка транзакции')); tx.onabort = () => rej(tx.error || new Error('Транзакция отменена')); }); }
  getAll(store) { return new Promise((res, rej) => { const r = this._tx([store], 'readonly').objectStore(store).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  getMeta(key) { return new Promise((res, rej) => { const r = this._tx(['meta'], 'readonly').objectStore('meta').get(key); r.onsuccess = () => res(r.result ? r.result.value : undefined); r.onerror = () => rej(r.error); }); }
  setMeta(key, value) { return this.write({ put: [{ store: 'meta', obj: { key, value } }], del: [] }); }
  async write({ put = [], del = [] }) {
    const stores = [...new Set([...put.map(o => o.store), ...del.map(o => o.store)])];
    if (!stores.length) return;
    const tx = this._tx(stores, 'readwrite');
    const done = this._done(tx); done.catch(() => {});
    try { for (const o of put) tx.objectStore(o.store).put(o.obj); for (const o of del) tx.objectStore(o.store).delete(o.id); }
    catch (e) { try { tx.abort(); } catch (_) {} throw e; }
    return done.then(() => { window.dispatchEvent(new Event('nexus-db-change')); });
  }
  /* One read transaction over every store → a consistent export even while the app keeps working. */
  snapshotAll() {
    return new Promise((resolve, reject) => {
      const names = ['notes', 'folders', 'files', 'variables', 'varGroups', 'meta'];
      let tx; try { tx = this._tx(names, 'readonly'); } catch (e) { reject(e); return; }
      const out = {};
      names.forEach(n => { const r = tx.objectStore(n).getAll(); r.onsuccess = () => { out[n] = r.result; }; });
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error || new Error('Ошибка чтения'));
      tx.onabort = () => reject(tx.error || new Error('Чтение отменено'));
    });
  }
  /* Atomic restore: data stores AND meta (global variable values, note histories) are replaced in ONE transaction. */
  replaceAll({ notes, folders, files = [], variables = [], varGroups = [], globalValues = {}, histories = {} }) {
    const tx = this._tx(['notes', 'folders', 'files', 'variables', 'varGroups', 'meta'], 'readwrite');
    const done = this._done(tx); done.catch(() => {});
    try {
      const ns = tx.objectStore('notes'), fs = tx.objectStore('folders'), ffs = tx.objectStore('files'), vs = tx.objectStore('variables'), gs = tx.objectStore('varGroups'), ms = tx.objectStore('meta');
      ns.clear(); fs.clear(); ffs.clear(); vs.clear(); gs.clear();
      ms.delete(IDBKeyRange.bound('history:', 'history:\uffff'));
      folders.forEach(f => fs.put(f)); notes.forEach(n => ns.put(n)); files.forEach(f => ffs.put(f)); variables.forEach(v => vs.put(v)); varGroups.forEach(g => gs.put(g));
      ms.put({ key: 'globalVarValues', value: globalValues });
      for (const [id, arr] of Object.entries(histories)) ms.put({ key: 'history:' + id, value: arr });
    } catch (e) { try { tx.abort(); } catch (_) {} throw e; }
    return done.then(() => { window.dispatchEvent(new Event('nexus-db-change')); });
  }
}

function validateBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('файл не содержит объекта резервной копии');
  if (!Array.isArray(data.notes)) throw new Error('в файле нет списка заметок');
  if (data.folders != null && !Array.isArray(data.folders)) throw new Error('поле folders должно быть списком');
  const folderIds = new Set(); const folders = [];
  for (const raw of (data.folders || [])) {
    if (!raw || typeof raw !== 'object') throw new Error('повреждена запись папки');
    let id = typeof raw.id === 'string' && raw.id ? raw.id : U.uid();
    while (folderIds.has(id)) id = U.uid();
    folderIds.add(id);
    folders.push({ id, name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Папка', parentId: typeof raw.parentId === 'string' ? raw.parentId : null, createdAt: U.num(raw.createdAt, U.now()), sortOrder: U.num(raw.sortOrder, 0) });
  }
  const fById = new Map(folders.map(f => [f.id, f]));
  folders.forEach(f => { if (f.parentId != null && !fById.has(f.parentId)) f.parentId = null; });
  folders.forEach(f => { const seen = new Set([f.id]); let p = f; while (p.parentId) { if (seen.has(p.parentId)) { f.parentId = null; break; } seen.add(p.parentId); p = fById.get(p.parentId); } });
  const noteIds = new Set(); const notes = [];
  for (const raw of data.notes) {
    if (!raw || typeof raw !== 'object') throw new Error('повреждена запись заметки');
    let id = typeof raw.id === 'string' && raw.id ? raw.id : U.uid();
    while (noteIds.has(id)) id = U.uid();
    noteIds.add(id);
    notes.push({
      id, title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Без названия',
      content: typeof raw.content === 'string' ? raw.content : '',
      parentId: typeof raw.parentId === 'string' && fById.has(raw.parentId) ? raw.parentId : null,
      createdAt: U.num(raw.createdAt, U.now()), updatedAt: U.num(raw.updatedAt, U.now()),
      favorite: !!raw.favorite, pinned: !!raw.pinned, sortOrder: U.num(raw.sortOrder, 0),
      attachmentIds: Array.isArray(raw.attachmentIds) ? raw.attachmentIds.filter(x => typeof x === 'string') : [],
      properties: Array.isArray(raw.properties) ? raw.properties.filter(p => p && typeof p.variableId === 'string') : []
    });
  }
  const files = Array.isArray(data.files) ? data.files.filter(f => f && typeof f === 'object' && typeof f.id === 'string')
    .map(f => ({ id: f.id, name: typeof f.name === 'string' ? f.name : 'file', originalName: typeof f.originalName === 'string' ? f.originalName : (f.name || 'file'), mimeType: typeof f.mimeType === 'string' ? f.mimeType : 'application/octet-stream', size: U.num(f.size, 0), createdAt: U.num(f.createdAt, U.now()), updatedAt: U.num(f.updatedAt, U.now()), blob: f.blob, blobEncoding: typeof f.blobEncoding === 'string' ? f.blobEncoding : undefined, linkedNoteIds: Array.isArray(f.linkedNoteIds) ? f.linkedNoteIds.filter(x => typeof x === 'string') : [] })) : [];
  const variables = Array.isArray(data.variables) ? data.variables.filter(v => v && typeof v === 'object' && typeof v.id === 'string')
    .map(v => ({ id: v.id, name: typeof v.name === 'string' ? v.name : 'переменная', type: typeof v.type === 'string' ? v.type : 'text', scope: v.scope === 'global' ? 'global' : 'local', groupId: typeof v.groupId === 'string' ? v.groupId : null, options: v.options && typeof v.options === 'object' ? v.options : {}, defaultValue: v.defaultValue !== undefined ? v.defaultValue : undefined, formula: typeof v.formula === 'string' ? v.formula : '', format: v.format && typeof v.format === 'object' ? v.format : null, validation: v.validation && typeof v.validation === 'object' ? v.validation : null, createdAt: U.num(v.createdAt, U.now()), updatedAt: U.num(v.updatedAt, U.now()) })) : [];
  const varGroups = Array.isArray(data.varGroups) ? data.varGroups.filter(g => g && typeof g === 'object' && typeof g.id === 'string').map(g => ({ id: g.id, name: typeof g.name === 'string' ? g.name : 'Группа', createdAt: U.num(g.createdAt, U.now()) })) : [];
  // v4: global variable values and note histories (absent in older backups → null = "legacy")
  const globalIds = new Set(variables.filter(v => v.scope === 'global').map(v => v.id));
  let globalValues = null;
  if (data.globalValues && typeof data.globalValues === 'object' && !Array.isArray(data.globalValues)) {
    globalValues = {}; for (const [k, v] of Object.entries(data.globalValues)) if (globalIds.has(k)) globalValues[k] = v;
  }
  let histories = null;
  if (data.histories && typeof data.histories === 'object' && !Array.isArray(data.histories)) {
    histories = {};
    for (const [nid, arr] of Object.entries(data.histories)) {
      if (!noteIds.has(nid) || !Array.isArray(arr)) continue;
      const clean = arr.filter(h => h && typeof h === 'object' && typeof h.content === 'string').map(h => ({ t: U.num(h.t, U.now()), title: typeof h.title === 'string' ? h.title : '', content: h.content })).slice(-HISTORY.max);
      if (clean.length) histories[nid] = clean;
    }
  }
  return { notes, folders, files, variables, varGroups, globalValues, histories, version: U.num(data.version, 1) };
}

/* ==========================================================================
   FormulaEngine (V3.2)
   - tokenize(src) → tokens, throws on syntax errors (Unicode identifiers, [Имя с пробелами])
   - parse(tokens) → AST, throws on syntax errors
   - evaluate(ast, ctx) → value, throws FormulaError with .code on runtime errors
       codes: syntax | name (#ИМЯ?) | div0 | value (#ЗНАЧ!, wrong type) | num (#ЧИСЛО!, undefined result) | cycle
   - check(src) → syntax-only check (grammar, function names, arity). Ignores variables and values.
   - preview(src, ctx) → full evaluation: { ok, value } | { ok:false, error, phase, code }
   - Parsed ASTs are cached by formula text (parse is pure, so the cache never goes stale).
   Missing variables are errors (#ИМЯ?), not silent zeros. Empty/unset values are 0.
   Non-numeric text and lists are errors (#ЗНАЧ!) instead of being silently treated as 0.
   NaN/Infinity never leak out: they become #ЧИСЛО!.
   ========================================================================== */
const FormulaEngine = (() => {
  const MAX_DEPTH = 64;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function FormulaError(message, pos, phase, code) {
    const e = new Error(message);
    e.name = 'FormulaError';
    e.pos = pos;
    e.phase = phase || 'syntax';
    e.code = code || (phase === 'runtime' ? 'value' : 'syntax');
    return e;
  }
