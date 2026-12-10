import * as T from 'three';
import { texture } from './paper-render.js';
import { loadJSON } from '../core/assets.js';
import { randomSource } from './weald-terrain.js';
import { bookVision, foldFraction } from '../core/book-vision.js';
import { MAP,mapWidth,mapDepth,marsh,river,tideWaterHeight,sites,campfires,landmarks,trails, heightAt, surfaceHeight, rainRoof, isRiver, millGap } from '../core/weald-map.js';

const rainTileSize=6;
const rainHeight=5.6;
const rainFall=.85;
const rainWindX=1.16, rainWindZ=.56;

function createRainField(){
  const rand=randomSource(5297);
  const minColumn=Math.floor(MAP.minX/rainTileSize)-2;
  const minRow=Math.floor(MAP.minZ/rainTileSize)-2;
  const columns=Math.ceil(MAP.maxX/rainTileSize)-minColumn+2;
  const rows=Math.ceil(MAP.maxZ/rainTileSize)-minRow+2;
  const tiles=Array.from({length:rows},(_,row)=>Array.from({length:columns},(_,column)=>
    Array.from({length:6},()=>{
      const x=(minColumn+column+rand())*rainTileSize;
      const z=(minRow+row+rand())*rainTileSize;
      return {x,z,phase:rand(),rate:.57+rand()*.35,tone:.58+rand()*.31};
    })));
  return {tiles,minColumn,minRow,columns,rows};
}

function atlas() {
  const cv=document.createElement('canvas'); cv.width=640; cv.height=128;
  const c=cv.getContext('2d');
  const shapes=[
    [[6,79],[30,26],[55,14],[57,51],[114,69],[70,73],[47,106],[51,74]],
    [[25,70],[11,36],[31,21],[45,39],[64,56],[87,27],[110,26],[121,43],[108,75],[67,92],[61,103],[46,87]],
    [[30,106],[20,70],[34,33],[77,15],[101,40],[88,79],[72,92],[62,114]],
    [[50,116],[27,91],[34,57],[70,18],[68,52],[94,66],[96,92],[77,113]],
    [[15,88],[23,52],[37,41],[34,26],[52,14],[90,22],[107,51],[98,82],[62,106],[56,87]],
  ];
  shapes.forEach((points,i)=>{
    c.save(); c.translate(i*128,0); c.beginPath();
    points.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y)); c.closePath();
    c.fillStyle='#fff8da'; c.fill(); c.strokeStyle='#fff0ce'; c.lineWidth=4; c.stroke(); c.clip();
    const g=c.createLinearGradient(0,20,100,110); g.addColorStop(0,'#ffffff');g.addColorStop(.49,'#c9c1ae');g.addColorStop(.51,'#fff');g.addColorStop(1,'#7d7473');
    c.fillStyle=g;c.fillRect(0,0,128,128);
    c.strokeStyle='#e8dcca';c.beginPath();c.moveTo(57,30);c.lineTo(57,96);c.stroke();
    if(i===2) {c.strokeStyle='#534150';c.lineWidth=5;c.beginPath();c.moveTo(43,74);c.lineTo(49,49);c.lineTo(70,66);c.lineTo(76,39);c.stroke();}
    if(i===4) {
      c.beginPath();
      for(let j=0;j<47;j++){
        const a=j*.15,r=3+j*.68,x=58+Math.cos(a)*r,y=60+Math.sin(a)*r;
        if(j===0)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.strokeStyle='#b59a7bbb';c.lineWidth=2.9;c.stroke();
    }
    c.restore();
  });
  return new T.CanvasTexture(cv);
}

const vertex=/* glsl */`
attribute vec4 lifeData;
attribute vec3 lifeColor;
varying vec2 texCoord;
varying vec4 style;
varying vec3 color;
void main(){
  texCoord=uv; style=lifeData; color=lifeColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
}`;

function bellFrightens(run,bird){
  for(const ring of run.noiseRings)if(ring.radius===16&&Math.hypot(bird.x-ring.x,bird.z-ring.z)<16)return true;
  return false;
}

