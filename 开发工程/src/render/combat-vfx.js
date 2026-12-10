import * as T from 'three';
import { bookVision, inVision } from '../core/book-vision.js';
import { ENEMIES } from '../core/monster-data.js';

const TAU=Math.PI*2, SAMPLES=9, ORBS=144;
const palette={prism:0,boss_radial:1,boss_fan:2};
const silver=3, green=4, frost=5, stone=6, wood=7;
const arrowHue={ammo_fire:1,ammo_poison:green};
const pigments=[0x4fe3d8,0xff7a2f,0xff3528,0xbde9ff,0xc5ffc2,0x79e7ff,0xe5b691,0xbe7d49].map(c=>new T.Color(c));
const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
const up=new T.Vector3(0,1,0), forward=new T.Vector3(0,0,1);

const noise=`
float hash(vec3 p){p=fract(p*.3183099+.1)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 p){
  vec3 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){return .58*noise3(p)+.28*noise3(p*2.1+4.7)+.14*noise3(p*4.4-2.3);}
`;

const sphereVertex=`
attribute vec4 effect;
varying vec3 local,N,V;
varying vec4 fx;
void main(){
  local=position;
  #ifdef TAPER
    local.xy*=1.+.43*position.z*step(1.5,effect.x);
  #endif
  vec4 p=modelViewMatrix*instanceMatrix*vec4(local,1.);
  vec3 n=normal;
  mat3 m=mat3(instanceMatrix);
  n/=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  N=normalMatrix*m*n;
  V=-p.xyz;fx=effect;
  gl_Position=projectionMatrix*p;
}`;
const sphereFragment=`
uniform float time;
uniform vec3 tint[8];
varying vec3 local,N,V;
varying vec4 fx;
${noise}
void main(){
  vec3 n=normalize(N);
  float face=abs(dot(n,normalize(V))), rim=1.-face;
  vec3 c=tint[int(fx.x+.1)];
  #if defined(CORE) || defined(AURA)
    vec3 p=local*3.4+vec3(fx.z, time*1.8,-time*2.1);
    float curl=fbm(p*.84);
    float flow=fbm(p+vec3(curl,-curl,curl)*2.);
    float veins=pow(1.-abs(2.*flow-1.),7.);
    #ifdef CORE
      vec3 hot=mix(vec3(1.,.88,.67),vec3(.83,1.,1.),1.-step(.5,fx.x));
      float heat=smoothstep(.34,.93,face*.68+veins*.48);
      vec3 plasma=fx.x>.5&&fx.x<1.5?mix(vec3(.53,.020,.014),c,smoothstep(.24,.70,flow)):c;
      vec3 body=plasma*(.43+flow*1.9+veins*.61);
      vec3 rgb=mix(body,hot*(.88+.82*veins),heat)*fx.y;
      gl_FragColor=vec4(rgb,1.);
    #else
      vec3 halo=fx.x<.5?mix(vec3(.31,.065,.81),c,veins):mix(c*.66,c,veins);
      float band=pow(rim,2.6)*smoothstep(.015,.26,face);
      gl_FragColor=vec4(halo*1.56,fx.y*(.13*flow+band*(.33+.40*veins)));
    #endif
  #elif defined(SMOKE)
    float swirl=fbm(local*3.1+vec3(fx.z,time*.67,time*.48));
    gl_FragColor=vec4(mix(vec3(.08,.075,.095),c,.20),fx.y*pow(face,1.8)*swirl*.88);
  #elif defined(SHOCK)
    float edge=exp(-pow((face-.30)*(fx.z>.5?8.3:5.9),2.));
    edge*=.55+.45*noise3(local*3.7+vec3(0.,time*6.,0.));
    gl_FragColor=vec4(mix(c,vec3(1.),.43)*(1.2+.33*face),fx.y*edge);
  #else
    gl_FragColor=vec4(c*(1.06+face),fx.y*(.42+.58*face));
  #endif
}`;

