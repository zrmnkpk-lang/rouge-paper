import { Box3, Color, IcosahedronGeometry, MathUtils, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { drawProgress, nockForward, nockHeight } from '../core/crossbow.js';
import { heroHeight } from '../core/book-vision.js';

const up = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, 1);
const arrowLengthScale = .72;
const poisonGreen = new Color(0x4ecb51);

// Rotate the two arm segments after the source clip has posed the torso and hands.
export function createArm(model, side) {
  const upper = model.getObjectByName(side + 'Arm');
  const forearm = model.getObjectByName(side + 'ForeArm');
  const fingers = model.getObjectByName(side + 'HandMiddle1');
  const shoulder = new Vector3(), elbow = new Vector3(), palm = new Vector3();
  const axis = new Vector3(), bend = new Vector3(), goal = new Vector3(), hinge = new Vector3();
  const from = new Vector3(), to = new Vector3(), turn = new Quaternion();
  function pointAt(bone, end, worldPoint) {
    bone.worldToLocal(end.getWorldPosition(from)).normalize();
    bone.worldToLocal(to.copy(worldPoint)).normalize();
    bone.quaternion.multiply(turn.setFromUnitVectors(from, to));
  }
  const clips = [upper, forearm].map(bone => ({bone, rotation: bone.quaternion.clone()}));
  return {
    restore() { for (const {bone,rotation} of clips) bone.quaternion.copy(rotation); },
    save() { for (const {bone,rotation} of clips) rotation.copy(bone.quaternion); },
    palm(out) { return model.worldToLocal(fingers.getWorldPosition(out)); },
    pose(target, pole, weight) {
      upper.getWorldPosition(shoulder);
      forearm.getWorldPosition(elbow);
      fingers.getWorldPosition(palm);
      model.localToWorld(goal.copy(target)).lerp(palm, 1 - weight);
      const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(palm);
      axis.subVectors(goal, shoulder);
      const reach = MathUtils.clamp(axis.length(), Math.abs(a-b)+.00001, a+b-.00001);
      axis.normalize();
      model.localToWorld(bend.copy(pole)).sub(shoulder);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      const along = (a*a - b*b + reach*reach) / (2*reach);
      hinge.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0,a*a-along*along)));
      pointAt(upper, forearm, hinge);
      pointAt(forearm, fingers, goal);
    }
  };
}

