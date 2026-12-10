const groups = [
 ['施法与引导',[
  ['windup','起手时间',.05,1,.01,.30,'s'],['hands','手部特效大小',.15,2.5,.05,1,'×'],['handLight','手部特效强度',.1,2.5,.05,1,'×'],
  ['boost','蓄力增强系数',1,3.5,.05,1.65,'×'],
  ['ramp','达到最大增强',.3,8,.1,2.6,'s']]],
 ['飞行',[
  ['speed','飞行速度',.3,2.5,.05,1,'×'],['arc','抛物线弧高',.2,2.5,.05,1,'×'],
  ['size','弹体大小',.3,2.5,.05,1,'×'],['seed','脱手初始大小',.03,.70,.01,.12,'×'],
  ['growth','脱手长大时间',.04,.8,.01,.23,'s'],['tail','拖尾长度',.1,2,.05,1,'×']]],
 ['命中与粒子',[
  ['area','落地范围',.25,2.5,.05,1,'×'],['height','爆发高度',.25,2.5,.05,1,'×'],
  ['life','落地持续时间',.45,6,.05,2.4,'s'],['intensity','特效强度',.15,2.8,.05,1,'×'],
  ['fleck','粒子大小',.3,2.5,.05,1,'×'],['density','粒子密度',.10,1,.05,.85,'×'],['light','照地亮度',0,2.5,.05,1,'×']]],
 ['屏幕抖动',[
  ['shake','震幅',0,3,.05,1,'×'],['shakeTime','震动时长',.05,1,.01,.34,'s'],['shakeHz','震动频率',2,28,1,10,'Hz']]]
];
const shards=[['pieces','碎块数量',3,22,1,11,''],['scatter','碎块间距',.4,2,.05,1,'×'],['length','碎块长度',.35,1.5,.05,.8,'×']];
const specials={
 ice:[...shards,['vapor','冰雾浓度',0,2,.05,.75,'×'],['eruption','冰柱分批时间',.25,1.8,.05,.95,'s']],shadow:[...shards,['smoke','环绕黑气浓度',0,2.5,.05,1.2,'×'],['swirl','黑气旋速',.3,3,.1,1,'×']],
 storm:[['spin','弹道旋速',.4,5,.1,2.8,'×'],['groundWind','落地涡旋浓度',0,1,.05,.55,'×'],['vortexSpin','落地涡旋转速',.2,3,.1,1,'×']],
 fire:[['flame','火焰翻卷速度',.2,3,.1,1,'×'],['soot','烟炱浓度',0,2.5,.05,1,'×']],poison:[['flow','毒液形变速度',.2,3,.1,1,'×'],['film','液膜宽度',.25,2,.05,1,'×']],
 holy:[['hammer','圣锤大小',.4,2.2,.05,1,'×'],['fall','落锤触地时间',.5,1.6,.05,.9,'s'],['spectral','幻锤显形强度',.1,1.5,.05,.85,'×'],['echo','符印残像强度',0,2,.05,1,'×'],['mist','幻锤光雾',0,2.5,.05,1,'×']]
};
const shakes={fire:[.34,10],ice:[.2,13],storm:[.4,8],poison:[.24,7],shadow:[.29,9],holy:[.48,8]};
const storageKey='spell-arena/tuning-v1';
export function makeTuning(cfg,onEdit){
 const host=document.querySelector('#inspector-fields'),name=document.querySelector('#inspector-name');
 const data={},defaults={};let selected='',saved={};
 try{saved=JSON.parse(localStorage.getItem(storageKey))||{};}catch{}
 function sections(k){return [groups[0],groups[1],[cfg[k].name+'细节',specials[k]],groups[2],groups[3]];}
 for(const k of Object.keys(cfg)){
  const base=defaults[k]={},p=data[k]={};
  base.color='#'+cfg[k].color.toString(16).padStart(6,'0');
  p.color=/^#[a-f0-9]{6}$/i.test(saved?.[k]?.color)?saved[k].color:base.color;
  for(const [,fields] of sections(k))for(const [key,,min,max,step,initial] of fields){
   base[key]=key==='life'?cfg[k].life:key==='shakeTime'?shakes[k][0]:key==='shakeHz'?shakes[k][1]:initial;
   const v=saved?.[k]?.[key];p[key]=Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v/step)*step)):base[key];
  }
 }
 function persist(){try{localStorage.setItem(storageKey,JSON.stringify(data));}catch{}}
 function show(k){
  const open=new Set([...host.querySelectorAll('details[open]')].map(d=>d.dataset.section));
  const first=!selected;selected=k;name.textContent=cfg[k].name;host.replaceChildren();
  for(const [i,[title,fields]] of sections(k).entries()){
   const section=document.createElement('details');section.dataset.section=i;section.open=first?(i===0||i===2):open.has(String(i));
   const heading=document.createElement('summary');heading.textContent=title;section.append(heading);
   for(const [key,label,min,max,step,,unit] of fields){
    const row=document.createElement('div');row.className='param';
    const text=document.createElement('label');text.textContent=label;text.htmlFor='fx-'+key;
    const slider=document.createElement('input');slider.type='range';slider.id=text.htmlFor;
    const value=document.createElement('input');value.type='number';value.setAttribute('aria-label',label+'数值');
    for(const el of [slider,value]){el.min=min;el.max=max;el.step=step;el.value=Number(data[k][key].toFixed(3));}
    const suffix=document.createElement('small');suffix.textContent=unit;
    const commit=el=>{if(el.value===''||!Number.isFinite(el.valueAsNumber)){value.value=slider.value;return;}
     slider.value=el.value;const v=Number(slider.value);value.value=v;data[k][key]=v;persist();onEdit(k,key);};
    slider.oninput=()=>commit(slider);value.onchange=()=>commit(value);row.append(text,slider,value,suffix);section.append(row);
   }
   if(i===0){
    const row=document.createElement('div'),label=document.createElement('label'),picker=document.createElement('input');
    row.className='param color-param';label.textContent='施法光色';label.htmlFor='fx-color';picker.id=label.htmlFor;
    picker.type='color';picker.value=data[k].color;picker.oninput=()=>{data[k].color=picker.value;persist();onEdit(k,'color');};
    row.append(label,picker);section.append(row);
   }
   host.append(section);
  }
 }
 document.querySelector('#reset-fx').onclick=()=>{Object.assign(data[selected],defaults[selected]);show(selected);persist();onEdit(selected);};
 return {data,show};
}
