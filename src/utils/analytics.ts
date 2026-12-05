import ExcelJS from 'exceljs';
import {
  CategorySummary,
  HourlyBucket,
  MonthlyBucket,
  OperatorRankItem,
  RP20Record,
  TaskCategoryKey,
  WaveSummary,
} from '../types/rp20';
import { CATEGORY_DEFINITIONS, getShiftForHour } from './rp20Parser';
import {
  EXCEL_COLORS,
  ExcelTableIdAllocator,
  FooterRowConfig,
  addBackToDashboardRow,
  addSectionTitle,
  addSheetBanner,
  addStyledExcelTable,
  applyTrackedColumnWidths,
  downloadWorkbookBuffer,
  getCategoryExcelPalette,
  getCategoryKeyPalette,
  solidFill,
} from './excelExport';

export function isReplenishCategory(category: TaskCategoryKey): boolean {
  return (
    category === 'OVF' ||
    category === 'FULL CASE' ||
    category === 'BREAK CASE' ||
    category === 'BULK'
  );
}

export interface ExportSheetOption {
  id: string;
  sheetName: string;
  label: string;
  group: 'dashboard' | 'matrix' | 'date' | 'category';
  dateKey?: string;
  categoryKey?: TaskCategoryKey;
  count: number;
}

export function computeHourlyBuckets(
  records: RP20Record[],
  orderMode: 'calendar' | 'shift' = 'calendar'
): HourlyBucket[] {
  const hourOrder =
    orderMode === 'calendar'
      ? Array.from({ length: 24 }, (_, i) => i)
      : [
          5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
          0, 1, 2, 3, 4,
        ];

  const counts = new Array<number>(24).fill(0);
  const userMaps: Map<string, number>[] = Array.from(
    { length: 24 },
    () => new Map<string, number>()
  );

  for (const r of records) {
    counts[r.hour]++;
    const uMap = userMaps[r.hour];
    uMap.set(r.byUser, (uMap.get(r.byUser) || 0) + 1);
  }

  let runningTotal = 0;
  return hourOrder.map((h) => {
    const count = counts[h];
    runningTotal += count;
    const uMap = userMaps[h];
    let topUser: string | null = null;
    let topUserCount = 0;
    for (const [user, c] of uMap.entries()) {
      if (c > topUserCount) {
        topUser = user;
        topUserCount = c;
      }
    }

    return {
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      shift: getShiftForHour(h),
      count,
      cumulative: runningTotal,
      uniqueUsers: uMap.size,
      topUser,
      topUserCount,
    };
  });
}

const emptyCategoryRecord = (): Record<TaskCategoryKey, number> => ({
  Putaway: 0,
  OVF: 0,
  'FULL CASE': 0,
  'BREAK CASE': 0,
  BULK: 0,
  Other: 0,
});

export function computeOperatorRankings(records: RP20Record[]): OperatorRankItem[] {
  const totalAll = records.length || 1;
  const userMap = new Map<
    string,
    {
      total: number;
      dayCount: number;
      nightCount: number;
      putawayTotal: number;
      putawayDay: number;
      putawayNight: number;
      replenishTotal: number;
      replenishDay: number;
      replenishNight: number;
      hourlyCounts: number[];
      hourlyPutawayCounts: number[];
      hourlyReplenishCounts: number[];
      hourlyCategoryDetail: Record<TaskCategoryKey, number>[];
      catCounts: Map<TaskCategoryKey, number>;
    }
  >();

  for (const r of records) {
    let entry = userMap.get(r.byUser);
    if (!entry) {
      entry = {
        total: 0,
        dayCount: 0,
        nightCount: 0,
        putawayTotal: 0,
        putawayDay: 0,
        putawayNight: 0,
        replenishTotal: 0,
        replenishDay: 0,
        replenishNight: 0,
        hourlyCounts: new Array<number>(24).fill(0),
        hourlyPutawayCounts: new Array<number>(24).fill(0),
        hourlyReplenishCounts: new Array<number>(24).fill(0),
        hourlyCategoryDetail: Array.from({ length: 24 }, emptyCategoryRecord),
        catCounts: new Map<TaskCategoryKey, number>(),
      };
      userMap.set(r.byUser, entry);
    }
    entry.total++;
    if (r.shift === 'day') entry.dayCount++;
    else entry.nightCount++;

    entry.hourlyCounts[r.hour]++;
    entry.hourlyCategoryDetail[r.hour][r.category]++;

    if (r.category === 'Putaway') {
      entry.putawayTotal++;
      entry.hourlyPutawayCounts[r.hour]++;
      if (r.shift === 'day') entry.putawayDay++;
      else entry.putawayNight++;
    } else if (isReplenishCategory(r.category)) {
      entry.replenishTotal++;
      entry.hourlyReplenishCounts[r.hour]++;
      if (r.shift === 'day') entry.replenishDay++;
      else entry.replenishNight++;
    }

    entry.catCounts.set(r.category, (entry.catCounts.get(r.category) || 0) + 1);
  }

  const list: OperatorRankItem[] = [];
  for (const [user, data] of userMap.entries()) {
    const activeHours = data.hourlyCounts.filter((c) => c > 0).length;
    let primaryCategory: TaskCategoryKey = 'Other';
    let bestCatCount = -1;
    for (const [cat, c] of data.catCounts.entries()) {
      if (c > bestCatCount) {
        bestCatCount = c;
        primaryCategory = cat;
      }
    }

    list.push({
      user,
      total: data.total,
      dayCount: data.dayCount,
      nightCount: data.nightCount,
      putawayTotal: data.putawayTotal,
      putawayDay: data.putawayDay,
      putawayNight: data.putawayNight,
      replenishTotal: data.replenishTotal,
      replenishDay: data.replenishDay,
      replenishNight: data.replenishNight,
      activeHours,
      avgPerActiveHour: activeHours > 0 ? data.total / activeHours : 0,
      primaryCategory,
      sharePercent: (data.total / totalAll) * 100,
      hourlyCounts: data.hourlyCounts,
      hourlyPutawayCounts: data.hourlyPutawayCounts,
      hourlyReplenishCounts: data.hourlyReplenishCounts,
      hourlyCategoryDetail: data.hourlyCategoryDetail,
    });
  }

  list.sort((a, b) => b.total - a.total || a.user.localeCompare(b.user));
  return list;
}

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function computeMonthlyBuckets(
  records: RP20Record[],
  mode: 'year' | 'active' = 'year'
): MonthlyBucket[] {
  const monthMap = new Map<
    string,
    {
      count: number;
      putawayCount: number;
      replenishCount: number;
      dayCount: number;
      nightCount: number;
    }
  >();

  let latestYear = new Date().getFullYear();
  for (const r of records) {
    const y = r.updateDate.getFullYear();
    if (y > latestYear || monthMap.size === 0) {
      if (monthMap.size === 0) latestYear = y;
      else if (y > latestYear) latestYear = y;
    }
    const mKey = r.dateKey.slice(0, 7); // YYYY-MM
    let entry = monthMap.get(mKey);
    if (!entry) {
      entry = {
        count: 0,
        putawayCount: 0,
        replenishCount: 0,
        dayCount: 0,
        nightCount: 0,
      };
      monthMap.set(mKey, entry);
    }
    entry.count++;
    if (r.category === 'Putaway') entry.putawayCount++;
    else if (isReplenishCategory(r.category)) entry.replenishCount++;
    if (r.shift === 'day') entry.dayCount++;
    else entry.nightCount++;
  }

  let keys: string[];
  if (mode === 'year') {
    // Include all 12 months of the active/latest year
    keys = Array.from(
      { length: 12 },
      (_, idx) => `${latestYear}-${String(idx + 1).padStart(2, '0')}`
    );
  } else {
    keys = Array.from(monthMap.keys()).sort((a, b) => a.localeCompare(b));
  }

  let running = 0;
  return keys.map((k) => {
    const [yrStr, moStr] = k.split('-');
    const moIdx = Math.max(0, Math.min(11, parseInt(moStr, 10) - 1));
    const data = monthMap.get(k) || {
      count: 0,
      putawayCount: 0,
      replenishCount: 0,
      dayCount: 0,
      nightCount: 0,
    };
    running += data.count;
    return {
      monthKey: k,
      shortLabel: THAI_SHORT_MONTHS[moIdx],
      fullLabel: `${THAI_SHORT_MONTHS[moIdx]} ${yrStr}`,
      count: data.count,
      cumulative: running,
      putawayCount: data.putawayCount,
      replenishCount: data.replenishCount,
      dayCount: data.dayCount,
      nightCount: data.nightCount,
    };
  });
}

