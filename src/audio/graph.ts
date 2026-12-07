import {
  buildExportFilename,
  computeDistortionCurve,
  computeExciterCurve,
  computeFadeSchedule,
  computeTapeWarmthCurve,
} from './math';
import { AudioSettings, EQ_FREQUENCIES, ExportFormat } from './types';

export interface StudioAudioGraph {
  input: AudioNode;
  out: GainNode;
  fade: GainNode;
  applySettings: (settings: AudioSettings) => void;
}

const impulseCache = new Map<number, [Float32Array, Float32Array]>();

function getOrCreateHallImpulseChannels(sampleRate: number): [Float32Array, Float32Array] {
  const cached = impulseCache.get(sampleRate);
  if (cached) return cached;

  const length = Math.floor(sampleRate * 2.4);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  let seed = 0x5f3759df;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  for (let i = 0; i < length; i++) {
    const decay = Math.pow(1 - i / length, 2.6);
    left[i] = nextRand() * decay;
    right[i] = nextRand() * decay;
  }
  const pair: [Float32Array, Float32Array] = [left, right];
  impulseCache.set(sampleRate, pair);
  return pair;
}

function createHallImpulse(ctx: BaseAudioContext): AudioBuffer {
  const [left, right] = getOrCreateHallImpulseChannels(ctx.sampleRate);
  const impulse = ctx.createBuffer(2, left.length, ctx.sampleRate);
  impulse.getChannelData(0).set(left);
  impulse.getChannelData(1).set(right);
  return impulse;
}

