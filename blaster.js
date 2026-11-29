import { surfaceHeight as heightAt } from './rift-map.js';

function targetHeight(target,time,surfaceHeight) {
  const bob=target.type==='skitter'||target.type==='shell'?.055:.16;
  return surfaceHeight(target.x,target.z)+(target.elevation??1.24)+bob*Math.sin(time*2+target.x*.61);
}

const FLIGHT_SPEED = 34;
const FLIGHT_TIME = .66;
const HIT_RADIUS = .95;
const COOLDOWN = .20;

export function createBlaster(targets = [], options = {}) {
  const finiteAmmo = Boolean(options.finiteAmmo);
  const maxMag = options.maxMag ?? 12;
  return {
    targets: targets.map(({ x, z, hp }) => ({ x, z, hp, maxHp: hp, hitUntil: 0 })),
    bolts: [],
    sparks: [],
    fired: 0,
    hits: 0,
    down: 0,
    readyAt: 0,
    flashUntil: 0,
    damage: 1,
    interval: COOLDOWN,
    finiteAmmo,
    mag: maxMag,
    maxMag,
    reloadUntil: 0,
    emptyClickAt: -1,
    surfaceHeight: options.surfaceHeight ?? heightAt,
  };
}

export function muzzleAt(player,heading,surfaceHeight = heightAt) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return {
    x:player.x+sin*.54+cos*.34,
    y:surfaceHeight(player.x,player.z)+.98,
    z:player.z+cos*.54-sin*.34,
  };
}

export function fire(blaster,player,aim,time) {
  if (time+1e-5 < blaster.readyAt || !aim) return false;
  if (blaster.finiteAmmo) {
    if (time < blaster.reloadUntil) return false;
    if (blaster.mag <= 0) {
      blaster.emptyClickAt = time;
      return false;
    }
  }
  if (Math.hypot(aim.x-player.x,aim.z-player.z)<.65) return false;
  const heading = Math.atan2(aim.x-player.x,aim.z-player.z);
  const origin = muzzleAt(player,heading,blaster.surfaceHeight);
  const dx = aim.x-origin.x;
  const dy = aim.y-origin.y;
  const dz = aim.z-origin.z;
  const distance = Math.hypot(dx,dy,dz);
  if (distance < .12) return false;
  const scale = FLIGHT_SPEED/distance;
  blaster.muzzle=origin;
  blaster.bolts.push({...origin,age:0,vx:dx*scale,vy:dy*scale,vz:dz*scale,life:FLIGHT_TIME,damage:blaster.damage});
  if (blaster.finiteAmmo) blaster.mag = Math.max(0, blaster.mag - 1);
  blaster.fired++;
  blaster.readyAt=time+blaster.interval;
  blaster.flashUntil=time+.10;
  player.heading=heading;
  return true;
}

export function updateBlaster(blaster,dt,time,isBlocked = null, props = [], onPropHit = null) {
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
      const radius=target.kind?target.radius:target.type==='boss'?1.60:target.type==='shell'?1.35:HIT_RADIUS;
      const tolerance=target.kind ? .98 : target.type==='boss'?2.15:1.45;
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
    if(isBlocked?.(bolt.x,bolt.y,bolt.z,bolt.x+x*travel,bolt.y+y*travel,bolt.z+z*travel)){
      blaster.sparks.push({x:bolt.x+x*travel,y:bolt.y+y*travel,z:bolt.z+z*travel,age:0,destroyed:false});
      return false;
    }
    if (impact) {
      if(impact.kind)onPropHit?.(impact,bolt);
      else {
      impact.hp=Math.max(0,impact.hp-bolt.damage*(impact.stunnedUntil>time?1.5:1));
      impact.hitUntil=time+.18;
      blaster.hits++;
      if (!impact.hp) blaster.down++;
      }
      blaster.sparks.push({
        x:bolt.x+x*hitFraction,y:bolt.y+y*hitFraction,z:bolt.z+z*hitFraction,
        age:0,destroyed:!impact.hp,
      });
      return false;
    }
    bolt.x+=x;
    bolt.y+=y;
    bolt.z+=z;
    bolt.life-=step;bolt.age+=step;
    return bolt.life>1e-5 && bolt.y>blaster.surfaceHeight(bolt.x,bolt.z)+.05;
  });
  blaster.sparks=blaster.sparks.filter(spark => {
    spark.age+=dt;
    return spark.age<.34;
  });
}
