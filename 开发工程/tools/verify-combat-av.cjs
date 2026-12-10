const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const useWorkbenchFixture=require('./workbench-fixture.cjs');
const base=new URL('?entry=quick',process.env.WEALD_URL||'http://127.0.0.1:5226/alien-explorer/').href;
const out=process.env.WEALD_OUTPUT||path.resolve(__dirname,'../output/combat-av');

const fixture=`
window.av={
  events:[],
  watch() {
    const renderScene=view.renderer.render, renderView=view.render;
    view.renderer.render=function(scene,camera){if(camera===view.camera)av.scene=scene;return renderScene.call(this,scene,camera);};
    view.render=function(...args){
      for(const e of run.events)av.events.push({type:e.type,kind:e.kind,cue:e.cue,enemyType:e.enemyType,reason:e.reason});
      return renderView.apply(this,args);
    };
    render(0);
  },
  reset(x,z,type,distance=3,state='approach'){
    startView(false,[{id:'ammo',uid:'av-ammo',count:24,slots:1}]);
    const subject=run.enemies.find(e=>e.type===type);
    for (const e of run.enemies) e.active=e===subject;
    Object.assign(player,{x,z,floorY:surfaceHeight(x,z,run),speed:0});
    Object.assign(previousPose,player);keys.clear();pointer=null;
    if(subject)Object.assign(subject,{x,z:z-distance,homeX:x,homeZ:z-distance,concealed:false,aiState:'chase',
      action:state,until:state==='recover'?10:0,readyAt:0,heading:0,returnTrail:[]});
    view.cameraFollow(player,1);updateHUD();render(0);this.events.length=0;
    return subject?.id;
  },
  draw(){render(0);},
  data(){return {run,weapon,player,view};},
  shot(){
    const hunter=this.scene.getObjectByName('Hunter');
    const body=hunter.getObjectByName('BowBody');
    let flex=0;body.traverse(m=>{if(m.morphTargetDictionary?.Draw!==undefined)flex=m.morphTargetInfluences[m.morphTargetDictionary.Draw];});
    return {fired:weapon.fired,duration:weapon.draw?.duration,hold:time-(weapon.draw?.start??time),
      flex,glint:hunter.getObjectByName('Silver arrow tip glint').visible,roll:run.dashUntil>time,cancelled:!weapon.draw};
  },
  models(){
    const get=name=>this.scene.getObjectByName(name);
    return {orbs:run.hostile.map(o=>({id:o.id,kind:o.kind})),core:get('Orb energy cores').count,aura:get('Orb Fresnel shells').count,
      geometry:get('Orb energy cores').geometry.type, ribbons:get('Combat air and energy ribbons').geometry.drawRange.count,
      glow:get('Combat ground glow and fissures').geometry.drawRange.count,shock:get('Orb and strike shockwaves').count,
      sparks:get('Flying combat embers').count,smoke:get('Volumetric combat smoke').count};
  },
  until(name,frames=240){
    for(let i=0;i<frames;i++){
      advanceTime(1000/60);
      const e=av.events.find(e=>e.type===name);
      if(e)return e;
    }
    return null;
  }
};
`;
const audioFixture=`
window.avSound={
  probe(player, positions){
    for(const x of positions)playCombat('prism_windup',{source:{x,z:0},actorId:x,enemy:true,tag:'probe'},player,0);
    playCombat('skitter_death',{source:{x:16.5,z:0},enemy:true},player,0);
    playCombat('shell_death',{source:{x:22,z:0}},player,0);
    const v=this.collect().filter(v=>!v.stopping&&['prism_windup','skitter_death','shell_death'].includes(v.id));
    stopAudio(undefined,'probe');
    return {curves:[4,9,16,22].map(x=>spatialGain(x)),v};
  },
  collect(){return [...voices].map(v=>({id:v.id,stopping:v.stopping,gain:v.gain.gain.value,pan:v.pan.pan.value,
    nodes:v.nodes.length}));},
  ready(){return context?.state==='running';},
  async scores(){
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const ids=Object.keys(combatSounds);
    const analysed=[];
    for(const id of ids){
      playCombat(id,{delay:.035});
      const voice=[...voices].find(v=>v.id===id&&!v.stopping);
      if(!voice)throw Error('Missing score '+id);
      const analyser=context.createAnalyser();analyser.fftSize=512;
      voice.envelope.connect(analyser);
      analysed.push({id,analyser,level:0,weighted:0,spectrum:new Uint8Array(analyser.frequencyBinCount)});
    }
    for(let i=0;i<11;i++){
      await delay(25);
      for(const a of analysed){
        a.analyser.getByteFrequencyData(a.spectrum);
        let energy=0,weighted=0;
        for(let k=0;k<a.spectrum.length;k++){energy+=a.spectrum[k]**2;weighted+=k*a.spectrum[k]**2;}
        if(energy>a.level){a.level=energy;a.weighted=weighted/Math.max(1,energy);}
      }
    }
    stopAudio();
    return analysed.map(({id,level,weighted})=>({id,level,weighted}));
  }
};
`;

