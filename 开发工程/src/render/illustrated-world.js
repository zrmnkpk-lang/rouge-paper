import { bookVision, foldFraction, inVision, paperWind, plantGrowth } from '../core/book-vision.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stockMaterial, texture } from './paper-render.js';
import { createSightlines, createCardHitTest, fadeOpacity } from './scenery-occlusion.js';
import { createFlyingArrows } from './hunter-bow.js';
import { createHunter } from './hunter.js';
import { createHunterLantern } from './hunter-lantern.js';
import { ENEMY_HIT_SECONDS, hitFlash, shieldRaised } from './combat-feedback.js';
import { ENEMIES, cardWidthFactor } from '../core/monster-data.js';
import { loadBytes, loadJSON, loadPublicBytes } from '../core/assets.js';
import { MAP, OUTER_MAP, WEALD, sites, clues, lamps, animals as denizens, marsh, river, streamCenter, villageArea, treeHeight, treeRank, treeGrowth, buildings, villageTrees, trees, heightAt, surfaceHeight, trailDistance, canStand, inSightWindow, puzzleNodes, braziers, playableSDF, waterSDF, naturalBarriers, riverChannels } from '../core/weald-map.js';
import { randomSource } from './weald-terrain.js';

const artPath='textures/art/';
const yaw=.36;
const halfTurn=Math.PI/2;
const json=name=>loadJSON(artPath+name+'.json');
const transform=new T.Object3D();
const ease=(old,n,dt)=>T.MathUtils.lerp(old,n,dt===0?1:1-Math.exp(-dt*11));

