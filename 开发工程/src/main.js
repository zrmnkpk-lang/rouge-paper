import {bookVision,inVision,observeBookVision} from './core/book-vision.js';
import {prepareSceneAssets,sceneDownloadProgress} from './core/assets.js';
import {loadJournalArt} from './ui/journal-art.js';
import {unlockPaperAudio,paperSound,wagonSound} from './audio/paper-sound.js';
import {playCombat,stopAudio,updateAudio} from './audio/audio-manager.js';
import {updateWorldAudio} from './audio/weald-ambience.js';
import {hitPuzzle} from './core/weald-puzzles.js';
import './ui/entry-ui.css';
import './ui/workbench.css';
import {createWorkbench} from './ui/workbench.js';
import {workbenchReady} from './ui/workbench-settings.js';
import './ui/extraction-ui.css';
import { WEALD, surfaceHeight, heightAt, footstepSurface, puzzleNodes, targetAvailable } from './core/weald-map.js';
import { createBlaster, canDraw, drawDuration, fire, SHOT_RECOVERY_SECONDS, updateBlaster } from './core/crossbow.js';
import { ARROW_TYPES, ITEMS, shotObstacle, moveEntityWithCollisions } from './core/extraction-data.js';
import { countBagItem, createShipStorage } from './core/hunter-storage.js';
import { PLAYER_RADIUS, syncEnemyTuning, abandonRun, createExtractionRun, dropBagItem, emitNoise, extractionMovement,
  extractionSummary, hasStamina, interact, isRolling, lootContainerItem, pushNotice, selectInteractable, spendStamina,
  startExtractionDash, swapContainerItem, targetableEnemies, traversalLocked, updateExtraction, useMedpatch } from './core/extraction.js';
import { createUI } from './ui/weald-ui.js';
import { createTouchControls } from './ui/touch-controls.js';
import './ui/mobile.css';
import { inkCell, revealInk } from './ui/atlas.js';

