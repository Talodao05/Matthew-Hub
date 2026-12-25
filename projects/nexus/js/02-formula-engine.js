"use strict";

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
  // Strict numeric coercion used by arithmetic and numeric functions.
  function toNum(v) {
    if (typeof v === 'number') { if (!isFinite(v)) throw FormulaError('Результат не определён', 0, 'runtime', 'num'); return v; }
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v === null || v === undefined) return 0;
    if (typeof v === 'string') {
      const t = v.trim();
      if (t === '') return 0;
      const n = Number(t.replace(',', '.'));
      if (isFinite(n)) return n;
      throw FormulaError(`«${t.length > 24 ? t.slice(0, 24) + '…' : t}» не является числом`, 0, 'runtime', 'value');
    }
    if (Array.isArray(v)) throw FormulaError('Список нельзя использовать как число', 0, 'runtime', 'value');
    throw FormulaError('Недопустимый тип значения', 0, 'runtime', 'value');
  }
  // Lenient variant kept for external callers.
  function num(v) { try { return toNum(v); } catch (e) { return 0; } }
  const finite = x => { if (typeof x !== 'number' || !isFinite(x)) throw FormulaError('Результат не определён', 0, 'runtime', 'num'); return x; };
  const flat = a => a.reduce((r, v) => r.concat(Array.isArray(v) ? v : [v]), []);

  // min/max: argument count bounds (max = Infinity for variadic). `arity` kept for UI (-1 = variadic).
  const FUNCS = {
    SUM: { arity: -1, min: 0, max: Infinity, fn: (...a) => finite(flat(a).reduce((s, v) => s + toNum(v), 0)) },
    AVG: { arity: -1, min: 1, max: Infinity, fn: (...a) => { const l = flat(a); if (!l.length) throw FormulaError('Нет значений для среднего', 0, 'runtime', 'div0'); return finite(l.reduce((s, v) => s + toNum(v), 0) / l.length); } },
    MIN: { arity: -1, min: 1, max: Infinity, fn: (...a) => { const l = flat(a).map(toNum); if (!l.length) throw FormulaError('Нет значений', 0, 'runtime', 'value'); return Math.min(...l); } },
    MAX: { arity: -1, min: 1, max: Infinity, fn: (...a) => { const l = flat(a).map(toNum); if (!l.length) throw FormulaError('Нет значений', 0, 'runtime', 'value'); return Math.max(...l); } },
    ABS: { arity: 1, min: 1, max: 1, fn: x => Math.abs(toNum(x)) },
    ROUND: { arity: -1, min: 1, max: 2, fn: (x, d = 0) => { const dd = Math.floor(toNum(d)); if (dd < -15 || dd > 15) throw FormulaError('Недопустимое число знаков', 0, 'runtime', 'num'); const f = Math.pow(10, dd); return finite(Math.round(toNum(x) * f) / f); } },
    FLOOR: { arity: 1, min: 1, max: 1, fn: x => Math.floor(toNum(x)) },
    CEIL: { arity: 1, min: 1, max: 1, fn: x => Math.ceil(toNum(x)) },
    SQRT: { arity: 1, min: 1, max: 1, fn: x => { const n = toNum(x); if (n < 0) throw FormulaError('Квадратный корень из отрицательного числа', 0, 'runtime', 'num'); return Math.sqrt(n); } },
    POW: { arity: 2, min: 2, max: 2, fn: (a, b) => { const x = toNum(a), y = toNum(b); if (x === 0 && y < 0) throw FormulaError('Деление на ноль', 0, 'runtime', 'div0'); return finite(Math.pow(x, y)); } },
    PERCENT: { arity: 2, min: 2, max: 2, fn: (a, b) => { const d = toNum(b); if (d === 0) throw FormulaError('Деление на ноль', 0, 'runtime', 'div0'); return finite(toNum(a) / d * 100); } },
    COUNT: { arity: -1, min: 0, max: Infinity, fn: (...a) => flat(a).filter(v => v !== null && v !== undefined && v !== '').length },
    EXISTS: { arity: 1, min: 1, max: 1, fn: v => { if (Array.isArray(v)) return v.length > 0; return v !== null && v !== undefined && v !== ''; } }
  };
  const lookup = name => { const k = String(name).toUpperCase(); return hasOwn(FUNCS, k) ? FUNCS[k] : null; };
  const IDENT_START = /[\p{L}_]/u, IDENT_PART = /[\p{L}\p{N}_]/u;

  function tokenize(src) {
    const tokens = []; let i = 0;
    const s = String(src || '');
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        if (s[j] === 'e' || s[j] === 'E') { let k = j + 1; if (s[k] === '+' || s[k] === '-') k++; if (/[0-9]/.test(s[k] || '')) { while (k < s.length && /[0-9]/.test(s[k])) k++; j = k; } }
        const text = s.slice(i, j);
        const n = Number(text);
        if (!isFinite(n)) throw FormulaError(`Некорректное число: ${text}`, i, 'syntax');
        tokens.push({ type: 'num', value: n, pos: i, end: j }); i = j; continue;
      }
      if (c === '"' || c === "'") {
        const quote = c; let j = i + 1; let val = '';
        while (j < s.length && s[j] !== quote) {
          if (s[j] === '\\' && j + 1 < s.length) { val += s[j + 1]; j += 2; } else { val += s[j]; j++; }
        }
        if (s[j] !== quote) throw FormulaError('Незакрытая строка', i, 'syntax');
        tokens.push({ type: 'str', value: val, pos: i, end: j + 1 }); i = j + 1; continue;
      }
      if (c === '[') {
        const j = s.indexOf(']', i + 1);
        const nl = s.indexOf('\n', i + 1);
        if (j < 0 || (nl >= 0 && nl < j)) throw FormulaError('Незакрытая скобка «[» в имени переменной', i, 'syntax');
        const name = s.slice(i + 1, j).trim();
        if (!name) throw FormulaError('Пустое имя переменной в [ ]', i, 'syntax');
        tokens.push({ type: 'ident', value: name, pos: i, end: j + 1, bracket: true }); i = j + 1; continue;
      }
      if (IDENT_START.test(c)) {
        let j = i + 1; while (j < s.length && IDENT_PART.test(s[j])) j++;
        tokens.push({ type: 'ident', value: s.slice(i, j), pos: i, end: j }); i = j; continue;
      }
      if ('+-*/%^(),'.includes(c)) { tokens.push({ type: 'op', value: c, pos: i, end: i + 1 }); i++; continue; }
      throw FormulaError(`Неожиданный символ: ${c}`, i, 'syntax');
    }
    tokens.push({ type: 'eof', value: '', pos: s.length, end: s.length });
    return tokens;
  }
  function parse(tokens) {
    let idx = 0;
    const peek = () => tokens[idx];
    const next = () => tokens[idx++];
    const expect = v => { const t = peek(); if (t.type === 'op' && t.value === v) { idx++; return t; } throw FormulaError(`Ожидался «${v}», получено «${t.value || 'конец выражения'}»`, t.pos, 'syntax'); };
    const isOp = (t, ...vs) => t.type === 'op' && vs.includes(t.value);
    function expr(depth) {
      if (depth > MAX_DEPTH) throw FormulaError('Слишком глубокое выражение', peek().pos, 'syntax');
      let left = term(depth + 1);
      while (isOp(peek(), '+', '-')) { const op = next().value; const right = term(depth + 1); left = { kind: 'bin', op, l: left, r: right }; }
      return left;
    }
    function term(depth) {
      let left = factor(depth + 1);
      while (isOp(peek(), '*', '/', '%')) { const op = next().value; const right = factor(depth + 1); left = { kind: 'bin', op, l: left, r: right }; }
      return left;
    }
    function factor(depth) {
      const left = unary(depth + 1);
      if (isOp(peek(), '^')) { next(); const right = factor(depth + 1); return { kind: 'bin', op: '^', l: left, r: right }; }
      return left;
    }
    function unary(depth) {
      if (depth > MAX_DEPTH) throw FormulaError('Слишком глубокое выражение', peek().pos, 'syntax');
      const t = peek();
      if (isOp(t, '-', '+')) { next(); const inner = unary(depth + 1); return { kind: 'unary', op: t.value, v: inner }; }
      return primary(depth + 1);
    }
    function primary(depth) {
      if (depth > MAX_DEPTH) throw FormulaError('Слишком глубокое выражение', peek().pos, 'syntax');
      const t = peek();
      if (t.type === 'num') { next(); return { kind: 'num', v: t.value }; }
      if (t.type === 'str') { next(); return { kind: 'str', v: t.value }; }
      if (t.type === 'ident') {
        next();
        if (!t.bracket && isOp(peek(), '(')) {
          next();
          const args = [];
          if (!isOp(peek(), ')')) { args.push(expr(depth + 1)); while (isOp(peek(), ',')) { next(); args.push(expr(depth + 1)); } }
          expect(')');
          return { kind: 'call', name: t.value, args, pos: t.pos };
        }
        return { kind: 'var', name: t.value, pos: t.pos };
      }
      if (isOp(t, '(')) { next(); const e = expr(depth + 1); expect(')'); return e; }
      throw FormulaError(t.type === 'eof' ? 'Неожиданный конец выражения' : `Неожиданный токен: ${t.value}`, t.pos, 'syntax');
    }
    const ast = expr(0);
    if (peek().type !== 'eof') throw FormulaError('Лишние символы в конце выражения', peek().pos, 'syntax');
    return ast;
  }
  function checkNode(n) {
    if (!n) return;
    switch (n.kind) {
      case 'call': {
        const fn = lookup(n.name);
        if (!fn) throw FormulaError(`Неизвестная функция: ${n.name}`, n.pos, 'syntax');
        if (n.args.length < fn.min || n.args.length > fn.max) {
          const want = fn.min === fn.max ? String(fn.min) : (fn.max === Infinity ? `не меньше ${fn.min}` : `${fn.min}–${fn.max}`);
          throw FormulaError(`Функция ${String(n.name).toUpperCase()} ожидает аргументов: ${want}, получено ${n.args.length}`, n.pos, 'syntax');
        }
        n.args.forEach(checkNode); break;
      }
      case 'bin': checkNode(n.l); checkNode(n.r); break;
      case 'unary': checkNode(n.v); break;
    }
  }
  // AST cache: formula text → { ast } | { err }. Parsing is a pure function of the text.
  const AST_CACHE = new Map();
  function compile(src) {
    const key = String(src == null ? '' : src);
    let hit = AST_CACHE.get(key);
    if (hit) return hit;
    try { const ast = parse(tokenize(key)); checkNode(ast); hit = { ast }; }
    catch (e) { hit = { err: e }; }
    if (AST_CACHE.size > 800) AST_CACHE.clear();
    AST_CACHE.set(key, hit);
    return hit;
  }

  function evaluate(ast, ctx) {
    const resolveVar = name => {
      if (ctx && ctx.resolveVar) {
        const v = ctx.resolveVar(name);
        if (v === undefined) throw FormulaError(`Переменная «${name}» не определена`, 0, 'runtime', 'name');
        return v;
      }
      throw FormulaError(`Переменная «${name}» не определена`, 0, 'runtime', 'name');
    };
    function walk(node) {
      switch (node.kind) {
        case 'num': return node.v;
        case 'str': return node.v;
        case 'var': return resolveVar(node.name);
        case 'unary': { const v = toNum(walk(node.v)); return node.op === '-' ? -v : v; }
        case 'bin': {
          const a = toNum(walk(node.l)), b = toNum(walk(node.r));
          switch (node.op) {
            case '+': return finite(a + b);
            case '-': return finite(a - b);
            case '*': return finite(a * b);
            case '/': if (b === 0) throw FormulaError('Деление на ноль', 0, 'runtime', 'div0'); return finite(a / b);
            case '%': if (b === 0) throw FormulaError('Остаток от деления на ноль', 0, 'runtime', 'div0'); return finite(a % b);
            case '^': if (a === 0 && b < 0) throw FormulaError('Деление на ноль', 0, 'runtime', 'div0'); return finite(Math.pow(a, b));
            default: throw FormulaError(`Неизвестный оператор ${node.op}`, 0, 'runtime', 'value');
          }
        }
        case 'call': {
          const fn = lookup(node.name);
          if (!fn) throw FormulaError(`Неизвестная функция: ${node.name}`, 0, 'runtime', 'name');
          const args = node.args.map(walk);
          if (args.length < fn.min || args.length > fn.max) throw FormulaError(`Функция ${String(node.name).toUpperCase()}: неверное число аргументов`, 0, 'runtime', 'value');
          try { return fn.fn(...args); }
          catch (e) { if (e && e.name === 'FormulaError') throw e; throw FormulaError(`Ошибка в ${String(node.name).toUpperCase()}: ${e.message}`, 0, 'runtime', 'value'); }
        }
        default: throw FormulaError('Некорректный AST', 0, 'runtime', 'value');
      }
    }
    const out = walk(ast);
    if (typeof out === 'number') finite(out);
    return out;
  }
  const depsOf = ast => {
    const names = new Map();
    (function walk(node) {
      if (!node) return;
      if (node.kind === 'var') { const k = node.name.toLowerCase(); if (!names.has(k)) names.set(k, node.name); }
      else if (node.kind === 'bin') { walk(node.l); walk(node.r); }
      else if (node.kind === 'unary') walk(node.v);
      else if (node.kind === 'call') node.args.forEach(walk);
    })(ast);
    return [...names.values()];
  };
  return {
    FUNCS, tokenize, parse, evaluate, num, toNum, FormulaError,
    error: (message, code) => FormulaError(message, 0, 'runtime', code),
    // Syntax-only: grammar, function names and argument counts. Never looks at values.
    check(src) {
      const c = compile(src);
      if (c.err) return { ok: false, error: c.err.message, phase: c.err.phase || 'syntax', pos: c.err.pos };
      return { ok: true, ast: c.ast };
    },
    extractDependencies(src) {
      const c = compile(src);
      if (c.err) {
        // A formula with a bad function name still has valid variable references for dependency display.
        try { return depsOf(parse(tokenize(src))); } catch (e) { return []; }
      }
      return depsOf(c.ast);
    },
    // Full evaluation. Real runtime errors surface here with a machine-readable .code
    preview(src, ctx) {
      const c = compile(src);
      if (c.err) return { ok: false, error: c.err.message, phase: c.err.phase || 'syntax', code: 'syntax', pos: c.err.pos, deps: [] };
      try {
        const value = evaluate(c.ast, ctx);
        return { ok: true, value, deps: depsOf(c.ast) };
      } catch (e) {
        const isFE = e && e.name === 'FormulaError';
        return { ok: false, error: isFE ? e.message : 'Ошибка вычисления: ' + (e && e.message), phase: isFE ? (e.phase || 'runtime') : 'runtime', code: isFE ? (e.code || 'value') : 'value', deps: depsOf(c.ast) };
      }
    }
  };
})();

