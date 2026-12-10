import * as THREE from 'three';

// Fine entrained dust traces sections of a rolling vortex. Heavier chips use the
// separate mesh emitter and leave the rotor sooner.
export function makeWindGrit(scene){
 const count=960;let state=4667;
 const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const seed=Array.from({length:count},()=>[random(),random(),random(),random(),random()]);
 const geo=new THREE.BufferGeometry();
 const pos=new THREE.Float32BufferAttribute(new Float32Array(count*3),3),data=new THREE.Float32BufferAttribute(new Float32Array(count*2),2);
 pos.setUsage(THREE.DynamicDrawUsage);data.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',pos);geo.setAttribute('dust',data);
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixels:{value:48}},
 vertexShader:`attribute vec2 dust;varying float key;uniform float pixels;void main(){key=dust.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,dust.x*pixels);}`,
 fragmentShader:`varying float key;void main(){vec2 p=gl_PointCoord*2.-1.;float mask=1.-smoothstep(.34,1.,dot(p,p));
 gl_FragColor=vec4(mix(vec3(.12,.095,.069),vec3(.62,.52,.40),key),mask*(.32+.45*key));}`});
 const dust=new THREE.Points(geo,mat);dust.frustumCulled=false;scene.add(dust);
 const pt=new THREE.Vector3();
 return (flight,sample,show,pixels)=>{
  dust.visible=show;if(!show)return;mat.uniforms.pixels.value=pixels;
  let n=0;
  for(let i=0;i<count*flight.params.density;i++){
   const [u,v,w,h,b]=seed[i],f=flight.clock,spin=f*flight.params.spin;
   let side,up,along;
   if(i<520){
     const a=-.72+4.78*u+spin*2.2+.30*Math.sin(spin*4.),spread=(w-.5)*(.09+.32*v*v);
     const r=.76+.16*Math.sin(a*2.-spin*3.3)+.10*Math.cos(a*5.+f*2.)+spread;
     side=r*Math.cos(a);up=r*Math.sin(a)*.89;along=up*.48+.15*Math.sin(a*3.+spin*4.)+(h-.5)*.36;
     pt.copy(flight.head);
   }else{
     const age=.49*u*flight.params.tail;if(f<age)continue;
     sample(f-age,pt);const a=u*9.7-spin*3.8+(i%2)*2.87+(w-.5)*(.26+v*.9);
     const r=(.21+.57*(1-u))*(.72+.51*h);
     side=r*Math.cos(a);up=r*Math.sin(a)-.30*u;along=.11*(v-.5);
   }
   pt.addScaledVector(flight.side,side*flight.strength).addScaledVector(flight.up,up*flight.strength).addScaledVector(flight.dir,along*flight.strength);
   if(pt.y<.015)continue;pos.setXYZ(n,pt.x,pt.y,pt.z);data.setXY(n,(.011+.034*b**3)*flight.strength*flight.params.fleck,.13+.78*h);n++;
  }
  geo.setDrawRange(0,n);pos.needsUpdate=data.needsUpdate=true;
 };
}
