import sampleFiles from 'virtual:combat-audio';
import { loadPublicBytes } from '../core/assets.js';
import { bookVision, observeBookVision } from '../core/book-vision.js';
import { combatSounds } from './combat-sounds.js';

const files = new Set(sampleFiles);
const sampleAliases = {
  orb_fly: 'orb_fly_impact', orb_impact: 'orb_fly_impact', orb_impact_boss: 'orb_fly_impact',
  hero_arrow_hit_stone: 'hero_arrow_hit_solid', hero_arrow_hit_wood: 'hero_arrow_hit_solid',
  hero_arrow_hit_kill: 'hero_arrow_hit_flesh',
  hero_run_stone: 'hero_run_step', hero_run_dirt: 'hero_run_step', hero_run_water: 'hero_walk_water',
};
const samples = new Map();
const voices = new Set();
const variants = new Map();
let context, master, sfxBus, ambienceBus, musicBus, reverbBus;
let whiteNoise, pinkNoise, brownNoise;
const unlockListeners = new Set();

function buildNoiseBuffers(ctx) {
  const length = ctx.sampleRate * 2;
  whiteNoise = ctx.createBuffer(1, length, ctx.sampleRate);
  pinkNoise = ctx.createBuffer(1, length, ctx.sampleRate);
  brownNoise = ctx.createBuffer(1, length, ctx.sampleRate);
  const w = whiteNoise.getChannelData(0);
  const p = pinkNoise.getChannelData(0);
  const b = brownNoise.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lastBrown = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    w[i] = white;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    lastBrown = (lastBrown + 0.028 * white) / 1.028;
    b[i] = Math.max(-1, Math.min(1, lastBrown * 3.4));
  }
}

function buildReverbImpulse(ctx, seconds = 1.65) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 2.75) * (0.82 + 0.18 * Math.sin(i * 0.0023 + ch));
      const white = Math.random() * 2 - 1;
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * decay * 0.55;
    }
  }
  return impulse;
}

export function onAudioUnlock(listener) {
  unlockListeners.add(listener);
  if (context?.state === 'running') listener(getAudioGraph());
}

export function getAudioGraph() {
  if (!context) return null;
  return { context, master, sfxBus, ambienceBus, musicBus, reverbBus, whiteNoise, pinkNoise, brownNoise };
}

export function unlockAudio() {
  try {
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      sfxBus = context.createGain();
      ambienceBus = context.createGain();
      musicBus = context.createGain();
      reverbBus = context.createGain();

      const convolver = context.createConvolver();
      convolver.buffer = buildReverbImpulse(context);
      const reverbWet = context.createGain();
      reverbWet.gain.value = 0.28;
      reverbBus.connect(convolver).connect(reverbWet).connect(master);

      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 10;
      limiter.ratio.value = 5;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.14;

      sfxBus.connect(master);
      ambienceBus.connect(master);
      musicBus.connect(master);
      master.connect(limiter).connect(context.destination);

      const syncVolumes = () => {
        const now = context.currentTime;
        master.gain.setTargetAtTime(bookVision.masterVolume, now, 0.025);
        ambienceBus.gain.setTargetAtTime(bookVision.ambienceVolume ?? 0.62, now, 0.04);
        musicBus.gain.setTargetAtTime(bookVision.musicVolume ?? 0.50, now, 0.05);
      };
      master.gain.value = bookVision.masterVolume;
      ambienceBus.gain.value = bookVision.ambienceVolume ?? 0.62;
      musicBus.gain.value = bookVision.musicVolume ?? 0.50;
      observeBookVision(syncVolumes);

      buildNoiseBuffers(context);
      for (const id in combatSounds) {
        const count = combatSounds[id].variants;
        for (let i = 1; i <= count; i++) {
          loadSample(id, i);
          if (sampleAliases[id]) loadSample(sampleAliases[id], i);
        }
      }
    }
    if (context.state !== 'running') {
      context.resume().then(() => {
        const graph = getAudioGraph();
        if (graph) for (const fn of unlockListeners) fn(graph);
      }).catch(() => {});
    } else {
      const graph = getAudioGraph();
      if (graph) for (const fn of unlockListeners) fn(graph);
    }
  } catch { /* Audio is optional on platforms without Web Audio. */ }
}

