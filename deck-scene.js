import * as THREE from './vendor/three.module.js';
import {deckDistance,introState,smooth} from './scene-math.mjs';
import {selectionState} from './selection-motion.mjs';
import {eye,thickness,copies,layout,rackPose,sleeve,jackets,liftTarget} from './rack.mjs?v=0ed533e271';

function edgeTexture(p,index){
 const canvas=document.createElement('canvas');
 canvas.width=80;canvas.height=1600;
 const pen=canvas.getContext('2d');
 const [stock,ink]=jackets[index];
 pen.fillStyle=stock;pen.fillRect(0,0,80,1600);
 pen.translate(80,0);pen.rotate(Math.PI/2);
 pen.fillStyle=ink;pen.textBaseline='middle';
 pen.font='bold 44px Arial';pen.fillText('untitled®',33,42);
 pen.fillRect(258,16,2,48);
 pen.font='bold 48px Arial';pen.fillText(p.title,299,42,494);
 pen.font='34px Arial';pen.fillText(p.tags[0].toUpperCase(),852,42,368);
 pen.font='bold 37px monospace';pen.fillText('UT–'+String(index+1).padStart(2,'0'),1290,42);
 for(let i=0;i<13;i++)pen.fillRect(1455+i*8,16,[2,5,3,1][i%4],48);
 return new THREE.CanvasTexture(canvas);
}

// A printed spine and two outward-facing panels share a rigid sleeve.
// Work in display space for the paper, then layer the warm grazing light.
const vertexShader=`
 varying vec2 st;
 varying vec3 axis,normalV,eyeV;
 void main(){
  st=uv;axis=normal;normalV=normalMatrix*normal;
  vec4 p=modelViewMatrix*vec4(position,1.);
  eyeV=-p.xyz;gl_Position=projectionMatrix*p;
 }`;
const fragmentShader=`
 varying vec2 st;
 varying vec3 axis,normalV,eyeV;
 uniform sampler2D printMap,spineMap;
 uniform float crop,offsetX,energy,glint,emphasis,turn,shade;
 void main(){
  vec2 uv=st;
  float edge=axis.x>0.?uv.x:1.-uv.x;
  float y=min(uv.y,1.-uv.y);
  vec3 paper;
  float hot=0.;
  if(abs(axis.x)>.5){
   uv.x=.5+offsetX+(uv.x-.5)*crop;
   paper=texture2D(printMap,uv).rgb;
   float incidence=max(0.,dot(normalize(normalV),normalize(eyeV)));
   float shadow=.74+.26*smoothstep(.03,.64,edge);
   float fold=exp(-abs(edge-.019)*250.);
   float reflection=pow(max(0.,dot(reflect(-normalize(eyeV),normalize(normalV)),normalize(vec3(.84,.52,.04)))),14.);
   paper=paper*mix(shadow*(.86+.14*incidence),1.,turn);
   paper+=vec3(.105,.094,.091)*reflection*(1.-turn);
   hot=.23*fold+.25*exp(-edge*10.)+.82*exp(-y*175.);
  }else if(axis.z>.5){
   paper=texture2D(spineMap,uv).rgb;
   float u=uv.x;
   paper*=.62+.38*smoothstep(.0,.18,min(u,1.-u));
   paper+=.12*exp(-abs(u-.085)*40.)+.038*(1.-u);
   hot=.88*exp(-abs(u-.94)*24.)+.25*exp(-u*28.)+.75*exp(-y*150.);
  }else{
   paper=vec3(.18,.07,.035);
   hot=.75;
  }
  vec3 light=vec3(1.,.108,.025);
  float shine=glint*(.38+.62*st.y);
  vec3 surface=paper*mix(.54+.37*energy+emphasis*.13,1.,turn);
  surface*=mix(vec3(1.,.77,.71),vec3(1.),max(turn,shade*shade));
  surface+=light*energy*(hot*(.59+shine)+.14*shine+.06*(1.-shade))*(1.-turn);
  float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  gl_FragColor=vec4((surface+(grain-.5)*.015)*shade,1.);
 }`;

