export type SurfaceStyle = 'glass' | 'tinted' | 'solid' | 'minimal';
export type RadiusScale = 'compact' | 'balanced' | 'rounded';
export type DensityScale = 'compact' | 'comfortable' | 'spacious';
export type FontScale = 'sm' | 'md' | 'lg';
export type ContainerWidth = 'standard' | 'full';
export type ChartLayoutMode = 'stacked' | 'split';

export type DashboardSectionId =
  | 'kpi'
  | 'donut'
  | 'hourly'
  | 'monthly'
  | 'categories'
  | 'details'
  | 'waves'
  | 'gantt'
  | 'matrix';

export interface CustomDashboardWidget {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  accentColor: string;
}

export interface UIThemeConfig {
  accentPresetId: string;
  customAccentHex: string;
  useCustomAccent: boolean;
  backgroundPresetId: string;
  customBgHex: string;
  useCustomBg: boolean;
  dayShiftColor: string;
  nightShiftColor: string;
  cumulativeColor: string;
  surfaceStyle: SurfaceStyle;
  glassOpacity: number; // 45 - 95
  glassBlur: number; // 0 - 36
  radiusScale: RadiusScale;
  densityScale: DensityScale;
  fontScale: FontScale;
  containerWidth: ContainerWidth;
  chartLayoutMode: ChartLayoutMode;
  sectionOrder: DashboardSectionId[];
  hiddenSections: DashboardSectionId[];
  customWidgets: CustomDashboardWidget[];
}

export interface SavedUIPreset {
  id: string;
  name: string;
  createdAt: string;
  config: UIThemeConfig;
}
