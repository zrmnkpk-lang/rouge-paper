import {bookVision,inVision} from './book-vision.js';
import {createPuzzles, accessibleCache, openCover, severRoot, lightBrazier, updateFires} from './weald-puzzles.js';
import { ENEMIES, enemyRevision } from './monster-data.js';
import {advancePoison} from './crossbow.js';
import { HERO_HIT_SECONDS, ENEMY_HIT_SECONDS, takeHit } from '../render/combat-feedback.js';
import { braziers, clues, folds, puzzleNodes, sites, targetAvailable, villageArea } from './weald-map.js';
import { LEVEL_STORY } from './level-story.js';
import {
  ITEMS,
  ARROW_TYPES,
  LEVEL1,
  buildContainers,
  buildPatrols,
  hasLineOfSight,
  isSegmentBlocked,
  itemEntry,
  moveEntityWithCollisions,
} from './extraction-data.js';
import {
  addEntryToBag,
  bagTotalValue,
  cloneBag,
  consumeOneMedpatch,
  removeFromBagByUid,
  swapIntoBag,
} from './hunter-storage.js';

const TAU = Math.PI * 2;
const SPEED = { walk: 5.4, sprint: 8.8, dash: 19.0 };
export const PLAYER_RADIUS = 0.34;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeEnemyFromSpec(spec, rng, isReserve = false) {
  const base = ENEMIES[spec.type];
  const wp = spec.waypoints[0];
  return {
    id: spec.id,
    region: spec.region,
    squad:spec.squad, encounter:spec.encounter,
    stance:spec.stance, concealed:['ambush','water','sleep'].includes(spec.stance),
    type: spec.type,
    x: wp.x,
    z: wp.z,
    homeX: wp.x,
    homeZ: wp.z,
    waypoints: spec.waypoints.map((p) => ({ ...p })),
    wpIndex: spec.waypoints.length > 1 ? 1 : 0,
    patrolDir:1,
    leashRadius: spec.leashRadius || 18,
    hp: base.hp,
    maxHp: base.hp,
    radius: base.radius*base.scale,
    elevation: base.height*base.scale,
    hitUntil: 0,
    heading: Math.atan2((spec.waypoints[1]?.x ?? wp.x) - wp.x, (spec.waypoints[1]?.z ?? wp.z) - wp.z),
    aiState: isReserve ? 'dormant' : 'patrol',
    active: !isReserve,
    isReserve,
    action: 'approach',
    readyAt: 0,
    until: 0,
    dx: 0,
    dz: 1,
    stage: 1,
    pattern: 0,
    investigateX: wp.x,
    investigateZ: wp.z,
    investigateUntil: 0,
    lostSightTimer: 0,
    dropped: false,
    returnTrail: [],
    seedRoll: rng(),
  };
}

function makeBossEnemy(b) {
  const base = ENEMIES.boss;
  return {
    id: 'boss-riftcore',
    region: 'B',
    type: 'boss',
    x: b.x,
    z: b.z,
    homeX: b.x,
    homeZ: b.z,
    waypoints: [{ x: b.x, z: b.z }],
    leashRadius: b.resetRadius*base.territoryScale,
    hp: base.hp,
    maxHp: base.hp,
    radius: base.radius*base.scale,
    elevation: base.height*base.scale,
    hitUntil: 0,
    heading: 0,
    aiState: 'dormant',
    active: true,
    isBoss: true,
    fullHp:base.hp,
    action: 'approach',
    readyAt: 0,
    until: 0,
    dx: 0,
    dz: 1,
    stage: 1,
    pattern: 0,
    blast: null,
    blastFlashUntil: 0,
    dropped: false,
  };
}

export function createExtractionRun(seed, initialBag = [], runId = 'run_local', options = {}) {
  const level = options.level ?? LEVEL1;
  const rng = makeRng(seed);
  const { initial, reserves } = buildPatrols(rng, level);
  const enemies = [
    ...initial.map((spec) => makeEnemyFromSpec(spec, rng, false)),
    ...reserves.map((spec) => makeEnemyFromSpec(spec, rng, true)),
  ];
  if (level.anchors.B) enemies.push(makeBossEnemy(level.anchors.B));

  const bag = cloneBag(initialBag);
  if (!bag.some((item) => ARROW_TYPES.includes(item.id) && item.count > 0)) {
    addEntryToBag(bag, itemEntry('ammo', 10, 'default_ammo'));
  }
  const hasScanCoil = bag.some((item) => item.id === 'scancoil');

  const run = {
    mode: 'extraction',
    level,
    transmission: LEVEL_STORY[level.id]?.landing ?? '',
    runId,
    seed,
    rng,
    phase: 'active', // 'active' | 'extracted' | 'defeat'
    outcome: null, // 'extracted' | 'death' | 'timeout' | 'abandoned'
    endReason: '',
    elapsed: 0,
    duration: options.duration ?? level.duration,
    escalateAt: options.escalateAt ?? level.escalateAt,
    escalated: false,

    hp: 100,
    maxHp: 100,
    stamina: bookVision.staminaMax,
    maxStamina: bookVision.staminaMax,
    sprintExhausted: false,
    hitUntil: 0,
    hurtGuardUntil:0, lastCombatAt:0, healedAt:-Infinity,
    damagedThisFrame: false,
    dashUntil: 0,
    rollStartedAt: -1,
    dashSpeed: SPEED.dash,
    dashX: 0,
    dashZ: 0,
    staggerUntil: 0,

    bag,
    hasScanCoil,
    scanMultiplier: hasScanCoil ? 0.75 : 1.0,

    containers: buildContainers(rng, level),
    groundDrops: [],
    openContainerId: null, // 当前打开的容器或 'ground:<id>'

    folds: Object.fromEntries(folds.map((fold) => [fold.id, {
      ...fold, state:'closed', settled:false, progress:0, openAt:0,
    }])),
    puzzles:createPuzzles(),solidSegments:[...level.solids,puzzleNodes.breakableWall],
    lit: new Set(),
    records: new Set(),
    tide: { phase:'dry', remaining:level.tide.warningAt, toClose:level.tide.closeAt },
    beacons: {
      E1: { ...level.beacons.E1, unlocked: true, discovered: true },
      E2: { ...level.beacons.E2, unlocked: false, discovered: false },
    },

    sightUntil: 0,
    scan: null, // { kind, id, title, x, z, range, elapsed, duration }
    evac: null, // { beaconId, title, x, z, radius, waitSeconds, remaining }
    enemies,
    hostile: [],
    noiseRings: [],
    kills: 0,
    beastKills: {},
    bossKilled: false,
    wasChased: false,

    notices: [],
    events: [],
    orbSerial: 0,
    settledCallbackFired: false,
  };

  return run;
}

export function pushNotice(run, text, seconds = 2.6) {
  run.notices.push({ text, until: run.elapsed + seconds });
}

function enemyEvent(run, enemy, action, time, extra) {
  run.events.push({type:'enemy_'+action,actorId:enemy.id,enemyType:enemy.type,enemy,
    x:enemy.x,z:enemy.z,time,...extra});
}

