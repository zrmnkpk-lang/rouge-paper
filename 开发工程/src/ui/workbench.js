
import {applyBookVision,bookVision,controls,observeBookVision} from '../core/book-vision.js';
import {paperSound,unlockPaperAudio} from '../audio/paper-sound.js';
import {
  canWriteProjectSettings, importWorkbenchSettings, restoreSavedSettings, saveBrowserSettings,
  saveProjectSettings, workbenchSaveMessage, workbenchUsesBrowserStorage, writeWorkbenchFile,
} from './workbench-settings.js';

const presets=[
  ['微距绘本',{camDistance:15.2,camPitch:37,camYaw:20,camFov:32,dofStrength:1,dofBand:.27,vegDensity:1,villageVegScale:.55,radius:16.5,mistScale:1,autoNight:true,autoRain:true}],
  ['幽林深探',{camDistance:19,camPitch:44,camYaw:16,camFov:35,dofStrength:.83,dofBand:.34,vegDensity:1.45,villageVegScale:.48,radius:22,mistScale:1.27,autoNight:false,night:.51,autoRain:false,rain:.18}],
  ['蚀月暴雨',{camDistance:16,camPitch:39,camYaw:22,camFov:33,dofStrength:.76,dofBand:.30,vegDensity:1.24,villageVegScale:.46,radius:16,mistScale:1.6,autoNight:false,night:1,autoRain:false,rain:1.5,lanternRadius:7}],
];

export function createWorkbench(canvas,releaseInput,beforeOpen,canOpen=()=>true){
  const panel=document.querySelector('#workbench'),toggle=document.querySelector('#workbench-toggle');
  const fields=panel.querySelector('.studio-fields'),status=panel.querySelector('[role=status]');
  const close=panel.querySelector('[data-studio-close]');
  const save=panel.querySelector('[data-studio-save]'),load=panel.querySelector('[data-studio-import]');
  const reset=panel.querySelector('[data-studio-reset]'),fileInput=panel.querySelector('[data-studio-file]');
  if(workbenchUsesBrowserStorage){
    save.textContent='导出配置';
    reset.textContent='恢复默认';
    status.textContent='参数会自动保存在当前浏览器。';
  }
  const inputs=new Map(), units=new Map();
  let wheelSave;
  function saveChange(values){
    if(workbenchUsesBrowserStorage){
      try{saveBrowserSettings(values);status.textContent='已保存在当前浏览器。';}
      catch(error){status.textContent=error.message;}
      return;
    }
    if(!canWriteProjectSettings()){
      status.textContent=location.protocol==='file:'?'点「保存」选择当前 HTML 并允许写入。':'正在预览，点「保存」写入配置文件。';
      return;
    }
    status.textContent='正在保存…';
    saveProjectSettings(values).then(
      ()=>{status.textContent=workbenchSaveMessage();},
      error=>{status.textContent=error.message;},
    );
  }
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
        control.onclick=()=>{
          const change={[key]:!bookVision[key]};
          applyBookVision(change);saveChange(change);paperSound('slot');
        };
        inputs.set(key,control);
      }else{
        const row=document.createElement('label'),text=document.createElement('span');
        text.textContent=name;
        const input=document.createElement('input'),output=document.createElement('output');
        input.name=key;input.type='range';input.step='any';
        input.min=min;input.max=max;
        units.set(key,unit);
        row.append(text,input,output);tray.append(row);inputs.set(key,input);
        const preview=()=>{
          const snapped=min+Math.round((input.valueAsNumber-min)/step)*step;
          applyBookVision({[key]:Number(snapped.toFixed(5))});
        };
        input.addEventListener('input',preview);
        input.addEventListener('change',()=>{preview();saveChange({[key]:bookVision[key]});});
        input.addEventListener('keydown',e=>{
          const delta={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10}[e.key];
          if(delta===undefined && e.key!=='Home' && e.key!=='End')return;
          e.preventDefault();
          const value=e.key==='Home'?min:e.key==='End'?max:bookVision[key]+delta*step;
          applyBookVision({[key]:Number(value.toFixed(5))});saveChange({[key]:bookVision[key]});
        });
      }
    }
    fields.append(group);
  }
  for(const [title,values] of presets){
    const button=document.createElement('button');button.type='button';button.textContent=title;
    button.onclick=()=>{applyBookVision(values);saveChange(values);paperSound('slot');};
    panel.querySelector('.studio-presets').append(button);
  }
  function sync(){
    for(const [key,input] of inputs){
      const value=bookVision[key];
      if(input.tagName==='BUTTON')input.setAttribute('aria-checked',value);
      else {
        input.value=value;
        input.style.setProperty('--travel',(100*(value-Number(input.min))/(Number(input.max)-Number(input.min)))+'%');
        const actual=value+units.get(key);
        input.nextElementSibling.textContent=actual;
        input.setAttribute('aria-valuetext',actual);
      }
    }
    inputs.get('night').disabled=bookVision.autoNight;
    inputs.get('rain').disabled=bookVision.autoRain;
  }
  observeBookVision(sync);sync();
  const isOpen=()=>panel.classList.contains('drawer-open');
  let opener;
  function show(open){
    if(open&&!canOpen())return;
    if(open){
      opener=document.activeElement;beforeOpen();unlockPaperAudio();paperSound('page');
      load.hidden=canWriteProjectSettings();
    }
    panel.inert=!open;panel.classList.toggle('drawer-open',open);
    document.body.classList.toggle('studio-open',open);toggle.setAttribute('aria-expanded',open);
    releaseInput();(open?close:opener).focus({preventScroll:true});
  }
  toggle.onclick=()=>show(!isOpen());close.onclick=()=>show(false);
  save.onclick=async()=>{
    clearTimeout(wheelSave);
    save.disabled=true;
    try{status.textContent=await writeWorkbenchFile();paperSound('slot');}
    catch(error){status.textContent=error.name==='AbortError'?'已取消保存。':error.message;}
    finally{save.disabled=false;}
  };
  reset.onclick=async()=>{
    clearTimeout(wheelSave);
    try{
      await restoreSavedSettings();
      status.textContent=workbenchUsesBrowserStorage?'已恢复网站默认参数。':'已恢复最近保存的初始值。';
      paperSound('slot');
    }catch(error){status.textContent=error.message;}
  };
  load.onclick=()=>fileInput.click();
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    if(!file)return;
    try{
      await importWorkbenchSettings(file);
      status.textContent='已载入 '+file.name+(workbenchUsesBrowserStorage?'，并保存在当前浏览器。':'');
    }catch(error){status.textContent=error.message;}
    finally{fileInput.value='';}
  };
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
    e.preventDefault();
    applyBookVision({camDistance:Math.round((bookVision.camDistance+Math.sign(e.deltaY)*.6)*10)/10});
    clearTimeout(wheelSave);
    if(workbenchUsesBrowserStorage)saveChange({camDistance:bookVision.camDistance});
    else wheelSave=setTimeout(()=>saveChange({camDistance:bookVision.camDistance}),160);
  },{passive:false});
  let last=-Infinity;
  return {isOpen,close:()=>{if(isOpen())show(false);},blocksInput:()=>isOpen()&&panel.contains(document.activeElement),
    stats(now,fps,calls,cards){
      if(!isOpen()||now-last<250)return;
      last=now;panel.querySelector('.studio-stats').textContent='FPS '+Math.round(fps)+' · 绘制 '+calls+' · 纸片 '+cards.toLocaleString();
    }
  };
}

