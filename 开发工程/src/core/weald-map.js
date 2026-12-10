import {bookVision,plantGrowth} from './book-vision.js';

// World coordinates are metres. North is negative Z.
// V3 Non-Square Organic Valley: tighter core envelope + continuous outer countryside.
export const MAP={minX:-84,maxX:84,minZ:-76,maxZ:78};
export const OUTER_MAP={minX:-156,maxX:156,minZ:-148,maxZ:152};
export const mapWidth=MAP.maxX-MAP.minX, mapDepth=MAP.maxZ-MAP.minZ;
export const mapCenter=[(MAP.minX+MAP.maxX)/2,(MAP.minZ+MAP.maxZ)/2];

const point=([x,z])=>({x,z});
const landmark=(id,title,x,z)=>({id,title,x,z});
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};

export function sampleCatmullRom(pts,segs=10,closed=false){
  if(pts.length<2)return pts.map(p=>[...p]);
  const out=[],n=pts.length,dims=pts[0].length;
  const get=i=>closed?pts[(i+n)%n]:pts[Math.max(0,Math.min(n-1,i))];
  const count=closed?n:n-1;
  for(let i=0;i<count;i++){
    const p0=get(i-1),p1=get(i),p2=get(i+1),p3=get(i+2);
    for(let j=0;j<segs;j++){
      const t=j/segs,t2=t*t,t3=t2*t,row=[];
      for(let d=0;d<dims;d++){
        row.push(.5*((2*p1[d])+(-p0[d]+p2[d])*t+(2*p0[d]-5*p1[d]+4*p2[d]-p3[d])*t2+(-p0[d]+3*p1[d]-3*p2[d]+p3[d])*t3));
      }
      out.push(row);
    }
  }
  if(!closed)out.push([...pts[n-1]]);
  return out;
}

const trail=(id,width,points,smoothSegs=5)=>({
  id,width,controlPoints:points,
  points:smoothSegs>1&&points.length>2?sampleCatmullRom(points,smoothSegs,false):points,
});

// ==================== 12 ZONES + HOLLOW + SUMMIT (V3 COMPACT VALLEY) ====================
export const zones=[
  {...landmark('post','南驿马车坪',0,68),stamp:'village'},
  {...landmark('wash','村西溪埠与铁匠院',-26,57),stamp:'village'},
  {...landmark('village','村心古井广场',0,45),stamp:'village'},
  {...landmark('orchard','村东果园酒窖',24,50),stamp:'village'},
  {...landmark('mill','水车磨坊',-57,20),stamp:'mill'},
  {...landmark('fisher','渔夫河湾',-62,41),stamp:'mill'},
  {...landmark('watch','林缘岗楼',-56,-20),stamp:'weald'},
  {...landmark('weald','低语密林',-20,-12),stamp:'weald'},
  {...landmark('ridge','古树盘根石廊',-2,-4),stamp:'weald'},
  {...landmark('barrow','迷雾石冢',28,11),stamp:'weald'},
  {...landmark('ring','女巫药圃',52,-16),stamp:'ring'},
  {...landmark('wolf','断角苍狼石径',-34,-42),stamp:'weald'},
];
export const landmarks=[...zones,
  {...landmark('hollow','树洞溪泉',70,-40),stamp:'ring'},
  {...landmark('summit','北巅圣坛',-2,-58),stamp:'altar'},
];
export const districts=Object.fromEntries(landmarks.map(zone=>[zone.id,zone]));

export const sites={
  wagon:{x:-2.8,z:70.2}, villageSign:{x:0,z:64.5}, villageGate:{x:0,z:29.5}, well:{x:3.5,z:45},
  mill:{x:-59,z:20}, overlook:{x:-56,z:-20}, ring:{x:52,z:-16}, porch:{x:48.9,z:-15.2},
  canopy:{x:52,z:-20.05}, altar:{x:-2,z:-58}, door:{x:65,z:-34}, hollow:{x:70,z:-40},
  wall:{x:-25,z:-15}, fordRefuge:{x:-64,z:-1}, topSteps:{x:-2,z:-4}, orchard:{x:24,z:50},
  wolfCrag:{x:-34,z:-42}, barrowShelf:{x:28,z:-2}, ridgeWindow:{x:-12,z:-12},
};
export const campfires=[[-35.2,-41.4],[-19.2,-10.6]];

// ==================== NON-SQUARE ORGANIC PLAYABLE SILHOUETTE ====================
const playableControlPoly=[
  [-12,75],[12,75],[31,61],[36,47],[36,30],[41,16],
  [54,2],[65,-11],[67,-23],[78,-35],[78,-48],[66,-61],
  [52,-67],[34,-64],[16,-69],[-4,-71],[-24,-65],[-46,-51],
  [-64,-31],[-70,-13],[-73,2],[-66,18],[-73,37],[-69,50],
  [-48,57],[-38,65],[-30,70],
];
export const playablePoly=sampleCatmullRom(playableControlPoly,4,true);

function pointInPoly(x,z,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [xi,zi]=poly[i],[xj,zj]=poly[j];
    if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi+1e-9)+xi))inside=!inside;
  }
  return inside;
}
function lineAt(x,z,[ax,az],[bx,bz]){
  const dx=bx-ax,dz=bz-az,lenSq=dx*dx+dz*dz;
  if(lenSq<1e-9)return {along:0,t:0,distance:Math.hypot(x-ax,z-az)};
  const along=((x-ax)*dx+(z-az)*dz)/lenSq;
  const t=Math.max(0,Math.min(1,along));
  return {along,t,distance:Math.hypot(x-ax-dx*t,z-az-dz*t)};
}
function rawPlayableSDF(x,z){
  let minD=Infinity;
  for(let i=0;i<playablePoly.length;i++){
    const a=playablePoly[i],b=playablePoly[(i+1)%playablePoly.length];
    const d=lineAt(x,z,a,b).distance;
    if(d<minD)minD=d;
  }
  const wobble=.55*Math.sin(x*.19+z*.17)+.32*Math.cos(x*.33-z*.29);
  return (pointInPoly(x,z,playablePoly)?-minD:minD)+wobble;
}