function revealEnemy(run, enemy, time) {
  if (enemy.concealed && enemy.type==='skitter') enemyEvent(run,enemy,'ambush',time);
  enemy.concealed=false;
}

function addNoiseRing(run, x, z, radius, time, color = 0xffc68a) {
  run.noiseRings.push({ x, z, radius, startedAt: time, life: 0.95, color });
}

export function emitNoise(run, x, z, radius, time, options = {}) {
  if (radius <= 0) return 0;
  if (!options.silentVisual) addNoiseRing(run, x, z, radius, time, options.color);
  let alerted = 0;
  for (const enemy of run.enemies) {
    if (!enemy.active || enemy.hp <= 0 || enemy.isBoss) continue;
    if (options.regionFilter && enemy.region !== options.regionFilter) continue;
    const d = Math.hypot(enemy.x - x, enemy.z - z);
    if (d <= radius*ENEMIES[enemy.type].hearing) {
      revealEnemy(run,enemy,time);
      if (enemy.aiState === 'patrol' || enemy.aiState === 'return') {
        if (run.level.navigation && enemy.aiState === 'patrol') enemy.returnTrail = [{ x: enemy.x, z: enemy.z }];
        enemy.aiState = 'investigate';
        alerted += 1;
      }
      if (enemy.aiState === 'investigate') {
        enemy.investigateX = x;
        enemy.investigateZ = z;
        enemy.investigateUntil = time + (options.duration??5.5);
      }
    }
  }
  return alerted;
}

const ROLL_SECONDS=.5;
const DODGE_GUARD_SECONDS=.21;

export function extractionMovement(run, walk, sprinting, time) {
  if (!run || run.phase !== 'active' || traversalLocked(run, time)) return { x: 0, z: 0 };
  if (isRolling(run,time)) {
    const progress=(time-run.rollStartedAt)/ROLL_SECONDS;
    const speed=run.dashSpeed*DODGE_GUARD_SECONDS/ROLL_SECONDS*(.4+1.2*Math.sin(Math.PI*progress)**2);
    return { x: run.dashX*speed, z: run.dashZ*speed };
  }
  const len = Math.hypot(walk.x, walk.z);
  if (!len) return { x: 0, z: 0 };
  const spd = (sprinting ? SPEED.sprint : SPEED.walk) * bookVision.moveSpeedScale;
  return { x: (walk.x / len) * spd, z: (walk.z / len) * spd };
}

export function traversalLocked(run, time) {
  return time < run.staggerUntil;
}

export function hasStamina(run, cost) {
  return run.stamina + 1e-8 >= cost;
}

export function spendStamina(run, cost) {
  if (!hasStamina(run, cost)) return false;
  run.stamina = Math.max(0, run.stamina - cost);
  return true;
}

export function isRolling(run, time) {
  return time + 1e-8 < run.dashUntil;
}

export function startExtractionDash(run, player, move, time) {
  if (!run || run.phase !== 'active' || traversalLocked(run, time) || isRolling(run,time)) return false;
  if (!spendStamina(run,bookVision.rollStaminaCost)) return false;
  const mag = Math.hypot(move.x, move.z);
  run.dashX = mag ? move.x / mag : Math.sin(player.heading);
  run.dashZ = mag ? move.z / mag : Math.cos(player.heading);
  run.rollStartedAt = time;
  run.dashUntil = time + ROLL_SECONDS;
  run.events.push({type:'sound',cue:'hero_roll',time,duration:ROLL_SECONDS});
  if (run.scan) {
    run.scan = null;
    pushNotice(run, '闪避动作中断了调查。', 2.0);
  }
  return true;
}

export function useMedpatch(run, time) {
  if (!run || run.phase !== 'active') return { ok: false };
  if (run.hp >= run.maxHp) {
    pushNotice(run, '生命值已满，无需使用燕子魔药。', 1.8);
    return { ok: false, reason: '生命已满' };
  }
  if (!consumeOneMedpatch(run.bag)) {
    pushNotice(run, '背包中没有燕子魔药。', 1.8);
    return { ok: false, reason: '无燕子魔药' };
  }
  run.hp = Math.min(run.maxHp, run.hp + 30);
  run.healedAt=time;
  run.hpFrom=run.hp;
  run.lastCombatAt=time;
  run.events.push({ type: 'heal', amount: 30, time });
  pushNotice(run, '使用燕子魔药，恢复 30 点生命。', 2.0);
  return { ok: true, hp: run.hp };
}

