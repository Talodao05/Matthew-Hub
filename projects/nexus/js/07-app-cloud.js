"use strict";

/* ---------- App ---------- */
class App {
  constructor() {
    this.settings = new Settings();
    RT.config.underscore = this.settings.get('underscore') === 'bold' ? 'bold' : 'underline';
    this.db = new DB();
    this.notes = null; this.queue = null; this.files = null; this.varEngine = null; this.depEngine = null;
    this.editor = new Editor(this);
    this.formatToolbar = new FormatToolbar(this);
    this.preview = new Preview(this);
    this.panel = new Panel(this);
    this.sidebar = new Sidebar(this);
    this.graph = new Graph(this);
    this.filesView = new FilesView(this);
    this.varEditor = new VariableEditor(this);
    this.varsView = new VariableManagerV3(this);
    this.attachments = new AttachmentsController(this);
    this.varPop = new VariablePopover(this);
    this.tabs = []; this._nav = Promise.resolve();
    this.sbQuery = ''; this.tagFilter = null;
    this.sortBy = this.settings.get('sortBy') || 'updatedAt';
    this.mode = this.settings.get('mode') || 'live';
    this.panelOpen = isMobile() ? this.settings.get('mobilePanel') === true : this.settings.get('panel') !== false;
    this.sbOpen = this.settings.get('sidebar') !== false;
    this.storageError = null;
  }
  async init() {
    try { await this.db.open(); }
    catch (err) { this.storageError = err.message; Toast.error('Хранилище недоступно: ' + err.message); }
    if (!this.storageError) {
      this.notes = new NotesService(this.db);
      this.queue = new SaveQueue(this.notes, () => this.renderStatus());
      this.files = new FileService(this.db, this.queue, this.notes);
      this.varEngine = new VariableEngine(this.db, this.queue, this.notes);
      this.depEngine = new DependencyEngine(this.varEngine); this.varEngine.depEngine = this.depEngine;
      try { await this.notes.load(); await this.files.load(); await this.varEngine.load(); this.depEngine.rebuild(); }
      catch (err) { this.storageError = err.message; Toast.error('Не удалось загрузить данные: ' + err.message); }
    }
    if (!this.notes) {
      this.notes = new NotesService(null);
      this.queue = new SaveQueue(this.notes, () => this.renderStatus());
      this.files = new FileService(null, this.queue, this.notes);
      this.varEngine = new VariableEngine(null, this.queue, this.notes);
      this.depEngine = new DependencyEngine(this.varEngine); this.varEngine.depEngine = this.depEngine;
    }
    this.tabs = (this.settings.get('tabs') || []).filter(id => this.notes.getNote(id));
    this.bindEvents();
    this.applyLayout();
    this.sidebar.render();
    this.renderFilesBadge();
    this.varEngine.eventBus.on('variables-changed', () => { if (!this.varsView.el.hidden) this.varsView.render(); });
    this.varEngine.eventBus.on('value-changed', () => { this.preview.schedule(); this.panel.schedule(); if (!this.varsView.el.hidden) this.varsView.render(); });
    if (!this.storageError) { await this.editor.recoverDraft(); this.sidebar.render(); }
    this.renderRecent();
    const last = this.settings.get('lastNoteId');
    if (!this.storageError && last && this.notes.getNote(last)) await this.openNote(last);
    else this.showEditor(false);
    if (!this.settings.get('welcomed')) { this.settings.set('welcomed', true); setTimeout(() => Toast.show('Ctrl+K поиск · Ctrl+N новая · {{ переменная · ƒ формула'), 700); }
  }
  bindEvents() {
    $('railSearch').onclick = () => this.openSearch();
    $('railGraph').onclick = () => this.toggleGraph();
    $('railFiles').onclick = () => this.toggleFiles();
    $('railVars').onclick = () => this.toggleVars();
    const bar = $('tabbar');
    bar.addEventListener('click', e => { const t = e.target.closest('.tab'); if (!t) return; if (e.target.closest('[data-close]')) this.closeTab(t.dataset.id); else this.openNote(t.dataset.id); });
    $('railSettings').onclick = () => this.showSettings();
    $('btnNewNote').onclick = () => this.createNote(this.currentFolderId());
    $('btnEmptyNew').onclick = () => this.createNote(null);
    $('btnNewFolder').onclick = () => this.folderDialog(null);
    $('btnSort').onclick = e => this.sortMenu(e);
    $('btnImport').onclick = () => this.importDialog();
    $('btnExport').onclick = () => this.exportDialog();
    $('btnSidebar').onclick = () => this.toggleSidebar();
    $('btnPanel').onclick = () => this.togglePanel();
    $('panelClose').onclick = () => { if (this.panelOpen) this.togglePanel(); };
    $('mobileScrim').onclick = () => this.closeMobileOverlays();
    $('railNotes').onclick = () => { if (this.graph.open) this.closeGraph(); if (!$('filesView').hidden) this.closeFiles(); if (!$('varsView').hidden) this.closeVars(); if (isMobile()) this.toggleSidebar(); };
    $('sbSearch').addEventListener('input', U.debounce(e => { this.sbQuery = e.target.value; this.sidebar.render(); }, 120));
    $('sbSearch').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; this.sbQuery = ''; this.sidebar.render(); } });
    $('modeSeg').addEventListener('click', e => { const b = e.target.closest('button[data-mode]'); if (b) this.setMode(b.dataset.mode); });
    const editorEl = $('editor');
    let dragDepth = 0;
    editorEl.addEventListener('dragenter', e => { if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); dragDepth++; $('dropHint').classList.add('on'); });
    editorEl.addEventListener('dragover', e => { if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    editorEl.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (dragDepth === 0) $('dropHint').classList.remove('on'); });
    editorEl.addEventListener('drop', async e => { if (!e.dataTransfer) return; const files = [...e.dataTransfer.files]; if (!files.length) return; e.preventDefault(); dragDepth = 0; $('dropHint').classList.remove('on'); if (!this.editor.id) { Toast.error('Откройте заметку'); return; } await this.attachFilesToNote(files, this.editor.id); });
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 'k') { e.preventDefault(); this.openSearch(); }
      else if (mod && k === 'n') { e.preventDefault(); this.createNote(this.currentFolderId()); }
      else if (mod && k === 's') { e.preventDefault(); this.saveNow(); }
      else if (mod && e.key === '\\') { e.preventDefault(); this.toggleSidebar(); }
      else if (e.key === 'Escape') {
        if (Modal.el) Modal.close();
        else if (Menu.el) Menu.close();
        else if (this.graph.open) this.closeGraph();
        else if (!$('filesView').hidden) this.closeFiles();
        else if (!$('varsView').hidden) this.closeVars();
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.editor.flush(true).catch(() => {}); });
    window.addEventListener('pagehide', () => { this.editor.saveDraftNow(); this.editor.flush(true).catch(() => {}); });
    window.addEventListener('beforeunload', e => { if (this.editor.pending || (this.queue && this.queue.inflight > 0)) { this.editor.saveDraftNow(); e.preventDefault(); e.returnValue = ''; } });
  }
  applyLayout() {
    $('app').classList.toggle('sb-off', !this.sbOpen && !isMobile());
    $('app').classList.toggle('panel-open', isMobile() && this.panelOpen);
    $('mobileScrim').hidden = !(isMobile() && (this.panelOpen || $('app').classList.contains('sb-open')));
    this.panel.el.hidden = !this.panelOpen;
    $('btnPanel').classList.toggle('on', this.panelOpen);
    $('btnSidebar').classList.toggle('on', this.sbOpen);
    $('railNotes').classList.toggle('active', isMobile() ? $('app').classList.contains('sb-open') : this.sbOpen);
  }
  toggleSidebar() { if (isMobile()) { const open = !$('app').classList.contains('sb-open'); if (this.panelOpen) { this.panelOpen = false; this.settings.set('mobilePanel', false); } $('app').classList.toggle('sb-open', open); this.applyLayout(); return; } this.sbOpen = !this.sbOpen; this.settings.set('sidebar', this.sbOpen); this.applyLayout(); }
  closeSidebarMobile() { $('app').classList.remove('sb-open'); $('railNotes').classList.remove('active'); if (isMobile()) $('mobileScrim').hidden = !this.panelOpen; }
  closeMobileOverlays() { this.closeSidebarMobile(); if (this.panelOpen) { this.panelOpen = false; this.settings.set('mobilePanel', false); } this.applyLayout(); }
  togglePanel() { this.panelOpen = !this.panelOpen; if (isMobile()) { if (this.panelOpen) this.closeSidebarMobile(); this.settings.set('mobilePanel', this.panelOpen); } else this.settings.set('panel', this.panelOpen); this.applyLayout(); this.panel.render(); }
  toggleGraph() { if (this.graph.open) this.closeGraph(); else { this.closeFiles(); this.closeVars(); this.graph.show(); } }
  closeGraph() { this.graph.close(); }
  toggleFiles() { if (!$('filesView').hidden) this.closeFiles(); else { this.closeGraph(); this.closeVars(); this.filesView.show(); } }
  closeFiles() { this.filesView.close(); }
  toggleVars() { if (!$('varsView').hidden) this.closeVars(); else { this.closeGraph(); this.closeFiles(); this.varsView.show(); } }
  closeVars() { this.varsView.close(); }
  setMode(mode) {
    if (!['live', 'edit', 'read'].includes(mode)) mode = 'live';
    this.mode = mode; this.settings.set('mode', mode);
    const split = $('split'); split.classList.remove('m-live', 'm-edit', 'm-read'); split.classList.add('m-' + mode);
    $('modeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    if (mode !== 'edit') this.preview.render();
    if (mode === 'read') this.formatToolbar.hide();
  }
  renderCrumbs() {
    const el = $('crumbs');
    const note = this.editor.id && this.notes && this.notes.getNote(this.editor.id);
    if (!note) { el.innerHTML = ''; return; }
    const parts = this.notes.folderChain(note.parentId).map(f => U.esc(f.name));
    parts.push('<b>' + U.esc(this.editor.title.value.trim() || 'Без названия') + '</b>');
    el.innerHTML = parts.join('<i>/</i>');
  }
  renderStatus() {
    const el = $('status');
    if (!this.editor.id) { el.className = 'status'; el.innerHTML = this.storageError ? '<i></i>Нет сохранения' : ''; return; }
    let cls, txt;
    if (this.editor.error) { cls = 'err'; txt = 'Не сохранено'; }
    else if (this.queue && this.queue.inflight > 0) { cls = 'busy'; txt = 'Сохранение…'; }
    else if (this.editor.pending) { cls = 'dirty'; txt = 'Изменено'; }
    else { cls = 'ok'; txt = 'Сохранено'; }
    el.className = 'status ' + cls; el.innerHTML = `<i></i>${txt}`;
  }
  refresh() {
    this.sidebar.render(); this.renderTabs();
    if (this.graph.open) { this.graph.fillSelects(); this.graph.build(false); }
    this.panel.render(); this.attachments.render(); this.renderCrumbs(); this.renderStatus(); this.renderFilesBadge();
  }
  renderFilesBadge() { const el = $('filesBadge'); if (!el || !this.files) return; const n = this.files.all.size; el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n); }
  showEditor(on) { $('empty').hidden = on; $('editor').hidden = !on; $('topbar').hidden = !on; if (!on) this.renderRecent(); }
  renderRecent() {
    const box = $('recent');
    const list = (this.settings.get('recent') || []).map(id => this.notes && this.notes.getNote(id)).filter(Boolean).slice(0, 6);
    box.innerHTML = list.length ? `<div class="recent-h">Недавние</div>` + list.map(n => `<button data-id="${n.id}">${ic('file')}<span>${U.esc(n.title)}</span></button>`).join('') : '';
    box.onclick = e => { const b = e.target.closest('[data-id]'); if (b) this.openNote(b.dataset.id); };
  }
  pushRecent(id) { const arr = [id, ...(this.settings.get('recent') || []).filter(x => x !== id)].slice(0, 8); this.settings.set('recent', arr); }
  sortNotes(arr) {
    const by = this.sortBy;
    return arr.slice().sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (by === 'title') return a.title.localeCompare(b.title, 'ru');
      if (by === 'manual') return (a.sortOrder || 0) - (b.sortOrder || 0);
      return (b[by] || 0) - (a[by] || 0);
    });
  }
  folderChain(pid) { return this.notes ? this.notes.folderChain(pid) : []; }
  pathOf(note) { return this.folderChain(note.parentId).map(f => f.name).join(' / ') || 'Корень'; }
  currentFolderId() { const n = this.editor.id && this.notes && this.notes.getNote(this.editor.id); return n ? n.parentId : null; }
  setTagFilter(tag) { this.tagFilter = this.tagFilter === tag ? null : tag; this.sidebar.render(); }
  openNote(id) { const p = this._nav.then(() => this._openNote(id)); this._nav = p.catch(() => {}); return p; }
  async _openNote(id) {
    const ok = await this.editor.open(id); if (!ok) return;
    if (this.graph.open) this.graph.close();
    if (!$('filesView').hidden) this.filesView.close();
    if (!$('varsView').hidden) this.varsView.close();
    if (!this.tabs.includes(id)) { this.tabs.push(id); this.saveTabs(); }
    this.settings.set('lastNoteId', id); this.pushRecent(id);
    this.showEditor(true); this.setMode(this.mode); this.refresh(); this.panel.render();
  }
  async openWikilink(title) {
    const found = this.notes.byTitle(title);
    if (found) return this.openNote(found.id);
    if (!(await this.editor.ensureSaved())) { Toast.error('Сначала сохраните'); return; }
    const note = await this.queue.run(() => this.notes.createNote({ title: title.trim(), content: `# ${title.trim()}\n\n` })).catch(err => { Toast.error(err.message); return null; });
    if (note) await this.openNote(note.id);
  }
  async createNote(parentId = null) {
    if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
    let title = 'Без названия', n = 2;
    while (this.notes.byTitle(title)) title = `Без названия ${n++}`;
    const note = await this.queue.run(() => this.notes.createNote({ title, content: '', parentId })).catch(err => { Toast.error(err.message); return null; });
    if (!note) return;
    if (parentId) { this.sidebar.expanded.add(parentId); this.settings.set('expanded', [...this.sidebar.expanded]); }
    await this.openNote(note.id); this.editor.focusTitle();
  }
  async duplicateNote(id) { if (!(await this.editor.ensureSaved())) return; const copy = await this.queue.run(() => this.notes.duplicateNote(id)).catch(err => { Toast.error(err.message); return null; }); if (copy) { this.sidebar.render(); Toast.show('Дублировано'); } }
  saveTabs() { this.settings.set('tabs', this.tabs); }
  forgetNotes(ids) { const s = new Set(ids); this.tabs = this.tabs.filter(t => !s.has(t)); this.saveTabs(); }
  renderTabs() {
    const bar = $('tabbar');
    const list = this.tabs.map(id => this.notes && this.notes.getNote(id)).filter(Boolean);
    bar.hidden = !this.editor.id || !list.length;
    if (bar.hidden) { bar.innerHTML = ''; return; }
    bar.innerHTML = list.map(n => `<div class="tab${n.id === this.editor.id ? ' active' : ''}" data-id="${n.id}" role="tab"><span class="tn">${U.esc(n.title)}</span><button class="tx" data-close>${ic('x')}</button></div>`).join('');
  }
  async closeTab(id) {
    const i = this.tabs.indexOf(id); if (i < 0) return;
    if (this.editor.id === id) {
      if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
      this.tabs.splice(i, 1); this.saveTabs();
      const next = this.tabs[i] || this.tabs[i - 1];
      if (next) await this.openNote(next);
      else { this.editor.discard(); this.settings.set('lastNoteId', null); this.showEditor(false); this.refresh(); }
    } else { this.tabs.splice(i, 1); this.saveTabs(); }
    this.renderTabs();
  }
  async saveNow() { if (!this.editor.id) return; const ok = await this.editor.ensureSaved(); if (ok) Toast.show('Сохранено'); }
  rowAction(act, kind, id) { if (kind === 'note') { if (act === 'dup') this.duplicateNote(id); else if (act === 'del') this.confirmDeleteNote(id); } else { if (act === 'newNote') this.createNote(id); else if (act === 'rename') this.folderDialog(id); else if (act === 'del') this.confirmDeleteFolder(id); } }
  menuFor(kind, id, x, y) {
    if (kind === 'note') {
      const n = this.notes.getNote(id); if (!n) return;
      Menu.show([
        { icon: 'file', label: 'Открыть', run: () => this.openNote(id) },
        { icon: 'edit', label: 'Переименовать', run: () => this.renameDialog(id) },
        { icon: 'copy', label: 'Дублировать', run: () => this.duplicateNote(id) },
        { icon: 'pin', label: n.pinned ? 'Открепить' : 'Закрепить', run: () => this.toggleFlag(id, 'pinned') },
        { icon: 'star', label: n.favorite ? 'Убрать' : 'В избранное', run: () => this.toggleFlag(id, 'favorite') },
        '-',
        { icon: 'down', label: 'Экспорт .md', run: () => this.exportNote(id) },
        '-',
        { icon: 'trash', label: 'Удалить', danger: true, run: () => this.confirmDeleteNote(id) }
      ], x, y);
    } else {
      Menu.show([
        { icon: 'plus', label: 'Новая заметка', run: () => this.createNote(id) },
        { icon: 'folder', label: 'Новая подпапка', run: () => this.folderDialog(null, id) },
        { icon: 'edit', label: 'Переименовать', run: () => this.folderDialog(id) },
        '-',
        { icon: 'trash', label: 'Удалить папку', danger: true, run: () => this.confirmDeleteFolder(id) }
      ], x, y);
    }
  }
  async toggleFlag(id, key) { const n = this.notes.getNote(id); if (!n) return; await this.queue.run(() => this.notes.updateNote(id, { [key]: !n[key] })).catch(err => Toast.error(err.message)); this.sidebar.render(); }
  sortMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const opt = (key, label) => ({ icon: this.sortBy === key ? 'check' : null, label, run: () => { this.sortBy = key; this.settings.set('sortBy', key); this.sidebar.render(); } });
    Menu.show([opt('updatedAt', 'По дате'), opt('createdAt', 'По созданию'), opt('title', 'По названию'), opt('manual', 'Ручной')], r.left, r.bottom + 4);
  }
  renameDialog(id) {
    const note = this.notes.getNote(id); if (!note) return;
    const input = document.createElement('input'); input.className = 'input'; input.value = note.title;
    const body = document.createElement('div'); body.style.display = 'flex'; body.style.flexDirection = 'column'; body.style.gap = '8px';
    body.innerHTML = '<label class="lbl">Название</label>'; body.appendChild(input);
    Modal.open({
      title: 'Переименовать заметку', body,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Сохранить', kind: 'primary', run: async close => {
          const title = input.value.trim();
          if (!title) { Toast.error('Введите название'); return; }
          if (!(await this.editor.ensureSaved())) return;
          try { await this.queue.run(() => this.notes.renameNote(id, title)); this.editor.refreshFromMemory(); this.refresh(); this.preview.render(); close(); Toast.show('Переименовано'); } catch (err) { Toast.error(err.message); }
        } }
      ]
    });
  }
  folderDialog(id, parentId = null) {
    const f = id ? this.notes.getFolder(id) : null;
    const input = document.createElement('input'); input.className = 'input'; input.placeholder = 'Название папки'; input.value = f ? f.name : '';
    const body = document.createElement('div'); body.innerHTML = '<label class="lbl">Название</label>'; body.appendChild(input);
    Modal.open({
      title: f ? 'Переименовать папку' : (parentId ? 'Новая подпапка' : 'Новая папка'),
      body,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: f ? 'Сохранить' : 'Создать', kind: 'primary', run: async close => {
          const name = input.value.trim(); if (!name) { Toast.error('Введите название'); return; }
          try { if (f) await this.queue.run(() => this.notes.updateFolder(id, { name })); else { const pid = parentId || null; await this.queue.run(() => this.notes.createFolder({ name, parentId: pid })); if (pid) { this.sidebar.expanded.add(pid); this.settings.set('expanded', [...this.sidebar.expanded]); } } this.sidebar.render(); this.renderCrumbs(); close(); } catch (err) { Toast.error(err.message); }
        } }
      ]
    });
  }
  confirmDeleteNote(id) {
    const n = this.notes.getNote(id); if (!n) return;
    Modal.open({
      title: 'Удаление заметки', body: `<p>Удалить <strong>${U.esc(n.title)}</strong>?</p>`,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Удалить', kind: 'danger', run: async close => { if (this.editor.id === id) this.editor.discard(); try { await this.queue.run(() => this.notes.deleteNote(id)); } catch (err) { Toast.error(err.message); return; } this.forgetNotes([id]); close(); if (!this.editor.id) this.showEditor(false); this.refresh(); Toast.show('Удалено'); } }
      ]
    });
  }
  confirmDeleteFolder(id) {
    const f = this.notes.getFolder(id); if (!f) return;
    const { folders, notes } = this.notes.collectFolder(id);
    Modal.open({
      title: 'Удаление папки', body: `<p>Удалить <strong>${U.esc(f.name)}</strong>?</p><p>${notes.length} заметок и ${folders.length - 1} подпапок.</p>`,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Удалить', kind: 'danger', run: async close => { if (this.editor.id && notes.includes(this.editor.id)) this.editor.discard(); try { await this.queue.run(() => this.notes.deleteFolder(id)); } catch (err) { Toast.error(err.message); return; } this.forgetNotes(notes); this.sidebar.expanded.delete(id); this.settings.set('expanded', [...this.sidebar.expanded]); close(); if (!this.editor.id) this.showEditor(false); this.refresh(); Toast.show('Удалено'); } }
      ]
    });
  }
  async attachFilesToNote(files, noteId) {
    try {
      const created = await this.files.addFiles(files, noteId);
      if (noteId === this.editor.id && created.length) { const additions = created.map(f => `![[${f.name}]]`).join('\n'); const ta = this.editor.ta; const sep = ta.value && !ta.value.endsWith('\n') ? '\n\n' : ''; ta.value = ta.value + sep + additions + '\n'; this.editor.changed(); this.preview.render(); }
      this.attachments.render(); this.panel.schedule(); this.renderFilesBadge();
      if (!$('filesView').hidden) this.filesView.render();
      Toast.show(`Прикреплено: ${created.length}`);
    } catch (err) { Toast.error('Ошибка: ' + err.message); }
  }
  async removeAttachmentFromNote(fileId) { if (!this.editor.id) return; await this.files.unlinkFromNote(fileId, this.editor.id); this.attachments.render(); this.panel.schedule(); this.preview.render(); Toast.show('Файл откреплён'); }
  openAttachment(id) {
    const f = this.files.get(id); if (!f) return;
    const cat = this.files.category(f.mimeType, f.name);
    if (cat === 'image') {
      const url = this.files.url(id);
      const ov = document.createElement('div'); ov.className = 'overlay preview-modal';
      ov.innerHTML = `<div class="modal"><div class="m-head">${U.esc(f.name)}<span class="grow"></span><button class="icon-btn" data-close>${ic('x')}</button></div><div class="m-body" style="padding:16px;align-items:center"><img src="${url}" alt="${U.esc(f.name)}"></div><div class="m-foot"><button class="btn" data-dl>${ic('down')} Скачать</button><button class="btn primary" data-close2>Закрыть</button></div></div>`;
      ov.querySelector('[data-dl]').onclick = () => this.downloadFile(id);
      ov.querySelector('[data-close]').onclick = () => ov.remove();
      ov.querySelector('[data-close2]').onclick = () => ov.remove();
      ov.addEventListener('mousedown', e => { if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
      return;
    }
    const url = this.files.url(id); if (url) window.open(url, '_blank');
  }
  downloadFile(id) { const f = this.files.get(id); if (!f) return; U.download(f.originalName || f.name, f.blob, f.mimeType || 'application/octet-stream'); }
  renameFileDialog(id) {
    const f = this.files.get(id); if (!f) return;
    const input = document.createElement('input'); input.className = 'input'; input.value = f.name;
    const body = document.createElement('div'); body.innerHTML = '<label class="lbl">Имя</label>'; body.appendChild(input);
    Modal.open({
      title: 'Переименовать файл', body,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Сохранить', kind: 'primary', run: async close => { const name = input.value.trim(); if (!name) { Toast.error('Введите имя'); return; } try { await this.files.rename(id, name); this.files.releaseUrl(id); this.attachments.render(); this.preview.render(); if (!$('filesView').hidden) this.filesView.render(); close(); } catch (err) { Toast.error(err.message); } } }
      ]
    });
  }
  confirmDeleteFile(id) {
    const f = this.files.get(id); if (!f) return;
    Modal.open({
      title: 'Удаление файла', body: `<p>Удалить <strong>${U.esc(f.name)}</strong>?</p>`,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Удалить', kind: 'danger', run: async close => { try { await this.files.remove(id); this.attachments.render(); this.panel.schedule(); this.preview.render(); if (!$('filesView').hidden) this.filesView.render(); this.renderFilesBadge(); close(); Toast.show('Удалено'); } catch (err) { Toast.error(err.message); } } }
      ]
    });
  }
  fileContextMenu(id, x, y) {
    const f = this.files.get(id); if (!f) return;
    Menu.show([
      { icon: 'external', label: 'Открыть', run: () => this.openAttachment(id) },
      { icon: 'down', label: 'Скачать', run: () => this.downloadFile(id) },
      { icon: 'edit', label: 'Переименовать', run: () => this.renameFileDialog(id) },
      '-',
      { icon: 'trash', label: 'Удалить', danger: true, run: () => this.confirmDeleteFile(id) }
    ], x, y);
  }
  openSearch() {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<input class="big-input" placeholder="Поиск по названию и тексту" autocomplete="off"><div class="gs-res"></div>';
    const input = wrap.querySelector('input'), res = wrap.querySelector('.gs-res');
    let items = [], sel = 0, q = '';
    const draw = () => {
      if (!q) { res.innerHTML = '<div class="none" style="padding:14px">Введите запрос</div>'; return; }
      if (!items.length) { res.innerHTML = '<div class="none" style="padding:14px">Ничего не найдено</div>'; return; }
      res.innerHTML = items.slice(0, 40).map((r, i) => `<div class="gs-item${i === sel ? ' on' : ''}" data-i="${i}"><div class="t">${hl(r.note.title, q)}</div><div class="p">${U.esc(this.pathOf(r.note))}</div>${r.snippet ? `<div class="s">${hl(r.snippet, q)}</div>` : ''}</div>`).join('');
      const on = res.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const pick = i => { const r = items[i]; if (!r) return; Modal.close(); this.openNote(r.note.id); };
    const run = U.debounce(() => { q = input.value.trim(); items = q && this.notes ? this.notes.search(q) : []; sel = 0; draw(); }, 90);
    input.addEventListener('input', run);
    input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, items.length - 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); draw(); } else if (e.key === 'Enter') { e.preventDefault(); pick(sel); } });
    res.addEventListener('click', e => { const it = e.target.closest('[data-i]'); if (it) pick(Number(it.dataset.i)); });
    draw();
    Modal.open({ title: 'Поиск', body: wrap, wide: true });
  }
  showSettings() {
    const s = this.notes ? this.notes.stats() : { notes: 0, folders: 0, words: 0, links: 0 };
    const fs = this.files ? this.files.stats() : { count: 0, size: 0 };
    const body = document.createElement('div');
    body.innerHTML = `<div class="stat-grid"><div class="stat"><b>${s.notes}</b><span>Заметок</span></div><div class="stat"><b>${s.folders}</b><span>Папок</span></div><div class="stat"><b>${this.varEngine.vars.size}</b><span>Переменных</span></div><div class="stat"><b>${fs.count}</b><span>Файлов</span></div></div>
      <div style="margin-top:14px;display:flex;flex-direction:column;gap:6px">
        <label class="lbl">Как читать <code>__текст__</code></label>
        <select class="input" id="setUnderscore"><option value="underline">Подчёркивание (как в текущей версии)</option><option value="bold">Жирный (классический Markdown)</option></select>
        <div class="muted" style="font-size:12px">Панель форматирования теперь пишет подчёркивание как <code>++текст++</code> — этот синтаксис однозначен. Старые заметки не меняются сами: используйте проверку ниже.</div>
        <div><button class="btn sm" id="setMigrate">Найти <code>__текст__</code> в заметках…</button></div>
      </div>`;
    body.querySelector('#setUnderscore').value = RT.config.underscore;
    body.querySelector('#setUnderscore').addEventListener('change', e => { RT.config.underscore = e.target.value === 'bold' ? 'bold' : 'underline'; this.settings.set('underscore', RT.config.underscore); this.preview.render(); Toast.show('Режим __текст__ изменён: ' + (RT.config.underscore === 'bold' ? 'жирный' : 'подчёркивание')); });
    body.querySelector('#setMigrate').addEventListener('click', () => { Modal.close(); this.underscoreWizard(); });
    Modal.open({ title: 'Настройки', body, actions: [{ label: 'Экспорт JSON', run: () => this.exportAll() }, { label: 'Закрыть', kind: 'primary', run: close => close() }] });
  }
  /* ---- `__text__` migration (opt-in, previewed, reversible through note history) ---- */
  _legacyUnderscore(content) {
    const edits = [];
    for (const L of RT.units(content)) for (const un of L.units) {
      const u = content.slice(un.s, un.e);
      const walk = nodes => { for (const n of nodes) if (n.t === 'fmt') { if ((n.f === 'ul' || n.f === 'strong') && u[n.os] === '_') edits.push({ o: [un.s + n.os, un.s + n.oe], c: [un.s + n.cs, un.s + n.ce], line: L }); walk(n.children); } };
      walk(RT.parseInline(u));
    }
    return edits;
  }
  underscoreWizard() {
    const found = [];
    for (const n of this.notes.allNotes()) { const ed = this._legacyUnderscore(n.content || ''); if (ed.length) found.push({ note: n, edits: ed }); }
    found.sort((a, b) => a.note.title.localeCompare(b.note.title, 'ru'));
    if (!found.length) { Modal.open({ title: 'Проверка __текст__', body: '<p>Заметок с конструкцией <code>__текст__</code> не найдено. Ничего менять не нужно.</p>', actions: [{ label: 'Закрыть', kind: 'primary', run: c => c() }] }); return; }
    const body = document.createElement('div');
    body.innerHTML = `
      <p style="font-size:13px">Найдено заметок: <b>${found.length}</b>. Сейчас <code>__текст__</code> отображается как <b>${RT.config.underscore === 'bold' ? 'жирный' : 'подчёркивание'}</b>. Замена делает смысл однозначным и не зависит от настройки.</p>
      <div style="display:flex;gap:14px;margin:8px 0;font-size:13px">
        <label><input type="radio" name="uwT" value="++" ${RT.config.underscore === 'bold' ? '' : 'checked'}> в <code>++текст++</code> (подчёркивание)</label>
        <label><input type="radio" name="uwT" value="**" ${RT.config.underscore === 'bold' ? 'checked' : ''}> в <code>**текст**</code> (жирный)</label>
      </div>
      <div style="max-height:34vh;overflow:auto;border:1px solid var(--border);border-radius:var(--r-md)">
        ${found.map((f, i) => { const l = f.edits[0].line.text; return `<label style="display:block;padding:7px 10px;border-bottom:1px solid var(--border);font-size:12.5px;cursor:pointer"><input type="checkbox" data-i="${i}" checked> <b>${U.esc(f.note.title)}</b> <span class="muted">· ${f.edits.length}</span><div class="muted" style="font-family:var(--mono);font-size:11.5px;margin:2px 0 0 22px;white-space:pre-wrap;overflow-wrap:anywhere">${U.esc(l.length > 140 ? l.slice(0, 140) + '…' : l)}</div></label>`; }).join('')}
      </div>
      <p class="muted" style="font-size:12px;margin-top:8px">Перед заменой для каждой заметки сохраняется версия в истории — её можно вернуть в панели «История».</p>`;
    Modal.open({ title: 'Проверка __текст__', wide: true, body, actions: [
      { label: 'Отмена', run: c => c() },
      { label: 'Заменить', kind: 'primary', run: async close => {
        const target = body.querySelector('input[name="uwT"]:checked').value;
        const chosen = [...body.querySelectorAll('input[data-i]:checked')].map(c => found[Number(c.dataset.i)]);
        if (!chosen.length) { Toast.warn('Ничего не выбрано'); return; }
        if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить текущую заметку'); return; }
        let done = 0, failed = 0;
        for (const f of chosen) {
          try {
            await this.queue.run(async () => {
              const cur = this.notes.getNote(f.note.id); if (!cur) return;
              const edits = this._legacyUnderscore(cur.content);       // recomputed on the freshest text
              let text = cur.content;
              const reps = edits.flatMap(e => [e.o, e.c]).sort((a, b) => b[0] - a[0]);
              for (const [a, b] of reps) text = text.slice(0, a) + target + text.slice(b);
              if (text === cur.content) return;
              await this.notes.snapshot(cur.id);
              await this.notes.updateNote(cur.id, { content: text });
              done++;
            });
          } catch (err) { failed++; console.error(err); }
        }
        this.editor.refreshFromMemory(); this.preview.render(); this.refresh();
        close(); Toast.show(`Заменено в заметках: ${done}` + (failed ? `, ошибок: ${failed}` : ''));
      } }
    ] });
  }
  exportDialog() {
    Modal.open({
      title: 'Экспорт', body: '<p>Markdown-экспорт заметки. JSON включает файлы и переменные.</p>',
      actions: [
        { label: 'Текущая (.md)', run: close => { close(); this.exportNote(this.editor.id); } },
        { label: 'Всё в JSON', kind: 'primary', run: close => { close(); this.exportAll(); } }
      ]
    });
  }
  async exportNote(id) {
    if (!id) { Toast.error('Нет заметки'); return; }
    if (this.editor.id === id && !(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
    const n = this.notes.getNote(id); if (!n) return;
    const safe = (n.title || 'note').replace(/[\\/:*?"<>|]/g, '_');
    U.download(safe + '.md', n.content, 'text/markdown');
  }
  async exportAll() {
    if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
    try {
      await this.queue.drain();
      const snap = await this.db.snapshotAll();
      const { notes, folders, files, variables, varGroups } = snap;
      let globalValues = {}; const histories = {};
      for (const m of snap.meta) {
        if (m.key === 'globalVarValues' && m.value && typeof m.value === 'object') globalValues = m.value;
        else if (typeof m.key === 'string' && m.key.startsWith('history:') && Array.isArray(m.value)) histories[m.key.slice(8)] = m.value;
      }
      const encoded = [];
      for (const f of files) {
        const rec = { ...f };
        if (f.blob instanceof Blob) {
          const buf = await f.blob.arrayBuffer(); const bytes = new Uint8Array(buf);
          let bin = ''; const CHUNK = 0x8000;
          for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
          rec.blob = btoa(bin); rec.blobEncoding = 'base64';
        }
        encoded.push(rec);
      }
      const data = { version: 4, exportedAt: new Date().toISOString(), notes, folders, files: encoded, variables, varGroups, globalValues, histories };
      U.download('nexus-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data), 'application/json');
      Toast.show('Резервная копия экспортирована');
    } catch (err) { Toast.error('Ошибка: ' + err.message); }
  }
  importDialog() {
    const body = document.createElement('div');
    body.innerHTML = `<p>Markdown-файлы добавляются в корень. JSON-резервная копия заменяет текущие данные.</p>
      <label class="lbl">Markdown</label><input type="file" id="impMd" accept=".md,.markdown,.txt" multiple class="input">
      <label class="lbl">JSON</label><input type="file" id="impJson" accept=".json,application/json" class="input">`;
    Modal.open({ title: 'Импорт', body, actions: [{ label: 'Закрыть', run: close => close() }] });
    body.querySelector('#impMd').addEventListener('change', e => this.importMarkdown(Array.from(e.target.files || [])));
    body.querySelector('#impJson').addEventListener('change', e => this.importJson(e.target.files && e.target.files[0]));
  }
  async importMarkdown(files) {
    if (!files.length) return;
    if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
    let first = null, count = 0;
    try {
      await this.queue.run(async () => {
        for (const f of files) {
          if (!/\.(md|markdown|txt)$/i.test(f.name)) continue;
          const text = await f.text();
          const fm = U.frontmatter(text);
          const base = fm.meta && typeof fm.meta.title === 'string' && fm.meta.title.trim() ? fm.meta.title.trim() : f.name.replace(/\.(md|markdown|txt)$/i, '');
          let title = base, k = 2;
          while (this.notes.byTitle(title)) title = `${base} (${k++})`;
          const note = await this.notes.createNote({ title, content: text, parentId: null });
          if (!first) first = note.id;
          count++;
        }
      });
    } catch (err) { Toast.error('Ошибка: ' + err.message); }
    Modal.close(); this.sidebar.render();
    if (count) { Toast.show(`Импортировано: ${count}`); await this.openNote(first); }
    else Toast.warn('Нет подходящих файлов');
  }
  async importJson(file) {
    if (!file) return;
    let validated;
    try {
      const text = await file.text();
      let data; try { data = JSON.parse(text); } catch (e) { throw new Error('некорректный JSON'); }
      validated = validateBackup(data);
      for (const f of validated.files) {
        if (f.blobEncoding === 'base64' && typeof f.blob === 'string') {
          const bin = atob(f.blob); const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          f.blob = new Blob([bytes], { type: f.mimeType || 'application/octet-stream' });
          delete f.blobEncoding;
        }
      }
    } catch (err) { Toast.error('Файл не импортирован: ' + err.message); return; }
    Modal.open({
      title: 'Подтверждение восстановления',
      body: `<p><strong>Замена всех данных</strong></p><p>${validated.notes.length} заметок, ${validated.folders.length} папок, ${validated.files.length} файлов, ${validated.variables.length} переменных${validated.histories ? ', версий: ' + Object.values(validated.histories).reduce((n, a) => n + a.length, 0) : ''}.</p>${validated.globalValues ? '' : '<p class="muted" style="font-size:12px">Копия старого формата: значения глобальных переменных не сохранены в файле — останутся текущие (для совпадающих переменных), история версий будет очищена.</p>'}`,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Экспортировать текущее', run: () => this.exportAll() },
        { label: 'Заменить', kind: 'danger', run: async close => {
          if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
          try {
            let gv = validated.globalValues;
            if (!gv) { // legacy backup: keep current global values for variables that exist in the backup
              const cur = (await this.db.getMeta('globalVarValues')) || {}; gv = {};
              const gids = new Set(validated.variables.filter(v => v.scope === 'global').map(v => v.id));
              for (const [k, v] of Object.entries(cur)) if (gids.has(k)) gv[k] = v;
            }
            await this.queue.drain();
            await this.db.replaceAll({ ...validated, globalValues: gv, histories: validated.histories || {} });
          }
          catch (err) { Toast.error('Ошибка: ' + err.message); return; }
          for (const id of [...this.files.urls.keys()]) this.files.releaseUrl(id);
          this.notes.setAll(validated.notes, validated.folders);
          this.files.all.clear(); validated.files.forEach(f => this.files.all.set(f.id, f));
          await this.varEngine.load();   // re-reads variables, groups and global values from the DB, bumps the cache, rebuilds dependencies
          this.editor.discard(); this.settings.set('lastNoteId', null);
          this.settings.set('expanded', []); this.settings.set('recent', []);
          this.tabs = []; this.saveTabs();
          this.sidebar.expanded = new Set(); this.tagFilter = null;
          close(); this.showEditor(false); this.refresh(); this.renderFilesBadge();
          Toast.show('Восстановлено');
        } }
      ]
    });
  }
  async showVersion(id, ver) {
    if (!ver || !id) return;
    const body = document.createElement('div');
    body.innerHTML = `<p class="muted" style="font-size:12px">${U.esc(U.date(ver.t))} · ${U.esc(ver.title)}</p>
      <div class="markdown" style="max-height:44vh;overflow:auto;border:1px solid var(--border);border-radius:var(--r-md);padding:10px 14px;font-size:14px">${renderMD(ver.content, { resolve: t => !!this.notes.byTitle(t), resolveVar: n => this.varEngine.resolve(n, id) })}</div>`;
    body.querySelectorAll('input').forEach(i => { i.disabled = true; });
    Modal.open({ title: 'Версия заметки', wide: true, body, actions: [{ label: 'Закрыть', run: close => close() }, { label: 'Восстановить', kind: 'primary', run: async close => { await this.restoreVersion(id, ver); close(); } }] });
  }
  async restoreVersion(id, ver) {
    if (this.editor.id !== id) { await this.openNote(id); if (this.editor.id !== id) return; }
    if (!(await this.editor.ensureSaved())) { Toast.error('Не удалось сохранить'); return; }
    try { await this.queue.run(() => this.notes.snapshot(id)); } catch (err) { Toast.error('Не удалось записать историю'); return; }
    this.editor.title.value = ver.title; this.editor.ta.value = ver.content; this.editor.changed();
    const ok = await this.editor.ensureSaved();
    this.preview.render(); this.refresh();
    if (ok) Toast.show('Версия восстановлена');
  }
}

async function exportNexusCloud(app,user){
  if(app.queue && app.editor && !(await app.editor.ensureSaved())) throw new Error('Не удалось сохранить открытую заметку перед синхронизацией');
  if(app.queue) await app.queue.drain();
  const snap=await app.db.snapshotAll();
  const files=[];
  for(const file of (snap.files||[])){
    const {blob,...meta}=file;
    let cloudPath=file.cloudPath||null;
    if(blob instanceof Blob&&!cloudPath){cloudPath=await nexusCloudFiles.uploadCloudFile(user.id,'nexus',file.id,blob,file.mimeType||blob.type||'application/octet-stream');await app.db.write({put:[{store:'files',obj:{...file,cloudPath}}],del:[]});}
    files.push({...meta,cloudPath});
  }
  return {schema:1,notes:snap.notes||[],folders:snap.folders||[],files,variables:snap.variables||[],varGroups:snap.varGroups||[],meta:snap.meta||[]};
}
async function importNexusCloud(app,extra,user,{initial=false}={}){
  if(!extra||extra.schema!==1||!Array.isArray(extra.notes)||!Array.isArray(extra.folders))return;
  const localSnap=initial?await app.db.snapshotAll():null;
  const files=[];
  for(const raw of (extra.files||[])){
    if(!raw||typeof raw.id!=='string')continue;
    const file={...raw};
    if(raw.cloudPath)file.blob=await nexusCloudFiles.downloadCloudFile(raw.cloudPath);
    files.push(file);
  }
  let notes=extra.notes,folders=extra.folders,variables=extra.variables||[],varGroups=extra.varGroups||[],meta=extra.meta||[];
  if(initial&&localSnap){
    const merge=(remote,local)=>{const map=new Map((remote||[]).map(x=>[x.id,x]));for(const item of(local||[])){const prev=map.get(item.id);if(!prev||(Number(item.updatedAt)||0)>=(Number(prev.updatedAt)||0))map.set(item.id,prev?{...prev,...item,cloudPath:prev.cloudPath||item.cloudPath||null}:item)}return[...map.values()]};
    notes=merge(notes,localSnap.notes);folders=merge(folders,localSnap.folders);variables=merge(variables,localSnap.variables);varGroups=merge(varGroups,localSnap.varGroups);
    const remoteFiles=new Map(files.map(f=>[f.id,f]));
    for(const local of(localSnap.files||[])){const remote=remoteFiles.get(local.id);if(!remote)remoteFiles.set(local.id,local);else if(local.blob instanceof Blob||(Number(local.updatedAt)||0)>=(Number(remote.updatedAt)||0))remoteFiles.set(local.id,{...remote,...local,cloudPath:remote.cloudPath||local.cloudPath||null})}
    files.splice(0,files.length,...remoteFiles.values());
    const mm=new Map(meta.map(m=>[m.key,m]));
    for(const local of(localSnap.meta||[])){
      const remote=mm.get(local.key);
      if(typeof local.key==='string'&&local.key.startsWith('history:')&&remote&&Array.isArray(local.value)&&Array.isArray(remote.value)){
        const all=[...remote.value,...local.value];const seen=new Set();mm.set(local.key,{...remote,...local,value:all.filter(v=>{const k=String(v.t)+'|'+String(v.title)+'|'+String(v.content);if(seen.has(k))return false;seen.add(k);return true}).sort((x,y)=>(Number(x.t)||0)-(Number(y.t)||0)).slice(-100)});
      }else if(local.key==='globalVarValues'&&remote&&remote.value&&local.value)mm.set(local.key,{...remote,...local,value:{...remote.value,...local.value}});
      else mm.set(local.key,local);
    }
    meta=[...mm.values()];
  }
  const globalValues={};const histories={};
  for(const item of meta){
    if(item?.key==='globalVarValues'&&item.value&&typeof item.value==='object')Object.assign(globalValues,item.value);
    else if(typeof item?.key==='string'&&item.key.startsWith('history:')&&Array.isArray(item.value))histories[item.key.slice(8)]=item.value;
  }
  await app.db.replaceAll({notes,folders,files,variables,varGroups,globalValues,histories});
}
let nexusCloudFiles=null;

window.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('[data-ic]').forEach(el => el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)));
  const app = new App();
  window.nexus = app;
  try {
    await app.db.open();
    const localSettings={...app.settings.data};
    const localDraft=localStorage.getItem('nexus_draft');
    nexusCloudFiles=await import('https://talodao05.github.io/Matthew-Hub/projects/shared/cloud.js?v=0.1.12');
    await nexusCloudFiles.connectCloud({
      appId:'nexus',storageKeys:['nexus_settings','nexus_draft'],
      exportExtra:user=>exportNexusCloud(app,user),
      importExtra:extra=>importNexusCloud(app,extra),
      extraEventName:'nexus-db-change',
      onStatus:message=>{
        let el=document.querySelector('#nexus-cloud-status');
        if(!el){el=document.createElement('span');el.id='nexus-cloud-status';el.style.cssText='position:fixed;right:12px;bottom:8px;z-index:1000;font:10px system-ui;color:var(--text-3);pointer-events:none';document.body.append(el);}
        el.textContent=message;
      }
    });
    app.settings.data={...app.settings._load(),...localSettings};
    localStorage.setItem('nexus_settings',JSON.stringify(app.settings.data));
    if(localDraft){const remoteDraft=localStorage.getItem('nexus_draft');try{const a=JSON.parse(localDraft),b=JSON.parse(remoteDraft||'null');if(!b||Number(a.at)>Number(b.at))localStorage.setItem('nexus_draft',localDraft)}catch{localStorage.setItem('nexus_draft',localDraft)}}
    await app.init();
  } catch(err) {
    console.error(err);
    Toast.error('Matthew Cloud: '+(err.message||'ошибка запуска'));
    await app.init().catch(e=>{console.error(e);Toast.error('Ошибка запуска: '+e.message);});
  }
});
