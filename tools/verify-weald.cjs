const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs');const assert=require('node:assert/strict');
const out=require('node:path').join(__dirname,'../output/papertrail-remake'), log=[], errors=[], performanceSamples={};
(async()=>{
 const browser=await chromium.launch({headless:false,args:['--no-proxy-server']});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 // Harness only positions the reader between distant stations. Interactions use the normal game inputs.
 await p.route('**/main.js*',async route=>{const response=await route.fetch();const body=await response.text();
 await route.fulfill({response,body:body+'\nwindow.station=(x,z)=>{player.x=x;player.z=z;player.speed=0;pointer=null;view.cameraFollow(player,1);window.advanceTime(17);updateHUD();};window.artPlate=(x,z)=>{station(x,z);const rows=[[\x22skitter\x22,-3,1.2],[\x22prism\x22,2.9,1],[\x22shell\x22,-2.2,-2.5],[\x22boss\x22,2.1,-3.1]];for(const [type,dx,dz] of rows){const e=run.enemies.find(t=>t.type===type);Object.assign(e,{active:true,hp:e.maxHp,x:x+dx,z:z+dz,heading:1.5,aiState:\x22chase\x22,action:\x22approach\x22})}view.render(run,player,weapon,visualTime,null,0,false,true)};window.observations=()=>({boss:run.enemies.find(e=>e.isBoss),enemies:run.enemies,loot:run.groundDrops,bag:run.bag,save:storage.getState(),pos:player});\n'});});
 await p.goto('http://127.0.0.1:5226/alien-explorer/');await p.waitForFunction(()=>typeof station==='function',null,{timeout:30000});
 const state=async()=>JSON.parse(await p.evaluate(()=>render_game_to_text()));
 const step=ms=>p.evaluate(ms=>advanceTime(ms),ms);
 const at=(x,z)=>p.evaluate(([x,z])=>station(x,z),[x,z]);
 const key=async(k,ms=1000)=>{await p.keyboard.press(k);await step(ms);};
 const snap=async name=>{await p.screenshot({path:out+'/'+name+'.png'});};
 const shoot=async id=>{const s=await state();const target=s.puzzles.targets.find(t=>t.id===id)||s.seenEnemies.find(e=>e.id===id);
 assert(target,'target '+id+' '+JSON.stringify(s));await p.mouse.click(target.screen.x,target.screen.y);await step(550);};
 const benchmark=async key=>{
   await p.evaluate(()=>resumeGameClock());await p.waitForFunction(()=>JSON.parse(render_game_to_text()).fpsSamples>=240);
   const s=await state();performanceSamples[key]={fps:s.fps,drawCalls:s.drawCalls,triangles:s.triangles};
   await step(17);
 };
 const check=(condition,msg)=>{assert(condition,msg);log.push(msg);console.log(msg)};
 await p.click('#start-btn');await step(80);await snap('village-day');await benchmark('village1440x900');
 // Lure the roaming heavy towards the near face, then dodge its committed charge.
 await at(-22.58,-18.65);let observedWindup=false;
 for(let i=0;i<65;i++){
   const e=await p.evaluate(()=>observations().enemies.find(e=>e.id==='wall-golem'));
   if(e.action==='warning'){observedWindup=true;break;}
   await step(80);
 }
 check(observedWindup,'golem commits a charge at the wall');
 await p.keyboard.down('s');await key('Space',280);await p.keyboard.up('s');await step(1200);
 check((await state()).puzzles.wall===1,'dodged golem breaks corrugated wall');
 await at(-24,-18);await key('e',1150);check((await state()).container==='ancient-oil-box','breach opens sword-oil cache');await p.keyboard.press('Tab');
 await at(0,38);await key('e',3800);check((await state()).outcome==='extracted','E1 extraction');
 await p.click('#return-btn').catch(async()=>{await p.locator('#summary button').first().click()});
 await p.click('#start-btn');await step(100);await at(-2.5,30);await key('e',1200);check((await state()).records.includes('contract'),'contract');
 await at(-37,12);await key('e',1300);check((await state()).records.includes('basket'),'basket');
 await at(-35,9.5);await key('e');await shoot('pin-fold-A');check(!(await state()).puzzles.pins.length,'front shot rejected');
 await at(-38.7,9.2);await shoot('pin-fold-A');await step(1550);check((await state()).folds.A==='settled','side shot opens A');
 await at(-36.65,8.95);await key('e',2000);check((await state()).puzzles.millFace==='flat_b','A reverses to mill stair');
 await at(-40.7,9.6);check((await state()).player.floorY>2,'mill stair elevates traveller');await step(100);await key('e',1050);check((await state()).container==='mill-loft','loft cache');await p.keyboard.press('Tab');
 await at(-36.65,8.95);await key('e',2000);check((await state()).puzzles.millFace==='flat_a','A returns to bridge');
 await at(-35,8.6);await p.keyboard.down('w');await step(1700);await p.keyboard.up('w');check((await state()).player.z<1,'walk across A');await snap('mill-bridge');
 await at(-18,-8.6);await shoot('bell-weald');check((await state()).puzzles.bells.includes('bell-weald'),'bell hit');
 const obs=await p.evaluate(()=>observations());check(obs.enemies.some(e=>e.luredUntil>0&&e.aiState==='investigate'),'bell lures patrol');await snap('bell');
 await at(0,5.2);await key('e',3100);await p.keyboard.down('s');await step(2150);await p.keyboard.up('s');check((await state()).player.z>14,'B shortcut traversed');
 await at(0,38);await step(280000);await snap('village-night');
 await at(28,-15.6);await key('e',980);check((await state()).fire===1,'exposed brazier lit');
 await at(0,38);await step(13500);check((await state()).fire===1,'flame still burning before 14 s');await step(750);check((await state()).fire===0,'rain extinguishes at 14 s');
 await at(25,-10.4);await key('e',1000);await at(0,38);await step(15000);check((await state()).fire===1,'porch shelters first flame');
 await at(24.4,-14.1);await shoot('pin-canopy-2');check((await state()).puzzles.shelters.includes('fire-1'),'canopy pin unfolds roof');
 await at(28,-15.6);await key('e',1000);await at(0,38);await step(14900);check((await state()).fire===2,'raised canopy protects second flame');
 await at(31.2,-10.1);await key('e',1200);check((await state()).beacons.E2,'three-fire resonance unlocks E2');
 await at(28,-11.9);await key('e',1500);check((await state()).records.length===3,'witch folio and three records');await snap('ring-night');
 await at(45.05,-28.6);await p.keyboard.down('d');await step(550);await p.keyboard.up('d');check((await state()).player.x<45.45,'closed bark door blocks eastward travel');
 await at(43.9,-28);await key('e',1100);check(!(await state()).puzzles.totem,'off-stone sight does not open door');
 await at(41.6,-28.4);await snap('totem-focus');await key('e',600);check(!(await state()).puzzles.totem,'focus has a duration');await step(450);check((await state()).puzzles.totem,'0.9s focus opens hollow');
 await at(45.05,-28.6);await p.keyboard.down('d');await step(550);await p.keyboard.up('d');check((await state()).player.x>46,'open bark door permits travel');
 await at(49,-43);await key('e',1150);check((await state()).container==='hollow','hidden cache accessible');await p.keyboard.press('Tab');
 await at(-6.8,-38.8);await key('e',1000);await at(10.3,-33.8);await shoot('root-east');
 check((await state()).puzzles.bossMax===21,'two roots subtract 30%');await at(2.2,-36.6);await step(120);await snap('leshen');await p.keyboard.press('Tab');await step(150);await snap('root-atlas');await p.keyboard.press('Tab');
 await at(4,-33);const bossId=(await p.evaluate(()=>observations().boss.id));
 for(let i=0;i<18 && !(await p.evaluate(()=>observations().boss.hp<=0));i++){
   if(!(await state()).magazine)await key('r',1700);
   await shoot(bossId);
 }
 const dropped=(await p.evaluate(()=>observations())).loot.find(d=>d.isBossDrop);check(dropped?.items[0].id==='pureheart','purified two-slot drop');await at(dropped.x,dropped.z);await key('e',300);
 await at(14.5,-38);await key('e',3000);check((await state()).folds.C==='settled','C unfolds');
 await at(36,-39);await key('e',5400);check((await state()).outcome==='extracted'&&(await state()).archived.length===3,'E2 returns and archives three records');
 await snap('extraction');await p.click('#return-btn');await p.click('[data-sheet="kit"]');await p.click('[data-research="pureLantern"]');
 check((await p.evaluate(()=>observations().save.research.pureLantern)),'carried pure heart converts to permanent lantern');
 await p.reload();await p.waitForFunction(()=>typeof station==='function');
 check((await state()).archived.length===3,'evidence survives reload');
 await p.click('#start-btn');await step(50);
 await at(0,38);await step(425000);await snap('silver-night');await at(28,-12);await benchmark('rain1440x900');
 await p.setViewportSize({width:390,height:844});await at(-12,-15);await snap('mobile-forest');await at(-35,9.5);await snap('mobile-mill');
 await at(41.6,-28.4);await snap('mobile-totem');await at(1,-36);await snap('mobile-boss');
 // Separate expeditions exercise the combat and non-combat alternatives.
 await p.setViewportSize({width:1440,height:900});await p.reload();await p.waitForFunction(()=>typeof station==='function');
 await p.click('[data-sheet="kit"]');await p.click('[data-buy="ammo"]');
 const ammoLabel=p.locator('.item-row label').filter({hasText:'淬银弩矢'}).first();
 const ammoBox=ammoLabel.locator('input');if(!await ammoBox.isChecked())await ammoBox.check();
 await p.click('#start-btn');await step(60);await at(3,-33);

 const fullBoss=(await p.evaluate(()=>observations().boss)).id;
 check((await state()).puzzles.bossMax===30,'unpurified boss has full health');
 for(let i=0;i<18&&(await p.evaluate(()=>observations().boss.hp>0));i++){
   if(!(await state()).magazine)await key('r',1600);await shoot(fullBoss);
 }
 check((await p.evaluate(()=>observations().loot)).some(d=>d.isBossDrop&&d.items[0].id==='riftcore'),'direct combat yields ordinary heart');
 await at(0,38);await key('e',3800);await p.click('#return-btn');await p.click('#start-btn');await step(80);
 await at(31.2,-10.1);await key('e',1050);await at(27.2,-17.2);await key('e',950);await at(28,-15.6);await key('e',950);
 await at(25,-10.4);await key('e',950);check(!(await state()).beacons.E2,'out-of-order flames do not open gate');
 await at(28,-15.6);await key('e',950);await at(31.2,-10.1);await key('e',950);await at(36,-39);await key('e',5450);
 check((await state()).outcome==='extracted'&&!(await p.evaluate(()=>observations().boss.dropped)),'rear canopy tab and E2 bypass');
 await p.click('#return-btn');await p.click('#start-btn');await step(100);
 for(const [name,elapsed,x,z] of [['dusk',0,0,29],['mist',190000,-15,-13],['rain',215000,28,-12]]){
   await at(0,38);await step(elapsed+17);await p.evaluate(([x,z])=>artPlate(x,z),[x,z]);await snap('cast-'+name);
 }
 check(!errors.length,'browser console clean');fs.writeFileSync(out+'/checks.json',JSON.stringify({checks:log,performanceSamples,errors},null,2));
 }catch(e){console.error(e,errors);process.exitCode=1}finally{await browser.close();}
})();