async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:false,args:['--no-proxy-server']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[],checks=[],samples={};
    const check=(ok,label)=>{assert.ok(ok,label);checks.push(label);console.log(label);};
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await useWorkbenchFixture(page,{autoNight:false,night:.54,autoRain:false,rain:0,masterVolume:.06});
    for (const [file,extension] of [['main',fixture],['audio-manager',audioFixture]]) {
      await page.route('**/'+file+'.js*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:await response.text()+extension});
      });
    }
    await page.goto(base);
    await page.waitForFunction(()=>!document.querySelector('#start-btn').disabled,null,{timeout:30000});
    await page.click('#start-btn');await page.evaluate(()=>{advanceTime(34);av.watch();});
    await page.waitForFunction(()=>avSound.ready());
    const step=ms=>page.evaluate(ms=>advanceTime(ms),ms);
    const reset=(x,z,type,dist,state)=>page.evaluate(args=>av.reset(...args),[x,z,type??'',dist??3,state??'approach']);
    const active=()=>page.evaluate(()=>avSound.collect());
    const events=()=>page.evaluate(()=>av.events);
    const models=()=>page.evaluate(()=>av.models());
    const shot=()=>page.evaluate(()=>av.shot());
    const until=name=>page.evaluate(name=>av.until(name),name);
    const snap=name=>page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:91});
    async function aim(id,hold=false){
      const point=await page.evaluate(id=>{
        const {view,player,run}=av.data(),e=run.enemies.find(e=>e.id===id);
        return e?view.project(e.x,run.level.heightAt(e.x,e.z,run)+e.elevation,e.z):view.project(player.x,player.floorY+.95,player.z-7);
      },id??'');
      await page.mouse.move(point.x,point.y);await page.mouse.down();
      if(!hold)await page.mouse.up();
    }
    async function move(key,ms){
      await page.keyboard.down(key);await step(ms);await page.keyboard.up(key);
    }

    samples.audio=await page.evaluate(()=>avSound.scores());
    check(samples.audio.length>=45&&samples.audio.every(a=>a.level>500),'All fallback cues produce a real Web Audio signal');
    const family=(...ids)=>ids.map(id=>Math.round(samples.audio.find(row=>row.id===id).weighted));
    check(new Set(family('hero_walk_stone','hero_walk_dirt','hero_walk_water','hero_bow_release','shell_attack','prism_attack')).size>=4,
      'Footsteps, string release, rock and magic have distinct spectral profiles');
    await page.waitForTimeout(65);
    samples.spatial=await page.evaluate(()=>avSound.probe({x:0,z:0},[3,9,-15,10,16.5,18,23]));
    assert.equal(samples.spatial.v.length,3,JSON.stringify(samples.spatial));
    check(samples.spatial.curves[0]===1&&samples.spatial.curves[3]===0&&samples.spatial.curves[1]>samples.spatial.curves[2]&&
      samples.spatial.v[0].pan>0&&samples.spatial.v[2].pan<0,'Distance, hard visual boundary, stereo pan and three-voice cap');

    await reset(0,59);await move('w',460);
    await page.keyboard.down('Shift');await move('w',520);await page.keyboard.up('Shift');
    check((await events()).some(e=>e.cue==='hero_walk_stone')&&(await events()).some(e=>e.cue==='hero_run_stone'),
      'Walking stone and sprinting trigger from distance travelled');
    const floors=await page.evaluate(async()=>{
      const m=await import('./src/core/weald-map.js'),{run}=av.data();
      return [m.footstepSurface(0,59,run),m.footstepSurface(8,-45,run),m.footstepSurface(m.streamCenter(61)+1.85,61,run)];
    });
    check(floors.join()==='stone,dirt,water','Ground material picks stone, forest dirt and water');

    await reset(4,-59.8,'prism',4,'recover');
    const first=await page.evaluate(()=>av.data().run.enemies.find(e=>e.active).id);
    await aim(first,true);
    check(Math.abs((await shot()).duration-.32)<1e-5,'Holstered bow begins a 0.32-second draw');
    await step(110);
    const mid=await shot();await step(187);
    const full=await shot();samples.bow={mid,full};
    check(mid.flex<.12&&full.flex>.90&&full.glint&&full.fired===0,'Nock, increasing tension and tip glint precede release');
    await snap('hunter-full-draw');
    await step(50);
    check((await shot()).fired===1,'Release fires once');
    await step(920);
    check((await shot()).fired===1,'Held input waits for the one-second attack interval');
    await step(100);
    check((await shot()).fired===2,'Held input fires again after the attack interval');
    await page.mouse.up();await step(470);
    check((await events()).some(e=>e.type==='arrow_impact'&&e.kind==='flesh'),'Real silver arrows generate a flesh impact');

    for(const key of ['Space','Tab','e','F2']){
      await reset(4,-59.8,'prism',4,'recover');
      await aim(first);await step(90);
      check((await active()).some(v=>v.id==='hero_bow_draw'&&!v.stopping),'Draw sound live before '+key);
      await page.keyboard.press(key);
      const cancelled=await shot();
      check(cancelled.cancelled&&(key!=='Space'||cancelled.roll),'Immediate draw cancellation with '+key);
      await page.waitForTimeout(52);
      check(!(await active()).some(v=>v.id==='hero_bow_draw'),'No draw voice survives 40 ms fade with '+key);
      if(key==='Tab'||key==='F2')await page.keyboard.press(key);
      await step(510);check((await shot()).fired===0,'Cancelled draw consumes no ammunition with '+key);
    }
    for(const type of ['skitter','barghest','shell']){
      await reset(4,-59.8,type,2.65);
      const attack=await until('enemy_attack');
      await step(117);
      const v=await models();samples[type]=v;
      check(attack?.enemyType===type&&v.ribbons>=108&&v.sparks+v.smoke>0,type+' live attack has a flowing 3D air ribbon and debris');
      if(type==='shell')check(v.shock>0,'Golem charge adds a compression ring');
      await snap(type+'-slash');
    }

    await reset(4,-59.8,'prism',4.4);
    check((await until('enemy_windup'))?.enemyType==='prism','Prism enters a genuine windup');
    await step(230);
    const focus=await models();
    check(focus.core===1&&focus.ribbons>100&&focus.orbs.length===0,'Charge streams converge on a growing 3D core');
    await snap('prism-charge');
    await until('orb_fire');await step(300);
    const prism=await models();samples.prism=prism;
    check(prism.orbs[0]?.kind==='prism'&&prism.geometry==='IcosahedronGeometry'&&prism.core===1&&prism.aura===1&&prism.ribbons>0&&prism.glow>0,'Prism projectile has 3D core, shell, trail and ground glow');
    await snap('prism-flight');
    await page.waitForTimeout(350);
    check((await active()).some(v=>v.id==='orb_fly'&&!v.stopping),'Airborne projectile sustains its spatial sound');
    const impact=await until('orb_impact');
    const explosion=await models();samples.impact={event:impact,geometry:explosion};
    check(impact?.reason==='player'&&explosion.shock>0&&explosion.sparks>=8&&explosion.smoke>0,'Orb hits the player and bursts into shockwave, embers and smoke');
    await step(60);await snap('prism-impact');
    await page.waitForTimeout(48);
    check(!(await active()).some(v=>v.id==='orb_fly'),'Impact releases the flight voice');
    check((await events()).some(e=>e.type==='hero_hurt'&&e.kind==='magic'),'Magic damage has its own audio event');

    await reset(4,-59.8,'prism',5);
    await until('orb_fire');
    await page.evaluate(()=>{
      const {run}=av.data();
      // Raise a collision fixture after launch to test the same projectile's other termination path.
      run.solidSegments=[...run.solidSegments,{ax:3,az:-62,bx:5,bz:-62,height:2.7,r:.18}];
    });
    const collision=await until('orb_impact');
    check(collision?.reason==='wall'&&(await models()).shock>0&&
      !(await events()).some(e=>e.type==='hero_hurt'),'An obstacle terminates the projectile and triggers the same 3D burst');

    for(const [pattern,kind] of [[0,'boss_radial'],[1,'boss_fan']]){
      await reset(4,-59.3,'boss',6.7);
      await page.evaluate(pattern=>{const {run}=av.data();run.enemies.find(e=>e.isBoss).pattern=pattern;},pattern);
      await until('orb_fire');await step(225);
      const v=await models();samples[kind]=v;
      check(v.orbs.length>=3&&v.orbs.every(o=>o.kind===kind)&&new Set(v.orbs.map(o=>o.id)).size===v.orbs.length&&v.core===v.orbs.length,
        kind+' assigns a unique ID and 3D mesh to every missile');
      check(v.glow>0&&v.ribbons>100,kind+' draws moving trails and projected ground colour');
      await snap(kind);
    }
    await reset(4,-59.3,'boss',6.7);
    await page.evaluate(()=>{av.data().run.enemies.find(e=>e.isBoss).pattern=2;});
    await until('enemy_windup');await step(450);
    check((await models()).glow>0,'Boss ground-targeted windup paints animated fissures');
    await until('enemy_attack');await step(96);
    check((await models()).shock>0&&(await models()).smoke>0,'Boss eruption expands as a volumetric blast');
    await snap('boss-ground-blast');

    const benchmark=await page.evaluate(()=>{
      const s=JSON.parse(render_game_to_text());return {drawCalls:s.drawCalls,triangles:s.triangles};
    });
    samples.peakBlast=benchmark;
    check(benchmark.drawCalls<210,'Desktop blast stays inside the measured draw-call budget');
    await page.setViewportSize({width:844,height:390});await step(34);
    await snap('mobile-boss-blast');
    await page.setViewportSize({width:1440,height:900});
    samples.weather=[];
    for(const [label,night,rain,mistScale] of [['dusk',.23,0,.45],['mist',.62,.15,1.7],['storm',1,1.5,1.4]]){
      await reset(4,-61.4,'boss',7);
      await page.evaluate(async({night,rain,mistScale})=>{
        const {applyBookVision}=await import('./src/core/book-vision.js');
        applyBookVision({night,rain,mistScale});
        const {run}=av.data(),boss=run.enemies.find(e=>e.isBoss);
        boss.hp=14;run.hurtGuardUntil=30;
        resumeGameClock();
      },{night,rain,mistScale});
      await page.waitForFunction(()=>{
        const {time,fpsSamples}=JSON.parse(render_game_to_text());
        return time>=2.6&&fpsSamples>=180;
      },null,{timeout:20000});
      const perf=await page.evaluate(()=>{
        const {fps,drawCalls,fpsSamples}=JSON.parse(render_game_to_text());
        return {fps,drawCalls,fpsSamples,models:av.models()};
      });
      check(perf.fps>=30&&perf.drawCalls<210,'1440×900 runtime in '+label+' holds budget');
      samples.weather.push({label,...perf});
      await step(17);await reset(4,-61.4,'boss',7);
      await page.evaluate(()=>{av.data().run.enemies.find(e=>e.isBoss).hp=14;});
      await until('orb_fire');await step(280);await snap('weather-'+label);
    }
    check(errors.length===0,'No JavaScript or WebGL shader errors');
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,samples,errors},null,2)+'\n');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
