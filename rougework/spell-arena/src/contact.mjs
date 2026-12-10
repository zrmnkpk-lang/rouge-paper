import * as THREE from 'three';
export function makeContact(parent) {
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},life:{value:1},kind:{value:0},ink:{value:new THREE.Color()}},
 vertexShader:`varying vec2 U;varying vec3 W;void main(){U=uv;vec4 p=modelMatrix*vec4(position,1.);W=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
 fragmentShader:`varying vec2 U;varying vec3 W;uniform float t,life;uniform int kind;uniform vec3 ink;
 float hash(vec2 p){return fract(sin(dot(p,vec2(19.21,57.34)))*4758.89);}
 void main(){if(abs(W.x)>11.||abs(W.z)>8.)discard;vec2 p=(U-.5)*7.;float r=length(p);float a=atan(p.y,p.x);
 float rise=1.-exp(-t*8.);float fall=1.-smoothstep(.59*life,life,t);
 float d=r/(rise+.04);float outer=1.95+.31*sin(5.*a)+.19*cos(9.*a+2.)+.12*sin(18.*a+r*2.);
 float residue=(1.-smoothstep(.40,outer+.4,d))*(.77+.23*hash(floor(p*41.)));
 float branch=abs(sin(a*6.+.38*sin(r*6.+floor(a*5.))+.13*sin(r*16.)));
 float veins=(1.-smoothstep(.015,.088,branch*r))*(1.-smoothstep(1.4,2.63,d))*smoothstep(.24,.72,r);
 float pulse=exp(-pow((r-(.3+2.6*(1.-exp(-t*6.))))/.075,2.))*exp(-t*4.)*(.55+.45*sin(a*7.+t));
 vec3 hue=kind==0?vec3(.023,.011,.008):kind==1?vec3(.14,.33,.46):kind==3?vec3(.042,.072,.013):vec3(.023,.018,.031);
 float crack=veins*(kind==0?exp(-t*.9):kind==1?.87:kind==5?.8:.17);
 vec3 color=mix(hue,ink*2.9,clamp(crack+pulse,0.,1.));
 gl_FragColor=vec4(color,clamp(residue*.87+crack+pulse,0.,1.)*fall);}`});
 const decal=new THREE.Mesh(new THREE.PlaneGeometry(7,7),material);decal.rotation.x=-Math.PI/2;decal.position.y=.009;decal.renderOrder=1;parent.add(decal);
 return(k,t,life,color)=>{decal.visible=t>=0;const u=material.uniforms;u.kind.value=k;u.t.value=Math.max(0,t);u.life.value=life;u.ink.value.setHex(color);};
}

