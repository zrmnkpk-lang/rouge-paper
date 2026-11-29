import { ITEMS, LEVEL1, RESEARCH_PROJECTS, getExtractionLevel, itemEntry } from './extraction-data.js';
import { EVIDENCE_RECORDS } from './level-story.js';

export const BAG_CAPACITY = 6;
export const STORAGE_KEY = 'folding_planet_save_v1';

function makeUid(prefix = 'it') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function usedSlots(bag) {
  let total = 0;
  for (const item of bag) total += item.slots || ITEMS[item.id]?.slots || 1;
  return total;
}

export function freeSlots(bag, capacity = BAG_CAPACITY) {
  return Math.max(0, capacity - usedSlots(bag));
}

export function countBagItem(bag, id) {
  let total = 0;
  for (const item of bag) {
    if (item.id === id) total += item.count;
  }
  return total;
}

export function cloneBag(bag) {
  return bag.map((item) => ({ ...item }));
}

export function addItemToBag(bag, id, count = 1, capacity = BAG_CAPACITY) {
  const spec = ITEMS[id];
  if (!spec || count <= 0) return { added: 0, remaining: count };
  let left = count;

  // 1. 先尝试合并进未满的同类堆叠
  if (spec.maxStack > 1) {
    for (const entry of bag) {
      if (entry.id !== id || entry.count >= spec.maxStack) continue;
      const room = spec.maxStack - entry.count;
      const take = Math.min(room, left);
      entry.count += take;
      left -= take;
      if (left <= 0) return { added: count, remaining: 0 };
    }
  }

  // 2. 剩余部分按新格放入
  while (left > 0) {
    if (freeSlots(bag, capacity) < spec.slots) break;
    const take = spec.maxStack > 1 ? Math.min(spec.maxStack, left) : 1;
    bag.push({
      uid: makeUid(id),
      id,
      count: take,
      slots: spec.slots,
    });
    left -= take;
  }

  return { added: count - left, remaining: left };
}

export function addEntryToBag(bag, entry, capacity = BAG_CAPACITY) {
  if (!entry) return { ok: false, remaining: 0 };
  const res = addItemToBag(bag, entry.id, entry.count, capacity);
  if (res.remaining <= 0) {
    entry.count = 0;
    return { ok: true, remaining: 0 };
  }
  entry.count = res.remaining;
  return { ok: false, remaining: res.remaining };
}

export function removeFromBagByUid(bag, uid) {
  const idx = bag.findIndex((item) => item.uid === uid);
  if (idx < 0) return null;
  return bag.splice(idx, 1)[0];
}

export function swapIntoBag(bag, incomingEntry, removeUids, capacity = BAG_CAPACITY) {
  const spec = ITEMS[incomingEntry?.id];
  if (!spec) return { ok: false, reason: '无效物品', displaced: [] };
  const uniqueUids = [...new Set(removeUids)];
  const toRemove = uniqueUids.map((uid) => bag.find((item) => item.uid === uid)).filter(Boolean);
  if (toRemove.length !== uniqueUids.length) {
    return { ok: false, reason: '选中的背包物品不存在', displaced: [] };
  }
  let freed = freeSlots(bag, capacity);
  for (const item of toRemove) freed += item.slots || ITEMS[item.id]?.slots || 1;
  if (freed < spec.slots) {
    return { ok: false, reason: `需要至少 ${spec.slots} 个空位`, displaced: [] };
  }

  const displaced = [];
  for (const uid of uniqueUids) {
    const removed = removeFromBagByUid(bag, uid);
    if (removed) displaced.push(removed);
  }
  const take = spec.maxStack > 1 ? Math.min(spec.maxStack, incomingEntry.count) : 1;
  bag.push({
    uid: makeUid(incomingEntry.id),
    id: incomingEntry.id,
    count: take,
    slots: spec.slots,
  });
  incomingEntry.count -= take;
  return { ok: true, displaced, fullyTaken: incomingEntry.count <= 0 };
}

export function consumeBagAmmo(bag, needed) {
  if (needed <= 0) return 0;
  let remaining = needed;
  // 优先消耗较小的备弹堆叠，尽快释放背包格
  const ammoStacks = bag
    .filter((item) => item.id === 'ammo' && item.count > 0)
    .sort((a, b) => a.count - b.count);
  for (const stack of ammoStacks) {
    const take = Math.min(stack.count, remaining);
    stack.count -= take;
    remaining -= take;
    if (stack.count <= 0) removeFromBagByUid(bag, stack.uid);
    if (remaining <= 0) break;
  }
  return needed - remaining;
}

