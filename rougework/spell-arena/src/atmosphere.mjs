import {flightGLSL} from './flight-volume.mjs';
import * as THREE from 'three';

// Tileable band-limited turbulence. The same volume moves with the gas in all three axes.
function turbulence(){
  const size=64, data=new Uint8Array(size**3);
  let seed=59;
  const grids=[5,11,23,47].map(n=>{
    const a=new Float32Array(n**3);
    for(let i=0;i<a.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;a[i]=seed/4294967296;}
    return {n,a};
  });
  const smooth=x=>x*x*(3-2*x);
  for(let k=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let value=0;
    grids.forEach(({n,a},oct)=>{
      const x=i*n/size,y=j*n/size,z=k*n/size,X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);
      const u=smooth(x-X),v=smooth(y-Y),w=smooth(z-Z);
      for(let c=0;c<2;c++)for(let b=0;b<2;b++)for(let d=0;d<2;d++)
        value+=a[((Z+c)%n*n+(Y+b)%n)*n+(X+d)%n]*(d?u:1-u)*(b?v:1-v)*(c?w:1-w)*[.54,.26,.14,.06][oct];
    });
    data[(k*size+j)*size+i]=Math.round(value*255);
  }
  const t=new THREE.Data3DTexture(data,size,size,size);
  t.format=THREE.RedFormat;t.minFilter=t.magFilter=THREE.LinearFilter;
  t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.unpackAlignment=1;t.needsUpdate=true;return t;
}

