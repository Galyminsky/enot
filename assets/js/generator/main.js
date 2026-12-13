import { createDocument, applyCommand, createProjection, createDraftStore } from './document/index.js';
import { arithmeticCapacity } from './core/arithmetic.js';
import { comparisonCapacity, MAX_COMPARISON_BLOCK_SIZE } from './core/comparison.js';
import { fractionCapacity } from './core/fractions.js';
import { equationCapacity, MAX_ADVANCED_EQUATION_BLOCK_SIZE } from './core/equations.js';
import { movementCapacity, movementScenarios } from './core/word-problems/movement.js';
import { geometryCapacity, geometryScenarios } from './core/word-problems/geometry.js';
import { shoppingCapacity, shoppingScenarios } from './core/word-problems/shopping.js';
import { workCapacity, workScenarios } from './core/word-problems/work.js';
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
const levels = { TEST: 'Начальная', EASY: 'Лёгкая', NORMAL: 'Средняя', HARD: 'Сложная' };
const families = { arithmetic: 'Арифметика', comparison: 'Сравнение', fractions: 'Дроби', equations: 'Уравнения', movement: 'Движение', geometry: 'Геометрия', shopping: 'Покупки', work: 'Работа' };
const ops = { addition: 'Сложение', subtraction: 'Вычитание', multiplication: 'Умножение', division: 'Деление' };
const formats = { result: 'Найти результат', 'missing-operand': 'Пропущенное число', mixed: 'Смешанный' };
const fractionNames = { mixed: 'Смешанные', 'identify-fraction': 'Определить дробь', numerator: 'Числитель', denominator: 'Знаменатель', compare: 'Сравнить дроби', reduce: 'Сократить дробь', addition: 'Сложение дробей', subtraction: 'Вычитание дробей', 'to-mixed-number': 'Выделить целую часть' };
const scenarios = { mixed: 'Смешанные', DISTANCE: 'Расстояние', SPEED: 'Скорость', TIME: 'Время', MEETING: 'Встречное движение', OPPOSITE_DIRECTIONS: 'Противоположное движение', CATCH_UP: 'Вдогонку', SQUARE_PERIMETER: 'Периметр квадрата', SQUARE_AREA: 'Площадь квадрата', RECTANGLE_AREA: 'Площадь прямоугольника', RECTANGLE_SIDE_BY_AREA: 'Сторона по площади', SQUARE_SIDE_BY_PERIMETER: 'Сторона квадрата по периметру', RECTANGLE_PERIMETER: 'Периметр прямоугольника', RECTANGLE_SIDE_BY_PERIMETER: 'Сторона по периметру', SQUARE_AREA_FROM_PERIMETER: 'Площадь квадрата по периметру', RECTANGLE_AREA_FROM_PERIMETER: 'Площадь по периметру', RECTANGLE_PERIMETER_FROM_AREA: 'Периметр по площади', ENLARGED_SQUARE_AREA: 'Увеличение площади квадрата', REDUCED_RECTANGLE_PERIMETER: 'Уменьшение периметра', COMPARE_RECTANGLE_AREAS: 'Сравнение площадей', RECTANGLE_AREA_INCREASE: 'Увеличение площади', COST: 'Стоимость', PRICE: 'Цена', QUANTITY: 'Количество', CHANGE: 'Сдача', TOTAL: 'Общая стоимость', REMAINDER: 'Остаток', VOLUME: 'Объём работы', PRODUCTIVITY: 'Производительность', JOINT_PRODUCTIVITY: 'Совместная производительность', JOINT_WORK: 'Совместная работа', JOINT_TIME: 'Время совместной работы', REMAINING: 'Оставшаяся работа' };
const eqNames = { mixed: 'Смешанные', X_PLUS_A: 'x + a = b', A_PLUS_X: 'a + x = b', X_MINUS_A: 'x − a = b', A_MINUS_X: 'a − x = b', ADD_RESULT: 'x = a + b', SUBTRACT_RESULT: 'x = a − b', X_TIMES_A: 'x × a = b', A_TIMES_X: 'a × x = b', MULTIPLY_RESULT: 'x = a × b', X_DIV_A: 'x ÷ a = b', A_DIV_X: 'a ÷ x = b', DIVIDE_RESULT: 'x = a ÷ b' };
for (const l of ['NORMAL', 'HARD'])
    for (let i = 1; i <= 8; i++)
        eqNames[`${l}_${i}`] = `Составное уравнение ${i}`;
