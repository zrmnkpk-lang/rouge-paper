import { onAudioUnlock } from './audio-manager.js';
import { bookVision } from '../core/book-vision.js';
import { braziers, campfires, rainRoof, rainStrength, villageArea, waterSDF } from '../core/weald-map.js';

// Note frequencies (Hz) in D Dorian / D Aeolian for medieval dark-fantasy scoring.
const N = {
  D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, Bb2: 116.54, C3: 130.81,
  D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94, C4: 261.63,
  D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88, C5: 523.25,
  D5: 587.33, E5: 659.25, F5: 698.46,
};

const PATTERNS = {
  journal: {
    bpm: 74,
    lute: [N.D3, N.A3, N.F4, N.E4, N.D4, N.A3, N.C4, N.A3, N.Bb2, N.F3, N.D4, N.C4, N.A3, N.G3, N.E3, 0],
    flute: [0, 0, N.A4, 0, 0, 0, N.G4, N.F4, 0, 0, 0, 0, N.E4, 0, N.D4, 0],
    bass: [N.D2, 0, 0, 0, 0, 0, 0, 0, N.Bb2, 0, 0, 0, N.A2, 0, 0, 0],
  },
  village: {
    bpm: 82,
    lute: [N.D3, N.A3, N.D4, N.E4, N.F4, N.E4, N.D4, N.A3, N.G3, N.B3, N.D4, N.C4, N.A3, N.E4, N.D4, 0],
    flute: [N.A4, 0, 0, N.B4, N.C5, 0, N.A4, 0, N.G4, 0, N.F4, N.E4, N.D4, 0, 0, 0],
    bass: [N.D2, 0, 0, 0, N.A2, 0, 0, 0, N.G2, 0, 0, 0, N.A2, 0, 0, 0],
  },
  weald: {
    bpm: 68,
    lute: [N.D3, 0, N.A3, 0, 0, N.F3, 0, N.E3, N.D3, 0, 0, N.Bb3, 0, N.A3, 0, 0],
    flute: [0, 0, 0, 0, N.F4, 0, 0, 0, 0, 0, N.E4, 0, 0, 0, N.D4, 0],
    bass: [N.D2, 0, 0, 0, 0, 0, 0, 0, N.C3, 0, 0, 0, N.A2, 0, 0, 0],
  },
  combat: {
    bpm: 112,
    lute: [N.D3, N.D3, N.A3, N.D3, N.F3, N.E3, N.D3, N.C3, N.Bb2, N.F3, N.A3, N.G3, N.A2, N.E3, N.G3, N.A3],
    flute: [N.D5, 0, N.C5, N.Bb4, N.A4, 0, N.G4, N.F4, N.G4, 0, N.A4, N.F4, N.E4, 0, N.A4, 0],
    bass: [N.D2, 0, N.D2, 0, N.F2, 0, N.D2, 0, N.Bb2, 0, N.G2, 0, N.A2, 0, N.A2, 0],
  },
  boss: {
    bpm: 118,
    lute: [N.D3, N.A3, N.D4, N.Bb3, N.A3, N.G3, N.F3, N.E3, N.D3, N.A3, N.C4, N.Bb3, N.A3, N.E3, N.F3, N.E3],
    flute: [N.D5, N.E5, N.F5, 0, N.E5, N.D5, N.C5, N.Bb4, N.A4, 0, N.Bb4, N.C5, N.A4, 0, N.E5, 0],
    bass: [N.D2, N.D2, 0, N.D2, N.F2, 0, N.G2, 0, N.Bb2, 0, N.Bb2, 0, N.A2, 0, N.A2, N.C3],
  },
};

let graph = null;
let initialized = false;
let schedulerId = null;
let nextStepAt = 0;
let stepIndex = 0;
let phraseCount = 0;
let nextWildlifeAt = 0;

// Continuous ambience nodes
let windGainL, windGainR, windFilterL, windFilterR;
let rainBedGain, rainHighGain, rainFilter;
let streamGain, fireGain;
let droneGain, droneFilter, droneOsc1, droneOsc2;

