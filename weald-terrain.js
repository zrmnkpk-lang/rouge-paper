import {bookVision,foldFraction,paperWind,plantGrowth} from './book-vision.js';
import * as T from 'three';
import { MAP, mapWidth, mapDepth, mapCenter, cuts, river, marsh, tideWaterHeight, fordSurface, villageArea, trails, streamCenter, heightAt, trailDistance } from './rift-map.js';
import { beam, box, card, merge, stone } from './card-models.js';

import { createPaperMaterial } from './paper-render.js';

export function randomSource(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
}


function groundPrint() {
  const random=randomSource(534), cv=document.createElement('canvas');
  cv.width=Math.round(mapWidth*20); cv.height=Math.round(mapDepth*20);
  const c=cv.getContext('2d'), sx=cv.width/mapWidth, sz=cv.height/mapDepth;
  const X=x=>(x-MAP.minX)*sx, Z=z=>(z-MAP.minZ)*sz;
  const grad=c.createLinearGradient(0,0,0,cv.height);
  [[0,'#778f66'],[.27,'#80945e'],[.6,'#8e9a5b'],[1,'#91a167']].forEach(([t,v])=>grad.addColorStop(t,v));
  c.fillStyle=grad; c.fillRect(0,0,cv.width,cv.height);
  function wash(x,z,r,colors,opacity) {
    const g=c.createRadialGradient(X(x),Z(z),0,X(x),Z(z),r*sx);
    g.addColorStop(0,colors[0]); g.addColorStop(.67,colors[1]); g.addColorStop(1,colors[2]);
    c.globalAlpha=opacity; c.fillStyle=g;
    c.fillRect(X(x)-r*sx,Z(z)-r*sx,r*2*sx,r*2*sx); c.globalAlpha=1;
  }
  for(let i=0;i<mapWidth*mapDepth*.085;i++) {
    const x=random()*mapWidth+MAP.minX,z=random()*mapDepth+MAP.minZ;
    const paint=villageArea(x,z) ? ['#9ca774','#72865a','#abb476','#85975d'] : ['#486b67','#819761','#547e7c','#8b825f','#5f665c'];
    const tone=paint[i%paint.length];
    wash(x,z,.7+random()*4,[tone,tone+'66',tone+'00'],.28+random()*.21);
  }
  function trace(points) {
    c.beginPath(); c.moveTo(X(points[0][0]),Z(points[0][1]));
    for(const [x,z] of points.slice(1))c.lineTo(X(x),Z(z));
  }
  for(const {width,points,id} of trails) {
    trace(points);
    c.lineCap='round'; c.lineJoin='round';
    c.strokeStyle='#766b564e'; c.lineWidth=(width+.35)*sx; c.stroke();
    c.strokeStyle=id==='village'?'#bc9d78':'#a38f75'; c.lineWidth=width*sx; c.stroke();
    c.strokeStyle='#c1a68166'; c.lineWidth=width*.79*sx; c.stroke();
  }
  for(const {width,points} of trails){
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      for(let j=.22;j<len;j+=.36+random()*.24){
        for(const side of [-1,1]){
          const margin=width*.5+(random()-.54)*.31;
          const x=ax+(dx*j-dz*side*margin)/len,z=az+(dz*j+dx*side*margin)/len;
          wash(x,z,.15+random()*.32,villageArea(x,z)?['#9b8c5b','#a995635d','#a9956300']:['#75876e','#7f8a715e','#7f8a7100'],.58);
        }
      }
    }
  }
  c.lineWidth=1.05;
  const stones=['#baa78b','#927c6f','#ab977e','#9e9281','#c8af93'];
  for(let i=0;i<mapWidth*mapDepth;i++) {
    const x=random()*mapWidth+MAP.minX,z=random()*mapDepth+MAP.minZ, p=i%5;
    if (trailDistance(x,z)<1.4) {
      const w=3+random()*9, h=3+random()*5;
      c.save(); c.translate(X(x),Z(z)); c.rotate(random()-.5);
      c.beginPath(); c.moveTo(-w,h*.1); c.lineTo(-w*.76,-h); c.lineTo(w*.48,-h*.9);
      c.lineTo(w,-h*.1); c.lineTo(w*.87,h*.85); c.lineTo(-w*.7,h); c.closePath();
      c.fillStyle=stones[p]; c.fill(); c.strokeStyle='#6e5d5370'; c.stroke();
      c.beginPath();c.moveTo(-w*.7,-h*.77);c.lineTo(w*.38,-h*.73);c.strokeStyle='#eee0b782';c.stroke();c.restore();
    } else {
      c.fillStyle=['#c694526e','#292a3284','#7b735985','#c9ae8055','#574b3d55'][p];
      c.fillRect(X(x),Z(z),1+3*random(),1+2*random());
    }
  }
  const pigment=randomSource(76738);
  for(let i=0;i<100000;i++) {
    const x=pigment()*cv.width,y=pigment()*cv.height,w=pigment()*2.3+.4;
    c.fillStyle=i%3?'#2e382329':'#f2d8a843';
    c.fillRect(x,y,w,pigment()*1.6+.3);
  }
  for(let i=0;i<mapWidth*mapDepth*.48;i++){
    const x=pigment()*mapWidth+MAP.minX,z=pigment()*mapDepth+MAP.minZ;
    if(trailDistance(x,z)<1.57)continue;
    const grass=villageArea(x,z)?['#475e485e','#dfb86e8c','#a46c4b89']:['#42635c92','#d4ab6e96','#97634e9e'];
    c.save();c.translate(X(x),Z(z));c.rotate(pigment()*6.28);
    c.strokeStyle=grass[i%3];c.fillStyle=grass[i%3];c.lineWidth=1.1;
    if(i%8===0){
      c.beginPath();c.moveTo(-4,0);c.quadraticCurveTo(-2,-3,5,-2);c.quadraticCurveTo(1,2,-4,0);c.fill();
    } else if(i%5===0){
      c.beginPath();c.moveTo(0,0);c.lineTo(1,-5);c.moveTo(0,0);c.lineTo(-3,-3);c.stroke();
    }else c.fillRect(0,0,pigment()*2.2+1,pigment()+1);
    c.restore();
  }
  const tex=new T.CanvasTexture(cv);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}
