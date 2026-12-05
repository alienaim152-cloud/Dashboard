export type TaskCategoryKey =
  | 'Putaway'
  | 'OVF'
  | 'FULL CASE'
  | 'BREAK CASE'
  | 'BULK'
  | 'Other';

export type ShiftType = 'day' | 'night';

export interface RP20Record {
  id: string;
  sourceFile: string;
  taskDescription: string;
  category: TaskCategoryKey;
  byUser: string;
  taskStatus: string;
  lpnFacilityStatus: string;
  waveNo: string;
  updateDate: Date;
  dateKey: string; // YYYY-MM-DD
  dateDisplay: string; // DD/MM/YYYY
  hour: number; // 0 - 23
  shift: ShiftType;
}

export interface UploadedFileInfo {
  id: string;
  name: string;
  size: number;
  totalRows: number;
  completeRows: number;
  skippedInvalidDate: number;
  uploadedAt: Date;
}

export interface ColumnMapping {
  taskDescription: string;
  byUser: string;
  taskStatus: string;
  lpnFacilityStatus: string;
  latestUpdateDate: string;
  waveNo: string;
}

export interface ParseResult {
  fileInfo: UploadedFileInfo;
  records: RP20Record[];
  headers: string[];
  detectedMapping: ColumnMapping;
  missingRequired: (keyof ColumnMapping)[];
  rawSheetRows?: Record<string, unknown>[];
}

export interface HourlyBucket {
  hour: number;
  label: string;
  shift: ShiftType;
  count: number;
  cumulative: number;
  uniqueUsers: number;
  topUser: string | null;
  topUserCount: number;
}

export interface OperatorRankItem {
  user: string;
  total: number;
  dayCount: number;
  nightCount: number;
  putawayTotal: number;
  putawayDay: number;
  putawayNight: number;
  replenishTotal: number;
  replenishDay: number;
  replenishNight: number;
  activeHours: number;
  avgPerActiveHour: number;
  primaryCategory: TaskCategoryKey;
  sharePercent: number;
  hourlyCounts: number[]; // length 24
  hourlyPutawayCounts: number[]; // length 24
  hourlyReplenishCounts: number[]; // length 24
  hourlyCategoryDetail: Record<TaskCategoryKey, number>[]; // length 24
}

export interface MonthlyBucket {
  monthKey: string; // YYYY-MM
  shortLabel: string; // ม.ค.
  fullLabel: string; // พ.ย. 2026
  count: number;
  cumulative: number;
  putawayCount: number;
  replenishCount: number;
  dayCount: number;
  nightCount: number;
}

export interface WaveSummary {
  waveNo: string;
  taskCount: number;
  startTime: Date;
  endTime: Date;
  durationMs: number;
  avgPerHour: number;
  avgSecondsPerTask: number;
  userCount: number;
  avgPerUser: number;
  dayCount: number;
  nightCount: number;
  categories: Record<TaskCategoryKey, number>;
}

export interface CategorySummary {
  key: TaskCategoryKey;
  label: string;
  descriptionRules: string[];
  total: number;
  sharePercent: number;
  dayCount: number;
  nightCount: number;
  uniqueUsers: number;
  startTime: Date | null;
  endTime: Date | null;
  hourlyCounts: number[]; // length 24
  subDescriptions: {
    description: string;
    count: number;
    dayCount: number;
    nightCount: number;
    startTime: Date | null;
    endTime: Date | null;
  }[];
  topOperators: { user: string; count: number }[];
}
