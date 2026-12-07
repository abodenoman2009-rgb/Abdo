import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Moon,
  Radio,
  Sliders,
  Sparkles,
  Sun,
  Waves,
} from 'lucide-react';
import {
  buildAudioGraph,
  createDemoAudioBuffer,
  renderAndEncodeAudio,
  scheduleFades,
  StudioAudioGraph,
} from './audio/graph';
import { computeWaveformPeaks } from './audio/math';
import { applyPreset, cloneSettings } from './audio/presets';
import {
  AudioSettings,
  DEFAULT_SETTINGS,
  EqBands,
  ExportFormat,
  NumericSettingKey,
  PresetDefinition,
  TabId,
} from './audio/types';
import { ConnectivityStatus } from './components/ConnectivityStatus';
import { ImportHero } from './components/ImportHero';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  clearActiveProjectOffline,
  flushOfflineQueue,
  getPendingQueue,
  loadActiveProjectOffline,
  queueOfflineOperation,
  saveAudioBinaryOffline,
  saveProjectMetaOffline,
} from './pwa/offlineStore';
import { useOnlineStatus } from './pwa/useOnlineStatus';

const WaveformDeck = React.lazy(() =>
  import('./components/WaveformDeck').then((m) => ({ default: m.WaveformDeck })),
);
const StudioControls = React.lazy(() =>
  import('./components/StudioControls').then((m) => ({ default: m.StudioControls })),
);

const TABS: ReadonlyArray<{ id: TabId; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'fx', label: 'تأثيرات', Icon: Sparkles },
  { id: 'tone', label: 'الصوت', Icon: Sliders },
  { id: 'eq', label: 'الموازن', Icon: Activity },
  { id: 'echo', label: 'الصدى', Icon: Radio },
  { id: 'mod', label: 'إبداعي', Icon: Waves },
  { id: 'out', label: 'حفظ', Icon: Download },
];

const THEME_STORAGE_KEY = 'sada-theme-preference';