const canvas=document.querySelector('#world');
let view=null;
const storage=createShipStorage();
const keys=new Set();
const stepSeconds=1/60;
const strideLength=4;
const previousPose={}, renderedPlayer={};
const previousEnemies=new Map(), renderedRuns=new WeakMap();
let mode='loading', time=0, visualTime=0, weapon, run, player, explored, lastCell='';
let pointer=null, firingPointer=null, pressing=false, movedAt=-10, hudAt=0, manual=false;
let benchmark=[],paperCards=0,frameMs=16.7;
let route=[],waypoint=null,departure=null,entryAge=0,guideDismissed=false;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const touchPortrait=matchMedia('(pointer: coarse) and (orientation: portrait)');
const touchControls=createTouchControls(()=>mode==='field'&&!touchPortrait.matches&&!ui.isMapOpen()&&!ui.isGuideOpen()&&!studio.isOpen());
const quickEntry=new URLSearchParams(location.search).get('entry')==='quick';
const curtain=document.querySelector('#scene-curtain');
const standardDeparture={close:.45,driveAt:.35,driveEnd:1.65,fadeAt:1.55,blackAt:1.95,revealAt:2.1,end:2.55};
const shortDeparture={close:.12,driveAt:.08,driveEnd:.30,fadeAt:.23,blackAt:.38,revealAt:.47,end:.65};
function setMode(next){
  mode=next;document.body.dataset.mode=next;
}
setMode(mode);
const studio=createWorkbench(canvas,()=>{clearFieldInput();cancelDraw();},()=>{
  if(ui.isMapOpen())document.querySelector('#atlas-close').click();
},()=>mode==='title'||mode==='chapter_book'||mode==='field');
function startView(preview,bag=[],runId) {
  if(run&&!departure)stopAudio();
  run=createExtractionRun(preview?314159:crypto.getRandomValues(new Uint32Array(1))[0],bag,runId);
  run.lanternBonus=storage.getState().research.pureLantern?1.5:0;
  player=preview?{x:-1.8,z:WEALD.start.z-5,heading:Math.PI,speed:0}:{...WEALD.start,heading:Math.PI,speed:0};
  player.floorY=surfaceHeight(player.x,player.z,run);
  player.walkPhase=0;
  Object.assign(previousPose,player);
  previousEnemies.clear();
  run.shotProps=[...puzzleNodes.shootTargets,...puzzleNodes.altarRoots].map(t=>({...t,worldY:heightAt(t.x,t.z)+t.y}));
  waypoint=null;route=[{x:player.x,z:player.z}];
  time=0;hudAt=0;explored=new Set();lastCell='';movedAt=-10;
  weapon=createBlaster([],{bag:run.bag,surfaceHeight:(x,z)=>surfaceHeight(x,z,run)});
  clearFieldInput();
  view?.cameraFollow(player,1);
}
startView(true);
observeBookVision(()=>{
  syncEnemyTuning(run);
  if(run.maxStamina!==bookVision.staminaMax){
    run.stamina=run.stamina/run.maxStamina*bookVision.staminaMax;
    run.maxStamina=bookVision.staminaMax;
  }
});
const ui=createUI(storage,{
  openBook(){
    if(mode!=='title')return;
    studio.close();
    setMode('chapter_book');ui.openBook();
  },
  closeBook(){
    if(mode!=='chapter_book')return;
    studio.close();
    paperSound('page');setMode('title');ui.title(true);
  },
  start(loadout) {
    if(mode!=='chapter_book'||!view) return;
    const result=storage.beginExpedition(loadout);
    if(result.reason) return result;
    unlockPaperAudio();
    studio.close();
    setMode('departure');
    entryAge=0;
    clearFieldInput();
    const timeline=reduceMotion.matches?shortDeparture:standardDeparture;
    document.body.style.setProperty('--book-close',timeline.close+'s');
    ui.launch();
    paperSound('seal');paperSound('clasp');
    if(quickEntry){
      startView(false,result.bag,result.runId);
      arrive();
    }else departure={timeline,result,drive:0,black:false};
  },
  back() {
    setMode('chapter_book');startView(true);ui.back();
  },
  map(open) {
    if(mode!=='field'||ui.isGuideOpen()) return;
    const show=open??!ui.isMapOpen();
    clearFieldInput();
    ui.map(show);
    if(show) {cancelDraw();updateHUD();}
  },
  closeGuide() {
    if(!ui.isGuideOpen()) return;
    guideDismissed=true;
    clearFieldInput();
    ui.closeGuide();
    pushNotice(run,'沿地面黄色引导线前往村口揭下悬赏告示。',4.6);
    updateHUD();
  },
  abandon() {
    if(abandonRun(run)) finish();
  },
  key(code) { action(code); },
  selectArrow(id) {
    if(mode==='field'&&!ui.isMapOpen()&&!ui.isGuideOpen()&&!studio.blocksInput())selectArrow(id);
  },
  pin(value) {waypoint=value;},
  quick(uid) {quickTake(uid);},
  drop(uid) { dropBagItem(run,player,uid); },
  loot(sourceId,uid,displaced) {
    return displaced.length?swapContainerItem(run,player,sourceId,uid,displaced):
      lootContainerItem(run,player,sourceId,uid);
  },
});
const dirs={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
function direction() {
  let {x,z}=touchControls.direction;
  for(const k of keys) {
    if(dirs[k]) {x+=dirs[k][0];z+=dirs[k][1];}
  }
  return {x,z};
}
function finish() {
  setMode('summary');clearFieldInput();
  cancelDraw();
  stopAudio(undefined,'windup');
  stopAudio(undefined,'orb');
  const result=extractionSummary(run);
  storage.settleExpedition(run.runId,result.outcome,result.bag,result);
  ui.finish(result,route,explored,run);
}
function arrive(){
  setMode('field');
  guideDismissed=false;
  ui.arrived(true);
  paperSound('arrival');
  updateHUD();
}
function easeRange(value,start,end){
  const t=Math.max(0,Math.min(1,(value-start)/(end-start)));
  return t*t*(3-2*t);
}
function advanceDeparture(dt){
  if(!departure)return;
  const {timeline:t,result}=departure;
  const before=entryAge;
  entryAge+=dt;
  if(before<t.driveAt&&entryAge>=t.driveAt&&entryAge<t.blackAt)wagonSound(t.revealAt-t.driveAt);
  departure.drive=Math.max(0,Math.min(1,(entryAge-t.driveAt)/(t.driveEnd-t.driveAt)));
  if(before<t.close&&entryAge>=t.close)ui.closeBook();
  if(entryAge>=t.fadeAt&&mode==='departure')setMode('fade_black');
  if(entryAge>=t.blackAt&&!departure.black){
    departure.black=true;
    startView(false,result.bag,result.runId);
  }
  if(entryAge>=t.revealAt&&mode==='fade_black')arrive();
  const opacity=entryAge<t.revealAt?easeRange(entryAge,t.fadeAt,t.blackAt):1-easeRange(entryAge,t.revealAt,t.end);
  curtain.style.opacity=opacity;
  if(entryAge>=t.end)departure=null;
}
function visibleLoot(){
  const active=run.containers.find(c=>c.id===run.openContainerId)??run.groundDrops.find(d=>d.id===run.openContainerId);
  if(active?.items.length&&Math.hypot(active.x-player.x,active.z-player.z)<=3.1)return active;
  return run.groundDrops.find(d=>d.items.length&&Math.hypot(d.x-player.x,d.z-player.z)<2.25);
}
function quickTake(uid){
  if(mode!=='field'||ui.isMapOpen()||run.scan||run.evac)return;
  const source=visibleLoot();
  if(!source)return;
  const pick=uid??source.items[0].uid;
  const result=lootContainerItem(run,player,source.id,pick);
  if(result.ok)paperSound('slot');
  if(result.needSwap){
    run.openContainerId=source.id;clearFieldInput();cancelDraw();
    ui.map(true,result.reason,{sourceId:source.id,uid:pick});
  }
  else if(result.reason)pushNotice(run,result.reason,2);
  updateHUD();
}
function nextArrow(){
  const selected=ARROW_TYPES.indexOf(weapon.arrowId);
  for(let offset=1;offset<=ARROW_TYPES.length;offset++){
    const id=ARROW_TYPES[(selected+offset)%ARROW_TYPES.length];
    if(countBagItem(run.bag,id)>0)return id;
  }
  return null;
}
function syncArrowSelection(){
  if(!countBagItem(run.bag,weapon.arrowId))weapon.arrowId=nextArrow();
}
function selectArrow(id){
  if(!id||id===weapon.arrowId||!countBagItem(run.bag,id))return;
  cancelDraw();
  weapon.arrowId=id;
  paperSound('slot');
  updateHUD();
}
function action(code) {
  if(mode!=='field'||touchPortrait.matches||ui.isMapOpen()||ui.isGuideOpen()||studio.blocksInput()) return;
  if(code==='Space') {
    if(startExtractionDash(run,player,direction(),time)) {
      cancelDraw();weapon.holsteredAt=time;
    }else if(!isRolling(run,time)&&!hasStamina(run,bookVision.rollStaminaCost)){
      pushNotice(run,'精力不足，无法翻滚。',1.3);
    }
  }
  if(code==='KeyQ'&&useMedpatch(run,time).ok)ui.potion();
  if(code==='KeyF') quickTake();
  if(code==='Digit1'||code==='Numpad1')selectArrow(nextArrow());
  if(code==='KeyE') {
    cancelDraw();
    const result=interact(run,player,weapon,time);
    if(result.picked)paperSound('slot');
    if(result.ok)updateHUD();
  }
}
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||studio.blocksInput()) return;
  if(e.code==='KeyF'&&e.shiftKey&&!e.repeat) {
    if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
    else document.documentElement.requestFullscreen?.().catch(()=>{});
    return;
  }
  if(mode==='chapter_book'&&e.code==='Escape'){
    e.preventDefault();if(!e.repeat)document.querySelector('#chapter-back').click();
    return;
  }
  if(mode!=='field'||touchPortrait.matches) return;
  if(ui.isGuideOpen()){
    if(!e.repeat&&(e.code==='Escape'||e.code==='Enter'||e.code==='Space')){
      e.preventDefault();document.querySelector('#guide-start').click();
    }
    return;
  }
  if(e.code==='Tab') {
    e.preventDefault();
    if(!e.repeat) document.querySelector('#atlas-toggle').click();
    return;
  }
  if(ui.isMapOpen()) return;
  if(dirs[e.code]||e.code==='Space') e.preventDefault();
  keys.add(e.code);
  if(!e.repeat) action(e.code);
});
function releaseKey(code) {
  keys.delete(code);
  if((code==='ShiftLeft'||code==='ShiftRight')&&!keys.has('ShiftLeft')&&!keys.has('ShiftRight'))run.sprintExhausted=false;
}
document.addEventListener('keyup',e=>releaseKey(e.code));
function clearFieldInput() {
  keys.clear();touchControls.reset();
  firingPointer=null;pressing=false;pointer=null;
}
function interruptInput(){clearFieldInput();cancelDraw();}
window.addEventListener('blur',interruptInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interruptInput();});
touchPortrait.addEventListener('change',interruptInput);
function captureAim(e) { pointer={x:e.clientX,y:e.clientY}; }
canvas.addEventListener('pointermove',e=>{
  if(firingPointer!==null&&e.pointerId!==firingPointer) return;
  if(e.pointerType==='touch'&&e.pointerId!==firingPointer) return;
  captureAim(e);
  if(e.pointerType==='touch'&&weapon.draw){
    const aim=aimAtPointer();
    if(aim)weapon.draw.aim=aim;
  }
});
canvas.addEventListener('pointerdown',e=>{
  if(studio.blocksInput())document.activeElement.blur();
  if(mode!=='field'||e.button!==0||firingPointer!==null||touchPortrait.matches||ui.isMapOpen()||ui.isGuideOpen()||studio.blocksInput()) return;
  if(e.pointerType==='touch'&&studio.isOpen()) return;
  if(e.pointerType==='touch')canvas.setPointerCapture(e.pointerId);
  firingPointer=e.pointerId;captureAim(e);pressing=true;
  // A tap commits one draw, and holding repeats at the weapon cadence.
  beginDraw();
});
window.addEventListener('pointerup',e=>{
  if(e.pointerId===firingPointer){firingPointer=null;pressing=false;}
});
function cancelAimPointer(e){
  if(e.pointerId===firingPointer){firingPointer=null;cancelDraw();}
}
window.addEventListener('pointercancel',cancelAimPointer);
canvas.addEventListener('lostpointercapture',cancelAimPointer);
document.querySelectorAll('#touch-controls [data-action]').forEach(button=>{
  button.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&e.button===0){e.preventDefault();action(button.dataset.action);}
  });
  button.addEventListener('click',e=>{
    if(e.pointerType!=='touch'&&!e.sourceCapabilities?.firesTouchEvents)action(button.dataset.action);
  });
});
function aimAtPointer() {
  return pointer?view?.aim(pointer.x,pointer.y,run,player):null;
}
function cancelDraw(releasing=false) {
  if (!releasing) {
    pressing=false;
    if(weapon)weapon.cancelledAt=time;
  }
  if (!weapon?.draw) return;
  weapon.draw=null;
  stopAudio('hero','draw');
}

