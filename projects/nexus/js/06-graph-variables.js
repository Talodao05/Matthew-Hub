"use strict";

/* ---------- Graph (kept from V3) ---------- */
class Graph {
  constructor(app) {
    this.app = app; this.el = $('graphView'); this.cv = $('gc'); this.ctx = this.cv.getContext('2d');
    this.open = false;
    this.nodes = []; this.edges = []; this.adj = []; this.byId = new Map();
    this.pos = new Map(); this.k = 1; this.tx = 0; this.ty = 0; this.w = 1; this.h = 1; this.dpr = 1;
    this.alpha = 0; this.raf = 0; this.hover = -1; this.sel = -1; this.drag = null; this.pan = null;
    this.mode = 'global'; this.depth = 1; this.tag = ''; this.folder = ''; this.q = '';
    this.matches = null; this.center = null; this.col = null;
    this._bind();
  }
  _bind() {
    const cv = this.cv;
    const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const [px, py] = pt(e);
      const i = this.pick(px, py);
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      if (i >= 0) this.drag = { i, sx: e.clientX, sy: e.clientY, moved: false };
      else { this.pan = { sx: e.clientX, sy: e.clientY, tx: this.tx, ty: this.ty }; cv.style.cursor = 'grabbing'; }
    });
    cv.addEventListener('pointermove', e => {
      const [px, py] = pt(e);
      if (this.drag) { const d = this.drag; if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) { d.moved = true; this.nodes[d.i].fixed = true; this.alpha = Math.max(this.alpha, 0.3); } if (d.moved) { const nd = this.nodes[d.i]; nd.x = (px - this.tx) / this.k; nd.y = (py - this.ty) / this.k; nd.vx = nd.vy = 0; this.loop(); } }
      else if (this.pan) { this.tx = this.pan.tx + (e.clientX - this.pan.sx); this.ty = this.pan.ty + (e.clientY - this.pan.sy); this.loop(); }
      else { const i = this.pick(px, py); if (i !== this.hover) { this.hover = i; cv.style.cursor = i >= 0 ? 'pointer' : 'grab'; this.loop(); } }
    });
    const end = () => { const d = this.drag; this.drag = null; this.pan = null; cv.style.cursor = this.hover >= 0 ? 'pointer' : 'grab'; if (d) { const nd = this.nodes[d.i]; if (!nd) return; if (d.moved) { nd.fixed = false; this.loop(); } else this.app.openNote(nd.id); } };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = pt(e); const nk = Math.min(4, Math.max(0.08, this.k * Math.exp(-e.deltaY * 0.0015))); const wx = (px - this.tx) / this.k, wy = (py - this.ty) / this.k; this.k = nk; this.tx = px - wx * nk; this.ty = py - wy * nk; this.loop(); }, { passive: false });
    new ResizeObserver(() => { if (this.open) this.resize(); }).observe(cv.parentElement);
    $('gClose').onclick = () => this.app.closeGraph();
    $('gFit').onclick = () => this.fit();
    $('gSearch').addEventListener('input', e => { this.q = e.target.value; this.applySearch(); this.loop(); });
    $('gMode').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) this.setMode(b.dataset.m); });
    $('gDepth').addEventListener('change', e => { this.depth = Number(e.target.value) || 1; this.rebuild(); });
    $('gTag').addEventListener('change', e => { this.tag = e.target.value; this.rebuild(); });
    $('gFolder').addEventListener('change', e => { this.folder = e.target.value; this.rebuild(); });
  }
  setMode(m) { if (m === 'local') { this.center = this.currentCenter(); if (!this.center) { Toast.warn('Откройте заметку'); return; } } this.mode = m; $('gMode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); $('gDepth').hidden = m !== 'local'; this.rebuild(); }
  currentCenter() { const id = this.app.editor.id || this.app.settings.get('lastNoteId'); return id && this.app.notes.getNote(id) ? id : null; }
  readColors() { const cs = getComputedStyle(document.documentElement); const g = n => cs.getPropertyValue(n).trim(); this.col = { bg: g('--bg'), edge: g('--border-2'), node: g('--text-3'), nodeHi: g('--text-2'), text: g('--text'), accent: g('--accent'), font: getComputedStyle(document.body).fontFamily }; return this.col; }
  async show() {
    await this.app.editor.ensureSaved(); if (this.open) return;
    this.open = true; this.el.hidden = false;
    $('app').classList.add('graph-on'); $('railGraph').classList.add('active');
    this.center = this.currentCenter(); if (this.mode === 'local' && !this.center) this.mode = 'global';
    this.readColors(); this.fillSelects();
    $('gMode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === this.mode));
    $('gDepth').hidden = this.mode !== 'local';
    this.resize(); this.build(false); this.alpha = 1; this.settle(150); this.fit();
  }
  close() { this.open = false; this.el.hidden = true; $('app').classList.remove('graph-on'); $('railGraph').classList.remove('active'); cancelAnimationFrame(this.raf); this.raf = 0; }
  fillSelects() {
    const N = this.app.notes;
    const tagSel = $('gTag'), folSel = $('gFolder');
    tagSel.innerHTML = '<option value="">Все теги</option>' + N.tagCounts().map(t => `<option value="${U.esc(t.tag)}">#${U.esc(t.tag)} (${t.count})</option>`).join('');
    if (![...tagSel.options].some(o => o.value === this.tag)) this.tag = '';
    tagSel.value = this.tag;
    const fl = [...N.folders.values()].map(f => ({ id: f.id, path: N.folderChain(f.id).map(x => x.name).join(' / ') })).sort((a, b) => a.path.localeCompare(b.path, 'ru'));
    folSel.innerHTML = '<option value="">Все папки</option>' + fl.map(f => `<option value="${f.id}">${U.esc(f.path)}</option>`).join('');
    if (!fl.some(f => f.id === this.folder)) this.folder = '';
    folSel.value = this.folder;
  }
  resize() { const r = this.cv.parentElement.getBoundingClientRect(); this.dpr = window.devicePixelRatio || 1; this.w = Math.max(1, Math.floor(r.width)); this.h = Math.max(1, Math.floor(r.height)); this.cv.width = Math.floor(this.w * this.dpr); this.cv.height = Math.floor(this.h * this.dpr); this.loop(); }
  rebuild() { this.build(true); this.settle(80); this.fit(); }
  build(reheat = true) {
    const N = this.app.notes; if (!N) return;
    for (const n of this.nodes) this.pos.set(n.id, { x: n.x, y: n.y });
    const idx = N.index();
    let folderSet = null; if (this.folder && N.getFolder(this.folder)) folderSet = new Set(N.collectFolder(this.folder).folders); else this.folder = '';
    const allowed = new Set();
    for (const note of N.notes.values()) { if (folderSet && !folderSet.has(note.parentId)) continue; if (this.tag) { const ts = idx.noteTags.get(note.id); if (!ts || !ts.includes(this.tag)) continue; } allowed.add(note.id); }
    const pairs = new Map();
    idx.backlinks.forEach((srcs, key) => { const t = idx.byKey.get(key); if (!t) return; srcs.forEach(s => { if (s === t.id || !allowed.has(s) || !allowed.has(t.id)) return; const pk = s < t.id ? s + '|' + t.id : t.id + '|' + s; if (!pairs.has(pk)) pairs.set(pk, [s, t.id]); }); });
    let keep = allowed;
    if (this.mode === 'local') {
      const c = this.center && N.getNote(this.center) ? this.center : null;
      if (c) { const adj = new Map(); for (const [a, b] of pairs.values()) { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); } keep = new Set([c]); let frontier = [c]; for (let d = 0; d < this.depth; d++) { const nx = []; for (const id of frontier) for (const m of adj.get(id) || []) if (!keep.has(m)) { keep.add(m); nx.push(m); } frontier = nx; } }
    }
    const list = [...keep].filter(id => N.getNote(id));
    const R = 30 * Math.sqrt(list.length) + 20;
    const byId = new Map(), nodes = [];
    for (const id of list) { const p = this.pos.get(id); let x, y; if (p) { x = p.x; y = p.y; } else { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R; x = Math.cos(a) * r; y = Math.sin(a) * r; } byId.set(id, nodes.length); nodes.push({ id, title: N.getNote(id).title, x, y, vx: 0, vy: 0, deg: 0, r: 4, fixed: false, cx: 0, cy: 0 }); }
    const edges = [], adj = nodes.map(() => []);
    for (const [a, b] of pairs.values()) { const i = byId.get(a), j = byId.get(b); if (i === undefined || j === undefined) continue; edges.push([i, j]); adj[i].push(j); adj[j].push(i); nodes[i].deg++; nodes[j].deg++; }
    nodes.forEach(n => { n.r = 4 + Math.min(8, Math.sqrt(n.deg) * 1.7); });
    this.nodes = nodes; this.edges = edges; this.adj = adj; this.byId = byId; this.hover = -1; this.sel = -1;
    this.applySearch(); if (reheat) this.alpha = Math.max(this.alpha, 0.7); this.loop();
  }
  applySearch() { const q = U.normKey(this.q); if (q) { this.matches = new Set(); this.nodes.forEach((n, i) => { if (n.title.toLowerCase().includes(q)) this.matches.add(i); }); } else this.matches = null; const base = `${this.nodes.length} заметок · ${this.edges.length} связей`; $('gInfo').textContent = this.matches ? `${base} · найдено ${this.matches.size}` : base; }
  step() {
    const ns = this.nodes, n = ns.length; if (!n) return;
    const a = this.alpha, cell = 90, cell2 = cell * cell, grid = new Map();
    for (let i = 0; i < n; i++) { const nd = ns[i]; nd.cx = Math.floor(nd.x / cell); nd.cy = Math.floor(nd.y / cell); const key = nd.cx * 100003 + nd.cy, arr = grid.get(key); if (arr) arr.push(i); else grid.set(key, [i]); }
    for (let i = 0; i < n; i++) { const p = ns[i]; for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const arr = grid.get((p.cx + ox) * 100003 + p.cy + oy); if (!arr) continue; for (let m = 0; m < arr.length; m++) { const j = arr[m]; if (j <= i) continue; const q = ns[j]; let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy; if (d2 >= cell2) continue; if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = dx * dx + dy * dy + 0.01; } const d = Math.sqrt(d2), f = (1 - d / cell) * 5 * a / d; p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f; } } }
    for (const [i, j] of this.edges) { const p = ns[i], q = ns[j]; const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) + 0.01; const f = (d - 55) * 0.1 * a / d; p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f; }
    for (const nd of ns) { if (nd.fixed) { nd.vx = nd.vy = 0; continue; } nd.vx -= nd.x * 0.015 * a; nd.vy -= nd.y * 0.015 * a; nd.vx = Math.max(-25, Math.min(25, nd.vx * 0.75)); nd.vy = Math.max(-25, Math.min(25, nd.vy * 0.75)); nd.x += nd.vx; nd.y += nd.vy; }
  }
  settle(steps) { const t0 = performance.now(); for (let i = 0; i < steps && this.alpha > 0.02 && performance.now() - t0 < 250; i++) { this.step(); this.alpha *= 0.985; } }
  loop() { if (this.raf || !this.open) return; const f = () => { this.raf = 0; if (!this.open) return; const active = this.alpha > 0.02; if (active) { this.step(); this.alpha *= 0.985; } this.draw(); if (active || this.drag) this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
  fit() { const ns = this.nodes; if (!ns.length) { this.draw(); return; } let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const n of ns) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); } const bw = Math.max(x1 - x0, 60), bh = Math.max(y1 - y0, 60); this.k = Math.max(0.1, Math.min(2, (this.w - 100) / bw, (this.h - 100) / bh)); this.tx = this.w / 2 - (x0 + x1) / 2 * this.k; this.ty = this.h / 2 - (y0 + y1) / 2 * this.k; this.loop(); }
  pick(px, py) { const wx = (px - this.tx) / this.k, wy = (py - this.ty) / this.k; let best = -1, bd = 1e9; const slack = 4 / this.k; for (let i = 0; i < this.nodes.length; i++) { const nd = this.nodes[i], d = Math.hypot(nd.x - wx, nd.y - wy); if (d < nd.r + slack && d < bd) { bd = d; best = i; } } return best; }
  draw() {
    const ctx = this.ctx, c = this.col || this.readColors(), k = this.k, ns = this.nodes;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = c.bg; ctx.fillRect(0, 0, this.w, this.h);
    if (!ns.length) { ctx.fillStyle = c.node; ctx.font = '13px ' + c.font; ctx.textAlign = 'center'; ctx.fillText('Нет заметок', this.w / 2, this.h / 2); return; }
    const focus = this.hover >= 0 ? this.hover : this.sel;
    const fset = focus >= 0 && ns[focus] ? new Set([focus, ...this.adj[focus]]) : null;
    const m = this.matches;
    ctx.save(); ctx.translate(this.tx, this.ty); ctx.scale(k, k);
    ctx.lineWidth = 1 / k; ctx.strokeStyle = c.edge;
    ctx.globalAlpha = fset || m ? 0.3 : 0.75;
    ctx.beginPath(); for (const [i, j] of this.edges) { if (fset && (i === focus || j === focus)) continue; ctx.moveTo(ns[i].x, ns[i].y); ctx.lineTo(ns[j].x, ns[j].y); } ctx.stroke();
    if (fset) { ctx.globalAlpha = 1; ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5 / k; ctx.beginPath(); for (const j of this.adj[focus]) { ctx.moveTo(ns[focus].x, ns[focus].y); ctx.lineTo(ns[j].x, ns[j].y); } ctx.stroke(); }
    for (let i = 0; i < ns.length; i++) { const nd = ns[i], inF = fset && fset.has(i), isM = m && m.has(i), isCur = nd.id === this.center; ctx.globalAlpha = (fset && !inF) || (m && !isM && !inF) ? 0.2 : 1; ctx.fillStyle = isM || isCur ? c.accent : inF ? c.text : c.node; ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2); ctx.fill(); if (isCur) { ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5 / k; ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r + 3, 0, Math.PI * 2); ctx.stroke(); } }
    ctx.restore(); ctx.globalAlpha = 1; ctx.font = '12px ' + c.font; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const cand = [];
    for (let i = 0; i < ns.length; i++) { const nd = ns[i], sx = nd.x * k + this.tx, sy = nd.y * k + this.ty; if (sx < -60 || sx > this.w + 60 || sy < -20 || sy > this.h + 20) continue; const imp = i === focus || (fset && fset.has(i)) || (m && m.has(i)) || nd.id === this.center; if (!imp && (fset || m || k < 0.3)) continue; cand.push({ i, sx, sy, imp: imp ? 1 : 0, deg: nd.deg }); }
    cand.sort((a, b) => (b.imp - a.imp) || (b.deg - a.deg));
    const occ = new Set();
    for (const cd of cand) { const nd = ns[cd.i]; const t = nd.title.length > 28 ? nd.title.slice(0, 27) + '…' : nd.title; const tw = ctx.measureText(t).width, ty = cd.sy + nd.r * k + 13; const x0 = Math.floor((cd.sx - tw / 2) / 40), x1 = Math.floor((cd.sx + tw / 2) / 40); const y0 = Math.floor((ty - 12) / 14), y1 = Math.floor((ty + 3) / 14); let free = true; for (let x = x0; x <= x1 && free; x++) for (let y = y0; y <= y1; y++) if (occ.has((x + 50) * 1000 + y + 50)) { free = false; break; } if (!free && !cd.imp) continue; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) occ.add((x + 50) * 1000 + y + 50); ctx.lineWidth = 3; ctx.strokeStyle = c.bg; ctx.strokeText(t, cd.sx, ty); ctx.fillStyle = cd.imp ? c.text : c.nodeHi; ctx.fillText(t, cd.sx, ty); }
  }
}