const passVertex='varying vec2 U; void main(){ U=uv; gl_Position=vec4(position.xy,0.,1.); }';
const gasShader=`
precision highp sampler3D;
varying vec2 U;uniform sampler2D base,depth;uniform sampler3D field;
uniform vec3 impactScale;uniform float intensity,groundWind,mist;uniform mat4 unproject;uniform vec3 direction,center;uniform float farSpan,t,life,hitYaw,hammerY;uniform int kind;
float noise3(vec3 p){return texture(field,p).r;}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ball(vec3 p,vec3 at,vec3 radii){return 1.-length((p-at)/radii);}
${flightGLSL}
void main(){
 vec3 bg=texture2D(base,U).rgb;
 vec3 worldNear=(unproject*vec4(U*2.-1.,-1.,1.)).xyz;
 float opaqueDistance=texture2D(depth,U).x*farSpan;
 bg=airborne(bg,worldNear,direction,opaqueDistance);
 if(kind<0){gl_FragColor=vec4(bg,1);return;}
 vec3 ro=(worldNear-center)/impactScale;
 vec3 rd=direction/impactScale;
 vec3 a=(vec3(-3.85,-.02,-3.85)-ro)/rd,b=(vec3(3.85,6.1,3.85)-ro)/rd;
 vec3 lo=min(a,b),hi=max(a,b);
 float first=max(0.,max(max(lo.x,lo.y),lo.z));
 float last=min(min(min(hi.x,hi.y),hi.z),opaqueDistance);
 if(first>=last){gl_FragColor=vec4(bg,1);return;}
 float age=max(t,0.),fade=1.-smoothstep(life*.55,life,t),grow=.18+.82*(1.-exp(-age*8.));
 float stepLen=(last-first)/48., jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float trans=1.;vec3 L=vec3(0);
 for(int i=0;i<48;i++){
  vec3 p=ro+rd*(first+(float(i)+jitter)*stepLen);
  vec3 q=p/grow;float y=q.y,r=length(q.xz);
  vec3 flow=q;flow.y-=age*1.18;
  float n=noise3(flow*.245+vec3(.19,.7,.31)),fine=noise3(flow*.64+vec3(n*.31,0.,age*.14));
  float warp=(n-.50)*1.45+(fine-.50)*.48;
  float den=0.;vec3 col=vec3(0);
  if(kind==0){
   float lift=min(age*1.22,1.6),cool=smoothstep(.54,1.95,age);
   float core=ball(q,vec3(0,.76+lift,0),vec3(1.70,1.50,1.48));
   core=max(core,ball(q,vec3(-.72,1.57+lift,.27),vec3(.98,1.10,.97)));
   core=max(core,ball(q,vec3(.97,1.05+lift,-.32),vec3(.92,1.12,1.03)));
   core=max(core,ball(q,vec3(-.19,.35,.06),vec3(2.25,.70,2.04)));
      float tendril=ball(q,vec3(.51,1.68+lift,-.38),vec3(.62,1.70,.61));
   core=max(core,tendril);
   float billow=core+warp;
   den=smoothstep(-.08,.37,billow)*2.75;
   float heat=clamp(core*.68+warp*1.90+.20-cool*.99-.07*y+.09*sin(q.x*3.+q.z*2.-age*5.),0.,1.);
   float sootLight=.14+.78*smoothstep(.33,.72,n+.045*y);
   col=mix(vec3(.032,.025,.029),vec3(.25,.17,.14),sootLight)*(.74+.38*y);
   col=mix(col,vec3(1.62,.081,.005),smoothstep(.09,.42,heat));
   col=mix(col,vec3(3.65,.78,.032),smoothstep(.35,.70,heat));
   col=mix(col,vec3(5.8,2.65,.47),smoothstep(.66,1.,heat));
  }else if(kind==2){
   vec2 forward=vec2(sin(hitYaw),cos(hitYaw));
   float along=dot(q.xz,forward),side=dot(q.xz,vec2(forward.y,-forward.x));
   float front=.22+2.62*(1.-exp(-age*2.4));
   float d=length(vec2(along,side*.86));
   float fan=exp(-pow((d-front)/(.42+.21*age),2.))*smoothstep(-1.4,.82,along+.34);
   float height=.32+.59*fan+.18*warp;
   den=(1.34*fan*exp(-pow((y-.24)/height,2.))+.39*exp(-d*d*.41-2.9*y))*smoothstep(.22,.73,n+.26*fan)*exp(-.65*age);
   den*=groundWind*(1.-smoothstep(.22,1.25,age)*.72);
   col=mix(vec3(.10,.083,.066),vec3(.71,.61,.49),smoothstep(.31,.75,n+.13*y));
  }else if(kind==3){
   float pool=ball(q,vec3(.13,.43,0),vec3(2.25,.64,1.85));
   float puff=ball(q,vec3(-.55,.93+age*.31,.35),vec3(1.1,.85,1.09));
   float plume=max(pool,puff)+warp*.84;
   den=smoothstep(-.08,.46,plume)*.21;
   col=mix(vec3(.047,.092,.022),vec3(.64,1.08,.14),smoothstep(.26,.79,n+.12*plume));
  }else if(kind==4){
   vec3 v=q-vec3(0,1.26,0); v.xz=turn(.4*age)*v.xz;
   float ring=length(vec2(length(v.xz)-1.18,v.y*.78));
   float smoke=.36-ring+warp*.81;
   den=smoothstep(-.19,.37,smoke)*2.05;
   col=mix(vec3(.018,.009,.041),vec3(.53,.14,.83),smoothstep(.39,.78,n+.12*smoke));
  }else{
   float low=ball(q,vec3(0,.16,0),vec3(2.3,.60,2.0));
   float ring=1.-abs(r-(.46+min(2.5,age*3.5)))/.78-y/.87;
   den=smoothstep(-.1,.5,max(low*.66,ring)+warp*.72)*.80*exp(-age*1.18);
      col=kind==1?vec3(.40,.74,.96):vec3(1.13,.74,.33);
   if(kind==5){
    float column=exp(-r*r*2.7)*exp(-y*.32-age*4.)*smoothstep(.0,.18,y);
    float rays=pow(.5+.5*cos(atan(q.z,q.x)*10.+warp),8.);
        if(t>=0.){col+=vec3(3.15,1.49,.27)*column;den+=column*(.19+.67*rays);}
    else {den=0.;col=vec3(1.38,.79,.27);}
    vec3 rel=p-vec3(0.,hammerY+.70,0.);rel.xz=turn(.33)*rel.xz;
    float rain=noise3(rel*vec3(.67,.12,.65)+vec3(.16,-t*.27,.71));
    float strands=pow(.5+.5*sin(rel.x*21.+rain*16.+rel.z*14.+t*4.),3.);
    float lengthwise=exp(-abs(rel.x)*.72);
    float drop=smoothstep(-.42,-.04,t);
    float curtain=exp(-pow(abs(rel.x)/1.81,6.)-pow(rel.z/.66,2.))*exp(-max(0.,rel.y)*mix(2.1,.87,drop));
    curtain*=smoothstep(-.94,-.32,rel.y)*(.16+.84*strands)*smoothstep(.22,.72,rain);
    float veil=curtain*smoothstep(-.82,-.55,t)*(1.-smoothstep(.10,.92,t));
    col=mix(col,vec3(1.92,.91,.22),clamp(veil*2.,0.,1.));den+=veil*.83*mist;
   }
  }
  float opacity=1.-exp(-max(0.,den)*stepLen*fade*intensity);
  L+=trans*opacity*col;trans*=1.-opacity;if(trans<.013)break;
 }
 gl_FragColor=vec4(L+bg*trans,1.);
}`;

