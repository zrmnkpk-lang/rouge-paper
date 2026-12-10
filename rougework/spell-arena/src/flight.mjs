import * as THREE from 'three';
import {makeWindGrit} from './wind-grit.mjs';
import {venomMaterial} from './venom.mjs';
const V=()=>new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
const smooth=THREE.MathUtils.smoothstep,clamp=THREE.MathUtils.clamp,TAU=Math.PI*2;
const tails={fire:.53,ice:.13,storm:.61,poison:.55,holy:.35,shadow:.38};

function strip(rows,columns,closed){
 const geometry=new THREE.BufferGeometry();
 const pos=new THREE.Float32BufferAttribute(new Float32Array(rows*columns*3),3);
 pos.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('position',pos);
 const idx=[],uv=[];
 for(let j=0;j<rows;j++)for(let k=0;k<columns;k++){
   uv.push(j/(rows-1),k/(columns-1));
   if(j===rows-1||(!closed&&k===columns-1))continue;
   const a=j*columns+k,b=j*columns+(k+1)%columns;
   idx.push(a,a+columns,b,b,a+columns,b+columns);
 }
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(idx);return geometry;
}

function frostLines(scene){
 const count=35,material=new THREE.ShaderMaterial({
  vertexShader:`varying vec2 U;void main(){U=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 U;uniform float fade;void main(){float tip=pow(1.-U.x,.71)*min(1.,(1.-U.x)*9.);
  float gaps=.30+.70*smoothstep(-.5,.26,sin(U.x*31.+.9*sin(U.x*13.)));gl_FragColor=vec4(mix(vec3(.29,.84,1.36),vec3(1.52,2.52,3.1),1.-U.x),fade*tip*gaps*sin(3.14159*U.y));}`,
  uniforms:{fade:{value:1}},side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const strands=[-1,1].map(()=>{const m=new THREE.Mesh(strip(count,3,false),material);m.frustumCulled=false;scene.add(m);return m;});
 const pt=V();
 return (f,sample,visible)=>{
  material.uniforms.fade.value=1-smooth(f.after,0,.24);
  for(let i=0;i<strands.length;i++){
    const m=strands[i];m.visible=visible;if(!visible)continue;
    const pos=m.geometry.attributes.position,sign=i*2-1;
    for(let j=0;j<count;j++){
      const u=j/(count-1);sample(f.clock-u*.098*f.params.tail,pt);
      pt.addScaledVector(f.up,sign*(.055+.032*Math.sin(u*11.+f.clock*6.)));
      pt.addScaledVector(f.side,sign*(.071+u*.062));const width=.012*(1-.60*u)*f.strength;
      for(let k=0;k<3;k++){
        const w=(k-1)*width;pos.setXYZ(j*3+k,pt.x+f.screenUp.x*w,pt.y+f.screenUp.y*w,pt.z+f.screenUp.z*w);
      }
    }pos.needsUpdate=true;
  }
 };
}

function venomWake(scene){
 const rows=27,cols=8,mat=venomMaterial();mat.transmission=.75;mat.thickness=.077;mat.color.set('#93983b');
 mat.side=THREE.DoubleSide;mat.roughness=.14;
 const time={value:0};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.dragTime=time;
  shader.vertexShader='varying vec2 skinUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nskinUV=uv;');
  shader.fragmentShader='varying vec2 skinUV;uniform float dragTime;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float ang=skinUV.y*6.28318; float rip=sin(skinUV.x*19.-1.5*dragTime+cos(ang*2.));
   float web=pow(.5+.5*cos(ang*2.),2.)*smoothstep(.22,.57,skinUV.x)*rip;
   if(web>.43)discard;
   diffuseColor.rgb*=mix(vec3(.69,.76,.32),vec3(1.12,1.06,.73),skinUV.x);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.7);
   totalEmissiveRadiance+=vec3(.32,.31,.038)*(grazing+.45*smoothstep(.30,.43,web));`);
 };
 const films=[0,1].map(()=>{const m=new THREE.Mesh(strip(rows,cols,true),mat);m.frustumCulled=false;scene.add(m);return m;});
 const pt=V();
 return (f,sample,visible)=>{
   time.value=f.clock*f.params.flow;films.forEach((m,i)=>{
     m.visible=visible;if(!visible)return;
     const pos=m.geometry.attributes.position,sign=i===0?1:-1;
     for(let j=0;j<rows;j++){
       const u=j/(rows-1),stamp=f.clock-u*(i===0?.54:.40)*f.params.tail;
       sample(stamp,pt);
       const pinch=.24+.76*Math.sin((1.2+2.9*u)*Math.PI+f.clock*8+i)**2;
       const envelope=f.strength*(1-u)**.62*(1-smooth(f.after,.00,.23));
       const s=Math.min(1,Math.max(0,stamp)*16);
       const width=(.13+.29*pinch)*envelope*s*f.params.film,deep=(.024+.064*pinch)*envelope*s;
       const curl=sign*(.18+.29*Math.sin(5*u+f.clock*5+i))*envelope;
       pt.addScaledVector(f.side,curl);
       pt.addScaledVector(f.up,.11*Math.sin(10*u+f.clock*8+i)-u*u*(.26+.18*i));
       for(let k=0;k<cols;k++){
         const a=TAU*k/cols,twist=.63*Math.sin(u*6.+f.clock*6+i);
         const x=width*Math.cos(a)*Math.cos(twist)-deep*Math.sin(a)*Math.sin(twist);
         const y=width*Math.cos(a)*Math.sin(twist)+deep*Math.sin(a)*Math.cos(twist);
         pos.setXYZ(j*cols+k,pt.x+f.side.x*x+f.up.x*y,pt.y+f.side.y*x+f.up.y*y,pt.z+f.side.z*x+f.up.z*y);
       }
     }
     pos.needsUpdate=true;m.geometry.computeVertexNormals();
   });
 };
}

function spawnParticles(scene){
 const dirt=new THREE.MeshStandardMaterial({color:'#716957',metalness:.065,roughness:.89,flatShading:true});
 const shard=new THREE.MeshStandardMaterial({color:'#a7dbf5',roughness:.19,metalness:.31,emissive:'#375e77',emissiveIntensity:.50});
 const hot=new THREE.MeshBasicMaterial({color:new THREE.Color(3.8,1.03,.095)});
 const gold=new THREE.MeshBasicMaterial({color:new THREE.Color(2.6,1.34,.32)});
 const liquid=venomMaterial();liquid.color.set('#989c3a');liquid.thickness=.27;
 const forms={fire:[new THREE.OctahedronGeometry(1),hot,62],ice:[new THREE.OctahedronGeometry(1),shard,40],
   storm:[new THREE.IcosahedronGeometry(1,0),dirt,74],poison:[new THREE.SphereGeometry(1,16,12),liquid,51],
   holy:[new THREE.OctahedronGeometry(1),gold,26]};
 const batches={};
 for(const [id,[geo,mat,n]] of Object.entries(forms)){
   const m=new THREE.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.castShadow=id==='storm';m.receiveShadow=true;scene.add(m);batches[id]=m;
 }
 let seed=9453;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const seeds=Array.from({length:74},()=>[rnd(),rnd(),rnd(),rnd(),rnd()]);
 const helper=new THREE.Object3D(),point=V(),direction=V(),tangent=V();
 return (kind,f,sample,active)=>{
   for(const [id,m] of Object.entries(batches))m.visible=active&&id===kind;
   const mesh=batches[kind];if(!active||!mesh)return;
   let count=0;
   for(let i=0;i<Math.ceil(forms[kind][2]*f.params.density);i++){
     const [u,v,w,h,b]=seeds[i],lifetime=(kind==='poison'?.79:.52)*(.61+.71*w);
     const stamp=u*f.duration,age=f.clock-stamp,q=age/lifetime;
     if(q<0||q>=1)continue;
     sample(stamp,point);sample(stamp+.008,direction);direction.sub(point).normalize();
     const a=TAU*v,fade=Math.pow(1-q,.66)*f.strength;let size,sx,sy,sz;
     if(kind==='storm'){
       const roll=a+f.clock*6.8*f.params.spin,r=(.39+.74*h)*(.62+.38*fade);
       point.addScaledVector(f.side,r*Math.cos(roll));point.addScaledVector(f.up,r*Math.sin(roll));
       point.addScaledVector(direction,q*(.14+.27*w));point.y=Math.max(.035,point.y-.38*q*q);
       size=(.022+.097*b*b)*fade;sx=size;sy=size*.61;sz=size*1.33;
       helper.rotation.set(q*5.+a,b*9.,q*6.2);
     }else if(kind==='poison'){
       const distance=(.13+.52*q)*Math.cos(a);point.addScaledVector(f.side,distance);
       point.addScaledVector(direction,age*(.18+1.12*w));
       point.y+=(h-.74)*.43-5.65*age*age;size=(.059+.151*b*b)*fade;
       sx=sz=size;sy=size*(1.22+.73*q);
       tangent.copy(direction).multiplyScalar(.70-q*.6);tangent.y-=q*2.3;helper.quaternion.setFromUnitVectors(UP,tangent.normalize());
     }else{
       const spread=(kind==='ice'?.095:.18)+q*(kind==='holy'?.29:.61);
       point.addScaledVector(f.side,spread*Math.cos(a));point.addScaledVector(f.up,spread*Math.sin(a));
       point.y+=(kind==='fire'?.31:-.18)*q;point.addScaledVector(direction,age*(.42+.9*w));
       size=(kind==='ice'?.022:kind==='holy'?.020:.016)+b*(kind==='ice'?.060:.031);
       sx=size*fade*.67;sy=size*fade*(kind==='ice'?3.7:kind==='fire'?2.15:1.85);sz=size*fade*.53;
       helper.quaternion.setFromUnitVectors(UP,direction);helper.rotateY(a);
     }
     if(point.y<.016)continue;helper.position.copy(point);helper.scale.set(sx,sy,sz).multiplyScalar(f.params.fleck);helper.updateMatrix();mesh.setMatrixAt(count++,helper.matrix);
   }
   mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
 };
}

export function createFlight(scene,arc,camera,renderer){
 const windGrit=makeWindGrit(scene),iceLines=frostLines(scene),liquid=venomWake(scene),scatter=spawnParticles(scene);
 const nodes=Array.from({length:6},V),next=V();
 const f={head:nodes[0],nodes,dir:V(),side:V(),up:V(),screenUp:V(),min:V(),max:V(),clock:0,duration:1,after:0,strength:0,u:0,live:false,airborne:-1};
 let element='fire';
 const sample=(t,out)=>arc(element,clamp(t/f.duration,0,1),out);
 return (kind,clock,duration,enabled,params,power)=>{
   element=kind;f.clock=clock;f.duration=duration;f.u=clamp(clock/duration,0,1);f.after=Math.max(0,clock-duration);
   f.params=params;f.power=power;
   f.growth=params.seed+(1-params.seed)*smooth(Math.max(0,clock),0,Math.min(params.growth,.80*duration));
   f.strength=f.growth*params.size*Math.sqrt(power);
   f.live=enabled&&clock>=0&&clock<duration;
   f.airborne=f.live?({fire:0,ice:1,storm:2,shadow:4}[kind]??-1):-1;
   const supporting=enabled&&clock>0&&clock<duration+.63;
   if(f.live||supporting){
     for(let i=0;i<6;i++)sample(clock-tails[kind]*params.tail*i/5,nodes[i]);
     arc(kind,Math.min(1,f.u+.007),next);arc(kind,Math.max(0,f.u-.007),f.dir);f.dir.subVectors(next,f.dir).normalize();
     f.side.crossVectors(UP,f.dir);if(f.side.lengthSq()<.0001)f.side.set(1,0,0);else f.side.normalize();
     f.up.crossVectors(f.dir,f.side).normalize();f.screenUp.setFromMatrixColumn(camera.matrixWorld,1);
     f.min.copy(nodes[0]);f.max.copy(nodes[0]);for(const p of nodes){f.min.min(p);f.max.max(p);}
     const pad=1.65*f.strength;f.min.addScalar(-pad);f.max.addScalar(pad);if(kind==='storm')f.min.y=Math.min(.01,f.min.y);
   }
   iceLines(f,sample,supporting&&kind==='ice'&&f.after<.24);
   liquid(f,sample,supporting&&kind==='poison'&&f.after<.23);
   windGrit(f,sample,f.live&&kind==='storm',renderer.domElement.height/(camera.top-camera.bottom));
   scatter(kind,f,sample,supporting);
   return f;
 };
}