function cardBatch(scene,name,size,capacity,actors=false,luminous=false,translucent=false) {
  const map=texture(artPath+name,true);
  const clock={value:0}, moon={value:0};let cameraYaw=yaw;
  const g=new T.PlaneGeometry(1,1,actors?18:1,actors?18:1).translate(0,.5,0);
  // Transparent margin lets the burst extend beyond tightly cropped sprite bounds.
  if(actors)g.scale(1.08,1.08,1).translate(0,-.04,0);
  const rect=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const rim=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  g.setAttribute('rect',rect);g.setAttribute('character',rim);
  const material=stockMaterial({map,alphaTest:luminous?.025:.48,roughness:.93,transparent:luminous||translucent,depthWrite:!(luminous||translucent)});
  if(translucent)material.forceSinglePass=true;
  const depth=new T.MeshDepthMaterial({map,alphaTest:.48,depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  for(const mat of [material,depth]){
    const orig=mat.onBeforeCompile.bind(mat);
    mat.onBeforeCompile=s=>{
      orig(s);
      s.vertexShader='attribute vec4 rect; attribute vec3 character; varying vec3 rimStyle; varying vec4 spriteBounds;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vMapUv=rect.xy+(${actors?'vMapUv*1.08-.04':'vMapUv'})*rect.zw;
        spriteBounds=vec4(rect.xy,rect.xy+rect.zw);rimStyle=character;`);
      if(actors)s.fragmentShader='varying vec4 spriteBounds;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        if(any(lessThan(vMapUv,spriteBounds.xy))||any(greaterThan(vMapUv,spriteBounds.zw)))diffuseColor.a=0.;`);
      if(actors){
        s.uniforms.puppetTime=clock; s.uniforms.inkMoon=moon;
        s.vertexShader='uniform float puppetTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          float lamp=character.x*smoothstep(.76,.84,uv.x)*(1.-smoothstep(.50,.66,uv.y));
          transformed.x+=lamp*(.65-uv.y)*.09*sin(puppetTime*5.2-.7);`);
      }
      if(mat===material){
        s.vertexShader=s.vertexShader.replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
          vec3 N=normalize(vec3(.70*sin(.36),.72,.70*cos(.36)));
          transformedNormal=mat3(viewMatrix)*N;`);
        s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
        if(actors)s.fragmentShader='uniform float inkMoon; varying vec3 rimStyle;\n'+s.fragmentShader
          .replace('#include <alphatest_fragment>',`
            float hit=rimStyle.z, hitEdge=0., silhouette=diffuseColor.a;
            if(hit>.001){
              float radius=mix(2.2,3.,hit)*smoothstep(0.,.28,hit);
              vec2 dx=dFdx(vMapUv)*radius, dy=dFdy(vMapUv)*radius;
              float nearAlpha=0.,farAlpha=1.;
              for(int k=0;k<8;k++){
                float a=float(k)*.78539816;
                vec2 probe=vMapUv+cos(a)*dx+sin(a)*dy;
                float sampleAlpha=texture2D(map,clamp(probe,spriteBounds.xy,spriteBounds.zw)).a;
                if(any(lessThan(probe,spriteBounds.xy))||any(greaterThan(probe,spriteBounds.zw)))sampleAlpha=0.;
                nearAlpha=max(nearAlpha,sampleAlpha);farAlpha=min(farAlpha,sampleAlpha);
              }
              hitEdge=smoothstep(.20,.72,nearAlpha-farAlpha);
              diffuseColor.a=max(silhouette,nearAlpha);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.2542,.1946),.30*smoothstep(.72,.78,hit));
            }
            #include <alphatest_fragment>`)
          .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          vec2 px=max(fwidth(vMapUv)*1.65,vec2(.00001));
          float edge=1.-min(min(texture2D(map,vMapUv+vec2(px.x,0.)).a,texture2D(map,vMapUv-vec2(px.x,0.)).a),
                            min(texture2D(map,vMapUv+vec2(0.,px.y)).a,texture2D(map,vMapUv-vec2(0.,px.y)).a));
          vec3 cold=mix(vec3(.342,.687,.913),vec3(1.,.181,.117),rimStyle.y);
          float strength=mix(.22,.38,rimStyle.y);
          totalEmissiveRadiance+=edge*mix(cold,vec3(1.,.896,.701),rimStyle.x)*mix(strength,.28,rimStyle.x)
                               *(.74+.26*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.));`)
          .replace('#include <opaque_fragment>',`vec3 skyPrint=diffuseColor.rgb*mix(vec3(.94,.91,.84),vec3(.79,.87,1.05),inkMoon);
            outgoingLight=mix(outgoingLight,skyPrint,.42)+.40*totalEmissiveRadiance;
            // Linear-light equivalents of #FF241C and its 0.95 peak emission.
            vec3 crimson=vec3(1.,.01764,.01161);
            float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
            float burst=hit*hitEdge*(.93+.07*grazing);
            outgoingLight=mix(outgoingLight,crimson,burst)+crimson*.95*burst;
            if(silhouette<.48)outgoingLight=crimson*(.62+.95*hit);
            #include <opaque_fragment>`);
        if(translucent)s.fragmentShader='varying vec3 rimStyle;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',
          '#include <alphatest_fragment>\ndiffuseColor.a*=rimStyle.z;');
        if(luminous)s.fragmentShader='varying vec3 rimStyle;\n'+s.fragmentShader
          .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.a*=rimStyle.y;')
          .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.57,1.13,1.43)*(.25+.75*diffuseColor.rgb)*rimStyle.y;');
        if(name==='witcher_mechanisms.png')s.fragmentShader=(translucent?'':'varying vec3 rimStyle;\n')+s.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.16,.69,.62)*rimStyle.y*(.45+diffuseColor.g);');
      }
    };
    mat.customProgramCacheKey=()=>name+(translucent?'translucent':'')+(luminous?'light':'')+(mat===depth?'depth':'stock');
  }
  const mesh=new T.InstancedMesh(g,material,capacity);
  mesh.name=translucent?(name==='atlas.webp'?'Translucent trees':'Translucent structures'):luminous?'silver-bolt-light':name;mesh.castShadow=!luminous;mesh.receiveShadow=!luminous;mesh.customDepthMaterial=depth;
  mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);
  return {get count(){return mesh.count;},begin(angle=yaw,time=0,night=0){mesh.count=0;cameraYaw=angle;clock.value=time;moon.value=night;},put(frame,x,y,z,h,face=1,rock=0,fold=0,hero=0,warning=0,angle=yaw,width=1,hit=0){
    if(!frame||h<.012||mesh.count>=capacity)return;
    const i=mesh.count++, [W,H]=size;
    const [u,v,w,hp]=frame.rect??[frame.x,frame.y,frame.w,frame.h];
    rect.setXYZW(i,u/W,1-(v+hp)/H,w/W,hp/H);
    rim.setXYZ(i,hero,warning,hit);
    const printOffset=actors&&frame.ax!==undefined?(w/2-frame.ax)*h/hp*face*width:0;
    transform.position.set(x+Math.cos(cameraYaw)*printOffset,y,z-Math.sin(cameraYaw)*printOffset);transform.rotation.set(fold,angle+cameraYaw-yaw,rock,'YXZ');
    transform.scale.set(h*w/hp*face*width,h,1);
    transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  },end(){mesh.instanceMatrix.needsUpdate=true;rect.needsUpdate=true;if(actors||luminous||translucent||name==='witcher_mechanisms.png')rim.needsUpdate=true;}};
}

