"use strict";

/* ---------- NotesService (unchanged) ---------- */
class NotesService {
  constructor(db) { this.db = db; this.notes = new Map(); this.folders = new Map(); this._idx = null; this._vu = null; this.propVersion = 0; }
  async load() { const [n, f] = await Promise.all([this.db.getAll('notes'), this.db.getAll('folders')]); this.setAll(n, f); if (this.notes.size === 0 && this.folders.size === 0) await this._seed(); }
  setAll(notes, folders) { this.notes = new Map(notes.map(n => [n.id, this._normalizeNote(n)])); this.folders = new Map(folders.map(f => [f.id, this._normalizeFolder(f)])); this.propVersion++; this._touch(); }
  _normalizeNote(n) { return { ...n, sortOrder: U.num(n.sortOrder, 0), attachmentIds: Array.isArray(n.attachmentIds) ? n.attachmentIds : [], properties: Array.isArray(n.properties) ? n.properties : [] }; }
  _normalizeFolder(f) { return { ...f, sortOrder: U.num(f.sortOrder, 0) }; }
  _touch() { this._idx = null; this._vu = null; }
  /* normKey(variable name) → Set(noteId) of notes whose BODY mentions {{name}}; cached until any note changes */
  varIndex() {
    if (this._vu) return this._vu;
    const m = new Map();
    for (const n of this.notes.values()) { if (!n.content || n.content.indexOf('{{') < 0) continue; for (const name of MD.variables(n.content)) { const k = U.normKey(name); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(n.id); } }
    this._vu = m; return m;
  }
  getNote(id) { return this.notes.get(id) || null; }
  allNotes() { return [...this.notes.values()]; }
  getFolder(id) { return this.folders.get(id) || null; }
  childNotes(pid) { return this.allNotes().filter(n => n.parentId === (pid || null)); }
  childFolders(pid) { return [...this.folders.values()].filter(f => f.parentId === (pid || null)); }
  folderChain(pid) { const chain = []; let cur = this.getFolder(pid), guard = 0; while (cur && guard++ < 50) { chain.unshift(cur); cur = this.getFolder(cur.parentId); } return chain; }
  async createNote(data = {}) {
    const now = U.now();
    const note = this._normalizeNote({ id: data.id || U.uid(), title: (data.title || '').trim() || 'Без названия', content: data.content || '', parentId: data.parentId ?? null, createdAt: data.createdAt || now, updatedAt: now, favorite: !!data.favorite, pinned: !!data.pinned, sortOrder: data.sortOrder ?? 0, attachmentIds: data.attachmentIds || [], properties: data.properties || [] });
    await this.db.write({ put: [{ store: 'notes', obj: note }], del: [] });
    this.notes.set(note.id, note); if (note.properties.length) this.propVersion++; this._touch(); return note;
  }
  async updateNote(id, patch) {
    const cur = this.notes.get(id); if (!cur) throw new Error('Заметка не найдена');
    const upd = this._normalizeNote({ ...cur, ...patch, updatedAt: U.now() });
    const put = [{ store: 'notes', obj: upd }];
    if (patch.content !== undefined && patch.content !== cur.content && cur.content.trim()) {
      try { const key = 'history:' + id; const hist = (await this.db.getMeta(key)) || []; const last = hist[hist.length - 1]; if (!last || U.now() - last.t > HISTORY.gap) { hist.push({ t: cur.updatedAt, title: cur.title, content: cur.content }); while (hist.length > HISTORY.max) hist.shift(); put.push({ store: 'meta', obj: { key, value: hist } }); } } catch (e) { console.warn('history skipped', e); }
    }
    await this.db.write({ put, del: [] });
    this.notes.set(id, upd); if ('properties' in patch) this.propVersion++; this._touch(); return upd;
  }
  async duplicateNote(id) { const s = this.notes.get(id); if (!s) throw new Error('Заметка не найдена'); return this.createNote({ title: s.title + ' (копия)', content: s.content, parentId: s.parentId, favorite: s.favorite, pinned: false }); }
  async deleteNote(id) { await this.db.write({ put: [], del: [{ store: 'notes', id }, { store: 'meta', id: 'history:' + id }] }); this.notes.delete(id); this.propVersion++; this._touch(); }
  async renameNote(id, title) {
    const note = this.notes.get(id); if (!note) throw new Error('Заметка не найдена');
    const key = U.normKey(title); if (!key) throw new Error('Пустое название');
    for (const n of this.notes.values()) if (n.id !== id && U.normKey(n.title) === key) throw new Error('Заметка с таким названием уже есть');
    const oldKey = U.normKey(note.title); const now = U.now(); const changed = new Map();
    const re = /\[\[([^\]\n|]+)(\|[^\]\n]*)?\]\]/g;
    for (const n of this.notes.values()) { if (!n.content.includes('[[')) continue; let hit = false; const content = n.content.replace(re, (m, target, alias) => { if (U.normKey(target) !== oldKey) return m; hit = true; return `[[${title}${alias || ''}]]`; }); if (hit) changed.set(n.id, { ...n, content, updatedAt: now }); }
    const base = changed.get(id) || { ...note }; base.title = title; base.updatedAt = now; changed.set(id, base);
    await this.db.write({ put: [...changed.values()].map(obj => ({ store: 'notes', obj })), del: [] });
    changed.forEach((v, k) => this.notes.set(k, v)); this._touch(); return base;
  }
  async createFolder(data = {}) { const f = this._normalizeFolder({ id: data.id || U.uid(), name: (data.name || '').trim() || 'Новая папка', parentId: data.parentId ?? null, createdAt: U.now(), sortOrder: data.sortOrder ?? 0 }); await this.db.write({ put: [{ store: 'folders', obj: f }], del: [] }); this.folders.set(f.id, f); this._touch(); return f; }
  async updateFolder(id, patch) { const cur = this.folders.get(id); if (!cur) throw new Error('Папка не найдена'); const upd = this._normalizeFolder({ ...cur, ...patch }); await this.db.write({ put: [{ store: 'folders', obj: upd }], del: [] }); this.folders.set(id, upd); return upd; }
  collectFolder(fid) { const folders = [fid], notes = []; for (let i = 0; i < folders.length; i++) { this.childNotes(folders[i]).forEach(n => notes.push(n.id)); this.childFolders(folders[i]).forEach(c => folders.push(c.id)); } return { folders, notes }; }
  async deleteFolder(fid) { const { folders, notes } = this.collectFolder(fid); await this.db.write({ put: [], del: [...notes.map(id => ({ store: 'notes', id })), ...notes.map(id => ({ store: 'meta', id: 'history:' + id })), ...folders.map(id => ({ store: 'folders', id }))] }); notes.forEach(id => this.notes.delete(id)); folders.forEach(id => this.folders.delete(id)); this.propVersion++; this._touch(); return { noteCount: notes.length, folderCount: folders.length, noteIds: notes }; }
  async getHistory(id) { try { return (await this.db.getMeta('history:' + id)) || []; } catch (e) { return []; } }
  async snapshot(id) { const n = this.notes.get(id); if (!n || !n.content.trim()) return; const key = 'history:' + id; const hist = (await this.db.getMeta(key)) || []; const last = hist[hist.length - 1]; if (last && last.content === n.content && last.title === n.title) return; hist.push({ t: n.updatedAt, title: n.title, content: n.content }); while (hist.length > HISTORY.max) hist.shift(); await this.db.setMeta(key, hist); }
  search(q) {
    const s = U.normKey(q); if (!s) return [];
    const out = [];
    for (const note of this.notes.values()) {
      const tIdx = note.title.toLowerCase().indexOf(s), cIdx = note.content.toLowerCase().indexOf(s);
      if (tIdx < 0 && cIdx < 0) continue;
      let snippet = '';
      if (cIdx >= 0) { const a = Math.max(0, cIdx - 40), b = Math.min(note.content.length, cIdx + s.length + 80); snippet = (a > 0 ? '…' : '') + note.content.slice(a, b).replace(/\s+/g, ' ') + (b < note.content.length ? '…' : ''); }
      out.push({ note, snippet, titleMatch: tIdx >= 0 });
    }
    out.sort((a, b) => (b.titleMatch - a.titleMatch) || (b.note.updatedAt - a.note.updatedAt));
    return out;
  }
  index() {
    if (this._idx) return this._idx;
    const byKey = new Map(), backlinks = new Map(), tags = new Map(), noteTags = new Map();
    for (const n of this.notes.values()) { const k = U.normKey(n.title); if (k && !byKey.has(k)) byKey.set(k, n); }
    for (const n of this.notes.values()) {
      for (const t of MD.links(n.content)) { const k = U.normKey(t); if (!backlinks.has(k)) backlinks.set(k, new Set()); backlinks.get(k).add(n.id); }
      const ts = MD.tags(n.content); noteTags.set(n.id, ts);
      for (const t of ts) { if (!tags.has(t)) tags.set(t, new Set()); tags.get(t).add(n.id); }
    }
    this._idx = { byKey, backlinks, tags, noteTags }; return this._idx;
  }
  byTitle(t) { return this.index().byKey.get(U.normKey(t)) || null; }
  backlinksOf(note) { const set = this.index().backlinks.get(U.normKey(note.title)); if (!set) return []; return [...set].filter(id => id !== note.id).map(id => this.notes.get(id)).filter(Boolean).sort((a, b) => a.title.localeCompare(b.title, 'ru')); }
  tagCounts() { return [...this.index().tags.entries()].map(([tag, s]) => ({ tag, count: s.size })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)); }
  stats() { let words = 0, links = 0; for (const n of this.notes.values()) { words += U.words(n.content); links += MD.links(n.content).length; } return { notes: this.notes.size, folders: this.folders.size, words, links }; }
  async moveNotesTo(noteIds, targetFolderId) {
    const updates = [];
    for (const id of noteIds) { const n = this.notes.get(id); if (!n || n.parentId === targetFolderId) continue; updates.push({ store: 'notes', obj: { ...n, parentId: targetFolderId, updatedAt: U.now() } }); }
    if (updates.length) { await this.db.write({ put: updates, del: [] }); updates.forEach(u => this.notes.set(u.obj.id, u.obj)); this._touch(); }
    return updates.length;
  }
  async reorderIn(parentId, orderedIds) {
    const updates = [];
    orderedIds.forEach((id, i) => { const n = this.notes.get(id); if (n && n.parentId === (parentId || null)) { updates.push({ store: 'notes', obj: { ...n, sortOrder: i } }); return; } const f = this.folders.get(id); if (f && f.parentId === (parentId || null)) updates.push({ store: 'folders', obj: { ...f, sortOrder: i } }); });
    if (updates.length) { await this.db.write({ put: updates, del: [] }); updates.forEach(u => { if (u.store === 'notes') this.notes.set(u.obj.id, u.obj); else this.folders.set(u.obj.id, u.obj); }); this._touch(); }
  }
  async moveFolder(folderId, targetParentId) {
    const folder = this.folders.get(folderId); if (!folder) throw new Error('Папка не найдена');
    if (folderId === targetParentId) throw new Error('Нельзя переместить папку внутрь самой себя');
    if (targetParentId) { let p = this.getFolder(targetParentId), guard = 0; while (p && guard++ < 100) { if (p.id === folderId) throw new Error('Нельзя переместить папку внутрь вложенной папки'); p = this.getFolder(p.parentId); } }
    if (folder.parentId === targetParentId) return false;
    const upd = { ...folder, parentId: targetParentId };
    await this.db.write({ put: [{ store: 'folders', obj: upd }], del: [] });
    this.folders.set(folderId, upd); this._touch(); return true;
  }
  async _seed() {
    const f = await this.createFolder({ name: 'Начало' });
    await this.createNote({
      title: 'Добро пожаловать в NEXUS', parentId: f.id,
      content: `# Добро пожаловать в NEXUS

## Rich Text

Выделите текст — появится панель: **жирный**, *курсив*, ++подчёркивание++, ~~зачёркнутый~~, ==выделение==, {red|красный} {#A78BFA|произвольный цвет}.

## Формулы

- Создайте глобальные переменные \`Income\` и \`Expenses\`.
- Создайте \`Savings\` с формулой \`Income - Expenses\`.
- Вставьте \`{{Savings}}\` в заметку.

## Задачи

- [ ] Открыть менеджер переменных
- [x] Прочитать приветствие
`
    });
  }
}

