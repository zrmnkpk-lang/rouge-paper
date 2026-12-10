const defaults = {
  skitter:{title:'腐林孽鬼',hp:3,radius:.57,speed:2.75,damage:11,height:.76,cardHeight:1.24,windup:.22,detail:'沿草沟伏行，听见奔跑会扑向声源。等它压低肩膀时侧闪。'},
  prism:{title:'幽魂灯妖',hp:4,radius:.64,speed:1.75,damage:10,height:1.26,cardHeight:2.38,windup:.40,detail:'漂浮的冷灯会在蓄亮后放出咒火。古树与立石能挡住弹道。'},
  shell:{title:'覆苔墓石魔像',hp:7,radius:.79,speed:1.65,damage:15,height:1.0,cardHeight:2.90,windup:.31,detail:'架盾时石甲能弹开正面银矢。诱它撞墙或侧闪绕背，撞晕期间伤害提高一半。'},
  barghest:{title:'荆棘冥犬',hp:4,radius:.50,speed:3.4,damage:13,height:.75,cardHeight:1.62,windup:.25,detail:'苍白骨甲下藏着冥火。留意伏地蓄势，横向避开扑跃。'},
  boss:{title:'折纸鹿首精',hp:30,radius:1.21,speed:1.5,damage:17,height:1.62,cardHeight:4.55,windup:.58,detail:'祭坛守兽。进入二阶段会召来两只孽鬼，咒火更密。留出两格可带回古树之心。'},
};

// Only fields used by a species are shown in its workbench group.
const fields={
  scale:['整体体积缩放',.35,3,.05,'×'],cardHeight:['卡片高度',.25,10,.01,'m'],cardWidth:['卡片宽度倍率',.25,3,.05,'×'],
  radius:['碰撞半径',.15,3,.01,'m'],height:['受击中心高度',.1,5,.01,'m'],
  hitRadius:['箭矢命中半径',.15,4,.01,'m'],hitHeight:['箭矢命中半高',.1,5,.01,'m'],
  hp:['最大生命',1,300,1],speed:['移动速度',.1,12,.05,'m/s'],damage:['攻击伤害',0,100,1],
  windup:['攻击前摇',.05,3,.01,'s'],cooldown:['攻击冷却',.1,6,.01,'s'],recovery:['攻击后摇',.05,3,.01,'s'],
  range:['起手距离',.5,32,.05,'m'],sight:['索敌距离',1,32,.1,'m'],
  chaseSight:['追击视距',1,40,.1,'m'],lostSightTime:['脱离追击时间',.1,12,.1,'s'],
  leashScale:['巡逻脱战半径倍率',.25,3,.05,'×'],hearing:['听觉倍率',0,3,.05,'×'],
  chargeHitPadding:['近战命中余量',.05,2,.01,'m'],
  chargeSpeed:['冲锋速度',1,25,.1,'m/s'],chargeTime:['冲锋时长',.05,2,.01,'s'],
  orbSpeed:['咒火速度',1,24,.1,'m/s'],orbRadius:['咒火半径',.05,1.5,.01,'m'],orbLife:['咒火寿命',.2,8,.1,'s'],
  retreatRange:['后撤距离',0,15,.1,'m'],stunTime:['撞墙眩晕',.1,8,.1,'s'],stunDamage:['眩晕承伤倍率',1,4,.05,'×'],
  territoryScale:['祭坛警戒与脱战半径倍率',.5,3,.05,'×'],roamRadius:['首领活动半径',1,20,.1,'m'],
  blastRadius:['落点伤害半径',.5,14,.01,'m'],enragedBlastRadius:['二阶段落点半径',.5,14,.01,'m'],
  blastExtraWindup:['落点额外前摇',0,2,.01,'s'],blastBonus:['落点额外伤害',0,80,1],
  phaseThreshold:['二阶段生命阈值',.1,.9,.01],phaseWindup:['二阶段前摇倍率',.2,2,.05,'×'],
  phaseCooldown:['二阶段攻击冷却',.1,6,.05,'s'],phaseHeal:['未断根时回血比例',0,.5,.01],
  radialCount:['环射弹数',1,32,1],phaseRadialCount:['二阶段环射弹数',1,32,1],
  fanCount:['扇射弹数',1,24,1],phaseFanCount:['二阶段扇射弹数',1,24,1],fanSpeed:['扇射速度',1,24,.1,'m/s'],
  fanAngle:['扇射弹间夹角',.05,1,.01,'rad'],fanRadius:['扇射弹半径',.05,1.5,.01,'m'],
};
const special={
  skitter:{range:2.85,chargeSpeed:7.7,chargeTime:.29},
  shell:{range:4.3,chargeSpeed:8.1,chargeTime:.42,stunTime:2.2,stunDamage:1.5},
  barghest:{range:2.85,chargeSpeed:12.6,chargeTime:.29},
  prism:{range:11,retreatRange:6,orbSpeed:5.6,orbRadius:.23,orbLife:2.6},
  boss:{range:15.6,territoryScale:2,roamRadius:10.4,blastRadius:4.56,enragedBlastRadius:5.3,blastExtraWindup:.20,
    blastBonus:5,phaseThreshold:.5,phaseWindup:.75,phaseCooldown:1,phaseHeal:.12,
    radialCount:8,phaseRadialCount:12,fanCount:5,phaseFanCount:7,orbSpeed:4.8,orbRadius:.28,orbLife:2.6,fanSpeed:6.3,fanAngle:.25,fanRadius:.27},
};
export const ENEMIES={};
export const enemyControls=[];
const bindings=[];
export let enemyRevision=0;
for(const [type,base] of Object.entries(defaults)){
  const def=ENEMIES[type]={...base,baseCardHeight:base.cardHeight,scale:1,cardWidth:1,
    hitRadius:type==='boss'?1.6:type==='shell'?1.35:.95,hitHeight:type==='boss'?2.15:1.45,
    cooldown:1.47,recovery:special[type].chargeTime ? .26 : .36,...special[type]};
  if(type!=='boss'){
    Object.assign(def,{sight:type==='prism'?11.5:9.2,chaseSight:14.5,lostSightTime:3.5,leashScale:1,hearing:1});
    if(def.chargeTime)def.chargeHitPadding=.44;
  }
  const rows=[];
  for(const [name,[label,min,max,step,unit='']] of Object.entries(fields)){
    if(!(name in def))continue;
    const key=type+'_'+name;
    rows.push([key,label,min,max,step,def[name],unit]);bindings.push([key,def,name]);
  }
  enemyControls.push([def.title,rows]);
}
export function applyEnemySettings(settings){
  let changed=false;
  for(const [key,def,name] of bindings){
    if(def[name]!==settings[key]){def[name]=settings[key];changed=true;}
  }
  if(changed)enemyRevision++;
}
export const cardWidthFactor=def=>def.cardWidth*def.baseCardHeight/def.cardHeight;