export function buildAudioGraph(ctx: BaseAudioContext): StudioAudioGraph {
  const makeFilter = (type: BiquadFilterType, frequency: number, q = 1) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  };

  const makeOsc = (freq: number) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = freq;
    osc.start();
    return osc;
  };

  // 1. Input High-Pass & Voice Clean Compressor + 5-Band EQ
  const hp = makeFilter('highpass', 20, 0.707);
  const bands = EQ_FREQUENCIES.map((freq, idx) => {
    const type: BiquadFilterType = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
    return makeFilter(type, freq, 1);
  });
  const comp = ctx.createDynamicsCompressor();

  let chain: AudioNode = hp;
  for (const band of bands) {
    chain.connect(band);
    chain = band;
  }
  chain.connect(comp);

  // 2. Pro Studio Color: Tape Warmth + Air Exciter + Distortion + Lowpass
  const warmthShaper = ctx.createWaveShaper();
  warmthShaper.oversample = '2x';
  const warmthShelf = makeFilter('lowshelf', 160, 0.7);

  const exciterHp = makeFilter('highpass', 3600, 0.707);
  const exciterShaper = ctx.createWaveShaper();
  exciterShaper.curve = computeExciterCurve(0.65);
  const exciterGain = ctx.createGain();
  exciterGain.gain.value = 0;

  const toneSum = ctx.createGain();
  const waveshaper = ctx.createWaveShaper();
  waveshaper.oversample = '4x';
  const lowpass = makeFilter('lowpass', 20000, 0.707);

  comp.connect(warmthShaper);
  warmthShaper.connect(warmthShelf);
  warmthShelf.connect(toneSum);

  warmthShelf.connect(exciterHp);
  exciterHp.connect(exciterShaper);
  exciterShaper.connect(exciterGain);
  exciterGain.connect(toneSum);

  toneSum.connect(waveshaper);
  waveshaper.connect(lowpass);

  // 3. Modulation Section: Tremolo + Ring Mod + 4-Stage Phaser + Chorus + Flanger
  const tremoloGain = ctx.createGain();
  const tremLfo = makeOsc(5);
  const tremDepth = ctx.createGain();
  tremLfo.connect(tremDepth);
  tremDepth.connect(tremoloGain.gain);

  const ringDry = ctx.createGain();
  const ringWet = ctx.createGain();
  const ringScale = ctx.createGain();
  const ringSum = ctx.createGain();
  const ringOsc = makeOsc(60);
  ringWet.gain.value = 0;
  ringOsc.connect(ringScale);
  ringScale.connect(ringWet.gain);

  lowpass.connect(tremoloGain);
  tremoloGain.connect(ringDry);
  tremoloGain.connect(ringWet);
  ringDry.connect(ringSum);
  ringWet.connect(ringSum);

  // 4-stage cascaded Allpass Phaser
  const phaserCenters = [350, 700, 1400, 2800];
  const phaserFilters = phaserCenters.map((f) => makeFilter('allpass', f, 0.7));
  const phaserLfo = makeOsc(0.8);
  const phaserDepth = ctx.createGain();
  phaserDepth.gain.value = 600;
  for (let i = 0; i < phaserFilters.length; i++) {
    phaserLfo.connect(phaserDepth);
    phaserDepth.connect(phaserFilters[i].frequency);
    if (i > 0) phaserFilters[i - 1].connect(phaserFilters[i]);
  }
  const phaserDry = ctx.createGain();
  const phaserWet = ctx.createGain();
  const modBus = ctx.createGain();

  ringSum.connect(phaserDry);
  ringSum.connect(phaserFilters[0]);
  phaserFilters[phaserFilters.length - 1].connect(phaserWet);
  phaserDry.connect(modBus);
  phaserWet.connect(modBus);

  const chorusDelay = ctx.createDelay(0.1);
  const chorusMix = ctx.createGain();
  const chorusLfo = makeOsc(0.8);
  const chorusDepth = ctx.createGain();
  chorusDelay.delayTime.value = 0.025;
  chorusDepth.gain.value = 0.004;
  chorusLfo.connect(chorusDepth);
  chorusDepth.connect(chorusDelay.delayTime);

  const flangeDelay = ctx.createDelay(0.1);
  const flangeMix = ctx.createGain();
  const flangeFeedback = ctx.createGain();
  const flangeLfo = makeOsc(0.3);
  const flangeDepth = ctx.createGain();
  flangeDelay.delayTime.value = 0.004;
  flangeDepth.gain.value = 0.002;
  flangeLfo.connect(flangeDepth);
  flangeDepth.connect(flangeDelay.delayTime);

  const fade = ctx.createGain();
  modBus.connect(fade);
  modBus.connect(chorusDelay);
  chorusDelay.connect(chorusMix);
  chorusMix.connect(fade);

  modBus.connect(flangeDelay);
  flangeDelay.connect(flangeMix);
  flangeMix.connect(fade);
  flangeDelay.connect(flangeFeedback);
  flangeFeedback.connect(flangeDelay);

  // 4. Stereo Panning & Mid/Side Width Matrix
  const panner = ctx.createStereoPanner();
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);

  const midL = ctx.createGain();
  const midR = ctx.createGain();
  midL.gain.value = 0.5;
  midR.gain.value = 0.5;

  const sideL = ctx.createGain();
  const sideR = ctx.createGain();
  sideL.gain.value = 0.5;
  sideR.gain.value = -0.5;

  const sideWidth = ctx.createGain();
  sideWidth.gain.value = 1;
  const sideInvert = ctx.createGain();
  sideInvert.gain.value = -1;

  fade.connect(panner);
  panner.connect(splitter);

  splitter.connect(midL, 0);
  splitter.connect(midR, 1);
  midL.connect(merger, 0, 0);
  midR.connect(merger, 0, 0);
  midL.connect(merger, 0, 1);
  midR.connect(merger, 0, 1);

  splitter.connect(sideL, 0);
  splitter.connect(sideR, 1);
  sideL.connect(sideWidth);
  sideR.connect(sideWidth);
  sideWidth.connect(merger, 0, 0);
  sideWidth.connect(sideInvert);
  sideInvert.connect(merger, 0, 1);

  // 5. Space Section: Filtered Tape Delay & Convolver Reverb
  const bus = ctx.createGain();
  const delayNode = ctx.createDelay(1.5);
  const feedbackGain = ctx.createGain();
  const echoToneFilter = makeFilter('lowpass', 6500, 0.7);
  const echoGain = ctx.createGain();

  const convolver = ctx.createConvolver();
  convolver.buffer = createHallImpulse(ctx);
  const reverbToneFilter = makeFilter('lowpass', 8500, 0.7);
  const reverbGain = ctx.createGain();

  const masterGain = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  const out = ctx.createGain();
  out.gain.value = 1;

  merger.connect(bus);
  bus.connect(masterGain);

  bus.connect(delayNode);
  delayNode.connect(echoToneFilter);
  echoToneFilter.connect(echoGain);
  echoGain.connect(masterGain);
  echoToneFilter.connect(feedbackGain);
  feedbackGain.connect(delayNode);

  bus.connect(convolver);
  convolver.connect(reverbToneFilter);
  reverbToneFilter.connect(reverbGain);
  reverbGain.connect(masterGain);

  masterGain.connect(limiter);
  limiter.connect(out);

  return {
    input: hp,
    out,
    fade,
    applySettings(s: AudioSettings) {
      const effectiveHp = s.clean ? Math.max(90, s.hp) : s.hp;
      hp.frequency.value = Math.max(15, effectiveHp);

      comp.threshold.value = s.clean ? -28 : 0;
      comp.ratio.value = s.clean ? 4 : 1;
      comp.knee.value = 20;

      bands.forEach((b, i) => {
        b.gain.value = s.eq[i];
      });

      warmthShaper.curve = s.warmth > 0 ? computeTapeWarmthCurve(s.warmth) : null;
      warmthShelf.gain.value = s.warmth * 2.4;
      exciterGain.gain.value = s.exciter * 0.45;

      waveshaper.curve = s.drive > 0 ? computeDistortionCurve(s.drive) : null;
      lowpass.frequency.value = s.lp;

      tremoloGain.gain.value = 1 - s.trem / 2;
      tremDepth.gain.value = s.trem / 2;
      tremLfo.frequency.value = s.tfreq;

      ringScale.gain.value = s.ring;
      ringDry.gain.value = 1 - s.ring * 0.7;
      ringOsc.frequency.value = s.rfreq;

      phaserLfo.frequency.value = s.phaserRate;
      phaserWet.gain.value = s.phaser * 0.7;
      phaserDry.gain.value = 1 - s.phaser * 0.35;

      chorusMix.gain.value = s.chorus * 0.7;
      flangeMix.gain.value = s.flange * 0.7;
      flangeFeedback.gain.value = s.flange * 0.6;

      panner.pan.value = s.pan;
      sideWidth.gain.value = s.width;

      delayNode.delayTime.value = s.delay;
      feedbackGain.gain.value = s.fb;
      echoToneFilter.frequency.value = s.echoTone;
      echoGain.gain.value = s.echo;

      reverbToneFilter.frequency.value = Math.min(14000, s.echoTone + 2000);
      reverbGain.gain.value = s.reverb * 1.4;

      masterGain.gain.value = s.vol * 0.8;

      if (s.limiter) {
        limiter.threshold.value = -1.5;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.08;
      } else {
        limiter.threshold.value = 0;
        limiter.ratio.value = 1;
      }
    },
  };
}

