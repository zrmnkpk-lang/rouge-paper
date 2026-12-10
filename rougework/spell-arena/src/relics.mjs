import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import library from '../assets/spell-forms.glb';
import {venomMaterial} from './venom.mjs';

const clamp=THREE.MathUtils.clamp,smooth=THREE.MathUtils.smoothstep;
const yAxis=new THREE.Vector3(0,1,0),zAxis=new THREE.Vector3(0,0,1),turn=new THREE.Quaternion();
const faceNormal=new THREE.Vector3();
const hashNoise=`
float hash3(vec3 p) { p=fract(p*.3183099+vec3(.11,.24,.78)); p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float grain(vec3 p){vec3 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(hash3(a),hash3(a+vec3(1,0,0)),u.x),mix(hash3(a+vec3(0,1,0)),hash3(a+vec3(1,1,0)),u.x),u.y),mix(mix(hash3(a+vec3(0,0,1)),hash3(a+vec3(1,0,1)),u.x),mix(hash3(a+vec3(0,1,1)),hash3(a+1.),u.x),u.y),u.z);}`;

function spectralMaterial(channel,clock){
 return new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
  uniforms:{...clock,channel:{value:channel}},
  vertexShader:`varying vec3 P,N,V;void main(){P=position;vec4 eye=modelViewMatrix*vec4(position,1.);N=normalize(normalMatrix*normal);V=-eye.xyz;gl_Position=projectionMatrix*eye;}`,
  fragmentShader:hashNoise+`
   varying vec3 P,N,V;uniform float age,hit,channel,visibility;
   void main(){
    float grainy=.68*grain(P*4.3+vec3(0.,-age*1.45,0.))+.32*grain(P*11.5+age*.42);
    float lost=smoothstep(.13,1.18,hit);
    float appear=smoothstep(.06,.41,age+.11*grainy-.036*P.y);
    float remain=1.-smoothstep(grainy-.18,grainy+.18,lost*1.3+.065*P.y-.12);
    float fade=appear*remain*visibility;
    if(fade<.004)discard;
    float edge=pow(1.-abs(dot(normalize(N),normalize(V))),2.);
    float band=exp(-abs(P.y-.04-.19*sin(P.x*2.4))*7.);
    float pulse=hit<0.?0.:exp(-hit*7.);
    vec3 amber=vec3(1.45,.55,.076),ivory=vec3(3.20,1.71,.48);
    if(channel<.5){
      float scroll=grain(P*vec3(9.,1.8,8.)+vec3(0.,-3.*age,0.));
      float fog=.045+.14*pow(scroll,2.)+.30*edge+.21*pulse*band;
      gl_FragColor=vec4(mix(amber,ivory,edge*.65),fade*fog);
    }else{
      float contact=channel>1.5?1.:0.;
      float stroke=smoothstep(.18,.63,grainy+.14*edge-.045*P.y);
      float strength=(.11+.48*stroke+.15*edge)*(1.+pulse*(.65+contact));
      gl_FragColor=vec4(mix(amber,ivory,.34+contact*.56),fade*strength);
    }
   }`
 });
}