// ==================== CONTINUOUS Y-WATERSHED (EXTENDING OFF-MAP!) ====================
// 1. Main River (鸦栖主河): WNW outer hills -> Tidal Shoal -> Mill Bend -> Confluence -> Fisherman Bend -> Village West -> South outer countryside
const mainRiverControl=[
  [-152,-24,4.5],[-114,-16,4.4],[-82,-7,4.8],[-64,-1,5.4],
  [-52,10,3.8],[-42,23,3.8],[-46,32,3.6],[-48,41,3.5],
  [-38,49,2.9],[-22,51,2.4],[-19,59,2.3],[-24,67,2.5],
  [-21,78,2.9],[-27,104,3.8],[-22,148,4.6],
];
// 2. Whispering Tributary (东北低语支流): NE outer mountains -> Sanctum/E2 -> Barrow Arch -> Village North -> merges cleanly into Main River at (-42, 23)
const tributaryControl=[
  [48,-146,3.5],[33,-98,3.4],[22,-72,3.6],[21,-56,4.0],
  [25,-38,3.0],[19,-20,2.8],[20,-4,2.9],[20,11,2.9],
  [16,23,2.9],[0,26,3.1],[-18,26,2.9],[-32,25,3.1],[-42,23,3.6],
];

export const riverChannels=[
  {id:'main',name:'鸦栖主河',points:sampleCatmullRom(mainRiverControl,6,false),depth:-.86},
  {id:'tributary',name:'低语支流',points:sampleCatmullRom(tributaryControl,6,false),depth:-.82},
];

// Precompute segment bounds for fast exact river queries
const riverSegs=riverChannels.flatMap(ch=>ch.points.slice(1).map((b,i)=>{
  const a=ch.points[i];
  const pad=Math.max(a[2],b[2])+4.5;
  return {
    id:ch.id,a,b,depth:ch.depth,
    minX:Math.min(a[0],b[0])-pad,maxX:Math.max(a[0],b[0])+pad,
    minZ:Math.min(a[1],b[1])-pad,maxZ:Math.max(a[1],b[1])+pad,
  };
}));

function bankNoise(x,z){
  return .44*Math.sin(x*.33+z*.27)+.26*Math.cos(x*.57-z*.49)+.15*Math.sin(x*.91+z*.83);
}
function rawWaterSample(x,z){
  let bestSigned=Infinity,bestWidth=2.5,bestDepth=-.84,bestId=null;
  const noise=bankNoise(x,z);
  for(const s of riverSegs){
    if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ)continue;
    const p=lineAt(x,z,s.a,s.b);
    const hw=s.a[2]+(s.b[2]-s.a[2])*p.t+noise*.55;
    const signed=p.distance-hw;
    if(signed<bestSigned){bestSigned=signed;bestWidth=hw;bestDepth=s.depth;bestId=s.id;}
  }
  return {signed:bestSigned,halfWidth:bestWidth,depth:bestDepth,id:bestId};
}

// Fast 2m bilinear lookup grid over core playable + immediate margin [-92..92, -84..86]
const G_MIN_X=-92,G_MAX_X=92,G_MIN_Z=-84,G_MAX_Z=86,G_STEP=2;
const G_W=Math.floor((G_MAX_X-G_MIN_X)/G_STEP)+1,G_H=Math.floor((G_MAX_Z-G_MIN_Z)/G_STEP)+1;
const playGrid=new Float32Array(G_W*G_H);
const waterGrid=new Float32Array(G_W*G_H);
for(let gz=0;gz<G_H;gz++){
  const z=G_MIN_Z+gz*G_STEP;
  for(let gx=0;gx<G_W;gx++){
    const x=G_MIN_X+gx*G_STEP,idx=gz*G_W+gx;
    playGrid[idx]=rawPlayableSDF(x,z);
    waterGrid[idx]=Math.min(20,rawWaterSample(x,z).signed);
  }
}
function sampleGrid(grid,x,z,fallback){
  const fx=(x-G_MIN_X)/G_STEP,fz=(z-G_MIN_Z)/G_STEP;
  if(fx<0||fz<0||fx>=G_W-1||fz>=G_H-1)return fallback(x,z);
  const ix=fx|0,iz=fz|0,tx=fx-ix,tz=fz-iz,i=iz*G_W+ix;
  const a=grid[i]*(1-tx)+grid[i+1]*tx;
  const b=grid[i+G_W]*(1-tx)+grid[i+G_W+1]*tx;
  return a*(1-tz)+b*tz;
}
export const playableSDF=(x,z)=>sampleGrid(playGrid,x,z,rawPlayableSDF);
export const waterSDF=(x,z)=>sampleGrid(waterGrid,x,z,(u,v)=>rawWaterSample(u,v).signed);
export const waterInfo=(x,z)=>rawWaterSample(x,z);

// Compatibility helpers for ambience, tests, and village creek queries
export const streamCenter=z=>{
  // Find x on Main River near village section z in [44..84]
  let bestX=-21,bestDz=Infinity;
  for(const [rx,rz] of riverChannels[0].points){
    if(rz<44||rz>86)continue;
    const d=Math.abs(rz-z);
    if(d<bestDz){bestDz=d;bestX=rx;}
  }
  return bestX;
};
export const river={minZ:46,maxZ:MAP.maxZ,halfWidth:2.4,depth:-.86,bridges:[{z:51,width:3.4},{z:59,width:3.6},{z:67,width:3.2}]};
export const marsh={minX:-75,maxX:-54,minZ:-7,maxZ:5,depth:-.86,fordX:-64,fordWidth:4.2};
export const cuts=[]; // V3: No artificial rectangular trenches!

