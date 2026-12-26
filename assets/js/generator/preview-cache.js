// Cache only drawing commands, never task generation or persisted documents.
// Color and solution tab changes do not affect the source mathematics or paper.
export function createPageCache(build) {
    let source, variants = new Map();
    return {
        get(doc, options, view) {
            const next = [doc.id, doc.blocks, doc.metadata.title, doc.settings.locale,
                options.name, options.class, options.date, options.example];
            if (!source || next.some((value,i) => value !== source[i])) {
                source = next;
                variants.clear();
            }
            if (!variants.has(view)) variants.set(view, build(doc, options, view));
            return variants.get(view);
        },
        clear() { source = undefined; variants.clear(); },
    };
}