export function selectInteractable(run, player) {
  if (!run || run.phase !== 'active') return null;
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  const candidates = [];

  // 1. 撤离信标
  for (const beacon of Object.values(run.beacons)) {
    const dist = Math.hypot(beacon.x - player.x, beacon.z - player.z);
    if (dist <= beacon.radius) {
      const active = run.evac?.beaconId === beacon.id;
      candidates.push({
        kind: 'beacon',
        id: beacon.id,
        title: beacon.title,
        x: beacon.x,
        z: beacon.z,
        range: beacon.radius,
        dist,
        actionLabel: !beacon.unlocked ? '石门封印 · 点亮女巫石环的三座火盆' : active ? `撤离倒计时 ${run.evac.remaining.toFixed(1)} 秒` : `${beacon.title} · 撤离 ${beacon.waitSeconds} 秒`,
        requiresWait: false,
        disabled: active || !beacon.unlocked,
      });
    }
  }

  const addRitual = (target, kind, verb) => {
    const dist = Math.hypot(target.x-player.x,target.z-player.z);
    if (dist > target.range) return;
    candidates.push({ ...target, kind, dist, duration: target.scanTime * run.scanMultiplier,
      actionLabel: verb + target.title, requiresWait:true });
  };
  for (const fold of Object.values(run.folds)) {
    if(fold.id==='A'&&!run.puzzles.pinsBroken.has('pin-fold-A')){
      addRitual(fold,'pinned','背面红骨栓卡死 · 从侧岸射断 ');
      continue;
    }
    if (fold.state === 'closed' && (!fold.requiresBoss || run.bossKilled)) addRitual(fold,'fold','展开 ');
  }
  if(run.folds.A.settled&&!run.puzzles.refold)
    addRitual({...puzzleNodes.millFlap.lever,title:run.puzzles.millFace==='flat_b'?'纸阶翻回河桥':'反折河桥 · 登磨坊阁楼'},'refold','翻页 ');
  const {standSpot,holdSeconds,id,title}=puzzleNodes.totemAlignment;
  if(!run.puzzles.totemUnlocked)addRitual({...standSpot,range:standSpot.tolerance,scanTime:holdSeconds,id,title},'totem','举灯 ');
  if(!run.puzzles.sheltersOpen.has('fire-1')&&player.z<puzzleNodes.shootTargets.find(t=>t.id==='pin-canopy-2').z)
    addRitual(puzzleNodes.canopyLever,'cover','撑起 ');
  for(const root of puzzleNodes.altarRoots)if(targetAvailable(root,run))addRitual(root,'root','切断 ');
  for (const brazier of braziers) {
    if(!run.lit.has(brazier.id)||(brazier.id==='fire-1'&&run.puzzles.sheltersOpen.size&&!run.puzzles.halfTuned&&run.lit.has('fire-0'))||(brazier.id==='fire-2'&&run.puzzles.retryCenter&&!run.puzzles.ritualCompleted))
      addRitual({...brazier,title:['新月 · 药庐廊檐','半月 · 折纸斜篷','蚀月 · 石环阵心'][braziers.indexOf(brazier)]},'brazier','点燃 ');
  }
  for (const clue of clues) {
    if (!run.records.has(clue.id) && (!clue.requiresFire || run.puzzles.ritualCompleted)) {
      addRitual(clue,'clue','调查 ');
    }
  }

  // 4. 容器（未调查需调查；已调查可立即打开/收起搜刮面板）
  for (const c of run.containers) {
    if(!accessibleCache(c,run))continue;
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (dist <= 2.75) {
      const scanSec = +((c.kind === 'relic' ? c.scanTime * run.scanMultiplier : c.scanTime)).toFixed(2);
      candidates.push({
        kind: c.scanned ? 'container-open' : 'container-scan',
        id: c.id,
        title: c.title,
        x: c.x,
        z: c.z,
        range: 2.75,
        dist,
        duration: scanSec,
        actionLabel: c.scanned
          ? (run.openContainerId === c.id ? `收起 ${c.title}` : `打开 ${c.title}（${c.items.length} 件）`)
          : `调查 ${c.title}（${scanSec} 秒 · 移动或受击中断）`,
        requiresWait: !c.scanned,
        container: c,
      });
    }
  }

  // 5. 地面掉落物（包括首领掉落的古树之心）
  for (const drop of run.groundDrops) {
    if (drop.items.length === 0) continue;
    const dist = Math.hypot(drop.x - player.x, drop.z - player.z);
    if (dist <= 2.4) {
      const first = drop.items[0];
      const spec = ITEMS[first.id];
      candidates.push({
        kind: 'drop',
        id: drop.id,
        title: drop.title || spec.name,
        x: drop.x,
        z: drop.z,
        range: 2.4,
        dist,
        actionLabel: `拾取 ${spec.name}${first.count > 1 ? ` ×${first.count}` : ''}（占 ${spec.slots} 格）`,
        requiresWait: false,
        drop,
      });
    }
  }

  if (!candidates.length) return null;

  // 多目标重叠时，优先面对方向上的可交互目标
  candidates.sort((a, b) => {
    const score = (c) => {
      const len = Math.max(0.001, c.dist);
      const dot = ((c.x - player.x) / len) * fx + ((c.z - player.z) / len) * fz;
      return c.dist - dot * 1.35;
    };
    const rank=c=>c.kind==='beacon'?0:c.kind==='totem'?1:['root','cover','fold','refold'].includes(c.kind)?2:3;
    return rank(a)-rank(b)||score(a)-score(b);
  });
  return candidates[0];
}

export function interact(run, player, blaster, time) {
  if (!run || run.phase !== 'active' || traversalLocked(run, time)) return { ok: false };
  if (run.scan) return { ok: false, reason: '调查进行中' };
  const target = selectInteractable(run, player);
  if (!target) {
    run.sightUntil = time + 3.5;
    run.events.push({type:'sound',cue:'hero_cast_sight',time});
    pushNotice(run, '举起灵视提灯，追循发亮的鹿蹄印。', 2.4);
    return { ok: true, tracking:true };
  }
  if(target.kind==='pinned'){
    run.puzzles.tugAt=time;pushNotice(run,'纸页背面被红骨栓卡住了。退到侧岸，从桥侧射击。');return {ok:false};
  }
  if (target.disabled) return { ok: false };

  if (target.kind === 'beacon') {
    const beacon = run.beacons[target.id];
    run.evac = {
      beaconId: beacon.id,
      title: beacon.title,
      x: beacon.x,
      z: beacon.z,
      radius: beacon.radius,
      waitSeconds: beacon.waitSeconds,
      remaining: beacon.waitSeconds,
    };
    run.openContainerId = null;
    if (beacon.noiseRadius) {
      emitNoise(run, beacon.x, beacon.z, beacon.noiseRadius, time, { color:0x62c3b7 });
    }
    pushNotice(run, `守在「${beacon.title}」范围内 ${beacon.waitSeconds} 秒。`, 2.8);
    return { ok: true, startedEvac: beacon.id };
  }

  if (target.kind === 'container-open') {
    run.openContainerId = run.openContainerId === target.id ? null : target.id;
    return { ok: true, opened: run.openContainerId };
  }

  if (target.kind === 'drop') {
    const drop = target.drop;
    if (drop.items.length === 1) {
      const entry = drop.items[0];
      const added = addEntryToBag(run.bag, entry);
      if (added.ok) {
        drop.items.shift();
        run.groundDrops = run.groundDrops.filter((d) => d.items.length > 0);
        if (run.openContainerId === drop.id) run.openContainerId = null;
        pushNotice(run, `已拾取 ${ITEMS[entry.id].name}。`, 1.8);
        return { ok: true, picked: entry.id };
      }
    }
    // 背包已满或空间不足，打开拾取/换物面板
    run.openContainerId = run.openContainerId === drop.id ? null : drop.id;
    return { ok: true, opened: run.openContainerId };
  }

  // 需读条的调查动作（容器、机关、火盆、线索）
  run.openContainerId = null;
  run.scan = {
    kind: target.kind,
    id: target.id,
    title: target.title,
    x: target.x,
    z: target.z,
    range: target.range,
    elapsed: 0,
    duration: target.kind==='totem'?puzzleNodes.totemAlignment.holdSeconds:target.duration,
  };
  return { ok: true, scanning: target.id };
}

function getLootSource(run, sourceId) {
  if (!sourceId) return null;
  const c = run.containers.find((item) => item.id === sourceId);
  if (c) return { type: 'container', source: c };
  const d = run.groundDrops.find((item) => item.id === sourceId);
  if (d) return { type: 'drop', source: d };
  return null;
}

export function closeLootPanel(run) {
  run.openContainerId = null;
}

export function lootContainerItem(run, player, sourceId, itemUid) {
  if (!run || run.phase !== 'active') return { ok: false, reason: '行动已结束' };
  const found = getLootSource(run, sourceId);
  if (!found || (found.type === 'container' && !found.source.scanned)) return { ok: false, reason: '目标不存在' };
  const { type, source } = found;
  if (Math.hypot(source.x - player.x, source.z - player.z) > 3.1) {
    return { ok: false, reason: '距离过远，无法拿取' };
  }
  const idx = source.items.findIndex((item) => item.uid === itemUid);
  if (idx < 0) return { ok: false, reason: '物品已被拿走' };
  const entry = source.items[idx];
  const res = addEntryToBag(run.bag, entry);
  if (res.ok) {
    source.items.splice(idx, 1);
    if (type === 'drop' && source.items.length === 0) {
      run.groundDrops = run.groundDrops.filter((d) => d.id !== source.id);
      if (run.openContainerId === source.id) run.openContainerId = null;
    }
    return { ok: true, pickedAll: true, added:res.added };
  }
  return {
    ok: res.added>0,
    needSwap: true,
    added:res.added,
    reason: res.added>0?`已叠放 ${res.added} 件，点击行囊中的物品换取剩余部分。`:'行囊空间不足，点击其中一件物品替换。',
  };
}

