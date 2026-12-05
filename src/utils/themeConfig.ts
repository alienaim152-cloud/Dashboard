import {
  DashboardSectionId,
  SavedUIPreset,
  UIThemeConfig,
} from '../types/theme';

export interface AccentPreset {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  softRgb: string;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  isDarkCanvas: boolean;
  bgColor: string;
  bgImage: string;
  previewSwatch: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'ocean-sky',
    name: 'Ocean Sky',
    primary: '#0284c7',
    secondary: '#4f46e5',
    softRgb: '14, 165, 233',
  },
  {
    id: 'emerald-mint',
    name: 'Emerald Mint',
    primary: '#059669',
    secondary: '#0d9488',
    softRgb: '16, 185, 129',
  },
  {
    id: 'royal-indigo',
    name: 'Royal Indigo',
    primary: '#4f46e5',
    secondary: '#7c3aed',
    softRgb: '99, 102, 241',
  },
  {
    id: 'violet-bloom',
    name: 'Violet Bloom',
    primary: '#7c3aed',
    secondary: '#db2777',
    softRgb: '139, 92, 246',
  },
  {
    id: 'rose-coral',
    name: 'Rose Coral',
    primary: '#e11d48',
    secondary: '#f97316',
    softRgb: '244, 63, 94',
  },
  {
    id: 'amber-sunset',
    name: 'Amber Sunset',
    primary: '#d97706',
    secondary: '#ea580c',
    softRgb: '245, 158, 11',
  },
  {
    id: 'teal-lagoon',
    name: 'Teal Lagoon',
    primary: '#0d9488',
    secondary: '#0284c7',
    softRgb: '20, 184, 166',
  },
  {
    id: 'slate-graphite',
    name: 'Slate Graphite',
    primary: '#334155',
    secondary: '#0f172a',
    softRgb: '71, 85, 105',
  },
];

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'aurora-pastel',
    name: 'Aurora Pastel',
    isDarkCanvas: false,
    bgColor: '#eef3fb',
    bgImage:
      'radial-gradient(at 6% 4%, rgba(125, 211, 252, 0.55) 0px, transparent 42%), radial-gradient(at 92% 8%, rgba(196, 181, 253, 0.52) 0px, transparent 44%), radial-gradient(at 80% 78%, rgba(110, 231, 183, 0.40) 0px, transparent 46%), radial-gradient(at 14% 82%, rgba(253, 186, 116, 0.30) 0px, transparent 45%), radial-gradient(at 48% 46%, rgba(224, 242, 254, 0.65) 0px, transparent 58%)',
    previewSwatch: 'linear-gradient(135deg, #bae6fd 0%, #ddd6fe 50%, #a7f3d0 100%)',
  },
  {
    id: 'mint-breeze',
    name: 'Mint Breeze',
    isDarkCanvas: false,
    bgColor: '#ecfdf5',
    bgImage:
      'radial-gradient(at 10% 10%, rgba(110, 231, 183, 0.55) 0px, transparent 45%), radial-gradient(at 88% 15%, rgba(103, 232, 249, 0.45) 0px, transparent 48%), radial-gradient(at 50% 85%, rgba(167, 243, 208, 0.48) 0px, transparent 52%)',
    previewSwatch: 'linear-gradient(135deg, #a7f3d0 0%, #99f6e4 50%, #cffafe 100%)',
  },
  {
    id: 'lavender-rose',
    name: 'Lavender Rose',
    isDarkCanvas: false,
    bgColor: '#fdf2f8',
    bgImage:
      'radial-gradient(at 8% 8%, rgba(244, 114, 182, 0.32) 0px, transparent 45%), radial-gradient(at 90% 12%, rgba(192, 132, 252, 0.42) 0px, transparent 46%), radial-gradient(at 45% 88%, rgba(253, 186, 116, 0.32) 0px, transparent 50%)',
    previewSwatch: 'linear-gradient(135deg, #fbcfe8 0%, #e9d5ff 50%, #fed7aa 100%)',
  },
  {
    id: 'warm-sand',
    name: 'Warm Sunrise',
    isDarkCanvas: false,
    bgColor: '#fffbeb',
    bgImage:
      'radial-gradient(at 12% 10%, rgba(253, 224, 71, 0.36) 0px, transparent 45%), radial-gradient(at 88% 18%, rgba(251, 146, 60, 0.28) 0px, transparent 46%), radial-gradient(at 35% 88%, rgba(186, 230, 253, 0.38) 0px, transparent 50%)',
    previewSwatch: 'linear-gradient(135deg, #fef08a 0%, #fed7aa 55%, #bae6fd 100%)',
  },
  {
    id: 'pure-minimal',
    name: 'Clean Crisp',
    isDarkCanvas: false,
    bgColor: '#f1f5f9',
    bgImage:
      'radial-gradient(at 50% 0%, rgba(226, 232, 240, 0.85) 0px, transparent 60%)',
    previewSwatch: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
  },
  {
    id: 'midnight-indigo',
    name: 'Midnight Glass',
    isDarkCanvas: true,
    bgColor: '#0b1120',
    bgImage:
      'radial-gradient(at 10% 8%, rgba(56, 189, 248, 0.28) 0px, transparent 45%), radial-gradient(at 90% 12%, rgba(129, 140, 248, 0.34) 0px, transparent 46%), radial-gradient(at 50% 85%, rgba(45, 212, 191, 0.22) 0px, transparent 52%)',
    previewSwatch: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f766e 100%)',
  },
  {
    id: 'deep-ocean',
    name: 'Deep Ocean',
    isDarkCanvas: true,
    bgColor: '#042f2e',
    bgImage:
      'radial-gradient(at 15% 15%, rgba(20, 184, 166, 0.35) 0px, transparent 45%), radial-gradient(at 85% 20%, rgba(14, 165, 233, 0.32) 0px, transparent 48%), radial-gradient(at 50% 90%, rgba(15, 23, 42, 0.85) 0px, transparent 55%)',
    previewSwatch: 'linear-gradient(135deg, #042f2e 0%, #0c4a6e 60%, #0f172a 100%)',
  },
  {
    id: 'obsidian-berry',
    name: 'Obsidian Berry',
    isDarkCanvas: true,
    bgColor: '#181024',
    bgImage:
      'radial-gradient(at 14% 10%, rgba(244, 63, 94, 0.30) 0px, transparent 45%), radial-gradient(at 88% 16%, rgba(168, 85, 247, 0.32) 0px, transparent 46%), radial-gradient(at 45% 88%, rgba(59, 130, 246, 0.22) 0px, transparent 50%)',
    previewSwatch: 'linear-gradient(135deg, #1e1b4b 0%, #701a75 55%, #881337 100%)',
  },
];

