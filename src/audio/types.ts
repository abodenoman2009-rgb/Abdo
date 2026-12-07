export type EqBands = [number, number, number, number, number];

export interface AudioSettings {
  vol: number;
  rate: number;
  eq: EqBands;
  echo: number;
  delay: number;
  fb: number;
  echoTone: number;
  reverb: number;
  clean: boolean;
  limiter: boolean;
  hp: number;
  fin: number;
  fout: number;
  warmth: number;
  exciter: number;
  width: number;
  drive: number;
  lp: number;
  phaser: number;
  phaserRate: number;
  chorus: number;
  flange: number;
  trem: number;
  tfreq: number;
  ring: number;
  rfreq: number;
  pan: number;
}

export type NumericSettingKey = Exclude<keyof AudioSettings, 'eq' | 'clean' | 'limiter'>;

export type PresetCategory = 'all' | 'vocal' | 'master' | 'space' | 'creative';

export interface PresetDefinition {
  name: string;
  description: string;
  category: Exclude<PresetCategory, 'all'>;
  patch: Partial<AudioSettings>;
}

export type TabId = 'fx' | 'tone' | 'eq' | 'echo' | 'mod' | 'out';

export type ExportFormat = 'mp3' | 'wav';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_BAND_LABELS: ReadonlyArray<{ freq: string; label: string }> = [
  { freq: '60Hz', label: 'جهير' },
  { freq: '230Hz', label: 'دافئ' },
  { freq: '910Hz', label: 'وسط' },
  { freq: '3.6kHz', label: 'وضوح' },
  { freq: '14kHz', label: 'هواء' },
];

export const DEFAULT_SETTINGS: AudioSettings = {
  vol: 1,
  rate: 1,
  eq: [0, 0, 0, 0, 0],
  echo: 0,
  delay: 0.3,
  fb: 0.35,
  echoTone: 6500,
  reverb: 0,
  clean: false,
  limiter: true,
  hp: 20,
  fin: 0,
  fout: 0,
  warmth: 0,
  exciter: 0,
  width: 1,
  drive: 0,
  lp: 20000,
  phaser: 0,
  phaserRate: 0.8,
  chorus: 0,
  flange: 0,
  trem: 0,
  tfreq: 5,
  ring: 0,
  rfreq: 60,
  pan: 0,
};
