import { NumericSettingKey } from './types';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const SETTING_FORMATTERS: Record<NumericSettingKey, (value: number) => string> = {
  vol: (v) => `${Math.round(v * 100)}%`,
  rate: (v) => `${v.toFixed(2)}x`,
  echo: (v) => `${Math.round(v * 100)}%`,
  delay: (v) => `${v.toFixed(2)} ث`,
  fb: (v) => `${Math.round(v * 100)}%`,
  echoTone: (v) => (v >= 12000 ? 'مفتوح' : `${Math.round(v)} هرتز`),
  reverb: (v) => `${Math.round(v * 100)}%`,
  hp: (v) => (v <= 25 ? 'مغلق' : `${Math.round(v)} هرتز`),
  fin: (v) => `${v.toFixed(1)} ث`,
  fout: (v) => `${v.toFixed(1)} ث`,
  warmth: (v) => `${Math.round(v * 100)}%`,
  exciter: (v) => `${Math.round(v * 100)}%`,
  width: (v) =>
    v <= 0.02 ? 'أحادي (Mono)' : Math.abs(v - 1) < 0.02 ? 'طبيعي (100%)' : `${Math.round(v * 100)}%`,
  drive: (v) => `${Math.round(v * 100)}%`,
  phaser: (v) => `${Math.round(v * 100)}%`,
  phaserRate: (v) => `${v.toFixed(1)} هرتز`,
  chorus: (v) => `${Math.round(v * 100)}%`,
  flange: (v) => `${Math.round(v * 100)}%`,
  trem: (v) => `${Math.round(v * 100)}%`,
  ring: (v) => `${Math.round(v * 100)}%`,
  tfreq: (v) => `${v.toFixed(1)} هرتز`,
  rfreq: (v) => `${Math.round(v)} هرتز`,
  lp: (v) => (v >= 20000 ? 'بدون فلتر' : `${Math.round(v)} هرتز`),
  pan: (v) =>
    Math.abs(v) < 0.005
      ? 'وسط'
      : `${v < 0 ? 'يسار ' : 'يمين '}${Math.round(Math.abs(v) * 100)}%`,
};

export function computeDistortionCurve(amount: number, samples = 1024): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 120;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

export function computeTapeWarmthCurve(amount: number, samples = 1024): Float32Array<ArrayBuffer> {
  const drive = 1 + Math.max(0, Math.min(1, amount)) * 3.5;
  const norm = Math.tanh(drive);
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Gentle asymmetric even-harmonic tape saturation
    const biased = x + amount * 0.04 * (x * x - 0.5);
    curve[i] = Math.max(-1, Math.min(1, Math.tanh(biased * drive) / norm));
  }
  return curve;
}

export function computeExciterCurve(amount: number, samples = 1024): Float32Array<ArrayBuffer> {
  const drive = 1 + Math.max(0, Math.min(1, amount)) * 6;
  const norm = Math.tanh(drive);
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

export function computeWaveformPeaks(channelData: Float32Array, numBars = 600): number[] {
  if (channelData.length === 0 || numBars <= 0) {
    return new Array(Math.max(0, numBars)).fill(0);
  }
  const blockSize = Math.max(1, Math.floor(channelData.length / numBars));
  const step = Math.max(1, blockSize >> 6);
  const peaks: number[] = [];
  for (let i = 0; i < numBars; i++) {
    let maxVal = 0;
    const base = i * blockSize;
    for (let j = 0; j < blockSize; j += step) {
      const sample = Math.abs(channelData[base + j] ?? 0);
      if (sample > maxVal) maxVal = sample;
    }
    peaks.push(maxVal);
  }
  const peakMax = Math.max(...peaks, 0.01);
  return peaks.map((p) => p / peakMax);
}

export function clampTrimStart(candidate: number, trimEnd: number, minSpan = 0.01): number {
  return Math.max(0, Math.min(candidate, trimEnd - minSpan));
}

export function clampTrimEnd(candidate: number, trimStart: number, minSpan = 0.01): number {
  return Math.min(1, Math.max(candidate, trimStart + minSpan));
}

export interface FadeSchedule {
  effectiveLength: number;
  initialGain: number;
  fadeInEndSec: number | null;
  fadeOutStartSec: number | null;
  fadeOutEndSec: number | null;
}

export function computeFadeSchedule(
  fromSec: number,
  toSec: number,
  rate: number,
  fin: number,
  fout: number,
  withIn: boolean,
): FadeSchedule {
  const safeRate = Math.max(0.1, rate);
  const effectiveLength = Math.max(0, (toSec - fromSec) / safeRate);
  const useFadeIn = withIn && fin > 0 && effectiveLength > 0;
  const fadeInEndSec = useFadeIn ? Math.min(fin, effectiveLength) : null;
  const useFadeOut = fout > 0 && effectiveLength > fout;
  const fadeOutStartSec = useFadeOut ? effectiveLength - fout : null;
  const fadeOutEndSec = useFadeOut ? effectiveLength : null;

  return {
    effectiveLength,
    initialGain: useFadeIn ? 0 : 1,
    fadeInEndSec,
    fadeOutStartSec,
    fadeOutEndSec,
  };
}

export function buildExportFilename(originalName: string, ext: 'mp3' | 'wav'): string {
  const cleaned = (originalName || 'audio').trim().replace(/\.[^.]+$/, '') || 'audio';
  return `${cleaned}-صدى.${ext}`;
}
