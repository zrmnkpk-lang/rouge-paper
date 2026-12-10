import { ENEMIES } from './monster-data.js';
import { bookVision, heroHeight } from './book-vision.js';
import { consumeBagAmmo, countBagItem } from './hunter-storage.js';
import { surfaceHeight as heightAt } from './weald-map.js';
import { ENEMY_HIT_SECONDS, shieldRaised, takeHit } from '../render/combat-feedback.js';

function targetHeight(target,time,surfaceHeight) {
  const bob=target.type==='skitter'||target.type==='shell'?.055:.16;
  return surfaceHeight(target.x,target.z)+(target.elevation??1.24)+bob*Math.sin(time*2+target.x*.61);
}

export const DRAW_TIME = .30;
export const SHOT_RECOVERY_SECONDS = .70;
export const drawDuration = (weapon, time, setting=DRAW_TIME) =>
  setting + (weapon.releasedAt>(weapon.holsteredAt??-Infinity) && time-weapon.releasedAt<.26 ? -.04 : .02);
export const drawProgress = (draw, time) => Math.max(0,Math.min(1,(time-draw.start)/draw.duration));
// Model-space arrow nock at full draw, shared with the hand pose.
export const nockHeight = .733, nockForward = .133;

const FLIGHT_SPEED = 34;
const FLIGHT_TIME = .66;
const HIT_RADIUS = .95;

export function createBlaster(targets = [], options = {}) {
  return {
    targets: targets.map(({ x, z, hp }) => ({ x, z, hp, maxHp: hp, hitUntil: 0 })),
    bolts: [],
    sparks: [],
    fired: 0,
    hits: 0,
    down: 0,
    readyAt: 0,
    damage: 1,
    bag: options.bag ?? null,
    arrowId: 'ammo',
    surfaceHeight: options.surfaceHeight ?? heightAt,
  };
}

export function muzzleAt(player,heading,surfaceHeight = heightAt) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return {
    x:player.x+sin*nockForward*heroHeight,
    y:surfaceHeight(player.x,player.z)+nockHeight*heroHeight,
    z:player.z+cos*nockForward*heroHeight,
  };
}

export function canDraw(blaster,player,aim,time,lead=0) {
  if (time+lead+1e-5 < blaster.readyAt || !aim) return false;
  if (Math.hypot(aim.x-player.x,aim.z-player.z)<.65) return false;
  return !blaster.bag || countBagItem(blaster.bag,blaster.arrowId)>0;
}

export function fire(blaster,player,aim,time) {
  if (!canDraw(blaster,player,aim,time)) return false;
  const heading = Math.atan2(aim.x-player.x,aim.z-player.z);
  const origin = muzzleAt(player,heading,blaster.surfaceHeight);
  const dx = aim.x-origin.x;
  const dy = aim.y-origin.y;
  const dz = aim.z-origin.z;
  const distance = Math.hypot(dx,dy,dz);
  if (distance < .12) return false;
  const arrowId=blaster.arrowId;
  if (blaster.bag && !consumeBagAmmo(blaster.bag,1,arrowId)) return false;
  const scale = FLIGHT_SPEED/distance;
  blaster.shotHeading=heading;
  blaster.shotPitch=Math.atan2(dy,Math.hypot(dx,dz));
  blaster.releasedAt=time;
  const baseDamage=blaster.damage*bookVision.arrowDamage;
  const multiplier=arrowId==='ammo_fire'?bookVision.fireArrowMultiplier:
    arrowId==='ammo_poison'?bookVision.poisonArrowMultiplier:1;
  blaster.bolts.push({...origin,modelSize:heroHeight,age:0,vx:dx*scale,vy:dy*scale,vz:dz*scale,life:FLIGHT_TIME,
    arrowId,damage:baseDamage*multiplier,
    poisonDamage:arrowId==='ammo_poison'?baseDamage*bookVision.poisonDamageMultiplier:0,
    poisonDuration:bookVision.poisonDuration});
  blaster.fired++;
  blaster.readyAt=time+bookVision.attackInterval;
  return true;
}

export function advancePoison(enemy,blaster,time) {
  if(!enemy.poison?.length)return;
  let damage=0;
  for(const layer of enemy.poison){
    const through=Math.min(time,layer.endsAt);
    damage+=layer.damagePerSecond*Math.max(0,through-layer.appliedAt);
    layer.appliedAt=through;
  }
  enemy.poison=enemy.poison.filter(layer=>time<layer.endsAt);
  const epsilon=1e-8;
  if(damage+epsilon>=enemy.hp){
    takeHit(enemy,enemy.hp,time,ENEMY_HIT_SECONDS);
    blaster.down++;
  }else enemy.hp-=damage;
}