export function createAtmosphere(renderer,scene,camera){
 const hdr=renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType;
 const target=()=>new THREE.WebGLRenderTarget(1,1,{type:hdr,depthBuffer:false});
 const opaque=target(),lit=target(),alternate=target(),glowA=target(),glowB=target();
 opaque.depthBuffer=true;opaque.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
 const screen=new THREE.Scene(),screenCam=new THREE.Camera(),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));
 quad.frustumCulled=false;screen.add(quad);
 const material=(frag,values)=>new THREE.ShaderMaterial({uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}])),vertexShader:passVertex,fragmentShader:frag,depthTest:false,depthWrite:false});
 const gas=material(gasShader,{base:opaque.texture,depth:opaque.depthTexture,field:turbulence(),unproject:new THREE.Matrix4(),direction:new THREE.Vector3(),center:new THREE.Vector3(),farSpan:1,hammerY:0,t:0,life:1,kind:-1,hitYaw:0,flying:-1,flightPath:Array.from({length:6},()=>new THREE.Vector3()),flightDir:new THREE.Vector3(),flightSide:new THREE.Vector3(),flightUp:new THREE.Vector3(),flightMin:new THREE.Vector3(),flightMax:new THREE.Vector3(),flightTime:0,flightGain:1,flightSize:1,swirl:1,smoke:1,sootAmount:1,iceMist:1,intensity:1,groundWind:1,mist:1,impactScale:new THREE.Vector3(1,1,1)});
 const blur=material(`varying vec2 U;uniform sampler2D tex;uniform vec2 delta;uniform float threshold;
 vec3 tap(vec2 p){vec3 c=min(texture2D(tex,p).rgb,vec3(5.));return c*max(0.,1.-threshold/max(.001,max(max(c.r,c.g),c.b)));}
 void main(){vec3 s=tap(U)*.227027;s+=.316216*(tap(U+delta*1.384615)+tap(U-delta*1.384615));s+=.070270*(tap(U+delta*3.230769)+tap(U-delta*3.230769));gl_FragColor=vec4(s,1.);}`,{tex:null,delta:new THREE.Vector2(),threshold:0});
 const finish=material(`varying vec2 U;uniform sampler2D base,glow;void main(){vec3 c=texture2D(base,U).rgb+.35*texture2D(glow,U).rgb;gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,{base:lit.texture,glow:glowB.texture});
 const run=(mat,out)=>{quad.material=mat;renderer.setRenderTarget(out);renderer.render(screen,screenCam);};
 return (volumes)=>{
   const w=renderer.domElement.width,h=renderer.domElement.height;
   if(opaque.width!==w||opaque.height!==h){opaque.setSize(w,h);lit.setSize(w,h);alternate.setSize(w,h);glowA.setSize(Math.max(1,w>>2),Math.max(1,h>>2));glowB.setSize(glowA.width,glowA.height);}
   renderer.setRenderTarget(opaque);renderer.render(scene,camera);
   const u=gas.uniforms;
   u.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);camera.getWorldDirection(u.direction.value);u.farSpan.value=camera.far-camera.near;
   let previous=opaque;
   for(const volume of volumes){
    const {kind,t,life,center,yaw,flight,height,scale,params,power}=volume;
    const impact=t>=(kind===5?-.82:0)&&t<life?kind:-1;
    if(impact<0&&flight.airborne<0)continue;
    u.kind.value=impact;u.center.value.copy(center);u.hammerY.value=height;u.t.value=t;u.life.value=life;
    u.hitYaw.value=yaw;u.flying.value=flight.airborne;u.impactScale.value.copy(scale);
    u.intensity.value=params.intensity*power;u.groundWind.value=params.groundWind??1;u.mist.value=params.mist??1;
    if(flight.airborne>=0){
     u.flightPath.value=flight.nodes;u.flightDir.value=flight.dir;u.flightSide.value=flight.side;u.flightUp.value=flight.up;
     u.flightMin.value=flight.min;u.flightMax.value=flight.max;u.flightTime.value=flight.clock*(params.flame??1);
     u.flightSize.value=Math.max(.025,flight.strength);u.flightGain.value=params.intensity*power;
     u.swirl.value=params.spin??params.swirl??1;u.smoke.value=params.smoke??0;u.sootAmount.value=params.soot??1;u.iceMist.value=params.vapor??1;
    }
    u.base.value=previous.texture;const out=previous===lit?alternate:lit;run(gas,out);previous=out;
   }
   finish.uniforms.base.value=previous.texture;
   const b=blur.uniforms;b.tex.value=previous.texture;b.threshold.value=.83;b.delta.value.set(1.35/glowA.width,0);run(blur,glowA);
   b.tex.value=glowA.texture;b.threshold.value=0;b.delta.value.set(0,1.35/glowB.height);run(blur,glowB);run(finish,null);
 };
}