const state = {
  music: 'journal',
  rain: 0,
  sheltered: false,
  stream: 0,
  fire: 0,
  darkness: 0.5,
  inField: false,
  combatMix: 0,
};

function makeLoop(ctx, buffer, filterType, freq, q, panValue, destination) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  const pan = ctx.createStereoPanner();
  pan.pan.value = panValue;
  src.connect(filter).connect(gain).connect(pan).connect(destination);
  src.start(0, Math.random() * 1.5);
  return { src, filter, gain, pan };
}

function initGraph(audioGraph) {
  if (initialized || !audioGraph) return;
  graph = audioGraph;
  initialized = true;
  const { context: ctx, ambienceBus, musicBus, reverbBus, pinkNoise, whiteNoise } = graph;

  // 1. Stereo woodland wind bed with slow LFO filter modulation.
  const windL = makeLoop(ctx, pinkNoise, 'bandpass', 320, 0.9, -0.55, ambienceBus);
  const windR = makeLoop(ctx, pinkNoise, 'bandpass', 410, 0.85, 0.55, ambienceBus);
  windGainL = windL.gain; windGainR = windR.gain;
  windFilterL = windL.filter; windFilterR = windR.filter;

  const windLfo = ctx.createOscillator();
  windLfo.frequency.value = 0.11;
  const lfoDepthL = ctx.createGain(), lfoDepthR = ctx.createGain();
  lfoDepthL.gain.value = 115;
  lfoDepthR.gain.value = -135;
  windLfo.connect(lfoDepthL).connect(windFilterL.frequency);
  windLfo.connect(lfoDepthR).connect(windFilterR.frequency);
  windLfo.start();

  // 2. Adaptive rain layers (warm patter + delicate rain-sheet shimmer).
  const rainBed = makeLoop(ctx, pinkNoise, 'lowpass', 1100, 0.6, 0, ambienceBus);
  const rainHigh = makeLoop(ctx, whiteNoise, 'bandpass', 3400, 0.7, 0, ambienceBus);
  rainBedGain = rainBed.gain;
  rainHighGain = rainHigh.gain;
  rainFilter = rainBed.filter;

  // 3. Creek / stream proximity layer.
  const stream = makeLoop(ctx, pinkNoise, 'bandpass', 1180, 1.4, 0, ambienceBus);
  streamGain = stream.gain;
  const streamLfo = ctx.createOscillator();
  streamLfo.frequency.value = 0.43;
  const streamDepth = ctx.createGain();
  streamDepth.gain.value = 280;
  streamLfo.connect(streamDepth).connect(stream.filter.frequency);
  streamLfo.start();

  // 4. Campfire / brazier warmth layer.
  const fire = makeLoop(ctx, pinkNoise, 'bandpass', 520, 1.2, 0, ambienceBus);
  fireGain = fire.gain;

  // 5. Warm medieval cello / hurdy-gurdy low drone (D2 + A2 fifth) for music bed.
  droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 210;
  droneFilter.Q.value = 0.9;
  droneGain = ctx.createGain();
  droneGain.gain.value = 0.0001;
  droneOsc1 = ctx.createOscillator();
  droneOsc1.type = 'sawtooth';
  droneOsc1.frequency.value = N.D2;
  droneOsc2 = ctx.createOscillator();
  droneOsc2.type = 'triangle';
  droneOsc2.frequency.value = N.A2;
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = 0.55;
  droneOsc1.connect(droneFilter);
  droneOsc2.connect(osc2Gain).connect(droneFilter);
  droneFilter.connect(droneGain).connect(musicBus);
  const droneWet = ctx.createGain();
  droneWet.gain.value = 0.25;
  droneGain.connect(droneWet).connect(reverbBus);
  droneOsc1.start();
  droneOsc2.start();

  nextStepAt = ctx.currentTime + 0.15;
  nextWildlifeAt = ctx.currentTime + 8 + Math.random() * 6;
  schedulerId = setInterval(tickScheduler, 120);
}

onAudioUnlock(initGraph);