export function computeWaveSummaries(records: RP20Record[]): WaveSummary[] {
  const waveMap = new Map<
    string,
    {
      count: number;
      minTs: number;
      maxTs: number;
      users: Set<string>;
      dayCount: number;
      nightCount: number;
      categories: Record<TaskCategoryKey, number>;
    }
  >();

  for (const r of records) {
    const waveKey = (r.waveNo || '').trim();
    if (!waveKey || waveKey.toLowerCase() === 'unassigned') {
      continue;
    }

    const ts = r.updateDate.getTime();
    let entry = waveMap.get(waveKey);
    if (!entry) {
      entry = {
        count: 0,
        minTs: ts,
        maxTs: ts,
        users: new Set<string>(),
        dayCount: 0,
        nightCount: 0,
        categories: {
          Putaway: 0,
          OVF: 0,
          'FULL CASE': 0,
          'BREAK CASE': 0,
          BULK: 0,
          Other: 0,
        },
      };
      waveMap.set(waveKey, entry);
    }
    entry.count++;
    if (ts < entry.minTs) entry.minTs = ts;
    if (ts > entry.maxTs) entry.maxTs = ts;
    entry.users.add(r.byUser);
    if (r.shift === 'day') entry.dayCount++;
    else entry.nightCount++;
    entry.categories[r.category]++;
  }

  const summaries: WaveSummary[] = [];
  for (const [waveNo, data] of waveMap.entries()) {
    const durationMs = Math.max(0, data.maxTs - data.minTs);
    const durationHours = durationMs / (1000 * 60 * 60);
    const effectiveHours = durationHours > 0.016 ? durationHours : data.count > 1 ? 1 / 60 : 0;
    const avgPerHour = effectiveHours > 0 ? data.count / effectiveHours : data.count;
    const avgSecondsPerTask = data.count > 0 && durationMs > 0 ? durationMs / 1000 / data.count : 0;
    const userCount = data.users.size;

    summaries.push({
      waveNo,
      taskCount: data.count,
      startTime: new Date(data.minTs),
      endTime: new Date(data.maxTs),
      durationMs,
      avgPerHour,
      avgSecondsPerTask,
      userCount,
      avgPerUser: userCount > 0 ? data.count / userCount : 0,
      dayCount: data.dayCount,
      nightCount: data.nightCount,
      categories: data.categories,
    });
  }

  summaries.sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
  return summaries;
}

export function computeCategorySummaries(records: RP20Record[]): CategorySummary[] {
  const totalAll = records.length || 1;
  const allKeys: TaskCategoryKey[] = [
    'Putaway',
    'OVF',
    'FULL CASE',
    'BREAK CASE',
    'BULK',
    'Other',
  ];

  const buckets = new Map<
    TaskCategoryKey,
    {
      total: number;
      dayCount: number;
      nightCount: number;
      minTs: number | null;
      maxTs: number | null;
      users: Map<string, number>;
      hourlyCounts: number[];
      subDesc: Map<
        string,
        {
          count: number;
          dayCount: number;
          nightCount: number;
          minTs: number | null;
          maxTs: number | null;
        }
      >;
    }
  >();

  for (const key of allKeys) {
    buckets.set(key, {
      total: 0,
      dayCount: 0,
      nightCount: 0,
      minTs: null,
      maxTs: null,
      users: new Map<string, number>(),
      hourlyCounts: new Array<number>(24).fill(0),
      subDesc: new Map(),
    });
  }

  for (const r of records) {
    const b = buckets.get(r.category)!;
    const ts = r.updateDate.getTime();
    b.total++;
    if (b.minTs === null || ts < b.minTs) b.minTs = ts;
    if (b.maxTs === null || ts > b.maxTs) b.maxTs = ts;
    if (r.shift === 'day') b.dayCount++;
    else b.nightCount++;
    b.users.set(r.byUser, (b.users.get(r.byUser) || 0) + 1);
    b.hourlyCounts[r.hour]++;

    const sd = b.subDesc.get(r.taskDescription) || {
      count: 0,
      dayCount: 0,
      nightCount: 0,
      minTs: null,
      maxTs: null,
    };
    sd.count++;
    if (sd.minTs === null || ts < sd.minTs) sd.minTs = ts;
    if (sd.maxTs === null || ts > sd.maxTs) sd.maxTs = ts;
    if (r.shift === 'day') sd.dayCount++;
    else sd.nightCount++;
    b.subDesc.set(r.taskDescription, sd);
  }

  const results: CategorySummary[] = [];

  for (const def of CATEGORY_DEFINITIONS) {
    const b = buckets.get(def.key)!;
    const subDescriptions = Array.from(b.subDesc.entries())
      .map(([description, v]) => ({
        description,
        count: v.count,
        dayCount: v.dayCount,
        nightCount: v.nightCount,
        startTime: v.minTs !== null ? new Date(v.minTs) : null,
        endTime: v.maxTs !== null ? new Date(v.maxTs) : null,
      }))
      .sort((a, c) => c.count - a.count);

    const topOperators = Array.from(b.users.entries())
      .map(([user, count]) => ({ user, count }))
      .sort((a, c) => c.count - a.count)
      .slice(0, 8);

    results.push({
      key: def.key,
      label: def.label,
      descriptionRules: def.patterns,
      total: b.total,
      sharePercent: (b.total / totalAll) * 100,
      dayCount: b.dayCount,
      nightCount: b.nightCount,
      uniqueUsers: b.users.size,
      startTime: b.minTs !== null ? new Date(b.minTs) : null,
      endTime: b.maxTs !== null ? new Date(b.maxTs) : null,
      hourlyCounts: b.hourlyCounts,
      subDescriptions,
      topOperators,
    });
  }

  const otherBucket = buckets.get('Other')!;
  if (otherBucket.total > 0) {
    results.push({
      key: 'Other',
      label: 'งานอื่นๆ (Other)',
      descriptionRules: ['Task Description อื่นๆ นอกเหนือจาก 5 กลุ่มหลัก'],
      total: otherBucket.total,
      sharePercent: (otherBucket.total / totalAll) * 100,
      dayCount: otherBucket.dayCount,
      nightCount: otherBucket.nightCount,
      uniqueUsers: otherBucket.users.size,
      startTime: otherBucket.minTs !== null ? new Date(otherBucket.minTs) : null,
      endTime: otherBucket.maxTs !== null ? new Date(otherBucket.maxTs) : null,
      hourlyCounts: otherBucket.hourlyCounts,
      subDescriptions: Array.from(otherBucket.subDesc.entries())
        .map(([description, v]) => ({
          description,
          count: v.count,
          dayCount: v.dayCount,
          nightCount: v.nightCount,
          startTime: v.minTs !== null ? new Date(v.minTs) : null,
          endTime: v.maxTs !== null ? new Date(v.maxTs) : null,
        }))
        .sort((a, c) => c.count - a.count),
      topOperators: Array.from(otherBucket.users.entries())
        .map(([user, count]) => ({ user, count }))
        .sort((a, c) => c.count - a.count)
        .slice(0, 8),
    });
  }

  return results;
}