const isWord = t => ['movement', 'geometry', 'shopping', 'work'].includes(t);
const scenarioApi = { movement: movementScenarios, geometry: geometryScenarios, shopping: shoppingScenarios, work: workScenarios };
const cap = { arithmetic: p => arithmeticCapacity(p.operation, p.difficulty), comparison: p => Math.min(comparisonCapacity(p.difficulty), MAX_COMPARISON_BLOCK_SIZE), fractions: p => fractionCapacity(p.difficulty, p.type), equations: p => equationCapacity(p.difficulty, p.template) ?? MAX_ADVANCED_EQUATION_BLOCK_SIZE, movement: p => movementCapacity(p.difficulty, p.scenario), geometry: p => geometryCapacity(p.difficulty, p.scenario), shopping: p => shoppingCapacity(p.difficulty, p.scenario), work: p => workCapacity(p.difficulty, p.scenario) };
const titleFor = b => b.type === 'arithmetic' ? ops[b.params.operation] : families[b.type];
const plural = (n, a, b, c) => `${n} ${n % 100 >= 11 && n % 100 <= 14 ? c : n % 10 === 1 ? a : n % 10 >= 2 && n % 10 <= 4 ? b : c}`;
const countLabel = n => plural(n, 'задание', 'задания', 'заданий');
const pageLabel = n => plural(n, 'страница', 'страницы', 'страниц');
const defaults = t => ({ difficulty: 'EASY', count: isWord(t) ? 2 : 6, ...(t === 'arithmetic' ? { operation: 'addition', format: 'result' } : t === 'fractions' ? { type: 'mixed' } : t === 'equations' ? { template: 'mixed' } : isWord(t) ? { scenario: 'mixed' } : {}) });
const UI_MAX_BLOCK_TASKS = 100, UI_MAX_DOCUMENT_TASKS = 500;
const store = createDraftStore(), key = 'enot.generator.active.v1', dlg = $('gen-dialog');
const initialOptions = () => ({ name: true, date: true, example: false, layout: 'auto' });
let doc, expanded, page = 0, zoom = 75, mobileView = 'constructor', failed = false, errorText = '', storageError = '', layoutError = '', pages = [], pageSets = {}, options = initialOptions(), dialogState;
const measureHost = make('div', 'gen-measure-host');
document.body.append(measureHost);
const identity = () => ({ documentId: doc.id, expectedRevision: doc.revision });
function persist() {
    const r = store.save(doc);
    if (!r.ok) {
        storageError = 'Черновик не сохранён. ' + (r.error.code === 'STORAGE_QUOTA' ? 'Хранилище заполнено.' : 'Хранилище недоступно или черновик изменён в другой вкладке.');
        return;
    }
    try {
        localStorage.setItem(key, JSON.stringify({ id: doc.id, options }));
        storageError = '';
    }
    catch {
        storageError = 'Не удалось сохранить настройки черновика.';
    }
}
function start() {
    try {
        const a = JSON.parse(localStorage.getItem(key) || 'null');
        if (a) {
            const r = store.load(a.id);
            if (r.ok && r.document) {
                doc = r.document;
                options = { ...options, ...a.options };
            }
            else
                storageError = 'Не удалось восстановить черновик. Сохранённые данные не удалены.';
        }
    }
    catch {
        storageError = 'Хранилище черновиков недоступно.';
    }
    if (!doc) {
        doc = createDocument({ title: 'Математические задания' });
        doc = applyCommand(doc, { type: 'addBlock', ...identity(), blockType: 'arithmetic', params: defaults('arithmetic') });
        if (!storageError)
            persist();
    }
    expanded = doc.blocks[0]?.id;
    refresh();
}
function errorMessage(e) {
    return e?.code === 'INVALID_PARAMS' ? 'Выбранный тип или количество заданий недоступны для этого уровня.' : e?.code === 'LIMIT_EXCEEDED' ? 'Достигнут предел объёма документа.' : 'Не удалось обновить задания. Предыдущая корректная версия сохранена.';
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
        const additional = type === 'addBlock' ? args.params.count : type === 'duplicateBlock' ? source.tasks.length : type === 'regenerateBlock' && args.params ? args.params.count - source.tasks.length : 0;
        if (additional > 0 && sum + additional > UI_MAX_DOCUMENT_TASKS) {
            fail(`Рабочий лист может содержать не более ${UI_MAX_DOCUMENT_TASKS} заданий. Уменьшите количество.`);
            return false;
        }
        doc = applyCommand(doc, { type, ...identity(), ...args });
        if (!['updateSettings', 'updateMetadata', 'moveBlock'].includes(type)) {
            failed = false;
            errorText = '';
        }
        page = 0;
        after?.();
        persist();
        refresh();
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
    $('show-date').checked = options.date;
    $('show-example').checked = options.example;
    $('settings-summary').replaceChildren(make('span', '', 'Название листа'), make('strong', '', doc.metadata.title || 'Без названия'), make('span', '', `Язык: Русский · Компоновка: ${options.layout === 'single' ? 'Одна страница А4' : 'Автоматически'}`), btn('Настроить документ', 'settings', 'gen-button gen-full'));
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
function countField(p) {
    const n = make('input');
    n.type = 'number';
    n.name = 'count';
    n.min = 1;
    n.max = UI_MAX_BLOCK_TASKS;
    n.value = p.count;
    n.setAttribute('aria-label', 'Количество заданий');
    const minus = btn('−', 'step', ''), plus = btn('+', 'step', '');
    minus.dataset.delta = -1;
    plus.dataset.delta = 1;
    minus.setAttribute('aria-label', 'Уменьшить количество');
    plus.setAttribute('aria-label', 'Увеличить количество');
    return field('Количество', append(make('div', 'gen-stepper'), minus, n, plus));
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
function fields(type, p, inline = false) {
    const wrap = make('div', 'gen-block-fields');
    let top = make('div', 'gen-grid');
    if (inline) {
        const direction = select('family', { arithmetic: 'Арифметика', comparison: 'Сравнение', fractions: 'Дроби', equations: 'Уравнения', word: 'Текстовые задачи' }, isWord(type) ? 'word' : type);
        direction.disabled = true;
        top.append(field('Направление', direction));
    }
    if (type === 'arithmetic')
        top.append(field('Тип задания', select('operation', ops, p.operation)));
    if (isWord(type)) {
        const t = select('wordType', Object.fromEntries(Object.entries(families).filter(([k]) => isWord(k))), type);
        t.disabled = inline;
        top.append(field('Тема', t));
    }
    if (top.children.length)
        wrap.append(top);
    if (type === 'fractions' || type === 'equations' || isWord(type)) {
        const k = type === 'fractions' ? 'type' : type === 'equations' ? 'template' : 'scenario';
        const labels = type === 'fractions' ? fractionNames : type === 'equations' ? eqNames : scenarios;
        const choices = isWord(type) ? ['mixed', ...scenarioApi[type](p.difficulty)] : allowed(type, p, k, labels);
        wrap.append(field(isWord(type) ? 'Тип задачи' : 'Тип задания', select(k, Object.fromEntries(choices.map(v => [v, labels[v] || v])), p[k])));
    }
    if (type === 'arithmetic' && !inline)
        wrap.append(field('Формат', select('format', formats, p.format)));
    wrap.append(append(make('div', 'gen-grid gen-count-row'), field('Сложность', select('difficulty', levels, p.difficulty)), countField(p)));
    if (type === 'arithmetic') {
        if (inline)
            wrap.append(field('Формат', select('format', formats, p.format)));
        const factor = ['multiplication', 'division'].includes(p.operation), range = factor ? { TEST: 3, EASY: 5, NORMAL: 10, HARD: 12 }[p.difficulty] : { TEST: 10, EASY: 10, NORMAL: 20, HARD: 30 }[p.difficulty];
        const r = make('input');
        r.readOnly = true;
        r.value = factor ? `Таблица до ${range}` : `В пределах ${range}`;
        wrap.append(field('Диапазон', r));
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
function issue(type, p) {
    try {
        const max = Math.min(cap[type](p), UI_MAX_BLOCK_TASKS);
        return Number.isInteger(p.count) && p.count > 0 && p.count <= max ? '' : `Доступно не более ${max} уникальных заданий для выбранных настроек.`;
    }
    catch {
        return 'Проверьте тип задания и уровень сложности.';
    }
}
function renderBlocks() {
    const list = $('block-list');
    list.replaceChildren();
    $('block-count').textContent = plural(doc.blocks.length, 'блок', 'блока', 'блоков');
    doc.blocks.forEach((b, i) => {
        const card = make('article', 'gen-block');
        card.dataset.block = b.id;
        const label = append(make('div', 'gen-block-name'), make('span', 'gen-block-index', String(i + 1).padStart(2, '0')), make('span', '', titleFor(b)));
        const more = btn('···', 'menu', 'gen-icon');
        more.setAttribute('aria-label', `Действия блока ${i + 1}`);
        more.setAttribute('aria-expanded', 'false');
        card.append(append(make('div', 'gen-block-header'), label, btn(expanded === b.id && !matchMedia('(max-width:850px)').matches ? 'Свернуть ⌃' : 'Изменить', 'edit', 'gen-text gen-edit'), more), make('div', 'gen-block-meta', `${levels[b.params.difficulty]} · ${countLabel(b.tasks.length)}`));
        if (expanded === b.id) {
            card.classList.add('gen-expanded');
            const f = fields(b.type, b.params, true);
            f.append(btn('Обновить задания', 'regenerate', 'gen-text'));
            card.append(f);
        }
        list.append(card);
    });
    if (!doc.blocks.length)
        list.append(make('p', 'gen-empty', 'Добавьте первый блок заданий, чтобы создать рабочий лист.'));
    document.querySelectorAll('[data-action="variant"]').forEach(b => b.disabled = !doc.blocks.length);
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
    for (const [label, act, disabled] of [['Обновить задания', 'regenerate', false], ['Дублировать', 'duplicate', false], ['Переместить выше', 'up', i === 0], ['Переместить ниже', 'down', i === doc.blocks.length - 1], ['Удалить блок', 'remove', false]]) {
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
    h.querySelector('button').setAttribute('aria-label', 'Закрыть');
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
    renderBlockDialog();
}
function renderBlockDialog() {
    const s = dialogState, body = make('div', 'gen-dialog-body gen-dialog-grid'), fam = make('div', 'gen-family-list');
    for (const [k, name, desc] of [['arithmetic', 'Арифметика', 'Четыре действия'], ['comparison', 'Сравнение', 'Числа и выражения'], ['fractions', 'Дроби', 'Восемь типов заданий'], ['equations', 'Уравнения', 'От простых до составных'], ['movement', 'Текстовые задачи', 'Движение, геометрия и другие']]) {
        const b = btn(name, 'family', 'gen-family');
        b.dataset.family = k;
        b.append(make('small', '', desc));
        b.setAttribute('aria-pressed', String(k === s.type || k === 'movement' && isWord(s.type)));
        b.disabled = !!s.blockId;
        fam.append(b);
    }
    const f = fields(s.type, s.params);
    f.classList.add('gen-dialog-fields');
    if (s.blockId && isWord(s.type))
        f.querySelector('[name=wordType]').disabled = true;
    body.append(fam, append(make('div'), make('h2', '', families[s.type]), f));
    dialog(s.blockId ? 'Редактировать блок' : 'Добавить блок', 'Выберите направление и настройте задания.', body, [btn('Отмена', 'close'), btn(s.blockId ? 'Сохранить' : 'Добавить блок', 'confirm-block', 'gen-button gen-primary')], `Новый блок · ${countLabel(s.params.count)}`);
}
function profile(v) {
    return v === 'solutions' ? { mode: 'solutions', colorMode: 'color' } : { mode: 'worksheet', colorMode: v === 'monochrome' ? 'monochrome' : 'color' };
}
function view() {
    return doc.settings.mode !== 'worksheet' ? 'solutions' : doc.settings.colorMode;
}
function heading(b) {
    return b.type === 'arithmetic' ? `Выполни ${ops[b.params.operation].toLowerCase()}` : b.type === 'comparison' ? 'Сравни числа и выражения' : b.type === 'fractions' ? 'Выполни задания с дробями' : b.type === 'equations' ? 'Реши уравнения' : 'Реши задачи: ' + families[b.type].toLowerCase();
}
function paper(v) {
    const s = make('article', 'gen-paper' + (v === 'monochrome' ? ' gen-paper-mono' : '') + (v === 'solutions' ? ' gen-paper-solutions' : ''));
    const logo = make('img');
    logo.src = '/assets/images/illustrations/enot-kids-logo.webp';
    logo.alt = 'enot.kids';
    logo.width = 768;
    logo.height = 262;
    s.append(append(make('div', 'gen-paper-head'), make('strong', '', v === 'solutions' ? 'ОТВЕТЫ И РЕШЕНИЯ' : 'РАБОЧИЙ ЛИСТ'), logo), make('h3', '', doc.metadata.title || 'Математические задания'));
    const info = make('div', 'gen-student');
    if (v !== 'solutions') {
        if (options.name)
            info.append(make('span', '', 'Имя ____________________'));
        if (options.date)
            info.append(make('span', '', 'Дата __________'));
    }
    s.append(info, make('div', 'gen-paper-body'), append(make('div', 'gen-paper-foot'), make('span', '', 'enot.kids'), make('span', 'gen-sheet-page', '1 / 1')));
    return s;
}
function taskNode(t, type, v) {
    const c = append(make('div'), make('p', '', t.statement.replaceAll('□', '____')));
    if (t.diagram) {
        const dia = make('div', 'gen-diagram');
        dia.setAttribute('aria-label', `Закрашено ${t.diagram.shadedParts} из ${t.diagram.totalParts} частей`);
        for (let i = 0; i < t.diagram.totalParts; i++)
            dia.append(make('span', i < t.diagram.shadedParts ? 'filled' : ''));
        c.append(dia);
    }
    if (v === 'solutions') {
        c.append(make('p', 'gen-answer', 'Ответ: ' + t.answer));
        for (const step of t.steps || []) {
            const text = typeof step === 'string' ? step : [step.expression, step.explanation].filter(Boolean).join(' · ');
            if (text)
                c.append(make('p', 'gen-solution-step', text));
        }
    }
    else if (isWord(type))
        c.append(make('div', 'gen-writing'), make('p', '', 'Ответ: __________________________'));
    else if (type === 'equations' || type === 'fractions')
        c.append(make('p', '', '________________'));
    return append(make('div', 'gen-task'), make('b', '', `${t.number}.`), c);
}
function groupNode(b, i, continued, v) {
    return append(make('section', 'gen-paper-group' + (isWord(b.type) || v === 'solutions' ? ' gen-long' : '')), make('h4', '', `${i + 1}. ${heading(b)}${continued ? ' (продолжение)' : ''}`));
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
    return b.type === 'comparison' ? 'Сначала вычисли значения обеих сторон, затем сравни их.' : b.type === 'fractions' ? 'Определи, что требуется найти, и используй правило для данного вида дробей.' : b.type === 'equations' ? 'Найди неизвестное обратным действием, затем выполни проверку.' : isWord(b.type) ? 'Запиши известные величины, выбери действие и укажи единицу измерения.' : 'Определи неизвестное и выполни соответствующее действие.';
}
function measurePages(v) {
    if (doc.blocks.reduce((n, b) => n + b.tasks.length, 0) > UI_MAX_DOCUMENT_TASKS)
        throw Error('LAYOUT_LIMIT');
    const projection = createProjection(doc, profile(v)), showExample = options.example && v !== 'solutions', result = [];
    if (!doc.blocks.length)
        return result;
    let sheet, body, group;
    const newPage = () => {
        sheet = paper(v);
        measureHost.replaceChildren(sheet);
        body = sheet.querySelector('.gen-paper-body');
        result.push(sheet);
    };
    newPage();
    for (const [i, b] of doc.blocks.entries()) {
        group = groupNode(b, i, false, v);
        body.append(group);
        if (showExample)
            group.append(make('p', 'gen-example', 'Пример решения: ' + exampleFor(b)));
        for (const [j, t] of projection.blocks[i].tasks.entries()) {
            const node = taskNode(t, b.type, v);
            group.append(node);
            if (body.scrollHeight > body.clientHeight + 1) {
                node.remove();
                if (!group.querySelector('.gen-task'))
                    group.remove();
                if (!body.children.length)
                    throw Error('TASK_TOO_TALL');
                newPage();
                group = groupNode(b, i, j > 0, v);
                body.append(group);
                if (showExample && j === 0)
                    group.append(make('p', 'gen-example', 'Пример решения: ' + exampleFor(b)));
                group.append(node);
                if (body.scrollHeight > body.clientHeight + 1)
                    throw Error('TASK_TOO_TALL');
            }
        }
    }
    measureHost.replaceChildren();
    result.forEach((s, i) => s.querySelector('.gen-sheet-page').textContent = `${i + 1} / ${result.length}`);
    return result;
}
function renderPreview() {
    layoutError = '';
    try {
        const next = { color: measurePages('color'), monochrome: measurePages('monochrome'), solutions: measurePages('solutions') };
        pageSets = next;
        pages = pageSets[view()];
        page = Math.min(page, Math.max(0, pages.length - 1));
        if (options.layout === 'single' && pageSets.color.length > 1)
            layoutError = 'Задания не помещаются на одну страницу А4. Выберите автоматическую компоновку или уменьшите количество заданий.';
    }
    catch {
        layoutError = 'Не удалось разместить задания на листе. Уменьшите объём документа.';
        measureHost.replaceChildren();
    }
    showPage();
    status();
}
function showPage() {
    const slot = $('paper-slot');
    slot.replaceChildren(pages.length ? pages[page].cloneNode(true) : make('p', 'gen-empty', 'Предпросмотр появится после добавления заданий.'));
    slot.dataset.zoom = String(zoom);
    $('zoom-label').textContent = mobileView === 'preview' && zoom === 75 ? 'По ширине' : `${zoom}%`;
    $('page-number').textContent = pages.length ? `${page + 1} из ${pages.length}` : '0 из 0';
    $('preview-count').textContent = `${countLabel(doc.blocks.reduce((a, b) => a + b.tasks.length, 0))} · ${pageLabel(pages.length)} А4`;
    document.querySelector('[data-action="prev"]').disabled = page === 0;
    document.querySelector('[data-action="next"]').disabled = page >= pages.length - 1;
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view())));
    $('export-title').textContent = pages.length ? `PDF · ${pageLabel(Object.values(pageSets).reduce((n, set) => n + set.length, 0))}` : 'PDF';
}
function mobile(v) {
    mobileView = v;
    $('workspace').dataset.mobileView = v;
    document.querySelectorAll('.gen-mobile-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.action === v)));
    showPage();
    $('workspace').scrollIntoView({ block: 'start' });
}
function openPrint(pdf) {
    dialogState = { kind: 'print', pdf, sets: {} };
    const body = make('div', 'gen-dialog-body');
    try {
        for (const [v, title, desc] of [['color', 'Цветной рабочий лист', 'Фирменное оформление'], ['monochrome', 'Чёрно-белый рабочий лист', 'Экономичная печать'], ['solutions', 'Ответы и решения', 'Для проверки заданий']]) {
            const set = pageSets[v];
            dialogState.sets[v] = set;
            const input = make('input');
            input.type = 'checkbox';
            input.value = v;
            input.checked = v === view();
            body.append(append(make('label', 'gen-choice'), input, append(make('span'), make('strong', '', title), make('small', '', desc)), make('small', '', `${set.length} стр.`)));
        }
    }
    catch {
        layoutError = 'Одна из версий не помещается на листе.';
        status();
        return;
    }
    if (pdf)
        body.append(make('p', 'gen-print-note', 'PDF сохраняется через системный диалог печати: выберите «Сохранить как PDF».'));
    dialog(pdf ? 'Скачать PDF' : 'Печать документа', 'Выберите нужные версии рабочего листа.', body, [btn('Отмена', 'close'), btn(pdf ? 'Открыть сохранение PDF' : 'Печать', 'confirm-print', 'gen-button gen-primary')]);
    printSelection();
}
function printSelection() {
    const selected = [...dlg.querySelectorAll('input:checked')], n = selected.reduce((sum, e) => sum + dialogState.sets[e.value].length, 0);
    dlg.querySelector('.gen-dialog-footer span').textContent = `Выбрано: ${pageLabel(n)}`;
    dlg.querySelector('[data-action="confirm-print"]').disabled = n === 0;
}
function printSelected() {
    const area = $('print-area');
    area.replaceChildren();
    for (const input of dlg.querySelectorAll('input:checked'))
        for (const p of dialogState.sets[input.value])
            area.append(append(make('div', 'gen-print-sheet'), p.cloneNode(true)));
    if (!area.children.length)
        return;
    dlg.close();
    window.print();
}
function change(e) {
    const el = e.target, card = el.closest('[data-block]');
    if (el.id === 'sheet-title') {
        command('updateMetadata', { title: el.value });
        return;
    }
    if (['layout', 'show-name', 'show-date', 'show-example'].includes(el.id)) {
        options[{ 'layout': 'layout', 'show-name': 'name', 'show-date': 'date', 'show-example': 'example' }[el.id]] = el.type === 'checkbox' ? el.checked : el.value;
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
            if (el.name === 'wordType') {
                s.type = el.value;
                s.params = defaults(s.type);
            }
            else
                normalizeSubtype(s.type, s.params);
            if (el.name === 'count') {
                dlg.querySelector('.gen-dialog-footer span').textContent = `Новый блок · ${countLabel(s.params.count)}`;
            }
            else
                renderBlockDialog();
            return;
        }
    }
    if (card && el.name) {
        const b = doc.blocks.find(x => x.id === card.dataset.block), p = normalizeSubtype(b.type, readParams(card, b.params)), err = issue(b.type, p);
        if (err) {
            fail(err);
            return;
        }
        command('regenerateBlock', { blockId: b.id, params: p });
    }
}
function click(e) {
    const el = e.target.closest('button');
    if (!el)
        return;
    const act = el.dataset.action, card = el.closest('[data-block]'), b = card && doc.blocks.find(x => x.id === card.dataset.block);
    if (el.dataset.view) {
        try {
            doc = applyCommand(doc, { type: 'updateSettings', ...identity(), settings: { ...doc.settings, ...profile(el.dataset.view) } });
            persist();
            page = 0;
            pages = pageSets[view()] || [];
            showPage();
            status();
        }
        catch (e) {
            fail(errorMessage(e));
        }
        return;
    }
    if (act !== 'menu' && !el.closest('.gen-menu'))
        closeMenus();
    switch (act) {
        case 'settings':
            document.querySelector('.gen-settings').classList.toggle('expanded');
            break;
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
            const p = card.querySelector('.gen-block-fields') ? normalizeSubtype(b.type, readParams(card, b.params)) : b.params, err = issue(b.type, p);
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
            dialog('Создать новый лист', 'Текущий рабочий лист будет заменён. Создать пустой документ?', make('div', 'gen-dialog-body'), [btn('Отмена', 'close'), btn('Создать новый лист', 'confirm-new', 'gen-button gen-primary')]);
            break;
        case 'confirm-new':
            doc = createDocument({ title: 'Математические задания' });
            options = initialOptions();
            expanded = null;
            failed = false;
            errorText = '';
            page = 0;
            persist();
            refresh();
            dlg.close();
            break;
        case 'close':
            dlg.close();
            break;
        case 'family':
            dialogState.type = el.dataset.family;
            dialogState.params = defaults(dialogState.type);
            renderBlockDialog();
            break;
        case 'confirm-block': {
            const s = dialogState;
            s.params = readParams(dlg.querySelector('.gen-dialog-fields'), s.params);
            const err = issue(s.type, s.params);
            if (err) {
                dialogError(err);
                break;
            }
            const ok = s.blockId ? command('regenerateBlock', { blockId: s.blockId, params: s.params }) : command('addBlock', { blockType: s.type, params: s.params }, () => {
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
            n.value = Math.min(UI_MAX_BLOCK_TASKS, Math.max(1, Number(n.value) + Number(el.dataset.delta)));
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
matchMedia('(max-width:850px)').addEventListener('change', renderBlocks);
await document.fonts.ready;
start();