function landMesh() {
  const g=new T.PlaneGeometry(mapWidth,mapDepth,Math.ceil(mapWidth),Math.ceil(mapDepth));
  g.rotateX(-Math.PI/2);g.translate(mapCenter[0],0,mapCenter[1]);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++) p.setY(i,heightAt(p.getX(i),p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
const waterVertex=/* glsl */`
varying vec3 wp;
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const waterFragment=/* glsl */`
varying vec3 wp;
uniform float time,moon;
void main(){
  float flow=wp.z*.56+sin(wp.x*1.6+wp.z*.23)*.43-time*.88;
  float waves=sin(flow*6.2)*.48+.52;
  float fleck=sin(wp.x*2.9+cos(wp.z*1.07-time*.25))*sin(wp.z*3.1-time*.8);
  float shore=abs(sin(wp.x*.34+wp.z*.28))*1.25;
  float curl=sin(wp.x*9.8+sin(wp.z*1.21-time*.39)*2.4+wp.z*.73);
  float foam=smoothstep(.95,.999,waves)*smoothstep(.34,.79,fleck);
  foam+=.3*(1.-smoothstep(.02,.35,shore))*smoothstep(.04,.7,curl);
  vec3 dye=mix(vec3(.045,.137,.156),vec3(.145,.249,.233),waves*.59);
  dye=mix(dye,vec3(.41,.62,.53),clamp(foam,0.,1.)*.62);
  gl_FragColor=vec4(mix(dye,dye*vec3(.63,.71,1.06),moon*.62),.89);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildTerrain(scene,paper) {
  const groundMaterial=createPaperMaterial({map:groundPrint()});
  const applyStock=groundMaterial.onBeforeCompile;
  groundMaterial.customProgramCacheKey=()=> 'land-stocks';
  groundMaterial.onBeforeCompile=shader=>{
    applyStock(shader);
    shader.vertexShader='varying vec3 pagePoint; varying float pageUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npagePoint=position;pageUp=normal.y;');
    shader.fragmentShader='varying vec3 pagePoint; varying float pageUp;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
        float cliff=1.-smoothstep(.45,.84,pageUp);
        float strata=.52+.48*sin(pagePoint.y*8.4+sin(pagePoint.x*.44+pagePoint.z*.62)*.8);
        vec3 paperEdge=mix(vec3(.23,.17,.12),vec3(.36,.29,.20),strata);
        diffuseColor.rgb=mix(diffuseColor.rgb,paperEdge,cliff*.87);`);
  };
  const page=new T.Mesh(landMesh(),groundMaterial);page.receiveShadow=true;scene.add(page);
  const book=[];
  for(let i=0;i<5;i++)book.push(box(mapWidth+1.6+i*.23,.25,mapDepth+1.2+i*.29,i===4?'#513238':i%2?'#c3a476':'#e3c393',mapCenter[0],-4.1-i*.23,mapCenter[1]));
  book.push(box(mapWidth+3.5,.52,mapDepth+3.2,'#422a30',mapCenter[0],-5.49,mapCenter[1]));
  const rand=randomSource(781);
  for(const cut of cuts){
    const lip=(x,z)=>{if(x>MAP.minX&&x<MAP.maxX&&z>MAP.minZ&&z<MAP.maxZ)book.push(stone(.8+rand()*.42,.45+rand()*.45,.78,'#867969',x,heightAt(x,z)+.14,z,.05,rand()*6.28));};
    for(let x=cut.minX+1;x<cut.maxX-1;x+=1.9){
      lip(x,cut.minZ-.54);lip(x,cut.maxZ+.54);
    }
    for(let z=cut.minZ+1;z<cut.maxZ-1;z+=1.9){
      lip(cut.minX-.54,z);lip(cut.maxX+.54,z);
    }
  }
  const water=new T.ShaderMaterial({vertexShader:waterVertex,fragmentShader:waterFragment,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},moon:{value:0}}});
  const riverLength=river.maxZ-river.minZ;
  const channel=new T.PlaneGeometry(river.halfWidth*2,riverLength,1,Math.ceil(riverLength*2));
  channel.rotateX(-Math.PI/2);channel.translate(0,river.depth+.44,(river.minZ+river.maxZ)/2);
  const p=channel.attributes.position;
  for(let i=0;i<p.count;i++) p.setX(i,p.getX(i)+streamCenter(p.getZ(i)));
  scene.add(new T.Mesh(channel,water));
  const marshWater=new T.Mesh(new T.PlaneGeometry(marsh.maxX-marsh.minX,marsh.maxZ-marsh.minZ).rotateX(-Math.PI/2),water);
  marshWater.position.set((marsh.minX+marsh.maxX)/2,-.57,(marsh.minZ+marsh.maxZ)/2);scene.add(marshWater);
  scene.add(new T.Mesh(merge(book),paper));
  const reedGeometry=merge([beam([0,0,0],[.09,1,.09],.031,'#ffffff'),
    card([[-.052,0],[-.1,.33],[.21,.72],[.16,.21],[.05,-.035]],'#ffffff',.027,0,.06,0,0,.42,.26),
    stone(.053,.095,.049,'#997854',.09,.95,.09)]);
  const reeds=new T.InstancedMesh(reedGeometry,paper,180), stems=[];
  for(let i=0;i<180;i++){
    const z=i<100?(i%2?marsh.minZ-rand():marsh.maxZ+rand()):river.minZ+rand()*riverLength;
    const x=i<100?marsh.minX+rand()*(marsh.maxX-marsh.minX):streamCenter(z)+(i%2?1:-1)*(river.halfWidth+.18+rand()*.48);
    if(trailDistance(x,z)<2.25)continue;
    stems.push({x,z,y:Math.max(-.36,heightAt(x,z))-.10,h:.62+rand()*.73,angle:rand()*Math.PI,rank:rand()});
    reeds.setColorAt(stems.length-1,new T.Color(['#9c8b59','#837a50','#b19a64'][i%3]));
  }
  reeds.count=stems.length;reeds.frustumCulled=false;reeds.castShadow=true;scene.add(reeds);
  const reedTransform=new T.Object3D();
  const steps=[];
  for(let z=marsh.minZ+.3;z<marsh.maxZ;z+=.57){
    for(const dx of [-.64,.64]){const x=marsh.fordX+dx;steps.push(stone(1.08,.19,.66,'#937b6c',x,fordSurface(x,z)-.06,z,0,rand()*6.28));}
  }
  const ford=new T.Mesh(merge(steps),paper); scene.add(ford);
  return { get count(){return reeds.count;}, groundMaterial, update(run,time,night,player) {
    stems.forEach((s,i)=>{
      const growth=plantGrowth(s.rank,bookVision.vegDensity,2);
      const distanceFold=bookVision.folding?foldFraction(Math.hypot(s.x-player.x,s.z-player.z)):0;
      const fold=Math.max(distanceFold,1-growth);
      reedTransform.position.set(s.x,s.y,s.z);
      reedTransform.rotation.set(fold*Math.PI/2,s.angle,.041*paperWind(time,s.x,s.z)*(1-fold),'YXZ');
      reedTransform.scale.set(bookVision.cardSlim*growth,s.h*bookVision.bushHeightScale*growth,bookVision.cardSlim);reedTransform.updateMatrix();reeds.setMatrixAt(i,reedTransform.matrix);
    });
    reeds.instanceMatrix.needsUpdate=true;
    water.uniforms.time.value=time;
    water.uniforms.moon.value=night;
    marshWater.position.y=tideWaterHeight(run);
  }};
}
