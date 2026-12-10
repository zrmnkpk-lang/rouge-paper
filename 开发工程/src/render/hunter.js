import { AnimationClip, AnimationMixer, BackSide, Box3, Float32BufferAttribute, LoopOnce, MathUtils, MeshBasicMaterial, Quaternion, SkinnedMesh, Vector2, Vector3 } from 'three';
import { createArm, createBow } from './hunter-bow.js';
import { drawProgress, muzzleAt, SHOT_RECOVERY_SECONDS } from '../core/crossbow.js';
import { heroHeight } from '../core/book-vision.js';
import { HERO_HIT_SECONDS, hitFlash } from './combat-feedback.js';

function addSeatedCoat(mesh) {
  const geometry=mesh.geometry;
  const {position,skinIndex,skinWeight}=geometry.attributes;
  const torso=new Set(mesh.skeleton.bones.flatMap((bone,i)=>/^Spine[12]?$/.test(bone.name)?[i]:[]));
  const existing=geometry.morphAttributes.position??[];
  if(!existing.length)geometry.morphTargetsRelative=true;
  const relative=geometry.morphTargetsRelative;
  const coat=new Float32BufferAttribute(new Float32Array(position.count*3),3);
  for(let i=0;i<position.count;i++){
    let spineWeight=0;
    for(let j=0;j<4;j++){
      if(torso.has(skinIndex.getComponent(i,j)))spineWeight+=skinWeight.getComponent(i,j);
    }
    // Lay the torso-weighted hem along the bench while leaving the boots on the leg rig.
    const fold=Math.max(0,.57-position.getY(i))*MathUtils.smoothstep(spineWeight,.60,.95);
    coat.setXYZ(i,relative?0:position.getX(i),(relative?0:position.getY(i))+.94*fold,
      (relative?0:position.getZ(i))-.73*fold);
  }
  geometry.morphAttributes.position=[...existing,coat];
  mesh.updateMorphTargets();
  return existing.length;
}