class FilesView {
  constructor(app) {
    this.app = app; this.el = $('filesView'); this.body = $('fBody');
    this.query = ''; this.type = ''; this.sort = app.settings.get('filesSort') || 'createdAt'; this.view = app.settings.get('filesView') || 'grid';
    $('fSearch').addEventListener('input', U.debounce(e => { this.query = e.target.value; this.render(); }, 120));
    $('fType').addEventListener('change', e => { this.type = e.target.value; this.render(); });
    $('fSort').addEventListener('change', e => { this.sort = e.target.value; this.app.settings.set('filesSort', this.sort); this.render(); });
    $('fView').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; this.view = b.dataset.v; this.app.settings.set('filesView', this.view); this._syncView(); this.render(); });
    $('fUpload').addEventListener('click', () => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.onchange = async () => { if (!inp.files || !inp.files.length) return; await this.app.files.addFiles(inp.files, null); this.render(); this.app.renderFilesBadge(); Toast.show('Файлы загружены'); }; inp.click(); });
    $('fClose').addEventListener('click', () => this.app.closeFiles());
    this.body.addEventListener('click', e => {
      const item = e.target.closest('[data-id]'); if (!item) return;
      const id = item.dataset.id;
      const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); this.app.confirmDeleteFile(id); return; }
      const dl = e.target.closest('[data-dl]'); if (dl) { e.stopPropagation(); this.app.downloadFile(id); return; }
      const nm = e.target.closest('[data-rename]'); if (nm) { e.stopPropagation(); this.app.renameFileDialog(id); return; }
      this.app.openAttachment(id);
    });
    this.body.addEventListener('contextmenu', e => { const item = e.target.closest('[data-id]'); if (!item) return; e.preventDefault(); this.app.fileContextMenu(item.dataset.id, e.clientX, e.clientY); });
    this._syncView();
  }
  _syncView() { $('fView').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === this.view)); }
  show() { this.el.hidden = false; $('app').classList.add('files-on'); $('railFiles').classList.add('active'); this.render(); }
  close() { this.el.hidden = true; $('app').classList.remove('files-on'); $('railFiles').classList.remove('active'); }
  render() {
    const fs = this.app.files; if (!fs) return;
    let list = fs.list();
    if (this.type) list = list.filter(f => fs.category(f.mimeType, f.name) === this.type);
    if (this.query) { const q = this.query.toLowerCase(); list = list.filter(f => f.name.toLowerCase().includes(q)); }
    if (this.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    else if (this.sort === 'size') list.sort((a, b) => b.size - a.size);
    else list.sort((a, b) => b.createdAt - a.createdAt);
    const st = fs.stats();
    $('fMeta').textContent = `${st.count} файлов · ${U.bytes(st.size)}`;
    if (!list.length) { this.body.innerHTML = `<div class="none" style="padding:40px 16px">Файлов нет.</div>`; return; }
    if (this.view === 'grid') {
      this.body.innerHTML = `<div class="files-grid">${list.map(f => { const cat = fs.category(f.mimeType, f.name); const thumb = cat === 'image' ? `<img src="${fs.url(f.id)}" alt="${U.esc(f.name)}" loading="lazy">` : ic(fs.iconFor(cat)); return `<div class="f-item" data-id="${f.id}" title="${U.esc(f.name)}"><div class="thumb">${thumb}</div><div class="name">${U.esc(f.name)}</div><div class="sub"><span class="tagcat">${cat}</span><span>${U.bytes(f.size)}</span><span>${U.date(f.createdAt)}</span></div></div>`; }).join('')}</div>`;
    } else {
      this.body.innerHTML = `<div class="files-list">${list.map(f => { const cat = fs.category(f.mimeType, f.name); return `<div class="f-row" data-id="${f.id}" title="${U.esc(f.name)}">${ic(fs.iconFor(cat))}<span class="nm">${U.esc(f.name)}</span><span class="sz">${U.bytes(f.size)}</span><span class="dt">${U.date(f.createdAt)}</span><span class="acts" style="display:flex;gap:2px"><button data-dl title="Скачать" style="width:22px;height:22px;border-radius:3px;color:var(--text-3)">${ic('down')}</button><button data-rename title="Переименовать" style="width:22px;height:22px;border-radius:3px;color:var(--text-3)">${ic('edit')}</button><button data-del title="Удалить" style="width:22px;height:22px;border-radius:3px;color:var(--text-3)">${ic('trash')}</button></span></div>`; }).join('')}</div>`;
    }
  }
}