// ==================== PERPENDICULAR FIXED BRIDGES & FISH WEIR ====================
export const fixedDecks=[
  // Three Village West Creek bridges — perpendicular to local S-curve!
  {id:'creek-0',from:[-29.5,50.2],to:[-16.5,51.5],width:3.4,material:'wood'},
  {id:'creek-1',from:[-23.8,59],to:[-14.2,59],width:3.6,material:'stone'},
  {id:'creek-2',from:[-29,67],to:[-19,66.5],width:3.2,material:'wood'},
  // Reedwalk bridge perpendicular across Main River bend (-38, 49)
  {id:'reedwalk',from:[-33.5,53.2],to:[-40.5,44.4],width:3.2,material:'wood'},
  // Mill Bridge perpendicular across Main River (-46, 32)
  {id:'mill-bridge',from:[-40.2,33.2],to:[-51.8,30.2],width:3.3,material:'wood'},
  // Barrow Stone Arch perpendicular across Whispering Tributary (20, 11)
  {id:'barrow-arch',from:[14.5,10.5],to:[25.5,11.5],width:3.4,material:'stone'},
];

// V3: PERPENDICULAR Fish Weir Dam & Stepping Posts (West bank Fisherman Cove -> East bank Creek Road!)
export const weir=trail('fish-weir',2.1,[[-55.5,40.8],[-48,41.2],[-40.5,41.6]],1);

// V3: Flat East Boulder Corridor (replaces steep East Stairs)
export const eastStairs=trail('east-ascent',3.0,[[28,11],[34,-6],[40,-20],[33,-30],[41,-40],[37,-49],[45,-55],[52,-56]],4);
export const stairFlights=[]; // No steep cliff stairs in V3 flat terrain!

// Sight windows over low mossy boulder walls (replacing old +2.4m ridge overlook)
const sightWindows=[
  [[-12,-12],[-22,-15]], [[-12,-12],[-18,-8]], [[28,-2],[26,7]], [[28,-2],[24,11]],
];
export const inSightWindow=(x,z)=>sightWindows.some(([a,b])=>lineAt(x,z,a,b).distance<1.9);

// ==================== ORGANIC CURVED ROAD NETWORK ====================
export const trails=[
  // Village core (south entrance straight enough at z=73..58 for Title Wagon!)
  trail('village',3.8,[[0,74],[0,68],[0,60],[0,52],[0,45],[0,32]],3),
  trail('wash',3.2,[[0,67],[-11,66],[-24,66.5],[-30,63],[-28,58],[-26,57],[-19,59],[-10,56],[0,52]],4),
  trail('orchard',3.1,[[0,65],[11,62],[23,56],[24,50],[24,44],[14,44],[0,45]],4),
  trail('market-cross',3.3,[[-29,59],[-19,59],[-10,57],[0,55],[12,53],[24,50]],4),
  trail('well-cross',3.4,[[-29.5,50.2],[-23,50.8],[-16.5,51.5],[-9,48],[0,45],[14,45],[24,46],[27,36]],3),
  // Creek bank & Mill approaches
  trail('mill',3.3,[[-12,46],[-26,42],[-37,37],[-40,33],[-46,31.5],[-52,30],[-57,20],[-53.5,15]],4),
  trail('reedwalk',3.2,[[-26,57],[-33.5,53.2],[-40.5,44.4],[-39.5,41.6],[-37,37]],4),
  trail('fisher',2.8,[[-57,20],[-61,29],[-63,36],[-62,41],[-55.5,40.8]],4),
  weir,
  // Mill -> Tidal Shoal (perpendicular across Main River!) -> Watchtower
  trail('ford',3.4,[[-57,20],[-61,11],[-64,5],[-64,-1],[-64,-7],[-60,-14],[-56,-20]],4),
  trail('watch-bank',3.1,[[-51,4.5],[-54,-6],[-56,-20],[-50,-20]],4),
  // Mill North Bank (Fold A) -> Whispering Weald -> Ancient Root Corridor
  trail('weald',3.2,[[-51,4.5],[-42,-2],[-33,-9],[-25,-14],[-20,-12],[-11,-9],[-2,-4]],4),
  // Watchtower -> Fold D (over boulder/briar gap) -> Weald -> Root Corridor -> Fold B
  trail('root-ridge',3.1,[[-39,-19],[-28,-19],[-16,-15],[-7,-9],[-2,-4],[0,8],[0,20]],4),
  trail('lower-stairs',3.0,[[-20,-12],[-14,-6],[-8,-3],[-2,-4]],4),
  trail('upper-stairs',3.0,[[-14,-15],[-10,-21],[-4,-22],[2,-16],[2,-8],[-2,-4]],4),
  // Root Corridor -> Barrow Stone Arch -> Orchard outer bank loop
  trail('barrow',3.4,[[-2,-4],[8,4],[14.5,10.5],[25.5,11.5],[28,11],[34,19],[34,34],[29,44],[24,50]],4),
  // East shortcut E approach
  trail('east-ladder',3.0,[[11,13],[14,18]],2),
  // Barrow -> Witch Herb Ring
  trail('ring',3.3,[[28,11],[37,4],[45,-5],[49,-12],[52,-16],[58,-19]],4),
  trail('ring-terrace',3.0,[[47,-12],[46,-18],[49,-23],[53,-21],[58,-21],[58,-16],[52,-16]],4),
  trail('ring-porch',2.9,[[49,-14],[48,-11],[54,-11],[56,-15]],3),
  // Witch Ring -> Hidden Hollow
  trail('hidden-entrance',2.8,[[58,-19],[61,-26],[64,-32],[65,-34]],4),
  trail('hidden',2.6,[[65,-34],[67,-36],[69,-38],[70,-40]],3),
  // Watchtower -> Wolf Crag -> North Summit
  trail('watch-ascent',3.0,[[-56,-20],[-52,-30],[-44,-37],[-34,-42]],4),
  trail('west-ascent',3.2,[[-34,-42],[-27,-50],[-17,-56],[-8,-59],[-2,-58]],4),
  trail('wolf-traverse',2.5,[[-34,-42],[-24,-38],[-13,-35],[-3,-33]],4),
  // Barrow sightline spur
  trail('barrow-shelf',2.8,[[28,11],[28,4],[28,-2],[35,-6],[45,-10]],4),
  // Middle Deer Trail -> Summit -> Fold C approach
  trail('summit',3.3,[[-2,-4],[-4,-20],[-3,-33],[-2,-46],[-2,-58],[12,-57]],4),
  trail('roots',3.1,[[-11,-58],[-7,-64],[2,-65],[10,-60],[8,-52],[-3,-51],[-11,-58]],4),
  eastStairs,
  trail('north-ring',3.0,[[52,-20],[47,-29],[41,-40]],4),
  trail('gate-approach',3.3,[[30,-56],[42,-58],[52,-56]],3),
];