class SaveQueue {
  constructor(notes, onChange) { this.notes = notes; this.tail = Promise.resolve(); this.inflight = 0; this.onChange = onChange || (() => {}); }
  run(fn) { const p = this.tail.then(fn); this.tail = p.catch(() => {}); return p; }
  save(noteId, snapshot) {
    this.inflight++; this.onChange();
    const p = this.run(async () => {
      const cur = this.notes.getNote(noteId); if (!cur) throw new Error('Заметка не найдена');
      let conflict = false;
      if (snapshot.title !== cur.title) { try { await this.notes.renameNote(noteId, snapshot.title); } catch (e) { if (/уже есть/.test(e.message)) conflict = true; else throw e; } }
      const note = await this.notes.updateNote(noteId, { content: snapshot.content });
      return { note, conflict };
    });
    return p.then(r => { this.inflight--; this.onChange(); return { ok: true, note: r.note, conflict: r.conflict }; }, err => { this.inflight--; this.onChange(); throw err; });
  }
  drain() { return this.tail; }
}

/* ---------- Editor ---------- */
class Editor {
  constructor(app) {
    this.app = app; this.id = null; this.saved = null; this.error = null; this.timer = null; this.draftTimer = null;
    this.title = $('titleInput'); this.ta = $('ta');
    this.ac = new Autocomplete(this);
    this.title.addEventListener('input', () => this.onInput());
    this.title.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); this.ta.focus(); } });
    this.title.addEventListener('blur', () => { this.flush(true).catch(() => {}); });
    this.ta.addEventListener('input', () => { this.changed(); this.ac.onInput(); this.app.formatToolbar.onSelectionUpdate(); });
    this.ta.addEventListener('keydown', e => { this.ac.onKey(e); this._undoKey(e); });
    this._cu = []; this._cr = [];
    this.ta.addEventListener('blur', () => setTimeout(() => this.ac.hide(), 150));
    this.ta.addEventListener('scroll', () => { this.ac.hide(); this.app.formatToolbar.onSelectionUpdate(); });
    this.ta.addEventListener('mouseup', () => this.app.formatToolbar.onSelectionUpdate());
    this.ta.addEventListener('keyup', e => {
      // Skip Shift / arrows / Home / End — selection changes need update
      if (['Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) this.app.formatToolbar.onSelectionUpdate();
    });
    this.ta.addEventListener('paste', async e => {
      if (!this.id) return;
      const items = [...(e.clipboardData?.items || [])];
      const files = items.filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault(); await this.app.attachFilesToNote(files, this.id);
    });
  }
  capture() { return { title: this.title.value.trim() || 'Без названия', content: this.ta.value }; }
  isDirty() { if (!this.id || !this.saved) return false; const c = this.capture(); return c.title !== this.saved.title || c.content !== this.saved.content; }
  get pending() { return !!this.timer || this.isDirty(); }
  onInput() {
    if (!this.id) return;
    this.error = null; this.app.renderCrumbs(); this.writeDraft(); this.app.renderStatus();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.flush().catch(() => {}); }, 500);
  }
  changed() { this.onInput(); this.app.preview.schedule(); this.app.panel.schedule(); }
  flush(force = false) {
    clearTimeout(this.timer); this.timer = null;
    if (!this.id) return Promise.resolve(null);
    const snap = this.capture();
    if (!force && this.saved && document.activeElement === this.title) snap.title = this.saved.title;
    if (this.saved && snap.title === this.saved.title && snap.content === this.saved.content) { this.app.renderStatus(); return Promise.resolve(null); }
    const id = this.id;
    const p = this.app.queue.save(id, snap).then(r => {
      if (this.id === id) { const title = r.note.title; this.saved = { title, content: snap.content }; if (title !== snap.title && this.title.value.trim() === snap.title) this.title.value = title; this.error = null; this.clearDraftIf(id, snap); if (r.conflict) Toast.warn('Заметка с таким названием уже есть.'); }
      this.app.sidebar.render(); this.app.renderTabs(); this.app.renderCrumbs(); this.app.renderStatus();
      this.app.preview.schedule(); this.app.panel.schedule(); this.app.panel.refreshHistory(id);
      return r;
    }, err => {
      if (this.id === id) { this.error = err; if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush().catch(() => {}); }, 4000); }
      this.app.renderStatus(); if (this.app.notes.getNote(id)) Toast.error('Не удалось сохранить: ' + err.message); throw err;
    });
    this.app.renderStatus(); return p;
  }
  async ensureSaved() {
    if (!this.id) return true;
    try { for (let i = 0; i < 20; i++) { await this.flush(true); await this.app.queue.drain(); if (!this.isDirty()) return true; } return false; }
    catch (e) { return false; }
  }
  discard() { clearTimeout(this.timer); this.timer = null; clearTimeout(this.draftTimer); this.id = null; this.saved = null; this.error = null; this.title.value = ''; this.ta.value = ''; this.ac.hide(); this.app.formatToolbar.hide(); try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }
  async open(id) {
    if (this.id === id) return true;
    if (this.id && !(await this.ensureSaved())) { Toast.error('Не удалось сохранить текущую заметку.'); return false; }
    const note = this.app.notes.getNote(id); if (!note) { Toast.error('Заметка не найдена'); return false; }
    clearTimeout(this.timer); this.timer = null; clearTimeout(this.draftTimer);
    this.id = id; this.saved = { title: note.title, content: note.content }; this.error = null; this._cu = []; this._cr = [];
    this.title.value = note.title; this.ta.value = note.content; this.ac.hide(); this.app.formatToolbar.hide();
    return true;
  }
  refreshFromMemory() { if (!this.id || this.isDirty()) return; const n = this.app.notes.getNote(this.id); if (!n) return; if (n.title !== this.saved.title || n.content !== this.saved.content) { this.title.value = n.title; this.ta.value = n.content; this.saved = { title: n.title, content: n.content }; } }
  /* Replace [from,to) by `text` as ONE native undo step (execCommand keeps the textarea's own history, so Ctrl+Z / Ctrl+Y /
     Ctrl+Shift+Z undo exactly this operation and the 'input' event keeps autosave, draft and preview in sync).
     If the browser refuses, the text is assigned directly and a one-entry-per-op snapshot stack takes over for Ctrl+Z/Y. */
  replaceRange(from, to, text, selA = null, selB = null) {
    const ta = this.ta, before = ta.value;
    from = Math.max(0, Math.min(from, before.length)); to = Math.max(from, Math.min(to, before.length));
    const expected = before.slice(0, from) + text + before.slice(to);
    const prev = [ta.selectionStart, ta.selectionEnd];
    if (expected === before) { if (selA != null) ta.setSelectionRange(selA, selB == null ? selA : selB); return true; }
    let ok = false;
    try {
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(from, to);
      ok = text === '' ? document.execCommand('delete') : document.execCommand('insertText', false, text);
    } catch (e) { ok = false; }
    if (!ok || ta.value !== expected) {
      this._cu.push({ before, after: expected, sel: prev }); if (this._cu.length > 50) this._cu.shift(); this._cr = [];
      ta.value = expected;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (selA != null) ta.setSelectionRange(selA, selB == null ? selA : selB);
    else if (text.length || from !== to) { const p = from + text.length; ta.setSelectionRange(p, p); }
    return true;
  }
  _undoKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase(), undo = k === 'z' && !e.shiftKey, redo = (k === 'z' && e.shiftKey) || k === 'y';
    if (!undo && !redo) return;
    const ta = this.ta;
    if (undo) { const t = this._cu[this._cu.length - 1]; if (t && ta.value === t.after) { e.preventDefault(); this._cu.pop(); this._cr.push(t); ta.value = t.before; ta.setSelectionRange(t.sel[0], t.sel[1]); ta.dispatchEvent(new Event('input', { bubbles: true })); } }
    else { const t = this._cr[this._cr.length - 1]; if (t && ta.value === t.before) { e.preventDefault(); this._cr.pop(); this._cu.push(t); ta.value = t.after; ta.dispatchEvent(new Event('input', { bubbles: true })); } }
  }
  toggleTask(line) {
    const cur = this.ta.value, next = MD.toggleTask(cur, line);
    if (next === cur) return;
    const d = diffRange(cur, next), keep = [this.ta.selectionStart, this.ta.selectionEnd];
    this.replaceRange(d.from, d.to, d.insert, keep[0], keep[1]);
    this.app.preview.render();
  }
  focusTitle() { this.title.focus(); this.title.select(); }
  writeDraft() { clearTimeout(this.draftTimer); this.draftTimer = setTimeout(() => this.saveDraftNow(), 150); }
  saveDraftNow() { if (!this.id) return; try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ id: this.id, ...this.capture(), at: U.now() })); } catch (e) {} }
  clearDraftIf(id, snap) { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d && d.id === id && d.title === snap.title && d.content === snap.content) localStorage.removeItem(DRAFT_KEY); } catch (e) {} }
  async recoverDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (!d || !d.id) return; const n = this.app.notes.getNote(d.id); if (n && (n.content !== d.content || n.title !== d.title) && d.at > n.updatedAt) { await this.app.queue.save(d.id, { title: d.title, content: d.content }); Toast.warn('Восстановлены несохранённые изменения'); } localStorage.removeItem(DRAFT_KEY); } catch (e) { console.error(e); } }
}