function beginDraw(aim=aimAtPointer()) {
  if(!aim || run.scan || run.evac || weapon.draw || isRolling(run,time) || traversalLocked(run,time)) return;
  syncArrowSelection();
  const duration=drawDuration(weapon,time,bookVision.drawTime);
  if(!weapon.arrowId||!hasStamina(run,bookVision.attackStaminaCost)){
    if(time>=(weapon.nextAttackNoticeAt??0)){
      pushNotice(run,weapon.arrowId?'精力不足，无法射箭。':'行囊中没有箭矢。',1.3);
      if(!weapon.arrowId)playCombat('hero_bow_empty');
      weapon.nextAttackNoticeAt=time+.55;
    }
    return;
  }
  const drawLead=Math.ceil(duration/stepSeconds)*stepSeconds;
  if(canDraw(weapon,player,aim,time,drawLead)) {
    weapon.draw={aim,start:time,duration};
    playCombat('hero_bow_nock',{actorId:'hero'});
    playCombat('hero_bow_draw',{actorId:'hero',tag:'draw',delay:.05,duration:duration-.05});
  }
}
function releaseArrow() {
  const {aim}=weapon.draw;
  const arrowId=weapon.arrowId;
  cancelDraw(true);
  const cost=bookVision.attackStaminaCost;
  if(!hasStamina(run,cost)){
    pushNotice(run,'精力不足，无法射箭。',1.3);
    weapon.nextAttackNoticeAt=time+.55;
    return;
  }
  if(fire(weapon,player,aim,time)) {
    spendStamina(run,cost);
    run.lastCombatAt=time;
    emitNoise(run,player.x,player.z,7.9,time,{silentVisual:true});
    run.events.push({type:'arrow_release',time,arrowId});
    syncArrowSelection();
  }
}
function updateHUD() {
  syncArrowSelection();
  ui.update(run,player,weapon,selectInteractable(run,player),explored,visibleLoot());
}
function isShotRecovering(at){
  return at+1e-8<(weapon.releasedAt??-Infinity)+SHOT_RECOVERY_SECONDS && weapon.releasedAt>(weapon.cancelledAt??-Infinity);
}
function angleDelta(from,to){
  return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}
