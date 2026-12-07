import React, { useCallback, useEffect, useRef } from 'react';
import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { clampTrimEnd, clampTrimStart, formatTime } from '../audio/math';

interface WaveformDeckProps {
  fileName: string;
  duration: number;
  peaks: number[];
  trimStart: number;
  trimEnd: number;
  playing: boolean;
  getPlaybackPosition: () => number;
  analyser: AnalyserNode | null;
  onTrimChange: (nextStart: number, nextEnd: number, commit?: boolean) => void;
  onSeek: (targetSec: number) => void;
  onTogglePlay: () => void;
  onSkip: (deltaSec: number) => void;
}

interface ThemePalette {
  sel: string;
  wave: string;
  handle: string;
  ink: string;
  acc: string;
  line: string;
}

function readThemePalette(): ThemePalette {
  const styles = getComputedStyle(document.documentElement);
  return {
    sel: styles.getPropertyValue('--wsel').trim() || '#088261',
    wave: styles.getPropertyValue('--wave').trim() || '#7b8397',
    handle: styles.getPropertyValue('--acc2').trim() || '#c4650c',
    ink: styles.getPropertyValue('--ink').trim() || '#14171f',
    acc: styles.getPropertyValue('--acc').trim() || '#088261',
    line: styles.getPropertyValue('--line').trim() || '#dfe2ea',
  };
}