export const SECTION_LABELS: Record<
  DashboardSectionId,
  { title: string; subtitle: string }
> = {
  kpi: { title: 'KPI Overview', subtitle: 'การ์ดตัวเลขหลัก 4 ช่อง & เป้าหมายส่วนตัว' },
  donut: { title: 'สัดส่วนกลุ่มงาน (Donut)', subtitle: 'แผนภูมิโดนัทสัดส่วน % แต่ละกลุ่มงาน' },
  hourly: { title: 'กราฟรายชั่วโมง & ท็อปพนักงาน', subtitle: 'ยอดรายชม. ยอดสะสม และ Top By User' },
  monthly: { title: 'กราฟยอดสะสมรายเดือน', subtitle: 'Monthly Cumulative Bar Chart' },
  categories: { title: 'แยกงานแต่ละประเภท', subtitle: 'Operational Task Groups & เวลาเริ่ม-จบ' },
  details: { title: 'แถบรายละเอียดข้อมูลงาน', subtitle: 'Task Description, Log & สถานะ LPN' },
  waves: { title: 'วิเคราะห์รายเวฟ (Wave)', subtitle: 'Wave No. Productivity & Avg./คน' },
  gantt: {
    title: 'วิเคราะห์ Timeline, Cycle Time, Cases และจุดคอขวด (งานเติม & งานจัด)',
    subtitle: 'เปรียบเทียบเวลาเริ่ม–จบงานเติมกับงานจัดจากไฟล์ที่นำเข้า',
  },
  matrix: { title: 'ตาราง Matrix (พนักงาน × ชม.)', subtitle: 'ตารางชั่วโมง & ส่งออก Excel' },
};

export const DEFAULT_SECTION_ORDER: DashboardSectionId[] = [
  'kpi',
  'donut',
  'hourly',
  'monthly',
  'categories',
  'details',
  'waves',
  'gantt',
  'matrix',
];

export const DEFAULT_THEME_CONFIG: UIThemeConfig = {
  accentPresetId: 'ocean-sky',
  customAccentHex: '#0284c7',
  useCustomAccent: false,
  backgroundPresetId: 'aurora-pastel',
  customBgHex: '#eef3fb',
  useCustomBg: false,
  dayShiftColor: '#f59e0b',
  nightShiftColor: '#4f46e5',
  cumulativeColor: '#0284c7',
  surfaceStyle: 'glass',
  glassOpacity: 74,
  glassBlur: 28,
  radiusScale: 'balanced',
  densityScale: 'comfortable',
  fontScale: 'md',
  containerWidth: 'standard',
  chartLayoutMode: 'stacked',
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  hiddenSections: [],
  customWidgets: [],
};