export async function createDeckScene(host,projects){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.5:2));
 renderer.setClearColor(0x000000,0);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(28,1,.05,30);
 camera.position.z=eye;
 const loader=new THREE.TextureLoader();
 const textures=await Promise.all(projects.map(async(p,i)=>{
  const printMap=await loader.loadAsync(sleeve(p)), spineMap=edgeTexture(p,i);
  for(const t of [printMap,spineMap])t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const crop=printMap.image.height/printMap.image.width;
  return {printMap,spineMap,crop,offsetX:p.title==='M9DY' ? .03*(1-crop) : 0};
 }));
 const box=new THREE.BoxGeometry(thickness,1,1);
 const cards=Array.from({length:copies},(_,i)=>{
  const uniforms={};
  const values={...textures[i%projects.length],energy:0,glint:0,emphasis:0,turn:0,shade:1};
  for(const [key,value] of Object.entries(values))uniforms[key]={value};
  const mesh=new THREE.Mesh(box,new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader}));
  mesh.userData={index:i,lift:0};
  scene.add(mesh);return mesh;
 });
 host.append(renderer.domElement);
 let w,h,view,lost=false,extraction=null;
 function resize(){
  w=host.clientWidth;h=host.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h,false);
  view=layout(w,h);
  camera.aspect=w/h;
  camera.fov=2*Math.atan(h/(2*view.size*eye))*180/Math.PI;
  camera.updateProjectionMatrix();
 }
 new ResizeObserver(resize).observe(host);resize();
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 // Keep the full resting hit area when a spine lifts away from the cursor.
 const restingY=-.023;
 const bounds=new THREE.Box3(),hit=new THREE.Vector3();
 const dimensions=new THREE.Vector3(thickness,1,1);
 let folded=true;
 function pick(x,y,touchShelf=false){
  if(lost)return null;
  const rect=host.getBoundingClientRect();
  pointer.set((x-rect.left)/rect.width*2-1,y==null?0:1-(y-rect.top)/rect.height*2);
  raycaster.setFromCamera(pointer,camera);
  if(folded){
   // Bridge the hairline gaps between adjacent spines on touch screens.
   dimensions.x=touchShelf?Math.max(thickness,view.pitch):thickness;
   let closest=Infinity,index=null;
   for(const card of cards){
    if(!card.visible)continue;
    bounds.setFromCenterAndSize(card.position,dimensions);
    bounds.min.y=restingY-.5;
    if(!raycaster.ray.intersectBox(bounds,hit))continue;
    const distance=hit.distanceToSquared(camera.position);
    if(distance<closest){closest=distance;index=card.userData.index;}
   }
   return index;
  }
  return raycaster.intersectObjects(cards,false).find(hit=>hit.object.visible)?.object.userData.index??null;
 }
 function beginPresentation(index){
  const card=cards[index];
  if(!card||lost)return false;
  extraction={index,origin:card.position.clone(),yaw:card.rotation.y,sign:Math.sign(card.rotation.y)||1};
  return true;
 }
 function endPresentation(){extraction=null;}
 const dest=new THREE.Vector3();
 function draw({position,selected,hovered,age,elapsed,dt,reduced,presentation,openness}){
  if(lost||!w||!h)return;
  const intro=introState(reduced?6:age,reduced?0:elapsed);
  camera.zoom=intro.zoom/1.065;camera.updateProjectionMatrix();
  const pose=presentation&&extraction?selectionState(presentation.progress):null;
  const open=openness;
  folded=open===0;
  let scale=1;
  if(pose){
   const rect=presentation.bounds;
   const pxPerUnit=view.size*eye/(eye-.85);
   dest.set((rect.left+rect.width/2-w/2)/pxPerUnit,(h/2-rect.top-rect.height/2)/pxPerUnit,.85);
   scale=rect.width/pxPerUnit;
  }
  for(const card of cards){
   const {index}=card.userData;
   const d=deckDistance(index,position-.5,copies);
   const {x,z,yaw}=rackPose(d,open,view);
   const extracting=pose&&index===extraction.index;
   const distance=Math.abs(x)/(view.span*.5);
   card.visible=extracting||distance<1.5;
   if(!card.visible){card.userData.lift=0;continue;}
   const target=intro.lift*liftTarget(index,hovered,selected,open);
   const response=folded?20:12;
   card.userData.lift+=(target-card.userData.lift)*(reduced?1:1-Math.exp(-dt*response));
   if(Math.abs(target-card.userData.lift)<.001)card.userData.lift=target;
   const lift=card.userData.lift;
   const angle=yaw;
   card.rotation.y=angle;
   card.position.set(x-.5*Math.sin(angle),restingY+lift*(.105-.045*open),z-.5*Math.cos(angle)+.055*lift*open);
   card.scale.setScalar(1);
   const u=card.material.uniforms;
   u.energy.value=intro.light;
   u.glint.value=Math.exp(-Math.pow((x-intro.beam*.35)/.85,2))+.52*lift;
   u.emphasis.value=lift;
   u.turn.value=0;
   u.shade.value=1-.89*smooth(.52,1.48,distance)*(1-.65*lift*(1-open));
   if(extracting){
    card.position.lerpVectors(extraction.origin,dest,pose.travel);
    if(folded && !presentation.target){
     card.position.y+=(restingY-extraction.origin.y)*(1-pose.travel);
    }
    card.position.z+=.32*Math.sin(Math.PI*pose.travel);
    card.rotation.y=THREE.MathUtils.lerp(extraction.yaw,extraction.sign*Math.PI/2,pose.turn);
    card.scale.setScalar(1+(scale-1)*pose.travel);
    u.turn.value=pose.turn;u.shade.value=THREE.MathUtils.lerp(u.shade.value,1,pose.turn);
   }else if(pose){
    const side=Math.sign(deckDistance(index,extraction.index,copies));
    card.position.x+=side*view.span*pose.spread;
    card.position.z-=pose.spread*.7;
    u.shade.value*=1-pose.spread;
   }
  }
  renderer.render(scene,camera);
 }
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;host.dispatchEvent(new CustomEvent('scene-unavailable'));});
 return {draw,pick,beginPresentation,endPresentation,pixelsPerCard:open=>view.size*(open?view.step:view.pitch)};
}
