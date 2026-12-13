export const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export const smooth=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
export const wrap=(n,m)=>((n%m)+m)%m;
export function deckDistance(i,position,count=40){return wrap(i-position+count/2,count)-count/2;}
export function introState(t, elapsed = t) {
 // Ease into the same moving rim light used while browsing, including on replay.
 const light = smooth(3.15, 6, t);
 const drift = -2 + Math.sin(elapsed * .26) * 1.45;
 return {
  title: smooth(0, .65, t) * (1 - smooth(1.75, 2.75, t)),
  reveal: smooth(2.95, 6, t),
  light,
  exposure: .018 + .122 * light,
  lift: smooth(3.4, 5.85, t),
  beam: -4.8 + (drift + 4.8) * light,
  zoom: 1 + .065 * smooth(2.95, 6, t)
 };
}
