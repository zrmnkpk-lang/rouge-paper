import { MathUtils, PointLight, SpotLight, Vector3 } from 'three';
import { bookVision, heroHeight } from '../core/book-vision.js';

export function createHunterLantern(scene, walls) {
  const front = new SpotLight(0xffcf86, 0, 5.5, 1.34, .34, 1.65);
  front.name = 'Hunter lantern front';
  front.castShadow = true;
  front.shadow.mapSize.set(512, 512);
  front.shadow.camera.near = .12;
  // The beam points straight down when retracted. Keep its shadow axes steady there.
  front.shadow.camera.up.set(0, 0, -1);
  front.shadow.bias = -.0002;
  front.shadow.normalBias = .014;
  front.shadow.radius = 1.6;

  const back = new PointLight(0xe6c3a5, 0, 3, 1.65);
  back.name = 'Hunter lantern back';
  scene.add(front, front.target, back);

  const center = new Vector3();
  const frontReach = 1.08, frontRight = .45;
  const arm = Math.hypot(frontReach, frontRight);
  let lastRun, lastTime, yaw, floor, darkness;

  return function update(run, player, heading, floorY, night, time, preview) {
    if (preview) {
      front.intensity = back.intensity = 0;
      front.shadow.autoUpdate = false;
      lastRun = null;
      return;
    }
    front.shadow.autoUpdate = true;
    if (run !== lastRun || time < lastTime) {
      yaw = heading;
      floor = floorY;
      darkness = night;
      lastRun = run;
    } else {
      const dt = time - lastTime;
      const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
      yaw += MathUtils.clamp(turn * (1 - Math.exp(-11 * dt)), -8 * dt, 8 * dt);
      floor = MathUtils.damp(floor, floorY, 18, dt);
      darkness = MathUtils.damp(darkness, night, 7, dt);
    }
    lastTime = time;
    center.set(player.x, floor + heroHeight * .65, player.z);
    // Retract both mounts continuously before the front lamp can enter a facade.
    const scale = bookVision.heroScale;
    let clearance = arm * scale;
    for (const wall of walls) clearance = Math.min(clearance, wall.distanceToPoint(center) - .20);
    const reach = Math.max(0, clearance) / arm;
    const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
    function mount(position, ahead, right, height) {
      position.set(center.x + (ahead * forwardX + right * forwardZ) * reach, floor + height,
        center.z + (ahead * forwardZ - right * forwardX) * reach);
    }
    mount(front.position, frontReach, frontRight, heroHeight * 1.14);
    mount(front.target.position, .81, .04, .48 * scale);
    mount(back.position, -.76, .22, heroHeight * .58);

    const radius = bookVision.lanternRadius + (run.lanternBonus ?? 0);
    front.distance = radius;
    back.distance = radius * .56;
    front.intensity = (2.2 + 7.8 * darkness) * (1 + .016 * Math.sin(time * 4.6));
    back.intensity = .20 + 1.05 * darkness;
  };
}
