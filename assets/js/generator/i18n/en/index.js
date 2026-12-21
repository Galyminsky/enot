// English projection of immutable tasks. No random values or mathematical regeneration.
const units = {KILOMETERS:'km',KILOMETERS_PER_HOUR:'km/h',HOURS:'h',TENGE:'KZT',PIECES:'items',PIECES_PER_HOUR:'items/h',KILOGRAMS:'kg',KILOGRAMS_PER_HOUR:'kg/h',METERS:'m',CENTIMETERS:'cm',SQUARE_METERS:'m²',SQUARE_CENTIMETERS:'cm²'};
const signs = {addition:'+',subtraction:'−',multiplication:'×',division:'÷'};
const products = {PENCIL:'pencil',ERASER:'eraser',NOTEBOOK:'notebook',RULER:'ruler',PEN:'pen',ALBUM:'sketchbook'};
const plural = (n, noun) => n + ' ' + (n===1?noun:noun==='box'?'boxes':noun+'s');
const quantity = (n,p) => plural(n,products[p]);
const price = n => n + ' KZT';
const line = l => quantity(l.quantity,l.product)+' at '+price(l.price)+' each';
const hour = n => plural(n,'hour');
function movement(t) {
 const d=t.data, actor={PEDESTRIAN:'pedestrian',CYCLIST:'cyclist',BUS:'bus',CAR:'car',TRAIN:'train'}[t.firstObject];
 const pair=t.firstObject==='BUS'?'buses':'cars';
 switch(t.scenario){
 case 'DISTANCE':return [`A ${actor} travels at a constant speed of ${d.speedKmPerHour} km/h for ${hour(d.timeHours)}.`,'distance travelled',['Multiply speed by time.']];
 case 'SPEED':return [`A ${actor} travels ${d.distanceKm} km in ${hour(d.timeHours)} at a constant speed.`,'speed',['Divide distance by time.']];
 case 'TIME':return [`A ${actor} travels ${d.distanceKm} km at a constant speed of ${d.speedKmPerHour} km/h.`,'travel time',['Divide distance by speed.']];
 case 'MEETING':return [`Two ${pair} start at the same time from different points on a straight road and travel towards each other at constant speeds of ${d.firstSpeedKmPerHour} km/h and ${d.secondSpeedKmPerHour} km/h. They meet after ${hour(d.timeHours)}.`,'initial distance between them',['Add the two speeds to find the closing speed.','Multiply the closing speed by the time.']];
 case 'OPPOSITE_DIRECTIONS':return [`Two ${pair} leave the same point at the same time in opposite directions along a straight road at constant speeds of ${d.firstSpeedKmPerHour} km/h and ${d.secondSpeedKmPerHour} km/h. They travel for ${hour(d.timeHours)}.`,'distance between them at the end',['Add both speeds to find the rate at which they move apart.','Multiply this rate by the time.']];
 case 'CATCH_UP':return [`Two ${pair} start travelling at the same time in the same direction on a straight road. The first is ${d.initialGapKm} km ahead and travels at ${d.leaderSpeedKmPerHour} km/h. The second travels at ${d.pursuerSpeedKmPerHour} km/h. Both speeds remain constant.`,'time until the second catches the first',['Subtract the leading speed from the following speed.','Divide the initial gap by the relative speed.']];
 }
}
function geometry(t){
 const d=t.data, u=t.context==='PAPER'?'cm':'m', l=n=>n+' '+u, a=n=>n+' '+u+'²';
 const object={ROOM:'room',PLOT:'plot of land',FLOWERBED:'flowerbed',PAPER:'sheet of paper',FENCE:'enclosed plot'}[t.context];
 const sq=`A square ${object}`, rect=`A rectangular ${object}`;
 const dimensions=(x,y)=>` has adjacent sides of ${l(x)} and ${l(y)}.`;
 const sum='Add the lengths of two adjacent sides.', perimeter='Double the sum of the adjacent side lengths.', area='Multiply the lengths of the two adjacent sides.', half='Divide the perimeter by 2.', side='Subtract the known side from half the perimeter.', squareSide='Divide the perimeter by 4.', squareArea='Multiply the side length by itself.';
 switch(t.scenario){
 case 'SQUARE_PERIMETER':return [sq+' has a side of '+l(d.side)+'.','perimeter',['Multiply the side length by 4.']];
 case 'SQUARE_AREA':return [sq+' has a side of '+l(d.side)+'.','area',[squareArea]];
 case 'RECTANGLE_AREA':return [rect+dimensions(d.first,d.second),'area',[area]];
 case 'RECTANGLE_PERIMETER':return [rect+dimensions(d.first,d.second),'perimeter',[sum,perimeter]];
 case 'RECTANGLE_SIDE_BY_AREA':return [rect+` has an area of ${a(d.area)} and one side of ${l(d.knownSide)}.`,'length of the adjacent side',['Divide the area by the known side length.']];
 case 'SQUARE_SIDE_BY_PERIMETER':return [sq+' has a perimeter of '+l(d.perimeter)+'.','side length',[squareSide]];
 case 'RECTANGLE_SIDE_BY_PERIMETER':return [rect+` has a perimeter of ${l(d.perimeter)} and one side of ${l(d.knownSide)}.`,'length of the adjacent side',[half,side]];
 case 'SQUARE_AREA_FROM_PERIMETER':return [sq+' has a perimeter of '+l(d.square.perimeter)+'.','area',[squareSide,squareArea]];
 case 'RECTANGLE_AREA_FROM_PERIMETER':return [rect+` has a perimeter of ${l(d.rectangle.perimeter)} and one side of ${l(d.rectangle.knownSide)}.`,'area',[half,side,area]];
 case 'RECTANGLE_PERIMETER_FROM_AREA':return [rect+` has an area of ${a(d.rectangle.area)} and one side of ${l(d.rectangle.knownSide)}.`,'perimeter',['Divide the area by the known side length.',sum,perimeter]];
 case 'ENLARGED_SQUARE_AREA':return [sq+` has a side of ${l(d.side)}. Each side is extended by ${l(d.increase)}.`,'new area',['Add the increase to the original side length.',squareArea]];
 case 'REDUCED_RECTANGLE_PERIMETER':return [rect+dimensions(d.first,d.second)+` The side of ${l(d.first)} is shortened by ${l(d.decrease)}. The adjacent side is unchanged.`,'new perimeter',['Subtract the decrease from the original side length.',sum,perimeter]];
 case 'COMPARE_RECTANGLE_AREAS':return [`Two rectangular ${object==='sheet of paper'?'sheets of paper':object==='plot of land'?'plots of land':object+'s'} have adjacent sides of ${l(d.first.first)} and ${l(d.first.second)}, and ${l(d.second.first)} and ${l(d.second.second)}, respectively.`,'amount by which the first area exceeds the second',['Calculate the first area.','Calculate the second area.','Subtract the second area from the first.']];
 case 'RECTANGLE_AREA_INCREASE':return [rect+dimensions(d.rectangle.first,d.rectangle.second)+` The side of ${l(d.rectangle.first)} is extended by ${l(d.increase)}. The adjacent side is unchanged.`,'increase in area',['Calculate the original area.','Add the increase to the original side length.','Calculate the new area.','Subtract the original area from the new area.']];
 }
}
function shopping(t){
 const d=t.data, costs=(...lines)=>lines.filter(l=>l.quantity>1).map(l=>'Multiply the unit price by the quantity of '+products[l.product]+'s.');
 switch(t.scenario){
 case 'COST':return ['A customer buys '+line(d.line)+'.','total cost',['Multiply the unit price by the quantity.']];
 case 'PRICE':return [`A customer buys ${quantity(d.quantity,d.product)} for ${price(d.cost)} in total. All have the same unit price.`,'price of one '+products[d.product],['Divide total cost by the quantity.']];
 case 'QUANTITY':return [`Each ${products[d.product]} costs ${price(d.price)}. A customer spends ${price(d.cost)} on these items.`,'number of items bought',['Divide the total cost by the unit price.']];
 case 'TOTAL':return [`A customer buys ${line(d.first)} and ${line(d.second)}.`,'total cost',[...costs(d.first,d.second),'Add the two costs.']];
 case 'CHANGE':return [`A customer buys ${line(d.line)} and pays ${price(d.paid)}.`,'change received',[...costs(d.line),'Subtract the cost from the amount paid.']];
 case 'REMAINDER':return [`A customer has ${price(d.budget)} and buys ${line(d.basket.first)} and ${line(d.basket.second)}.`,'money remaining',[...costs(d.basket.first,d.basket.second),'Add the two costs.','Subtract the total cost from the budget.']];
 }
}
function work(t){
 const d=t.data, unit={DETAILS:'component',TREES:'tree',CRAFTS:'craft item',PACKAGES:'package',HARVEST:'kg of produce'}[t.context];
 const q=n=>t.context==='HARVEST'?n+' '+unit:plural(n,unit);
 const rate=n=>q(n)+' per hour';
 const verb={DETAILS:'make',TREES:'plant',CRAFTS:'make',PACKAGES:'pack',HARVEST:'harvest'}[t.context];
 const third={DETAILS:'makes',TREES:'plants',CRAFTS:'makes',PACKAGES:'packs',HARVEST:'harvests'}[t.context];
 const combined='Add the two work rates.', amount='Multiply the work rate by the number of hours.', time='Divide the amount of work by the work rate.';
 const pair=p=>`Two workers ${verb} ${q(p.first)} and ${q(p.second)} per hour respectively, at constant rates.`;
 switch(t.scenario){
 case 'VOLUME':return [`A worker ${third} ${rate(d.productivity)} at a constant rate for ${hour(d.hours)}.`,'total amount completed',[amount]];
 case 'PRODUCTIVITY':return [`A worker ${third} ${q(d.volume)} in ${hour(d.hours)} at a constant rate.`,'amount completed per hour',['Divide the total amount by the number of hours.']];
 case 'TIME':return [`A worker needs to ${verb} ${q(d.volume)} and works at a constant rate of ${rate(d.productivity)}.`,'time needed',[time]];
 case 'JOINT_PRODUCTIVITY':return [pair(d),'combined amount completed per hour',[combined]];
 case 'JOINT_WORK':return [pair(d.productivity)+` They work for ${hour(d.hours)}.`,'total amount completed',[combined,amount]];
 case 'JOINT_TIME':return [pair(d.productivity)+` They need to ${verb} ${q(d.volume)}.`,'time needed',[combined,time]];
 case 'REMAINING':return [pair(d.work.productivity)+` They need to ${verb} ${q(d.totalVolume)} and have worked for ${hour(d.work.hours)}.`,'amount still to complete',[combined,amount,'Subtract the work completed from the total amount needed.']];
 }
}
const renderers={MOVEMENT:movement,GEOMETRY:geometry,SHOPPING:shopping,WORK:work};
export function renderWordProblemEn(task){
 const [facts,target,reasons]=renderers[task.category](task);
 if(reasons.length!==task.solutionSteps.length)throw new RangeError('Solution descriptor count mismatch');
 const steps=task.solutionSteps.map((s,i)=>{
   const expression=s.left+' '+signs[s.operation]+' '+s.right;
   const result=s.result+' '+units[s.resultUnit];
   return {expression,explanation:reasons[i]+' '+expression+' = '+result+'.',result:s.result,resultUnit:s.resultUnit,unitLabel:units[s.resultUnit],reason:reasons[i]};
 });
 const question=task.templateVariant===0?'Find the '+target+'.':'What is the '+target+'?';
 return {statement:facts+' '+question,direction:reasons[0],hint:reasons.join(' '),answer:task.answer+' '+units[task.answerUnit],steps};
}
