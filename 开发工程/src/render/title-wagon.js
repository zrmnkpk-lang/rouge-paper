import * as T from 'three';
import { beam, box, card, merge, stone } from './card-models.js';
import { heightAt } from '../core/weald-map.js';

const START_Z=73.2;
const END_Z=58;
const RADIUS=.66;
const AXLES=[-1.11,1.22];
const RIM_X=1.16;
const wood='#603a2c', boards=['#784937','#6b4334','#895741','#714534'];
const dark='#3d2925', cut='#ba8960', leather='#4c2825', brass='#ab7646';
const canvas=['#d7bd91','#e7cda0','#c9a776','#e3c69a','#d2b486'];

function add(parent,parts,material,shadow=true) {
  const mesh=new T.Mesh(merge(parts),material);
  mesh.castShadow=mesh.receiveShadow=shadow;
  parent.add(mesh);
  return mesh;
}

function wheelParts() {
  const parts=[];
  const steps=24;
  const ring=(outer,inner,ink,depth,z)=>{
    for(let i=0;i<steps;i++){
      const a=i/steps*2*Math.PI,b=(i+1)/steps*2*Math.PI;
      parts.push(card([[outer*Math.cos(a),outer*Math.sin(a)],[outer*Math.cos(b),outer*Math.sin(b)],
        [inner*Math.cos(b),inner*Math.sin(b)],[inner*Math.cos(a),inner*Math.sin(a)]],ink,depth,0,0,z));
    }
  };
  ring(RADIUS,.525,dark,.14,-.07);
  ring(.626,.522,wood,.17,-.085);
  ring(.588,.57,cut,.178,-.089);
  for(let i=0;i<10;i++){
    const a=i/10*2*Math.PI, x=Math.cos(a), y=Math.sin(a);
    parts.push(beam([x*.10,y*.10,0],[x*.55,y*.55,0],.069,boards[i%4],.092));
  }
  ring(.139,.07,brass,.229,-.1145);
  parts.push(stone(.10,.10,.123,wood));
  return parts;
}

function canopyParts(){
  const parts=[];
  const count=14;
  const arch=(n,inset=0)=>{
    const a=n/count*Math.PI;
    return [Math.cos(a)*(.95-inset),2.13+(.74-inset)*Math.sin(a)];
  };
  const band=(i,depth,z,ink,inset=.034)=>{
    parts.push(card([arch(i),arch(i+1),arch(i+1,inset),arch(i,inset)],ink,depth,0,0,z));
  };
  for(let i=0;i<count;i++){
    for(let section=0;section<5;section++){
      band(i,.381,.29+section*.38,canvas[section]);
    }
    for(const z of [.27,.67,1.43,2.18])band(i,.046,z,'#b89568',.059);
    band(i,.075,.225,'#ddbb87',.086);
    band(i,.075,2.19,'#c6a170',.082);
  }
  const rear=[];
  for(let i=0;i<=count;i++)rear.push(arch(i,.028));
  rear.push([-.92,1.32],[.92,1.32]);
  parts.push(card(rear,'#ac855d',.046,0,0,2.16));
  for(const x of [-.94,.94]){
    parts.push(box(.055,.67,1.94,'#c8a476',x,1.82,1.24));
    parts.push(box(.068,.057,1.99,'#a47a52',x,1.51,1.24));
    for(let i=0;i<12;i++)parts.push(box(.074,.024,.026,'#805540',x,1.58,.37+i*.162));
  }
  return parts;
}