const StudioSkeleton: React.FC = () => (
  <div className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
    <div className="h-5 w-36 rounded bg-[var(--pan2)]" />
    <div className="mt-3 h-28 w-full rounded-xl bg-[var(--pan2)]" />
  </div>
);

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  const isOnline = useOnlineStatus();
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [justSynced, setJustSynced] = useState(false);

  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [fileName, setFileName] = useState('');
  const [peaks, setPeaks] = useState<number[]>([]);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(1);

  const [settings, setSettings] = useState<AudioSettings>(() => cloneSettings(DEFAULT_SETTINGS));
  const [activePreset, setActivePreset] = useState('الأصلي');
  const [activeTab, setActiveTab] = useState<TabId>('fx');
  const [playing, setPlaying] = useState(false);
  const [restoredFromCache, setRestoredFromCache] = useState(false);

  const [heroMessage, setHeroMessage] = useState('');
  const [heroError, setHeroError] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp3');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState('');
  const [downloadReady, setDownloadReady] = useState<{ url: string; filename: string } | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<StudioAudioGraph | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const audioIdRef = useRef<string>('');
  const settingsRef = useRef<AudioSettings>(settings);
  const playingRef = useRef(false);
  const offsetRef = useRef(0);
  const startTimeRef = useRef(0);
  const trimRef = useRef({ trimStart: 0, trimEnd: 1 });
  const prevOnlineRef = useRef(isOnline);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  bufferRef.current = audioBuffer;
  settingsRef.current = settings;
  playingRef.current = playing;
  trimRef.current = { trimStart, trimEnd };

  // Prefetch studio UI chunks during idle time after fast first paint
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const prefetch = () => {
      void import('./components/WaveformDeck');
      void import('./components/StudioControls');
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(prefetch, { timeout: 1200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors
    }
  }, [dark]);

  useEffect(() => {
    return () => {
      if (downloadReady?.url) URL.revokeObjectURL(downloadReady.url);
    };
  }, [downloadReady]);

  const ensureAudioContext = useCallback(() => {
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const graph = buildAudioGraph(ctx);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      graph.out.connect(ctx.destination);
      graph.out.connect(analyser);
      graph.applySettings(settingsRef.current);
      ctxRef.current = ctx;
      graphRef.current = graph;
      analyserRef.current = analyser;
    }
    if (ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume();
    }
    return ctxRef.current;
  }, []);

  const getStartSec = () => {
    const buf = bufferRef.current;
    return buf ? trimRef.current.trimStart * buf.duration : 0;
  };

  const getEndSec = () => {
    const buf = bufferRef.current;
    return buf ? trimRef.current.trimEnd * buf.duration : 0;
  };

  const getPlaybackPosition = useCallback(() => {
    const ctx = ctxRef.current;
    const buf = bufferRef.current;
    if (!buf) return 0;
    const endSec = trimRef.current.trimEnd * buf.duration;
    if (playingRef.current && ctx) {
      return Math.min(
        endSec,
        offsetRef.current + (ctx.currentTime - startTimeRef.current) * settingsRef.current.rate,
      );
    }
    return offsetRef.current;
  }, []);

  const pausePlayback = useCallback(() => {
    if (!playingRef.current) return;
    offsetRef.current = getPlaybackPosition();
    playingRef.current = false;
    setPlaying(false);
    try {
      sourceRef.current?.stop();
    } catch {
      // Ignore already-stopped source nodes
    }
    sourceRef.current = null;
  }, [getPlaybackPosition]);

  const startPlayback = useCallback(() => {
    const buf = bufferRef.current;
    if (!buf) return;
    const ctx = ensureAudioContext();
    const graph = graphRef.current;
    if (!graph) return;

    const a = getStartSec();
    const b = getEndSec();
    if (offsetRef.current < a || offsetRef.current >= b - 0.05) {
      offsetRef.current = a;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = settingsRef.current.rate;
    src.connect(graph.input);
    scheduleFades(
      graph,
      ctx.currentTime,
      offsetRef.current,
      b,
      settingsRef.current,
      Math.abs(offsetRef.current - a) < 0.05,
    );

    sourceRef.current = src;
    src.onended = () => {
      if (sourceRef.current === src && playingRef.current) {
        playingRef.current = false;
        offsetRef.current = a;
        setPlaying(false);
      }
    };

    startTimeRef.current = ctx.currentTime;
    src.start(0, offsetRef.current, Math.max(0.01, b - offsetRef.current));
    playingRef.current = true;
    setPlaying(true);
  }, [ensureAudioContext]);

  const rebasePlayback = useCallback(() => {
    if (playingRef.current && ctxRef.current) {
      offsetRef.current = getPlaybackPosition();
      startTimeRef.current = ctxRef.current.currentTime;
    }
  }, [getPlaybackPosition]);

  const seekTo = useCallback(
    (targetSec: number) => {
      const wasPlaying = playingRef.current;
      if (wasPlaying) pausePlayback();
      const a = getStartSec();
      const b = getEndSec();
      offsetRef.current = Math.max(a, Math.min(b, targetSec));
      if (wasPlaying) startPlayback();
    },
    [pausePlayback, startPlayback],
  );

  const loadDecodedBuffer = useCallback(
    (
      decoded: AudioBuffer,
      name: string,
      initialOpts?: {
        trimStart?: number;
        trimEnd?: number;
        settings?: AudioSettings;
        activePreset?: string;
        activeTab?: TabId;
        skipBinaryPersist?: boolean;
      },
    ) => {
      pausePlayback();
      const computedPeaks = computeWaveformPeaks(decoded.getChannelData(0), 600);
      const nextSettings = initialOpts?.settings
        ? cloneSettings({ ...DEFAULT_SETTINGS, ...initialOpts.settings })
        : cloneSettings(DEFAULT_SETTINGS);
      const nextTrimStart = initialOpts?.trimStart ?? 0;
      const nextTrimEnd = initialOpts?.trimEnd ?? 1;
      const nextAudioId = `${name}:${decoded.duration.toFixed(3)}:${decoded.sampleRate}`;
      audioIdRef.current = nextAudioId;

      offsetRef.current = nextTrimStart * decoded.duration;
      trimRef.current = { trimStart: nextTrimStart, trimEnd: nextTrimEnd };
      settingsRef.current = nextSettings;
      graphRef.current?.applySettings(nextSettings);

      setAudioBuffer(decoded);
      setFileName(name);
      setPeaks(computedPeaks);
      setTrimStart(nextTrimStart);
      setTrimEnd(nextTrimEnd);
      setSettings(nextSettings);
      setActivePreset(initialOpts?.activePreset ?? 'الأصلي');
      setActiveTab(initialOpts?.activeTab ?? 'fx');
      setExportProgress(0);
      setExportMessage('');
      setDownloadReady((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return null;
      });

      // Persist heavy PCM audio binary ONLY once on load (never on slider changes)
      if (!initialOpts?.skipBinaryPersist) {
        const channels: Float32Array[] = [];
        for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
          channels.push(new Float32Array(decoded.getChannelData(ch)));
        }
        void saveAudioBinaryOffline({
          id: nextAudioId,
          fileName: name,
          sampleRate: decoded.sampleRate,
          duration: decoded.duration,
          channels,
        });
      }
    },
    [pausePlayback],
  );

  const handleLoadDemo = useCallback(() => {
    const offline = new OfflineAudioContext(2, 44100 * 6, 44100);
    const demoBuf = createDemoAudioBuffer(offline);
    setHeroMessage('');
    setHeroError(false);
    setRestoredFromCache(false);
    loadDecodedBuffer(demoBuf, 'عينة ستوديو صدى.wav');
  }, [loadDecodedBuffer]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      handleLoadDemo();
      return;
    }

    (async () => {
      const [pending, saved] = await Promise.all([
        getPendingQueue(),
        loadActiveProjectOffline(),
      ]);
      if (!cancelled) setPendingSyncCount(pending.length);
      if (!saved || cancelled || saved.channels.length === 0) return;

      try {
        const sr = saved.sampleRate || 44100;
        const frames = saved.channels[0].length;
        const offline = new OfflineAudioContext(saved.channels.length, Math.max(1, frames), sr);
        const restoredBuf = offline.createBuffer(saved.channels.length, frames, sr);
        saved.channels.forEach((chData, chIdx) => {
          restoredBuf.copyToChannel(new Float32Array(chData), chIdx);
        });
        if (!cancelled) {
          loadDecodedBuffer(restoredBuf, saved.fileName, {
            trimStart: saved.trimStart,
            trimEnd: saved.trimEnd,
            settings: saved.settings,
            activePreset: saved.activePreset,
            activeTab: saved.activeTab,
            skipBinaryPersist: true,
          });
          setRestoredFromCache(true);
        }
      } catch {
        // Ignore corrupted offline snapshot
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [handleLoadDemo, loadDecodedBuffer]);

  // Persist ONLY tiny JSON metadata on settings/trim/preset/tab edits (zero PCM cloning!)
  useEffect(() => {
    if (!audioBuffer) return;
    const timer = window.setTimeout(() => {
      const updatedAt = Date.now();
      void saveProjectMetaOffline({
        id: 'current',
        audioId: audioIdRef.current,
        fileName,
        trimStart,
        trimEnd,
        settings,
        activePreset,
        activeTab,
        updatedAt,
      });

      if (!navigator.onLine) {
        void queueOfflineOperation({
          id: `sync-${updatedAt}`,
          dedupeKey: 'project:current',
          type: 'save_project',
          payload: {
            fileName,
            activePreset,
            trimStart,
            trimEnd,
            settings,
          },
          createdAt: updatedAt,
        }).then((q) => setPendingSyncCount(q.length));
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [audioBuffer, fileName, trimStart, trimEnd, settings, activePreset, activeTab]);

  const handleManualSync = useCallback(async () => {
    const { remaining } = await flushOfflineQueue();
    setPendingSyncCount(remaining.length);
    setJustSynced(true);
    window.setTimeout(() => setJustSynced(false), 3500);
  }, []);

  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline) {
      void handleManualSync();
    }
  }, [isOnline, handleManualSync]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      setHeroMessage('جارٍ قراءة الملف...');
      setHeroError(false);
      setRestoredFromCache(false);
      try {
        const ctx = ensureAudioContext();
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf);
        setHeroMessage('');
        loadDecodedBuffer(decoded, file.name);
      } catch {
        setHeroMessage('تعذر قراءة الملف. جرّب MP3 أو WAV أو M4A.');
        setHeroError(true);
      }
    },
    [ensureAudioContext, loadDecodedBuffer],
  );

  const handleToggleRecord = useCallback(async () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);
        setRecordingSeconds(0);
        try {
          const ctx = ensureAudioContext();
          const blob = new Blob(chunks);
          const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
          setHeroMessage('');
          setHeroError(false);
          setRestoredFromCache(false);
          loadDecodedBuffer(decoded, 'تسجيل جديد.wav');
        } catch {
          setHeroMessage('تعذر معالجة التسجيل.');
          setHeroError(true);
        }
      };

      mr.start();
      setRecording(true);
      setRecordingSeconds(0);
      setHeroMessage('جارٍ التسجيل...');
      setHeroError(false);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setHeroMessage('لم يُسمح باستخدام الميكروفون. فعّل الإذن ثم أعد المحاولة.');
      setHeroError(true);
    }
  }, [ensureAudioContext, loadDecodedBuffer]);

  const updateSettings = useCallback(
    (updater: (prev: AudioSettings) => AudioSettings, presetLabel?: string) => {
      rebasePlayback();
      setSettings((prev) => {
        const next = updater(prev);
        settingsRef.current = next;
        graphRef.current?.applySettings(next);
        if (sourceRef.current && playingRef.current) {
          sourceRef.current.playbackRate.value = next.rate;
        }
        return next;
      });
      if (presetLabel !== undefined) {
        setActivePreset(presetLabel);
      }
    },
    [rebasePlayback],
  );

  const handleSelectPreset = useCallback(
    (preset: PresetDefinition) => {
      updateSettings(
        (prev) => applyPreset(preset, { fin: prev.fin, fout: prev.fout }),
        preset.name,
      );
    },
    [updateSettings],
  );

  const handleChangeSetting = useCallback(
    (key: NumericSettingKey, value: number) => {
      updateSettings((prev) => ({ ...prev, [key]: value }));
    },
    [updateSettings],
  );

  const handleChangeClean = useCallback(
    (clean: boolean) => {
      updateSettings((prev) => ({ ...prev, clean }));
    },
    [updateSettings],
  );

  const handleChangeLimiter = useCallback(
    (limiter: boolean) => {
      updateSettings((prev) => ({ ...prev, limiter }));
    },
    [updateSettings],
  );

  const handleChangeEq = useCallback(
    (bandIdx: number, gainDb: number) => {
      updateSettings((prev) => {
        const nextEq = [...prev.eq] as EqBands;
        nextEq[bandIdx] = gainDb;
        return { ...prev, eq: nextEq };
      }, 'مخصص');
    },
    [updateSettings],
  );

  const handleReset = useCallback(() => {
    updateSettings(() => cloneSettings(DEFAULT_SETTINGS), 'الأصلي');
  }, [updateSettings]);

  const handleTrimChange = useCallback(
    (nextStart: number, nextEnd: number, commit = false) => {
      setTrimStart(nextStart);
      setTrimEnd(nextEnd);
      trimRef.current = { trimStart: nextStart, trimEnd: nextEnd };
      if (commit && bufferRef.current) {
        const a = nextStart * bufferRef.current.duration;
        const b = nextEnd * bufferRef.current.duration;
        const cur = getPlaybackPosition();
        if (cur < a || cur > b) {
          seekTo(a);
        } else if (playingRef.current) {
          seekTo(cur);
        }
      }
    },
    [getPlaybackPosition, seekTo],
  );

  const handleExport = useCallback(async () => {
    if (!audioBuffer || exporting) return;
    setExporting(true);
    setExportProgress(5);
    setExportMessage('جارٍ تطبيق التأثيرات...');
    setDownloadReady((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });

    try {
      const { blob, filename } = await renderAndEncodeAudio(
        audioBuffer,
        trimStart,
        trimEnd,
        settings,
        exportFormat,
        fileName,
        (pct, label) => {
          setExportProgress(pct);
          setExportMessage(label);
        },
      );
      const url = URL.createObjectURL(blob);
      setDownloadReady({ url, filename });
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setExportMessage(`تم تجهيز الملف (${filename}).`);

      if (!navigator.onLine) {
        const ts = Date.now();
        const q = await queueOfflineOperation({
          id: `export-${ts}`,
          dedupeKey: `export:${filename}`,
          type: 'record_export',
          payload: { filename, exportFormat, activePreset, ts },
          createdAt: ts,
        });
        setPendingSyncCount(q.length);
      }
    } catch {
      setExportMessage('تعذر التصدير. جرّب مقطعاً أقصر أو أعد المحاولة.');
    } finally {
      setExporting(false);
    }
  }, [activePreset, audioBuffer, exportFormat, exporting, fileName, settings, trimEnd, trimStart]);

  const handleNewFile = useCallback(() => {
    pausePlayback();
    setAudioBuffer(null);
    setFileName('');
    setPeaks([]);
    setHeroMessage('');
    setHeroError(false);
    setRestoredFromCache(false);
    void clearActiveProjectOffline();
  }, [pausePlayback]);

  const handleTogglePlay = useCallback(() => {
    if (playingRef.current) pausePlayback();
    else startPlayback();
  }, [pausePlayback, startPlayback]);

  const handleSkip = useCallback(
    (delta: number) => {
      seekTo(getPlaybackPosition() + delta);
    },
    [getPlaybackPosition, seekTo],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && bufferRef.current) {
        const tag = (e.target as HTMLElement | null)?.tagName ?? '';
        if (!/^(INPUT|BUTTON|SELECT|TEXTAREA|A)$/.test(tag)) {
          e.preventDefault();
          handleTogglePlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  return (
    <div
      className="min-h-screen bg-[var(--bg)] text-[var(--ink)]"
      data-state={audioBuffer ? (playing ? 'playing' : 'ready') : 'empty'}
      data-online={isOnline ? 'online' : 'offline'}
    >
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
              <rect width="32" height="32" rx="9" fill="var(--acc)" />
              <g fill="var(--on)">
                <rect x="6" y="13" width="3" height="6" rx="1.5" />
                <rect x="11" y="8" width="3" height="16" rx="1.5" />
                <rect x="16" y="11" width="3" height="10" rx="1.5" />
                <rect x="21" y="6" width="3" height="20" rx="1.5" />
              </g>
            </svg>
            <span className="text-[1.15rem] font-extrabold tracking-tight text-[var(--ink)]">
              ستوديو صدى
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
              className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--pan2)] text-[var(--ink)] transition-opacity hover:opacity-85 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {audioBuffer ? (
              <button
                type="button"
                onClick={handleNewFile}
                data-testid="new-file-btn"
                className="min-h-[40px] rounded-xl bg-[var(--pan2)] px-3.5 py-2 text-sm font-bold text-[var(--ink)] transition-opacity hover:opacity-85 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0"
              >
                ملف جديد
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-4 pt-3 pb-24 sm:px-6 lg:pb-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <ConnectivityStatus
            isOnline={isOnline}
            pendingCount={pendingSyncCount}
            justSynced={justSynced}
            onSyncNow={handleManualSync}
          />
          {restoredFromCache && audioBuffer ? (
            <span className="text-xs font-medium text-[var(--mut)]" data-testid="restored-notice">
              تمت استعادة آخر مشروع محفوظ محلياً
            </span>
          ) : null}
        </div>

        {!audioBuffer ? (
          <ImportHero
            onFileSelected={handleFileSelected}
            onLoadDemo={handleLoadDemo}
            recording={recording}
            recordingSeconds={recordingSeconds}
            onToggleRecord={handleToggleRecord}
            statusMessage={heroMessage}
            isError={heroError}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
            <div className="lg:sticky lg:top-20 lg:col-span-5">
              <Suspense fallback={<StudioSkeleton />}>
                <WaveformDeck
                  fileName={fileName}
                  duration={audioBuffer.duration}
                  peaks={peaks}
                  trimStart={trimStart}
                  trimEnd={trimEnd}
                  playing={playing}
                  getPlaybackPosition={getPlaybackPosition}
                  analyser={analyserRef.current}
                  onTrimChange={handleTrimChange}
                  onSeek={seekTo}
                  onTogglePlay={handleTogglePlay}
                  onSkip={handleSkip}
                />
              </Suspense>

              <div className="mt-3 hidden items-center justify-between rounded-[16px] border border-[var(--line)] bg-[var(--pan)] px-4 py-3 text-xs text-[var(--mut)] lg:flex">
                <span>
                  التأثير النشط: <strong className="text-[var(--ink)]">{activePreset}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{Math.round(settings.vol * 100)}% صوت</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{settings.rate.toFixed(2)}x سرعة</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                role="tablist"
                aria-label="أدوات التحرير"
                className="mb-3 hidden grid-cols-6 gap-1 rounded-[14px] border border-[var(--line)] bg-[var(--pan)] p-1 lg:grid"
              >
                {TABS.map(({ id, label, Icon }) => {
                  const selected = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(id)}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] px-2 text-[0.86rem] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 ${
                        selected
                          ? 'bg-[var(--pan2)] font-extrabold text-[var(--acc)]'
                          : 'font-medium text-[var(--mut)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <Suspense fallback={<StudioSkeleton />}>
                <StudioControls
                  activeTab={activeTab}
                  settings={settings}
                  activePreset={activePreset}
                  exportFormat={exportFormat}
                  exporting={exporting}
                  exportProgress={exportProgress}
                  exportMessage={exportMessage}
                  downloadReady={downloadReady}
                  onSelectPreset={handleSelectPreset}
                  onChangeSetting={handleChangeSetting}
                  onChangeClean={handleChangeClean}
                  onChangeLimiter={handleChangeLimiter}
                  onChangeEq={handleChangeEq}
                  onChangeExportFormat={setExportFormat}
                  onExport={handleExport}
                  onReset={handleReset}
                />
              </Suspense>
            </div>
          </div>
        )}
      </main>

      {audioBuffer ? (
        <nav
          role="tablist"
          aria-label="أدوات التحرير"
          className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[var(--line)] bg-[var(--pan)]/95 px-1.5 pt-1 pb-[calc(6px+env(safe-area-inset-bottom,0px))] backdrop-blur-md lg:hidden"
        >
          {TABS.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`flex min-h-[50px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[0.74rem] transition-colors focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 ${
                  selected ? 'font-extrabold text-[var(--acc)]' : 'font-medium text-[var(--mut)]'
                }`}
              >
                <Icon className="h-[20px] w-[20px]" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
