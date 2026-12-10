import {bookVision,foldFraction,paperWind,plantGrowth} from '../core/book-vision.js';
import * as T from 'three';
import {
  MAP, OUTER_MAP, mapWidth, mapDepth, mapCenter, river, marsh, weir, weirAt, weirFoot,
  cover, sites, campfires, tideWaterHeight, fordSurface, villageArea, trails,
  streamCenter, heightAt, trailDistance, isStoneRoad, riverChannels, playableSDF,
  waterSDF, zones, landmarks, fixedDecks,
} from '../core/weald-map.js';
import { beam, box, card, merge, stone, place } from './card-models.js';
import { createPaperMaterial } from './paper-render.js';
import { randomSource } from '../core/random-source.js';
export { randomSource } from '../core/random-source.js';

const cartRoads=new Set(['mill','fisher','reedwalk','barrow','barrow-shelf','east-ladder','ring','ring-terrace','ring-porch','east-ascent','ford']);
function roadStock(id,z){
  if(id==='roots'||z<-48)return 'altar';
  if(isStoneRoad(id,z))return 'village';
  return cartRoads.has(id)?'cart':'pine';
}

// Compute organic ribbon left/right edges along a polyline with width breathing and edge wobble
function buildNoisyRibbon(points,baseHalf,wobbleAmp,phaseSeed,X,Z){
  const L=[],R=[];
  for(let i=0;i<points.length;i++){
    const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;
    const nx=-dz/len,nz=dx/len;
    const p=points[i];
    const hw=points[i][2]!==undefined?points[i][2]+baseHalf:baseHalf*(1+.13*Math.sin(i*.42+phaseSeed)+.07*Math.cos(i*.85-phaseSeed));
    const nL=(Math.sin(i*.93+phaseSeed)*.65+Math.cos(i*1.71-phaseSeed)*.35)*wobbleAmp;
    const nR=(Math.cos(i*.87-phaseSeed)*.65+Math.sin(i*1.59+phaseSeed)*.35)*wobbleAmp;
    L.push([X(p[0]+nx*(hw+nL)),Z(p[1]+nz*(hw+nL))]);
    R.push([X(p[0]-nx*(hw+nR)),Z(p[1]-nz*(hw+nR))]);
  }
  return {L,R};
}
function fillRibbon(c,L,R,fill){
  c.beginPath();
  for(let i=0;i<L.length;i++)i?c.lineTo(L[i][0],L[i][1]):c.moveTo(L[i][0],L[i][1]);
  for(let i=R.length-1;i>=0;i--)c.lineTo(R[i][0],R[i][1]);
  c.closePath();
  c.fillStyle=fill;
  c.fill();
}

// High-resolution printed storybook watercolor canvas covering MAP + 10m seamless margin
const PAD=10;
const C_MIN_X=MAP.minX-PAD, C_MAX_X=MAP.maxX+PAD, C_MIN_Z=MAP.minZ-PAD, C_MAX_Z=MAP.maxZ+PAD;
const C_W=C_MAX_X-C_MIN_X, C_D=C_MAX_Z-C_MIN_Z;

