import React, { useRef, useState } from 'react';
import { Mic, Music2, Square, Upload } from 'lucide-react';
import { formatTime } from '../audio/math';

interface ImportHeroProps {
  onFileSelected: (file: File) => void;
  onLoadDemo: () => void;
  recording: boolean;
  recordingSeconds: number;
  onToggleRecord: () => void;
  statusMessage: string;
  isError: boolean;
}

export const ImportHero: React.FC<ImportHeroProps> = ({
  onFileSelected,
  onLoadDemo,
  recording,
  recordingSeconds,
  onToggleRecord,
  statusMessage,
  isError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFileSelected(file);
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragEnter={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-testid="import-hero"
      className={`mx-auto mt-4 max-w-2xl rounded-[22px] border bg-[var(--pan)] px-6 py-10 text-center transition-colors duration-150 sm:px-10 sm:py-14 ${
        dragOver ? 'border-[var(--acc)]' : 'border-[var(--line)]'
      }`}
    >
      <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[var(--pan2)] text-[var(--acc)]">
        <Upload className="h-9 w-9" aria-hidden="true" />
      </div>

      <h1
        className="mt-5 text-[1.65rem] font-extrabold tracking-tight text-[var(--ink)] sm:text-[2rem]"
        style={{ textWrap: 'balance' }}
      >
        عدّل صوتك باحتراف
      </h1>
      <p className="mx-auto mt-2 max-w-md text-[0.95rem] text-[var(--mut)]">
        اسحب ملفاً صوتياً هنا أو اختره من جهازك. تتم المعالجة بالكامل على جهازك ولا يُرفع شيء.
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--acc)] px-6 py-2.5 text-[0.95rem] font-bold text-[var(--on)] transition-opacity hover:opacity-95 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>اختيار ملف</span>
        </button>

        <button
          type="button"
          onClick={onToggleRecord}
          aria-pressed={recording}
          className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-[0.95rem] font-bold transition-colors focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0 ${
            recording
              ? 'bg-[var(--acc2)] text-[var(--on)]'
              : 'bg-[var(--pan2)] text-[var(--ink)] hover:opacity-90'
          }`}
        >
          {recording ? (
            <>
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>إنهاء التسجيل ({formatTime(recordingSeconds)})</span>
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>تسجيل بالميكروفون</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          data-testid="load-demo-btn"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--pan)] px-5 py-2.5 text-[0.95rem] font-bold text-[var(--ink)] transition-colors hover:bg-[var(--pan2)] focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0"
        >
          <Music2 className="h-4 w-4 text-[var(--acc)]" aria-hidden="true" />
          <span>تجربة عينة صوتية</span>
        </button>
      </div>

      {statusMessage ? (
        <p
          role={isError ? 'alert' : 'status'}
          className={`mt-4 text-sm font-medium ${
            isError ? 'text-[var(--acc2)]' : 'text-[var(--mut)]'
          }`}
        >
          {statusMessage}
        </p>
      ) : null}

      <p className="mt-6 text-xs text-[var(--mut)]">
        الصيغ المدعومة: MP3 · WAV · M4A · OGG · AAC
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelected(file);
          e.target.value = '';
        }}
      />
    </section>
  );
};