export function consumeOneMedpatch(bag) {
  const stacks = bag
    .filter((item) => item.id === 'medpatch' && item.count > 0)
    .sort((a, b) => a.count - b.count);
  if (!stacks.length) return false;
  const target = stacks[0];
  target.count -= 1;
  if (target.count <= 0) removeFromBagByUid(bag, target.uid);
  return true;
}

export function itemSellValue(entry) {
  const spec = ITEMS[entry.id];
  if (!spec) return 0;
  if (entry.id === 'ammo') return Math.max(1, Math.floor((entry.count * 10) / 12));
  return spec.value * entry.count;
}

export function bagTotalValue(bag) {
  let sum = 0;
  for (const entry of bag) sum += itemSellValue(entry);
  return sum;
}

function defaultSave() {
  return {
    version: 1,
    started: false,
    credits: 25,
    stash: [
      itemEntry('ammo', 12, 'init_ammo'),
      itemEntry('medpatch', 1, 'init_med'),
    ],
    research: {
      scancoil: false,
      display: false,
      tideDisplay: false,
      windDisplay: false,
    },
    evidence: {},
    stats: {
      runs: 0,
      extracted: 0,
      failed: 0,
      abandoned: 0,
      bossKills: 0,
    },
    planets: {},
    lastLevelId: LEVEL1.id,
    activeRun: null,
    settledRunIds: [],
    history: [],
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

export function createShipStorage(backingStorage = null) {
  let backend = backingStorage;
  let storageError = null;
  if (!backend) {
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        const probeKey = '__weald_probe__';
        globalThis.localStorage.setItem(probeKey, '1');
        globalThis.localStorage.removeItem(probeKey);
        backend = globalThis.localStorage;
      }
    } catch {
      backend = null;
    }
  }
  if (!backend) {
    backend = createMemoryStorage();
    storageError = '浏览器本地存储不可用，当前存档仅在本次页面会话中保留。';
  }

  let firstSaveNotice = false;
  let abandonedNotice = null;
  let data = null;
  let storedSnapshot = null;

  function persist() {
    try {
      const snapshot = JSON.stringify(data);
      backend.setItem(STORAGE_KEY, snapshot);
      storedSnapshot = snapshot;
      return true;
    } catch {
      storageError = '存档写入失败，驿站库存变更暂仅保存在内存中。';
      return false;
    }
  }

  function recordPlanet(levelId, extracted) {
    const record = data.planets[levelId] ??= { runs: 0, extracted: 0 };
    record.runs += 1;
    if (extracted) record.extracted += 1;
  }

  function load() {
    let raw = null;
    try {
      raw = backend.getItem(STORAGE_KEY);
      storedSnapshot = raw;
    } catch {
      storageError = '读取本地存档失败，已启用新档案。';
    }
    if (!raw) {
      data = defaultSave();
      firstSaveNotice = true;
      persist();
    } else {
      try {
        const parsed = JSON.parse(raw);
        const initial = defaultSave();
        data = {
          ...initial,
          ...parsed,
          started: typeof parsed.started === 'boolean' ? parsed.started : true,
          research: { ...initial.research, ...(parsed.research || {}) },
          evidence: { ...parsed.evidence },
          stats: { ...initial.stats, ...(parsed.stats || {}) },
          stash: Array.isArray(parsed.stash) ? parsed.stash : [],
          settledRunIds: Array.isArray(parsed.settledRunIds) ? parsed.settledRunIds : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
        if (!parsed.planets || typeof parsed.planets !== 'object' || Array.isArray(parsed.planets)) {
          data.planets = { [LEVEL1.id]: { runs: data.stats.runs, extracted: data.stats.extracted } };
        }
        // Keep counts and item identities when importing a Folding Planet save.
        const aliases = { pressureseal:'mineral', tidearchive:'alloy', windrelay:'mineral', windcache:'alloy' };
        data.stash = data.stash.flatMap((item) => {
          const id = aliases[item.id] ?? item.id;
          if (!ITEMS[id] || !Number.isSafeInteger(item.count) || item.count<=0) return [];
          const uid = /^[a-z0-9_-]+$/i.test(item.uid) ? item.uid : makeUid(id);
          return [{ ...item, uid, id, slots:ITEMS[id].slots }];
        });
        data.lastLevelId = LEVEL1.id;
      } catch {
        data = defaultSave();
        storageError = '检测到旧存档损坏，已重置为初始驿站库存。';
        persist();
      }
    }

    // 处理未结算的刷新/关页行动：按主动放弃处理，原库存与研究保留
    if (data.activeRun && data.activeRun.runId) {
      data.started = true;
      const orphaned = data.activeRun;
      if (!data.settledRunIds.includes(orphaned.runId)) {
        data.settledRunIds.push(orphaned.runId);
        if (data.settledRunIds.length > 64) data.settledRunIds.shift();
        const levelId = getExtractionLevel(orphaned.levelId).id;
        recordPlanet(levelId, false);
        data.stats.runs += 1;
        data.stats.abandoned += 1;
        data.history.unshift({
          runId: orphaned.runId,
          levelId,
          outcome: 'abandoned',
          reason: '行动中途刷新或离开页面，未带出物资',
          value: 0,
          elapsed: 0,
          beacon: null,
          lostCount: Array.isArray(orphaned.loadout) ? orphaned.loadout.length : 0,
        });
        if (data.history.length > 12) data.history.length = 12;
      }
      data.activeRun = null;
      abandonedNotice = '检测到上次未完成的行动，已按放弃处理；驿站原有库存与手札已保留。';
      persist();
    }
  }

  load();

  function addToStash(id, count) {
    const spec = ITEMS[id];
    if (!spec || count <= 0) return;
    let left = count;
    if (spec.maxStack > 1) {
      for (const item of data.stash) {
        if (item.id !== id || item.count >= spec.maxStack) continue;
        const take = Math.min(spec.maxStack - item.count, left);
        item.count += take;
        left -= take;
        if (left <= 0) return;
      }
    }
    while (left > 0) {
      const take = spec.maxStack > 1 ? Math.min(spec.maxStack, left) : 1;
      data.stash.push({
        uid: makeUid(id),
        id,
        count: take,
        slots: spec.slots,
      });
      left -= take;
    }
  }

  function countStashItem(id) {
    return countBagItem(data.stash, id);
  }

  function consumeFromStash(id, needed) {
    let left = needed;
    const candidates = data.stash
      .filter((item) => item.id === id)
      .sort((a, b) => a.count - b.count);
    for (const item of candidates) {
      const take = Math.min(item.count, left);
      item.count -= take;
      left -= take;
      if (item.count <= 0) removeFromBagByUid(data.stash, item.uid);
      if (left <= 0) break;
    }
    return left === 0;
  }

  function beginExpedition(loadoutUids = [], levelId = LEVEL1.id) {
    if (data.activeRun) return { ok:false, reason:'手札仍有一笔未结算委托。' };
    try {
      if (backend.getItem(STORAGE_KEY) !== storedSnapshot) return { ok:false, reason:'手札已在另一页面更新，请刷新。' };
    } catch { return { ok:false, reason:'无法读取手札存档。' }; }
    levelId = getExtractionLevel(levelId).id;
    const selected = [];
    const previewBag = [];
    // 把驿站选中的物资放进六格行囊
    for (const uid of new Set(loadoutUids)) {
      const stashItem = data.stash.find((item) => item.uid === uid);
      if (!stashItem) continue;
      if (freeSlots(previewBag) < (stashItem.slots || ITEMS[stashItem.id].slots)) continue;
      previewBag.push({ ...stashItem });
      selected.push(stashItem);
    }
    for (const item of selected) {
      removeFromBagByUid(data.stash, item.uid);
    }
    const bag = selected.map((item) => ({ ...item, uid: makeUid(item.id) }));
    const runId = makeUid('run');
    data.activeRun = {
      runId,
      levelId,
      startedAt: Date.now(),
      loadout: cloneBag(bag),
    };
    data.started = true;
    data.lastLevelId = levelId;
    persist();
    return { runId, bag };
  }

  function settleExpedition(runId, outcome, bag, details = {}) {
    if (!runId) return { alreadySettled: true, outcome };
    if (data.settledRunIds.includes(runId) || data.activeRun?.runId !== runId) {
      return { alreadySettled: true, outcome };
    }
    const levelId = getExtractionLevel(data.activeRun.levelId).id;
    data.settledRunIds.push(runId);
    if (data.settledRunIds.length > 64) data.settledRunIds.shift();
    data.activeRun = null;

    data.stats.runs += 1;
    if (details.bossKilled) data.stats.bossKills += 1;
    data.stats.beasts??={};
    for(const [type,kills] of Object.entries(details.beastKills??{})){
      if(Number.isFinite(kills)&&kills>0)data.stats.beasts[type]=(data.stats.beasts[type]??(type==='boss'?data.stats.bossKills-kills:0))+kills;
    }

    const extracted = outcome === 'extracted';
    recordPlanet(levelId, extracted);
    const itemsCopy = cloneBag(bag || []);
    const totalValue = bagTotalValue(itemsCopy);
    const recoveredEvidence = extracted ? EVIDENCE_RECORDS.filter(([key]) =>
      !data.evidence[key] && details.records?.includes(key)) : [];
    const newEvidence = recoveredEvidence.length > 0;

    if (extracted) {
      data.stats.extracted += 1;
      for (const entry of itemsCopy) addToStash(entry.id, entry.count);
      for (const [key] of recoveredEvidence) data.evidence[key] = true;
    } else {
      data.stats.failed += 1;
      if (outcome === 'abandoned') data.stats.abandoned += 1;
    }

    const record = {
      runId,
      levelId,
      outcome,
      reason: details.reason || (extracted ? '成功撤离' : '行动失败'),
      beacon: details.beacon || null,
      records: [...(details.records ?? [])],
      elapsed: Math.round(details.elapsed || 0),
      value: extracted ? totalValue : 0,
      lostValue: extracted ? 0 : totalValue,
      items: itemsCopy,
    };
    data.history.unshift(record);
    if (data.history.length > 12) data.history.length = 12;
    persist();

    return {
      alreadySettled: false,
      extracted,
      newEvidence,
      record,
      credits: data.credits,
    };
  }

  function sellFromStash(uid) {
    const idx = data.stash.findIndex((item) => item.uid === uid);
    if (idx < 0) return { ok: false };
    const [removed] = data.stash.splice(idx, 1);
    const earned = itemSellValue(removed);
    data.credits += earned;
    data.started = true;
    persist();
    return { ok: true, earned, item: removed };
  }

  function sellAllLootInStash() {
    let earned = 0;
    let soldCount = 0;
    const kept = [];
    for (const item of data.stash) {
      const cat = ITEMS[item.id]?.category;
      if (cat === 'loot' || cat === 'boss' || cat === 'rare') {
        earned += itemSellValue(item);
        soldCount += 1;
      } else {
        kept.push(item);
      }
    }
    if (soldCount > 0) {
      data.stash = kept;
      data.credits += earned;
      data.started = true;
      persist();
    }
    return { earned, soldCount };
  }

  function buySupply(id) {
    const spec = ITEMS[id];
    if (!spec || !spec.buyPrice) return { ok: false, reason: '不可购买的物品' };
    if (data.credits < spec.buyPrice) {
      return { ok: false, reason: `回收点数不足（需要 ${spec.buyPrice} 点）` };
    }
    data.credits -= spec.buyPrice;
    addToStash(id, spec.buyCount || 1);
    data.started = true;
    persist();
    return { ok: true };
  }

  function submitResearch(projectId) {
    const project = RESEARCH_PROJECTS.find((p) => p.id === projectId);
    if (!project) return { ok: false, reason: '未知研究项目' };
    if (data.research[projectId]) return { ok: false, reason: '该项目已研究完成' };
    const owned = countStashItem(project.requireId);
    if (owned < project.requireCount) {
      return { ok: false, reason: `仓库中 ${ITEMS[project.requireId].name} 不足 ${project.requireCount} 份` };
    }
    consumeFromStash(project.requireId, project.requireCount);
    data.research[projectId] = true;
    data.started = true;
    persist();
    return { ok: true, project };
  }

  function consumeStatusNotices() {
    const info = { firstSaveNotice, abandonedNotice, storageError };
    firstSaveNotice = false;
    abandonedNotice = null;
    return info;
  }

  function startNewGame() {
    const writeError = '无法写入新存档，请检查浏览器的本地存储。';
    try {
      if (backend.getItem(STORAGE_KEY) !== storedSnapshot) {
        return { ok: false, reason: '存档已在另一页面更新，请刷新后再开启新游戏。' };
      }
    } catch {
      return { ok: false, reason: writeError };
    }
    const previous = data;
    data = { ...defaultSave(), started: true };
    if (persist()) {
      abandonedNotice = null;
      return { ok: true };
    }
    data = previous;
    return { ok: false, reason: writeError };
  }

  return {
    getState: () => data,
    getStorageError: () => storageError,
    consumeStatusNotices,
    startNewGame,
    countStashItem,
    beginExpedition,
    settleExpedition,
    sellFromStash,
    sellAllLootInStash,
    buySupply,
    submitResearch,
  };
}
