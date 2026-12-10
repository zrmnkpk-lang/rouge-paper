// Exercise real UI, atlas uploads and mesh submissions. The fixture only positions subjects and the clock.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const out=path.resolve(__dirname,'../output/book-vision');
fs.mkdirSync(out,{recursive:true});
const base=new URL('?entry=quick',process.env.WEALD_URL||'http://127.0.0.1:5226/alien-explorer/').href;
const fixture=`
window.bookStage=(distance)=>{
  player.x=0;player.z=38;player.floorY=surfaceHeight(0,38);player.speed=0;
  for(const e of run.enemies)e.active=false;
  const e=run.enemies.find(e=>e.type==='boss');
  Object.assign(e,{x:0,z:38-distance,active:true,hp:e.maxHp,aiState:'chase',action:'warning',until:time+60});
  view.cameraFollow(player,1);window.paintBook(0);
  return view.project(e.x,surfaceHeight(e.x,e.z)+e.elevation,e.z);
};
window.bookAltar=()=>{
  bookStage(15);player.x=14.7;player.z=-33;player.floorY=surfaceHeight(player.x,player.z);
  const e=run.enemies.find(e=>e.type==='boss');
  Object.assign(e,{x:.45,z:-33-15*Math.sqrt(1-.95**2),heading:1.3});
  view.cameraFollow(player,1);paintBook(0);
};
window.paintBook=(t)=>view.render(run,player,weapon,t,null,0,false);
window.bookNight=()=>{time=run.elapsed=run.duration*.80;visualTime=time;window.paintBook(time)};
window.bookAim=(x,z)=>view.project(x,surfaceHeight(x,z)+.91,z);
`;
const inspection=`
window.inspectBook=()=>{
  const plants=scene.getObjectByName('atlas.webp'),cast=scene.getObjectByName('witcher_creatures.png'), hero=scene.getObjectByName('witcher_hero.png');
  let tree=null;
  for(let i=0;i<plants.count;i++){
    const a=plants.instanceMatrix.array,j=i*16,d=Math.hypot(a[j+12],a[j+14]-38);
    const height=Math.hypot(a[j+4],a[j+5],a[j+6]);
    if(d>14&&d<15&&height>2.75){ tree={at:[a[j+12],a[j+13],a[j+14]],axis:[a[j+4],a[j+5],a[j+6]],up:a[j+5]/height};break; }
  }
  return {tree,plants:plants.count,monsters:cast.count,monsterUpright:cast.count?cast.instanceMatrix.array[5]/Math.hypot(...cast.instanceMatrix.array.slice(4,7)):0,warning:scene.children.filter(m=>m.geometry===warningG&&m.visible).length,
    boltCards:scene.getObjectByName('silver-bolt-light').count,anisotropy:hero.material.map.anisotropy,max:renderer.capabilities.getMaxAnisotropy()};
};
`;
(async()=>{
 const browser=await chromium.launch({headless:false,args:['--no-proxy-server']});
 try{
  const page=await browser.newPage({viewport:{width:1560,height:920}}), errors=[],samples={};
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  for(const [glob,patch] of [['**/main.js*',s=>s+fixture],['**/weald-view.js*',s=>s.replace('return { renderer,camera,aim,cameraFollow,project',inspection+'\n  return { renderer,camera,aim,cameraFollow,project')]]){
    await page.route(glob,async r=>{const resp=await r.fetch();await r.fulfill({response:resp,body:patch(await resp.text())});});
  }
  const checkShot=async()=>{
    const {createBlaster,updateBlaster}=await import('./src/core/crossbow.js');
    function cast(type,offset,height,prop=false,wall=false){
      const bow=createBlaster([],{surfaceHeight:()=>0});
      const target={x:2,z:offset,elevation:height,worldY:height,type,hp:4};
      if(prop)Object.assign(target,{kind:type,radius:.75});else bow.targets=[target];
      bow.bolts.push({x:0,y:1,z:0,vx:34,vy:0,vz:0,life:.66,age:0,damage:1});
      let hit=false;updateBlaster(bow,.1,1,()=>wall,prop?[target]:[],()=>{hit=true;});
      return hit||bow.hits===1;
    }
    return [
      cast('skitter',.90,2.02),!cast('skitter',1.05,1),!cast('prism',.25,4.2),
      cast('shell',1.31,2),cast('boss',1.58,1),cast('pin',.73,1.66,true),
      !cast('bell',.80,1,true),!cast('shell',.1,1,false,true),
    ];
  };
  const snap=name=>page.screenshot({path:path.join(out,name+'.png')});
  const probe=()=>page.evaluate(()=>inspectBook());
  const station=async(r,fold=true)=>{
    await page.keyboard.press('Tab');
    await page.locator('#atlas-settings [data-fold-radius]').selectOption(String(r));
    await page.locator('#atlas-settings [data-fold-motion]').setChecked(fold);
    await page.locator('#atlas-close').click();
    await page.evaluate(()=>paintBook(0));
  };
  await page.goto(base);samples.cylinderHits=await page.evaluate(checkShot);assert.ok(samples.cylinderHits.every(Boolean));
  await page.click('[data-sheet=settings]');
  const journal=page.locator('#journal-content');assert.equal(await journal.locator('select').inputValue(),'19');
  await journal.locator('select').selectOption('13');await snap('journal-settings');
  await page.reload();await page.click('[data-sheet=settings]');assert.equal(await journal.locator('select').inputValue(),'13');
  await page.click('#start-btn');await page.evaluate(()=>advanceTime(100));
  await page.evaluate(()=>bookStage(15));samples.near=await probe();await snap('radius-13');
  assert.equal(samples.near.monsters,0);assert.equal(samples.near.warning,0);assert.ok(samples.near.tree.up<.01);
  await station(19);samples.standard=await probe();await snap('radius-19');
  assert.equal(samples.standard.monsters,1);assert.equal(samples.standard.warning,1);assert.ok(samples.standard.tree.up>.98);
  await page.evaluate(()=>paintBook(1.15));samples.breeze=await probe();await snap('breeze-second');
  assert.deepEqual(samples.standard.tree.at,samples.breeze.tree.at);assert.notDeepEqual(samples.standard.tree.axis,samples.breeze.tree.axis);
  assert.equal(samples.breeze.max,samples.breeze.anisotropy);
  await page.evaluate(()=>bookStage(17.25));const half=await probe();assert.ok(half.monsterUpright>.65&&half.monsterUpright<.76);
  for(const [radius,dist] of [[13,13],[19,19],[26,26]]){
    await station(radius);await page.evaluate(d=>bookStage(d+.01),dist);assert.equal((await probe()).monsters,0);
    await page.evaluate(d=>bookStage(d-.01),dist);assert.equal((await probe()).monsters,1);
  }
  await page.evaluate(()=>bookStage(20));await station(19);assert.equal((await probe()).monsters,0);
  await station(26);samples.far=await probe();assert.equal(samples.far.monsters,1);await snap('radius-26');
  await page.evaluate(()=>bookStage(15));await station(13,false);samples.foldOff=await probe();await snap('near-fold-off');
  assert.ok(samples.foldOff.tree.up>.98);assert.equal(samples.foldOff.monsters,0);assert.equal(samples.foldOff.warning,0);
  await page.evaluate(()=>bookAltar());
  for(const radius of [13,19,26]){
    await station(radius);await snap('altar-'+radius);
  }
  await page.evaluate(()=>bookStage(15));await station(13,false);
  await page.keyboard.press('Tab');await snap('atlas-settings');await page.locator('#atlas-close').click();
  if(process.env.BOOK_WIND_FRAMES){
    for(let i=0;i<20;i++){
      await page.evaluate(t=>paintBook(t),i*.11);
      await page.screenshot({type:'jpeg',quality:87,clip:{x:948,y:340,width:480,height:440},
        path:path.join(process.env.BOOK_WIND_FRAMES,i+'.jpg')});
    }
  }
  await page.evaluate(()=>bookNight());const dest=await page.evaluate(()=>bookAim(0,28));
  await page.mouse.click(dest.x,dest.y);await page.evaluate(()=>advanceTime(100));
  samples.bolt=await probe();assert.ok(samples.bolt.boltCards>=5);await snap('silver-bolt');
  await page.reload();await page.click('[data-sheet=settings]');assert.equal(await journal.locator('select').inputValue(),'13');assert.equal(await journal.locator('input').isChecked(),false);
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(samples,null,2));
  console.log('Three fold radii, rim boundary, actual mesh instances, warning visibility, idle wind, anisotropy, five bolt/trail cards, shared settings and persistence passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