function loadSample(id, variant) {
  const stem = 'sfx_' + id + '_0' + variant;
  if (samples.has(stem)) return;
  if (!files.has(stem + '.ogg') && !files.has(stem + '.mp3')) return;
  const entry = { id, buffer: null };
  samples.set(stem, entry);
  void (async () => {
    for (const ext of ['ogg', 'mp3']) {
      const file = stem + '.' + ext;
      if (!files.has(file)) continue;
      try {
        entry.buffer = await context.decodeAudioData(await loadPublicBytes('audio/' + file));
        return;
      } catch { /* A missing or corrupt override leaves the procedural score available. */ }
    }
  })();
}

export function spatialGain(distance, radius = Infinity) {
  if (distance >= radius || distance >= 22) return 0;
  const t = Math.max(0, (distance - 4) / 18);
  const fold = Math.min(1, (radius - distance) / 1.6);
  return (1 - t * t * (3 - 2 * t)) * fold * fold * (3 - 2 * fold);
}

function position(voice, now, player, yaw, initial = false) {
  const { source, enemy, gain, pan } = voice;
  let volume = 1, balance = 0;
  if (source && player) {
    const dx = source.x - player.x, dz = source.z - player.z, distance = Math.hypot(dx, dz);
    volume = spatialGain(distance, enemy ? bookVision.radius : Infinity);
    if (!bookVision.spatialAudio && volume > 0) volume = 1;
    if (bookVision.spatialAudio) {
      balance = 0.82 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, distance);
    }
  }
  if (initial) {
    gain.gain.value = volume;
    pan.pan.value = balance;
  } else {
    gain.gain.setTargetAtTime(volume, now, 0.022);
    pan.pan.setTargetAtTime(balance, now, 0.034);
  }
  return volume > 0;
}

function stop(voice, now = context.currentTime) {
  if (voice.stopping) return;
  voice.stopping = true;
  voice.envelope.gain.cancelScheduledValues(now);
  voice.envelope.gain.setTargetAtTime(0, now, 0.006);
  for (const node of voice.nodes) node.stop(now + 0.038);
}

export function stopAudio(actorId, tag) {
  for (const voice of voices) {
    if ((actorId === undefined || voice.actorId === actorId) && (!tag || voice.tag === tag)) stop(voice);
  }
}

export function updateAudio(player, yaw) {
  if (!context) return;
  const now = context.currentTime;
  for (const voice of voices) {
    if (!voice.stopping && voice.source && !position(voice, now, player, yaw) && voice.tag) stop(voice, now);
  }
}

function createVoice(id, options, player, yaw) {
  if (context?.state !== 'running') return;
  const { source, enemy = false, actorId, tag, reverb = 0 } = options;
  if (source && player && !spatialGain(Math.hypot(source.x - player.x, source.z - player.z), enemy ? bookVision.radius : Infinity)) return;
  let count = 0;
  for (const v of voices) if (v.id === id && ++count === 3) return;
  const gain = context.createGain(), envelope = context.createGain(), pan = context.createStereoPanner();
  const voice = { id, source, enemy, actorId, tag, gain, envelope, pan, nodes: [], filters: [], stopping: false };
  position(voice, context.currentTime, player, yaw, true);
  envelope.connect(gain).connect(pan).connect(sfxBus);
  if (reverb > 0 && reverbBus) {
    const wet = context.createGain();
    wet.gain.value = reverb;
    pan.connect(wet).connect(reverbBus);
    voice.filters.push(wet);
  }
  voices.add(voice);
  return voice;
}

function track(voice, node) {
  voice.nodes.push(node);
  node.onended = () => {
    node.disconnect();
    const i = voice.nodes.indexOf(node);
    if (i >= 0) voice.nodes.splice(i, 1);
    if (voice.nodes.length) return;
    for (const filter of voice.filters) filter.disconnect();
    voice.envelope.disconnect();
    voice.gain.disconnect();
    voice.pan.disconnect();
    voices.delete(voice);
  };
}

