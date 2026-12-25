"use strict";

/* ---------- Markdown parser + Rich Text core (V3.2) ----------
   One inline parser (RT.parseInline) is shared by the Preview renderer and by the format toolbar:
   - Pass 1 (scanner) splits a line into opaque ATOMS (inline code, [[wikilink]], ![[embed]], {{variable}},
     [text](url), #tag) and DELIMITERS (* ** __ ~~ == ++, {color| {bg:color| and the closing }).
   - Pass 2 (delimiter stack, CommonMark-style) pairs delimiters into nested format nodes with SOURCE OFFSETS.
   - Rendering walks the tree and escapes every text node exactly once; atoms are rendered by their own handlers,
     so nothing is processed twice and no user text ever reaches the HTML unescaped.
   Order of recognition at each position: inline code → ![[embed]] → [[wikilink]] → {{variable}} → [link](url) →
   {color|…} opener → #tag → emphasis delimiters → plain text.
   Legacy: `__x__` is underline by default (current behaviour of the app); RT.config.underscore = 'bold' switches it
   to classic Markdown bold. The toolbar always writes the unambiguous `++x++` for underline. */
const tagRe = () => /(^|[\s(])#([\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*)/gmu;
const varTokenRe = /\{\{\s*([^{}\n]{1,80}?)\s*\}\}/g;
const RT_COLORS = ['red','orange','yellow','green','cyan','blue','purple','pink','gray','white'];
const RT_PRESETS = {
  red: '#E6A0A0', orange: '#E8B888', yellow: '#E8D28A', green: '#A8CBB4',
  cyan: '#9FCAD4', blue: '#A0B8E6', purple: '#C8A8D4', pink: '#E0A8C4',
  gray: '#A5ADB5', white: '#E6E8EA'
};
/* Accepts: preset names, #rgb, #rgba, #rrggbb, #rrggbbaa. Returns normalized lowercase #rrggbb / #rrggbbaa or null. */
function rtColor(c) {
  const s = String(c == null ? '' : c).trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(RT_PRESETS, s)) return RT_PRESETS[s].toLowerCase();
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (!m) return null;
  let h = m[1];
  if (h.length <= 4) h = h.split('').map(ch => ch + ch).join('');
  return '#' + h;
}