export function scheduleFades(
  graph: StudioAudioGraph,
  startTime: number,
  fromSec: number,
  toSec: number,
  settings: AudioSettings,
  withIn: boolean,
): void {
  const sched = computeFadeSchedule(
    fromSec,
    toSec,
    settings.rate,
    settings.fin,
    settings.fout,
    withIn,
  );
  const gainParam = graph.fade.gain;
  gainParam.cancelScheduledValues(0);
  gainParam.setValueAtTime(sched.initialGain, startTime);

  if (sched.fadeInEndSec !== null) {
    gainParam.linearRampToValueAtTime(1, startTime + sched.fadeInEndSec);
  }
  if (sched.fadeOutStartSec !== null && sched.fadeOutEndSec !== null) {
    gainParam.setValueAtTime(1, startTime + sched.fadeOutStartSec);
    gainParam.linearRampToValueAtTime(0, startTime + sched.fadeOutEndSec);
  }
}

export function createDemoAudioBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const durationSec = 6;
  const frameCount = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const notes = [261.63, 277.18, 329.63, 349.23, 392.0, 349.23, 329.63, 277.18];
  const noteDuration = durationSec / notes.length;

  for (let i = 0; i < frameCount; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.min(notes.length - 1, Math.floor(t / noteDuration));
    const localT = t - noteIdx * noteDuration;
    const env = Math.min(1, localT / 0.03) * Math.exp(-localT * 3.1);
    const freq = notes[noteIdx];

    const toneL =
      (Math.sin(2 * Math.PI * freq * t) * 0.65 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.22 +
        Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.25) *
      env;
    const toneR =
      (Math.sin(2 * Math.PI * (freq * 1.002) * t) * 0.65 +
        Math.sin(2 * Math.PI * freq * 2 * t + 0.35) * 0.22 +
        Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.25) *
      env;

    const beatT = t % 0.75;
    const pulse = Math.sin(2 * Math.PI * 110 * beatT) * Math.exp(-beatT * 18) * 0.22;

    left[i] = Math.max(-0.95, Math.min(0.95, (toneL + pulse) * 0.55));
    right[i] = Math.max(-0.95, Math.min(0.95, (toneR + pulse) * 0.55));
  }

  return buffer;
}