// Keep the authored articulated glTF transforms and its glTF top-left UV1 atlas convention.
function houseGeometry(root,pattern) {
  const parts=[[],[]];
  root.updateWorldMatrix(true,true);
  root.traverse(node=>{
    if(!node.isMesh||!pattern.test(node.name))return;
    const g=node.geometry.index?node.geometry.toNonIndexed():node.geometry.clone();
    g.applyMatrix4(node.matrixWorld);
    parts[node.material.name==='glow'?1:0].push(g);
  });
  return parts.map(list=>list.length?mergeGeometries(list):null);
}
function installBuildings(scene,tiles,{millWheel,structures}) {
  const map=texture(artPath+'atlas.webp',true).clone();
  map.flipY=false;map.needsUpdate=true;
  const material=stockMaterial({vertexColors:true});
  const original=material.onBeforeCompile;
  material.onBeforeCompile=s=>{
    original(s);s.uniforms.printAtlas={value:map};
    s.vertexShader='attribute vec2 uv1; varying vec2 tileUV;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\ntileUV=uv1;');
    s.fragmentShader='uniform sampler2D printAtlas; varying vec2 tileUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(tileUV.x>.0001){vec4 ink=texture2D(printAtlas,tileUV);if(ink.a<.34)discard;diffuseColor.rgb*=ink.rgb;}`);
  };
  material.customProgramCacheKey=()=>'gltf-printed';
  const windowMat=stockMaterial({vertexColors:true,emissive:0xffb153,emissiveIntensity:1.4});
  const models=[['house',/__house_/],['village',/__cottage_a_/],['manor',/__manor_/],['church',/__(nave_|steeple)/],['village_b',/__house_/],['windmill',/__mill/]];
  const prints=models.map(([name,pattern])=>houseGeometry(tiles.getObjectByName(name),pattern));
  function copyMaterial(source) {
    const copy=source.clone();
    copy.onBeforeCompile=source.onBeforeCompile;
    copy.customProgramCacheKey=source.customProgramCacheKey;
    copy.forceSinglePass=true;
    return copy;
  }
  const houses=buildings.map(([x,z,width,depth,angle,index])=>{
    const [body,glass]=prints[index];
    body.computeBoundingBox();
    const bounds=body.boundingBox,center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3());
    const scale=width/Math.max(extent.x,extent.z);
    const hinge=new T.Group();
    hinge.name='Building '+x+','+z;hinge.position.set(x,heightAt(x,z),z);scene.add(hinge);
    const parts=[];
    for(const [j,geo] of [body,glass].entries())if(geo){
      const geometry=geo.clone().translate(-center.x,-bounds.min.y,-center.z)
        .scale(scale,scale,depth/Math.max(.1,extent.z)).rotateY(angle);
      geometry.computeBoundingBox();geometry.computeBoundingSphere();
      const mesh=new T.Mesh(geometry,copyMaterial(j?windowMat:material));
      mesh.castShadow=!j;mesh.receiveShadow=true;hinge.add(mesh);parts.push(mesh);
    }
    if(index===5){millWheel.material=copyMaterial(millWheel.material);parts.push(millWheel);}
    return {x,z,hinge,parts,glass:glass?parts[1]:null,radius:Math.max(width,depth,extent.y*scale)+2,opacity:1};
  });
  const walls=houses.map(({hinge,parts})=>parts[0].geometry.boundingBox.clone().translate(hinge.position));
  for(const structure of structures){
    for(const part of structure.parts)part.material=copyMaterial(part.material);
    houses.push({...structure,opacity:1});
  }
  function update(player,night,sight,dt,folding){
    for(const house of houses){
      const {x,z,hinge,parts}=house;
      if(hinge){
        const fold=folding?foldFraction(Math.hypot(x-player.x,z-player.z))*halfTurn:0;
        hinge.rotation.x=fold;hinge.scale.z=Math.max(.015,Math.cos(fold));
      }
      if(house.glass)house.glass.material.emissiveIntensity=1.05+night*3.2;
      let blocked=false;
      if(sight.near(x,z,house.radius)){
        blocked=parts.some(mesh=>{
          if(!mesh.visible)return false;
          mesh.updateWorldMatrix(true,false);
          return sight.intersects(mesh);
        });
      }
      const opacity=fadeOpacity(house.opacity,blocked,dt);
      if(opacity===house.opacity)continue;
      house.opacity=opacity;
      for(const {material:mat} of parts){
        const translucent=opacity<1;
        if(mat.transparent!==translucent){
          mat.transparent=translucent;mat.depthWrite=!translucent;mat.needsUpdate=true;
        }
        mat.opacity=opacity;
      }
    }
  }
  return {walls,update};
}

