import { bookVision } from './book-vision.js';
import { WEALD, gates, treeGrowth, millGap, villageArea } from './weald-map.js';

export const ARROW_TYPES=['ammo','ammo_fire','ammo_poison'];
export const ITEMS = {
  ammo: { id:'ammo', name:'普通箭矢', category:'supply', slots:1, value:10, buyPrice:10, buyCount:12, mark:'➶', useDesc:'基础命中伤害。按 1 切换。' },
  ammo_fire: { id:'ammo_fire', name:'火焰箭矢', category:'supply', slots:1, value:12, buyPrice:12, buyCount:8, mark:'✦', useDesc:'提高命中伤害。按 1 切换。' },
  ammo_poison: { id:'ammo_poison', name:'毒液箭矢', category:'supply', slots:1, value:14, buyPrice:14, buyCount:8, mark:'✧', useDesc:'命中施加可叠加的毒伤。按 1 切换。' },
  medpatch: { id:'medpatch', name:'燕子魔药', category:'supply', slots:1, value:10, buyPrice:15, buyCount:1, mark:'✚', useDesc:'Q 恢复 30 点生命' },
  scancoil: { id:'scancoil', name:'灵视熏香', category:'tool', slots:1, value:12, buyPrice:20, buyCount:1, mark:'☙', useDesc:'携带时调查耗时缩短 25%' },
  mineral: { id:'mineral', name:'腐林孽鬼爪', category:'loot', slots:1, value:10, mark:'⌁' },
  biosample: { id:'biosample', name:'发光毒蕈', category:'loot', slots:1, value:15, mark:'♠' },
  datachip: { id:'datachip', name:'女巫手札', category:'research', slots:1, value:25, mark:'✎' },
  alloy: { id:'alloy', name:'冷杉炼金密藏', category:'rare', slots:1, value:45, mark:'✧' },
  pureheart: {id:'pureheart',name:'净化的古树之心',category:'boss',slots:2,value:95,mark:'♥'},
  riftcore: { id:'riftcore', name:'古树之心', category:'boss', slots:2, value:60, mark:'♥' },
};

export const RESEARCH_PROJECTS = [
  { id:'pureLantern',name:'净化提灯 · 永久照亮范围 +1.5m',requireId:'pureheart',requireCount:1 },
  { id:'display', name:'封存古树之心', requireId:'riftcore', requireCount:1 },
];
export const LEVEL1 = WEALD;
export const getExtractionLevel = () => WEALD;
const activeSegments = (run) => run.solidSegments??run.level.solids;
const cellSize=8;
const segmentIndex=new WeakMap();
function nearbySegments(segments,ax,az,bx=ax,bz=az){
  let cells=segmentIndex.get(segments);
  if(!cells){
    cells=new Map();
    for(const seg of segments) {
      for(let x=Math.floor((Math.min(seg.ax,seg.bx)-seg.r-1)/cellSize);x<=Math.floor((Math.max(seg.ax,seg.bx)+seg.r+1)/cellSize);x++)
        for(let z=Math.floor((Math.min(seg.az,seg.bz)-seg.r-1)/cellSize);z<=Math.floor((Math.max(seg.az,seg.bz)+seg.r+1)/cellSize);z++){
          const key=x*256+z;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(seg);
        }
    }
    segmentIndex.set(segments,cells);
  }
  const minX=Math.floor(Math.min(ax,bx)/cellSize),maxX=Math.floor(Math.max(ax,bx)/cellSize);
  const minZ=Math.floor(Math.min(az,bz)/cellSize),maxZ=Math.floor(Math.max(az,bz)/cellSize);
  if(minX===maxX&&minZ===maxZ)return cells.get(minX*256+minZ)??[];
  const result=new Set();
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++)
    for(const seg of cells.get(x*256+z)??[])result.add(seg);
  return result;
}

