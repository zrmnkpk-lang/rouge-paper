import { applyEnemySettings, enemyControls } from './monster-data.js';
export let heroHeight = 2.46;
export const MAX_STACK = 49;
export const controls = [
  ['镜头与景深', [
    ['camDistance','距离',9.5,28,.1,15.2,'m'], ['camPitch','俯仰角',28,56,1,37,'°'],
    ['camYaw','水平偏角',-25,35,1,20,'°'], ['camFov','视野',26,44,1,32,'°'],
    ['dofStrength','景深强度',0,1.2,.01,1], ['dofBand','清晰带宽度',.18,.55,.01,.27],
    ['occluderOpacity','遮挡时不透明度',0,100,1,30,'%'],
    ['wheelZoom','滚轮缩放',true],
  ]],
  ['主角与移动', [
    ['heroScale','主角整体体积缩放',.5,2,.05,1,'×'],
    ['moveSpeedScale','移动速度',.6,1.6,.05,1,'×'],
    ['turnDuration','180° 转身时间',.02,.60,.01,.10,'s'],
  ]],
  ['行囊与地图', [
    ['atlasSize','手札占屏比例',65,96,1,80,'%'],
    ['stackLimit','每组叠放上限',1,MAX_STACK,1,MAX_STACK,' 件'],
  ]],
  ['弓箭', [
    ['arrowDamage','普通箭矢伤害',.25,8,.05,1,' 点'],
    ['fireArrowMultiplier','火焰箭矢命中倍率',.25,5,.05,1.5,'×'],
    ['poisonArrowMultiplier','毒液箭矢命中倍率',.25,5,.05,1,'×'],
    ['poisonDamageMultiplier','每层毒液总伤害倍率',0,5,.05,1,'×'],
    ['poisonDuration','每层毒液持续时间',1,30,.5,10,'s'],
    ['arrowLootMultiplier','箭矢搜刮数量倍率',.5,3,.1,1,'×'],
    ['attackInterval','攻击间隔',.25,3,.05,1,'s'],
  ]],
  ['精力', [
    ['staminaMax','精力上限',10,300,1,100,' 点'],
    ['attackStaminaCost','攻击消耗',0,100,1,10,' 点'],
    ['rollStaminaCost','翻滚消耗',0,100,1,15,' 点'],
    ['sprintStaminaRate','疾跑消耗',0,100,1,10,' 点/s'],
    ['staminaRegen','自然恢复',0,100,1,25,' 点/s'],
  ]],
  ['植被与纸片', [
    ['vegDensity','全局植被密度',.15,2,.01,1], ['villageVegScale','村落花草倍率',.1,1.5,.01,.55],
    ['treeHeightScale','乔木高度',.6,1.8,.01,1], ['bushHeightScale','草花高度',.5,1.8,.01,1],
    ['cardSlim','纸片横向比例',.65,1.15,.01,.82], ['windAmp','风摆幅度',0,2,.01,1], ['windSpeed','风速',.3,2,.01,1],
  ]],
  ['立体书翻折', [
    ['folding','周围剪纸翻起动效',true], ['radius','翻起与怪物现身半径',8,34,.1,16.5,'m'], ['foldBand','翻折过渡宽度',1.5,7,.1,3.5,'m'],
  ]],
  ['战斗与血条', [
    ['drawTime','主角拉弓前摇',.28,.34,.01,.30,'s'],
    ['windupScale','全怪攻击前摇倍率',.25,2,.05,1,'×'],
    ['alwaysShowEnemyHp','视野内常显怪物血条（关闭为智能显隐）',false],
  ]],
  ['音效', [
    ['masterVolume','音效总音量',0,1,.01,.72,''],
    ['ambienceVolume','环境背景音音量',0,1,.01,.62,''],
    ['musicVolume','配乐音量',0,1,.01,.50,''],
    ['spatialAudio','按距离衰减与左右声像',true],
  ]],
  ...enemyControls,
  ['天色与天气', [
    ['autoNight','天色随局内时间演进',true], ['night','手动夜色',0,1,.01,0],
    ['autoRain','自动雨量',true], ['rain','手动雨量',0,1.5,.01,0],
    ['mistScale','薄雾浓度',0,1.8,.01,1], ['lanternRadius','提灯照明半径',3.5,10,.1,5.5,'m'],
  ]],
];
const specs=controls.flatMap(([,rows])=>rows);
export const defaultBookVision=Object.freeze(Object.fromEntries(
  specs.map(([key,,low,,,value])=>[key,typeof low==='boolean'?low:value]),
));
export const bookVision={...defaultBookVision};
const listeners=new Set();

export function normalizeBookVision(values,fallback=defaultBookVision) {
  const normalized={...fallback};
  for(const [key,,min,max] of specs){
    const value=values?.[key];
    if(typeof min==='boolean'){
      if(typeof value==='boolean') normalized[key]=value;
    } else if(Number.isFinite(value)) normalized[key]=Math.max(min,Math.min(max,value));
  }
  return normalized;
}
export function applyBookVision(values) {
  Object.assign(bookVision,normalizeBookVision(values,bookVision));
  heroHeight=2.46*bookVision.heroScale;
  applyEnemySettings(bookVision);
  for(const listener of listeners) listener();
}
export function plantGrowth(rank,density,maximum){
  const t=Math.max(0,Math.min(1,(density/maximum*1.04-rank)/.04));
  return t*t*(3-2*t);
}
applyBookVision(defaultBookVision);
export function observeBookVision(listener){ listeners.add(listener); }
export function paperWind(time,x,z) {
  const phase=x*.43+z*.31, t=time*bookVision.windSpeed;
  return bookVision.windAmp*(.76*Math.sin(t*1.32+phase)+.24*Math.sin(t*3.13+phase*1.71));
}
export function inVision(player,target){
  return (player.x-target.x)**2+(player.z-target.z)**2<bookVision.radius**2;
}
export function foldFraction(distance){
  const {radius,foldBand}=bookVision;
  const t=Math.max(0,Math.min(1,(distance-radius+foldBand)/foldBand));
  return t*t*(3-2*t);
}
