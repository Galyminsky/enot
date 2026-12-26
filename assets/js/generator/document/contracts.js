/** Shared wire contracts. No DOM, persistence access or generator side effects. */
export const SCHEMA_VERSION = 1;
export const CORE_REVISION = 'd3e1aab3c6847c5648db3f2f697c126cb44bac37';
export const RNG_ALGORITHM = 'lcg32-v1';
export const LIMITS = Object.freeze({ blocks: 100, tasks: 10000, bytes: 16 * 1024 * 1024, depth: 16 });
const encoder = new TextEncoder();
export const bytes = text => encoder.encode(text).length;

export class DocumentError extends Error {
  constructor(code, path = '', cause) {
    super(`${code}${path ? ': ' + path : ''}`, cause === undefined ? undefined : { cause });
    this.name = 'DocumentError'; this.code = code; this.path = path;
  }
}
export function requireValue(condition, code = 'INVALID_DOCUMENT', path = '') {
  if (!condition) throw new DocumentError(code, path);
}
export function record(value, path = '') {
  requireValue(value !== null && typeof value === 'object' && !Array.isArray(value)
    && [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'INVALID_DOCUMENT', path);
  requireValue(Object.keys(value).length <= LIMITS.tasks, 'LIMIT_EXCEEDED', path);
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    requireValue(Object.hasOwn(descriptor, 'value') && descriptor.enumerable && !['__proto__', 'constructor', 'prototype'].includes(key), 'INVALID_DOCUMENT', path + '/' + key);
  }
  requireValue(Object.getOwnPropertySymbols(value).length === 0, 'INVALID_DOCUMENT', path);
  return value;
}
export function fields(value, required, optional = [], path = '') {
  record(value, path);
  requireValue(required.every(k => Object.hasOwn(value, k)) && Object.keys(value).every(k => required.includes(k) || optional.includes(k)), 'INVALID_DOCUMENT', path);
}
export function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER, path = '') {
  requireValue(Number.isSafeInteger(value) && !Object.is(value, -0) && value >= min && value <= max, 'INVALID_DOCUMENT', path);
  return value;
}
export function text(value, max = 64, path = '', empty = false) {
  requireValue(typeof value === 'string' && (empty || value.length > 0) && value.length <= max * 2 && [...value].length <= max, 'INVALID_DOCUMENT', path);
  return value;
}
export function id(value, kind, path = '') {
  requireValue(typeof value === 'string' && new RegExp(`^${kind}_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`).test(value), 'INVALID_DOCUMENT', path);
  return value;
}
export function date(value, path = '') {
  requireValue(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value, 'INVALID_DOCUMENT', path);
  return value;
}
export function freeze(value) {
  // Only called on internally built trees or detached, validated JSON. Shared
  // branches are already recursively frozen, so presentation edits do not walk math.
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
export function jsonTree(value, depth = 0, ancestors = new Set(), budget = { nodes: 0 }) {
  requireValue(depth <= LIMITS.depth, 'LIMIT_EXCEEDED', 'depth');
  requireValue(++budget.nodes <= 1000000, 'LIMIT_EXCEEDED', 'nodes');
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') { requireValue(Number.isFinite(value) && !Object.is(value, -0)); return; }
  if (typeof value === 'string') { requireValue(value.length <= LIMITS.bytes, 'LIMIT_EXCEEDED'); return; }
  requireValue(value && typeof value === 'object' && !ancestors.has(value));
  ancestors.add(value);
  if (Array.isArray(value)) {
    requireValue(value.length <= LIMITS.tasks * 4 && Object.keys(value).length === value.length, 'LIMIT_EXCEEDED');
    for (let i = 0; i < value.length; i++) {
      const d = Object.getOwnPropertyDescriptor(value, String(i));
      requireValue(d && Object.hasOwn(d, 'value')); jsonTree(d.value, depth + 1, ancestors, budget);
    }
  } else {
    record(value);
    for (const child of Object.values(value)) jsonTree(child, depth + 1, ancestors, budget);
  }
  ancestors.delete(value);
}
export function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}
const DEFAULT_SETTINGS = freeze({ locale: 'ru', mode: 'worksheet', colorMode: 'color',
  page: { paper: 'A4', orientation: 'portrait', marginMm: 12 }, style: { columns: 1, fontSizePt: 12 } });
export function normalizeSettings(input = {}, base = DEFAULT_SETTINGS) {
  fields(input, [], ['locale', 'mode', 'colorMode', 'page', 'style'], '/settings');
  const pick = (object, key, fallback) => object[key] === undefined ? fallback : object[key];
  const locale = pick(input, 'locale', base.locale), mode = pick(input, 'mode', base.mode), colorMode = pick(input, 'colorMode', base.colorMode);
  requireValue(['ru', 'en'].includes(locale), 'UNSUPPORTED_LOCALE', '/settings/locale');
  requireValue(['worksheet', 'answers', 'solutions'].includes(mode), 'INVALID_SETTINGS', '/settings/mode');
  requireValue(['color', 'monochrome'].includes(colorMode), 'INVALID_SETTINGS', '/settings/colorMode');
  const page = input.page === undefined ? {} : input.page, style = input.style === undefined ? {} : input.style;
  fields(page, [], ['paper', 'orientation', 'marginMm']); fields(style, [], ['columns', 'fontSizePt']);
  const p = { paper: pick(page, 'paper', base.page.paper), orientation: pick(page, 'orientation', base.page.orientation), marginMm: pick(page, 'marginMm', base.page.marginMm) };
  const s = { columns: pick(style, 'columns', base.style.columns), fontSizePt: pick(style, 'fontSizePt', base.style.fontSizePt) };
  requireValue(p.paper === 'A4' && ['portrait', 'landscape'].includes(p.orientation), 'INVALID_SETTINGS', '/settings/page');
  requireValue(Number.isFinite(p.marginMm) && p.marginMm >= 0 && p.marginMm < 105, 'INVALID_SETTINGS', '/settings/page/marginMm');
  requireValue(Number.isSafeInteger(s.columns) && s.columns >= 1 && s.columns <= 4, 'INVALID_SETTINGS', '/settings/style/columns');
  requireValue(Number.isFinite(s.fontSizePt) && s.fontSizePt > 0 && s.fontSizePt <= 200, 'INVALID_SETTINGS', '/settings/style/fontSizePt');
  return freeze({ locale, mode, colorMode, page: p, style: s });
}
export function random(seed) {
  integer(seed, 0, 0xffffffff, '/generation/seed');
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
