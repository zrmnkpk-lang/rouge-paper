import * as THREE from 'three';

export function makeHandEffects(hands){
 const dummy=new THREE.Object3D();
 const geometries=[
  new THREE.TetrahedronGeometry(1),new THREE.OctahedronGeometry(1),
  new THREE.IcosahedronGeometry(1,0),new THREE.SphereGeometry(1,10,7),
  new THREE.TetrahedronGeometry(1),new THREE.OctahedronGeometry(1)
 ];
 const palms=hands.map((hand,index)=>{
  const root=new THREE.Group();hand.add(root);root.position.set(0,-.11,.045);
  const aura=new THREE.Mesh(new THREE.IcosahedronGeometry(.178,2),new THREE.ShaderMaterial({
   uniforms:{ink:{value:new THREE.Color()},t:{value:0},strength:{value:1},kind:{value:0}},
   transparent:true,depthWrite:false,side:THREE.DoubleSide,
   vertexShader:`varying vec3 p,n,v;void main(){p=position;vec4 eye=modelViewMatrix*vec4(position,1.);v=-eye.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*eye;}`,
   fragmentShader:`varying vec3 p,n,v;uniform vec3 ink;uniform float t,strength,kind;
   void main(){float a=atan(p.z,p.x),rim=pow(1.-abs(dot(normalize(n),normalize(v))),1.8);
   float path=sin(2.*a+20.*p.y-t*4.+.48*sin(4.*a-t));float crest=exp(-5.*abs(path));
   float alpha=(rim*.55+crest*.75)*strength;vec3 c=kind==4.?mix(vec3(.017,.01,.032),ink,crest*.7):ink*(1.1+crest);
   gl_FragColor=vec4(c,clamp(alpha,0.,.92));}`
  }));root.add(aura);
  const mat=new THREE.MeshStandardMaterial({roughness:.26,metalness:.18,transparent:true,depthWrite:false});
  const bits=new THREE.InstancedMesh(geometries[0],mat,32);bits.frustumCulled=false;root.add(bits);
  return {root,aura,bits,mat,index};
 });
 return (idx,color,t,amount,p,gain)=>{
  for(const {root,aura,bits,mat,index} of palms){
   root.visible=amount>.012;if(!root.visible)continue;
   root.scale.setScalar(p.hands*(index?.69:1)*Math.sqrt(gain)*(.35+.65*amount));
   const u=aura.material.uniforms;u.ink.value.setHex(color);u.t.value=t;u.strength.value=amount*p.intensity*p.handLight;u.kind.value=idx;
   bits.geometry=geometries[idx];mat.color.setHex(idx===4?0x31253e:color);mat.emissive.setHex(color);
   mat.emissiveIntensity=(idx===4?.25:1.1)*p.intensity*p.handLight;mat.opacity=Math.min(1,amount*p.intensity*p.handLight);
   bits.count=Math.round(9+23*p.density);
   for(let i=0;i<bits.count;i++){
    const seed=(i*17%37)/37,q=(t*(idx===2?2.3:1.15)+seed)%1;
    const a=i*2.4+t*(idx===2?11:idx===4?-5:3)+q*2.4;
    const r=(idx===5?.22:idx===4?.16+.13*q:.08+.16*(1-q))*(.78+.28*seed);
    dummy.position.set(r*Math.cos(a),idx===0?.32*q:idx===3?-.30*q:idx===5?.04*Math.sin(a):.14*Math.sin(a*2.+q),r*Math.sin(a));
    const s=(.012+.020*seed)*Math.sin(Math.PI*q)**.6;
    dummy.scale.set(s,s*(idx===1?2.9:idx===3?1.35:idx===2?2.1:1.6),s);
    dummy.rotation.set(a,seed*4,q*3);dummy.updateMatrix();bits.setMatrixAt(i,dummy.matrix);
   }bits.instanceMatrix.needsUpdate=true;
  }
 };
}