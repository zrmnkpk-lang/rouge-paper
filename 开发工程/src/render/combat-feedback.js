export const HERO_HIT_SECONDS=.28;
export const ENEMY_HIT_SECONDS=.24;
const flashWhiteSeconds=.07;

export function hitFlash(until,now,duration){
  if(!(until>now))return 0;
  const age=Math.max(0,duration-(until-now));
  if(age<flashWhiteSeconds)return Math.exp(Math.log(.72)*age/flashWhiteSeconds);
  const t=(age-flashWhiteSeconds)/(duration-flashWhiteSeconds);
  return .72*Math.expm1(3*(1-t))/Math.expm1(3);
}

// Keep the previous torn edge when another hit lands during its 0.4 s retreat.
export function trailingHp(actor,now){
  const age=now-actor.damagedAt;
  if(!(age<.4))return actor.hp;
  const t=Math.max(0,(age-.07)/.33);
  return actor.hp+Math.max(0,actor.hpFrom-actor.hp)*(1-t*t*(3-2*t));
}
export function takeHit(actor,damage,time,duration){
  actor.hpFrom=trailingHp(actor,time);
  actor.damagedAt=time;
  actor.hitUntil=time+duration;
  actor.hp=Math.max(0,actor.hp-damage);
}
export function shieldRaised(enemy,time){
  return enemy.type==='shell'&&enemy.aiState==='chase'&&!(enemy.stunnedUntil>time)&&
    (enemy.action==='warning'||enemy.action==='approach');
}
