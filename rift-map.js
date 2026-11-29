import {bookVision,plantGrowth} from './book-vision.js';

// World coordinates are metres. North is negative Z.
export const MAP={minX:-98,maxX:98,minZ:-84,maxZ:84};
export const mapWidth=MAP.maxX-MAP.minX, mapDepth=MAP.maxZ-MAP.minZ;
export const mapCenter=[(MAP.minX+MAP.maxX)/2,(MAP.minZ+MAP.maxZ)/2];
const point=([x,z])=>({x,z});
const landmark=(id,title,x,z)=>({id,title,x,z});
const trail=(id,width,points)=>({id,width,points});
export const zones=[
  {...landmark('village','鸦栖村',0,44),stamp:'village'},
  {...landmark('mill','水车磨坊',-62,22),stamp:'mill'},
  {...landmark('fisher','渔夫河湾',-84,34),stamp:'mill'},
  {...landmark('watch','林缘岗楼',-56,-24),stamp:'weald'},
  {...landmark('weald','低语密林',-18,-16),stamp:'weald'},
  {...landmark('barrow','迷雾石冢',28,12),stamp:'weald'},
  {...landmark('ring','女巫药圃',54,-22),stamp:'ring'},
  {...landmark('hollow','树洞溪泉',80,-56),stamp:'ring'},
  {...landmark('summit','北巅圣坛',4,-66),stamp:'altar'},
];
export const districts=Object.fromEntries(zones.map(zone=>[zone.id,zone]));
export const sites={
  wagon:{x:-2.8,z:71.3}, villageSign:{x:0,z:65}, villageGate:{x:0,z:29}, well:{x:3.5,z:44},
  mill:{x:-66,z:22}, overlook:{x:-56,z:-24}, ring:{x:54,z:-22}, porch:{x:50.9,z:-21.2},
  canopy:{x:54,z:-26.02}, altar:{x:4,z:-66}, door:{x:75,z:-47}, hollow:{x:80,z:-56},
  wall:{x:-25,z:-19}, fordRefuge:{x:-78,z:0}, topSteps:{x:-4,z:-8}, orchard:{x:26,z:52},
};
export const river={minZ:37,maxZ:MAP.maxZ,halfWidth:1.65,depth:-1.25,bridges:[{z:44,width:3.4},{z:56,width:3.6},{z:65,width:3}]};
export const streamCenter=z=>-22+1.1*Math.sin((z-56)*.19);
export const marsh={minX:MAP.minX,maxX:-50,minZ:-5,maxZ:5,depth:-1.75,fordX:-78,fordWidth:4.1};
export const cuts=[
  {id:'A',...marsh},
  {id:'B',minX:-39,maxX:43,minZ:24,maxZ:32,depth:-2.15},
  {id:'C',minX:19,maxX:33,minZ:MAP.minZ,maxZ:-51,depth:-3.1},
  {id:'D',minX:-49,maxX:-39,minZ:-37,maxZ:-11,depth:-2.6},
];
export const fixedDecks=river.bridges.map(({z,width},i)=>({
  id:'creek-'+i,from:[streamCenter(z)-2.5,z],to:[streamCenter(z)+2.5,z],width,
  material:i===1?'stone':'wood',
})).concat([
  {id:'reedwalk',from:[-40,48],to:[-59,43],width:3.2,material:'wood'},
  {id:'barrow-arch',from:[24,11],to:[32,12],width:3.2,material:'stone'},
]);
export const trails=[
  trail('village',3.9,[[0,75],[0,70],[0,63],[0,56],[0,44],[0,34]]),
  trail('wash',3.2,[[0,70],[0,64],[-8,65],[-22,65],[-28,63],[-28,56],[-22,56],[-14,56],[-13,44],[0,44]]),
  trail('orchard',3.1,[[0,70],[0,64],[10,64],[13,65],[26,59],[26,52],[26,48],[24,44],[16,44],[0,44]]),
  trail('market-cross',3.4,[[-30,56],[-22,56],[-13,56],[0,56],[13,55],[26,52]]),
  trail('inn-cross',3.4,[[-28,65],[-22,65],[-8,65],[0,64],[10,64],[12,65],[26,59]]),
  trail('well-cross',3.5,[[-41,42],[-29,44],[-22,44],[-13,44],[0,44],[16,44],[24,44],[28,34]]),
  trail('mill',3.5,[[-29,44],[-41,42],[-47,30],[-53,24],[-62,22],[-62,6]]),
  trail('reedwalk',3.2,[[-30,56],[-37,51],[-40,48],[-59,43],[-65,35],[-62,22]]),
  trail('fisher',2.7,[[-62,22],[-62,26],[-70,27],[-73,26],[-84,34]]),
  trail('ford',3.6,[[-62,22],[-62,17],[-73,16],[-78,6],[-78,0],[-78,-6],[-69,-15],[-56,-24]]),
  trail('watch-bank',3.2,[[-62,-6],[-58,-15],[-56,-24],[-50,-24]]),
  trail('watch-bypass',3.2,[[-56,-24],[-54,-15],[-51,-9],[-46,-7],[-37,-9],[-31,-14],[-18,-16]]),
  trail('weald',3.3,[[-62,-6],[-51,-9],[-46,-7],[-37,-9],[-31,-14],[-25,-17],[-18,-16],[-12,-15]]),
  trail('root-ridge',3.3,[[-37,-24],[-26,-25],[-17,-24],[-10,-17],[-4,-8],[0,4],[0,23]]),
  trail('lower-stairs',3.2,[[-18,-16],[-15,-9],[-9,-4],[-4,-8]]),
  trail('upper-stairs',3.2,[[-12,-15],[-10,-22],[-5,-25],[2,-20],[4,-11],[-4,-8]]),
  trail('barrow',3.6,[[-4,-8],[9,-1],[18,9],[24,11],[28,12],[32,12],[41,13],[48,24],[49,34],[40,42],[24,44]]),
  trail('east-ladder',3,[ [28,12],[28,23] ]),
  trail('ring',3.4,[[28,12],[36,4],[43,-6],[48,-16],[51,-20],[54,-22],[58,-20],[63,-24]]),
  trail('ring-terrace',3,[ [48,-16],[47,-23],[50,-29],[54,-27],[60,-28],[63,-24],[58,-20],[54,-22] ]),
  trail('ring-porch',2.9,[[51,-20],[49,-17],[55,-16],[58,-20]]),
  trail('hidden-entrance',2.8,[[63,-24],[67,-35],[70,-43],[74,-47]]),
  trail('hidden',2.7,[[74,-47],[77,-48],[78,-51],[83,-52],[80,-56]]),
  trail('west-ascent',3.3,[[-37,-24],[-37,-39],[-45,-42],[-36,-53],[-24,-62],[-9,-67],[4,-66]]),
  trail('summit',3.4,[[-4,-8],[-6,-27],[-5,-39],[-2,-53],[4,-66],[17,-67]]),
  trail('roots',3.2,[[-9,-67],[-5,-72],[4,-75],[12,-72],[14,-66],[10,-60],[4,-59],[-5,-62],[-9,-67]]),
  trail('east-ascent',3.2,[[28,12],[34,2],[36,-14],[38,-34],[34,-47],[37,-55],[48,-61],[64,-68]]),
  trail('north-ring',3.1,[[54,-27],[49,-33],[43,-43],[38,-51],[37,-55]]),
  trail('gate-approach',3.4,[[33,-67],[48,-70],[64,-68]]),
];
function lineAt(x,z,[ax,az],[bx,bz]){
  const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
  const along=((x-ax)*dx+(z-az)*dz)/(length*length);
  const t=Math.max(0,Math.min(1,along));
  return {along,t,distance:Math.hypot(x-ax-dx*t,z-az-dz*t)};
}
export function trailDistance(x,z){
  let min=Infinity;
  for(const {points} of trails)for(let i=1;i<points.length;i++)min=Math.min(min,lineAt(x,z,points[i-1],points[i]).distance);
  return min;
}
export const buildings=[
  [-5,68,4.3,3.5,.14,0],[5.8,67,5.0,4,-.2,1],[-7,60,5,3.5,-.2,4],[7,59,5.6,4.2,.16,2],
  [-6.5,51,5.2,4.4,-.2,0],[6.5,50,4.7,3.8,.25,1],[-7,40,4.6,3.5,.22,3],[8,39,5.8,4.4,-.13,4],
  [-17,60.8,4.2,3.6,-.1,0],[-30.5,60,4.5,3.7,.2,1],[-17,49,4.6,4,.16,4],[-30,50,5,4.1,.1,0],
  [18,60,4.8,3.5,-.1,1],[22,55.5,4.4,3.6,.15,0],[31,54,4.6,3.6,-.2,4],[31,47,4.8,4.4,.2,1],
  [13,47.5,4.2,3.6,.1,0],[-16,41,4.8,4,.13,2],
  [sites.mill.x,sites.mill.z,5.4,5.2,.12,5],[-71,9,3.2,4.1,0,4],[-86,36,4.5,3.5,-.23,0],[-58,-27.8,4.7,3.6,.17,3],
];
export const lamps=[[-3,69],[3,64],[-5,55],[-11,45],[-24,57],[25,56],[26,46],[-46,33],[-62,19],[-81,32],[-56,-22],[-26,-16],[-6,-9],[23,12],[40,-4],[53,-16],[67,-34],[73,-44],[3,-57],[48,-65]];
export const animals=[['cat_calico',-4,67,.48],['dog',2,69,.68],['cat_grey_stripe',6,56,.48],['sheep',-12,56,.73],['songbird',1.5,46,.32],['deer',26,58,1.02],['owl',-18,-15,.56],['deer',-52,-23,1],['dog',-63,24,.64]];
const fold=(id,title,x,z,from,to,width,extra={})=>({...landmark(id,title,x,z),from,to,width,range:2.75,scanTime:1,settleTime:1.25,noiseRadius:10,...extra});
export const folds=[
  fold('A','断崖书页翻折桥',-62,6.4,[-62,5.5],[-62,-5.5],3.6,{range:2.8}),
  fold('B','百年枯木回村捷径',0,22,[0,23],[0,33],3.5,{settleTime:1.55}),
  fold('C','祭坛折扇栈道',17.2,-67,[18.5,-67],[33.5,-67],3.5,{requiresBoss:true}),
  fold('D','岗楼横谷折桥',-50.6,-24,[-49.5,-24],[-38.5,-24],3.6),
  fold('E','果园藤梯折页',28,22,[28,23],[28,33],3.3),
];
export const foldById=Object.fromEntries(folds.map(f=>[f.id,f]));
export const braziers=[[51,-20.4],[54,-25.6],[57.2,-20.1]].map(([x,z],i)=>({...landmark('fire-'+i,'驱魔火盆 '+(i+1),x,z),range:2.4,scanTime:.75}));
export const wall=(ax,az,bx,bz,r,height=4)=>({ax,az,bx,bz,r,height});
export const puzzleNodes={
  shootTargets:[
    {id:'pin-fold-A',kind:'pin',x:-62,z:-4.65,y:1.35,radius:.75},
    {id:'pin-canopy-2',kind:'pin',x:53.2,z:-26.5,y:1.25,radius:.75},
    {id:'bell-weald',kind:'bell',x:-20,z:-11,y:2.3,radius:.75},
    {id:'bell-ring',kind:'bell',x:34,z:8,y:2.2,radius:.75},
    {id:'bell-mill',kind:'bell',x:-67,z:18,y:2.1,radius:.75},
    {id:'bell-fisher',kind:'bell',x:-83,z:32,y:2.1,radius:.75},
  ],
  millFlap:{hinge:foldById.A.from,balcony:[-68.9,8.8],rise:2.75,width:2.7,lever:{x:-63.65,z:5.85,range:1.35,scanTime:.65,id:'mill-flap'}},
  canopyLever:{x:53.2,z:-27.2,range:1.3,scanTime:.55,id:'pin-canopy-2',title:'油纸篷后侧纸舌'},
  brazierRules:{rainExtinguishSeconds:14},
  totemAlignment:{id:'hollow-totem',title:'鹿角蚀月 · 对焦镂空双牌',standSpot:{x:70.5,z:-45,tolerance:1.1},frontCard:{x:72,z:-45.75},backCard:{x:75,z:-47.25},holdSeconds:.9},
  breakableWall:{id:'strata-cache',...wall(sites.wall.x+.8,sites.wall.z+.6,sites.wall.x-.8,sites.wall.z-.6,.85,1.75)},
  altarRoots:[
    {id:'root-west',title:'西侧汲血腐根',kind:'root',x:-4,z:-66.8,y:.78,radius:.55,range:2.3,scanTime:.8},
    {id:'root-east',title:'东侧汲血腐根',kind:'root',x:12,z:-66.6,y:.78,radius:.55,range:2.3,scanTime:.8},
  ],
};
export const clues=[
  {...landmark('contract','鸦栖村悬赏',-2.5,61),range:2.5,scanTime:.65,note:'守夜人失踪前，听见林中传来搬动家具的声音。沿水车找药篓。'},
  {...landmark('basket','染血草药篓',-63,20),range:2.45,scanTime:1.05,note:'药篓里有剪断的鹿筋和烧焦的纸。鹿蹄印沿北岸进了密林。'},
  {...landmark('witch','女巫手札',sites.ring.x,sites.ring.z),range:2,scanTime:1.1,requiresFire:true,note:'女巫用三盆驱魔火守住石门，切断圣坛东西腐根可净化树心。'},
];
export const start={x:0,z:71.8};
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function rainStrength(run){return bookVision.autoRain?smooth(.46,.80,run.elapsed/run.duration):bookVision.rain;}
export const insideCut=(x,z,c)=>x>c.minX&&x<c.maxX&&z>c.minZ&&z<c.maxZ;
export const millGap=(x,z)=>insideCut(x,z,marsh);
export const northGorge=(x,z)=>insideCut(x,z,cuts[2]);
export function tideWaterHeight(run){
  const {period,warningAt,closeAt}=run.level.tide;
  const phase=run.elapsed%period;
  const high=Math.max(0,Math.min(1,(phase-warningAt)/(closeAt-warningAt),(period-phase)/4));
  return -.51+high*1.12;
}
export const floodGap=(x,z)=>millGap(x,z)&&Math.abs(x-marsh.fordX)<marsh.fordWidth/2;
export const isRiver=(x,z)=>z>=river.minZ&&z<=river.maxZ&&Math.abs(x-streamCenter(z))<river.halfWidth;
export const villageArea=(x,z)=>z>=32&&x>=-34&&x<=36;
export function heightAt(x,z){
  const cut=cuts.find(c=>insideCut(x,z,c));
  if(cut)return cut.depth;
  if(isRiver(x,z))return river.depth;
  const hill=3.7*smooth(-31,-70,z)*(1-.43*smooth(20,60,x));
  const ridge=2.4*smooth(29,18,z)*smooth(13,4,Math.abs(x-sites.topSteps.x))*smooth(-32,-21,z);
  const watchHill=1.8*smooth(19,0,Math.hypot(x+56,z+24));
  const terrace=1.2*smooth(14,2,Math.hypot(x-54,z+27));
  const barrowLedge=2.4*smooth(16,11,Math.abs(x-28))*smooth(30,21,z)*smooth(3,12,z);
  return hill+ridge+watchHill+terrace+barrowLedge+.16*Math.sin(x*.24+z*.09)+.17*Math.cos(z*.31-x*.13);
}
function deckAt(deck,x,z,r=0){
  const p=lineAt(x,z,deck.from,deck.to);
  return p.along>=0&&p.along<=1&&p.distance<=deck.width/2-r*.45?p.t:null;
}
export function foldUsable(f,run){
  return !!run?.folds?.[f.id]?.settled&&(f.id!=='A'||(run.puzzles.millFace==='flat_a'&&!run.puzzles.refold));
}
export function millRamp(x,z,run){
  if(run?.puzzles?.millFace!=='flat_b'||run.puzzles.refold)return null;
  const f=puzzleNodes.millFlap, t=deckAt({from:f.hinge,to:f.balcony,width:f.width},x,z);
  return t===null?null:heightAt(...f.hinge)+.08+t*f.rise;
}
export function fordHeight(x,z){
  const span=marsh.maxZ-marsh.minZ;
  return -.30+.33*Math.sin(Math.PI*(z-marsh.minZ)/span)+.15*Math.cos((x-marsh.fordX)*1.3);
}
export function surfaceHeight(x,z,run){
  const ramp=millRamp(x,z,run);if(ramp!==null)return ramp;
  for(const f of fixedDecks){
    const t=deckAt(f,x,z);
    if(t!==null)return heightAt(...f.from)*(1-t)+heightAt(...f.to)*t+.12+(f.id==='barrow-arch'?.72*Math.sin(t*Math.PI):0);
  }
  for(const f of folds){
    if(!foldUsable(f,run))continue;
    const t=deckAt(f,x,z);if(t!==null)return heightAt(...f.from)*(1-t)+heightAt(...f.to)*t+.08;
  }
  if(floodGap(x,z))return fordSurface(x,z);
  return heightAt(x,z);
}
export function canStand(x,z,r,low,run){
  if(x<MAP.minX+r||x>MAP.maxX-r||z<MAP.minZ+r||z>MAP.maxZ-r)return false;
  if(x>sites.door.x-r&&z<sites.door.z+r&&!run?.puzzles.totemUnlocked)return false;
  const cut=cuts.find(c=>insideCut(x,z,c));
  if(cut){
    if(cut.id==='A'&&low&&floodGap(x,z)&&Math.abs(z)>1.05)return true;
    if(cut.id==='A'&&floodGap(x,z)&&Math.abs(z)<=1.05&&Math.abs(x-marsh.fordX)<1.42)return true;
    return folds.some(f=>foldUsable(f,run)&&deckAt(f,x,z,r)!==null);
  }
  return !isRiver(x,z)||fixedDecks.some(f=>deckAt(f,x,z,r)!==null);
}
export const treeRank=(x,z)=>{const n=Math.sin(x*127.1+z*311.7)*43758.5453;return (n-Math.floor(n))**2;};
export const treeGrowth=rank=>plantGrowth(rank,bookVision.vegDensity,2);
export const fordSurface=(x,z)=>Math.abs(z-sites.fordRefuge.z)<=1.05?.86:fordHeight(x,z);
export function rainRoof(x,z,run){
  for(let i=0;i<2;i++){
    const b=braziers[i];
    if(i===1&&!run.puzzles.sheltersOpen.has(b.id))continue;
    if(Math.abs(x-b.x)<1.2&&Math.abs(z-b.z)<1.35)return i?1.95:2.3;
  }
  for(const [hx,hz,w,d] of buildings)if(Math.abs(hx-x)<w*.52&&Math.abs(hz-z)<d*.5)return w*.82;
  const local=treeRoofCells.get(`${Math.floor(x/4)},${Math.floor(z/4)}`);
  if(local) for(const [tx,tz,s] of local){
    const growth=treeGrowth(treeRank(tx,tz));
    if(growth>.22&&(x-tx)**2+(z-tz)**2<(.78*s*bookVision.cardSlim/.82*growth)**2)return treeHeight(s)*bookVision.treeHeightScale*growth*.66;
  }
  return 0;
}
export function targetAvailable(t,run){
  if(t.kind==='bell')return true;
  if(t.kind==='root')return run.records.size===3&&!run.bossKilled&&!run.puzzles.severedRoots.has(t.id);
  return !run.puzzles.pinsBroken.has(t.id);
}
export const treeHeight=s=>Math.max(2.8,Math.min(4.4,2.24*s+1.35));
export const solids=buildings.map(([x,z,w,d])=>wall(x-w*.49+d*.37,z,x+w*.49-d*.37,z,d*.46,4));
export const hollowRim=[
  {from:[sites.door.x,MAP.minZ],to:[sites.door.x,sites.door.z-3]},
  {from:[sites.door.x+4,sites.door.z],to:[MAP.maxX,sites.door.z]},
];
for(const edge of hollowRim)solids.push(wall(...edge.from,...edge.to,.72,3.3));
export const gates={B:wall(-2,sites.villageGate.z,2,sites.villageGate.z,.16,3)};
const rng=(()=>{let s=85263;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32);})();
export const trees=[],villageTrees=[[-8,73,.86,.5],[7.8,73,.76,.4],[15,59,.72,.8],[-18,54,.77,1],[25,48,.89,2],[31,58,.63,1],[22,62,.72,.4],[-30,54,.7,.2]];
const protectedPoints=[...puzzleNodes.shootTargets,...puzzleNodes.altarRoots,...Object.values(sites),...clues,...braziers,...folds];
for(let z=MAP.minZ+2;z<MAP.maxZ-2;z+=3.35)for(let x=MAP.minX+2;x<MAP.maxX-2;x+=3.4){
  const a=x+(rng()-.5)*2.25,b=z+(rng()-.5)*2.25;
  if(villageArea(a,b)||trailDistance(a,b)<2.55||!canStand(a,b,.52,false)||protectedPoints.some(t=>Math.hypot(a-t.x,b-t.z)<4.1)
    ||Math.hypot(a-sites.altar.x,b-sites.altar.z)<11||Math.hypot(a-64,b+68)<6||buildings.some(([u,v,w,d])=>Math.abs(a-u)<w*.6&&Math.abs(b-v)<d*.7))continue;
  trees.push([a,b,.64+rng()*.72,rng()*Math.PI*2]);
}
const treeRoofCells=new Map();
for(const tree of [...trees,...villageTrees]){
  const [x,z,s]=tree;
  const trunk=wall(x-.04,z,x+.04,z,.33*s,treeHeight(s));trunk.treeRank=treeRank(x,z);solids.push(trunk);
  for(let i=Math.floor((x-1.2)/4);i<=Math.floor((x+1.2)/4);i++)for(let j=Math.floor((z-1.2)/4);j<=Math.floor((z+1.2)/4);j++){
    const key=`${i},${j}`;if(!treeRoofCells.has(key))treeRoofCells.set(key,[]);treeRoofCells.get(key).push(tree);
  }
}
const patrol=(id,region,type,points)=>({id,region,types:[type],waypoints:points.map(point),leashRadius:14});
const cache=(id,title,region,x,z,contents,discovered=false)=>({id,title,region,positions:[{x,z}],contents,discovered,kind:'crate',scanTime:.75});
export const WEALD={
  id:'crows-rest',name:'鸦栖村与低语密林',map:MAP,start,heightAt:surfaceHeight,solids,duration:600,escalateAt:375,
  navigation:{canStand,onTideDeck:floodGap},
  tide:{period:75,warningAt:38,closeAt:50,west:{x:marsh.fordX,z:marsh.maxZ+.6},east:{x:marsh.fordX,z:marsh.minZ-.6}},
  anchors:{B:{...sites.altar,triggerRadius:8.2,resetRadius:12.5}},
  beacons:{
    E1:{...landmark('E1','村南猎魔马车',0,70),radius:2.9,waitSeconds:3.5,noiseRadius:0,discoverRadius:10},
    E2:{...landmark('E2','远古符文石门',64,-68),radius:3.3,waitSeconds:5,noiseRadius:9,discoverRadius:9},
  },
  containers:[
    cache('village-supply','村井补给箱','village',2.5,43,[['ammo',12],['medpatch',1]],true),
    cache('orchard-cache','果园酒窖补给','village',28,50,[['medpatch',1],['scancoil',1]]),
    cache('smith-cache','铁匠残院木箱','village',-28,56,[['ammo',10],['mineral',1]]),
    cache('mill-crate','磨坊旧木箱','mill',-61,24,[['medpatch',1],['biosample',1]]),
    cache('fisher-nest','河湾水鬼巢','fisher',-84,34,[['alloy',1],['biosample',2],['ammo',8]]),
    cache('watch-cache','岗楼箭箱','watch',-56,-23,[['ammo',15],['medpatch',1]]),
    cache('trail-cache','守灯人的布袋','weald',-18,-16,[['ammo',12],['mineral',1]]),
    cache('mill-loft','磨坊阁楼药匣','mill',...puzzleNodes.millFlap.balcony,[['scancoil',1],['ammo',12]]),
    cache('ancient-oil-box','古代猎魔人剑油匣','weald',sites.wall.x,sites.wall.z,[['alloy',1],['ammo',12]]),
    cache('hollow','树洞炼金密室','hollow',sites.hollow.x,sites.hollow.z,[['alloy',1],['biosample',1],['scancoil',1]]),
    cache('summit-cache','祭坛供物箱','summit',-5,-62,[['ammo',18],['medpatch',1]]),
  ],
  patrols:[
    patrol('mill-ghoul','mill','skitter',[[-67,18],[-65,23]]),
    patrol('fisher-ghoul','fisher','skitter',[[-82,33],[-78,29]]),
    patrol('watch-wisp','watch','prism',[[-67,-16],[-61,-20]]),
    patrol('weald-ghoul','weald','skitter',[[-32,-14],[-29,-17]]),
    patrol('wall-golem','weald','shell',[[-22,-20],[-22,-16]]),
    patrol('weald-wisp','weald','prism',[[-14,-15],[-10,-16],[-8,-20]]),
    patrol('barrow-golem','barrow','shell',[[30,11],[34,11],[36,6]]),
    patrol('ring-golem','ring','shell',[[44,-13],[48,-17],[46,-22]]),
    patrol('north-wisp','hollow','prism',[[64,-34],[68,-39],[70,-43]]),
    patrol('west-hound','summit','barghest',[[-26,-61],[-18,-65]]),
  ],
  reserves:[
    patrol('late-hound','weald','barghest',[[-32,-25],[-26,-25]]),
    patrol('late-lantern','ring','prism',[[38,-35],[42,-40]]),
    patrol('late-golem','ring','shell',[[62,-24],[60,-28]]),
  ],
};
