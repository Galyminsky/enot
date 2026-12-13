# 06.3. Модель документа математических рабочих листов

**Статус: реализовано.** Исходное архитектурное решение принято с корректировками пользователя; этот же файл служит справкой реализованного контракта, дополнительные архитектурные документы не создавались.

Контрольный HEAD реализации: `f685719255d5bf72929e3328c1dc9c95f2bb030f`. Математический компонент: `965dbfb1a8798a0d298148ab3a4ad1680e1ea4dd`. Новые модули не подключены к существующим страницам: UX/UI, core, i18n, CSS, CI и зависимости не изменены.

## 1. Основные решения и внесённые корректировки

- Единственный источник математических данных — `Document.blocks[].tasks[].math`: полный snapshot результата одного из восьми генераторов. Здесь сохраняются AST, дроби, ответы, единицы, context, unknownPosition и templateVariant. Готовые тексты/страницы в Document не записываются.
- Блоки и задания имеют стабильные UUID-ID; порядок задаётся только массивами. Команды атомарны: один новый корректный immutable snapshot либо ошибка, без частичного изменения исходного.
- **Duplicate копирует параметры и генерирует новые задания**, с новым seed и новыми ID; это не копирование прежних математических payload. Regenerate сохраняет ID блока и заменяет только его задания.
- **Импорт не использует replay и не требует совпадения coreRevision/RNG.** Сохранённая математика проверяется по совместимому wire-контракту и математическим тождествам, не по текущим учебным диапазонам и вероятностям ядра. Обновление движка не перезаписывает старый черновик.
- Все неизменённые блоки/tasks/math сохраняют ссылочную идентичность. Приватные WeakMap отмечают проверенные корни/блоки и хранят уже подготовленные wire-фрагменты; правки оформления не копируют, не обходят и не проверяют заново math.
- Реализованы LocalStorage, три режима содержимого, два цветовых режима, read-only текстовая проекция и производная Page-модель с внешним измерителем. Таймеры autosave и UI не добавлялись.

## 2. Данные и версии

~~~text
Document = {schemaVersion: 1, id, revision, metadata, settings, blocks: Block[]}
Block = {id, type, params, generation: {coreRevision, rngAlgorithm, seed}, tasks: Task[]}
Task = {id, math: CoreTask}
~~~

`metadata`: title, createdAt, updatedAt (UTC ISO), variantNumber, derivedFrom. Новый независимый документ: revision 0, title `""`, variantNumber 1, derivedFrom null, blocks []. ID имеют вид `doc_<UUID-v4>`, `blk_<UUID-v4>`, `tsk_<UUID-v4>`; они не выводятся из позиции/seed/ответа. Даты не заменяют логический revision.

`settings`:

~~~json
{
  "locale": "ru",
  "mode": "worksheet",
  "colorMode": "color",
  "page": {"paper": "A4", "orientation": "portrait", "marginMm": 12},
  "style": {"columns": 1, "fontSizePt": 12}
}
~~~

Mode: `worksheet | answers | solutions`; colorMode: `color | monochrome`. Ориентации: portrait/landscape; columns 1…4; fontSizePt (0,200]; marginMm [0,105). Эти значения — контракт данных/производного макета, не изменение утверждённого дизайна сайта. Для фактического размещения проверяется полезная ширина/высота. Пока существует только русский текстовый слой, неизвестный locale даёт UNSUPPORTED_LOCALE.

SchemaVersion определяет формат документа и вложенных payload. CoreRevision и rngAlgorithm — **происхождение**, а не условие восстановления. Новая генерация использует текущую ревизию и lcg32-v1: `state = (Math.imul(state, 1664525) + 1013904223) >>> 0; random = state / 4294967296`. Seed — uint32, свой для каждого блока; UUID/clock/выбор seed не потребляют RNG генерации.

Полный пример (payload действительно получены ядром на arithmetic seed 42 и movement seed 7; ID/даты иллюстративные):

