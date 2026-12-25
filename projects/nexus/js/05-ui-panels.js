"use strict";

/* ---------- Variable popover (formula-aware, with div0 detection) ---------- */
class VariablePopover {
  constructor(app) {
    this.app = app; this.el = null; this.openVarName = null;
    document.addEventListener('mousedown', e => {
      if (!this.el) return;
      if (!this.el.contains(e.target) && !e.target.closest('[data-var]')) this.close();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && this.el) this.close(); });
  }
  close() { if (this._flush) { const f = this._flush; this._flush = null; f(); } if (this.el) { this.el.remove(); this.el = null; this.openVarName = null; } }
  async openFor(name, rect) {
    const app = this.app;
    const noteId = app.editor.id;
    const def = app.varEngine.findByName(name, noteId);
    if (!def) { this._showCreateOffer(name, rect); return; }
    this.close(); this.openVarName = name;
    const info = app.varEngine.formattedValue(def.id, def.scope === 'global' ? null : noteId);
    const isFormula = def.type === 'formula';
    const typeLabel = VAR_TYPES[def.type]?.label || def.type;
    const validation = ValidationEngine.validate(def, isFormula ? null : info.value, { notes: app.notes, resolveVar: () => 0 });
    const pop = document.createElement('div');
    pop.className = 'var-pop';
    pop.innerHTML = `
      <div class="vph">
        <span class="nm">${U.esc(def.name)}</span>
        <span class="type">${U.esc(typeLabel)}</span>
        <span class="type">${def.scope === 'global' ? 'G' : 'L'}</span>
        <button title="Редактировать" data-edit>${ic('edit')}</button>
        <button title="Закрыть" data-close>${ic('x')}</button>
      </div>
      ${isFormula ? `
        <div class="vresult">${U.esc(info.formatted || '—')}</div>
        <div class="vformula">${U.esc(def.formula || '')}</div>
      ` : `<div class="vph-body"></div>`}
      ${validation.errors.map(m => `<div class="verror">${U.esc(m)}</div>`).join('')}
      ${validation.warnings.map(m => `<div class="vwarn">${U.esc(m)}</div>`).join('')}
    `;
    if (!isFormula) this._renderWidget(pop.querySelector('.vph-body'), def, info.value, noteId);
    pop.querySelector('[data-edit]').onclick = () => { this.close(); app.varEditor.openEdit(def.id); };
    pop.querySelector('[data-close]').onclick = () => this.close();
    document.body.appendChild(pop);
    const r = pop.getBoundingClientRect();
    let x = rect.left, y = rect.bottom + 6;
    if (x + r.width > innerWidth - 8) x = innerWidth - r.width - 8;
    if (y + r.height > innerHeight - 8) y = rect.top - r.height - 6;
    pop.style.left = Math.max(8, x) + 'px'; pop.style.top = Math.max(8, y) + 'px';
    this.el = pop;
  }
  _renderWidget(container, def, value, noteId) {
    const app = this.app;
    const save = async v => {
      try {
        const res = await app.varEngine.setValue(def.id, v, noteId);
        if (res && res.warnings && res.warnings.length) Toast.warn(res.warnings.join('; '));
        app.preview.render(); app.panel.schedule();
        if (!app.varsView.el.hidden) app.varsView.render();
      } catch (err) { Toast.error(err.message); }
    };
    // typing saves after a short pause (not on every keystroke); change/blur/close flush immediately
    let pending, t = 0;
    const flush = () => { clearTimeout(t); if (pending !== undefined) { const v = pending; pending = undefined; return save(v); } };
    const later = v => { pending = v; clearTimeout(t); t = setTimeout(flush, 350); };
    this._flush = flush;
    container.innerHTML = '';
    switch (def.type) {
      case 'text': case 'url': {
        const inp = document.createElement('input');
        inp.type = def.type === 'url' ? 'url' : 'text';
        if (def.type === 'url') inp.placeholder = 'https://';
        inp.value = value || '';
        inp.oninput = () => later(inp.value); inp.onchange = flush; inp.onblur = flush;
        container.appendChild(inp);
        setTimeout(() => inp.focus(), 30);
        break;
      }
      case 'number': {
        const inp = document.createElement('input'); inp.type = 'number';
        inp.value = value == null ? '' : String(value);
        inp.oninput = () => later(inp.value === '' ? null : Number(inp.value)); inp.onchange = flush; inp.onblur = flush;
        container.appendChild(inp);
        setTimeout(() => inp.focus(), 30);
        break;
      }
      case 'checkbox': {
        const label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;color:var(--text-2)';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!value;
        cb.style.cssText = 'accent-color:var(--var);width:16px;height:16px;cursor:pointer';
        cb.onchange = () => save(cb.checked);
        label.appendChild(cb); label.appendChild(document.createTextNode('Да'));
        container.appendChild(label);
        break;
      }
      case 'date': {
        const inp = document.createElement('input'); inp.type = 'date'; inp.value = value || '';
        inp.oninput = () => later(inp.value); inp.onchange = flush;
        container.appendChild(inp);
        setTimeout(() => inp.focus(), 30);
        break;
      }
      case 'select': {
        const sel = document.createElement('select');
        sel.innerHTML = `<option value="">—</option>` + (def.options?.values || []).map(o => `<option value="${U.esc(o)}" ${o === value ? 'selected' : ''}>${U.esc(o)}</option>`).join('');
        sel.onchange = () => save(sel.value);
        container.appendChild(sel);
        break;
      }
      case 'multiselect': {
        const arr = Array.isArray(value) ? value.slice() : [];
        const wrap = document.createElement('div'); wrap.className = 'multi-tags';
        const render = () => {
          wrap.innerHTML = '';
          arr.forEach((t, idx) => {
            const chip = document.createElement('span'); chip.className = 'multi-tag';
            chip.innerHTML = `${U.esc(t)}<button title="Убрать">×</button>`;
            chip.querySelector('button').onclick = () => { arr.splice(idx, 1); save(arr); render(); };
            wrap.appendChild(chip);
          });
          const inp = document.createElement('input');
          inp.placeholder = 'Добавить...';
          inp.onkeydown = e => { if (e.key === 'Enter' && inp.value.trim()) { arr.push(inp.value.trim()); save(arr); render(); const ni = wrap.querySelector('input'); if (ni) ni.focus(); } };
          wrap.appendChild(inp);
        };
        render();
        container.appendChild(wrap);
        break;
      }
      case 'relation': {
        const arr = Array.isArray(value) ? value.slice() : [];
        const wrap = document.createElement('div'); wrap.className = 'multi-tags';
        const render = () => {
          wrap.innerHTML = '';
          arr.forEach((nid, idx) => {
            const n = app.notes.getNote(nid);
            const chip = document.createElement('span'); chip.className = 'multi-tag';
            chip.innerHTML = `${U.esc(n ? n.title : '—')}<button title="Убрать">×</button>`;
            chip.querySelector('button').onclick = () => { arr.splice(idx, 1); save(arr); render(); };
            wrap.appendChild(chip);
          });
          const addBtn = document.createElement('button');
          addBtn.className = 'mini'; addBtn.textContent = '+ Связь';
          addBtn.style.cssText = 'background:var(--surface-2);color:var(--text-2);border:1px solid var(--border);padding:2px 8px;border-radius:4px;font-size:11.5px';
          addBtn.onclick = () => {
            const m = document.createElement('input'); m.className = 'big-input'; m.placeholder = 'Поиск заметки';
            const list = document.createElement('div'); list.className = 'gs-res';
            const wrapModal = document.createElement('div'); wrapModal.appendChild(m); wrapModal.appendChild(list);
            const draw = () => {
              const q = m.value.trim().toLowerCase();
              const items = app.notes.allNotes().filter(n => !q || n.title.toLowerCase().includes(q)).slice(0, 20);
              list.innerHTML = items.length ? items.map(n => `<div class="gs-item" data-id="${n.id}"><div class="t">${U.esc(n.title)}</div></div>`).join('') : '<div class="none">Нет</div>';
              list.querySelectorAll('[data-id]').forEach(el => el.onclick = async () => { if (!arr.includes(el.dataset.id)) arr.push(el.dataset.id); await save(arr); Modal.close(); render(); });
            };
            m.oninput = draw; draw();
            Modal.open({ title: 'Связать заметку', body: wrapModal, wide: true });
            setTimeout(() => m.focus(), 50);
          };
          wrap.appendChild(addBtn);
        };
        render();
        container.appendChild(wrap);
        break;
      }
    }
  }
  _showCreateOffer(name, rect) {
    this.close();
    const pop = document.createElement('div'); pop.className = 'var-pop';
    pop.innerHTML = `<div class="vph"><span class="nm">{{${U.esc(name)}}}</span><button data-close>${ic('x')}</button></div>
      <div class="vph-hint" style="font-size:12px">Переменная не найдена.</div>
      <button class="btn primary sm" data-create>Создать переменную</button>`;
    pop.querySelector('[data-close]').onclick = () => this.close();
    pop.querySelector('[data-create]').onclick = async () => { this.close(); await this.app.varEditor.createFromMarkdown(name, this.app.editor.id); };
    document.body.appendChild(pop);
    const r = pop.getBoundingClientRect();
    let x = rect.left, y = rect.bottom + 6;
    if (x + r.width > innerWidth - 8) x = innerWidth - r.width - 8;
    if (y + r.height > innerHeight - 8) y = rect.top - r.height - 6;
    pop.style.left = Math.max(8, x) + 'px'; pop.style.top = Math.max(8, y) + 'px';
    this.el = pop;
  }
}

