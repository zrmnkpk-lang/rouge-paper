import {createShot,sampleArc} from './shots.mjs';
import {makeTuning} from './tuning.mjs';
import {makeHandEffects} from './hands.mjs';
import * as THREE from 'three';
import {prepareRelics} from './relics.mjs';


import {createAtmosphere} from './atmosphere.mjs';
import {lightStage} from './sculptures.mjs';

const stage = document.querySelector('#stage');
const play = document.querySelector('#play');
const slow = document.querySelector('#slow');
const impactOnly = document.querySelector('#impact');
const capture = new URLSearchParams(location.search).has('capture');
const cards = Array.from(document.querySelectorAll('[data-element]'));
const sceneName = document.querySelector('#effect-name');
const motionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saturated = value => Math.min(1, Math.max(0, value));
const pi2 = Math.PI * 2;
let seed = 493328;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const between = (low, high) => low + (high - low) * random();

async function createDemo(renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  stage.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', '六系魔法试炼场，点击地面指定落点');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog=null;
  const camera = new THREE.OrthographicCamera(-7,7,4.5,-4.5,.08,90);
  const aim = new THREE.Vector3(0.02, 1.50, 0);
  const hemi = new THREE.HemisphereLight('#ffffff','#7c8089',1.46);
  const moon = new THREE.DirectionalLight('#ffffff', 2.1);
  moon.position.set(-4,9,6);
  const rim = new THREE.DirectionalLight('#dce8ff', .62);
  rim.position.set(4, 3, 8);
  scene.add(hemi,moon,rim);


  const ground=new THREE.Mesh(new THREE.BoxGeometry(22,.16,16),new THREE.MeshStandardMaterial({
    color:'#464a50',roughness:.87,metalness:.04
  }));
  ground.position.y=-.083;
  ground.receiveShadow=true;
  scene.add(ground);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  moon.castShadow=true;
  moon.shadow.mapSize.set(1024,1024);
  Object.assign(moon.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:38});
  moon.shadow.normalBias=.018;moon.shadow.bias=-.00017;

  const shell=new THREE.MeshStandardMaterial({color:'#f1f1ed',roughness:.51,metalness:.015});
  const joints=new THREE.MeshStandardMaterial({color:'#acb0b1',roughness:.64});
  const explorer=new THREE.Group();
  explorer.position.set(-3.22,0,1.12);
  scene.add(explorer);
  const rigGroup=(parent,x,y,z)=>{
    const node=new THREE.Group();node.position.set(x,y,z);parent.add(node);return node;
  };
  const unitBall=new THREE.SphereGeometry(1,24,16);
  function bodyPart(parent,geo,mat,x,y,z,sx=1,sy=1,sz=1){
    const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  const oval=(parent,mat,x,y,z,sx,sy,sz)=>bodyPart(parent,unitBall,mat,x,y,z,sx,sy,sz);
  function sculpt(parent,levels,depth=1){
    const outline=levels.map(([y,r])=>new THREE.Vector2(r,y));
    return bodyPart(parent,new THREE.LatheGeometry(outline,32),shell,0,0,0,1,1,depth);
  }
  const pelvis=rigGroup(explorer,0,.98,0);
  oval(pelvis,shell,0,.012,0,.201,.151,.145);
  const chest=rigGroup(pelvis,0,.09,0);
  sculpt(chest,[[-.085,.06],[-.054,.13],[.04,.142],[.13,.166],[.245,.215],[.325,.224],[.382,.171],[.418,.072],[.42,0]],.69);
  oval(chest,joints,0,.45,0,.066,.085,.067);
  const skull=rigGroup(chest,0,.61,.009);
  sculpt(skull,[[-.144,.036],[-.117,.082],[-.065,.102],[.010,.116],[.089,.110],[.137,.08],[.158,.035],[.160,0]],.96);
  oval(skull,shell,0,-.010,.094,.029,.041,.030);
  const sides=[-1,1].map(sign=>{
    const hip=rigGroup(pelvis,sign*.108,-.015,0);
    sculpt(hip,[[-.424,.050],[-.389,.075],[-.30,.082],[-.17,.104],[-.079,.106],[-.022,.075],[0,.037]],.98);
    const knee=rigGroup(hip,0,-.411,.006);
    oval(knee,joints,0,0,0,.075,.070,.068);
    sculpt(knee,[[-.40,.039],[-.32,.049],[-.18,.069],[-.11,.082],[-.055,.079],[-.015,.059]],.97);
    const ankle=rigGroup(knee,0,-.397,0);
    oval(ankle,shell,0,-.063,.081,.076,.065,.147);
    const shoulder=rigGroup(chest,sign*.215,.316,0);
    oval(shoulder,shell,0,0,0,.098,.093,.090);
    sculpt(shoulder,[[-.278,.046],[-.23,.052],[-.13,.073],[-.075,.081],[-.018,.065]],.95);
    const elbow=rigGroup(shoulder,0,-.275,0);
    oval(elbow,joints,0,0,0,.050,.054,.054);
    sculpt(elbow,[[-.232,.031],[-.146,.045],[-.065,.059],[-.012,.047]],.94);
    const hand=rigGroup(elbow,0,-.23,.004);
    oval(hand,shell,0,-.044,.012,.041,.075,.036);
    oval(hand,shell,-sign*.032,-.042,.034,.020,.043,.019);
    return {sign,hip,knee,ankle,shoulder,elbow,hand};
  });
  explorer.scale.setScalar(1.22);
  let stride=0,walkWeight=0,facingAngle=0;
  function pose(castTime){
    const reach=castTime===null?0:smoothstep01((castTime+.29)/.14)*(1.-smoothstep01((castTime-.12)/.38));
    const windup=castTime===null?0:smoothstep01((castTime+.40)/.12)*(1.-smoothstep01((castTime+.23)/.21));
    const gait=walkWeight*(1.-reach);
    pelvis.position.y=.945+.027*gait*Math.cos(2*stride);
    pelvis.rotation.y=.073*gait*Math.sin(stride);
    chest.rotation.set(.044*gait-.065*windup+.105*reach,-.12*gait*Math.sin(stride)+.39*windup-.27*reach,.024*gait*Math.cos(stride));
    skull.rotation.y=-chest.rotation.y*.59;
    for(const s of sides){
      const phase=stride+(s.sign===1?Math.PI:0),wave=Math.sin(phase);
      s.hip.rotation.x=-.49*gait*wave;
      s.knee.rotation.x=.04+gait*(.07+.77*Math.max(0,Math.cos(phase)));
      s.ankle.rotation.x=-.54*s.knee.rotation.x-s.hip.rotation.x*.52;
      const lead=s.sign===-1;
      s.shoulder.rotation.set(.41*gait*wave-(lead?1.50:.61)*reach-.51*windup,0,s.sign*(.085+.25*windup+.10*reach));
      s.elbow.rotation.x=-.15-.14*gait-(lead?1.18:.65)*windup-(lead?.08:.78)*reach;
      s.hand.rotation.x=-.24*reach;
    }
  }
  function faceTarget(){
    if(explorer.position.lengthSq()>.015)facingAngle=Math.atan2(-explorer.position.x,-explorer.position.z);
    explorer.rotation.y=facingAngle;
  }
  faceTarget();




const cfg={
 fire:{name:'火焰',color:0xff722b,arc:1.7,speed:7.1,height:3.6,diam:5.8,life:2.4},
 ice:{name:'冰霜',color:0x85d7fc,arc:.19,speed:25,height:2.7,diam:5.3,life:2.9},
 storm:{name:'风暴',color:0xb9b6a4,arc:.64,speed:8.0,height:3.9,diam:5.9,life:2.9},
 poison:{name:'毒',color:0xbed447,arc:3.05,speed:6.1,height:1.35,diam:6.0,life:3.4},
 shadow:{name:'暗影',color:0xb68dde,arc:.55,speed:9.6,height:3.35,diam:4.7,life:2.6},
 holy:{name:'圣光',color:0xffcd72,arc:.34,speed:9.8,height:0,diam:5.4,life:2.95}
};
const order=Object.keys(cfg),smoothstep01=v=>{const x=saturated(v);return x*x*(3-2*x);};
await lightStage(scene,ground,moon,hemi,rim);await prepareRelics();
const cameraRest=new THREE.Vector3(10.5,18,18.187),target=new THREE.Vector3(2,0,0);
const renderAtmosphere=createAtmosphere(renderer,scene,camera),handFX=makeHandEffects(sides.map(s=>s.hand));
const shakeBase={fire:.017,ice:.010,storm:.014,poison:.007,shadow:.012,holy:.024};
const pool=[],volumes=[],handPoint=new THREE.Vector3();
const lamps=Array.from({length:4},()=>{const light=new THREE.PointLight(0xffffff,0,14);scene.add(light);return light;});
const liveLights=[],meter=document.querySelector('#channel-meter');
let current=null,selected='fire',playback=1,dirty=true,held=null,heldTime=0,handAmount=0,worldTime=0,emissions=0;
const tuner=await makeTuning(cfg,k=>{
 cfg[k].color=parseInt(tuner.data[k].color.slice(1),16);
 if(k===selected)document.documentElement.style.setProperty('--accent',tuner.data[k].color);
 dirty=true;
});
for(const k of order)cfg[k].color=parseInt(tuner.data[k].color.slice(1),16);
const values=()=>tuner.data[selected];
function palm(){explorer.updateMatrixWorld(true);return sides[0].hand.localToWorld(handPoint.set(0,-.085,.025));}
function strength(){const p=values();return 1+(p.boost-1)*THREE.MathUtils.smoothstep(heldTime,0,p.ramp);}
function launch(fly=true,wide=false,power=1,releaseNow=false){
 let slot=pool.find(s=>!s.live);
 if(!slot){slot=createShot(scene,camera,renderer,cfg,random);pool.push(slot);}
 if(!wide)facingAngle=Math.atan2(target.x-explorer.position.x,target.z-explorer.position.z);
 explorer.rotation.y=facingAngle;hasDestination=false;pose(0);
 current=slot;slot.start(selected,wide?'nova':fly?'flight':'impact',palm(),target,explorer.position,values(),power);
 if(releaseNow){slot.elapsed=0;slot.detached=true;}
 emissions++;dirty=true;preview=false;return slot;
}
function animatePose(){
 const t=current?.live?current.elapsed:99;
 const cast=held?(.035+.045*Math.sin(heldTime*10)):t<.53?t:null;
 pose(cast);
}
function drawSpells(){
 animatePose();camera.position.copy(cameraRest);let dx=0,dy=0;
 volumes.length=0;liveLights.length=0;
 for(const shot of pool){
  if(!shot.live)continue;
  const p=tuner.data[shot.kind],volume=shot.draw(p);if(!volume)continue;volumes.push(volume);
  if(shot.radiusLight.intensity>.01)liveLights.push(shot.radiusLight);
  if(shot.hammerVisible&&shot.sunLight.intensity>.01)liveLights.push(shot.sunLight);
  const age=shot.contactAge;
  if(!motionReduced&&age>=0&&age<p.shakeTime){
   const amp=(camera.top-camera.bottom)*shakeBase[shot.kind]*p.shake*Math.sqrt(shot.power)*(1-age/p.shakeTime)**2;
   const phase=age*p.shakeHz*pi2;dx+=amp*.49*Math.sin(phase*.81+.43);dy+=amp*(.76*Math.cos(phase)+.24*Math.cos(phase*1.57));
  }
 }
 liveLights.sort((a,b)=>b.intensity-a.intensity);
 lamps.forEach((lamp,i)=>{const source=liveLights[i];lamp.intensity=source?.intensity??0;
  if(source){source.getWorldPosition(lamp.position);lamp.color.copy(source.color);lamp.distance=source.distance;}});
 meter.hidden=!held;if(held){const display='持续施法 '+strength().toFixed(2)+'×';if(meter.textContent!==display)meter.textContent=display;}
 const cap=(camera.top-camera.bottom)*.06;
 camera.translateX(THREE.MathUtils.clamp(dx,-cap,cap));camera.translateY(THREE.MathUtils.clamp(dy,-cap,cap));camera.updateMatrixWorld();
 const p=values(),t=current?.live?current.elapsed:99;
 const palmPulse=t<0?(.2+.72*(1+t/current.windup)):Math.max(0,.75-3.9*t);
 handFX(order.indexOf(selected),cfg[selected].color,worldTime,Math.max(handAmount,palmPulse),p,held?strength():1);
 renderAtmosphere(volumes);
}
const keys=new Set(),destination=new THREE.Vector3(),moveVector=new THREE.Vector3();
const viewRight=new THREE.Vector3(.8660254,0,-.5),viewForward=new THREE.Vector3(-.5,0,-.8660254);
let hasDestination=false,walking=false,walkMode=false,preview=false,zoom=1.32;
  function updateWalk(dt,locked){
    moveVector.set(0,0,0);
    if(!locked){
      if(keys.size){
        const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
        const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
        moveVector.copy(viewRight).multiplyScalar(x).addScaledVector(viewForward,f);
      }else if(hasDestination){
        moveVector.subVectors(destination,explorer.position);
        if(moveVector.length()<.012){hasDestination=false;moveVector.set(0,0,0);}
      }
    }
    const amount=Math.min(2.35*dt,hasDestination?moveVector.length():Infinity);
    moveVector.normalize();
    const beforeX=explorer.position.x,beforeZ=explorer.position.z;
    explorer.position.x=THREE.MathUtils.clamp(beforeX+moveVector.x*amount,-10.72,10.72);
    explorer.position.z=THREE.MathUtils.clamp(beforeZ+moveVector.z*amount,-7.73,7.73);
    const dist=Math.hypot(explorer.position.x-beforeX,explorer.position.z-beforeZ);
    walking=dist>.0001;
    if(walking){
      const angle=Math.atan2(moveVector.x,moveVector.z);
      facingAngle+=Math.atan2(Math.sin(angle-facingAngle),Math.cos(angle-facingAngle))*(1-Math.exp(-18*dt));
      explorer.rotation.y=facingAngle;
      stride+=dist*5.6;
    }
    const prev=walkWeight;
    walkWeight=THREE.MathUtils.lerp(walkWeight,Number(walking),1-Math.exp(-16*dt));
    if(walkWeight<.002)walkWeight=0;
    return walking||Math.abs(prev-walkWeight)>.0001;
  }

const ray=new THREE.Raycaster(),floorPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0),cursor=new THREE.Vector2(),aimPoint=new THREE.Vector3();
const pathAttr=new THREE.Float32BufferAttribute(new Float32Array(33*3),3);
const pathGeom=new THREE.BufferGeometry();pathGeom.setAttribute('position',pathAttr);
const guide=new THREE.Points(pathGeom,new THREE.PointsMaterial({color:0xffc497,size:.046,transparent:true,opacity:.75,depthWrite:false}));guide.frustumCulled=false;
const ring=new THREE.Mesh(new THREE.RingGeometry(.29,.33,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.82,depthWrite:false}));
ring.rotation.x=-Math.PI/2;scene.add(guide,ring);
const clamp=THREE.MathUtils.clamp,mode=document.querySelector('#mode');
function arcHeight(dist){return cfg[selected].arc*values().arc*clamp(.45+dist*.105,.65,2.3);}
function updateGuide(){
 guide.visible=ring.visible=preview&&!walkMode;
 if(!guide.visible)return;
 const prevAngle=explorer.rotation.y;
 explorer.rotation.y=Math.atan2(target.x-explorer.position.x,target.z-explorer.position.z);
 pose(0);explorer.updateMatrixWorld(true);const origin=sides[0].hand.localToWorld(new THREE.Vector3(0,-.085,.025));
 explorer.rotation.y=prevAngle;
 const h=arcHeight(Math.hypot(target.x-origin.x,target.z-origin.z));
 for(let j=0;j<33;j++){sampleArc(selected,j/32,aimPoint,origin,target,h);pathAttr.setXYZ(j,aimPoint.x,aimPoint.y,aimPoint.z);}
 pathAttr.needsUpdate=true;ring.position.copy(target);ring.position.y=.023;
 guide.material.color.setHex(cfg[selected].color);
}
function pick(e){
 const b=renderer.domElement.getBoundingClientRect();cursor.set(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);
 ray.setFromCamera(cursor,camera);return !!ray.ray.intersectPlane(floorPlane,aimPoint)&&Math.abs(aimPoint.x)<=11&&Math.abs(aimPoint.z)<=8;
}
const canvas=renderer.domElement;
function endHold(release=false){
 if(held&&release){const power=strength();launch(true,false,power,true);}
 held=null;heldTime=0;dirty=true;
}
function choose(id){
 endHold();for(const shot of pool)shot.stop();current=null;handAmount=0;
 selected=id;dirty=true;cards.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.element===id)));
 sceneName.textContent=cfg[id].name;tuner.show(id);document.documentElement.style.setProperty('--accent','#'+cfg[id].color.toString(16).padStart(6,'0'));
}
function beginHold(owner){if(held)return;held={owner};heldTime=0;hasDestination=false;
 facingAngle=Math.atan2(target.x-explorer.position.x,target.z-explorer.position.z);explorer.rotation.y=facingAngle;dirty=true;}
