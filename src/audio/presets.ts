import { AudioSettings, DEFAULT_SETTINGS, EqBands, PresetCategory, PresetDefinition } from './types';

export const PRESET_CATEGORIES: ReadonlyArray<{ id: PresetCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'vocal', label: 'صوت وبودكاست' },
  { id: 'master', label: 'ماسترينغ وموسيقى' },
  { id: 'space', label: 'مساحات وصدى' },
  { id: 'creative', label: 'مؤثرات إبداعية' },
];

export const PRESETS: ReadonlyArray<PresetDefinition> = [
  { name: 'الأصلي', description: 'بدون تغيير', category: 'vocal', patch: {} },
  {
    name: 'ماسترينغ بودكاست',
    description: 'حضور إذاعي دافئ ومثبّت',
    category: 'vocal',
    patch: { clean: true, limiter: true, hp: 85, warmth: 0.25, exciter: 0.2, eq: [-2, 1, 0, 3, 2], vol: 1.1 },
  },
  {
    name: 'ستوديو دافئ',
    description: 'تشبّع تناظري ولمعان ناعم',
    category: 'vocal',
    patch: { clean: true, warmth: 0.42, exciter: 0.25, reverb: 0.12, eq: [1, 2, 0, 2, 1] },
  },
  {
    name: 'صوت نقي',
    description: 'للكلام والبودكاست',
    category: 'vocal',
    patch: { clean: true, hp: 90, eq: [-2, 0, 0, 3, 2] },
  },
  {
    name: 'صوت رخيم إذاعي',
    description: 'دفء عميق كميكروفون البث',
    category: 'vocal',
    patch: { clean: true, hp: 70, warmth: 0.35, eq: [4, 3, -1, 2, 1], vol: 1.05 },
  },
  {
    name: 'وضوح الصوت',
    description: 'أصوات أنقى وتفاصيل أوضح',
    category: 'vocal',
    patch: { clean: true, hp: 95, exciter: 0.35, eq: [-3, -1, 1, 5, 4] },
  },
  {
    name: 'همس',
    description: 'ناعم وقريب',
    category: 'vocal',
    patch: { eq: [-8, -4, 0, 6, 8], exciter: 0.3, vol: 1.3, clean: true },
  },
  {
    name: 'صوت عميق',
    description: 'رخيم وثقيل',
    category: 'vocal',
    patch: { rate: 0.82, warmth: 0.2, eq: [8, 4, -1, -3, -4] },
  },
  {
    name: 'صوت رفيع',
    description: 'حاد وخفيف',
    category: 'vocal',
    patch: { rate: 1.3, eq: [-6, -3, 0, 4, 5] },
  },

  // Mastering & Music
  {
    name: 'ماسترينغ متوازن',
    description: 'دفء واتساع ولمعان احترافي',
    category: 'master',
    patch: { limiter: true, hp: 30, warmth: 0.28, exciter: 0.3, width: 1.3, eq: [2, 1, 0, 2, 3], vol: 1.05 },
  },
  {
    name: 'اتساع ستيريو',
    description: 'توسيع المجال الصوتي M/S',
    category: 'master',
    patch: { width: 1.7, exciter: 0.15, eq: [1, 0, 0, 1, 2] },
  },
  {
    name: 'لمعان وهواء',
    description: 'تفاصيل عليا حريرية',
    category: 'master',
    patch: { exciter: 0.65, warmth: 0.15, eq: [0, 0, 0, 3, 5] },
  },
  {
    name: 'دفء الشريط الكلاسيكي',
    description: 'تشبّع شريطي تناظري ناعم',
    category: 'master',
    patch: { warmth: 0.7, lp: 13500, eq: [3, 2, 0, -1, -2] },
  },
  {
    name: 'جهير قوي',
    description: 'قوة وامتلاء للموسيقى',
    category: 'master',
    patch: { limiter: true, warmth: 0.25, eq: [10, 6, 0, 0, 1], vol: 0.92 },
  },
  {
    name: 'حفلة حية (Live)',
    description: 'مساحة مسرحية واتساع غني',
    category: 'master',
    patch: { width: 1.4, reverb: 0.38, exciter: 0.25, eq: [3, 1, 0, 2, 3] },
  },
  {
    name: 'إذاعة FM',
    description: 'مذيع محترف بضغط متماسك',
    category: 'master',
    patch: { clean: true, limiter: true, warmth: 0.25, exciter: 0.25, eq: [5, 3, 1, 2, 1], drive: 0.05 },
  },

  // Space & Echo
  {
    name: 'صدى شريطي دافئ',
    description: 'تكرار تناظري ناعم ومخملي',
    category: 'space',
    patch: { echo: 0.45, delay: 0.36, fb: 0.48, echoTone: 2600, warmth: 0.25 },
  },
  {
    name: 'صدى',
    description: 'تكرار واضح ومتزن',
    category: 'space',
    patch: { echo: 0.5, delay: 0.32, fb: 0.45, echoTone: 5500 },
  },
  {
    name: 'قاعة كبيرة',
    description: 'مساحة واسعة',
    category: 'space',
    patch: { reverb: 0.6, width: 1.25 },
  },
  {
    name: 'مغارة',
    description: 'عميق وبعيد',
    category: 'space',
    patch: { reverb: 0.85, echo: 0.3, delay: 0.5, fb: 0.5, echoTone: 2200, eq: [4, 2, 0, -2, -3] },
  },
  {
    name: 'مسرح',
    description: 'حيّ وواسع',
    category: 'space',
    patch: { reverb: 0.45, echo: 0.12, delay: 0.12, fb: 0.2, width: 1.2, eq: [2, 1, 0, 2, 2] },
  },
  {
    name: 'سينمائي',
    description: 'ضخم ودرامي',
    category: 'space',
    patch: { reverb: 0.7, rate: 0.95, width: 1.45, warmth: 0.3, eq: [8, 3, -1, 1, 2] },
  },
  {
    name: 'صدى سريع',
    description: 'سلاب باك إيقاعي',
    category: 'space',
    patch: { echo: 0.35, delay: 0.12, fb: 0.1 },
  },
  {
    name: 'صدى دَب',
    description: 'متكرر وعميق',
    category: 'space',
    patch: { echo: 0.5, delay: 0.5, fb: 0.65, echoTone: 2400, reverb: 0.3, eq: [3, 0, 0, -1, -2] },
  },

  // Creative & Sound Design
  {
    name: 'فيزر كلاسيكي',
    description: 'تموّج دوري دافئ',
    category: 'creative',
    patch: { phaser: 0.85, phaserRate: 0.7, width: 1.25 },
  },
  {
    name: 'حلم فضائي',
    description: 'فيزر وقاعة واتساع حالِم',
    category: 'creative',
    patch: { phaser: 0.65, phaserRate: 0.4, reverb: 0.65, echo: 0.3, delay: 0.42, echoTone: 2800, width: 1.5 },
  },
  {
    name: 'لو-فاي دافئ (Lo-Fi)',
    description: 'طابع تناظري خافت وحميم',
    category: 'creative',
    patch: { warmth: 0.55, lp: 4200, hp: 140, chorus: 0.35, reverb: 0.2, eq: [2, 2, 0, -4, -8] },
  },
  {
    name: 'كورس واسع',
    description: 'طبقات وعرض ستيريو',
    category: 'creative',
    patch: { chorus: 0.85, width: 1.35, reverb: 0.2 },
  },
  {
    name: 'فلانجر نفّاث',
    description: 'حركة نفاثة متدرجة',
    category: 'creative',
    patch: { flange: 0.9 },
  },
  {
    name: 'ترمولو',
    description: 'اهتزاز إيقاعي',
    category: 'creative',
    patch: { trem: 0.7, tfreq: 6 },
  },
  {
    name: 'روبوت',
    description: 'صوت آلي معدني',
    category: 'creative',
    patch: { ring: 0.75, rfreq: 70, clean: true },
  },
  {
    name: 'فضائي',
    description: 'مركبة وفضاء',
    category: 'creative',
    patch: { flange: 0.8, ring: 0.3, rfreq: 220, reverb: 0.4 },
  },
  {
    name: 'تحت الماء',
    description: 'مكتوم ومتموّج',
    category: 'creative',
    patch: { lp: 900, chorus: 0.7, phaser: 0.4, reverb: 0.3, eq: [4, 2, 0, -3, -6] },
  },
  {
    name: 'راديو',
    description: 'قديم ومحدود',
    category: 'creative',
    patch: { clean: true, hp: 280, lp: 4500, eq: [-12, -4, 7, 3, -10] },
  },
  {
    name: 'هاتف قديم',
    description: 'ضيق ومعدني',
    category: 'creative',
    patch: { hp: 360, lp: 3400, drive: 0.1, clean: true, eq: [-12, -6, 6, 2, -12] },
  },
  {
    name: 'فينيل قديم',
    description: 'دفء كلاسيكي',
    category: 'creative',
    patch: { lp: 6500, warmth: 0.45, drive: 0.2, eq: [2, 2, 0, -4, -8] },
  },
  {
    name: 'غيتار كهربائي',
    description: 'تشويه قوي',
    category: 'creative',
    patch: { drive: 0.6, eq: [3, 0, 2, 0, -2], vol: 0.8 },
  },
  {
    name: 'شيطان',
    description: 'مخيف وثقيل',
    category: 'creative',
    patch: { rate: 0.6, drive: 0.4, reverb: 0.3, eq: [10, 4, 0, -3, -5] },
  },
  {
    name: 'صوت طفل',
    description: 'سريع ومرح',
    category: 'creative',
    patch: { rate: 1.6, chorus: 0.3, eq: [-8, -2, 2, 4, 4] },
  },
];

export function cloneSettings(settings: AudioSettings): AudioSettings {
  return {
    ...settings,
    eq: [...settings.eq] as EqBands,
  };
}

export function applyPreset(
  preset: PresetDefinition,
  preserveFades?: { fin: number; fout: number },
): AudioSettings {
  const next = cloneSettings(DEFAULT_SETTINGS);
  Object.assign(next, preset.patch);
  if (preset.patch.eq) {
    next.eq = [...preset.patch.eq] as EqBands;
  }
  if (preserveFades) {
    next.fin = preserveFades.fin;
    next.fout = preserveFades.fout;
  }
  return next;
}
