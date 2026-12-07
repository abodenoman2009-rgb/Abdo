import React, { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { SETTING_FORMATTERS } from '../audio/math';
import { PRESET_CATEGORIES, PRESETS } from '../audio/presets';
import {
  AudioSettings,
  EQ_BAND_LABELS,
  ExportFormat,
  NumericSettingKey,
  PresetCategory,
  PresetDefinition,
  TabId,
} from '../audio/types';

interface SliderDef {
  key: NumericSettingKey;
  label: string;
  min: number;
  max: number;
  step: number;
}

const TONE_SLIDERS: ReadonlyArray<SliderDef> = [
  { key: 'vol', label: 'مستوى الصوت', min: 0, max: 2, step: 0.01 },
  { key: 'rate', label: 'السرعة والنغمة', min: 0.5, max: 2, step: 0.01 },
  { key: 'hp', label: 'قص الجهير (HPF)', min: 20, max: 500, step: 5 },
  { key: 'fin', label: 'تلاشي البداية', min: 0, max: 5, step: 0.1 },
  { key: 'fout', label: 'تلاشي النهاية', min: 0, max: 5, step: 0.1 },
];

const ECHO_SLIDERS: ReadonlyArray<SliderDef> = [
  { key: 'echo', label: 'قوة الصدى', min: 0, max: 1, step: 0.01 },
  { key: 'delay', label: 'مدة الصدى', min: 0.05, max: 1, step: 0.01 },
  { key: 'fb', label: 'تكرار الصدى', min: 0, max: 0.85, step: 0.01 },
  { key: 'echoTone', label: 'نعومة الصدى (فلتر)', min: 800, max: 12000, step: 100 },
  { key: 'reverb', label: 'صدى القاعة', min: 0, max: 1, step: 0.01 },
  { key: 'width', label: 'اتساع الاستيريو (M/S)', min: 0, max: 2, step: 0.02 },
];

const STUDIO_COLOR_SLIDERS: ReadonlyArray<SliderDef> = [
  { key: 'warmth', label: 'دفء تناظري (شريطي)', min: 0, max: 1, step: 0.01 },
  { key: 'exciter', label: 'إضاءة وهواء (Exciter)', min: 0, max: 1, step: 0.01 },
  { key: 'drive', label: 'تشويه (ديستورشن)', min: 0, max: 1, step: 0.01 },
  { key: 'lp', label: 'فلتر الحدّة (أقل = أكتم)', min: 300, max: 20000, step: 100 },
  { key: 'pan', label: 'التوازن يمين / يسار', min: -1, max: 1, step: 0.01 },
];

const MOD_WAVE_SLIDERS: ReadonlyArray<SliderDef> = [
  { key: 'phaser', label: 'فيزر احترافي (Phaser)', min: 0, max: 1, step: 0.01 },
  { key: 'phaserRate', label: 'سرعة الفيزر', min: 0.1, max: 5, step: 0.1 },
  { key: 'chorus', label: 'كورس (تعدد الأصوات)', min: 0, max: 1, step: 0.01 },
  { key: 'flange', label: 'فلانجر (نفّاث)', min: 0, max: 1, step: 0.01 },
  { key: 'trem', label: 'ترمولو (اهتزاز)', min: 0, max: 1, step: 0.01 },
  { key: 'tfreq', label: 'سرعة الترمولو', min: 0.5, max: 15, step: 0.1 },
  { key: 'ring', label: 'روبوت', min: 0, max: 1, step: 0.01 },
  { key: 'rfreq', label: 'نغمة الروبوت', min: 20, max: 400, step: 1 },
];

interface SliderRowProps {
  def: SliderDef;
  value: number;
  onChange: (key: NumericSettingKey, value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = React.memo(({ def, value, onChange }) => {
  const inputId = `slider-${def.key}`;
  return (
    <div className="my-3.5 grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1">
      <label htmlFor={inputId} className="text-[0.92rem] font-medium text-[var(--ink)]">
        {def.label}
      </label>
      <output
        htmlFor={inputId}
        dir="ltr"
        className="tabular-nums text-[0.88rem] font-bold text-[var(--acc)]"
      >
        {SETTING_FORMATTERS[def.key](value)}
      </output>
      <input
        id={inputId}
        type="range"
        min={def.min}
        max={def.max}
        step={def.step}
        value={value}
        onChange={(e) => onChange(def.key, Number(e.target.value))}
        className="col-span-2 h-8 w-full cursor-pointer"
      />
    </div>
  );
});

interface StudioControlsProps {
  activeTab: TabId;
  settings: AudioSettings;
  activePreset: string;
  exportFormat: ExportFormat;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
  downloadReady: { url: string; filename: string } | null;
  onSelectPreset: (preset: PresetDefinition) => void;
  onChangeSetting: (key: NumericSettingKey, value: number) => void;
  onChangeClean: (clean: boolean) => void;
  onChangeLimiter: (limiter: boolean) => void;
  onChangeEq: (bandIndex: number, gainDb: number) => void;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  onExport: () => void;
  onReset: () => void;
}

export const StudioControls: React.FC<StudioControlsProps> = React.memo(({
  activeTab,
  settings,
  activePreset,
  exportFormat,
  exporting,
  exportProgress,
  exportMessage,
  downloadReady,
  onSelectPreset,
  onChangeSetting,
  onChangeClean,
  onChangeLimiter,
  onChangeEq,
  onChangeExportFormat,
  onExport,
  onReset,
}) => {
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('all');

  if (activeTab === 'fx') {
    const visiblePresets =
      presetCategory === 'all'
        ? PRESETS
        : PRESETS.filter((p) => p.category === presetCategory);

    return (
      <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">تأثيرات جاهزة</h2>
            <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">
              اختر تأثيراً وسيُطبَّق فوراً أثناء التشغيل
            </p>
          </div>
          <span className="text-xs font-bold text-[var(--acc)]" data-testid="active-preset-label">
            {activePreset}
          </span>
        </div>

        <div
          className="mt-3 flex flex-wrap gap-1.5 rounded-xl bg-[var(--pan2)] p-1"
          role="group"
          aria-label="تصنيف التأثيرات"
        >
          {PRESET_CATEGORIES.map((cat) => {
            const active = presetCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPresetCategory(cat.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--pan)] text-[var(--acc)]'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {visiblePresets.map((preset) => {
            const isActive = activePreset === preset.name;
            return (
              <button
                key={preset.name}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset)}
                className={`min-h-[64px] rounded-[14px] border-2 bg-[var(--pan2)] p-3 text-start transition-colors duration-150 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 ${
                  isActive
                    ? 'border-[var(--acc)] text-[var(--ink)]'
                    : 'border-transparent text-[var(--ink)] hover:border-[var(--line)]'
                }`}
              >
                <span className="block text-[0.92rem] font-bold leading-snug">{preset.name}</span>
                <span className="mt-0.5 block text-[0.78rem] font-normal text-[var(--mut)]">
                  {preset.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (activeTab === 'tone') {
    return (
      <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
        <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">الصوت والديناميكا</h2>
        <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">
          المستوى والسرعة وقص الترددات المنخفضة والحماية
        </p>

        <div className="mt-2 sm:grid sm:grid-cols-2 sm:gap-x-5">
          {TONE_SLIDERS.map((def) => (
            <SliderRow key={def.key} def={def} value={settings[def.key]} onChange={onChangeSetting} />
          ))}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label
            htmlFor="clean-toggle"
            className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-[14px] bg-[var(--pan2)] px-3.5 py-3"
          >
            <input
              id="clean-toggle"
              type="checkbox"
              checked={settings.clean}
              onChange={(e) => onChangeClean(e.target.checked)}
              className="h-[22px] w-[22px] shrink-0 cursor-pointer"
            />
            <span>
              <span className="block text-[0.92rem] font-bold text-[var(--ink)]">تحسين الصوت</span>
              <span className="block text-[0.8rem] text-[var(--mut)]">
                يزيل الدمدمة ويثبّت المستوى
              </span>
            </span>
          </label>

          <label
            htmlFor="limiter-toggle"
            className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-[14px] bg-[var(--pan2)] px-3.5 py-3"
          >
            <input
              id="limiter-toggle"
              type="checkbox"
              checked={settings.limiter}
              onChange={(e) => onChangeLimiter(e.target.checked)}
              className="h-[22px] w-[22px] shrink-0 cursor-pointer"
            />
            <span>
              <span className="block text-[0.92rem] font-bold text-[var(--ink)]">محدّد الحماية (Limiter)</span>
              <span className="block text-[0.8rem] text-[var(--mut)]">
                يمنع التقطيع والتشويه الرقمي
              </span>
            </span>
          </label>
        </div>
      </section>
    );
  }

  if (activeTab === 'eq') {
    return (
      <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
        <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">الموازن</h2>
        <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">ارفع أو اخفض كل نطاق ترددي</p>

        <div className="mt-4 flex items-center justify-between py-1" dir="ltr">
          {EQ_BAND_LABELS.map((band, idx) => (
            <div key={band.freq} className="flex w-1/5 flex-col items-center gap-1.5">
              <output
                htmlFor={`eq-band-${idx}`}
                className="font-mono-tabular text-[0.8rem] font-bold text-[var(--acc)]"
              >
                {settings.eq[idx] > 0 ? `+${settings.eq[idx]}` : settings.eq[idx]}
              </output>
              <div className="eq-vertical-wrap">
                <input
                  id={`eq-band-${idx}`}
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={settings.eq[idx]}
                  aria-label={`${band.label} ${band.freq}`}
                  onChange={(e) => onChangeEq(idx, Number(e.target.value))}
                />
              </div>
              <span className="text-[0.8rem] font-medium text-[var(--ink)]">{band.label}</span>
              <span className="font-mono-tabular text-[0.72rem] text-[var(--mut)]">{band.freq}</span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'echo') {
    return (
      <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
        <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">الصدى والقاعة والاتساع</h2>
        <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">
          تحكم بالصدى التناظري والعمق واتساع مجال الاستيريو
        </p>

        <div className="mt-2 sm:grid sm:grid-cols-2 sm:gap-x-5">
          {ECHO_SLIDERS.map((def) => (
            <SliderRow key={def.key} def={def} value={settings[def.key]} onChange={onChangeSetting} />
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'mod') {
    return (
      <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
        <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">معالجة ستوديو ومؤثرات إبداعية</h2>
        <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">
          تشبّع تناظري وإضاءة هوائية، بالإضافة إلى الفيزر والكورس والفلانجر والروبوت
        </p>

        <h3 className="mt-4 text-xs font-bold text-[var(--acc)]">معالجة وتلوين احترافي</h3>
        <div className="mt-1 sm:grid sm:grid-cols-2 sm:gap-x-5">
          {STUDIO_COLOR_SLIDERS.map((def) => (
            <SliderRow key={def.key} def={def} value={settings[def.key]} onChange={onChangeSetting} />
          ))}
        </div>

        <hr className="my-3 border-[var(--line)]" />

        <h3 className="text-xs font-bold text-[var(--acc)]">مؤثرات موجية وإبداعية</h3>
        <div className="mt-1 sm:grid sm:grid-cols-2 sm:gap-x-5">
          {MOD_WAVE_SLIDERS.map((def) => (
            <SliderRow key={def.key} def={def} value={settings[def.key]} onChange={onChangeSetting} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[18px] border border-[var(--line)] bg-[var(--pan)] p-4">
      <h2 className="text-[0.98rem] font-bold text-[var(--ink)]">التصدير</h2>
      <p className="mt-0.5 text-[0.85rem] text-[var(--mut)]">
        يُحفظ الجزء المحدد بكل التأثيرات مباشرة على جهازك
      </p>

      <div
        className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--pan2)] p-1"
        role="group"
        aria-label="صيغة التصدير"
      >
        <button
          type="button"
          onClick={() => onChangeExportFormat('mp3')}
          aria-pressed={exportFormat === 'mp3'}
          className={`flex-1 min-h-[42px] rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
            exportFormat === 'mp3'
              ? 'bg-[var(--pan)] text-[var(--acc)]'
              : 'text-[var(--mut)] hover:text-[var(--ink)]'
          }`}
        >
          MP3 (مضغوط عالي الجودة)
        </button>
        <button
          type="button"
          onClick={() => onChangeExportFormat('wav')}
          aria-pressed={exportFormat === 'wav'}
          className={`flex-1 min-h-[42px] rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
            exportFormat === 'wav'
              ? 'bg-[var(--pan)] text-[var(--acc)]'
              : 'text-[var(--mut)] hover:text-[var(--ink)]'
          }`}
        >
          WAV (جودة ستوديو غير مضغوط)
        </button>
      </div>

      <button
        type="button"
        onClick={onExport}
        disabled={exporting}
        data-testid="export-btn"
        className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--acc)] px-5 py-3 text-[0.98rem] font-bold text-[var(--on)] transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
      >
        <Download className="h-5 w-5" aria-hidden="true" />
        <span>
          {exporting
            ? 'جارٍ التجهيز...'
            : exportFormat === 'mp3'
              ? 'تجهيز وحفظ MP3'
              : 'تجهيز وحفظ WAV'}
        </span>
      </button>

      {exporting || exportProgress > 0 ? (
        <div
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--pan2)]"
          role="progressbar"
          aria-valuenow={exportProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-[var(--acc)] transition-[width] duration-150"
            style={{ width: `${exportProgress}%` }}
          />
        </div>
      ) : null}

      {exportMessage ? (
        <p className="mt-2.5 text-sm font-medium text-[var(--mut)]" role="status" data-testid="export-status">
          {exportMessage}
        </p>
      ) : null}

      {downloadReady ? (
        <a
          href={downloadReady.url}
          download={downloadReady.filename}
          data-testid="manual-download-link"
          className="mt-2 inline-flex min-h-[40px] items-center gap-2 text-sm font-bold text-[var(--acc)] underline underline-offset-4"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>تنزيل {downloadReady.filename}</span>
        </a>
      ) : null}

      <hr className="my-4 border-[var(--line)]" />

      <button
        type="button"
        onClick={onReset}
        data-testid="reset-btn"
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--pan2)] px-4 py-2.5 text-[0.92rem] font-bold text-[var(--ink)] transition-opacity hover:opacity-90 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>إعادة ضبط كل التأثيرات</span>
      </button>
    </section>
  );
});