function step() {
  if(mode!=='field'||touchPortrait.matches||ui.isGuideOpen()) return;
  const stepStart=time;
  time+=stepSeconds;
  Object.assign(previousPose,player);
  previousEnemies.clear();
  for(const enemy of run.enemies)previousEnemies.set(enemy.id,{x:enemy.x,z:enemy.z,heading:enemy.heading});
  const x=player.x,z=player.z, movement=direction();
  const rolling=isRolling(run,stepStart);
  const attacking=Boolean(weapon.draw)||isShotRecovering(stepStart);
  const sprintRequested=(touchControls.sprinting||keys.has('ShiftLeft')||keys.has('ShiftRight'))&&Boolean(movement.x||movement.z);
  const sprintCost=bookVision.sprintStaminaRate*stepSeconds;
  if(!sprintRequested)run.sprintExhausted=false;
  else if(!rolling&&!hasStamina(run,sprintCost))run.sprintExhausted=true;
  const sprint=sprintRequested&&!rolling&&!run.sprintExhausted;
  const velocity=extractionMovement(run,movement,sprint,stepStart);
  let heading=player.heading;
  if(velocity.x||velocity.z) {
    heading=Math.atan2(velocity.x,velocity.z);
    moveEntityWithCollisions(player,velocity.x,velocity.z,stepSeconds,PLAYER_RADIUS*bookVision.heroScale,run,true);
  }
  if(!rolling){
    if(weapon.draw)heading=Math.atan2(weapon.draw.aim.x-player.x,weapon.draw.aim.z-player.z);
    else if(isShotRecovering(time)&&time-weapon.releasedAt<.24)heading=weapon.shotHeading;
  }
  const turnLimit=Math.PI*stepSeconds/bookVision.turnDuration;
  player.heading+=Math.max(-turnLimit,Math.min(turnLimit,angleDelta(player.heading,heading)));
  player.heading=Math.atan2(Math.sin(player.heading),Math.cos(player.heading));
  player.floorY=surfaceHeight(player.x,player.z,run);
  const distance=Math.hypot(player.x-x,player.z-z);
  player.speed=distance/stepSeconds;
  if(distance>.0001)player.travelHeading=Math.atan2(player.x-x,player.z-z);
  const running=sprint&&distance>.0001;
  player.sprinting=running;
  if(running)spendStamina(run,sprintCost);
  player.walkPhase+=distance*Math.PI*2/strideLength;
  const prevStep=Math.floor(previousPose.walkPhase/Math.PI), currStep=Math.floor(player.walkPhase/Math.PI);
  if (prevStep!==currStep && !rolling) {
    const surface=footstepSurface(player.x,player.z,run);
    run.events.push({type:'sound',cue:(running?'hero_run_':'hero_walk_')+surface,time,volume:running?.68:.56,pitch:currStep%2?1.045:.955});
    if (running && time-movedAt>.57) {
      movedAt=time;emitNoise(run,player.x,player.z,5.5,time,{silentVisual:true});
    }
  }
  if(player.speed>1 && run.scan) {
    run.scan=null;pushNotice(run,'移动中断了提灯调查。',1.7);
  }
  const cell=inkCell(player.x,player.z);
  if(cell!==lastCell) {lastCell=cell;revealInk(player,explored);}
  const last=route.at(-1);
  if(Math.hypot(player.x-last.x,player.z-last.z)>.9)route.push({x:player.x,z:player.z});
  if(rolling || run.scan || run.evac || traversalLocked(run,time) || ui.isMapOpen() || studio.blocksInput()) cancelDraw();
  else{
    if(weapon.draw && time-weapon.draw.start+1e-5>=weapon.draw.duration &&
      Math.abs(angleDelta(player.heading,heading))<.04) releaseArrow();
    if(pressing) beginDraw();
  }
  if(!running&&!rolling&&!attacking&&!weapon.draw&&!isShotRecovering(time)){
    run.stamina=Math.min(run.maxStamina,run.stamina+bookVision.staminaRegen*stepSeconds);
  }
  if(weapon.bolts.length)weapon.targets=targetableEnemies(run,player);
  updateBlaster(weapon,stepSeconds,time,(...line)=>shotObstacle(...line,run),
    run.shotProps.filter(t=>targetAvailable(t,run)),(target,bolt)=>{const changed=hitPuzzle(run,target,bolt,time,emitNoise,pushNotice);if(changed)paperSound(target.kind==='bell'?'bell':'snap');},run.events);
  const wasResonant=run.puzzles.ritualCompleted, previousScan=run.scan;
  const beforeTideX=player.x,beforeTideZ=player.z;
  updateExtraction(run,player,weapon,stepSeconds,time);
  if(player.x!==beforeTideX||player.z!==beforeTideZ){
    player.floorY=surfaceHeight(player.x,player.z,run);
    Object.assign(previousPose,player);
  }
  if(!wasResonant&&run.puzzles.ritualCompleted)paperSound('resonance');
  if(previousScan&&run.scan!==previousScan&&previousScan.elapsed>=previousScan.duration){
    ui.complete(previousScan);if(previousScan.kind==='fold'){paperSound('fold');ui.soundWave();}
  }
  if(run.phase!=='active') {finish();return;}
  run.notices=run.notices.filter(n=>n.until===undefined||n.until>time);
  if(time>=hudAt||run.damagedThisFrame) {hudAt=time+.075;updateHUD();}
}
function playEvents(events, player, yaw) {
  updateAudio(player,yaw);
  for (const event of events) {
    const {type,actorId,enemyType,enemy,orb,kind}=event;
    if (type==='sound_stop') stopAudio(actorId,event.tag);
    else if (type==='enemy_cancel') stopAudio(actorId,'windup');
    else if (type==='orb_end' || type==='orb_impact') {
      stopAudio(orb.id,'orb');
      if (type==='orb_impact' && inVision(player,event) && time-event.time<.3)
        playCombat(kind==='prism'?'orb_impact':'orb_impact_boss',{source:event,enemy:true},player,yaw);
    } else if (type.startsWith('enemy_')) {
      const action=type.slice(6);
      if (action==='attack'||action==='stun'||action==='death') stopAudio(actorId,'windup');
      if (!inVision(player,enemy) || time-event.time>.3 || (action==='windup'&&run.phase!=='active')) continue;
      const suffix=enemyType==='boss'&&(action==='attack'||action==='windup') ? (event.blast?'_blast':'_orb') : '';
      const options={actorId,source:action==='attack'&&event.blast?event.blast:enemy,enemy:true};
      if (action==='move') {
        options.pitch=(event.step??0)%2?1.05:.95;
        options.volume=event.chasing?1:.74;
      }
      if (action==='windup') {
        options.tag='windup';
        options.duration=Math.max(.045,event.duration-(time-event.time));
      }
      playCombat(enemyType+'_'+action+suffix,options,player,yaw);
    } else if (time-event.time<.3) {
      if (type==='sound') {
        playCombat(event.cue,{actorId:'hero',tag:event.tag,duration:event.duration,volume:event.volume??1,pitch:event.pitch??1});
      } else if (type==='hero_hurt') playCombat(kind==='magic'?'hero_hurt_magic':'hero_hurt');
      else if (type==='arrow_release') {
        playCombat('hero_bow_release',{actorId:'hero'});
        playCombat('hero_arrow_whoosh',{actorId:'hero',delay:.03,volume:.38});
      }
      else if (type==='orb_fire' && run.hostile.includes(orb)) {
        playCombat('orb_fly',{actorId:orb.id,tag:'orb',source:orb,enemy:true,pitch:orb.kind==='prism'?1:.7,
          sustain:true,duration:orb.life,volume:.65},player,yaw);
      } else if (type==='arrow_impact') {
        const material=kind==='kill'?'kill':kind==='metal'?'shield':kind;
        playCombat('hero_arrow_hit_'+material,{source:event},player,yaw);
        if (event.target && inVision(player,event.target)) {
          const target=event.target;
          const sound={actorId:target.id,source:target,enemy:true};
          if (event.revealed&&target.type==='skitter') playCombat('skitter_ambush',sound,player,yaw);
          if (kind==='shield') playCombat('shell_shield_block',sound,player,yaw);
          if (kind==='flesh') playCombat(target.type+'_hurt',sound,player,yaw);
        }
      }
    }
  }
}
function render(dt,blend=1) {
  if(!view)return;
  const riding=mode==='loading'||mode==='title'||mode==='chapter_book'||(departure&&!departure.black);
  const driving=riding&&departure&&entryAge>=departure.timeline.driveAt;
  let visualPlayer=player;
  if(mode==='field'&&blend<1){
    // Interpolate the paper actor and camera between 60 Hz simulation poses.
    const interpolate=key=>previousPose[key]+(player[key]-previousPose[key])*blend;
    Object.assign(renderedPlayer,player,{
      x:interpolate('x'),z:interpolate('z'),floorY:interpolate('floorY'),walkPhase:interpolate('walkPhase'),
      heading:previousPose.heading+angleDelta(previousPose.heading,player.heading)*blend,
    });
    visualPlayer=renderedPlayer;
  }
  const aim=mode==='field'?aimAtPointer():null;
  // Keep one render-state identity per run: animation mixers reset when a run changes.
  let visualRun=renderedRuns.get(run);
  if(!visualRun){visualRun={};renderedRuns.set(run,visualRun);}
  Object.assign(visualRun,run);
  visualRun.enemies=run.enemies.map(enemy=>{
    const prev=mode==='field'&&blend<1?previousEnemies.get(enemy.id):null;
    return prev?{...enemy,x:prev.x+(enemy.x-prev.x)*blend,z:prev.z+(enemy.z-prev.z)*blend,
      heading:prev.heading+angleDelta(prev.heading,enemy.heading)*blend}:enemy;
  });
  paperCards=view.render(visualRun,visualPlayer,weapon,visualTime,aim,dt,Boolean(riding),ui.isAtlasRaised(),{
    cameraMode:driving?'departure':riding?'title':'field',drive:departure?.drive,
    departureTime:driving?entryAge-departure.timeline.driveAt:0,motion:!reduceMotion.matches,waypoint,
    showYellowGuide:mode==='field'&&guideDismissed,
  });
  const camera=view.camera.matrixWorld.elements;
  playEvents(run.events,visualPlayer,Math.atan2(camera[8],camera[10]));
  updateWorldAudio(mode,run,visualPlayer);
  run.events.length=0;
  if(mode==='field')ui.anchors(view.project,run,visualPlayer,view.heads,aim?.targetId);
  studio.stats(performance.now(),1000/frameMs,view.renderer.info.render.calls,paperCards);
}
let previous=performance.now(), accumulator=0;
function draw(now) {
  requestAnimationFrame(draw);
  const frameDuration=(now-previous)/1000;
  const dt=Math.max(0,Math.min(.10,frameDuration));
  previous=now;
  if(frameDuration>0)frameMs+=.15*(frameDuration*1000-frameMs);
  if(mode==='loading') updateLoading(dt);
  if(manual) return;
  visualTime+=dt;
  advanceDeparture(mode==='field'?Math.max(0,frameDuration):dt);
  accumulator+=dt;
  while(accumulator>=stepSeconds) {accumulator-=stepSeconds;step();}
  if(mode==='loading')return;
  render(dt,accumulator/stepSeconds);
  if(mode==='field'&&dt>0) {
    benchmark.push(frameDuration);if(benchmark.length>240) benchmark.shift();
  }
}
requestAnimationFrame(draw);
window.advanceTime=(ms)=>{
  manual=true;
  const steps=Math.max(1,Math.round(ms/1000/stepSeconds));
  for(let i=0;i<steps;i++){
    step();
    advanceDeparture(ms/1000/steps);
  }
  visualTime+=ms/1000;
  render(0);
};
window.resumeGameClock=()=>{manual=false;accumulator=0;benchmark=[];};
window.render_game_to_text=()=>JSON.stringify({
  mode, axes:'x east / z south; metres', player, time:+time.toFixed(2),hp:run.hp,
  entry:{progress:Math.floor(loadingProgress),departure:departure?+entryAge.toFixed(2):null,
    wagonZ:view?.wagon.root.visible?+view.wagon.root.position.z.toFixed(2):null,black:Number(curtain.style.opacity)},
  stamina:{value:+run.stamina.toFixed(2),max:run.maxStamina,rolling:isRolling(run,time)},
  fired:weapon.fired, hits:weapon.hits, kills:run.kills,
  arrows:{selected:weapon.arrowId,counts:Object.fromEntries(ARROW_TYPES.map(id=>[id,countBagItem(run.bag,id)]))},
  bag:run.bag.map(({id,count,slots})=>({id,count,slots})), records:[...run.records],
  archived:Object.keys(storage.getState().evidence).filter(key=>storage.getState().evidence[key]),
  fire:run.lit.size,folds:Object.fromEntries(Object.entries(run.folds).map(([k,f])=>[k,f.state])),
  tide:{phase:run.tide.phase,remaining:Math.round(run.tide.remaining)}, escalating:run.escalated,
  beacons:Object.fromEntries(Object.entries(run.beacons).map(([key,b])=>[key,b.unlocked])),
  puzzles:{millFace:run.puzzles.millFace,pins:[...run.puzzles.pinsBroken],shelters:[...run.puzzles.sheltersOpen],totem:run.puzzles.totemUnlocked,
    bells:[...run.puzzles.bells.keys()],roots:[...run.puzzles.severedRoots],wall:run.puzzles.brokenWalls.size,ritual:run.puzzles.ritualCompleted,
    timers:Object.fromEntries(run.puzzles.brazierTimers),bossMax:run.enemies.find(e=>e.isBoss)?.maxHp,
    targets:run.shotProps.filter(t=>targetAvailable(t,run)&&Math.hypot(player.x-t.x,player.z-t.z)<23&&(!bookVision.folding||inVision(player,t))).map(t=>({id:t.id,screen:view?.project(t.x,t.worldY,t.z)}))},
  tracking:run.sightUntil>run.elapsed, scan:run.scan?.id, nearby:selectInteractable(run,player)?.id, evacuating:run.evac?.beaconId,
  outcome:run.outcome, container:run.openContainerId, explored:explored.size, atlas:ui.isMapOpen(),
  waypoint, routePoints:route.length, bookVision:{...bookVision},
  seenEnemies:run.enemies.filter(e=>e.active&&e.hp>0&&inVision(player,e)).map(e=>({
    id:e.id,squad:e.squad,hp:e.hp,maxHp:e.maxHp,state:e.aiState,action:e.action,concealed:e.concealed,
    x:e.x,z:e.z,poisonLayers:e.poison?.length??0,screen:view?.project(e.x,surfaceHeight(e.x,e.z,run)+e.elevation,e.z),
  })),
  fpsSamples:benchmark.length,
  fps:benchmark.length?+(benchmark.length/benchmark.reduce((a,b)=>a+b)).toFixed(1):null,
  drawCalls:view?.renderer.info.render.calls??0, triangles:view?.renderer.info.render.triangles??0,
  paperCards, lifeDrawCalls:2, storageError:storage.getStorageError(),
});