export function updateBlaster(blaster,dt,time,isBlocked = null, props = [], onPropHit = null, events = null) {
  blaster.bolts=blaster.bolts.filter(bolt => {
    const step=Math.min(dt,bolt.life);
    const x=bolt.vx*step;
    const y=bolt.vy*step;
    const z=bolt.vz*step;
    const lengthSq=x*x+z*z;
    let impact=null;
    let hitFraction=Infinity;
    for (const target of [...blaster.targets,...props]) {
      if (!target.kind && !target.hp) continue;
      const dx=target.x-bolt.x;
      const dy=(target.kind?target.worldY:targetHeight(target,time,blaster.surfaceHeight))-bolt.y;
      const dz=target.z-bolt.z;
      const def=ENEMIES[target.type];
      const radius=target.kind?target.radius:def?def.hitRadius*def.scale:HIT_RADIUS;
      const tolerance=target.kind?.98:def?def.hitHeight*def.scale:1.45;
      // Intersect the swept horizontal disc and the vertical slab, keeping the earliest entry.
      let enter=0, leave=1;
      if(lengthSq>1e-9){
        const along=(dx*x+dz*z)/lengthSq;
        const cross=dx*z-dz*x;
        const remaining=radius*radius-cross*cross/lengthSq;
        if(remaining<0)continue;
        const span=Math.sqrt(remaining/lengthSq);
        enter=Math.max(enter,along-span);leave=Math.min(leave,along+span);
      }else if(dx*dx+dz*dz>radius*radius)continue;
      if(Math.abs(y)>1e-8){
        const a=(dy-tolerance)/y,b=(dy+tolerance)/y;
        enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));
      }else if(Math.abs(dy)>tolerance)continue;
      if(enter<=leave&&enter<hitFraction){impact=target;hitFraction=enter;}
    }
    const travel=impact?hitFraction:1;
    const blocked=isBlocked?.(bolt.x,bolt.y,bolt.z,bolt.x+x*travel,bolt.y+y*travel,bolt.z+z*travel);
    function record(kind,fraction,target=null,revealed=false) {
      const point={x:bolt.x+x*fraction,y:bolt.y+y*fraction,z:bolt.z+z*fraction};
      blaster.sparks.push({...point,age:0,destroyed:kind==='kill',kind});
      events?.push({type:'arrow_impact',kind,...point,vx:bolt.vx,vy:bolt.vy,vz:bolt.vz,target,revealed,time,arrowId:bolt.arrowId});
    }
    if(blocked){
      let lo=0,hi=travel;
      for(let i=0;i<5;i++){
        const mid=(lo+hi)*.5;
        if(isBlocked(bolt.x,bolt.y,bolt.z,bolt.x+x*mid,bolt.y+y*mid,bolt.z+z*mid))hi=mid;
        else lo=mid;
      }
      record(blocked==='wood'?'wood':'stone',hi);
      return false;
    }
    if (impact) {
      if(impact.kind){
        onPropHit?.(impact,bolt);
        record(impact.kind==='bell'?'metal':'wood',hitFraction);
      }
      else {
        const frontal=-(bolt.vx*Math.sin(impact.heading)+bolt.vz*Math.cos(impact.heading))>Math.hypot(bolt.vx,bolt.vz)*.53;
        if(!shieldRaised(impact,time)||!frontal){
          takeHit(impact,bolt.damage*(impact.stunnedUntil>time?(ENEMIES[impact.type]?.stunDamage??1.5):1),time,ENEMY_HIT_SECONDS);
          if(impact.hp>0&&bolt.poisonDamage>0){
            (impact.poison??=[]).push({endsAt:time+bolt.poisonDuration, appliedAt:time,
              damagePerSecond:bolt.poisonDamage/bolt.poisonDuration});
          }
          const revealed=impact.concealed;
          impact.concealed=false;
          blaster.hits++;
          if (!impact.hp) blaster.down++;
          record(!impact.hp?'kill':'flesh',hitFraction,impact,revealed);
        } else record('shield',hitFraction,impact);
      }
      return false;
    }
    if (bolt.y+y<=blaster.surfaceHeight(bolt.x+x,bolt.z+z)+.05) {
      record('stone',1);
      return false;
    }
    bolt.x+=x;
    bolt.y+=y;
    bolt.z+=z;
    bolt.life-=step;bolt.age+=step;
    return bolt.life>1e-5;
  });
  blaster.sparks=blaster.sparks.filter(spark => {
    spark.age+=dt;
    return spark.age<.34;
  });
}
