import {loadImage,loadJSON,publicAssetUrl} from '../core/assets.js';

const directory='textures/art/';
const itemFrames={medpatch:'item_swallow',ammo:'item_bolts',ammo_fire:'item_bolts',ammo_poison:'item_bolts',scancoil:'item_incense',biosample:'item_herb_bundle',
  mineral:'item_nekker_claw',alloy:'item_rune_shard',datachip:'item_witch_notes',riftcore:'item_leshen_heart',pureheart:'item_leshen_heart'};
const beastFrames={skitter:'skitter_idle',prism:'prism_idle',shell:'shell_walk',barghest:'barghest_run_a',boss:'boss_idle'};
const art={};

export async function loadJournalArt(onLoad){
  return Promise.allSettled(['witcher_icons','witcher_creatures'].map(async name=>{
    if(art[name])return;
    const [image,meta]=await Promise.all([loadImage(directory+name+'.png'),loadJSON(directory+name+'.json')]);
    art[name]={image,frames:meta.frames};
    onLoad(name);
  }));
}
export function inkStamp(c,id,x,y,h){
  if(!art.witcher_icons)return;
  const {image,frames}=art.witcher_icons;
  const f=frames[id];
  if(!f)return;
  const w=h*f.w/f.h;
  c.drawImage(image,f.x,f.y,f.w,f.h,x-w/2,y-h/2,w,h);
}
function clip(name,id,size){
  if(!art[name])return '';
  const {image,frames}=art[name], f=frames[id];
  if(!f)return '';
  const k=size/Math.max(f.w,f.h);
  return `<i aria-hidden="true" class="item-cutout" style="width:${f.w*k}px;height:${f.h*k}px;background-image:url('${image.src}');background-size:${image.width*k}px ${image.height*k}px;background-position:${-f.x*k}px ${-f.y*k}px"></i>`;
}
export const itemArt=(id,size=23)=>clip('witcher_icons',itemFrames[id],size);
export const stampArt=(id,size)=>clip('witcher_icons',id,size);
export const creatureArt=(id,size)=>clip('witcher_creatures',beastFrames[id],size);
export const heroArt=size=>
  `<img alt="" height="${size}" src="${publicAssetUrl('models/hunter-portrait.webp','image/webp')}">`;

