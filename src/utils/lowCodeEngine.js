/**
 * Shared Zero-eval() Low-Code Engine Helpers
 * ==========================================
 * Single source of truth used by both LowCodeStudioView (builder/preview)
 * and CustomAppRunnerView (published standalone ERP modules).
 */

export const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'currency',
  'date',
  'select',
  'checkbox',
  'relation',
  'computed',
];

export const CONDITION_OPS = [
  { value: 'eq', label: 'equals (=)' },
  { value: 'neq', label: 'not equals (≠)' },
  { value: 'gt', label: 'greater than (>)' },
  { value: 'gte', label: '≥' },
  { value: 'lt', label: 'less than (<)' },
  { value: 'lte', label: '≤' },
  { value: 'contains', label: 'contains' },
  { value: 'empty', label: 'is empty' },
  { value: 'not_empty', label: 'is not empty' },
];

export const STEP_TYPES = [
  { value: 'set_field', label: 'Set Field Value' },
  { value: 'increment_field', label: 'Increment Number Field' },
  { value: 'set_status', label: 'Set Status' },
  { value: 'transition_workflow', label: 'Transition Workflow' },
  { value: 'show_message', label: 'Show Notification Message' },
  { value: 'create_task', label: 'Create Follow-Up Task' },
  { value: 'log_event', label: 'Write Audit Log Event' },
];

export const COLOR_PRESETS = [
  '#0284c7',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#4f46e5',
  '#0f172a',
];

export function slugKeyInput(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .slice(0, 40);
}

export function slugKey(str) {
  return slugKeyInput(str).replace(/^_+|_+$/g, '');
}

export function evalCondition(cond, data, status = '') {
  if (!cond || !cond.field) return true;
  const op = String(cond.op || 'eq').toLowerCase();
  const actual = cond.field === 'status' ? status : data?.[cond.field];
  const expected = cond.value;
  if (op === 'empty') return actual === undefined || actual === null || String(actual).trim() === '';
  if (op === 'not_empty') return actual !== undefined && actual !== null && String(actual).trim() !== '';
  if (op === 'eq') return String(actual ?? '') === String(expected ?? '');
  if (op === 'neq') return String(actual ?? '') !== String(expected ?? '');
  if (op === 'contains') return String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
  const a = Number(actual || 0);
  const b = Number(expected || 0);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (op === 'gt') return a > b;
  if (op === 'gte') return a >= b;
  if (op === 'lt') return a < b;
  if (op === 'lte') return a <= b;
  return true;
}

export function evalFormula(expr, data = {}) {
  const src = String(expr || '').trim();
  if (!src) return 0;
  const tokens = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([+\-*/%(),]))/g;
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index !== last) return 0;
    last = re.lastIndex;
    if (m[1]) tokens.push({ t: 'num', v: Number(m[1]) });
    else if (m[2]) tokens.push({ t: 'id', v: m[2] });
    else if (m[3]) tokens.push({ t: 'op', v: m[3] });
  }
  if (last !== src.length) return 0;
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  function parseExpr() {
    let val = parseTerm();
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = eat().v;
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }
  function parseTerm() {
    let val = parseUnary();
    while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/' || peek().v === '%')) {
      const op = eat().v;
      const right = parseUnary();
      if (op === '*') val *= right;
      else if (op === '/') val = right !== 0 ? val / right : 0;
      else val = right !== 0 ? val % right : 0;
    }
    return val;
  }
  function parseUnary() {
    if (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = eat().v;
      const v = parseUnary();
      return op === '-' ? -v : v;
    }
    return parsePrimary();
  }
  function parsePrimary() {
    const tok = peek();
    if (!tok) return 0;
    if (tok.t === 'num') { eat(); return tok.v; }
    if (tok.t === 'id') {
      eat();
      if (peek()?.t === 'op' && peek().v === '(') {
        eat();
        const args = [];
        if (!(peek()?.t === 'op' && peek().v === ')')) {
          args.push(parseExpr());
          while (peek()?.t === 'op' && peek().v === ',') { eat(); args.push(parseExpr()); }
        }
        if (peek()?.t === 'op' && peek().v === ')') eat();
        const fn = tok.v;
        if (fn === 'round') {
          const factor = Math.pow(10, args[1] !== undefined ? Math.trunc(args[1]) : 2);
          return Math.round((args[0] || 0) * factor) / factor;
        }
        if (fn === 'min') return args.length ? Math.min(...args) : 0;
        if (fn === 'max') return args.length ? Math.max(...args) : 0;
        if (fn === 'abs') return Math.abs(args[0] || 0);
        return 0;
      }
      const n = Number(data?.[tok.v]);
      return Number.isFinite(n) ? n : 0;
    }
    if (tok.t === 'op' && tok.v === '(') {
      eat();
      const v = parseExpr();
      if (peek()?.t === 'op' && peek().v === ')') eat();
      return v;
    }
    return 0;
  }
  const out = parseExpr();
  return Number.isFinite(out) ? Math.round(out * 100) / 100 : 0;
}

export function computeAllFields(fields = [], baseData = {}) {
  const out = { ...(baseData || {}) };
  const computed = (fields || []).filter((f) => f.type === 'computed' && f.formula);
  const passes = computed.length > 1 ? 2 : 1;
  for (let p = 0; p < passes; p += 1) {
    computed.forEach((f) => {
      out[f.key] = evalFormula(f.formula, out);
    });
  }
  return out;
}

export function roleMatches(allowedRoles, user, isAdmin = false) {
  if (isAdmin) return true;
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) return true;
  const norm = allowedRoles.map((r) => String(r).toUpperCase().trim());
  if (norm.includes('*')) return true;
  const userRoles = new Set([String(user?.role || '').toUpperCase()]);
  String(user?.secondary_roles || '')
    .split(',')
    .forEach((s) => {
      if (s.trim()) userRoles.add(s.trim().toUpperCase());
    });
  return norm.some((r) => userRoles.has(r));
}