export function createBow(model, asset) {
  const bow = asset.scene.getObjectByName('Bow');
  const arrow = asset.scene.getObjectByName('Arrow');
  const tip = new Box3().setFromObject(arrow).max;
  arrow.worldToLocal(tip);
  model.add(bow, arrow);
  // Author the diagonal sling in bind space, then let the chest carry it.
  const sling = new Object3D();
  sling.name = 'Back sling';
  model.add(sling);
  sling.position.set(-.015,.58,-.167);
  sling.rotation.set(.03,1.34,-1.02,'ZXY');
  model.getObjectByName('Spine2').attach(sling);
  const backPosition = new Vector3(), backRotation = new Quaternion(), rootRotation = new Quaternion();
  let equipped = 0;
  arrow.scale.z = arrowLengthScale;
  const glint = new Mesh(new IcosahedronGeometry(.019,1),new MeshBasicMaterial({color:0xbdebff,toneMapped:false}));
  glint.name='Silver arrow tip glint';
  glint.position.z=tip.z;
  arrow.add(glint);
  bow.traverse(part => { if (part.isMesh) part.castShadow = true; });
  const flexMeshes = [];
  bow.getObjectByName('BowBody').traverse(part => {
    if (part.morphTargetDictionary?.Draw !== undefined) flexMeshes.push(part);
  });
  const cords = ['Upper','Lower'].map(side => ({
    mesh: bow.getObjectByName(side+'String'), tip: bow.getObjectByName(side+'Tip')
  }));
  const left = createArm(model, 'Left'), right = createArm(model, 'Right');
  const leftPole = new Vector3(.27,.58,.09), rightPole = new Vector3();
  const grip = new Vector3(), nock = new Vector3(), pull = new Vector3(), dir = new Vector3();
  const localNock = new Vector3(), span = new Vector3(), rest = new Vector3(0,0,-.094);
  function poseBow(weapon, now, pitch, drawing, shooting, elapsed, rolling) {
    left.save(); right.save();
    const t = drawing ? drawProgress(drawing,now) : 1;
    const since = Math.max(0,now-(weapon.releasedAt??-10));
    const raise = drawing ? MathUtils.smoothstep(t,0,.29) : 1;
    const tension = drawing ? MathUtils.smoothstep(t,.28,1) : 0;
    const tremor = drawing ? MathUtils.smoothstep(t,.85,1)*Math.sin(now*122) : 0;
    const weight = drawing ? raise : shooting ? 1-MathUtils.smoothstep(since,.12,.40) : 0;
    dir.set(0,Math.sin(pitch),Math.cos(pitch));
    nock.set(0,nockHeight,nockForward);
    grip.copy(nock).addScaledVector(dir,.207);
    grip.y -= .012;
    pull.copy(nock).addScaledVector(dir,drawing ? .128*(1-tension) : -.085*Math.exp(-since*9));
    pull.x += drawing ? -.22*(1-raise)+.005*tremor : -.081*Math.exp(-since*10);
    pull.y += drawing ? -.18*(1-raise)+.003*tremor : .026*Math.exp(-since*10);
    rightPole.set(-.29-.13*tension,.70+.19*tension,-.05-.14*tension);
    if (weight>0) {
      left.pose(grip,leftPole,weight);
      right.pose(pull,rightPole,weight);
    }
    left.palm(bow.position);
    bow.rotation.set(-pitch*weight,.15*(1-weight),-.64*(1-weight)-.10*weight,'YXZ');
    const inHand = drawing || (shooting && since < .24);
    equipped = rolling ? 0 : MathUtils.clamp(equipped + (inHand ? elapsed/.086 : -elapsed/.25),0,1);
    const carry = MathUtils.smoothstep(equipped,0,1);
    model.worldToLocal(sling.getWorldPosition(backPosition));
    model.getWorldQuaternion(rootRotation).invert();
    sling.getWorldQuaternion(backRotation).premultiply(rootRotation);
    bow.position.lerp(backPosition,1-carry);
    bow.position.x += .18*Math.sin(Math.PI*carry);
    bow.quaternion.slerp(backRotation,1-carry);
    localNock.copy(rest);
    if (drawing) {
      right.palm(pull);
      bow.worldToLocal(model.localToWorld(pull));
      localNock.lerp(pull,MathUtils.smoothstep(t,.16,.34));
    } else if (shooting && since<.11) {
      localNock.z -= .11*Math.exp(-since*38)*Math.cos(since*82);
    }
    const flex = drawing ? tension+.017*tremor : shooting ? Math.exp(-since*28)*Math.cos(since*95) : 0;
    for (const part of flexMeshes) part.morphTargetInfluences[part.morphTargetDictionary.Draw]=flex;
    for (const {mesh,tip} of cords) {
      span.copy(tip.position);
      span.y -= Math.sign(span.y)*.024*flex;
      span.z -= .036*flex;
      span.sub(localNock);
      mesh.position.copy(localNock);
      mesh.scale.set(1,span.length(),1);
      mesh.quaternion.setFromUnitVectors(up,span.normalize());
    }
    arrow.visible = Boolean(drawing) && carry>.59 && t>.14;
    const glintScale=drawing?MathUtils.smoothstep(t,.85,1):0;
    glint.visible=glintScale>.01;
    glint.scale.setScalar(glintScale*(1+.19*tremor));
    if (drawing) {
      model.worldToLocal(bow.localToWorld(arrow.position.copy(localNock)));
      arrow.quaternion.copy(bow.quaternion);
    }
  }
  return { update: poseBow, reset() { equipped=0; }, restore() { left.restore(); right.restore(); } };
}

export function createFlyingArrows(scene, asset) {
  const template = asset.scene.getObjectByName('Arrow');
  const pool = [], direction = new Vector3();
  return function update(bolts) {
    while (pool.length < bolts.length) {
      const arrow = template.clone();
      const glint=arrow.getObjectByName('Silver arrow tip glint');
      if (glint) glint.material=glint.material.clone();
      arrow.traverse(part => {
        if (part.isMesh && part!==glint) {
          part.material=Array.isArray(part.material)?part.material.map(m=>m.clone()):part.material.clone();
          part.userData.arrowColors=(Array.isArray(part.material)?part.material:[part.material]).map(m=>m.color?.clone());
        }
      });
      scene.add(arrow);
      pool.push(arrow);
    }
    for (let i=0; i<pool.length; i++) {
      const arrow=pool[i], bolt=bolts[i];
      arrow.visible=Boolean(bolt);
      if (!bolt) continue;
      const size=bolt.modelSize??heroHeight;
      const glint=arrow.getObjectByName('Silver arrow tip glint');
      if (glint) {
        glint.visible=true;
        glint.material.color.setHex(bolt.arrowId==='ammo_fire'?0xffa130:bolt.arrowId==='ammo_poison'?0x79f66a:0xbdebff);
        glint.scale.setScalar(bolt.arrowId==='ammo'?1.4:1.8);
      }
      arrow.traverse(part => {
        if (!part.isMesh || part===glint || !part.userData.arrowColors) return;
        (Array.isArray(part.material)?part.material:[part.material]).forEach((m,j)=>{
          if (m.color && part.userData.arrowColors[j]) {
            m.color.copy(part.userData.arrowColors[j]);
            if (bolt.arrowId==='ammo_poison') m.color.lerp(poisonGreen,.72);
          }
        });
      });
      arrow.scale.set(size,size,size*arrowLengthScale);
      arrow.position.set(bolt.x,bolt.y,bolt.z);
      direction.set(bolt.vx,bolt.vy,bolt.vz).normalize();
      arrow.quaternion.setFromUnitVectors(forward,direction);
    }
  };
}

