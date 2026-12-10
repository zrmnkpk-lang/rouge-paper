import {inkStamp} from './journal-art.js';
import { MAP, mapWidth, mapDepth, mapCenter, fixedDecks, hollowRim, sites, villageArea, trails, buildings, puzzleNodes, trees, folds, foldUsable, braziers, landmarks, WEALD, clues, weir, playablePoly, riverChannels, naturalBarriers } from '../core/weald-map.js';
import { randomSource } from '../core/random-source.js';

const width=660,height=600,scale=Math.min((width-92)/mapWidth,(height-118)/mapDepth);
export const inkCellSize=3;
export const atlasPoint=(x,z)=>[(x-mapCenter[0])*scale+width/2,(z-mapCenter[1])*scale+height/2];
export const inkCell=(x,z)=>Math.floor((x-MAP.minX)/inkCellSize)+':'+Math.floor((z-MAP.minZ)/inkCellSize);
const X=x=>(x-mapCenter[0])*scale+width/2,Z=z=>(z-mapCenter[1])*scale+height/2;
const mapInk='#775837';
export function revealInk(player,explored) {
  for(let z=-3*inkCellSize;z<=3*inkCellSize;z+=inkCellSize) for(let x=-3*inkCellSize;x<=3*inkCellSize;x+=inkCellSize) {
    if(Math.hypot(x,z)<10.1&&player.x+x>=MAP.minX&&player.x+x<MAP.maxX&&player.z+z>=MAP.minZ&&player.z+z<MAP.maxZ) explored.add(inkCell(player.x+x,player.z+z));
  }
}
function path(c,points,closed=false) {
  c.beginPath(); points.forEach(([x,z],i)=>i?c.lineTo(X(x),Z(z)):c.moveTo(X(x),Z(z)));
  if(closed) c.closePath();
}
function mark(c,x,z,label,color=mapInk,lift=0) {
  c.save();
  c.translate(X(x),Z(z));
  c.strokeStyle=color;c.fillStyle='#edddb9';c.lineWidth=1.6;
  c.beginPath();c.moveTo(0,-7);c.lineTo(7,-1);c.lineTo(0,7);c.lineTo(-7,-1);c.closePath();c.fill();c.stroke();
  c.fillStyle=color;c.font='bold 12px Georgia,"Microsoft YaHei",serif';c.textAlign='center';
  c.fillText(label,0,lift||-11);
  c.restore();
}
function rose(c) {
  c.save();c.translate(width-69,67);c.strokeStyle='#906444';c.fillStyle='#8a5139'; c.lineWidth=1;
  for(let i=0;i<8;i++) {
    c.rotate(Math.PI/4);c.beginPath();c.moveTo(0,-(i%2?14:23));c.lineTo(4,-4);c.lineTo(0,0);c.closePath();
    i%2?c.stroke():c.fill();
  }
  c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.stroke();
  c.font='13px Georgia';c.textAlign='center';c.fillText('N',0,-31);c.restore();
}
export function drawAtlas(canvas,{run=null,player=null,explored=null,brief=false,route=null}={}) {
  if(canvas.width!==width) canvas.width=width;
  if(canvas.height!==height) canvas.height=height;
  const c=canvas.getContext('2d'),detail=brief?()=>true: (x,z)=>explored?.has(inkCell(x,z));
  c.clearRect(0,0,width,height);
  c.lineJoin='round';c.lineCap='round';
  const base=c.createRadialGradient(330,235,100,330,240,365);base.addColorStop(0,'#f4e6c8');base.addColorStop(.74,'#e7d3aa');base.addColorStop(1,'#ccac7a');
  c.fillStyle=base;c.fillRect(0,0,width,height);
  const random=randomSource(1919);
  for(let i=0;i<2300;i++) {
    c.fillStyle=i%3?'#a46d3e17':'#fff6da55';c.fillRect(random()*width,random()*height,random()*3+1,random()*2+1);
  }
  c.strokeStyle='#a78654';c.lineWidth=1.4;
  c.strokeRect(13,13,width-26,height-26);c.lineWidth=.7;c.strokeRect(18,18,width-36,height-36);
  // Subtle hand-inked outer hills & valley rim on parchment outside playable bounds
  c.save();
  c.strokeStyle='#a88b5d55';c.lineWidth=1.1;
  for(let i=0;i<18;i++){
    const a=i/18*Math.PI*2,hx=width/2+Math.cos(a)*268,hy=height/2+Math.sin(a)*228;
    c.beginPath();c.arc(hx,hy,16,Math.PI*1.12,Math.PI*1.88);c.stroke();
  }
  c.restore();
  c.save();
  c.beginPath();
  for(let z=MAP.minZ;z<MAP.maxZ;z+=inkCellSize) for(let x=MAP.minX;x<MAP.maxX;x+=inkCellSize) {
    if(!detail(x+.6,z+.6)) continue;
    const n=(random()-.5)*.8;
    c.rect(X(x+n),Z(z+n),scale*(3.1-n),scale*(3.1-n));
  }
  c.clip();
  // Organic non-square playable valley wash
  path(c,playablePoly,true);
  c.fillStyle='#66775938';c.fill();
  c.strokeStyle='#7b664770';c.lineWidth=1.5;c.setLineDash([4,3]);c.stroke();c.setLineDash([]);
  c.fillStyle='#ad79422e';
  for(let z=MAP.minZ;z<MAP.maxZ;z+=inkCellSize)for(let x=MAP.minX;x<MAP.maxX;x+=inkCellSize)
    if(villageArea(x,z))c.fillRect(X(x),Z(z),inkCellSize*scale,inkCellSize*scale);
  // Continuous meandering Y-watershed (both main river & whispering tributary extending off-map)
  for(const ch of riverChannels){
    const L=[],R=[];
    for(let i=0;i<ch.points.length;i++){
      const p=ch.points[i],prev=ch.points[Math.max(0,i-1)],next=ch.points[Math.min(ch.points.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
      L.push([p[0]+nx*p[2],p[1]+nz*p[2]]);
      R.push([p[0]-nx*p[2],p[1]-nz*p[2]]);
    }
    c.beginPath();
    L.forEach(([x,z],i)=>i?c.lineTo(X(x),Z(z)):c.moveTo(X(x),Z(z)));
    for(let i=R.length-1;i>=0;i--)c.lineTo(X(R[i][0]),Z(R[i][1]));
    c.closePath();
    c.fillStyle='#5c8d86b8';c.fill();
    c.strokeStyle='#3f6b6778';c.lineWidth=1.1;c.stroke();
  }
  // Natural boulder & thicket perimeter symbols
  for(let i=0;i<naturalBarriers.length;i+=2){
    const b=naturalBarriers[i];
    c.beginPath();
    if(b.kind==='boulder'){
      c.ellipse(X(b.x),Z(b.z),3.1*b.scale,2.2*b.scale,b.angle,0,Math.PI*2);
      c.fillStyle='#7c746480';c.fill();c.strokeStyle='#5a534788';c.lineWidth=.8;c.stroke();
    }else{
      c.arc(X(b.x),Z(b.z),2.7*b.scale,0,Math.PI*2);
      c.fillStyle='#526b4966';c.fill();
    }
  }
  c.strokeStyle='#786371';c.lineWidth=2;
  for(const edge of hollowRim){path(c,[edge.from,edge.to]);c.stroke();}
  for(const deck of fixedDecks){c.strokeStyle='#8b7656';c.lineWidth=deck.width*scale*.58;path(c,[deck.from,deck.to]);c.stroke();}
  // Perpendicular Fish Weir marker
  c.strokeStyle='#6d4f35';c.lineWidth=3.6;path(c,weir.points);c.stroke();
  c.strokeStyle='#e1c188';c.lineWidth=2.0;c.setLineDash([3,3]);path(c,weir.points);c.stroke();c.setLineDash([]);
  for(const [x,z,s,a] of trees) {
    if(a>5) continue;
    c.strokeStyle='#59604a';c.lineWidth=.82;
    const p=1.11*s;
    path(c,[[x,z-2*p],[x-p,z+p*.25],[x-.29*p,z+.18],[x-.29*p,z+p],[x+.22*p,z+p],[x+.22*p,z+.18],[x+p,z+p*.25]],true);
    c.fillStyle=a<3?'#63745264':'#745a4b63';c.fill();c.stroke();
  }
  c.strokeStyle='#805d3cbb';c.lineWidth=1.25;
  for (const {points,id} of trails) {
    if(id==='hidden'&&(brief||!run?.puzzles.totemUnlocked)) continue;
    c.strokeStyle=['fish-weir','wolf-traverse','barrow-shelf'].includes(id)?'#357b73':'#805d3cbb';
    c.setLineDash(id==='hidden'?[2,5]:[5,5]);path(c,points);c.stroke();
    if(id===weir.id){
      c.setLineDash([]);path(c,[[-44.2,39.8],[-41.2,41.6],[-44.4,43.0]]);c.stroke();
    }
  }
  c.setLineDash([]);
  for(const [x,z,w,d,angle] of buildings) {
    c.save();c.translate(X(x),Z(z));c.rotate(angle);
    c.fillStyle='#8e553b80';c.fillRect(-w*scale*.5,-d*scale*.5,w*scale,d*scale);
    c.strokeStyle='#754134';c.lineWidth=1.1;c.strokeRect(-w*scale*.5,-d*scale*.5,w*scale,d*scale);
    c.beginPath();c.moveTo(0,-d*scale*.5);c.lineTo(0,d*scale*.5);c.stroke();c.restore();
  }
  c.restore();
  if(!brief) {
    c.strokeStyle='#89644093';c.lineWidth=1.15;
    const edge=(x,z,nx,nz,ax,az,bx,bz)=>{
      if (detail(nx,nz)) return;
      const wobble=.32*Math.sin(x*2+z);
      c.moveTo(X(ax),Z(az));c.quadraticCurveTo(X((ax+bx)*.5+wobble),Z((az+bz)*.5-wobble),X(bx),Z(bz));
    };
    c.beginPath();
    for(let z=MAP.minZ;z<MAP.maxZ;z+=inkCellSize) for(let x=MAP.minX;x<MAP.maxX;x+=inkCellSize) {
      if(!detail(x+.6,z+.6)) continue;
      edge(x,z,x-1,z+.8,x,z,x,z+3);edge(x,z,x+4,z+.8,x+3,z,x+3,z+3);
      edge(x,z,x+.8,z-1,x,z,x+3,z);edge(x,z,x+.8,z+4,x,z+3,x+3,z+3);
    }
    c.stroke();
  }
  landmarks.forEach(({stamp,x,z,title,id})=>{
    if(!brief&&!detail(x,z)) return;
    inkStamp(c,'stamp_'+stamp,X(x)-17,Z(z)+3,19);
    const short={wash:'村西溪埠',orchard:'果园酒窖',wolf:'苍狼石径',village:'村心古井',ridge:'盘根石廊'}[id]??title;
    c.fillStyle='#49372a';c.strokeStyle='#ecd8aff1';c.font='bold 13px Georgia,"Microsoft YaHei",serif';c.textAlign='center';c.lineWidth=3;
    c.strokeText(short,X(x),Z(z)-13);c.fillText(short,X(x),Z(z)-13);
  });
  if(run) {
    for(const fold of folds) {
      if(!detail(fold.x,fold.z)&&!run.folds[fold.id].settled) continue;
      const usable=foldUsable(fold,run)||(fold.id==='A'&&run.puzzles.millFace==='flat_b'&&!run.puzzles.refold);
      c.strokeStyle=usable?'#287266':'#a34d43';c.lineWidth=3;
      const endpoint=fold.id==='A'&&run.puzzles.millFace==='flat_b'?puzzleNodes.millFlap.balcony:fold.to;
      c.setLineDash(usable?[]:[3,5]);path(c,[fold.from,endpoint]);c.stroke();c.setLineDash([]);
      mark(c,(fold.from[0]+endpoint[0])/2,(fold.from[1]+endpoint[1])/2,fold.id,c.strokeStyle);
    }
    const p=run.puzzles;
    if(run.records.size===3){
      inkStamp(c,'origami_array_seal',595,height-102,39);
      c.fillStyle='#88483c';c.font='13px Georgia,serif';c.textAlign='right';c.fillText('缚林阵眼草图 · 东西断根',620,height-64);
      for(const root of puzzleNodes.altarRoots)mark(c,root.x,root.z,p.severedRoots.has(root.id)?'×':'♧','#a43b32',15);
    }
    const spot=puzzleNodes.totemAlignment.standSpot;
    if(detail(spot.x,spot.z))mark(c,spot.x,spot.z,p.totemUnlocked?'☾':'◌','#417e76',13);
    if(detail(sites.wall.x,sites.wall.z))mark(c,sites.wall.x,sites.wall.z,p.brokenWalls.size?'◇':'▥','#7b6957',13);
    if(detail(sites.canopy.x,sites.canopy.z)&&p.sheltersOpen.size)mark(c,sites.canopy.x,sites.canopy.z,'⌂','#536d55',13);
    for(const b of braziers) {
      if(!detail(b.x,b.z)) continue;
      mark(c,b.x,b.z,run.lit.has(b.id)?'✦':'·',run.lit.has(b.id)?'#9d492d':'#857963',10);
    }
    for(const clue of clues) {
      if(detail(clue.x,clue.z)&&(!clue.requiresFire||run.puzzles.ritualCompleted)) mark(c,clue.x,clue.z,run.records.has(clue.id)?'✓':'?', '#80584c',12);
    }
  }
  for(const b of Object.values(WEALD.beacons)) {
    if(!brief&&!run.beacons[b.id].discovered) continue;
    mark(c,b.x,b.z,b.id+(b.id==='E2'&&run&&!run.beacons.E2.unlocked?' ×':''),b.id==='E1'||run?.beacons.E2.unlocked?'#2b7267':'#875b45',17);
  }
  if(route?.length>1){
    c.save();c.strokeStyle="#a3352d";c.lineWidth=3;c.setLineDash([3,3]);
    path(c,route.map(({x,z})=>[x,z]));c.stroke();c.restore();
  }
  if(player) {
    c.save();c.translate(X(player.x),Z(player.z));c.rotate(-player.heading+Math.PI);
    c.fillStyle='#9a342b';c.strokeStyle='#faebbf';c.lineWidth=2;
    c.beginPath();c.moveTo(0,-10);c.lineTo(7,7);c.lineTo(0,4);c.lineTo(-7,7);c.closePath();c.fill();c.stroke();c.restore();
  }
  rose(c);
  c.strokeStyle='#9b7d58';c.fillStyle='#775837';c.lineWidth=1;
  const rulerY=height-46, end=44+20*scale;
  c.beginPath();c.moveTo(44,rulerY);c.lineTo(end,rulerY);c.moveTo(44,rulerY-4);c.lineTo(44,rulerY+4);c.moveTo(end,rulerY-4);c.lineTo(end,rulerY+4);c.stroke();
  c.font='11px Georgia,serif';c.textAlign='left';c.fillText('20 m',end+8,rulerY+4);c.textAlign='left';c.fillText('10 m',99,484);
}

export function createAtlasInteraction(canvas,tooltip,zoomLabel,remove,changePin){
  const drawing=document.createElement('canvas');
  const pointers=new Map();
  let zoom=1,dx=0,dy=0,pin=null,marks=[],hover=null,dragged=false,pinch=null;
  const position=e=>{
    const bounds=canvas.getBoundingClientRect();
    return {x:(e.clientX-bounds.left)*canvas.width/bounds.width,y:(e.clientY-bounds.top)*canvas.height/bounds.height};
  };
  function paint(){
    const c=canvas.getContext('2d');
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);
    c.setTransform(zoom,0,0,zoom,dx,dy);c.drawImage(drawing,0,0);
    if(hover){
      c.strokeStyle='#cd963d';c.lineWidth=2/zoom;c.beginPath();c.arc(hover.x,hover.y,13/zoom,0,Math.PI*2);c.stroke();
    }
    if(pin){
      const [x,y]=atlasPoint(pin.x,pin.z);
      c.save();c.translate(x,y);c.scale(1/zoom,1/zoom);
      c.shadowColor='#46231b99';c.shadowBlur=4;c.shadowOffsetY=3;
      c.fillStyle='#8f312c';c.beginPath();c.moveTo(-4,-5);c.lineTo(0,3);c.lineTo(5,-6);c.fill();
      inkStamp(c,'pin_wolf_wax',0,-10,24);c.restore();
    }
  }
  function constrain(){
    dx=Math.min(0,Math.max(width*(1-zoom),dx));dy=Math.min(0,Math.max(height*(1-zoom),dy));
  }
  function setZoom(next,x=width/2,y=height/2){
    next=Math.max(1,Math.min(2.6,next));
    dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;zoom=next;
    constrain();zoomLabel.textContent=zoom.toFixed(1)+'×';tooltip.hidden=true;hover=null;paint();
  }
  function setPin(value,notify=true){pin=value;remove.hidden=!value;if(notify)changePin(value);paint();}
  function pinAt(p){
    const x=((p.x-dx)/zoom-width/2)/scale+mapCenter[0];
    const z=((p.y-dy)/zoom-height/2)/scale+mapCenter[1];
    if(x<MAP.minX||x>MAP.maxX||z<MAP.minZ||z>MAP.maxZ)return;
    setPin(pin&&Math.hypot(pin.x-x,pin.z-z)*scale*zoom<23?null:{x,z});
  }
  function hitTest(p){
    hover=null;
    let best=17;
    for(const mark of marks){
      const d=Math.hypot(p.x-(dx+zoom*mark.x),p.y-(dy+zoom*mark.y));
      if(d<best){best=d;hover=mark;}
    }
    tooltip.hidden=!hover;
    if(hover){
      tooltip.textContent=hover.text;
      const half=tooltip.offsetWidth/2+3;
      tooltip.style.left=Math.max(half,Math.min(canvas.clientWidth-half,p.x/width*canvas.clientWidth))+'px';
      tooltip.style.top=Math.max(tooltip.offsetHeight*1.15+3,p.y/height*canvas.clientHeight)+'px';
    }
    paint();
  }
  canvas.addEventListener('wheel',e=>{e.preventDefault();const p=position(e);setZoom(zoom*Math.exp(-e.deltaY*.0018),p.x,p.y);},{passive:false});
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();setPin(null);});
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const p=position(e);canvas.setPointerCapture(e.pointerId);
    if(!pointers.size)dragged=false;
    pointers.set(e.pointerId,{...p,origin:p});
    if(pointers.size===2){
      const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);dragged=true;
    }
  });
  canvas.addEventListener('pointermove',e=>{
    const p=position(e),prev=pointers.get(e.pointerId);
    if(!prev){if(!pointers.size)hitTest(p);return;}
    pointers.set(e.pointerId,{...p,origin:prev.origin});
    if(pointers.size===2){
      const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);
      if(pinch>0)setZoom(zoom*d/pinch,(a.x+b.x)/2,(a.y+b.y)/2);
      pinch=d;
    }else{
      dragged||=Math.hypot(p.x-prev.origin.x,p.y-prev.origin.y)>8;
      if(dragged){dx+=p.x-prev.x;dy+=p.y-prev.y;constrain();tooltip.hidden=true;hover=null;paint();}
    }
  });
  canvas.addEventListener('pointerup',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.delete(e.pointerId);pinch=null;
    if(!dragged&&!pointers.size)pinAt(position(e));
  });
  canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);pinch=null;dragged=true;});
  canvas.addEventListener('pointerleave',()=>{if(!pointers.size&&hover){hover=null;tooltip.hidden=true;paint();}});
  remove.onclick=()=>setPin(null);
  return {
    zoomBy:direction=>setZoom(zoom+direction*.26),
    reset(){zoom=1;dx=dy=0;setPin(null,false);setZoom(1);},
    update(run,player,explored){
      drawAtlas(drawing,{run,player,explored});
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      const visible=(x,z)=>explored.has(inkCell(x,z));
      marks=[];
      const add=(x,z,text,ox=0,oy=0)=>{const [px,py]=atlasPoint(x,z);marks.push({x:px+ox,y:py+oy,text});};
      for(const zone of landmarks)if(visible(zone.x,zone.z))add(zone.x,zone.z,zone.title+' · 已踏查',-17,3);
      for(const f of folds){
        if(!visible(f.x,f.z)&&!run.folds[f.id].settled)continue;
        const end=f.id==='A'&&run.puzzles.millFace==='flat_b'?puzzleNodes.millFlap.balcony:f.to;
        const state=run.folds[f.id];
        let note=state.settled?'已展开':state.state==='opening'?'展开中':'尚未展开';
        if(f.id==='A'){
          if(run.puzzles.refold)note='折页翻动中';
          else if(!run.puzzles.pinsBroken.has('pin-fold-A'))note='背面红骨栓未断';
          else if(run.puzzles.millFace==='flat_b')note='阁楼纸阶';
        }
        add((f.from[0]+end[0])/2,(f.from[1]+end[1])/2,f.id+' · '+f.title+' · '+note);
      }
      for(const fire of braziers)if(visible(fire.x,fire.z))add(fire.x,fire.z,fire.title+(run.lit.has(fire.id)?' · 已点燃':' · 未点燃'));
      for(const b of Object.values(run.beacons))if(b.discovered)add(b.x,b.z,b.title+(b.unlocked?' · 可撤离':' · 封印中'));
      if(hover)hover=marks.find(m=>m.x===hover.x&&m.y===hover.y)??null;
      if(hover)tooltip.textContent=hover.text;else tooltip.hidden=true;
      paint();
    },
  };
}