// Weir footing (perpendicular across Main River, one-way west -> east!)
const weirSpans=weir.points.slice(1).map((b,i)=>({a:weir.points[i],b,length:Math.hypot(b[0]-weir.points[i][0],b[1]-weir.points[i][1])}));
const weirLength=weirSpans.reduce((total,s)=>total+s.length,0);
export function weirAt(x,z){
  if(x<-58||x>-38||z<37||z>45)return null;
  let closest=null,offset=0;
  for(const {a,b,length} of weirSpans){
    const p=lineAt(x,z,a,b);
    if(!closest||p.distance<closest.distance)closest={distance:p.distance,along:offset+p.t*length};
    offset+=length;
  }
  return closest.distance<2.6?{...closest,bankWidth:2.6}:null;
}
function canTraverse(ax,az,bx,bz){
  const next=weirAt(bx,bz);
  if(!next)return true;
  const prev=weirAt(ax,az);
  return prev?next.along>=prev.along-.00001:next.along<2.0;
}
export function trailDistance(x,z){
  let min=Infinity;
  for(const {points} of trails)for(let i=1;i<points.length;i++)min=Math.min(min,lineAt(x,z,points[i-1],points[i]).distance);
  return min;
}

const stoneRoads=new Set(['village','wash','orchard','market-cross','well-cross']);
export const isStoneRoad=(id,z)=>z<-48||id==='roots'||stoneRoads.has(id);
export function footstepSurface(x,z,run){
  if(floodGap(x,z)&&run.tide?.phase!=='closed'&&fordSurface(x,z)<.83)return 'water';
  if(isRiver(x,z)&&!fixedDecks.some(deck=>deckAt(deck,x,z)!==null)&&!folds.some(f=>foldUsable(f,run)&&deckAt(f,x,z)!==null)&&!weirAt(x,z))return 'water';
  for(const road of trails){
    if(!isStoneRoad(road.id,z))continue;
    for(let i=1;i<road.points.length;i++){
      if(lineAt(x,z,road.points[i-1],road.points[i]).distance<road.width*.5)return 'stone';
    }
  }
  return 'dirt';
}

// ==================== BUILDINGS, LAMPS, ANIMALS ====================
export const buildings=[
  [-5.2,67.5,4.2,3.4,.14,0],[5.6,66.5,4.9,3.9,-.2,1],[-6.8,59.5,4.9,3.5,-.2,4],[6.8,58.5,5.4,4.0,.16,2],
  [-6.4,51.5,5.0,4.2,-.2,0],[6.6,50.5,4.6,3.7,.25,1],[-7.2,40.5,4.5,3.4,.22,3],[7.8,39.5,5.5,4.2,-.13,4],
  [-12.5,61,4.2,3.5,-.1,0],[-30.5,60,4.4,3.6,.2,1],[-31,52.5,4.6,3.8,.1,0],
  [16.5,59.5,4.6,3.4,-.1,1],[20.5,54.5,4.3,3.5,.15,0],[29.5,53,4.5,3.5,-.2,4],[29.5,46,4.7,4.2,.2,1],
  [13,48.5,4.1,3.5,.1,0],[-12,41.5,4.5,3.8,.13,2],
  [sites.mill.x,sites.mill.z,5.4,5.2,.12,5],[-65,42.5,4.4,3.4,-.23,0],[-58,-23.5,4.6,3.5,.17,3],
];
export const lamps=[
  [-3,68],[3,63.5],[-5,55],[-10,46],[-26,55],[23,54],[24,45],[-42,34],[-56,17],[-60,39],
  [-55,-18],[-24,-12],[-4,-5],[25,11],[34,-4],[50,-11],[62,-28],[64,-33],[-2,-51],[45,-56],
];
export const animals=[
  ['cat_calico',-4,66,.48],['dog',2.2,68,.68],['cat_grey_stripe',6,55,.48],['sheep',-11,55,.73],
  ['cat_calico',1.5,46.5,.45],['deer',24,56,1.02],['sheep',-28,54,.64],['deer',27,42,1],['dog',-11,62,.64],
];

// ==================== 5 FOLDING BRIDGES (ALL PERPENDICULAR!) ====================
const fold=(id,title,x,z,from,to,width,extra={})=>({...landmark(id,title,x,z),from,to,width,range:2.75,scanTime:1,settleTime:1.25,noiseRadius:10,...extra});
export const folds=[
  fold('A','磨坊跨河折页桥',-53.5,15.5,[-53.5,15],[-51,4.5],3.6,{range:2.9}),
  fold('B','百年枯木回村捷径',0,19.5,[0,20],[0,32],3.5,{settleTime:1.55}),
  fold('C','祭坛折扇跨河栈道',12,-57,[13,-57],[29.5,-56],3.5,{requiresBoss:true}),
  fold('D','岗楼荆棘木栈桥',-50.2,-20,[-49.5,-20],[-39,-19],3.5),
  fold('E','果园藤木跨溪桥',13.5,17.5,[14,18],[21,29.5],3.3),
];
export const foldById=Object.fromEntries(folds.map(f=>[f.id,f]));
export const braziers=[[49,-14.4],[52,-19.6],[55.2,-14.1]].map(([x,z],i)=>({...landmark('fire-'+i,'驱魔火盆 '+(i+1),x,z),range:2.4,scanTime:.75}));
export const wall=(ax,az,bx,bz,r,height=4)=>({ax,az,bx,bz,r,height});