/* ---------- Variable editor (with formula delegation, format, validation) ---------- */
class FormulaEditor {
  constructor(app) { this.app = app; }
  open(def, opts = {}) {
    const app = this.app;
    const isEdit = !!def;
    const initial = def || { name: '', type: 'formula', scope: opts.scope || 'global', formula: '', format: null, validation: null, groupId: null, defaultValue: null, options: {} };
    const groups = app.varEngine.listGroups();
    const wrap = document.createElement('div'); wrap.className = 'formula-editor';
    wrap.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div><label class="lbl">Название</label><input class="input" id="feName" value="${U.esc(initial.name)}"></div>
        <div><label class="lbl">Область</label>
          <select class="input" id="feScope" ${isEdit ? 'disabled' : ''}>
            <option value="local" ${initial.scope === 'local' ? 'selected' : ''}>Локальная</option>
            <option value="global" ${initial.scope === 'global' ? 'selected' : ''}>Глобальная</option>
          </select></div>
      </div>
      <div><label class="lbl">Группа</label>
        <select class="input" id="feGroup"><option value="">Без группы</option>${groups.map(g => `<option value="${g.id}" ${initial.groupId === g.id ? 'selected' : ''}>${U.esc(g.name)}</option>`).join('')}</select>
      </div>
      <div>
        <label class="lbl">Формула</label>
        <textarea class="fval" id="feFormula" placeholder="Например: (Income - Expenses) / Income * 100">${U.esc(initial.formula || '')}</textarea>
        <div style="font-size:11.5px;color:var(--text-3);margin-top:4px;">Функции: SUM, AVG, MIN, MAX, ABS, ROUND, FLOOR, CEIL, SQRT, POW, PERCENT, COUNT, EXISTS</div>
      </div>
      <div class="fhelper">
        <div class="fpanel"><h5>Переменные</h5><div id="feVars"></div></div>
        <div class="fpanel"><h5>Функции</h5><div id="feFuncs"></div></div>
      </div>
      <div class="fpreview">
        <span class="lbl">Синтаксис</span>
        <div id="feSyntax" class="res">—</div>
        <span class="lbl" style="margin-top:6px;display:block">Результат (текущие значения)</span>
        <div id="feResult" class="res">—</div>
        <div id="feError" class="err"></div>
        <div id="feDeps" class="deps"></div>
      </div>
    `;
    const formulaEl = wrap.querySelector('#feFormula');
    const syntaxEl = wrap.querySelector('#feSyntax');
    const resultEl = wrap.querySelector('#feResult');
    const errEl = wrap.querySelector('#feError');
    const depsEl = wrap.querySelector('#feDeps');
    const feVars = wrap.querySelector('#feVars');
    const feFuncs = wrap.querySelector('#feFuncs');

    const noteId = app.editor.id;
    const seen = new Set(); const uniq = [];
    for (const v of [...app.varEngine.listLocal(), ...app.varEngine.listGlobal()]) {
      if (v.id === (def?.id || '')) continue;
      const k = U.normKey(v.name);
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push({ v, kind: v.scope === 'global' ? 'global' : 'local' });
    }
    feVars.innerHTML = uniq.length ? uniq.map(c => `<div class="item" data-insert="${U.esc(c.v.name)}">${ic(c.v.type === 'formula' ? 'formula' : 'vars')}<span class="nm">${U.esc(c.v.name)}</span><span class="sig">${c.kind}</span></div>`).join('') : '<div class="muted" style="font-size:12px">Нет других переменных</div>';
    feFuncs.innerHTML = Object.keys(FormulaEngine.FUNCS).map(fn => `<div class="item" data-func="${fn}">${ic('formula')}<span class="nm">${fn}</span><span class="sig">${FormulaEngine.FUNCS[fn].arity < 0 ? '…' : FormulaEngine.FUNCS[fn].arity}</span></div>`).join('');

    feVars.addEventListener('click', e => { const it = e.target.closest('[data-insert]'); if (!it) return; insertAtCursor(formulaEl, formulaRef(it.dataset.insert)); updatePreview(); });
    feFuncs.addEventListener('click', e => { const it = e.target.closest('[data-func]'); if (!it) return; insertAtCursor(formulaEl, it.dataset.func + '()'); const pos = formulaEl.selectionStart - 1; formulaEl.setSelectionRange(pos, pos); formulaEl.focus(); updatePreview(); });

    let previewTimeout = null;
    const updatePreview = () => {
      clearTimeout(previewTimeout);
      previewTimeout = setTimeout(() => {
        const formula = formulaEl.value;
        // 1) Syntax check — no variable resolution, no division
        const chk = FormulaEngine.check(formula);
        if (chk.ok) { syntaxEl.textContent = '✓ Корректный синтаксис'; syntaxEl.style.color = 'var(--accent)'; }
        else { syntaxEl.textContent = '✗ ' + chk.error; syntaxEl.style.color = 'var(--danger)'; }
        // 2) Try to evaluate with current values, but do not fail on missing values
        const scope = wrap.querySelector('#feScope').value;
        // Same semantics as runtime: scope rules, error propagation, cycle detection (the edited variable is on the stack)
        const res = app.varEngine.previewFormula(formula, scope, noteId, def ? def.id : null);
        if (res.ok) { resultEl.textContent = String(res.value); errEl.textContent = ''; }
        else { resultEl.textContent = '—'; errEl.textContent = res.error; }
        const deps = FormulaEngine.extractDependencies(formula);
        depsEl.innerHTML = deps.length ? deps.map(n => `<span class="dep">${U.esc(n)}</span>`).join('') : '';
      }, 150);
    };
    formulaEl.addEventListener('input', updatePreview);
    wrap.querySelector('#feScope').addEventListener('change', updatePreview);
    updatePreview();

    Modal.open({
      title: isEdit ? 'Редактировать формулу' : 'Новая формула',
      body: wrap, xwide: true,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: isEdit ? 'Сохранить' : 'Создать', kind: 'primary', run: async close => {
          const name = wrap.querySelector('#feName').value.trim();
          const scope = wrap.querySelector('#feScope').value;
          const groupId = wrap.querySelector('#feGroup').value || null;
          const formula = formulaEl.value;
          if (!name) { Toast.error('Введите название'); return; }
          if (!formula.trim()) { Toast.error('Введите формулу'); return; }
          // SYNTAX-only check — this is what we accept as valid
          const chk = FormulaEngine.check(formula);
          if (!chk.ok) { Toast.error('Некорректный синтаксис: ' + chk.error); return; }
          try {
            if (isEdit) await app.varEngine.update(def.id, { name, formula, groupId });
            else await app.varEngine.create({ name, type: 'formula', scope, groupId, formula });
            app.preview.render();
            if (!app.varsView.el.hidden) app.varsView.render();
            close();
          } catch (err) { Toast.error(err.message); }
        } }
      ]
    });
  }
}
function insertAtCursor(ta, text) {
  ta.focus();
  let ok = false;
  try { ok = document.execCommand('insertText', false, text); } catch (e) {}
  if (!ok) { const st = ta.selectionStart; ta.setRangeText(text, st, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
}
// How a variable name must be written inside a formula: bare identifier, or [bracketed] when it has spaces/symbols
function formulaRef(name) {
  const bare = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) && !Object.prototype.hasOwnProperty.call(FormulaEngine.FUNCS, String(name).toUpperCase());
  return bare ? name : `[${name}]`;
}

class VariableEditor {
  constructor(app) { this.app = app; this.formulaEditor = new FormulaEditor(app); }
  openNew(noteId, opts = {}) { this._openForm({ mode: 'create', scope: opts.scope || 'global', noteId }); }
  openEdit(id) { const def = this.app.varEngine.get(id); if (!def) return; if (def.type === 'formula') { this.formulaEditor.open(def); return; } this._openForm({ mode: 'edit', def }); }
  createFromMarkdown(name, noteId) {
    return new Promise(resolve => {
      this._openForm({ mode: 'create', defaultName: name, defaultScope: 'local', noteId, onCreate: (v) => resolve(v), onCancel: () => resolve(null) });
    });
  }
  newGroup() {
    const input = document.createElement('input'); input.className = 'input'; input.placeholder = 'Название группы';
    const wrap = document.createElement('div'); wrap.innerHTML = '<label class="lbl">Название</label>'; wrap.appendChild(input);
    Modal.open({
      title: 'Новая группа переменных', body: wrap,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Создать', kind: 'primary', run: async close => { try { await this.app.varEngine.createGroup(input.value); this.app.varsView.render(); close(); } catch (err) { Toast.error(err.message); } } }
      ]
    });
  }
  _openForm({ mode, def, scope = 'local', noteId, defaultName, defaultScope, onCreate, onCancel }) {
    const app = this.app;
    const isEdit = mode === 'edit';
    const d = def || { name: defaultName || '', type: 'text', scope: defaultScope || scope, options: {}, defaultValue: VAR_TYPES.text.default, format: null, validation: null, formula: '' };
    const groups = app.varEngine.listGroups();
    const form = document.createElement('div');
    form.className = 'var-form';
    form.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    form.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div><label class="lbl">Название</label><input class="input" id="veName" value="${U.esc(d.name)}"></div>
        <div><label class="lbl">Тип</label>
          <select class="input" id="veType" ${isEdit ? 'disabled' : ''}>
            ${Object.entries(VAR_TYPES).map(([k, v]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div><label class="lbl">Область</label>
          <select class="input" id="veScope" ${isEdit ? 'disabled' : ''}>
            <option value="local" ${d.scope === 'local' ? 'selected' : ''}>Локальная</option>
            <option value="global" ${d.scope === 'global' ? 'selected' : ''}>Глобальная</option>
          </select></div>
        <div><label class="lbl">Группа</label>
          <select class="input" id="veGroup"><option value="">Без группы</option>${groups.map(g => `<option value="${g.id}" ${d.groupId === g.id ? 'selected' : ''}>${U.esc(g.name)}</option>`).join('')}</select>
        </div>
      </div>
      <div id="veOptionsWrap"></div>
      <div id="veValidationWrap"></div>
    `;
    const optionsWrap = form.querySelector('#veOptionsWrap');
    const renderOptions = () => {
      const type = form.querySelector('#veType').value;
      if (type === 'select' || type === 'multiselect') {
        const values = Array.isArray(d.options?.values) ? d.options.values.slice() : [];
        optionsWrap.innerHTML = `<label class="lbl">Варианты</label><div class="var-options" id="voList"></div><button class="btn sm" id="voAdd" style="margin-top:6px">+ Добавить</button>`;
        const vl = optionsWrap.querySelector('#voList');
        const rebuild = () => { vl.innerHTML = values.map((v, i) => `<div class="opt"><input class="input" value="${U.esc(v)}" data-i="${i}"><button data-rm="${i}">×</button></div>`).join(''); vl.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { values.splice(+b.dataset.rm, 1); rebuild(); }); vl.querySelectorAll('input[data-i]').forEach(inp => inp.oninput = () => { values[+inp.dataset.i] = inp.value; }); };
        optionsWrap.querySelector('#voAdd').onclick = () => { values.push(''); rebuild(); };
        rebuild();
        optionsWrap._getValues = () => values.filter(v => v.trim());
      } else { optionsWrap.innerHTML = ''; optionsWrap._getValues = () => undefined; }
    };
    const validationWrap = form.querySelector('#veValidationWrap');
    const renderValidation = () => {
      const type = form.querySelector('#veType').value;
      const v = d.validation || {};
      if (type === 'number') validationWrap.innerHTML = `<div style="border:1px solid var(--border);border-radius:var(--r-md);padding:10px;background:var(--surface)"><label class="lbl">Ограничения</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lbl">Мин.</label><input class="input" type="number" id="vvMin" value="${v.min ?? ''}"></div><div><label class="lbl">Макс.</label><input class="input" type="number" id="vvMax" value="${v.max ?? ''}"></div></div><label style="font-size:12px;color:var(--text-2);margin-top:6px;display:block"><input type="checkbox" id="vvInt" ${v.integer ? 'checked' : ''}> Только целое</label></div>`;
      else if (type === 'text') validationWrap.innerHTML = `<div style="border:1px solid var(--border);border-radius:var(--r-md);padding:10px;background:var(--surface)"><label class="lbl">Ограничения</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lbl">Мин. длина</label><input class="input" type="number" id="vvMinLen" value="${v.minLen ?? ''}"></div><div><label class="lbl">Макс. длина</label><input class="input" type="number" id="vvMaxLen" value="${v.maxLen ?? ''}"></div></div><label style="font-size:12px;color:var(--text-2);margin-top:6px;display:block"><input type="checkbox" id="vvRequired" ${v.required ? 'checked' : ''}> Обязательное</label></div>`;
      else if (type === 'date') validationWrap.innerHTML = `<div style="border:1px solid var(--border);border-radius:var(--r-md);padding:10px;background:var(--surface)"><label class="lbl">Ограничения</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lbl">Мин. дата</label><input class="input" type="date" id="vvMinDate" value="${v.minDate || ''}"></div><div><label class="lbl">Макс. дата</label><input class="input" type="date" id="vvMaxDate" value="${v.maxDate || ''}"></div></div></div>`;
      else validationWrap.innerHTML = '';
      validationWrap._get = () => {
        const out = { ...v };
        if (type === 'number') { const mn = validationWrap.querySelector('#vvMin')?.value; if (mn !== '') out.min = Number(mn); else delete out.min; const mx = validationWrap.querySelector('#vvMax')?.value; if (mx !== '') out.max = Number(mx); else delete out.max; out.integer = !!validationWrap.querySelector('#vvInt')?.checked; }
        else if (type === 'text') { const a = validationWrap.querySelector('#vvMinLen')?.value; if (a !== '') out.minLen = Number(a); else delete out.minLen; const b = validationWrap.querySelector('#vvMaxLen')?.value; if (b !== '') out.maxLen = Number(b); else delete out.maxLen; out.required = !!validationWrap.querySelector('#vvRequired')?.checked; }
        else if (type === 'date') { out.minDate = validationWrap.querySelector('#vvMinDate')?.value || undefined; out.maxDate = validationWrap.querySelector('#vvMaxDate')?.value || undefined; }
        return Object.keys(out).length ? out : null;
      };
    };
    form.querySelector('#veType').addEventListener('change', () => {
      if (form.querySelector('#veType').value === 'formula' && !isEdit) { Modal.close(); this.formulaEditor.open(null, { scope: form.querySelector('#veScope').value }); return; }
      renderOptions(); renderValidation();
    });
    renderOptions(); renderValidation();
    const ov = Modal.open({
      title: isEdit ? 'Редактировать переменную' : 'Новая переменная',
      body: form, xwide: true,
      actions: [
        { label: 'Отмена', run: close => { close(); if (onCancel) onCancel(); } },
        { label: isEdit ? 'Сохранить' : 'Создать', kind: 'primary', run: async close => {
          const name = form.querySelector('#veName').value.trim();
          const type = form.querySelector('#veType').value;
          const sc = form.querySelector('#veScope').value;
          const groupId = form.querySelector('#veGroup').value || null;
          const values = optionsWrap._getValues(); const options = values ? { values } : (d.options || {});
          const validation = validationWrap._get ? validationWrap._get() : null;
          if (!name) { Toast.error('Введите название'); return; }
          if (type === 'formula') { Modal.close(); this.formulaEditor.open(isEdit ? d : null, { scope: sc }); return; }
          try {
            if (isEdit) await app.varEngine.update(d.id, { name, type, groupId, options, validation });
            else { const v = await app.varEngine.create({ name, type, scope: sc, groupId, options, validation }); if (sc === 'local' && noteId) await app.varEngine.ensureOnNote(noteId, v.id); if (onCreate) onCreate(v); }
            close(); app.preview.render(); app.panel.schedule();
            if (!app.varsView.el.hidden) app.varsView.render();
          } catch (err) { Toast.error(err.message); }
        } }
      ]
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(ov)) { obs.disconnect(); if (onCancel) onCancel(); } });
    obs.observe(document.body, { childList: true });
  }
}