class Autocomplete {
  constructor(editor) {
    this.ed = editor; this.items = []; this.idx = 0; this.start = -1; this.end = -1; this.visible = false; this.kind = 'link';
    this.el = document.createElement('div'); this.el.className = 'menu'; this.el.style.display = 'none';
    this.el.addEventListener('mousedown', e => { const it = e.target.closest('[data-i]'); if (!it) return; e.preventDefault(); this.accept(Number(it.dataset.i)); });
    document.body.appendChild(this.el);
  }
  onInput() {
    const ta = this.ed.ta, pos = ta.selectionStart, before = ta.value.slice(0, pos);
    const openLink = before.lastIndexOf('[['), openVar = before.lastIndexOf('{{');
    const isVar = openVar >= 0 && openVar > openLink;
    const open = isVar ? openVar : openLink;
    if (open < 0) { this.hide(); return; }
    const q = before.slice(open + 2), endTok = isVar ? '}}' : ']]';
    if (q.includes(endTok) || q.includes('\n') || q.includes('|')) { this.hide(); return; }
    if (q.length > 80) { this.hide(); return; }
    const qn = U.normKey(q);
    let list;
    if (isVar) {
      const all = []; const seen = new Set(); const noteId = this.ed.id;
      for (const v of this.ed.app.varEngine.listLocal()) { const used = (this.ed.app.notes.getNote(noteId)?.properties || []).some(p => p.variableId === v.id); if (used) { const k = U.normKey(v.name); if (!seen.has(k)) { seen.add(k); all.push({ kind: 'var', title: v.name, id: v.id, scope: 'local', type: v.type }); } } }
      for (const v of this.ed.app.varEngine.listGlobal()) { const k = U.normKey(v.name); if (!seen.has(k)) { seen.add(k); all.push({ kind: 'var', title: v.name, id: v.id, scope: 'global', type: v.type }); } }
      list = qn ? all.filter(x => U.normKey(x.title).includes(qn)).sort((a, b) => (U.normKey(a.title).startsWith(qn) ? 0 : 1) - (U.normKey(b.title).startsWith(qn) ? 0 : 1) || a.title.localeCompare(b.title, 'ru')) : all.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
      list = list.slice(0, 10);
      if (qn && !all.some(x => U.normKey(x.title) === qn)) list.push({ kind: 'var', title: q.trim(), create: true });
    } else {
      const noteItems = this.ed.app.notes.allNotes().map(n => ({ kind: 'note', title: n.title, key: U.normKey(n.title) }));
      const fileItems = this.ed.app.files.list().map(f => ({ kind: 'file', title: f.name, key: U.normKey(f.name), id: f.id }));
      const all = [...noteItems, ...fileItems];
      list = qn ? all.filter(x => x.key.includes(qn)).sort((a, b) => (a.key.startsWith(qn) ? 0 : 1) - (b.key.startsWith(qn) ? 0 : 1) || a.title.localeCompare(b.title, 'ru')) : all.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
      list = list.slice(0, 10);
      if (qn && !all.some(x => x.key === qn)) list.push({ kind: 'note', title: q.trim(), create: true });
    }
    if (!list.length) { this.hide(); return; }
    this.items = list; this.idx = 0; this.start = open; this.end = pos; this.kind = isVar ? 'var' : 'link';
    this.render();
  }
  render() {
    this.el.innerHTML = this.items.map((it, i) => {
      let icon = 'file', label;
      if (it.kind === 'var') { icon = it.type === 'formula' ? 'formula' : 'vars'; label = it.create ? `Создать «${it.title}»` : `${it.title}${it.scope === 'global' ? '' : ' · L'}${it.type === 'formula' ? ' ƒ' : ''}`; }
      else if (it.kind === 'file') { icon = 'file'; label = it.title; }
      else { icon = it.create ? 'plus' : 'file'; label = it.create ? `Создать «${it.title}»` : it.title; }
      return `<button data-i="${i}" class="${i === this.idx ? 'on' : ''}">${ic(icon)}<span>${U.esc(label)}</span></button>`;
    }).join('');
    const ta = this.ed.ta, rect = ta.getBoundingClientRect();
    const pre = ta.value.slice(0, ta.selectionStart).split('\n');
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    const y = (pre.length - 1) * lh - ta.scrollTop + 26;
    const x = Math.min(pre[pre.length - 1].length * 7.6 + 6, Math.max(0, rect.width - 220));
    this.el.style.left = Math.min(rect.left + x, innerWidth - 240) + 'px';
    this.el.style.top = Math.min(rect.top + Math.max(0, y), innerHeight - 260) + 'px';
    this.el.style.display = 'block';
    this.visible = true;
  }
  hide() { this.el.style.display = 'none'; this.visible = false; }
  onKey(e) {
    if (!this.visible) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.idx = (this.idx + 1) % this.items.length; this.render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.idx = (this.idx - 1 + this.items.length) % this.items.length; this.render(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.accept(this.idx); }
    else if (e.key === 'Escape') { e.preventDefault(); this.hide(); }
  }
  async accept(i) {
    const it = this.items[i]; if (!it) return;
    const ta = this.ed.ta;
    const before = ta.value.slice(0, this.start);
    let after = ta.value.slice(this.end);
    const closeTok = this.kind === 'var' ? '}}' : ']]';
    if (after.startsWith(closeTok)) after = after.slice(2);
    let ins;
    if (it.create && it.kind === 'var') { this.hide(); const created = await this.ed.app.varEditor.createFromMarkdown(it.title, this.ed.id); if (!created) return; ins = `{{${created.name}}}`; }
    else if (it.create && it.kind === 'note') { this.hide(); const note = await this.ed.app.queue.run(() => this.ed.app.notes.createNote({ title: it.title, content: `# ${it.title}\n\n` })); this.ed.app.sidebar.render(); ins = `[[${note.title}]]`; }
    else if (it.kind === 'var') ins = `{{${it.title}}}`;
    else if (it.kind === 'file') ins = `![[${it.title}]]`;
    else ins = `[[${it.title}]]`;
    const cur = ta.value, to = this.end + (cur.slice(this.end).startsWith(closeTok) ? 2 : 0);
    const p = before.length + ins.length;
    this.hide(); this.ed.replaceRange(this.start, to, ins, p, p); ta.focus();
  }
}