export async function createLife(scene,chimneys) {
  const [art,fxMeta]=await Promise.all([loadJSON('textures/art/atlas.json'),loadJSON('textures/art/witcher_fx.json')]);
  const fxArt=texture('textures/art/witcher_fx.png',true);
  const fxUV=['fx_crow_flap_a','fx_crow_flap_b','fx_rain_ring'].map(key=>{
    const {x,y,w,h}=fxMeta.frames[key],[W,H]=fxMeta.size;
    return new T.Vector4(x/W,1-(y+h)/H,w/W,h/H);
  });
  const printed=texture('textures/art/atlas.webp',true);
  const spriteUV=['bird_fly_0','butterfly_0','smoke_0','smoke_1','smoke_2','bird_fly_1','bird_fly_2'].map(key=>{
    const [x,y,w,h]=art.sprites[key].rect;return new T.Vector4(x/4096,1-(y+h)/4096,w/4096,h/4096);
  });
  const rand=randomSource(1121), transform=new T.Object3D();
  function batch(n,fragment,transparent=false) {
    const geometry=new T.PlaneGeometry(1,1);
    const data=new T.InstancedBufferAttribute(new Float32Array(n*4),4);
    const color=new T.InstancedBufferAttribute(new Float32Array(n*3),3);
    geometry.setAttribute('lifeData',data);
    geometry.setAttribute('lifeColor',color);
    const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,transparent,depthWrite:!transparent,
      uniforms:{atlas:{value:atlas()},printed:{value:printed},spriteUV:{value:spriteUV},fxArt:{value:fxArt},fxUV:{value:fxUV}},blending:T.NormalBlending});
    const mesh=new T.InstancedMesh(geometry,material,n);
    mesh.count=0; mesh.frustumCulled=false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return {mesh,data,color};
  }
  const bits=batch(370,/* glsl */`
    varying vec2 texCoord;
    varying vec4 style;
    varying vec3 color;
    uniform sampler2D atlas,printed;
    uniform vec4 spriteUV[7],fxUV[3];uniform sampler2D fxArt;
    void main(){
      int sprite=int(floor(style.x+.5));
      vec4 art=texture2D(atlas,vec2((texCoord.x*.97+.015+style.x)/5.,texCoord.y));
      vec3 pigment=color*mix(.48,1.14,art.r);
      if(sprite<2 || sprite>3){
        vec4 rect=spriteUV[sprite];art=texture2D(printed,rect.xy+texCoord*rect.zw);
        pigment=art.rgb*(sprite==1?vec3(.55,1.,1.25):vec3(1.));
      }
      if(sprite>=5){
        vec4 r=fxUV[sprite-5];art=texture2D(fxArt,r.xy+texCoord*r.zw);pigment=art.rgb;
      }
      if(art.a*style.y<.32)discard;
      gl_FragColor=vec4(pigment*(1.+style.z),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  const soft=batch(390,/* glsl */`
    uniform sampler2D fxArt;uniform vec4 fxUV[3];
    varying vec2 texCoord;
    varying vec4 style;
    varying vec3 color;
    void main(){
      vec2 p=texCoord*2.-1.;
      float n=sin(p.x*12.+p.y*7.+style.x)*.09+cos(p.x*7.-p.y*9.+style.x)*.11;
      float a=pow(max(0.,1.-dot(p,p)+n),1.65)*style.y;
      if(style.z>.5) {
        float side=abs(p.x+.21*p.y);
        a=pow(max(0.,1.-side),3.4)*(1.-smoothstep(.35,1.,abs(p.y)))*style.y;
      }
      if(style.z>1.5) {
        float ring=length(p);
        a=(1.-smoothstep(.012,.095,abs(ring-.72)))*(1.-smoothstep(.8,1.,ring))*style.y;
      }
      if(style.z>3.5){
        vec4 rect=fxUV[2];a=texture2D(fxArt,rect.xy+texCoord*rect.zw).a*style.y;
      }else if(style.z>2.5) a=pow(max(0.,1.-dot(p,p)),2.)*style.y;
      if(a<.012) discard;
      gl_FragColor=vec4(color,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,true);
  soft.mesh.renderOrder=6;
  const paints=['#33303b','#89c8d4','#a07957','#7dddd6','#dbc0a3','#607b79','#342e46','#c59e57'].map(p=>new T.Color(p));
  function put(batch,x,y,z,w,h,rx,ry,rz,type,alpha,color,glow=0) {
    if(batch.mesh.count>=batch.data.count)return;
    const i=batch.mesh.count++;
    transform.position.set(x,y,z); transform.rotation.set(rx,ry,rz); transform.scale.set(w,h,1);
    transform.updateMatrix(); batch.mesh.setMatrixAt(i,transform.matrix);
    batch.data.setXYZW(i,type,alpha,glow,0); batch.color.setXYZ(i,color.r,color.g,color.b);
  }
  const area=mapWidth*mapDepth;
  const sample=()=>[MAP.minX+rand()*mapWidth,MAP.minZ+rand()*mapDepth];
  const leaves=Array.from({length:Math.ceil(area/93)},()=>[...sample(),rand()*7,rand()*7,.18+rand()*.22]);
  const fog=Array.from({length:Math.ceil(area/205)},()=>[...sample(),rand()*6,3.7+rand()*8,2+rand()*3]);
  const blue=trails.find(t=>t.id==='hidden-entrance').points.slice(1).concat(trails.find(t=>t.id==='hidden').points);
  const flocks=landmarks.map(({x,z})=>({x,z,at:-9,ready:0,angle:0}));
  const ember=new T.Color('#fba751'),palePaper=new T.Color('#f8e8cf');
  const bubbles=Array.from({length:48},(_,i)=>({
    x:marsh.fordX+(i%2?1:-1)*(1.68+rand()*1.48),z:-1+(rand()-.5)*10.5,
    phase:rand(),rate:.7+rand()*.86,size:.40+.36*rand(),
  }));
  const {tiles,minColumn,minRow,columns,rows}=createRainField();
  const rainUp=new T.Vector3(rainWindX,rainHeight,rainWindZ).normalize();
  const rainRight=new T.Vector3(), rainNormal=new T.Vector3(), viewDirection=new T.Vector3();
  const rainBasis=new T.Matrix4(), rainRotation=new T.Euler();
  let lastRun=null;
  const rainTint=new T.Color('#b3c5d4');

  function drawRain(run,time,strength,focus,cameraPosition){
    viewDirection.subVectors(cameraPosition,focus);
    rainRight.crossVectors(rainUp,viewDirection).normalize();
    rainNormal.crossVectors(rainRight,rainUp);
    rainBasis.makeBasis(rainRight,rainUp,rainNormal);
    rainRotation.setFromRotationMatrix(rainBasis);
    const radius=T.MathUtils.clamp(viewDirection.length()*.72+6,14,24);
    const firstColumn=Math.max(0,Math.floor((focus.x-radius)/rainTileSize)-minColumn);
    const lastColumn=Math.min(columns-1,Math.floor((focus.x+radius)/rainTileSize)-minColumn);
    const firstRow=Math.max(0,Math.floor((focus.z-radius)/rainTileSize)-minRow);
    const lastRow=Math.min(rows-1,Math.floor((focus.z+radius)/rainTileSize)-minRow);
    const tide=tideWaterHeight(run);
    for(let row=firstRow;row<=lastRow;row++){
      for(let column=firstColumn;column<=lastColumn;column++){
        for(const drop of tiles[row][column]){
          const {x,z,phase,rate,tone}=drop;
          const edge=1-T.MathUtils.smoothstep(Math.hypot(x-focus.x,z-focus.z),radius*.70,radius);
          if(edge<=0)continue;
          const age=(phase+time*rate)%1;
          let landing=surfaceHeight(x,z,run);
          if(millGap(x,z))landing=Math.max(landing,tide);
          else if(isRiver(x,z))landing=Math.max(landing,-.30);
          if(age<rainFall){
            const heightShare=1-age/rainFall;
            const dropX=x+rainWindX*heightShare,dropZ=z+rainWindZ*heightShare;
            const y=landing+rainHeight*heightShare;
            const roof=rainRoof(dropX,dropZ,run);
            if(roof>0&&y<heightAt(dropX,dropZ)+roof)continue;
            const clear=T.MathUtils.smoothstep(Math.hypot(dropX-cameraPosition.x,y-cameraPosition.y,dropZ-cameraPosition.z),1.7,4.5);
            put(soft,dropX,y,dropZ,.015,.13+rate*.10,rainRotation.x,rainRotation.y,rainRotation.z,0,tone*edge*clear*strength,rainTint,1);
          }else if(!rainRoof(x,z,run)){
            const impact=(age-rainFall)/(1-rainFall), size=.10+.45*impact;
            const clear=T.MathUtils.smoothstep(Math.hypot(x-cameraPosition.x,landing-cameraPosition.y,z-cameraPosition.z),2.2,4.5);
            put(soft,x,landing+.045,z,size,size,-Math.PI/2,0,0,0,(1-impact)*edge*clear*.67*strength,rainTint,4);
          }
        }
      }
    }
  }

  return {
    get count(){return bits.mesh.count+soft.mesh.count;},
    update(player,run,time,night,preview,rain,focus,cameraPosition) {
      if(lastRun!==run){for(const bird of flocks){bird.at=-9;bird.ready=0;}lastRun=run;}
      bits.mesh.count=0; soft.mesh.count=0;
      for(const [x,z] of campfires){
        if(Math.hypot(x-player.x,z-player.z)>24)continue;
        const floor=heightAt(x,z);
        put(soft,x,floor+.28,z,.81,.64,-1.4,0,0,0,.55+.16*Math.sin(time*6),ember);
        for(let i=0;i<8;i++){
          const age=(time*(i<3?.45:.76)+i*.37)%1,sway=age*Math.sin(time*2+i)*.16;
          if(i<3)put(soft,x+sway+age*.24,floor+.34+age*1.18,z,.10+age*.42,.18+age*.27,0,.35,age,0,.38*(1-age),palePaper);
          else put(bits,x+sway,floor+.24+age*.76,z+Math.cos(i)*age*.13,.045,.072,0,.35,age*3,3,1-age*.66,ember,1.2);
        }
      }
      if(run.tide.phase==='warning'&&Math.hypot(player.x-marsh.fordX,player.z)<28){
        const water=tideWaterHeight(run);
        for(const b of bubbles){
          const age=(time*b.rate+b.phase)%1,size=b.size*(.34+.76*age);
          put(soft,b.x,water+.05,b.z,size,size,-Math.PI/2,0,b.phase,0,(1-age*age)*.84,palePaper,2);
        }
      }
      if(Math.hypot(player.x-sites.mill.x,player.z-sites.mill.z)<21){
        for(let i=0;i<13;i++){
          const age=(time*.92+i*.29)%1,x=sites.mill.x-.8+Math.sin(i*1.67)*(.38+age*.52);
          const y=heightAt(sites.mill.x,sites.mill.z)+.17,z=sites.mill.z+3.12+age*.64;
          put(soft,x,y+.04,z,.20+age*.32,.16+age*.38,-Math.PI/2,0,i,0,.82*(1-age),palePaper,4);
        }
      }
      if(!preview)put(soft,player.x+.2,surfaceHeight(player.x,player.z)+.025,player.z+.11,
        2.1,1.65,-Math.PI/2,0,0,0,.40,paints[6],3);
      for (const [x,y,z] of chimneys) if(!bookVision.folding||foldFraction(Math.hypot(x-player.x,z-player.z))<.3) for(let i=0;i<5;i++) {
        const f=(time*.33+i/5)%1, a=time*1.2+i*.89;
        if(f>.93)continue;
        put(bits,x+Math.sin(a)*f*.28+f*.75,y+f*2.62,z+Math.cos(a)*f*.27,.23+f*.57,.27+f*.57,.19,a*.34,.25,4,.90-f*.37,paints[4],.26);
      }
      for (const [x,z,phase,a,s] of leaves) {
        if(Math.hypot(player.x-x,player.z-z)>31) continue;
        const f=(time*.22+phase)%1;
        put(bits,x+Math.sin(time+phase)*.64,heightAt(x,z)+.24+4.2*(1-f),z+f*1.34,s,s*1.39,time+a,a,time*.8,2,1,paints[2]);
      }
      for(const [x,z,k,w,h] of fog) {
        if(Math.hypot(player.x-x,player.z-z)>32) continue;
        const fade=Math.hypot(x-sites.ring.x,z-sites.ring.z)<14?run.puzzles.ritualCompleted?Math.max(0,1-(run.elapsed-run.puzzles.ritualAt)/1.5):1:1;
        put(soft,x+Math.sin(time*.29+k)*2,heightAt(x,z)+.34,z+Math.cos(time*.21+k)*1.8,
          w,h,-1.11,0,k,time+k,(.12+night*.21)*fade*bookVision.mistScale,paints[5]);
      }
      const riverFog=run.tide.phase==='dry'?.11:run.tide.phase==='warning'?.23:.37;
      for(let i=0;i<9;i++) {
        const x=marsh.minX+3+i*(marsh.maxX-marsh.minX-6)/8+Math.sin(time*.38+i)*1.8;
        put(soft,x,.75+(i%3)*.29,(marsh.minZ+marsh.maxZ)*.5+Math.sin(i)*2,9,5,-1.14,.2,i,time+i,riverFog*bookVision.mistScale,paints[5]);
      }
      blue.forEach(([x,z],i)=>{
        const a=time*1.43+i, y=heightAt(x,z);
        put(bits,x+Math.sin(a)*.45,y+.55+Math.sin(a*1.4)*.24,z+Math.cos(a)*.42,.47,.55,0,a,Math.sin(a*5)*.6,i<6?1:3,.95,paints[i<6?1:3],1.2);
      });
      for(const bird of flocks) {
        if(time>bird.ready && (Math.hypot(bird.x-player.x,bird.z-player.z)<6.2 ||
          bellFrightens(run,bird))) {
          bird.at=time; bird.ready=time+23;
          bird.angle=Math.atan2(bird.z-player.z,bird.x-player.x);
        }
        const age=time-bird.at;
        if(age>5 && Math.hypot(bird.x-player.x,bird.z-player.z)>28) continue;
        for(let i=0;i<6;i++) {
          const flight=age<5, a=bird.angle+(i-3)*.15;
          const x=bird.x+Math.sin(i*2.3)*1.6+(flight?Math.cos(a)*age*3:0);
          const z=bird.z+Math.cos(i*2.7)*1.8+(flight?Math.sin(a)*age*3:0);
          const y=heightAt(x,z);
          put(bits,x,y+(flight?.52+age*.88:.27),z,flight?.82:.35,flight?.57:.44,flight?-1.26:-.32,a,flight?Math.sin(time*13+i)*.39:-.3,flight?(Math.sin(time*14+i)>0?5:6):0,1,paints[0]);
          if(flight) put(soft,x+.35*age,y+.09,z+.29*age,1.1,.69,-Math.PI/2,0,a,1,.37*(1-age/5),paints[6]);
        }
      }
      for(const r of run.noiseRings){
        const age=run.elapsed-r.startedAt;
        if(age<.95&&age>=0)put(soft,r.x,surfaceHeight(r.x,r.z)+.12,r.z,r.radius*2*age,r.radius*2*age,-Math.PI/2,0,0,0,(1-age)*.4,paints[7],2);
      }
      if(run.puzzles.steam&&run.elapsed-run.puzzles.steam.time<1.7){
        const v=run.puzzles.steam,age=run.elapsed-v.time;
        put(soft,v.x,heightAt(v.x,v.z)+1+age*.5,v.z,.4+age,1,0,.36,0,time,(1-age/1.7)*.7,paints[4]);
      }
      if(rain>0)drawRain(run,time,rain,focus,cameraPosition);
      for(const b of [bits,soft]) {
        b.mesh.instanceMatrix.needsUpdate=true; b.data.needsUpdate=true; b.color.needsUpdate=true;
      }
    },
  };
}