function spheres(scene,name,count,geometry,defines,clock,blend) {
  const effect=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('effect',effect);
  const material=new T.ShaderMaterial({vertexShader:sphereVertex,fragmentShader:sphereFragment,
    uniforms:{time:clock,tint:{value:pigments}},defines,
    transparent:blend!==null,depthWrite:blend===null,blending:blend??T.NormalBlending});
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.name=name;mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
  return {mesh,effect,count};
}

const surfaceVertex=`
attribute vec2 style;
varying vec2 coords;
varying vec2 fx;
void main(){coords=uv;fx=style;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const surfaceFragment=`
uniform float time;
uniform vec3 tint[8];
varying vec2 coords,fx;
void main(){
  vec3 c=tint[int(mod(fx.x,8.)+.1)];
  #ifdef GROUND
    vec2 p=coords*2.-1.;
    float r=length(p), a=atan(p.y,p.x);
    float haze=pow(max(0.,1.-r*r),3.);
    float fissure=abs(sin(a*6.+r*sin(a*9.)*1.5+sin(r*19.)*.67));
    float crack=(1.-smoothstep(.025,.13,fissure))*smoothstep(.07,.32,r)*(1.-smoothstep(.67,1.,r));
    float alpha=fx.y*(fx.x>7.5 ? haze*.26+crack*(.64+.28*sin(time*11.-r*19.)) : haze*(.72+.28*cos(time*9.+r*4.)));
  #else
    float cell=sin(coords.x*54.-time*16.+coords.y*21.)*cos(coords.x*31.+time*22.);
    float fine=pow(max(.0,cell),4.);
    float edge=exp(-pow((coords.y-.27-.10*cell)*5.6,2.));
    float crossFade=smoothstep(.0,.18,coords.y)*(1.-smoothstep(.53,1.,coords.y));
    float ends=smoothstep(.0,.14,coords.x)*(1.-smoothstep(.78,1.,coords.x));
    float alpha=fx.y*crossFade*ends*(edge*.76+.31*fine+.15);
    c=mix(c,vec3(1.),edge*.53)*(1.+fine*.8+edge*.72);
  #endif
  gl_FragColor=vec4(c,alpha);
}`;

// Surfaces share a preallocated buffer, including slashes, flight ribbons and terrain-conforming glows.
function surfaces(scene,name,capacity,clock,ground) {
  const geo=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(capacity*3,3).setUsage(T.DynamicDrawUsage);
  const uv=new T.Float32BufferAttribute(capacity*2,2).setUsage(T.DynamicDrawUsage);
  const style=new T.Float32BufferAttribute(capacity*2,2).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('uv',uv);geo.setAttribute('style',style);
  const material=new T.ShaderMaterial({vertexShader:surfaceVertex,fragmentShader:surfaceFragment,
    uniforms:{time:clock,tint:{value:pigments}},defines:ground?{GROUND:1}:{},
    side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending});
  const mesh=new T.Mesh(geo,material);
  mesh.name=name;mesh.frustumCulled=false;scene.add(mesh);
  let n=0;
  function vertex(x,y,z,u,v,hue,opacity) {
    pos.setXYZ(n,x,y,z);uv.setXY(n,u,v);style.setXY(n,hue,opacity);n++;
  }
  return {
    begin(){n=0;},
    quad(a,b,c,d,u0,u1,hue,opacity,v0=0,v1=1){
      if(n+6>capacity)return;
      vertex(a.x,a.y,a.z,u0,v0,hue,opacity);
      vertex(b.x,b.y,b.z,u0,v1,hue,opacity);
      vertex(c.x,c.y,c.z,u1,v0,hue,opacity);
      vertex(b.x,b.y,b.z,u0,v1,hue,opacity);
      vertex(d.x,d.y,d.z,u1,v1,hue,opacity);
      vertex(c.x,c.y,c.z,u1,v0,hue,opacity);
    },
    end(){
      geo.setDrawRange(0,n);mesh.visible=n>0;
      if(n){pos.needsUpdate=uv.needsUpdate=style.needsUpdate=true;}
    }
  };
}

export function createCombatVfx(scene,castSockets) {
  const clock={value:0};
  const add=T.AdditiveBlending, sphere=()=>new T.IcosahedronGeometry(1,2);
  const core=spheres(scene,'Orb energy cores',ORBS+40,sphere(),{CORE:1,TAPER:1},clock,null);
  const aura=spheres(scene,'Orb Fresnel shells',ORBS+40,sphere(),{AURA:1,TAPER:1},clock,add);
  const shock=spheres(scene,'Orb and strike shockwaves',64,sphere(),{SHOCK:1},clock,add);
  const embers=spheres(scene,'Flying combat embers',560,new T.IcosahedronGeometry(1,0),{},clock,add);
  const smoke=spheres(scene,'Volumetric combat smoke',250,new T.IcosahedronGeometry(1,1),{SMOKE:1},clock,T.NormalBlending);
  const ribbons=surfaces(scene,'Combat air and energy ribbons',20000,clock,false);
  const ground=surfaces(scene,'Combat ground glow and fissures',14000,clock,true);
  const batches=[core,aura,shock,embers,smoke];
  const transform=new T.Object3D(), dir=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), d=new T.Vector3();
  const left=new T.Vector3(), cameraRight=new T.Vector3(), cameraUp=new T.Vector3();
  const particles=Array.from({length:840},()=>({end:0}));
  const waves=Array.from({length:64},()=>({end:0}));
  const tracks=Array.from({length:ORBS},()=>({id:0,frame:0,sampleAt:-1,emitAt:-1,head:0,count:0,path:new Float32Array(SAMPLES*3)}));
  let particle=0,wave=0,frame=0,runRef,now=0,previous=0,seed=78;

  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }

  function instance(batch,x,y,z,rx,ry,rz,hue,opacity,phase) {
    const {mesh,effect,count}=batch;
    if(mesh.count>=count)return;
    transform.position.set(x,y,z);transform.scale.set(rx,ry,rz);transform.updateMatrix();
    const i=mesh.count++;
    mesh.setMatrixAt(i,transform.matrix);effect.setXYZW(i,hue,opacity,phase,0);
  }

  function light(run,x,z,radius,hue,opacity) {
    const step=radius*.5, minX=x-radius,minZ=z-radius;
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const ax=minX+i*step, az=minZ+j*step, nx=ax+step,nz=az+step;
      a.set(ax,run.level.heightAt(ax,az,run)+.09,az);
      b.set(ax,run.level.heightAt(ax,nz,run)+.09,nz);
      c.set(nx,run.level.heightAt(nx,az,run)+.09,az);
      d.set(nx,run.level.heightAt(nx,nz,run)+.09,nz);
      ground.quad(a,b,c,d,i*.25,(i+1)*.25,hue,opacity,j*.25,(j+1)*.25);
    }
  }

  function puff(x,y,z,hue,smoky,speed,life,dx=0,dz=0) {
    const p=particles[particle++%particles.length], angle=random()*TAU, force=speed*(.32+random()*.68);
    p.x=x;p.y=y;p.z=z;p.hue=hue;p.smoky=smoky;p.start=now;p.end=now+life*(.72+random()*.28);
    p.vx=Math.sin(angle)*force+dx;p.vz=Math.cos(angle)*force+dz;p.vy=smoky?.24+random()*.49:force*(.33+random()*.82);
    p.size=smoky?.095+random()*.195:.026+random()*.037;
    p.phase=random()*17;
  }

  function burst(x,y,z,hue,radius,kind,dx=0,dz=0) {
    const w=waves[wave++%waves.length], life=kind==='blast'?.62:.40;
    w.x=x;w.y=y;w.z=z;w.hue=hue;w.radius=radius;w.start=now;w.end=now+life;w.kind=kind;
    const count=kind==='blast'?24:kind==='orb'?12:kind==='shield'?12:9;
    const speed=kind==='blast'?5.7:kind==='orb'?4.1:kind==='shield'?3.3:2.5;
    for(let i=0;i<count;i++)puff(x,y,z,hue,false,speed,kind==='blast'?.84:.54,dx,dz);
    for(let i=0;i<(kind==='blast'?11:3);i++)puff(x,y,z,hue,true,speed*.36,kind==='blast'?1.05:.66,dx*.25,dz*.25);
  }

  function consume(run,player) {
    for(const e of run.events) {
      if(now-e.time>.24)continue;
      if(e.type==='orb_impact'&&inVision(player,e)){
        const floor=run.level.heightAt(e.x,e.z,run);
        burst(e.x,Math.max(floor+.08,e.y),e.z,palette[e.kind],.87+e.orb.radius*1.45,'orb');
      } else if(e.type==='arrow_impact'){
        const hue=e.kind==='wood'?wood:e.kind==='stone'?stone:e.kind==='shield'||e.kind==='metal'?silver:(arrowHue[e.arrowId]??silver);
        const rebound=e.kind==='shield'?-.09:-.023;
        burst(e.x,e.y,e.z,hue,e.kind==='shield'?.55:.38,e.kind,e.vx*rebound,e.vz*rebound);
        if(e.arrowId==='ammo_fire' && (e.kind==='flesh'||e.kind==='kill')) {
          burst(e.x,e.y,e.z,1,.64,'orb',e.vx*.015,e.vz*.015);
          for(let i=0;i<8;i++)puff(e.x,e.y,e.z,i%3?1:2,false,2.7,.72);
        }
      } else if(e.type==='enemy_stun'&&inVision(player,e)){
        const x=e.x+e.dx*e.enemy.radius,z=e.z+e.dz*e.enemy.radius;
        burst(x,run.level.heightAt(x,z,run)+.34,z,stone,2.25,'crash',-e.dx,-e.dz);
      } else if(e.type==='enemy_attack'&&e.blast&&inVision(player,e)){
        const {x,z,r}=e.blast;
        burst(x,run.level.heightAt(x,z,run)+.16,z,1,r*1.12,'blast');
        for(let i=0;i<10;i++){
          const angle=TAU*i/10,px=x+Math.sin(angle)*r*.61,pz=z+Math.cos(angle)*r*.61;
          puff(px,run.level.heightAt(px,pz,run),pz,wood,true,1.8,.84);
        }
      }
    }
  }

  function trackOrb(orb) {
    let t;
    for(const track of tracks){
      if(track.id===orb.id){t=track;break;}
      if(!t && track.frame!==frame && track.frame<frame-1)t=track;
    }
    if(!t)return;
    if(t.id!==orb.id){
      t.id=orb.id;t.count=0;t.head=0;t.sampleAt=-1;t.emitAt=-1;
      const start=Math.min(SAMPLES-1,Math.floor(orb.age*60));
      for(let i=start;i>0;i--){
        const length=orb.speed*i/60,k=t.head++*3;
        t.path[k]=orb.x-orb.dx*length;t.path[k+1]=orb.y-orb.dy*length;t.path[k+2]=orb.z-orb.dz*length;t.count++;
      }
    }
    t.frame=frame;
    const k=t.head*3;
    t.path[k]=orb.x;t.path[k+1]=orb.y;t.path[k+2]=orb.z;
    if(now-t.sampleAt>=.016){
      t.sampleAt=now;t.head=(t.head+1)%SAMPLES;t.count=Math.min(t.count+1,SAMPLES);
    }
    return t;
  }

  function trail(orb,t,hue,size,stretch) {
    dir.set(orb.dx,orb.dy,orb.dz).normalize();
    left.crossVectors(dir,cameraUp);
    if(left.lengthSq()<.1)left.copy(cameraRight);
    else left.normalize();
    for(let cross=0;cross<2;cross++){
      a.set(orb.x,orb.y,orb.z).addScaledVector(left,size*.46);
      b.set(orb.x,orb.y,orb.z).addScaledVector(left,-size*.46);
      for(let i=1;i<t.count;i++){
        const k=((t.head+SAMPLES-1-i)%SAMPLES)*3,u=i/(t.count-1),width=size*(.61-.55*u);
        const lag=stretch*u*u;
        c.set(t.path[k]-dir.x*lag,t.path[k+1]-dir.y*lag+.10*u*u,t.path[k+2]-dir.z*lag).addScaledVector(left,width);
        d.copy(c).addScaledVector(left,-2*width);
        ribbons.quad(a,b,c,d,(i-1)/(t.count-1),u,hue,(1-u*.82)*.83);
        a.copy(c);b.copy(d);
      }
      left.crossVectors(dir,left).normalize();
    }
  }

  function flight(run,player) {
    for(const orb of run.hostile){
      if(!inVision(player,orb))continue;
      const hue=palette[orb.kind], hot=orb.kind==='boss_fan';
      const r=orb.radius*(hot?.78:1.04), length=hot?1.84:1;
      dir.set(orb.dx,orb.dy,orb.dz).normalize();
      transform.quaternion.setFromUnitVectors(forward,dir);
      // Axis stretch is directional even when the camera looks down the flight path.
      instance(core,orb.x,orb.y,orb.z,r,r,r*length,hue,.94,orb.id*.63);
      instance(aura,orb.x,orb.y,orb.z,r*1.66,r*1.66,r*1.66*length,hue,.87,orb.id*.63);
      const track=trackOrb(orb);
      if(track){
        trail(orb,track,hue,r*1.43,hot?1.16:.40);
        if(now-track.emitAt>(hot?.035:.056)){
          track.emitAt=now;
          puff(orb.x-orb.dx*r,orb.y,orb.z-orb.dz*r,hue,false,1.2,.39,-orb.dx*1.8,-orb.dz*1.8);
          if(!hot||orb.id%2===0)puff(orb.x,orb.y,orb.z,hue,true,.56,.58,-orb.dx*1.32,-orb.dz*1.32);
        }
      }
      if(hot){
        arc(orb.x,orb.y,orb.z,orb.dx,orb.dz,r*1.79,r*1.3,.32,r*.34,.19,2.55,hue,.52);
      }
      const height=orb.y-run.level.heightAt(orb.x,orb.z,run);
      light(run,orb.x,orb.z,(.64+height*.36)*Math.sqrt(r/.23),hue,.36/(1+.46*height*height));
    }
  }

  function arc(x,y,z,dx,dz,rx,depth,tilt,width,sweep,span,hue,opacity) {
    for(let i=0;i<=18;i++){
      const u=i/18, angle=(u-.5)*span+sweep;
      const lateral=Math.sin(angle)*rx, front=Math.cos(angle)*depth;
      c.set(x+dx*front+dz*lateral,y+lateral*tilt,z+dz*front-dx*lateral);
      const edge=width*Math.sin(Math.PI*u)**.68;
      d.set(c.x-dx*edge*.50,c.y-edge,c.z-dz*edge*.50);
      if(i)ribbons.quad(a,b,c,d,(i-1)/18,u,hue,opacity);
      a.copy(c);b.copy(d);
    }
  }

  function melee(run,e,y,def) {
    const age=now-e.chargeAt;
    const t=clamp(age/def.chargeTime),scale=def.scale,dx=e.dx,dz=e.dz;
    const opacity=clamp(t*9+.19)*(1-T.MathUtils.smoothstep(t,.62,1));
    if(e.type==='skitter'){
      arc(e.x,y+.81*scale,e.z,dx,dz,.71*scale,1.06*scale,-.67,.16*scale,.53-t*.88,2.05,green,opacity);
      arc(e.x,y+.73*scale,e.z,dx,dz,.66*scale,.91*scale,.79,.12*scale,t*.74-.44,2.05,silver,opacity*.76);
    }else if(e.type==='barghest'){
      const jump=(.63+.53*Math.sin(t*Math.PI))*scale;
      arc(e.x,y+jump,e.z,dx,dz,1.14*scale,1.26*scale,.38,.24*scale,.41-t*.83,2.76,frost,opacity);
      arc(e.x-dx*.67,y+jump*.64,e.z-dz*.67,dx,dz,1.16*scale,-.96*scale,-.12,.24*scale,t*.9,2.43,0,opacity*.57);
    }else{
      const radius=e.radius+def.chargeHitPadding*bookVision.heroScale;
      arc(e.x,y+1.24*scale,e.z,dx,dz,radius,1.36*radius,.08,.44*scale,.42-t*.8,2.55,stone,opacity);
      transform.quaternion.setFromUnitVectors(forward,dir.set(dx,0,dz));
      instance(shock,e.x+dx*radius,y+radius*.88,e.z+dz*radius,radius,radius,radius*.37,stone,opacity*.83,1);
    }
    if(Math.floor(now*34)!==Math.floor(previous*34)){
      const hue=e.type==='shell'?stone:e.type==='skitter'?green:frost;
      puff(e.x-dx*.35,y+.13,e.z-dz*.35,hue,e.type!=='skitter',.89,.50,-dx*1.1,-dz*1.1);
    }
  }

  function charge(run,e,y,def) {
    const t=clamp((now-e.warningAt)/Math.max(.05,e.until-e.warningAt));
    if(e.blast){
      light(run,e.blast.x,e.blast.z,e.blast.r,9,.2+.43*t);
      if(Math.floor(now*22)!==Math.floor(previous*22)){
        const angle=random()*TAU,r=e.blast.r*random(),x=e.blast.x+r*Math.cos(angle),z=e.blast.z+r*Math.sin(angle);
        puff(x,run.level.heightAt(x,z,run)+.07,z,wood,true,.9,.61);
      }
      return;
    }
    const hue=e.type==='prism'?0:1, scale=def.scale, r=(.086+.21*t)*scale;
    const throat=castSockets.get(e.id);
    const reach=T.MathUtils.smoothstep(t,.70,1);
    const launchX=e.x+e.dx*.36, launchZ=e.z+e.dz*.36;
    const launchY=y+(e.type==='prism'?1.32:.95)*scale;
    const x=T.MathUtils.lerp(throat?.x??launchX,launchX,reach);
    const z=T.MathUtils.lerp(throat?.z??launchZ,launchZ,reach);
    const height=T.MathUtils.lerp(throat?.y??launchY,launchY,reach);
    transform.quaternion.identity();
    instance(core,x,height,z,r,r,r,hue,.68+t*.45,e.x);
    instance(aura,x,height,z,r*1.65,r*1.65,r*1.65,hue,.74,e.x);
    for(let strand=0;strand<5;strand++){
      for(let i=0;i<=9;i++){
        const u=i/9, angle=u*2.75+strand*TAU/5-now*6.2;
        const radius=(.89-.24*t)*(1-u)*scale+r*.57;
        c.set(x+radius*Math.cos(angle),height+radius*.68*Math.sin(angle+.5*strand),z+radius*Math.sin(angle));
        d.copy(c);d.y+=.048*scale*(.4+.6*u);
        if(i)ribbons.quad(a,b,c,d,(i-1)/9,u,hue,.42+.40*t);
        a.copy(c);b.copy(d);
      }
    }
    light(run,x,z,.79+t*.44,hue,.09+t*.13);
  }

  function arrows(weapon) {
    for(const bolt of weapon.bolts){
      dir.set(bolt.vx,bolt.vy,bolt.vz).normalize();
      left.crossVectors(dir,cameraUp);
      if(left.lengthSq()<.1)left.copy(cameraRight);
      else left.normalize();
      const elemental=bolt.arrowId==='ammo_fire'||bolt.arrowId==='ammo_poison';
      const lag=Math.min(elemental?.065:.034,bolt.age),width=elemental?.095:.042;
      a.set(bolt.x,bolt.y,bolt.z).addScaledVector(left,width);b.copy(a).addScaledVector(left,-2*width);
      c.set(bolt.x-bolt.vx*lag,bolt.y-bolt.vy*lag,bolt.z-bolt.vz*lag);
      d.copy(c).addScaledVector(left,-.007);
      ribbons.quad(a,b,c,d,0,1,arrowHue[bolt.arrowId]??silver,.77);
      if(bolt.arrowId==='ammo_fire') {
        transform.quaternion.identity();
        const flicker=.8+.2*Math.sin(now*35+bolt.x*7);
        instance(core,bolt.x,bolt.y,bolt.z,.11*flicker,.16*flicker,.11*flicker,1,1,bolt.x);
        instance(aura,bolt.x,bolt.y,bolt.z,.21*flicker,.28*flicker,.21*flicker,1,.9,bolt.x);
        if(Math.floor(now*30)!==Math.floor(previous*30))puff(bolt.x,bolt.y,bolt.z,1,false,.65,.35,-dir.x*1.6,-dir.z*1.6);
      }
    }
  }

  return function update(run,player,weapon,camera,preview) {
    if(run!==runRef) {
      runRef=run;previous=0;frame=2;
      for(const t of tracks){t.id=0;t.frame=0;}
      for(const p of particles)p.end=0;
      for(const w of waves)w.end=0;
    }
    now=run.elapsed;clock.value=now;frame++;
    for(const batch of batches)batch.mesh.count=0;
    ribbons.begin();ground.begin();
    if(!preview){
      cameraRight.setFromMatrixColumn(camera.matrixWorld,0);
      cameraUp.setFromMatrixColumn(camera.matrixWorld,1);
      consume(run,player);flight(run,player);arrows(weapon);
      for(const e of run.enemies){
        if(!e.active||e.hp<=0||!inVision(player,e))continue;
        const def=ENEMIES[e.type],y=run.level.heightAt(e.x,e.z,run);
        if(e.poison?.some(layer=>layer.endsAt>now)) {
          // Bubbles follow the enemy and disappear with the last active poison layer.
          const height=def.cardHeight*def.scale, radius=Math.max(.22,e.radius*.75);
          transform.quaternion.identity();
          for(let i=0;i<7;i++){
            const phase=(now*.52+i/7)%1, angle=i*2.4+now*1.3;
            const r=radius*(.55+.25*Math.sin(i*4)), size=.045+.025*(i%3);
            const x=e.x+Math.cos(angle)*r,z=e.z+Math.sin(angle)*r;
            const h=y+(e.elevation||0)+height*(.18+.75*phase);
            const fade=Math.sin(Math.PI*phase);
            instance(shock,x,h,z,size,size,size,green,.8*fade,1);
            instance(embers,x,h,z,size*.42,size*.42,size*.42,green,.36*fade,0);
          }
        }
        if(e.action==='charge'&&Number.isFinite(e.chargeAt))melee(run,e,y,def);
        if(e.action==='warning'&&(e.type==='prism'||e.isBoss))charge(run,e,y,def);
        if(e.stunnedUntil>now){
          const h=y+def.cardHeight*def.scale+.22;
          transform.quaternion.identity();
          for(let i=0;i<5;i++){
            const angle=now*5+i*TAU/5,r=e.radius*.69;
            instance(embers,e.x+r*Math.cos(angle),h+.093*Math.sin(2*angle),e.z+r*Math.sin(angle),.054,.081,.054,1,.86,angle);
          }
        }
      }
      for(const w of waves){
        if(w.end<=now||!inVision(player,w))continue;
        const t=(now-w.start)/(w.end-w.start),r=w.radius*(.21+1.02*t),fade=(1-t)**2;
        const flat=w.kind==='blast'||w.kind==='crash';
        transform.quaternion.identity();
        instance(shock,w.x,w.y,w.z,r,flat?r*.24:r,r,w.hue,fade*.88,0);
        light(run,w.x,w.z,r*1.5,w.hue,fade*.38);
      }
      transform.quaternion.identity();
      for(const p of particles){
        if(p.end<=now||!inVision(player,p))continue;
        const age=now-p.start, t=age/(p.end-p.start);
        const travel=(1-Math.exp(-3.8*age))/3.8;
        const x=p.x+travel*p.vx,z=p.z+travel*p.vz;
        const y=p.y+p.vy*age-(p.smoky?-.26:4.2)*age*age;
        if (!p.smoky && y<run.level.heightAt(x,z,run)-.035) continue;
        const r=p.size*(p.smoky?1+2.4*t:1-.67*t);
        instance(p.smoky?smoke:embers,x,y,z,r,r*(p.smoky?.82:1.52),r,p.hue,(1-t)**(p.smoky?1.8:1.15),p.phase);
      }
    }
    ribbons.end();ground.end();
    for(const batch of batches){
      batch.mesh.visible=batch.mesh.count>0;
      if(batch.mesh.visible)batch.mesh.instanceMatrix.needsUpdate=batch.effect.needsUpdate=true;
    }
    previous=now;
  };
}