~~~json
{
  "schemaVersion": 1,
  "id": "doc_11111111-1111-4111-8111-111111111111",
  "revision": 0,
  "metadata": {
    "title": "Математика",
    "createdAt": "2026-12-13T00:00:00.000Z",
    "updatedAt": "2026-12-13T00:00:00.000Z",
    "variantNumber": 1,
    "derivedFrom": null
  },
  "settings": {
    "locale": "ru",
    "page": {
      "paper": "A4",
      "orientation": "portrait",
      "marginMm": 12
    },
    "style": {
      "columns": 1,
      "fontSizePt": 12
    },
    "mode": "worksheet",
    "colorMode": "color"
  },
  "blocks": [
    {
      "id": "blk_22222222-2222-4222-8222-222222222222",
      "type": "arithmetic",
      "params": {
        "operation": "addition",
        "difficulty": "EASY",
        "format": "mixed",
        "count": 2
      },
      "generation": {
        "coreRevision": "965dbfb1a8798a0d298148ab3a4ad1680e1ea4dd",
        "rngAlgorithm": "lcg32-v1",
        "seed": 42
      },
      "tasks": [
        {
          "id": "tsk_33333333-3333-4333-8333-333333333333",
          "math": {
            "operation": "addition",
            "difficulty": "EASY",
            "firstOperand": 0,
            "secondOperand": 6,
            "result": 6,
            "unknownPosition": "result",
            "answer": 6
          }
        },
        {
          "id": "tsk_44444444-4444-4444-8444-444444444444",
          "math": {
            "operation": "addition",
            "difficulty": "EASY",
            "firstOperand": 2,
            "secondOperand": 2,
            "result": 4,
            "unknownPosition": "second-operand",
            "answer": 2
          }
        }
      ]
    },
    {
      "id": "blk_55555555-5555-4555-8555-555555555555",
      "type": "movement",
      "params": {
        "difficulty": "TEST",
        "scenario": "DISTANCE",
        "count": 1
      },
      "generation": {
        "coreRevision": "965dbfb1a8798a0d298148ab3a4ad1680e1ea4dd",
        "rngAlgorithm": "lcg32-v1",
        "seed": 7
      },
      "tasks": [
        {
          "id": "tsk_66666666-6666-4666-8666-666666666666",
          "math": {
            "category": "MOVEMENT",
            "difficulty": "TEST",
            "scenario": "DISTANCE",
            "firstObject": "PEDESTRIAN",
            "secondObject": null,
            "data": {
              "speedKmPerHour": 6,
              "timeHours": 3
            },
            "solutionSteps": [
              {
                "operation": "multiplication",
                "left": 6,
                "right": 3,
                "result": 18,
                "resultUnit": "KILOMETERS"
              }
            ],
            "answer": 18,
            "answerUnit": "KILOMETERS",
            "templateVariant": 1
          }
        }
      ]
    }
  ]
}
~~~

Params сохраняют difficulty/count и selectors своего типа: arithmetic — operation/format; comparison — без selector; fractions — type; equations — template; четыре word-семейства — scenario. Новые рецепты проверяются публичными capacity API; comparison дополнительно ограничен 10000, advanced equations — 1000. Неизвестная старому движку комбинация в историческом snapshot не блокирует чтение/оформление; только явная новая генерация требует актуального поддерживаемого рецепта.

## 3. Публичный API

Импорт из `assets/js/generator/document/index.js`:

~~~text
createDocument({title?, settings?} = {}, env?) -> Document
applyCommand(document, command, env?) -> Document
validateDocument(value) -> ValidationIssue[]
serializeDocument(document) -> string
deserializeDocument(json) -> Document
createDraftStore({storage?, keyPrefix?} = {}) -> {save, load, list, remove}
createProjection(document, overrides = {}) -> Projection
paginateDocument(document, options) -> PageSet
isPageSetCurrent(pageSet, document, options = {}) -> boolean
~~~

Также экспортируются DocumentError, LIMITS, SCHEMA_VERSION, CORE_REVISION, BLOCK_TYPES. Env: `now()`, `newId(kind)`, `nextSeed()`; defaults используют UTC Date и Web Crypto, тесты подставляют свои фабрики. Env и его функции не сериализуются. Если криптографический API недоступен, можно передать фабрики; иначе возвращается ошибка ENTROPY_UNAVAILABLE, без частичного документа.

Command всегда содержит type, documentId, expectedRevision. Вход — только snapshot, ранее созданный/импортированный моделью; произвольный объект, даже Object.freeze, отклоняется UNVALIDATED_DOCUMENT.

| type | Аргументы | Результат |
|---|---|---|
| addBlock | blockType, params, seed?, beforeBlockId? | Вставка перед ID или в конец; полная генерация до публикации |
| regenerateBlock | blockId, params?, seed? | Атомарная замена params/generation/tasks того же типа; Block.id сохраняется |
| duplicateBlock | blockId, seed?, beforeBlockId? | Новая генерация с копией params, новым seed и ID; default позиция сразу после исходного |
| removeBlock | blockId | Удаление одного блока, в том числе последнего |
| moveBlock | blockId, beforeBlockId | Перенос перед ID; null — конец; существующая позиция/ссылка на себя — no-op |
| updateSettings | settings | Полная замена нормализованных настроек, без изменения blocks/math |
| updateMetadata | title | Изменение заголовка; системные metadata напрямую не редактируются |
| createVariant | seedsByBlockId? | Новый Document со всеми новыми ID/seed, прежними params/settings и ссылкой derivedFrom |

