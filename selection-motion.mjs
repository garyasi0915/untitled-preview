import {smooth} from './scene-math.mjs';

// A single reversible timeline keeps the cover and its attached content together.
export function selectionState(progress){
 return {
  travel:smooth(0,.76,progress),
  turn:smooth(.12,.8,progress),
  spread:smooth(0,.8,progress),
  content:smooth(.7,1,progress)
 };
}
