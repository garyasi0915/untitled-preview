import {studies} from './studies.js';
import {projects} from './projects.js';
import {SwipeMotion,tappedSleeve,isSpineHold} from './swipe-motion.mjs?v=6eec8824f9';
import {sleeve,copies,jackets,pinchAmount,finishPinch} from './rack.mjs?v=0ed533e271';
import {wrap,introState,clamp} from './scene-math.mjs';
import {selectionState} from './selection-motion.mjs';
const $=s=>document.querySelector(s),stage=$('#stage'),gallery=$('#gallery');
const mobile=matchMedia('(pointer:coarse)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
const motion=new SwipeMotion();
let scene=null,position=10,focus=10,selected=10,hovered=null,elapsed=0,introStart=0,playing=!reduced.matches,drag=null,modal=false,last=performance.now(),lastProject=-1,detailIndex=0,closedAt=0,presentation=null;
const eventTime=e=>e.timeStamp||performance.now();
const activeProject=()=>wrap(selected,10);
const opening = $('#opening');
const openingTitle = opening.querySelector('.wordmark');
function renderIntro(age) {
 const state = introState(age);
 opening.hidden = state.reveal === 1;
 gallery.inert = !opening.hidden;
 opening.style.opacity = 1 - state.reveal;
 openingTitle.style.opacity = state.title;
}
function finishIntro() {
 introStart = elapsed - 6;
 if (!opening.hidden) renderIntro(6);
}
opening.addEventListener('click', finishIntro);
function stop(){motion.stop(position);focus=position;}
function updateToggle(){$('#motion-toggle').textContent=playing?'Ⅱ':'▷';$('#motion-toggle').setAttribute('aria-label',playing?'Pause animation':'Play animation');$('#motion-toggle').setAttribute('aria-pressed',String(!playing));}
function updateLabel(){const i=activeProject();if(i===lastProject)return;lastProject=i;const p=projects[i];$('#project-index').querySelectorAll('button').forEach((b,n)=>{b.classList.toggle('active',n===i);b.setAttribute('aria-current',String(n===i));});stage.setAttribute('aria-label',`3D project archive. Selected ${p.title}. Swipe or scroll to browse; arrow keys and Enter are also available.`);}
function choose(i){finishIntro();stop();hovered=null;focus=Math.round(position)+(((i-wrap(Math.round(position),10)+15)%10)-5);selected=wrap(focus,copies);}
function step(delta){finishIntro();stop();hovered=null;focus=Math.round(position)+delta;selected=wrap(Math.round(focus),copies);}
projects.forEach((p,i)=>{const b=document.createElement('button');b.innerHTML=`<span>${String(i+1).padStart(2,'0')}</span>${p.title}`;b.addEventListener('click',()=>{choose(i);if(!mobile.matches)setView(true);$('#project-index').hidden=true;$('#index-toggle').setAttribute('aria-expanded','false');});$('#project-index').append(b);});
$('#index-toggle').addEventListener('click',()=>{const panel=$('#project-index');panel.hidden=!panel.hidden;$('#index-toggle').setAttribute('aria-expanded',String(!panel.hidden));});
$('#previous').addEventListener('click',()=>step(-1));$('#next').addEventListener('click',()=>step(1));
$('#replay').addEventListener('click',()=>{
 stop();hovered=null;drag=null;pinch=null;touches.clear();
 selected=wrap(Math.round(position),copies);
 $('#project-index').hidden=true;
 $('#index-toggle').setAttribute('aria-expanded','false');
 startIntro();
});
$('#motion-toggle').addEventListener('click',()=>{playing=!playing;updateToggle();});
function updateHint() {
 const hint = $('#gesture-hint');
 hint.textContent = stage.hidden ? 'Choose a project' : mobile.matches ?
  (expanded?'Swipe to browse · Pinch to close · Tap to open':'Flick · Hold to select · Tap to open · Spread for covers') :
  (expanded?'Scroll to browse · Click to open':'Click a spine to open · Scroll to browse');
}
mobile.addEventListener('change', updateHint);
updateLabel();
function fallback(){scene=null;stage.hidden=true;$('.rack-switch').hidden=true;updateHint();$('#fallback').hidden=false;$('#fallback').replaceChildren();projects.forEach((p,i)=>{const b=document.createElement('button');const img=new Image();img.src=p.image;img.alt=p.title;const text=document.createElement('span');text.textContent=p.title;b.append(img,text);b.addEventListener('click',()=>openProject(i));$('#fallback').append(b);});}
import('./deck-scene.js?v=d800de11b1').then(async m=>{scene=await m.createDeckScene(stage,projects);stage.dataset.renderer='threejs';}).catch(fallback);
stage.addEventListener('scene-unavailable',fallback);
let expanded=false,openness=0,pinch=null;
const touches=new Map();
function startIntro(){
 introStart=elapsed;
 playing=!reduced.matches;
 openness=0;
 setView(false);
 renderIntro(reduced.matches ? 6 : 0);
 updateToggle();
}
startIntro();
function setView(value){
 hovered=null;
 expanded=value;
 $('#covers').setAttribute('aria-pressed',String(value));
 $('#spines').setAttribute('aria-pressed',String(!value));
 updateHint();
}
$('#spines').addEventListener('click',()=>{stop();setView(false);});
$('#covers').addEventListener('click',()=>{stop();setView(true);});
function separation(){
 const [a,b]=touches.values();
 return Math.hypot(a.x-b.x,a.y-b.y);
}
function point(e){return {x:e.clientX,y:e.clientY};}
function checkHold(time){
 if(!drag||drag.scrub||!isSpineHold(drag,time))return;
 drag.scrub=true;
 stop();
 selected=hovered=drag.card;
}
function trackPress(e){
 checkHold(eventTime(e));
 if(Math.abs(e.clientX-drag.x)>(drag.spine?6:4))drag.moved=true;
 if(Math.abs(e.clientY-drag.y)>9)drag.vertical=true;
}
stage.addEventListener('pointerdown',e=>{
 if(!$('#project-index').hidden){
  $('#project-index').hidden=true;$('#index-toggle').setAttribute('aria-expanded','false');return;
 }
 if(modal||e.button>0)return;
 if(e.pointerType==='touch'){
  if(touches.size>=2)return;
  touches.set(e.pointerId,point(e));
  stage.setPointerCapture(e.pointerId);
  if(touches.size===2){
   stop();hovered=null;drag=null;pinch={distance:separation(),start:openness};return;
  }
 }
 if(!e.isPrimary)return;
 finishIntro();
 const touchShelf=e.pointerType==='touch'&&!expanded;
 const card=scene?.pick(e.clientX,e.clientY,touchShelf),wasMoving=motion.active&&Math.abs(motion.velocity)>.15;
 stop();
 hovered=e.pointerType==='mouse'?card:null;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:eventTime(e),moved:false,card,wasMoving,
  spine:touchShelf&&card!=null,scrub:false};
 motion.start(position,e.clientX,drag.t,scene?.pixelsPerCard(expanded)||52,touchShelf);
 stage.setPointerCapture(e.pointerId);
 if(card!=null)selected=card;
});
stage.addEventListener('pointermove',e=>{
 if(modal)return;
 if(touches.has(e.pointerId))touches.set(e.pointerId,point(e));
 if(pinch){
  openness=pinchAmount(pinch.start,separation()-pinch.distance,stage.clientWidth);
  return;
 }
 if(drag){
  if(e.pointerId!==drag.id)return;
  trackPress(e);
  if(drag.scrub){
   if(drag.moved){
    // Sample along the middle so drifting vertically near a curved edge
    // cannot drop the selection while moving between narrow spines.
    const next=scene?.pick(e.clientX,undefined,true);
    if(next!=null)selected=hovered=next;
   }
   return;
  }
  if(drag.moved){
   hovered=null;
   position=motion.move(e.clientX,eventTime(e));focus=position;
   selected=wrap(Math.round(position),copies);
  }
 }else if(e.pointerType!=='touch'&&!motion.active&&Math.abs(position-focus)<.03){
  hovered=scene?.pick(e.clientX,e.clientY);
  if(hovered!=null)selected=hovered;
 }
});
function release(e){
 if(touches.delete(e.pointerId)&&pinch){
  if(e.type==='pointerup')setView(finishPinch(pinch.start,openness));
  pinch=null;return;
 }
 if(!drag||e.pointerId!==drag.id)return;
 if(e.type==='pointerup')trackPress(e);
 const g=drag;
 drag=null;hovered=null;
 if(e.type!=='pointerup')stop();
 else if(g.moved&&!g.scrub){
  motion.release(eventTime(e),reduced.matches,e.clientX);position=motion.index;focus=position;
 }else{
  stop();
  const sleeveIndex=tappedSleeve(g,e.clientY,eventTime(e));
  if(sleeveIndex!=null){
   // The same project repeats on the shelf. Animate the exact copy hit at press time.
   selected=sleeveIndex;
   openProject(activeProject());
  }
 }
 if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
}
stage.addEventListener('pointerup',release);
stage.addEventListener('pointercancel',release);
stage.addEventListener('lostpointercapture',release);
stage.addEventListener('pointerleave',()=>{hovered=null;});
window.addEventListener('blur',()=>{
 hovered=null;
 if(drag||pinch){stop();drag=null;pinch=null;touches.clear();}
});
stage.addEventListener('contextmenu',e=>e.preventDefault());
stage.addEventListener('wheel',e=>{
 if(modal||drag||pinch)return;
 e.preventDefault();
 if(e.ctrlKey){setView(e.deltaY<0);return;}
 finishIntro();motion.stop(position);hovered=null;
 const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
 focus+=clamp(delta*(e.deltaMode===1 ? .16 : .009),-1.6,1.6);
 selected=wrap(Math.round(focus),copies);
},{passive:false});
stage.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)){e.preventDefault();if(e.key==='Enter')openProject(activeProject());else if(e.key===' '){playing=!playing;updateToggle();}else step(['ArrowRight','ArrowUp'].includes(e.key)?1:-1);}});
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;
 if(!document.hidden){
  if(!modal){
   // Keep the frame black until all poster textures or the fallback are ready.
   if (playing && (scene || stage.hidden || elapsed - introStart < 2.8)) elapsed += dt;
   if(!pinch){
    const goal=Number(expanded);
    openness+= (goal-openness)*(reduced.matches?1:1-Math.exp(-dt*8));
    if(Math.abs(goal-openness)<.001)openness=goal;
   }
   checkHold(now);
   if(motion.down||motion.active){position=motion.tick(dt);focus=position;if(!motion.down)selected=wrap(Math.round(position),copies);}
   else if(Math.abs(focus-position)>.001)position+=(focus-position)*(1-Math.exp(-dt*7));
   else position=focus;
  }
  if (presentation && reader.dataset.phase !== 'open') updatePresentation(dt);
  const age = reduced.matches ? 6 : elapsed - introStart;
  if (!opening.hidden) renderIntro(age);
  if ((!modal && age >= 2.75) || (presentation && reader.dataset.phase !== 'open')) scene?.draw({position,selected,hovered,age,elapsed,dt,openness,reduced:reduced.matches,presentation});
  updateLabel();
 }
 requestAnimationFrame(tick);
}requestAnimationFrame(tick);
const reader = $('#project-dialog');
const feed = $('#project-feed');
const homeTitle = document.title;

