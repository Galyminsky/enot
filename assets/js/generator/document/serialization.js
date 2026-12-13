import { LIMITS, DocumentError, requireValue, bytes } from './contracts.js';
import { requireDocument, readDocument, wireDocument } from './validation.js';

/** Serialize a registered immutable document without traversing shared math again. */
export function serializeDocument(document) { requireDocument(document); return wireDocument(document); }

/** Restore the saved snapshot, including historical core/RNG provenance. No generation. */
export function deserializeDocument(json) {
  requireValue(typeof json === 'string', 'INVALID_DOCUMENT');
  requireValue(json.length <= LIMITS.bytes && bytes(json) <= LIMITS.bytes, 'LIMIT_EXCEEDED', 'bytes');
  let value;
  try { value = JSON.parse(json); } catch (cause) { throw new DocumentError('INVALID_JSON', '', cause); }
  try { return readDocument(value); }
  catch (cause) {
    if (cause instanceof DocumentError) throw cause;
    throw new DocumentError('INVALID_DOCUMENT', '', cause);
  }
}
