import * as THREE from 'three';
const TAU=2*Math.PI;
const smooth=(v,a,b)=>THREE.MathUtils.smoothstep(v,a,b);
export function venomMaterial(){
 return new THREE.MeshPhysicalMaterial({color:'#a7cf53',roughness:.073,metalness:0,transmission:.80,thickness:.45,ior:1.36,
   attenuationColor:'#498928',attenuationDistance:.68,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:1.45});
}
function grid(rows,columns){
 const mesh=new THREE.BufferGeometry(),positions=new THREE.Float32BufferAttribute(new Float32Array((rows+1)*columns*3),3);
 positions.setUsage(THREE.DynamicDrawUsage);mesh.setAttribute('position',positions);
 const indices=[];for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
   const a=j*columns+i,b=j*columns+(i+1)%columns;indices.push(a,b,a+columns,b,b+columns,a+columns);
 }
 mesh.setIndex(indices);return mesh;
}
export function makeVenom(group,wet){
 const spokes=100,rings=17;
 const poolGeo=grid(rings,spokes),poolMat=wet.clone();poolMat.side=THREE.DoubleSide;poolMat.thickness=.31;poolMat.vertexColors=true;
 const tint=new THREE.Float32BufferAttribute(new Float32Array((rings+1)*spokes*3),3);
 for(let j=0;j<=rings;j++)for(let i=0;i<spokes;i++){const u=j/rings,m=u*u;tint.setXYZ(j*spokes+i,.39+.60*m,.66+.33*m,.60-.22*m);}
 poolGeo.setAttribute('color',tint);
 const flowTime={value:0};
 poolMat.onBeforeCompile=shader=>{
   shader.uniforms.flowTime=flowTime;
   shader.vertexShader='varying vec3 localPool;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPool=position;');
   shader.fragmentShader='varying vec3 localPool; uniform float flowTime;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec2 p=localPool.xz;float r=length(p);vec2 axis=p/max(.02,r);
     float waves=cos(13.*r-7.*flowTime+.55*sin(4.*p.x))*exp(-.6*flowTime);
     vec2 slope=.14*axis*waves+vec2(.085*cos(4.*p.x+2.7*p.y-flowTime),.10*sin(5.*p.y-2.*p.x-flowTime));
     normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
     // Long softbox reflections bend with the low ripples and the raised meniscus.
     float key=exp(-pow((reflected.z+.50)/.078,2.)-pow((reflected.x+.33)/.92,2.));
     float edge=exp(-pow((reflected.x-.52)/.065,2.)-pow((reflected.z+.44)/.56,2.));
     totalEmissiveRadiance+=vec3(.73,.93,.70)*key*.54+vec3(.83,.99,.82)*edge*.38;`);
 };
 const pool=new THREE.Mesh(poolGeo,poolMat);group.add(pool);pool.frustumCulled=false;pool.receiveShadow=true;
 const dropGeo=new THREE.SphereGeometry(1,16,12),drops=new THREE.InstancedMesh(dropGeo,wet,24);drops.frustumCulled=false;group.add(drops);
 const shaftSegments=12,rounds=8,filaments=[];
 const lipMat=wet.clone();lipMat.thickness=.32;lipMat.transmission=.70;lipMat.side=THREE.DoubleSide;
 for(let i=0;i<9;i++){const tube=new THREE.Mesh(grid(shaftSegments,rounds),lipMat);tube.frustumCulled=false;tube.castShadow=true;group.add(tube);filaments.push(tube);}
 const dummy=new THREE.Object3D(),axis=new THREE.Vector3(),normal=new THREE.Vector3(),binormal=new THREE.Vector3(),p=new THREE.Vector3();
 const jetShape=(u,angle,reach,height,side,out)=>{
   const theta=angle+side*u*u,r=.53+reach*u;
   return out.set(Math.cos(theta)*r,.08+height*(1.66*u-.66*u*u),Math.sin(theta)*r);
 };
 return t=>{
   flowTime.value=t;const fade=1-smooth(t,2.3,3.4),spread=(1-Math.exp(-5.1*t))*(1+.22*smooth(t,.47,1.8));
   const impacts=[];
   // Only recently landed drops disturb the surface. Each circular wave starts where its drop returned.
   for(let i=0;i<drops.count;i++){const seed=(i*17%29)/29,age=t-(.79+.50*seed);if(age<0||age>.64)continue;
     const a=i*2.39996,theta=a+.18*Math.sin(a),r=.53+(.74+1.24*seed)*(1-Math.exp(-4.4));
     impacts.push([Math.cos(theta)*r,Math.sin(theta)*r,age]);}
   const crown=Math.sin(Math.PI*smooth(t,.015,.98)),poolPos=poolGeo.attributes.position;
   for(let j=0;j<=rings;j++)for(let i=0;i<spokes;i++){
     const u=j/rings,a=TAU*i/spokes,bound=1.97+.21*Math.sin(3*a+.6)+.14*Math.cos(5*a-.8)+.09*Math.sin(8*a);
     const r=(.0005+u)*bound*spread*fade;
     const rim=.16*Math.exp(-Math.pow((u-.93)/.052,2));
     const wave=.075*Math.sin(13*r-12*t+Math.sin(3*a))*Math.exp(-1.3*t);
     const folds=.50+.50*Math.sin(5*a+.6*Math.sin(3*a));
     const crest=crown*(.23+.57*folds**3)*Math.exp(-Math.pow((u-.65)/.15,2));
     const x=r*Math.cos(a),z=r*Math.sin(a);let rebound=0; for(const [cx,cz,age] of impacts){const d=Math.hypot(x-cx,z-cz)-age*1.6;rebound+=.066*Math.exp(-d*d*54-age*3)*Math.cos(11*d);}
     const h=.012+fade*(1-u**7)*Math.max(.005,.083+rebound+rim+wave+crest+.11*Math.exp(-r*r*1.7)*Math.exp(-2*t));
     poolPos.setXYZ(j*spokes+i,r*Math.cos(a),h,r*Math.sin(a));
   }
   poolPos.needsUpdate=true;poolGeo.computeVertexNormals();
   const n=drops.count;
   for(let i=0;i<n;i++){
     const a=i*2.39996,seed=(i*17%29)/29,duration=.77+.41*seed,age=t-.02-.09*seed;
     const q=THREE.MathUtils.clamp(age/duration,0,1),reach=(.74+1.24*seed)*(1-Math.exp(-4.4*q));
     const height=4*q*(1-q)*(.72+.97*((i*11)%23)/23),twist=.18*Math.sin(a);
     jetShape(1,a,reach,height,twist,p);
     const size=(.062+.112*seed)*Math.sin(Math.PI*q)**.5;
     dummy.position.copy(p);dummy.rotation.set(0,-a,0);const stretch=1+.64*Math.abs(1-2*q);
     dummy.scale.set(size/Math.sqrt(stretch),size*stretch,size/Math.sqrt(stretch));dummy.updateMatrix();drops.setMatrixAt(i,dummy.matrix);
     if(i>=filaments.length)continue;
     const tube=filaments[i],breakAt=.45+.14*seed;tube.visible=q>.015&&q<breakAt+.15;
     if(!tube.visible)continue;
     const length=1-smooth(q,breakAt,breakAt+.15),attr=tube.geometry.attributes.position;
     for(let j=0;j<=shaftSegments;j++){
       const u=j/shaftSegments*length;
       jetShape(u,a,reach,height,twist,p);jetShape(u+.003,a,reach,height,twist,axis).sub(p).normalize();
       normal.set(-Math.sin(a),0,Math.cos(a));binormal.crossVectors(axis,normal).normalize();normal.crossVectors(binormal,axis).normalize();
       const neck=.023+.14*(1-u)**3+.035*u**6;
       const rad=neck*(1-.77*smooth(q,.18,breakAt))*(.4+.6*length);
       for(let k=0;k<rounds;k++){const ang=TAU*k/rounds,x=rad*Math.cos(ang),z=rad*Math.sin(ang);
         attr.setXYZ(j*rounds+k,p.x+x*normal.x+z*binormal.x,p.y+x*normal.y+z*binormal.y,p.z+x*normal.z+z*binormal.z);}
     }
     attr.needsUpdate=true;tube.geometry.computeVertexNormals();
   }
   drops.instanceMatrix.needsUpdate=true;
 };
}