function fillProject(index) {
 detailIndex = index;
 const project = projects[index];
 const study = studies[index];
 document.title = project.title + ' — Untitled®';
 $('#detail-count').textContent = String(index + 1).padStart(2, '0') + ' / ' + projects.length;
 $('#detail-name').textContent = project.title;
 reader.setAttribute('aria-label', project.title);
 const entry = $('#project-template').content.cloneNode(true);
 const jacket=entry.querySelector('.jacket img');
 jacket.src=sleeve(project);
 if(study.slug==='m9dy')jacket.style.objectPosition='53% 50%';
 jacket.alt=project.title+' — record sleeve';
 entry.querySelector('.vinyl').style.setProperty('--label',jackets[index][1]);
 entry.querySelector('#notes h3').textContent=study.heading;
 entry.querySelector('#notes p').textContent=study.copy;
 entry.querySelector('.art-preview img').src=project.art;
 entry.querySelector('.art-preview').addEventListener('click',()=>{
  const top=reader.scrollTop+feed.querySelector('.artwork-wrap').getBoundingClientRect().top-reader.querySelector('.reader-bar').offsetHeight;
  reader.scrollTo({top,behavior:reduced.matches?'instant':'smooth'});
 });
 const buttons=entry.querySelectorAll('.sections button');
 buttons.forEach(button=>{
  button.addEventListener('click',()=>{
   for(const b of buttons){
    const panel=document.getElementById(b.getAttribute('aria-controls'));
    b.setAttribute('aria-pressed',String(b===button));
    panel.hidden=b!==button;
    if(b===button&&!reduced.matches)panel.animate([{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
   }
  });
 });
 const image = entry.querySelector('.artwork-wrap img');
 if (project.wide) {
  const source = document.createElement('source');
  source.media = '(min-width: 850px) and (min-aspect-ratio: 4/3)';
  source.srcset = project.wide;
  image.before(source);
 }
 image.alt = project.title + ' — ' + project.subtitle;
 image.src = project.art;
 entry.querySelector('h2').textContent = project.title;
 entry.querySelector('#overview p').textContent = project.description;
 const disciplines = entry.querySelector('.disciplines');
 const labels = [...project.tags];
 if (project.type === 'Concept study') labels.push(project.type);
 for (const label of labels) {
  const line = document.createElement('span');
  line.textContent = label;
  disciplines.append(line);
 }

 const section = entry.querySelector('.case-study');
 section.dataset.project = study.slug;
 section.dataset.category = project.category;
 section.style.setProperty('--ink', study.ink);
 section.style.setProperty('--stock', study.paper);
 section.style.setProperty('--wall', study.wall);
 section.querySelector('.case-statement span').textContent = project.title;
 section.querySelector('.case-statement strong').textContent = study.line;
 const closeup = section.querySelector('.case-detail img');
 closeup.src = project.art;
 closeup.alt = project.title + ' — artwork detail';
 closeup.style.objectPosition = study.crop;
 closeup.style.transformOrigin = study.crop;
 closeup.style.transform = 'scale(' + study.scale + ')';
 section.querySelector('h3').textContent = study.heading;
 section.querySelector('.case-caption p').textContent = study.copy;
 const print = section.querySelector('.case-proof img');
 print.src = project.image;
 print.alt = project.title + ' — print mockup';
 section.querySelector('.case-reverse strong').textContent = study.mark;
 section.querySelector('.case-reverse span').textContent = project.subtitle;
 section.querySelector('.case-top').addEventListener('click', () => {
  reader.scrollTo({top: 0, behavior: reduced.matches ? 'instant' : 'smooth'});
  reader.querySelector('.close').focus({preventScroll:true});
 });
 feed.replaceChildren(entry);
 reader.scrollTop = 0;
}

function projectPath(index) {
 return '#/work/' + studies[index].slug;
}

function syncLocation() {
 const index = studies.findIndex((_, i) => projectPath(i) === location.hash);
 if (index === -1) {
  if (presentation) closeProject();
 } else if (!modal) {
  openProject(index, true);
 } else if (presentation && presentation.target === 0) {
  presentation.target = 1;
  reader.dataset.phase = 'opening';
  fillProject(index);
  measureProject();
 } else if (presentation && detailIndex !== index) {
  fillProject(index);
  measureProject();
 }
}

// Land on the exact square occupied by the sleeve, even after resizing.
function measureProject() {
 if (!presentation) return;
 presentation.bounds = feed.querySelector('.jacket img').getBoundingClientRect();
}

function updatePresentation(dt) {
 const p = presentation;
 const duration = p.target ? 1.12 : (p.scrolled ? .38 : .84);
 p.progress = reduced.matches ? p.target : Math.max(0, Math.min(1,
  p.progress + (p.target ? dt : -dt) / duration));
 const {content} = selectionState(p.progress);
 reader.style.setProperty('--reveal', p.scrolled ? 1 : content);
 reader.style.setProperty('--veil', p.scrolled ? p.progress : content);
 if (p.target && p.progress === 1) {
  reader.dataset.phase = 'open';
  setDetailControls(false);
 } else if (!p.target && p.progress === 0) {
  finishProjectClose();
 }
}

function detailStep(delta) {
 if (reader.dataset.phase !== 'open') return;
 const next = wrap(detailIndex + delta, projects.length);
 history.replaceState(history.state, '', projectPath(next));
 fillProject(next);
 if (!reduced.matches) {
  feed.firstElementChild.animate(
   [{opacity: .2, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}],
   {duration: 380, easing: 'ease-out'}
  );
 }
}
new ResizeObserver(() => {
 if (presentation && reader.dataset.phase !== 'open') measureProject();
}).observe(reader);
function showDialog(dialog){if(modal)return;stop();modal=true;dialog.showModal();document.body.classList.add('is-modal');}
function setDetailControls(disabled){$('#detail-previous').disabled=disabled;$('#detail-next').disabled=disabled;}
function openProject(i,reopen=false){
 if(modal||(!reopen&&performance.now()-closedAt<150))return;
 finishIntro();stop();if(activeProject()!==i)choose(i);fillProject(i);
 const directLink = location.hash === projectPath(i);
 if (!directLink) history.pushState({fromDeck:true}, '', projectPath(i));
 const dialog = reader;
 dialog.style.setProperty('--reveal', 0);
 dialog.style.setProperty('--veil', 0);
 dialog.dataset.phase = 'opening';
 setDetailControls(true);
 if (directLink) {
  position = focus;
  motion.stop(position);
 } else scene?.beginPresentation(selected);
 modal=true;dialog.showModal();dialog.scrollTop=0;document.body.classList.add('is-modal','is-project-open');
 presentation={progress:directLink ? 1 : 0,target:1,bounds:null,directLink};
 measureProject();
 if (directLink) updatePresentation(0);
}
function closeProject(){
 if(!presentation)return;
 const p = presentation;
 if (p.target === 0) return;
 p.target = 0;
 p.scrolled = p.directLink || detailIndex !== activeProject();
 if(reader.scrollTop>2)p.scrolled=true;
 if (location.hash === projectPath(detailIndex)) {
  if (history.state?.fromDeck) history.back();
  else history.replaceState(null, '', location.pathname + location.search);
 }
 document.title = homeTitle;
 reader.dataset.phase = 'closing';
 setDetailControls(true);
 if (p.scrolled) scene?.endPresentation();
 else measureProject();
}
function finishProjectClose(){
 scene?.endPresentation();presentation=null;
 const dialog=$('#project-dialog');dialog.close();dialog.dataset.phase='closed';dialog.scrollTop=0;
 modal=false;closedAt=performance.now();document.body.classList.remove('is-modal','is-project-open');stage.focus({preventScroll:true});feed.replaceChildren();

}
async function closeDialog(dialog){
 if(dialog.id==='project-dialog')return closeProject();
 if(dialog.classList.contains('is-closing'))return;
 dialog.classList.add('is-closing');if(!reduced.matches)await Promise.all(dialog.getAnimations().map(a=>a.finished.catch(()=>{})));
 dialog.close();dialog.classList.remove('is-closing');modal=false;closedAt=performance.now();document.body.classList.remove('is-modal');stage.focus({preventScroll:true});
}
document.querySelectorAll('dialog').forEach(d=>{
 d.querySelector('.close').addEventListener('click',()=>closeDialog(d));
 d.addEventListener('cancel',e=>{e.preventDefault();closeDialog(d);});
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(d.id==='project-dialog'||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(d);}});
});
$('#studio-open').addEventListener('click',()=>showDialog($('#studio-dialog')));$('#contact-open').addEventListener('click',()=>showDialog($('#contact-dialog')));
$('#detail-previous').addEventListener('click',()=>detailStep(-1));$('#detail-next').addEventListener('click',()=>detailStep(1));$('#project-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();detailStep(e.key==='ArrowRight'?1:-1);}});
$('#brief-form').addEventListener('submit',e=>{e.preventDefault();const data=new FormData(e.target),text=`UNTITLED — PROJECT BRIEF\n\nName: ${data.get('name')}\nEmail: ${data.get('email')}\n\n${data.get('brief')}\n\nPrepared locally. This brief has not been sent.`;const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='untitled-project-brief.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#form-status').textContent='Your brief has been downloaded. Nothing has been sent.';});
reduced.addEventListener('change',()=>{stop();finishIntro();playing=!reduced.matches;updateToggle();});

window.addEventListener('hashchange', syncLocation);
syncLocation();