cards.forEach(b=>b.onclick=()=>choose(b.dataset.element));
function bindHoldButton(button){
 button.onpointerdown=e=>{if(e.button!==0||held)return;e.preventDefault();button.setPointerCapture(e.pointerId);beginHold(e.pointerId);};
 button.onclick=e=>{if(e.detail===0&&!held)launch(true,false,1,true);};
 button.onkeydown=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)beginHold(e.code);}};
}
bindHoldButton(play);
impactOnly.onclick=()=>{endHold();launch(false);};
slow.onclick=()=>{playback=playback===1?.35:1;slow.setAttribute('aria-pressed',String(playback!==1));};
mode.onclick=()=>{endHold();walkMode=!walkMode;mode.textContent=walkMode?'点地行走':'点地施法';mode.setAttribute('aria-pressed',String(walkMode));dirty=true;};
canvas.onpointermove=e=>{if((held&&held.owner!==e.pointerId)||(!held&&e.pointerType==='touch'))return;preview=pick(e);if(preview)target.copy(aimPoint);dirty=true;};
canvas.onpointerleave=()=>{preview=false;dirty=true;};
canvas.onpointerdown=e=>{if(held||e.button!==0||!pick(e))return;if(walkMode){destination.copy(aimPoint);destination.x=clamp(destination.x,-10.72,10.72);destination.z=clamp(destination.z,-7.73,7.73);hasDestination=true;}else{target.copy(aimPoint);canvas.setPointerCapture(e.pointerId);beginHold(e.pointerId);}dirty=true;};
window.addEventListener('pointerup',e=>{if(held?.owner===e.pointerId)endHold(true);},true);
for(const name of ['pointercancel','lostpointercapture'])window.addEventListener(name,e=>{if(held?.owner===e.pointerId)endHold();},true);
const movementKeys=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
window.addEventListener('keydown',e=>{
 if(e.target.matches('input,summary')||e.ctrlKey||e.altKey||e.metaKey)return;
 if(movementKeys.has(e.code)){e.preventDefault();keys.add(e.code);hasDestination=false;}
 if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();if(!e.repeat)beginHold('Space');}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(held?.owner===e.code){e.preventDefault();endHold(true);}});
