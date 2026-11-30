
import {bookVision,saveBookVision,observeBookVision} from './book-vision.js';
import {itemArt,stampArt,creatureArt,heroArt} from './journal-art.js';
import {paperSound,unlockPaperAudio} from './paper-sound.js';
import {ITEMS} from './extraction-data.js';
import {usedSlots,countBagItem} from './ship-storage.js';
import {EVIDENCE_RECORDS} from './level-story.js';
import {ENEMIES} from './monster-data.js';
import {folds,zones,surfaceHeight,puzzleNodes} from './rift-map.js';
import {drawAtlas,createAtlasInteraction} from './atlas.js';

const $=id=>document.getElementById(id);
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const wolf='<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#wolf-symbol"/></svg>';
const rune='<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#rune-symbol"/></svg>';
const coin='<i class="coin-stack" aria-hidden="true"></i>';
const codes=[['W A S D','移动'],['Shift','冲刺'],['空格','闪避'],['左键','连弩'],['E','提灯'],['F','拾取'],['Q','魔药'],['R','装矢'],['Tab','手札']];
const fieldPoems={village:'万家灯火，只余一人未归。',mill:'水轮数着旧日，芦花把名字藏下。',fisher:'河湾空着一盏灯，网里只剩水声。',watch:'高处风甚，吹不散林底余声。',weald:'根脉相连，脚下皆是低语。',barrow:'雾替无碑之人守夜。',ring:'草木有灵，借三焰照见旧契。',hollow:'冷泉过石，带走从未干透的墨。',summit:'鹿角托起长夜，树根饮尽余晖。'};
const weaknesses={skitter:'扑击后露出侧身',prism:'借立石挡住咒火',shell:'诱其冲锋撞墙',barghest:'侧闪避开腾跃',boss:'先断祭坛东西腐根'};
const archiveStamps=['stamp_village','stamp_mill','stamp_ring'];

function card(item,{attrs='',small=false,pressed=null,tag='button'}={}){
  const def=ITEMS[item.id], count=item.count>1?' × '+item.count:'';
  const slots=item.slots??def.slots;
  return '<'+tag+(tag==='button'?' type="button"':'')+' class="goods-card '+(small?'goods-small ':'')+(slots>1?'wide':'')+'" '+attrs+
    (pressed===null?'':' aria-pressed="'+pressed+'"')+'>'+itemArt(item.id,small?31:42)+'<strong>'+def.name+count+'</strong>'+
    '<small>'+slots+' 格</small>'+(def.useDesc?'<span class="goods-tip">'+def.useDesc+'</span>':'')+'</'+tag+'>';
}
const emptySlots=bag=>'<i class="empty-slot" aria-hidden="true"></i>'.repeat(Math.max(0,6-usedSlots(bag)));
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