class VariableManagerV3 {
  constructor(app) {
    this.app = app; this.el = $('varsView'); this.groupsEl = $('vGroups'); this.listEl = $('vList'); this.detailWrap = $('vDetailWrap');
    this.query = ''; this.type = ''; this.scope = ''; this.groupId = ''; this.selId = null;
    this.groupsEl.addEventListener('click', e => { const g = e.target.closest('[data-gid]'); if (!g) return; this.groupId = g.dataset.gid === 'all' ? '' : g.dataset.gid; this.render(); });
    $('vSearch').addEventListener('input', U.debounce(e => { this.query = e.target.value; this.render(); }, 120));
    $('vType').addEventListener('change', e => { this.type = e.target.value; this.render(); });
    $('vScope').addEventListener('change', e => { this.scope = e.target.value; this.render(); });
    $('vNewGroup').addEventListener('click', () => app.varEditor.newGroup());
    $('vNewFormula').addEventListener('click', () => app.varEditor.formulaEditor.open(null, { scope: 'global' }));
    $('vNewVar').addEventListener('click', () => app.varEditor.openNew(null, { scope: 'global' }));
    $('vClose').addEventListener('click', () => this.app.closeVars());
    this.listEl.addEventListener('click', e => {
      const item = e.target.closest('[data-id]'); if (!item) return;
      const id = item.dataset.id;
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'edit') app.varEditor.openEdit(id); else if (act.dataset.act === 'del') this.confirmDelete(id); else if (act.dataset.act === 'dup') this.duplicate(id); return; }
      this.selId = id; this.render();
    });
  }
  show() { this.el.hidden = false; $('app').classList.add('vars-on'); $('railVars').classList.add('active'); $('vType').innerHTML = '<option value="">Все типы</option>' + Object.entries(VAR_TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join(''); this.render(); }
  close() { this.el.hidden = true; $('app').classList.remove('vars-on'); $('railVars').classList.remove('active'); }
  async duplicate(id) { const def = this.app.varEngine.get(id); if (!def) return; try { const copy = await this.app.varEngine.create({ name: def.name + ' (копия)', type: def.type, scope: def.scope, groupId: def.groupId, options: def.options, defaultValue: def.defaultValue, formula: def.formula, format: def.format, validation: def.validation }); Toast.show('Скопировано'); this.render(); this.selId = copy.id; } catch (err) { Toast.error(err.message); } }
  render() {
    const app = this.app; if (!app.varEngine) return;
    const groups = app.varEngine.listGroups();
    this.groupsEl.innerHTML = `<div class="grp${this.groupId === '' ? ' on' : ''}" data-gid="all">${ic('vars')}<span class="nm">Все</span><span class="cnt">${app.varEngine.vars.size}</span></div>`
      + groups.map(g => { const cnt = [...app.varEngine.vars.values()].filter(v => v.groupId === g.id).length; return `<div class="grp${this.groupId === g.id ? ' on' : ''}" data-gid="${g.id}">${ic('folder')}<span class="nm">${U.esc(g.name)}</span><span class="cnt">${cnt}</span></div>`; }).join('');
    let list = [...app.varEngine.vars.values()];
    if (this.groupId) list = list.filter(v => v.groupId === this.groupId);
    if (this.type) list = list.filter(v => v.type === this.type);
    if (this.scope) list = list.filter(v => v.scope === this.scope);
    if (this.query) { const q = this.query.toLowerCase(); list = list.filter(v => v.name.toLowerCase().includes(q)); }
    list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    $('vMeta').textContent = `${list.length} переменных`;
    if (!list.length) { this.listEl.innerHTML = `<div class="none">Переменных нет.</div>`; this.detailWrap.innerHTML = ''; return; }
    this.listEl.innerHTML = list.map(v => {
      const usages = app.varEngine.usedIn(v.id).length;
      const deps = v.type === 'formula' ? app.varEngine.getDependencies(v.id).length : 0;
      const info = app.varEngine.formattedValue(v.id, v.scope === 'local' ? app.editor.id : null);
      const displayValue = v.type === 'formula' ? (info && info.formatted) || '—' : FormatEngine.format(app.varEngine.rawValueFor(v.id, v.scope === 'local' ? app.editor.id : null), v.format, v.type);
      const validation = ValidationEngine.validate(v, v.type === 'formula' ? null : app.varEngine.rawValueFor(v.id, null), { notes: app.notes, resolveVar: () => 0 });
      const statusCls = validation.errors.length ? 'err' : validation.warnings.length ? 'dirty' : 'ok';
      const statusText = validation.errors.length ? 'Ошибка' : validation.warnings.length ? 'Предупр.' : '';
      return `<div class="v-item${this.selId === v.id ? ' sel' : ''}" data-id="${v.id}">
        <span class="nm">${U.esc(v.name)}</span>
        <span class="tp${v.type === 'formula' ? ' formula' : ''}">${VAR_TYPES[v.type]?.label || v.type}</span>
        <span class="scope">${v.scope === 'global' ? 'G' : 'L'}</span>
        <span class="val">${U.esc(displayValue || '')}</span>
        ${deps ? `<span class="scope">ƒ${deps}</span>` : ''}
        <span class="scope">${usages}×</span>
        <span class="status ${statusCls}" title="${U.esc(statusText)}"><i></i></span>
        <span class="acts">
          <button data-act="dup" title="Дублировать">${ic('copy')}</button>
          <button data-act="edit" title="Редактировать">${ic('edit')}</button>
          <button data-act="del" title="Удалить">${ic('trash')}</button>
        </span>
      </div>`;
    }).join('');
    this._renderDetail();
  }
  _renderDetail() {
    const app = this.app;
    this.detailWrap.innerHTML = '';
    if (!this.selId) return;
    const def = app.varEngine.get(this.selId); if (!def) { this.selId = null; return; }
    const noteId = def.scope === 'local' ? (app.editor.id || null) : null;
    const raw = def.type === 'formula' ? null : app.varEngine.rawValueFor(def.id, noteId);
    const computed = def.type === 'formula' ? app.varEngine.valueFor(def.id, noteId) : raw;
    const formatted = FormatEngine.format(computed, def.format, def.type);
    const validation = ValidationEngine.validate(def, raw, { notes: app.notes, resolveVar: () => 0 });
    const used = app.varEngine.usedIn(def.id);
    const depIds = app.varEngine.getDependencyIds(def.id, noteId);
    const dependents = app.depEngine ? app.depEngine.getDependents(def.id) : [];
    const body = document.createElement('div'); body.className = 'vars-detail';
    body.innerHTML = `
      <h3>${U.esc(def.name)}
        <span class="tp${def.type === 'formula' ? ' formula' : ''}" style="font-size:10.5px;padding:1px 5px;border-radius:3px;background:var(--surface-2);color:var(--text-3);font-weight:normal">${VAR_TYPES[def.type]?.label || def.type}</span>
        <span style="font-size:10.5px;padding:1px 5px;border-radius:3px;background:var(--surface-2);color:var(--text-3);font-weight:normal">${def.scope === 'global' ? 'глобальная' : 'локальная'}</span>
      </h3>
      <div class="grid2">
        <span class="k">Значение</span><span class="v">${def.type === 'formula' ? `<code>${U.esc(def.formula)}</code> → <strong>${U.esc(formatted || '—')}</strong>` : U.esc(formatted || '—')}</span>
        <span class="k">Группа</span><span class="v">${def.groupId ? U.esc(app.varEngine.getGroup(def.groupId)?.name || '—') : '—'}</span>
        <span class="k">Использований</span><span class="v">${used.length}</span>
        <span class="k">Зависит от</span><span class="v">${depIds.length ? depIds.map(id => `<span class="dep">${U.esc(app.varEngine.get(id)?.name || '—')}</span>`).join(' ') : '—'}</span>
        <span class="k">Зависимые</span><span class="v">${dependents.length ? dependents.map(id => `<span class="dep">${U.esc(app.varEngine.get(id)?.name || '—')}</span>`).join(' ') : '—'}</span>
      </div>
      ${def.type === 'formula' ? `<div class="formula-box">${U.esc(def.formula)}</div>` : ''}
      ${validation.errors.length ? `<div class="verror">${validation.errors.map(U.esc).join('; ')}</div>` : ''}
      ${validation.warnings.length ? `<div class="vwarn">${validation.warnings.map(U.esc).join('; ')}</div>` : ''}
      ${used.length ? `<div><span class="lbl">Используется в</span><div class="deps">${used.slice(0, 10).map(n => `<span class="dep">${U.esc(n.title)}</span>`).join('')}${used.length > 10 ? `<span class="dep">+${used.length - 10}</span>` : ''}</div></div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
        <button class="btn sm" data-edit>Редактировать</button>
        ${def.type !== 'formula' ? `<button class="btn sm" data-setvalue>Установить значение</button>` : `<button class="btn sm" data-editformula>Изменить формулу</button>`}
      </div>
    `;
    body.querySelector('[data-edit]').onclick = () => app.varEditor.openEdit(def.id);
    body.querySelector('[data-editformula]')?.addEventListener('click', () => app.varEditor.formulaEditor.open(def));
    body.querySelector('[data-setvalue]')?.addEventListener('click', () => { if (!app.editor.id && def.scope === 'local') { Toast.warn('Откройте заметку'); return; } app.varPop.openFor(def.name, body.getBoundingClientRect()); });
    this.detailWrap.appendChild(body);
  }
  confirmDelete(id) {
    const app = this.app; const def = app.varEngine.get(id); if (!def) return;
    const used = app.varEngine.usedIn(id);
    const dependents = app.depEngine ? app.depEngine.getDependents(id) : [];
    const body = document.createElement('div');
    body.innerHTML = `<p>Удалить переменную <strong>${U.esc(def.name)}</strong>?</p>
      ${used.length ? `<p>Используется в ${used.length} заметках.</p>` : ''}
      ${dependents.length ? `<p>На неё ссылаются формулы: ${dependents.map(d => `<strong>${U.esc(app.varEngine.get(d)?.name || d)}</strong>`).join(', ')} — станут недействительными.</p>` : ''}`;
    Modal.open({
      title: 'Удаление переменной', body,
      actions: [
        { label: 'Отмена', run: close => close() },
        { label: 'Удалить', kind: 'danger', run: async close => { try { await app.varEngine.remove(id); this.selId = null; app.preview.render(); app.panel.schedule(); this.render(); close(); Toast.show('Переменная удалена'); } catch (err) { Toast.error(err.message); } } }
      ]
    });
  }
}