export const WaveformDeck: React.FC<WaveformDeckProps> = React.memo(({
  fileName,
  duration,
  peaks,
  trimStart,
  trimEnd,
  playing,
  getPlaybackPosition,
  analyser,
  onTrimChange,
  onSeek,
  onTogglePlay,
  onSkip,
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const curTimeRef = useRef<HTMLSpanElement | null>(null);
  const dragModeRef = useRef<'start' | 'end' | 'seek' | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(128));
  const paletteRef = useRef<ThemePalette | null>(null);

  const trimRef = useRef({ trimStart, trimEnd });
  trimRef.current = { trimStart, trimEnd };

  const playingRef = useRef(playing);
  playingRef.current = playing;

  const durationRef = useRef(duration);
  durationRef.current = duration;

  const peaksRef = useRef(peaks);
  peaksRef.current = peaks;

  const analyserRef = useRef(analyser);
  analyserRef.current = analyser;

  const getPosRef = useRef(getPlaybackPosition);
  getPosRef.current = getPlaybackPosition;

  const drawFrame = useCallback(() => {
    const waveCanvas = waveCanvasRef.current;
    const specCanvas = specCanvasRef.current;
    const dur = durationRef.current;
    const curPos = getPosRef.current();
    const { trimStart: ts, trimEnd: te } = trimRef.current;

    if (!paletteRef.current) {
      paletteRef.current = readThemePalette();
    }
    const pal = paletteRef.current;

    if (curTimeRef.current) {
      curTimeRef.current.textContent = formatTime(curPos);
    }

    const prepareCanvas = (canvas: HTMLCanvasElement) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return null;
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      return { ctx, w, h };
    };

    if (waveCanvas && dur > 0) {
      const prepared = prepareCanvas(waveCanvas);
      if (prepared) {
        const { ctx, w, h } = prepared;
        const pk = peaksRef.current;
        const n = pk.length;

        ctx.fillStyle = pal.sel;
        ctx.globalAlpha = 0.08;
        ctx.fillRect(ts * w, 0, (te - ts) * w, h);
        ctx.globalAlpha = 1;

        for (let i = 2; i < w; i += 3) {
          const frac = i / w;
          const peak = pk[Math.floor(frac * n)] ?? 0;
          const barH = Math.max(3, peak * h * 0.8);
          ctx.fillStyle = frac >= ts && frac <= te ? pal.sel : pal.wave;
          ctx.fillRect(i, (h - barH) / 2, 2, barH);
        }

        ctx.fillStyle = pal.handle;
        [ts * w, te * w].forEach((px) => {
          ctx.fillRect(px - 1.5, 0, 3, h);
          ctx.beginPath();
          ctx.roundRect(px - 8, h / 2 - 14, 16, 28, 6);
          ctx.fill();
        });

        const pp = Math.max(0, Math.min(1, curPos / dur)) * w;
        ctx.fillStyle = pal.ink;
        ctx.fillRect(pp - 1, 0, 2, h);
      }
    }

    if (specCanvas) {
      const prepared = prepareCanvas(specCanvas);
      if (prepared) {
        const { ctx, w, h } = prepared;
        const activeAnalyser = analyserRef.current;

        if (activeAnalyser && playingRef.current) {
          if (freqDataRef.current.length !== activeAnalyser.frequencyBinCount) {
            freqDataRef.current = new Uint8Array(new ArrayBuffer(activeAnalyser.frequencyBinCount));
          }
          const freqData = freqDataRef.current;
          activeAnalyser.getByteFrequencyData(freqData);
          const bars = 32;
          const bw = w / bars;
          const maxBin = Math.max(bars, Math.floor(freqData.length * 0.65));
          ctx.fillStyle = pal.acc;
          ctx.globalAlpha = 0.85;
          for (let i = 0; i < bars; i++) {
            const binIdx = Math.min(
              freqData.length - 1,
              Math.floor(Math.pow(i / bars, 1.35) * maxBin),
            );
            const barH = (freqData[binIdx] / 255) * h;
            ctx.fillRect(i * bw + 1, h - Math.max(2, barH), Math.max(2, bw - 3), Math.max(2, barH));
          }
          ctx.globalAlpha = 1;
        } else {
          const bars = 32;
          const bw = w / bars;
          ctx.fillStyle = pal.line;
          for (let i = 0; i < bars; i++) {
            ctx.fillRect(i * bw + 1, h - 2, Math.max(2, bw - 3), 2);
          }
        }
      }
    }
  }, []);

  // Watch theme changes and viewport resize to redraw cleanly on demand
  useEffect(() => {
    paletteRef.current = readThemePalette();
    drawFrame();

    const observer = new MutationObserver(() => {
      paletteRef.current = readThemePalette();
      drawFrame();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onResize = () => drawFrame();
    window.addEventListener('resize', onResize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [drawFrame]);

  // Redraw whenever track data or trim handles change
  useEffect(() => {
    drawFrame();
  }, [drawFrame, duration, peaks, trimStart, trimEnd, playing]);

  // Run 60fps animation loop ONLY while playing (0% idle CPU when paused)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    const tick = () => {
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, drawFrame]);

  const getPointerFraction = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = waveCanvasRef.current;
    if (!canvas || duration <= 0) return;
    canvas.setPointerCapture(e.pointerId);
    const f = getPointerFraction(e);
    const widthPx = canvas.clientWidth;
    const distStart = Math.abs(f - trimStart) * widthPx;
    const distEnd = Math.abs(f - trimEnd) * widthPx;

    if (distStart < 22 && distStart <= distEnd) {
      dragModeRef.current = 'start';
    } else if (distEnd < 22) {
      dragModeRef.current = 'end';
    } else {
      dragModeRef.current = 'seek';
      onSeek(f * duration);
      requestAnimationFrame(drawFrame);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const mode = dragModeRef.current;
    if (!mode) return;
    const f = getPointerFraction(e);
    if (mode === 'start') {
      onTrimChange(clampTrimStart(f, trimEnd), trimEnd, false);
    } else if (mode === 'end') {
      onTrimChange(trimStart, clampTrimEnd(f, trimStart), false);
    } else {
      onSeek(f * duration);
      requestAnimationFrame(drawFrame);
    }
  };

  const handlePointerUp = () => {
    const mode = dragModeRef.current;
    dragModeRef.current = null;
    if (mode === 'start' || mode === 'end') {
      onTrimChange(trimStart, trimEnd, true);
    }
  };

  const selectedSpan = (trimEnd - trimStart) * duration;
  const hasSelection = trimStart > 0.002 || trimEnd < 0.998;

  return (
    <section
      className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4"
      aria-label="مشغّل الموجة الصوتية"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          className="truncate text-[0.98rem] font-bold text-[var(--ink)]"
          title={fileName}
          data-testid="track-filename"
        >
          {fileName}
        </h2>
        <span className="font-mono-tabular shrink-0 text-xs text-[var(--mut)]">
          {formatTime(duration)}
        </span>
      </div>

      <canvas
        ref={waveCanvasRef}
        data-testid="wave-canvas"
        aria-label="موجة الصوت. اسحب المقبضين للقص واضغط للانتقال"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="mt-2.5 block h-[120px] w-full cursor-pointer touch-none rounded-xl bg-[var(--pan2)]"
      />

      <div
        className="mt-2 flex items-center justify-between text-[0.82rem] text-[var(--mut)]"
        dir="ltr"
      >
        <span ref={curTimeRef} data-testid="current-time" className="font-mono-tabular">
          0:00
        </span>
        <span className="font-bold text-[var(--acc)] tabular-nums" dir="rtl" data-testid="selection-duration">
          {hasSelection ? `المحدد ${formatTime(selectedSpan)}` : 'كامل المقطع'}
        </span>
        <span data-testid="total-time" className="font-mono-tabular">
          {formatTime(duration)}
        </span>
      </div>

      <canvas
        ref={specCanvasRef}
        data-testid="spec-canvas"
        aria-hidden="true"
        className="mt-2.5 block h-[34px] w-full"
      />

      <div className="mt-3 flex items-center justify-center gap-3.5" dir="ltr">
        <button
          type="button"
          onClick={() => {
            onSkip(-5);
            requestAnimationFrame(drawFrame);
          }}
          aria-label="رجوع 5 ثوانٍ"
          className="grid h-12 w-12 place-items-center rounded-full bg-[var(--pan2)] text-[var(--ink)] transition-transform duration-150 hover:opacity-90 active:scale-95 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
        >
          <RotateCcw className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
          data-testid="play-toggle"
          className="grid h-[64px] w-[64px] place-items-center rounded-full bg-[var(--acc)] text-[var(--on)] transition-transform duration-150 hover:opacity-95 active:scale-95 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
        >
          {playing ? <Pause className="h-7 w-7 fill-current" /> : <Play className="h-7 w-7 fill-current translate-x-0.5" />}
        </button>

        <button
          type="button"
          onClick={() => {
            onSkip(5);
            requestAnimationFrame(drawFrame);
          }}
          aria-label="تقديم 5 ثوانٍ"
          className="grid h-12 w-12 place-items-center rounded-full bg-[var(--pan2)] text-[var(--ink)] transition-transform duration-150 hover:opacity-90 active:scale-95 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
        >
          <RotateCw className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
});