function synth(voice, layers, start, duration, rate, sustain = false, jitter = 0) {
  for (const layer of layers) {
    const timeJitter = jitter ? (Math.random() - 0.5) * jitter * 0.008 : 0;
    const a = Math.max(start, start + duration * layer.at + timeJitter);
    const d = Math.max(0.012, duration * layer.span);
    const gain = context.createGain();
    const freqJitter = jitter ? 1 + (Math.random() - 0.5) * jitter * 0.09 : 1;
    const gainJitter = jitter ? 1 + (Math.random() - 0.5) * jitter * 0.14 : 1;
    const peak = Math.max(0.0002, layer.gain * gainJitter);

    gain.gain.setValueAtTime(0.0001, a);
    const attack = sustain ? Math.min(0.075, d * layer.attack) : Math.max(0.0015, d * layer.attack);
    gain.gain.exponentialRampToValueAtTime(peak, a + attack);
    if (sustain && d > 0.24) gain.gain.exponentialRampToValueAtTime(peak * 0.66, a + d - 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, a + d);

    let node, frequency;
    if (layer.wave) {
      node = context.createOscillator();
      node.type = layer.wave;
      frequency = node.frequency;
      node.connect(gain);
    } else {
      node = context.createBufferSource();
      node.buffer = layer.noise === 'brown' ? brownNoise : layer.noise === 'pink' ? pinkNoise : whiteNoise;
      node.loop = true;
      const resonator = context.createBiquadFilter();
      resonator.type = layer.filter ?? 'bandpass';
      resonator.Q.value = layer.q;
      frequency = resonator.frequency;
      node.connect(resonator).connect(gain);
      voice.filters.push(resonator);
    }
    const fStart = Math.max(20, Math.min(18000, layer.hz * rate * freqJitter));
    const fEnd = Math.max(20, Math.min(18000, layer.end * rate * freqJitter));
    frequency.setValueAtTime(fStart, a);
    frequency.exponentialRampToValueAtTime(fEnd, a + d);
    voice.filters.push(gain);
    gain.connect(voice.envelope);
    track(voice, node);
    if (layer.wave) node.start(a);
    else node.start(a, Math.random() * 1.8);
    node.stop(a + d + 0.006);
  }
}

export function playCombat(id, options = {}, player, yaw = 0) {
  const score = combatSounds[id];
  if (!score) return;
  const mergedOptions = score.reverb && options.reverb === undefined ? { ...options, reverb: score.reverb } : options;
  const voice = createVoice(id, mergedOptions, player, yaw);
  if (!voice) return;
  const { delay = 0, duration, volume = 1, pitch = 1, sustain = false } = options;
  const start = context.currentTime + delay;
  const recent = variants.get(id) ?? 0;
  const variant = score.variants === 1 ? 1 : (recent + Math.floor(Math.random() * (score.variants - 1))) % score.variants + 1;
  variants.set(id, variant);
  const spread = score.jitter ? 0.16 : 0.12;
  const rate = pitch * (1 - spread * 0.5 + Math.random() * spread);
  voice.envelope.gain.value = volume * (0.90 + Math.random() * 0.20);
  const buffer = sampleFor(id, variant, score.variants);
  if (buffer) {
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.loop = sustain;
    node.playbackRate.value = duration && !sustain ? buffer.duration / duration * rate / pitch : rate;
    track(voice, node);
    node.connect(voice.envelope);
    node.start(start);
    if (duration) {
      voice.envelope.gain.setTargetAtTime(0.0001, start + Math.max(0, duration - 0.018), 0.004);
      node.stop(start + duration);
    }
  } else {
    synth(voice, score.layers, start, duration ?? score.seconds, rate * (1 + (variant - 1) * 0.025), sustain, score.jitter ?? 0);
  }
}

function sampleFor(id, variant, count) {
  const primary = 'sfx_' + id + '_0', alias = sampleAliases[id] ? 'sfx_' + sampleAliases[id] + '_0' : null;
  for (const prefix of [primary, alias]) {
    if (!prefix) continue;
    for (let i = 0; i < count; i++) {
      const buffer = samples.get(prefix + ((variant + i - 1) % count + 1))?.buffer;
      if (buffer) return buffer;
    }
  }
}

export function playPaper(cue, partials) {
  const reverb = cue === 'bell' || cue === 'resonance' || cue === 'scan' ? 0.45 : 0.12;
  const voice = createVoice('paper:' + cue, { reverb });
  if (!voice) return;
  const start = context.currentTime;
  for (const [hz, duration, amplitude] of partials) {
    const wave = ['snap', 'page', 'shot', 'slot'].includes(cue) ? 'triangle' : 'sine';
    const end = cue === 'potion' ? hz * 1.3 : cue === 'page' || cue === 'shot' ? hz * 0.68 : hz;
    synth(voice, [{ wave, hz, end, gain: amplitude, at: 0, span: 1, attack: 0.008 / duration }], start, duration, 1);
  }
}
