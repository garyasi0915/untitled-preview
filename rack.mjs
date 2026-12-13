import {clamp} from './scene-math.mjs';

// Each unit is one square record sleeve. The printed edge is the pivot.
export const copies = 80;
export const thickness = .048;
export const eye = 3.6;
export const jackets = [
 ['#151110','#ff681b'],['#091d60','#ff5642'],['#efede6','#161616'],
 ['#b5bda7','#233726'],['#102ba2','#d6e9ff'],['#dba490','#48241b'],
 ['#d2d5c7','#103a2e'],['#d9cdab','#323e2b'],['#231d2e','#ded2f3'],['#be5127','#ffdeb2']
];
export const sleeve = project => project.title==='Untitled' ? project.art : project.wide || project.image.replace('.svg','-lp.svg');

export function layout(width,height) {
 const size = Math.min(height * .612, height - (height<551?163:294), width * .78);
 const usable = Math.max(height*.38, size);
 const span = width/usable;
 return {size:usable, span, step:clamp(span*.098, .225, .32),
  opening:clamp(span*.112,.215,.37),
  pitch:Math.max(thickness+.001, span/60)};
}
export function rackPose(d,open,view) {
 const {step,opening,pitch,span}=view;
 const fan=step*d+opening*Math.tanh(4*d);
 const x=d*pitch*(1-open)+open*fan;
 // The free edge never crosses a neighbour at the centre of the fan.
 const yaw=Math.asin(clamp(open*fan*.91,-.675,.675));
 const bend=Math.min(Math.abs(x)*2/span,1.65);
 return {x, yaw, z:-.59*bend*bend};
}

export function pinchAmount(start, delta, width) {
 return clamp(start+delta/Math.min(180,width*.32));
}
export function finishPinch(start, amount) {
 return Math.abs(amount-start)>.15 ? amount>start : amount>=.5;
}

// The folded rack has no active lift until a specific physical spine is hovered.
// In Covers mode the selection also responds to scrolling, touch and keys.
export function liftTarget(index, hovered, selected, openness) {
 return (index===hovered ? 1-openness : 0)+(index===selected ? openness : 0);
}