Regenerate params — полная замена рецепта; если не переданы, берутся исходные. Default seed regeneration/duplicate/variant отличается от прежнего. Явный прежний seed разрешён только regenerate для точного повтора; duplicate/variant его отклоняют. От совпавшего случайного seed избавляются сдвигом на 1 по uint32, без retry loop.

Каждая успешная правка повышает revision на 1 и обновляет updatedAt. No-op возвращает ту же ссылку, не обращаясь к env. CreateVariant имеет новый Document.id, revision 0, variantNumber+1 и derivedFrom; исходный документ не меняется. Ошибка последнего блока/ID factory не выдаёт частичный вариант.

Пример использования:

~~~javascript
import {createDocument, applyCommand, createProjection, createDraftStore} from './assets/js/generator/document/index.js';
let document = createDocument({title: 'Математика'});
document = applyCommand(document, {
  type: 'addBlock', documentId: document.id, expectedRevision: document.revision,
  blockType: 'arithmetic',
  params: {operation: 'addition', difficulty: 'EASY', format: 'mixed', count: 20}
});
const solutions = createProjection(document, {mode: 'solutions', colorMode: 'monochrome'});
const drafts = createDraftStore();
const saved = drafts.save(document); // проверить saved.ok; сбой не означает успешного сохранения
const loaded = drafts.load(document.id); // проверить loaded.ok до использования loaded.document
~~~

Разные seed не гарантируют разных математических фактов: каталоги конечны. Гарантируются новая генерация/экземпляры/происхождение, а не глобальная уникальность между блоками/вариантами. Поэкземплярное редактирование задач не вводилось; порядок задач сохраняет ядро.

## 4. Владение, structural sharing, атомарность

Корни/блоки регистрируются приватно после проверки/генерации и глубоко замораживаются. Core payload один раз отделяется structuredClone от владения ядра. Изменение title/settings сохраняет **тот же массив blocks**, каждый Block/Task/math и IDs. Move/remove копируют только массив ссылок; regenerate/duplicate/add создают только новые математические ветви.

В metadata-only операции не вызываются генераторы, validateMath или повторная сериализация блока. Wire-фрагмент и размер UTF-8 блока готовятся один раз. Для нового корня обновляются небольшой header, суммарный бюджет и ссылки на существующие фрагменты. WeakMap не удерживает отброшенные корни от GC и не является вторым редактируемым математическим источником.

Операция сначала проверяет ID/ревизию/рецепт/лимиты, строит результат вне исходного snapshot, затем проверяет целостность/размер и публикует один frozen Document. При исключении исходный объект неизменен. Уже выданные UUID, значения clock/seed и кэши ядра не откатываются — они не являются данными документа.

ExpectedRevision сравнивается с переданным snapshot, не с глобальным store. Для будущего async UI контроллер должен сравнить активную ссылку/id/revision перед публикацией. Undo/redo, event bus, очереди, Worker и глобальная CAS-транзакция не добавлены.

## 5. Валидация и совместимость черновиков

На импорте проверяются JSON-структура, лимиты, известная schemaVersion, поля, UUID/уникальность ID, связи params/count/difficulty/подтипов и сохранённая математика. Проверка версии/структуры не требует версии текущего генератора:

- Арифметические тождества и точное деление проверяются на BigInt; неизвестные операнды должны иметь единственное значение.
- Comparison проверяет значения выражений и знак; текущие вероятности/классификатор сложности не пересчитываются.
- Fraction проверяет эквивалентность/результаты/сокращение и смешанное число без floating-point сравнения.
- Equation проверяет AST, одну переменную, точное вычисление при answer и ненулевой линейный числитель разности рациональных выражений — единственность решения не зависит от нынешнего перечня уровней.
- Для 33 word-сценариев проверяются семантические данные, единицы, последовательность действий и итог, без повторения генеративных диапазонов/вероятностей.

Математические canonical keys проверяют уникальность внутри блока; ID не заменяет математическую идентичность. Полная проверка выполняется только для недоверенного импорта/public validate непроверенного объекта. Данные неизменённых зарегистрированных ветвей не проверяются повторно.

Unknown coreRevision/rngAlgorithm сохраняются, не переписываются. При явной regeneration/duplicate/variant старый recipe проверяется текущим core: если он больше не поддерживается, операция явно отклоняется и старые данные остаются доступными/сохраняемыми. Можно явно регенерировать блок с новыми поддерживаемыми params. Неизвестный формат **schemaVersion** не угадывается: возвращается ошибка, а LocalStorage возвращает исходный raw для восстановления и ничего не удаляет.