function cancelInput(){keys.clear();endHold();}
window.addEventListener('blur',cancelInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelInput();});
function resize(){
 const w=stage.clientWidth,h=stage.clientHeight,a=w/h,span=Math.max(16.4,28.2/a)/zoom;
 renderer.setSize(w,h,false);camera.left=-span*a/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-span/2;
 aim.set(0,.40,0);camera.position.copy(cameraRest);camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 dirty=true;
}
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.78,2.25);resize();},{passive:false});
new ResizeObserver(resize).observe(stage);resize();choose('fire');
const state=()=>({selected,landing:current?.landing.toArray()??target.toArray(),target:target.toArray(),duration:current?.duration??0,height:current?.height??0,origin:current?.origin.toArray()??palm().toArray(),actor:explorer.position.toArray(),elapsed:current?.elapsed??99,walkMode,wideCast:current?.wide??false,hammerY:current?.hammerY??0,hammerVisible:current?.hammerVisible??false,channeling:!!held,handAmount,gain:held?strength():1,emissions,active:pool.filter(s=>s.live).map(s=>({kind:s.kind,elapsed:s.elapsed,power:s.power,growth:s.growth,landing:s.landing.toArray()}))});
if(capture||new URLSearchParams(location.search).has('qa')){
 window.arenaProject=(x,z,y=0)=>{const p=new THREE.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();return {x:r.x+(p.x+1)*r.width/2,y:r.y+(1-p.y)*r.height/2};};
 window.arenaState=state;
}
if(capture)window.captureSpell=(k,t,x,z,wide=false)=>{
 choose(k);target.set(x,0,z);launch(!wide,wide);current.elapsed=t;worldTime=Math.max(0,t);updateGuide();drawSpells();return current.duration;
};
window.render_game_to_text=()=>JSON.stringify({...state(),axes:'Y up, X/Z ground',spell:selected,mode:current?.mode??'idle',phase:!current?.live?'idle':current.elapsed<0?'forming':current.wide?'release':current.mode==='flight'&&current.elapsed<current.duration?'airborne':'impact',arcFactor:values().arc,travelTime:current?.duration??0,playback});
function tick(dt){
 const step=dt*playback;worldTime+=step;
 const moved=updateWalk(dt,!held&&current?.live&&current.elapsed<.16);
 if(held)heldTime+=step;
 const goal=held?1:0,oldHand=handAmount;handAmount=THREE.MathUtils.damp(handAmount,goal,held?11:12,step);
 let active=false;for(const shot of pool){if(!shot.live)continue;active=true;shot.elapsed+=step;
  if(!shot.detached&&shot.elapsed>=0){animatePose();shot.setOrigin(palm(),tuner.data[shot.kind]);shot.detached=true;}
  if(shot.elapsed>shot.endTime(tuner.data[shot.kind]))shot.stop();
 }
 dirty||=moved||active||!!held||Math.abs(handAmount-oldHand)>.0003;
}
let manualClock=false;
window.advanceTime=ms=>{if(!Number.isFinite(ms)||ms<0)return;manualClock=true;
 const n=Math.max(1,Math.ceil(ms/(1000/60)));for(let i=0;i<n;i++)tick(ms/(1000*n));
 updateGuide();drawSpells();dirty=false;
};
let prev=performance.now();
function frame(now){const dt=Math.min(.09,(now-prev)/1000);prev=now;
 if(!capture&&!manualClock)tick(dt);
 if(dirty){updateGuide();drawSpells();dirty=false;}requestAnimationFrame(frame);
}
updateGuide();drawSpells();dirty=false;requestAnimationFrame(frame);



}
let renderer;
try{
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:capture});
}catch{
  document.querySelector('#fallback').hidden=false;
  for(const button of [play,slow,impactOnly,...cards])button.disabled=true;
}
if(renderer)createDemo(renderer).catch(error=>{console.error(error);const fallback=document.querySelector('#fallback');fallback.textContent='特效资源载入失败，请重新打开测试场。';fallback.hidden=false;});



