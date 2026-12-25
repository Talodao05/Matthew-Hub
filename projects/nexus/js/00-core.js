"use strict";

/* ==========================================================================
   NEXUS — V3.1 + Bugfix + Rich Text
   - FormulaEngine: separated parse/evaluate phases (no zero-substitution in syntax check)
   - Context menu restored everywhere intended
   - Rich text formatting: **bold** *italic* <u>?</u> → underline via __ __, ~~strike~~, ==hl==,
     {red|text} {#hex|text} for fg color, {bg:red|text} for bg color
   ========================================================================== */

const $ = id => document.getElementById(id);
const DRAFT_KEY = 'nexus_draft';
const isMobile = () => window.matchMedia('(max-width: 820px)').matches;

const ICONS = {
  plus: ['M12 5v14', 'M5 12h14'],
  folder: ['M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2.5h7.5A1.5 1.5 0 0 1 21 10v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z'],
  file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5'],
  search: ['M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14z', 'M20 20l-4-4'],
  settings: ['M4 7h10', 'M18 7h2', 'M4 17h2', 'M10 17h10', 'M14 5v4', 'M8 15v4'],
  star: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z'],
  pin: ['M9 3h6l-1 6 3 3H7l3-3z', 'M12 12v9'],
  trash: ['M4 7h16', 'M9.5 7V4.5h5V7', 'M6.5 7l1 13h9l1-13'],
  copy: ['M8.5 8.5h11v11h-11z', 'M5.5 15.5v-11h11'],
  edit: ['M4 20h4L19 9l-4-4L4 16z'],
  down: ['M12 4v11', 'M7 10.5l5 5 5-5', 'M5 20h14'],
  up: ['M12 20V9', 'M7 13.5l5-5 5 5', 'M5 4h14'],
  link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  unlink: ['M9 15l-2 2a4 4 0 0 1-5.7-5.7l2-2', 'M15 9l2-2a4 4 0 0 1 5.7 5.7l-2 2', 'M3 3l18 18'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  sidebar: ['M3.5 4.5h17v15h-17z', 'M9.5 4.5v15'],
  panel: ['M3.5 4.5h17v15h-17z', 'M14.5 4.5v15'],
  chevron: ['M9 6l6 6-6 6'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  sort: ['M7 5v14', 'M4 16l3 3 3-3', 'M17 19V5', 'M14 8l3-3 3 3'],
  graph: ['M4 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', 'M16 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', 'M10 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', 'M7.6 8.6L10.6 16.4', 'M17.8 7.6L13.6 16.4', 'M8 6.6L16 6.2'],
  history: ['M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0', 'M12 7.5V12l3 2'],
  image: ['M3.5 4.5h17v15h-17z', 'M3.5 16l5-5 4 4 3-3 5 5'],
  audio: ['M9 17a2 2 0 1 0 4 0V7l7-2v10'],
  video: ['M3.5 6.5h12v11h-12z', 'M15.5 10l5-3v10l-5-3'],
  doc: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M8 13h8', 'M8 17h6'],
  external: ['M14 4h6v6', 'M20 4L10 14', 'M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4'],
  vars: ['M5 6c0 3 14 3 14 0', 'M5 12c0 3 14 3 14 0', 'M5 18c0 3 14 3 14 0', 'M5 6v12'],
  tag: ['M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9z', 'M7.5 7.5h.01'],
  calendar: ['M4 6h16v14H4z', 'M8 3v4', 'M16 3v4'],
  hash: ['M4 9h16', 'M4 15h16', 'M10 3L8 21', 'M16 3l-2 18'],
  type: ['M4 6V4h16v2', 'M9 4h6', 'M12 4v16', 'M9 20h6'],
  formula: ['M4 4h8', 'M8 4v16', 'M14 4l6 16', 'M20 4l-6 16'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  bold: ['M6 4h7a4 4 0 0 1 0 8H6z', 'M6 12h8a4 4 0 0 1 0 8H6z'],
  italic: ['M10 4h4', 'M14 4L10 20', 'M10 20H6'],
  underline: ['M6 4v8a6 6 0 0 0 12 0V4', 'M5 20h14'],
  strike: ['M5 12h14', 'M8 7a4 4 0 0 1 8 0', 'M16 17a4 4 0 0 1-8 0'],
  heading: ['M6 5v14', 'M18 5v14', 'M6 12h12'],
  palette: ['M12 3a9 9 0 1 0 0 18', 'M12 3a9 9 0 1 1 0 18', 'M8 9h.01', 'M16 9h.01', 'M9 15c1.5-2 4.5-2 6 0'],
  highlighter: ['M4 20h6', 'M9 20l-4-4 8-8 4 4-8 8z', 'M14 6l4 4'],
  clear: ['M4 4l16 16', 'M9 4h7l4 4-5 5', 'M10 14l-2 2', 'M4 20h8'],
  bg: ['M4 4h16v16H4z', 'M8 8h8v8H8z']
};
const HISTORY = { gap: 300000, max: 30 };
function ic(name) {
  const p = ICONS[name] || [];
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p.map(d => `<path d="${d}"/>`).join('')}</svg>`;
}

const U = {
  uid() { return 'n_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10); },
  now() { return Date.now(); },
  num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; },
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  normKey(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); },
  debounce(fn, ms) { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.cancel = () => clearTimeout(t); return d; },
  safeUrl(url) {
    const s = String(url || '').replace(/[\u0000-\u0020\u007F]/g, '');
    if (!s) return false;
    const m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
    if (!m) return true;
    return ['http', 'https', 'mailto'].includes(m[1].toLowerCase());
  },
  safeColor(c) {
    return /^#[0-9a-f]{3,8}$/i.test(c) || /^[a-z]{3,20}$/i.test(c);
  },
  date(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
      d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  },
  dateShort(iso) {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return iso;
    return `${m[3]}.${m[2]}.${m[1]}`;
  },
  words(t) { const m = String(t || '').match(/\S+/g); return m ? m.length : 0; },
  bytes(n) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0, x = n;
    while (x >= 1024 && i < u.length - 1) { x /= 1024; i++; }
    return (i === 0 ? x : x.toFixed(1)) + ' ' + u[i];
  },
  download(name, content, mime) {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => a.remove(), 200); setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  frontmatter(text) {
    const s = String(text || '');
    const m = /^---\n([\s\S]*?)\n---(?=\n|$)/.exec(s.replace(/\r\n?/g, '\n'));
    if (!m) return { meta: null, body: s };
    const clean = v => v.replace(/^(["'])(.*)\1$/, '$2');
    const meta = {}; let key = null;
    for (const line of m[1].split('\n')) {
      const li = /^\s+-\s+(.*)$/.exec(line);
      if (li && key && Array.isArray(meta[key])) { meta[key].push(clean(li[1].trim())); continue; }
      const kv = /^([\w.-]+)\s*:\s*(.*)$/.exec(line);
      if (!kv) continue;
      key = kv[1];
      const v = kv[2].trim();
      meta[key] = v === '' ? [] : clean(v);
    }
    return { meta, body: s.replace(/\r\n?/g, '\n').slice(m[0].length) };
  }
};
function hl(text, q) {
  const s = String(text);
  if (!q) return U.esc(s);
  const i = s.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return U.esc(s);
  return U.esc(s.slice(0, i)) + '<mark>' + U.esc(s.slice(i, i + q.length)) + '</mark>' + U.esc(s.slice(i + q.length));
}

const Toast = {
  show(msg, type = 'info', ms = 2600) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms);
  },
  error(m) { this.show(m, 'error', 4800); },
  warn(m) { this.show(m, 'warn', 4200); }
};

class VariableEventBus {
  constructor() { this.listeners = new Map(); }
  on(evt, fn) {
    if (!this.listeners.has(evt)) this.listeners.set(evt, new Set());
    this.listeners.get(evt).add(fn);
    return () => this.off(evt, fn);
  }
  off(evt, fn) { this.listeners.get(evt)?.delete(fn); }
  emit(evt, payload) {
    const set = this.listeners.get(evt);
    if (!set) return;
    for (const fn of set) { try { fn(payload); } catch (e) { console.error('listener', e); } }
  }
}

