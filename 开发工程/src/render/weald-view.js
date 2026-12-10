import {bookVision, foldFraction, heroHeight, inVision, paperWind} from '../core/book-vision.js';
import * as T from 'three';
import { createCombatVfx } from './combat-vfx.js';
import { box, card, stone, beam, merge, place, diamond } from './card-models.js';
import { createPaperMaterial, createPaperRender } from './paper-render.js';
import { buildTerrain, randomSource } from './weald-terrain.js';
import { createIllustratedWorld,loadIllustratedWorld } from './illustrated-world.js';
import { loadImage } from '../core/assets.js';
import { ENEMIES, cardWidthFactor } from '../core/monster-data.js';
import { createLife } from './weald-life.js';
import { createTitleWagon } from './title-wagon.js';
import { WEALD, mapCenter, buildings, lamps, sites, fixedDecks, hollowRim, foldById, puzzleNodes, targetAvailable, trails, braziers, clues, folds, heightAt, surfaceHeight, trailDistance, millGap, northGorge, canStand, rainStrength, sampleCatmullRom } from '../core/weald-map.js';

const copper='#ac8154', bone='#d4b891', ink='#483638', teal='#70cbb8', gold='#f5b25d';
const clamp=T.MathUtils.clamp;
function mesh(parts,material) { return new T.Mesh(Array.isArray(parts)?merge(parts):parts,material); }
function terrainPlace(geometry,x,z,angle=0,scale=1) {
  return place(geometry,x,heightAt(x,z),z,angle,scale);
}
// A narrow band follows the terrain so the far edge stays visible on the altar steps.
function createGoldRange(scene,name){
  const segments=96;
  // Offset from the boundary, height above ground, opacity, and ink color.
  const bands=[[-.20,.08,0,'#ffba20'],[-.07,.10,.58,'#ffc32e'],[-.025,.12,1,'#fff193'],
    [0,.21,.90,'#ffcf40'],[.045,.24,0,'#ffac12']];
  const points=new Float32Array((segments+1)*bands.length*3),colors=[],indices=[];
  for(let i=0;i<=segments;i++)for(const [j,[,,alpha,ink]] of bands.entries()){
    const color=new T.Color(ink);colors.push(color.r,color.g,color.b,alpha);
    if(i<segments&&j<bands.length-1){
      const a=i*bands.length+j,b=a+bands.length;
      indices.push(a,b,b+1,a,b+1,a+1);
    }
  }
  const geometry=new T.BufferGeometry(),positions=new T.BufferAttribute(points,3);
  geometry.setAttribute('position',positions);geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false});
  material.forceSinglePass=true;
  const ring=new T.Mesh(geometry,material);ring.name=name;ring.visible=false;scene.add(ring);
  let lastX,lastZ,lastRadius,lastRun;
  return (visible,x,z,radius,strength,run)=>{
    ring.visible=Boolean(visible);
    if(!visible)return;
    material.opacity=strength;
    if(x===lastX&&z===lastZ&&radius===lastRadius&&run===lastRun)return;
    lastX=x;lastZ=z;lastRadius=radius;lastRun=run;
    for(let i=0;i<=segments;i++){
      const angle=i*2*Math.PI/segments,dx=Math.cos(angle),dz=Math.sin(angle);
      const ground=surfaceHeight(x+dx*radius,z+dz*radius,run);
      bands.forEach(([offset,lift],j)=>positions.setXYZ(i*bands.length+j,x+dx*(radius+offset),ground+lift,z+dz*(radius+offset)));
    }
    positions.needsUpdate=true;geometry.computeBoundingSphere();
  };
}
function rings(size,color,thickness=.045) {
  const parts=[];
  const step=Math.PI/10;
  for(let i=0;i<20;i++) {
    const a=i*step,b=(i+1)*step;
    parts.push(beam([Math.cos(a)*size,.035,Math.sin(a)*size],[Math.cos(b)*size,.035,Math.sin(b)*size],thickness,color));
  }
  return parts;
}
function groundRing(x,z,size,color,width){
  const points=[];
  for(let i=0;i<=48;i++){
    const a=i*Math.PI/24,px=x+Math.cos(a)*size,pz=z+Math.sin(a)*size;
    points.push([px,heightAt(px,pz)+.05,pz]);
  }
  return points.slice(1).map((end,i)=>beam(points[i],end,width,color,.035));
}
function runestone(h,width,color= '#847870') {
  return [
    stone(width,h*.51,width*.57,color,0,h*.43,0,0,0,-.1),
    card([[0,.41],[-.16,.2],[-.01,0],[.14,.2]],bone,.034,0,h*.57,width*.52),
    box(.043,h*.28,.035,'#bca785',0,h*.49,width*.51,0,0,.15),
    box(width*.4,.046,.042,'#ac9678',0,h*.51,width*.49),
  ];
}
function wheel(radius) {
  const p=[];
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    const x=Math.cos(a)*radius,y=Math.sin(a)*radius;
    p.push(beam([x,y,0],[Math.cos(b)*radius,Math.sin(b)*radius,0],radius*.14,i%2?'#a78357':'#795640',radius*.24));
    if (i%2===0) p.push(beam([0,0,0],[x,y,0],radius*.10,'#846344'),box(radius*.14,radius*.31,radius*.21,'#bf9b66',x,y,0,0,0,a));
  }
  p.push(stone(radius*.22,radius*.22,radius*.32,'#5e4537'));
  return p;
}
function fence(w) {
  const p=[];
  for(let x=-w/2;x<=w/2+.01;x+=.9) {
    p.push(box(.092,.83,.11,'#80644a',x,.38,0,0,0,Math.sin(x)*.11));
  }
  p.push(box(w,.11,.105,'#a3835a',0,.58,0,0,0,.026),box(w,.11,.105,'#826243',0,.26,0,0,0,-.03));
  return p;
}
function crate() {
  return [box(.79,.48,.57,'#926849',0,.26,0),box(.84,.09,.62,'#b39265',0,.51,0),
    box(.12,.53,.58,'#59433d',-.25,.27,0),box(.12,.53,.58,'#5a4539',.25,.27,0),box(.11,.11,.04,copper,0,.37,.3)];
}
function inkSign(label) {
  const canvas = document.createElement('canvas'); canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');
  c.fillStyle='#4a3433';c.fillRect(0,0,512,128);
  c.strokeStyle='#b59161'; c.lineWidth=4;c.strokeRect(10,10,492,108);
  c.strokeStyle='#876145';c.lineWidth=2;c.strokeRect(18,18,476,92);
  c.fillStyle='#ead4a5';c.font='43px Georgia, serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(label,256,67);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(2.85,.71),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
}
function silhouettes() {
  const p=[];
  for(const x of [-1.46,1.44]) {
    p.push(box(.19,2.5,.21,'#382e32',x,1.25,0));
    for(let i=0;i<6;i++) {
      const sx=x*(i/6);
      p.push(box(.09,2.12,.11,'#514045',sx,1.10,0),card([[0,.25],[-.11,.04],[.1,.02]],'#514045',.11,sx,2.16,-.052));
    }
  }
  p.push(box(3.17,.14,.14,'#514045',0,.54,0),box(3.17,.14,.14,'#514045',0,1.88,0));
  return p;
}
function foldingDeck(f,paper) {
  const pivot=new T.Group();
  const [ax,az]=f.from, [bx,bz]=f.to;
  const ay=heightAt(ax,az), by=heightAt(bx,bz);
  const length=Math.hypot(bx-ax,bz-az), slope=Math.atan2(by-ay,length);
  const deck=new T.Group();
  const joint=new T.Group();
  pivot.position.set(ax,ay+.08,az);
  pivot.rotation.y=Math.atan2(bx-ax,bz-az);
  pivot.add(joint); joint.add(deck);
  const hyp=Math.hypot(length,by-ay);
  const parts=[];
  if (f.id==='B') {
    const sides=[[-1.68,.02],[-1.66,-.32],[-.99,-.65],[-.31,-.88],[.64,-.73],[1.52,-.41],[1.73,-.09],[1.11,.13],[.41,.1],[-.35,.14],[-1.04,.14]];
    const bark=['#6c503a','#745440','#59443a','#674a3a'];
    parts.push(card(sides,'#b38861',hyp));
    for(let i=0;i<sides.length;i++) {
      const [x,y]=sides[i], [nx,ny]=sides[(i+1)%sides.length];
      parts.push(beam([(x+nx)*.5,(y+ny)*.5,hyp*.04],[(x+nx)*.5,(y+ny)*.5,hyp*.98],.075,bark[i%4],.095));
    }
    for(let i=0;i<10;i++) {
      const x=(i-4.5)*.281, z=hyp*(.14+(i%3)*.09);
      parts.push(beam([x,.154,z],[x+Math.sin(i)*.13,.15,hyp*(.77+(i%3)*.071)],.025,bark[i%4]));
    }
    parts.push(beam([-1.24,.11,hyp*.49],[-2.67,.41,hyp*.74],.29,'#71513f'),
      beam([1.12,.09,hyp*.77],[2.1,.25,hyp*.96],.24,'#685041'),
      beam([-2.11,.24,hyp*.65],[-2.49,.68,hyp*.62],.12,'#93664c'));
  } else if(f.id==='C') {
    for(let i=0;i<10;i++) {
      const a=(i-5)*.36, b=a+.36, hue=i%2?'#8a626a':'#b08a77';
      parts.push(card([[a*.53,0],[a,hyp],[b,hyp+.09*Math.sin(i)],[b*.53,0]],
        hue,.10,0,.04,0,Math.PI/2,0,0));
      parts.push(beam([a*.53,.045,0],[a,.045,hyp],.048,'#c7ab86'));
    }
    for(const x of [-1.72,1.68]) parts.push(beam([x*.53,.05,0],[x,.05,hyp],.12,bone));
  } else if(f.id==='E') {
    for(let n=0;n<Math.ceil(hyp/.55);n++){
      const z=Math.min(hyp-.22,n*.55+.26);
      parts.push(box(f.width,.14,.36,n%2?'#937745':'#b29a65',0,0,z));
      for(const x of [-f.width*.44,f.width*.44]){
        parts.push(beam([x-.08,.03,z-.12],[x+.08,.18,z+.12],.09,'#566e41'));
      }
    }
    for(const x of [-f.width*.45,f.width*.45])parts.push(beam([x,.04,0],[x,.04,hyp],.17,'#59794a'));
  } else {
    for(let n=0;n<Math.ceil(hyp/.52);n++) {
      const z=Math.min(hyp-.18,n*.52+.25), width=f.width+Math.sin(n*1.5)*.15;
      parts.push(box(width,.14,.5,n%2?'#b19767':'#9b7b51',0,0,z));
      if(n%3===0) parts.push(box(.105,.24,.13,'#725640',-width*.45,.12,z),box(.105,.24,.13,'#725640',width*.45,.12,z));
    }
    for(const x of [-f.width*.43,f.width*.43]) parts.push(box(.11,.1,hyp,bone,x,.05,hyp*.5));
  }
  deck.add(mesh(parts,paper));
  return { pivot,update(progress,reverse=0) {
    const t=T.MathUtils.smoothstep(progress,0,1);
    joint.rotation.x=-T.MathUtils.lerp(f.id==='B'?1.50:1.38,slope,t);
    deck.scale.z=f.id==='C'?.17+.83*t:1;
    deck.scale.x=f.id==='C'?.6+.4*t:1;
    if(f.id==='A'&&reverse>0){
      const flap=puzzleNodes.millFlap,[tx,tz]=flap.balcony;
      const span=Math.hypot(tx-ax,tz-az);
      pivot.rotation.y=Math.PI+reverse*T.MathUtils.euclideanModulo(Math.atan2(tx-ax,tz-az)-Math.PI,Math.PI*2);
      joint.rotation.x=-T.MathUtils.lerp(slope,Math.atan2(flap.rise,span),reverse)-Math.sin(reverse*Math.PI)*.82;
      deck.scale.z=T.MathUtils.lerp(1,Math.hypot(span,flap.rise)/hyp,reverse);
    }else pivot.rotation.y=Math.atan2(bx-ax,bz-az);
  }};
}
function createYellowGuideTrail(scene){
  const makeRibbon=controlPoints=>{
    const pts=sampleCatmullRom(controlPoints,8,false);
    const positions=[],uvs=[],indices=[];
    let dist=0;
    const halfW=.13;
    for(let i=0;i<pts.length;i++){
      const [x,z]=pts[i];
      if(i>0)dist+=Math.hypot(x-pts[i-1][0],z-pts[i-1][1]);
      const prev=pts[Math.max(0,i-1)],next=pts[Math.min(pts.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;
      const nx=-dz/len,nz=dx/len;
      const lx=x+nx*halfW,lz=z+nz*halfW,rx=x-nx*halfW,rz=z-nz*halfW;
      const ly=surfaceHeight(lx,lz)+.08,ry=surfaceHeight(rx,rz)+.08;
      positions.push(lx,ly,lz, rx,ry,rz);
      uvs.push(0,dist, 1,dist);
      if(i<pts.length-1){
        const b=i*2;
        indices.push(b,b+2,b+1, b+1,b+2,b+3);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    g.setIndex(indices);
    return {geo:g,totalLength:dist};
  };
  const uniforms={uTime:{value:0},uLength:{value:8}};
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv; uniform float uTime, uLength;
      void main(){
        float across=abs(vUv.x*2.-1.);
        // Slim solid golden-yellow stepping dashes + delicate continuous center thread
        float thread=(1.-smoothstep(.16,.44,across))*.46;
        float stepPos=fract((vUv.y-across*.18)*1.15-uTime*1.15);
        float dash=smoothstep(.08,.20,stepPos)*(1.-smoothstep(.54,.68,stepPos))*(1.-smoothstep(.46,.90,across));
        float wave=.86+.14*sin(vUv.y*2.0-uTime*3.2);
        float ends=smoothstep(0.,.45,vUv.y)*smoothstep(uLength,uLength-.45,vUv.y);
        float shape=max(thread,dash*.95)*ends;
        if(shape<.05)discard;
        vec3 goldOuter=vec3(.98,.72,.14);
        vec3 goldCore=vec3(1.,.93,.52);
        vec3 col=mix(goldOuter,goldCore,clamp(dash*.78,0.,1.))*wave;
        gl_FragColor=vec4(col,clamp(shape*.94,0.,1.));
      }`,
  });
  // Short local village tutorial segments only: (1) Start -> Village Notice Board, (2) Notice Board -> Village Well Supply
  const stage1=makeRibbon([[0,68.8],[-.3,66.0],[-1.2,63.3],[-2.3,61.4]]);
  const stage2=makeRibbon([[-2.0,59.6],[-.4,54.8],[.8,49.8],[2.2,45.1]]);
  const m1=new T.Mesh(stage1.geo,mat), m2=new T.Mesh(stage2.geo,mat);
  m1.visible=m2.visible=false;m1.renderOrder=4;m2.renderOrder=4;
  scene.add(m1,m2);
  let trackedRun=null, wellInitial=0;
  return {
    update(visible,run,time){
      uniforms.uTime.value=time;
      const wellCrate=run.containers?.find(c=>c.id==='village-supply');
      if(run!==trackedRun){trackedRun=run;wellInitial=wellCrate?.items?.length??0;}
      const wellUnlooted=Boolean(wellCrate&&wellCrate.items.length>0&&wellCrate.items.length>=wellInitial);
      const show1=visible&&!run.records.has('contract');
      const show2=visible&&run.records.has('contract')&&wellUnlooted;
      m1.visible=show1;m2.visible=show2;
      uniforms.uLength.value=show1?stage1.totalLength:stage2.totalLength;
    },
  };
}

function createPurpleDropBeams(scene){
  const beamUniforms={uTime:{value:0}};
  const beamMat=new T.ShaderMaterial({
    uniforms:beamUniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv; uniform float uTime;
      void main(){
        float radial=1.-abs(vUv.x*2.-1.);
        float core=pow(max(0.,radial),2.6);
        float halo=pow(max(0.,radial),1.15);
        float vertFade=smoothstep(0.,.08,vUv.y)*pow(max(0.,1.-vUv.y),1.45);
        float rise=.68+.32*sin(vUv.y*12.-uTime*4.6+vUv.x*3.14);
        float sparkle=pow(max(0.,sin(vUv.y*22.-uTime*6.2)*sin(vUv.x*9.+uTime*2.1)),4.)*smoothstep(.08,.75,vUv.y);
        float pulse=.86+.14*sin(uTime*3.8);
        vec3 outerPurple=vec3(.64,.22,1.);
        vec3 innerLavender=vec3(.96,.78,1.);
        vec3 col=mix(outerPurple,innerLavender,core*.78+sparkle*.5)*pulse;
        float alpha=(halo*.48+core*.75+sparkle*.65)*vertFade*rise;
        if(alpha<.015)discard;
        gl_FragColor=vec4(col,clamp(alpha,0.,.95));
      }`,
  });
  const ringMat=new T.ShaderMaterial({
    uniforms:beamUniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv; uniform float uTime;
      void main(){
        vec2 p=vUv*2.-1.;
        float r=length(p);
        float outerRing=exp(-pow((r-.78)*7.5,2.));
        float innerGlow=pow(max(0.,1.-r*1.15),2.)*.65;
        float spin=.74+.26*sin(atan(p.y,p.x)*4.-uTime*3.4);
        float alpha=(outerRing*spin+innerGlow)*(.82+.18*sin(uTime*4.2));
        if(alpha<.02)discard;
        vec3 col=mix(vec3(.65,.20,1.),vec3(.94,.76,1.),innerGlow+.35*outerRing);
        gl_FragColor=vec4(col,clamp(alpha,0.,.92));
      }`,
  });
  const planeA=new T.PlaneGeometry(.76,2.55).translate(0,1.275,0);
  const planeB=new T.PlaneGeometry(.76,2.55).translate(0,1.275,0).rotateY(Math.PI/2);
  const beamGeo=merge([planeA,planeB]);
  const ringGeo=new T.PlaneGeometry(1.18,1.18).rotateX(-Math.PI/2);
  const coreGeo=merge([stone(.15,.22,.15,'#d99dff'),card(diamond.map(([x,y])=>[x*.28,y*.26]),'#f2d4ff',.05,0,.36)]);
  const coreMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const items=[];
  function ensure(count){
    while(items.length<count){
      const group=new T.Group();
      const pillar=new T.Mesh(beamGeo,beamMat);pillar.renderOrder=7;
      const ring=new T.Mesh(ringGeo,ringMat);ring.position.y=.07;ring.renderOrder=6;
      const gem=new T.Mesh(coreGeo,coreMat);gem.position.y=.30;
      group.add(pillar,ring,gem);
      scene.add(group);
      items.push({group,pillar,ring,gem});
    }
  }
  return {
    update(drops,time,run){
      beamUniforms.uTime.value=time;
      ensure(drops.length);
      items.forEach((slot,i)=>{
        const active=i<drops.length;
        slot.group.visible=active;
        if(!active)return;
        const d=drops[i];
        slot.group.position.set(d.x,surfaceHeight(d.x,d.z,run),d.z);
        slot.pillar.rotation.y=time*.55+i;
        const scalePulse=1+.08*Math.sin(time*3.6+i*1.7);
        slot.pillar.scale.set(scalePulse,1+.06*Math.sin(time*2.8+i),scalePulse);
        slot.ring.scale.setScalar(1+.10*Math.sin(time*3.2+i));
        slot.gem.position.y=.32+.07*Math.sin(time*4.1+i);
        slot.gem.rotation.y=time*1.6+i;
      });
    },
  };
}

function createStatic(scene,paper,glow) {
  const props=[],tracks=[],structures=[],rand=randomSource(7565);
  function structure(parts,x,z,angle=0,attachments=[]){
    const body=mesh(parts,paper);
    body.position.set(x,heightAt(x,z),z);body.rotation.y=angle;
    body.castShadow=true;body.receiveShadow=true;scene.add(body);
    body.geometry.computeBoundingSphere();
    structures.push({x,z,radius:body.geometry.boundingSphere.radius+1,parts:[body,...attachments]});
  }
  const chimneys=buildings.map(([x,z,w])=>[x+.22*w,heightAt(x,z)+w*.82,z]);
  const set=(parts,x,z,a=0,s=1)=>props.push(terrainPlace(merge(parts),x,z,a,s));
  const {mill,well,villageSign,villageGate,ring,altar,hollow,overlook}=sites;
  const millWheel=mesh(wheel(2.13),paper);
  millWheel.position.set(mill.x-.8,heightAt(mill.x,mill.z)+1.79,mill.z+2.96);scene.add(millWheel);
  for(const [x,z,a] of [[-7,67,.2],[6,70,-.13],[-9,63,.19],[8,66,-.35],[-13,54,.11],[-28,60,-.23],[27,49,.44],[-57,24,.2],[-61,44,-.65],[47,-12,.63],[55,-18,.17]])set(fence(3.6),x,z,a);
  for(const deck of fixedDecks){
    const [ax,az]=deck.from,[bx,bz]=deck.to,dx=bx-ax,dz=bz-az;
    const length=Math.hypot(dx,dz),angle=Math.atan2(dx,dz),count=Math.ceil(length/.48);
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,x=ax+t*dx,z=az+t*dz;
      const color=deck.material==='stone'?(i%2?'#978b79':'#b7a585'):(i%2?'#a88456':'#91704c');
      props.push(place(box(deck.width,.20,length/count+.025,color),x,surfaceHeight(x,z)-.08,z,angle));
    }
  }
  structure([...rings(.85,'#9e8c76',.15).map(g=>g.translate(0,.67,0)),stone(1.65,.34,1.65,'#887968',0,.32,0),
    beam([-.95,0,0],[-.95,1.8,0],.11,'#786047'),beam([.95,0,0],[.95,1.8,0],.11,'#786047'),
    beam([-1.1,1.8,0],[1.1,1.8,0],.16,'#826347')],well.x,well.z);
  structure([box(1.54,.9,.18,ink,0,1.4,0),box(1.34,.71,.12,'#d8ba85',0,1.41,.10),
    box(.18,1.8,.19,ink,-.66,.9,0),box(.18,1.8,.19,ink,.66,.9,0)],clues[0].x,clues[0].z,-.38);
  const sign=inkSign('鴉 栖 村');sign.scale.setScalar(1.3);sign.position.set(villageSign.x,heightAt(villageSign.x,villageSign.z)+3.14,villageSign.z);scene.add(sign);
  structure([box(.19,3.06,.23,ink,-1.87,1.53,0),box(.18,3.0,.21,ink,1.87,1.5,0),
    beam([-2,2.83,0],[0,3.62,0],.14,'#70513d'),beam([0,3.62,0],[2,2.83,0],.14,'#70513d')],villageSign.x,villageSign.z,0,[sign]);
  const pennants=[];
  for(const [x,z,w] of [[0,56,7.9],[-12,47,5.5],[0,36,4.1],[24,52,5.2],[46,-10,4.8],[-2,-50,5.4]]){
    const ward=z<0;
    if(ward)for(const side of [-1,1])set([box(.12,3.18,.15,'#6f5144',0,1.5,0)],x+side*w/2,z);
    const at=(i)=>{const t=i/8-.5,a=x+t*w;return [a,heightAt(a,z)+2.6+2.1*t*t,z];};
    for(let i=0;i<=8;i++){
      const [a,y,b]=at(i);pennants.push({x:a,y,z:b,color:(ward?['#ae443a','#e8d3a5','#823b3e']:['#9b5245','#be9465','#74685a'])[i%3]});
      if(i<8)props.push(beam(at(i),at(i+1),.029,ward?'#98423b':'#705344'));
    }
  }
  for(const [site,radius,count] of [[ring,4.62,11],[altar,6.6,12]]){
    props.push(...groundRing(site.x,site.z,radius-.45,'#a08972',.06));
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,x=site.x+Math.cos(a)*radius,z=site.z+Math.sin(a)*radius;
      if(trailDistance(x,z)>1.45)set(runestone(1.3+rand()*.65,.42),x,z,-a);
    }
  }
  set([box(3.43,.21,1.56,'#695163',0,.24,0),box(2.7,.28,1.04,'#997475',0,.48,0),...runestone(1.65,.54)],altar.x,altar.z-4.2);
  set([box(2.5,.26,1.24,'#92836e',0,.16,0),...runestone(1.7,.5)],ring.x,ring.z-.65);
  for(const [x,z] of trails.find(t=>t.id==='hidden').points)set([stone(.33,.15,.19,bone,0,.065,0)],x+.6,z);
  for(const {from,to} of hollowRim){
    const span=Math.hypot(to[0]-from[0],to[1]-from[1]);
    for(let d=.55;d<span;d+=1.24){const t=d/span,x=from[0]+t*(to[0]-from[0]),z=from[1]+t*(to[1]-from[1]);set([stone(.83+rand()*.4,1.7+rand()*.8,1.18,'#77776e',0,.9,0,0,rand()*6)],x,z);}
  }
  for(const site of [sites.wall,sites.topSteps,sites.fordRefuge,overlook,hollow]){
    for(let i=0;i<4;i++){const a=i*1.57;set([stone(.65,.22,.40,'#a89d84',0,.1,0)],site.x+Math.sin(a)*1.7,site.z+Math.cos(a)*1.7);}
  }
  const gate=new T.Group();
  gate.position.set(villageGate.x,heightAt(...foldById.B.to),villageGate.z);
  gate.add(mesh(silhouettes(),paper));scene.add(gate);
  for(const route of trails.filter(t=>['weald','ring','summit','root-ridge','wolf-traverse'].includes(t.id))){
    for(let i=1;i<route.points.length;i++){
      const [x,z]=route.points[i-1],[bx,bz]=route.points[i],dx=bx-x,dz=bz-z,len=Math.hypot(dx,dz);
      for(let t=.6;t<len;t+=1.75){
        const a=x+dx*t/len,b=z+dz*t/len;
        for(const toe of [-1,1])tracks.push(card([[-.045,-.075],[-.045,.07],[0,.14],[.06,.025]],'#78d6b4',.012,
          a+toe*.066*dz/len,surfaceHeight(a,b)+.055,b-toe*.066*dx/len,-Math.PI/2,0,-Math.atan2(dx,dz)+toe*.21));
      }
    }
  }
  const flap=puzzleNodes.millFlap,loftY=heightAt(...flap.hinge)+flap.rise;
  props.push(place(box(2.7,.24,2.3,'#ae8c69'),flap.balcony[0],loftY-.04,flap.balcony[1]));
  for(const {id,positions:[{x,z}]} of WEALD.containers){
    if(id==='mill-loft')props.push(place(merge(crate()),x,loftY+.08,z));else set(crate(),x,z,.25);
  }
  const landmarks=mesh(props,paper);landmarks.castShadow=true;landmarks.receiveShadow=true;scene.add(landmarks);
  const lampGlass=new T.InstancedMesh(box(.14,.18,.11,'#ffffff',.23,1.09,.024),glow,lamps.length);
  lampGlass.frustumCulled=false;scene.add(lampGlass);
  lamps.forEach(([,z],i)=>lampGlass.setColorAt(i,new T.Color(z<32?teal:gold)));
  const hanging=new T.InstancedMesh(card([[-.17,0],[.22,.01],[.16,-.46],[0,-.39],[-.15,-.50]],'#ffffff',.054),paper,pennants.length);
  hanging.frustumCulled=false;hanging.castShadow=true;scene.add(hanging);
  const transform=new T.Object3D();
  pennants.forEach((p,i)=>hanging.setColorAt(i,new T.Color(p.color)));
  function movePaper(player,time,folding){
    pennants.forEach((p,i)=>{
      const breeze=paperWind(time,p.x,p.z);
      transform.position.set(p.x,p.y,p.z);transform.rotation.set(.08*breeze,.2,.04*breeze);
      transform.updateMatrix();hanging.setMatrixAt(i,transform.matrix);
    });
    hanging.instanceMatrix.needsUpdate=true;
    lamps.forEach(([x,z],i)=>{
      const fold=folding?foldFraction(Math.hypot(x-player.x,z-player.z)):0;
      transform.position.set(x,heightAt(x,z),z);transform.rotation.set(fold*Math.PI*.5,0,0);
      transform.updateMatrix();lampGlass.setMatrixAt(i,transform.matrix);
    });
    lampGlass.instanceMatrix.needsUpdate=true;
  }
  const hoofprints=mesh(tracks,glow);scene.add(hoofprints);
  structures.push({x:gate.position.x,z:gate.position.z,parts:gate.children,radius:3});
  return {millWheel,structures,gate,chimneys,hoofprints,movePaper};
}

export async function createWealdView(canvas) {
  const [worldArt]=await Promise.all([
    loadIllustratedWorld(),
    Promise.all([
      'textures/paper/card_normal.jpg','textures/paper/card_albedo.png',
      'textures/paper/page_normal.jpg','textures/paper/page_albedo.png','textures/paper/paper_rough.png',
      'textures/art/atlas.webp','textures/art/animals.png',
      'textures/art/witcher_fx.png','textures/art/witcher_creatures.png','textures/art/game_icons.png',
      'textures/art/witcher_mechanisms.png',
    ].map(loadImage)),
  ]);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.03;
  renderer.info.autoReset=false;
  const scene=new T.Scene();
  scene.background=new T.Color('#d8c4a0');
  scene.fog=new T.Fog('#d8c4a0',42,185);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(bookVision.camFov,1,.45,440);
  // 360-degree Storybook Gradient Sky Dome (eliminates black edge void!)
  const skyUniforms={night:{value:0}};
  const skyDome=new T.Mesh(
    new T.SphereGeometry(320,24,16),
    new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,fog:false,uniforms:skyUniforms,
      vertexShader:'varying vec3 vDir;\nvoid main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 vDir; uniform float night;
        void main(){
          float h=clamp(vDir.y*1.65+.08,0.,1.);
          vec3 duskHorizon=vec3(.88,.78,.62);
          vec3 duskZenith=vec3(.41,.54,.67);
          vec3 nightHorizon=vec3(.22,.35,.52);
          vec3 nightZenith=vec3(.09,.16,.28);
          vec3 col=mix(mix(duskHorizon,duskZenith,pow(h,.68)),mix(nightHorizon,nightZenith,pow(h,.68)),night);
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  skyDome.frustumCulled=false;
  scene.add(skyDome);
  const hemi=new T.HemisphereLight('#e9dec7','#706763',.90);
  const sun=new T.DirectionalLight('#f9d5a7',2.35);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-20,right:20,bottom:-20,top:20,near:1,far:85});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius=2.3;sun.shadow.bias=-.00028;sun.shadow.normalBias=.029;scene.add(sun.target);
  const fill=new T.DirectionalLight('#b4c9d8',.66);
  fill.position.set(19,15,-31);
  scene.add(hemi,sun,fill);
  const paper=createPaperMaterial(), glow=createPaperMaterial({glow:true});
  const wagon=createTitleWagon(scene,paper,glow);
  const terrain=buildTerrain(scene,paper);
  const art=createStatic(scene,paper,glow);
  const heads=new Map(), castSockets=new Map();
  const illustrated=createIllustratedWorld(scene,worldArt,heads,art,castSockets);
  const updateCombatVfx=createCombatVfx(scene,castSockets);
  const life=await createLife(scene,art.chimneys);
  const post=createPaperRender(renderer,scene,camera);
  const folder=Object.fromEntries(folds.map(f=>{
    const deck=foldingDeck(f,paper);scene.add(deck.pivot);return [f.id,deck];
  }));
  const fire=braziers.map(({x,z})=>{
    const light=new T.PointLight('#eab566',0,4.3,1.61);
    light.position.set(x,heightAt(x,z)+1.17,z);
    scene.add(light);return light;
  });
  const markerSpecs=[...clues,...folds];
  const markers=markerSpecs.map(spec=>{
    const m=mesh(card(diamond.map(([x,y])=>[x*.37,y*.31]),spec.id==='B'?teal:gold,.04),glow);
    m.scale.setScalar(1.2);
    m.position.set(spec.x,surfaceHeight(spec.x,spec.z)+1.31,spec.z);scene.add(m);return m;
  });
  const exitCircle=mesh(rings(2.91,gold,.062),glow);
  const farCircle=mesh(rings(3.28,teal,.061),glow);
  for(const [m,key] of [[exitCircle,'E1'],[farCircle,'E2']]) {
    const b=WEALD.beacons[key];m.position.set(b.x,heightAt(b.x,b.z)+.20,b.z);scene.add(m);
  }
  const guide=mesh([
    beam([0,.015,-.38],[0,.015,.35],.075,'#e4ad62'),
    beam([0,.015,.35],[-.24,.015,.10],.079,'#f5c87d'),
    beam([0,.015,.35],[.24,.015,.10],.079,'#f5c87d'),
  ],glow);
  guide.visible=false;scene.add(guide);
  const reticle=new T.Mesh(new T.RingGeometry(.24,.275,21).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe7d3a2}));
  scene.add(reticle);
  const spot=puzzleNodes.totemAlignment.standSpot;
  const stoneStep=mesh(stone(.91,.12,.72,'#97a898'),paper);stoneStep.position.set(spot.x,heightAt(spot.x,spot.z),spot.z);scene.add(stoneStep);
  const inkMarks=[...clues.map(c=>[c.x,c.z]),[spot.x,spot.z]].map(([x,z])=>{
    const rune=mesh([...rings(.36,teal,.037),beam([-.26,.04,.16],[.22,.04,-.22],.055,teal)],glow);
    rune.position.set(x,surfaceHeight(x,z)+.14,z);scene.add(rune);return rune;
  });
  const rootLines=puzzleNodes.altarRoots.map(root=>{
    const pts=[];for(let i=0;i<=12;i++){
      const t=i/12,x=root.x+(sites.altar.x-root.x)*t,z=root.z+(sites.altar.z-root.z)*t+Math.sin(t*8)*.2;
      pts.push([x,heightAt(x,z)+.16+Math.sin(t*Math.PI)*.17,z]);
    }
    const m=mesh(pts.slice(1).map((v,i)=>beam(pts[i],v,.058,'#c74234')),glow);scene.add(m);return m;
  });
  const resonance=mesh(groundRing(sites.ring.x,sites.ring.z,3.65,'#df9943',.065),glow);scene.add(resonance);
  exitCircle.material=paper;
  const showTerritory=createGoldRange(scene,'Altar boundary');
  const showAttackArea=createGoldRange(scene,'Stag attack radius');
  const yellowGuide=createYellowGuideTrail(scene);
  const dropBeams=createPurpleDropBeams(scene);
  const warningG=new T.RingGeometry(.77,.80,32).rotateX(-Math.PI/2);
  const warningM=new T.MeshBasicMaterial({color:0xdf915f});
  const dynamic=new Map();
  function pool(key,geo,material,rows,upd) {
    const list=dynamic.get(key)??[];
    dynamic.set(key,list);
    while(list.length<rows.length) {const m=mesh(geo,material);scene.add(m);list.push(m);}
    list.forEach((m,i)=>{m.visible=i<rows.length;if(m.visible)upd(m,rows[i]);});
  }
  const normal=new T.Color(), coolSun=new T.Color('#86a8e8'), nightColor=new T.Color('#2d466b'), dayColor=new T.Color('#d8c4a0');
  const dpr=new T.Vector2();
  const cameraOffset=new T.Vector3();
  let shadowExtent=0, cameraFov=0;
  const skyTint=new T.Color(),lightFill=new T.Color();
  const warmSky=new T.Color('#efe2cb'),moonSky=new T.Color('#4a74c0');
  const warmFill=new T.Color('#ded4b9'),moonFill=new T.Color('#809fd0');
  const focus=new T.Vector3(0,1,36), desired=new T.Vector3();
  const roadView={x:0,z:73.2,heading:Math.PI,speed:0};
  const ray=new T.Raycaster();
  const pointer=new T.Vector2();
  const plane=new T.Plane(new T.Vector3(0,1,0));
  const hit=new T.Vector3(), screen=new T.Vector3();
  let w=1, h=1, scale=1;
  function resize() {
    w=canvas.clientWidth||innerWidth;h=canvas.clientHeight||innerHeight;
    scale=Math.min(1.35,devicePixelRatio,Math.sqrt(1520000/(w*h)));
    renderer.setPixelRatio(scale);
    renderer.setSize(w,h,false);
    renderer.getDrawingBufferSize(dpr);post.resize(dpr.x,dpr.y);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize',resize);
  let mapLift=0;
  function cameraFollow(player,blend,style={}) {
    const fov=bookVision.camFov+(style.fov??0);
    if(cameraFov!==fov){camera.fov=cameraFov=fov;camera.updateProjectionMatrix();}
    const pitch=T.MathUtils.degToRad(bookVision.camPitch+(style.pitch??0));
    const yaw=T.MathUtils.degToRad(bookVision.camYaw+(style.yaw??0));
    let distance=bookVision.camDistance+(style.distance??0);
    desired.set(player.x,(player.floorY??surfaceHeight(player.x,player.z))+heroHeight*.53,player.z-.65);
    const horizontal=distance*Math.cos(pitch);
    cameraOffset.set(horizontal*Math.sin(yaw),distance*Math.sin(pitch),horizontal*Math.cos(yaw));
    if(style.overview){
      desired.x=T.MathUtils.lerp(desired.x,mapCenter[0],style.overview);
      desired.z=T.MathUtils.lerp(desired.z,mapCenter[1],style.overview);
    }
    focus.lerp(desired,style.overview?1:blend);
    const ss=puzzleNodes.totemAlignment.standSpot;
    const alignment=1-T.MathUtils.smoothstep(Math.hypot(player.x-ss.x,player.z-ss.z),.7,4.8);
    camera.position.copy(focus).add(cameraOffset);
    const {frontCard:f,backCard:b}=puzzleNodes.totemAlignment;
    camera.position.x=T.MathUtils.lerp(camera.position.x,f.x-3.8*(b.x-f.x),alignment);
    camera.position.z=T.MathUtils.lerp(camera.position.z,f.z-3.8*(b.z-f.z),alignment);
    camera.position.y-=alignment*Math.min(2,distance*.15);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
  }
  function titleCamera(time,departureTime,motion) {
    const fov=35;
    if(cameraFov!==fov){camera.fov=cameraFov=fov;camera.updateProjectionMatrix();}
    const floor=heightAt(0,73.2);
    const follow=1-Math.exp(-Math.max(0,departureTime)*5);
    const sway=motion?Math.sin(time*.82)*.10:0;
    desired.set(-1.38,floor+1.54,72.25-1.83*follow);
    camera.position.set(-8.12+sway,floor+4.57,76.55-1.15*follow);
    camera.lookAt(desired);
    camera.updateMatrixWorld();
    cameraOffset.subVectors(camera.position,desired);
  }
  function aim(x,y,run,player) {
    pointer.set(x/w*2-1,1-y/h*2);
    let nearest=null, best=Math.max(34,Math.min(49,h*.058));
    for(const enemy of run.enemies) {
      if (!enemy.active||!enemy.hp||!inVision(player,enemy)||(enemy.isBoss&&enemy.aiState==='dormant')) continue;
      screen.set(enemy.x,surfaceHeight(enemy.x,enemy.z,run)+enemy.elevation,enemy.z).project(camera);
      const d=Math.hypot((screen.x-pointer.x)*w/2,(screen.y-pointer.y)*h/2);
      if(d<best) {nearest=enemy;best=d;}
    }
    for(const t of [...puzzleNodes.shootTargets,...puzzleNodes.altarRoots]){
      if(!targetAvailable(t,run)||Math.hypot(t.x-player.x,t.z-player.z)>23||(bookVision.folding&&!inVision(player,t)))continue;
      const y=heightAt(t.x,t.z)+t.y;
      screen.set(t.x,y,t.z).project(camera);
      const dist=Math.hypot((screen.x-pointer.x)*w/2,(screen.y-pointer.y)*h/2);
      if(dist<best){nearest={x:t.x,z:t.z,elevation:y-surfaceHeight(t.x,t.z,run)};best=dist;}
    }
    if(nearest) return {x:nearest.x,y:surfaceHeight(nearest.x,nearest.z,run)+nearest.elevation,z:nearest.z,targetId:nearest.id};
    // A click on the painted silhouette aims at its physical 3D hit volume.
    for(const e of run.enemies){
      if(!e.active||e.hp<=0||!inVision(player,e)||(e.isBoss&&e.aiState==='dormant'))continue;
      const floor=surfaceHeight(e.x,e.z,run), def=ENEMIES[e.type],height=def.cardHeight*def.scale;
      screen.set(e.x,floor,e.z).project(camera);const foot=(1-screen.y)*h*.5;
      screen.set(e.x,floor+height,e.z).project(camera);
      const head=(1-screen.y)*h*.5,mid=(screen.x+1)*w*.5;
      if(y>=head&&y<=foot&&Math.abs(x-mid)<Math.max(15,(foot-head)*.44*cardWidthFactor(def)))
        return {x:e.x,y:floor+e.elevation,z:e.z,targetId:e.id};
    }
    ray.setFromCamera(pointer,camera);
    plane.constant=-surfaceHeight(player.x,player.z);
    if(!ray.ray.intersectPlane(plane,hit)) return null;
    plane.constant=-surfaceHeight(hit.x,hit.z);
    ray.ray.intersectPlane(plane,hit);
    return {x:hit.x,y:surfaceHeight(hit.x,hit.z)+.91,z:hit.z};
  }
  return { renderer,camera,heads,aim,cameraFollow,wagon,project(x,y,z) {
    screen.set(x,y,z).project(camera);return {x:(screen.x+1)*w/2,y:(1-screen.y)*h/2,depth:screen.z};
  }, render(run,player,weapon,time,pointerAim,dt,preview=false,framing=false,interfaceView={}) {
    renderer.info.reset();
    const {cameraMode,drive=0,departureTime=0,motion=true,waypoint,showYellowGuide=false}=interfaceView;
    const riding=cameraMode==='title'||cameraMode==='departure';
    const ease=dt?1-Math.exp(-dt*6.7):1;
    mapLift=T.MathUtils.lerp(mapLift,+framing,ease);
    wagon.show(riding);
    if(riding){
      wagon.update(motion?time:0,dt,drive);
      titleCamera(time,departureTime,motion);
      roadView.z=wagon.root.position.z;
      roadView.floorY=wagon.root.position.y;
    }else cameraFollow(player,ease,{pitch:mapLift*8,distance:mapLift*2.8});
    const scenePlayer=riding?roadView:player;
    const dusk=clamp(run.elapsed/run.duration,0,1);
    const naturalNight=bookVision.autoNight?T.MathUtils.smoothstep(dusk,.06,.91):bookVision.night;
    const night=riding?.68:naturalNight;
    const extent=Math.min(48,Math.round(cameraOffset.length()*13.5/15.2*10)/10);
    if(extent!==shadowExtent){shadowExtent=extent;Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});sun.shadow.camera.updateProjectionMatrix();}
    sun.position.set(scenePlayer.x-16,38,scenePlayer.z+17);sun.target.position.set(scenePlayer.x,0,scenePlayer.z);
    sun.intensity=2.55-night*1.34; hemi.intensity=1.0-night*.18;
    hemi.groundColor.set('#c7ab8a').lerp(nightColor,night);
    scene.background.copy(dayColor).lerp(nightColor,night);
    scene.fog.color.copy(scene.background);
    skyUniforms.night.value=night;
    skyDome.position.set(scenePlayer.x,0,scenePlayer.z);
    normal.set('#fff0cf').lerp(coolSun,night);sun.color.copy(normal);
    hemi.color.copy(skyTint.copy(warmSky).lerp(moonSky,night));
    fill.color.copy(lightFill.copy(warmFill).lerp(moonFill,night));
    const base=surfaceHeight(player.x,player.z,run);
    const folding=bookVision.folding&&!riding;
    terrain.update(run,time,night,scenePlayer,folding);
    art.movePaper(scenePlayer,time,folding);
    art.millWheel.rotation.z=-time*.77;
    art.millWheel.visible=!bookVision.folding||inVision(player,sites.mill);
    art.hoofprints.visible=run.sightUntil>run.elapsed;
    inkMarks.forEach(m=>{m.visible=Math.hypot(m.position.x-player.x,m.position.z-player.z)<(art.hoofprints.visible?12:3)+(run.lanternBonus??0);});
    rootLines.forEach((m,i)=>{m.visible=run.records.size===3&&!run.puzzles.severedRoots.has(puzzleNodes.altarRoots[i].id);});
    resonance.visible=run.puzzles.ritualCompleted;
    art.gate.rotation.x=-T.MathUtils.smoothstep(run.folds.B.progress,.60,1)*1.45;
    for(const f of folds){
      const tug=run.elapsed-(run.puzzles.tugAt??-10);
      const turn=run.puzzles.refold;
      const t=turn?T.MathUtils.smoothstep(run.elapsed-turn.at,0,1):0;
      const reverse=turn?(turn.to==='flat_b'?t:1-t):Number(run.puzzles.millFace==='flat_b');
      folder[f.id].update(run.folds[f.id].progress,f.id==='A'?reverse:0);
      if(f.id==='A')folder.A.pivot.rotation.z=tug<.5?Math.sin(tug*38)*.026*(1-tug/.5):0;
    }
    const rain=Math.max(rainStrength(run),riding?.53:0);
    life.update(scenePlayer,run,time,night,preview,rain,riding?desired:focus,camera.position);
    const stance=riding?(cameraMode==='departure'?'wagon_drive':'wagon_idle'):'field';
    const paperCards=illustrated(run,scenePlayer,time,dt,preview,night,camera,weapon,stance,wagon.wagonPose,folding);
    if(riding)wagon.updateReins();
    updateCombatVfx(run,player,weapon,camera,preview);
    fire.forEach((light,i)=>{
      const id=braziers[i].id, strength=Math.min(1,.22+(run.puzzles.brazierTimers.get(id)??14)/8);
      light.intensity=run.lit.has(id)?(bookVision.folding?1-foldFraction(Math.hypot(braziers[i].x-player.x,braziers[i].z-player.z)):1)*strength*(5.3+Math.sin(time*11+i)*.58):0;light.distance=2.4+1.9*strength;
    });
    farCircle.visible=run.beacons.E2.unlocked;
    exitCircle.visible=!riding;
    exitCircle.material=run.evac?.beaconId==='E1'?glow:paper;
    farCircle.material=run.evac?.beaconId==='E2'?glow:paper;
    markers.forEach((m,i)=>{
      const spec=markerSpecs[i];
      m.visible=!preview&&!run.records.has(spec.id)&&(!spec.requiresFire||run.puzzles.ritualCompleted)&&
        (!spec.requiresBoss||run.bossKilled)&&(!run.folds[spec.id]||run.folds[spec.id].state==='closed')&&
        (!bookVision.folding||inVision(player,spec));
      if(m.visible) {
        m.rotation.y=time*1.7;
        m.position.y=surfaceHeight(spec.x,spec.z)+1.48+Math.sin(time*3+i)*.13;
      }
    });
    guide.visible=Boolean(waypoint)&&!preview&&!framing&&Math.hypot(waypoint.x-player.x,waypoint.z-player.z)>1;
    if(guide.visible){
      const a=Math.atan2(waypoint.x-player.x,waypoint.z-player.z), reach=1.14+Math.sin(time*3.4)*.08;
      const x=player.x+Math.sin(a)*reach,z=player.z+Math.cos(a)*reach;
      guide.position.set(x,Math.max(base-.28,surfaceHeight(x,z,run))+.12,z);guide.rotation.y=a;
    }
    reticle.visible=Boolean(pointerAim)&&!preview&&!framing;
    if(reticle.visible) reticle.position.set(pointerAim.x,surfaceHeight(pointerAim.x,pointerAim.z)+.10,pointerAim.z);
    yellowGuide.update(showYellowGuide&&!preview&&!framing,run,time);
    dropBeams.update(run.groundDrops,time,run);
    const stag=run.enemies.find(e=>e.isBoss&&e.active&&e.hp>0),altar=run.level.anchors.B;
    if(stag&&altar&&!preview){
      const territory=(stag.aiState==='dormant'?altar.triggerRadius:altar.resetRadius)*ENEMIES.boss.territoryScale;
      showTerritory(Math.hypot(player.x-altar.x,player.z-altar.z)<territory+bookVision.radius,
        altar.x,altar.z,territory,.62,run);
      const blast=stag.blast;
      if(blast)showAttackArea(stag.action==='warning'||run.elapsed<stag.blastFlashUntil,
        blast.x,blast.z,blast.r,.86+.14*Math.sin(time*16),run);
      else showAttackArea(false);
    }else{showTerritory(false);showAttackArea(false);}
    const warnings=run.enemies.filter(e=>!e.isBoss&&e.active&&e.hp>0&&e.action==='warning'&&inVision(player,e));
    pool('warnings',warningG,warningM,warnings,(m,e)=>{
      m.position.set(e.x,surfaceHeight(e.x,e.z)+.12,e.z);m.scale.setScalar(1.24*ENEMIES[e.type].scale*(1-foldFraction(Math.hypot(e.x-player.x,e.z-player.z))));
    });
    const seat=wagon.wagonPose.position;
    if(riding)screen.set(seat.x,seat.y+.52,seat.z);
    else screen.set(player.x,base+heroHeight*.57,player.z);
    screen.applyMatrix4(camera.matrixWorldInverse);
    const chestDepth=-screen.z,chestY=screen.applyMatrix4(camera.projectionMatrix).y*.5+.5;
    const topY=screen.set(player.x,base+heroHeight*1.35,player.z).project(camera).y*.5+.5;
    const footY=screen.set(player.x,base,player.z).project(camera).y*.5+.5;
    const band=riding?.19:Math.max(bookVision.dofBand*.5,topY-chestY,chestY-footY)+.015;
    post.render(night,chestDepth,chestY,Math.min(.46,band),
      bookVision.dofStrength,motion?rain:0,time);
    return paperCards+life.count+terrain.count;
  }};
}