export function createUI(storage,actions){
  const journal=$('journal'), hud=$('hud'), atlas=$('atlas'), summary=$('summary'), content=$('journal-content');
  const mapArt=createAtlasInteraction($('live-map'),$('map-tooltip'),$('map-zoom'),$('remove-pin'),pin=>{paperSound('pin');actions.pin(pin);});
  let sheet='contract', flipId=0, lastCoins=storage.getState().credits;
  let loadout=new Set(storage.getState().stash.filter(i=>i.id==='ammo'||i.id==='medpatch').slice(0,2).map(i=>i.uid));
  const marked=new Set(), visited=new Set();
  let notice='',refreshAt=0,inventoryState='',quickState='',mapClosing=0,mapActive=false;
  let promptTarget=null,quickTarget=null,channel=null,previousHp=null,lastMag=-1,lastReload=false,medicineCount=-1;
  let deferRegion=0,regionTimer,chapterTimer,rippleTarget=null;
  const journalNotice=text=>{$('journal-status').textContent=text??'';};
  const pending=storage.consumeStatusNotices();

  const visionControls=()=>'<fieldset class="vision-controls"><legend>立体书视效</legend>'+
    '<button type="button" class="paper-switch" role="switch" data-fold-motion aria-checked="'+bookVision.folding+'"><span>周围剪纸翻起</span><i></i></button>'+
    '<label>感知范围 <input type="range" min="8" max="34" step=".1" data-fold-radius value="'+bookVision.radius+
    '"><output data-fold-value>'+bookVision.radius+' m</output></label></fieldset>';
  $('atlas-settings').innerHTML=visionControls();
  observeBookVision(()=>{
    document.querySelectorAll('[data-fold-motion]').forEach(b=>b.setAttribute('aria-checked',bookVision.folding));
    document.querySelectorAll('[data-fold-radius]').forEach(b=>b.value=bookVision.radius);
    document.querySelectorAll('[data-fold-value]').forEach(b=>b.textContent=bookVision.radius+' m');
  });
  for(const root of [journal,atlas]){
    root.addEventListener('click',e=>{
      if(e.target.closest('[data-fold-motion]')){saveBookVision({folding:!bookVision.folding});paperSound('slot');}
    });
    root.addEventListener('input',e=>{if(e.target.matches('[data-fold-radius]'))saveBookVision({radius:e.target.valueAsNumber});});
  }
  function renderJournal(){
    const save=storage.getState();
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
        '<div class="controls-list">'+codes.map(([key,what])=>'<span class="control"><kbd>'+key+'</kbd> '+what+'</span>').join('')+'</div>';
    }else if(sheet==='kit'){
      const bag=save.stash.filter(i=>loadout.has(i.uid)).sort((a,b)=>b.slots-a.slots);
      const worn=bag.map(i=>card(i,{attrs:'data-equip="'+i.uid+'"',pressed:true,small:true})).join('');
      const stock=save.stash.map(i=>'<div class="stock-cell">'+card(i,{attrs:'data-equip="'+i.uid+'"',pressed:loadout.has(i.uid),small:true})+
        '<button type="button" class="stock-sell" data-sell="'+i.uid+'">售出</button></div>').join('');
      const shop=['ammo','medpatch','scancoil'].map(id=>card({id,count:ITEMS[id].buyCount},{attrs:'data-buy="'+id+'" aria-label="购入'+ITEMS[id].name+'，'+ITEMS[id].buyPrice+' 银币"'}).
        replace('</button>','<span class="price">'+coin+ITEMS[id].buyPrice+'</span></button>')).join('');
      const lab=[['pureLantern','pureheart','炼制永久提灯'],['display','riftcore','封存古树之心']].map(([key,id,label])=>
        save.research[key]?'<p class="research-done">'+rune+(key==='pureLantern'?'净化提灯 · 光圈 +1.5 m':'古树之心已封存')+'</p>':
        countBagItem(save.stash,id)?'<button class="research-card" type="button" data-research="'+key+'">'+itemArt(id,26)+label+'</button>':'').join('');
      content.innerHTML='<header class="tray-heading"><h2>炼金行囊</h2><span class="purse">'+coin+'<b id="silver-count"></b> 银币</span></header>'+
        '<div class="kit-bag"><span class="stitch-label">'+usedSlots(bag)+' / 6 格</span><div id="loadout-slots">'+worn+emptySlots(bag)+'</div></div>'+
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
      else if(usedSlots(stash.filter(i=>loadout.has(i.uid)||i.uid===equip))>6){
        pulse($('loadout-slots'),'slot-shake');paperSound('deny');journalNotice('行囊最多容纳六格。');return;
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
  $('start-btn').onclick=()=>{const result=actions.start([...loadout]);if(result?.reason)journalNotice(result.reason);};
  $('atlas-toggle').onclick=()=>actions.map();
  $('atlas-close').onclick=()=>actions.map(false);
  $('dash-ring').onclick=()=>actions.key('Space');
  $('reload').onclick=()=>actions.key('KeyR');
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
    if(marked.has(uid))marked.delete(uid);else marked.add(uid);
    paperSound('slot');refreshAt=0;
  };
  $('loot-panel').onclick=e=>{
    const pick=e.target.closest('[data-pick]')?.dataset.pick;if(!pick)return;
    const result=actions.loot(pick,[...marked]);
    notice=result.ok?'已收入行囊':result.reason??'取物失败';
    if(result.ok){marked.clear();paperSound('slot');}
    else paperSound('deny');
    refreshAt=0;
  };
  $('quick-loot').onclick=e=>{const uid=e.target.closest('[data-quick]')?.dataset.quick;if(uid)actions.quick(uid);};
  $('prompt').onclick=()=>actions.key('KeyE');
  atlas.addEventListener('cancel',e=>{e.preventDefault();actions.map(false);});

  function updateAtlas(run,player,explored,simTime,source){
    if(!mapActive||simTime<refreshAt)return;
    refreshAt=simTime+.20;mapArt.update(run,player,explored);
    $('bag-count').textContent=usedSlots(run.bag)+' / 6 格';
    const signature=JSON.stringify([run.bag,source?.id,source?.items,[...marked],notice]);
    if(signature!==inventoryState){
      inventoryState=signature;
      const active=document.activeElement?.dataset;
      $('bag-grid').innerHTML=run.bag.slice().sort((a,b)=>b.slots-a.slots).map(i=>card(i,{
        attrs:'data-mark="'+i.uid+'"',pressed:marked.has(i.uid),small:true,
      })).join('')+emptySlots(run.bag);
      $('loot-panel').innerHTML=source?'<h3>'+source.title+'</h3><div class="loot-tray">'+source.items.map(i=>
        card(i,{attrs:'data-pick="'+i.uid+'"',small:true})).join('')+'</div>':'';
      if(notice)$('loot-panel').insertAdjacentHTML('beforeend','<p class="loot-empty" role="status"></p>');
      if(notice)$('loot-panel').lastElementChild.textContent=notice;
      $('discard').disabled=!marked.size;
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
    const pad=Math.min(133,innerWidth*.26);
    node.classList.toggle('anchored',screen.depth<1&&screen.x>0&&screen.x<innerWidth&&screen.y>-36&&screen.y<innerHeight);
    const left=Math.round(Math.max(pad,Math.min(innerWidth-pad,screen.x)))+'px';
    if(node.style.left!==left)node.style.left=left;
    const top=Math.round(Math.max(92,Math.min(innerHeight-102,screen.y)))+'px';
    if(node.style.top!==top)node.style.top=top;
  }
  const arrows=Array.from({length:8},(_,i)=>'<i class="fan-arrow" style="--i:'+i+'"></i>').join('');
  $('bolt-fan').innerHTML=arrows;
  const fan=[...$('bolt-fan').children];

  return {
    refreshArt(name){
      if(name==='witcher_icons'){
        drawAtlas($('brief-map'),{brief:true});
        inventoryState=quickState='';
      }
      if(!journal.inert&&(name==='witcher_icons'||(name==='witcher_creatures'&&sheet==='beasts')||(name==='witcher_hero'&&sheet==='settings'))){
        const scroll=content.scrollTop;
        renderJournal();
        content.scrollTop=scroll;
      }
    },
    launch(){
      mapArt.reset();visited.clear();quickState='';promptTarget=quickTarget=rippleTarget=null;channel=null;previousHp=null;lastMag=-1;medicineCount=-1;
      hud.hidden=false;hud.classList.remove('field-ready');journal.inert=true;journal.classList.remove('return-open');
      pulse(journal,'launching');
      setTimeout(()=>journal.classList.add('departed'),reduced()?0:650);
      deferRegion=Infinity;
    },
    arrived(){
      hud.classList.add('field-ready');
      caption('chapter-banner','初卷 · 鸦栖村与低语密林','');
      clearTimeout(chapterTimer);chapterTimer=setTimeout(()=>$('chapter-banner').classList.remove('in-ink'),1800);
      deferRegion=performance.now()+1750;
    },
    map(open,comparison=''){
      if(open&&!mapActive){
        clearTimeout(mapClosing);
        mapActive=true;marked.clear();notice=comparison;refreshAt=0;inventoryState='';
        $('retreat').dataset.confirm='';$('retreat').textContent='放弃委托';
        if(!atlas.open)atlas.showModal();
        atlas.classList.remove('closing');pulse(atlas,'opening');
        paperSound('page');
      }
      if(!open&&mapActive){
        mapActive=false;atlas.classList.remove('opening');atlas.classList.add('closing');
        paperSound('page');marked.clear();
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
    anchors(project,run){
      if(hud.hidden)return;
      setAnchor($('prompt'),promptTarget,project,run,promptTarget?.kind==='beacon'?2.1:1.45);
      setAnchor($('quick-loot'),quickTarget,project,run,1.08);
      if(rippleTarget)setAnchor($('interaction-ripple'),rippleTarget,project,run,1.45);
    },
    back(){
      summary.classList.remove('settling');summary.classList.add('closing');
      setTimeout(()=>summary.close(),reduced()?0:290);
      journal.inert=false;journal.classList.remove('departed','launching');pulse(journal,'return-open');
      const stash=storage.getState().stash;
      loadout=new Set([...loadout].filter(uid=>stash.some(i=>i.uid===uid)));
      renderJournal();journalNotice(storage.getStorageError());
      setTimeout(()=>$('start-btn').focus({preventScroll:true}),reduced()?0:300);
    },
    finish(result,route,explored,run){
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
    update(run,player,weapon,time,target,explored,source){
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
      const medicine=countBagItem(run.bag,'medpatch');
      if(medicine!==medicineCount){
        $('medicine-count').textContent=medicine;
        $('medicine').style.setProperty('--liquid',Math.min(.86,.28+medicine*.2));
        $('medicine').disabled=!medicine;medicineCount=medicine;
      }
      $('bolts').textContent=run.reloading?'装填中':weapon.mag+' / '+countBagItem(run.bag,'ammo');
      if(weapon.mag!==lastMag||lastReload!==run.reloading){
        fan.forEach((arrow,i)=>{
          arrow.style.setProperty('--delay',i*55+'ms');
          arrow.classList.toggle('loaded',i<weapon.mag);
          arrow.classList.toggle('loading',run.reloading&&i>=weapon.mag);
        });
        lastMag=weapon.mag;lastReload=run.reloading;
      }
      $('dash-ring').style.setProperty('--dash',Math.min(100,Math.max(0,1-(run.dashReadyAt-time)/run.dashCooldown)*100)+'%');
      const zone=zones.reduce((best,z)=>Math.hypot(z.x-player.x,z.z-player.z)<Math.hypot(best.x-player.x,best.z-player.z)?z:best,zones[0]);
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
      updateAtlas(run,player,explored,time,source);
    },
  };
}