function fluidSkin(time) {
 const skin=venomMaterial();
 skin.color.set('#a4ae40');skin.roughness=.105;skin.clearcoatRoughness=.12;skin.transmission=.69;
 skin.attenuationColor.set('#465412');skin.thickness=.83;skin.attenuationDistance=.62;
 skin.onBeforeCompile=shader=>{
  shader.uniforms.flowClock=time;
  shader.vertexShader='uniform float flowClock;varying vec3 blobPos;\n'+hashNoise+'\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   blobPos=position;float f=flowClock;float thin=1.-smoothstep(-.8,.33,position.y);
   transformed+=normal*(.23*(grain(position*4.7+vec3(.31,f*2.,-.55))-.48)+.032*sin(position.y*17.+position.z*7.+f*12.));
   transformed.x+=sin(f*10.+position.y*5.8)*(.028+.11*thin);
   transformed.z+=cos(f*8.9+position.y*6.4)*(.025+.07*thin);
  `);
  shader.fragmentShader='uniform float flowClock; varying vec3 blobPos;\n'+hashNoise+'\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float silt=grain(blobPos*7.+vec3(.4,flowClock*1.30,0.));
   float vein=abs(sin(14.*blobPos.y+9.*blobPos.z+6.*silt));
   diffuseColor.rgb*=mix(vec3(.31,.32,.14),vec3(1.05,.98,.66),smoothstep(.20,.82,silt));
   diffuseColor.rgb+=vec3(.078,.087,.006)*exp(-vein*11.);
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float striation=grain(blobPos*8.+vec3(0.,flowClock,0.))-.5;
   normal=normalize(normal+vec3(striation*.41,.06*sin(blobPos.y*22.+flowClock*5.4),0.));
  `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   float key=exp(-pow((refl.z+.48)/.073,2.)-pow((refl.x+.30)/.63,2.));
   float cut=exp(-pow((refl.x-.49)/.046,2.)-pow((refl.z+.46)/.55,2.));
   float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4);
   float susp=grain(blobPos*9.+vec3(.1,flowClock*.57,.3));
   totalEmissiveRadiance+=vec3(1.02,1.05,.74)*key+.61*vec3(.96,1.09,.76)*cut;
   totalEmissiveRadiance+=vec3(.24,.29,.012)*(rim+.20*smoothstep(.48,.74,susp));
  `);
 };
 return skin;
}
let templates;
export async function prepareRelics(){
 const bytes=Uint8Array.from(atob(library),c=>c.charCodeAt(0));
 templates=(await new GLTFLoader().parseAsync(bytes.buffer,'')).scene;
}
export function loadRelics(scene,impact){
 function take(name,parent){const o=templates.getObjectByName(name)?.clone(true);if(!o)throw Error('Missing spell form '+name);o.removeFromParent();o.position.set(0,0,0);parent.add(o);return o;}
 const venom=take('VenomBolus',scene),seal=take('SunSeal',scene),hammer=take('JudgmentHammer',impact);
 const fluidClock={value:0},spectralClock={visibility:{value:1},age:{value:0},hit:{value:0}};
 venom.traverse(o=>{if(o.isMesh){o.material=fluidSkin(fluidClock);o.castShadow=true;}});
 seal.traverse(o=>{if(o.isMesh){const thin=o.material.name==='SealHairline';
  o.material=new THREE.MeshBasicMaterial({color:new THREE.Color(...(thin?[2.20,1.22,.34]:[3.65,1.77,.33])),transparent:true,depthWrite:false,side:THREE.DoubleSide});
  o.renderOrder=4;}});
 const ward=seal.clone();impact.add(ward);
 ward.traverse(o=>{if(o.isMesh){
   o.material=o.material.clone();o.material.color.multiplyScalar(.64);
   o.material.onBeforeCompile=shader=>{
     shader.vertexShader='varying vec2 groundPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundPoint=(modelMatrix*vec4(transformed,1.)).xz;');
     shader.fragmentShader='varying vec2 groundPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nif(abs(groundPoint.x)>11.||abs(groundPoint.y)>8.)discard;');
   };
 }});
 const shades=[0,1,2].map(i=>spectralMaterial(i,spectralClock));
 hammer.traverse(o=>{if(o.isMesh){const name=o.material.name;const i=name==='SpectralBody'?0:name==='HammerStrike'?2:1;o.material=shades[i];o.renderOrder=4+i;}});
 const sunLight=new THREE.PointLight('#ffd487',0,11);sunLight.layers.set(1);hammer.add(sunLight);sunLight.position.set(.26,.64,.17);
 const wakeSeals=[0,1].map(()=>{const mark=seal.clone();scene.add(mark);
  mark.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.blending=THREE.AdditiveBlending;
   o.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 markPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmarkPosition=position;');
    shader.fragmentShader='varying vec3 markPosition;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float a=atan(markPosition.y,markPosition.x);diffuseColor.a*=smoothstep(.15,.86,sin(2.*a+.92));`);
   };}});
  return mark;});
 const face=new THREE.Quaternion(),flat=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
 function orientSeal(o,dir,cam,toFloor,time){
   // Retain a readable emblem on cross-screen, end-on and vertical casts.
   faceNormal.copy(dir).multiplyScalar(.40).addScaledVector(cam,1).normalize();faceNormal.y+=.12;faceNormal.normalize();
   face.setFromUnitVectors(zAxis,faceNormal);o.quaternion.copy(face);
   o.rotateZ(.17*Math.sin(time*4.)-.15);o.quaternion.slerp(flat,toFloor);
 }
 function opacity(group,value){for(const child of group.children)if(child.isMesh)child.material.opacity=value;}
 return {
  hammer,ward,sunLight,
  fly(kind,f,cam){
    venom.visible=f.live&&kind==='poison';seal.visible=f.live&&kind==='holy';
    if(venom.visible){venom.position.copy(f.head);turn.setFromUnitVectors(yAxis,f.dir);venom.quaternion.copy(turn);
      fluidClock.value=f.clock*f.params.flow;venom.rotateY(.30+.71*fluidClock.value);
      venom.scale.set(1.30,1.53+.17*Math.sin(fluidClock.value*9.),1.21).multiplyScalar(f.strength);}
    if(seal.visible){
      const settle=smooth(f.u,.81,1);orientSeal(seal,f.dir,cam,settle,f.clock);
      seal.position.copy(f.head);seal.position.y+=.48*(1.-settle);
      seal.scale.setScalar(f.strength*(.91+.33*settle));
    }
    wakeSeals.forEach((o,i)=>{o.visible=seal.visible&&f.clock>.065*(i+1);
      if(!o.visible)return;o.position.copy(f.nodes[i+1]);o.position.y+=.32;
      orientSeal(o,f.dir,cam,0,f.clock-.06*(i+1));o.scale.setScalar((.74-i*.20)*f.strength);
      opacity(o,f.params.echo*(.17-i*.075)*(1.-smooth(f.u,.75,.99)));
    });
  },
  verdict(t,contactTime,p){
    const hit=t-contactTime;
    spectralClock.visibility.value=p.spectral;spectralClock.age.value=t;spectralClock.hit.value=hit;
    hammer.visible=t>.065&&hit<1.1;
    const lift=t<.56?3.48+.13*Math.sin(t*5):3.48*(1.-Math.pow(clamp((t-.56)/(contactTime-.56),0,1),2.6));
    hammer.position.set(0,lift+.018,0);hammer.rotation.set(0,-.33,.07*(1.-smooth(t,.56,contactTime)));hammer.scale.setScalar(1.42*p.hammer);
    sunLight.intensity=hammer.visible?p.light*p.intensity*(6+23*Math.exp(-6*Math.abs(hit)))*(1.-smooth(hit,.22,.91)):0;
    ward.quaternion.copy(flat);ward.position.set(0,.036,0);ward.scale.setScalar(1.24+1.13*smooth(t,0,.30)+.135*smooth(hit,0,.32));
    opacity(ward,(.55+.36*Math.exp(-Math.abs(hit)*7))*(1.-smooth(hit,.84,1.90)));
  }
 };
}