export function loadIllustratedWorld(){
  return Promise.all([
    loadBytes('models/weald-buildings.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,'')),json('atlas'),json('animals'),json('witcher_creatures'),json('witcher_mechanisms'),json('game_icons'),
    loadPublicBytes('models/hunter.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,'')),json('witcher_fx'),
    loadPublicBytes('models/hunter-bow.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,''))]);
}

export function createIllustratedWorld(scene,worldArt,heads,art,castSockets) {
  const [tiles,atlas,fauna,creatures,mechanisms,icons,hero,effects,bowAsset]=worldArt;
  const houses=installBuildings(scene,tiles.scene,art);
  const updateLantern=createHunterLantern(scene,houses.walls);
  const sight=createSightlines(),hitsScenery=createCardHitTest(artPath+'atlas.webp',atlas.size);
  const landscape=cardBatch(scene,'atlas.webp',atlas.size,28000);
  const fadedTrees=cardBatch(scene,'atlas.webp',atlas.size,512,false,false,true);
  const fading=[],cardCenter=new T.Vector3();
  const animals=cardBatch(scene,'animals.png',fauna.size,40);
  const hunterCharacter=new T.InstancedBufferAttribute(new Float32Array([1,0,0]),3);
  const updateArrows=createFlyingArrows(scene,bowAsset);
  const updateHunter=createHunter(scene,hero,hunterCharacter,bowAsset);
  const fx=cardBatch(scene,'witcher_fx.png',effects.size,160);
  const actors=cardBatch(scene,'witcher_creatures.png',creatures.size,64,true);
  const fadedStructures=cardBatch(scene,'witcher_mechanisms.png',mechanisms.size,12,false,false,true);
  const hitsStructure=createCardHitTest(artPath+'witcher_mechanisms.png',mechanisms.size);
  const structuralCards=new Set(['witcher_wagon','herb_porch','oilpaper_canopy','hollow_door_l','hollow_door_r','breakable_wall','rune_gate_arch','rune_gate_swirl']);
  const structureOpacity=new Map(),fadingStructures=[];
  const stamps=cardBatch(scene,'game_icons.png',icons.size,8);
  const puzzles=cardBatch(scene,'witcher_mechanisms.png',mechanisms.size,100);
  const rand=randomSource(72717), scenery=new Map(), cellSize=10;
  function add(id,x,z,h,angle=yaw,layer='prop',rank=null,region='weald'){
    const frame=atlas.sprites[id];
    if(!frame)throw Error('未知绘本部件 '+id);
    const key=Math.floor(x/cellSize)*256+Math.floor(z/cellSize);
    if(!scenery.has(key))scenery.set(key,[]);
    scenery.get(key).push({frame,x,z,h,y:heightAt(x,z),angle,layer,rank,region,occluder:layer==='tree'||id.startsWith('tent_')});
  }
  const pines=['darkpine_0','trees_b_0','trees_b_4','darkpine_2','trees_b_1'];
  const autumn=['trees_a_0','trees_a_1','trees_a_2','trees_b_2','trees_a_3'];
  for(const [x,z,s] of [...trees,...villageTrees]){
    const palette=villageArea(x,z)||rand()<.28?autumn:pines;
    add(palette[Math.floor(rand()*palette.length)],x,z,treeHeight(s),yaw+(rand()-.5)*.4,'tree',treeRank(x,z));
  }
  for(const [x,z,w,d] of buildings){
    const side=x>0?1:-1;
    add('barrels_0',x+side*w*.54,z+d*.42,.86);
    if(villageArea(x,z)){
      const flower=rand()<.29?'flower_bed_0':'bushes_5';
      add(flower,x-side*w*.49,z+d*.39,.62,yaw,'bush',rand()*.32,'village');
    }
  }
  const field=['fern_0','fern_1','extras_4','bushes_1','bushes_6','bushes_4'];
  const village=['fern_1','bushes_1','bushes_4','bushes_5','mossy_boulder_0','extras_4'];
  function fill(x,z,region){
    const types=region==='village'?village:field;
    const garden=.5+.5*Math.cos(x*.53+z*.39)*Math.sin(z*.81-x*.17);
    const id=types[Math.floor(rand()*types.length)];
    add(id,x,z,.45+garden*.56+rand()*.29,yaw+(rand()-.5)*.9,'bush',rand(),region);
  }
  // Reserve extra village candidates for the combined threefold upper bound; skip dead exterior corners!
  for(let z=MAP.minZ+1;z<MAP.maxZ-1;z+=1.18)for(let x=MAP.minX+1;x<MAP.maxX-1;x+=1.14){
    const a=x+(rand()-.5)*.80,b=z+(rand()-.5)*.78;
    const pSdf=playableSDF(a,b);
    if(pSdf>3.8||waterSDF(a,b)<.55||trailDistance(a,b)<1.62||inSightWindow(a,b)||buildings.some(([px,pz,w,d])=>Math.abs(px-a)<w*.55&&Math.abs(pz-b)<d*.62))continue;
    if(pSdf<0&&!canStand(a,b,.12,false))continue;
    if(villageArea(a,b)){fill(a,b,'village');fill(a+.32,b-.28,'village');fill(a-.30,b+.24,'village');}
    else fill(a,b,waterSDF(a,b)<2.8?'bank':'weald');
  }
  // V3 Natural Boulder & Dense Thicket Perimeter + Internal Corridor Dividers
  const rockSprites=['mossy_boulder_0','mossy_boulder_1','mountains_rocks_2','mountains_rocks_3','mountains_rocks_4','mountains_rocks_5'];
  const thornSprites=['thorn_bush_0','thorn_bush_1','bushes_6','bushes_1'];
  const thickBushes=['bushes_0','bushes_2','bushes_4','bushes_6','bushes_7'];
  for(const b of naturalBarriers){
    if(b.kind==='boulder'){
      const id=rockSprites[Math.floor(rand()*rockSprites.length)];
      add(id,b.x,b.z,(1.32+rand()*.68)*b.scale,yaw+(rand()-.5)*.55,'prop',null,'barrier');
      if(rand()<.55){
        const sub=thornSprites[Math.floor(rand()*thornSprites.length)];
        add(sub,b.x+(rand()-.5)*1.4,b.z+.45+rand()*.7,(.78+rand()*.42)*b.scale,yaw+(rand()-.5)*.8,'prop',null,'barrier');
      }
    }else if(b.kind==='thorn'){
      const id=thornSprites[Math.floor(rand()*thornSprites.length)];
      add(id,b.x,b.z,(1.18+rand()*.55)*b.scale,yaw+(rand()-.5)*.7,'prop',null,'barrier');
      const id2=thickBushes[Math.floor(rand()*thickBushes.length)];
      add(id2,b.x+(rand()-.5)*1.2,b.z+(rand()-.5)*1.1,(.95+rand()*.45)*b.scale,yaw+(rand()-.5)*.7,'prop',null,'barrier');
    }else{
      const id=thickBushes[Math.floor(rand()*thickBushes.length)];
      add(id,b.x,b.z,(1.05+rand()*.52)*b.scale,yaw+(rand()-.5)*.8,'prop',null,'barrier');
    }
  }
  // Illustrated reed clusters along natural curving riverbanks
  for(const ch of riverChannels){
    for(let i=3;i<ch.points.length-3;i+=2){
      const [rx,rz,rw]=ch.points[i];
      if(rx<MAP.minX-8||rx>MAP.maxX+8||rz<MAP.minZ-8||rz>MAP.maxZ+8)continue;
      const side=i%2?1:-1,px=rx+side*(rw+.65+rand()*.7),pz=rz+(rand()-.5)*1.2;
      if(trailDistance(px,pz)<2.2)continue;
      add(i%4===0?'mountains_rocks_6':'mountains_rocks_7',px,pz,.92+rand()*.46,yaw+(rand()-.5)*.5,'bush',rand()*.4,'bank');
    }
  }
  for(const [x,z] of lamps)add('lamp_post_0',x,z,1.7);
  for(const [x,z,face] of [[-35,44,0],[-58,40,1],[-55,22,1],[-54,-18,0],[-32,-41,1],[-4,-33,0],[26,12,1],[34,-28,0],[42,-39,1]]){
    add('guidepost_'+face,x,z,1.42,yaw+(face?.12:-.15));
  }
  add('tent_1',-36,-43.5,1.65);add('woodpile_0',-35.6,-41.2,.72);
  add('mossy_log_0',-35,-8.2,1.1);add('tent_0',-21.6,-11,1.35);

  // V3 360° Zero-Black-Void Outer Countryside Panorama (always upright in distance, never folds away!)
  const outerBatch=cardBatch(scene,'atlas.webp',atlas.size,1100);
  const outerItems=[];
  const addOuter=(id,x,z,h,yLift=0,angle=yaw)=>{
    const frame=atlas.sprites[id];
    if(frame)outerItems.push({frame,x,y:heightAt(x,z)+yLift,z,h,angle});
  };
  const outerRand=randomSource(90210);
  const outerPines=['darkpine_0','darkpine_1','darkpine_2','darkpine_3','trees_b_0','trees_b_1','trees_b_3','trees_b_4'];
  const outerAutumn=['trees_a_0','trees_a_1','trees_a_2','trees_a_3','trees_a_4','trees_b_2','birch_0','birch_1'];
  const hillSprites=['hills_0','hills_1','hills_2','hills_3'];
  const peakSprites=['mountains_rocks_0','mountains_rocks_1'];
  const cloudSprites=['cloud_0','cloud_1','cloud_2'];

  // Ring A (6m .. 38m outside playable valley): dense regional outer forest + rural / ruin silhouettes
  for(let z=OUTER_MAP.minZ+18;z<=OUTER_MAP.maxZ-18;z+=6.2){
    for(let x=OUTER_MAP.minX+18;x<=OUTER_MAP.maxX-18;x+=6.4){
      const px=x+(outerRand()-.5)*4.6,pz=z+(outerRand()-.5)*4.6;
      const pSdf=playableSDF(px,pz);
      if(pSdf<5.5||pSdf>42||waterSDF(px,pz)<2.6)continue;
      const isSouth=pz>48,isEast=px>42,isNorth=pz<-38;
      if(isSouth&&outerRand()<.055){
        const rural=['barn_front_0','cabin_front_0','structures_0','hay_bales_0','granary_0'][Math.floor(outerRand()*5)];
        addOuter(rural,px,pz,rural==='hay_bales_0'?1.6:4.2+outerRand()*1.6,0,yaw+(outerRand()-.5)*.35);
      }else if(isEast&&outerRand()<.05){
        const ruin=outerRand()<.45?'stone_tower_0':rockSprites[Math.floor(outerRand()*rockSprites.length)];
        addOuter(ruin,px,pz,ruin==='stone_tower_0'?6.5+outerRand()*2:2.6+outerRand()*1.4,0,yaw+(outerRand()-.5)*.4);
      }else{
        const pool=isSouth?(outerRand()<.65?outerAutumn:outerPines):isNorth?outerPines:(outerRand()<.32?outerAutumn:outerPines);
        const h=(3.6+outerRand()*2.5)*(1+Math.min(.45,(pSdf-6)*.012));
        addOuter(pool[Math.floor(outerRand()*pool.length)],px,pz,h,0,yaw+(outerRand()-.5)*.45);
      }
    }
  }
  // Ring B (34m .. 70m outside playable valley): overlapping storybook paper hills (hills_0..3) all 360°!
  for(let i=0;i<44;i++){
    const a=i/44*Math.PI*2+(outerRand()-.5)*.08;
    const rad=112+outerRand()*24;
    const hx=Math.cos(a)*rad*1.06,hz=Math.sin(a)*rad*.96;
    if(waterSDF(hx,hz)<6)continue;
    addOuter(hillSprites[i%hillSprites.length],hx,hz,11+outerRand()*6.5,-.6,yaw);
  }
  // Ring C (far horizon 138m..175m): grand mountain backdrops & drifting paper clouds
  for(let i=0;i<26;i++){
    const a=i/26*Math.PI*2+.1;
    const rad=148+outerRand()*28;
    const mx=Math.cos(a)*rad*1.08,mz=Math.sin(a)*rad*.98;
    addOuter(peakSprites[i%peakSprites.length],mx,mz,18+outerRand()*9,-1.2,yaw);
  }
  for(let i=0;i<16;i++){
    const a=i/16*Math.PI*2;
    const rad=125+outerRand()*38;
    addOuter(cloudSprites[i%cloudSprites.length],Math.cos(a)*rad,Math.sin(a)*rad,7+outerRand()*4.5,24+outerRand()*12,yaw);
  }
  let outerYawBuilt=NaN;
  function syncOuterPanorama(viewYaw){
    if(Math.abs(viewYaw-outerYawBuilt)<.004)return;
    outerYawBuilt=viewYaw;
    outerBatch.begin(viewYaw);
    for(const item of outerItems)outerBatch.put(item.frame,item.x,item.y,item.z,item.h,1,0,0,0,0,item.angle,1);
    outerBatch.end();
  }
  const leaves=[mechanisms.frames.hollow_door_l,mechanisms.frames.hollow_door_r];
  const motion=new Map();let prevRun=null;
  return function update(run,p,time,dt,preview,night,camera,weapon,stance='field',wagonPose=null,folding=bookVision.folding){
    heads.clear();
    castSockets.clear();
    if(prevRun!==run){motion.clear();structureOpacity.clear();prevRun=run;}
    const floor=p.floorY??surfaceHeight(p.x,p.z,run);
    updateHunter(run,p,weapon,preview,floor,heads,stance,wagonPose,dt);
    updateLantern(run,p,hero.scene.rotation.y,floor,night,time,preview);
    sight.update(camera,p,floor,heads.get('hunter'));
    houses.update(p,night,sight,dt,folding);
    stamps.begin();stamps.put(icons.icons.stamp_windmill,clues[0].x-.14,heightAt(clues[0].x,clues[0].z)+1.22,clues[0].z+.25,.33,1,0,0,0,0,-.37);stamps.end();
    const viewYaw=Math.atan2(camera.matrixWorld.elements[8],camera.matrixWorld.elements[10]);
    syncOuterPanorama(viewYaw);
    fading.length=0;fadedTrees.begin(viewYaw);
    landscape.begin(viewYaw);animals.begin(viewYaw);actors.begin(viewYaw,time,night);fx.begin(viewYaw,time);puzzles.begin(viewYaw,time);
    const range=Math.max(bookVision.radius+5,bookVision.camDistance*1.25+6);
    for(let gx=Math.floor((p.x-range)/cellSize);gx<=Math.floor((p.x+range)/cellSize);gx++){
      for(let gz=Math.floor((p.z-range)/cellSize);gz<=Math.floor((p.z+range)/cellSize);gz++){
        const bucket=scenery.get(gx*256+gz);
        if(!bucket)continue;
        for(const s of bucket){
          const dx=s.x-p.x,dz=s.z-p.z,d2=dx*dx+dz*dz;
          if(d2>range*range)continue;
          const maxDensity=s.region==='village'?3:2;
          const density=bookVision.vegDensity*(s.region==='village'?bookVision.villageVegScale:1)/maxDensity;
          const growth=s.rank===null?1:s.layer==='tree'?treeGrowth(s.rank):plantGrowth(s.rank,density,1);
          if(growth<=0)continue;
          const fold=folding?foldFraction(Math.sqrt(d2)):0;
          const upright=1-Math.max(fold,1-growth);
          const isTree=s.layer==='tree', plant=s.layer!=='prop';
          const height=s.h*(plant?(isTree?bookVision.treeHeightScale:bookVision.bushHeightScale):1);
          const swing=paperWind(time,s.x,s.z)*(isTree?.057:plant?.037:.021)*upright;
          const y=s.y+.026*(1-upright),tilt=(1-upright)*halfTurn;
          if(s.occluder){
            const width=height*(s.frame.rect[2]/s.frame.rect[3])*(plant?bookVision.cardSlim:1);
            const blocked=hitsScenery(sight,s.frame,s.x,y,s.z,width,height,tilt,s.angle+viewYaw-yaw,swing);
            s.opacity=fadeOpacity(s.opacity??1,blocked,dt);
            if(s.opacity<1){
              fading.push({s,y,height,swing,tilt,distance:camera.position.distanceToSquared(cardCenter.set(s.x,y+height*.5,s.z))});
              continue;
            }
          }
          landscape.put(s.frame,s.x,y,s.z,height,1,swing,tilt,0,0,s.angle,plant?bookVision.cardSlim:1);
        }
      }
    }
    fading.sort((a,b)=>b.distance-a.distance);
    for(const {s,y,height,swing,tilt} of fading)
      fadedTrees.put(s.frame,s.x,y,s.z,height,1,swing,tilt,0,0,s.angle,s.layer==='tree'?bookVision.cardSlim:1,s.opacity);
    fadedTrees.end();
    for(const [i,[id,x,z,h]] of denizens.entries()){
      const spec=fauna.animals[id], t=time*.65+i*1.6,walk=Math.cos(t)>.15;
      const poses=spec.poses;
      const frame=walk?(Math.sin(time*7)>0?poses.walk_a:poses.walk_b)??poses.walk:poses.sit??poses.graze;
      const px=x+Math.sin(t)*.73;
      const fold=folding?foldFraction(Math.hypot(px-p.x,z-p.z)):0;
      const breath=.5+.5*Math.sin(time*2.4+i);
      animals.put(frame??poses[spec.ref],px,heightAt(px,z)+(1-fold)*(walk?.045*Math.abs(Math.sin(time*7)):.022*breath),z,h,Math.tanh(Math.cos(t)*8),(walk?.035*Math.sin(time*7):.019*paperWind(time,px,z))*(1-fold),fold*halfTurn);
    }
    function actor(id,key,frame,x,z,h,heading,moving,warning,active,hitUntil){
      let a=motion.get(id);if(!a){a={face:1,warn:0,open:0,x,z,head:new T.Vector3()};motion.set(id,a);}
      if(active||a.open>.015){
        const facing=Math.sin(heading-viewYaw);
        a.face=ease(a.face,Math.abs(facing)>.12?Math.sign(facing):Math.sign(a.face)||1,dt);
        a.warn=ease(a.warn,+warning,dt);a.open=ease(a.open,active?1:0,dt);
        const stride=Math.sin(time*9);
        const hop=moving?Math.abs(stride)*.095:.014*(1+Math.sin(time*2.4+x));
        const duration=ENEMY_HIT_SECONDS;
        const hit=hitFlash(hitUntil,run.elapsed,duration);
        const jolt=hit?Math.sin((duration-hitUntil+run.elapsed)*48)*.14*hit:0;
        const swing=(moving?stride*.048:.018*paperWind(time,x,z))+jolt;
        const pose=creatures.frames[frame];
        const open=Math.min(a.open,1-foldFraction(Math.hypot(x-p.x,z-p.z)));
        actors.put(pose,x,surfaceHeight(x,z,run)+hop+(key==='prism'?.18+.11*Math.sin(time*3):0)+(key==='barghest'&&moving?.18*Math.abs(Math.sin(time*8)):0),z,h,
          (a.face<0?-1:1)*Math.max(.095,Math.abs(a.face)),swing*open,(1-open)*halfTurn,0,a.warn,yaw,cardWidthFactor(ENEMIES[key]),hit);
        a.head.set(0,1,0).applyMatrix4(transform.matrix);
        a.head.y+=.26;
        if(open>.06)heads.set(id,a.head);
        if(warning&&(frame==='prism_attack'||frame==='boss_cast')){
          // Normalized socket points on the attack print, in the same folded/mirrored pose.
          a.cast??=new T.Vector3();
          a.cast.set(key==='prism'?.415:.408,key==='prism'?.69:.655,.034).applyMatrix4(transform.matrix);
          castSockets.set(id,a.cast);
        }
      }
      a.x=x;a.z=z;
    }
    for(const e of run.enemies){
      if(!e.active||!inVision(p,e)){motion.delete(e.id);continue;}
      const m=motion.get(e.id),moving=m&&Math.hypot(e.x-m.x,e.z-m.z)>.001;
      const attack=e.action==='warning'||e.action==='charge';
      let pose;
      switch(e.type){
        case 'shell':pose=e.concealed?'shell_dormant':e.action==='charge'?'shell_charge':shieldRaised(e,run.elapsed)?'shell_shield':'shell_walk';break;
        case 'prism':pose=e.hitUntil>run.elapsed?'prism_hurt':attack?'prism_attack':moving?'prism_float':'prism_idle';break;
        case 'boss':pose=attack?'boss_cast':'boss_idle';break;
        case 'barghest':pose=attack?'barghest_leap':'barghest_run_a';break;
        default:pose=e.concealed?'skitter_disguise':attack?'skitter_attack':moving?'skitter_walk':'skitter_idle';
      }
      actor(e.id,e.type,pose,e.x,e.z,ENEMIES[e.type].cardHeight*ENEMIES[e.type].scale,e.heading,moving,e.action==='warning',e.hp>0||run.elapsed-e.damagedAt<.4,e.hitUntil);
    }
    const state=run.puzzles;
    fadingStructures.length=0;fadedStructures.begin(viewYaw);
    function prop(key,x,z,h,lift=0,rock=0,fold=0,face=1,angle=yaw,ink=0){
      const folded=folding?foldFraction(Math.hypot(x-p.x,z-p.z)):0;
      const upright=1-folded;
      const frame=mechanisms.frames[key],y=heightAt(x,z)+lift*upright;
      const swing=(rock+.026*paperWind(time,x,z))*upright,tilt=fold+(halfTurn-fold)*folded;
      if(structuralCards.has(key)){
        const blocked=hitsStructure(sight,frame,x,y,z,h*face*frame.w/frame.h,h,tilt,angle+viewYaw-yaw,swing);
        const opacity=fadeOpacity(structureOpacity.get(key)??1,blocked,dt);
        structureOpacity.set(key,opacity);
        if(opacity<1){
          const distance=camera.position.distanceToSquared(cardCenter.set(x,y+h*.5,z));
          fadingStructures.push({distance,args:[frame,x,y,z,h,face,swing,tilt,0,ink,angle,1,opacity]});
          return;
        }
      }
      puzzles.put(frame,x,y,z,h,face,swing,tilt,0,ink,angle);
    }
    if(stance==='field')prop('witcher_wagon',sites.wagon.x,sites.wagon.z,2.25);
    prop('herb_porch',sites.porch.x,sites.porch.z,2.65);
    for(const b of braziers)prop('brazier_unlit',b.x,b.z,.87);
    for(const t of puzzleNodes.shootTargets){
      if(state.pinsBroken.has(t.id))continue;
      if(t.kind==='bell'){
        const age=run.elapsed-(state.bells.get(t.id)??-50);
        prop('crow_bell',t.x,t.z,t.y+.40,0,Math.sin(age*18)*Math.exp(-age*2.7)*.18);
      }else prop('bone_pin',t.x,t.z,.82,t.y-.36);
    }
    const canopyOpen=state.sheltersOpen.has('fire-1');
    const cover=T.MathUtils.smoothstep(run.elapsed-(state.coverAt??-10),0,.55);
    prop('oilpaper_canopy',sites.canopy.x,sites.canopy.z,2.4,0,0,Math.PI/3*(canopyOpen?1-cover:1));
    const {frontCard:f,backCard:b,standSpot:ss}=puzzleNodes.totemAlignment;
    // Two ink planes approach the sightline as the reader steps onto the stone.
    const align=1-T.MathUtils.smoothstep(Math.hypot(p.x-ss.x,p.z-ss.z),.65,4);
    const frontHeight=heightAt(f.x,f.z)+3.05, frontCenter=.53*1.72;
    const distanceRatio=Math.hypot(camera.position.x-b.x,camera.position.z-b.z)/Math.hypot(camera.position.x-f.x,camera.position.z-f.z);
    const alignedY=camera.position.y+(frontHeight-camera.position.y)*distanceRatio;
    const cardAngle=yaw;
    const ink=align*(run.scan?.kind==='totem'?.65+run.scan.elapsed*.32:.31);
    prop('totem_antlers',f.x,f.z,1.72,3.05-frontCenter,0,0,1,cardAngle,ink);
    prop('totem_crescent',b.x,b.z,1.12,.50+align*(alignedY-heightAt(b.x,b.z)-.56-.5),0,0,1,cardAngle,ink);
    const doorOpen=T.MathUtils.smoothstep(run.elapsed-(state.doorAt??run.elapsed),0,.7);
    for(let i=0;i<2;i++){
      const sign=i?1:-1,halfWidth=2.54*leaves[i].w/leaves[i].h,angle=viewYaw-sign*1.38*doorOpen;
      const x=sites.door.x+sign*halfWidth*(Math.cos(viewYaw)-.5*Math.cos(angle));
      const z=sites.door.z-sign*halfWidth*(Math.sin(viewYaw)-.5*Math.sin(angle));
      prop(i?'hollow_door_r':'hollow_door_l',x,z,2.54,heightAt(sites.door.x,sites.door.z)-heightAt(x,z),0,0,1,angle-viewYaw+yaw);
    }
    if(!state.brokenWalls.size)prop('breakable_wall',sites.wall.x,sites.wall.z,1.7);
    for(const root of puzzleNodes.altarRoots)if(!state.severedRoots.has(root.id))prop('blood_root',root.x,root.z,run.records.size===3?1.5:.82);
    if(state.ritualCompleted)prop('witch_grimoire',sites.ring.x,sites.ring.z,1.05,0,0,(1-T.MathUtils.smoothstep(run.elapsed-state.ritualAt,0,.8))*1.5);
    const exit=WEALD.beacons.E2;
    prop('rune_gate_arch',exit.x,exit.z,3.9);
    if(run.beacons.E2.unlocked)prop('rune_gate_swirl',exit.x,exit.z,2.05,.28,Math.sin(time*.47)*.19,0,1,yaw,.32);
    for(const b of braziers)if(run.lit.has(b.id)){
      const strength=Math.min(1,.24+(state.brazierTimers.get(b.id)??14)/8);
      prop('brazier_flame',b.x,b.z,.77*strength*(1+.08*Math.sin(time*11)),.67,Math.sin(time*8)*.035,0,1,yaw,.02);
    }
    updateArrows(weapon.bolts);
    for(const {x,z} of clues){
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<(run.sightUntil>run.elapsed?12:3)+(run.lanternBonus??0))fx.put(effects.frames.fx_ogham_phases,x,heightAt(x,z)+.77,z+.14,.26);
    }
    for(const e of run.enemies)if(e.isBoss&&e.active&&e.hp>0&&e.blast&&run.elapsed<e.blastFlashUntil&&inVision(p,e)&&inVision(p,e.blast))
      fx.put(effects.frames.fx_thorn_row,e.blast.x,surfaceHeight(e.blast.x,e.blast.z),e.blast.z,1.2,1,0,.3);
    fadingStructures.sort((a,b)=>b.distance-a.distance);
    for(const {args} of fadingStructures)fadedStructures.put(...args);
    fadedStructures.end();
    landscape.end();actors.end();animals.end();puzzles.end();fx.end();
    return landscape.count+fadedTrees.count+fadedStructures.count+actors.count+animals.count+puzzles.count+fx.count+stamps.count;
  };
}