function sanitizeSheetName(name: string, usedNames: Set<string>): string {
  let clean = name.replace(/[\\/?*[\]:]/g, '-').trim().slice(0, 31);
  if (!clean) clean = 'Sheet';
  let candidate = clean;
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = ` (${counter})`;
    candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  usedNames.add(candidate);
  return candidate;
}

export function getAvailableExportSheets(records: RP20Record[]): ExportSheetOption[] {
  const options: ExportSheetOption[] = [
    {
      id: 'dashboard',
      sheetName: 'Dashboard',
      label: 'Dashboard (ภาพรวม & เมนูนำทาง)',
      group: 'dashboard',
      count: records.length,
    },
    {
      id: 'matrix',
      sheetName: 'Matrix-รวม',
      label: 'Matrix รวมทั้งหมด',
      group: 'matrix',
      count: records.length,
    },
  ];

  // Date sheets
  const dateMap = new Map<string, { display: string; count: number }>();
  for (const r of records) {
    const cur = dateMap.get(r.dateKey);
    if (cur) cur.count++;
    else dateMap.set(r.dateKey, { display: r.dateDisplay, count: 1 });
  }
  const sortedDates = Array.from(dateMap.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  );
  for (const [dateKey, info] of sortedDates) {
    options.push({
      id: `date:${dateKey}`,
      sheetName: info.display.replace(/\//g, '-'),
      label: `วันที่ ${info.display}`,
      group: 'date',
      dateKey,
      count: info.count,
    });
  }

  // Category sheets
  const catSummaries = computeCategorySummaries(records);
  for (const cat of catSummaries) {
    options.push({
      id: `cat:${cat.key}`,
      sheetName: `งาน-${cat.key}`,
      label: `งาน ${cat.label}`,
      group: 'category',
      categoryKey: cat.key,
      count: cat.total,
    });
  }

  return options;
}

interface PreparedCategoryData {
  headers: string[];
  rows: (string | number)[][];
  footer: FooterRowConfig;
}

function prepareCategoryTableData(recs: RP20Record[]): PreparedCategoryData {
  const cats = computeCategorySummaries(recs);
  const headers = [
    'กลุ่มงาน (Category)',
    'จำนวนงาน Complete',
    'สัดส่วน (%)',
    'กะเช้า (05-16)',
    'กะดึก (17-04)',
    'จำนวนพนักงาน (คน)',
  ];
  const rows: (string | number)[][] = cats.map((c) => [
    c.label,
    c.total,
    Number(c.sharePercent.toFixed(1)),
    c.dayCount,
    c.nightCount,
    c.uniqueUsers,
  ]);
  const totalAll = recs.length;
  const totalDay = recs.filter((r) => r.shift === 'day').length;
  const totalNight = recs.filter((r) => r.shift === 'night').length;
  const totalUsers = new Set(recs.map((r) => r.byUser)).size;

  return {
    headers,
    rows,
    footer: {
      values: ['รวมทั้งหมด', totalAll, totalAll > 0 ? 100 : 0, totalDay, totalNight, totalUsers],
      fillArgb: EXCEL_COLORS.slate800,
      fontArgb: EXCEL_COLORS.white,
      borderArgb: EXCEL_COLORS.navy900,
      topBorderStyle: 'medium',
      bottomBorderStyle: 'medium',
      numFmts: [undefined, '#,##0', '0.0', '#,##0', '#,##0', '#,##0'],
    },
  };
}

interface PreparedWaveData {
  headers: string[];
  rows: (string | number)[][];
  footer: FooterRowConfig;
}

function prepareWaveTableData(recs: RP20Record[]): PreparedWaveData | null {
  const waves = computeWaveSummaries(recs);
  if (waves.length === 0) return null;

  const waveSet = new Set(waves.map((w) => w.waveNo));
  const waveRecs = recs.filter((r) => waveSet.has((r.waveNo || '').trim()));
  const uniqueUsersInWaves = new Set(waveRecs.map((r) => r.byUser)).size;

  const catUserMap = new Map<TaskCategoryKey, { tasks: number; users: Set<string> }>();
  for (const r of waveRecs) {
    let entry = catUserMap.get(r.category);
    if (!entry) {
      entry = { tasks: 0, users: new Set() };
      catUserMap.set(r.category, entry);
    }
    entry.tasks++;
    entry.users.add(r.byUser);
  }
  const catAvgs = Array.from(catUserMap.values())
    .filter((v) => v.users.size > 0)
    .map((v) => v.tasks / v.users.size);

  let totalTasks = 0;
  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const w of waves) {
    totalTasks += w.taskCount;
    if (w.startTime.getTime() < minStart) minStart = w.startTime.getTime();
    if (w.endTime.getTime() > maxEnd) maxEnd = w.endTime.getTime();
  }
  const spanMs = Math.max(0, maxEnd - minStart);
  const spanHours = spanMs / (1000 * 60 * 60);
  const effHours = spanHours > 0.016 ? spanHours : totalTasks > 1 ? 1 / 60 : 0;
  const overallAvgPerHour = effHours > 0 ? totalTasks / effHours : totalTasks;
  const overallAvgSec = totalTasks > 0 && spanMs > 0 ? spanMs / 1000 / totalTasks : 0;
  const overallAvgPerUser =
    catAvgs.length > 0
      ? catAvgs.reduce((s, v) => s + v, 0) / catAvgs.length
      : uniqueUsersInWaves > 0
      ? totalTasks / uniqueUsersInWaves
      : 0;

  return {
    headers: [
      'Wave No.',
      'งาน Complete',
      'เวลาเริ่มเวฟ (Start)',
      'เวลาจบเวฟ (End)',
      'ระยะเวลาเวฟ',
      'Avg. ความเร็ว (งาน/ชม.)',
      'Avg. เวลา/งาน (วินาที)',
      'พนักงาน (คน)',
      'Avg. งาน/คน',
    ],
    rows: waves.map((w) => [
      w.waveNo,
      w.taskCount,
      formatTimeOnly(w.startTime),
      formatTimeOnly(w.endTime),
      formatDurationThai(w.durationMs),
      Number(w.avgPerHour.toFixed(1)),
      Number(w.avgSecondsPerTask.toFixed(1)),
      w.userCount,
      Number(w.avgPerUser.toFixed(1)),
    ]),
    footer: {
      values: [
        `รวมทั้งหมด (${waves.length} เวฟ)`,
        totalTasks,
        Number.isFinite(minStart) ? formatTimeOnly(new Date(minStart)) : '—',
        Number.isFinite(maxEnd) ? formatTimeOnly(new Date(maxEnd)) : '—',
        formatDurationThai(spanMs),
        Number(overallAvgPerHour.toFixed(1)),
        Number(overallAvgSec.toFixed(1)),
        uniqueUsersInWaves,
        Number(overallAvgPerUser.toFixed(1)),
      ],
      fillArgb: EXCEL_COLORS.violet100,
      fontArgb: EXCEL_COLORS.violet700,
      borderArgb: EXCEL_COLORS.violet600,
      topBorderStyle: 'medium',
      bottomBorderStyle: 'medium',
      numFmts: [
        undefined,
        '#,##0',
        undefined,
        undefined,
        undefined,
        '#,##0.0',
        '0.0',
        '#,##0',
        '#,##0.0',
      ],
    },
  };
}

