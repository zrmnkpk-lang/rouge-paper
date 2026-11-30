import { bookVision, foldFraction, heroHeight, inVision, paperWind, plantGrowth } from './book-vision.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stockMaterial, texture } from './paper-render.js';
import { loadBytes,loadJSON } from './assets.js';
import { MAP, WEALD, sites, clues, lamps, animals as denizens, marsh, river, streamCenter, villageArea, treeHeight, treeRank, treeGrowth, buildings, villageTrees, trees, heightAt, surfaceHeight, trailDistance, canStand, puzzleNodes, braziers } from './rift-map.js';
import { randomSource } from './weald-terrain.js';

const artPath='textures/art/';
const yaw=.36;
const halfTurn=Math.PI/2;
const json=name=>loadJSON(artPath+name+'.json');
const transform=new T.Object3D();
const ease=(old,n,dt)=>T.MathUtils.lerp(old,n,dt===0?1:1-Math.exp(-dt*11));

function cardBatch(scene,name,size,capacity,actors=false,luminous=false) {
  const map=texture(artPath+name,true);
  const clock={value:0}, moon={value:0};let cameraYaw=yaw;
  const g=new T.PlaneGeometry(1,1,actors?18:1,actors?18:1).translate(0,.5,0);
  const rect=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const rim=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  g.setAttribute('rect',rect);g.setAttribute('character',rim);
  const material=stockMaterial({map,alphaTest:luminous?.025:.48,roughness:.93,transparent:luminous,depthWrite:!luminous});
  const depth=new T.MeshDepthMaterial({map,alphaTest:.48,depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  for(const mat of [material,depth]){
    const orig=mat.onBeforeCompile.bind(mat);
    mat.onBeforeCompile=s=>{
      orig(s);
      s.vertexShader='attribute vec4 rect; attribute vec2 character; varying vec2 rimStyle;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vMapUv=rect.xy+vMapUv*rect.zw;rimStyle=character;`);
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
        if(actors)s.fragmentShader='uniform float inkMoon; varying vec2 rimStyle;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          vec2 px=max(fwidth(vMapUv)*1.65,vec2(.00001));
          float edge=1.-min(min(texture2D(map,vMapUv+vec2(px.x,0.)).a,texture2D(map,vMapUv-vec2(px.x,0.)).a),
                            min(texture2D(map,vMapUv+vec2(0.,px.y)).a,texture2D(map,vMapUv-vec2(0.,px.y)).a));
          vec3 cold=mix(vec3(.342,.687,.913),vec3(1.,.181,.117),rimStyle.y);
          float strength=mix(.22,.38,rimStyle.y);
          totalEmissiveRadiance+=edge*mix(cold,vec3(1.,.896,.701),rimStyle.x)*mix(strength,.28,rimStyle.x)
                               *(.74+.26*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.));`)
          .replace('#include <opaque_fragment>',`vec3 skyPrint=diffuseColor.rgb*mix(vec3(.94,.91,.84),vec3(.79,.87,1.05),inkMoon);
            outgoingLight=mix(outgoingLight,skyPrint,.42)+.40*totalEmissiveRadiance;
            #include <opaque_fragment>`);
        if(luminous)s.fragmentShader='varying vec2 rimStyle;\n'+s.fragmentShader
          .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.a*=rimStyle.y;')
          .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.57,1.13,1.43)*(.25+.75*diffuseColor.rgb)*rimStyle.y;');
        if(name==='witcher_mechanisms.png')s.fragmentShader='varying vec2 rimStyle;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.16,.69,.62)*rimStyle.y*(.45+diffuseColor.g);');
      }
    };
    mat.customProgramCacheKey=()=>name+(luminous?'light':'')+(mat===depth?'depth':'stock');
  }
  const mesh=new T.InstancedMesh(g,material,capacity);
  mesh.name=luminous?'silver-bolt-light':name;mesh.castShadow=!luminous;mesh.receiveShadow=!luminous;mesh.customDepthMaterial=depth;
  mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);
  return {get count(){return mesh.count;},begin(angle=yaw,time=0,night=0){mesh.count=0;cameraYaw=angle;clock.value=time;moon.value=night;},put(frame,x,y,z,h,face=1,rock=0,fold=0,hero=0,warning=0,angle=yaw,width=1){
    if(!frame||h<.012||mesh.count>=capacity)return;
    const i=mesh.count++, [W,H]=size;
    const [u,v,w,hp]=frame.rect??[frame.x,frame.y,frame.w,frame.h];
    rect.setXYZW(i,u/W,1-(v+hp)/H,w/W,hp/H);
    rim.setXY(i,hero,warning);
    const printOffset=actors&&frame.ax!==undefined?(w/2-frame.ax)*h/hp*face*width:0;
    transform.position.set(x+Math.cos(cameraYaw)*printOffset,y,z-Math.sin(cameraYaw)*printOffset);transform.rotation.set(fold,angle+cameraYaw-yaw,rock,'YXZ');
    transform.scale.set(h*w/hp*face*width,h,1);
    transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  },end(){mesh.instanceMatrix.needsUpdate=true;rect.needsUpdate=true;if(actors||luminous||name==='witcher_mechanisms.png')rim.needsUpdate=true;}};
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
function installBuildings(scene,tiles) {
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
  const reader={value:new T.Vector2()}, foldRange={value:new T.Vector2()}, foldEnabled={value:1};
  const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  for(const mat of [material,windowMat,shadow]){
    const base=mat.onBeforeCompile.bind(mat), prior=mat.customProgramCacheKey();
    mat.onBeforeCompile=shader=>{
      base(shader);shader.uniforms.readerXZ=reader;shader.uniforms.foldRange=foldRange;shader.uniforms.foldEnabled=foldEnabled;
      shader.vertexShader='attribute vec3 pageHinge;uniform vec2 readerXZ,foldRange;uniform float foldEnabled;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float fold=foldEnabled*smoothstep(foldRange.x,foldRange.y,distance(readerXZ,pageHinge.xz))*1.5707963;
        vec2 lever=transformed.yz-pageHinge.yz;
        lever.y*=max(.015,cos(fold));
        transformed.yz=pageHinge.yz+mat2(cos(fold),sin(fold),-sin(fold),cos(fold))*lever;`);
    };
    mat.customProgramCacheKey=()=>prior+'/hinge';
  }
  const models=[['house',/__house_/],['village',/__cottage_a_/],['manor',/__manor_/],['church',/__(nave_|steeple)/],['village_b',/__house_/],['windmill',/__mill/]];
  const prints=models.map(([name,pattern])=>houseGeometry(tiles.getObjectByName(name),pattern));
  const geoms=[[],[]];
  buildings.forEach(([x,z,width,depth,angle,model])=>{
    const [body,glass]=prints[model];
    body.computeBoundingBox();
    const bounds=body.boundingBox, center=bounds.getCenter(new T.Vector3()), extent=bounds.getSize(new T.Vector3());
    const scale=width/Math.max(extent.x,extent.z);
    for(const [j,geo] of [body,glass].entries())if(geo){
      const g=geo.clone().translate(-center.x,-bounds.min.y,-center.z).scale(scale,scale,depth/Math.max(.1,extent.z))
        .rotateY(angle).translate(x,heightAt(x,z),z);
      const anchors=new Float32Array(g.attributes.position.count*3);
      for(let k=0;k<anchors.length;k+=3){anchors[k]=x;anchors[k+1]=heightAt(x,z);anchors[k+2]=z;}
      g.setAttribute('pageHinge',new T.BufferAttribute(anchors,3));geoms[j].push(g);
    }
  });
  geoms.forEach((gs,i)=>{if(!gs.length)return;const m=new T.Mesh(mergeGeometries(gs),i?windowMat:material);m.castShadow=!i;m.receiveShadow=true;m.customDepthMaterial=shadow;scene.add(m);});
  return (player,night)=>{reader.value.set(player.x,player.z);foldRange.value.set(bookVision.radius-bookVision.foldBand,bookVision.radius);foldEnabled.value=+bookVision.folding;windowMat.emissiveIntensity=1.05+night*3.2;};
}

export function loadIllustratedWorld(){
  return Promise.all([
    loadBytes('models/weald-buildings.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,'')),json('atlas'),json('animals'),json('witcher_creatures'),json('witcher_mechanisms'),json('game_icons'),json('witcher_hero'),json('witcher_fx')]);
}

export function createIllustratedWorld(scene,worldArt) {
  const [tiles,atlas,fauna,creatures,mechanisms,icons,hero,effects]=worldArt;
  const windows=installBuildings(scene,tiles.scene);
  const landscape=cardBatch(scene,'atlas.webp',atlas.size,28000);
  const animals=cardBatch(scene,'animals.png',fauna.size,40);
  const heroCards=cardBatch(scene,'witcher_hero.png',hero.size,1,true);
  const fx=cardBatch(scene,'witcher_fx.png',effects.size,160);
  const silver=cardBatch(scene,'witcher_fx.png',effects.size,128,false,true);
  const projected=new T.Vector3(), ahead=new T.Vector3();
  const actors=cardBatch(scene,'witcher_creatures.png',creatures.size,64,true);
  const stamps=cardBatch(scene,'game_icons.png',icons.size,8);
  const puzzles=cardBatch(scene,'witcher_mechanisms.png',mechanisms.size,100);
  const rand=randomSource(72717), scenery=new Map(), cellSize=10;
  function add(id,x,z,h,angle=yaw,layer='prop',rank=null,region='weald'){
    const frame=atlas.sprites[id];
    if(!frame)throw Error('未知绘本部件 '+id);
    const key=Math.floor(x/cellSize)*256+Math.floor(z/cellSize);
    if(!scenery.has(key))scenery.set(key,[]);
    scenery.get(key).push({frame,x,z,h,y:heightAt(x,z),angle,layer,rank,region});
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
  // Reserve extra village candidates for the combined threefold upper bound.
  for(let z=MAP.minZ+1;z<MAP.maxZ-1;z+=1.18)for(let x=MAP.minX+1;x<MAP.maxX-1;x+=1.14){
    const a=x+(rand()-.5)*.80,b=z+(rand()-.5)*.78;
    if(trailDistance(a,b)<1.62||!canStand(a,b,.12,false)||buildings.some(([px,pz,w,d])=>Math.abs(px-a)<w*.55&&Math.abs(pz-b)<d*.62))continue;
    if(villageArea(a,b)){fill(a,b,'village');fill(a+.32,b-.28,'village');fill(a-.30,b+.24,'village');}
    else fill(a,b,(b>marsh.minZ-2&&b<marsh.maxZ+2&&a<marsh.maxX)||Math.abs(a-streamCenter(b))<river.halfWidth+2?'bank':'weald');
  }
  for(const [x,z] of lamps)add('lamp_post_0',x,z,1.7);
  const leaves=[mechanisms.frames.hollow_door_l,mechanisms.frames.hollow_door_r];
  const motion=new Map();let prevRun=null;
  return function update(run,p,time,dt,preview,night,camera,weapon){
    if(prevRun!==run){motion.clear();prevRun=run;}
    windows(p,night);
    stamps.begin();stamps.put(icons.icons.stamp_windmill,clues[0].x-.14,heightAt(clues[0].x,clues[0].z)+1.22,clues[0].z+.25,.33,1,0,0,0,0,-.37);stamps.end();
    const viewYaw=Math.atan2(camera.matrixWorld.elements[8],camera.matrixWorld.elements[10]);
    silver.begin(viewYaw,time);landscape.begin(viewYaw);animals.begin(viewYaw);actors.begin(viewYaw,time,night);heroCards.begin(viewYaw,time,night);fx.begin(viewYaw,time);puzzles.begin(viewYaw,time);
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
          const fold=bookVision.folding?foldFraction(Math.sqrt(d2)):0;
          const upright=1-Math.max(fold,1-growth);
          const isTree=s.layer==='tree', plant=s.layer!=='prop';
          const height=s.h*(plant?(isTree?bookVision.treeHeightScale:bookVision.bushHeightScale):1);
          const swing=paperWind(time,s.x,s.z)*(isTree?.057:plant?.037:.021)*upright;
          landscape.put(s.frame,s.x,s.y+.026*(1-upright),s.z,height,1,swing,(1-upright)*halfTurn,0,0,s.angle,plant?bookVision.cardSlim:1);
        }
      }
    }
    for(const [i,[id,x,z,h]] of denizens.entries()){
      const spec=fauna.animals[id], t=time*.65+i*1.6,walk=Math.cos(t)>.15;
      const poses=spec.poses;
      const frame=walk?(Math.sin(time*7)>0?poses.walk_a:poses.walk_b)??poses.walk:poses.sit??poses.graze;
      const px=x+Math.sin(t)*.73;
      const fold=bookVision.folding?foldFraction(Math.hypot(px-p.x,z-p.z)):0;
      const breath=.5+.5*Math.sin(time*2.4+i);
      animals.put(frame??poses[spec.ref],px,heightAt(px,z)+(1-fold)*(walk?.045*Math.abs(Math.sin(time*7)):.022*breath),z,h,Math.tanh(Math.cos(t)*8),(walk?.035*Math.sin(time*7):.019*paperWind(time,px,z))*(1-fold),fold*halfTurn);
    }
    function actor(id,key,frame,x,z,h,heading,moving,warning,active){
      const isHero=key==='hunter';
      let a=motion.get(id);if(!a){a={face:1,warn:0,open:key==='hunter'?1:0,x,z};motion.set(id,a);}
      if(active||a.open>.015){
        const facing=Math.sin(heading-viewYaw);
        if(isHero){
          // Keep the printed silhouette at full width during turns.
          if(Math.abs(facing)>.18)a.face=Math.sign(facing);
        }else a.face=ease(a.face,Math.abs(facing)>.12?Math.sign(facing):Math.sign(a.face)||1,dt);
        a.warn=ease(a.warn,+warning,dt);a.open=ease(a.open,active?1:0,dt);
        const stride=Math.sin(isHero?(p.walkPhase??0):time*9);
        const hop=moving?Math.abs(stride)*(isHero?.045:.095):.014*(1+Math.sin(time*2.4+x));
        const swing=moving?stride*(isHero?.022:.048):.018*paperWind(time,x,z);
        const pose=(isHero?hero:creatures).frames[frame];
        if(isHero)h*=pose.worldScale??pose.h/hero.frames.hunter_idle.h;
        const open=isHero?1:Math.min(a.open,1-foldFraction(Math.hypot(x-p.x,z-p.z)));
        const cards=isHero?heroCards:actors;
        cards.put(pose,x,surfaceHeight(x,z,run)+hop+(key==='prism'?.18+.11*Math.sin(time*3):0)+(key==='barghest'&&moving?.18*Math.abs(Math.sin(time*8)):0),z,h,
          (a.face<0?-1:1)*Math.max(.095,Math.abs(a.face)),swing*open,(1-open)*halfTurn,isHero?1:0,a.warn,yaw,isHero?.78:1);
      }
      a.x=x;a.z=z;
    }
    const heroFrame=run.hitUntil>run.elapsed?'hunter_hurt':run.dashUntil>run.elapsed?'hunter_dash':
      run.scan?(run.scan.kind==='totem'?'hunter_lantern':'hunter_kneel'):weapon.flashUntil>run.elapsed?'hunter_shoot':
      run.sightUntil>run.elapsed?'hunter_lantern':p.speed>.2?(Math.sin(p.walkPhase??0)>=0?'hunter_walk_a':'hunter_walk_b'):'hunter_idle';
    if(!preview)actor('hunter','hunter',heroFrame,p.x,p.z,heroHeight,p.heading,p.speed>.2,false,true);
    for(const e of run.enemies){
      if(!e.active||!inVision(p,e)){motion.delete(e.id);continue;}
      const m=motion.get(e.id),moving=m&&Math.hypot(e.x-m.x,e.z-m.z)>.001;
      const attack=e.action==='warning'||e.action==='charge';
      let pose;
      switch(e.type){
        case 'shell':pose=e.action==='charge'?'shell_charge':attack?'shell_shield':e.aiState==='patrol'&&!moving?'shell_dormant':'shell_walk';break;
        case 'prism':pose=e.hitUntil>run.elapsed?'prism_hurt':attack?'prism_attack':moving?'prism_float':'prism_idle';break;
        case 'boss':pose=attack?'boss_cast':'boss_idle';break;
        case 'barghest':pose=attack?'barghest_leap':'barghest_run_a';break;
        default:pose=attack?'skitter_attack':moving?'skitter_walk':e.aiState==='patrol'?'skitter_disguise':'skitter_idle';
      }
      actor(e.id,e.type,pose,e.x,e.z,2.07*({barghest:.78,boss:2.2,shell:1.4,prism:1.15,skitter:.6}[e.type]??1),e.heading,moving,e.action==='warning',e.hp>0);
    }
    const state=run.puzzles;
    function prop(key,x,z,h,lift=0,rock=0,fold=0,face=1,angle=yaw,ink=0){
      const folded=bookVision.folding?foldFraction(Math.hypot(x-p.x,z-p.z)):0;
      const upright=1-folded;
      puzzles.put(mechanisms.frames[key],x,heightAt(x,z)+lift*upright,z,h,face,(rock+.026*paperWind(time,x,z))*upright,
        fold+(halfTurn-fold)*folded,0,ink,angle);
    }
    prop('witcher_wagon',sites.wagon.x,sites.wagon.z,2.25);prop('herb_porch',sites.porch.x,sites.porch.z,2.65);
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
    for(const orb of run.hostile)if(inVision(p,orb))fx.put(effects.frames.fx_curse_wisp,orb.x,orb.y-.15,orb.z,.39,1,time*4);
    const boltPrint=effects.frames.fx_bolt_card;
    const boltLength=.86, boltHeight=boltLength*boltPrint.h/boltPrint.w;
    for(const bolt of weapon.bolts){
      projected.set(bolt.x,bolt.y,bolt.z).project(camera);
      ahead.set(bolt.x+bolt.vx*.02,bolt.y+bolt.vy*.02,bolt.z+bolt.vz*.02).project(camera);
      const direction=Math.atan2(ahead.y-projected.y,(ahead.x-projected.x)*camera.aspect);
      for(let i=4;i>=0;i--){
        const lag=i*.017;if(lag>bolt.age)continue;
        const strength=1-i*.17;
        silver.put(boltPrint,bolt.x-bolt.vx*lag,bolt.y-bolt.vy*lag,bolt.z-bolt.vz*lag,boltHeight*strength,1,direction,0,0,strength*strength);
      }
    }
    if(weapon.muzzle&&weapon.flashUntil>run.elapsed){
      const m=weapon.muzzle;
      silver.put(effects.frames.fx_hit_star,m.x,m.y,m.z,.85,1,time*4,0,0,Math.min(1,(weapon.flashUntil-run.elapsed)*18));
    }
    for(const spark of weapon.sparks)silver.put(effects.frames.fx_hit_star,spark.x,spark.y,spark.z,.85*(1-spark.age/.34),1,spark.age*3,0,0,1-spark.age/.34);
    for(const {x,z} of clues){
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<(run.sightUntil>run.elapsed?12:3)+(run.lanternBonus??0))fx.put(effects.frames.fx_ogham_phases,x,heightAt(x,z)+.77,z+.14,.26);
    }
    for(const e of run.enemies)if(e.isBoss&&e.active&&e.hp>0&&e.blast&&e.action==='warning'&&inVision(p,e)&&inVision(p,e.blast))
      fx.put(effects.frames.fx_thorn_row,e.blast.x,surfaceHeight(e.blast.x,e.blast.z),e.blast.z,1.2,1,0,.3);
    silver.end();landscape.end();actors.end();heroCards.end();animals.end();puzzles.end();fx.end();
    return landscape.count+actors.count+heroCards.count+animals.count+puzzles.count+fx.count+silver.count+stamps.count;
  };
}
