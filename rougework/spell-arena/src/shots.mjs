import * as THREE from 'three';
import {loadRelics} from './relics.mjs';
import {createFlight} from './flight.mjs';
import {makeSculptures} from './sculptures.mjs';
import {makeContact} from './contact.mjs';
const saturated=v=>THREE.MathUtils.clamp(v,0,1),pi2=Math.PI*2;
const lateral=new THREE.Vector3();
export function sampleArc(kind,u,out,origin,end,height){
 u=saturated(u);const b=4*u*(1-u);
 out.copy(origin).lerp(end,u);out.y+=height*b+.04*u;
 lateral.set(origin.z-end.z,0,end.x-origin.x).normalize();
 if(kind==='storm')out.addScaledVector(lateral,Math.sin(u*pi2)*b*.54);
 if(kind==='shadow')out.addScaledVector(lateral,b*.37*Math.sin(3*Math.PI*u));
 return out;
}

export function createShot(world,camera,renderer,cfg,random){
 const scene=new THREE.Group(),effectRoot=new THREE.Group();world.add(scene);scene.add(effectRoot);scene.visible=false;
 const order=Object.keys(cfg),pa=new THREE.Vector3(),landing=new THREE.Vector3(),projectileOrigin=new THREE.Vector3();
 const cameraOut=new THREE.Vector3(), hammerContactTime=.90;
 let firing=true,travelTime=1,shotHeight=1,initialYaw=0,flightSize=1;
 const arc=(kind,u,out)=>sampleArc(kind,u,out,projectileOrigin,landing,shotHeight);
const motesCount=230,moteSeed=Array.from({length:motesCount},()=>[random(),random(),random(),random()]);
const motesGeom=new THREE.BufferGeometry(),mp=new THREE.Float32BufferAttribute(new Float32Array(motesCount*3),3),mi=new THREE.Float32BufferAttribute(new Float32Array(motesCount*2),2);
motesGeom.setAttribute('position',mp);motesGeom.setAttribute('info',mi);
const moteMat=new THREE.ShaderMaterial({uniforms:{ink:{value:new THREE.Color()},pixel:{value:50},style:{value:0}},vertexShader:`attribute vec2 info;varying float A;uniform float pixel;void main(){A=info.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,info.x*pixel);}`,fragmentShader:`varying float A;uniform vec3 ink;uniform float style;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);float v=1.-smoothstep(.18,1.,r);
 if(style==3.)v=.23*v+.77*exp(-pow((r-.66)/.15,2.));if(style==4.)v=1.-smoothstep(.4,1.,abs(p.x)*2.2+abs(p.y)*.82);
 if(style==5.)v=max(exp(-abs(p.x)*12.-p.y*p.y*3.),exp(-abs(p.y)*12.-p.x*p.x*3.))*(1.-smoothstep(.75,1.,r));
 gl_FragColor=vec4(ink,A*v);}`,depthWrite:false,transparent:true});
const flecks=new THREE.Points(motesGeom,moteMat);flecks.frustumCulled=false;flecks.renderOrder=8;scene.add(flecks);
const radiusLight=new THREE.PointLight('#ffffff',0,14);

 const relics=loadRelics(scene,effectRoot),{hammer,ward}=relics;
 const updateFlight=createFlight(scene,arc,camera,renderer);
 const sculptures=makeSculptures(effectRoot,scene,random),contact=makeContact(effectRoot);
const wave=new THREE.Mesh(new THREE.RingGeometry(.958,1,100),new THREE.MeshBasicMaterial({color:'#eed496',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));effectRoot.add(wave);wave.rotation.x=-Math.PI/2;wave.position.y=.025;
function renderImpact(kind,t,p){
 const c=cfg[kind],active=t>=0&&t<c.life;
 effectRoot.visible=active;if(!active)return;
 effectRoot.position.copy(landing);effectRoot.rotation.y=0;
 const idx=order.indexOf(kind),holy=kind==='holy',hit=t-hammerContactTime;
 hammer.visible=ward.visible=holy;wave.visible=holy&&hit>=0&&hit<.5;
 if(holy){
   relics.verdict(t,hammerContactTime,p);
   wave.scale.setScalar(.15+3.26*(1-Math.exp(-8*Math.max(0,hit))));wave.material.opacity=.75*(1-saturated(hit/.50));
 }
 sculptures.impact(kind,t,c.life,initialYaw,p);
 contact(idx,holy?hit:t,holy?c.life-hammerContactTime:c.life,c.color);
}

function spellParticles(kind,t,clock,p){
 let count=0,idx=order.indexOf(kind);
 for(let i=0;i<motesCount;i++){
   if((i*61%233)/233>p.density||(kind==="storm"&&i%23/23>=p.groundWind))continue;
   const [u,v,w,h]=moteSeed[i];if(kind==="poison" && i%5!==0)continue;let x,y,z,alpha,size;
   if(i<75){
    if(!firing||kind!=='shadow')continue;
    const birth=u*travelTime,age=clock-birth,life=.16+.34*h;if(age<0||age>life)continue;
    arc(kind,u,pa);x=pa.x+Math.cos(w*pi2)*age*(idx===5?.23:1.35);z=pa.z+Math.sin(w*pi2)*age*.86;y=pa.y+age*(v-.35)*1.7-1.73*age*age;
    alpha=(1-age/life)*.94;size=(.040+.117*v)*(idx===3?1.63:1.);
   }else{
    const birth=idx===5?.89+u*.23:u*.48,age=t-birth,life=.4+1.45*h;if(age<0||age>life)continue;
    const q=age/life,a=u*pi2+(idx===2?q*(.38+1.6*p.groundWind):idx===4?q*2.9:0);
    let r=(.26+2.68*v)*(1-Math.exp(-age*3.9));
    if(idx===4)r=(1-q)*(.6+2.25*v);
    if(idx===2)r=(.35+2.5*v)*q;
    x=landing.x+Math.cos(a)*r;z=landing.z+Math.sin(a)*r;
    y=idx===2?.09+.55*Math.sin(Math.PI*q):idx===4?.10+.85*Math.sin(Math.PI*q):.09+Math.max(0,4*q*(1-q)*(.19+1.67*w));
    if(idx===0)y+=age*.8;
    alpha=Math.sin(Math.PI*q)**.55;size=.036+.13*h*h;
   }
   if(i>=75){x=landing.x+(x-landing.x)*effectRoot.scale.x;z=landing.z+(z-landing.z)*effectRoot.scale.z;y*=effectRoot.scale.y;}
   size*=p.fleck*(i<75?flightSize:Math.sqrt(effectRoot.scale.x));alpha*=p.intensity;
   if(y<.016)continue;mp.setXYZ(count,x,y,z);mi.setXY(count,size,alpha);count++;
 }
 motesGeom.setDrawRange(0,count);mp.needsUpdate=mi.needsUpdate=true;
 moteMat.uniforms.ink.value.setHex(cfg[kind].color,THREE.LinearSRGBColorSpace);if(kind==='storm')moteMat.uniforms.ink.value.multiplyScalar(.55);moteMat.uniforms.style.value=idx;
}

 const volume={center:landing,scale:effectRoot.scale};
 const shot={
  radiusLight,sunLight:relics.sunLight,
  live:false,elapsed:99,kind:'fire',power:1,origin:projectileOrigin,landing,duration:0,height:0,wide:false,contactAge:-1,
  start(kind,mode,from,to,actor,p,power){
   this.kind=kind;this.mode=mode;this.power=power;this.wide=mode==='nova';firing=mode==='flight';this.live=scene.visible=true;
   this.windup=p.windup;this.elapsed=mode==='impact'?0:-this.windup;this.detached=mode==='impact';
   landing.copy(this.wide?actor:to);this.setOrigin(from,p);
  },
  setOrigin(from,p){
   projectileOrigin.copy(from);const dist=Math.hypot(landing.x-from.x,landing.z-from.z);
   initialYaw=Math.atan2(landing.x-from.x,landing.z-from.z);
   const k=this.kind,base=k==='ice'?THREE.MathUtils.clamp(.055+dist/cfg[k].speed,.17,1.26):THREE.MathUtils.clamp(.20+dist/cfg[k].speed,.29,3.7);
   this.duration=travelTime=base/p.speed;this.height=shotHeight=cfg[k].arc*p.arc*THREE.MathUtils.clamp(.45+dist*.105,.65,2.3);
  },
  endTime(p){
   const arrival=this.mode==='flight'?this.duration:0,contact=Math.min(p.fall??0,.69*p.life);
   return arrival+Math.max(p.life,contact+p.shakeTime)+.05;
  },
  stop(){this.live=scene.visible=false;this.contactAge=-1;},
  draw(p){
   const k=this.kind,clock=this.elapsed,base=cfg[k].life,wide=this.wide,power=this.power;
   const arrival=firing?travelTime:0,actual=clock-arrival;
   const contactTime=Math.min(p.fall??0,.69*p.life);
   this.contactAge=wide?-1:actual-contactTime;
   if(clock>this.endTime(p)){this.stop();return null;}
   const normalized=k==='holy'?(actual<contactTime?actual*.90/contactTime:.90+(actual-contactTime)*(base-.90)/(p.life-contactTime)):actual*base/p.life;
   const t=wide||actual<0?-2:normalized;
   const radius=p.area*Math.sqrt(power);effectRoot.scale.set(radius,p.height*Math.sqrt(power),radius);
   renderImpact(k,t,p);
   const flight=updateFlight(k,clock,travelTime,firing,p,power);flightSize=flight.strength;
   camera.getWorldDirection(cameraOut).negate();relics.fly(k,flight,cameraOut);sculptures.fragments(k,flight);
   if(flight.live){radiusLight.position.copy(flight.head);if(k==='ice'||k==='poison')radiusLight.position.y+=.46;}
   else{radiusLight.position.copy(landing);radiusLight.position.y=k==='fire'?1.45:2.65;radiusLight.position.x-=.75;radiusLight.position.z+=.48;}
   radiusLight.color.setHex(cfg[k].color);
   const lights={fire:47,ice:6,storm:1.2,poison:6.5,shadow:24,holy:27};
   radiusLight.intensity=p.intensity*power*p.light*(flight.live?lights[k]*flight.growth:(t>=0&&t<base?(k==='holy'?54*Math.exp(-5*Math.abs(t-.90)):58*Math.exp(-1.8*t)):0));
   spellParticles(k,t,clock,p);moteMat.uniforms.pixel.value=renderer.domElement.height/(camera.top-camera.bottom);
   this.growth=flight.live?flight.growth:0;this.hammerY=hammer.position.y;this.hammerVisible=effectRoot.visible&&hammer.visible;
   const delay=k==='holy'?.90:0;
   Object.assign(volume,{kind:order.indexOf(k),t:t-delay,life:base-delay,yaw:initialYaw,flight,height:hammer.position.y,params:p,power});
   return volume;
  }
 };return shot;
}