function renderMatrixExcelTable(
  ws: ExcelJS.Worksheet,
  allocator: ExcelTableIdAllocator,
  tableNamePrefix: string,
  startRow: number,
  recs: RP20Record[],
  colWidthTracker: Map<number, number>
): number {
  const ops = computeOperatorRankings(recs);
  const hourCols = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
  const headers = [
    'By User',
    ...hourCols,
    'กะเช้า (05-16)',
    'กะดึก (17-04)',
    'รวมทั้งหมด',
  ];

  const hourlyTotals = new Array<number>(24).fill(0);
  const hourlyPutawayTotals = new Array<number>(24).fill(0);
  const hourlyReplenishTotals = new Array<number>(24).fill(0);

  let maxHourCell = 1;
  const body: (string | number)[][] = ops.map((op) => {
    for (let h = 0; h < 24; h++) {
      const c = op.hourlyCounts[h];
      hourlyTotals[h] += c;
      hourlyPutawayTotals[h] += op.hourlyPutawayCounts[h];
      hourlyReplenishTotals[h] += op.hourlyReplenishCounts[h];
      if (c > maxHourCell) maxHourCell = c;
    }
    return [op.user, ...op.hourlyCounts, op.dayCount, op.nightCount, op.total];
  });

  const putawayDay = ops.reduce((s, o) => s + o.putawayDay, 0);
  const putawayNight = ops.reduce((s, o) => s + o.putawayNight, 0);
  const putawayTotal = ops.reduce((s, o) => s + o.putawayTotal, 0);

  const replenishDay = ops.reduce((s, o) => s + o.replenishDay, 0);
  const replenishNight = ops.reduce((s, o) => s + o.replenishNight, 0);
  const replenishTotal = ops.reduce((s, o) => s + o.replenishTotal, 0);

  const totalDay = ops.reduce((s, o) => s + o.dayCount, 0);
  const totalNight = ops.reduce((s, o) => s + o.nightCount, 0);
  const grandTotal = ops.reduce((s, o) => s + o.total, 0);

  const numFmts: (string | undefined)[] = [
    undefined,
    ...new Array<string>(24).fill('#,##0'),
    '#,##0',
    '#,##0',
    '#,##0',
  ];

  const footerRows: FooterRowConfig[] = [
    {
      values: ['งานเก็บ (Putaway)', ...hourlyPutawayTotals, putawayDay, putawayNight, putawayTotal],
      fillArgb: EXCEL_COLORS.sky100,
      fontArgb: EXCEL_COLORS.sky700,
      borderArgb: EXCEL_COLORS.sky300,
      topBorderStyle: 'medium',
      numFmts,
    },
    {
      values: [
        'งานเติม (Replenish)',
        ...hourlyReplenishTotals,
        replenishDay,
        replenishNight,
        replenishTotal,
      ],
      fillArgb: EXCEL_COLORS.teal100,
      fontArgb: EXCEL_COLORS.teal700,
      borderArgb: EXCEL_COLORS.teal300,
      numFmts,
    },
    {
      values: ['TOTAL (รวมทั้งหมด)', ...hourlyTotals, totalDay, totalNight, grandTotal],
      fillArgb: EXCEL_COLORS.slate800,
      fontArgb: EXCEL_COLORS.white,
      borderArgb: EXCEL_COLORS.navy900,
      topBorderStyle: 'medium',
      bottomBorderStyle: 'medium',
      numFmts,
    },
  ];

  const nextRow = addStyledExcelTable(ws, {
    allocator,
    tableNamePrefix,
    startRow,
    headers,
    rows: body,
    theme: 'TableStyleMedium2',
    numFmts,
    alignments: [
      'left',
      ...new Array<'center'>(24).fill('center'),
      'right',
      'right',
      'right',
    ],
    styleHeaderCell: (cell, colIdx) => {
      if (colIdx === 0) {
        cell.fill = solidFill(EXCEL_COLORS.slate800);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.white } };
      } else if (colIdx >= 1 && colIdx <= 24) {
        const hour = colIdx - 1;
        const isDay = getShiftForHour(hour) === 'day';
        cell.fill = solidFill(isDay ? EXCEL_COLORS.amber600 : EXCEL_COLORS.indigo700);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.white } };
      } else if (colIdx === 25) {
        cell.fill = solidFill(EXCEL_COLORS.amber700);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.white } };
      } else if (colIdx === 26) {
        cell.fill = solidFill(EXCEL_COLORS.indigo800);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.white } };
      } else {
        cell.fill = solidFill(EXCEL_COLORS.navy900);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.white } };
      }
    },
    styleBodyCell: (cell, _rowIdx, colIdx, value) => {
      if (colIdx === 0) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        return;
      }
      if (colIdx >= 1 && colIdx <= 24) {
        const hour = colIdx - 1;
        const isDay = getShiftForHour(hour) === 'day';
        const numVal = typeof value === 'number' ? value : 0;
        if (numVal <= 0) {
          cell.fill = solidFill(isDay ? EXCEL_COLORS.amberTint : EXCEL_COLORS.indigoTint);
          cell.font = { name: 'Segoe UI', size: 9, color: { argb: EXCEL_COLORS.slate400 } };
        } else {
          const ratio = numVal / maxHourCell;
          const bg = isDay
            ? ratio > 0.65
              ? EXCEL_COLORS.amber300
              : ratio > 0.3
              ? EXCEL_COLORS.amber200
              : EXCEL_COLORS.amber100
            : ratio > 0.65
            ? EXCEL_COLORS.indigo300
            : ratio > 0.3
            ? EXCEL_COLORS.indigo200
            : EXCEL_COLORS.indigo100;
          cell.fill = solidFill(bg);
          cell.font = {
            name: 'Segoe UI',
            size: 10,
            bold: true,
            color: { argb: isDay ? EXCEL_COLORS.amber900 : EXCEL_COLORS.indigo900 },
          };
        }
        return;
      }
      if (colIdx === 25) {
        cell.fill = solidFill(EXCEL_COLORS.amber100);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
      } else if (colIdx === 26) {
        cell.fill = solidFill(EXCEL_COLORS.indigo100);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
      } else if (colIdx === 27) {
        cell.fill = solidFill(EXCEL_COLORS.slate200);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
      }
    },
    footerRows,
    colWidthTracker,
  });

  // Ensure hour columns stay wide enough for filter dropdown button + numbers
  for (let colNum = 2; colNum <= 25; colNum++) {
    const cur = colWidthTracker.get(colNum) || 0;
    if (cur < 10) colWidthTracker.set(colNum, 10);
  }
  colWidthTracker.set(1, Math.max(colWidthTracker.get(1) || 0, 22));
  for (let colNum = 26; colNum <= 28; colNum++) {
    colWidthTracker.set(colNum, Math.max(colWidthTracker.get(colNum) || 0, 15));
  }

  return nextRow;
}

