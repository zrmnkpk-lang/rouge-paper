const journalEntries=new Set(['witcher_creatures','witcher_hero','witcher_icons']
  .flatMap(name=>['png','json'].map(ext=>'textures/art/'+name+'.'+ext)));
const packs=new Map(), images=new Map(), pendingImages=new Map(), metadata=new Map();
const decoder=new TextDecoder();

async function fetchPack(name){
  const response=await fetch(import.meta.env.BASE_URL+'assets/'+name+'.bin',{signal:AbortSignal.timeout(120_000)});
  if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  const manifestEnd=4+new DataView(bytes.buffer).getUint32(0,true);
  const entries=JSON.parse(decoder.decode(bytes.subarray(4,manifestEnd)));
  let offset=manifestEnd;
  const result=new Map();
  for(const [key,size,type] of entries){
    if(size<0||offset+size>bytes.length)throw new Error(`${key}: incomplete asset pack`);
    result.set(key,{bytes:bytes.subarray(offset,offset+size),type});
    offset+=size;
  }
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
  return Promise.all([loadPack('journal-art'),loadPack('weald-scene')]);
}
async function getEntry(name){
  const pack=await loadPack(journalEntries.has(name)?'journal-art':'weald-scene');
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