function playLute(freq, time, velocity = 0.11, duration = 1.15) {
  const { context: ctx, musicBus, reverbBus } = graph;
  const osc = ctx.createOscillator();
  const over = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const wet = ctx.createGain();
  osc.type = 'triangle';
  over.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);
  over.frequency.setValueAtTime(freq * 2, time);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(4200, freq * 6.5), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), time + duration * 0.72);

  const overGain = ctx.createGain();
  overGain.gain.value = 0.24;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(velocity, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(velocity * 0.34, time + duration * 0.32);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  wet.gain.value = 0.42;
  osc.connect(filter);
  over.connect(overGain).connect(filter);
  filter.connect(gain);
  gain.connect(musicBus);
  gain.connect(wet).connect(reverbBus);

  osc.start(time); over.start(time);
  osc.stop(time + duration + 0.03); over.stop(time + duration + 0.03);
  osc.onended = () => {
    osc.disconnect(); over.disconnect(); overGain.disconnect();
    filter.disconnect(); gain.disconnect(); wet.disconnect();
  };
}

function playFlute(freq, time, velocity = 0.068, duration = 1.45, tense = false) {
  const { context: ctx, musicBus, reverbBus, pinkNoise } = graph;
  const osc = ctx.createOscillator();
  const breath = ctx.createBufferSource();
  const breathFilter = ctx.createBiquadFilter();
  const breathGain = ctx.createGain();
  const gain = ctx.createGain();
  const wet = ctx.createGain();
  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();

  osc.type = tense ? 'sawtooth' : 'sine';
  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.value = tense ? freq * 2.4 : freq * 3.5;

  osc.frequency.setValueAtTime(freq * 0.992, time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.08);
  vib.frequency.value = tense ? 5.6 : 4.4;
  vibGain.gain.value = freq * (tense ? 0.009 : 0.005);
  vib.connect(vibGain).connect(osc.frequency);

  breath.buffer = pinkNoise;
  breath.loop = true;
  breathFilter.type = 'bandpass';
  breathFilter.frequency.value = freq * 1.5;
  breathFilter.Q.value = 3.2;
  breathGain.gain.value = velocity * 0.16;

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(velocity, time + Math.min(0.18, duration * 0.24));
  gain.gain.exponentialRampToValueAtTime(velocity * 0.72, time + duration * 0.72);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  wet.gain.value = 0.58;
  osc.connect(toneFilter).connect(gain);
  breath.connect(breathFilter).connect(breathGain).connect(gain);
  gain.connect(musicBus);
  gain.connect(wet).connect(reverbBus);

  osc.start(time); vib.start(time); breath.start(time, Math.random());
  osc.stop(time + duration + 0.04); vib.stop(time + duration + 0.04); breath.stop(time + duration + 0.04);
  osc.onended = () => {
    osc.disconnect(); vib.disconnect(); vibGain.disconnect();
    breath.disconnect(); breathFilter.disconnect(); breathGain.disconnect();
    toneFilter.disconnect(); gain.disconnect(); wet.disconnect();
  };
}

function playFrameDrum(time, accent = false) {
  const { context: ctx, musicBus, reverbBus, brownNoise } = graph;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const wet = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(accent ? 112 : 86, time);
  osc.frequency.exponentialRampToValueAtTime(accent ? 54 : 44, time + 0.16);
  const peak = accent ? 0.20 : 0.12;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
  wet.gain.value = 0.22;
  osc.connect(gain);
  gain.connect(musicBus);
  gain.connect(wet).connect(reverbBus);

  // Soft leather skin slap
  const slap = ctx.createBufferSource();
  slap.buffer = brownNoise;
  const slapFilter = ctx.createBiquadFilter();
  slapFilter.type = 'bandpass';
  slapFilter.frequency.value = accent ? 460 : 320;
  slapFilter.Q.value = 1.2;
  const slapGain = ctx.createGain();
  slapGain.gain.setValueAtTime(0.0001, time);
  slapGain.gain.exponentialRampToValueAtTime(accent ? 0.09 : 0.045, time + 0.005);
  slapGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
  slap.connect(slapFilter).connect(slapGain).connect(musicBus);

  osc.start(time); slap.start(time, Math.random());
  osc.stop(time + 0.26); slap.stop(time + 0.11);
  osc.onended = () => {
    osc.disconnect(); gain.disconnect(); wet.disconnect();
    slap.disconnect(); slapFilter.disconnect(); slapGain.disconnect();
  };
}

