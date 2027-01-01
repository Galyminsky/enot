import { buildPrintPages, renderPrintSheet } from './print-layout.js?v=d21c50735486';
import { createPageCache } from './preview-cache.js?v=63c9de393d9e';
import { createDocument, applyCommand, createProjection, createDraftStore } from './document/index.js';
import { arithmeticCapacity } from './core/arithmetic.js';
import { comparisonCapacity, MAX_COMPARISON_BLOCK_SIZE } from './core/comparison.js';
import { fractionCapacity } from './core/fractions.js';
import { equationCapacity, MAX_ADVANCED_EQUATION_BLOCK_SIZE } from './core/equations.js';
import { movementCapacity, movementScenarios } from './core/word-problems/movement.js';
import { geometryCapacity, geometryScenarios } from './core/word-problems/geometry.js';
import { shoppingCapacity, shoppingScenarios } from './core/word-problems/shopping.js';
import { workCapacity, workScenarios } from './core/word-problems/work.js';
const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
const tr = (ru, en) => lang === 'en' ? en : ru;
const $ = id => document.getElementById(id);
const make = (tag, cls = '', text) => {
    const e = document.createElement(tag);
    if (cls)
        e.className = cls;
    if (text !== undefined)
        e.textContent = text;
    return e;
};
const append = (parent, ...children) => {
    parent.append(...children);
    return parent;
};
const btn = (text, action, cls = 'gen-button') => {
    const e = make('button', cls, text);
    e.type = 'button';
    e.dataset.action = action;
    return e;
};
const levels = { TEST: tr("Начальная", "Starter"), EASY: tr("Лёгкая", "Easy"), NORMAL: tr("Средняя", "Intermediate"), HARD: tr("Сложная", "Advanced") };
const families = { arithmetic: tr("Арифметика", "Arithmetic"), comparison: tr("Сравнение", "Comparison"), fractions: tr("Дроби", "Fractions"), equations: tr("Уравнения", "Equations"), movement: tr("Движение", "Motion"), geometry: tr("Геометрия", "Geometry"), shopping: tr("Покупки", "Shopping"), work: tr("Работа", "Work rates") };
const ops = { addition: tr("Сложение", "Addition"), subtraction: tr("Вычитание", "Subtraction"), multiplication: tr("Умножение", "Multiplication"), division: tr("Деление", "Division") };
const formats = { result: tr("Найти результат", "Find the result"), 'missing-operand': tr("Пропущенное число", "Missing number"), mixed: tr("Смешанный", "Mixed") };
const fractionHeadings = { 'identify-fraction':tr("Запиши закрашенную часть", "Write the shaded fraction"), numerator:tr("Запиши числитель", "Write the numerator"), denominator:tr("Запиши знаменатель", "Write the denominator"), compare:tr("Сравни дроби", "Compare the fractions"), reduce:tr("Сократи дроби", "Simplify the fractions"), addition:tr("Сложи дроби", "Add the fractions"), subtraction:tr("Вычти дроби", "Subtract the fractions"), 'to-mixed-number':tr("Выдели целую часть", "Convert to mixed numbers"), mixed:tr("Выполни задания с дробями", "Complete the fraction exercises") };
const fractionNames = { mixed: tr("Смешанные", "Mixed"), 'identify-fraction': tr("Определить дробь", "Identify a fraction"), numerator: tr("Числитель", "Numerator"), denominator: tr("Знаменатель", "Denominator"), compare: tr("Сравнить дроби", "Compare fractions"), reduce: tr("Сократить дробь", "Simplify fractions"), addition: tr("Сложение дробей", "Adding fractions"), subtraction: tr("Вычитание дробей", "Subtracting fractions"), 'to-mixed-number': tr("Выделить целую часть", "Convert to a mixed number") };
const scenarios = { mixed: tr("Смешанные", "Mixed"), DISTANCE: tr("Расстояние", "Distance"), SPEED: tr("Скорость", "Speed"), TIME: tr("Время", "Time"), MEETING: tr("Встречное движение", "Moving towards each other"), OPPOSITE_DIRECTIONS: tr("Противоположное движение", "Moving apart"), CATCH_UP: tr("Вдогонку", "Catching up"), SQUARE_PERIMETER: tr("Периметр квадрата", "Square perimeter"), SQUARE_AREA: tr("Площадь квадрата", "Square area"), RECTANGLE_AREA: tr("Площадь прямоугольника", "Rectangle area"), RECTANGLE_SIDE_BY_AREA: tr("Сторона по площади", "Side length from area"), SQUARE_SIDE_BY_PERIMETER: tr("Сторона квадрата по периметру", "Square side from perimeter"), RECTANGLE_PERIMETER: tr("Периметр прямоугольника", "Rectangle perimeter"), RECTANGLE_SIDE_BY_PERIMETER: tr("Сторона по периметру", "Side length from perimeter"), SQUARE_AREA_FROM_PERIMETER: tr("Площадь квадрата по периметру", "Square area from perimeter"), RECTANGLE_AREA_FROM_PERIMETER: tr("Площадь по периметру", "Area from perimeter"), RECTANGLE_PERIMETER_FROM_AREA: tr("Периметр по площади", "Perimeter from area"), ENLARGED_SQUARE_AREA: tr("Увеличение площади квадрата", "Enlarging a square"), REDUCED_RECTANGLE_PERIMETER: tr("Уменьшение периметра", "Reducing perimeter"), COMPARE_RECTANGLE_AREAS: tr("Сравнение площадей", "Comparing areas"), RECTANGLE_AREA_INCREASE: tr("Увеличение площади", "Increase in area"), COST: tr("Стоимость", "Cost"), PRICE: tr("Цена", "Unit price"), QUANTITY: tr("Количество", "Quantity"), CHANGE: tr("Сдача", "Change"), TOTAL: tr("Общая стоимость", "Total cost"), REMAINDER: tr("Остаток", "Money remaining"), VOLUME: tr("Объём работы", "Amount of work"), PRODUCTIVITY: tr("Производительность", "Work rate"), JOINT_PRODUCTIVITY: tr("Совместная производительность", "Combined work rate"), JOINT_WORK: tr("Совместная работа", "Working together"), JOINT_TIME: tr("Время совместной работы", "Time working together"), REMAINING: tr("Оставшаяся работа", "Remaining work") };
const eqNames = { mixed: tr("Смешанные", "Mixed"), X_PLUS_A: 'x + a = b', A_PLUS_X: 'a + x = b', X_MINUS_A: 'x − a = b', A_MINUS_X: 'a − x = b', ADD_RESULT: 'x = a + b', SUBTRACT_RESULT: 'x = a − b', X_TIMES_A: 'x × a = b', A_TIMES_X: 'a × x = b', MULTIPLY_RESULT: 'x = a × b', X_DIV_A: 'x ÷ a = b', A_DIV_X: 'a ÷ x = b', DIVIDE_RESULT: 'x = a ÷ b' };
for (const l of ['NORMAL', 'HARD'])
    for (let i = 1; i <= 8; i++)
        eqNames[`${l}_${i}`] = tr(`Составное уравнение ${i}`, `Multi-step equation ${i}`);