class Preview {
  constructor(app) {
    this.app = app; this.el = $('preview'); this.raf = 0;
    this.el.addEventListener('click', e => {
      const vtoken = e.target.closest('[data-var]');
      if (vtoken) { e.preventDefault(); this.app.varPop.openFor(vtoken.dataset.var, vtoken.getBoundingClientRect()); return; }
      const att = e.target.closest('[data-attach]');
      if (att) { e.preventDefault(); this.app.openAttachment(att.dataset.attach); return; }
      const wl = e.target.closest('[data-wl]');
      if (wl) { e.preventDefault(); app.openWikilink(wl.dataset.wl); return; }
      const tg = e.target.closest('[data-tag]');
      if (tg) { app.setTagFilter(tg.dataset.tag); return; }
      const cb = e.target.closest('input[data-line]');
      if (cb) { e.preventDefault(); app.editor.toggleTask(Number(cb.dataset.line)); }
    });
    this.el.addEventListener('contextmenu', e => {
      // Variables inside preview: right-click menu
      const vtoken = e.target.closest('[data-var]');
      if (vtoken) {
        e.preventDefault();
        const name = vtoken.dataset.var;
        Menu.show([
          { icon: 'edit', label: 'Редактировать значение', run: () => this.app.varPop.openFor(name, vtoken.getBoundingClientRect()) },
          { icon: 'vars', label: 'Открыть менеджер переменных', run: () => { this.app.varsView.show(); } }
        ], e.clientX, e.clientY);
      }
    });
  }
  schedule() { if (this.app.mode === 'edit') return; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.render()); }
  render() {
    if (!this.app.editor.id) return;
    const noteId = this.app.editor.id, ve = this.app.varEngine;
    const resolveAttach = name => { const f = this.app.files.list().find(x => U.normKey(x.name) === U.normKey(name)); if (!f) return null; return { id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, category: this.app.files.category(f.mimeType, f.name), url: this.app.files.url(f.id) }; };
    this.el.innerHTML = renderMD(this.app.editor.ta.value, { resolve: t => !!this.app.notes.byTitle(t), resolveAttach, resolveVar: name => ve.resolve(name, noteId) });
  }
}