export const puzzleNodes={
  shootTargets:[
    {id:'pin-fold-A',kind:'pin',x:-51.2,z:5.6,y:1.35,radius:.78},
    {id:'pin-canopy-2',kind:'pin',x:51.2,z:-20.5,y:1.25,radius:.78},
    {id:'bell-weald',kind:'bell',x:-18,z:-8,y:2.3,radius:.75},
    {id:'bell-ring',kind:'bell',x:26,z:7,y:2.2,radius:.75},
    {id:'bell-mill',kind:'bell',x:-59,z:16,y:2.1,radius:.75},
    {id:'bell-fisher',kind:'bell',x:-61,z:38,y:2.1,radius:.75},
    {id:'bell-stairs',kind:'bell',x:37,z:-33,y:2.25,radius:.75},
  ],
  millFlap:{hinge:foldById.A.from,balcony:[-62.2,17.8],rise:2.65,width:2.7,lever:{x:-55.2,z:15.2,range:1.4,scanTime:.65,id:'mill-flap'}},
  canopyLever:{x:51.2,z:-21.2,range:1.3,scanTime:.55,id:'pin-canopy-2',title:'油纸篷后侧纸舌'},
  brazierRules:{rainExtinguishSeconds:14},
  totemAlignment:{id:'hollow-totem',title:'鹿角蚀月 · 对焦镂空双牌',standSpot:{x:62.5,z:-31.5,tolerance:1.15},frontCard:{x:63.7,z:-32.7},backCard:{x:65.2,z:-34.2},holdSeconds:.9},
  breakableWall:{id:'strata-cache',...wall(sites.wall.x+.8,sites.wall.z+.6,sites.wall.x-.8,sites.wall.z-.6,.85,1.75)},
  altarRoots:[
    {id:'root-west',title:'西侧汲血腐根',kind:'root',x:-9.5,z:-58.6,y:.78,radius:.55,range:2.3,scanTime:.8},
    {id:'root-east',title:'东侧汲血腐根',kind:'root',x:5.5,z:-58.4,y:.78,radius:.55,range:2.3,scanTime:.8},
  ],
};
export const clues=[
  {...landmark('contract','鸦栖村悬赏',-2.5,61),range:2.5,scanTime:.65,note:'守夜人失踪前，听见林中传来搬动家具的声音。沿水车找药篓。'},
  {...landmark('basket','染血草药篓',-56,18.5),range:2.45,scanTime:1.05,note:'药篓里有剪断的鹿筋和烧焦的纸。鹿蹄印沿北岸进了密林。'},
  {...landmark('witch','女巫手札',sites.ring.x,sites.ring.z),range:2,scanTime:1.1,requiresFire:true,note:'女巫用三盆驱魔火守住石门，切断圣坛东西腐根可净化树心。'},
];
export const start={x:0,z:70.5};

// ==================== WATER, TIDE & FLAT TERRAIN HEIGHTFIELD ====================
export function rainStrength(run){return bookVision.autoRain?smooth(.46,.80,run.elapsed/run.duration):bookVision.rain;}
export const insideCut=()=>false; // No rectangular cuts in V3!
export const isRiver=(x,z)=>waterSDF(x,z)<0;
export const millGap=(x,z)=>x>=-74&&x<=-54&&z>=-8&&z<=6&&waterSDF(x,z)<.4;
export const northGorge=(x,z)=>x>=10&&x<=32&&z<=-48&&z>=-68&&waterSDF(x,z)<.4;
export function tideWaterHeight(run){
  const {period,warningAt,closeAt}=run.level.tide;
  const phase=run.elapsed%period;
  const high=Math.max(0,Math.min(1,(phase-warningAt)/(closeAt-warningAt),(period-phase)/4));
  return -.44+high*.92;
}
export const floodGap=(x,z)=>Math.abs(x-marsh.fordX)<marsh.fordWidth*.55&&z>=-7.5&&z<=5.5&&waterSDF(x,z)<.6;
export const villageArea=(x,z)=>z>=31&&x>=-34&&x<=34;
export const weirFoot=along=>.14-.24*along/Math.max(1,weirLength);

// V3 Flat Gentle Terrain: land height strictly within [0.00m .. +0.58m], gently sloped riverbeds [-0.84m]
export function heightAt(x,z){
  // Gentle continuous regional rise from South Village (+0.05m) to North Sanctum (+0.52m)
  const northLift=.48*smooth(32,-62,z);
  const micro=.055*Math.sin(x*.12+z*.09)+.045*Math.cos(z*.15-x*.11);
  // Subtle outer rolling hills outside playable area (soft visual backdrop, never steep inside)
  const pSdf=playableSDF(x,z);
  const outerRoll=pSdf>4?Math.min(2.4,(pSdf-4)*.055)*(.55+.45*Math.sin(x*.06+z*.05)*Math.cos(x*.04-z*.07)):0;
  const land=.06+northLift+micro+outerRoll;
  // Gentle sloped riverbed carve (2.4m wide smooth bank transition, zero cliff walls!)
  const wSdf=waterSDF(x,z);
  if(wSdf<2.4){
    const carve=1-smooth(-1.5,2.4,wSdf);
    return land*(1-carve)-.84*carve;
  }
  return land;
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
  const f=puzzleNodes.millFlap,t=deckAt({from:f.hinge,to:f.balcony,width:f.width},x,z);
  return t===null?null:heightAt(...f.hinge)+.08+t*f.rise;
}
export function fordHeight(x,z){
  const span=12;
  return -.22+.24*Math.sin(Math.PI*(z+7)/span)+.08*Math.cos((x-marsh.fordX)*1.2);
}
export const fordSurface=(x,z)=>Math.abs(z-sites.fordRefuge.z)<=1.15?.46:fordHeight(x,z);