/* ---------- FormatEngine ---------- */
const FormatEngine = (() => {
  const KINDS = ['raw', 'number', 'integer', 'percent', 'currency', 'date', 'time', 'datetime'];
  function fmtNumber(n, decimals, thousands) {
    if (n == null || isNaN(n)) return '';
    const d = decimals == null ? null : Math.max(0, Math.min(10, decimals));
    let s = d == null ? String(n) : Number(n).toFixed(d);
    if (thousands) { const [i, dec] = s.split('.'); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (dec != null ? '.' + dec : ''); }
    return s;
  }
  function format(value, spec, type) {
    if (!spec || spec.kind === 'raw' || spec.kind == null) return defaultFormat(value, type);
    const { kind } = spec;
    switch (kind) {
      case 'number': return wrap(fmtNumber(Number(value), spec.decimals ?? null, spec.thousands), spec);
      case 'integer': return wrap(fmtNumber(Math.round(Number(value)), 0, spec.thousands), spec);
      case 'percent': return wrap(fmtNumber(Number(value) * 100, spec.decimals ?? 1, spec.thousands) + '%', spec);
      case 'currency': { const cur = spec.currency || '₽'; const pos = spec.currencyPos || 'after'; const n = fmtNumber(Number(value), spec.decimals ?? 2, spec.thousands !== false); return pos === 'before' ? wrap(cur + ' ' + n, spec) : wrap(n + ' ' + cur, spec); }
      case 'date': { const s = String(value || ''); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (!m) return wrap(s, spec); return wrap(spec.dateStyle === 'iso' ? s.slice(0, 10) : `${m[3]}.${m[2]}.${m[1]}`, spec); }
      case 'time': { const s = String(value || ''); const m = /T?(\d{2}):(\d{2})/.exec(s); return wrap(m ? `${m[1]}:${m[2]}` : s, spec); }
      case 'datetime': { const s = String(value || ''); const dm = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s); if (!dm) return wrap(s, spec); return wrap(`${dm[3]}.${dm[2]}.${dm[1]}${dm[4] ? ' ' + dm[4] + ':' + dm[5] : ''}`, spec); }
      default: return defaultFormat(value, type);
    }
  }
  function wrap(s, spec) {
    const pre = spec && spec.prefix ? spec.prefix + ' ' : '';
    const suf = spec && spec.suffix ? ' ' + spec.suffix : '';
    return pre + s + suf;
  }
  function defaultFormat(value, type) {
    if (value == null) return '';
    switch (type) {
      case 'number': return String(value);
      case 'checkbox': return value ? '✓' : '—';
      case 'date': return U.dateShort(value);
      case 'multiselect': return Array.isArray(value) ? value.join(', ') : '';
      case 'relation': return Array.isArray(value) ? value.length + ' связей' : '';
      default: return String(value);
    }
  }
  return { KINDS, format, fmtNumber, defaultFormat };
})();