function renderCategorySection(
  ws: ExcelJS.Worksheet,
  allocator: ExcelTableIdAllocator,
  tableNamePrefix: string,
  startRow: number,
  recs: RP20Record[],
  colWidthTracker: Map<number, number>
): number {
  const data = prepareCategoryTableData(recs);
  return addStyledExcelTable(ws, {
    allocator,
    tableNamePrefix,
    startRow,
    headers: data.headers,
    rows: data.rows,
    theme: 'TableStyleMedium2',
    headerFillArgb: EXCEL_COLORS.sky700,
    numFmts: [undefined, '#,##0', '0.0', '#,##0', '#,##0', '#,##0'],
    alignments: ['left', 'right', 'right', 'right', 'right', 'right'],
    styleHeaderCell: (cell, colIdx) => {
      if (colIdx === 3) cell.fill = solidFill(EXCEL_COLORS.amber600);
      else if (colIdx === 4) cell.fill = solidFill(EXCEL_COLORS.indigo700);
    },
    styleBodyCell: (cell, _rowIdx, colIdx, val) => {
      if (colIdx === 0) {
        const pal = getCategoryExcelPalette(String(val));
        cell.fill = solidFill(pal.badgeBg);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: pal.badgeText } };
      } else if (colIdx === 3) {
        cell.fill = solidFill(EXCEL_COLORS.amber50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
      } else if (colIdx === 4) {
        cell.fill = solidFill(EXCEL_COLORS.indigo50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
      }
    },
    footerRows: [data.footer],
    colWidthTracker,
  });
}

function renderWaveSection(
  ws: ExcelJS.Worksheet,
  allocator: ExcelTableIdAllocator,
  tableNamePrefix: string,
  startRow: number,
  recs: RP20Record[],
  colWidthTracker: Map<number, number>
): number | null {
  const data = prepareWaveTableData(recs);
  if (!data) return null;

  return addStyledExcelTable(ws, {
    allocator,
    tableNamePrefix,
    startRow,
    headers: data.headers,
    rows: data.rows,
    theme: 'TableStyleMedium10',
    headerFillArgb: EXCEL_COLORS.violet700,
    numFmts: [
      undefined,
      '#,##0',
      undefined,
      undefined,
      undefined,
      '#,##0.0',
      '0.0',
      '#,##0',
      '#,##0.0',
    ],
    alignments: [
      'left',
      'right',
      'center',
      'center',
      'center',
      'right',
      'right',
      'right',
      'right',
    ],
    styleBodyCell: (cell, _rowIdx, colIdx) => {
      if (colIdx === 0) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.violet700 } };
      } else if (colIdx === 5 || colIdx === 8) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
      }
    },
    footerRows: [data.footer],
    colWidthTracker,
  });
}