const STORAGE_THEME_KEY = 'rp20_pulse_ui_theme_v1';
const STORAGE_PRESETS_KEY = 'rp20_pulse_ui_presets_v1';

export function loadSavedThemeConfig(): UIThemeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<UIThemeConfig>;
    // Ensure all section IDs exist in sectionOrder
    const validOrder = Array.isArray(parsed.sectionOrder)
      ? parsed.sectionOrder.filter((id): id is DashboardSectionId =>
          DEFAULT_SECTION_ORDER.includes(id as DashboardSectionId)
        )
      : [];
    const missing = DEFAULT_SECTION_ORDER.filter((id) => !validOrder.includes(id));

    return {
      ...DEFAULT_THEME_CONFIG,
      ...parsed,
      sectionOrder: [...validOrder, ...missing],
      hiddenSections: Array.isArray(parsed.hiddenSections)
        ? parsed.hiddenSections
        : [],
      customWidgets: Array.isArray(parsed.customWidgets) ? parsed.customWidgets : [],
    };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export function saveThemeConfig(config: UIThemeConfig): void {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedPresets(): SavedUIPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePresets(presets: SavedUIPreset[]): void {
  try {
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? '14, 165, 233' : `${r}, ${g}, ${b}`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? '14, 165, 233' : `${r}, ${g}, ${b}`;
  }
  return '14, 165, 233';
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma < 0.45;
}

export function resolveAccentColors(config: UIThemeConfig) {
  if (config.useCustomAccent) {
    const hex = config.customAccentHex || '#0284c7';
    return {
      primary: hex,
      secondary: hex,
      softRgb: hexToRgbString(hex),
    };
  }
  const found =
    ACCENT_PRESETS.find((p) => p.id === config.accentPresetId) || ACCENT_PRESETS[0];
  return {
    primary: found.primary,
    secondary: found.secondary,
    softRgb: found.softRgb,
  };
}

export function applyThemeToDocument(config: UIThemeConfig): void {
  const root = document.documentElement;
  const accent = resolveAccentColors(config);
  const bgPreset =
    BACKGROUND_PRESETS.find((b) => b.id === config.backgroundPresetId) ||
    BACKGROUND_PRESETS[0];

  const isDarkCanvas = config.useCustomBg
    ? isDarkHex(config.customBgHex)
    : bgPreset.isDarkCanvas;

  const bgColor = config.useCustomBg ? config.customBgHex : bgPreset.bgColor;
  const bgImage = config.useCustomBg
    ? `radial-gradient(at 15% 15%, rgba(${accent.softRgb}, 0.24) 0px, transparent 50%), radial-gradient(at 85% 80%, rgba(${accent.softRgb}, 0.16) 0px, transparent 50%)`
    : bgPreset.bgImage;

  root.style.setProperty('--ui-accent', accent.primary);
  root.style.setProperty('--ui-accent-2', accent.secondary);
  root.style.setProperty('--ui-accent-rgb', accent.softRgb);
  root.style.setProperty('--ui-day-color', config.dayShiftColor);
  root.style.setProperty('--ui-night-color', config.nightShiftColor);
  root.style.setProperty('--ui-cum-color', config.cumulativeColor);
  root.style.setProperty('--ui-bg-color', bgColor);
  root.style.setProperty('--ui-bg-image', bgImage);

  const opacity = Math.min(96, Math.max(40, config.glassOpacity)) / 100;
  const subtleOpacity = Math.min(94, Math.max(35, config.glassOpacity - 6)) / 100;
  root.style.setProperty('--ui-glass-opacity', String(opacity));
  root.style.setProperty('--ui-glass-subtle-opacity', String(subtleOpacity));
  root.style.setProperty('--ui-glass-blur', `${config.glassBlur}px`);

  // Radius mapping
  const radiusMap = {
    compact: { card: '0.75rem', sub: '0.5rem' },
    balanced: { card: '1.5rem', sub: '1rem' },
    rounded: { card: '2rem', sub: '1.35rem' },
  }[config.radiusScale];
  root.style.setProperty('--ui-radius-card', radiusMap.card);
  root.style.setProperty('--ui-radius-sub', radiusMap.sub);

  // Font scale
  const fontPct = config.fontScale === 'sm' ? '92%' : config.fontScale === 'lg' ? '108%' : '100%';
  root.style.setProperty('--ui-font-scale', fontPct);

  root.dataset.surface = config.surfaceStyle;
  root.dataset.density = config.densityScale;
  root.dataset.canvas = isDarkCanvas ? 'dark' : 'light';
}