function playDistantWildlife(time) {
  const { context: ctx, ambienceBus, reverbBus } = graph;
  const pan = ctx.createStereoPanner();
  pan.pan.value = (Math.random() - 0.5) * 1.4;
  pan.connect(ambienceBus);
  const wet = ctx.createGain();
  wet.gain.value = 0.72;
  pan.connect(wet).connect(reverbBus);

  // Soft distant woodland owl hoot (two gentle descending notes)
  const notes = state.darkness > 0.45 ? [[370, 349, 0, 0.34], [349, 294, 0.42, 0.58]] : [[587, 523, 0, 0.22]];
  for (const [f0, f1, offset, dur] of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, time + offset);
    osc.frequency.exponentialRampToValueAtTime(f1, time + offset + dur);
    g.gain.setValueAtTime(0.0001, time + offset);
    g.gain.exponentialRampToValueAtTime(0.022, time + offset + dur * 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, time + offset + dur);
    osc.connect(g).connect(pan);
    osc.start(time + offset);
    osc.stop(time + offset + dur + 0.05);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }
  setTimeout(() => { pan.disconnect(); wet.disconnect(); }, 1800);
}

function playFireCrackle(time) {
  const { context: ctx, ambienceBus, whiteNoise } = graph;
  const src = ctx.createBufferSource();
  src.buffer = whiteNoise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2400 + Math.random() * 2400;
  filter.Q.value = 3.5;
  const gain = ctx.createGain();
  const peak = 0.045 * state.fire * (0.6 + Math.random() * 0.6);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.024);
  src.connect(filter).connect(gain).connect(ambienceBus);
  src.start(time, Math.random());
  src.stop(time + 0.03);
  src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
}

function tickScheduler() {
  if (!graph || graph.context.state !== 'running' || document.hidden) return;
  const ctx = graph.context;
  const now = ctx.currentTime;
  if (nextStepAt < now - 0.35) nextStepAt = now + 0.05;

  const pattern = PATTERNS[state.music] ?? PATTERNS.weald;
  const stepSeconds = 60 / pattern.bpm / 2; // eighth-note grid
  const isCombat = state.music === 'combat' || state.music === 'boss';

  while (nextStepAt < now + 0.28) {
    const i = stepIndex % 16;
    const t = nextStepAt;
    const luteNote = pattern.lute[i];
    const fluteNote = pattern.flute[i];
    const bassNote = pattern.bass[i];

    // Sparse phrasing in exploration so the music breathes and leaves room for SFX.
    const playBar = isCombat || phraseCount % 3 !== 2;
    if (luteNote && playBar) {
      const vel = (i % 4 === 0 ? 0.095 : 0.068) * (isCombat ? 1.15 : 0.92);
      playLute(luteNote, t, vel, isCombat ? 0.52 : 1.25);
    }
    if (fluteNote && (isCombat || phraseCount % 2 === 1)) {
      playFlute(fluteNote, t, isCombat ? 0.058 : 0.046, isCombat ? 0.65 : 1.55, isCombat);
    }
    if (bassNote) {
      playLute(bassNote, t, isCombat ? 0.13 : 0.085, isCombat ? 0.72 : 1.9);
    }
    if (isCombat && (i % 4 === 0 || (state.music === 'boss' && i % 4 === 2) || i === 14)) {
      playFrameDrum(t, i % 8 === 0);
    }

    // Subtle fire crackle ticks when standing near a campfire or lit brazier.
    if (state.fire > 0.15 && Math.random() < 0.26 * state.fire) {
      playFireCrackle(t + Math.random() * stepSeconds);
    }

    stepIndex++;
    if (stepIndex % 16 === 0) phraseCount++;
    nextStepAt += stepSeconds;
  }

  if (state.inField && now >= nextWildlifeAt) {
    nextWildlifeAt = now + 11 + Math.random() * 11;
    if (state.music !== 'combat' && state.music !== 'boss' && state.rain < 0.75) {
      playDistantWildlife(now + 0.1);
    }
  }
}

