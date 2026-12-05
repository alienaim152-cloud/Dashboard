export interface PickingFileInfo {
  id: string;
  name: string;
  size: number;
  sheetCount: number;
  parsedSheets: string[];
  waveCount: number;
  totalCases: number;
  hasDataDateCol?: boolean;
  detectedDates?: string[]; // YYYY-MM-DD extracted from DATA column
  detectedYearMonth?: { year: number; month: number } | null;
  uploadedAt: Date;
}

export interface ExactDateParts {
  year: number;
  month: number; // 1 - 12
  day: number; // 1 - 31
}

export interface RawPickingWaveEntry {
  id: string;
  sourceFile: string;
  fileId: string;
  sheetName: string;
  sheetDay: number; // 1 - 31 from DATA column or sheet name
  waveNo: string;
  startHour: number;
  startMinute: number;
  startSecond: number;
  endHour: number;
  endMinute: number;
  endSecond: number;
  crossesMidnight: boolean;
  cases: number; // Extracted from TASK (or fallback Cases/Qty)
  hasExplicitCasesCol: boolean;
  rowCount: number;
  explicitFullDate?: ExactDateParts | null; // Full YYYY-MM-DD from DATA column
  explicitDateHint?: { year: number; month: number } | null;
  dateSource: 'data_col' | 'cell_datetime' | 'sheet_name' | 'fallback';
}

export interface ResolvedPickingWave {
  id: string;
  sourceFile: string;
  sheetName: string;
  sheetDay: number;
  dateKey: string; // YYYY-MM-DD
  dateDisplay: string; // DD/MM/YYYY
  waveNo: string;
  startTime: Date;
  endTime: Date;
  durationMs: number;
  cases: number;
  ratePerHour: number;
  hasExplicitCasesCol: boolean;
  dateSource: 'data_col' | 'cell_datetime' | 'sheet_name' | 'fallback';
}

export type BottleneckSeverity =
  | 'critical'
  | 'warning'
  | 'healthy'
  | 'missing_replenish'
  | 'missing_picking';

export interface ReplenishVsPickingWave {
  key: string;
  waveNo: string;
  dateKey: string;
  dateDisplay: string;
  // Replenishment (from RP20 Wave No. Productivity)
  hasReplenish: boolean;
  replenishStart: Date | null;
  replenishEnd: Date | null;
  replenishDurationMs: number;
  replenishCases: number;
  replenishUsers: number;
  replenishRatePerHour: number;
  // Picking (from imported Picking Excel)
  hasPicking: boolean;
  pickingStart: Date | null;
  pickingEnd: Date | null;
  pickingDurationMs: number;
  pickingCases: number;
  pickingRatePerHour: number;
  pickingSheetName: string | null;
  pickingDateSource?: 'data_col' | 'cell_datetime' | 'sheet_name' | 'fallback' | null;
  // Cross-process Cycle Time & Bottleneck metrics
  combinedStart: Date;
  combinedEnd: Date;
  endToEndCycleMs: number;
  startLeadMs: number | null; // pickingStart - replenishStart (>0 means replenish started first)
  handoffGapMs: number | null; // pickingStart - replenishEnd (>0 gap, <0 overlap)
  overlapMs: number; // duration where Picking & Replenishment run simultaneously
  overlapPercentOfPicking: number;
  cycleRatio: number | null; // replenishDurationMs / pickingDurationMs
  severity: BottleneckSeverity;
  bottleneckLabel: string;
  bottleneckDetail: string;
}

export interface GanttDashboardMetrics {
  totalWaves: number;
  matchedWaves: number;
  onlyReplenishWaves: number;
  onlyPickingWaves: number;
  criticalCount: number;
  warningCount: number;
  healthyCount: number;
  totalReplenishCases: number;
  totalPickingCases: number;
  avgReplenishCycleMs: number;
  avgPickingCycleMs: number;
  avgEndToEndCycleMs: number;
  avgOverlapMs: number;
  topBottleneckWave: ReplenishVsPickingWave | null;
}
