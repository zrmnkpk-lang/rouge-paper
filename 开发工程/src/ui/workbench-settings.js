import initialValues from 'virtual:workbench-defaults';
import {applyBookVision, bookVision, normalizeBookVision} from '../core/book-vision.js';

const endpoint='/__workbench-config';
const fileName='workbench.json';
const pickerTypes=[{description:'调参配置',accept:{'application/json':['.json']}}];
const configuredDefaults=normalizeBookVision(initialValues);
const localPreview=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
export const workbenchUsesBrowserStorage=!localPreview&&['http:','https:'].includes(location.protocol);
const browserStorageKey=workbenchUsesBrowserStorage?'paper-weald-workbench:'+new URL('.',location.href).pathname:'';
let savedValues=configuredDefaults;
let projectWritable=false;
let chosenFile;
let writeQueue=Promise.resolve();
const embeddedConfig=document.getElementById('workbench-embedded-config');
const offline=location.protocol==='file:' && Boolean(embeddedConfig);
const htmlConfigPattern=/(<script type="application\/json" id="workbench-embedded-config">)([\s\S]*?)(<\/script>)/;
let htmlHandle;
if(offline){
  try{savedValues=normalizeBookVision(JSON.parse(embeddedConfig.textContent));}
  catch{console.error('无法读取 HTML 内的工作台参数。');}
}else if(workbenchUsesBrowserStorage){
  savedValues=normalizeBookVision(readBrowserOverrides(),configuredDefaults);
}
applyBookVision(savedValues);

function readBrowserOverrides(){
  try{return normalizeBookVision(JSON.parse(localStorage.getItem(browserStorageKey)),{});}
  catch{return {};}
}

export function saveBrowserSettings(values){
  const overrides={...readBrowserOverrides(),...normalizeBookVision(values,{})};
  try{localStorage.setItem(browserStorageKey,JSON.stringify(overrides));}
  catch{throw new Error('浏览器无法保存参数，可用「导出配置」备份。');}
}

async function handleStore(mode,operation){
  const database=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('paper-weald-workbench',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('files');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const transaction=database.transaction('files',mode);
      const request=operation(transaction.objectStore('files'));
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(transaction.error);
    });
  }finally{database.close();}
}

async function writeHtmlSettings(values){
  const file=await htmlHandle.getFile();
  const html=await file.text();
  if(!htmlConfigPattern.test(html))throw new Error('所选文件不是带参数区的游戏 HTML，请重新选择。');
  const next=normalizeBookVision(values,savedValues);
  const json=JSON.stringify(next).replace(/</g,'\\u003c');
  const updated=html.replace(htmlConfigPattern,(_match,start,_old,end)=>start+json+end);
  const writer=await htmlHandle.createWritable();
  try{await writer.write(updated);await writer.close();}
  catch(error){await writer.abort().catch(()=>{});throw error;}
  savedValues=next;
  embeddedConfig.textContent=json;
}

export const workbenchReady=(async()=>{
  if(offline){
    try{
      htmlHandle=await handleStore('readonly',store=>store.get(location.pathname));
      projectWritable=Boolean(htmlHandle&&await htmlHandle.queryPermission({mode:'readwrite'})==='granted');
    }catch{htmlHandle=undefined;}
    return;
  }
  if(!localPreview||location.protocol==='file:')return;
  try{
    const response=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(2000)});
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return;
    savedValues=normalizeBookVision(await response.json());
    projectWritable=true;
    applyBookVision(savedValues);
  }catch{ /* The build still contains a complete set of initial values. */ }
})();

export const canWriteProjectSettings=()=>projectWritable;
export const workbenchSaveMessage=()=>offline?'已写入 '+htmlHandle.name:'已写入 config/workbench.json';

export function saveProjectSettings(values,force=false){
  const patch={...values};
  const write=writeQueue.then(async()=>{
    if(!force&&Object.entries(patch).every(([key,value])=>savedValues[key]===value))return;
    if(offline){
      if(!htmlHandle||await htmlHandle.queryPermission({mode:'readwrite'})!=='granted'){
        projectWritable=false;
        throw new Error('请点击「保存」重新授权当前 HTML。');
      }
      await writeHtmlSettings({...savedValues,...patch});
      return;
    }
    const response=await fetch(endpoint,{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch),
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error??'配置写入失败。');
    savedValues=normalizeBookVision(data);
  });
  writeQueue=write.catch(()=>{});
  return write;
}

export async function restoreSavedSettings(){
  await writeQueue;
  if(workbenchUsesBrowserStorage){
    try{localStorage.removeItem(browserStorageKey);}
    catch{throw new Error('浏览器无法清除已保存的参数。');}
    savedValues=configuredDefaults;
  }
  applyBookVision(savedValues);
}

export async function importWorkbenchSettings(file){
  const imported=await file.text().then(JSON.parse).catch(()=>null);
  if(!imported||typeof imported!=='object'||Array.isArray(imported)||
    !Object.keys(imported).some(key=>Object.hasOwn(bookVision,key))){
    throw new Error('请选用调参工作台导出的 JSON。');
  }
  if(workbenchUsesBrowserStorage){
    applyBookVision(imported);
    saveBrowserSettings(imported);
    return;
  }
  savedValues=normalizeBookVision(imported,savedValues);
  applyBookVision(savedValues);
}

export async function writeWorkbenchFile(){
  const snapshot={...bookVision};
  if(offline){
    if(typeof window.showOpenFilePicker!=='function')throw new Error('请使用支持本地文件写入的 Chromium 浏览器。');
    if(!htmlHandle){
      [htmlHandle]=await window.showOpenFilePicker({
        multiple:false,types:[{description:'游戏 HTML 文件',accept:{'text/html':['.html']}}],
      });
      if(htmlHandle.name!==decodeURIComponent(location.pathname.split('/').pop())){
        htmlHandle=undefined;
        throw new Error('请选择当前打开的游戏 HTML 文件。');
      }
    }
    if(await htmlHandle.requestPermission({mode:'readwrite'})!=='granted')throw new Error('需要允许写入当前 HTML 才能保存。');
    try{
      const file=await htmlHandle.getFile();
      if(!htmlConfigPattern.test(await file.text()))throw new Error('所选文件不是带参数区的游戏 HTML，请重新选择。');
      projectWritable=true;
      await saveProjectSettings(snapshot,true);
      await handleStore('readwrite',store=>store.put(htmlHandle,location.pathname)).catch(()=>{});
      return workbenchSaveMessage();
    }catch(error){projectWritable=false;htmlHandle=undefined;throw error;}
  }
  if(projectWritable){
    await saveProjectSettings(snapshot,true);
    return '已写入 config/workbench.json';
  }
  const json=JSON.stringify(snapshot,null,2)+'\n';
  if(typeof window.showSaveFilePicker==='function'){
    try{
      chosenFile??=await window.showSaveFilePicker({suggestedName:fileName,types:pickerTypes});
      const handle=await chosenFile.createWritable();
      await handle.write(json);
      await handle.close();
      if(!workbenchUsesBrowserStorage)savedValues=snapshot;
      return '已写入 '+chosenFile.name;
    }catch(error){
      if(error.name!=='SecurityError')throw error;
    }
  }
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download=fileName;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  return '已导出 workbench.json，可通过「导入配置」读回。';
}