function solidRadius(seg){
  if(seg.treeRank===undefined)return seg.r;
  const growth=treeGrowth(seg.treeRank);
  return growth>.22?seg.r*growth*bookVision.cardSlim/.82:0;
}
export function closestOnSegment(px, pz, seg) {
  const vx = seg.bx - seg.ax;
  const vz = seg.bz - seg.az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - seg.ax) * vx + (pz - seg.az) * vz) / lenSq)) : 0;
  return { x: seg.ax + vx * t, z: seg.az + vz * t };
}

function resolveCircleCollisions(point, radius, segs) {
  for (let pass = 0; pass < 2; pass++) {
    for (const seg of nearbySegments(segs,point.x,point.z)) {
      if (point.x < Math.min(seg.ax,seg.bx)-4 || point.x > Math.max(seg.ax,seg.bx)+4 ||
          point.z<Math.min(seg.az,seg.bz)-4 || point.z>Math.max(seg.az,seg.bz)+4) continue;
      const solid=solidRadius(seg);if(!solid)continue;
      const closest = closestOnSegment(point.x, point.z, seg);
      const dx = point.x - closest.x;
      const dz = point.z - closest.z;
      const minDist = solid + radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = (minDist - dist) / dist;
          point.x += dx * push;
          point.z += dz * push;
        } else {
          // 恰好重合时沿线段法线推出
          const nx = -(seg.bz - seg.az);
          const nz = seg.bx - seg.ax;
          const nLen = Math.hypot(nx, nz) || 1;
          point.x += (nx / nLen) * minDist;
          point.z += (nz / nLen) * minDist;
        }
      }
    }
  }
}

export function moveEntityWithCollisions(entity, vx, vz, dt, radius, run, useLowBridge = false) {
  const totalDist = Math.hypot(vx * dt, vz * dt);
  const steps = Math.max(1, Math.ceil(totalDist / 0.16));
  const dx = vx * dt / steps;
  const dz = vz * dt / steps;
  const segs = activeSegments(run);
  const navigation = run.level.navigation;
  const includeLow = useLowBridge && run.tide?.phase !== 'closed';
  const canStep = (fromX,fromZ) => {
    if(entity.type && villageArea(entity.x,entity.z))return false;
    if(entity.stance==='water' && millGap(entity.x,entity.z))return true;
    return navigation.canStand(entity.x,entity.z,radius,includeLow,run) &&
      (navigation.canTraverse?.(fromX,fromZ,entity.x,entity.z)??true);
  };

  for (let i = 0; i < steps; i++) {
    const { x, z } = entity;
    entity.x += dx;
    entity.z += dz;
    resolveCircleCollisions(entity, radius, segs);
    if (canStep(x,z)) continue;

    // Test each axis separately so the player slides along a deck edge instead of sticking to it.
    entity.x = x + dx;
    entity.z = z;
    resolveCircleCollisions(entity, radius, segs);
    if (!canStep(x,z)) {
      entity.x = x;
      entity.z = z;
    }
    const savedX = entity.x;
    const savedZ = entity.z;
    entity.z += dz;
    resolveCircleCollisions(entity, radius, segs);
    if (!canStep(savedX,savedZ)) {
      entity.x = savedX;
      entity.z = savedZ;
    }
  }
}

function segmentsDistanceSq(ax, az, bx, bz, cx, cz, dx, dz) {
  const uX = bx - ax;
  const uZ = bz - az;
  const vX = dx - cx;
  const vZ = dz - cz;
  const wX = ax - cx;
  const wZ = az - cz;
  const a = uX * uX + uZ * uZ;
  const b = uX * vX + uZ * vZ;
  const c = vX * vX + vZ * vZ;
  const d = uX * wX + uZ * wZ;
  const e = vX * wX + vZ * wZ;
  const D = a * c - b * b;
  let sc;
  let sN;
  let sD = D;
  let tc;
  let tN;
  let tD = D;

  if (D < 1e-7) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }
  if (tN < 0) {
    tN = 0;
    if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) sN = 0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }
  sc = Math.abs(sN) < 1e-7 ? 0 : sN / sD;
  tc = Math.abs(tN) < 1e-7 ? 0 : tN / tD;
  const dPx = wX + sc * uX - tc * vX;
  const dPz = wZ + sc * uZ - tc * vZ;
  return dPx * dPx + dPz * dPz;
}

