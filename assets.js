const artAtlases=new Set([
  'animals','game_icons','witcher_creatures','witcher_fx','witcher_hero','witcher_icons','witcher_mechanisms',
]);
const images=new Map();
const pendingImages=new Map();
const pendingJSON=new Map();
const timeout=45_000;

export function assetURL(name){
  const atlas=/^textures\/art\/(.+)\.png$/.exec(name)?.[1];
  const file=artAtlases.has(atlas)?name.replace(/\.png$/,'.webp'):name;
  return import.meta.env.BASE_URL+file;
}

async function fetchAsset(name,read){
  const response=await fetch(assetURL(name),{signal:AbortSignal.timeout(timeout)});
  if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
  return read(response);
}
export const loadBytes=name=>fetchAsset(name,response=>response.arrayBuffer());

export function loadJSON(name){
  if(!pendingJSON.has(name)){
    pendingJSON.set(name,fetchAsset(name,response=>response.json()).catch(error=>{
      pendingJSON.delete(name);
      throw error;
    }));
  }
  return pendingJSON.get(name);
}

export function loadImage(name){
  if(images.has(name))return Promise.resolve(images.get(name));
  if(!pendingImages.has(name)){
    const image=new Image();
    image.decoding='async';
    const pending=new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>reject(new Error(`${name}: image load timed out`)),timeout);
      image.src=assetURL(name);
      image.decode().then(resolve,reject).finally(()=>clearTimeout(deadline));
    }).then(()=>{
      images.set(name,image);
      return image;
    }).catch(error=>{
      image.removeAttribute('src');
      throw error;
    }).finally(()=>pendingImages.delete(name));
    pendingImages.set(name,pending);
  }
  return pendingImages.get(name);
}

export function loadedImage(name){
  const image=images.get(name);
  if(!image)throw new Error(`${name}: image is not ready`);
  return image;
}