export function createTitleWagon(scene,paper,glow){
  const root=new T.Group(),bodyGroup=new T.Group();
  root.name='TitleWagon';bodyGroup.name='Suspended wagon body';
  scene.add(root);root.add(bodyGroup);
  const seatAnchor=new T.Object3D();
  seatAnchor.name='seatAnchor';seatAnchor.position.set(0,1.42,-.76);
  bodyGroup.add(seatAnchor);
  const parts=[
    box(1.93,.17,3.28,dark,0,.84,.59),box(1.88,.13,3.25,wood,0,.98,.585),
    box(1.75,.14,.77,wood,0,1.21,-.75),box(1.73,.061,.73,cut,0,1.304,-.75),
    box(1.68,.16,.20,wood,0,1.31,-.33),
    box(1.68,.099,.64,wood,0,.56,-1.48),box(1.72,.042,.66,cut,0,.625,-1.48),
    box(1.75,.073,.055,dark,0,.582,-1.80),
  ];
  for(const side of [-1,1]){
    const x=.92*side;
    for(let row=0;row<4;row++){
      parts.push(box(.09,.133,2.49,boards[row],x,1.076+row*.138,.94));
      parts.push(box(.104,.015,2.49,cut,x,1.133+row*.138,.94));
    }
    for(const z of [-.29,.45,1.42,2.19]){
      parts.push(box(.14,.71,.082,dark,x,1.32,z));
      for(const y of [1.03,1.47]) parts.push(stone(.085,.038,.038,brass,x+.04*side,y,z));
    }
    parts.push(box(.15,.115,2.57,cut,x,1.638,.96));
    parts.push(beam([.78*side,.88,-.99],[.79*side,.56,-1.64],.091,dark));
    parts.push(beam([.8*side,.77,-1.46],[.52*side,.89,-3.34],.13,wood,.12));
    parts.push(beam([.76*side,.81,-1.53],[.52*side,.93,-3.31],.044,cut,.05));
    parts.push(box(.155,.157,.1,brass,.53*side,.89,-3.27));
  }
  parts.push(beam([-.54,.91,-3.22],[.54,.91,-3.22],.085,wood));
  for(let row=0;row<4;row++)parts.push(box(1.86,.139,.084,boards[row],0,1.06+row*.15,2.22));
  for(const x of [-.78,.78])parts.push(box(.08,.68,.11,brass,x,1.30,2.27));
  parts.push(box(.12,.48,.79,dark,-.998,1.30,.75));
  for(const [i,color] of ['#8d9973','#b77e50','#aa886c'].entries()){
    const z=.50+i*.25;
    parts.push(stone(.095,.128,.085,color,-1.064,1.37,z),box(.088,.065,.077,brass,-1.064,1.491,z));
  }
  parts.push(box(.17,.061,.78,cut,-1.05,1.23,.75));
  add(bodyGroup,[...parts,...canopyParts()],paper);
  add(root,AXLES.map(z=>box(2.56,.13,.14,dark,0,RADIUS,z)),paper);

  const wheels=[];
  const wheelGeometry=merge(wheelParts());
  for(const x of [-RIM_X,RIM_X])for(const z of AXLES){
    const axle=new T.Group();
    const wheel=new T.Mesh(wheelGeometry,paper);
    axle.position.set(x,RADIUS,z);axle.rotation.y=Math.PI/2;
    wheel.castShadow=wheel.receiveShadow=true;
    root.add(axle);axle.add(wheel);wheels.push(wheel);
  }

  add(bodyGroup,[beam([-.92,1.08,-1.51],[-1.01,1.96,-1.49],.067,dark),
    beam([-1.01,1.96,-1.49],[-1.21,1.96,-1.63],.065,brass)],paper);
  const lanternGroup=new T.Group();
  lanternGroup.name='Wagon lantern';lanternGroup.position.set(-1.21,1.96,-1.63);
  bodyGroup.add(lanternGroup);
  add(lanternGroup,[
    beam([0,0,0],[0,-.14,0],.029,brass),
    box(.245,.072,.218,dark,0,-.21,0),box(.181,.055,.169,brass,0,-.163,0),
    box(.247,.058,.198,brass,0,-.48,0),
    ...[-1,1].flatMap(x=>[-1,1].map(z=>box(.03,.237,.028,brass,x*.098,-.34,z*.083))),
  ],paper);
  add(lanternGroup,[box(.17,.21,.144,'#ffae42',0,-.33,0),box(.024,.154,.015,'#ffe5a7',-.087,-.34,-.033)],glow,false);
  const flame=new T.PointLight('#ffc16c',17,6.6,1.73);
  flame.position.set(-.16,-.34,-.19);lanternGroup.add(flame);

  const reinMaterial=new T.MeshStandardMaterial({color:leather,roughness:1});
  const reinGeometry=new T.CylinderGeometry(.012,.014,1,5);
  const reins=Array.from({length:2},()=>Array.from({length:4},()=>{
    const segment=new T.Mesh(reinGeometry,reinMaterial);bodyGroup.add(segment);return segment;
  }));
  const up=new T.Vector3(0,1,0),span=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const grip=new T.Vector3(),hitch=new T.Vector3();
  const wagonPose={
    position:new T.Vector3(),heading:Math.PI,pitch:0,roll:0,time:0,drive:0,
    hands:[new T.Vector3(),new T.Vector3()],
  };
  const dustGeometry=merge([card([[0,0],[.035,.018],[.02,.065],[-.03,.045]],'#c9ac80',.008)]);
  const dust=new T.InstancedMesh(dustGeometry,paper,24);
  dust.count=0;dust.frustumCulled=false;scene.add(dust);
  const mote=new T.Object3D();
  let distance=0;

  return {
    root,seatAnchor,wheels,wagonPose,
    update(time,dt,driveProgress){
      const z=T.MathUtils.lerp(START_Z,END_Z,driveProgress*driveProgress);
      distance=START_Z-z;
      const front=heightAt(0,z+AXLES[0]),rear=heightAt(0,z+AXLES[1]);
      root.position.set(0,(front+rear)*.5,z);
      root.rotation.x=Math.atan2(front-rear,AXLES[1]-AXLES[0]);
      const shake=Math.min(1,driveProgress*6);
      const bump=Math.sin(distance*7)*.028*shake;
      bodyGroup.position.y=bump;
      bodyGroup.rotation.z=Math.sin(distance*3.5)*.025*shake;
      bodyGroup.rotation.x=Math.sin(distance*4.6)*.017*shake;
      for(const wheel of wheels)wheel.rotation.z=-distance/RADIUS;
      const swing=-.055*Math.sin(time*2.2)-shake*(.19+Math.sin(distance*2.2)*.035);
      const damp=dt?1-Math.exp(-dt*13):1;
      lanternGroup.rotation.set(T.MathUtils.lerp(lanternGroup.rotation.x,swing,damp),0,Math.sin(time*1.8)*.075);
      flame.intensity=17+Math.sin(time*8)*.85+Math.sin(time*13)*.55;
      seatAnchor.getWorldPosition(wagonPose.position);
      Object.assign(wagonPose,{time,drive:driveProgress,pitch:root.rotation.x+bodyGroup.rotation.x,roll:bodyGroup.rotation.z});

      dust.count=0;
      for(let i=0;i<24&&distance>.18;i++){
        const behind=.08+(distance*.72+i*.123)%1.25;
        if(behind>distance)continue;
        const x=(i%2?-1:1)*(RIM_X+Math.sin(i*7.6)*behind*.24), dz=z+AXLES[1]+behind;
        mote.position.set(x,heightAt(x,dz)+.06+Math.sin(behind*Math.PI/1.25)*(.13+i%4*.047),dz);
        mote.rotation.set(i+time,behind*6,i*.94);
        mote.scale.setScalar((1-behind/1.25)*(1.1+i%3*.68));
        mote.updateMatrix();dust.setMatrixAt(dust.count++,mote.matrix);
      }
      dust.instanceMatrix.needsUpdate=dust.count>0;
    },
    updateReins(){
      reins.forEach((segments,side)=>{
        bodyGroup.worldToLocal(grip.copy(wagonPose.hands[side]));
        const x=side===0?-1:1;
        hitch.set(x*.52,.94,-3.25);
        const sag=.19+Math.sin(wagonPose.time*4+side)*.025;
        a.copy(grip);
        for(const [i,segment] of segments.entries()){
          const t=(i+1)/segments.length;
          b.copy(grip).lerp(hitch,t);
          b.y-=Math.sin(t*Math.PI)*sag;
          span.subVectors(b,a);
          segment.position.copy(a).lerp(b,.5);
          segment.scale.y=span.length()+.009;
          segment.quaternion.setFromUnitVectors(up,span.normalize());
          a.copy(b);
        }
      });
    },
    show(visible){
      root.visible=dust.visible=visible;
      // Lights on hidden groups still contribute unless their intensity is cleared.
      if(!visible)flame.intensity=0;
    },
  };
}
