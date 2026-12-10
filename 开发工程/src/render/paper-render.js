import * as T from 'three';
import {loadedImage} from '../core/assets.js';

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const sampleDepth = /* glsl */ `
uniform vec2 focusStrip;
uniform float dofStrength;
float depthAt(vec2 p) {
  float z=texture2D(tDepth,p).x;
  return projection.x*projection.y/(projection.y-z*(projection.y-projection.x));
}
float focusAt(float z,vec2 p) {
  float offset=abs(z-projection.z);
  float shallow=smoothstep(3.1,10.4,offset);
  float dy=abs(p.y-focusStrip.x);
  float tilt=smoothstep(focusStrip.y,.49,dy);
  return dofStrength*max(shallow*.58,tilt*.89)*smoothstep(focusStrip.y,focusStrip.y+.17,dy);
}
vec3 colorAt(vec2 p) { return texture2D(tScene,p).rgb; }`;

const screenRain = /* glsl */ `
uniform float rainAmount,rainTime;
float rainHash(vec2 cell) {
  vec3 hash=fract(vec3(cell.xyx)*.1031);
  hash+=dot(hash,hash.yzx+33.33);
  return fract((hash.x+hash.y)*hash.z);
}
float rainStreak(vec2 screen,vec2 grid,float speed,float density) {
  vec2 path=vec2(screen.x-screen.y*.23,screen.y)*grid+vec2(0.,rainTime*speed);
  vec2 cell=floor(path), local=fract(path);
  float seed=rainHash(cell);
  float center=.15+.70*rainHash(cell+vec2(9.,5.));
  float offset=local.y-.18-.23*rainHash(cell+vec2(2.,17.));
  float tail=mix(.24,.53,rainHash(cell+vec2(40.,14.)));
  float profile=smoothstep(-.05,.06,offset)*(1.-smoothstep(.09,tail,offset));
  float width=.027+.012*seed, aa=max(.018,fwidth(path.x)*.62);
  float line=1.-smoothstep(width,width+aa,abs(local.x-center));
  return line*profile*step(seed,density);
}
vec3 applyScreenRain(vec3 sceneColor,vec2 uv) {
  vec2 screen=vec2(uv.x*pixel.y/pixel.x,uv.y);
  vec2 fromCenter=(uv-.5)*vec2(1.,.86);
  float edge=smoothstep(.22,.53,length(fromCenter));
  float amount=clamp(rainAmount/1.5,0.,1.);
  float nearRain=rainStreak(screen,vec2(76.,13.),15.,.035+amount*.058);
  float farRain=rainStreak(screen+vec2(.31,.17),vec2(109.,25.),13.,.050+amount*.064);
  float light=(.74*nearRain+.34*farRain)*sqrt(amount)*mix(.33,.94,edge);
  sceneColor+=light*vec3(.21,.33,.46);

  // Use the same horizontal space for both edges and the center. Only the
  // droplet size uses aspect-correct units so it stays round across viewports.
  float columns=24.;
  float column=floor(uv.x*columns);
  float aspect=pixel.y/pixel.x;
  float laneWidth=aspect/columns;
  float seed=rainHash(vec2(column,23.));
  float cycle=rainTime*(.56+.18*seed)+seed*13.;
  float age=fract(cycle);
  float generation=floor(cycle);
  float variation=rainHash(vec2(column,generation+152.));
  float radius=min(.36*laneWidth,mix(.006,.021,variation*variation));
  float margin=1.04*radius/laneWidth+.025;
  float centerInLane=mix(margin,1.-margin,rainHash(vec2(column,generation+84.)));
  centerInLane+=.02*sin(age*9.+seed*8.);
  float centerX=(column+centerInLane)/columns;
  float edgeDensity=smoothstep(.10,.47,abs((column+.5)/columns-.5));
  float spawnChance=mix(.18,.85,edgeDensity)*mix(.55,1.,amount);
  float appears=step(rainHash(vec2(column+37.,generation+211.)),spawnChance);
  float centerY=1.04-1.10*age;
  vec2 drop=vec2((uv.x-centerX)*aspect,(uv.y-centerY)*.83);
  float distanceToDrop=length(drop)/radius;
  float bead=1.-smoothstep(.78,1.04,distanceToDrop);
  float above=uv.y-centerY;
  float trailWidth=radius*(.20+.20*(1.-smoothstep(0.,.075,above)));
  float trail=(1.-smoothstep(trailWidth*.45,trailWidth,abs(drop.x)))
    *smoothstep(.002,.015,above)*(1.-smoothstep(.035,.085,above));
  float life=smoothstep(0.,.025,age)*(1.-smoothstep(.96,1.,age));
  float wet=sqrt(amount)*appears*life;
  float mask=max(bead,trail*.52)*wet;
  if(mask>.002) {
    vec2 offset=vec2(drop.x*pixel.x/pixel.y,-drop.y)*(.40*bead+.14*trail);
    vec3 refracted=colorAt(clamp(uv+offset,vec2(0.),vec2(1.)));
    sceneColor=mix(sceneColor,refracted*.83,mask*.86);
    float rim=(1.-smoothstep(.04,.23,abs(distanceToDrop-.88)))*bead;
    float glint=smoothstep(.35,.92,dot(normalize(drop+vec2(.0001)),vec2(-.51,.86)));
    sceneColor+=wet*(rim*(.07+.33*glint)+trail*.08)*vec3(.32,.42,.48);
  }
  return sceneColor;
}`;

