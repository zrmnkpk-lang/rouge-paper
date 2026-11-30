import {bookVision,inVision} from './book-vision.js';
import {prepareSceneAssets,sceneDownloadProgress} from './assets.js';
import {loadJournalArt} from './journal-art.js';
import {unlockPaperAudio,paperSound} from './paper-sound.js';
import {hitPuzzle} from './weald-puzzles.js';
import './orbital-ui.css';
import './workbench.css';
import {createWorkbench} from './workbench.js';
import './extraction-ui.css';
import { WEALD, surfaceHeight, heightAt, puzzleNodes, targetAvailable } from './rift-map.js';
import { createBlaster, fire, updateBlaster } from './blaster.js';
import { isSegmentBlocked, moveEntityWithCollisions } from './extraction-data.js';
import { createShipStorage } from './ship-storage.js';
import { PLAYER_RADIUS, abandonRun, createExtractionRun, dropBagItem, emitNoise, extractionMovement,
  extractionSummary, interact, lootContainerItem, pushNotice, selectInteractable, startExtractionDash,
  startReload, swapContainerItem, updateExtraction, useMedpatch } from './extraction.js';
import { createUI } from './weald-ui.js';
import { inkCell, revealInk } from './atlas.js';

const canvas=document.querySelector('#world');
let view=null;
const storage=createShipStorage();
const keys=new Set();
const stepSeconds=1/60;
const strideLength=4;
const previousPose={}, renderedPlayer={};
let mode='journal', time=0, visualTime=0, weapon, run, player, explored, lastCell='';
let pointer=null, pressing=false, movedAt=-10, hudAt=0, manual=false;
let benchmark=[],paperCards=0,frameMs=16.7;
let route=[],waypoint=null,launchAt=0;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const studio=createWorkbench(canvas,()=>{keys.clear();pressing=false;pointer=null;},()=>{
  if(ui.isMapOpen())document.querySelector('#atlas-close').click();
});
const freshWeapon=()=>{
  const crossbow=createBlaster([],{finiteAmmo:true,maxMag:8,surfaceHeight});
  crossbow.surfaceHeight=(x,z)=>surfaceHeight(x,z,run);
  crossbow.damage=3;crossbow.interval=.27;return crossbow;
};
function startView(preview,bag=[],runId) {
  run=createExtractionRun(preview?314159:crypto.getRandomValues(new Uint32Array(1))[0],bag,runId);
  run.lanternBonus=storage.getState().research.pureLantern?1.5:0;
  player=preview?{x:-1.8,z:WEALD.start.z-5,heading:Math.PI,speed:0}:{...WEALD.start,heading:Math.PI,speed:0};
  player.floorY=surfaceHeight(player.x,player.z,run);
  player.walkPhase=0;
  Object.assign(previousPose,player);
  run.shotProps=[...puzzleNodes.shootTargets,...puzzleNodes.altarRoots].map(t=>({...t,worldY:heightAt(t.x,t.z)+t.y}));
  waypoint=null;route=[{x:player.x,z:player.z}];
  time=0;hudAt=0; weapon=freshWeapon(); explored=new Set();lastCell='';movedAt=-10;
  keys.clear();pointer=null;pressing=false;
  view?.cameraFollow(player,1);
}
startView(true);
const ui=createUI(storage,{
  start(loadout) {
    if(mode!=='journal'||!view) return;
    const result=storage.beginExpedition(loadout);
    if(result.reason) return result;
    unlockPaperAudio();
    startView(false,result.bag,result.runId);
    mode='launch';launchAt=visualTime;
    paperSound('seal');ui.launch();
    if(reduceMotion.matches)arrive();
  },
  back() {
    mode='journal';startView(true);ui.back();
  },
  map(open) {
    if(mode!=='field') return;
    const show=open??!ui.isMapOpen();
    keys.clear();pressing=false;
    ui.map(show);
    if(show) updateHUD();
  },
  abandon() {
    if(abandonRun(run)) finish();
  },
  key(code) { action(code); },
  pin(value) {waypoint=value;},
  quick(uid) {quickTake(uid);},
  drop(uid) { dropBagItem(run,player,uid); },
  loot(uid,displaced) {
    if(!run.openContainerId) return {ok:false,reason:'附近没有可取物的容器'};
    return displaced.length?swapContainerItem(run,player,run.openContainerId,uid,displaced):
      lootContainerItem(run,player,run.openContainerId,uid);
  },
});
const dirs={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
function direction() {
  let x=0,z=0;
  for(const k of keys) {
    if(dirs[k]) {x+=dirs[k][0];z+=dirs[k][1];}
  }
  return {x,z};
}
function finish() {
  mode='summary';keys.clear();pressing=false;
  const result=extractionSummary(run);
  storage.settleExpedition(run.runId,result.outcome,result.bag,result);
  ui.finish(result,route,explored,run);
}
function arrive(){
  mode='field';ui.arrived();
  pushNotice(run,run.transmission,4.6);
  updateHUD();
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
  const result=lootContainerItem(run,player,source.id,uid??source.items[0].uid);
  if(result.ok)paperSound('slot');
  else if(result.needSwap){run.openContainerId=source.id;keys.clear();pressing=false;ui.map(true,result.reason);}
  else if(result.reason)pushNotice(run,result.reason,2);
  updateHUD();
}
function action(code) {
  if(mode!=='field'||ui.isMapOpen()||studio.blocksInput()) return;
  if(code==='Space') startExtractionDash(run,player,direction(),time);
  if(code==='KeyQ'&&useMedpatch(run,time).ok)ui.potion();
  if(code==='KeyF') quickTake();
  if(code==='KeyR') startReload(run,weapon,time);
  if(code==='KeyE') {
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
  if(mode!=='field') return;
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
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();pressing=false;});
function captureAim(e) { pointer={x:e.clientX,y:e.clientY}; }
canvas.addEventListener('pointermove',captureAim);
canvas.addEventListener('pointerdown',e=>{
  if(studio.blocksInput())document.activeElement.blur();
  if(mode!=='field'||e.button!==0||ui.isMapOpen()||studio.blocksInput()) return;
  captureAim(e);pressing=true;
  // Fire immediately so a click has the same effect at every refresh rate.
  shoot();
});
window.addEventListener('pointerup',()=>{pressing=false;});
window.addEventListener('pointercancel',()=>{pressing=false;});
document.querySelectorAll('[data-move]').forEach(button=>{
  const code=button.dataset.move;
  button.addEventListener('pointerdown',e=>{e.preventDefault();if(studio.blocksInput())return;keys.add(code);button.setPointerCapture(e.pointerId);});
  const release=()=>keys.delete(code);
  button.addEventListener('pointerup',release);
  button.addEventListener('lostpointercapture',release);
  button.addEventListener('pointercancel',release);
});
document.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>action(button.dataset.action));
function aimAtPointer() {
  return pointer?view?.aim(pointer.x,pointer.y,run,player):null;
}
function shoot() {
  if(run.scan) return;
  if(fire(weapon,player,aimAtPointer(),time)) {
    emitNoise(run,player.x,player.z,7.9,time,{color:0xad835a});ui.soundWave();paperSound('shot');
  } else if(weapon.emptyClickAt===time && time-weapon.readyAt>.52) {
    pushNotice(run,'弩匣已空，按 R 装填银矢。',1.6);
    weapon.readyAt=time+.22;
  }
}
function updateHUD() {
  ui.update(run,player,weapon,time,selectInteractable(run,player),explored,visibleLoot());
}
function step() {
  if(mode!=='field') return;
  time+=stepSeconds;
  Object.assign(previousPose,player);
  const x=player.x,z=player.z, movement=direction();
  const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
  const velocity=extractionMovement(run,movement,sprint,time);
  if(velocity.x||velocity.z) {
    player.heading=Math.atan2(velocity.x,velocity.z);
    moveEntityWithCollisions(player,velocity.x,velocity.z,stepSeconds,PLAYER_RADIUS,run,true);
  }
  player.floorY=surfaceHeight(player.x,player.z,run);
  const distance=Math.hypot(player.x-x,player.z-z);
  player.speed=distance/stepSeconds;
  player.walkPhase+=distance*Math.PI*2/strideLength;
  if(player.speed>1 && run.scan) {
    run.scan=null;pushNotice(run,'移动中断了提灯调查。',1.7);
  }
  if(sprint&&player.speed>6*bookVision.moveSpeedScale&&time-movedAt>.65) {
    movedAt=time;emitNoise(run,player.x,player.z,5.5,time,{silentVisual:true});
  }
  const cell=inkCell(player.x,player.z);
  if(cell!==lastCell) {lastCell=cell;revealInk(player,explored);}
  const last=route.at(-1);
  if(Math.hypot(player.x-last.x,player.z-last.z)>.9)route.push({x:player.x,z:player.z});
  if(pressing) shoot();
  updateBlaster(weapon,stepSeconds,time,(...line)=>isSegmentBlocked(...line,run),
    run.shotProps.filter(t=>targetAvailable(t,run)),(target,bolt)=>{const changed=hitPuzzle(run,target,bolt,time,emitNoise,pushNotice);if(changed)paperSound(target.kind==='bell'?'bell':'snap');});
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
  if(time>=hudAt) {hudAt=time+.075;updateHUD();}
}
function render(dt,blend=1) {
  if(!view)return;
  const launch=mode==='launch'?Math.min(1,visualTime-launchAt):null;
  if(launch===1)arrive();
  const journal=mode==='journal'&&!studio.isOpen();
  let visualPlayer=player;
  if(mode==='field'&&blend<1){
    // Interpolate the paper actor and camera between 60 Hz simulation poses.
    const interpolate=key=>previousPose[key]+(player[key]-previousPose[key])*blend;
    Object.assign(renderedPlayer,player,{
      x:interpolate('x'),z:interpolate('z'),floorY:interpolate('floorY'),walkPhase:interpolate('walkPhase'),
    });
    visualPlayer=renderedPlayer;
  }
  paperCards=view.render(run,visualPlayer,weapon,visualTime,aimAtPointer(),dt,journal,ui.isAtlasRaised(),{journal,launch,waypoint});
  if(mode==='field')ui.anchors(view.project,run);
  studio.stats(performance.now(),1000/frameMs,view.renderer.info.render.calls,paperCards);
}
let previous=performance.now(), accumulator=0, previewFrame=0;
function draw(now) {
  requestAnimationFrame(draw);
  const frameDuration=(now-previous)/1000;
  const dt=Math.min(.10,frameDuration);
  previous=now;
  if(frameDuration>0)frameMs+=.15*(frameDuration*1000-frameMs);
  if(manual) return;
  visualTime+=dt;
  accumulator+=dt;
  while(accumulator>=stepSeconds) {accumulator-=stepSeconds;step();}
  if(mode==='journal'&&!studio.isOpen()&&++previewFrame%3!==0) return;
  render(dt,accumulator/stepSeconds);
  if(mode==='field'&&dt>0) {
    benchmark.push(frameDuration);if(benchmark.length>240) benchmark.shift();
  }
}
requestAnimationFrame(draw);
window.advanceTime=(ms)=>{
  manual=true;
  const steps=Math.max(1,Math.round(ms/1000/stepSeconds));
  for(let i=0;i<steps;i++) step();
  visualTime+=ms/1000;
  render(0);
};
window.resumeGameClock=()=>{manual=false;accumulator=0;benchmark=[];};
window.render_game_to_text=()=>JSON.stringify({
  mode, axes:'x east / z south; metres', player, time:+time.toFixed(2),hp:run.hp,
  magazine:weapon.mag, fired:weapon.fired, hits:weapon.hits, kills:run.kills,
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
    id:e.id,hp:e.hp,state:e.aiState,x:e.x,z:e.z,screen:view?.project(e.x,surfaceHeight(e.x,e.z)+e.elevation,e.z),
  })),
  fpsSamples:benchmark.length,
  fps:benchmark.length?+(benchmark.length/benchmark.reduce((a,b)=>a+b)).toFixed(1):null,
  drawCalls:view?.renderer.info.render.calls??0, triangles:view?.renderer.info.render.triangles??0,
  paperCards, lifeDrawCalls:2, storageError:storage.getStorageError(),
});