export function surfaceHeight(x,z,run){
  const ramp=millRamp(x,z,run);if(ramp!==null)return ramp;
  const piles=weirAt(x,z);if(piles&&piles.distance<=weir.width*.5)return weirFoot(piles.along);
  for(const f of fixedDecks){
    const t=deckAt(f,x,z);
    if(t!==null)return Math.max(heightAt(...f.from),0)*(1-t)+Math.max(heightAt(...f.to),0)*t+.14+(f.id==='barrow-arch'?.56*Math.sin(t*Math.PI):0);
  }
  for(const f of folds){
    if(!foldUsable(f,run))continue;
    const t=deckAt(f,x,z);if(t!==null)return Math.max(heightAt(...f.from),0)*(1-t)+Math.max(heightAt(...f.to),0)*t+.10+(f.id==='D'?.32*Math.sin(t*Math.PI):0);
  }
  if(floodGap(x,z))return fordSurface(x,z);
  return heightAt(x,z);
}

// Natural Watchtower <-> Weald boulder & thorny briar barrier (replaces artificial Cut D!)
export const watchBarrierWall=wall(-44.5,-29,-44.5,-5.5,1.8,2.2);
function inWatchBarrier(x,z,r){
  return lineAt(x,z,[-44.5,-29],[-44.5,-5.5]).distance<2.1+r;
}

export function canStand(x,z,r,low,run){
  if(playableSDF(x,z)>-r)return false;
  if(x>sites.door.x-r&&z<sites.door.z+r&&!run?.puzzles.totemUnlocked)return false;
  // Fold D crosses the natural Watchtower boulder/thorn thicket!
  if(inWatchBarrier(x,z,r))return foldUsable(foldById.D,run)&&deckAt(foldById.D,x,z,r)!==null;
  // Perpendicular Fish Weir stepping posts
  const piles=weirAt(x,z);
  if(piles&&piles.distance<=weir.width*.5-r*.3)return true;
  // Tidal Shoal crossing Main River
  if(floodGap(x,z)){
    if(low)return true;
    if(Math.abs(z-sites.fordRefuge.z)<=1.15&&Math.abs(x-marsh.fordX)<1.5)return true;
    return false;
  }
  // Any water channel requires a fixed bridge or settled folding bridge
  if(waterSDF(x,z)<r*.35){
    if(fixedDecks.some(f=>deckAt(f,x,z,r)!==null))return true;
    if(folds.some(f=>foldUsable(f,run)&&deckAt(f,x,z,r)!==null))return true;
    return false;
  }
  return true;
}

