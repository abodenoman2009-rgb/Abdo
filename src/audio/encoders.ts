import { Mp3Encoder } from '@breezystack/lamejs';

export function floatToInt16Pcm(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    out[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }
  return out;
}

export function encodeMp3Bytes(
  leftChannel: Float32Array,
  rightChannel: Float32Array,
  sampleRate: number,
  onProgress?: (fraction: number) => void,
  kbps = 192,
): Uint8Array<ArrayBuffer> {
  const encoder = new Mp3Encoder(2, sampleRate, kbps);
  const leftPcm = floatToInt16Pcm(leftChannel);
  const rightPcm = floatToInt16Pcm(rightChannel);
  const chunkSize = 1152 * 20;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < leftPcm.length; i += chunkSize) {
    const lSlice = leftPcm.subarray(i, i + chunkSize);
    const rSlice = rightPcm.subarray(i, i + chunkSize);
    const encoded = encoder.encodeBuffer(lSlice, rSlice);
    if (encoded.length > 0) {
      chunks.push(encoded);
      totalBytes += encoded.length;
    }
    onProgress?.(Math.min(1, i / Math.max(1, leftPcm.length)));
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    chunks.push(flushed);
    totalBytes += flushed.length;
  }

  onProgress?.(1);
  const result = new Uint8Array(new ArrayBuffer(totalBytes));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export function encodeWavBytes(
  leftChannel: Float32Array,
  rightChannel: Float32Array,
  sampleRate: number,
): Uint8Array<ArrayBuffer> {
  const numFrames = leftChannel.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataByteLength = numFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const leftPcm = floatToInt16Pcm(leftChannel);
  const rightPcm = floatToInt16Pcm(rightChannel);
  let pos = 44;
  for (let i = 0; i < numFrames; i++) {
    view.setInt16(pos, leftPcm[i], true);
    view.setInt16(pos + 2, rightPcm[i], true);
    pos += 4;
  }

  return new Uint8Array(buffer);
}