function groundPrint() {
  const random=randomSource(534), cv=document.createElement('canvas');
  const ppm=18; // ~3384 x 3132 crisp printed watercolor texture
  cv.width=Math.round(C_W*ppm); cv.height=Math.round(C_D*ppm);
  const c=cv.getContext('2d'), sx=cv.width/C_W, sz=cv.height/C_D;
  const X=x=>(x-C_MIN_X)*sx, Z=z=>(z-C_MIN_Z)*sz;

  // 1. Warm storybook sage/meadow watercolor base gradient (north cool moss -> south warm meadow)
  const grad=c.createLinearGradient(0,0,0,cv.height);
  [[0,'#6e8560'],[.32,'#7c915d'],[.65,'#8b9a5c'],[1,'#94a468']].forEach(([t,v])=>grad.addColorStop(t,v));
  c.fillStyle=grad; c.fillRect(0,0,cv.width,cv.height);

  function wash(x,z,r,colors,opacity) {
    const cx=X(x),cz=Z(z),rr=r*sx;
    const g=c.createRadialGradient(cx,cz,0,cx,cz,rr);
    g.addColorStop(0,colors[0]); g.addColorStop(.66,colors[1]); g.addColorStop(1,colors[2]);
    c.globalAlpha=opacity; c.fillStyle=g;
    c.fillRect(cx-rr,cz-rr,rr*2,rr*2); c.globalAlpha=1;
  }

  // Soft watercolor mottling & outer rim deeper woodland wash
  for(let i=0;i<C_W*C_D*.08;i++) {
    const x=random()*C_W+C_MIN_X,z=random()*C_D+C_MIN_Z;
    const outer=playableSDF(x,z)>1.5;
    const paint=outer
      ? ['#47614c','#5c7552','#3e5a54','#6a7852']
      : villageArea(x,z)
        ? ['#a1ac76','#798d5d','#b0b878','#899b60']
        : ['#4d6f67','#829861','#587f78','#8e8660','#626b5c'];
    const tone=paint[i%paint.length];
    wash(x,z,.9+random()*4.2,[tone,tone+'66',tone+'00'],outer?.36+random()*.18:.26+random()*.20);
  }

  // 2. Organic Feathered Spline Roads (ZERO c.rect() clipping!)
  const tile=(x,y,w,h,ink,angle)=>{
    c.save();c.translate(x,y);c.rotate(angle);
    c.beginPath();
    c.moveTo(-w*.44,-h*.46);c.lineTo(w*.42,-h*.49);c.lineTo(w*.50,h*.36);
    c.lineTo(w*.34,h*.48);c.lineTo(-w*.42,h*.44);c.lineTo(-w*.49,-h*.22);c.closePath();
    c.fillStyle=ink;c.fill();
    c.strokeStyle='#f0deae66';c.lineWidth=.035*sx;c.stroke();
    c.restore();
  };

  // Pass 2A: Soft outer watercolor road shoulder & base pigment
  for(const [idx,tr] of trails.entries()) {
    if(tr.id===weir.id)continue;
    const stock=roadStock(tr.id,tr.points[0][1]);
    const half=tr.width*.5;
    if(stock==='pine'){
      // Pine trails: NO hard ribbon edge — soft overlapping radial earth washes!
      for(let i=0;i<tr.points.length;i++){
        const [px,pz]=tr.points[i];
        wash(px,pz,half*1.42,['#9f8d66','#998a6258','#998a6200'],.36);
      }
      continue;
    }
    const outer=buildNoisyRibbon(tr.points,half+.62,.42,idx*1.7,X,Z);
    fillRibbon(c,outer.L,outer.R,stock==='altar'?'#64566255':stock==='village'?'#9c886666':'#8d805c5c');
    const inner=buildNoisyRibbon(tr.points,half,.28,idx*1.7+.6,X,Z);
    fillRibbon(c,inner.L,inner.R,stock==='altar'?'#6a5d68cc':stock==='village'?'#a89578dd':'#b69d79d8');
    if(stock==='cart'){
      const core=buildNoisyRibbon(tr.points,half*.66,.22,idx*1.7+1.2,X,Z);
      fillRibbon(c,core.L,core.R,'#c7ae8788');
    }
  }

  // Organic village plazas & landmark clearings
  const clearings=[
    [0,68,5.4,'village'],[0,45,6.8,'village'],[-26,57,5.2,'village'],[24,50,5.2,'village'],
    [-57,20,5.4,'cart'],[-62,41,4.6,'cart'],[-56,-20,4.8,'cart'],[-20,-12,5.6,'pine'],
    [-2,-4,5.4,'pine'],[28,11,5.6,'cart'],[52,-16,6.0,'cart'],[-2,-58,8.5,'altar'],[52,-56,5.6,'altar'],
  ];
  for(const [cx,cz,r,kind] of clearings){
    wash(cx,cz,r*1.15,kind==='village'?['#bfa986','#b29d7a88','#b29d7a00']:kind==='altar'?['#756774','#695d6a66','#695d6a00']:['#ae9977','#a28f6c66','#a28f6c00'],.78);
    if(kind==='village'||kind==='altar'){
      const slabs=kind==='altar'?['#84777f','#968386','#7d737d','#998684']:['#d4be9a','#c8b596','#dac8a8','#cbb799'];
      for(let ring=1;ring<=4;ring++){
        const rad=ring*(r*.22),count=Math.floor(ring*9);
        for(let k=0;k<count;k++){
          if(ring===4&&random()<.38)continue;
          const a=k/count*Math.PI*2+random()*.2;
          tile(X(cx+Math.cos(a)*rad),Z(cz+Math.sin(a)*rad),(.62+random()*.42)*sx,(.48+random()*.32)*sx,slabs[Math.floor(random()*4)],a+Math.PI*.5+(random()-.5)*.25);
        }
      }
    }
  }

  // Pass 2B: Surface detail along curved roads (organic slabs / curved ruts / pine needles / crimson altar veins)
  for(const [idx,tr] of trails.entries()){
    if(tr.id===weir.id)continue;
    const pts=tr.points,half=tr.width*.5;
    for(let i=1;i<pts.length;i++){
      const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(len<.05)continue;
      const ang=Math.atan2(dz,dx),nx=-dz/len,nz=dx/len;
      const stock=roadStock(tr.id,(az+bz)*.5);

      if(stock==='village'||stock==='altar'){
        const altar=stock==='altar';
        const slabs=altar?['#867980','#988587','#827882','#9c8886']:['#d4bc97','#c8b496','#dac8a7','#cbb79a'];
        const rows=altar?3:4,step=altar?.95:.78;
        for(let d=.2;d<len;d+=step){
          const mx=ax+dx*d/len,mz=az+dz*d/len;
          for(let r=0;r<rows;r++){
            const frac=(r+.5)/rows-.5;
            // Outer stone rows naturally fade & thin out into grass!
            if(Math.abs(frac)>.34&&random()<.32)continue;
            const lat=frac*tr.width*.88+(random()-.5)*.22;
            const px=mx+nx*lat,pz=mz+nz*lat;
            tile(X(px),Z(pz),(.56+random()*.44)*sx,(.44+random()*.28)*sx,slabs[Math.floor(random()*4)],ang+(random()-.5)*.22);
          }
        }
        if(altar){
          // Pulsing crimson root veins hugging the broken altar stone border
          for(const side of [-1,1]){
            c.beginPath();
            for(let s=0;s<=4;s++){
              const t=s/4,lat=side*(half*.62+.20*Math.sin((i+t)*1.8));
              const vx=X(ax+dx*t+nx*lat),vz=Z(az+dz*t+nz*lat);
              s?c.lineTo(vx,vz):c.moveTo(vx,vz);
            }
            c.strokeStyle='#9d4244';c.lineWidth=.08*sx;c.lineCap='round';c.stroke();
          }
        }
      }else if(stock==='cart'){
        // Curved organic dual wheel ruts + scattered roadside pebbles
        for(const side of [-1,1]){
          const rut=side*(.66+.08*Math.sin(i*.9+idx));
          c.beginPath();
          c.moveTo(X(ax+nx*rut),Z(az+nz*rut));
          c.lineTo(X(bx+nx*rut),Z(bz+nz*rut));
          c.strokeStyle='#886d5488';c.lineWidth=.22*sx;c.lineCap='round';c.stroke();
          c.strokeStyle='#6e594866';c.lineWidth=.08*sx;c.stroke();
          if(random()<.72){
            const pm=side*(half*.82+random()*.48),t=random();
            tile(X(ax+dx*t+nx*pm),Z(az+dz*t+nz*pm),(.15+random()*.22)*sx,(.12+random()*.16)*sx,random()<.5?'#aea28c':'#9a8f7b',random()*6.28);
          }
        }
      }else{
        // Pine needles & fallen leaves sprinkled organically
        const count=Math.ceil(len*tr.width*2.6);
        for(let k=0;k<count;k++){
          const t=random(),lat=(random()-.5)*tr.width*1.15;
          const px=X(ax+dx*t+nx*lat),pz=Z(az+dz*t+nz*lat),a=random()*Math.PI;
          c.strokeStyle=k%3?'#70654a88':'#b79f7099';c.lineWidth=.032*sx;
          c.beginPath();c.moveTo(px-Math.cos(a)*.14*sx,pz-Math.sin(a)*.14*sx);c.lineTo(px+Math.cos(a)*.14*sx,pz+Math.sin(a)*.14*sx);c.stroke();
          if(k%6===0){
            c.save();c.translate(px,pz);c.rotate(a);
            c.fillStyle=k%2?'#ab7d4e99':'#847a5299';c.beginPath();c.ellipse(0,0,.13*sx,.055*sx,0,0,Math.PI*2);c.fill();c.restore();
          }
        }
      }

      // Grass/moss tufts naturally encroaching road shoulders
      for(let s=0;s<2;s++){
        const side=s?1:-1,t=random(),margin=half*.88+random()*.42;
        const gx=ax+dx*t+nx*side*margin,gz=az+dz*t+nz*side*margin;
        wash(gx,gz,.24+random()*.38,villageArea(gx,gz)?['#8d985f','#959e6755','#959e6700']:['#6b825d','#73876455','#73876400'],.52);
      }
    }
  }

  // 3. Natural Wet Mud / Sand / Pebble Riverbanks along BOTH continuous curving channels!
  for(const [ci,ch] of riverChannels.entries()){
    const bankOuter=buildNoisyRibbon(ch.points,2.15,.65,ci*3.1,X,Z);
    fillRibbon(c,bankOuter.L,bankOuter.R,'#8f856280');
    const bankSand=buildNoisyRibbon(ch.points,1.10,.48,ci*3.1+.8,X,Z);
    fillRibbon(c,bankSand.L,bankSand.R,'#b59f79c4');
    const bed=buildNoisyRibbon(ch.points,-.15,.32,ci*3.1+1.5,X,Z);
    fillRibbon(c,bed.L,bed.R,'#52726f');
    const deep=buildNoisyRibbon(ch.points,-1.15,.22,ci*3.1+2.1,X,Z);
    fillRibbon(c,deep.L,deep.R,'#39575a');
    // Scatter wet pebbles along both banks
    for(let i=0;i<ch.points.length;i++){
      const p=ch.points[i];
      if(p[0]<C_MIN_X-3||p[0]>C_MAX_X+3||p[1]<C_MIN_Z-3||p[1]>C_MAX_Z+3)continue;
      const prev=ch.points[Math.max(0,i-1)],next=ch.points[Math.min(ch.points.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
      for(const side of [-1,1]){
        if(random()<.35)continue;
        const off=p[2]+.3+random()*1.4;
        tile(X(p[0]+nx*side*off),Z(p[1]+nz*side*off),(.22+random()*.32)*sx,(.16+random()*.22)*sx,random()<.5?'#9e9581':'#817b6d',random()*6.28);
      }
    }
  }

  // 4. Fine storybook paper grain & botanical micro-flecks
  const pigment=randomSource(76738);
  for(let i=0;i<85000;i++) {
    const x=pigment()*cv.width,y=pigment()*cv.height,w=pigment()*2.1+.4;
    c.fillStyle=i%3?'#2e382324':'#f2d8a83c';
    c.fillRect(x,y,w,pigment()*1.5+.3);
  }
  for(let i=0;i<C_W*C_D*.40;i++){
    const x=pigment()*C_W+C_MIN_X,z=pigment()*C_D+C_MIN_Z;
    if(trailDistance(x,z)<1.55||waterSDF(x,z)<1.2)continue;
    const grass=villageArea(x,z)?['#475e4858','#dfb86e82','#a46c4b7d']:['#42635c85','#d4ab6e88','#97634e8c'];
    c.save();c.translate(X(x),Z(z));c.rotate(pigment()*6.28);
    c.strokeStyle=grass[i%3];c.fillStyle=grass[i%3];c.lineWidth=1.05;
    if(i%8===0){
      c.beginPath();c.moveTo(-3.6,0);c.quadraticCurveTo(-1.8,-2.8,4.6,-1.8);c.quadraticCurveTo(.8,1.8,-3.6,0);c.fill();
    }else if(i%5===0){
      c.beginPath();c.moveTo(0,0);c.lineTo(1,-4.5);c.moveTo(0,0);c.lineTo(-2.8,-2.8);c.stroke();
    }else c.fillRect(0,0,pigment()*2.0+1,pigment()+1);
    c.restore();
  }

  const tex=new T.CanvasTexture(cv);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}

// High-resolution core terrain mesh (flat & smooth!)
function landMesh() {
  const segX=Math.ceil(C_W),segZ=Math.ceil(C_D);
  const g=new T.PlaneGeometry(C_W,C_D,segX,segZ);
  g.rotateX(-Math.PI/2);
  g.translate((C_MIN_X+C_MAX_X)/2,0,(C_MIN_Z+C_MAX_Z)/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++) p.setY(i,heightAt(p.getX(i),p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

// 360-degree seamless outer countryside skirt extending far beyond MAP so ZERO black edges ever appear!
function buildOuterSkirt(scene){
  const skirtW=520,skirtD=500;
  const g=new T.PlaneGeometry(skirtW,skirtD,96,92);
  g.rotateX(-Math.PI/2);
  g.translate(mapCenter[0],0,mapCenter[1]);
  const p=g.attributes.position;
  const colors=new Float32Array(p.count*3);
  const col=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    // Keep slightly below core inside C_MIN..C_MAX to avoid z-fighting; stitch smoothly outside!
    const dx=Math.max(0,C_MIN_X-x,x-C_MAX_X);
    const dz=Math.max(0,C_MIN_Z-z,z-C_MAX_Z);
    const outsideDist=Math.hypot(dx,dz);
    const baseY=outsideDist<0.1?heightAt(x,z)-.18:heightAt(x,z);
    // Gentle rolling countryside hills far outside playable valley
    const farRoll=outsideDist>14?Math.min(7.5,(outsideDist-14)*.075)*(.5+.5*Math.sin(x*.032+z*.028)*Math.cos(x*.021-z*.036)):0;
    const wDist=waterSDF(x,z);
    const riverCarve=wDist<2.5?1-T.MathUtils.smoothstep(wDist,-1.2,2.5):0;
    p.setY(i,baseY+farRoll*(1-riverCarve)-riverCarve*.6);

    // Rich storybook biome coloring (warm south pasture, sage mid-woodland, cool mossy north foothills)
    const northT=T.MathUtils.smoothstep(z,80,-120);
    col.set('#96a36b').lerp(new T.Color('#5f785c'),northT);
    const patch=.5+.5*Math.sin(x*.055-z*.042)*Math.cos(x*.031+z*.063);
    col.lerp(new T.Color(z>20?'#b5aa74':'#4a6856'),patch*.26);
    if(riverCarve>.08)col.lerp(new T.Color('#a39372'),riverCarve*.65);
    colors[i*3]=col.r;colors[i*3+1]=col.g;colors[i*3+2]=col.b;
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  g.computeVertexNormals();
  const mat=createPaperMaterial({});
  const mesh=new T.Mesh(g,mat);
  mesh.receiveShadow=true;
  scene.add(mesh);
  return mesh;
}

// Curved organic river ribbon mesh with true bank UV.x (0..1 across width) & along-flow UV.y
function buildRiverRibbon(points,waterY){
  const positions=[],uvs=[],indices=[];
  let dist=0;
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(i>0)dist+=Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]);
    const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;
    const nx=-dz/len,nz=dx/len;
    // Extend slightly into sloped sandy bank so alpha feathering blends seamlessly!
    const hw=p[2]+.95;
    const wobble=.35*Math.sin(p[0]*.33+p[1]*.27);
    const lx=p[0]+nx*(hw+wobble),lz=p[1]+nz*(hw+wobble);
    const rx=p[0]-nx*(hw-wobble*.8),rz=p[1]-nz*(hw-wobble*.8);
    positions.push(lx,waterY,lz, rx,waterY,rz);
    uvs.push(0,dist, 1,dist);
    if(i<points.length-1){
      const base=i*2;
      indices.push(base,base+2,base+1, base+1,base+2,base+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const waterVertex=/* glsl */`
varying vec3 wp;
varying vec2 vUv;
void main(){
  vUv=uv;
  wp=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const waterFragment=/* glsl */`
varying vec3 wp;
varying vec2 vUv;
uniform float time,moon;
void main(){
  // True bank proximity from ribbon UV.x (0 at edges, 0.5 at channel center)
  float bank=min(vUv.x,1.-vUv.x)*2.;
  float edgeNoise=.06*sin(vUv.y*1.45+wp.x*.55)+.04*cos(vUv.y*2.7-wp.z*.48);
  float shoreMask=smoothstep(.02,.24,bank+edgeNoise);
  if(shoreMask<.01)discard;

  // Curved downstream flow following UV.y!
  float flow=vUv.y*.72+sin(vUv.x*8.5+vUv.y*.35)*.38-time*1.05;
  float waves=sin(flow*5.4)*.48+.52;
  float ripple=sin(vUv.y*3.2-time*1.35+sin(vUv.x*9.4)*.9)*sin(vUv.x*11.+vUv.y*.9);

  // Organic foam hugging curved banks + subtle center flow glints
  float bankFoam=(1.-smoothstep(.12,.34,bank+edgeNoise))*smoothstep(.15,.72,sin(vUv.y*2.4-time*.75+wp.x*.8)*.5+.5);
  float crestFoam=smoothstep(.88,.99,waves)*smoothstep(.35,.82,ripple)*.55;
  float foam=clamp(bankFoam*.65+crestFoam,0.,1.);

  // Shallow bank teal -> deeper river slate-teal
  vec3 shallowCol=vec3(.25,.48,.46);
  vec3 deepCol=mix(vec3(.07,.20,.23),vec3(.16,.32,.31),waves*.58);
  vec3 dye=mix(shallowCol,deepCol,smoothstep(.15,.72,bank));
  dye=mix(dye,vec3(.72,.86,.79),foam*.62);

  vec3 nightTint=dye*vec3(.62,.74,1.08);
  float alpha=mix(.52,.90,smoothstep(.12,.55,bank))*shoreMask;
  gl_FragColor=vec4(mix(dye,nightTint,moon*.60),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function addTrailFurniture(parts){
  for(const [x,z] of campfires){
    const y=heightAt(x,z);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      parts.push(stone(.22,.15,.18,i%2?'#8e8276':'#776e69',x+.55*Math.cos(a),y+.09,z+.48*Math.sin(a)));
    }
    parts.push(box(.88,.13,.19,'#574438',x,y+.12,z,0,.58),box(.72,.13,.18,'#694434',x,y+.22,z,0,-.56),
      stone(.30,.09,.25,'#dd7745',x,y+.24,z));
  }
  const {x:wx,z:wz}=sites.wolfCrag,wy=heightAt(wx,wz);
  parts.push(stone(.42,.65,.46,'#89817a',wx-.92,wy+.54,wz-.43),stone(.36,.61,.44,'#7d7772',wx+.98,wy+.51,wz-.44),
    box(2.48,.27,.84,'#a39683',wx,wy+1.13,wz-.51,0,.04,-.045));

  for(const s of cover){
    const x=(s.ax+s.bx)/2,z=(s.az+s.bz)/2,angle=Math.atan2(s.az-s.bz,s.bx-s.ax);
    const h=s.height,y=heightAt(x,z);
    let stones;
    if(s.cover==='log'){
      stones=[stone(1.18,h*.49,.42,'#745741',0,h*.45,0),stone(.78,.13,.35,'#899465',-.13,h*.9,0),
        beam([-.9,h*.48,.34],[.78,h*.51,.36],.055,'#aa8b65'),beam([-.55,.63,0],[-.79,h,.12],.17,'#74563f')];
    }else if(s.cover==='wall'){
      stones=[box(2.26,.50,.80,'#756e68',0,.25,0),box(.98,.49,.72,'#948b7e',-.58,.74,0),
        box(1.10,.48,.77,'#8b8076',.53,.72,0),box(1.29,.27,.72,'#a39c7f',-.35,1.08,-.02,0,0,.04)];
    }else{
      stones=[stone(.82,h*.39,.46,'#877f73',-.32,h*.32,0),stone(.54,h*.55,.45,'#9a9382',.48,h*.48,0,0,0,-.09),
        stone(.48,.13,.36,'#86916a',.43,h*.93,.02)];
    }
    parts.push(place(merge(stones),x,y,z,angle));
  }

  // V3 Perpendicular Fish Weir (wooden weir dam + stepping log tops crossing straight across river!)
  for(let i=1;i<weir.points.length;i++){
    const [ax,az]=weir.points[i-1],[bx,bz]=weir.points[i];
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),count=Math.ceil(len/.92);
    for(let j=0;j<count;j++){
      const t=(j+.5)/count,x=ax+dx*t,z=az+dz*t;
      const p=weirAt(x,z),top=p?weirFoot(p.along):.06;
      const end=[[-.68,-.34],[-.42,-.46],[.48,-.42],[.70,-.20],[.64,.27],[.32,.41],[-.53,.42],[-.74,.13]];
      const angle=Math.atan2(dx,dz)+.09*Math.sin(j);
      parts.push(place(card(end,j%3?'#927251':'#a18059',1.38,0,-1.38,0,-Math.PI/2),x,top,z,angle));
      const grain=merge([beam([-.44,.009,-.20],[.08,.009,-.24],.018,'#b18c64',.012),
        beam([.08,.009,-.24],[.42,.009,-.12],.018,'#b18c64',.012),
        beam([.52,.012,.17],[.21,.012,.08],.025,'#694f39',.012)]);
      parts.push(place(grain,x,top,z,angle));
      // Downstream fish-weir wooden wicker stakes
      if(j%2===0)parts.push(beam([x-dz/len*1.08,-1.0,z+dx/len*1.08],[x-dz/len*1.16,top+.26,z+dx/len*1.16],.12,'#6e543c'));
    }
  }
}

function waterProps(scene,paper){
  const hullSide=[[-1.63,.47],[-1.38,.04],[.94,0],[1.39,.19],[1.57,.52],[.83,.30],[-.94,.27]];
  const boat=merge([
    card(hullSide,'#715544',.09,0,0,-.39),card(hullSide,'#967352',.09,0,0,.32),
    box(2.37,.1,.68,'#6d5341',-.1,.05,0),box(.26,.08,.72,'#bc976b',.72,.27,0),
    box(1.24,.09,.52,'#555760',-.28,.55,-.18,-.65),box(1.24,.08,.47,'#64636a',-.28,.56,.17,.65),
    beam([.37,.25,-.31],[.37,.74,0],.055,'#bc9d74'),beam([.37,.74,0],[.37,.27,.32],.055,'#bc9d74'),
    beam([.65,.31,-.54],[1.28,.35,.65],.057,'#b08b62'),
  ]);
  const leaf=[[-.33,.02],[-.24,.22],[.02,.28],[.27,.15],[.30,-.07],[.12,-.26],[-.16,-.24],[-.29,-.11],[-.04,-.01]];
  const pads=merge([card(leaf,'#84965c',.021,-.17,0,0,-Math.PI/2),card(leaf,'#677e52',.023,.23,.015,.20,-Math.PI/2,0,1.8),
    stone(.07,.07,.07,'#e7c8a8',.2,.06,.22)]);
  const waterY=-.30;
  const boats=[{x:streamCenter(63),z:63,y:waterY,a:1.42},{x:-47.5,z:36.2,y:waterY,a:.35}];
  const lilies=[];
  const rand=randomSource(441);
  for(const ch of riverChannels){
    for(let i=4;i<ch.points.length-4;i+=3){
      const [rx,rz,rw]=ch.points[i];
      if(rx<MAP.minX-6||rx>MAP.maxX+6||rz<MAP.minZ-6||rz>MAP.maxZ+6)continue;
      if(fixedDecks.some(d=>Math.hypot(rx-(d.from[0]+d.to[0])*.5,rz-(d.from[1]+d.to[1])*.5)<4.5))continue;
      if(weirAt(rx,rz))continue;
      const off=(i%2?1:-1)*(rw*.52);
      lilies.push({x:rx+off*.7,z:rz+(rand()-.5)*1.2,y:waterY+.01,a:rand()*6.28});
    }
  }
  const batches=[[boat,boats],[pads,lilies]].map(([g,rows])=>{
    const mesh=new T.InstancedMesh(g,paper,rows.length);mesh.castShadow=true;mesh.frustumCulled=false;scene.add(mesh);
    return {mesh,rows};
  });
  const transform=new T.Object3D();
  return time=>{
    for(const {mesh,rows} of batches){
      rows.forEach(({x,z,y,a},i)=>{
        const phase=time*1.64+a;
        transform.position.set(x+.037*Math.cos(phase),y+.025+.032*Math.sin(phase),z);
        transform.rotation.set(.046*Math.sin(phase*.71),a,.034*Math.cos(phase),'YXZ');transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

export function buildTerrain(scene,paper) {
  const groundMaterial=createPaperMaterial({map:groundPrint()});
  const applyStock=groundMaterial.onBeforeCompile;
  groundMaterial.customProgramCacheKey=()=> 'land-stocks-v3';
  const rootPulse={value:0};
  groundMaterial.onBeforeCompile=shader=>{
    applyStock(shader);
    shader.uniforms.rootPulse=rootPulse;
    shader.vertexShader='varying vec3 pagePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npagePoint=position;');
    shader.fragmentShader='uniform float rootPulse; varying vec3 pagePoint;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float redInk=smoothstep(.04,.19,diffuseColor.r-2.0*diffuseColor.g)*smoothstep(45.,52.,-pagePoint.z);
      totalEmissiveRadiance+=vec3(.33,.023,.017)*redInk*(.52+.48*sin(rootPulse*3.1+pagePoint.x*.43));`);
  };
  const page=new T.Mesh(landMesh(),groundMaterial);page.receiveShadow=true;scene.add(page);
  // Seamless 360-degree outer countryside ground skirt (NO black void!)
  buildOuterSkirt(scene);

  const furniture=[];
  addTrailFurniture(furniture);
  const trailProps=new T.Mesh(merge(furniture),paper);
  trailProps.castShadow=true;trailProps.receiveShadow=true;scene.add(trailProps);

  // Continuous curved Y-watershed water meshes (extend cleanly into outer countryside!)
  const water=new T.ShaderMaterial({vertexShader:waterVertex,fragmentShader:waterFragment,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},moon:{value:0}}});
  const waterY=-.30;
  for(const ch of riverChannels){
    const riverMesh=new T.Mesh(buildRiverRibbon(ch.points,waterY),water);
    riverMesh.renderOrder=2;
    scene.add(riverMesh);
  }

  // Dedicated organic tidal swell disc at the Tidal Shoal bend (-64, -1) for clear 75s flood/ebb feedback
  const tideGeo=new T.CircleGeometry(8.5,28).rotateX(-Math.PI/2);
  tideGeo.scale(1.35,1,.88);
  const marshWater=new T.Mesh(tideGeo,water);
  marshWater.position.set(marsh.fordX,-0.42,-1);
  marshWater.renderOrder=3;
  scene.add(marshWater);

  const floatProps=waterProps(scene,paper);

  // Natural reeds clustered along BOTH curving riverbanks (never on trails or bridges!)
  const rand=randomSource(781);
  const reedGeometry=merge([beam([0,0,0],[.09,1,.09],.031,'#ffffff'),
    card([[-.052,0],[-.1,.33],[.21,.72],[.16,.21],[.05,-.035]],'#ffffff',.027,0,.06,0,0,.42,.26),
    stone(.053,.095,.049,'#997854',.09,.95,.09)]);
  const stems=[];
  for(const ch of riverChannels){
    for(let i=2;i<ch.points.length-2;i++){
      const p=ch.points[i];
      if(p[0]<MAP.minX-12||p[0]>MAP.maxX+12||p[1]<MAP.minZ-12||p[1]>MAP.maxZ+12)continue;
      const prev=ch.points[i-1],next=ch.points[i+1];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
      for(const side of [-1,1]){
        if(rand()<.38)continue;
        const off=p[2]+.18+rand()*.75;
        const rx=p[0]+nx*side*off,rz=p[1]+nz*side*off;
        if(trailDistance(rx,rz)<2.2)continue;
        stems.push({x:rx,z:rz,y:Math.max(-.25,heightAt(rx,rz))-.08,h:.65+rand()*.72,angle:rand()*Math.PI,rank:rand()});
      }
    }
  }
  const reeds=new T.InstancedMesh(reedGeometry,paper,Math.max(1,stems.length));
  stems.forEach((_,i)=>reeds.setColorAt(i,new T.Color(['#9c8b59','#837a50','#b19a64'][i%3])));
  reeds.count=stems.length;reeds.frustumCulled=false;reeds.castShadow=true;scene.add(reeds);
  const reedTransform=new T.Object3D();

  // Tidal stepping stones crossing Main River perpendicularly at marsh.fordX (-64, z = -6.5 .. 4.5)
  const steps=[];
  for(let z=-6.6;z<=4.6;z+=.68){
    for(const dx of [-.68,.68]){
      const x=marsh.fordX+dx+(rand()-.5)*.16;
      steps.push(stone(1.06,.18,.68,'#937b6c',x,fordSurface(x,z)-.06,z,0,rand()*6.28));
    }
  }
  const ford=new T.Mesh(merge(steps),paper);scene.add(ford);

  return {
    get count(){return reeds.count;},
    groundMaterial,
    update(run,time,night,player,folding=bookVision.folding) {
      rootPulse.value=time;
      floatProps(time);
      stems.forEach((s,i)=>{
        const growth=plantGrowth(s.rank,bookVision.vegDensity,2);
        const distanceFold=folding?foldFraction(Math.hypot(s.x-player.x,s.z-player.z)):0;
        const fold=Math.max(distanceFold,1-growth);
        reedTransform.position.set(s.x,s.y,s.z);
        reedTransform.rotation.set(fold*Math.PI/2,s.angle,.041*paperWind(time,s.x,s.z)*(1-fold),'YXZ');
        reedTransform.scale.set(bookVision.cardSlim*growth,s.h*bookVision.bushHeightScale*growth,bookVision.cardSlim);
        reedTransform.updateMatrix();
        reeds.setMatrixAt(i,reedTransform.matrix);
      });
      reeds.instanceMatrix.needsUpdate=true;
      water.uniforms.time.value=time;
      water.uniforms.moon.value=night;
      marshWater.position.y=tideWaterHeight(run);
    },
  };
}