serialize принимает зарегистрированный Document и выдаёт JSON с отступами 2 и завершающим LF. deserialize возвращает сохранённые ID/revision/даты/math, без RNG и подмены ответов. У старых v1 файлов, созданных до появления режимов, добавляются только defaults mode/colorMode. Собственный round-trip даёт те же JSON-значения и текст.

LIMITS: 100 блоков; 10000 заданий суммарно; 16 MiB UTF-8 собственного pretty JSON; глубина JSON 16; ограничен также объём обхода недоверенного object graph. Размер текста проверяется до JSON.parse, размер собственного wire — до публикации. Нельзя принять документ, который нельзя затем сохранить/прочитать тем же форматом. Title ≤200 Unicode code points. Функции/accessors/циклы/специальные объекты, неизвестные поля и prototype-ключи не принимаются.

Основные ошибки DocumentError имеют code/path/cause: UNVALIDATED_DOCUMENT, UNSUPPORTED_SCHEMA/LOCALE, INVALID_DOCUMENT/SETTINGS/PARAMS/MATH, INVALID_JSON, LIMIT_EXCEEDED, ID_COLLISION, DOCUMENT_MISMATCH, REVISION_CONFLICT, BLOCK_NOT_FOUND, INVALID_POSITION, INVALID_VARIANT_SEEDS, GENERATION_FAILED, EMPTY_DOCUMENT, ENTROPY_UNAVAILABLE. Validate возвращает issues и не мутирует/регистрирует переданный объект.

## 6. LocalStorage

`createDraftStore({storage?, keyPrefix?})` обращается к LocalStorage лениво, не при импорте модуля. Default key — `enot.generator.draft.<Document.id>`; одна полная запись на документ, без отдельного индекса и многошагового обновления.

- save(doc, {expectedRevision?}) → {ok:true,id,revision} или {ok:false,error}. Более старый revision и несовпадающее содержимое при равном revision не перезаписывают сохранённое. ExpectedRevision позволяет явно проверить прочитанную версию; null означает ожидание отсутствующей записи.
- load(id) → {ok:true,document:null|Document}; при повреждённом/неподдерживаемом содержимом → {ok:false,error,raw}. Автоматических удалений/перегенерации нет.
- list() возвращает ID ключей своего prefix; не разбирает/не удаляет чужие записи.
- remove(id) — только явное удаление конкретной записи своего пространства.

QuotaExceededError, включая DOMException с числовым code 22, возвращается как STORAGE_QUOTA; SecurityError/недоступный storage/get/set/key/remove — STORAGE_UNAVAILABLE. Неисправная или неподдерживаемая существующая запись защищена от обычной save (DRAFT_UNREADABLE). Raw остаётся в хранилище и доступен вызывающей стороне для восстановления. Сбой сохранения не меняет Document и не выдаётся за успешную запись; предыдущее значение остаётся действующим.

Хранилище удерживает только одну последнюю проверенную запись: совпадение ключа и точной JSON-строки позволяет повторно открыть/сохранить её без разбора и проверки математики. Внешнее изменение записи требует полной проверки до открытия или перезаписи; повреждённая запись сохраняется для восстановления.

LocalStorage не предоставляет atomic compare-and-swap между вкладками: read/check/set обнаруживает обычные stale/equal-revision конфликты, но не исключает одновременную гонку двух вкладок. Модель документа атомарна; транзакция между состоянием UI и хранилищем не обещается. Интерфейс должен сообщить об ошибке и оставить unsaved документ в памяти либо предложить JSON export; автоматическая подмена хранилища памятью не маскирует отказ.

## 7. Проекции и Page

Worksheet содержит условия/диаграмму без answer, steps и подсказывающих решений. Answers добавляет ответы. Solutions добавляет шаги: арифметические обратные действия, вычисления сравнения, дробные преобразования, последовательное обращение операций AST уравнения или готовые русские шаги word-renderer. Color/monochrome — явное поле profile для потребителя; существующий сайт/CSS не меняются. Все восемь семейств имеют plain-text проекцию; HTML не создаётся.

paginateDocument принимает `{settings?, metricsVersion?, gapMm?, columnGapMm?, measureTask, measureHeading?}`. Измерители возвращают положительную высоту в mm; ширина и frozen profile передаются аргументами. Нет DOM/предположения о шрифте. Возвращается `{source:{documentId,documentRevision},profile,pages}`; каждая Page содержит index, widthMm, heightMm и items со ссылками blockId/taskId и rect. Полные математические payload в страницы не копируются.

