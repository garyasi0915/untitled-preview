// A horizontal gesture owns its position until release; no easing can lag behind
// a held finger. A brief flick coasts after release; pressing again brakes it.
// Velocity is based on the last 100 ms, not on how long the finger was held.
const COAST_FRICTION=1.15,MAX_RELEASE_SPEED=18;
// A swipe that starts before the hold threshold keeps ownership until lift-off.
// Check on the first move too, in case it arrives before the next render frame.
export function isSpineHold(press,time){
  return !!press?.spine && !press.moved && !press.vertical && time-press.t>=200;
}

export class SwipeMotion {
  constructor(){this.index=0;this.velocity=0;this.down=false;this.active=false;this.samples=[];this.target=0;}
  start(index,x,time,pixelsPerCard,foldedTouch=false){
    this.foldedTouch=foldedTouch;
    this.stop(index);this.down=true;this.startIndex=index;this.startX=x;this.lastX=x;
    this.pixelsPerCard=Math.max(1,pixelsPerCard);this.samples=[{index,time}];this.lastMove=time;
  }
  move(x,time){
    if(!this.down)return this.index;
    this.index=this.startIndex-(x-this.startX)/this.pixelsPerCard;this.lastX=x;
    this.samples.push({index:this.index,time});
    while(this.samples.length>2&&time-this.samples[0].time>100)this.samples.shift();
    const first=this.samples[0],seconds=(time-first.time)/1000;
    this.velocity=seconds>0?(this.index-first.index)/seconds:0;this.lastMove=time;
    return this.index;
  }
  release(time,reduced=false,finalX){
    // A fast touch can end before its last pointermove is delivered. Include the
    // pointerup position, but do not turn a stationary release into a new sample.
    if(this.down&&Number.isFinite(finalX)&&Math.abs(finalX-this.lastX)>.5)this.move(finalX,time);
    this.down=false;
    // Narrow spines hit the old speed cap at only ~270 px/s. Map finger
    // speed to a smooth range while retaining the same top speed and decay.
    if(reduced||time-this.lastMove>100)this.velocity=0;
    else if(this.foldedTouch)this.velocity=MAX_RELEASE_SPEED*Math.tanh(this.velocity*this.pixelsPerCard/900);
    else this.velocity=Math.max(-MAX_RELEASE_SPEED,Math.min(MAX_RELEASE_SPEED,this.velocity));
    this.target=Math.round(this.index);this.active=true;
    if(reduced){this.index=this.target;this.active=false;}
  }
  stop(index=this.index){this.index=index;this.target=index;this.velocity=0;this.down=false;this.active=false;}
  tick(dt){
    if(this.down||!this.active)return this.index;
    if(Math.abs(this.velocity)>.15){
      const decay=Math.exp(-COAST_FRICTION*dt);
      this.index+=this.velocity*(1-decay)/COAST_FRICTION;this.velocity*=decay;
      this.target=Math.round(this.index);
    }else{
      this.velocity=0;this.index+=(this.target-this.index)*(1-Math.exp(-16*dt));
      if(Math.abs(this.target-this.index)<.002){this.index=this.target;this.active=false;}
    }
    return this.index;
  }
}

// A second finger cancels the pending press before release. A brake, hold or
// swipe must not turn into an open when the pointer comes up on a spine.
export function tappedSleeve(press, y, time) {
  if (!press || press.card == null || press.wasMoving || press.scrub || isSpineHold(press,time) || press.moved || press.vertical) return null;
  if (Math.abs(y-press.y)>9 || time-press.t>=320) return null;
  return press.card;
}