export function swapContainerItem(run, player, sourceId, itemUid, removeUids) {
  if (!run || run.phase !== 'active') return { ok: false, reason: '行动已结束' };
  const found = getLootSource(run, sourceId);
  if (!found || (found.type === 'container' && !found.source.scanned)) return { ok: false, reason: '目标不存在' };
  const { type, source } = found;
  if (Math.hypot(source.x - player.x, source.z - player.z) > 3.1) {
    return { ok: false, reason: '距离过远' };
  }
  const idx = source.items.findIndex((item) => item.uid === itemUid);
  if (idx < 0) return { ok: false, reason: '物品不存在' };
  const incoming = source.items[idx];
  const res = swapIntoBag(run.bag, incoming, removeUids);
  if (!res.ok) return res;

  if (incoming.count <= 0) source.items.splice(idx, 1);
  // 换出的物品留在原容器或原地面掉落点
  for (const displaced of res.displaced) {
    source.items.push(displaced);
  }
  if (type === 'drop' && source.items.length === 0) {
    run.groundDrops = run.groundDrops.filter((d) => d.id !== source.id);
  }
  return { ok: true, displaced: res.displaced };
}

export function dropBagItem(run, player, uid) {
  if (!run || run.phase !== 'active') return { ok: false };
  const removed = removeFromBagByUid(run.bag, uid);
  if (!removed) return { ok: false };
  const drop = {
    id: `drop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: '丢弃物资',
    x: player.x + Math.sin(player.heading) * 0.65,
    z: player.z + Math.cos(player.heading) * 0.65,
    items: [removed],
  };
  if (run.level.navigation && !run.level.navigation.canStand(drop.x, drop.z, 0.15, run.tide?.phase !== 'closed', run)) {
    drop.x = player.x;
    drop.z = player.z;
  }
  run.groundDrops.push(drop);
  pushNotice(run, `已将 ${ITEMS[removed.id].name} 丢弃在地面。`, 1.8);
  return { ok: true, drop };
}

export function abandonRun(run) {
  if (!run || run.phase !== 'active') return false;
  run.phase = 'defeat';
  run.outcome = 'abandoned';
  run.endReason = '主动放弃本次行动';
  run.scan = null;
  run.evac = null;
  run.openContainerId = null;
  run.hostile = [];
  return true;
}

function finishScan(run, player, time) {
  const scan = run.scan;
  run.scan = null;
  if (!scan) return;

  if(scan.kind==='refold'){
    const p=run.puzzles;p.refold={from:p.millFace,to:p.millFace==='flat_b'?'flat_a':'flat_b',at:time};
    emitNoise(run,...puzzleNodes.millFlap.hinge,12,time);
  }else if(scan.kind==='totem'){
    run.puzzles.totemUnlocked=true;run.puzzles.doorAt=time;pushNotice(run,'鹿角与蚀月相合，树皮折门开启。');
  }else if(scan.kind==='cover'){openCover(run,time);pushNotice(run,'半月火盆的油纸篷已展开。');
  }else if(scan.kind==='root'){severRoot(run,scan.id);pushNotice(run,'腐根断裂，鹿首精失去部分生命上限。');
  }else if (scan.kind === 'container-scan') {
    const c = run.containers.find((item) => item.id === scan.id);
    if (c) {
      c.scanned = true;
      c.discovered = true;
      run.openContainerId = c.id;
      pushNotice(run, `${c.title} 调查完成，可拿取物资。`, 2.2);
    }
  } else if (scan.kind === 'fold') {
    const fold = run.folds[scan.id];
    fold.state = 'opening';
    fold.openAt = time + fold.settleTime;
    emitNoise(run, fold.x, fold.z, fold.noiseRadius, time);
    pushNotice(run, `${fold.title}正在展开。`, 2);
  } else if (scan.kind === 'brazier') {
    lightBrazier(run,scan.id,time,pushNotice);
  } else if (scan.kind === 'clue') {
    const clue = clues.find(({id}) => id === scan.id);
    run.records.add(clue.id);
    run.transmission = clue.note;
    if (clue.id === 'witch') {
      const entry = itemEntry('datachip');
      if (!addEntryToBag(run.bag,entry).ok) {
        run.groundDrops.push({ id:'witch-book', title:clue.title, x:clue.x,z:clue.z,items:[entry] });
      }
    }
    pushNotice(run, `抄录「${clue.title}」`, 2.4);
  }
}

function updateTide(run, player, time) {
  const spec = run.level.tide;
  const tide = run.tide;
  const cycle = run.elapsed % spec.period;
  const phase = cycle < spec.warningAt ? 'dry' : cycle < spec.closeAt ? 'warning' : 'closed';
  tide.remaining = (phase === 'dry' ? spec.warningAt : phase === 'warning' ? spec.closeAt : spec.period) - cycle;
  tide.toClose = phase === 'closed' ? 0 : spec.closeAt - cycle;
  if (phase === tide.phase) return;
  tide.phase = phase;

  const west = Math.hypot(player.x - spec.west.x, player.z - spec.west.z);
  const east = Math.hypot(player.x - spec.east.x, player.z - spec.east.z);
  const nav = run.level.navigation;
  const exposed = (nav.onTideDeck?.(player.x, player.z) ?? true) &&
    !nav.canStand(player.x, player.z, 0, false, run);
  if (phase === 'closed' && exposed) {
    const refuge = west <= east ? spec.west : spec.east;
    player.x = refuge.x;
    player.z = refuge.z;
    player.speed = 0;
    run.scan = null;
    run.dashUntil = time;
    run.staggerUntil = time + 0.6;
    pushNotice(run, '腐水没过踏石，水流把你推回了岸边。', 3.0);
    return;
  }

  if (Math.min(west, east) < 18 || exposed) {
    const message = phase === 'warning' ? '河雾翻涌，十二秒后淹没芦苇滩。书页桥仍可通行。' :
      phase === 'closed' ? '芦苇滩已被腐水淹没，可走书页桥。' : '腐水退下，芦苇滩重新露出踏石。';
    pushNotice(run, message, 3.0);
  }
}

function applyPlayerDamage(run, amount, time, kind='melee') {
  const dodgeGuard=time<run.dashUntil && time-run.rollStartedAt<DODGE_GUARD_SECONDS;
  if (amount <= 0 || time < run.hurtGuardUntil || dodgeGuard || run.phase !== 'active') return false;
  takeHit(run,amount,time,HERO_HIT_SECONDS);
  run.hurtGuardUntil=time+.64;
  run.lastCombatAt=time;
  run.damagedThisFrame = true;
  run.events.push({type:'hero_hurt',kind,amount,time});
  if (run.scan) {
    run.scan = null;
    pushNotice(run, '受到攻击，提灯调查已中断！', 2.0);
  }
  return true;
}

function fireOrb(run, enemy, angle, speed, damage, player, radius, kind, time) {
  const dx = Math.sin(angle);
  const dz = Math.cos(angle);
  const y=run.level.heightAt(enemy.x,enemy.z,run)+(enemy.type==='prism'?1.32:.95)*ENEMIES[enemy.type].scale;
  const distance=Math.max(1,Math.hypot(player.x-enemy.x,player.z-enemy.z));
  const orb={
    id:++run.orbSerial,kind,ownerId:enemy.id,
    x: enemy.x + dx * 0.36,
    z: enemy.z + dz * 0.36,
    y,dy:(run.level.heightAt(player.x,player.z,run)+.85*bookVision.heroScale-y)/distance,
    dx,
    dz,
    speed,
    damage,
    radius,
    age: 0,
    life: ENEMIES[enemy.type].orbLife,
  };
  run.hostile.push(orb);
  run.events.push({type:'orb_fire',orb,time});
}

function updateWarning(enemy,spec){
  const phase=enemy.stage===2;
  let duration=spec.windup*(phase ? spec.phaseWindup : 1);
  if(enemy.blast){
    enemy.blast.r=phase?spec.enragedBlastRadius:spec.blastRadius;
    duration+=spec.blastExtraWindup;
  }
  enemy.until=enemy.warningAt+duration*bookVision.windupScale;
}

// Apply physical changes to existing enemies as well as reinforcements.
// Preserve damage already sustained and the altar's severed-root penalty.
export function syncEnemyTuning(run){
  if(run.enemyRevision===enemyRevision && run.windupScale===bookVision.windupScale)return;
  for(const e of run.enemies){
    const def=ENEMIES[e.type];
    e.radius=def.radius*def.scale;e.elevation=def.height*def.scale;
    const maxHp=def.hp*(e.isBoss ? 1-.15*run.puzzles.severedRoots.size : 1);
    if(e.maxHp!==maxHp){
      const ratio=maxHp/e.maxHp;
      e.hp*=ratio;
      if(Number.isFinite(e.hpFrom))e.hpFrom*=ratio;
      e.maxHp=maxHp;
    }
    if(e.isBoss){e.fullHp=def.hp;e.leashRadius=run.level.anchors.B.resetRadius*def.territoryScale;}
    if(e.action==='warning'&&Number.isFinite(e.warningAt))updateWarning(e,def);
  }
  run.enemyRevision=enemyRevision;run.windupScale=bookVision.windupScale;
}
function startWindup(run, enemy, player, time) {
  const spec = ENEMIES[enemy.type];
  enemy.action = 'warning';
  enemy.warningAt=time;
  enemy.dx = Math.sin(enemy.heading);
  enemy.dz = Math.cos(enemy.heading);
  if (enemy.type === 'boss') {
    enemy.blast=null;enemy.blastFlashUntil=0;
    enemy.pattern += 1;
    if (enemy.pattern % 3 === 0) {
      enemy.blast = { x: player.x, z: player.z };
    }
  }
  updateWarning(enemy,spec);
  enemyEvent(run,enemy,'windup',time,{duration:enemy.until-time,blast:enemy.blast});
}

function releaseAttack(run, enemy, player, time) {
  const spec = ENEMIES[enemy.type];
  const attack = Math.atan2(enemy.dx, enemy.dz);
  enemy.action = 'recover';
  enemyEvent(run,enemy,'attack',time,{blast:enemy.blast});
  enemy.readyAt = time + (enemy.stage === 2 ? spec.phaseCooldown : spec.cooldown);
  enemy.until = time + spec.recovery;
  if (enemy.type === 'skitter' || enemy.type === 'barghest' || enemy.type === 'shell') {
    enemy.action = 'charge';
    enemy.chargeAt = time;
    enemy.until = time + spec.chargeTime;
  } else if (enemy.type === 'prism') {
    fireOrb(run, enemy, attack, spec.orbSpeed, spec.damage, player,spec.orbRadius,'prism',time);
  } else if (enemy.blast) {
    const blast = enemy.blast;
    if (Math.hypot(player.x - blast.x, player.z - blast.z) < blast.r) {
      applyPlayerDamage(run, spec.damage + spec.blastBonus, time, 'magic');
    }
    enemy.blastFlashUntil = time + 0.26;
  } else if (enemy.pattern % 3 === 1) {
    const count = enemy.stage === 2 ? spec.phaseRadialCount : spec.radialCount;
    for (let i = 0; i < count; i++) fireOrb(run, enemy, attack + (i * TAU) / count, spec.orbSpeed, spec.damage, player,spec.orbRadius,'boss_radial',time);
  } else {
    const count = enemy.stage === 2 ? spec.phaseFanCount : spec.fanCount;
    for (let i = 0; i < count; i++) {
      fireOrb(run, enemy, attack + (i - (count - 1) * 0.5) * spec.fanAngle, spec.fanSpeed, spec.damage, player,spec.fanRadius,'boss_fan',time);
    }
  }
}

function canSpotPlayer(run, enemy, player) {
  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const dist = Math.hypot(dx, dz);
  if (dist > ENEMIES[enemy.type].sight || !inVision(player,enemy) || villageArea(player.x,player.z)) return false;
  if (!hasLineOfSight(enemy.x, enemy.z, player.x, player.z, run)) return false;
  if (dist <= 3.8) return true;
  const toPlayer = Math.atan2(dx, dz);
  const diff = Math.abs(((toPlayer - enemy.heading + Math.PI * 3) % TAU) - Math.PI);
  return diff <= 1.18;
}
function alertEncounter(run,enemy,player,time){
  enemy.aiState='chase';
  enemy.lostSightTimer=0;
  enemy.action='approach';
  for(const mate of run.enemies){
    if(mate===enemy||!mate.active||mate.hp<=0||mate.encounter!==enemy.encounter||mate.aiState!=='patrol')continue;
    if(Math.hypot(mate.x-enemy.x,mate.z-enemy.z)>14||!inVision(player,mate))continue;
    revealEnemy(run,mate,time);
    mate.returnTrail=[{x:mate.x,z:mate.z}];
    mate.aiState='investigate';mate.investigateX=player.x;mate.investigateZ=player.z;mate.investigateUntil=time+4;
  }
}
function stunGolem(run,enemy,time){
  enemy.action='recover';
  enemy.stunnedUntil=enemy.until=time+ENEMIES.shell.stunTime;
  enemy.hitUntil=time+ENEMY_HIT_SECONDS;
  enemyEvent(run,enemy,'stun',time,{dx:enemy.dx,dz:enemy.dz});
}

function stepPatrolEnemy(run, enemy, player, dt, time) {
  const spec = ENEMIES[enemy.type];
  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const distToPlayer = Math.max(0.001, Math.hypot(dx, dz));
  const distFromHome = Math.hypot(enemy.x - enemy.homeX, enemy.z - enemy.homeZ);
  if(enemy.stunnedUntil>time)return;
  if(enemy.concealed){
    if(!inVision(player,enemy)||distToPlayer>(enemy.stance==='sleep'?5:2.75))return;
    revealEnemy(run,enemy,time);
    enemy.returnTrail=[{x:enemy.x,z:enemy.z}];
    alertEncounter(run,enemy,player,time);
  }

  // 处理状态转换
  if (enemy.aiState === 'patrol' || enemy.aiState === 'return') {
    if (canSpotPlayer(run, enemy, player)||enemy.hitUntil>time) {
      if (run.level.navigation && enemy.aiState === 'patrol') enemy.returnTrail = [{ x: enemy.x, z: enemy.z }];
      alertEncounter(run,enemy,player,time);
    }
  } else if (enemy.aiState === 'investigate') {
    if (!(time<enemy.luredUntil)&&canSpotPlayer(run, enemy, player)) {
      alertEncounter(run,enemy,player,time);
    } else if (time >= enemy.investigateUntil) {
      enemy.aiState = 'return';
    }
  } else if (enemy.aiState === 'chase') {
    const visible = distToPlayer <= spec.chaseSight && hasLineOfSight(enemy.x, enemy.z, player.x, player.z, run);
    if (visible) enemy.lostSightTimer = 0;
    else enemy.lostSightTimer += dt;

    if (!inVision(player,enemy) || villageArea(player.x,player.z) || distFromHome > enemy.leashRadius*spec.leashScale || enemy.lostSightTimer >= spec.lostSightTime) {
      enemy.aiState = 'return';
      enemy.action = 'approach';
    }
  }

  // 执行当前行为
  if (enemy.aiState === 'chase') {
    if (enemy.action === 'warning') {
      if (time >= enemy.until) releaseAttack(run, enemy, player, time);
    } else if (enemy.action === 'charge') {
      const spd = spec.chargeSpeed;
      const wall=puzzleNodes.breakableWall;
      if(enemy.type==='shell'&&!run.puzzles.brokenWalls.size&&Math.hypot(enemy.x+enemy.dx*.8-sites.wall.x,enemy.z+enemy.dz*.8-sites.wall.z)<1.95){
        run.puzzles.brokenWalls.add(wall.id);run.solidSegments=run.solidSegments.filter(s=>s!==wall);
        stunGolem(run,enemy,time);
        emitNoise(run,sites.wall.x,sites.wall.z,11,time);pushNotice(run,'三层裂岩摊平，古代剑油匣露出。');return;
      }
      const beforeX=enemy.x,beforeZ=enemy.z;
      moveEntityWithCollisions(enemy, enemy.dx * spd, enemy.dz * spd, dt, enemy.radius, run);
      if(enemy.type==='shell'&&(enemy.x-beforeX)*enemy.dx+(enemy.z-beforeZ)*enemy.dz<spd*dt*.4){
        stunGolem(run,enemy,time);return;
      }
      if (Math.hypot(player.x - enemy.x, player.z - enemy.z) < enemy.radius + spec.chargeHitPadding*bookVision.heroScale) {
        applyPlayerDamage(run, spec.damage, time);
      }
      if (time >= enemy.until) {
        enemy.action = 'recover';
        enemy.until = time + spec.recovery;
      }
    } else if (enemy.action === 'recover') {
      if (time >= enemy.until) enemy.action = 'approach';
    } else {
      enemy.heading = Math.atan2(dx, dz);
      const range = spec.range;
      if (distToPlayer < range && time >= enemy.readyAt && hasLineOfSight(enemy.x, enemy.z, player.x, player.z, run)) {
        startWindup(run, enemy, player, time);
      } else {
        const dirSign = enemy.type==='prism'&&distToPlayer<spec.retreatRange ? -1 : enemy.type==='prism'&&distToPlayer<range ? 0 : 1;
        if (distToPlayer > enemy.radius + 0.72) {
          const vx = (dx / distToPlayer) * spec.speed * dirSign;
          const vz = (dz / distToPlayer) * spec.speed * dirSign;
          moveEntityWithCollisions(enemy, vx, vz, dt, enemy.radius, run);
        }
      }
    }
  } else if (enemy.aiState === 'investigate') {
    const tx = enemy.investigateX - enemy.x;
    const tz = enemy.investigateZ - enemy.z;
    const d = Math.hypot(tx, tz);
    if (d > 0.9) {
      enemy.heading = Math.atan2(tx, tz);
      moveEntityWithCollisions(enemy, (tx / d) * spec.speed * 0.92, (tz / d) * spec.speed * 0.92, dt, enemy.radius, run);
    }
  } else if (enemy.aiState === 'return') {
    const waypoint = enemy.returnTrail.at(-1);
    const tx = (waypoint?.x ?? enemy.homeX) - enemy.x;
    const tz = (waypoint?.z ?? enemy.homeZ) - enemy.z;
    const d = Math.hypot(tx, tz);
    if (d < (waypoint ? 0.31 : 0.7)) {
      if (waypoint) enemy.returnTrail.pop();
      if (!enemy.returnTrail.length) {
        enemy.aiState = 'patrol';
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + 1);
      }
    } else {
      enemy.heading = Math.atan2(tx, tz);
      moveEntityWithCollisions(enemy, (tx / d) * spec.speed * 0.95, (tz / d) * spec.speed * 0.95, dt, enemy.radius, run);
    }
  } else if (enemy.aiState === 'patrol' && enemy.waypoints.length > 1) {
    const wp = enemy.waypoints[enemy.wpIndex];
    const tx = wp.x - enemy.x;
    const tz = wp.z - enemy.z;
    const d = Math.hypot(tx, tz);
    if (d < 0.55) {
      if(enemy.wpIndex===enemy.waypoints.length-1)enemy.patrolDir=-1;
      if(enemy.wpIndex===0)enemy.patrolDir=1;
      enemy.wpIndex+=enemy.patrolDir;
    } else {
      enemy.heading = Math.atan2(tx, tz);
      moveEntityWithCollisions(enemy, (tx / d) * spec.speed * 0.55, (tz / d) * spec.speed * 0.55, dt, enemy.radius, run);
    }
  }

  const last = enemy.returnTrail.at(-1);
  if (last && (enemy.aiState === 'chase' || enemy.aiState === 'investigate') && Math.hypot(last.x - enemy.x, last.z - enemy.z) > 0.62) {
    enemy.returnTrail.push({ x: enemy.x, z: enemy.z });
  }

  // 敌人之间的软推离
  for (const other of run.enemies) {
    if (!other.active || other.hp <= 0 || other === enemy || other.isBoss) continue;
    const sx = enemy.x - other.x;
    const sz = enemy.z - other.z;
    const d = Math.hypot(sx, sz);
    const gap = enemy.radius + other.radius + 0.32;
    if (d > 0.001 && d < gap) {
      const push = ((gap - d) * Math.min(dt * 6, 0.5)) / d;
      moveEntityWithCollisions(enemy, sx * push, sz * push, 1, enemy.radius, run);
    }
  }
}

function stepBoss(run, boss, player, dt, time) {
  const bAnchor = run.level.anchors.B;
  const spec = ENEMIES.boss;
  const distFromCenter = Math.hypot(player.x - bAnchor.x, player.z - bAnchor.z);

  if (boss.aiState === 'dormant') {
    if (boss.hp < boss.maxHp) boss.hp = boss.maxHp; // 触发圈外护盾回满
    if (distFromCenter <= bAnchor.triggerRadius*spec.territoryScale) {
      boss.aiState = 'chase';
      boss.readyAt = time + 0.85;
      enemyEvent(run,boss,'wake',time);
      pushNotice(run, '古树祭坛警戒启动！折纸鹿首精苏醒，退出心室外围可脱离战斗。', 3.0);
    }
    return;
  }

  // 玩家退出心室战区后，折纸鹿首精归位并恢复生命
  if (distFromCenter > bAnchor.resetRadius*spec.territoryScale) {
    boss.aiState = 'dormant';
    boss.action = 'approach';
    boss.x = bAnchor.x;
    boss.z = bAnchor.z;
    boss.hp = boss.maxHp;
    boss.poison=undefined;
    boss.stage = 1;
    boss.blast = null;
    boss.blastFlashUntil = 0;
    for (const e of run.enemies) if (e.summoned) enemyEvent(run,e,'cancel',time);
    run.enemies=run.enemies.filter(e=>!e.summoned);
    for (const orb of run.hostile) run.events.push({type:'orb_end',orb,time});
    run.hostile.length=0;
    pushNotice(run, '已退出古树祭坛战区，折纸鹿首精归位休眠。', 2.4);
    return;
  }

  if(boss.stage===1&&boss.hp<=boss.maxHp*spec.phaseThreshold){
    boss.stage=2;
    enemyEvent(run,boss,'phase2',time);
    for(const [i,side] of [-1,1].entries()){
      const add=makeEnemyFromSpec({id:'altar-ghoul-'+i,type:'skitter',encounter:'altar',region:'summit',
        waypoints:[{x:bAnchor.x+side*3.1,z:bAnchor.z+1.8}]},run.rng);
      add.summoned=true;add.aiState='chase';add.readyAt=time+.85;
      run.enemies.push(add);
    }
    if(run.puzzles.severedRoots.size<2)boss.hp=Math.min(boss.maxHp,boss.hp+boss.maxHp*spec.phaseHeal);
  }
  if (boss.blast && boss.blastFlashUntil && time >= boss.blastFlashUntil) {
    boss.blast = null;
    boss.blastFlashUntil = 0;
  }

  const dx = player.x - boss.x;
  const dz = player.z - boss.z;
  const distance = Math.max(0.001, Math.hypot(dx, dz));
  if (boss.action === 'warning') {
    if(!inVision(player,boss)){
      boss.blast=null;boss.action='approach';boss.readyAt=time+.4;
    }else if (time >= boss.until) releaseAttack(run, boss, player, time);
  } else if (boss.action === 'recover') {
    if (time >= boss.until) boss.action = 'approach';
  } else {
    boss.heading = Math.atan2(dx, dz);
    if (distance < spec.range && inVision(player,boss) && time >= boss.readyAt) {
      startWindup(run, boss, player, time);
    } else if (distance > boss.radius + 1.1) {
      const vx = (dx / distance) * spec.speed;
      const vz = (dz / distance) * spec.speed;
      moveEntityWithCollisions(boss, vx, vz, dt, boss.radius, run);
      // 约束在心室内部活动
      const bdx = boss.x - bAnchor.x;
      const bdz = boss.z - bAnchor.z;
      const bd = Math.hypot(bdx, bdz);
      if (bd > spec.roamRadius) {
        boss.x = bAnchor.x + (bdx / bd) * spec.roamRadius;
        boss.z = bAnchor.z + (bdz / bd) * spec.roamRadius;
      }
    }
  }
}

function handleEnemyDeaths(run, time) {
  for (const enemy of run.enemies) {
    if (!enemy.active || enemy.hp > 0 || enemy.dropped) continue;
    enemy.dropped = true;
    enemyEvent(run,enemy,'death',time);
    run.kills += 1;
    run.beastKills[enemy.type]=(run.beastKills[enemy.type]??0)+1;

    if (enemy.isBoss) {
      run.bossKilled = true;
      const heart=run.puzzles.severedRoots.size===2?'pureheart':'riftcore';
      run.groundDrops.push({
        id: 'drop_riftcore',
        title: ITEMS[heart].name,
        x: enemy.x,
        z: enemy.z,
        isBossDrop: true,
        items: [itemEntry(heart, 1, `boss_core_${Math.floor(time * 10)}`)],
      });
      pushNotice(run, `鹿首精倒下，掉落「${ITEMS[heart].name}」（占 2 格）。`, 3.5);
    } else if (!enemy.summoned && enemy.seedRoll < 0.65) {
      // 普通巡逻仅首次结算少量消耗品掉落
      const itemId={skitter:'mineral',prism:'biosample',shell:'ammo_fire',barghest:'ammo_poison'}[enemy.type]??'ammo';
      const amount=enemy.type==='shell'?6:enemy.type==='barghest'?3:1;
      const dropItem = itemEntry(itemId,ARROW_TYPES.includes(itemId)
        ?Math.max(1,Math.round(amount*bookVision.arrowLootMultiplier)):amount);
      run.groundDrops.push({
        id: `drop_${enemy.id}`,
        title: `${ENEMIES[enemy.type].title}残骸`,
        x: enemy.x,
        z: enemy.z,
        items: [dropItem],
      });
    }
  }
}

function discoverNearby(run, player) {
  for (const c of run.containers) {
    if (accessibleCache(c,run) && !c.discovered && Math.hypot(c.x - player.x, c.z - player.z) <= 13.5) {
      c.discovered = true;
    }
  }
  const gate = run.beacons.E2;
  if (Math.hypot(gate.x-player.x,gate.z-player.z) <= gate.discoverRadius) gate.discovered = true;
}

function escalatePatrols(run) {
  run.escalated = true;
  for (const enemy of run.enemies) {
    if (!enemy.isReserve || enemy.active) continue;
    enemy.active=true;enemy.aiState='patrol';enemy.readyAt=run.elapsed+1;
  }
  pushNotice(run,'蚀月升起，六处归路传来魔物的足音。',3.4);
}

export function targetableEnemies(run,player){
  return run.enemies.filter(e=>e.active&&e.hp>0&&inVision(player,e)&&(!e.isBoss||e.aiState!=='dormant'));
}

export function updateExtraction(run, player, blaster, dt, time) {
  if (!run || run.phase !== 'active') return;
  run.damagedThisFrame = false;
  run.elapsed += dt;
  updateFires(run,dt,time,emitNoise,pushNotice);
  const turning=run.puzzles.refold;
  if(turning&&time-turning.at>=1){run.puzzles.millFace=turning.to;run.puzzles.refold=null;}
  if (run.tide) updateTide(run, player, time);

  // 1. 铰链展开落稳动画
  for (const fold of Object.values(run.folds)) {
    if (fold.state !== 'opening') continue;
    fold.progress = Math.min(1, 1-(fold.openAt-time)/fold.settleTime);
    if (fold.progress < 1) continue;
    fold.state = 'settled';
    fold.settled = true;
    pushNotice(run, fold.id === 'B' ? '枯木撞开北铁门，沿村井直返马车。' : `${fold.title}已落稳。`, 2.5);
  }

  if (run.scan && Math.hypot(player.x-run.scan.x,player.z-run.scan.z)>run.scan.range+.35) {
    run.scan = null;
    pushNotice(run, '离开了提灯照亮的范围，调查已中断。', 2);
  }

  // 3. 离开容器时收起搜刮面板
  if (run.openContainerId) {
    const found = getLootSource(run, run.openContainerId);
    if (!found || Math.hypot(found.source.x - player.x, found.source.z - player.z) > 3.2) {
      run.openContainerId = null;
    }
  }

  // 6:15 蚀月增援同时就位，显形仍由各自与玩家的距离决定。
  if (!run.escalated && run.elapsed >= run.escalateAt) {
    escalatePatrols(run);
  }

  // 5. 附近探索发现
  discoverNearby(run, player);

  syncEnemyTuning(run);
  // 6. 更新敌人与弹幕
  for (const enemy of run.enemies) {
    if (!enemy.active || enemy.hp <= 0) continue;
    const x=enemy.x,z=enemy.z,action=enemy.action;
    if (enemy.isBoss) stepBoss(run, enemy, player, dt, time);
    advancePoison(enemy,blaster,time);
    if(enemy.hp<=0)continue;
    if (!enemy.isBoss) stepPatrolEnemy(run, enemy, player, dt, time);
    if (action==='warning' && enemy.action==='approach') enemyEvent(run,enemy,'cancel',time);
    if (!enemy.concealed && enemy.action!=='charge' && enemy.aiState!=='dormant' && inVision(player,enemy)) {
      const cadence=enemy.type==='boss'?1.62:enemy.type==='prism'?1.35:enemy.type==='shell'?1.28:enemy.type==='barghest'?.72:.62;
      const travel=(enemy.stepTravel??0)+Math.hypot(enemy.x-x,enemy.z-z);
      if (travel>=cadence*ENEMIES[enemy.type].scale) {
        enemy.stepTravel=0;
        enemy.stepIndex=(enemy.stepIndex??0)+1;
        enemyEvent(run,enemy,'move',time,{step:enemy.stepIndex,chasing:enemy.aiState==='chase'});
      } else enemy.stepTravel=travel;
    }
  }
  handleEnemyDeaths(run, time);
  blaster.targets=targetableEnemies(run,player);

  // 检测是否脱离所有追兵
  const chasedNow = run.enemies.some((e) => e.active && e.hp > 0 && e.aiState === 'chase' && inVision(player,e));
  if (run.wasChased && !chasedNow && run.hp > 0) {
    pushNotice(run, '已脱离敌人追击。', 1.8);
  }
  run.wasChased = chasedNow;
  if(chasedNow)run.lastCombatAt=time;

  run.hostile = run.hostile.filter((orb) => {
    const nx = orb.x + orb.dx * orb.speed * dt;
    const nz = orb.z + orb.dz * orb.speed * dt;
    const ny=orb.y+(orb.dy??0)*orb.speed*dt;
    if (villageArea(nx,nz) || ny<run.level.heightAt(nx,nz,run)+.04 || isSegmentBlocked(orb.x, orb.y, orb.z, nx, ny, nz, run)) {
      run.events.push({type:'orb_impact',orb,x:nx,y:ny,z:nz,kind:orb.kind,reason:'wall',time});
      return false;
    }
    orb.x = nx;
    orb.z = nz;
    orb.y = ny;
    orb.life -= dt;
    orb.age += dt;
    if (Math.abs(ny-(run.level.heightAt(player.x,player.z,run)+.93*bookVision.heroScale))<1.05*bookVision.heroScale && Math.hypot(orb.x - player.x, orb.z - player.z) < orb.radius + PLAYER_RADIUS*bookVision.heroScale) {
      const hurt=applyPlayerDamage(run, orb.damage, time,'magic');
      run.events.push({type:'orb_impact',orb,x:nx,y:ny,z:nz,kind:orb.kind,reason:hurt?'player':'guard',time});
      return false;
    }
    if (orb.life>0) return true;
    run.events.push({type:'orb_end',orb,time});
    return false;
  });

  // 声波环衰减
  run.noiseRings = run.noiseRings.filter((ring) => time - ring.startedAt < ring.life);

  // 7. 严格按优先顺序结算：生命归零 > 离圈取消 > 撤离完成 > 8:00 超时
  if (run.hp <= 0) {
    run.phase = 'defeat';
    run.outcome = 'death';
    run.endReason = '猎魔人倒在了林中';
    run.evac = null;
    run.scan = null;
    run.hostile = [];
    blaster.bolts = [];
    return;
  }

  // 受击处理结束后再完成读条，避免在同一帧带伤发车。
  if (run.scan) {
    run.scan.elapsed += dt;
    if (run.scan.elapsed >= run.scan.duration) finishScan(run, player, time);
  }

  if (run.evac) {
    const dist = Math.hypot(player.x - run.evac.x, player.z - run.evac.z);
    if (dist > run.evac.radius) {
      const name = run.evac.title;
      run.evac = null;
      pushNotice(run, `离开 ${name} 范围，撤离已取消！请重回圈内按 E 呼叫。`, 2.6);
    } else {
      run.evac.remaining = Math.max(0, run.evac.remaining - dt);
      if (run.evac.remaining <= 0 && run.elapsed <= run.duration) {
        run.phase = 'extracted';
        run.outcome = 'extracted';
        run.endReason = `通过 ${run.evac.title} 安全脱身`;
        run.hostile = [];
        blaster.bolts = [];
        return;
      }
    }
  }

  if (run.elapsed >= run.duration) {
    run.phase = 'defeat';
    run.outcome = 'timeout';
    run.endReason = '蚀月升起，归路已被吞没';
    run.evac = null;
    run.scan = null;
    run.hostile = [];
    blaster.bolts = [];
  }
}
export function extractionSummary(run) {
  return {
    runId: run.runId,
    levelId: run.level.id,
    levelName: run.level.name,
    outcome: run.outcome,
    reason: run.endReason,
    elapsed: run.elapsed,
    beacon: run.evac?.title || null,
    bag: cloneBag(run.bag),
    records: [...run.records],
    value: bagTotalValue(run.bag),
    kills: run.kills,
    beastKills: {...run.beastKills},
    bossKilled: run.bossKilled,
  };
}
