import * as T from 'three';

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

const loader = new T.TextureLoader();
const cache = new Map();
export const assetURL = name => import.meta.env.BASE_URL + name;
export function texture(name, srgb=false, repeat=false) {
  if (!cache.has(name)) {
    const t=loader.load(assetURL(name));
    if(srgb)t.colorSpace=T.SRGBColorSpace;
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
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
  const heroTexture=texture('textures/art/witcher_hero.png',true);
  heroTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();heroTexture.needsUpdate=true;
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
  const combine = new T.ShaderMaterial({uniforms:{...common,tSoft:{value:soft.texture},moon:{value:0}},
    vertexShader:screenVertex,depthTest:false,depthWrite:false,
    fragmentShader:/* glsl */`
      varying vec2 vUv;
      uniform sampler2D tScene,tDepth,tSoft;
      uniform vec2 pixel;
      uniform vec3 projection;
      uniform float moon;
      ${sampleDepth}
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
    render(night,focusDepth,chestY,band,strength) {
      common.dofStrength.value=strength;
      focusStrip.set(chestY,band);
      projection.z=focusDepth;
      combine.uniforms.moon.value=night;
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
