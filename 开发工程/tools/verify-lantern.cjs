// Run against npm run dev. Only this browser session can stage poses or inspect lights.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const useWorkbenchFixture=require('./workbench-fixture.cjs');
const out = process.env.WEALD_OUTPUT || path.resolve(__dirname, '../output/lantern-light');
const url = new URL('?entry=quick',process.env.WEALD_URL||'http://127.0.0.1:5226/alien-explorer/').href;

const fixture = `
window.lampQA = {
  observe() {
    const draw = view.renderer.render;
    view.renderer.render = function(scene,camera) {
      if (camera === view.camera) lampQA.scene = scene;
      return draw.call(this,scene,camera);
    };
    render(0);
  },
  pose(x,z,heading) {
    Object.assign(player,{x,z,heading,speed:0,floorY:surfaceHeight(x,z,run)});
    Object.assign(previousPose,player);
    keys.clear();pointer=null;
    view.cameraFollow(player,1);updateHUD();render(0);
  },
  sample() {
    const hero=this.scene.getObjectByName('Hunter');
    const front=this.scene.getObjectByName('Hunter lantern front');
    const back=this.scene.getObjectByName('Hunter lantern back');
    const offset=light=>Math.atan2(light.position.x-player.x,light.position.z-player.z);
    return {front:front.position.toArray(),back:back.position.toArray(),yaw:offset(front),
      localLights:this.scene.children.filter(o=>(o.isPointLight||o.isSpotLight)&&o.intensity>0).length,
      frontDot:Math.cos(offset(front)-hero.rotation.y),backDot:Math.cos(offset(back)-hero.rotation.y),
      frontPower:front.intensity,backPower:back.intensity,reach:[front.distance,back.distance],
      shadowActive:front.castShadow&&front.shadow.autoUpdate};
  },
  bonus(n) {run.lanternBonus=n;render(0);},
  wallContact() {
    const house=this.scene.getObjectByName('Building -5,68');
    const wallX=house.position.x+house.children[0].geometry.boundingBox.max.x;
    const shadow=this.scene.getObjectByName('Hunter lantern front').shadow.camera;
    this.pose(wallX+.21,68,Math.PI*.2);advanceTime(1200);
    const before=shadow.quaternion.clone();
    this.pose(wallX+.19,68,Math.PI*.2);
    return before.angleTo(shadow.quaternion)*180/Math.PI;
  },
  pixels() {
    render(0);
    const gl=view.renderer.getContext(), bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return bytes;
  },
  occlusion() {
    const sun=this.scene.children.find(l=>l.isDirectionalLight&&l.castShadow);
    const hero=this.scene.getObjectByName('Hunter').getObjectByName('model');
    const wall=this.scene.getObjectByName('Building -5,68').children[0];
    // Keep the moon out of the difference frames to isolate the actual lantern shadow.
    const moonShadow=sun.shadow.intensity;sun.shadow.intensity=0;
    const shadowed=this.pixels();
    const counts=[hero,wall].map(mesh=>{
      const was=mesh.castShadow;mesh.castShadow=false;
      const open=this.pixels();mesh.castShadow=was;
      let changed=0;
      for(let i=0;i<open.length;i+=4){
        const gain=.2126*(open[i]-shadowed[i])+.7152*(open[i+1]-shadowed[i+1])+.0722*(open[i+2]-shadowed[i+2]);
        if(gain>4)changed++;
      }
      return changed;
    });
    sun.shadow.intensity=moonShadow;render(0);
    return counts;
  }
};
`;