/* ---------- Panel ---------- */
class Panel {
  constructor(app) {
    this.app = app; this.el = $('panel'); this.body = $('panelBody'); this.t = 0;
    this.el.addEventListener('click', e => {
      const wl = e.target.closest('[data-wl]'); if (wl) { app.openWikilink(wl.dataset.wl); return; }
      const tg = e.target.closest('[data-tag]'); if (tg) { app.setTagFilter(tg.dataset.tag); return; }
      const hv = e.target.closest('[data-hist]'); if (hv) { app.showVersion(app.editor.id, (this.hist || [])[Number(hv.dataset.hist)]); return; }
      const att = e.target.closest('[data-attach]'); if (att) app.openAttachment(att.dataset.attach);
      const v = e.target.closest('[data-var]'); if (v) app.varPop.openFor(v.dataset.var, v.getBoundingClientRect());
    });
    this.el.addEventListener('contextmenu', e => {
      const v = e.target.closest('[data-var]');
      if (v) {
        e.preventDefault();
        Menu.show([
          { icon: 'edit', label: 'Редактировать значение', run: () => app.varPop.openFor(v.dataset.var, v.getBoundingClientRect()) },
          { icon: 'vars', label: 'Менеджер переменных', run: () => app.varsView.show() }
        ], e.clientX, e.clientY);
      }
    });
  }
  schedule() { clearTimeout(this.t); this.t = setTimeout(() => this.render(), 250); }
  render() {
    const app = this.app;
    if (!app.panelOpen || !app.editor.id) { this.body.innerHTML = ''; return; }
    const n = app.notes, note = n.getNote(app.editor.id);
    if (!note) { this.body.innerHTML = ''; return; }
    const live = app.editor.ta.value;
    const outs = MD.links(live), back = n.backlinksOf(note);
    const tags = MD.tags(live);
    const atts = (note.attachmentIds || []).map(id => app.files.get(id)).filter(Boolean);
    const varsUsed = MD.variables(live).map(name => { const def = app.varEngine.findByName(name, note.id); return { name, def }; });
    this.body.innerHTML = `
      <section>
        <h4>Ссылки на заметку <span>${back.length}</span></h4>
        ${back.length ? back.map(b => `<button class="pl" data-wl="${U.esc(b.title)}">${ic('link')}<span>${U.esc(b.title)}</span></button>`).join('') : '<p class="muted">Пока никто не ссылается.</p>'}
      </section>
      <section>
        <h4>Переменные <span>${varsUsed.length}</span></h4>
        ${varsUsed.length ? varsUsed.map(v => v.def
          ? `<button class="pl" data-var="${U.esc(v.name)}">${ic(v.def.type === 'formula' ? 'formula' : 'vars')}<span>${U.esc(v.def.name)}</span></button>`
          : `<div class="pl missing">${ic('unlink')}<span>${U.esc(v.name)}</span></div>`).join('') : '<p class="muted">Введите {{ чтобы добавить.</p>'}
      </section>
      <section>
        <h4>Исходящие ссылки <span>${outs.length}</span></h4>
        ${outs.length ? outs.map(t => n.byTitle(t)
          ? `<button class="pl" data-wl="${U.esc(t)}">${ic('link')}<span>${U.esc(t)}</span></button>`
          : `<div class="pl missing">${ic('unlink')}<span>${U.esc(t)}</span></div>`).join('') : '<p class="muted">Ссылок нет.</p>'}
      </section>
      <section>
        <h4>Теги <span>${tags.length}</span></h4>
        ${tags.length ? tags.map(t => `<button class="chip" data-tag="${U.esc(t)}">#${U.esc(t)}</button>`).join('') : '<p class="muted">Добавьте тег.</p>'}
      </section>
      <section>
        <h4>Вложения <span>${atts.length}</span></h4>
        ${atts.length ? atts.map(a => `<button class="pl" data-attach="${a.id}">${ic(app.files.iconFor(app.files.category(a.mimeType, a.name)))}<span>${U.esc(a.name)}</span></button>`).join('') : '<p class="muted">Перетащите файл в заметку.</p>'}
      </section>
      <section>
        <h4>История <span id="histCount">${this.histFor === note.id ? (this.hist || []).length : ''}</span></h4>
        <div id="histList">${this.histFor === note.id ? this.histHtml() : '<p class="muted">Загрузка…</p>'}</div>
      </section>`;
    if (this.histFor !== note.id) this.refreshHistory(note.id);
  }
  histHtml() {
    const list = this.hist || [];
    if (!list.length) return '<p class="muted">Версий пока нет.</p>';
    return list.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => `<button class="pl" data-hist="${i}">${ic('history')}<span>${U.esc(U.date(v.t))}</span></button>`).join('');
  }
  async refreshHistory(id) {
    const app = this.app;
    if (!app.panelOpen || !app.notes) return;
    const list = await app.notes.getHistory(id);
    if (app.editor.id !== id) return;
    this.histFor = id; this.hist = list;
    const el = $('histList'), c = $('histCount');
    if (el) el.innerHTML = this.histHtml();
    if (c) c.textContent = list.length;
  }
}

class AttachmentsController {
  constructor(app) {
    this.app = app; this.el = $('attachments');
    this.el.addEventListener('click', e => {
      const card = e.target.closest('.attach-card'); if (!card) return;
      const del = e.target.closest('.del');
      if (del) { e.stopPropagation(); this.app.removeAttachmentFromNote(card.dataset.id); return; }
      this.app.openAttachment(card.dataset.id);
    });
  }
  render() {
    const app = this.app;
    if (!app.editor.id) { this.el.innerHTML = ''; return; }
    const note = app.notes.getNote(app.editor.id); if (!note) { this.el.innerHTML = ''; return; }
    const ids = note.attachmentIds || [];
    if (!ids.length) { this.el.innerHTML = ''; return; }
    this.el.innerHTML = ids.map(id => {
      const f = app.files.get(id); if (!f) return '';
      const cat = app.files.category(f.mimeType, f.name);
      const thumb = cat === 'image' ? `<img src="${app.files.url(id)}" alt="${U.esc(f.name)}" loading="lazy">` : ic(app.files.iconFor(cat));
      return `<div class="attach-card" data-id="${id}" title="${U.esc(f.name)}">
        <div class="thumb">${thumb}</div>
        <div class="meta"><div class="name">${U.esc(f.name)}</div><div class="sub"><span>${U.esc(cat)}</span><span>·</span><span>${U.bytes(f.size)}</span></div></div>
        <button class="del" title="Открепить">${ic('x')}</button>
      </div>`;
    }).join('');
  }
}

/* ---------- Sidebar (Drag & Drop unchanged) ---------- */
class Sidebar {
  constructor(app) {
    this.app = app; this.el = $('tree'); this.tagBar = $('sbTags'); this.scroll = $('sidebar').querySelector('.sb-scroll');
    this.expanded = new Set(app.settings.get('expanded') || []);
    this.el.addEventListener('click', e => this._click(e));
    this.el.addEventListener('contextmenu', e => {
      const row = e.target.closest('.row'); if (!row) return;
      e.preventDefault(); this.app.menuFor(row.dataset.kind, row.dataset.id, e.clientX, e.clientY);
    });
    this.tagBar.addEventListener('click', e => { const c = e.target.closest('[data-tag]'); if (c) this.app.setTagFilter(c.dataset.tag); });
    this._bindDnD();
  }
  _bindDnD() {
    this.el.addEventListener('dragstart', e => {
      const row = e.target.closest('.row'); if (!row) { e.preventDefault(); return; }
      if (e.target.closest('.acts')) { e.preventDefault(); return; }
      const kind = row.dataset.kind, id = row.dataset.id;
      if (!kind || !id) { e.preventDefault(); return; }
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('application/x-nexus', JSON.stringify({ kind, id }));
        e.dataTransfer.setData('text/plain', `nexus:${kind}:${id}`);
      } catch (err) { console.error(err); }
      row.classList.add('dragging');
      try {
        const ghost = document.createElement('div'); ghost.textContent = row.querySelector('.nm')?.textContent || '';
        ghost.style.cssText = 'position:fixed;top:-1000px;left:-1000px;padding:4px 12px;background:#1A1E22;border:1px solid #31373E;border-radius:5px;color:#E6E8EA;font-size:13px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        document.body.appendChild(ghost); e.dataTransfer.setDragImage(ghost, 12, 14); setTimeout(() => ghost.remove(), 0);
      } catch (_) {}
    });
    this.el.addEventListener('dragend', () => { this._clearDropHint(); document.querySelectorAll('.row.dragging').forEach(r => r.classList.remove('dragging')); });
    this.el.addEventListener('dragover', e => {
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      this._clearDropHint();
      const row = e.target.closest('.row');
      if (row) {
        const r = row.getBoundingClientRect(); const rel = (e.clientY - r.top) / r.height;
        const zone = rel < 0.3 ? 'before' : rel > 0.7 ? 'after' : 'into';
        row.classList.add('drop-' + zone); row.dataset.dropZone = zone; return;
      }
      if (e.target === this.scroll || e.target.closest('.drop-root') || e.target === this.el) this.scroll.classList.add('root-drop');
    });
    this.el.addEventListener('dragleave', e => { if (!e.relatedTarget || !this.el.contains(e.relatedTarget)) this._clearDropHint(); });
    this.el.addEventListener('drop', async e => {
      e.preventDefault();
      const raw = e.dataTransfer.getData('application/x-nexus') || e.dataTransfer.getData('text/plain');
      this._clearDropHint(); if (!raw) return;
      let src = null;
      try { if (raw.startsWith('{')) src = JSON.parse(raw); else { const m = /^nexus:(note|folder):(.+)$/.exec(raw); if (m) src = { kind: m[1], id: m[2] }; } } catch (_) { return; }
      if (!src || !src.kind || !src.id) return;
      const row = e.target.closest('.row'); const zone = row ? row.dataset.dropZone : 'root';
      try { await this._handleDrop(src, row, zone); } catch (err) { Toast.error('Ошибка перемещения: ' + err.message); }
    });
    this.scroll.addEventListener('dragover', e => { if (!e.target.closest('.row')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this._clearDropHint(); this.scroll.classList.add('root-drop'); } });
    this.scroll.addEventListener('drop', e => {
      if (e.target.closest('.row')) return;
      e.preventDefault(); this._clearDropHint();
      const raw = e.dataTransfer.getData('application/x-nexus') || e.dataTransfer.getData('text/plain');
      if (!raw) return;
      let src = null;
      try { if (raw.startsWith('{')) src = JSON.parse(raw); else { const m = /^nexus:(note|folder):(.+)$/.exec(raw); if (m) src = { kind: m[1], id: m[2] }; } } catch (_) { return; }
      if (!src) return;
      this._handleDrop(src, null, 'root').catch(err => Toast.error('Ошибка: ' + err.message));
    });
  }
  _clearDropHint() {
    document.querySelectorAll('.row.drop-into, .row.drop-before, .row.drop-after').forEach(r => { r.classList.remove('drop-into', 'drop-before', 'drop-after'); delete r.dataset.dropZone; });
    this.scroll.classList.remove('root-drop');
  }
  async _handleDrop(src, row, zone) {
    const app = this.app;
    if (!(await app.editor.ensureSaved())) { Toast.error('Не удалось сохранить текущую заметку'); return; }
    const srcKind = src.kind, srcId = src.id;
    if (zone === 'root' || !row) {
      if (srcKind === 'note') await app.notes.moveNotesTo([srcId], null);
      else if (srcKind === 'folder') await app.notes.moveFolder(srcId, null);
      this.render(); Toast.show('Перемещено в корень'); return;
    }
    const dstKind = row.dataset.kind, dstId = row.dataset.id;
    if (srcKind === dstKind && srcId === dstId) return;
    if (srcKind === 'note' && dstKind === 'folder' && zone === 'into') {
      await app.notes.moveNotesTo([srcId], dstId);
      this.expanded.add(dstId); app.settings.set('expanded', [...this.expanded]); this.render(); Toast.show('Заметка перемещена'); return;
    }
    if (srcKind === 'note' && (zone === 'before' || zone === 'after')) {
      const dstNote = app.notes.getNote(dstId), dstFolder = app.notes.getFolder(dstId);
      const parentId = dstNote ? dstNote.parentId : dstFolder ? dstFolder.id : null;
      await app.notes.moveNotesTo([srcId], parentId);
      await this._reorderWithInsert(dstId, srcId, parentId, zone === 'before'); return;
    }
    if (srcKind === 'note' && dstKind === 'note' && zone === 'into') {
      const dstNote = app.notes.getNote(dstId);
      await app.notes.moveNotesTo([srcId], dstNote?.parentId ?? null);
      await this._reorderWithInsert(dstId, srcId, dstNote?.parentId ?? null, true); return;
    }
    if (srcKind === 'folder' && dstKind === 'folder' && zone === 'into') {
      await app.notes.moveFolder(srcId, dstId);
      this.expanded.add(dstId); app.settings.set('expanded', [...this.expanded]); this.render(); Toast.show('Папка перемещена'); return;
    }
    if (srcKind === 'folder' && (zone === 'before' || zone === 'after')) {
      const dstFolder = app.notes.getFolder(dstId), dstNote = app.notes.getNote(dstId);
      const parentId = dstFolder ? dstFolder.parentId : dstNote ? dstNote.parentId : null;
      await app.notes.moveFolder(srcId, parentId);
      await this._reorderWithInsert(dstId, srcId, parentId, zone === 'before'); return;
    }
  }
  async _reorderWithInsert(dstId, srcId, parentId, before) {
    const app = this.app;
    const folders = app.notes.childFolders(parentId).slice();
    const notes = app.notes.childNotes(parentId).slice();
    folders.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    notes.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const items = [...folders.map(f => f.id), ...notes.map(n => n.id)].filter(id => id !== srcId);
    const idx = items.indexOf(dstId);
    const insertAt = idx < 0 ? items.length : (before ? idx : idx + 1);
    items.splice(insertAt, 0, srcId);
    await app.notes.reorderIn(parentId, items);
    this.expanded.add(parentId); if (parentId) app.settings.set('expanded', [...this.expanded]);
    if (app.sortBy !== 'manual') { app.sortBy = 'manual'; app.settings.set('sortBy', 'manual'); }
    this.render(); Toast.show('Порядок обновлён');
  }
  render() {
    const app = this.app;
    if (!app.notes) return;
    this._renderTags();
    const q = app.sbQuery.trim(), tag = app.tagFilter;
    if (q || tag) {
      let items;
      if (q) items = app.notes.search(q); else items = app.notes.allNotes().map(note => ({ note, snippet: '' }));
      if (tag) { const ids = app.notes.index().tags.get(tag) || new Set(); items = items.filter(r => ids.has(r.note.id)); }
      if (!q) items = app.sortNotes(items.map(r => r.note)).map(note => ({ note, snippet: '' }));
      this.el.innerHTML = items.length ? items.map(r => this._flatHtml(r.note, r.snippet, q)).join('') : '<div class="none">Ничего не найдено</div>';
      return;
    }
    const html = this._level(null, 0);
    this.el.innerHTML = (html || '<div class="none">Заметок пока нет.<br>Создайте первую.</div>') + '<div class="drop-root">Отпустите, чтобы переместить в корень</div>';
  }
  _renderTags() {
    const app = this.app;
    const counts = app.notes ? app.notes.tagCounts().slice(0, 16) : [];
    if (!counts.length) { this.tagBar.hidden = true; this.tagBar.innerHTML = ''; return; }
    this.tagBar.hidden = false;
    this.tagBar.innerHTML = counts.map(c => `<button class="chip${app.tagFilter === c.tag ? ' on' : ''}" data-tag="${U.esc(c.tag)}">#${U.esc(c.tag)} <span class="muted">${c.count}</span></button>`).join('');
  }
  _level(pid, depth) {
    const app = this.app, n = app.notes;
    let h = ''; const sortBy = app.sortBy;
    const folders = n.childFolders(pid).slice(), notes = n.childNotes(pid).slice();
    if (sortBy === 'manual') { folders.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)); notes.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)); }
    else { folders.sort((a, b) => a.name.localeCompare(b.name, 'ru')); notes.sort((a, b) => { if (a.pinned !== b.pinned) return a.pinned ? -1 : 1; if (sortBy === 'title') return a.title.localeCompare(b.title, 'ru'); return (b[sortBy] || 0) - (a[sortBy] || 0); }); }
    for (const f of folders) {
      const open = this.expanded.has(f.id);
      const count = n.childNotes(f.id).length + n.childFolders(f.id).length;
      h += `<div class="row folder${open ? ' open' : ''}" data-kind="folder" data-id="${f.id}" style="--d:${depth}" draggable="true">
        <span class="chev">${ic('chevron')}</span>${ic('folder')}<span class="nm">${U.esc(f.name)}</span>
        <span class="cnt">${count || ''}</span>
        <span class="acts"><button data-act="newNote" title="Новая">${ic('plus')}</button><button data-act="rename" title="Переименовать">${ic('edit')}</button><button data-act="del" title="Удалить">${ic('trash')}</button></span>
      </div>`;
      if (open) h += `<div class="kids">${this._level(f.id, depth + 1)}</div>`;
    }
    for (const note of notes) h += this._noteHtml(note, depth);
    return h;
  }
  _noteHtml(note, depth) {
    const active = note.id === this.app.editor.id;
    return `<div class="row note${active ? ' active' : ''}" data-kind="note" data-id="${note.id}" style="--d:${depth}" draggable="true">
      ${ic(note.pinned ? 'pin' : 'file')}<span class="nm">${U.esc(note.title)}</span>${note.favorite ? `<span class="fav">${ic('star')}</span>` : ''}
      <span class="acts"><button data-act="dup" title="Дублировать">${ic('copy')}</button><button data-act="del" title="Удалить">${ic('trash')}</button></span>
    </div>`;
  }
  _flatHtml(note, snip, q) {
    const active = note.id === this.app.editor.id;
    return `<div class="row flat${active ? ' active' : ''}" data-kind="note" data-id="${note.id}" draggable="true">
      <div class="flat-main">${ic('file')}<span class="nm">${hl(note.title, q)}</span></div>
      <div class="flat-path">${U.esc(this.app.pathOf(note))}</div>
      ${snip ? `<div class="flat-snip">${hl(snip, q)}</div>` : ''}
    </div>`;
  }
  _click(e) {
    const row = e.target.closest('.row'); if (!row) return;
    const id = row.dataset.id, kind = row.dataset.kind;
    const act = e.target.closest('[data-act]');
    if (act) { e.stopPropagation(); this.app.rowAction(act.dataset.act, kind, id); return; }
    if (kind === 'folder') { if (this.expanded.has(id)) this.expanded.delete(id); else this.expanded.add(id); this.app.settings.set('expanded', [...this.expanded]); this.render(); }
    else { this.app.openNote(id); if (isMobile()) this.app.closeSidebarMobile(); }
  }
}