/* ---------- Rich text formatting toolbar (V3.2) ----------
   - All edits go through Editor.replaceRange → ONE native undo step per operation (Ctrl+Z / Ctrl+Y keep working).
   - Formatting is computed by RT.format on the SOURCE text (atoms are opaque, partial selections are split correctly,
     result is verified by re-parsing; if it cannot be made safe the document is left untouched).
   - Position: caret coordinates are measured with a hidden mirror of the textarea (wrapping, scroll, fonts).
   - Touch: selectionchange drives it (long-press selection has no mouseup), toolbar goes BELOW the selection on
     coarse pointers so it does not fight the system callout; visualViewport is honoured. */
function diffRange(oldS, newS) {
  let p = 0; const m = Math.min(oldS.length, newS.length);
  while (p < m && oldS[p] === newS[p]) p++;
  let q = 0; while (q < m - p && oldS[oldS.length - 1 - q] === newS[newS.length - 1 - q]) q++;
  return { from: p, to: oldS.length - q, insert: newS.slice(p, newS.length - q) };
}
class FormatToolbar {
  constructor(app) {
    this.app = app;
    this.visible = false; this.el = null; this.pop = null; this.savedRange = null;
    this._raf = 0; this._mirror = null; this._interacting = false; this._intT = 0;
    this.lastColor = 'red'; this.lastBg = 'yellow';
    this._bindGlobal();
  }
  _bindGlobal() {
    document.addEventListener('pointerdown', e => {
      if (!this.visible) return;
      if ((this.el && this.el.contains(e.target)) || (this.pop && this.pop.contains(e.target))) return;
      if (e.target === this.app.editor.ta) { this._closePop(); return; }
      this.hide();
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (this.pop) { this._closePop(); return; } if (this.visible) this.hide(); }
      if (document.activeElement === this.app.editor.ta) this._handleShortcut(e);
    });
    document.addEventListener('selectionchange', () => { if (document.activeElement === this.app.editor.ta || this.visible) this.onSelectionUpdate(); });
    const reflow = () => { if (this.visible) this._position(); };
    window.addEventListener('resize', reflow);
    window.addEventListener('scroll', reflow, true);
    if (window.visualViewport) { visualViewport.addEventListener('resize', reflow); visualViewport.addEventListener('scroll', reflow); }
  }
  _handleShortcut(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return;
    const ta = this.app.editor.ta;
    if (ta.selectionStart === ta.selectionEnd) return;
    const k = e.key.toLowerCase();
    let act = null;
    if (e.shiftKey) { if (k === 'x') act = 'highlight'; else if (k === 'c') act = 'color'; else if (k === 'b') act = 'bg'; }
    else if (k === 'b') act = 'bold'; else if (k === 'i') act = 'italic'; else if (k === 'u') act = 'underline'; else if (k === 'd') act = 'strike';
    if (!act) return;
    e.preventDefault();
    this.savedRange = { start: ta.selectionStart, end: ta.selectionEnd };
    this.apply(act);
  }
  onSelectionUpdate() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this._update(); });
  }
  _update() {
    const ta = this.app.editor.ta;
    const inUI = this._interacting || (this.el && this.el.contains(document.activeElement)) || (this.pop && this.pop.contains(document.activeElement));
    if (document.activeElement !== ta) { if (!inUI) this.hide(); return; }
    if (!ta.value || !this.app.editor.id) { this.hide(); return; }
    const s = ta.selectionStart, e = ta.selectionEnd;
    if (s === e || !ta.value.slice(s, e).trim()) { this.hide(); return; }
    const changed = !this.savedRange || this.savedRange.start !== s || this.savedRange.end !== e;
    this.savedRange = { start: s, end: e };
    this.show();
    if (changed) this._closePop();
  }
  show() {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'fmt-toolbar';
      this.el.setAttribute('role', 'toolbar');
      this.el.setAttribute('aria-label', 'Форматирование');
      this.el.innerHTML = this._buildHTML();
      document.body.appendChild(this.el);
      this._bindEl();
    }
    this.el.style.display = 'flex';
    this.visible = true;
    this._refreshActiveState();
    this._position();
  }
  _buildHTML() {
    return `
      <button type="button" data-act="bold" title="Жирный (Ctrl+B)" aria-label="Жирный">${ic('bold')}</button>
      <button type="button" data-act="italic" title="Курсив (Ctrl+I)" aria-label="Курсив">${ic('italic')}</button>
      <button type="button" data-act="underline" title="Подчёркивание (Ctrl+U)" aria-label="Подчёркивание">${ic('underline')}</button>
      <button type="button" data-act="strike" title="Зачёркнутый (Ctrl+D)" aria-label="Зачёркнутый">${ic('strike')}</button>
      <button type="button" data-act="highlight" title="Маркер (Ctrl+Shift+X)" aria-label="Маркер"><span class="fmt-mark">M</span></button>
      <div class="fmt-div"></div>
      <button type="button" data-act="heading-menu" title="Заголовок" aria-label="Заголовок" aria-haspopup="true"><span class="fmt-h">H</span></button>
      <div class="fmt-div"></div>
      <button type="button" data-act="color" title="Цвет текста (Ctrl+Shift+C — последний)" aria-label="Цвет текста" aria-haspopup="true">${ic('palette')}<i class="fmt-dot" data-dot="c"></i></button>
      <button type="button" data-act="bg" title="Цвет фона (Ctrl+Shift+B — последний)" aria-label="Цвет фона" aria-haspopup="true">${ic('highlighter')}<i class="fmt-dot" data-dot="g"></i></button>
      <div class="fmt-div"></div>
      <button type="button" data-act="clear" title="Сбросить форматирование" aria-label="Сбросить форматирование">${ic('clear')}</button>
    `;
  }
  _bindEl() {
    // pointerdown + preventDefault keeps the textarea focused and the selection intact (mouse, pen and touch)
    this.el.addEventListener('pointerdown', e => { this._interacting = true; clearTimeout(this._intT); e.preventDefault(); });
    const endInt = () => { clearTimeout(this._intT); this._intT = setTimeout(() => { this._interacting = false; }, 350); };
    this.el.addEventListener('pointerup', endInt); this.el.addEventListener('pointercancel', endInt);
    this.el.addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'color' || act === 'bg') this._togglePop(act);
      else if (act === 'heading-menu') this._togglePop('heading');
      else { this._closePop(); this.apply(act); }
    });
  }
  _refreshActiveState() {
    if (!this.el) return;
    const ta = this.app.editor.ta;
    const sel = this.savedRange || { start: ta.selectionStart, end: ta.selectionEnd };
    const a = RT.inspect(ta.value, sel.start, sel.end);
    const map = { bold: 'b', italic: 'i', underline: 'u', strike: 's', highlight: 'h' };
    for (const [act, k] of Object.entries(map)) { const btn = this.el.querySelector(`[data-act="${act}"]`); if (btn) { btn.classList.toggle('on', !!a[k]); btn.setAttribute('aria-pressed', a[k] ? 'true' : 'false'); } }
    for (const k of ['c', 'g']) {
      const dot = this.el.querySelector(`[data-dot="${k}"]`); const hex = a[k] && rtColor(a[k]);
      if (dot) { dot.style.background = hex || 'transparent'; dot.classList.toggle('on', !!hex); }
      const btn = this.el.querySelector(`[data-act="${k === 'c' ? 'color' : 'bg'}"]`); if (btn) btn.classList.toggle('on', !!hex);
    }
  }
  hide() {
    if (this.el) this.el.style.display = 'none';
    this._closePop();
    this.visible = false; this.savedRange = null; this._interacting = false;
  }
  _closePop() { if (this.pop) { this.pop.remove(); this.pop = null; } }
  _togglePop(kind) {
    if (this.pop && this.pop.dataset.kind === kind) { this._closePop(); return; }
    if (kind === 'heading') this._openHeadingPop(); else this._openColorPop(kind);
  }

  /* ----- geometry ----- */
  _caret(ta, index) {
    const cs = getComputedStyle(ta);
    let m = this._mirror;
    if (!m) { m = this._mirror = document.createElement('div'); m.setAttribute('aria-hidden', 'true'); document.body.appendChild(m); }
    m.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;top:0;left:-99999px;white-space:pre-wrap;overflow-wrap:break-word;word-wrap:break-word;';
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textTransform', 'textIndent', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'wordBreak', 'textRendering']) m.style[p] = cs[p];
    m.style.boxSizing = 'border-box'; m.style.width = ta.offsetWidth + 'px';
    m.style.overflowY = ta.scrollHeight > ta.clientHeight ? 'scroll' : 'hidden';
    m.textContent = '';
    const v = ta.value;
    m.appendChild(document.createTextNode(v.slice(0, index)));
    const mark = document.createElement('span'); mark.textContent = '​'; m.appendChild(mark);
    m.appendChild(document.createTextNode((/^\S*/.exec(v.slice(index)) || [''])[0]));
    const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.5) || 22;
    const r = ta.getBoundingClientRect();
    const x = r.left + ta.clientLeft + mark.offsetLeft - ta.scrollLeft;
    const top = r.top + ta.clientTop + mark.offsetTop - ta.scrollTop;
    m.textContent = '';
    return { x, top, bottom: top + lh };
  }
  _viewport() {
    const vv = window.visualViewport;
    return vv ? { x: vv.offsetLeft, y: vv.offsetTop, w: vv.width, h: vv.height } : { x: 0, y: 0, w: innerWidth, h: innerHeight };
  }
  _position() {
    if (!this.el || !this.visible || !this.savedRange) return;
    const ta = this.app.editor.ta, sel = this.savedRange;
    if (document.body.contains(ta) === false || ta.offsetParent === null) { this.el.style.visibility = 'hidden'; return; }
    const a = this._caret(ta, sel.start), b = this._caret(ta, sel.end);
    const vp = this._viewport(), tr = ta.getBoundingClientRect();
    const clipTop = Math.max(tr.top, vp.y), clipBottom = Math.min(tr.bottom, vp.y + vp.h);
    if (b.bottom < clipTop || a.top > clipBottom) { this.el.style.visibility = 'hidden'; this._closePop(); return; }   // selection scrolled out of view
    this.el.style.visibility = 'visible';
    this.el.style.maxWidth = Math.max(160, vp.w - 16) + 'px';
    const w = this.el.offsetWidth, h = this.el.offsetHeight, gap = 8;
    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    const top0 = Math.max(a.top, clipTop - 2), bottom0 = Math.min(b.bottom, clipBottom + 2);
    let x = (a.top === b.top) ? (a.x + b.x) / 2 - w / 2 : a.x - 4;
    x = Math.max(vp.x + 8, Math.min(x, vp.x + vp.w - w - 8));
    const above = top0 - h - gap, below = bottom0 + gap + (coarse ? 26 : 0);
    let y;
    if (coarse) y = (below + h <= vp.y + vp.h - 8) ? below : above;
    else y = (above >= vp.y + 8) ? above : below;
    y = Math.max(vp.y + 8, Math.min(y, vp.y + vp.h - h - 8));
    this.el.style.left = Math.round(x) + 'px'; this.el.style.top = Math.round(y) + 'px';
    if (this.pop) this._placePop();
  }
  _placePop() {
    const pop = this.pop, tb = this.el.getBoundingClientRect(), vp = this._viewport();
    pop.style.maxHeight = Math.max(160, vp.h - 16) + 'px';
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let x = Math.max(vp.x + 8, Math.min(tb.left, vp.x + vp.w - pw - 8));
    let y = tb.bottom + 6;
    if (y + ph > vp.y + vp.h - 8) y = tb.top - ph - 6;
    y = Math.max(vp.y + 8, Math.min(y, vp.y + vp.h - ph - 8));
    pop.style.left = Math.round(x) + 'px'; pop.style.top = Math.round(y) + 'px';
  }
  _newPop(kind) {
    this._closePop();
    const pop = document.createElement('div');
    pop.className = 'fmt-pop'; pop.dataset.kind = kind;
    pop.addEventListener('pointerdown', e => { this._interacting = true; clearTimeout(this._intT); if (!e.target.closest('input,select,textarea')) e.preventDefault(); });
    const endInt = () => { clearTimeout(this._intT); this._intT = setTimeout(() => { this._interacting = false; }, 350); };
    pop.addEventListener('pointerup', endInt); pop.addEventListener('pointercancel', endInt);
    document.body.appendChild(pop); this.pop = pop;
    return pop;
  }

  /* ----- heading popup (replaces the native <select>, which stole focus and the selection on touch devices) ----- */
  _openHeadingPop() {
    const pop = this._newPop('heading'); pop.classList.add('fmt-pop-list');
    const cur = this._currentHeading();
    pop.innerHTML = `<div class="fp-title">Заголовок</div>` +
      [0, 1, 2, 3, 4, 5, 6].map(l => `<button type="button" class="fp-item${cur === l ? ' on' : ''}" data-level="${l}">${l === 0 ? 'Обычный текст' : `<span class="fh${l}">H${l}</span><span class="fp-sub">${'#'.repeat(l)} </span>`}</button>`).join('');
    pop.addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (!b) return; this._closePop(); this.apply('heading', { level: Number(b.dataset.level) }); });
    this._placePop();
  }
  _currentHeading() {
    const ta = this.app.editor.ta, s = (this.savedRange || {}).start ?? ta.selectionStart;
    const ls = ta.value.lastIndexOf('\n', s - 1) + 1, le = ta.value.indexOf('\n', s);
    const m = /^(#{1,6})\s/.exec(ta.value.slice(ls, le < 0 ? undefined : le));
    return m ? m[1].length : 0;
  }

  /* ----- colour popup ----- */
  _recent() {
    const seen = new Set(), out = [];
    for (const c of (this.app.settings.get('recentColors') || [])) { const h = rtColor(c); if (h && !seen.has(h)) { seen.add(h); out.push(h); } }
    return out.slice(0, 12);
  }
  _rememberColor(tok) {
    const h = rtColor(tok); if (!h) return;
    this.app.settings.set('recentColors', [h, ...this._recent().filter(x => x !== h)].slice(0, 12));
  }
  _openColorPop(kind) {
    const pop = this._newPop(kind);
    const colors = ['white', 'gray', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'];
    const recent = this._recent();
    const ta = this.app.editor.ta, sel = this.savedRange || { start: ta.selectionStart, end: ta.selectionEnd };
    const curTok = RT.inspect(ta.value, sel.start, sel.end)[kind === 'bg' ? 'g' : 'c'];
    const curHex = curTok && rtColor(curTok);
    const isBg = kind === 'bg';
    pop.innerHTML = `
      <div class="fp-title">${isBg ? 'Цвет фона' : 'Цвет текста'}</div>
      <div class="fp-grid">${colors.map(c => `<button type="button" class="fp-cell${curHex === RT_PRESETS[c].toLowerCase() ? ' on' : ''}" data-tok="${c}" title="${c}" aria-label="${c}" style="background:${RT_PRESETS[c]}"></button>`).join('')}</div>
      <button type="button" class="fp-reset" data-reset${curHex ? '' : ' disabled'}>${isBg ? 'Убрать фон' : 'Убрать цвет'}</button>
      <div class="fp-title" style="margin-top:8px">Свой цвет</div>
      <div class="fp-custom">
        <input type="color" data-cp value="${isBg ? '#e8d28a' : '#a78bfa'}" aria-label="Выбор цвета">
        <input type="text" data-hex placeholder="#RRGGBB" maxlength="9" spellcheck="false" autocomplete="off" aria-label="HEX">
        <button type="button" data-apply disabled>OK</button>
      </div>
      <div class="fp-err" data-err aria-live="polite"></div>
      ${isBg ? `<div class="fp-alpha"><label>Прозрачность</label><input type="range" min="10" max="100" step="1" value="22" data-alpha><span data-alpha-val>22%</span></div>` : ''}
      ${recent.length ? `<div class="fp-title" style="margin-top:8px">Недавние</div><div class="fp-recent">${recent.map(c => `<button type="button" class="fp-cell" data-tok="${c}" title="${c}" aria-label="${c}" style="background:${c}"></button>`).join('')}</div>` : ''}
    `;
    const cp = pop.querySelector('[data-cp]'), hex = pop.querySelector('[data-hex]'), ok = pop.querySelector('[data-apply]'), err = pop.querySelector('[data-err]');
    const alpha = pop.querySelector('[data-alpha]'), alphaVal = pop.querySelector('[data-alpha-val]');
    const finalTok = () => {
      const raw = hex.value.trim();
      const h = raw ? rtColor(raw.startsWith('#') ? raw : '#' + raw) : rtColor(cp.value);
      if (!h) return null;
      let out = h;
      if (isBg && h.length === 7 && alpha && Number(alpha.value) !== 22) out = h + Math.round(Number(alpha.value) / 100 * 255).toString(16).padStart(2, '0');
      return out.toUpperCase().replace('#', '#');
    };
    const validate = () => {
      const raw = hex.value.trim();
      const good = !raw || !!rtColor(raw.startsWith('#') ? raw : '#' + raw);
      hex.classList.toggle('bad', !good);
      err.textContent = good ? '' : 'Допустимо: #RGB, #RGBA, #RRGGBB, #RRGGBBAA';
      ok.disabled = !good;
      if (good && raw) { const h = rtColor(raw.startsWith('#') ? raw : '#' + raw); if (h) cp.value = h.slice(0, 7); }
    };
    cp.addEventListener('input', () => { hex.value = cp.value.toUpperCase(); validate(); ok.disabled = false; });
    hex.addEventListener('input', validate);
    hex.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    if (alpha) alpha.addEventListener('input', () => { alphaVal.textContent = alpha.value + '%'; });
    ok.disabled = false;
    ok.addEventListener('click', () => { const t = finalTok(); if (!t) { validate(); return; } this._rememberColor(t); this._closePop(); this.apply(kind, { tok: t }); });
    pop.addEventListener('click', e => {
      const cell = e.target.closest('[data-tok]');
      if (cell) { const t = cell.dataset.tok; this._rememberColor(rtColor(t) || t); this._closePop(); this.apply(kind, { tok: t }); return; }
      if (e.target.closest('[data-reset]')) { this._closePop(); this.apply(kind, { tok: null }); }
    });
    this._placePop();
  }

  /* ----- applying ----- */
  apply(kind, opts = {}) {
    const ed = this.app.editor, ta = ed.ta;
    const range = this.savedRange || { start: ta.selectionStart, end: ta.selectionEnd };
    const a = Math.min(range.start, range.end), b = Math.max(range.start, range.end);
    if (a === b || !ed.id) return;
    if (kind === 'heading') return this._heading(a, b, opts.level || 0);
    let op;
    switch (kind) {
      case 'bold': op = { type: 'toggle', attr: 'b' }; break;
      case 'italic': op = { type: 'toggle', attr: 'i' }; break;
      case 'underline': op = { type: 'toggle', attr: 'u' }; break;
      case 'strike': op = { type: 'toggle', attr: 's' }; break;
      case 'highlight': op = { type: 'toggle', attr: 'h' }; break;
      case 'color': { const t = opts.tok === undefined ? this.lastColor : opts.tok; if (t) this.lastColor = t; op = { type: 'set', attr: 'c', tok: t }; break; }
      case 'bg': { const t = opts.tok === undefined ? this.lastBg : opts.tok; if (t) this.lastBg = t; op = { type: 'set', attr: 'g', tok: t }; break; }
      case 'clear': op = { type: 'clear' }; break;
      default: return;
    }
    const r = RT.format(ta.value, a, b, op);
    if (r.error) { Toast.warn('Не удалось безопасно применить форматирование к этому фрагменту — текст не изменён'); return; }
    if (r.noop) { Toast.warn('В выделении нет текста для форматирования'); return; }
    if (r.changed) ed.replaceRange(r.from, r.to, r.insert, r.a, r.b);
    else ta.setSelectionRange(r.a, r.b);
    this.savedRange = { start: r.a, end: r.b };
    ta.focus({ preventScroll: true });
    this.app.preview.render();
    this._refreshActiveState(); this._position();
  }
  _heading(a, b, level) {
    const ed = this.app.editor, ta = ed.ta, text = ta.value;
    const lines = RT.units(text).filter(L => L.e >= a && (L.s < b || a === b) && L.units.length === 1 && !(L.text.includes('|') && /^\s*\|/.test(L.text)));
    const targets = lines.filter(L => { const pre = /^(?:\s*>\s?)*(?:\s*[-*+]\s+\[[ xX]\]\s+|\s*[-*+]\s+|\s*\d+[.)]\s+)/.test(L.text); return !pre; });
    if (!targets.length) { Toast.warn('Заголовок можно задать только для обычных строк'); return; }
    const lvlOf = L => { const m = /^(#{1,6})\s+/.exec(L.text); return m ? m[1].length : 0; };
    const want = (level && targets.every(L => lvlOf(L) === level)) ? 0 : level;
    let out = '', cur = targets[0].s, d1 = 0, total = 0;
    targets.forEach((L, i) => {
      out += text.slice(cur, L.s);
      const m = /^#{1,6}\s+/.exec(L.text), body = m ? L.text.slice(m[0].length) : L.text;
      const nl = (want ? '#'.repeat(want) + ' ' : '') + body;
      if (i === 0) d1 = nl.length - L.text.length;
      total += nl.length - L.text.length;
      out += nl; cur = L.e;
    });
    const from = targets[0].s, to = targets[targets.length - 1].e, old = text.slice(from, to);
    const d = diffRange(old, out);
    if (d.from === d.to && !d.insert) return;
    ed.replaceRange(from + d.from, from + d.to, d.insert, Math.max(from, a + d1), Math.max(from, b + total));
    this.savedRange = { start: ta.selectionStart, end: ta.selectionEnd };
    this.app.preview.render(); this._refreshActiveState(); this._position();
  }
}

