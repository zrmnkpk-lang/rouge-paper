
import {applyBookVision,bookVision,controls,observeBookVision,persistBookVision,resetBookVision} from './book-vision.js';
import {paperSound,unlockPaperAudio} from './paper-sound.js';

const presets=[
  ['微距绘本',{camDistance:15.2,camPitch:37,camYaw:20,camFov:32,dofStrength:1,dofBand:.27,vegDensity:1,villageVegScale:.55,radius:16.5,mistScale:1,autoNight:true,autoRain:true}],
  ['幽林深探',{camDistance:19,camPitch:44,camYaw:16,camFov:35,dofStrength:.83,dofBand:.34,vegDensity:1.45,villageVegScale:.48,radius:22,mistScale:1.27,autoNight:false,night:.51,autoRain:false,rain:.18}],
  ['蚀月暴雨',{camDistance:16,camPitch:39,camYaw:22,camFov:33,dofStrength:.76,dofBand:.30,vegDensity:1.24,villageVegScale:.46,radius:16,mistScale:1.6,autoNight:false,night:1,autoRain:false,rain:1.5,lanternRadius:7}],
];

export function createWorkbench(canvas,releaseInput,beforeOpen){
  const panel=document.querySelector('#workbench'),toggle=document.querySelector('#workbench-toggle');
  const fields=panel.querySelector('.studio-fields'),status=panel.querySelector('[role=status]');
  const close=panel.querySelector('[data-studio-close]');
  const inputs=new Map();
  for(const [index,[title,rows]] of controls.entries()){
    const group=document.createElement('details'), titleButton=document.createElement('summary');
    group.open=index===0;titleButton.textContent=title;
    group.append(titleButton);
    const tray=document.createElement('div');tray.className='studio-group';group.append(tray);
    for(const [key,name,min,max,step,,unit=''] of rows){
      if(typeof min==='boolean'){
        const control=document.createElement('button');control.type='button';control.className='paper-switch';
        control.setAttribute('role','switch');control.name=key;
        const label=document.createElement('span');label.textContent=name;
        control.append(label,document.createElement('i'));tray.append(control);
        control.onclick=()=>{applyBookVision({[key]:!bookVision[key]});paperSound('slot');};
        inputs.set(key,control);
      }else{
        const row=document.createElement('label'),text=document.createElement('span');
        text.textContent=name;
        const input=document.createElement('input'),output=document.createElement('output');
        input.name=key;input.type='range';input.min=min;input.max=max;input.step=step;output.dataset.unit=unit;
        row.append(text,input,output);tray.append(row);inputs.set(key,input);
        input.addEventListener('input',()=>applyBookVision({[key]:input.valueAsNumber}));
      }
    }
    fields.append(group);
  }
  for(const [title,values] of presets){
    const button=document.createElement('button');button.type='button';button.textContent=title;
    button.onclick=()=>{applyBookVision(values);paperSound('slot');status.textContent='已载入 '+title;};
    panel.querySelector('.studio-presets').append(button);
  }
  function sync(){
    for(const [key,input] of inputs){
      const value=bookVision[key];
      if(input.tagName==='BUTTON')input.setAttribute('aria-checked',value);
      else {
        input.value=value;
        input.style.setProperty('--travel',(100*(value-Number(input.min))/(Number(input.max)-Number(input.min)))+'%');
        const output=input.nextElementSibling;output.textContent=value+output.dataset.unit;
      }
    }
    inputs.get('night').disabled=bookVision.autoNight;
    inputs.get('rain').disabled=bookVision.autoRain;
  }
  observeBookVision(sync);sync();
  const isOpen=()=>panel.classList.contains('drawer-open');
  function show(open){
    if(open){beforeOpen();unlockPaperAudio();paperSound('page');}
    panel.inert=!open;panel.classList.toggle('drawer-open',open);
    document.body.classList.toggle('studio-open',open);toggle.setAttribute('aria-expanded',open);
    releaseInput();(open?close:toggle).focus({preventScroll:true});
  }
  toggle.onclick=()=>show(!isOpen());close.onclick=()=>show(false);
  panel.querySelector('[data-studio-save]').onclick=()=>{status.textContent=persistBookVision()?'已保存到本机浏览器':'浏览器储存不可用';paperSound('slot');};
  panel.querySelector('[data-studio-reset]').onclick=()=>{resetBookVision();status.textContent='已恢复默认参数';paperSound('slot');};
  panel.querySelector('[data-studio-copy]').onclick=async()=>{
    const json=JSON.stringify(bookVision,null,2);
    try{await navigator.clipboard.writeText(json);status.textContent='已复制参数 JSON';}
    catch{const fallback=panel.querySelector('textarea');fallback.hidden=false;fallback.value=json;fallback.select();status.textContent='参数已选中，可手动复制';}
  };
  document.addEventListener('keydown',e=>{
    if((e.code==='F2'||e.code==='Backquote')&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&e.target.tagName!=='TEXTAREA'){e.preventDefault();show(!isOpen());}
    else if(e.code==='Escape'&&isOpen()){e.preventDefault();show(false);}
  },true);
  document.addEventListener('focusin',e=>{if(panel.contains(e.target))releaseInput();});
  panel.addEventListener('pointerdown',releaseInput);
  canvas.addEventListener('wheel',e=>{
    if(!bookVision.wheelZoom||document.querySelector('dialog[open]'))return;
    e.preventDefault();applyBookVision({camDistance:Math.round((bookVision.camDistance+Math.sign(e.deltaY)*.6)*10)/10});
  },{passive:false});
  let last=-Infinity;
  return {isOpen,blocksInput:()=>isOpen()&&panel.contains(document.activeElement),
    stats(now,fps,calls,cards){
      if(!isOpen()||now-last<250)return;
      last=now;panel.querySelector('.studio-stats').textContent='FPS '+Math.round(fps)+' · 绘制 '+calls+' · 纸片 '+cards.toLocaleString();
    }
  };
}

