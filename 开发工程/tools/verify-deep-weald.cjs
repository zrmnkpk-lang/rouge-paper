// Run against npm run dev. Staging and render inspection are injected into this
// browser session only. Movement, shots, damage, roots and UI use the game loop.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const useWorkbenchFixture=require('./workbench-fixture.cjs');
const out=process.env.WEALD_OUTPUT||path.resolve(__dirname,'../output/deep-weald');
const base=new URL('?entry=quick',process.env.WEALD_URL||'http://127.0.0.1:5226/alien-explorer/').href;
const fixture=`
window.qa={
  ctx:()=>({run,player,weapon,view}),
  reset(only){
    startView(false,[{id:'ammo',uid:'qa-ammo',count:24,slots:1},{id:'medpatch',uid:'qa-med',count:2,slots:1}]);
    if(only)for(const e of run.enemies)e.active=only.includes(e.id);
    updateHUD();render(0);
  },
  place(x,z){
    Object.assign(player,{x,z,floorY:surfaceHeight(x,z,run),speed:0});
    Object.assign(previousPose,player);keys.clear();pointer=null;
    view.cameraFollow(player,1);updateHUD();render(0);
  },
  draw:()=>render(0),clock(t){time=run.elapsed=t;visualTime=t;hudAt=t;},
  until(test,frames=180){
    for(let i=0;i<frames;i++){step();visualTime+=stepSeconds;if(test()){render(0);return true;}}
    render(0);return false;
  },
  waitForShot(){
    return this.until(()=>weapon.readyAt<=time+1e-5&&hasStamina(run,bookVision.attackStaminaCost),90);
  },
  walk(points){
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[x,z]=points[i],dx=x-a,dz=z-b,len=Math.hypot(dx,dz);
      const arrived=this.until(()=>{
        const t=Math.min(1,((player.x-a)*dx+(player.z-b)*dz)/(len*len)+.54/len);
        const vx=a+dx*t-player.x,vz=b+dz*t-player.z;keys.clear();
        if(Math.hypot(player.x-x,player.z-z)<.13)return true;
        if(Math.abs(vx)>.414*Math.abs(vz))keys.add(vx>0?'KeyD':'KeyA');
        if(Math.abs(vz)>.414*Math.abs(vx))keys.add(vz>0?'KeyS':'KeyW');
        return false;
      },Math.ceil((len+3)*18));keys.clear();
      if(!arrived)throw Error('walk blocked at '+[player.x,player.z]+' toward '+[x,z]);
    }
    updateHUD();render(0);return [player.x,player.z];
  }
};
`;
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:false,args:['--no-proxy-server']});
  const errors=[],checks=[],samples={};
  function check(condition,label){assert.ok(condition,label);checks.push(label);console.log(label);}
  try{
    const page=await browser.newPage({viewport:{width:1360,height:820},reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:await response.text()+fixture});});
    await useWorkbenchFixture(page);
    await page.goto(base);
    await page.waitForFunction(()=>!document.querySelector('#start-btn').disabled,null,{timeout:90000});
    await page.click('#start-btn');await page.evaluate(()=>advanceTime(60));
    const step=ms=>page.evaluate(ms=>advanceTime(ms),ms);
    const stage=(x,z)=>page.evaluate(([x,z])=>qa.place(x,z),[x,z]);
    const fresh=ids=>page.evaluate(ids=>qa.reset(ids),ids);
    async function snap(name){
      await page.waitForFunction(()=>![...document.querySelectorAll('.ink-banner.in-ink')].some(b=>getComputedStyle(b).visibility==='visible'));
      await page.evaluate(()=>qa.draw());
      await page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:90,timeout:45000});
    }
    const bar=id=>page.locator('[data-actor="'+id+'"]');
    const state=()=>page.evaluate(()=>JSON.parse(render_game_to_text()));
    async function studioFlag(name,value){
      await page.keyboard.press('F2');
      const input=page.locator('#workbench [name="'+name+'"]');
      await input.evaluate(n=>n.closest('details').open=true);
      if(await input.getAttribute('aria-checked')!==String(value))await input.click();
      await page.keyboard.press('F2');await page.evaluate(()=>qa.draw());
    }
    async function shoot(id){
      const ready=await page.evaluate(()=>qa.waitForShot());
      if(!ready){
        const {outcome,hp,stamina}=await state();
        assert.fail(`Cannot start bow shot at ${id} (${outcome??'active'}, HP ${hp}, stamina ${stamina.value})`);
      }
      const s=await state(),point=(s.puzzles.targets.find(t=>t.id===id)||s.seenEnemies.find(e=>e.id===id))?.screen;
      assert.ok(point&&point.x>0&&point.x<1360&&point.y>0&&point.y<820,'on-screen target '+id+' '+JSON.stringify(point));
      await page.mouse.click(point.x,point.y);
    }
    await page.evaluate(()=>{
      const {view}=qa.ctx(),render=view.renderer.render;
      view.renderer.render=function(scene,camera){if(camera===view.camera)window.testScene=scene;return render.call(this,scene,camera);};
      qa.draw();
    });
    const census=await page.evaluate(async()=>{
      const {WEALD,zones,animals,trails,villageArea,cover}=await import('./src/core/weald-map.js'),{run}=qa.ctx();
      const {moveEntityWithCollisions,hasLineOfSight,isSegmentBlocked}=await import('./src/core/extraction-data.js');
      const probe={...run,puzzles:{...run.puzzles,totemUnlocked:true}};
      const failures=[];let legs=0;
      function traverse(id,points,r,type){
        for(let i=1;i<points.length;i++){
          const [x,z]=points[i-1],[u,v]=points[i],body={x,z,type};
          moveEntityWithCollisions(body,u-x,v-z,1,r,probe,true);legs++;
          if(Math.hypot(body.x-u,body.z-v)>.45)failures.push([id,i,body]);
        }
      }
      for(const t of trails)traverse(t.id,t.points,.34);
      for(const e of run.enemies)traverse(e.id,e.waypoints.map(p=>[p.x,p.z]),e.radius,e.type);
      const walls=cover.map(s=>{
        const x=(s.ax+s.bx)/2,z=(s.az+s.bz)/2,y=WEALD.heightAt(x,z),dx=s.bx-s.ax,dz=s.bz-s.az;
        const args=[x-dz,z+dx,x+dz,z-dx];
        return hasLineOfSight(...args,{...probe,solidSegments:[s]})&&
          isSegmentBlocked(args[0],y+.85,args[1],args[2],y+.85,args[3],probe);
      });
      const roster={};
      for(const e of run.enemies.filter(e=>!e.isBoss)){
        (roster[e.squad]??=[]).push([e.type,e.homeX,e.homeZ]);
      }
      return {zones:zones.length,squads:WEALD.patrols.length,reserves:WEALD.reserves.length,units:run.enemies.length,roster,
        t0:animals.filter(([,x,z])=>villageArea(x,z)).length,legs,failures,cover:walls};
    });
    check(census.zones===12&&census.squads===18&&census.reserves===6&&census.units===32&&census.t0===9,'12 districts, 18 resident squads, 6 reserves, separate boss and 9 village animals');
    assert.deepEqual(census.roster,{
      M1:[['skitter',-46,45]],M2a:[['skitter',-67,18]],M2b:[['skitter',-60,14]],
      M3:[['skitter',-82,33],['skitter',-76,28]],M4:[['skitter',-76,1]],M5:[['prism',-65,-17]],
      M6:[['skitter',-34,-12],['skitter',-36,-9]],M7:[['shell',-22,-19]],
      M8a:[['prism',-13,-16]],M8b:[['prism',-15,-24]],
      M9:[['shell',30,11],['prism',35,8],['skitter',22,7]],M10:[['shell',45,-14]],
      M11:[['prism',59,-22],['skitter',50,-27]],M12:[['prism',66,-35]],
      M13:[['shell',36,-33],['prism',40,-44]],M14:[['barghest',-40,-41],['barghest',-26,-61]],
      M15:[['barghest',-5,-36]],M16:[['barghest',48,-61]],
      R1:[['barghest',-32,-25]],R2:[['barghest',0,16]],R3:[['prism',26,20]],
      R4:[['prism',38,-39]],R5:[['shell',62,-25]],R6:[['barghest',52,-67]],
    });
    checks.push('every resident and reserve has its authored species, squad and starting position');
    assert.deepEqual(census.failures,[]);check(census.cover.length===18&&census.cover.every(Boolean),'all road and patrol legs pass collision; all nine cover pairs block bolts with sight over the top');
    samples.layout={legs:census.legs,coverPieces:census.cover.length};
    await fresh([]);await step(4100);check(await bar('hunter').evaluate(n=>n.style.opacity==='0'),'hero bar fades after 3.5 s at full health');
    const routes=await page.evaluate(async()=>Object.fromEntries((await import('./src/core/weald-map.js')).trails.map(t=>[t.id,t.points])));
    const walk=points=>page.evaluate(points=>qa.walk(points),points);
    await stage(...routes['fish-weir'][0]);await walk(routes['fish-weir'].slice(0,2));await snap('fish-weir');await walk(routes['fish-weir'].slice(1));
    await page.keyboard.down('a');await step(1200);await page.keyboard.up('a');
    const reverse=(await state()).player;
    check(reverse.x> -43,'walked entire fish weir downstream; return from the reedwalk is blocked');
    await stage(...routes['watch-ascent'][0]);await walk(routes['watch-ascent']);await page.keyboard.press('e');await step(1000);
    check((await state()).container==='wolf-cache'&&await page.evaluate(()=>qa.ctx().run.containers.find(c=>c.id==='wolf-cache').items.some(i=>i.id==='ammo')),'watchtower ascent reaches the wolf crag and its guaranteed silver bolts');
    await page.keyboard.press('f');await snap('wolf-crag');await walk(routes['wolf-traverse']);await walk(routes.summit.slice(2,5));
    await stage(...routes['barrow-shelf'][0]);await walk(routes['barrow-shelf']);
    await stage(...routes['east-ascent'][0]);await walk(routes['east-ascent'].slice(0,6));await snap('east-stairs');await walk(routes['east-ascent'].slice(5));
    check(Math.hypot((await state()).player.x-64,(await state()).player.z+68)<.3,'cross-ridge climb, overlook and all switchbacks reach their destinations on foot');
    await stage(-77,5.8);await page.evaluate(()=>qa.clock(37.96));await step(120);
    check((await state()).tide.phase==='warning','ford switches to its twelve-second bubble warning at 38 s');await snap('tide-warning');

    await fresh([]);
    for(const [x,z,id] of [[-15,-24,'bell-weald'],[38,-4,'bell-ring'],[36,-33,'bell-stairs']]){
      await stage(x,z);await shoot(id);
      await page.evaluate(id=>qa.until(()=>qa.ctx().run.puzzles.bells.has(id),62),id);
      check((await state()).puzzles.bells.includes(id),'a real bolt rings '+id+' from the ridge, overlook or switchback with the default camera');
      if(id==='bell-ring')await snap('barrow-overlook');
    }

    await fresh();await stage(-46,49.7);await studioFlag('alwaysShowEnemyHp',true);
    check(!(await bar('reed-ambush').isVisible()),'unrevealed mushroom has no health bar in always-visible mode');
    await stage(-46,46.5);await step(100);check(await bar('reed-ambush').isVisible(),'approaching awakens the mushroom and reveals its three paper cells');
    await fresh(['fisher-ghoul','fisher-twin']);await stage(-86,32);await step(120);
    await shoot('bell-fisher');
    assert.ok(await page.evaluate(()=>qa.until(()=>qa.ctx().run.puzzles.bells.has('bell-fisher'),60)),'fisher bell receives the shot');
    check(await page.evaluate(()=>{
      const {run}=qa.ctx();return run.enemies.filter(e=>e.encounter==='M3').every(e=>e.aiState==='investigate'&&e.luredUntil>run.elapsed);
    }),'the fisher bell draws both ghouls away from the nest together');
    await fresh();await stage(29,13.8);
    const team=await page.evaluate(()=>{
      const {run}=qa.ctx(),seen=new Set();let orb=false;
      qa.until(()=>{for(const e of run.enemies.filter(e=>e.encounter==='M9'))if(['warning','charge'].includes(e.action))seen.add(e.type);
        orb||=run.hostile.length>0;return orb&&seen.size===3;},240);
      return {roles:[...seen],orb};
    });
    check(team.orb&&team.roles.includes('shell')&&team.roles.includes('prism'),'M9 front-line golem and rear wisp attack together with a live projectile');await snap('barrow-encounter');
    await studioFlag('alwaysShowEnemyHp',false);
    await fresh(['wall-golem']);await stage(-23.15,-19);await step(80);
    check(await bar('wall-golem').evaluate(n=>!n.hidden&&n.classList.contains('guarding')),'golem raises its seven-cell shield badge');
    await page.evaluate(()=>{
      const {run}=qa.ctx(),golem=run.enemies.find(e=>e.id==='wall-golem');
      golem.action='approach';golem.readyAt=run.elapsed+.43;
    });
    await shoot('wall-golem');
    const deflected=await page.evaluate(()=>qa.until(()=>{
      const {weapon}=qa.ctx();return weapon.fired===1&&weapon.bolts.length===0&&weapon.sparks.some(s=>s.kind==='shield');
    },60));
    check(deflected&&(await state()).seenEnemies.find(e=>e.id==='wall-golem').hp===7,'frontal bolt deflects from raised stone shield');
    check(await page.evaluate(()=>qa.until(()=>qa.ctx().run.puzzles.brokenWalls.size,120)),'golem charge breaks the strata wall');
    check(await bar('wall-golem').evaluate(n=>n.classList.contains('stunned')),'shield breaks into the gold stun badge');
    await shoot('wall-golem');
    await page.evaluate(()=>qa.until(()=>qa.ctx().run.enemies.find(e=>e.id==='wall-golem').hp<7,60));
    check((await state()).seenEnemies.find(e=>e.id==='wall-golem').hp===5.5,'stunned target takes 1.5 HP and shows the partial cell');await snap('broken-shield');

    await page.evaluate(async()=>{const {applyBookVision}=await import('./src/core/book-vision.js');applyBookVision({camDistance:22,camFov:38,autoNight:false,night:.9,autoRain:false,rain:.92});});
    for(const type of ['skitter','prism','shell','barghest','boss']){
      const subject=await page.evaluate(type=>{
        const id=qa.ctx().run.enemies.find(e=>e.type===type).id;qa.reset([id]);qa.place(4,type==='boss'?-62.2:-59.8);
        const {run}=qa.ctx(),e=run.enemies.find(e=>e.id===id);
        Object.assign(e,{x:4,z:-65,homeX:4,homeZ:-65,concealed:false,aiState:'chase',action:'recover',until:3,heading:.9});
        qa.until(()=>true);return id;
      },type);
      const s=await state(),e=s.seenEnemies.find(e=>e.id===subject);
      if(type!=='boss'){
        check(!await bar(subject).isVisible(),type+' smart bar hides at full health during recovery');
        await page.mouse.move(e.screen.x,e.screen.y);await page.evaluate(()=>qa.draw());
        assert.ok(await bar(subject).isVisible(),'reticle locks '+type);
      }
      await shoot(subject);
      const sample=await page.evaluate(id=>{
        const {run,view}=qa.ctx(),e=run.enemies.find(e=>e.id===id);
        qa.until(()=>e.hitUntil>run.elapsed,46);
        const mesh=testScene.getObjectByName('witcher_creatures.png'),attr=mesh.geometry.getAttribute('character'),node=document.querySelector('[data-actor="'+id+'"]');
        const h=view.heads.get(id),screen=view.project(h.x,h.y,h.z);
        return {hit:attr.getZ(0),size:attr.itemSize,hp:e.hp,left:e.hitUntil-run.elapsed,
          ghost:Number(node.style.getPropertyValue('--ghost')),cells:node.querySelectorAll('.hp-teeth i').length,
          headError:Math.hypot(screen.x-parseFloat(node.style.getPropertyValue('--x')),screen.y-parseFloat(node.style.getPropertyValue('--y')))};
      },subject);
      check(sample.hit>.96&&sample.size===3&&sample.hp===e.hp-1&&sample.ghost===1&&sample.headError<1,
        type+' real bolt triggers a full rim burst, a one-HP tear and a head-anchored white trail');
      if(type!=='boss')assert.equal(sample.cells,e.maxHp);
      if(type==='prism')await snap('wisp-hit');
      await step(120);const dim=await page.evaluate(()=>testScene.getObjectByName('witcher_creatures.png').geometry.getAttribute('character').getZ(0));
      assert.ok(dim>0&&dim<.72);
      await step(300);
      assert.equal(await page.evaluate(()=>testScene.getObjectByName('witcher_creatures.png').geometry.getAttribute('character').getZ(0)),0);
      assert.ok(await bar(subject).evaluate(n=>n.style.getPropertyValue('--hp')===n.style.getPropertyValue('--ghost')));
      samples[type]={...sample,after120ms:dim};
    }
    await fresh(['crag-hound']);await stage(-40,-42.4);
    check(await page.evaluate(()=>qa.until(()=>qa.ctx().run.hp<100,220)),'hound windup and charge damage the hero');
    samples.hero=await page.evaluate(()=>{
      const {run}=qa.ctx(),a=testScene.getObjectByName('Hunter').getObjectByName('model').geometry.getAttribute('character');
      return {hit:a.getZ(0),left:run.hitUntil-run.elapsed,vignette:+document.querySelector('#hurt-vignette').style.opacity};
    });
    check(samples.hero.hit>.96&&Math.abs(samples.hero.left-.28)<.001&&samples.hero.vignette>.45,'hero crimson rim and light vignette begin on the damage frame');await snap('hero-hit');
    await page.evaluate(()=>{qa.ctx().run.enemies.find(e=>e.id==='crag-hound').active=false;});await step(260);
    check(await page.locator('#hurt-vignette').evaluate(n=>+n.style.opacity===0),'vignette clears in 0.24 s');
    await page.keyboard.press('q');await step(17);check(await bar('hunter').evaluate(n=>n.classList.contains('healing')&&n.style.opacity==='1'),'potion immediately reveals the healing wave');await step(3950);
    check(await bar('hunter').evaluate(n=>n.style.opacity==='0'),'full-health micro bar fades again after combat');
    await page.evaluate(async()=>{
      const {takeHit,HERO_HIT_SECONDS}=await import('./src/render/combat-feedback.js');
      const {run}=qa.ctx();takeHit(run,75,run.elapsed,HERO_HIT_SECONDS);qa.draw();
    });
    check(await bar('hunter').evaluate(n=>n.classList.contains('low')&&n.style.opacity==='1'),'low health shows the pulsing hero frame below thirty percent');

    await fresh();await stage(0,16);await page.evaluate(()=>qa.clock(374.95));await step(17);
    assert.equal(await page.evaluate(()=>qa.ctx().run.enemies.filter(e=>e.isReserve&&e.active).length),0);
    await step(100);
    check(await page.evaluate(()=>qa.ctx().run.enemies.filter(e=>e.isReserve&&e.active).length===6),'all six reinforcements wake at 375 s including the occupied chokepoint');
    await fresh(['late-hound']);await studioFlag('alwaysShowEnemyHp',true);await studioFlag('folding',false);
    const boundary=await page.evaluate(()=>{
      const {run}=qa.ctx(),e=run.enemies.find(e=>e.id==='late-hound');
      e.action='warning';e.aiState='chase';const cast=testScene.getObjectByName('witcher_creatures.png');
      return [16.51,16.49,16.5].map(d=>{qa.place(e.x,e.z+d);return {n:cast.count,warnings:testScene.children.filter(m=>m.visible&&m.geometry?.type==='RingGeometry'&&m.material.color?.getHex()===0xdf915f).length};});
    });
    check(boundary[0].n===0&&boundary[1].n===1&&boundary[2].n===0&&boundary[0].warnings===0&&boundary[1].warnings===1&&boundary[2].warnings===0,
      'cards and ground warnings obey the strict radius even with environment folding off');await studioFlag('folding',true);

    await fresh(['boss-riftcore']);await stage(4,-59.7);await step(34);
    const altar=page.locator('#altar-health'),cap=altar.locator('.altar-cap');
    assert.ok(await altar.isVisible());const full=(await cap.boundingBox()).width;await snap('altar-awake');
    await page.evaluate(()=>{const {run}=qa.ctx();for(const id of ['contract','basket','witch'])run.records.add(id);});
    for(const [i,[x,z,side,max]] of [[-4,-66.8,'west',25.5],[12,-66.6,'east',21]].entries()){
      await stage(x,z);await page.keyboard.press('e');await step(900);await page.waitForTimeout(260);
      const width=(await cap.boundingBox()).width;
      check(await altar.getAttribute('aria-valuemax')===String(max)&&await altar.locator('.'+side).evaluate(n=>n.classList.contains('severed'))&&
        Math.abs(width/full-max/30)<.008,side+' root breaks and locks its original 15% of the boss track');
      await snap(i?'altar-both-roots':'altar-west-root');
    }
    await stage(4,-59.6);
    for(let i=0;i<15&&!await page.evaluate(()=>qa.ctx().run.enemies.some(e=>e.summoned));i++){
      if((await state()).hp<=70)await page.keyboard.press('q');
      await shoot('boss-riftcore');await step(510);
    }
    check(await page.evaluate(()=>qa.ctx().run.enemies.filter(e=>e.summoned).length===2),'crossing the phase notch summons two ghouls once');
    await stage(4,-40.5);await step(40);
    const bossReset=await page.evaluate(()=>qa.ctx().run.enemies.find(e=>e.isBoss).aiState==='dormant');
    check(bossReset&&!await altar.isVisible(),'crossing the expanded sanctuary boundary resets the boss and retracts its bar');
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>Math.abs(qa.ctx().view.camera.aspect-844/390)<.001);
    await stage(4,-60);await step(34);
    const mobile=await altar.boundingBox();check(mobile&&mobile.x>=0&&mobile.x+mobile.width<845,'top bar fits an 844×390 landscape viewport');await snap('mobile-altar');
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,samples,errors},null,2)+'\n');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