A4 portrait/landscape и 1…4 колонки размещаются в исходном порядке, каждое задание ровно один раз. Блок переносится между заданиями; заголовок повторяется с continued только после фактического начала блока. Задание неделимо. TASK_TOO_TALL/LAYOUT_OVERFLOW/INVALID_MEASUREMENT явно отклоняют макет без обрезки/смены задач. Пустой Document даёт pages [].

isPageSetCurrent проверяет source id/revision и весь profile, включая режим/цвет/locale/оформление, PRESENTATION_VERSION и metricsVersion; не строит проекцию всех задач заново. Версия ресурсов/renderer изменяется через PRESENTATION_VERSION, а измерений/шрифтов — через переданный metricsVersion. Page не сериализуется в Document и не становится вторым источником порядка/содержания.

## 8. Файлы и проверки

~~~text
assets/js/generator/document/
  index.js          # публичный API
  contracts.js      # wire constants, guards, ошибки, settings, RNG
  generators.js     # восемь adapters только для явной генерации
  snapshot.js       # математическая проверка сохранённых payload без replay
  validation.js     # envelope/целостность, ownership и wire-фрагменты
  model.js          # создание и атомарные команды
  serialization.js  # JSON boundary
  drafts.js         # LocalStorage с явными результатами ошибок
  presentation.js   # read-only режимы/цветовой профиль всех семейств
  layout.js         # производные страницы с внешними измерениями
~~~

Новые тесты лежат непосредственно в `tests/generator/document-*.test.mjs`, helper — document-helpers.mjs; существующий CI glob их запускает без изменения workflow. Проверяются восемь семейств/четыре уровня, 33 word-сценария, все equation forms, исторические диапазоны/версии, повреждение, ID/count/лимиты, rollback, fresh duplicate/variant, reference identity, 1000 изменений оформления на 10000 задач, режимы/страницы и LocalStorage quota/security/conflicts/recovery. Существующие тесты не ослаблялись.

Полный прогон на момент записи: **157 tests / 157 pass / 0 fail**, 18098.561 мс, Node v24.24.0. Базовый набор: 122/122, 17740.4666 мс. Отдельная проверка в Edge 159.0.4402.55 по локальному HTTP: 8 семейств / 24 задачи, настоящие Web Crypto и LocalStorage, save/load исторического snapshot, structural sharing, solutions/monochrome и Page — успешно. Ключ smoke-теста удалён, существующий сайт не открывался/не изменялся.

## 9. Измеренная производительность и ограничения

Команда: `node --expose-gc tools/document_benchmark.mjs`. Xeon E5-2670 v2 @2.50GHz, Node 24.24.0. Один процесс; первый 30-задачный блок включает холодную подготовку comparison NORMAL, следующие используют core cache. На размер — 1000 реальных чередующихся правок оформления, median/p95. MiB — изменение живого heap после GC при создании блока, не пик и не измерение браузерной памяти. JSON сериализуется из уже подготовленных фрагментов, поэтому время формирования rope-строки не равно времени её записи на диск/в LocalStorage.

| Заданий | Генерация, ms | Правка median/p95, ms | Restore, ms | Solutions, ms | Pages, ms | Heap delta, MiB |
|---|---:|---:|---:|---:|---:|---:|
| 30 | 65.10 | 0.106 / 0.174 | 4.04 | 0.95 | 1.13 | 4.05 |
| 1000 | 37.51 | 0.097 / 0.116 | 52.33 | 2.71 | 2.48 | 0.84 |
| 10000 | 342.86 | 0.101 / 0.113 | 453.36 | 21.47 | 27.60 | 7.82 |

Время правки практически не зависит от числа задач: математика остаётся прежними объектами. 1000 проверок актуальности Page занимают около 10–14 ms без обхода заданий. Большой JSON импортируется/полностью проверяется синхронно (10000 задач — около 0.45 s в этом замере); это реальное ограничение, не обещание мгновенного UI. Размер LocalStorage quota зависит от окружения и может быть меньше 16 MiB формата: отказ явно обрабатывается, можно сохранить JSON отдельно.

Реальные оставшиеся границы: только ru; для точной печати требуются реальные измерители шрифтов вызывающего приложения; LocalStorage недоступен/ограничен в некоторых режимах и не обеспечивает межвкладочную CAS-транзакцию; крупный импорт/генерация синхронны. Браузерная матрица ограничена проверенным Chromium. UX-интеграция, PDF/печать, Worker и публикация сайта не выполнялись и не требуются для самостоятельного документного слоя.