const sceneStatus=document.querySelector('#scene-status');
const sceneRetry=document.querySelector('#scene-retry');
const loadingScreen=document.querySelector('#loading-screen');
const loadingMeter=document.querySelector('#loading-meter');
const loadingPercent=document.querySelector('#loading-percent');
let preparingScene=false;
let sceneModuleFailed=false;
let loadingProgress=0, sceneProgress=0, loadedFor=0;
function loadingStatus(message){
  if(sceneStatus.textContent!==message)sceneStatus.textContent=message;
}
function updateLoading(dt){
  if(!preparingScene&&sceneProgress<100)return;
  const {bytes,total,downloaded}=sceneDownloadProgress();
  const target=Math.max(loadingProgress,sceneProgress||78*bytes/total);
  loadingProgress=Math.min(target,loadingProgress+dt*(target-loadingProgress>25?103:61));
  const shown=Math.floor(loadingProgress);
  loadingMeter.style.setProperty('--progress',loadingProgress.toFixed(2)+'%');
  if(loadingPercent.textContent!==shown+'%'){
    loadingMeter.setAttribute('aria-valuenow',shown);
    loadingPercent.textContent=shown+'%';
  }
  if(!downloaded)loadingStatus('正在展开羊皮书页…');
  if(shown<100)return;
  loadedFor+=dt;
  loadingScreen.classList.add('is-loaded');
  if(loadedFor<(reduceMotion.matches?.06:.28))return;
  document.querySelector('#start-btn').disabled=false;
  document.body.classList.add('world-ready');
  if(quickEntry){setMode('chapter_book');ui.openBook(false);}
  else{setMode('title');ui.title();}
  loadingScreen.classList.add('is-leaving');
  loadingScreen.inert=true;
  setTimeout(()=>{loadingScreen.hidden=true;},reduceMotion.matches?185:555);
}
class SceneModuleError extends Error {}
async function loadSceneModule(){
  let deadline;
  try{
    const timeout=new Promise((_,reject)=>{
      deadline=setTimeout(()=>reject(new Error('Scene program download stalled')),120_000);
    });
    return await Promise.race([import('./render/weald-view.js'),timeout]);
  }catch(error){
    throw new SceneModuleError('Scene program could not start',{cause:error});
  }finally{
    clearTimeout(deadline);
  }
}
async function prepareScene(){
  if(preparingScene||view)return;
  preparingScene=true;
  loadingScreen.classList.remove('load-failed');
  sceneRetry.hidden=true;
  loadingStatus('正在展开羊皮书页…');
  void loadJournalArt(name=>ui.refreshArt(name));
  try{
    const [{createWealdView}]=await Promise.all([loadSceneModule(),prepareSceneAssets(),workbenchReady]);
    sceneProgress=78;
    loadingStatus('正在点亮鸦栖村灯火…');
    view=await createWealdView(canvas);
    sceneProgress=92;
    loadingStatus('正在预热马车场景…');
    // Warm the field lighting and shadow shaders while the loader still covers the canvas.
    const spawn={...player,...WEALD.start,floorY:surfaceHeight(WEALD.start.x,WEALD.start.z,run)};
    view.render(run,spawn,weapon,visualTime,null,0);
    render(0);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    render(0);
    sceneProgress=100;
    loadingStatus('鸦栖村灯火已亮');
  }catch(error){
    view?.renderer.dispose();
    view=null;
    sceneModuleFailed=error instanceof SceneModuleError;
    console.error('Scene loading failed',error);
    sceneProgress=0;
    loadingStatus(sceneModuleFailed?'场景程序下载中断，请重新加载。':'场景加载中断，请重试。');
    loadingScreen.classList.add('load-failed');
    sceneRetry.hidden=false;
  }finally{
    preparingScene=false;
  }
}
sceneRetry.addEventListener('click',()=>{
  if(sceneModuleFailed)location.reload();
  else void prepareScene();
});
void prepareScene();
