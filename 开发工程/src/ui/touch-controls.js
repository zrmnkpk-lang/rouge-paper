export function createTouchControls(canPlay) {
  const stick = document.querySelector('#touch-stick');
  const sprint = document.querySelector('#touch-sprint');
  const direction = { x: 0, z: 0 };
  let stickPointer = null;
  let sprintPointer = null;

  function moveStick(event) {
    if (event.pointerId !== stickPointer) return;
    const bounds = stick.getBoundingClientRect();
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dz = event.clientY - (bounds.top + bounds.height / 2);
    const distance = Math.hypot(dx, dz);
    const travel = Math.min(distance, bounds.width * .32);
    const x = distance > 8 ? dx / distance : 0;
    const z = distance > 8 ? dz / distance : 0;
    direction.x = x;
    direction.z = z;
    stick.style.setProperty('--stick-x', `${x * travel}px`);
    stick.style.setProperty('--stick-y', `${z * travel}px`);
  }

  function releaseStick() {
    const pointer = stickPointer;
    stickPointer = null;
    direction.x = direction.z = 0;
    stick.classList.remove('held');
    stick.style.removeProperty('--stick-x');
    stick.style.removeProperty('--stick-y');
    if (pointer !== null && stick.hasPointerCapture(pointer)) stick.releasePointerCapture(pointer);
  }

  function releaseSprint() {
    const pointer = sprintPointer;
    sprintPointer = null;
    sprint.classList.remove('held');
    if (pointer !== null && sprint.hasPointerCapture(pointer)) sprint.releasePointerCapture(pointer);
  }

  stick.addEventListener('pointerdown', event => {
    if (event.button !== 0 || stickPointer !== null || !canPlay()) return;
    event.preventDefault();
    stickPointer = event.pointerId;
    stick.setPointerCapture(stickPointer);
    stick.classList.add('held');
    moveStick(event);
  });
  stick.addEventListener('pointermove', moveStick);
  sprint.addEventListener('pointerdown', event => {
    if (event.button !== 0 || sprintPointer !== null || !canPlay()) return;
    event.preventDefault();
    sprintPointer = event.pointerId;
    sprint.setPointerCapture(sprintPointer);
    sprint.classList.add('held');
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, event => { if (event.pointerId === stickPointer) releaseStick(); });
    sprint.addEventListener(type, event => { if (event.pointerId === sprintPointer) releaseSprint(); });
  }

  return {
    direction,
    get sprinting() { return sprintPointer !== null; },
    reset() { releaseStick(); releaseSprint(); },
  };
}