const isWord = t => ['movement', 'geometry', 'shopping', 'work'].includes(t);
const scenarioApi = { movement: movementScenarios, geometry: geometryScenarios, shopping: shoppingScenarios, work: workScenarios };
const cap = { arithmetic: p => arithmeticCapacity(p.operation, p.difficulty), comparison: p => Math.min(comparisonCapacity(p.difficulty), MAX_COMPARISON_BLOCK_SIZE), fractions: p => fractionCapacity(p.difficulty, p.type), equations: p => equationCapacity(p.difficulty, p.template) ?? MAX_ADVANCED_EQUATION_BLOCK_SIZE, movement: p => movementCapacity(p.difficulty, p.scenario), geometry: p => geometryCapacity(p.difficulty, p.scenario), shopping: p => shoppingCapacity(p.difficulty, p.scenario), work: p => workCapacity(p.difficulty, p.scenario) };
const titleFor = b => b.type === 'arithmetic' ? ops[b.params.operation] : families[b.type];
const plural = (n, a, b, c) => `${n} ${n % 100 >= 11 && n % 100 <= 14 ? c : n % 10 === 1 ? a : n % 10 >= 2 && n % 10 <= 4 ? b : c}`;
const countLabel = n => lang === 'en' ? n + (n === 1 ? ' exercise' : ' exercises') : plural(n, 'задание', 'задания', 'заданий');
const pageLabel = n => lang === 'en' ? n + (n === 1 ? ' page' : ' pages') : plural(n, 'страница', 'страницы', 'страниц');
const defaults = t => ({ difficulty: 'EASY', count: isWord(t) ? 2 : 6, ...(t === 'arithmetic' ? { operation: 'addition', format: 'result' } : t === 'fractions' ? { type: 'mixed' } : t === 'equations' ? { template: 'mixed' } : isWord(t) ? { scenario: 'mixed' } : {}) });
const UI_MAX_BLOCK_TASKS = 100, UI_MAX_DOCUMENT_TASKS = 500;
const draftKeys = { ru: 'enot.generator.active.v1', en: 'enot.generator.active.en.v1' };
const store = createDraftStore(), key = draftKeys[lang], dlg = $('gen-dialog');
const initialOptions = () => ({ name: true, class: true, date: true, example: false, layout: 'auto' });
let doc, expanded, page = 0, zoom = 75, mobileView = 'constructor', failed = false, errorText = '', storageError = '', layoutError = '', pages = [], options = initialOptions(), dialogState;
let exporting = false, displayedPage;
const pageCache = createPageCache(measurePages);
let savedRevision = null, activeRecord = null;
const identity = () => ({ documentId: doc.id, expectedRevision: doc.revision });
function persist() {
    // Do not overwrite a newer active worksheet or settings from another tab.
    try {
        if (localStorage.getItem(key) !== activeRecord) {
            storageError = tr("Черновик изменён в другой вкладке. Изменения здесь не сохранены.", "The draft changed in another tab. Changes here have not been saved.");
            return;
        }
    } catch {
        storageError = tr("Хранилище черновиков недоступно.", "Draft storage is unavailable.");
        return;
    }
    $('draft-status').textContent = '';
    const r = store.save(doc, { expectedRevision: savedRevision });
    if (!r.ok) {
        storageError = tr("Черновик не сохранён. ", "Draft not saved. ") + (r.error.code === 'STORAGE_QUOTA' ? tr("Хранилище заполнено.", "Storage is full.") : tr("Хранилище недоступно или черновик изменён в другой вкладке.", "Storage is unavailable or the draft was edited in another tab."));
        return;
    }
    try {
        savedRevision = r.revision;
        const nextRecord = JSON.stringify({ id: doc.id, options });
        localStorage.setItem(key, nextRecord);
        activeRecord = nextRecord;
        storageError = '';
    }
    catch {
        storageError = tr("Не удалось сохранить настройки черновика.", "Could not save draft settings.");
    }
}
function clearDrafts() {
    try {
        const drafts = store.list();
        if (!drafts.ok) throw Error(drafts.error.code);
        for (const id of drafts.ids) {
            const result = store.remove(id);
            if (!result.ok) throw Error(result.error.code);
        }
        for (const activeKey of Object.values(draftKeys))
            localStorage.removeItem(activeKey);
    } catch {
        storageError = tr("Не удалось очистить все черновики. Попробуйте ещё раз.", "Could not clear all drafts. Try again.");
        status();
        return;
    }
    activeRecord = null;
    savedRevision = null;
    resetWorksheet();
    $('draft-status').textContent = tr("Черновики удалены.", "Drafts cleared.");
    refresh();
}
function resetWorksheet() {
    doc = createDocument({ title: tr("Математические задания", "Math exercises"), settings: {locale:lang} });
    savedRevision = null;
    options = initialOptions();
    expanded = null;
    failed = false;
    errorText = '';
    storageError = '';
    page = 0;
}
function start() {
    try {
        activeRecord = localStorage.getItem(key);
        const a = JSON.parse(activeRecord || 'null');
        if (a) {
            const r = store.load(a.id);
            if (r.ok && r.document && r.document.settings.locale === lang) {
                doc = r.document;
                savedRevision = doc.revision;
                options = { ...options, ...a.options };
            }
            else
                storageError = tr("Не удалось восстановить черновик. Сохранённые данные не удалены.", "Could not restore the draft. Saved data has not been deleted.");
        }
    }
    catch {
        storageError = tr("Хранилище черновиков недоступно.", "Draft storage is unavailable.");
    }
    if (!doc) {
        doc = createDocument({ title: tr("Математические задания", "Math exercises"), settings: {locale:lang} });
        doc = applyCommand(doc, { type: 'addBlock', ...identity(), blockType: 'arithmetic', params: defaults('arithmetic') });
        if (!storageError)
            persist();
    }
    expanded = doc.blocks[0]?.id;
    refresh();
}
function errorMessage(e) {
    return e?.code === 'INVALID_PARAMS' ? tr("Выбранный тип или количество заданий недоступны для этого уровня.", "The selected exercise type or quantity is unavailable at this level.") : e?.code === 'LIMIT_EXCEEDED' ? tr("Достигнут предел объёма документа.", "The worksheet has reached its size limit.") : tr("Не удалось обновить задания. Предыдущая корректная версия сохранена.", "Could not update the exercises. The previous valid version has been kept.");
}
function status() {
    const e = $('gen-status');
    e.textContent = [errorText, layoutError, storageError].filter(Boolean).join(' ');
    e.hidden = !e.textContent;
    document.querySelectorAll('[data-action="pdf"],[data-action="print"]').forEach(b => b.disabled = failed || !!layoutError || !pages.length);
}
function fail(text) {
    failed = true;
    errorText = text;
    status();
}
function command(type, args = {}, after) {
    try {
        const sum = doc.blocks.reduce((n, b) => n + b.tasks.length, 0);
        const source = doc.blocks.find(b => b.id === args.blockId);
        const additional = type === 'addBlock' ? args.params.count : type === 'duplicateBlock' ? source.tasks.length : ['editBlock', 'regenerateBlock'].includes(type) && args.params ? args.params.count - source.tasks.length : 0;
        if (additional > 0 && sum + additional > UI_MAX_DOCUMENT_TASKS) {
            fail(tr(`Рабочий лист может содержать не более ${UI_MAX_DOCUMENT_TASKS} заданий. Уменьшите количество.`, `A worksheet can contain at most ${UI_MAX_DOCUMENT_TASKS} exercises. Reduce the quantity.`));
            return false;
        }
        const previousDoc = doc;
        doc = applyCommand(doc, { type, ...identity(), ...args });
        if (doc.id !== previousDoc.id) savedRevision = null;
        if (!['updateSettings', 'updateMetadata', 'moveBlock'].includes(type)) {
            failed = false;
            errorText = '';
        }
        page = 0;
        after?.();
        if (doc !== previousDoc) persist();
        if (type === 'updateMetadata') {
            syncSettings();
            renderPreview();
        } else refresh();
        return true;
    }
    catch (e) {
        fail(errorMessage(e));
        return false;
    }
}
function refresh() {
    syncSettings();
    renderBlocks();
    renderPreview();
    status();
}
function syncSettings() {
    $('sheet-title').value = doc.metadata.title;
    $('layout').value = options.layout;
    $('show-name').checked = options.name;
    $('show-class').checked = options.class;
    $('show-date').checked = options.date;
    $('show-example').checked = options.example;
    $('settings-summary').replaceChildren(make('span', '', tr("Название листа", "Worksheet title")), make('strong', '', doc.metadata.title || tr("Без названия", "Untitled")), make('span', '', `${tr("Язык: Русский · Компоновка:", "Language: English · Layout:")} ${options.layout === 'single' ? tr("Одна страница А4", "Single A4 page") : tr("Автоматически", "Automatic")}`));
}
function field(label, control) {
    return append(make('label', 'gen-field', label), control);
}
function select(name, choices, value) {
    const e = make('select');
    e.name = name;
    for (const [v, t] of Object.entries(choices)) {
        const o = make('option', '', t);
        o.value = v;
        o.selected = v === value;
        e.append(o);
    }
    return e;
}
function quantityLimit(type, p, blockId) {
    const other = doc.blocks.reduce((sum,b) => sum + (b.id === blockId ? 0 : b.tasks.length),0);
    return Math.max(0, Math.min(cap[type](p), UI_MAX_BLOCK_TASKS, UI_MAX_DOCUMENT_TASKS-other));
}
function quantityHint(max) {
    return max ? tr(`От 1 до ${max} заданий`, `1–${max} exercises`)
        : tr("Достигнут предел листа", "Worksheet limit reached");
}
function countField(type, p, blockId, inline) {
    const n = make('input');
    n.type = 'number';
    n.name = 'count';
    n.min = 1;
    n.max = quantityLimit(type,p,blockId);
    n.id = inline ? `quantity-${blockId}` : 'dialog-quantity';
    n.value = p.count;
    n.setAttribute('aria-label', tr("Количество заданий", "Number of exercises"));
    const minus = btn('−', 'step', ''), plus = btn('+', 'step', '');
    minus.dataset.delta = -1;
    plus.dataset.delta = 1;
    minus.setAttribute('aria-label', tr("Уменьшить количество", "Decrease quantity"));
    plus.setAttribute('aria-label', tr("Увеличить количество", "Increase quantity"));
    const label = make('label', '', tr("Количество", "Quantity"));
    label.htmlFor = n.id;
    const hint = make('span','gen-quantity-hint',quantityHint(Number(n.max)));
    hint.id = n.id+'-hint';
    n.setAttribute('aria-describedby', hint.id);
    const result = append(make('div','gen-field'),label,append(make('div','gen-stepper'),minus,n,plus),hint);
    updateStepper(n);
    return result;
}
function updateStepper(n) {
    const value=Number(n.value), max=Number(n.max), valid=Number.isInteger(value)&&value>=1&&value<=max;
    n.setAttribute('aria-invalid',String(!valid));
    n.parentElement.querySelector('[data-delta="-1"]').disabled = value<=1;
    n.parentElement.querySelector('[data-delta="1"]').disabled = !max||value>=max;
}
function allowed(type, p, key, labels) {
    return Object.keys(labels).filter(k => {
        try {
            return cap[type]({ ...p, [key]: k, count: 1 }) > 0;
        }
        catch {
            return false;
        }
    });
}
function fields(type, p, inline = false, blockId) {
    const wrap = make('div', 'gen-block-fields');
    let top = make('div', 'gen-grid');
    if (type === 'arithmetic')
        top.append(field(tr("Тип задания", "Exercise type"), select('operation', ops, p.operation)));
    if (isWord(type) && !inline && !blockId) {
        const t = select('wordType', Object.fromEntries(Object.entries(families).filter(([k]) => isWord(k))), type);
        top.append(field(tr("Тема", "Topic"), t));
    }
    if (top.children.length) {
        if(top.children.length===1)top.classList.remove('gen-grid');
        wrap.append(top);
    }
    if (type === 'fractions' || type === 'equations' || isWord(type)) {
        const k = type === 'fractions' ? 'type' : type === 'equations' ? 'template' : 'scenario';
        const labels = type === 'fractions' ? fractionNames : type === 'equations' ? eqNames : scenarios;
        const choices = isWord(type) ? ['mixed', ...scenarioApi[type](p.difficulty)] : allowed(type, p, k, labels);
        wrap.append(field(isWord(type) ? tr("Тип задачи", "Problem type") : tr("Тип задания", "Exercise type"), select(k, Object.fromEntries(choices.map(v => [v, labels[v] || v])), p[k])));
    }
    if (type === 'arithmetic' && !inline)
        wrap.append(field(tr("Формат", "Format"), select('format', formats, p.format)));
    wrap.append(append(make('div', 'gen-grid gen-count-row'), field(tr("Сложность", "Difficulty"), select('difficulty', levels, p.difficulty)), countField(type,p,blockId,inline)));
    if (type === 'arithmetic') {
        if (inline)
            wrap.append(field(tr("Формат", "Format"), select('format', formats, p.format)));
        const factor = ['multiplication', 'division'].includes(p.operation), range = factor ? { TEST: 3, EASY: 5, NORMAL: 10, HARD: 12 }[p.difficulty] : { TEST: 10, EASY: 10, NORMAL: 20, HARD: 30 }[p.difficulty];
        wrap.append(make('p','gen-range',factor ? tr(`Таблица до ${range}`, `Times tables up to ${range}`) : tr(`В пределах ${range}`, `Within ${range}`)));
    }
    return wrap;
}
function readParams(root, base) {
    const p = { ...base };
    for (const k of ['difficulty', 'operation', 'format', 'type', 'template', 'scenario', 'count']) {
        const e = root.querySelector(`[name="${k}"]`);
        if (e)
            p[k] = k === 'count' ? Number(e.value) : e.value;
    }
    return p;
}
function normalizeSubtype(type, p) {
    try {
        cap[type](p);
    }
    catch {
        for (const k of ['type', 'template', 'scenario'])
            if (Object.hasOwn(p, k))
                p[k] = 'mixed';
    }
    return p;
}
function issue(type, p, blockId) {
    try {
        const max = quantityLimit(type,p,blockId);
        return Number.isInteger(p.count) && p.count > 0 && p.count <= max ? '' : max
            ? tr(`Выберите от 1 до ${max} заданий.`, `Choose between 1 and ${max} exercises.`)
            : tr("Достигнут предел листа. Уменьшите количество заданий в других блоках.", "Worksheet limit reached. Reduce the number of exercises in other blocks.");
    }
    catch {
        return tr("Проверьте тип задания и уровень сложности.", "Check the exercise type and difficulty.");
    }
}
function renderBlocks() {
    const list = $('block-list');
    const active = document.activeElement, oldCard = active?.closest('[data-block]');
    const previousCards = [...list.children];
    const focus = oldCard && list.contains(active) ? {
        blockId: oldCard.dataset.block, index: previousCards.indexOf(oldCard),
        name: active.name, action: active.dataset.action, delta: active.dataset.delta,
        selection: ['text', 'search', 'tel', 'url', 'password'].includes(active.type)
            ? [active.selectionStart, active.selectionEnd, active.selectionDirection] : null,
    } : null;
    list.replaceChildren();
    $('block-count').textContent = lang === 'en' ? doc.blocks.length + (doc.blocks.length === 1 ? ' block' : ' blocks') : plural(doc.blocks.length, 'блок', 'блока', 'блоков');
    doc.blocks.forEach((b, i) => {
        const card = make('article', 'gen-block');
        card.dataset.block = b.id;
        const label = append(make('div', 'gen-block-name'), make('span', 'gen-block-index', String(i + 1).padStart(2, '0')), make('span', '', titleFor(b)));
        const more = btn('···', 'menu', 'gen-icon');
        more.setAttribute('aria-label', tr(`Действия блока ${i + 1}`, `Actions for block ${i + 1}`));
        more.setAttribute('aria-expanded', 'false');
        card.append(append(make('div', 'gen-block-header'), label, btn(expanded === b.id && !matchMedia('(max-width:850px)').matches ? tr("Свернуть ⌃", "Collapse ⌃") : tr("Изменить", "Edit"), 'edit', 'gen-text gen-edit'), more), make('div', 'gen-block-meta', `${levels[b.params.difficulty]} · ${countLabel(b.tasks.length)}`));
        if (expanded === b.id && !matchMedia('(max-width:850px)').matches) {
            card.classList.add('gen-expanded');
            const f = fields(b.type, b.params, true, b.id);
            f.append(btn(tr("Обновить задания блока", "Regenerate block"), 'regenerate', 'gen-text'));
            card.append(f);
        }
        list.append(card);
    });
    if (!doc.blocks.length)
        list.append(make('p', 'gen-empty', tr("Добавьте первый блок заданий, чтобы создать рабочий лист.", "Add your first exercise block to create a worksheet.")));
    document.querySelectorAll('[data-action="variant"]').forEach(b => b.disabled = !doc.blocks.length);
    document.querySelectorAll('[data-action="add"]').forEach(b => b.disabled = doc.blocks.reduce((n,b)=>n+b.tasks.length,0)>=UI_MAX_DOCUMENT_TASKS || doc.blocks.length>=100);
    if (focus) {
        const cards = [...list.querySelectorAll('[data-block]')];
        const sameCard = cards.find(c => c.dataset.block === focus.blockId);
        const card = sameCard || cards[Math.min(focus.index, cards.length - 1)];
        const control = sameCard && [...sameCard.querySelectorAll('input,select,button')].find(e =>
            !e.disabled && (focus.name ? e.name === focus.name
                : e.dataset.action === focus.action && e.dataset.delta === focus.delta));
        const target = control || (sameCard&&focus.action==='step' ? sameCard.querySelector('[name=count]') : null) || card?.querySelector('[data-action="edit"]')
            || document.querySelector('[data-action="add"]');
        target?.focus({ preventScroll: true });
        if (control && focus.selection) control.setSelectionRange(...focus.selection);
    }
}
function closeMenus() {
    document.querySelectorAll('.gen-menu').forEach(e => e.remove());
    document.querySelectorAll('[data-action="menu"]').forEach(e => e.setAttribute('aria-expanded', 'false'));
}
function openMenu(card, b) {
    const was = card.querySelector('.gen-menu');
    closeMenus();
    if (was)
        return;
    const m = make('div', 'gen-menu'), i = doc.blocks.indexOf(b);
    for (const [label, act, disabled] of [[tr("Обновить задания блока", "Regenerate block"), 'regenerate', false], [tr("Дублировать", "Duplicate"), 'duplicate', false], [tr("Переместить выше", "Move up"), 'up', i === 0], [tr("Переместить ниже", "Move down"), 'down', i === doc.blocks.length - 1], [tr("Удалить блок", "Delete block"), 'remove', false]]) {
        const el = btn(label, act, act === 'remove' ? 'gen-danger' : '');
        el.disabled = disabled;
        m.append(el);
    }
    card.append(m);
    card.querySelector('[data-action="menu"]').setAttribute('aria-expanded', 'true');
}
function dialog(title, desc, body, actions, summary = '') {
    const h = append(make('header', 'gen-dialog-header'), append(make('div'), make('h2', '', title), make('p', '', desc)), btn('×', 'close', 'gen-icon'));
    h.querySelector('h2').id = 'dialog-title';
    h.querySelector('button').setAttribute('aria-label', tr("Закрыть", "Close"));
    const f = append(make('footer', 'gen-dialog-footer'), make('span', '', summary), ...actions);
    $('dialog-content').replaceChildren(h, body, make('p', 'gen-dialog-error'), f);
    if (!dlg.open)
        dlg.showModal();
}
function dialogError(msg) {
    dlg.querySelector('.gen-dialog-error').textContent = msg;
}
function openBlock(type = 'arithmetic', block = null) {
    dialogState = { kind: 'block', type, blockId: block?.id, params: block ? { ...block.params } : defaults(type) };
    const max=quantityLimit(type,dialogState.params,block?.id);
    if(!block&&max)dialogState.params.count=Math.min(max,dialogState.params.count);
    renderBlockDialog();
}
function renderBlockDialog() {
    const s = dialogState, body = make('div', 'gen-dialog-body gen-dialog-grid'), fam = make('div', 'gen-family-list');
    for (const [k, name, desc] of [['arithmetic', tr("Арифметика", "Arithmetic"), tr("Четыре действия", "Four operations")], ['comparison', tr("Сравнение", "Comparison"), tr("Числа и выражения", "Numbers and expressions")], ['fractions', tr("Дроби", "Fractions"), tr("Восемь типов заданий", "Eight exercise types")], ['equations', tr("Уравнения", "Equations"), tr("От простых до составных", "From simple to multi-step")], ['movement', tr("Текстовые задачи", "Word problems"), tr("Движение, геометрия и другие", "Motion, geometry and more")]]) {
        const b = btn(name, 'family', 'gen-family');
        b.dataset.family = k;
        b.append(make('small', '', desc));
        b.setAttribute('aria-pressed', String(k === s.type || k === 'movement' && isWord(s.type)));
        b.disabled = !!s.blockId;
        fam.append(b);
    }
    const f = fields(s.type, s.params, false, s.blockId);
    f.classList.add('gen-dialog-fields');
    if (s.blockId) {
        body.classList.remove('gen-dialog-grid');
        body.append(append(make('div'), make('h2','',titleFor({type:s.type,params:s.params})),f));
    } else body.append(fam, append(make('div'), make('h2', '', families[s.type]), f));
    const active=document.activeElement, name=dlg.contains(active)?active.name:null, family=dlg.contains(active)?active.dataset.family:null;
    dialog(s.blockId ? tr("Редактировать блок", "Edit block") : tr("Добавить блок", "Add block"), s.blockId ? tr("Измените настройки заданий.", "Adjust the exercise settings.") : tr("Выберите направление и настройте задания.", "Choose a topic and configure the exercises."), body, [btn(tr("Отмена", "Cancel"), 'close'), btn(s.blockId ? tr("Сохранить", "Save") : tr("Добавить блок", "Add block"), 'confirm-block', 'gen-button gen-primary')]);
    updateBlockDialog();
    if(name) f.querySelector(`[name="${name}"]`)?.focus({preventScroll:true});
    else if(family) fam.querySelector(`[data-family="${family}"]`)?.focus({preventScroll:true});
}
function updateBlockDialog() {
    const s=dialogState, n=dlg.querySelector('[name=count]');
    updateStepper(n);
    const err=issue(s.type,s.params,s.blockId);
    dlg.querySelector('.gen-dialog-footer span').textContent=err||countLabel(s.params.count);
    dlg.querySelector('[data-action="confirm-block"]').disabled=!!err;
    dialogError('');

}
function profile(v) {
    return v === 'solutions' ? { mode: 'solutions', colorMode: 'color' } : { mode: 'worksheet', colorMode: v === 'monochrome' ? 'monochrome' : 'color' };
}
function view() {
    return doc.settings.mode !== 'worksheet' ? 'solutions' : doc.settings.colorMode;
}
function heading(b) {
    return b.type === 'arithmetic' ? tr(`Выполни ${ops[b.params.operation].toLowerCase()}`, `Practice ${ops[b.params.operation].toLowerCase()}`) : b.type === 'comparison' ? tr("Сравни числа и выражения", "Compare numbers and expressions") : b.type === 'fractions' ? fractionHeadings[b.params.type] : b.type === 'equations' ? tr("Реши уравнения", "Solve the equations") : tr("Реши задачи: ", "Solve problems: ") + families[b.type].toLowerCase();
}
function exampleFor(b) {
    const candidates = { addition: [[2, 3, 5], [1, 6, 7]], subtraction: [[7, 2, 5], [9, 3, 6]], multiplication: [[2, 3, 6], [3, 4, 12]], division: [[6, 2, 3], [12, 3, 4]] };
    if (b.type === 'arithmetic') {
        const op = b.params.operation, symbol = { addition: '+', subtraction: '−', multiplication: '×', division: '÷' }[op];
        const commutative = op === 'addition' || op === 'multiplication';
        const safe = (candidates[op] || []).find(([a, c]) => !b.tasks.some(({ math: m }) => m.firstOperand === a && m.secondOperand === c || commutative && m.firstOperand === c && m.secondOperand === a));
        if (safe)
            return `${safe[0]} ${symbol} ${safe[1]} = ${safe[2]}`;
    }
    return b.type === 'comparison' ? tr("Сначала вычисли значения обеих сторон, затем сравни их.", "Calculate both sides, then compare their values.") : b.type === 'fractions' ? tr("Определи, что требуется найти, и используй правило для данного вида дробей.", "Identify what you need to find and apply the appropriate fraction rule.") : b.type === 'equations' ? tr("Найди неизвестное обратным действием, затем выполни проверку.", "Use inverse operations to find the unknown, then check your answer.") : isWord(b.type) ? tr("Запиши известные величины, выбери действие и укажи единицу измерения.", "Write the known quantities, choose an operation and include the unit.") : tr("Определи неизвестное и выполни соответствующее действие.", "Identify the unknown and use the appropriate operation.");
}
function measurePages(doc, options, v) {
    if (doc.blocks.reduce((n, b) => n + b.tasks.length, 0) > UI_MAX_DOCUMENT_TASKS)
        throw Error('LAYOUT_LIMIT');
    const projection = createProjection(doc, profile(v));
    const tasks = projection.blocks.flatMap(block => block.tasks);
    return buildPrintPages(doc, projection, options, heading, exampleFor)
        .map(sheet => ({ ...sheet, textTasks: sheet.taskNumbers.map(number => tasks[number - 1]) }));
}
function paper(page) {
    const article = append(make('article', 'gen-paper gen-paper-editorial'), renderPrintSheet(page));
    article.setAttribute('aria-hidden', 'true');
    return article;
}
function renderTextPage(sheet) {
    const details = $('gen-text-preview');
    const list = $('gen-text-tasks');
    details.hidden = !sheet;
    if (!sheet) details.open = false;
    list.replaceChildren();
    if (!sheet) return;
    $('gen-text-summary').textContent = sheet.solutions
        ? tr(`Решения текстом — страница ${page + 1} из ${pages.length}`, `Solutions as text — page ${page + 1} of ${pages.length}`)
        : tr(`Задания текстом — страница ${page + 1} из ${pages.length}`, `Exercises as text — page ${page + 1} of ${pages.length}`);
    list.start = sheet.taskNumbers[0];
    for (const task of sheet.textTasks) {
        const item = append(make('li'), make('p', '', task.statement));
        if (task.answer !== undefined) {
            for (const note of [task.direction, task.hint])
                if (note) append(item, make('p', '', note));
            const steps = make('ul');
            for (const step of task.steps ?? []) {
                const line = step.result !== undefined ? step.explanation : [step.expression, step.explanation].filter(Boolean).join(' — ');
                if (line) append(steps, make('li', '', line));
            }
            if (steps.childElementCount) append(item, steps);
            append(item, make('p', '', tr(`Ответ: ${task.answer}`, `Answer: ${task.answer}`)));
        }
        append(list, item);
    }
}
function renderPreview() {
    layoutError = '';
    try {
        const current = view();
        pages = pageCache.get(doc, options, current);
        page = Math.min(page, Math.max(0, pages.length - 1));
        // Both worksheet colors use identical pagination. The solution pages
        // are a separate version and do not count towards a single worksheet.
        const worksheets = options.layout === 'single'
            ? (current === 'solutions' ? pageCache.get(doc, options, 'color') : pages)
            : null;
        if (worksheets && worksheets.length > 1)
            layoutError = tr("Задания не помещаются на одну страницу А4. Выберите автоматическую компоновку или уменьшите количество заданий.", "The exercises do not fit on one A4 page. Choose automatic layout or reduce the number of exercises.");
    }
    catch {
        pageCache.clear(); pages=[]; page=0;
        layoutError = tr("Не удалось разместить задания на листе. Уменьшите объём документа.", "Could not fit the exercises on the worksheet. Reduce the number of exercises.");

    }
    showPage();
    status();
}
function showPage() {
    const slot = $('paper-slot');
    $('word-app-link').hidden = !pages.length || !!layoutError ||
        !doc.blocks.some(block => isWord(block.type) && block.tasks.length > 0);
    const current = pages[page] ?? null;
    if (current !== displayedPage) {
        slot.replaceChildren(current ? paper(current) : make('p', 'gen-empty', tr("Предпросмотр появится после добавления заданий.", "The preview will appear after you add exercises.")));
        renderTextPage(current);
        displayedPage = current;
    }
    slot.dataset.zoom = String(zoom);
    $('zoom-label').textContent = matchMedia('(max-width:850px)').matches && zoom === 75 ? tr("По ширине", "Fit width") : `${zoom}%`;
    $('page-number').textContent = pages.length ? tr(`${page + 1} из ${pages.length}`, `${page + 1} of ${pages.length}`) : tr("0 из 0", "0 of 0");
    $('preview-count').textContent = `${countLabel(doc.blocks.reduce((a, b) => a + b.tasks.length, 0))} · ${pageLabel(pages.length)} A4`;
    document.querySelector('[data-action="prev"]').disabled = page === 0;
    document.querySelector('[data-action="next"]').disabled = page >= pages.length - 1;
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view())));
    document.querySelector('[data-action="zoom-in"]').disabled = zoom===150;
    document.querySelector('[data-action="zoom-out"]').disabled = zoom===25;
    $('export-title').textContent = tr("Печать и скачивание", "Print and download");
}
function mobile(v) {
    mobileView = v;
    $('workspace').dataset.mobileView = v;
    document.querySelectorAll('.gen-mobile-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.action === v)));
    showPage();
    document.querySelector('.gen-mobile-tabs').scrollIntoView({ block: 'start' });
}
function openPrint(download) {
    dialogState = { kind: 'print', download, sets: {} };
    const body = make('div', 'gen-dialog-body');
    try {
        for (const [v, title, desc] of [['color', tr("Цветной рабочий лист", "Color worksheet"), tr("Фирменное оформление", "Full-color design")], ['monochrome', tr("Чёрно-белый рабочий лист", "Black-and-white worksheet"), tr("Экономичная печать", "Ink-saving print")], ['solutions', tr("Ответы и решения", "Answers and worked solutions"), tr("Для проверки заданий", "For checking answers")]]) {
            const set = pageCache.get(doc,options,v);
            dialogState.sets[v] = set;
            const input = make('input');
            input.type = 'checkbox';
            input.value = v;
            input.checked = v === view();
            body.append(append(make('label', 'gen-choice'), input, append(make('span'), make('strong', '', title), make('small', '', desc)), make('small', '', tr(`${set.length} стр.`, `${pageLabel(set.length)}`))));
        }
    }
    catch {
        layoutError = tr("Одна из версий не помещается на листе.", "One version does not fit on the worksheet.");
        status();
        return;
    }
    if (download) {
        const format = make('select');
        format.id = 'export-format';
        for (const value of ['pdf', 'png']) {
            const option = make('option', '', value.toUpperCase());
            option.value = value;
            format.append(option);
        }
        body.prepend(append(make('label', 'gen-field'), make('span', '', tr("Формат файла", "File format")), format));
        body.append(make('p', 'gen-print-note'));
    }
    dialog(download ? tr("Скачать рабочий лист", "Download worksheet") : tr("Печать документа", "Print worksheet"), tr("Выберите нужные версии рабочего листа.", "Choose the worksheet versions you need."), body, [btn(tr("Отмена", "Cancel"), 'close'), btn(download ? tr("Скачать PDF", "Download PDF") : tr("Печать", "Print"), 'confirm-print', 'gen-button gen-primary')]);
    printSelection();
}
function printSelection() {
    const selected = [...dlg.querySelectorAll('input:checked')], n = selected.reduce((sum, e) => sum + dialogState.sets[e.value].length, 0);
    const confirm = dlg.querySelector('[data-action="confirm-print"]');
    dlg.querySelector('.gen-dialog-footer span').textContent = tr(`Выбрано: ${pageLabel(n)}`, `Selected: ${pageLabel(n)}`) + (dialogState.download && n >= 40 ? tr(" · Скачивание может занять несколько минут.", " · Preparing the download may take a few minutes.") : '');
    confirm.disabled = n === 0;
    if (dialogState.download) {
        const png = $('export-format').value === 'png';
        confirm.textContent = png ? (n > 1 ? tr("Скачать PNG (ZIP)", "Download PNG (ZIP)") : tr("Скачать PNG", "Download PNG")) : tr("Скачать PDF", "Download PDF");
        dlg.querySelector('.gen-print-note').textContent = png
            ? tr("А4, 300 dpi. Одна страница — PNG, несколько — ZIP-архив с отдельными изображениями.", "A4, 300 dpi. One page: PNG. Multiple pages: a ZIP of individual images.")
            : tr("PDF будет скачан на устройство. Формат А4, 300 dpi.", "The PDF will download to your device. A4, 300 dpi.");
    }
}
async function printSelected() {
    if (exporting || failed || layoutError || dialogState?.kind !== 'print') return;
    const chosen = [...dlg.querySelectorAll('input:checked')].flatMap(input => dialogState.sets[input.value]);
    if (!chosen.length) return;
    if (!dialogState.download) {
        const area = $('print-area');
        area.replaceChildren(...chosen.map(p => append(make('div','gen-print-sheet'), paper(p))));
        dlg.close();
        window.print();
        return;
    }
    const format = $('export-format').value;
    const png = format === 'png';
    const extension = png && chosen.length > 1 ? 'zip' : format;
    exporting = true;
    const controls = [...dlg.querySelectorAll('button,input,select')];
    controls.forEach(c=>c.disabled=true);
    const statusLine = dlg.querySelector('.gen-dialog-footer span');
    try {
        const create = png ? (await import('./print-png.js?v=7523e4ec7aa6')).createPrintPng : (await import('./print-pdf.js?v=35ed52ccaa29')).createPrintPdf;
        const label = format.toUpperCase();
        const blob = await create(chosen, (i,n)=> { statusLine.textContent=tr(`Формируем ${label}: ${i} из ${n}`, `Preparing ${label}: ${i} of ${n}`); });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href=url; a.download=(doc.metadata.title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,100)||tr("Рабочий лист", "Worksheet"))+'.'+extension;
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
        // Only a generic export event; no worksheet title, content or document ID.
        try { window.goatcounter?.count?.({path:`generator-${format}-export`,title:`Generator ${label} export`,event:true}); } catch { /* Analytics must not affect export. */ }
        dlg.close();
    } catch(e) {
        console.error('Worksheet export failed',e);
        dialogError(tr(`Не удалось скачать ${format.toUpperCase()}. Повторите попытку или используйте печать.`, `Could not download the ${format.toUpperCase()}. Try again or use Print.`));
    } finally {
        exporting=false;controls.forEach(c=>c.disabled=false);if(dlg.open)printSelection();
    }
}
function change(e) {
    const el = e.target, card = el.closest('[data-block]');
    if (el.id === 'sheet-title') {
        command('updateMetadata', { title: el.value });
        return;
    }
    if (['layout', 'show-name', 'show-class', 'show-date', 'show-example'].includes(el.id)) {
        options[{ 'layout': 'layout', 'show-name': 'name', 'show-class': 'class', 'show-date': 'date', 'show-example': 'example' }[el.id]] = el.type === 'checkbox' ? el.checked : el.value;
        persist();
        syncSettings();
        renderPreview();
        return;
    }
    if (dlg.contains(el)) {
        if (dialogState?.kind === 'print') {
            printSelection();
            return;
        }
        if (dialogState?.kind === 'block' && el.name) {
            const s = dialogState;
            s.params = readParams(dlg.querySelector('.gen-dialog-fields'), s.params);
            if (el.name === 'count') updateBlockDialog();
            else {
                if (el.name === 'wordType') {
                    s.type=el.value;
                    s.params={...defaults(s.type),difficulty:s.params.difficulty,count:s.params.count};
                }
                normalizeSubtype(s.type,s.params);
                const max=quantityLimit(s.type,s.params,s.blockId);
                if(max&&s.params.count>max)s.params.count=max;
                renderBlockDialog();
            }
            return;
        }
    }
    if (card && el.name) {
        const b = doc.blocks.find(x => x.id === card.dataset.block), p = normalizeSubtype(b.type, readParams(card, b.params));
        const max=quantityLimit(b.type,p,b.id);
        const reduced=el.name!=='count'&&max&&p.count>max;
        if(reduced)p.count=max;
        const err=issue(b.type,p,b.id);
        if (err) {
            // Restore the last valid number and keep the export consistent with the preview.
            renderBlocks();
            errorText=err+' '+tr("Настройки блока сохранены без изменений.", "Block settings are unchanged.");
            document.getElementById(`quantity-${b.id}-hint`).textContent=err;
            status();
            return;
        }
        if(command('editBlock', { blockId: b.id, params: p })&&reduced){
            errorText=tr(`Количество уменьшено до ${max}: больше уникальных заданий с этими настройками недоступно.`, `Quantity reduced to ${max}: no more unique exercises are available with these settings.`);
            document.getElementById(`quantity-${b.id}-hint`).textContent=tr(`Количество уменьшено до ${max}`, `Quantity reduced to ${max}`);
            status();
        }
    }
}
function click(e) {
    if(exporting)return;
    const el = e.target.closest('button');
    if (!el)
        return;
    const act = el.dataset.action, card = el.closest('[data-block]'), b = card && doc.blocks.find(x => x.id === card.dataset.block);
    if (el.dataset.view) {
        try {
            const previous = doc;
            doc = applyCommand(doc, { type: 'updateSettings', ...identity(), settings: { ...doc.settings, ...profile(el.dataset.view) } });
            if (doc===previous) return;
            persist();
            page = 0;
            renderPreview();
        }
        catch (e) {
            fail(errorMessage(e));
        }
        return;
    }
    if (act !== 'menu' && !el.closest('.gen-menu'))
        closeMenus();
    switch (act) {
        case 'settings': {
            const open=document.querySelector('.gen-settings').classList.toggle('expanded');
            el.setAttribute('aria-expanded',String(open));
            el.textContent=open?tr("Свернуть", "Collapse"):tr("Настроить", "Edit");
            break;
        }
        case 'constructor':
        case 'preview':
            mobile(act);
            break;
        case 'export-jump':
            $('gen-export').scrollIntoView({ block: 'start' });
            break;
        case 'add':
            openBlock();
            break;
        case 'edit':
            if (matchMedia('(max-width:850px)').matches)
                openBlock(b.type, b);
            else {
                expanded = expanded === b.id ? null : b.id;
                renderBlocks();
            }
            break;
        case 'menu':
            openMenu(card, b);
            break;
        case 'regenerate': {
            const p = card.querySelector('.gen-block-fields') ? normalizeSubtype(b.type, readParams(card, b.params)) : b.params, err = issue(b.type, p, b.id);
            if (err)
                fail(err);
            else
                command('regenerateBlock', { blockId: b.id, params: p });
            break;
        }
        case 'duplicate':
            command('duplicateBlock', { blockId: b.id }, () => {
                expanded = doc.blocks[doc.blocks.findIndex(x => x.id === b.id) + 1]?.id;
            });
            break;
        case 'remove':
            command('removeBlock', { blockId: b.id }, () => {
                if (expanded === b.id)
                    expanded = null;
            });
            break;
        case 'up':
        case 'down': {
            const i = doc.blocks.indexOf(b);
            command('moveBlock', { blockId: b.id, beforeBlockId: doc.blocks[i + (act === 'up' ? -1 : 2)]?.id ?? null });
            break;
        }
        case 'variant':
            command('createVariant', {}, () => {
                expanded = doc.blocks[0]?.id;
            });
            break;
        case 'new':
            dialogState = { kind: 'new' };
            dialog(tr("Создать новый лист", "Create new worksheet"), tr("Текущий рабочий лист будет заменён. Создать пустой документ?", "The current worksheet will be replaced. Create a blank worksheet?"), make('div', 'gen-dialog-body'), [btn(tr("Отмена", "Cancel"), 'close'), btn(tr("Создать новый лист", "Create new worksheet"), 'confirm-new', 'gen-button gen-primary')]);
            break;
        case 'clear-drafts':
            $('draft-status').textContent = '';
            dialogState = { kind: 'clear-drafts' };
            dialog(tr("Удалить черновики?", "Clear drafts?"), tr("Будут удалены все черновики генератора на русском и английском, включая текущий лист.", "This removes all Russian and English generator drafts, including the current worksheet."), make('div', 'gen-dialog-body'), [btn(tr("Отмена", "Cancel"), 'close'), btn(tr("Удалить черновики", "Clear drafts"), 'confirm-clear-drafts', 'gen-button gen-primary')]);
            break;
        case 'confirm-clear-drafts':
            clearDrafts();
            dlg.close();
            break;
        case 'confirm-new':
            resetWorksheet();
            persist();
            refresh();
            dlg.close();
            break;
        case 'close':
            dlg.close();
            break;
        case 'family':
            if(dialogState.type===el.dataset.family||el.dataset.family==='movement'&&isWord(dialogState.type))break;
            dialogState.type = el.dataset.family;
            dialogState.params = defaults(dialogState.type);
            const max=quantityLimit(dialogState.type,dialogState.params,dialogState.blockId);
            if(max)dialogState.params.count=Math.min(max,dialogState.params.count);
            renderBlockDialog();
            break;
        case 'confirm-block': {
            const s = dialogState;
            s.params = readParams(dlg.querySelector('.gen-dialog-fields'), s.params);
            const err = issue(s.type, s.params, s.blockId);
            if (err) {
                dialogError(err);
                break;
            }
            const ok = s.blockId ? command('editBlock', { blockId: s.blockId, params: s.params }) : command('addBlock', { blockType: s.type, params: s.params }, () => {
                expanded = doc.blocks.at(-1).id;
            });
            if (ok)
                dlg.close();
            else
                dialogError(errorText);
            break;
        }
        case 'step': {
            const n = el.parentElement.querySelector('input');
            n.value = Math.min(Number(n.max), Math.max(1, Number(n.value) + Number(el.dataset.delta)));
            n.dispatchEvent(new Event('change', { bubbles: true }));
            break;
        }
        case 'prev':
            page = Math.max(0, page - 1);
            showPage();
            break;
        case 'next':
            page = Math.min(pages.length - 1, page + 1);
            showPage();
            break;
        case 'zoom-in':
            zoom = Math.min(150, zoom + 25);
            showPage();
            break;
        case 'zoom-out':
            zoom = Math.max(25, zoom - 25);
            showPage();
            break;
        case 'zoom-reset':
            zoom = 75;
            showPage();
            break;
        case 'pdf':
        case 'print':
            openPrint(act === 'pdf');
            break;
        case 'confirm-print':
            printSelected();
            break;
    }
}
document.addEventListener('click', click);
document.addEventListener('change', change);
document.addEventListener('click', e => {
    if (!e.target.closest('.gen-menu,[data-action="menu"]'))
        closeMenus();
});
window.addEventListener('afterprint', () => $('print-area').replaceChildren());
matchMedia('(max-width:850px)').addEventListener('change', () => {renderBlocks();showPage();});
document.addEventListener('keydown', e=>{
    if(e.key==='Escape'&&!dlg.open){
        const menu=document.querySelector('.gen-menu');
        if(menu){const trigger=menu.closest('[data-block]').querySelector('[data-action="menu"]');closeMenus();trigger.focus();}
    }
});
dlg.addEventListener('cancel', e=>{if(exporting)e.preventDefault();});
await Promise.all([document.fonts.load('400 14px Nunito'),document.fonts.load('600 14px Nunito'),document.fonts.load('700 22px Nunito')]);
await document.fonts.ready;
start();
