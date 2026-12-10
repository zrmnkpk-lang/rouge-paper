import * as THREE from 'three';

export function makeCastWave(scene){
 const uniforms={age:{value:0},type:{value:0},ink:{value:new THREE.Color()}};
 const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
 vertexShader:`varying vec2 U;varying vec3 W;void main(){U=uv;vec4 p=modelMatrix*vec4(position,1.);W=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
 fragmentShader:`varying vec2 U;varying vec3 W;uniform float age;uniform int type;uniform vec3 ink;
 float line(float d,float width){return exp(-abs(d)/width);}
 void main(){if(abs(W.x)>11.||abs(W.z)>8.)discard;
 vec2 p=U*2.-1.;float r=length(p),a=atan(p.y,p.x),speed=1.-pow(1.-age,2.0);
 float radius=.10+.83*speed;
 float teeth=sin(a*12.);float offset=0.,ornament=0.;
 if(type==0){offset=.022*sin(a*9.-age*11.)+.016*sin(a*16.+age*7.);ornament=pow(.5+.5*sin(a*13.-age*6.),3.);}
 if(type==1){float sector=mod(a+.524,1.0472)-.5236;radius*=.866/cos(sector);ornament=pow(abs(cos(a*3.)),18.);}
 if(type==2){offset=.046*sin(3.*a-age*8.);ornament=.5+.5*sin(a*3.-age*9.);}
 if(type==3){offset=.033*sin(a*5.+age*5.)+.019*sin(a*9.-age*4.);ornament=.5+.5*cos(a*9.+age*3.);}
 if(type==4){offset=.044*cos(a*4.+age*6.);ornament=pow(.5+.5*cos(a*8.+age*7.),3.);}
 if(type==5){ornament=pow(.5+.5*cos(a*16.),8.);}
 float d=r-radius-offset*speed;
 float crest=line(d,.009)+.31*line(d,.034);
 float echo=line(d+.065+.031*ornament,.007)*(.32+.68*ornament);
 float ticks=line(d+.13,.028)*ornament;
 float tail=exp(-abs(d+.06)/.105)*.12;
 float fade=smoothstep(0.,.055,age)*(1.-smoothstep(.58,1.,age));
 vec3 hue=mix(ink*3.,vec3(3.,2.7,2.25),.19*line(d,.009));
 gl_FragColor=vec4(hue,(crest+echo+ticks+tail)*fade);}`});
 const wave=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);wave.rotation.x=-Math.PI/2;wave.renderOrder=5;scene.add(wave);
 const sparks=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),48);
 sparks.frustumCulled=false;scene.add(sparks);const transform=new THREE.Object3D();
 return {start(position){wave.position.set(position.x,.036,position.z);},update(index,color,time,wide,p,power){
   const age=time/((wide?1.05:.61)*p.ringTime);sparks.visible=wave.visible=age>=0&&age<1;if(!wave.visible)return;
   wave.scale.setScalar((wide?4.55:1.82)*p.ring*Math.sqrt(power));uniforms.age.value=age;uniforms.ink.value.setHex(color).multiplyScalar(p.intensity*power);uniforms.type.value=index;
   sparks.material.color.copy(uniforms.ink.value).multiplyScalar(2.5);
   sparks.material.opacity=Math.sin(Math.PI*age)**.7;
   sparks.count=Math.round(48*p.density);
   for(let i=0;i<sparks.count;i++){
     const a=i*2.39996,seed=(i*31%47)/47,h=Math.sin(Math.PI*age)*(.21+.71*seed)*(wide?1:.46);
     let r=wave.scale.x*(.10+.83*(1-(1-age)**2))*(.89+.11*seed);
     if(index===1)r*=.866/Math.cos(((a+.524)%1.0472)-.5236);
     const x=wave.position.x+Math.cos(a)*r,z=wave.position.z+Math.sin(a)*r;
     const size=(Math.abs(x)<=11&&Math.abs(z)<=8)?(.022+.024*seed)*Math.sin(Math.PI*age):0;
     transform.position.set(x,.046+h,z);transform.scale.set(size,size*(index===3?1.45:3.5),size);
     transform.rotation.set(Math.sin(a)*.53,a,-Math.cos(a)*.53);transform.updateMatrix();sparks.setMatrixAt(i,transform.matrix);
   }
   sparks.instanceMatrix.needsUpdate=true;
 }};
}
