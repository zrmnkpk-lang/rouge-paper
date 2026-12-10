
import {applyBookVision,bookVision,observeBookVision,inVision} from '../core/book-vision.js';
import {canWriteProjectSettings,saveProjectSettings} from './workbench-settings.js';
import {HERO_HIT_SECONDS, shieldRaised, trailingHp} from '../render/combat-feedback.js';
import {itemArt,stampArt,creatureArt,heroArt} from './journal-art.js';
import {paperSound,unlockPaperAudio} from '../audio/paper-sound.js';
import {ARROW_TYPES, ITEMS} from '../core/extraction-data.js';
import {BAG_CAPACITY, usedSlots, packedSlots, countBagItem} from '../core/hunter-storage.js';
import {EVIDENCE_RECORDS} from '../core/level-story.js';
import {ENEMIES} from '../core/monster-data.js';
import {folds,landmarks,surfaceHeight,puzzleNodes} from '../core/weald-map.js';
import {drawAtlas,createAtlasInteraction} from './atlas.js';

const $=id=>document.getElementById(id);
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const wolf='<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#wolf-symbol"/></svg>';
const rune='<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#rune-symbol"/></svg>';
const coin='<i class="coin-stack" aria-hidden="true"></i>';
const codes=[['W A S D','移动'],['Shift','疾跑'],['空格','翻滚'],['左键','射箭'],['1','换箭'],['E','提灯'],['F','拾取'],['Q','魔药'],['Tab','手札']];
const fieldPoems={village:'万家灯火，只余一人未归。',mill:'水轮数着旧日，芦花把名字藏下。',fisher:'河湾空着一盏灯，网里只剩水声。',watch:'高处风甚，吹不散林底余声。',weald:'根脉相连，脚下皆是低语。',barrow:'雾替无碑之人守夜。',ring:'草木有灵，借三焰照见旧契。',hollow:'冷泉过石，带走从未干透的墨。',summit:'鹿角托起长夜，树根饮尽余晖。'};
Object.assign(fieldPoems,{post:'马灯仍为归人留着。',wash:'铁砧已凉，水声未歇。',orchard:'果香藏在酒窖的门缝里。',ridge:'树根托起一线天光。',wolf:'石龛里的银矢，守着最后一点火。'});
const weaknesses={skitter:'扑击后露出侧身',prism:'借立石挡住咒火',shell:'诱其冲锋撞墙',barghest:'侧闪避开腾跃',boss:'先断祭坛东西腐根'};
const archiveStamps=['stamp_village','stamp_mill','stamp_ring'];

