import { t, template, measure, finish } from './common.js';

export function renderGeometry(task) {
  const d = task.data, context = task.context.toLowerCase(), paper = task.context === 'PAPER';
  const length = n => measure(n, paper ? 'CENTIMETERS' : 'METERS');
  const area = n => measure(n, paper ? 'SQUARE_CENTIMETERS' : 'SQUARE_METERS');
  const intro = square => t('geometry_' + context + (square ? '_square' : '_rectangle'));
  let name, args, numbers, kinds;
  switch (task.scenario) {
    case 'SQUARE_PERIMETER': case 'SQUARE_AREA':
      name = task.scenario.toLowerCase(); args = [intro(true), length(d.side)]; numbers = [d.side]; kinds = [name]; break;
    case 'RECTANGLE_AREA': case 'RECTANGLE_PERIMETER':
      name = task.scenario.toLowerCase(); args = [intro(false), length(d.first), length(d.second)];
      numbers = [d.first, d.second]; kinds = name === 'rectangle_area' ? [name] : ['sum_sides', name]; break;
    case 'RECTANGLE_SIDE_BY_AREA':
      name = 'side_area'; args = [intro(false), area(d.area), length(d.knownSide)]; numbers = [d.area, d.knownSide]; kinds = [name]; break;
    case 'SQUARE_SIDE_BY_PERIMETER':
      name = 'square_side'; args = [intro(true), length(d.perimeter)]; numbers = [d.perimeter]; kinds = [name]; break;
    case 'RECTANGLE_SIDE_BY_PERIMETER':
      name = 'side_perimeter'; args = [intro(false), length(d.perimeter), length(d.knownSide)]; numbers = [d.perimeter, d.knownSide]; kinds = ['half_perimeter', name]; break;
    case 'SQUARE_AREA_FROM_PERIMETER':
      name = 'square_area_from_p'; args = [intro(true), length(d.square.perimeter)]; numbers = [d.square.perimeter]; kinds = ['square_side', 'square_area']; break;
    case 'RECTANGLE_AREA_FROM_PERIMETER':
      name = 'rectangle_area_from_p'; args = [intro(false), length(d.rectangle.perimeter), length(d.rectangle.knownSide)];
      numbers = [d.rectangle.perimeter, d.rectangle.knownSide]; kinds = ['half_perimeter', 'side_perimeter', 'rectangle_area']; break;
    case 'RECTANGLE_PERIMETER_FROM_AREA':
      name = 'rectangle_perimeter_from_s'; args = [intro(false), area(d.rectangle.area), length(d.rectangle.knownSide)];
      numbers = [d.rectangle.area, d.rectangle.knownSide]; kinds = ['side_area', 'sum_sides', 'rectangle_perimeter']; break;
    case 'ENLARGED_SQUARE_AREA':
      name = 'enlarged_square'; args = [intro(true), length(d.side), length(d.increase)]; numbers = [d.side, d.increase]; kinds = ['increased_side', 'enlarged_square_area']; break;
    case 'REDUCED_RECTANGLE_PERIMETER':
      name = 'reduced_rectangle'; args = [intro(false), length(d.first), length(d.second), length(d.decrease)]; numbers = [d.first, d.second, d.decrease]; kinds = ['reduced_side', 'sum_sides', 'rectangle_perimeter']; break;
    case 'COMPARE_RECTANGLE_AREAS': {
      name = 'compare'; const object = { room: 'rooms', plot: 'plots', flowerbed: 'flowerbeds', paper: 'papers', fence: 'fences' }[context];
      numbers = [d.first.first, d.first.second, d.second.first, d.second.second];
      args = [t('geometry_' + object), ...numbers.map(length)]; kinds = ['first_area', 'second_area', 'area_difference']; break;
    }
    case 'RECTANGLE_AREA_INCREASE':
      name = 'increase'; numbers = [d.rectangle.first, d.rectangle.second, d.increase];
      args = [intro(false), ...numbers.map(length)]; kinds = ['original_area', 'increased_side', 'new_area', 'area_increase']; break;
    default: throw new RangeError('Unknown geometry scenario');
  }
  const descriptors = kinds.map(kind => ({
    question: t('geometry_q_' + kind),
    formula: t(kind === 'rectangle_area' ? 'ui_geometry_formula' : 'geometry_f_' + (name === 'reduced_rectangle' && kind === 'sum_sides' ? 'changed_sum_sides' : kind)),
    label: t('geometry_l_' + kind),
    reason: t('geometry_h_' + kind),
  }));
  return finish(task, template('geometry_' + name, task.templateVariant, ...args), t('geometry_d_' + name), t('geometry_a_' + name, ...numbers), descriptors);
}
