/** Immutable worksheet document API (no website/UI integration).
 * Commands require {type, documentId, expectedRevision, ...arguments}.
 * Settings: mode worksheet|answers|solutions; colorMode color|monochrome.
 * Historical core revisions are provenance, not an import/replay requirement.
 * Draft store methods return {ok,...}; a failed load includes raw data for recovery.
 */
export { createDocument, applyCommand } from './model.js';
export { validateDocument } from './validation.js';
export { serializeDocument, deserializeDocument } from './serialization.js';
export { createDraftStore } from './drafts.js';
export { createProjection } from './presentation.js';
export { paginateDocument, isPageSetCurrent } from './layout.js';
export { DocumentError, LIMITS, SCHEMA_VERSION, CORE_REVISION } from './contracts.js';
export { BLOCK_TYPES } from './generators.js';
