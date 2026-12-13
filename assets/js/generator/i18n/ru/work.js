import { t, template, formIndex, hours, capitalize, finish } from './common.js';

const keyFor = context => 'work_' + context.toLowerCase() + '_';
const nounKeys = { DETAILS: 'detail', TREES: 'tree', CRAFTS: 'craft', PACKAGES: 'package' };
export function workQuantity(context, count, accusative = false) {
  const form = formIndex(count);
  let noun;
  if (context === 'HARVEST') noun = t('work_harvest_unit');
  else {
    if (!Object.hasOwn(nounKeys, context)) throw new RangeError('Unknown work context');
    const prefix = 'work_' + nounKeys[context] + '_';
    noun = t(prefix + (accusative && form === 0 && ['CRAFTS', 'PACKAGES'].includes(context) ? 'acc_one' : ['one', 'few', 'many'][form]));
  }
  return count + ' ' + noun;
}
const rate = (context, n) => t('work_rate', workQuantity(context, n));
const action = (context, n, mode = 'action') => t(keyFor(context) + mode, workQuantity(context, n, true));
const actor = (context, plural = false) => t(keyFor(context) + (plural ? 'actors' : 'actor'));
function question(kind, context, completed = false) {
  const prefix = keyFor(context);
  if (kind === 'remaining') return t(prefix + 'q_remaining');
  if (kind === 'time') return t('work_question_time', actor(context));
  const joint = ['joint_productivity', 'joint_work', 'joint_time'].includes(kind);
  const who = joint ? t('work_two_actors', actor(context, true)) : actor(context);
  if (kind === 'joint_time') return t('work_question_joint_time', who);
  const name = { volume: 'volume', productivity: 'rate',
    joint_productivity: completed ? 'joint_past' : 'joint',
    joint_work: completed ? 'volume_past' : 'joint_volume' }[kind];
  return t(prefix + 'q_' + name, who);
}

export function renderWork(task) {
  const d = task.data, context = task.context, who = actor(context), first = capitalize(who), plural = actor(context, true);
  const working = (n, past = false) => t('work_rate', action(context, n, past ? 'past' : 'action'));
  let name, args, algorithmArgs, kinds;
  switch (task.scenario) {
    case 'VOLUME':
      name = 'volume'; args = [working(d.productivity), hours(d.hours), question(name, context), first];
      algorithmArgs = [rate(context, d.productivity), hours(d.hours), d.productivity, d.hours]; kinds = [name]; break;
    case 'PRODUCTIVITY':
      name = 'productivity'; args = [action(context, d.volume, 'done'), hours(d.hours), question(name, context), first];
      algorithmArgs = [workQuantity(context, d.volume), hours(d.hours), d.volume, d.hours]; kinds = [name]; break;
    case 'TIME':
      name = 'time'; args = [action(context, d.volume, 'plan'), working(d.productivity), first];
      algorithmArgs = [workQuantity(context, d.volume), rate(context, d.productivity), d.volume, d.productivity]; kinds = [name]; break;
    case 'JOINT_PRODUCTIVITY':
      name = 'joint_productivity'; args = [working(d.first), working(d.second), question(name, context), who];
      algorithmArgs = [rate(context, d.first), rate(context, d.second), d.first, d.second]; kinds = [name]; break;
    case 'JOINT_WORK':
      name = 'joint_work'; args = [working(d.productivity.first), working(d.productivity.second), hours(d.hours), question(name, context), who];
      algorithmArgs = [d.productivity.first, d.productivity.second, hours(d.hours), d.hours]; kinds = ['joint_productivity', name]; break;
    case 'JOINT_TIME':
      name = 'joint_time'; args = [action(context, d.volume, 'plan'), working(d.productivity.first), working(d.productivity.second), who];
      algorithmArgs = [d.productivity.first, d.productivity.second, workQuantity(context, d.volume), d.volume]; kinds = ['joint_productivity', name]; break;
    case 'REMAINING': {
      name = 'remaining'; const { productivity, hours: h } = d.work;
      args = [action(context, d.totalVolume, 'plan'), working(productivity.first, true), working(productivity.second, true), hours(h), question(name, context), who];
      algorithmArgs = [productivity.first, productivity.second, hours(h), h, workQuantity(context, d.totalVolume), d.totalVolume];
      kinds = ['joint_productivity', 'joint_work', name]; break;
    }
    default: throw new RangeError('Unknown work scenario');
  }
  const object = t(keyFor(context) + 'object');
  const descriptors = kinds.map((kind, index) => {
    const hint = t('work_hint_' + kind, kind === 'remaining' ? object : kind.startsWith('joint_') ? plural : who);
    const reason = kind === 'remaining' && task.solutionSteps[index].result === 0 ? t('work_zero_remaining', hint, plural) : hint;
    return { question: question(kind, context, name === 'remaining'),
      formula: t(kind === 'volume' ? 'ui_work_formula' : 'work_formula_' + kind),
      label: t('work_label_' + (kind === 'joint_time' ? 'time' : kind), object), hint, reason };
  });
  const result = step => {
    switch (step.resultUnit) {
      case 'HOURS': return hours(step.result);
      case 'PIECES_PER_HOUR': case 'KILOGRAMS_PER_HOUR': return rate(context, step.result);
      case 'PIECES': case 'KILOGRAMS': return workQuantity(context, step.result);
      default: throw new RangeError('Unknown work result unit');
    }
  };
  return finish(task, template('work_' + name, task.templateVariant, ...args), t('work_d_' + name, plural),
    t('work_a_' + name, ...algorithmArgs), descriptors, result);
}