const sceneStatus=document.querySelector('#scene-status');
const sceneRetry=document.querySelector('#scene-retry');
let preparingScene=false;
let sceneModuleFailed=false;
class SceneModuleError extends Error {}
async function loadSceneModule(){
  let deadline;
  try{
    const timeout=new Promise((_,reject)=>{
      deadline=setTimeout(()=>reject(new Error('Scene program download stalled')),120_000);
    });
    return await Promise.race([import('./weald-view.js'),timeout]);
  }catch(error){
    throw new SceneModuleError('Scene program could not start',{cause:error});
  }finally{
    clearTimeout(deadline);
  }
}
async function prepareScene(){
  if(preparingScene||view)return;
  preparingScene=true;
  sceneRetry.hidden=true;
  sceneStatus.textContent='正在准备村庄，可先浏览手札。';
  const formatSize=bytes=>(bytes/1_000_000).toFixed(1)+' MB';
  const slowNotice=setInterval(()=>{
    const {bytes,total,downloaded}=sceneDownloadProgress();
    const size=bytes?formatSize(bytes)+(total?' / '+formatSize(total):''):'';
    const message=downloaded?'资源已下载，正在启动场景。':'正在下载场景 '+size;
    if(sceneStatus.textContent!==message)sceneStatus.textContent=message;
  },2500);
  void loadJournalArt(name=>ui.refreshArt(name));
  try{
    const [{createWealdView}]=await Promise.all([loadSceneModule(),prepareSceneAssets()]);
    view=await createWealdView(canvas);
    view.cameraFollow(player,1);
    render(0);
    document.body.classList.add('world-ready');
    document.querySelector('#start-btn').disabled=false;
    sceneStatus.textContent='';
  }catch(error){
    view?.renderer.dispose();
    view=null;
    sceneModuleFailed=error instanceof SceneModuleError;
    console.error('Scene loading failed',error);
    sceneStatus.textContent=sceneModuleFailed?'场景程序下载中断，请重新加载。':'场景加载中断，请重试。';
    sceneRetry.hidden=false;
  }finally{
    clearInterval(slowNotice);
    preparingScene=false;
  }
}
sceneRetry.addEventListener('click',()=>{
  if(sceneModuleFailed)location.reload();
  else void prepareScene();
});
void prepareScene();