export function createHunter(scene, asset, character, bowAsset) {
  const model = asset.scene;
  model.name = 'Hunter';
  model.scale.setScalar(heroHeight);
  scene.add(model);

  const mesh = model.getObjectByName('model');
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // The cape and arms extend beyond the bind-pose bounds during casting.
  mesh.frustumCulled = false;
  mesh.geometry.setAttribute('character',character);
  const seatedCoat=addSeatedCoat(mesh);
  const declareCharacter=shader=>{
    shader.vertexShader='attribute vec3 character; varying vec3 rimStyle;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrimStyle=character;');
    shader.fragmentShader='varying vec3 rimStyle;\n'+shader.fragmentShader;
  };
  const stock=mesh.material.onBeforeCompile.bind(mesh.material);
  mesh.material.onBeforeCompile=shader=>{
    stock(shader);declareCharacter(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.2542,.1946),.30*smoothstep(.72,.78,rimStyle.z));`)
      .replace('#include <opaque_fragment>',`
        float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4);
        vec3 crimson=vec3(1.,.01764,.01161);
        outgoingLight+=vec3(1.,.896,.701)*edge*.28*rimStyle.x*(1.-rimStyle.z);
        outgoingLight=mix(outgoingLight,crimson,edge*rimStyle.z)+crimson*.95*edge*rimStyle.z;
        #include <opaque_fragment>`);
  };
  // The live hero is skinned. Render the same animated silhouette back-to-front
  // for a screen-space outer rim, including the moving cape, hair and crossbow.
  const viewport={value:new Vector2(1,1)};
  const rimMaterial=new MeshBasicMaterial({color:0xff241c,side:BackSide,transparent:true,depthWrite:false});
  rimMaterial.onBeforeCompile=shader=>{
    declareCharacter(shader);
    shader.uniforms.viewportPx=viewport;
    shader.vertexShader='uniform vec2 viewportPx;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 offset=projectionMatrix*vec4(-normalize(transformedNormal),0.);
      vec2 dir=(offset.xy-offset.w*gl_Position.xy/gl_Position.w)*viewportPx;
      gl_Position.xy+=dir/max(.001,length(dir))*gl_Position.w*2.*mix(2.2,3.,character.z)/viewportPx;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight=vec3(1.,.01764,.01161)*(.62+.95*rimStyle.z);diffuseColor.a*=rimStyle.z;\n#include <opaque_fragment>');
  };
  const outline=new SkinnedMesh(mesh.geometry,rimMaterial);
  outline.name='Hunter hit rim';outline.frustumCulled=false;outline.visible=false;
  outline.bind(mesh.skeleton,mesh.bindMatrix);mesh.add(outline);
  outline.onBeforeRender=renderer=>renderer.getDrawingBufferSize(viewport.value);
  const bow = createBow(model,bowAsset);
  const chest=model.getObjectByName('Spine2');
  const chestRest=chest.quaternion.clone(), twist=new Quaternion(), up=new Vector3(0,1,0);
  const head = model.getObjectByName('Head');
  const anchor = new Vector3();
  model.updateWorldMatrix(true,true);
  const bindCrown=new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(mesh.matrixWorld).max.y;
  const crownOffset=Math.max(0,bindCrown-head.getWorldPosition(anchor).y)/model.scale.y;
  const mixer = new AnimationMixer(model);
  const actions = Object.fromEntries(asset.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  const lowerBody=/^(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))\./;
  const runClip=actions.Run.getClip(),recoilClip=actions.Recoil.getClip();
  const legs=mixer.clipAction(new AnimationClip('Shooting footwork',runClip.duration,
    runClip.tracks.filter(track=>lowerBody.test(track.name))));
  const aimUpper=mixer.clipAction(new AnimationClip('Moving bow recoil',recoilClip.duration,
    recoilClip.tracks.filter(track=>!lowerBody.test(track.name))));
  const hips=model.getObjectByName('Hips');
  const seatedBones=['Hips','Spine1','Spine2','Head','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot',
    'LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand'];
  const seated=new Map(seatedBones.map(name=>{
    const bone=model.getObjectByName(name);
    return [name,{bone,bind:bone.quaternion.clone(),clip:bone.quaternion.clone()}];
  }));
  const seatedArms=['Left','Right'].map(side=>({
    arm:createArm(model,side), palm:model.getObjectByName(side+'HandMiddle1'),
  }));
  const sideAxis=new Vector3(1,0,0), seatDelta=new Vector3(), grip=new Vector3(), elbow=new Vector3();
  let wasSeated=false;

  function sit(pose,driving,weapon) {
    const {time,drive,position,heading,pitch,roll,hands}=pose;
    const breath=Math.sin(time*2.35);
    const snap=driving?Math.sin(Math.PI*MathUtils.clamp(drive/.29,0,1)):0;
    const lean=driving?.11+snap*.09:.026;
    for(const {bone,bind,clip} of seated.values()){
      clip.copy(bone.quaternion);bone.quaternion.copy(bind);
    }
    const tilt=(name,radians,axis=sideAxis)=>seated.get(name).bone.quaternion.multiply(twist.setFromAxisAngle(axis,radians));
    tilt('Spine1',lean+breath*.016);
    tilt('Spine2',lean*.53+breath*.009);
    tilt('Head',driving?-.10:-.03);
    tilt('Head',driving?Math.sin(time*1.1)*.034:-.23+Math.sin(time*.91)*.19,up);
    for(const side of ['Left','Right']){
      tilt(side+'UpLeg',1.39);
      tilt(side+'Leg',-1.47);
      tilt(side+'Foot',.53);
      tilt(side+'Hand',-.12);
    }
    model.position.copy(position);
    model.rotation.set(pitch,heading,-roll,'YXZ');
    hips.getWorldPosition(seatDelta);
    model.position.add(position).sub(seatDelta);
    const hipLocal=model.worldToLocal(hips.getWorldPosition(seatDelta));
    seatedArms.forEach(({arm,palm},i)=>{
      const side=i===0?1:-1, lift=i===1?snap*.084:0;
      grip.set(side*.106,hipLocal.y+.135+lift+breath*.003,hipLocal.z+.200+(i===1?snap*.035:0));
      elbow.set(side*.28,hipLocal.y+.055,hipLocal.z+.02);
      arm.pose(grip,elbow,1);
      palm.getWorldPosition(hands[i]);
    });
    bow.reset();
    bow.update(weapon,0,0,false,false,0,false);
  }
  let usingLegs=false;
  for (const action of [actions.Recoil, aimUpper, actions.Cast, actions.Roll]) {
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
  }

  let lastRun, current, fired, sightUntil, oneShotUntil, shotHeading, lastElapsed;
  function play(action, restart = false) {
    if (current === action && !restart) return;
    const previous = current;
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
    if (previous && previous !== action) action.crossFadeFrom(previous, .09, false);
    current = action;
  }

  return function update(run, player, weapon, preview, floorY, heads, stance='field', wagonPose=null, dt=0) {
    const riding=stance!=='field';
    const leavingSeat=wasSeated&&!riding;
    model.visible = riding||!preview;
    model.scale.setScalar(riding?2.46:heroHeight);
    if(wasSeated){
      if(leavingSeat)bow.restore();
      for(const {bone,clip} of seated.values())bone.quaternion.copy(clip);
      if(leavingSeat){
        mixer.stopAllAction();current=null;
        model.rotation.order='XYZ';
      }
    }
    wasSeated=riding;
    if (run !== lastRun) {
      if(!leavingSeat)bow.restore();
      chest.quaternion.copy(chestRest);
      bow.reset();
      mixer.stopAllAction();
      current = null;usingLegs=false;
      fired = 0;
      sightUntil = 0;
      oneShotUntil = 0;
      lastRun = run;
      lastElapsed = run.elapsed;
    }
    const elapsed = Math.max(0, run.elapsed - lastElapsed);
    lastElapsed = run.elapsed;
    if(riding){
      play(actions.Idle);
      mixer.update(dt);
      mesh.morphTargetInfluences[seatedCoat]=1+.024*Math.sin(wagonPose.time*8)*wagonPose.drive;
      sit(wagonPose,stance==='wagon_drive',weapon);
      character.setXYZ(0,1,0,0);character.needsUpdate=true;
      outline.visible=false;
      return;
    }
    mesh.morphTargetInfluences[seatedCoat]=0;
    if (preview) return;

    const moving = player.speed > .2;
    const dash = run.dashUntil > run.elapsed;
    const drawing = weapon.draw;
    const released=weapon.fired!==fired;
    if(released){
      shotHeading=weapon.shotHeading??player.heading;
      oneShotUntil=weapon.releasedAt+SHOT_RECOVERY_SECONDS;
    }
    if(drawing)shotHeading=Math.atan2(drawing.aim.x-player.x,drawing.aim.z-player.z);
    let pitch=weapon.shotPitch??0;
    if(drawing){
      const origin=muzzleAt(player,shotHeading,()=>floorY);
      pitch=Math.atan2(drawing.aim.y-origin.y,Math.hypot(drawing.aim.x-origin.x,drawing.aim.z-origin.z));
    }
    const newCast=!drawing&&!released&&run.sightUntil>sightUntil;
    const recoiling=current===actions.Recoil||current===aimUpper;
    const followThrough=recoiling&&run.elapsed<oneShotUntil&&weapon.releasedAt>(weapon.cancelledAt??-Infinity);
    const shooting=!dash&&!newCast&&(drawing||released||followThrough);
    const movingShot=Boolean(shooting&&moving);
    if(movingShot){
      if(!usingLegs)legs.reset().setEffectiveWeight(1).fadeIn(.08).play();
      const facing=Math.cos((player.travelHeading??player.heading)-shotHeading);
      const cadence=(player.sprinting?1.2:.90)*(facing<-.25?-.79:.84+.16*Math.abs(facing));
      legs.setEffectiveTimeScale(cadence);
    }else if(usingLegs)legs.fadeOut(.08);
    usingLegs=movingShot;
    if(dash){
      play(actions.Roll);
      current.paused=true;
      current.time=actions.Roll.getClip().duration*(run.elapsed-run.rollStartedAt)/(run.dashUntil-run.rollStartedAt);
      oneShotUntil=0;
    }else if(shooting){
      const shot=movingShot?aimUpper:actions.Recoil;
      const phase=recoiling?current.time:0;
      if(current!==shot||released){
        play(shot,released);
        shot.time=released?0:phase;
      }
      shot.paused=Boolean(drawing);
      if(drawing)shot.time=.024*MathUtils.smoothstep(drawProgress(drawing,run.elapsed),0,.28);
    }else if(newCast){
      play(actions.Cast,true);
      oneShotUntil=run.elapsed+actions.Cast.getClip().duration;
    }else if(current!==actions.Cast||moving||run.elapsed>=oneShotUntil){
      play(moving?(player.sprinting?actions.Run:actions.Walk):actions.Idle);
    }
    fired=weapon.fired;sightUntil=run.sightUntil;
    model.position.set(player.x,floorY,player.z);
    if(!leavingSeat)bow.restore();
    chest.quaternion.copy(chestRest);
    mixer.update(elapsed);
    chestRest.copy(chest.quaternion);
    const sideTurn=drawing?MathUtils.smoothstep(drawProgress(drawing,run.elapsed),0,.30):
      shooting?1-MathUtils.smoothstep(run.elapsed-(weapon.releasedAt??-10),.09,.26):0;
    chest.quaternion.multiply(twist.setFromAxisAngle(up,-.42*sideTurn));
    const flash = hitFlash(run.hitUntil, run.elapsed, HERO_HIT_SECONDS);
    character.setXYZ(0,1,0,flash);character.needsUpdate=true;
    model.rotation.set(0,player.heading,flash*Math.sin((HERO_HIT_SECONDS-run.hitUntil+run.elapsed)*48)*.14);
    outline.visible=flash>.001;
    bow.update(weapon,run.elapsed,pitch,!dash && drawing,Boolean(shooting),elapsed,dash);
    head.getWorldPosition(anchor);
    anchor.y += crownOffset*heroHeight+.32;
    heads.set('hunter', anchor);
  };
}

