import slate from '../assets/slate.webp';
import {makeVenom,venomMaterial} from './venom.mjs';
import * as THREE from 'three';
const tau=Math.PI*2,clamp=THREE.MathUtils.clamp;
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const phys=(color,props={})=>new THREE.MeshPhysicalMaterial({color,roughness:.3,metalness:.18,...props});
function mesh(parent,geo,mat){const node=new THREE.Mesh(geo,mat);node.castShadow=node.receiveShadow=true;parent.add(node);return node;}
function crystal(){
 const pts=[],colors=[];const n=6,ring=[];
 for(let j=0;j<3;j++){
   ring[j]=[];
   for(let i=0;i<n;i++){const a=tau*i/n,r=(j===0?.60:j===1?1:.77)*(1+.095*Math.sin(i*3.2));
     ring[j].push(vec(Math.cos(a)*r,j===0?0:j===1?.19+.054*Math.sin(a):.74+.085*Math.cos(a),Math.sin(a)*r));}
 }
 const tip=vec(.19,1.12,-.12);
 function tri(a,b,c,tint){for(const p of [a,b,c]){pts.push(p.x,p.y,p.z);const v=.51+.45*p.y;colors.push(v*tint,v*.97+.03,v);}}
 for(let i=0;i<n;i++){const next=(i+1)%n;for(let j=0;j<2;j++){tri(ring[j][i],ring[j+1][i],ring[j][next],.85);tri(ring[j][next],ring[j+1][i],ring[j+1][next],.85);}
   tri(ring[2][i],tip,ring[2][next],1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
// A closed tapered cross-section gives the filaments a silhouette and specular response on every side.
function strand(points,radius,sides=5){
 const curve=new THREE.CatmullRomCurve3(points),N=points.length*2;
 const g=new THREE.TubeGeometry(curve,N,radius,sides,false),attr=g.attributes.position,v=vec(0,0,0);
 for(let i=0;i<=N;i++){const u=i/N,c=curve.getPointAt(u),taper=.04+.96*Math.pow(Math.sin(Math.PI*u),.58);for(let j=0;j<=sides;j++){
   const k=i*(sides+1)+j;v.fromBufferAttribute(attr,k).sub(c).multiplyScalar(taper).add(c);attr.setXYZ(k,v.x,v.y,v.z);
 }}
 g.computeVertexNormals();return g;
}
export async function lightStage(scene,ground,moon,hemi,rim){
 const w=192,h=96,data=new Uint16Array(w*h*4);
 const keys=[[vec(-.62,.71,.32).normalize(),.035,6.8,[1,.87,.72]],[vec(.63,.40,-.72).normalize(),.06,5.2,[.50,.72,1]],[vec(.45,.25,.82).normalize(),.022,3.7,[.98,1,1]]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const a=(x/w-.5)*tau,b=(y/h-.5)*Math.PI,d=vec(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b));
   const rgb=[.028,.038,.055].map(s=>s+Math.max(d.y,0)*.12);
   for(const [dir,width,power,tint] of keys){const l=power*Math.exp((d.dot(dir)-1)/width);rgb.forEach((_,i)=>rgb[i]+=l*tint[i]);}
   for(let i=0;i<4;i++)data[(y*w+x)*4+i]=THREE.DataUtils.toHalfFloat(i===3?1:rgb[i]);
 }
 const env=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.HalfFloatType);env.mapping=THREE.EquirectangularReflectionMapping;env.needsUpdate=true;scene.environment=env;scene.environmentIntensity=.86;
 hemi.intensity=.48;moon.intensity=2.6;moon.color.set('#ffdfbd');rim.intensity=2.2;rim.color.set('#a2c9ff');rim.position.set(1,5,-5);
 const stone=await new THREE.TextureLoader().loadAsync('data:image/webp;base64,'+slate);
 stone.wrapS=stone.wrapT=THREE.RepeatWrapping;stone.repeat.set(3.05,2.22);stone.anisotropy=4;
 const floor=ground.material;floor.map=stone;floor.bumpMap=stone;floor.roughnessMap=stone;
 floor.bumpScale=.095;floor.color.set('#292a2c');floor.metalness=.17;floor.roughness=.92;floor.envMapIntensity=.22;
 floor.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    'float slateTone=texture2D(map,vMapUv).b;diffuseColor.rgb*=mix(vec3(.20,.21,.23),vec3(.91,.87,.79),slateTone);');};
 floor.needsUpdate=true;
}
export function makeSculptures(root,scene,rand){
 const shard=crystal(),orb=new THREE.SphereGeometry(1,28,18),chip=new THREE.IcosahedronGeometry(1,0),gem=new THREE.OctahedronGeometry(1,0);
 const icy=phys('#75cfeb',{vertexColors:true,flatShading:true,clearcoat:1,roughness:.14,metalness:.34,emissive:'#11649f',emissiveIntensity:.22});
   icy.transmission=.34;icy.thickness=.57;icy.ior=1.31;icy.attenuationColor.set('#5098c3');icy.attenuationDistance=2.8;
 icy.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 crystalPos; varying float crystalSeed;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     crystalPos=position;
     #ifdef USE_INSTANCING
       crystalSeed=dot(instanceMatrix[3].xyz,vec3(3.7,.4,5.3));
     #else
       crystalSeed=.9;
     #endif`);
   shader.fragmentShader='varying vec3 crystalPos; varying float crystalSeed;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=crystalPos;float f=p.y*13.+p.x*2.7+p.z*1.7+crystalSeed;
     float feather=exp(-16.*abs(sin(f+.29*sin(p.x*9.+f*.3))))*(.32+.68*smoothstep(-.1,.53,p.z));
     float tip=smoothstep(.46,1.06,p.y);
     diffuseColor.rgb*=mix(vec3(.43,.72,.90),vec3(1.07,1.13,1.18),tip);
          float line=abs(sin(p.x*6.4+p.z*3.2+p.y*17.+.66*sin(p.z*7.+p.y*6.)+crystalSeed));
     float cracks=exp(-21.*line)*smoothstep(.34,.83,.54+.46*cos(p.z*7.+p.x*4.+f*.20));
     diffuseColor.rgb+=vec3(.18,.32,.38)*feather+vec3(.09,.12,.13)*tip+vec3(.27,.38,.41)*cracks;`);
 };
 const wet=venomMaterial();
 const obsidian=phys('#211839',{roughness:.16,metalness:.78,clearcoat:1,iridescence:.38});
 const plasma=phys('#ffc149',{emissive:'#ff760c',emissiveIntensity:3,roughness:.4});
 const rock=phys('#443435',{roughness:.79,metalness:.09});
 const groups={};for(const k of ['fire','ice','storm','poison','shadow','holy']){groups[k]=new THREE.Group();root.add(groups[k]);}
 function batch(parent,geo,mat,count){
   const obj=new THREE.InstancedMesh(geo,mat,count);parent.add(obj);obj.castShadow=obj.receiveShadow=true;obj.frustumCulled=false;return obj;
 }
 const dummy=new THREE.Object3D();
 function set(obj,i,x,y,z,sx,sy,sz,rx,ry,rz){dummy.position.set(x,y,z);dummy.scale.set(Math.max(.0001,sx),Math.max(.0001,sy),Math.max(.0001,sz));dummy.rotation.set(rx,ry,rz,'YXZ');dummy.updateMatrix();obj.setMatrixAt(i,dummy.matrix);}
 const seeds=Array.from({length:96},()=>Array.from({length:6},rand));
 const ice=batch(groups.ice,shard,icy,35),sparks=batch(groups.fire,gem,plasma,70);
 const cinders=batch(groups.fire,chip,rock,26),stones=batch(groups.holy,chip,rock,37);
 const blades=batch(groups.shadow,shard,obsidian,37),windDebris=batch(groups.storm,chip,rock,38);
 for(let i=0;i<ice.count;i++){ice.setColorAt(i,new THREE.Color().setHSL(.518+seeds[i][0]*.048,.48+.32*seeds[i][1],.66+.22*seeds[i][2]));}
 const obs=mesh(groups.shadow,new THREE.IcosahedronGeometry(1,4),phys('#100b1e',{metalness:.62,roughness:.27,clearcoat:.64,envMapIntensity:.32}));
  obs.material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 orbLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\norbLocal=position;');
   shader.fragmentShader='varying vec3 orbLocal;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec3 p=orbLocal;float vein=abs(sin(10.*p.y+5.*p.x+1.1*sin(8.*p.z+2.*p.x)+.58*sin(15.*p.x)));
      float fracture=exp(-35.*vein)*smoothstep(.2,.77,.5+.5*sin(4.*p.x-3.*p.y+2.*p.z));
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=vec3(.46,.046,.94)*(fracture+rim*.77);`);
 };
 const violet=phys('#9d67d0',{metalness:.58,roughness:.23,emissive:'#a04aff',emissiveIntensity:.85});
  const halo=new THREE.Group();groups.shadow.add(halo);halo.position.y=1.26;halo.rotation.set(.32,.4,-.22);
 for(let j=0;j<3;j++){const pts=[];for(let i=0;i<28;i++){const a=(j*.34+i/92)*tau;pts.push(vec(.95*Math.cos(a),1.01*Math.sin(a),.13*Math.sin(3*a)));}mesh(halo,strand(pts,.030),violet);}
 for(let j=0;j<6;j++){const pts=[];for(let i=0;i<29;i++){const u=i/28,a=j*1.07+u*4.3,r=.78+u*.96;pts.push(vec(r*Math.cos(a),.18+u*.91+.22*Math.sin(a*2.1),r*Math.sin(a)));}
 mesh(groups.shadow,strand(pts,j%2?.029:.063),j%2?violet:obsidian);}
 const animateVenom=makeVenom(groups.poison,wet);
 const shadowHead=new THREE.Group();scene.add(shadowHead);const axis=vec(0,1,0);
 const iceBits=batch(shadowHead,shard,icy,22),darkBits=batch(shadowHead,shard,obsidian,22);
 const darkEdge=batch(shadowHead,shard,violet,22);
 return {
 fragments(kind,f){
   shadowHead.visible=f.live&&(kind==='shadow'||kind==='ice');if(!shadowHead.visible)return;
   const cold=kind==='ice',bits=cold?iceBits:darkBits,p=f.params;
   iceBits.visible=cold;darkBits.visible=darkEdge.visible=!cold;
   shadowHead.position.copy(f.head);shadowHead.quaternion.setFromUnitVectors(axis,f.dir);shadowHead.scale.setScalar(f.strength);
   bits.count=p.pieces;darkEdge.count=p.pieces;
   for(let i=0;i<bits.count;i++){
    const [u,v,w,h]=seeds[i],layer=(i+.5)/bits.count,spin=cold?.75:2.8;
    const a=i*2.39996+f.clock*spin*(.45+u),r=(i===0?.035:(.14+.30*Math.sin(Math.PI*layer))*Math.sqrt(.45+.55*v))*p.scatter;
    const x=r*Math.cos(a),z=r*Math.sin(a),y=.42-layer*1.06+(w-.5)*.17;
    const len=(i===0?.48:.20+.23*h)*p.length, width=.058+.058*w;
    set(bits,i,x,y,z,width,len,width*.74,.11+(u-.5)*.61,a,(v-.5)*.67);
    if(!cold)set(darkEdge,i,x+.035,y+.018,z+.016,width*.25,len*.78,width*.39,.11+(u-.5)*.61,a,(v-.5)*.67);
   }bits.instanceMatrix.needsUpdate=darkEdge.instanceMatrix.needsUpdate=true;
 },
 impact(k,t,life,yaw,p){
 for(const id in groups)groups[id].visible=id===k;
 const grow=1-Math.exp(-Math.max(0,t)*9),fade=1-THREE.MathUtils.smoothstep(t,.63*life,life);
 const g=groups[k];g.rotation.y=k==='shadow'?t*1.7:(k==='ice'||k==='storm')?yaw:0;
 if(k==='ice'){
   for(let i=0;i<ice.count;i++){
     const [u,v,w,h,b]=seeds[i],d=(u-.28)*2.40,x=(v-.5)*(.37+u*1.68);
     const size=clamp((t-.12*u)*10,0,1)*fade*(.44+1.07*(1-u))*(.72+.53*w);
     set(ice,i,x,.015,d,(.09+.13*b)*size,size,(.085+.102*h)*size,.44+.83*u,(v-.5)*1.44,(h-.5)*.34);
   }
   ice.instanceMatrix.needsUpdate=true;
 }
 if(k==='poison')animateVenom(t);
 if(k==='shadow'){const swell=grow*fade*(1+.065*Math.sin(t*7));g.scale.setScalar(swell);obs.position.y=1.28;obs.scale.set(.88,1.02,.84);
 for(let i=0;i<blades.count;i++){const [u,v,w,h]=seeds[i],q=(t*.71+u)%1,r=.90+2.1*(1-q),a=i*2.4+q*2.8,sz=.15+.5*w;set(blades,i,r*Math.cos(a),.17+Math.sin(q*2.2)*(.32+h*1.6),r*Math.sin(a),sz*.26,sz,sz*.17,1.12,a+.64,v-.5);}blades.instanceMatrix.needsUpdate=true;}
 if(k==='storm'){
   windDebris.count=Math.round(38*p.groundWind*p.density);
   for(let i=0;i<windDebris.count;i++){
     const [u,v,w,h]=seeds[i],age=clamp((t-u*.19)/(.48+.75*w),0,1),ang=(v-.5)*3.9;
     const reach=(.43+2.71*h)*age,sz=(.037+.095*w)*Math.sin(Math.PI*age)**.42;
     set(windDebris,i,reach*Math.sin(ang),.06+4*age*(1-age)*(.28+.76*w),reach*Math.cos(ang),sz,sz*.6,sz*1.3,age*7.,ang,h*4.);
   }windDebris.instanceMatrix.needsUpdate=true;
 }
 if(k==='fire'||k==='holy'){const age=k==='holy'?t-.90:t;const batches=k==='fire'?[sparks,cinders]:[stones];
 for(const obj of batches){for(let i=0;i<obj.count;i++){const [u,v,w,h,b]=seeds[i],q=clamp((age-.11*v)/(.44+.90*h),0,1),r=(.33+3.20*u)*q,a=i*2.4,sz=(obj===sparks?.016+.037*w:.055+.17*w)*Math.sin(q*Math.PI)**.42;
 set(obj,i,Math.cos(a)*r,.04+4*q*(1-q)*(.38+2.15*b),Math.sin(a)*r,sz,sz*(obj===sparks?4.1:1.42),sz*.78,q*4+.3,a,v*3);}obj.instanceMatrix.needsUpdate=true;}}
 }};
}