const cache = new Map();
export function texture(name, srgb=false, repeat=false) {
  if (!cache.has(name)) {
    const t=new T.Texture(loadedImage(name));
    if(srgb)t.colorSpace=T.SRGBColorSpace;
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
    t.needsUpdate=true;
    cache.set(name,t);
  }
  return cache.get(name);
}

// Sample the physical stock independently of the illustration's atlas rectangle.
export function stockMaterial(options={},page=false) {
  const material=new T.MeshStandardMaterial({roughness:.97,metalness:0,side:T.DoubleSide,...options});
  const stem='textures/paper/'+(page?'page':'card');
  material.normalMap=texture(stem+'_normal.jpg',false,true);
  material.normalScale.setScalar(page?.105:.096);
  material.roughnessMap=texture('textures/paper/paper_rough.png',false,true);
  material.onBeforeCompile=s=>{
    s.uniforms.stockFiber={value:texture(stem+'_albedo.png',false,true)};
    s.vertexShader='varying vec2 fiberUV;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      fiberUV=${page?'position.xz*.12':'(position.xy+position.z*vec2(.83,.37))*1.7'};
      vNormalMapUv=fiberUV;
      vRoughnessMapUv=fiberUV;`);
    s.fragmentShader='uniform sampler2D stockFiber; varying vec2 fiberUV;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb *= .73+.47*texture2D(stockFiber,fiberUV).rgb;`);
  };
  material.customProgramCacheKey=()=>page?'page-stock':'card-stock';
  return material;
}
export function createPaperMaterial({map=null,glow=false}={}) {
  const mat=stockMaterial({map,vertexColors:!map},!!map);
  if(glow){
    const original=mat.onBeforeCompile;
    mat.onBeforeCompile=s=>{original(s);s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*1.4;');};
    mat.customProgramCacheKey=()=>'pigment-glow';
  }
  return mat;
}

export function createPaperRender(renderer,scene,camera) {
  const depth = new T.DepthTexture(1,1,T.UnsignedIntType);
  const sharp = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:depth,samples:Math.min(4,renderer.capabilities.maxSamples)});
  const soft = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const quad = new T.Mesh(new T.PlaneGeometry(2,2));
  const screen = new T.Scene();
  screen.add(quad);
  const view = new T.Camera();
  const pixel = new T.Vector2();
  const projection=new T.Vector3(camera.near,camera.far,34);
  const focusStrip=new T.Vector2(.5,.16);
  const common={dofStrength:{value:1},focusStrip:{value:focusStrip},tScene:{value:sharp.texture},tDepth:{value:depth},pixel:{value:pixel},projection:{value:projection}};

  const half = new T.ShaderMaterial({uniforms:common,vertexShader:screenVertex,depthTest:false,depthWrite:false,
    fragmentShader:/* glsl */`
      varying vec2 vUv;
      uniform vec2 pixel;
      uniform vec3 projection;
      uniform sampler2D tScene,tDepth;
      ${sampleDepth}
      void main() {
        float center=depthAt(vUv);
        float coc=focusAt(center,vUv);
        float blurRadius=mix(.8,10.5,clamp(coc,0.,1.));
        vec3 blur=colorAt(vUv)*1.4;
        float weight=1.4;
        float ao=0.;
        float slope=clamp((abs(dFdx(center))+abs(dFdy(center)))*1.7,.032,.33);
        for(int i=0;i<17;i++) {
          float angle=float(i)*2.39996;
          vec2 dir=vec2(cos(angle),sin(angle));
          vec2 tap=vUv+dir*pixel*blurRadius*sqrt((float(i)+.4)/17.);
          float z=depthAt(tap);
          vec3 color=colorAt(tap);
          float w=(1.-.54*float(i)/17.)*mix(.76,1.,clamp((center-z)*.15+.60,0.,1.));
          blur+=color*w;weight+=w;
          if(i<7) {
            float gap=center-depthAt(vUv+dir*pixel*(2.5+float(i)*1.6));
            ao+=smoothstep(slope,.63+slope,gap)*(1.-smoothstep(1.15,3.40,gap));
          }
        }
        gl_FragColor=vec4(blur/weight,ao/7.);
      }`});
  const combine = new T.ShaderMaterial({uniforms:{...common,tSoft:{value:soft.texture},moon:{value:0},rainAmount:{value:0},rainTime:{value:0}},
    vertexShader:screenVertex,depthTest:false,depthWrite:false,
    fragmentShader:/* glsl */`
      varying vec2 vUv;
      uniform sampler2D tScene,tDepth,tSoft;
      uniform vec2 pixel;
      uniform vec3 projection;
      uniform float moon;
      ${sampleDepth}
      ${screenRain}
      void main() {
        vec4 soft=texture2D(tSoft,vUv);
        float coc=focusAt(depthAt(vUv),vUv);
        vec3 sharp=colorAt(vUv);
        vec3 diffuse=mix(sharp,soft.rgb,smoothstep(.09,.83,coc)*.88);
        diffuse*=1.-soft.a*.46;
        vec3 bloom=vec3(0.);
        for(int i=0;i<6;i++) {
          float angle=float(i)*2.39996;
          vec2 offset=vec2(cos(angle),sin(angle))*pixel*(3.+float(i)*2.9);
          bloom+=max(texture2D(tSoft,vUv+offset).rgb-vec3(1.13),vec3(0.));
        }
        diffuse+=bloom*.079;
        diffuse*=1.-mix(.23,.36,moon)*smoothstep(.25,.75,length((vUv-.5)*vec2(1.,.88)));
        diffuse+=vec3(.012,.015,.026)*moon;
        if(rainAmount>0.) diffuse=applyScreenRain(diffuse,vUv);
        gl_FragColor=vec4(diffuse,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  return {
    resize(w,h) {
      sharp.setSize(w,h);
      soft.setSize(Math.max(1,w>>1),Math.max(1,h>>1));
      pixel.set(1/w,1/h);
    },
    render(night,focusDepth,chestY,band,strength,rain=0,time=0) {
      common.dofStrength.value=strength;
      focusStrip.set(chestY,band);
      projection.z=focusDepth;
      combine.uniforms.moon.value=night;
      combine.uniforms.rainAmount.value=rain;
      combine.uniforms.rainTime.value=time;
      renderer.setRenderTarget(sharp);
      renderer.render(scene,camera);
      quad.material=half;
      renderer.setRenderTarget(soft);
      renderer.render(screen,view);
      quad.material=combine;
      renderer.setRenderTarget(null);
      renderer.render(screen,view);
    },
  };
}