/* ---------- ValidationEngine ---------- */
const ValidationEngine = (() => {
  function validate(def, value, ctx = {}) {
    const errors = []; const warnings = [];
    const rules = def.validation || {};
    const strict = (rule) => rule && rule.mode === 'error' ? errors : warnings;
    const type = def.type;
    if (type === 'formula') {
      // NEW: syntax check only, not value check
      if (!def.formula || !String(def.formula).trim()) { errors.push('Формула не задана'); return { ok: false, errors, warnings }; }
      const chk = FormulaEngine.check(def.formula);
      if (!chk.ok) errors.push('Формула: ' + chk.error);
      return { ok: errors.length === 0, errors, warnings };
    }
    if (value == null || value === '') {
      if (rules.required) strict(rules.required).push('Обязательное значение');
      return { ok: errors.length === 0, errors, warnings };
    }
    switch (type) {
      case 'number': {
        const n = Number(value);
        if (isNaN(n)) { errors.push('Не число'); break; }
        if (rules.min != null && n < rules.min) strict(rules.minRule || { mode: 'error' }).push(`Минимум: ${rules.min}`);
        if (rules.max != null && n > rules.max) strict(rules.maxRule || { mode: 'error' }).push(`Максимум: ${rules.max}`);
        if (rules.integer && !Number.isInteger(n)) strict(rules.integerRule || { mode: 'error' }).push('Должно быть целым');
        break;
      }
      case 'text': {
        const s = String(value);
        if (rules.minLen != null && s.length < rules.minLen) strict(rules.minLenRule || { mode: 'error' }).push(`Минимум ${rules.minLen} символов`);
        if (rules.maxLen != null && s.length > rules.maxLen) strict(rules.maxLenRule || { mode: 'error' }).push(`Максимум ${rules.maxLen} символов`);
        if (rules.regex) { try { const re = new RegExp(rules.regex); if (!re.test(s)) strict(rules.regexRule || { mode: 'error' }).push('Не соответствует шаблону'); } catch (e) { warnings.push('Некорректный regex'); } }
        break;
      }
      case 'date': {
        if (rules.minDate && value < rules.minDate) strict(rules.minDateRule || { mode: 'error' }).push(`Не раньше ${rules.minDate}`);
        if (rules.maxDate && value > rules.maxDate) strict(rules.maxDateRule || { mode: 'error' }).push(`Не позже ${rules.maxDate}`);
        break;
      }
      case 'select': {
        const opts = def.options?.values || [];
        if (opts.length && !opts.includes(value)) strict(rules.selectRule || { mode: 'error' }).push('Значение не из списка');
        break;
      }
      case 'multiselect': {
        const arr = Array.isArray(value) ? value : [];
        if (rules.maxItems != null && arr.length > rules.maxItems) strict(rules.maxItemsRule || { mode: 'error' }).push(`Максимум ${rules.maxItems} элементов`);
        break;
      }
      case 'url': {
        if (!/^(https?|mailto):/i.test(String(value)) && !/^\/|^\.\//.test(String(value))) strict(rules.urlRule || { mode: 'error' }).push('Некорректный URL');
        break;
      }
      case 'relation': {
        const arr = Array.isArray(value) ? value : [];
        if (rules.requireExisting) { for (const nid of arr) if (!ctx.notes?.getNote(nid)) strict(rules.relationRule || { mode: 'error' }).push('Связанная заметка удалена'); }
        break;
      }
    }
    return { ok: errors.length === 0, errors, warnings };
  }
  return { validate };
})();

/* ---------- Variable types ---------- */
const VAR_TYPES = {
  text: { label: 'Текст', widget: 'text', default: '' },
  number: { label: 'Число', widget: 'number', default: 0 },
  checkbox: { label: 'Флажок', widget: 'checkbox', default: false },
  date: { label: 'Дата', widget: 'date', default: '' },
  select: { label: 'Выбор', widget: 'select', default: '' },
  multiselect: { label: 'Мультивыбор', widget: 'multiselect', default: [] },
  url: { label: 'URL', widget: 'text', default: '' },
  relation: { label: 'Связь', widget: 'relation', default: [] },
  formula: { label: 'Формула', widget: 'formula', default: null }
};

/* ---------- Formula error catalogue ---------- */
const FORMULA_ERR = {
  cycle: { mark: '#CYCLE', label: '⟳ цикл', msg: 'Циклическая ссылка' },
  div0: { mark: '#DIV0', label: '/0', msg: 'Деление на ноль' },
  name: { mark: '#NAME', label: '#ИМЯ?', msg: 'Неизвестная переменная' },
  value: { mark: '#VALUE', label: '#ЗНАЧ!', msg: 'Недопустимое значение' },
  num: { mark: '#NUM', label: '#ЧИСЛО!', msg: 'Некорректный результат' },
  syntax: { mark: '#ERR', label: '! ошибка', msg: 'Ошибка в формуле' }
};

/* ---------- VariableEngine ----------
   Evaluation model (V3.2):
   - _eval() returns {v} or {err:code}; errors PROPAGATE through dependent formulas (a formula using a broken
     variable is broken too, with the same code) instead of silently turning into 0.
   - Scope: a LOCAL formula sees the note's local variables first, then globals; a GLOBAL formula sees globals only.
     Local and global variables may share a name; each lookup is resolved per scope and per note.
   - Cache: results are memoised per (variable, note-for-local) and dropped as a whole whenever anything that could
     change a result changes (variables, global values, note properties). The stamp is
     `engine.version : notes.propVersion`, so there is no manual invalidation to forget.
     Cycles are safe to cache: every member of a cycle (and everything depending on it) evaluates to #CYCLE
     regardless of the entry point, so a cached result never depends on who asked first. */
class VariableEngine {
  constructor(db, queue, notes) {
    this.db = db; this.queue = queue; this.notes = notes;
    this.vars = new Map(); this.groups = new Map(); this.globalValues = new Map();
    this.eventBus = new VariableEventBus();
    this.depEngine = null;
    this.version = 0; this._cache = new Map(); this._stamp = ''; this._namesVer = -1; this._names_ = null;
    this.stats = { hits: 0, misses: 0 };
  }
  bump() { this.version++; }
  _sync() { const s = this.version + ':' + (this.notes.propVersion || 0); if (s !== this._stamp) { this._stamp = s; this._cache.clear(); } }
  _names() {
    if (this._namesVer !== this.version || !this._names_) {
      const global = new Map(), local = new Map();
      for (const v of this.vars.values()) { const k = U.normKey(v.name); if (k) (v.scope === 'global' ? global : local).set(k, v); }
      this._names_ = { global, local }; this._namesVer = this.version;
    }
    return this._names_;
  }
  async load() {
    const [vs, gs] = await Promise.all([this.db.getAll('variables'), this.db.getAll('varGroups')]);
    this.vars.clear(); this.groups.clear(); this.globalValues.clear();
    vs.forEach(v => this.vars.set(v.id, this._normalize(v)));
    gs.forEach(g => this.groups.set(g.id, g));
    const stored = await this.db.getMeta('globalVarValues');
    if (stored && typeof stored === 'object') for (const [k, v] of Object.entries(stored)) this.globalValues.set(k, v);
    for (const v of this.vars.values()) {
      if (v.scope === 'global' && !this.globalValues.has(v.id) && v.defaultValue !== undefined) this.globalValues.set(v.id, v.defaultValue);
    }
    this.bump();
    if (this.depEngine) this.depEngine.rebuild();
  }
  _normalize(v) {
    return { ...v, options: v.options || {}, defaultValue: v.defaultValue !== undefined ? v.defaultValue : (VAR_TYPES[v.type]?.default), formula: typeof v.formula === 'string' ? v.formula : '', format: v.format && typeof v.format === 'object' ? v.format : null, validation: v.validation && typeof v.validation === 'object' ? v.validation : null };
  }
  get(id) { return this.vars.get(id) || null; }
  getGroup(id) { return this.groups.get(id) || null; }
  listGlobal() { return [...this.vars.values()].filter(v => v.scope === 'global'); }
  listLocal() { return [...this.vars.values()].filter(v => v.scope === 'local'); }
  listGroups() { return [...this.groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')); }
  findByName(name, noteId) {
    const key = U.normKey(name);
    if (!key) return null;
    const idx = this._names();
    if (noteId) {
      const local = idx.local.get(key);
      if (local && (this.notes.getNote(noteId)?.properties || []).some(p => p.variableId === local.id)) return local;
    }
    return idx.global.get(key) || null;
  }
  usedIn(id) {
    const out = []; const target = this.get(id); if (!target) return out;
    const nameKey = U.normKey(target.name);
    const bodyIds = this.notes.varIndex().get(nameKey);
    for (const n of this.notes.allNotes()) {
      const inProps = n.properties && n.properties.some(p => p.variableId === id);
      if (inProps || (bodyIds && bodyIds.has(n.id))) out.push(n);
    }
    return out;
  }
  countUsages(id) { return this.usedIn(id).length; }
  async createGroup(name) {
    if (!name || !name.trim()) throw new Error('Пустое имя');
    if ([...this.groups.values()].some(g => U.normKey(g.name) === U.normKey(name))) throw new Error('Группа уже существует');
    const g = { id: U.uid(), name: name.trim(), createdAt: U.now() };
    await this.queue.run(() => this.db.write({ put: [{ store: 'varGroups', obj: g }], del: [] }));
    this.groups.set(g.id, g); this.eventBus.emit('groups-changed'); return g;
  }
  async deleteGroup(id) {
    // one transaction: all member variables lose the group and the group record is removed together
    await this.queue.run(async () => {
      const upd = [...this.vars.values()].filter(v => v.groupId === id).map(v => this._normalize({ ...v, groupId: null, updatedAt: U.now() }));
      await this.db.write({ put: upd.map(obj => ({ store: 'variables', obj })), del: [{ store: 'varGroups', id }] });
      upd.forEach(v => this.vars.set(v.id, v));
      this.groups.delete(id);
    });
    this.bump(); this.eventBus.emit('groups-changed'); this.eventBus.emit('variables-changed');
  }
  async create(def) {
    if (!def.name || !def.name.trim()) throw new Error('Пустое имя');
    if (!VAR_TYPES[def.type]) throw new Error('Неизвестный тип');
    const scope = def.scope === 'global' ? 'global' : 'local';
    if ([...this.vars.values()].some(v => v.scope === scope && U.normKey(v.name) === U.normKey(def.name))) throw new Error('Переменная с таким именем уже есть в этой области');
    // Validate formula syntax at creation (NOT evaluation — no division-by-zero here)
    if (def.type === 'formula') {
      if (!def.formula || !def.formula.trim()) throw new Error('Формула не задана');
      const chk = FormulaEngine.check(def.formula);
      if (!chk.ok) throw new Error('Формула: ' + chk.error);
    }
    const v = this._normalize({
      id: U.uid(), name: def.name.trim(), type: def.type, scope,
      groupId: def.groupId || null, options: def.options || {},
      defaultValue: def.defaultValue !== undefined ? def.defaultValue : VAR_TYPES[def.type]?.default,
      formula: def.formula || '', format: def.format || null, validation: def.validation || null,
      createdAt: U.now(), updatedAt: U.now()
    });
    await this.queue.run(() => this.db.write({ put: [{ store: 'variables', obj: v }], del: [] }));
    this.vars.set(v.id, v); this.bump();
    if (this.depEngine) this.depEngine.rebuild();
    if (v.scope === 'global' && v.defaultValue !== undefined) { this.globalValues.set(v.id, v.defaultValue); await this._persistGlobals(); this.bump(); }
    this.eventBus.emit('variable-created', { def: v });
    this.eventBus.emit('variables-changed');
    return v;
  }
  async update(id, patch) {
    const cur = this.vars.get(id);
    if (!cur) throw new Error('Переменная не найдена');
    if (patch.name && U.normKey(patch.name) !== U.normKey(cur.name)) {
      if ([...this.vars.values()].some(v => v.id !== id && v.scope === cur.scope && U.normKey(v.name) === U.normKey(patch.name))) throw new Error('Переменная с таким именем уже есть в этой области');
    }
    if (patch.formula !== undefined && patch.formula !== cur.formula) {
      const chk = FormulaEngine.check(patch.formula);
      if (!chk.ok) throw new Error('Формула: ' + chk.error);
    }
    const upd = this._normalize({ ...cur, ...patch, updatedAt: U.now() });
    await this.queue.run(() => this.db.write({ put: [{ store: 'variables', obj: upd }], del: [] }));
    this.vars.set(id, upd); this.bump();
    if (this.depEngine) this.depEngine.rebuild();
    this.eventBus.emit('variable-changed', { def: upd });
    this.eventBus.emit('variables-changed');
    return upd;
  }
  async remove(id) {
    const used = this.usedIn(id);
    // ONE transaction: the variable record, its value on every note and its global value go together.
    await this.queue.run(async () => {
      const puts = [];
      for (const n of this.notes.allNotes()) {
        if (!n.properties || !n.properties.some(p => p.variableId === id)) continue;
        puts.push({ store: 'notes', obj: { ...n, properties: n.properties.filter(p => p.variableId !== id), updatedAt: U.now() } });
      }
      const g = {}; for (const [k, v] of this.globalValues) if (k !== id) g[k] = v;
      puts.push({ store: 'meta', obj: { key: 'globalVarValues', value: g } });
      await this.db.write({ put: puts, del: [{ store: 'variables', id }] });
      puts.forEach(p => { if (p.store === 'notes') this.notes.notes.set(p.obj.id, this.notes._normalizeNote(p.obj)); });
      this.notes._touch(); this.notes.propVersion++;
      this.vars.delete(id); this.globalValues.delete(id);
    });
    this.bump();
    if (this.depEngine) this.depEngine.rebuild();
    this.eventBus.emit('variable-removed', { id });
    this.eventBus.emit('variables-changed');
    return used.length;
  }
  rawValueFor(varId, noteId) {
    const def = this.get(varId); if (!def) return null;
    if (def.type === 'formula') return null;
    if (def.scope === 'global') return this.globalValues.has(varId) ? this.globalValues.get(varId) : (def.defaultValue ?? VAR_TYPES[def.type]?.default);
    const note = noteId ? this.notes.getNote(noteId) : null;
    const prop = note?.properties?.find(p => p.variableId === varId);
    if (prop) return prop.value;
    return def.defaultValue ?? VAR_TYPES[def.type]?.default;
  }
  /* Resolver context for a formula living in `scope` (evaluated for `noteId`). `stack` holds the variables being evaluated. */
  _ctxFor(scope, noteId, stack) {
    return {
      resolveVar: name => {
        const ref = this.findByName(name, scope === 'global' ? null : noteId);
        if (!ref) return undefined;
        const r = this._eval(ref.id, ref.scope === 'global' ? null : noteId, stack);
        if (r.err) throw FormulaEngine.error(`«${ref.name}»: ${FORMULA_ERR[r.err].msg}`, r.err);
        return r.v;
      }
    };
  }
  _eval(varId, noteId, stack) {
    const def = this.vars.get(varId);
    if (!def) return { err: 'name' };
    if (def.type !== 'formula') return { v: this.rawValueFor(varId, noteId) };
    const key = varId + '|' + (def.scope === 'global' ? '' : (noteId || ''));
    const hit = this._cache.get(key);
    if (hit) { this.stats.hits++; return hit; }
    if (stack.has(varId)) return { err: 'cycle' };
    this.stats.misses++;
    stack.add(varId);
    let res;
    try {
      const pr = FormulaEngine.preview(def.formula, this._ctxFor(def.scope, noteId, stack));
      res = pr.ok ? { v: pr.value } : { err: pr.phase === 'syntax' ? 'syntax' : (FORMULA_ERR[pr.code] ? pr.code : 'value') };
    } catch (e) { res = { err: 'value' }; }
    finally { stack.delete(varId); }
    this._cache.set(key, res);
    return res;
  }
  /* Public: the value, or an error marker string (#CYCLE, #DIV0, #NAME, #VALUE, #NUM, #ERR) for broken formulas. */
  valueFor(varId, noteId) {
    this._sync();
    const r = this._eval(varId, noteId, new Set());
    return r.err ? FORMULA_ERR[r.err].mark : r.v;
  }
  formattedValue(varId, noteId) {
    const def = this.get(varId); if (!def) return null;
    this._sync();
    const r = this._eval(varId, noteId, new Set());
    if (r.err) { const e = FORMULA_ERR[r.err]; return { def, value: e.mark, formatted: e.label, error: r.err, errorMessage: e.msg }; }
    return { def, value: r.v, formatted: FormatEngine.format(r.v, def.format, def.type) };
  }
  /* Evaluate arbitrary formula text (used by the formula editor) with the same semantics and cycle detection as runtime. */
  previewFormula(formula, scope, noteId, selfId) {
    this._sync();
    const stack = new Set(selfId ? [selfId] : []);
    return FormulaEngine.preview(formula, this._ctxFor(scope, noteId, stack));
  }
  resolve(name, noteId) {
    const def = this.findByName(name, noteId);
    if (!def) return null;
    return this.formattedValue(def.id, def.scope === 'global' ? null : noteId);
  }
  async setValue(varId, value, noteId) {
    const def = this.get(varId); if (!def) throw new Error('Переменная не найдена');
    if (def.type === 'formula') throw new Error('Значение формулы вычисляется автоматически');
    const validation = ValidationEngine.validate(def, value, { notes: this.notes });
    if (validation.errors.length) throw new Error(validation.errors.join('; '));
    if (def.scope === 'global') { this.globalValues.set(varId, value); await this._persistGlobals(); }
    else {
      if (!noteId) throw new Error('Требуется заметка для локальной переменной');
      // props are computed INSIDE the queue from the freshest note, so concurrent edits never overwrite each other
      await this.queue.run(() => {
        const note = this.notes.getNote(noteId);
        if (!note) throw new Error('Заметка не найдена');
        const props = (note.properties || []).slice();
        const idx = props.findIndex(p => p.variableId === varId);
        if (idx < 0) props.push({ variableId: varId, value, hidden: false, order: props.length });
        else props[idx] = { ...props[idx], value };
        return this.notes.updateNote(noteId, { properties: props });
      });
    }
    this.bump();
    this.eventBus.emit('value-changed', { varId, noteId, value });
    if (this.depEngine) this.depEngine.invalidateFrom(varId);
    this.eventBus.emit('variables-changed');
    return validation;
  }
  async _persistGlobals() {
    await this.queue.run(() => { const obj = {}; for (const [k, v] of this.globalValues) obj[k] = v; return this.db.setMeta('globalVarValues', obj); });
  }
  getDependencies(varId) { const def = this.get(varId); if (!def || def.type !== 'formula') return []; return FormulaEngine.extractDependencies(def.formula); }
  getDependencyIds(varId, noteId = null) { const def = this.get(varId); const names = this.getDependencies(varId); const out = []; for (const name of names) { const ref = this.findByName(name, def && def.scope === 'global' ? null : noteId); if (ref) out.push(ref.id); } return out; }
  ensureOnNote(noteId, varId) {
    const def = this.get(varId);
    if (!this.notes.getNote(noteId) || !def) return;
    if (def.scope === 'global') return;
    return this.queue.run(() => {
      const note = this.notes.getNote(noteId); if (!note) return;
      if ((note.properties || []).some(p => p.variableId === varId)) return;
      const props = (note.properties || []).slice();
      props.push({ variableId: varId, value: def.defaultValue ?? VAR_TYPES[def.type].default, hidden: false, order: props.length });
      return this.notes.updateNote(noteId, { properties: props });
    });
  }
}

/* ---------- DependencyEngine ----------
   Static graph between variable definitions. A local formula may refer to a local or a global variable of the
   same name (resolved per note at runtime), so both are edges; a global formula can only refer to globals.
   Cycles are found with Tarjan's SCC: EVERY member of a cycle (and a self-reference) is reported. */
class DependencyEngine {
  constructor(varEngine) { this.ve = varEngine; this.dependents = new Map(); this.deps = new Map(); this.cycles = new Set(); }
  _candidates(name, v) {
    const key = U.normKey(name), idx = this.ve._names(), out = [];
    const l = v.scope === 'local' ? idx.local.get(key) : null, g = idx.global.get(key);
    if (l) out.push(l); if (g && g !== l) out.push(g);
    return out;
  }
  rebuild() {
    this.dependents.clear(); this.deps.clear(); this.cycles.clear();
    for (const v of this.ve.vars.values()) {
      if (v.type !== 'formula') continue;
      const refIds = new Set();
      for (const name of FormulaEngine.extractDependencies(v.formula)) for (const t of this._candidates(name, v)) refIds.add(t.id);
      this.deps.set(v.id, refIds);
      for (const refId of refIds) { if (!this.dependents.has(refId)) this.dependents.set(refId, new Set()); this.dependents.get(refId).add(v.id); }
    }
    // Tarjan SCC
    let index = 0; const idx = new Map(), low = new Map(), onStack = new Set(), st = [];
    const strong = id => {
      idx.set(id, index); low.set(id, index); index++; st.push(id); onStack.add(id);
      for (const w of (this.deps.get(id) || [])) {
        if (!idx.has(w)) { strong(w); low.set(id, Math.min(low.get(id), low.get(w))); }
        else if (onStack.has(w)) low.set(id, Math.min(low.get(id), idx.get(w)));
      }
      if (low.get(id) === idx.get(id)) {
        const comp = []; let w;
        do { w = st.pop(); onStack.delete(w); comp.push(w); } while (w !== id);
        if (comp.length > 1 || (this.deps.get(id) || new Set()).has(id)) comp.forEach(x => this.cycles.add(x));
      }
    };
    for (const id of this.deps.keys()) if (!idx.has(id)) strong(id);
  }
  getDependents(varId) { return [...(this.dependents.get(varId) || [])]; }
  getDependencies(varId) { return [...(this.deps.get(varId) || [])]; }
  hasCycle(varId) { return this.cycles.has(varId); }
  /* all variables that (transitively) depend on varId */
  affectedBy(varId) {
    const visited = new Set(); const stack = [varId];
    while (stack.length) { const id = stack.pop(); if (visited.has(id)) continue; visited.add(id); for (const dep of (this.dependents.get(id) || [])) stack.push(dep); }
    return visited;
  }
  invalidateFrom(varId) {
    this.ve.eventBus.emit('dependencies-changed', { source: varId, affected: [...this.affectedBy(varId)] });
  }
}

/* ---------- FileService (unchanged) ---------- */
class FileService {
  constructor(db, queue, notes) { this.db = db; this.queue = queue; this.notes = notes; this.all = new Map(); this.urls = new Map(); }
  async load() { const list = await this.db.getAll('files'); list.forEach(f => this.all.set(f.id, f)); }
  get(id) { return this.all.get(id) || null; }
  list() { return [...this.all.values()].sort((a, b) => b.createdAt - a.createdAt); }
  category(mime, name = '') {
    const m = String(mime || '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('audio/')) return 'audio';
    if (m.startsWith('video/')) return 'video';
    if (m === 'application/pdf' || m.includes('word') || m.includes('excel') || m.includes('powerpoint') || m === 'text/plain' || m === 'text/markdown' || m === 'application/rtf' || /\.(pdf|docx?|xlsx?|pptx?|txt|md|rtf|odt|ods|odp)$/i.test(name)) return 'document';
    return 'other';
  }
  iconFor(cat) { return cat === 'image' ? 'image' : cat === 'audio' ? 'audio' : cat === 'video' ? 'video' : cat === 'document' ? 'doc' : 'file'; }
  url(id) { if (this.urls.has(id)) return this.urls.get(id); const f = this.all.get(id); if (!f || !f.blob) return ''; const u = URL.createObjectURL(f.blob); this.urls.set(id, u); return u; }
  releaseUrl(id) { const u = this.urls.get(id); if (u) { URL.revokeObjectURL(u); this.urls.delete(id); } }
  async addFiles(fileList, noteId) {
    const created = [];
    for (const file of fileList) {
      const rec = { id: U.uid(), name: file.name || 'file', originalName: file.name || 'file', mimeType: file.type || 'application/octet-stream', size: file.size || 0, createdAt: U.now(), updatedAt: U.now(), blob: file, linkedNoteIds: noteId ? [noteId] : [] };
      await this.queue.run(() => this.db.write({ put: [{ store: 'files', obj: rec }], del: [] }));
      this.all.set(rec.id, rec);
      if (noteId) await this.linkToNote(rec.id, noteId, true);
      created.push(rec);
    }
    return created;
  }
  async linkToNote(fileId, noteId, skipAppend) {
    const f = this.all.get(fileId), n = this.notes.getNote(noteId); if (!f || !n) return;
    const linked = new Set(f.linkedNoteIds || []); linked.add(noteId);
    const upd = { ...f, linkedNoteIds: [...linked], updatedAt: U.now() };
    await this.queue.run(() => this.db.write({ put: [{ store: 'files', obj: upd }], del: [] }));
    this.all.set(fileId, upd);
    if (!skipAppend) {
      const cur = this.notes.getNote(noteId);
      if (cur && !cur.attachmentIds?.includes(fileId)) {
        const att = [...(cur.attachmentIds || []), fileId];
        await this.queue.run(() => this.notes.updateNote(noteId, { attachmentIds: att }));
      }
    }
  }
  async unlinkFromNote(fileId, noteId) {
    const f = this.all.get(fileId); if (!f) return;
    const linked = (f.linkedNoteIds || []).filter(id => id !== noteId);
    const upd = { ...f, linkedNoteIds: linked, updatedAt: U.now() };
    await this.queue.run(() => this.db.write({ put: [{ store: 'files', obj: upd }], del: [] }));
    this.all.set(fileId, upd);
    const n = this.notes.getNote(noteId);
    if (n && n.attachmentIds?.includes(fileId)) await this.queue.run(() => this.notes.updateNote(noteId, { attachmentIds: n.attachmentIds.filter(id => id !== fileId) }));
  }
  async rename(id, name) {
    const f = this.all.get(id); if (!f) throw new Error('Файл не найден');
    const upd = { ...f, name, updatedAt: U.now() };
    await this.queue.run(() => this.db.write({ put: [{ store: 'files', obj: upd }], del: [] }));
    this.all.set(id, upd); return upd;
  }
  async remove(id) {
    const f = this.all.get(id); if (!f) return;
    for (const nid of (f.linkedNoteIds || [])) {
      const n = this.notes.getNote(nid);
      if (n && n.attachmentIds?.includes(id)) await this.queue.run(() => this.notes.updateNote(nid, { attachmentIds: n.attachmentIds.filter(x => x !== id) }));
    }
    await this.queue.run(() => this.db.write({ put: [], del: [{ store: 'files', id }] }));
    this.releaseUrl(id); this.all.delete(id);
  }
  stats() { let size = 0; const byCat = { image: 0, document: 0, audio: 0, video: 0, other: 0 }; this.all.forEach(f => { size += f.size || 0; byCat[this.category(f.mimeType, f.name)]++; }); return { count: this.all.size, size, byCat }; }
}