export async function renderAndEncodeAudio(
  sourceBuffer: AudioBuffer,
  trimStartFrac: number,
  trimEndFrac: number,
  settings: AudioSettings,
  format: ExportFormat,
  originalName: string,
  onProgress: (percent: number, stageLabel: string) => void,
): Promise<{ blob: Blob; filename: string }> {
  onProgress(8, 'جارٍ تطبيق التأثيرات...');
  const sr = sourceBuffer.sampleRate;
  const startSec = trimStartFrac * sourceBuffer.duration;
  const endSec = trimEndFrac * sourceBuffer.duration;
  const spanSec = Math.max(0.05, endSec - startSec);
  const tailSec = settings.reverb > 0 || settings.echo > 0 ? 2.8 : 0.2;
  const totalFrames = Math.max(1, Math.ceil((spanSec / settings.rate + tailSec) * sr));

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sr);
  const graph = buildAudioGraph(offlineCtx);
  graph.applySettings(settings);
  graph.out.connect(offlineCtx.destination);

  const source = offlineCtx.createBufferSource();
  source.buffer = sourceBuffer;
  source.playbackRate.value = settings.rate;
  source.connect(graph.input);
  scheduleFades(graph, 0, startSec, endSec, settings, true);
  source.start(0, startSec, spanSec);

  const [rendered, encoders] = await Promise.all([
    offlineCtx.startRendering(),
    import('./encoders'),
  ]);
  onProgress(40, format === 'mp3' ? 'جارٍ ترميز MP3...' : 'جارٍ تجهيز WAV...');

  await new Promise((resolve) => setTimeout(resolve, 16));

  const left = rendered.getChannelData(0);
  const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;

  let bytes: Uint8Array<ArrayBuffer>;
  let mimeType: string;

  if (format === 'mp3') {
    bytes = encoders.encodeMp3Bytes(left, right, rendered.sampleRate, (frac) => {
      onProgress(40 + Math.round(frac * 58), 'جارٍ ترميز MP3...');
    });
    mimeType = 'audio/mpeg';
  } else {
    bytes = encoders.encodeWavBytes(left, right, rendered.sampleRate);
    mimeType = 'audio/wav';
  }

  onProgress(100, 'تم تجهيز الملف.');
  return {
    blob: new Blob([bytes], { type: mimeType }),
    filename: buildExportFilename(originalName, format),
  };
}