export const treeRank=(x,z)=>{const n=Math.sin(x*127.1+z*311.7)*43758.5453;return (n-Math.floor(n))**2;};
export const treeGrowth=rank=>plantGrowth(rank,bookVision.vegDensity,2);
export function rainRoof(x,z,run){
  for(let i=0;i<2;i++){
    const b=braziers[i];
    if(i===1&&!run.puzzles.sheltersOpen.has(b.id))continue;
    if(Math.abs(x-b.x)<1.2&&Math.abs(z-b.z)<1.35)return i?1.95:2.3;
  }
  for(const [hx,hz,w,d] of buildings)if(Math.abs(hx-x)<w*.52&&Math.abs(hz-z)<d*.5)return w*.82;
  const local=treeRoofCells.get(`${Math.floor(x/4)},${Math.floor(z/4)}`);
  if(local)for(const [tx,tz,s] of local){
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
export const treeHeight=s=>Math.max(2.7,Math.min(4.2,2.15*s+1.3));

// ==================== TACTICAL COVER, BOULDER BARRIERS & SOLIDS ====================
const coverPair=(x,z,dx,dz,kind='stone')=>{
  const length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
  return [-1,1].map(side=>{
    const cx=x+dx+nx*side*2.35,cz=z+dz+nz*side*2.35;
    return {...wall(cx-nx*.74,cz-nz*.74,cx+nx*.74,cz+nz*.74,.40,1.24),cover:kind};
  });
};
export const cover=[
  ...coverPair(-58,-16,-5.8,6.2,'log'),
  ...coverPair(-14,-11,-3.1,8.6,'log'),
  ...coverPair(-12,-18,-8.8,-1.2),
  ...coverPair(32,7,-8.6,-1.1),
  ...coverPair(55,-16,-4.4,7.8),
  ...coverPair(61,-28,2.2,8.4,'log'),
  ...coverPair(38,-34,5.4,6.4,'wall'),
  ...coverPair(27,18,-7.4,-4.2),
  ...coverPair(36,-38,.2,8.6,'wall'),
];
export const solids=buildings.map(([x,z,w,d])=>wall(x-w*.49+d*.37,z,x+w*.49-d*.37,z,d*.46,4));
solids.push(...cover);

// Hollow stone rim enclosing the secret northeast lobe
export const hollowRim=[
  {from:[sites.door.x,sites.door.z-2.6],to:[sites.door.x-1,sites.door.z-13]},
  {from:[sites.door.x+3.2,sites.door.z],to:[sites.door.x+14,sites.door.z-1]},
];
for(const edge of hollowRim)solids.push(wall(...edge.from,...edge.to,.72,3.1));
export const gates={B:wall(-2,sites.villageGate.z,2,sites.villageGate.z,.16,3)};

// Internal natural boulder/briar clusters (Watchtower barrier, Sightline low rocks, East boulder corridor)
export const naturalBarriers=[];
const rng=(()=>{let s=85263;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32);})();

// Build visual + physical natural boulder/thicket barrier list along playable perimeter & key dividers
function buildNaturalBarriers(){
  // 1. Watchtower <-> Weald natural mossy boulder & thorny bramble wall (gap under Fold D visually low thorns)
  for(let z=-28.5;z<=-6;z+=2.0){
    const underBridge=Math.abs(z+19.5)<2.4;
    const x=-44.5+(rng()-.5)*1.4;
    naturalBarriers.push({
      x,z,kind:underBridge?'thorn':(Math.floor(z)%2===0?'boulder':'thorn'),
      scale:underBridge?.78:1.05+rng()*.55,angle:rng()*Math.PI*2,
    });
  }
  // 2. East Boulder Corridor sculptural rock outcrops framing the S/Z flat sneak lane
  const eastClusters=[
    [32,-24],[36,-26],[30,-33],[35,-36],[43,-31],[44,-43],[33,-44],[40,-51],[31,-14],
    [-11,-11],[-10,-15],[-8,-8], // Low sightline rock cluster between Weald & Root Corridor
  ];
  for(const [bx,bz] of eastClusters){
    if(trailDistance(bx,bz)<2.0||waterSDF(bx,bz)<1.2)continue;
    const isLow=bx<0;
    naturalBarriers.push({x:bx,z:bz,kind:'boulder',scale:isLow?.88:1.15+rng()*.42,angle:rng()*Math.PI*2});
    solids.push(wall(bx-.45,bz-.2,bx+.45,bz+.2,isLow?.75:1.1,isLow?1.15:2.2));
  }
  // 3. Perimeter natural edge (0.4m .. 3.4m outside playable boundary, leaving clean river openings!)
  for(let i=0;i<playablePoly.length;i++){
    const [ax,az]=playablePoly[i],[bx,bz]=playablePoly[(i+1)%playablePoly.length];
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    if(len<.2)continue;
    // Outward normal
    let nx=dz/len,nz=-dx/len;
    if(playableSDF((ax+bx)*.5+nx*1.2,(az+bz)*.5+nz*1.2)<0){nx=-nx;nz=-nz;}
    const steps=Math.max(1,Math.round(len/2.2));
    for(let s=0;s<steps;s++){
      const t=(s+.5)/steps;
      const px=ax+dx*t+nx*(.9+rng()*1.7),pz=az+dz*t+nz*(.9+rng()*1.7);
      // Keep river entrances/exits cleanly open (natural banks instead of plugged rocks)
      if(waterSDF(px,pz)<1.6)continue;
      const pick=rng();
      const kind=pick<.42?'boulder':pick<.78?'thorn':'bush';
      naturalBarriers.push({x:px,z:pz,kind,scale:1.0+rng()*.68,angle:rng()*Math.PI*2});
    }
  }
}

export const trees=[],villageTrees=[
  [-8.5,71,.84,.5],[8.2,71,.78,.4],[15,59,.72,.8],[-15,54,.75,1],
  [25,47,.88,2],[30.5,57,.66,1],[21,61,.74,.4],[-31,55,.72,.2],
];
const treeRoofCells=new Map();

function plantForest(){
  buildNaturalBarriers();
  const patrolLanes=WEALD.patrols.concat(WEALD.reserves).flatMap(s=>s.members).map(m=>({
    points:m.waypoints.map(p=>[p.x,p.z]),clearance:m.type==='shell'?3.2:1.25,
  }));
  const protectedPoints=[...puzzleNodes.shootTargets,...puzzleNodes.altarRoots,...Object.values(sites),...clues,...braziers,...folds];
  const pathDistance=(x,z,pts)=>{let d=Infinity;for(let i=1;i<pts.length;i++)d=Math.min(d,lineAt(x,z,pts[i-1],pts[i]).distance);return d;};

  // Plant playable-interior trees ONLY inside the organic playable valley + tight framing rim (no wasted dead forest!)
  for(let z=MAP.minZ+1;z<MAP.maxZ-1;z+=3.25)for(let x=MAP.minX+1;x<MAP.maxX-1;x+=3.3){
    const a=x+(rng()-.5)*2.1,b=z+(rng()-.5)*2.1;
    const pSdf=playableSDF(a,b);
    if(pSdf>6.5)continue; // Farther outer scenic trees are handled separately in outer scenery layer!
    if(villageArea(a,b)||waterSDF(a,b)<1.4||trailDistance(a,b)<2.5||inSightWindow(a,b))continue;
    if(pSdf<0&&protectedPoints.some(t=>Math.hypot(a-t.x,b-t.z)<3.9))continue;
    if(pSdf<0&&patrolLanes.some(({points,clearance})=>Math.hypot(a-points[0][0],b-points[0][1])<clearance||pathDistance(a,b,points)<clearance))continue;
    if(Math.hypot(a-sites.altar.x,b-sites.altar.z)<10.2||Math.hypot(a-52,b+56)<5.5)continue;
    if(buildings.some(([u,v,w,d])=>Math.abs(a-u)<w*.6&&Math.abs(b-v)<d*.7))continue;
    // Slightly taller denser canopy right outside the perimeter to frame the corridor!
    const rimBoost=pSdf>0?1.18:1;
    trees.push([a,b,(.64+rng()*.68)*rimBoost,rng()*Math.PI*2]);
  }
  for(const tree of [...trees,...villageTrees]){
    const [x,z,s]=tree;
    if(playableSDF(x,z)<1.5){
      const trunk=wall(x-.04,z,x+.04,z,.32*s,treeHeight(s));trunk.treeRank=treeRank(x,z);solids.push(trunk);
    }
    for(let i=Math.floor((x-1.2)/4);i<=Math.floor((x+1.2)/4);i++)for(let j=Math.floor((z-1.2)/4);j<=Math.floor((z+1.2)/4);j++){
      const key=`${i},${j}`;if(!treeRoofCells.has(key))treeRoofCells.set(key,[]);treeRoofCells.get(key).push(tree);
    }
  }
}

// ==================== ENEMIES, CONTAINERS & WEALD DEFINITION ====================
const unit=(id,type,points,stance='patrol')=>({id,type,waypoints:points.map(point),stance});
const squad=(id,region,...members)=>({id,region,members});
const cache=(id,title,region,x,z,contents,discovered=false)=>({id,title,region,positions:[{x,z}],contents,discovered,kind:'crate',scanTime:.75});

export const WEALD={
  id:'crows-rest',name:'鸦栖村与低语林谷',map:MAP,start,heightAt:surfaceHeight,solids,duration:600,escalateAt:375,
  navigation:{canStand,canTraverse,onTideDeck:floodGap},
  tide:{period:75,warningAt:38,closeAt:50,west:{x:marsh.fordX,z:5.6},east:{x:marsh.fordX,z:-7.6}},
  anchors:{B:{...sites.altar,triggerRadius:8.2,resetRadius:12.5}},
  beacons:{
    E1:{...landmark('E1','村南猎魔马车',0,68),radius:2.9,waitSeconds:3.5,noiseRadius:0,discoverRadius:10},
    E2:{...landmark('E2','远古符文石门',52,-56),radius:3.3,waitSeconds:5,noiseRadius:9,discoverRadius:9},
  },
  containers:[
    cache('village-supply','村井补给箱','village',2.6,44,[['ammo',18],['medpatch',1],['ammo_fire',6],['ammo_poison',6]],true),
    cache('orchard-cache','果园酒窖补给','village',26,48.5,[['medpatch',1],['scancoil',1]]),
    cache('smith-cache','铁匠残院木箱','village',-28,57,[['ammo',14],['mineral',1],['ammo_fire',10]]),
    cache('mill-crate','磨坊旧木箱','mill',-55,22,[['medpatch',1],['biosample',1]]),
    cache('fisher-nest','河湾水鬼巢','fisher',-62,41,[['alloy',1],['biosample',2],['ammo',10],['ammo_poison',12]]),
    cache('watch-cache','岗楼箭箱','watch',-55,-19,[['ammo',20],['medpatch',1],['ammo_fire',10]]),
    cache('wolf-cache','猎人残火银矢匣','wolf',-34,-42,[['ammo',16]]),
    cache('trail-cache','守灯人的布袋','weald',-20,-12,[['ammo',16],['mineral',1],['ammo_poison',8]]),
    cache('mill-loft','磨坊阁楼药匣','mill',...puzzleNodes.millFlap.balcony,[['scancoil',1],['ammo',12]]),
    cache('ancient-oil-box','古代猎魔人剑油匣','weald',sites.wall.x,sites.wall.z,[['alloy',1],['ammo',12]]),
    cache('hollow','树洞炼金密室','hollow',sites.hollow.x,sites.hollow.z,[['alloy',1],['biosample',1],['scancoil',1]]),
    cache('summit-cache','祭坛供物箱','summit',-7,-54,[['ammo',18],['medpatch',1]]),
  ],
  patrols:[
    squad('M1','mill',unit('reed-ambush','skitter',[[-37,39]],'ambush')),
    squad('M2a','mill',unit('mill-ghoul','skitter',[[-58,15.5],[-55,16.5],[-55,21.5],[-56,22]])),
    squad('M2b','mill',unit('mill-ambush','skitter',[[-53,16]],'ambush')),
    squad('M3','fisher',unit('fisher-ghoul','skitter',[[-63,37],[-59,34]]),
      unit('fisher-twin','skitter',[[-59,34],[-61,39],[-63,37]])),
    squad('M4','watch',unit('ford-ambush','skitter',[[-63,0.5]],'water')),
    squad('M5','watch',unit('watch-wisp','prism',[[-59,-15],[-54,-19]])),
    squad('M6','weald',unit('weald-ghoul','skitter',[[-33,-9],[-28,-13]]),
      unit('timber-ambush','skitter',[[-35,-6]],'ambush')),
    squad('M7','weald',unit('wall-golem','shell',[[-22,-15],[-22,-11]],'sleep')),
    squad('M8a','weald',unit('weald-wisp','prism',[[-14,-11],[-12,-9]])),
    squad('M8b','ridge',unit('ridge-wisp','prism',[[-12,-18],[-6,-13]])),
    squad('M9','barrow',unit('barrow-golem','shell',[[27,11],[30,10]]),
      unit('barrow-wisp','prism',[[32,7],[33,5]]),unit('barrow-ghoul','skitter',[[25,13],[28,14],[31,12],[29,9]])),
    squad('M10','ring',unit('ring-golem','shell',[[43,-9],[46,-13]])),
    squad('M11','ring',unit('herb-wisp','prism',[[55,-16],[55,-19]]),
      unit('porch-ambush','skitter',[[48,-21]],'ambush')),
    squad('M12','hollow',unit('north-wisp','prism',[[61,-26],[63,-31]])),
    squad('M13','barrow',unit('stairs-golem','shell',[[35,-28],[33,-30]]),
      unit('stairs-wisp','prism',[[39,-37],[38,-35]])),
    squad('M14','wolf',unit('crag-hound','barghest',[[-36,-38],[-31,-45]]),
      unit('west-hound','barghest',[[-22,-54],[-31,-47],[-34,-42]])),
    squad('M15','summit',unit('trail-hound','barghest',[[-4,-31],[-2,-43]])),
    squad('M16','summit',unit('gate-hound','barghest',[[42,-54],[48,-56]])),
  ],
  reserves:[
    squad('R1','ridge',unit('late-hound','barghest',[[-28,-19],[-22,-18]])),
    squad('R2','ridge',unit('bridge-hound','barghest',[[0,14],[0,19]])),
    squad('R3','barrow',unit('bridge-lantern','prism',[[31,20],[33,15]])),
    squad('R4','barrow',unit('late-lantern','prism',[[37,-35],[40,-39]])),
    squad('R5','ring',unit('late-golem','shell',[[56,-19],[54,-22]])),
    squad('R6','summit',unit('eclipse-gate-hound','barghest',[[45,-57],[50,-56]])),
  ],
};
plantForest();