export function updateWorldAudio(mode, run, player) {
  if (!initialized || !graph || graph.context.state !== 'running') return;
  const ctx = graph.context;
  const now = ctx.currentTime;

  const inField = mode === 'field' && run?.phase === 'active';
  const isMenu = mode === 'journal' || mode === 'title' || mode === 'chapter_book' || mode === 'loading';
  state.inField = inField;
  const dusk = run ? Math.min(1, run.elapsed / Math.max(1, run.duration)) : 0.5;
  state.darkness = isMenu ? 0.72 : (bookVision.autoNight ? dusk : bookVision.night);

  // Determine adaptive music mood.
  let targetMusic = 'journal';
  if (mode === 'summary' || isMenu || mode === 'departure' || mode === 'fade_black') {
    targetMusic = 'journal';
  } else if (inField && player) {
    const bossActive = run.enemies.some(e => e.isBoss && e.active && e.hp > 0 && e.aiState === 'chase');
    if (bossActive) targetMusic = 'boss';
    else if (run.wasChased) targetMusic = 'combat';
    else if (villageArea(player.x, player.z)) targetMusic = 'village';
    else targetMusic = 'weald';
  }
  state.music = targetMusic;

  // Weather & proximity ambience calculation.
  const rawRain = inField && run ? rainStrength(run) : (isMenu ? 0.24 : 0.18);
  const sheltered = inField && player && run ? rainRoof(player.x, player.z, run) > 0 : false;
  state.rain = rawRain;
  state.sheltered = sheltered;

  let nearStream = 0;
  let nearFire = 0;
  if (inField && player) {
    const wDist = Math.max(0, waterSDF(player.x, player.z));
    if (wDist < 14) {
      nearStream = Math.max(nearStream, Math.max(0, 1 - wDist / 14));
    }
    for (const [fx, fz] of campfires) {
      nearFire = Math.max(nearFire, Math.max(0, 1 - Math.hypot(player.x - fx, player.z - fz) / 11));
    }
    for (const b of braziers) {
      if (run.lit?.has(b.id)) {
        nearFire = Math.max(nearFire, Math.max(0, 1 - Math.hypot(player.x - b.x, player.z - b.z) / 9.5));
      }
    }
  }
  state.stream = nearStream;
  state.fire = nearFire;

  // Smoothly apply ambience & drone gains.
  const windBase = mode === 'journal' ? 0.042 : targetMusic === 'village' ? 0.048 : 0.068 + state.darkness * 0.025;
  windGainL.gain.setTargetAtTime(windBase, now, 0.35);
  windGainR.gain.setTargetAtTime(windBase * 0.92, now, 0.35);

  const rainLevel = Math.min(1.2, rawRain) * (sheltered ? 0.52 : 1);
  rainBedGain.gain.setTargetAtTime(rainLevel * 0.052, now, 0.28);
  rainHighGain.gain.setTargetAtTime(rainLevel * (sheltered ? 0.008 : 0.026), now, 0.28);
  rainFilter.frequency.setTargetAtTime(sheltered ? 580 : 1180 + rainLevel * 380, now, 0.25);

  streamGain.gain.setTargetAtTime(nearStream * 0.085, now, 0.3);
  fireGain.gain.setTargetAtTime(nearFire * 0.072, now, 0.25);

  // Adaptive cello/hurdy-gurdy drone intensity & filter warmth.
  const droneLevel = targetMusic === 'boss' ? 0.095 : targetMusic === 'combat' ? 0.075 : targetMusic === 'weald' ? 0.055 : 0.042;
  const droneCutoff = targetMusic === 'boss' ? 360 : targetMusic === 'combat' ? 290 : targetMusic === 'weald' ? 190 : 230;
  droneGain.gain.setTargetAtTime(droneLevel, now, 0.45);
  droneFilter.frequency.setTargetAtTime(droneCutoff, now, 0.45);
}