export function shotObstacle(x0, y0, z0, x1, y1, z1, run) {
  const segs = activeSegments(run);
  const closedGate = !run.folds.B.settled && segmentsDistanceSq(x0,z0,x1,z1,gates.B.ax,gates.B.az,gates.B.bx,gates.B.bz)<.12;
  if (closedGate) return 'wood';
  const midY = (y0 + y1) * 0.5;
  for (const seg of nearbySegments(segs,x0,z0,x1,z1)) {
    if (Math.min(x0,x1)>Math.max(seg.ax,seg.bx)+seg.r+.1||Math.max(x0,x1)<Math.min(seg.ax,seg.bx)-seg.r-.1) continue;
    const radius=solidRadius(seg);if(!radius)continue;
    const baseY = run.level.heightAt((seg.ax + seg.bx) * 0.5, (seg.az + seg.bz) * 0.5);
    if (midY > baseY + seg.height*(seg.treeRank===undefined?1:bookVision.treeHeightScale*treeGrowth(seg.treeRank)) + 0.15) continue;
    const distSq = segmentsDistanceSq(x0, z0, x1, z1, seg.ax, seg.az, seg.bx, seg.bz);
    if (distSq <= (radius + 0.08) ** 2) return seg.treeRank===undefined ? 'stone' : 'wood';
  }
  return null;
}

export function isSegmentBlocked(x0,y0,z0,x1,y1,z1,run) {
  return Boolean(shotObstacle(x0,y0,z0,x1,y1,z1,run));
}

export function hasLineOfSight(x0, z0, x1, z1, run) {
  if (Math.hypot(x0-x1,z0-z1)>15) return false;
  if (!run.folds.B.settled && segmentsDistanceSq(x0,z0,x1,z1,gates.B.ax,gates.B.az,gates.B.bx,gates.B.bz)<.12) return false;
  const segs = activeSegments(run);
  for (const seg of nearbySegments(segs,x0,z0,x1,z1)) {
    if(seg.cover)continue;
    const distSq = segmentsDistanceSq(x0, z0, x1, z1, seg.ax, seg.az, seg.bx, seg.bz);
    const radius=solidRadius(seg);
    if(radius&&distSq<=(radius+.05)**2)return false;
  }
  return true;
}

export function itemEntry(id, count = 1, uid = '') {
  const spec = ITEMS[id];
  return {
    uid: uid || `${id}_${Math.random().toString(36).slice(2, 9)}`,
    id,
    count,
    slots: spec.slots,
  };
}

const pick = (list,rng) => list[Math.floor(rng()*list.length)];

export function buildContainers(rng, level = LEVEL1) {
  let sequence = 1;
  return level.containers.map(({ positions, contents, ...spec }) => ({
    ...spec, ...pick(positions,rng), scanned:false,
    items:contents.map(([id,count])=>itemEntry(id,ARROW_TYPES.includes(id)
      ?Math.max(1,Math.round(count*bookVision.arrowLootMultiplier)):count,`c_${sequence++}`)),
  }));
}

export function buildPatrols(rng, level = LEVEL1) {
  const deploy=squads=>squads.flatMap(squad=>{
    if(!squad.members){
      const {types,...member}=squad;
      return {...member,type:member.type??pick(types,rng),squad:squad.id,encounter:squad.id};
    }
    return squad.members.map(member=>({
      ...member,region:squad.region,squad:squad.id,encounter:squad.id.replace(/[ab]$/,''),
    }));
  });
  return {initial:deploy(level.patrols),reserves:deploy(level.reserves)};
}