const Menu = {
  el: null,
  show(items, x, y) {
    this.close();
    const m = document.createElement('div'); m.className = 'menu';
    items.forEach(it => {
      if (it === '-') { m.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); return; }
      const b = document.createElement('button');
      if (it.danger) b.className = 'danger';
      b.innerHTML = (it.icon ? ic(it.icon) : '<span class="ic-sp"></span>') + `<span>${U.esc(it.label)}</span>`;
      b.onclick = () => { this.close(); it.run(); };
      m.appendChild(b);
    });
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px';
    m.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
    this.el = m;
  },
  close() { if (this.el) { this.el.remove(); this.el = null; } }
};
document.addEventListener('mousedown', e => {
  if (!e.target.closest('.menu')) Menu.close();
  if (!e.target.closest('.fmt-toolbar') && !e.target.closest('.fmt-pop')) {
    // NOTE: do not auto-hide toolbar here; it needs to survive selection updates
  }
});

const Modal = {
  el: null,
  open({ title, body, actions = [], wide = false, xwide = false, xxwide = false }) {
    this.close();
    const ov = document.createElement('div'); ov.className = 'overlay';
    const cls = xxwide ? ' xxwide' : xwide ? ' xwide' : wide ? ' wide' : '';
    ov.innerHTML = `<div class="modal${cls}" role="dialog" aria-modal="true"><div class="m-head">${U.esc(title)}</div><div class="m-body"></div><div class="m-foot"></div></div>`;
    const bodyEl = ov.querySelector('.m-body');
    if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.appendChild(body);
    const foot = ov.querySelector('.m-foot');
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || '');
      b.textContent = a.label;
      b.onclick = () => a.run(() => this.close());
      foot.appendChild(b);
    });
    ov.addEventListener('mousedown', e => { if (e.target === ov) this.close(); });
    document.body.appendChild(ov);
    this.el = ov;
    const first = ov.querySelector('input, textarea, select') || ov.querySelector('.m-foot .btn');
    if (first) setTimeout(() => first.focus(), 30);
    return ov;
  },
  close() { if (this.el) { this.el.remove(); this.el = null; } }
};

