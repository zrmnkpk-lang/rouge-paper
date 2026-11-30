
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const out=path.resolve(__dirname,'../output/expanded-weald');
fs.mkdirSync(out,{recursive:true});
const fixture=
  "window.stage=(x,z)=>{Object.assign(player,{x,z,speed:0,floorY:surfaceHeight(x,z,run)});keys.clear();pointer=null;view.cameraFollow(player,1);render(0);};\n"+
  "window.gameFixture=()=>({run,player,weapon,view,explored,camera: view.camera});\n"+
  "window.publicMetrics=()=>({fov:view.camera.fov,distance:view.camera.position.distanceTo(new view.camera.position.constructor(player.x,(player.floorY??surfaceHeight(player.x,player.z))+2.46*.53,player.z-.65))});\n";
const param=name=>'#workbench [name="'+name+'"]';
(async()=>{
  const browser=await chromium.launch({headless:false,args:['--no-proxy-server']});
  const checks=[],errors=[];
  try{
    const context=await browser.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/main.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\n'+fixture});});
    await page.goto(process.env.WEALD_URL||'http://127.0.0.1:5226/alien-explorer/');
    const state=()=>page.evaluate(()=>JSON.parse(render_game_to_text()));
    const step=ms=>page.evaluate(ms=>advanceTime(ms),ms);
    const snap=name=>page.screenshot({path:path.join(out,name+'.png'),timeout:45000});
    const stage=async(x,z)=>{await page.evaluate(([x,z])=>window.stage(x,z),[x,z]);await step(17);};
    const modify=async(name,value)=>{
      const input=page.locator(param(name));
      await input.evaluate(node=>{node.closest('details').open=true;});
      if(typeof value==='boolean'){
        if((await input.getAttribute('aria-checked'))!==String(value))await input.click();
      }
      else await input.evaluate((node,v)=>{node.value=v;node.dispatchEvent(new Event('input',{bubbles:true}));},value);
    };
    const check=(ok,description)=>{assert.ok(ok,description);checks.push(description);console.log(description);};
    await page.waitForFunction(()=>typeof stage==='function'&&!document.querySelector('#start-btn').disabled);
    await page.locator('#workbench-toggle').click();
    const defs=(await state()).bookVision;
    check(defs.camDistance===15.2&&defs.camFov===32&&defs.radius===16.5,'camera and visibility defaults');
    await modify('autoNight',false);await modify('autoRain',false);
    const changed={camDistance:24,camPitch:48,camYaw:-14,camFov:41,dofStrength:.42,dofBand:.4,wheelZoom:false,
       vegDensity:1.72,villageVegScale:1.12,treeHeightScale:1.23,bushHeightScale:.86,cardSlim:.74,windAmp:1.4,windSpeed:1.65,
       folding:false,radius:29,foldBand:5.3,autoNight:false,night:.76,autoRain:false,rain:1.25,mistScale:1.5,lanternRadius:8,moveSpeedScale:1.25};
    for(const [key,value] of Object.entries(changed))await modify(key,value);
    await step(17);
    const metrics=await page.evaluate(()=>publicMetrics());
    check(Object.keys(changed).length===Object.keys(defs).length,'all workbench controls available');
    const tuned=(await state()).bookVision;
    for(const [key,value] of Object.entries(changed))assert.equal(tuned[key],value,key);
    check(metrics.fov===41&&Math.abs(metrics.distance-24)<.05,'camera reacts to distance and FOV');
    await page.locator('[data-studio-save]').click();await page.locator('[data-studio-copy]').click();
    check(JSON.parse(await page.evaluate(()=>navigator.clipboard.readText())).night===.76,'clipboard exports applied values');
    await snap('workbench');
    await page.reload();await page.waitForFunction(()=>typeof stage==='function'&&!document.querySelector('#start-btn').disabled);
    check((await state()).bookVision.rain===1.25,'saved settings survive reload');
    await page.keyboard.press('F2');await page.locator('[data-studio-reset]').click();
    check((await state()).bookVision.camPitch===37,'F2 and reset restore preset');
    await page.keyboard.press('F2');
    await snap('brief-map');
    await page.locator('#start-btn').click();await step(1100);await snap('village-macro');
    await page.keyboard.press('F2');await modify('vegDensity',.15);await step(17);
    const sparse=(await state()).paperCards;
    await snap('village-low-density');
    await modify('vegDensity',2);await modify('villageVegScale',1.5);await step(17);
    const dense=(await state()).paperCards;
    check(dense>sparse*1.45,'density drag updates rendered instances immediately');
    await snap('village-high-density');
    await modify('vegDensity',1);await modify('villageVegScale',.55);
    await modify('camDistance',28);await modify('camFov',44);await modify('radius',34);
    const before=(await state()).player.z,fired=(await state()).fired;
    await page.locator(param('radius')).focus();await page.keyboard.down('w');await step(300);await page.keyboard.up('w');
    check((await state()).player.z===before&&(await state()).fired===fired,'panel interaction isolates movement and firing');
    await page.keyboard.press('F2');
    const level=await page.evaluate(async()=>{
      const m=await import('./rift-map.js'), a=await import('./atlas.js');
      return {zones:m.zones,folds:m.folds,sites:m.sites,targets:m.puzzleNodes.shootTargets,clues:m.clues,
        fires:m.braziers,totem:m.puzzleNodes.totemAlignment.standSpot,lever:m.puzzleNodes.millFlap.lever,
        balcony:m.puzzleNodes.millFlap.balcony,roots:m.puzzleNodes.altarRoots,beacons:m.WEALD.beacons,
        bounds:m.MAP,mapCorners:[a.atlasPoint(m.MAP.minX,m.MAP.minZ),a.atlasPoint(m.MAP.maxX,m.MAP.maxZ)]};
    });
    await stage(-16,-13);
    const showAt=await page.evaluate(()=>{
      const {run,player}=gameFixture();const e=run.enemies.find(e=>e.type==='prism');
      Object.assign(e,{x:player.x+12,z:player.z,active:true,aiState:'idle',homeX:player.x+12,homeZ:player.z,speed:0});return e.id;
    });
    await page.keyboard.press('F2');await modify('radius',8);await step(17);
    check(!(await state()).seenEnemies.some(e=>e.id===showAt),'monster filtered outside 8 metre radius');
    await modify('radius',16.5);await step(17);
    check((await state()).seenEnemies.some(e=>e.id===showAt),'monster appears inside 16.5 metre radius');
    await modify('radius',34);await page.keyboard.press('F2');
    await page.evaluate(()=>{for(const e of gameFixture().run.enemies)if(!e.isBoss)e.active=false;});
    const press=async(ms=1500)=>{await page.keyboard.press('e');await step(ms);};
    const shoot=async id=>{
      const s=await state(),t=s.puzzles.targets.find(x=>x.id===id)||s.seenEnemies.find(x=>x.id===id);
      assert.ok(t,'visible target '+id);
      await page.mouse.click(t.screen.x,t.screen.y);await step(530);
    };
    const walk=async(key,ms)=>{await page.keyboard.down(key);await step(ms);await page.keyboard.up(key);};
    const takeClue=async index=>{const t=level.clues[index];await stage(t.x,t.z);await press();};
    await takeClue(0);await takeClue(1);
    check((await state()).records.length===2,'village and mill records');
    const link=async(id,axis,key,open=true)=>{
      const f=level.folds.find(f=>f.id===id);const [x,z]=f.from;
      await stage(x,z);
      const delta=f.to[axis]-f.from[axis],side=Math.sign(delta);
      await walk(key,950);
      let p=(await state()).player;
      assert.ok(side*((axis?p.z:p.x)-f.from[axis])<3,'closed '+id);
      if(open){await stage(f.x,f.z);await press(2800);}
      else {
        await stage(-66,7);
        await shoot('pin-fold-A');await step(1500);
      }
      assert.equal((await state()).folds[id],'settled',id);
      await stage(x,z);await walk(key,Math.round((Math.abs(delta)+.45)/5.4*1000));
      p=(await state()).player;
      check(side*((axis?p.z:p.x)-f.from[axis])>=Math.abs(delta)-.85,'closed then walk across '+id);
      await snap('fold-'+id);
    };
    await link('A',1,'w',false);
    await stage(level.lever.x,level.lever.z);await press(2500);
    check((await state()).puzzles.millFace==='flat_b','fold A reverses to the loft');
    const loft=await page.evaluate(async()=>{
      const {gameFixture}=window,{run}=gameFixture(),m=await import('./rift-map.js'),f=m.puzzleNodes.millFlap;
      return m.surfaceHeight(...f.balcony,run)-m.heightAt(...f.hinge);
    });
    check(loft>2.6,'loft deck shares collision height');
    await stage(...level.balcony);await press(1350);
    assert.equal((await state()).container,'mill-loft');
    await stage(level.lever.x,level.lever.z);await press(2200);
    await link('B',1,'s');await link('D',0,'d');await link('E',1,'s');
    await stage(-85,33);await shoot('bell-fisher');check((await state()).puzzles.bells.includes('bell-fisher'),'fisher bell can be shot');
    await stage(-84,34);await press(1350);assert.equal((await state()).container,'fisher-nest');
    await page.keyboard.press('F2');await modify('autoRain',false);await modify('rain',1.5);await modify('autoNight',false);await modify('night',1);await page.keyboard.press('F2');
    const fire=async i=>{const t=level.fires[i];await stage(t.x,t.z);await press(1000);};
    await fire(1);await stage(0,70);await step(14500);check((await state()).fire===0,'manual rain extinguishes uncovered flame');
    await stage(50.8,-27.6);await shoot('pin-canopy-2');
    assert.ok((await state()).puzzles.shelters.includes('fire-1'));
    await fire(0);await fire(1);await fire(2);await takeClue(2);
    check((await state()).records.length===3&&(await state()).beacons.E2,'three sheltered fires unlock eastern extraction');
    await snap('ring-night');
    const hiddenBefore=await page.evaluate(async()=>{
      const {canStand,sites}=await import('./rift-map.js');
      return canStand(sites.door.x+1.6,sites.door.z-1,.31,false,gameFixture().run);
    });
    assert.equal(hiddenBefore,false);
    await stage(level.totem.x,level.totem.z);await press(1150);
    check((await state()).puzzles.totem,'hollow perspective gate opens');
    const ford=await page.evaluate(async()=>{
      const {canStand,sites,marsh}=await import('./rift-map.js');
      return canStand(marsh.fordX,marsh.maxZ-1,.31,true)&&!canStand(marsh.fordX,marsh.maxZ-1,.31,false)
        &&canStand(sites.fordRefuge.x,sites.fordRefuge.z,.31,false);
    });
    check(ford,'tidal flats close but the refuge remains walkable');
    await stage(level.sites.hollow.x,level.sites.hollow.z);await press(1300);assert.equal((await state()).container,'hollow');
    for(const root of level.roots){await stage(root.x,root.z);await press(1100);}
    check((await state()).puzzles.bossMax===21,'both altar roots severed');
    await stage(8,-63);await step(50);
    const bossId=await page.evaluate(()=>gameFixture().run.enemies.find(e=>e.isBoss).id);
    for(let i=0;i<14&&(await state()).seenEnemies.some(e=>e.id===bossId);i++){
      if(!(await state()).magazine){await page.keyboard.press('r');await step(1750);}
      await shoot(bossId);
    }
    check((await state()).kills>=1&&await page.evaluate(()=>gameFixture().run.bossKilled),'boss defeated by silver bolts');
    await link('C',0,'d');
    await page.evaluate(async()=>{
      const m=await import('./rift-map.js'),a=await import('./atlas.js');
      for(const t of m.trails)for(let i=1;i<t.points.length;i++){const [x,z]=t.points[i-1],[u,v]=t.points[i];
        for(let j=0;j<=Math.ceil(Math.hypot(x-u,z-v));j++){
          const f=j/Math.ceil(Math.hypot(x-u,z-v));
          a.revealInk({x:x+(u-x)*f,z:z+(v-z)*f},gameFixture().explored);
        }
      }
    });
    await page.keyboard.press('Tab');await step(170);await page.waitForTimeout(280);
    check(/D 已展开.*E 已展开/.test(await page.locator('#atlas-note').textContent()),'atlas states include both new shortcuts');
    await snap('revealed-atlas');await page.keyboard.press('Tab');await page.waitForTimeout(270);
    const routeReport=await page.evaluate(async()=>{
      const {moveEntityWithCollisions}=await import('./extraction-data.js');
      const {trails,WEALD}=await import('./rift-map.js');
      const testRun={level:WEALD,folds:{},puzzles:{totemUnlocked:true},tide:{phase:'dry'}},failures=[];
      for(const t of trails)for(let i=1;i<t.points.length;i++){
        const [x,z]=t.points[i-1],[u,v]=t.points[i],p={x,z};
        moveEntityWithCollisions(p,u-x,v-z,1,.31,testRun,true);
        if(Math.hypot(p.x-u,p.z-v)>.6)failures.push({id:t.id,from:[x,z],to:[u,v],p});
      }
      return {paths:trails.length,segments:trails.reduce((n,t)=>n+t.points.length-1,0),failures};
    });
    assert.deepEqual(routeReport.failures,[]);
    check(level.zones.length===9&&routeReport.paths>=20&&level.mapCorners[0][0]>0&&level.mapCorners[1][0]<660,'nine zones and all printed trail segments pass collision');
    await stage(level.beacons.E2.x,level.beacons.E2.z);await press(5650);
    check((await state()).outcome==='extracted'&&(await state()).archived.length===3,'E2 extraction archives all records');
    await page.locator('#return-btn').click();await page.locator('#start-btn').click();await step(1100);
    await page.keyboard.press('F2');await page.locator('[data-studio-reset]').click();await page.keyboard.press('F2');
    await stage(-16,-13);await page.evaluate(()=>resumeGameClock());
    await page.waitForFunction(()=>JSON.parse(render_game_to_text()).fpsSamples>=240,null,{timeout:30000});
    const {fps,drawCalls,paperCards}=await state();
    await page.keyboard.press('F2');await modify('vegDensity',2);await page.keyboard.press('F2');
    await page.evaluate(()=>resumeGameClock());
    await page.waitForFunction(()=>JSON.parse(render_game_to_text()).fpsSamples>=240,null,{timeout:30000});
    const stress=await state();
    check(stress.fps>=60,'maximum global density sustained at least 60 FPS on this machine');
    await stage(level.beacons.E1.x,level.beacons.E1.z);await press(3850);
    check((await state()).outcome==='extracted','E1 extraction');
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,errors,routeReport,instances:{sparse,dense},performance:{fps,drawCalls,paperCards,maxDensity:{fps:stress.fps,drawCalls:stress.drawCalls,paperCards:stress.paperCards}}},null,2));
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