async function main() {
  const browser = await chromium.launch({headless:false,args:['--no-proxy-server']});
  try {
    const page = await browser.newPage({viewport:{width:1152,height:720},reducedMotion:'reduce'});
    const errors=[], checks=[];
    const check=(ok,label)=>{assert.ok(ok,label);checks.push(label);};
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await useWorkbenchFixture(page,{autoNight:false,night:1,autoRain:false,rain:0});
    await page.route('**/main.js*',async route=>{
      const source=await route.fetch();
      await route.fulfill({response:source,body:await source.text()+fixture});
    });
    await page.goto(url);
    await page.waitForFunction(()=>!document.querySelector('#start-btn').disabled,null,{timeout:90000});
    const menu=await page.evaluate(()=>{lampQA.observe();return lampQA.sample();});
    check(!menu.frontPower&&!menu.backPower&&!menu.shadowActive,'Journal has no character lighting');
    await page.click('#start-btn');
    const step=ms=>page.evaluate(ms=>advanceTime(ms),ms);
    const pose=(x,z,yaw)=>page.evaluate(args=>lampQA.pose(...args),[x,z,yaw]);
    const sample=()=>page.evaluate(()=>lampQA.sample());
    await step(1200);
    const baseline=await sample();
    check(baseline.frontPower>7*baseline.backPower&&baseline.backPower>0&&baseline.shadowActive,
      'Night key casts a shadow and is brighter than the rear fill');

    const travel=[];
    for(const [[x,z],[nx,nz],heading] of [[[-1.9,68.02],[-1.9,67.98],-Math.PI/2],
      [[.39,67.5],[.41,67.5],Math.PI/2]]){
      await pose(x,z,heading);await step(1400);
      const before=await sample();await pose(nx,nz,heading);const after=await sample();
      const delta=name=>Math.hypot(...before[name].map((v,i)=>v-after[name][i]));
      travel.push({actor:Math.hypot(x-nx,z-nz),front:delta('front'),back:delta('back')});
      check(Math.max(delta('front'),delta('back'))<Math.hypot(x-nx,z-nz)+.004
        &&before.frontPower===after.frontPower&&after.localLights===2,'No jump at facade crossing '+[nx,nz]);
    }
    await pose(.1,56.4,0);await step(1400);
    const initial=await sample();
    check(initial.frontDot>.85&&initial.backDot<-.85,'Warm key and dim fill straddle the rig');
    await pose(.1,56.4,Math.PI);
    const turn=await page.evaluate(()=>{
      let previous=lampQA.sample().yaw,max=0,total=0;
      for(let i=0;i<60;i++){
        advanceTime(1000/60);const yaw=lampQA.sample().yaw;
        const d=Math.abs(Math.atan2(Math.sin(yaw-previous),Math.cos(yaw-previous)));
        max=Math.max(d,max);total+=d;previous=yaw;
      }
      return {maxDegrees:max*180/Math.PI,totalDegrees:total*180/Math.PI};
    });
    check(turn.maxDegrees<8&&turn.totalDegrees>179&&turn.totalDegrees<181,'Reversal sweeps continuously through 180 degrees');
    await pose(.1,56.4,-Math.PI+.02);await step(650);
    const wrapped=await sample();
    const wrap=Math.abs(Math.atan2(Math.sin(wrapped.yaw-initial.yaw-Math.PI),Math.cos(wrapped.yaw-initial.yaw-Math.PI)));
    check(wrap<.023&&wrap>.016&&wrapped.frontDot>.85,'Heading wraps smoothly across the signed angle boundary');

    await pose(-1.9,68,-Math.PI/2);await step(1200);
    const shadowPixels=await page.evaluate(()=>lampQA.occlusion());
    check(shadowPixels.every(n=>n>500),'Both the character and the house block light in the rendered WebGL image');
    const contactDegrees=await page.evaluate(()=>lampQA.wallContact());
    check(contactDegrees<1,'Shadow projection stays upright as the lamp retracts against the wall');
    await page.keyboard.press('F2');
    await page.locator('#workbench summary').filter({hasText:'天色与天气'}).click();
    await page.locator('input[name=lanternRadius]').press('End');
    await page.keyboard.press('F2');
    await page.evaluate(()=>lampQA.bonus(1.5));
    const reach=(await sample()).reach;
    check(reach[0]===11.5&&reach[1]<reach[0]&&reach[1]>5,'Workbench radius and lantern upgrade reach the live lights');
    check(!errors.length,'No runtime or shader errors');
    fs.mkdirSync(out,{recursive:true});
    const report={checks,travel,turn,contactDegrees,reach,shadowPixels:{hunter:shadowPixels[0],house:shadowPixels[1]},errors};
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
