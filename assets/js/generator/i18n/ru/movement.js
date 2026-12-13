import { t, template, hours, capitalize, finish } from './common.js';

export function renderMovement(task) {
  const d = task.data;
  const actor = t('movement_object_' + task.firstObject.toLowerCase());
  const first = capitalize(actor);
  const bus = task.firstObject === 'BUS';
  const walking = task.firstObject === 'PEDESTRIAN';
  const ongoing = t(walking ? 'movement_walk' : 'movement_ride');
  const completed = t(walking ? 'movement_walk_done' : 'movement_ride_done');
  const pair = t(bus ? 'movement_pair_bus' : 'movement_pair_car');
  const between = t(bus ? 'movement_between_bus' : 'movement_between_car');
  let name, args, algorithm, kinds;
  switch (task.scenario) {
    case 'DISTANCE':
      name = 'distance'; args = [first, d.speedKmPerHour, hours(d.timeHours), ongoing];
      algorithm = t('movement_algorithm_distance', d.speedKmPerHour, hours(d.timeHours), d.timeHours, actor);
      kinds = ['distance']; break;
    case 'SPEED':
      name = 'speed'; args = [first, d.distanceKm, hours(d.timeHours), completed];
      algorithm = t('movement_algorithm_speed', d.distanceKm, hours(d.timeHours), d.timeHours, actor);
      kinds = ['speed']; break;
    case 'TIME':
      name = 'time'; args = [first, d.distanceKm, d.speedKmPerHour, completed];
      algorithm = t('movement_algorithm_time', d.distanceKm, d.speedKmPerHour, actor);
      kinds = ['time']; break;
    case 'MEETING': case 'OPPOSITE_DIRECTIONS':
      name = task.scenario === 'MEETING' ? 'meeting' : 'opposite';
      args = [pair, d.firstSpeedKmPerHour, d.secondSpeedKmPerHour, hours(d.timeHours)];
      algorithm = t('movement_hint_' + name, ...args, d.timeHours);
      kinds = name === 'meeting' ? ['closing', 'initial_distance'] : ['separating', 'separation']; break;
    case 'CATCH_UP':
      name = 'catch'; args = [pair, d.leaderSpeedKmPerHour, d.pursuerSpeedKmPerHour, d.initialGapKm];
      algorithm = t('movement_hint_catch', pair, d.initialGapKm, d.leaderSpeedKmPerHour, d.pursuerSpeedKmPerHour, actor);
      kinds = ['relative_speed', 'catch_time']; break;
    default: throw new RangeError('Unknown movement scenario');
  }
  const descriptors = kinds.map(kind => {
    const basic = ['distance', 'speed', 'time'].includes(kind);
    const questionArgs = kind === 'distance' ? [actor, completed] : kind === 'speed' ? [actor, ongoing]
      : ['time', 'catch_time'].includes(kind) ? [actor]
      : ['closing', 'separating'].includes(kind) ? [pair.toLowerCase()] : [between];
    const hintArgs = basic ? [first] : kind === 'relative_speed' ? [pair, actor] : kind === 'catch_time' ? [between, actor] : [pair];
    return {
      question: t('movement_question_' + kind, ...questionArgs),
      formula: t('movement_formula_' + kind),
      label: t('movement_label_' + kind, kind === 'separation' ? between : actor),
      reason: t('movement_hint_' + (basic ? '' : 'step_') + kind, ...hintArgs),
    };
  });
  return finish(task, template('movement_' + name, task.templateVariant, ...args), t('movement_d_' + name), algorithm, descriptors);
}