const MD = {
  stripCode(s) { return String(s || '').replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '').replace(/`[^`\n]+`/g, ''); },
  links(md) {
    const out = [], seen = new Set();
    const re = /\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]/g;
    const s = MD.stripCode(md); let m;
    while ((m = re.exec(s))) { const t = m[1].trim(); const k = U.normKey(t); if (t && !seen.has(k)) { seen.add(k); out.push(t); } }
    return out;
  },
  tags(md) {
    const set = new Set(); const re = tagRe();
    const s = MD.stripCode(md); let m;
    while ((m = re.exec(s))) set.add(m[2].toLowerCase());
    return [...set];
  },
  variables(md) {
    const out = [], seen = new Set();
    const s = MD.stripCode(md);
    const re = new RegExp(varTokenRe.source, 'gu'); let m;
    while ((m = re.exec(s))) { const name = m[1].trim(); if (name && !seen.has(name.toLowerCase())) { seen.add(name.toLowerCase()); out.push(name); } }
    return out;
  },
  toggleTask(md, idx) {
    const lines = String(md || '').split('\n');
    const m = /^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/.exec(lines[idx] || '');
    if (!m) return md;
    lines[idx] = m[1] + (/x/i.test(m[2]) ? ' ' : 'x') + m[3];
    return lines.join('\n');
  }
};

const RT = (() => {
  const config = { underscore: 'underline' };
  const isWs = ch => /\s/.test(ch);
  const isWord = ch => /[\p{L}\p{N}]/u.test(ch);
  const RE = {
    embed: /!\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/y,
    wl: /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/y,
    varT: /\{\{\s*([^{}\n]{1,80}?)\s*\}\}/y,
    link: /\[([^\]\n]+)\]\(([^)\s]+)\)/y,
    cbg: /\{bg:\s*([#a-zA-Z0-9]+)\s*\|/y,
    col: /\{([#a-zA-Z0-9]+)\|/y,
    tag: /#([\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*)/uy
  };
  const sticky = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

  /* ---------- colors ---------- */
  const SURFACE = { r: 20, g: 24, b: 28 };
  function rgbaOf(hex) {
    const h = hex.slice(1);
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? Math.round(parseInt(h.slice(6, 8), 16) / 255 * 100) / 100 : 1, hasA: h.length === 8 };
  }
  function lum(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  const css = (c, a) => `rgba(${c.r},${c.g},${c.b},${a})`;
  function colorSpan(kind, tok, inner) {
    const hex = rtColor(tok);
    if (!hex) return inner;
    const c = rgbaOf(hex);
    if (kind === 'color') {
      const cls = 'rt-color' + (lum(c) < 0.1 ? ' rt-dark' : '');
      return `<span class="${cls}" style="color:${c.hasA ? css(c, c.a) : hex}">${inner}</span>`;
    }
    const a = c.hasA ? c.a : 0.22;
    const mix = { r: c.r * a + SURFACE.r * (1 - a), g: c.g * a + SURFACE.g * (1 - a), b: c.b * a + SURFACE.b * (1 - a) };
    const cls = 'rt-bg' + (lum(mix) > 0.4 ? ' rt-bglight' : '');
    return `<span class="${cls}" style="background-color:${css(c, a)}">${inner}</span>`;
  }

  /* ---------- scanner + delimiter stack ---------- */
  const FMT_OF = { '~': 'del', '=': 'mark', '+': 'ul' };
  function fmtName(ch, use) {
    if (ch === '*') return use === 2 ? 'strong' : 'em';
    if (ch === '_') return config.underscore === 'bold' ? 'strong' : 'ul';
    return FMT_OF[ch];
  }
  function parseInline(src, opt = {}) {
    src = String(src);
    const n = src.length, items = [];
    const inLink = !!opt.inLink;
    let text = null, openCol = 0, i = 0;
    const addText = (s, e) => { if (text && text.e === s) text.e = e; else { text = { t: 'text', s, e }; items.push(text); } };
    const push = it => { text = null; items.push(it); };
    while (i < n) {
      const c = src[i]; let m;
      if (c === '`') {
        let j = i; while (j < n && src[j] === '`') j++;
        const run = j - i;
        const re = new RegExp('(?<!`)`{' + run + '}(?!`)', 'g'); re.lastIndex = j;
        const f = re.exec(src);
        if (f && f.index > j) { push({ t: 'atom', k: 'code', s: i, e: f.index + run, cs: j, ce: f.index }); i = f.index + run; }
        else { addText(i, j); i = j; }
        continue;
      }
      if (c === '!' && src[i + 1] === '[' && src[i + 2] === '[' && !inLink && (m = sticky(RE.embed, src, i)) && m[1].trim()) {
        push({ t: 'atom', k: 'embed', s: i, e: i + m[0].length, name: m[1].trim(), alias: m[2] }); i += m[0].length; continue;
      }
      if (c === '[') {
        if (!inLink && src[i + 1] === '[' && (m = sticky(RE.wl, src, i)) && m[1].trim()) {
          push({ t: 'atom', k: 'wl', s: i, e: i + m[0].length, target: m[1].trim(), alias: m[2] }); i += m[0].length; continue;
        }
        if (!inLink && (m = sticky(RE.link, src, i))) {
          push({ t: 'atom', k: 'link', s: i, e: i + m[0].length, label: m[1], url: m[2] }); i += m[0].length; continue;
        }
        addText(i, i + 1); i++; continue;
      }
      if (c === '{') {
        if (src[i + 1] === '{' && (m = sticky(RE.varT, src, i)) && m[1].trim()) {
          push({ t: 'atom', k: 'var', s: i, e: i + m[0].length, name: m[1].trim() }); i += m[0].length; continue;
        }
        if ((m = sticky(RE.cbg, src, i)) && rtColor(m[1])) {
          push({ t: 'delim', ch: '{', kind: 'bg', tok: m[1], count: 1, orig: 1, s: i, e: i + m[0].length, canOpen: true, canClose: false }); openCol++; i += m[0].length; continue;
        }
        if ((m = sticky(RE.col, src, i)) && rtColor(m[1])) {
          push({ t: 'delim', ch: '{', kind: 'color', tok: m[1], count: 1, orig: 1, s: i, e: i + m[0].length, canOpen: true, canClose: false }); openCol++; i += m[0].length; continue;
        }
        addText(i, i + 1); i++; continue;
      }
      if (c === '}') {
        if (openCol > 0) { push({ t: 'delim', ch: '}', count: 1, orig: 1, s: i, e: i + 1, canOpen: false, canClose: true }); }
        else addText(i, i + 1);
        i++; continue;
      }
      if (c === '#' && !inLink && (i === 0 || /[\s(]/.test(src[i - 1])) && (m = sticky(RE.tag, src, i))) {
        push({ t: 'atom', k: 'tag', s: i, e: i + m[0].length, tag: m[1] }); i += m[0].length; continue;
      }
      if (c === '*' || c === '_' || c === '~' || c === '=' || c === '+') {
        let j = i; while (j < n && src[j] === c) j++;
        const run = j - i;
        if (c !== '*' && run < 2) { addText(i, j); i = j; continue; }
        const prev = i > 0 ? src[i - 1] : ' ', next = j < n ? src[j] : ' ';
        let canOpen = !isWs(next), canClose = !isWs(prev);
        if (c === '*' && run === 1) { canOpen = canOpen && !isWord(prev); canClose = canClose && !isWord(next); }
        if (!canOpen && !canClose) { addText(i, j); i = j; continue; }
        push({ t: 'delim', ch: c, count: run, orig: run, s: i, e: j, canOpen, canClose }); i = j; continue;
      }
      addText(i, i + 1); i++;
    }
    processDelims(items);
    return finalize(items);
  }
  function processDelims(items) {
    let ci = 0;
    while (ci < items.length) {
      const c = items[ci];
      if (c.t !== 'delim' || !c.canClose || c.count <= 0 || c.ch === '{') { ci++; continue; }
      let oi = -1, use = 0;
      for (let k = ci - 1; k >= 0; k--) {
        const o = items[k];
        if (o.t !== 'delim' || o.count <= 0 || !o.canOpen) continue;
        if (c.ch === '}') { if (o.ch === '{') { oi = k; use = 1; break; } continue; }
        if (o.ch !== c.ch) continue;
        if (c.ch === '*') {
          if ((o.canClose || c.canOpen) && (o.orig + c.orig) % 3 === 0 && !(o.orig % 3 === 0 && c.orig % 3 === 0)) continue;
          use = (o.count >= 2 && c.count >= 2) ? 2 : 1;
        } else { if (o.count < 2 || c.count < 2) continue; use = 2; }
        oi = k; break;
      }
      if (oi < 0) { ci++; continue; }
      const o = items[oi];
      const kids = items.slice(oi + 1, ci);
      let node;
      if (c.ch === '}') {
        node = { t: 'fmt', f: o.kind, tok: o.tok, s: o.s, e: c.e, os: o.s, oe: o.e, cs: c.s, ce: c.e, children: kids };
        items.splice(oi + 1, ci - oi, node);   // replaces kids + closer
        items.splice(oi, 1);                   // removes opener
        ci = oi + 1; continue;
      }
      const os = o.e - use;
      node = { t: 'fmt', f: fmtName(c.ch, use), s: os, e: c.s + use, os, oe: o.e, cs: c.s, ce: c.s + use, children: kids };
      o.e -= use; o.count -= use; c.s += use; c.count -= use;
      items.splice(oi + 1, ci - oi - 1, node);
      let nodeIdx = oi + 1, cidx = oi + 2;
      if (c.count <= 0) items.splice(cidx, 1);
      if (o.count <= 0) { items.splice(oi, 1); nodeIdx--; cidx--; }
      ci = c.count > 0 ? cidx : nodeIdx + 1;
    }
  }
  function finalize(items) {
    const out = [];
    const addText = (s, e) => { const p = out[out.length - 1]; if (p && p.t === 'text' && p.e === s) p.e = e; else out.push({ t: 'text', s, e }); };
    for (const it of items) {
      if (it.t === 'delim') { if (it.e > it.s) addText(it.s, it.e); }
      else if (it.t === 'text') { if (it.e > it.s) addText(it.s, it.e); }
      else if (it.t === 'fmt') { it.children = finalize(it.children); out.push(it); }
      else out.push(it);
    }
    return out;
  }

  /* ---------- rendering ---------- */
  function renderAtom(a, src, R) {
    switch (a.k) {
      case 'code': return `<code>${U.esc(src.slice(a.cs, a.ce))}</code>`;
      case 'embed': {
        const att = R.resolveAttach(a.name);
        if (!att) return `<span class="wl missing">${U.esc(a.alias || a.name)}</span>`;
        const label = a.alias || att.name; const sz = U.bytes(att.size);
        if (att.category === 'image') return `<figure class="attach" data-attach="${U.esc(att.id)}"><img src="${U.esc(att.url)}" alt="${U.esc(att.name)}" loading="lazy"><figcaption class="att-head">${ic('image')}<span class="nm">${U.esc(label)}</span><span class="sz">${sz}</span></figcaption></figure>`;
        return `<div class="attach" data-attach="${U.esc(att.id)}"><div class="att-head">${ic(att.category === 'audio' ? 'audio' : att.category === 'video' ? 'video' : att.category === 'document' ? 'doc' : 'file')}<span class="nm">${U.esc(label)}</span><span class="sz">${U.esc(String(att.mimeType || '').split('/')[1] || '')} · ${sz}</span></div></div>`;
      }
      case 'wl': {
        const att = R.resolveAttach(a.target);
        if (att) return `<span class="wl" data-attach="${U.esc(att.id)}">${U.esc(a.alias || att.name)}</span>`;
        const ok = R.resolve(a.target);
        return `<span class="wl${ok ? '' : ' missing'}" data-wl="${U.esc(a.target)}">${U.esc(a.alias || a.target)}</span>`;
      }
      case 'link': {
        const inner = renderInline(a.label, R, { inLink: true });
        if (!U.safeUrl(a.url)) return inner;
        return `<a href="${U.esc(a.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
      }
      case 'var': {
        const found = R.resolveVar(a.name);
        if (!found) return `<span class="var-token missing" data-var="${U.esc(a.name)}" title="Переменная не определена">?{{${U.esc(a.name)}}}</span>`;
        const { def, formatted, error } = found;
        const isFormula = def.type === 'formula';
        const empty = formatted === '' || formatted == null;
        let cls = 'var-token';
        if (error) cls += ' err'; else if (empty) cls += ' empty';
        if (isFormula) cls += ' formula';
        const label = error ? formatted : (empty ? a.name : formatted);
        return `<span class="${cls}" data-var="${U.esc(a.name)}" data-vid="${U.esc(def.id)}" title="${U.esc(isFormula ? 'ƒ ' + def.formula : def.type)}">${U.esc(label)}</span>`;
      }
      case 'tag': return `<span class="tag" data-tag="${U.esc(a.tag.toLowerCase())}">#${U.esc(a.tag)}</span>`;
    }
    return '';
  }
  function renderNodes(nodes, src, R) {
    let h = '';
    for (const n of nodes) {
      if (n.t === 'text') h += U.esc(src.slice(n.s, n.e));
      else if (n.t === 'atom') h += renderAtom(n, src, R);
      else if (n.t === 'fmt') {
        const inner = renderNodes(n.children, src, R);
        switch (n.f) {
          case 'strong': h += `<strong>${inner}</strong>`; break;
          case 'em': h += `<em>${inner}</em>`; break;
          case 'del': h += `<del>${inner}</del>`; break;
          case 'ul': h += `<u>${inner}</u>`; break;
          case 'mark': h += `<mark class="rt-bg" style="background-color:var(--warn-soft);color:var(--text)">${inner}</mark>`; break;
          case 'color': case 'bg': h += colorSpan(n.f, n.tok, inner); break;
          default: h += inner;
        }
      }
    }
    return h;
  }
  function renderInline(src, R, opt) { return renderNodes(parseInline(src, opt), String(src), R); }

  /* ---------- table cells (pipes inside atoms and colour openers do not split) ---------- */
  function cellRanges(line) {
    const n = line.length, cuts = [];
    let i = 0;
    while (i < n) {
      const c = line[i];
      if (c === '`') { let j = i; while (j < n && line[j] === '`') j++; const k = line.indexOf('`'.repeat(j - i), j); i = k > j ? k + (j - i) : j; continue; }
      if (c === '[' && line[i + 1] === '[') { const k = line.indexOf(']]', i + 2); if (k > 0 && line.slice(i, k).indexOf('\n') < 0) { i = k + 2; continue; } }
      if (c === '!' && line[i + 1] === '[' && line[i + 2] === '[') { const k = line.indexOf(']]', i + 3); if (k > 0) { i = k + 2; continue; } }
      if (c === '{') {
        if (line[i + 1] === '{') { const k = line.indexOf('}}', i + 2); if (k > 0) { i = k + 2; continue; } }
        let m = sticky(RE.cbg, line, i) || sticky(RE.col, line, i);
        if (m) { i += m[0].length; continue; }
      }
      if (c === '|') cuts.push(i);
      i++;
    }
    const bounds = []; let st = 0;
    for (const k of cuts) { bounds.push([st, k]); st = k + 1; }
    bounds.push([st, n]);
    if (bounds.length && !line.slice(bounds[0][0], bounds[0][1]).trim() && cuts.length) bounds.shift();
    if (bounds.length > 1 && !line.slice(bounds[bounds.length - 1][0], bounds[bounds.length - 1][1]).trim()) bounds.pop();
    return bounds.map(([a, b]) => { while (a < b && isWs(line[a])) a++; while (b > a && isWs(line[b - 1])) b--; return { s: a, e: b }; });
  }

  /* ---------- leaves: flat (text|atom) pieces with their format set ---------- */
  const ATTR = { strong: 'b', em: 'i', del: 's', mark: 'h', ul: 'u' };
  function flatten(nodes, src, fmt, out) {
    for (const n of nodes) {
      if (n.t === 'text') { if (n.e > n.s) out.push({ k: 'text', s: n.s, e: n.e, fmt: { ...fmt } }); }
      else if (n.t === 'atom') out.push({ k: 'atom', s: n.s, e: n.e, fmt: { ...fmt } });
      else if (n.t === 'fmt') {
        const f2 = { ...fmt };
        if (n.f === 'color') f2.c = n.tok; else if (n.f === 'bg') f2.g = n.tok; else f2[ATTR[n.f]] = true;
        flatten(n.children, src, f2, out);
      }
    }
    return out;
  }
  const ORDER = ['g', 'c', 'h', 's', 'u', 'b', 'i'];
  const OPEN = { g: t => `{bg:${t}|`, c: t => `{${t}|`, h: () => '==', s: () => '~~', u: () => '++', b: () => '**', i: () => '*' };
  const CLOSE = { g: () => '}', c: () => '}', h: () => '==', s: () => '~~', u: () => '++', b: () => '**', i: () => '*' };
  const fmtList = f => { const o = []; for (const k of ORDER) if (f[k]) o.push(k === 'c' || k === 'g' ? k + ':' + f[k] : k); return o; };
  const openOf = e => { const k = e[0]; return OPEN[k](e.slice(2)); };
  const closeOf = e => CLOSE[e[0]]();
  function serialize(leaves, u) {
    let out = ''; const stack = [], pieces = [];
    for (const L of leaves) {
      const want = fmtList(L.fmt);
      let k = 0; while (k < stack.length && k < want.length && stack[k] === want[k]) k++;
      while (stack.length > k) out += closeOf(stack.pop());
      for (let j = k; j < want.length; j++) { out += openOf(want[j]); stack.push(want[j]); }
      pieces.push({ s: L.s, e: L.e, outS: out.length });
      out += u.slice(L.s, L.e);
    }
    while (stack.length) out += closeOf(stack.pop());
    return { out, pieces };
  }
  const fmtKey = f => fmtList(f).join(',');
  // Normalised comparison model: char-level for text, whole-token for atoms.
  function model(leaves, u) {
    const arr = [];
    for (const L of leaves) {
      const key = fmtKey(L.fmt);
      if (L.k === 'atom') arr.push(key + '\u0001A\u0001' + u.slice(L.s, L.e));
      else for (const ch of u.slice(L.s, L.e)) arr.push(key + '\u0001' + ch);
    }
    return arr.join('\u0002');
  }
  function splitAt(leaves, pos) {
    for (let i = 0; i < leaves.length; i++) {
      const L = leaves[i];
      if (L.k === 'text' && pos > L.s && pos < L.e) { leaves.splice(i, 1, { ...L, e: pos, fmt: { ...L.fmt } }, { ...L, s: pos, fmt: { ...L.fmt } }); return; }
    }
  }
  const sameFmt = (a, b) => fmtKey(a) === fmtKey(b);
  function intersect(a, b) { const o = {}; for (const k of ORDER) if (a[k] && a[k] === b[k]) o[k] = a[k]; return o; }
  // Whitespace at the edge of a formatted run must stay outside the markers (`** x**` would not parse).
  function normalizeWs(leaves, u) {
    const res = [];
    for (const L of leaves) {
      if (L.k === 'atom') { res.push(L); continue; }
      const t = u.slice(L.s, L.e);
      const lead = /^\s*/.exec(t)[0].length, trail = t.length === lead ? 0 : /\s*$/.exec(t)[0].length;
      if (lead) res.push({ ...L, e: L.s + lead, fmt: { ...L.fmt }, ws: true });
      if (lead + trail < t.length) res.push({ ...L, s: L.s + lead, e: L.e - trail, fmt: { ...L.fmt } });
      if (trail) res.push({ ...L, s: L.e - trail, fmt: { ...L.fmt }, ws: true });
    }
    for (let i = 0; i < res.length; i++) {
      if (!res[i].ws) continue;
      let p = i - 1; while (p >= 0 && res[p].ws) p--;
      let q = i + 1; while (q < res.length && res[q].ws) q++;
      res[i].fmt = (p >= 0 && q < res.length) ? intersect(res[p].fmt, res[q].fmt) : {};
    }
    return res;
  }
  const isCoreSel = (L, u) => L.k === 'atom' || /\S/.test(u.slice(L.s, L.e));

  /* Apply op to [a,b) inside the unit string u. Returns {text, a, b} (new text and new selection), {skip} or {error}. */
  function formatUnit(u, a, b, op) {
    let leaves = flatten(parseInline(u), u, {}, []);
    for (const L of leaves) if (L.k === 'atom') { if (a > L.s && a < L.e) a = L.s; if (b > L.s && b < L.e) b = L.e; }
    while (a < b && isWs(u[a])) a++;
    while (b > a && isWs(u[b - 1])) b--;
    if (a >= b) return { skip: true };
    splitAt(leaves, a); splitAt(leaves, b);
    const sel = leaves.filter(L => L.s >= a && L.e <= b);
    const cores = sel.filter(L => isCoreSel(L, u));
    if (!cores.length) return { skip: true };
    if (op.type === 'toggle') {
      const all = cores.every(L => L.fmt[op.attr]);
      for (const L of sel) { if (all) delete L.fmt[op.attr]; else L.fmt[op.attr] = true; }
    } else if (op.type === 'set') {
      const tok = op.tok;
      const all = cores.every(L => L.fmt[op.attr] && rtColor(L.fmt[op.attr]) === rtColor(tok));
      for (const L of sel) { if (!tok || all) delete L.fmt[op.attr]; else L.fmt[op.attr] = tok; }
    } else if (op.type === 'clear') {
      for (const L of sel) L.fmt = {};
    } else return { error: 'op' };
    leaves = normalizeWs(leaves, u);
    const { out, pieces } = serialize(leaves, u);
    // verification: re-parse and compare with the intended model
    const back = flatten(parseInline(out), out, {}, []);
    if (model(back, out) !== model(leaves, u)) return { error: 'verify' };
    const startPiece = pieces.find(p => p.e > a && p.s >= a) || pieces.find(p => p.s <= a && p.e > a);
    let na = startPiece ? startPiece.outS + Math.max(0, a - startPiece.s) : out.length;
    let nb = na;
    for (let i = pieces.length - 1; i >= 0; i--) { const p = pieces[i]; if (p.s < b) { nb = p.outS + Math.min(b, p.e) - p.s; break; } }
    return { text: out, a: na, b: Math.max(na, nb) };
  }
  /* What formatting do all selected characters share? */
  function inspectUnit(u, a, b) {
    const leaves = flatten(parseInline(u), u, {}, []);
    const sel = leaves.filter(L => L.e > a && L.s < b && isCoreSel(L, u));
    if (!sel.length) return {};
    const res = {};
    for (const k of ORDER) { const v = sel[0].fmt[k]; if (v && sel.every(L => L.fmt[k] === v)) res[k] = v; }
    return res;
  }

  /* ---------- document structure: which parts of each line are inline-formattable ---------- */
  const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
  const PREFIX = /^(?:\s*>\s?)*(?:#{1,6}\s+|\s*[-*+]\s+\[[ xX]\]\s+|\s*[-*+]\s+|\s*\d+[.)]\s+)?/;
  const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  function units(text) {
    const lines = []; let off = 0;
    for (const l of text.split('\n')) { lines.push({ s: off, e: off + l.length, text: l, units: [] }); off += l.length + 1; }
    let fence = false, inTable = false;
    let fmEnd = -1;
    if (/^---\r?$/.test(lines[0] ? lines[0].text : '')) { for (let k = 1; k < lines.length; k++) if (/^---\r?$/.test(lines[k].text)) { fmEnd = k; break; } }
    for (let k = 0; k < lines.length; k++) {
      const L = lines[k], t = L.text;
      if (k <= fmEnd) continue;
      if (/^```/.test(t)) { fence = !fence; inTable = false; continue; }
      if (fence) continue;
      if (!t.trim() || HR.test(t)) { inTable = false; continue; }
      if (t.includes('|') && ((k + 1 < lines.length && TABLE_SEP.test(lines[k + 1].text) && /\S/.test(lines[k + 1].text) && lines[k + 1].text.includes('-')) || inTable)) {
        if (TABLE_SEP.test(t) && t.includes('-') && inTable) continue;
        inTable = true;
        for (const r of cellRanges(t)) if (r.e > r.s) L.units.push({ s: L.s + r.s, e: L.s + r.e });
        continue;
      }
      inTable = false;
      const pl = PREFIX.exec(t)[0].length;
      if (L.e > L.s + pl) L.units.push({ s: L.s + pl, e: L.e });
    }
    return lines;
  }
  /* Format the document range [a,b) with op. Returns { from, to, insert, a, b } describing ONE replacement, or {error}/{noop}. */
  function format(text, a, b, op) {
    if (a > b) [a, b] = [b, a];
    const lines = units(text);
    let first = -1, last = -1; const edits = [];
    for (const L of lines) {
      if (L.e < a || L.s > b) continue;
      for (const un of L.units) {
        if (un.e <= a || un.s >= b) continue;
        const u = text.slice(un.s, un.e);
        const r = formatUnit(u, Math.max(a, un.s) - un.s, Math.min(b, un.e) - un.s, op);
        if (r.skip) continue;
        if (r.error) return { error: r.error };
        edits.push({ un, r });
      }
    }
    if (!edits.length) return { noop: true };
    const from = edits[0].un.s, to = edits[edits.length - 1].un.e;
    let insert = '', cur = from, na = null, nb = null;
    for (const { un, r } of edits) {
      insert += text.slice(cur, un.s);
      const base = insert.length;
      if (na === null) na = from + base + r.a;
      nb = from + base + r.b;
      insert += r.text; cur = un.e;
    }
    // trim common prefix/suffix so the edit (and the undo step) is as small as possible
    const old = text.slice(from, to);
    let p = 0; while (p < old.length && p < insert.length && old[p] === insert[p]) p++;
    let q = 0; while (q < old.length - p && q < insert.length - p && old[old.length - 1 - q] === insert[insert.length - 1 - q]) q++;
    return { from: from + p, to: to - q, insert: insert.slice(p, insert.length - q), a: na, b: nb, changed: old !== insert };
  }
  function inspect(text, a, b) {
    if (a > b) [a, b] = [b, a];
    const lines = units(text); let acc = null;
    for (const L of lines) {
      if (L.e < a || L.s > b) continue;
      for (const un of L.units) {
        if (un.e <= a || un.s >= b) continue;
        const r = inspectUnit(text.slice(un.s, un.e), Math.max(a, un.s) - un.s, Math.min(b, un.e) - un.s);
        if (acc === null) acc = r; else { for (const k of Object.keys(acc)) if (acc[k] !== r[k]) delete acc[k]; }
      }
    }
    return acc || {};
  }
  return { config, parseInline, renderInline, cellRanges, units, format, inspect, formatUnit, flatten, rgbaOf, lum, colorSpan };
})();

function renderMD(src, opt = {}) {
  const R = {
    resolve: opt.resolve || (() => true),
    resolveAttach: opt.resolveAttach || (() => null),
    resolveVar: opt.resolveVar || (() => null)
  };
  const blocks = [];
  // NUL is our block-placeholder delimiter: user text can never contain it.
  let t = String(src || '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
  t = t.replace(/^---\n([\s\S]*?)\n---(?=\n|$)/, (m, body) => { blocks.push(fmBox(body)); return `\u0000FM${blocks.length - 1}\u0000` + '\n'.repeat(m.split('\n').length - 1); });
  t = t.replace(/^```([^\n`]*)\n([\s\S]*?)^```[ \t]*$/gm, (m, lang, code) => { blocks.push(`<pre><code class="lang-${U.esc(lang.trim())}">${U.esc(code.replace(/\n$/, ''))}</code></pre>`); return `\u0000CB${blocks.length - 1}\u0000` + '\n'.repeat(m.split('\n').length - 1); });
  const inl = s => RT.renderInline(s, R);
  const lines = t.split('\n');
  const out = [];
  let list = null;
  const closeList = () => { if (list) { out.push(list === 'ul' || list === 'task' ? '</ul>' : '</ol>'); list = null; } };
  const hr = /^\s*([-*_])(\s*\1){2,}\s*$/;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]; let m;
    if ((m = /^\u0000(CB|FM)(\d+)\u0000$/.exec(line))) { closeList(); out.push(blocks[+m[2]]); i++; continue; }
    if (!line.trim()) { closeList(); i++; continue; }
    if (hr.test(line)) { closeList(); out.push('<hr>'); i++; continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { closeList(); out.push(`<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^\s*>/.test(line)) { closeList(); const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; } out.push(`<blockquote>${q.map(inl).join('<br>')}</blockquote>`); continue; }
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      closeList();
      const cells = r => RT.cellRanges(r).map(c => r.slice(c.s, c.e));
      const head = cells(line); i += 2; const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { rows.push(cells(lines[i])); i++; }
      let h = `<div class="tbl"><table><thead><tr>${head.map(c => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>`;
      rows.forEach(r => { h += `<tr>${head.map((_, k) => `<td>${inl(r[k] || '')}</td>`).join('')}</tr>`; });
      out.push(h + '</tbody></table></div>'); continue;
    }
    if ((m = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line))) {
      if (list !== 'task') { closeList(); out.push('<ul class="tasks">'); list = 'task'; }
      const done = /x/i.test(m[2]);
      out.push(`<li class="task${done ? ' done' : ''}"><input type="checkbox" data-line="${i}"${done ? ' checked' : ''}><span>${inl(m[3])}</span></li>`); i++; continue;
    }
    if ((m = /^(\s*)[-*+]\s+(.*)$/.exec(line))) {
      if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
      out.push(`<li>${inl(m[2])}</li>`); i++; continue;
    }
    if ((m = /^(\s*)\d+[.)]\s+(.*)$/.exec(line))) {
      if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; }
      out.push(`<li>${inl(m[2])}</li>`); i++; continue;
    }
    closeList();
    const para = [line]; i++;
    while (i < lines.length) { const l = lines[i]; if (!l.trim() || /^\u0000(CB|FM)/.test(l) || /^#{1,6}\s/.test(l) || /^\s*>/.test(l) || /^\s*[-*+]\s/.test(l) || /^\s*\d+[.)]\s/.test(l) || hr.test(l)) break; para.push(l); i++; }
    out.push(`<p>${para.map(inl).join('<br>')}</p>`);
  }
  closeList();
  return out.join('\n');
}
function fmBox(body) {
  const rows = body.split('\n').filter(l => l.trim()).map(l => { const m = /^([\w.-]+)\s*:\s*(.*)$/.exec(l); return m ? `<div class="fm-row"><span>${U.esc(m[1])}</span><span>${U.esc(m[2])}</span></div>` : `<div class="fm-row"><span></span><span>${U.esc(l.trim())}</span></div>`; }).join('');
  return `<div class="fm">${rows}</div>`;
}