function card(item,{attrs='',small=false,pressed=null,tag='button'}={}){
  const def=ITEMS[item.id], count=item.count>1?' × '+item.count:'';
  const slots=item.slots??def.slots;
  return '<'+tag+(tag==='button'?' type="button"':'')+' class="goods-card '+(small?'goods-small ':'')+(slots>1?'wide':'')+'" data-item="'+item.id+'" '+attrs+
    (pressed===null?'':' aria-pressed="'+pressed+'"')+'>'+itemArt(item.id,small?31:42)+'<strong>'+def.name+count+'</strong>'+
    '<small>'+slots+' 格</small>'+(def.useDesc?'<span class="goods-tip">'+def.useDesc+'</span>':'')+'</'+tag+'>';
}
const emptySlots=count=>'<i class="empty-slot" aria-hidden="true"></i>'.repeat(Math.max(0,BAG_CAPACITY-count));
function animateNumber(node,from,to,time=500){
  if(reduced()||from===to){node.textContent=to;return;}
  const start=performance.now();
  function draw(now){
    if(!node.isConnected)return;
    const t=Math.min(1,(now-start)/time);
    node.textContent=Math.round(from+(to-from)*(1-(1-t)**3));
    if(t<1)requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
function pulse(node,name){
  node.classList.remove(name);void node.offsetWidth;node.classList.add(name);
}

function createCombatHUD(){
  const layer=$('overhead-health'),altar=$('altar-health'),vignette=$('hurt-vignette');
  const cap=altar.querySelector('.altar-cap'),west=altar.querySelector('.west'),east=altar.querySelector('.east');
  const bars=new Map(),visible=new Set();
  const shield='<svg viewBox="0 0 14 16" aria-hidden="true"><path class="shield-stone" d="M1 3 7 1l6 2-1 7-5 5-5-5Z"/><path class="shield-crack" d="m8 2-3 5 4 1-3 6"/></svg>';
  function setValue(node,key,value){
    if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value);
  }
  function gauge(node,actor,now){
    setValue(node,'--hp',String(actor.hp/actor.maxHp));
    setValue(node,'--ghost',String(Math.min(1,trailingHp(actor,now)/actor.maxHp)));
    const current=String(+actor.hp.toFixed(1));
    if(node.getAttribute('aria-valuenow')!==current)node.setAttribute('aria-valuenow',current);
    if(node.getAttribute('aria-valuemax')!==String(actor.maxHp))node.setAttribute('aria-valuemax',actor.maxHp);
  }
  function overhead(id,type,actor,head,project,now){
    const screen=project(head.x,head.y,head.z);
    if(screen.depth< -1||screen.depth>=1||screen.x<0||screen.x>innerWidth||screen.y<0||screen.y>innerHeight)return;
    let bar=bars.get(id);
    if(!bar){
      bar=document.createElement('div');bar.className='paper-health '+type;bar.dataset.actor=id;
      bar.setAttribute('role','meter');bar.setAttribute('aria-valuemin','0');
      bar.setAttribute('aria-label',type==='hunter'?'猎魔人生命':ENEMIES[type].title+'生命');
      bar.innerHTML='<div class="paper-health-stock"><i class="hp-ghost"></i><i class="hp-ink"></i><span class="hp-teeth">'+
        '</span></div>'+(type==='shell'?'<span class="shield-badge">'+shield+'</span>':'');
      layer.append(bar);bars.set(id,bar);
    }
    const teeth=bar.querySelector('.hp-teeth');
    const segments=type==='hunter'||type==='boss'?1:Math.min(30,Math.ceil(actor.maxHp));
    if(teeth.childElementCount!==segments)teeth.innerHTML='<i></i>'.repeat(segments);
    bar.hidden=false;visible.add(id);
    setValue(bar,'--x',Math.round(screen.x)+'px');setValue(bar,'--y',Math.round(screen.y)+'px');
    gauge(bar,actor,now);
    if(type==='shell'){
      const broken=actor.stunnedUntil>now,guard=shieldRaised(actor,now);
      bar.classList.toggle('stunned',broken);bar.classList.toggle('guarding',guard);
      bar.setAttribute('aria-valuetext',actor.hp+' 点'+(broken?'，眩晕破防':guard?'，架盾':''));
    }
    return bar;
  }
  function reset(){
    bars.clear();visible.clear();layer.replaceChildren();altar.hidden=true;vignette.style.opacity='0';
    west.classList.remove('severed');east.classList.remove('severed');
  }
  return {reset,draw(run,p,heads,project,targetId,mapOpen){
    const now=run.elapsed;
    const age=now-run.hitUntil+HERO_HIT_SECONDS;
    vignette.style.opacity=!mapOpen&&age>=-.00001&&age<.24?String(.56*(1-Math.max(0,age)/.24)**2):'0';
    if(mapOpen){layer.hidden=true;altar.hidden=true;return;}
    layer.hidden=false;
    visible.clear();
    const head=heads.get('hunter');
    if(head){
      const bar=overhead('hunter','hunter',run,head,project,now);
      if(bar){
        const quiet=now-run.lastCombatAt;
        const alpha=run.hp<run.maxHp?1:Math.max(0,Math.min(1,1-(quiet-3.5)/.3));
        bar.style.opacity=String(alpha);bar.setAttribute('aria-hidden',alpha===0);
        bar.classList.toggle('low',run.hp/run.maxHp<.3);
        bar.classList.toggle('healing',now-run.healedAt<.65);
      }
    }
    let boss=null;
    for(const e of run.enemies){
      if(!e.active||!inVision(p,e)||e.concealed||(!e.hp&&now-e.damagedAt>=.4))continue;
      if(e.isBoss){
        const altarSite=run.level.anchors.B;
        if(!e.hp||e.aiState==='dormant'||Math.hypot(p.x-altarSite.x,p.z-altarSite.z)>altarSite.resetRadius*ENEMIES.boss.territoryScale)continue;
        boss=e;
      }
      const head=heads.get(e.id);
      if(head&&(e.isBoss||bookVision.alwaysShowEnemyHp||e.hp<e.maxHp||targetId===e.id||e.action==='warning'||e.stunnedUntil>now)){
        overhead(e.id,e.type,e,head,project,now);
      }
    }
    for(const [id,bar] of bars)if(!visible.has(id))bar.hidden=true;
    altar.hidden=!boss;
    if(!boss)return;
    gauge(altar,boss,now);
    setValue(cap,'--phase-cut',(ENEMIES.boss.phaseThreshold*100)+'%');
    const left=run.puzzles.severedRoots.has('root-west'),right=run.puzzles.severedRoots.has('root-east');
    west.classList.toggle('severed',left);east.classList.toggle('severed',right);
    setValue(cap,'--west',left?'15%':'0%');setValue(cap,'--east',right?'15%':'0%');
    const value=(+boss.hp.toFixed(1))+' / '+boss.maxHp;
    if($('altar-readout').textContent!==value)$('altar-readout').textContent=value;
  }};
}

export function createUI(storage,actions){
  const journal=$('journal'), hud=$('hud'), atlas=$('atlas'), summary=$('summary'), content=$('journal-content');
  const title=$('title-overlay'), guide=$('field-guide');
  $('hero-portrait').innerHTML=heroArt(72);
  const arrowStock=$('arrow-stock'), stamina=$('stamina'), staminaFill=$('stamina-fill'), staminaLabel=$('stamina-label');
  const arrowButtons=ARROW_TYPES.map(id=>{
    const button=document.createElement('button');
    button.type='button';button.className='arrow-stock-item';button.dataset.item=id;
    button.innerHTML='<span class="arrow-ring"><span class="arrow-stock-icon" aria-hidden="true">'+ITEMS[id].mark+'</span><strong class="arrow-count"></strong></span>'+
      '<span class="arrow-switch-tag" aria-hidden="true"><kbd>1</kbd><span>切换</span></span>';
    button.hidden=true;button.onclick=()=>actions.selectArrow(id);
    arrowStock.append(button);
    return button;
  });
  const combat=createCombatHUD();
  const mapArt=createAtlasInteraction($('live-map'),$('map-tooltip'),$('map-zoom'),$('remove-pin'),pin=>{paperSound('pin');actions.pin(pin);});
  let sheet='contract', flipId=0, lastCoins=storage.getState().credits;
  let loadout=new Set(storage.getState().stash.filter(i=>i.id==='ammo'||i.id==='medpatch').slice(0,2).map(i=>i.uid));
  const marked=new Set(), visited=new Set();
  let notice='',refreshAt=0,inventoryState='',quickState='',mapClosing=0,mapActive=false,guideClosing=0,guideActive=false,lootSource=null,pendingSwap=null;
  let promptTarget=null,quickTarget=null,channel=null,previousHp=null,medicineCount=-1;
  let deferRegion=0,regionTimer,chapterTimer,rippleTarget=null;
  const journalNotice=text=>{$('journal-status').textContent=text??'';};
  const pending=storage.consumeStatusNotices();

  const visionControls=()=>'<fieldset class="vision-controls"><legend>立体书视效</legend>'+
    '<button type="button" class="paper-switch" role="switch" data-fold-motion aria-checked="'+bookVision.folding+'"><span>周围剪纸翻起</span><i></i></button>'+
    '<label>感知范围 <input type="range" min="8" max="34" step=".1" data-fold-radius value="'+bookVision.radius+
    '"><output data-fold-value>'+bookVision.radius+' m</output></label></fieldset>';
  $('atlas-settings').innerHTML=visionControls();
  const sizeAtlas=()=>atlas.style.setProperty('--atlas-size',bookVision.atlasSize);
  sizeAtlas();
  observeBookVision(()=>{
    sizeAtlas();
    document.querySelectorAll('[data-fold-motion]').forEach(b=>b.setAttribute('aria-checked',bookVision.folding));
    document.querySelectorAll('[data-fold-radius]').forEach(b=>b.value=bookVision.radius);
    document.querySelectorAll('[data-fold-value]').forEach(b=>b.textContent=bookVision.radius+' m');
  });
  for(const root of [journal,atlas]){
    root.addEventListener('click',e=>{
      if(e.target.closest('[data-fold-motion]')){
        applyBookVision({folding:!bookVision.folding});
        saveVisionChange({folding:bookVision.folding});paperSound('slot');
      }
    });
    root.addEventListener('input',e=>{if(e.target.matches('[data-fold-radius]'))applyBookVision({radius:e.target.valueAsNumber});});
    root.addEventListener('change',e=>{if(e.target.matches('[data-fold-radius]'))saveVisionChange({radius:bookVision.radius});});
  }
  function saveVisionChange(values){
    if(canWriteProjectSettings())void saveProjectSettings(values).catch(error=>{
      if(mapActive){notice=error.message;refreshAt=0;}
      else journalNotice(error.message);
    });
  }
  function renderJournal(){
    const save=storage.getState();
    $('chapter-records').textContent='线索 '+EVIDENCE_RECORDS.filter(([id])=>save.evidence[id]).length+' / 3';
    $('chapter-boss').textContent=save.stats.bossKills?'首领已讨伐':'首领待讨伐';
    journal.querySelectorAll('[data-sheet]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sheet===sheet));
    if(sheet==='contract'){
      const complete=EVIDENCE_RECORDS.every(([id])=>save.evidence[id]);
      const notes=EVIDENCE_RECORDS.map(([id,{title,note}],index)=>{
        const found=save.evidence[id];
        return '<article class="torn-note '+(found?'':'unrecorded')+'"><div class="note-stamp">'+(found?stampArt(archiveStamps[index],38):'<span>?</span>')+
          '</div><div><h3>'+title+'</h3><p>'+(found?note:'等待抄录')+'</p></div></article>';
      }).join('');
      content.innerHTML='<header class="contract-head"><div><p class="kicker">鸦栖村 · 村井悬赏</p><h2>守夜人的鹿蹄印</h2><p>沿西磨坊追查失踪案。村南马车可随时撤离。</p></div>'+
        '<span class="contract-stamp">'+stampArt('stamp_village',64)+'<i class="seal">'+wolf+'</i></span></header>'+
        '<div class="evidence-board">'+notes+'</div>'+(complete?'<div class="assembled-seal">'+stampArt('origami_array_seal',62)+'<b>鹿角蚀月阵眼</b></div>':'')+
        '<div class="controls-list">'+codes.map(([key,what])=>'<span class="control"><kbd>'+key+'</kbd> '+what+'</span>').join('')+'</div>'+
        '<p class="touch-guide">左侧摇杆移动，点按场景射箭，按住可连射。右侧可疾跑、翻滚、调查和拾取，点按左下角可用药或换箭。</p>';
    }else if(sheet==='kit'){
      const bag=save.stash.filter(i=>loadout.has(i.uid)).sort((a,b)=>b.slots-a.slots);
      const worn=bag.map(i=>card(i,{attrs:'data-equip="'+i.uid+'"',pressed:true,small:true})).join('');
      const stock=save.stash.map(i=>'<div class="stock-cell">'+card(i,{attrs:'data-equip="'+i.uid+'"',pressed:loadout.has(i.uid),small:true})+
        '<button type="button" class="stock-sell" data-sell="'+i.uid+'">售出</button></div>').join('');
      const shop=[...ARROW_TYPES,'medpatch','scancoil'].map(id=>card({id,count:ITEMS[id].buyCount},{attrs:'data-buy="'+id+'" aria-label="购入'+ITEMS[id].name+'，'+ITEMS[id].buyPrice+' 银币"'}).
        replace('</button>','<span class="price">'+coin+ITEMS[id].buyPrice+'</span></button>')).join('');
      const lab=[['pureLantern','pureheart','炼制永久提灯'],['display','riftcore','封存古树之心']].map(([key,id,label])=>
        save.research[key]?'<p class="research-done">'+rune+(key==='pureLantern'?'净化提灯 · 光圈 +1.5 m':'古树之心已封存')+'</p>':
        countBagItem(save.stash,id)?'<button class="research-card" type="button" data-research="'+key+'">'+itemArt(id,26)+label+'</button>':'').join('');
      content.innerHTML='<header class="tray-heading"><h2>炼金行囊</h2><span class="purse">'+coin+'<b id="silver-count"></b> 银币</span></header>'+
        '<div class="kit-bag"><span class="stitch-label">'+packedSlots(bag)+' / '+BAG_CAPACITY+' 格</span><div id="loadout-slots">'+worn+emptySlots(packedSlots(bag))+'</div></div>'+
        '<h3>马车仓库</h3><div class="stock-tray">'+(stock||'<span class="blank-stock">仓库已空</span>')+'</div>'+
        '<h3>商人货盘</h3><div class="merchant-tray">'+shop+'</div><div id="lab">'+lab+'</div>';
      animateNumber($('silver-count'),lastCoins,save.credits);lastCoins=save.credits;
    }else if(sheet==='beasts'){
      content.innerHTML='<h2>魔物生态图鉴</h2><div class="tarot-grid">'+Object.entries(ENEMIES).map(([key,def])=>
        '<button type="button" class="tarot" aria-pressed="false" data-beast="'+key+'"><span class="tarot-sky"></span>'+
        '<span class="tarot-cutout">'+creatureArt(key,key==='boss'?105:88)+'</span><b>'+def.title+'</b></button>').join('')+
        '</div><div id="beast-detail" class="torn-note" hidden></div>';
    }else{
      content.innerHTML='<div class="view-heading"><div><h2>纸页与镜头</h2>'+visionControls()+
        '<button type="button" class="brass-button" data-open-studio>打开调参工作台</button></div>'+heroArt(136)+'</div>';
    }
  }
  for(const b of journal.querySelectorAll('[data-sheet]'))b.disabled=false;
  drawAtlas($('brief-map'),{brief:true});renderJournal();journalNotice(pending.abandonedNotice??pending.storageError);
  journal.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const {sheet:tab,buy,sell,research,equip,beast}=b.dataset;
    if(tab&&tab!==sheet){
      unlockPaperAudio();paperSound('page');sheet=tab;
      const turn=++flipId;
      const change=()=>{if(turn!==flipId)return;renderJournal();content.scrollTop=0;journalNotice('');};
      if(reduced()){change();return;}
      content.classList.remove('turn-in');pulse(content,'turn-out');
      setTimeout(()=>{if(turn!==flipId)return;change();content.classList.remove('turn-out');pulse(content,'turn-in');},165);
    }
    if(equip){
      const stash=storage.getState().stash;
      if(loadout.has(equip))loadout.delete(equip);
      else if(packedSlots(stash.filter(i=>loadout.has(i.uid)||i.uid===equip))>BAG_CAPACITY){
        pulse($('loadout-slots'),'slot-shake');paperSound('deny');journalNotice(`行囊最多容纳${BAG_CAPACITY}格。`);return;
      }else loadout.add(equip);
      unlockPaperAudio();paperSound('slot');const scroll=content.scrollTop;renderJournal();content.scrollTop=scroll;pulse($('loadout-slots'),'slot-seat');
    }
    if(buy||sell||research){
      const scroll=content.scrollTop;
      const result=buy?storage.buySupply(buy):sell?storage.sellFromStash(sell):storage.submitResearch(research);
      if(sell&&result.ok&&!storage.getState().stash.some(i=>i.uid===sell))loadout.delete(sell);
      renderJournal();content.scrollTop=scroll;
      if(research&&result.ok)pulse($('lab'),'ritual-lit');
      paperSound(result.ok?(research?'resonance':'slot'):'deny');
      journalNotice(result.ok?(buy?'已购入 '+ITEMS[buy].name:sell?'换得 '+result.earned+' 枚银币':'炼金记录已盖印'):result.reason);
    }
    if(beast){
      const detail=$('beast-detail'),wasOpen=b.getAttribute('aria-pressed')==='true';
      journal.querySelectorAll('[data-beast]').forEach(tab=>tab.setAttribute('aria-pressed','false'));
      detail.hidden=wasOpen;
      if(!wasOpen){
        b.setAttribute('aria-pressed','true');
        const save=storage.getState(),count=save.stats.beasts?.[beast]??(beast==='boss'?save.stats.bossKills:0);
        detail.innerHTML='<div><h3>'+ENEMIES[beast].title+'</h3><p>'+ENEMIES[beast].detail+'</p><div class="weakness">'+rune+weaknesses[beast]+'</div></div><span class="kill-mark">击退<br><b>'+count+'</b></span>';
        pulse(detail,'deal');detail.scrollIntoView({block:'nearest',behavior:reduced()?'instant':'smooth'});
      }
      paperSound('page');
    }
    if(b.hasAttribute('data-open-studio'))$('workbench-toggle').click();
  });
  journal.addEventListener('pointermove',e=>{
    const b=e.target.closest('.tarot');if(!b||e.pointerType==='touch'||reduced())return;
    const r=b.getBoundingClientRect();
    b.style.setProperty('--mx',(e.clientX-r.left)/r.width-.5);b.style.setProperty('--my',(e.clientY-r.top)/r.height-.5);
  });
  journal.addEventListener('pointerout',e=>{
    const b=e.target.closest('.tarot');
    if(b&&!b.contains(e.relatedTarget)){b.style.removeProperty('--mx');b.style.removeProperty('--my');}
  });
  $('new-game').onclick=()=>actions.openBook();
  $('title-settings').onclick=()=>$('workbench-toggle').click();
  $('chapter-back').onclick=()=>actions.closeBook();
  $('start-btn').onclick=()=>{const result=actions.start([...loadout]);if(result?.reason)journalNotice(result.reason);};
  $('atlas-toggle').onclick=()=>actions.map();
  $('atlas-close').onclick=()=>actions.map(false);
  $('medicine').onclick=()=>actions.key('KeyQ');
  $('return-btn').onclick=()=>actions.back();
  $('retreat').onclick=()=>{
    if($('retreat').dataset.confirm==='yes')actions.abandon();
    else {$('retreat').dataset.confirm='yes';$('retreat').textContent='确认放弃委托';}
  };
  $('discard').onclick=()=>{
    for(const uid of marked)actions.drop(uid);
    marked.clear();refreshAt=0;paperSound('slot');
  };
  atlas.querySelectorAll('[data-map-zoom]').forEach(b=>b.onclick=()=>mapArt.zoomBy(Number(b.dataset.mapZoom)));
  $('bag-grid').onclick=e=>{
    const uid=e.target.closest('[data-mark]')?.dataset.mark;if(!uid)return;
    if(marked.has(uid)){
      marked.delete(uid);
    }else{
      marked.add(uid);
      if(pendingSwap){
        const result=actions.loot(pendingSwap.sourceId,pendingSwap.uid,[...marked]);
        if(result.ok){
          pendingSwap=null;marked.clear();notice='已替换，换出的物品留在原处。';
        }else{
          notice=result.reason??'取物失败';
          if(!result.needSwap){pendingSwap=null;marked.clear();}
        }
        paperSound(result.ok?'slot':'page');refreshAt=0;return;
      }
    }
    paperSound('slot');refreshAt=0;
  };
  $('loot-panel').onclick=e=>{
    if(e.target.closest('[data-cancel-swap]')){
      pendingSwap=null;marked.clear();notice='';refreshAt=0;return;
    }
    const pick=e.target.closest('[data-pick]')?.dataset.pick;if(!pick)return;
    if(!lootSource)return;
    marked.clear();
    const result=actions.loot(lootSource.id,pick,[]);
    pendingSwap=result.needSwap?{sourceId:lootSource.id,uid:pick}:null;
    notice=result.reason??(result.ok?'已收入行囊':'取物失败');
    paperSound(result.ok?'slot':result.needSwap?'page':'deny');
    refreshAt=0;
  };
  $('quick-loot').onclick=e=>{const uid=e.target.closest('[data-quick]')?.dataset.quick;if(uid)actions.quick(uid);};
  $('prompt').onclick=()=>actions.key('KeyE');
  $('guide-start').onclick=()=>actions.closeGuide();
  guide.addEventListener('cancel',e=>{e.preventDefault();actions.closeGuide();});
  atlas.addEventListener('cancel',e=>{e.preventDefault();actions.map(false);});

  function updateAtlas(run,player,explored,simTime,source){
    if(!mapActive||simTime<refreshAt)return;
    refreshAt=simTime+.20;mapArt.update(run,player,explored);
    if(pendingSwap&&(!source||source.id!==pendingSwap.sourceId||!source.items.some(i=>i.uid===pendingSwap.uid))){
      pendingSwap=null;marked.clear();notice='';
    }
    lootSource=source;
    const slots=usedSlots(run.bag);
    $('bag-count').textContent=slots+' / '+BAG_CAPACITY+' 格';
    const signature=JSON.stringify([run.bag,source?.id,source?.items,[...marked],notice,pendingSwap]);
    if(signature!==inventoryState){
      inventoryState=signature;
      const active=document.activeElement?.dataset;
      $('bag-grid').classList.toggle('replacing',Boolean(pendingSwap));
      $('bag-grid').innerHTML=run.bag.slice().sort((a,b)=>b.slots-a.slots).map(i=>card(i,{
        attrs:'data-mark="'+i.uid+'"',pressed:marked.has(i.uid),small:true,
      })).join('')+emptySlots(slots);
      $('loot-panel').innerHTML=source?'<h3>'+source.title+'</h3><div class="loot-tray">'+source.items.map(i=>
        card(i,{attrs:'data-pick="'+i.uid+'"',pressed:pendingSwap?.uid===i.uid,small:true})).join('')+'</div>':'';
      if(notice){
        const status=document.createElement('p');
        status.className='loot-empty';status.setAttribute('role','status');status.textContent=notice;
        $('loot-panel').append(status);
      }
      if(pendingSwap)$('loot-panel').insertAdjacentHTML('beforeend','<button class="cancel-swap" type="button" data-cancel-swap>取消替换</button>');
      $('discard').disabled=!marked.size||Boolean(pendingSwap);
      const focus=[...atlas.querySelectorAll('[data-mark],[data-pick]')].find(b=>active?.mark===b.dataset.mark&&active?.mark||active?.pick===b.dataset.pick&&active?.pick);
      focus?.focus({preventScroll:true});
    }
    $('atlas-note').textContent=folds.map(({id})=>{
      const state=run.folds[id];
      if(id==='A'&&run.puzzles.refold)return 'A 翻动中';
      if(id==='A'&&run.puzzles.millFace==='flat_b')return 'A 阁楼纸阶';
      return id+' '+(state.settled?'已展开':state.state==='opening'?'展开中':'未展开');
    }).join(' · ')+' · 驱魔火盆 '+run.lit.size+'/3';
  }
  function caption(id,title,line){
    const banner=$(id);
    banner.innerHTML='<strong></strong><span></span>';
    banner.firstElementChild.textContent=title;banner.lastElementChild.textContent=line;
    pulse(banner,'in-ink');
  }
  function setAnchor(node,target,project,run,lift){
    if(!target||!Number.isFinite(target.x)||!Number.isFinite(target.z)){node.classList.remove('anchored');return;}
    const floor=target.id==='mill-loft'?surfaceHeight(...puzzleNodes.millFlap.balcony,run):surfaceHeight(target.x,target.z,run);
    const screen=project(target.x,floor+lift,target.z);
    const bounds=node.getBoundingClientRect();
    const pad=Math.min(innerWidth/2,bounds.width/2+6);
    node.classList.toggle('anchored',screen.depth<1&&screen.x>0&&screen.x<innerWidth&&screen.y>-36&&screen.y<innerHeight);
    const left=Math.round(Math.max(pad,Math.min(innerWidth-pad,screen.x)))+'px';
    if(node.style.left!==left)node.style.left=left;
    const top=Math.round(Math.max(bounds.height*1.05+6,Math.min(innerHeight-102,screen.y)))+'px';
    if(node.style.top!==top)node.style.top=top;
  }
  return {
    title(focus=false){
      journal.hidden=journal.inert=true;
      journal.classList.remove('launching','return-open');
      title.hidden=false;
      if(focus)$('new-game').focus({preventScroll:true});
    },
    openBook(focus=true){
      unlockPaperAudio();paperSound('page');
      title.hidden=true;
      journal.hidden=journal.inert=false;
      journal.classList.remove('launching');
      journal.scrollTop=0;
      renderJournal();pulse(journal,'return-open');
      if(focus)journal.querySelector('.chapter-card.current').focus({preventScroll:true});
    },
    refreshArt(name){
      if(name==='witcher_icons'){
        drawAtlas($('brief-map'),{brief:true});
        inventoryState=quickState='';
        for(const button of arrowButtons){
          const id=button.dataset.item;
          button.querySelector('.arrow-stock-icon').innerHTML=itemArt(id,36)||ITEMS[id].mark;
        }
      }
      if(!journal.inert&&(name==='witcher_icons'||(name==='witcher_creatures'&&sheet==='beasts'))){
        const scroll=content.scrollTop;
        renderJournal();
        content.scrollTop=scroll;
      }
    },
    launch(){
      combat.reset();
      mapArt.reset();visited.clear();quickState='';promptTarget=quickTarget=rippleTarget=null;channel=null;previousHp=null;medicineCount=-1;
      hud.hidden=true;hud.classList.remove('field-ready');journal.inert=true;journal.classList.remove('return-open');
      pulse(journal,'launching');
      deferRegion=Infinity;
    },
    closeBook(){journal.hidden=true;},
    arrived(showGuide=true){
      journal.hidden=journal.inert=true;
      hud.hidden=false;
      hud.classList.add('field-ready');
      if(showGuide){
        this.openGuide();
      }else{
        caption('chapter-banner','第一章 · 鸦栖村与低语林谷','');
        clearTimeout(chapterTimer);chapterTimer=setTimeout(()=>$('chapter-banner').classList.remove('in-ink'),1800);
        deferRegion=performance.now()+1750;
      }
    },
    openGuide(){
      clearTimeout(guideClosing);
      guideActive=true;
      if(!guide.open)guide.showModal();
      guide.classList.remove('closing');pulse(guide,'opening');
      paperSound('page');
      $('guide-start').focus({preventScroll:true});
    },
    closeGuide(){
      if(!guideActive&&!guide.open)return;
      guideActive=false;
      guide.classList.remove('opening');guide.classList.add('closing');
      paperSound('seal');paperSound('page');
      guideClosing=setTimeout(()=>{if(guide.open)guide.close();},reduced()?0:210);
      caption('chapter-banner','第一章 · 鸦栖村与低语林谷','循黄色引导线前往村口告示牌与水井补给');
      clearTimeout(chapterTimer);chapterTimer=setTimeout(()=>$('chapter-banner').classList.remove('in-ink'),2400);
      deferRegion=performance.now()+2300;
    },
    isGuideOpen:()=>guideActive||guide.open,
    map(open,comparison='',incoming=null){
      if(open&&!mapActive){
        clearTimeout(mapClosing);
        mapActive=true;marked.clear();lootSource=null;pendingSwap=incoming;notice=comparison;refreshAt=0;inventoryState='';
        $('retreat').dataset.confirm='';$('retreat').textContent='放弃委托';
        if(!atlas.open)atlas.showModal();
        atlas.classList.remove('closing');pulse(atlas,'opening');
        paperSound('page');
      }
      if(!open&&mapActive){
        mapActive=false;atlas.classList.remove('opening');atlas.classList.add('closing');
        paperSound('page');marked.clear();pendingSwap=null;lootSource=null;
        mapClosing=setTimeout(()=>atlas.close(),reduced()?0:245);
      }
    },
    isMapOpen:()=>atlas.open,
    isAtlasRaised:()=>mapActive,
    potion(){pulse($('medicine'),'uncork');paperSound('potion');},
    soundWave(){pulse(document.querySelector('.moondial'),'noise-wave');},
    complete(target){
      rippleTarget=target;pulse($('interaction-ripple'),'ink-pop');pulse($('prompt'),'ink-complete');paperSound('scan');
    },
    anchors(project,run,player,heads,targetId){
      if(hud.hidden)return;
      hud.classList.toggle('in-combat',run.wasChased||run.elapsed-run.damagedAt<1);
      combat.draw(run,player,heads,project,targetId,mapActive);
      setAnchor($('prompt'),promptTarget,project,run,promptTarget?.kind==='beacon'?2.1:1.45);
      setAnchor($('quick-loot'),quickTarget,project,run,1.08);
      if(rippleTarget)setAnchor($('interaction-ripple'),rippleTarget,project,run,1.45);
    },
    back(){
      summary.classList.remove('settling');summary.classList.add('closing');
      setTimeout(()=>summary.close(),reduced()?0:290);
      const stash=storage.getState().stash;
      loadout=new Set([...loadout].filter(uid=>stash.some(i=>i.uid===uid)));
      this.openBook(false);journalNotice(storage.getStorageError());
      setTimeout(()=>$('start-btn').focus({preventScroll:true}),reduced()?0:300);
    },
    finish(result,route,explored,run){
      combat.reset();
      if(guide.open){clearTimeout(guideClosing);guide.close();guideActive=false;}
      if(atlas.open){clearTimeout(mapClosing);atlas.close();mapActive=false;}
      hud.classList.remove('field-ready');clearTimeout(regionTimer);clearTimeout(chapterTimer);
      $('chapter-banner').classList.remove('in-ink');$('region-banner').classList.remove('in-ink');
      setTimeout(()=>{if(!hud.classList.contains('field-ready'))hud.hidden=true;},300);
      const success=result.outcome==='extracted';
      $('verdict').className='verdict '+(success?'success':'failed');
      $('verdict').innerHTML=wolf+'<b>'+(success?'契约达成':'铩羽而归')+'</b>';
      $('summary-title').textContent=success?'平安归来':'返程手札';
      $('summary-reason').textContent=result.reason;
      $('summary-content').innerHTML='<p class="return-caption">'+(success?'已归档 '+result.records.length+' 段线索':'在途物资散失')+' · 击退 '+result.kills+' 只魔物</p>'+
        '<div class="return-cards">'+(success?result.bag.map((i,n)=>'<div style="--deal:'+n+'">'+card(i,{tag:'article'})+'</div>').join(''):'')+
        '</div><p class="purse">'+coin+'战利品估值 <b id="return-value">0</b> 银币</p>';
      drawAtlas($('return-map'),{run,explored,route});
      summary.classList.remove('closing');
      if(!summary.open)summary.showModal();
      pulse(summary,'settling');
      animateNumber($('return-value'),0,success?result.value:0,950);
      paperSound('page');setTimeout(()=>{if(summary.open)paperSound('seal');},reduced()?0:950);
    },
    update(run,player,weapon,target,explored,source){
      if(hud.hidden)return;
      const seconds=Math.ceil(Math.max(0,run.duration-run.elapsed)),moon=1-seconds/run.duration;
      $('time-label').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      $('moon-orbit').setAttribute('transform','rotate('+(-63+126*moon)+' 130 96)');
      document.querySelector('.moondial').style.setProperty('--eclipse',moon);
      const hp=run.hp/run.maxHp;
      if(previousHp===null)$('hp-trail').classList.add('instant');
      if(hp!==previousHp){
        $('hp-trail').style.transform='scaleX('+hp+')';$('hp-fill').style.transform='scaleX('+hp+')';
        $('hp-label').textContent=Math.ceil(run.hp)+' / '+run.maxHp;previousHp=hp;
        requestAnimationFrame(()=>$('hp-trail').classList.remove('instant'));
      }
      document.querySelector('.hp-shell').classList.toggle('low-hp',hp<.3);
      const staminaPoints=Math.floor(run.stamina+1e-8);
      staminaFill.style.transform=`scaleX(${run.stamina/run.maxStamina})`;
      stamina.setAttribute('aria-valuemax',run.maxStamina);
      stamina.setAttribute('aria-valuenow',staminaPoints);
      staminaLabel.textContent=`${staminaPoints} / ${run.maxStamina}`;
      const medicine=countBagItem(run.bag,'medpatch');
      if(medicine!==medicineCount){
        $('medicine-count').textContent=medicine;
        $('medicine').style.setProperty('--liquid',Math.min(.86,.28+medicine*.2));
        $('medicine').disabled=!medicine;medicineCount=medicine;
      }
      for(const button of arrowButtons){
        const id=button.dataset.item, count=countBagItem(run.bag,id);
        button.hidden=false;button.disabled=count===0;
        button.setAttribute('aria-pressed',id===weapon.arrowId);
        const counter=button.querySelector('.arrow-count');
        if(counter.textContent===String(count))continue;
        counter.textContent=count;
        button.title=`${ITEMS[id].name} × ${count}（按 1 切换）`;
        button.setAttribute('aria-label',button.title);
      }
      arrowStock.hidden=false;
      const zone=landmarks.reduce((best,z)=>Math.hypot(z.x-player.x,z.z-player.z)<Math.hypot(best.x-player.x,best.z-player.z)?z:best,landmarks[0]);
      $('region-label').textContent=zone.title;$('clue-label').textContent='线索 '+run.records.size+' / 3';
      $('local-weather').textContent=zone.id==='mill'?(run.tide.phase==='dry'?'踏石露出':run.tide.phase==='warning'?'腐水上涨':'浅滩淹没')+' · '+Math.ceil(run.tide.remaining)+' 秒':zone.id==='ring'?'驱魔火 '+run.lit.size+' / 3':'';
      if(!mapActive&&!visited.has(zone.id)&&performance.now()>deferRegion){
        visited.add(zone.id);caption('region-banner',zone.title,fieldPoems[zone.id]);
        clearTimeout(regionTimer);regionTimer=setTimeout(()=>$('region-banner').classList.remove('in-ink'),2200);
      }
      const scan=run.evac??run.scan;
      const progress=run.evac?1-run.evac.remaining/run.evac.waitSeconds:run.scan?run.scan.elapsed/run.scan.duration:0;
      const sign=$('prompt');
      promptTarget=scan??(source&&target?.id===source.id?null:target);
      sign.hidden=!promptTarget;sign.classList.toggle('charging',Boolean(scan));
      if(promptTarget){
        const text=scan?.title??target.actionLabel;
        if(channel!==text){
          channel=text;sign.innerHTML='<span class="interaction-key"><kbd>E</kbd></span><span></span>';
          sign.lastElementChild.textContent=text;
        }
        sign.style.setProperty('--read',Math.min(1,progress)*100+'%');
      }
      const quick=$('quick-loot');
      quickTarget=!mapActive&&!scan&&source?.items.length?source:null;
      quick.hidden=!quickTarget;
      if(quickTarget){
        const sig=JSON.stringify([source.id,source.items,run.bag.length]);
        if(sig!==quickState){
          quickState=sig;quick.innerHTML='<header><b></b><kbd>F</kbd></header><div class="loot-tray">'+
            source.items.map(i=>card(i,{attrs:'data-quick="'+i.uid+'"',small:true})).join('')+'</div>';
          quick.querySelector('b').textContent=source.title;
          pulse(quick,'deal');
        }
      }else quickState='';
      $('notice').textContent=run.notices.at(-1)?.text??'';
      updateAtlas(run,player,explored,run.elapsed,source);
    },
  };
}


