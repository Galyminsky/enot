import { DocumentError, fields, id, requireValue, equal } from './contracts.js';
import { serializeDocument, deserializeDocument } from './serialization.js';

/** No storage access at module import. Each draft is one atomic LocalStorage key.
 * Failures are values, not silent deletion/fallback. Caller decides how to show/retry them.
 * LocalStorage cannot provide compare-and-swap across browser tabs.
 */
export function createDraftStore(options = {}) {
  fields(options, [], ['storage', 'keyPrefix']);
  const prefix = options.keyPrefix ?? 'enot.generator.draft.';
  const explicitStorage = Object.hasOwn(options, 'storage'), providedStorage = options.storage;
  requireValue(typeof prefix === 'string' && prefix.length > 0 && prefix.length <= 100, 'INVALID_SETTINGS');
  const storage = () => {
    const value = explicitStorage ? providedStorage : globalThis.localStorage;
    requireValue(value && ['getItem', 'setItem', 'removeItem', 'key'].every(k => typeof value[k] === 'function'), 'STORAGE_UNAVAILABLE');
    return value;
  };
  const failure = (error, raw) => ({ ok: false, error: { code: error instanceof DocumentError ? error.code
    : ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name) ? 'STORAGE_QUOTA' : 'STORAGE_UNAVAILABLE',
  message: String(error?.message ?? error) }, ...(raw === undefined ? {} : { raw }) });
  const key = value => prefix + id(value, 'doc');
  // One previously verified record, not an unbounded draft cache. Exact wire/key
  // equality avoids revalidating unchanged data; externally changed records are
  // checked before either opening or overwriting them.
  let verified;
  const read = (target, raw, documentId) => {
    if (verified?.key === target && verified.raw === raw) return verified.document;
    const document = deserializeDocument(raw);
    requireValue(document.id === documentId, 'DOCUMENT_MISMATCH');
    verified = { key: target, raw, document }; return document;
  };
  return Object.freeze({
    save(document, saveOptions = {}) {
      try {
        fields(saveOptions, [], ['expectedRevision']);
        requireValue(saveOptions.expectedRevision === undefined || saveOptions.expectedRevision === null
          || Number.isSafeInteger(saveOptions.expectedRevision) && saveOptions.expectedRevision >= 0, 'INVALID_SETTINGS');
        const json = serializeDocument(document), target = key(document.id), s = storage(), raw = s.getItem(target);
        if (raw !== null) {
          let old;
          try { old = raw === json ? document : read(target, raw, document.id); }
          catch (cause) { throw new DocumentError('DRAFT_UNREADABLE', target, cause); }
          if (saveOptions.expectedRevision !== undefined) requireValue(old.revision === saveOptions.expectedRevision, 'DRAFT_CONFLICT');
          if (old.revision === document.revision && raw !== json) {
            requireValue(equal(old, document), 'DRAFT_CONFLICT');
          }
          requireValue(old.revision <= document.revision, 'DRAFT_CONFLICT');
          if (raw === json) { verified = { key: target, raw: json, document }; return { ok: true, id: document.id, revision: document.revision }; }
        } else requireValue(saveOptions.expectedRevision === undefined || saveOptions.expectedRevision === null, 'DRAFT_CONFLICT');
        s.setItem(target, json);
        verified = { key: target, raw: json, document };
        return { ok: true, id: document.id, revision: document.revision };
      } catch (error) { return failure(error); }
    },
    load(documentId) {
      let raw;
      try {
        const target = key(documentId); raw = storage().getItem(target);
        if (raw === null) return { ok: true, document: null };
        const document = read(target, raw, documentId);
        return { ok: true, document };
      } catch (error) { return failure(error, raw); }
    },
    remove(documentId) {
      try { const target = key(documentId); storage().removeItem(target); if (verified?.key === target) verified = undefined; return { ok: true }; }
      catch (error) { return failure(error); }
    },
    list() {
      try {
        const s = storage(), ids = [];
        requireValue(Number.isSafeInteger(s.length) && s.length >= 0 && s.length <= 100000, 'STORAGE_UNAVAILABLE');
        for (let i = 0; i < s.length; i++) {
          const value = s.key(i);
          if (typeof value !== 'string' || !value.startsWith(prefix)) continue;
          try { ids.push(id(value.slice(prefix.length), 'doc')); } catch { /* unrelated/invalid key: never remove it */ }
        }
        return { ok: true, ids: [...new Set(ids)].sort() };
      } catch (error) { return failure(error); }
    },
  });
}
