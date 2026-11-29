export const heroHeight = 2.46;
export const controls = [
  ['镜头与景深', [
    ['camDistance','距离',9.5,28,.1,15.2,'m'], ['camPitch','俯仰角',28,56,1,37,'°'],
    ['camYaw','水平偏角',-25,35,1,20,'°'], ['camFov','视野',26,44,1,32,'°'],
    ['dofStrength','景深强度',0,1.2,.01,1], ['dofBand','清晰带宽度',.18,.55,.01,.27],
    ['wheelZoom','滚轮缩放',true],
  ]],
  ['角色移动', [
    ['moveSpeedScale','移动速度',.6,1.6,.05,1,'×'],
  ]],
  ['植被与纸片', [
    ['vegDensity','全局植被密度',.15,2,.01,1], ['villageVegScale','村落花草倍率',.1,1.5,.01,.55],
    ['treeHeightScale','乔木高度',.6,1.8,.01,1], ['bushHeightScale','草花高度',.5,1.8,.01,1],
    ['cardSlim','纸片横向比例',.65,1.15,.01,.82], ['windAmp','风摆幅度',0,2,.01,1], ['windSpeed','风速',.3,2,.01,1],
  ]],
  ['立体书翻折', [
    ['folding','周围剪纸翻起动效',true], ['radius','翻起与怪物现身半径',8,34,.1,16.5,'m'], ['foldBand','翻折过渡宽度',1.5,7,.1,3.5,'m'],
  ]],
  ['天色与天气', [
    ['autoNight','天色随局内时间演进',true], ['night','手动夜色',0,1,.01,0],
    ['autoRain','自动雨量',true], ['rain','手动雨量',0,1.5,.01,0],
    ['mistScale','薄雾浓度',0,1.8,.01,1], ['lanternRadius','提灯照明半径',3.5,10,.1,5.5,'m'],
  ]],
];
const specs=controls.flatMap(([,rows])=>rows);
const defaults=Object.fromEntries(specs.map(([key,,low,,,value])=>[key,typeof low==='boolean'?low:value]));
const storageKey='weald.book-vision.v2';
export const bookVision={...defaults};
const listeners=new Set();
export function applyBookVision(values) {
  for(const [key,,min,max] of specs){
    const value=values?.[key];
    if(typeof min==='boolean'){
      if(typeof value==='boolean') bookVision[key]=value;
    } else if(Number.isFinite(value)) bookVision[key]=Math.max(min,Math.min(max,value));
  }
  for(const listener of listeners) listener();
}
export function plantGrowth(rank,density,maximum){
  const t=Math.max(0,Math.min(1,(density/maximum*1.04-rank)/.04));
  return t*t*(3-2*t);
}
try {
  applyBookVision(JSON.parse(globalThis.localStorage?.getItem(storageKey)??globalThis.localStorage?.getItem('weald.book-vision.v1')??'null'));
} catch { /* Default controls are usable even without storage. */ }
export function observeBookVision(listener){ listeners.add(listener); }
export function resetBookVision(){applyBookVision(defaults);}
export function persistBookVision(){
  try {localStorage.setItem(storageKey,JSON.stringify(bookVision));return true;} catch {return false;}
}
export function saveBookVision(values){applyBookVision(values);persistBookVision();}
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