function renderSheetNavigationMenu(
  ws: ExcelJS.Worksheet,
  allocator: ExcelTableIdAllocator,
  tableNamePrefix: string,
  startRow: number,
  sectionSpan: number,
  targetOptions: ExportSheetOption[],
  assignedNames: Map<string, string>,
  widthTracker: Map<number, number>
): number {
  addSectionTitle(
    ws,
    startRow,
    sectionSpan,
    'เมนูนำทางไปยัง Sheets อื่นๆ (คลิกที่ลิงก์เพื่อเปิดหน้านั้น)',
    EXCEL_COLORS.indigo50,
    EXCEL_COLORS.indigo800,
    EXCEL_COLORS.indigo600
  );

  const navTableStart = startRow + 1;
  const endRow = addStyledExcelTable(ws, {
    allocator,
    tableNamePrefix,
    startRow: navTableStart,
    headers: ['เปิดหน้า Sheet (คลิกเพื่อไป)', 'ชื่อ Sheet', 'จำนวนงาน'],
    rows: targetOptions.map((opt) => [
      `เปิดหน้า → ${opt.label}`,
      assignedNames.get(opt.id)!,
      opt.count,
    ]),
    theme: 'TableStyleMedium9',
    headerFillArgb: EXCEL_COLORS.indigo700,
    numFmts: [undefined, undefined, '#,##0'],
    alignments: ['left', 'center', 'right'],
    styleBodyCell: (cell, rowIdx, colIdx) => {
      const opt = targetOptions[rowIdx];
      if (!opt) return;
      if (colIdx === 1) {
        if (opt.group === 'dashboard') {
          cell.fill = solidFill(EXCEL_COLORS.slate200);
        } else if (opt.group === 'matrix') {
          cell.fill = solidFill(EXCEL_COLORS.sky100);
        } else if (opt.group === 'date') {
          cell.fill = solidFill(EXCEL_COLORS.indigo100);
        } else if (opt.categoryKey) {
          cell.fill = solidFill(getCategoryKeyPalette(opt.categoryKey).badgeBg);
        }
      }
    },
    colWidthTracker: widthTracker,
  });

  targetOptions.forEach((opt, idx) => {
    const targetName = assignedNames.get(opt.id)!;
    const escaped = targetName.replace(/'/g, "''");
    const rowNumber = navTableStart + 1 + idx;
    const linkColor =
      opt.group === 'category' && opt.categoryKey
        ? getCategoryKeyPalette(opt.categoryKey).badgeText
        : opt.group === 'date'
        ? EXCEL_COLORS.indigo700
        : EXCEL_COLORS.sky700;

    for (const colNum of [1, 2]) {
      const cell = ws.getCell(rowNumber, colNum);
      cell.value = {
        text: colNum === 1 ? `เปิดหน้า → ${opt.label}` : targetName,
        hyperlink: `'${escaped}'!A1`,
        tooltip: `คลิกเพื่อเปิด ${opt.label}`,
      };
      cell.font = {
        name: 'Segoe UI',
        size: 10,
        bold: true,
        underline: true,
        color: { argb: colNum === 2 ? linkColor : EXCEL_COLORS.sky700 },
      };
    }
  });

  return endRow;
}

export async function exportDashboardToExcel(
  records: RP20Record[],
  selectedSheetIds?: string[],
  filenamePrefix = 'RP20-Productivity-Report'
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'RP20 Pulse';
  wb.created = new Date();

  const usedSheetNames = new Set<string>();
  const allOptions = getAvailableExportSheets(records);

  const selectedSet =
    selectedSheetIds && selectedSheetIds.length > 0
      ? new Set(selectedSheetIds)
      : new Set(allOptions.map((o) => o.id));

  const includedOptions = allOptions.filter((o) => selectedSet.has(o.id));
  if (includedOptions.length === 0) return;

  // Pre-allocate exact sanitized sheet names so Dashboard hyperlinks match 100%
  const assignedNames = new Map<string, string>();
  for (const opt of includedOptions) {
    assignedNames.set(opt.id, sanitizeSheetName(opt.sheetName, usedSheetNames));
  }

  const allocator = new ExcelTableIdAllocator();
  const hasDashboard = assignedNames.has('dashboard');
  const dashboardSheetName = assignedNames.get('dashboard') || 'Dashboard';

  // 1. Dashboard Sheet
  if (hasDashboard) {
    const dashWs = wb.addWorksheet(dashboardSheetName, {
      properties: { tabColor: { argb: EXCEL_COLORS.navy900 } },
    });
    const widthTracker = new Map<number, number>();

    const totalAll = records.length;
    const dayCount = records.filter((r) => r.shift === 'day').length;
    const nightCount = records.filter((r) => r.shift === 'night').length;
    const dayPct = totalAll > 0 ? ((dayCount / totalAll) * 100).toFixed(1) : '0.0';
    const nightPct = totalAll > 0 ? ((nightCount / totalAll) * 100).toFixed(1) : '0.0';
    const ops = computeOperatorRankings(records);
    const hourly = computeHourlyBuckets(records, 'calendar');
    const otherSheets = includedOptions.filter((o) => o.id !== 'dashboard');

    addSheetBanner(
      dashWs,
      1,
      9,
      'RP20 Pulse — Dashboard สรุปภาพรวมการปฏิบัติงาน',
      EXCEL_COLORS.navy900,
      undefined,
      `อัปเดต ${formatFullDateTime(new Date())}`
    );

    let cursorRow = 3;
    addSectionTitle(
      dashWs,
      cursorRow,
      9,
      'ภาพรวมตัวเลขสำคัญ (KPI Overview)',
      EXCEL_COLORS.sky50,
      EXCEL_COLORS.sky800,
      EXCEL_COLORS.sky600
    );
    cursorRow += 1;

    cursorRow = addStyledExcelTable(dashWs, {
      allocator,
      tableNamePrefix: 'DashKPI',
      startRow: cursorRow,
      headers: ['ตัวชี้วัดหลัก (KPI Overview)', 'จำนวน', 'สัดส่วน / หมายเหตุ'],
      rows: [
        ['ยอดงาน Complete ทั้งหมด', totalAll, '100.0%'],
        ['กะเช้า (05:00 – 16:59)', dayCount, `${dayPct}%`],
        ['กะดึก (17:00 – 04:59)', nightCount, `${nightPct}%`],
        [
          'จำนวนพนักงาน (By User)',
          ops.length,
          `เฉลี่ย ${ops.length > 0 ? (totalAll / ops.length).toFixed(1) : '0.0'} งาน/คน`,
        ],
      ],
      theme: 'TableStyleMedium2',
      headerFillArgb: EXCEL_COLORS.sky700,
      numFmts: [undefined, '#,##0', undefined],
      alignments: ['left', 'right', 'center'],
      styleBodyCell: (cell, rowIdx) => {
        if (rowIdx === 0) {
          cell.fill = solidFill(EXCEL_COLORS.sky100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.sky800 } };
        } else if (rowIdx === 1) {
          cell.fill = solidFill(EXCEL_COLORS.amber100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (rowIdx === 2) {
          cell.fill = solidFill(EXCEL_COLORS.indigo100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
        } else if (rowIdx === 3) {
          cell.fill = solidFill(EXCEL_COLORS.emerald100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.emerald800 } };
        }
      },
      colWidthTracker: widthTracker,
    });

    // Navigation Menu Table
    if (otherSheets.length > 0) {
      cursorRow = renderSheetNavigationMenu(
        dashWs,
        allocator,
        'DashMenu',
        cursorRow + 1,
        9,
        otherSheets,
        assignedNames,
        widthTracker
      );
    }

    // Table 1: Category %
    cursorRow += 1;
    addSectionTitle(
      dashWs,
      cursorRow,
      9,
      'ตารางที่ 1: สรุปสัดส่วน % ตามกลุ่มงาน (Category)',
      EXCEL_COLORS.sky50,
      EXCEL_COLORS.sky800,
      EXCEL_COLORS.sky600
    );
    cursorRow += 1;
    cursorRow = renderCategorySection(
      dashWs,
      allocator,
      'DashCat',
      cursorRow,
      records,
      widthTracker
    );

    // Table 2: Hourly 00:00 - 23:00
    cursorRow += 1;
    addSectionTitle(
      dashWs,
      cursorRow,
      9,
      'ตารางที่ 2: ยอดงานรายชั่วโมงและยอดสะสม (00:00 – 23:00)',
      EXCEL_COLORS.teal50,
      EXCEL_COLORS.teal800,
      EXCEL_COLORS.teal600
    );
    cursorRow += 1;
    cursorRow = addStyledExcelTable(dashWs, {
      allocator,
      tableNamePrefix: 'DashHourly',
      startRow: cursorRow,
      headers: ['ชั่วโมง', 'กะการทำงาน', 'ยอดรายชม.', 'ยอดสะสม', 'พนักงาน (คน)'],
      rows: hourly.map((h) => [
        h.label,
        h.shift === 'day' ? 'กะเช้า' : 'กะดึก',
        h.count,
        h.cumulative,
        h.uniqueUsers,
      ]),
      theme: 'TableStyleMedium7',
      headerFillArgb: EXCEL_COLORS.teal700,
      numFmts: [undefined, undefined, '#,##0', '#,##0', '#,##0'],
      alignments: ['center', 'center', 'right', 'right', 'right'],
      styleBodyCell: (cell, rowIdx, colIdx) => {
        const isDay = hourly[rowIdx]?.shift === 'day';
        if (colIdx === 1) {
          cell.fill = solidFill(isDay ? EXCEL_COLORS.amber100 : EXCEL_COLORS.indigo100);
          cell.font = {
            name: 'Segoe UI',
            size: 10,
            bold: true,
            color: { argb: isDay ? EXCEL_COLORS.amber800 : EXCEL_COLORS.indigo800 },
          };
        } else if (colIdx === 3) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.teal800 } };
        }
      },
      colWidthTracker: widthTracker,
    });

    // Table 3: Top 15 Operators
    cursorRow += 1;
    addSectionTitle(
      dashWs,
      cursorRow,
      9,
      'ตารางที่ 3: ท็อป 15 พนักงาน (Top Operators)',
      EXCEL_COLORS.amber50,
      EXCEL_COLORS.amber900,
      EXCEL_COLORS.amber600
    );
    cursorRow += 1;
    const top15 = ops.slice(0, 15);
    cursorRow = addStyledExcelTable(dashWs, {
      allocator,
      tableNamePrefix: 'DashTopOps',
      startRow: cursorRow,
      headers: [
        'อันดับ',
        'By User',
        'กะเช้า',
        'กะดึก',
        'รวมทั้งหมด',
        'สัดส่วน (%)',
        'กลุ่มงานหลัก',
      ],
      rows: top15.map((op, idx) => [
        idx + 1,
        op.user,
        op.dayCount,
        op.nightCount,
        op.total,
        Number(op.sharePercent.toFixed(1)),
        op.primaryCategory,
      ]),
      theme: 'TableStyleMedium5',
      headerFillArgb: EXCEL_COLORS.amber700,
      numFmts: ['#,##0', undefined, '#,##0', '#,##0', '#,##0', '0.0', undefined],
      alignments: ['center', 'left', 'right', 'right', 'right', 'right', 'center'],
      styleHeaderCell: (cell, colIdx) => {
        if (colIdx === 2) cell.fill = solidFill(EXCEL_COLORS.amber600);
        else if (colIdx === 3) cell.fill = solidFill(EXCEL_COLORS.indigo700);
      },
      styleBodyCell: (cell, rowIdx, colIdx, val) => {
        if (colIdx === 0) {
          if (rowIdx === 0) {
            cell.fill = solidFill(EXCEL_COLORS.goldBg);
            cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.goldText } };
          } else if (rowIdx === 1) {
            cell.fill = solidFill(EXCEL_COLORS.silverBg);
            cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.silverText } };
          } else if (rowIdx === 2) {
            cell.fill = solidFill(EXCEL_COLORS.bronzeBg);
            cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.bronzeText } };
          }
        } else if (colIdx === 1 || colIdx === 4) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        } else if (colIdx === 2) {
          cell.fill = solidFill(EXCEL_COLORS.amber50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (colIdx === 3) {
          cell.fill = solidFill(EXCEL_COLORS.indigo50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
        } else if (colIdx === 6) {
          const pal = getCategoryExcelPalette(String(val));
          cell.fill = solidFill(pal.badgeBg);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: pal.badgeText } };
        }
      },
      colWidthTracker: widthTracker,
    });

    // Table 4: Wave Summary
    const hasWaves = computeWaveSummaries(records).length > 0;
    if (hasWaves) {
      cursorRow += 1;
      addSectionTitle(
        dashWs,
        cursorRow,
        9,
        'ตารางที่ 4: สรุป Wave No. Productivity',
        EXCEL_COLORS.violet50,
        EXCEL_COLORS.violet700,
        EXCEL_COLORS.violet600
      );
      cursorRow += 1;
      renderWaveSection(dashWs, allocator, 'DashWave', cursorRow, records, widthTracker);
    }

    dashWs.views = [{ state: 'frozen', ySplit: 1 }];
    applyTrackedColumnWidths(dashWs, widthTracker, 12, 46);
  }

  // 2. Full Matrix Sheet (Matrix-รวม)
  if (assignedNames.has('matrix')) {
    const matrixSheetName = assignedNames.get('matrix')!;
    const matrixWs = wb.addWorksheet(matrixSheetName, {
      properties: { tabColor: { argb: EXCEL_COLORS.sky600 } },
    });
    const widthTracker = new Map<number, number>();

    addSheetBanner(
      matrixWs,
      1,
      28,
      'ตาราง Matrix (พนักงาน × ชั่วโมง) รวมทั้งหมด',
      EXCEL_COLORS.sky700,
      hasDashboard ? dashboardSheetName : undefined,
      `รวม ${records.length.toLocaleString()} งาน`
    );

    let matrixCursor = renderMatrixExcelTable(
      matrixWs,
      allocator,
      'MatrixAll',
      3,
      records,
      widthTracker
    );

    const matrixNavTargets = includedOptions.filter((o) => o.id !== 'matrix');
    if (matrixNavTargets.length > 0) {
      matrixCursor = renderSheetNavigationMenu(
        matrixWs,
        allocator,
        'MatrixMenu',
        matrixCursor + 1,
        28,
        matrixNavTargets,
        assignedNames,
        widthTracker
      );
    }
    if (hasDashboard) {
      addBackToDashboardRow(matrixWs, matrixCursor + 1, dashboardSheetName);
    }

    matrixWs.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }];
    applyTrackedColumnWidths(matrixWs, widthTracker, 10, 38);
  }

  // 3. Per-Date Sheets
  const dateGroups = new Map<string, { display: string; records: RP20Record[] }>();
  for (const r of records) {
    let grp = dateGroups.get(r.dateKey);
    if (!grp) {
      grp = { display: r.dateDisplay, records: [] };
      dateGroups.set(r.dateKey, grp);
    }
    grp.records.push(r);
  }

  for (const opt of includedOptions.filter((o) => o.group === 'date' && o.dateKey)) {
    const dateGrp = dateGroups.get(opt.dateKey!);
    if (!dateGrp) continue;
    const sheetName = assignedNames.get(opt.id)!;
    const dayWs = wb.addWorksheet(sheetName, {
      properties: { tabColor: { argb: EXCEL_COLORS.indigo600 } },
    });
    const widthTracker = new Map<number, number>();

    addSheetBanner(
      dayWs,
      1,
      28,
      `สรุปข้อมูลประจำวันที่ ${dateGrp.display}`,
      EXCEL_COLORS.indigo700,
      hasDashboard ? dashboardSheetName : undefined,
      `ยอด Complete: ${dateGrp.records.length.toLocaleString()} งาน`
    );

    let cursorRow = 3;
    addSectionTitle(
      dayWs,
      cursorRow,
      28,
      'ตารางที่ 1: ตาราง Matrix (พนักงาน × ชั่วโมง)',
      EXCEL_COLORS.sky50,
      EXCEL_COLORS.sky800,
      EXCEL_COLORS.sky600
    );
    cursorRow += 1;
    cursorRow = renderMatrixExcelTable(
      dayWs,
      allocator,
      'DayMatrix',
      cursorRow,
      dateGrp.records,
      widthTracker
    );

    cursorRow += 1;
    addSectionTitle(
      dayWs,
      cursorRow,
      9,
      'ตารางที่ 2: สรุปแยกตามกลุ่มงาน (Category)',
      EXCEL_COLORS.teal50,
      EXCEL_COLORS.teal800,
      EXCEL_COLORS.teal600
    );
    cursorRow += 1;
    cursorRow = renderCategorySection(
      dayWs,
      allocator,
      'DayCat',
      cursorRow,
      dateGrp.records,
      widthTracker
    );

    if (computeWaveSummaries(dateGrp.records).length > 0) {
      cursorRow += 1;
      addSectionTitle(
        dayWs,
        cursorRow,
        9,
        `ตารางที่ 3: สรุปราย Wave ประจำวันที่ ${dateGrp.display}`,
        EXCEL_COLORS.violet50,
        EXCEL_COLORS.violet700,
        EXCEL_COLORS.violet600
      );
      cursorRow += 1;
      const waveEndRow = renderWaveSection(
        dayWs,
        allocator,
        'DayWave',
        cursorRow,
        dateGrp.records,
        widthTracker
      );
      if (waveEndRow !== null) {
        cursorRow = waveEndRow;
      }
    }

    if (hasDashboard) {
      addBackToDashboardRow(dayWs, cursorRow + 1, dashboardSheetName);
    }

    dayWs.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
    applyTrackedColumnWidths(dayWs, widthTracker, 10, 38);
  }

  // 4. Per-Category Sheets
  const catSummaries = computeCategorySummaries(records);
  for (const opt of includedOptions.filter((o) => o.group === 'category' && o.categoryKey)) {
    const cat = catSummaries.find((c) => c.key === opt.categoryKey);
    if (!cat) continue;
    const sheetName = assignedNames.get(opt.id)!;
    const catRecords = records.filter((r) => r.category === cat.key);
    const palette = getCategoryKeyPalette(cat.key);

    const catWs = wb.addWorksheet(sheetName, {
      properties: { tabColor: { argb: palette.bannerBg } },
    });
    const widthTracker = new Map<number, number>();

    const catDateMap = new Map<
      string,
      { display: string; day: number; night: number; total: number }
    >();
    for (const r of catRecords) {
      let d = catDateMap.get(r.dateKey);
      if (!d) {
        d = { display: r.dateDisplay, day: 0, night: 0, total: 0 };
        catDateMap.set(r.dateKey, d);
      }
      d.total++;
      if (r.shift === 'day') d.day++;
      else d.night++;
    }
    const catDailyRows = Array.from(catDateMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, v]) => [v.display, v.day, v.night, v.total]);

    const catDayTotal = catRecords.filter((r) => r.shift === 'day').length;
    const catNightTotal = catRecords.filter((r) => r.shift === 'night').length;

    addSheetBanner(
      catWs,
      1,
      28,
      `สรุปกลุ่มงาน: ${cat.label}`,
      palette.bannerBg,
      hasDashboard ? dashboardSheetName : undefined,
      `ยอดรวม: ${cat.total.toLocaleString()} งาน (${cat.sharePercent.toFixed(1)}%)`
    );

    let cursorRow = 3;
    addSectionTitle(
      catWs,
      cursorRow,
      6,
      'ตารางที่ 1: สรุปตาม Task Description (Priority)',
      palette.badgeBg,
      palette.badgeText,
      palette.bannerBg
    );
    cursorRow += 1;

    cursorRow = addStyledExcelTable(catWs, {
      allocator,
      tableNamePrefix: 'CatDesc',
      startRow: cursorRow,
      headers: ['Task Description', 'กะเช้า (05-16)', 'กะดึก (17-04)', 'รวมทั้งหมด'],
      rows:
        cat.subDescriptions.length > 0
          ? cat.subDescriptions.map((sd) => [
              sd.description,
              sd.dayCount,
              sd.nightCount,
              sd.count,
            ])
          : [['ไม่มีข้อมูลในกลุ่มงานนี้', 0, 0, 0]],
      theme: palette.theme,
      headerFillArgb: palette.bannerBg,
      numFmts: [undefined, '#,##0', '#,##0', '#,##0'],
      alignments: ['left', 'right', 'right', 'right'],
      styleHeaderCell: (cell, colIdx) => {
        if (colIdx === 1) cell.fill = solidFill(EXCEL_COLORS.amber600);
        else if (colIdx === 2) cell.fill = solidFill(EXCEL_COLORS.indigo700);
      },
      styleBodyCell: (cell, _rowIdx, colIdx) => {
        if (colIdx === 0) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        } else if (colIdx === 1) {
          cell.fill = solidFill(EXCEL_COLORS.amber50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (colIdx === 2) {
          cell.fill = solidFill(EXCEL_COLORS.indigo50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
        } else if (colIdx === 3) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: palette.badgeText } };
        }
      },
      footerRows: [
        {
          values: ['รวมทั้งหมด', catDayTotal, catNightTotal, cat.total],
          fillArgb: palette.badgeBg,
          fontArgb: palette.badgeText,
          borderArgb: palette.bannerBg,
          topBorderStyle: 'medium',
          bottomBorderStyle: 'medium',
          numFmts: [undefined, '#,##0', '#,##0', '#,##0'],
        },
      ],
      colWidthTracker: widthTracker,
    });

    cursorRow += 1;
    addSectionTitle(
      catWs,
      cursorRow,
      6,
      'ตารางที่ 2: สรุปยอดงานรายวัน',
      EXCEL_COLORS.slate100,
      EXCEL_COLORS.navy900,
      palette.bannerBg
    );
    cursorRow += 1;

    cursorRow = addStyledExcelTable(catWs, {
      allocator,
      tableNamePrefix: 'CatDaily',
      startRow: cursorRow,
      headers: ['วันที่', 'กะเช้า (05-16)', 'กะดึก (17-04)', 'รวมทั้งหมด'],
      rows: catDailyRows.length > 0 ? catDailyRows : [['ไม่มีข้อมูล', 0, 0, 0]],
      theme: palette.theme,
      headerFillArgb: palette.bannerBg,
      numFmts: [undefined, '#,##0', '#,##0', '#,##0'],
      alignments: ['center', 'right', 'right', 'right'],
      styleHeaderCell: (cell, colIdx) => {
        if (colIdx === 1) cell.fill = solidFill(EXCEL_COLORS.amber600);
        else if (colIdx === 2) cell.fill = solidFill(EXCEL_COLORS.indigo700);
      },
      styleBodyCell: (cell, _rowIdx, colIdx) => {
        if (colIdx === 1) {
          cell.fill = solidFill(EXCEL_COLORS.amber50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (colIdx === 2) {
          cell.fill = solidFill(EXCEL_COLORS.indigo50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
        } else if (colIdx === 3) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        }
      },
      footerRows: [
        {
          values: ['รวมทั้งหมด', catDayTotal, catNightTotal, cat.total],
          fillArgb: EXCEL_COLORS.slate800,
          fontArgb: EXCEL_COLORS.white,
          borderArgb: EXCEL_COLORS.navy900,
          topBorderStyle: 'medium',
          bottomBorderStyle: 'medium',
          numFmts: [undefined, '#,##0', '#,##0', '#,##0'],
        },
      ],
      colWidthTracker: widthTracker,
    });

    cursorRow += 1;
    addSectionTitle(
      catWs,
      cursorRow,
      28,
      `ตารางที่ 3: ตาราง Matrix พนักงาน × ชั่วโมง (${cat.label})`,
      palette.badgeBg,
      palette.badgeText,
      palette.bannerBg
    );
    cursorRow += 1;

    if (catRecords.length > 0) {
      cursorRow = renderMatrixExcelTable(
        catWs,
        allocator,
        'CatMatrix',
        cursorRow,
        catRecords,
        widthTracker
      );
    } else {
      cursorRow = addStyledExcelTable(catWs, {
        allocator,
        tableNamePrefix: 'CatEmpty',
        startRow: cursorRow,
        headers: ['หมายเหตุ'],
        rows: [['ไม่มีข้อมูลพนักงานในกลุ่มงานนี้']],
        theme: 'TableStyleMedium1',
        colWidthTracker: widthTracker,
      });
    }

    if (hasDashboard) {
      addBackToDashboardRow(catWs, cursorRow + 1, dashboardSheetName);
    }

    catWs.views = [{ state: 'frozen', ySplit: 1 }];
    applyTrackedColumnWidths(catWs, widthTracker, 10, 44);
  }

  const stamp = new Date().toISOString().slice(0, 10);
  await downloadWorkbookBuffer(wb, `${filenamePrefix}-${stamp}.xlsx`);
}

export function formatDurationThai(ms: number): string {
  if (ms <= 0) return '0 นาที';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours} ชม. ${mins} นาที`;
  }
  if (mins > 0) {
    return `${mins} นาที ${secs} วิ`;
  }
  return `${secs} วินาที`;
}

export function formatTimeOnly(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatFullDateTime(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  const yr = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${day}/${mon}/${yr} ${hh}:${mm}:${ss}`;
}
