import { puzzleNodes, braziers, rainStrength, rainRoof, targetAvailable } from './weald-map.js';

export function createPuzzles(){
  return {pinsBroken:new Set(),sheltersOpen:new Set(),brazierTimers:new Map(),bells:new Map(),brokenWalls:new Set(),
    severedRoots:new Set(),totemUnlocked:false,ritualCompleted:false,millFace:'upright',refold:null};
}
export function accessibleCache(c,run){
  return (c.id!=='mill-loft'||(run.puzzles.millFace==='flat_b'&&!run.puzzles.refold))&&(c.id!=='hollow'||run.puzzles.totemUnlocked)&&(c.id!=='ancient-oil-box'||run.puzzles.brokenWalls.size>0);
}
export function openCover(run,time){
  const p=run.puzzles;p.pinsBroken.add('pin-canopy-2');p.sheltersOpen.add('fire-1');p.coverAt=time;
  if(run.lit.has('fire-1')){p.brazierTimers.set('fire-1',Infinity);p.halfTuned=run.lit.has('fire-0');}
}
export function severRoot(run,id){
  const boss=run.enemies.find(e=>e.isBoss);
  if(!boss||boss.hp<=0||run.records.size!==3||run.puzzles.severedRoots.has(id)||!puzzleNodes.altarRoots.some(root=>root.id===id))return;
  run.puzzles.severedRoots.add(id);boss.fullHp??=boss.maxHp;
  boss.maxHp=boss.fullHp*(1-.15*run.puzzles.severedRoots.size);boss.hp=Math.min(boss.hp,boss.maxHp);
}
export function hitPuzzle(run,target,bolt,time,noise,notice){
  if(!targetAvailable(target,run))return;
  const p=run.puzzles;
  if(target.id==='pin-fold-A'){
    if(bolt.vz<0&&Math.abs(bolt.vx)<Math.abs(bolt.vz)*.22){notice(run,'弩矢被桥面挡住，从磨坊侧岸瞄准红骨栓。');return;}
    p.pinsBroken.add(target.id);p.millFace='flat_a';
    const fold=run.folds.A;fold.state='opening';fold.openAt=time+fold.settleTime;
    noise(run,fold.x,fold.z,12,time);notice(run,'骨栓断裂，河对岸的折桥正在落下。');
  }else if(target.kind==='bell'){
    if(time-(p.bells.get(target.id)??-20)<8)return;
    p.bells.set(target.id,time);noise(run,target.x,target.z,16,time,{duration:6.5,color:0xffbc63});
    for(const e of run.enemies){
      if(!e.active||e.hp<=0||e.isBoss||Math.hypot(e.x-target.x,e.z-target.z)>16)continue;
      e.concealed=false;e.aiState='investigate';e.action='approach';
      e.investigateX=target.x;e.investigateZ=target.z;e.investigateUntil=e.luredUntil=time+6.5;
    }
    notice(run,'驱鸦铜铃响起，巡逻魔物正在前往铃下。');
  }else if(target.kind==='root'){
    severRoot(run,target.id);notice(run,'腐根断裂，红色血光从祭坛退去。');
  }else {openCover(run,time);notice(run,'油纸斜篷撑起，半月火盆已避雨。');}
  return true;
}
export function lightBrazier(run,id,time,notice){
  const p=run.puzzles,b=braziers.find(b=>b.id===id);
  run.lit.add(id);
  p.brazierTimers.set(id,rainRoof(b.x,b.z,run)?Infinity:puzzleNodes.brazierRules.rainExtinguishSeconds);
  if(id==='fire-0')notice(run,'碑文显影：先借屋檐火，再撑折纸篷，疾步赴石心。');
  if(id==='fire-1')p.halfTuned=run.lit.has('fire-0')&&p.sheltersOpen.has('fire-1');
  if(id!=='fire-2')return;
  if(run.lit.size===3&&p.halfTuned){
    p.ritualCompleted=true;p.ritualAt=time;
    for(const basin of braziers)p.brazierTimers.set(basin.id,Infinity);
    run.beacons.E2.unlocked=true;run.beacons.E2.discovered=true;
    notice(run,'三焰驱散瘴气，女巫手札显形，远古符文石门开启。');
  }else{
    p.retryCenter=true;notice(run,'阵心未能共鸣。先稳住新月与半月，再回阵心引火。');
  }
}
export function updateFires(run,dt,time,noise,notice){
  const p=run.puzzles;if(p.ritualCompleted||rainStrength(run)<=0)return;
  for(const b of braziers){
    if(!run.lit.has(b.id)||rainRoof(b.x,b.z,run))continue;
    const left=p.brazierTimers.get(b.id)-dt;p.brazierTimers.set(b.id,left);
    if(left>0)continue;
    run.lit.delete(b.id);p.brazierTimers.delete(b.id);p.steam={x:b.x,z:b.z,time};
    noise(run,b.x,b.z,9,time);notice(run,'雨水浇熄了露天火焰。先稳住廊檐与油纸篷下的火种。');
  }
}
