import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportFilename,
  clampTrimEnd,
  clampTrimStart,
  computeDistortionCurve,
  computeExciterCurve,
  computeFadeSchedule,
  computeTapeWarmthCurve,
  computeWaveformPeaks,
  formatTime,
  SETTING_FORMATTERS,
} from './math';
import { applyPreset, PRESET_CATEGORIES, PRESETS } from './presets';
import { DEFAULT_SETTINGS } from './types';
import { encodeMp3Bytes, encodeWavBytes, floatToInt16Pcm } from './encoders';

test('formatTime formats seconds to m:ss cleanly', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(5.9), '0:05');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(-4), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('SETTING_FORMATTERS produce localized Arabic labels including new pro controls', () => {
  assert.equal(SETTING_FORMATTERS.vol(1.25), '125%');
  assert.equal(SETTING_FORMATTERS.rate(0.82), '0.82x');
  assert.equal(SETTING_FORMATTERS.lp(20000), 'بدون فلتر');
  assert.equal(SETTING_FORMATTERS.lp(900), '900 هرتز');
  assert.equal(SETTING_FORMATTERS.hp(20), 'مغلق');
  assert.equal(SETTING_FORMATTERS.hp(85), '85 هرتز');
  assert.equal(SETTING_FORMATTERS.width(0), 'أحادي (Mono)');
  assert.equal(SETTING_FORMATTERS.width(1), 'طبيعي (100%)');
  assert.equal(SETTING_FORMATTERS.width(1.6), '160%');
  assert.equal(SETTING_FORMATTERS.warmth(0.45), '45%');
  assert.equal(SETTING_FORMATTERS.exciter(0.3), '30%');
  assert.equal(SETTING_FORMATTERS.phaser(0.8), '80%');
  assert.equal(SETTING_FORMATTERS.echoTone(12000), 'مفتوح');
  assert.equal(SETTING_FORMATTERS.echoTone(2600), '2600 هرتز');
  assert.equal(SETTING_FORMATTERS.pan(0), 'وسط');
  assert.equal(SETTING_FORMATTERS.pan(-0.5), 'يسار 50%');
  assert.equal(SETTING_FORMATTERS.pan(0.4), 'يمين 40%');
});

test('PRESETS contain categorized studio presets and applyPreset preserves fades cleanly', () => {
  assert.ok(PRESETS.length >= 38);
  assert.equal(PRESET_CATEGORIES.length, 5);
  const podcast = PRESETS.find((p) => p.name === 'ماسترينغ بودكاست');
  assert.ok(podcast);
  const applied = applyPreset(podcast, { fin: 1.5, fout: 2.0 });
  assert.equal(applied.clean, true);
  assert.equal(applied.limiter, true);
  assert.equal(applied.warmth, 0.25);
  assert.equal(applied.exciter, 0.2);
  assert.equal(applied.fin, 1.5);
  assert.equal(applied.fout, 2.0);
  assert.equal(DEFAULT_SETTINGS.warmth, 0);
  assert.equal(DEFAULT_SETTINGS.limiter, true);
});

test('saturation, exciter, and distortion curves stay bounded in [-1, 1]', () => {
  for (const curve of [
    computeDistortionCurve(0.6, 1024),
    computeTapeWarmthCurve(0.7, 1024),
    computeExciterCurve(0.8, 1024),
  ]) {
    assert.equal(curve.length, 1024);
    for (let i = 0; i < curve.length; i++) {
      assert.ok(curve[i] >= -1 && curve[i] <= 1);
    }
    assert.ok(curve[0] < -0.8);
    assert.ok(curve[curve.length - 1] > 0.8);
  }
});

test('computeWaveformPeaks normalizes peaks to [0, 1] with max 1', () => {
  const samples = new Float32Array(2400);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.sin(i * 0.05) * 0.5;
  }
  const peaks = computeWaveformPeaks(samples, 20);
  assert.equal(peaks.length, 20);
  const maxPeak = Math.max(...peaks);
  assert.ok(Math.abs(maxPeak - 1) < 0.001);
  for (const p of peaks) {
    assert.ok(p >= 0 && p <= 1);
  }
});

test('trim handle clamping enforces minimum span', () => {
  assert.equal(clampTrimStart(0.95, 0.9), 0.89);
  assert.equal(clampTrimStart(-0.2, 0.5), 0);
  assert.equal(clampTrimEnd(0.4, 0.5), 0.51);
  assert.equal(clampTrimEnd(1.4, 0.5), 1);
});

test('computeFadeSchedule accounts for playback rate and clip bounds', () => {
  const sched = computeFadeSchedule(2, 12, 2, 1.5, 2.0, true);
  assert.equal(sched.effectiveLength, 5);
  assert.equal(sched.initialGain, 0);
  assert.equal(sched.fadeInEndSec, 1.5);
  assert.equal(sched.fadeOutStartSec, 3);
  assert.equal(sched.fadeOutEndSec, 5);
});

test('floatToInt16Pcm clamps clipping samples accurately', () => {
  const pcm = floatToInt16Pcm(new Float32Array([-2, -1, 0, 1, 2]));
  assert.deepEqual(Array.from(pcm), [-32768, -32768, 0, 32767, 32767]);
});

test('encodeWavBytes writes valid RIFF/WAVE header and exact byte length', () => {
  const sr = 44100;
  const len = 4410;
  const left = new Float32Array(len).fill(0.25);
  const right = new Float32Array(len).fill(-0.25);
  const wav = encodeWavBytes(left, right, sr);
  assert.equal(wav.length, 44 + len * 4);
  const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
  const format = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
  assert.equal(header, 'RIFF');
  assert.equal(format, 'WAVE');
});

test('encodeMp3Bytes encodes stereo audio to non-empty MP3 frames and reports progress', () => {
  const sr = 44100;
  const len = 22050;
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    left[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.4;
    right[i] = Math.sin((2 * Math.PI * 554.37 * i) / sr) * 0.4;
  }
  const progressValues: number[] = [];
  const mp3 = encodeMp3Bytes(left, right, sr, (p) => progressValues.push(p));
  assert.ok(mp3.length > 500);
  assert.equal(progressValues[progressValues.length - 1], 1);
  assert.equal(mp3[0], 0xff);
});

test('buildExportFilename strips extension and appends Arabic suffix', () => {
  assert.equal(buildExportFilename('podcast.wav', 'mp3'), 'podcast-صدى.mp3');
  assert.equal(buildExportFilename('تسجيل جديد', 'wav'), 'تسجيل جديد-صدى.wav');
  assert.equal(buildExportFilename('', 'mp3'), 'audio-صدى.mp3');
});
