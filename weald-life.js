import * as T from 'three';
import { texture, assetURL } from './paper-render.js';
import { randomSource } from './weald-terrain.js';
import { bookVision, foldFraction } from './book-vision.js';
import { MAP,mapWidth,mapDepth,marsh,river,tideWaterHeight,sites,zones,trails, heightAt, surfaceHeight, rainStrength, rainRoof, isRiver, millGap } from './rift-map.js';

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
  const art=await (await fetch(assetURL('textures/art/atlas.json'))).json();
  const fxMeta=await (await fetch(assetURL('textures/art/witcher_fx.json'))).json();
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
  const flocks=zones.map(({x,z})=>({x,z,at:-9,ready:0,angle:0}));
  const rain=Array.from({length:113},()=>[(rand()-.5)*22,(rand()-.5)*20,rand(),rand(),rand()]);
  let lastRun=null;
  const rainTint=new T.Color('#b3c5d4');
  return {
    get count(){return bits.mesh.count+soft.mesh.count;},
    update(player,run,time,night,preview,sparks,coverRain=0) {
      if(lastRun!==run){for(const bird of flocks){bird.at=-9;bird.ready=0;}lastRun=run;}
      bits.mesh.count=0; soft.mesh.count=0;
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
      for(const spark of sparks)for(let i=0;i<5;i++){
        const a=i*2.4,t=spark.age,k=.06+.08*(1-t/.34);
        put(bits,spark.x+Math.cos(a)*t*2.3,spark.y+t*(3-i*.22)-6*t*t,spark.z+Math.sin(a)*t*2.3,k,k*.6,.2,a,t*7,2,.92,paints[4],.6);
      }
      for(const r of run.noiseRings){
        const age=run.elapsed-r.startedAt;
        if(age<.95&&age>=0)put(soft,r.x,surfaceHeight(r.x,r.z)+.12,r.z,r.radius*2*age,r.radius*2*age,-Math.PI/2,0,0,0,(1-age)*.4,paints[7],2);
      }
      if(run.puzzles.steam&&run.elapsed-run.puzzles.steam.time<1.7){
        const v=run.puzzles.steam,age=run.elapsed-v.time;
        put(soft,v.x,heightAt(v.x,v.z)+1+age*.5,v.z,.4+age,1,0,.36,0,time,(1-age/1.7)*.7,paints[4]);
      }
      const rainFade=Math.max(coverRain,rainStrength(run));
      if(rainFade>0) {
        for(let i=0;i<rain.length;i++){
          const [dx,dz,phase,tint,rate]=rain[i], age=(phase+time*(.55+rate*.36))%1;
          const x=player.x+dx+(1-age)*.8,z=player.z+dz;
          const roof=rainRoof(x,z,run), base=heightAt(x,z);
          const fall=.85, y=(1-age/fall)*5;
          if(age<fall){
            if(y<roof)continue;
            put(soft,x,base+y,z,.012,.17+rate*.05,.05,.36,-.23,0,(.55+tint*.29)*rainFade,rainTint,1);
          }else if(!roof){
            const t=(age-fall)/(1-fall), size=.10+.45*t,clear=Math.min(1,Math.hypot(dx,dz)/4.5);
            let landing=base;
            if(millGap(x,z))landing=Math.max(tideWaterHeight(run),surfaceHeight(x,z,run));
            else if(isRiver(x,z))landing=river.depth+.44;
            put(soft,x,landing+.045,z,size,size,-Math.PI/2,0,0,0,(1-t)*clear*.67*rainFade,rainTint,4);
          }
        }
      }
      for(const b of [bits,soft]) {
        b.mesh.instanceMatrix.needsUpdate=true; b.data.needsUpdate=true; b.color.needsUpdate=true;
      }
    },
  };
}
