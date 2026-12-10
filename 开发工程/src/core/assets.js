import packFiles from './web-asset-files.json';
import embeddedAssets from 'virtual:embedded-assets';

const journalEntries=new Set(['witcher_creatures','witcher_hero','witcher_icons']
  .flatMap(name=>['png','json'].map(ext=>'textures/art/'+name+'.'+ext)));
const packs=new Map(), images=new Map(), pendingImages=new Map(), metadata=new Map(), assetUrls=new Map();
const decoder=new TextDecoder();
const scenePack='weald-scene';
const downloads=new Map();
const cachedPieces=new Map();
const scenePacks=['journal-art',scenePack];
const sceneBytes=scenePacks.reduce((sum,name)=>sum+packFiles[name].reduce((bytes,[,size])=>bytes+size,0),0);

function decodeBase64(base64,target){
  const raw=atob(base64);
  const bytes=target??new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}

export async function loadPublicBytes(relPath){
  const embedded=embeddedAssets[relPath];
  if(embedded){
    const bytes=decodeBase64(embedded);
    delete embeddedAssets[relPath];
    return bytes.buffer;
  }
  const response=await fetch(import.meta.env.BASE_URL+relPath);
  if(!response.ok)throw new Error(`${relPath}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

export function publicAssetUrl(relPath,type){
  if(assetUrls.has(relPath))return assetUrls.get(relPath);
  const embedded=embeddedAssets[relPath];
  if(embedded){
    const url=URL.createObjectURL(new Blob([decodeBase64(embedded)],{type}));
    delete embeddedAssets[relPath];
    assetUrls.set(relPath,url);
    return url;
  }
  return import.meta.env.BASE_URL+relPath;
}

export function sceneDownloadProgress(){
  const progress=scenePacks.map(name=>downloads.get(name));
  return {
    bytes:progress.reduce((sum,entry)=>sum+(entry?.bytes??0),0),
    total:sceneBytes,
    downloaded:progress.every(entry=>entry?.done),
  };
}

async function readPiece(name,target,onProgress){
  const transport=new AbortController();
  let deadline;
  function watchProgress(){
    clearTimeout(deadline);
    deadline=setTimeout(()=>transport.abort(new Error(`${name}: download stalled`)),60_000);
  }
  try{
    watchProgress();
    const response=await fetch(import.meta.env.BASE_URL+'assets/packs/'+name,{signal:transport.signal,cache:'force-cache'});
    if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
    let size=0;
    const stream=response.body.getReader();
    while(true){
      const {value,done}=await stream.read();
      if(done)break;
      watchProgress();
      target.set(value,size);
      size+=value.length;
      onProgress(size);
    }
    if(size!==target.length)throw new Error(`${name}: incomplete asset file`);
  }finally{
    clearTimeout(deadline);
  }
}

async function loadPiece(name,target,onProgress){
  const embedded=embeddedAssets['assets/packs/'+name];
  if(embedded){
    decodeBase64(embedded,target);
    delete embeddedAssets['assets/packs/'+name];
    onProgress(target.length);
    return;
  }
  if(cachedPieces.has(name)){
    target.set(cachedPieces.get(name));
    onProgress(target.length);
    return;
  }
  for(let attempt=0;attempt<3;attempt++){
    try{
      await readPiece(name,target,onProgress);
      cachedPieces.set(name,target.slice());
      return;
    }catch(error){
      if(attempt===2)throw error;
    }
  }
}

async function fetchPack(name){
  const parts=packFiles[name];
  const progress={bytes:0,total:parts.reduce((sum,[,size])=>sum+size,0),done:false};
  downloads.set(name,progress);
  const bytes=new Uint8Array(progress.total);
  let cursor=0;
  for(const [file,size] of parts){
    await loadPiece(file,bytes.subarray(cursor,cursor+size),loaded=>{progress.bytes=cursor+loaded;});
    cursor+=size;
  }
  const manifestEnd=4+new DataView(bytes.buffer).getUint32(0,true);
  const entries=JSON.parse(decoder.decode(bytes.subarray(4,manifestEnd)));
  let offset=manifestEnd;
  const result=new Map();
  for(const [key,size,type] of entries){
    if(size<0||offset+size>bytes.length)throw new Error(`${key}: incomplete asset pack`);
    result.set(key,{bytes:bytes.subarray(offset,offset+size),type});
    offset+=size;
  }
  progress.done=true;
  for(const [file] of parts)cachedPieces.delete(file);
  return result;
}
function loadPack(name){
  if(!packs.has(name))packs.set(name,fetchPack(name).catch(error=>{
    packs.delete(name);
    throw error;
  }));
  return packs.get(name);
}
export function prepareSceneAssets(){
  return Promise.all(scenePacks.map(loadPack));
}
async function getEntry(name){
  const pack=await loadPack(journalEntries.has(name)?'journal-art':scenePack);
  const entry=pack.get(name);
  if(!entry)throw new Error(`${name}: missing asset`);
  return entry;
}
export async function loadBytes(name){
  return (await getEntry(name)).bytes.slice().buffer;
}
export async function loadJSON(name){
  if(!metadata.has(name))metadata.set(name,JSON.parse(decoder.decode((await getEntry(name)).bytes)));
  return metadata.get(name);
}
export function loadImage(name){
  if(images.has(name))return Promise.resolve(images.get(name));
  if(!pendingImages.has(name)){
    pendingImages.set(name,decodeImage(name).finally(()=>pendingImages.delete(name)));
  }
  return pendingImages.get(name);
}
async function decodeImage(name){
  const {bytes,type}=await getEntry(name);
  const image=new Image();
  image.decoding='async';
  const url=URL.createObjectURL(new Blob([bytes],{type}));
  image.src=url;
  try{
    await image.decode();
    images.set(name,image);
    return image;
  }catch(error){
    URL.revokeObjectURL(url);
    throw error;
  }
}
export function loadedImage(name){
  const image=images.get(name);
  if(!image)throw new Error(`${name}: image is not ready`);
  return image;
}
