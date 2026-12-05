import ExcelJS from 'exceljs';
import { WaveSummary } from '../types/rp20';
import {
  BottleneckSeverity,
  GanttDashboardMetrics,
  ReplenishVsPickingWave,
  ResolvedPickingWave,
} from '../types/gantt';
import { formatDurationThai, formatFullDateTime, formatTimeOnly } from './analytics';
import {
  EXCEL_COLORS,
  ExcelTableIdAllocator,
  addSectionTitle,
  addSheetBanner,
  addStyledExcelTable,
  applyTrackedColumnWidths,
  downloadWorkbookBuffer,
  solidFill,
} from './excelExport';

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateDisplay(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const y = d.getFullYear();
  return `${day}/${m}/${y}`;
}

function classifyWaveBottleneck(params: {
  hasReplenish: boolean;
  hasPicking: boolean;
  replenishDurationMs: number;
  pickingDurationMs: number;
  replenishCases: number;
  pickingCases: number;
  replenishRatePerHour: number;
  pickingRatePerHour: number;
  replenishEnd: Date | null;
  pickingEnd: Date | null;
  startLeadMs: number | null;
  handoffGapMs: number | null;
  overlapMs: number;
  overlapPercentOfPicking: number;
  cycleRatio: number | null;
}): {
  severity: BottleneckSeverity;
  bottleneckLabel: string;
  bottleneckDetail: string;
} {
  if (!params.hasReplenish && params.hasPicking) {
    return {
      severity: 'missing_replenish',
      bottleneckLabel: 'ไม่มีข้อมูลงานเติม (RP20)',
      bottleneckDetail:
        'พบ Wave นี้ในไฟล์งานจัด แต่ยังไม่พบข้อมูลงานเติมในช่วงกลุ่มงานที่เลือก',
    };
  }

  if (params.hasReplenish && !params.hasPicking) {
    return {
      severity: 'missing_picking',
      bottleneckLabel: 'รอข้อมูลงานจัด (Picking)',
      bottleneckDetail:
        'พบ Wave นี้ในฝั่งงานเติมแล้ว กรุณานำเข้าไฟล์งานจัดที่มี Wave.No นี้เพื่อเปรียบเทียบ',
    };
  }

  const {
    startLeadMs,
    handoffGapMs,
    overlapMs,
    overlapPercentOfPicking,
    cycleRatio,
    replenishEnd,
    pickingEnd,
    replenishRatePerHour,
    pickingRatePerHour,
    pickingCases,
    replenishCases,
  } = params;

  // Priority: If replenishment finishes cleanly before picking starts, mark healthy green
  if (handoffGapMs !== null && handoffGapMs >= 0) {
    return {
      severity: 'healthy',
      bottleneckLabel: 'เติมจบก่อนจัด (ปกติ)',
      bottleneckDetail:
        handoffGapMs > 60_000
          ? `งานเติมจบก่อนเริ่มจัด ${formatDurationThai(handoffGapMs)}`
          : 'งานเติมจบพอดีก่อนเริ่มงานจัด ส่งต่องานได้ทันที',
    };
  }

  if (startLeadMs !== null && startLeadMs < -60_000) {
    const earlyMins = Math.round(Math.abs(startLeadMs) / 60_000);
    return {
      severity: 'critical',
      bottleneckLabel: 'งานจัดเริ่มก่อนงานเติม',
      bottleneckDetail: `งานจัดเริ่มก่อนงานเติม ${earlyMins} นาที เสี่ยงสต็อกจุด Pick ยังไม่พร้อม`,
    };
  }

  if (
    replenishEnd &&
    pickingEnd &&
    pickingEnd.getTime() < replenishEnd.getTime() - 60_000
  ) {
    const tailMins = Math.round(
      (replenishEnd.getTime() - pickingEnd.getTime()) / 60_000
    );
    return {
      severity: 'critical',
      bottleneckLabel: 'งานเติมจบช้ากว่างานจัด',
      bottleneckDetail: `งานเติมจบหลังงานจัด ${tailMins} นาที (งานจัดอาจต้องรอสินค้าเติม)`,
    };
  }

  if (overlapPercentOfPicking >= 55 && overlapMs > 60_000) {
    return {
      severity: 'critical',
      bottleneckLabel: `ซ้อนทับสูง ${overlapPercentOfPicking.toFixed(0)}%`,
      bottleneckDetail: `งานจัดวิ่งชนงานเติม ${formatDurationThai(overlapMs)} (${overlapPercentOfPicking.toFixed(0)}% ของเวลางานจัด)`,
    };
  }

  if (overlapPercentOfPicking >= 25 && overlapMs > 60_000) {
    return {
      severity: 'warning',
      bottleneckLabel: `ซ้อนทับ ${overlapPercentOfPicking.toFixed(0)}%`,
      bottleneckDetail: `มีช่วงเวลาทำพร้อมกัน ${formatDurationThai(overlapMs)} ควรเร่งเปิดงานเติมล่วงหน้า`,
    };
  }

  if (cycleRatio !== null && cycleRatio >= 1.5 && params.replenishDurationMs > 300_000) {
    return {
      severity: 'warning',
      bottleneckLabel: `รอบเติมช้ากว่าจัด ${cycleRatio.toFixed(1)}x`,
      bottleneckDetail: `Cycle Time งานเติมนานกว่างานจัด ${cycleRatio.toFixed(1)} เท่า`,
    };
  }

  if (
    pickingRatePerHour > replenishRatePerHour * 1.65 &&
    pickingCases > replenishCases &&
    pickingCases > 0
  ) {
    return {
      severity: 'warning',
      bottleneckLabel: 'อัตราจัดเร็วกว่าเติม',
      bottleneckDetail: `ความเร็วจัด ${pickingRatePerHour.toFixed(0)} vs เติม ${replenishRatePerHour.toFixed(0)} Cases/ชม.`,
    };
  }

  return {
    severity: 'healthy',
    bottleneckLabel: 'ไหลลื่นปกติ',
    bottleneckDetail: `ซ้อนทับเล็กน้อย ${overlapPercentOfPicking.toFixed(0)}% ไม่กระทบจังหวะงานจัด`,
  };
}

export function buildReplenishVsPickingWaves(
  rp20Waves: WaveSummary[],
  pickingWaves: ResolvedPickingWave[]
): ReplenishVsPickingWave[] {
  const rp20Map = new Map<string, WaveSummary>();
  for (const w of rp20Waves) {
    const key = w.waveNo.trim().toLowerCase();
    if (!key) continue;
    rp20Map.set(key, w);
  }

  // Group Picking entries by (Wave.No, DateKey) so multi-day Picking files never collapse different days
  const pickingGrouped = new Map<
    string,
    {
      waveKey: string;
      waveNo: string;
      startTime: Date;
      endTime: Date;
      cases: number;
      sheetNames: Set<string>;
      dateKey: string;
      dateDisplay: string;
      dateSource: ResolvedPickingWave['dateSource'];
    }
  >();

  for (const p of pickingWaves) {
    const waveKey = p.waveNo.trim().toLowerCase();
    if (!waveKey) continue;
    const groupKey = `${waveKey}@@${p.dateKey}`;
    const cur = pickingGrouped.get(groupKey);
    if (!cur) {
      pickingGrouped.set(groupKey, {
        waveKey,
        waveNo: p.waveNo,
        startTime: p.startTime,
        endTime: p.endTime,
        cases: p.cases,
        sheetNames: new Set([p.sheetName]),
        dateKey: p.dateKey,
        dateDisplay: p.dateDisplay,
        dateSource: p.dateSource,
      });
    } else {
      if (p.startTime.getTime() < cur.startTime.getTime()) {
        cur.startTime = p.startTime;
      }
      if (p.endTime.getTime() > cur.endTime.getTime()) {
        cur.endTime = p.endTime;
      }
      cur.cases += p.cases;
      cur.sheetNames.add(p.sheetName);
    }
  }

  const matchedRp20Keys = new Set<string>();
  const result: ReplenishVsPickingWave[] = [];

  const createComparisonRow = (
    key: string,
    rp: WaveSummary | null,
    pk: {
      waveKey: string;
      waveNo: string;
      startTime: Date;
      endTime: Date;
      cases: number;
      sheetNames: Set<string>;
      dateKey: string;
      dateDisplay: string;
      dateSource: ResolvedPickingWave['dateSource'];
    } | null
  ): ReplenishVsPickingWave => {
    const waveNo = rp?.waveNo || pk!.waveNo;
    const hasReplenish = Boolean(rp);
    const hasPicking = Boolean(pk);

    const replenishStart = rp ? rp.startTime : null;
    const replenishEnd = rp ? rp.endTime : null;
    const replenishDurationMs = rp ? rp.durationMs : 0;
    const replenishCases = rp ? rp.taskCount : 0;
    const replenishUsers = rp ? rp.userCount : 0;
    const replenishRatePerHour = rp ? rp.avgPerHour : 0;

    const pickingStart = pk ? pk.startTime : null;
    const pickingEnd = pk ? pk.endTime : null;
    const pickingDurationMs = pk
      ? Math.max(0, pk.endTime.getTime() - pk.startTime.getTime())
      : 0;
    const pickingCases = pk ? pk.cases : 0;
    const pkEffHours =
      pickingDurationMs > 60_000
        ? pickingDurationMs / 3_600_000
        : pickingCases > 0
        ? 1 / 60
        : 0;
    const pickingRatePerHour = pk
      ? pkEffHours > 0
        ? pickingCases / pkEffHours
        : pickingCases
      : 0;
    const pickingSheetName = pk ? Array.from(pk.sheetNames).join(', ') : null;

    const combinedStart =
      replenishStart && pickingStart
        ? replenishStart.getTime() <= pickingStart.getTime()
          ? replenishStart
          : pickingStart
        : replenishStart || pickingStart!;

    const combinedEnd =
      replenishEnd && pickingEnd
        ? replenishEnd.getTime() >= pickingEnd.getTime()
          ? replenishEnd
          : pickingEnd
        : replenishEnd || pickingEnd!;

    const endToEndCycleMs = Math.max(
      0,
      combinedEnd.getTime() - combinedStart.getTime()
    );

    let startLeadMs: number | null = null;
    let handoffGapMs: number | null = null;
    let overlapMs = 0;
    let overlapPercentOfPicking = 0;
    let cycleRatio: number | null = null;

    if (replenishStart && replenishEnd && pickingStart && pickingEnd) {
      startLeadMs = pickingStart.getTime() - replenishStart.getTime();
      handoffGapMs = pickingStart.getTime() - replenishEnd.getTime();
      const overlapStart = Math.max(
        replenishStart.getTime(),
        pickingStart.getTime()
      );
      const overlapEnd = Math.min(
        replenishEnd.getTime(),
        pickingEnd.getTime()
      );
      overlapMs = Math.max(0, overlapEnd - overlapStart);
      overlapPercentOfPicking =
        pickingDurationMs > 0
          ? Math.min(100, (overlapMs / pickingDurationMs) * 100)
          : overlapMs > 0
          ? 100
          : 0;
      if (pickingDurationMs > 0 && replenishDurationMs > 0) {
        cycleRatio = replenishDurationMs / pickingDurationMs;
      }
    }

    const { severity, bottleneckLabel, bottleneckDetail } =
      classifyWaveBottleneck({
        hasReplenish,
        hasPicking,
        replenishDurationMs,
        pickingDurationMs,
        replenishCases,
        pickingCases,
        replenishRatePerHour,
        pickingRatePerHour,
        replenishEnd,
        pickingEnd,
        startLeadMs,
        handoffGapMs,
        overlapMs,
        overlapPercentOfPicking,
        cycleRatio,
      });

    const primaryAnchorDate = pickingStart || replenishStart!;
    const dateKey = pk ? pk.dateKey : formatDateKey(primaryAnchorDate);
    const dateDisplay = pk ? pk.dateDisplay : formatDateDisplay(primaryAnchorDate);

    return {
      key,
      waveNo,
      dateKey,
      dateDisplay,
      hasReplenish,
      replenishStart,
      replenishEnd,
      replenishDurationMs,
      replenishCases,
      replenishUsers,
      replenishRatePerHour,
      hasPicking,
      pickingStart,
      pickingEnd,
      pickingDurationMs,
      pickingCases,
      pickingRatePerHour,
      pickingSheetName,
      pickingDateSource: pk ? pk.dateSource : null,
      combinedStart,
      combinedEnd,
      endToEndCycleMs,
      startLeadMs,
      handoffGapMs,
      overlapMs,
      overlapPercentOfPicking,
      cycleRatio,
      severity,
      bottleneckLabel,
      bottleneckDetail,
    };
  };

  for (const [groupKey, pk] of pickingGrouped.entries()) {
    const rp = rp20Map.get(pk.waveKey) || null;
    if (rp) {
      matchedRp20Keys.add(pk.waveKey);
    }
    result.push(createComparisonRow(groupKey, rp, pk));
  }

  for (const [waveKey, rp] of rp20Map.entries()) {
    if (matchedRp20Keys.has(waveKey)) continue;
    const anchorDateKey = formatDateKey(rp.startTime);
    result.push(createComparisonRow(`${waveKey}@@${anchorDateKey}`, rp, null));
  }

  return result.sort(
    (a, b) => a.combinedStart.getTime() - b.combinedStart.getTime()
  );
}

export function computeGanttMetrics(
  waves: ReplenishVsPickingWave[]
): GanttDashboardMetrics {
  const matched = waves.filter((w) => w.hasReplenish && w.hasPicking);
  const onlyReplenish = waves.filter((w) => w.hasReplenish && !w.hasPicking);
  const onlyPicking = waves.filter((w) => !w.hasReplenish && w.hasPicking);

  const critical = matched.filter((w) => w.severity === 'critical');
  const warning = matched.filter((w) => w.severity === 'warning');
  const healthy = matched.filter((w) => w.severity === 'healthy');

  const withRepl = waves.filter((w) => w.hasReplenish);
  const withPick = waves.filter((w) => w.hasPicking);

  const totalReplenishCases = withRepl.reduce(
    (s, w) => s + w.replenishCases,
    0
  );
  const totalPickingCases = withPick.reduce((s, w) => s + w.pickingCases, 0);

  const avgReplenishCycleMs =
    withRepl.length > 0
      ? withRepl.reduce((s, w) => s + w.replenishDurationMs, 0) / withRepl.length
      : 0;
  const avgPickingCycleMs =
    withPick.length > 0
      ? withPick.reduce((s, w) => s + w.pickingDurationMs, 0) / withPick.length
      : 0;
  const avgEndToEndCycleMs =
    matched.length > 0
      ? matched.reduce((s, w) => s + w.endToEndCycleMs, 0) / matched.length
      : 0;
  const avgOverlapMs =
    matched.length > 0
      ? matched.reduce((s, w) => s + w.overlapMs, 0) / matched.length
      : 0;

  const severityScore: Record<BottleneckSeverity, number> = {
    critical: 3,
    warning: 2,
    missing_replenish: 1,
    missing_picking: 1,
    healthy: 0,
  };
  const topBottleneckWave =
    [...matched]
      .filter((w) => w.severity === 'critical' || w.severity === 'warning')
      .sort(
        (a, b) =>
          severityScore[b.severity] - severityScore[a.severity] ||
          b.overlapPercentOfPicking - a.overlapPercentOfPicking ||
          b.overlapMs - a.overlapMs
      )[0] || null;

  return {
    totalWaves: waves.length,
    matchedWaves: matched.length,
    onlyReplenishWaves: onlyReplenish.length,
    onlyPickingWaves: onlyPicking.length,
    criticalCount: critical.length,
    warningCount: warning.length,
    healthyCount: healthy.length,
    totalReplenishCases,
    totalPickingCases,
    avgReplenishCycleMs,
    avgPickingCycleMs,
    avgEndToEndCycleMs,
    avgOverlapMs,
    topBottleneckWave,
  };
}

export interface GanttExcelExportOptions {
  categoryLabel?: string;
  dateLabel?: string;
}

const GANTT_EXCEL_COLORS = {
  replenishBar: 'FF0D9488', // Teal 600
  pickingBar: 'FF7C3AED', // Violet 600
  criticalRedBg: 'FFFECDD3', // Soft light-red (Rose 200)
  criticalRedSoft: 'FFFFE4E6', // Soft light-red (Rose 100)
  criticalRedBorder: 'FFE11D48', // Rose 600
  criticalText: 'FFB91C1C', // Red 700
  healthyGreenBg: 'FFD1FAE5', // Emerald 100
  healthyGreenText: 'FF065F46', // Emerald 800
  warningAmberBg: 'FFFEF3C7', // Amber 100
  warningAmberText: 'FF92400E', // Amber 800
  dayBandBg: 'FFFFFBEB', // Amber 50
  nightBandBg: 'FFEEF2FF', // Indigo 50
} as const;

function sanitizeExcelSheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned = rawName.replace(/[\\/?*\[\]:]/g, '-').trim() || 'Sheet';
  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter++})`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function formatCompactHM(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface DaySummaryRow {
  dateKey: string;
  dateDisplay: string;
  sheetName: string;
  waves: ReplenishVsPickingWave[];
  metrics: GanttDashboardMetrics;
}

interface TimeSlotDef {
  startTs: number;
  endTs: number;
  label: string;
  shift: 'day' | 'night';
  shiftHeaderLabel: string;
}

function buildDailyTimeSlots(dayWaves: ReplenishVsPickingWave[]): {
  slots: TimeSlotDef[];
  slotMs: number;
} {
  let minTs = Infinity;
  let maxTs = -Infinity;
  for (const w of dayWaves) {
    if (w.combinedStart.getTime() < minTs) minTs = w.combinedStart.getTime();
    if (w.combinedEnd.getTime() > maxTs) maxTs = w.combinedEnd.getTime();
  }

  if (!Number.isFinite(minTs) || !Number.isFinite(maxTs)) {
    const now = new Date();
    minTs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0).getTime();
    maxTs = minTs + 16 * 3_600_000;
  }

  const startHourDate = new Date(minTs);
  startHourDate.setMinutes(0, 0, 0);
  const snappedMin = startHourDate.getTime();

  const endHourDate = new Date(maxTs);
  if (
    endHourDate.getMinutes() > 0 ||
    endHourDate.getSeconds() > 0 ||
    endHourDate.getMilliseconds() > 0
  ) {
    endHourDate.setHours(endHourDate.getHours() + 1, 0, 0, 0);
  } else {
    endHourDate.setMinutes(0, 0, 0);
  }
  const snappedMax = Math.max(snappedMin + 2 * 3_600_000, endHourDate.getTime());

  const totalHours = (snappedMax - snappedMin) / 3_600_000;
  let slotMs = 30 * 60_000;
  if (totalHours > 28 && totalHours <= 56) {
    slotMs = 60 * 60_000;
  } else if (totalHours > 56) {
    const hoursPerSlot = Math.ceil(totalHours / 52);
    slotMs = hoursPerSlot * 3_600_000;
  }

  const slots: TimeSlotDef[] = [];
  for (let ts = snappedMin; ts < snappedMax; ts += slotMs) {
    const d = new Date(ts);
    const h = d.getHours();
    const shift: 'day' | 'night' = h >= 5 && h < 17 ? 'day' : 'night';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const shiftTitle = shift === 'day' ? 'กะเช้า (05:00–17:00)' : 'กะดึก (17:00–05:00)';
    slots.push({
      startTs: ts,
      endTs: ts + slotMs,
      label: formatCompactHM(d),
      shift,
      shiftHeaderLabel: `${shiftTitle} · ${dd}/${mm}`,
    });
  }

  return { slots, slotMs };
}

function addDailyGanttWorksheet(
  wb: ExcelJS.Workbook,
  allocator: ExcelTableIdAllocator,
  day: DaySummaryRow,
  categoryLabel: string
): void {
  const ws = wb.addWorksheet(day.sheetName, {
    properties: {
      tabColor: {
        argb:
          day.metrics.criticalCount > 0
            ? GANTT_EXCEL_COLORS.criticalRedBorder
            : day.metrics.warningCount > 0
            ? EXCEL_COLORS.amber600
            : EXCEL_COLORS.teal600,
      },
    },
  });

  const sortedWaves = [...day.waves].sort(
    (a, b) => a.combinedStart.getTime() - b.combinedStart.getTime()
  );
  const { slots } = buildDailyTimeSlots(sortedWaves);
  const LEFT_COLS = 6; // A..F
  const totalCols = Math.max(14, LEFT_COLS + slots.length);
  const lastTimelineCol = LEFT_COLS + slots.length;
  const fixedWidths = new Map<number, number>([
    [1, 20],
    [2, 16],
    [3, 15],
    [4, 14],
    [5, 13],
    [6, 25],
  ]);
  for (let c = LEFT_COLS + 1; c <= lastTimelineCol; c++) {
    fixedWidths.set(c, 5.8);
  }
  const widthTracker = new Map<number, number>();

  // Row 1: Top Banner with ← กลับหน้า Dashboard hyperlink
  addSheetBanner(
    ws,
    1,
    totalCols,
    `Gantt Timeline ประจำวันที่ ${day.dateDisplay} · งานเติม (${categoryLabel}) vs งานจัด (Picking)`,
    EXCEL_COLORS.navy900,
    'Dashboard',
    `คอขวดรุนแรง ${day.metrics.criticalCount} | ปกติ ${day.metrics.healthyCount}`
  );

  // Row 2: Spacer
  ws.getRow(2).height = 8;

  // Row 3: Daily KPI & Legend section header
  addSectionTitle(
    ws,
    3,
    totalCols,
    `สรุปประจำวันที่ ${day.dateDisplay} และสัญลักษณ์สี Gantt Timeline`,
    EXCEL_COLORS.teal50,
    EXCEL_COLORS.teal800,
    EXCEL_COLORS.teal600
  );

  // Row 4: Daily KPI Summary + Color Legend
  const row4 = ws.getRow(4);
  row4.height = 24;
  const summaryCells: { col: number; text: string; bg: string; fg: string; bold?: boolean }[] = [
    {
      col: 1,
      text: `เวฟ: ${day.metrics.matchedWaves}/${day.metrics.totalWaves}`,
      bg: EXCEL_COLORS.slate100,
      fg: EXCEL_COLORS.navy900,
      bold: true,
    },
    {
      col: 2,
      text: `เติม: ${day.metrics.totalReplenishCases.toLocaleString()}`,
      bg: EXCEL_COLORS.teal50,
      fg: EXCEL_COLORS.teal800,
      bold: true,
    },
    {
      col: 3,
      text: `จัด: ${day.metrics.totalPickingCases.toLocaleString()}`,
      bg: EXCEL_COLORS.violet50,
      fg: EXCEL_COLORS.violet700,
      bold: true,
    },
    {
      col: 4,
      text: `Avg เติม: ${day.metrics.avgReplenishCycleMs > 0 ? formatDurationThai(day.metrics.avgReplenishCycleMs) : '—'}`,
      bg: EXCEL_COLORS.slate50,
      fg: EXCEL_COLORS.slate800,
    },
    {
      col: 5,
      text: `Avg จัด: ${day.metrics.avgPickingCycleMs > 0 ? formatDurationThai(day.metrics.avgPickingCycleMs) : '—'}`,
      bg: EXCEL_COLORS.slate50,
      fg: EXCEL_COLORS.slate800,
    },
    {
      col: 6,
      text: `คอขวด: ${day.metrics.criticalCount} รุนแรง / ${day.metrics.warningCount} เฝ้าระวัง`,
      bg:
        day.metrics.criticalCount > 0
          ? GANTT_EXCEL_COLORS.criticalRedSoft
          : GANTT_EXCEL_COLORS.healthyGreenBg,
      fg:
        day.metrics.criticalCount > 0
          ? GANTT_EXCEL_COLORS.criticalText
          : GANTT_EXCEL_COLORS.healthyGreenText,
      bold: true,
    },
  ];
  for (const sc of summaryCells) {
    const cell = ws.getCell(4, sc.col);
    cell.value = sc.text;
    cell.fill = solidFill(sc.bg);
    cell.font = {
      name: 'Segoe UI',
      size: 9.5,
      bold: Boolean(sc.bold),
      color: { argb: sc.fg },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      bottom: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
    };
  }

  // Visual Legend right above Timeline columns (Cols G..)
  if (lastTimelineCol >= 14) {
    const legendBlocks = [
      { label: 'งานเติม (Replenish)', bg: GANTT_EXCEL_COLORS.replenishBar, fg: EXCEL_COLORS.white },
      { label: 'งานจัด (Picking)', bg: GANTT_EXCEL_COLORS.pickingBar, fg: EXCEL_COLORS.white },
      {
        label: 'คอขวดรุนแรง (จบเติม ↔ เริ่มจัด)',
        bg: GANTT_EXCEL_COLORS.criticalRedBg,
        fg: GANTT_EXCEL_COLORS.criticalText,
      },
      {
        label: 'เติมจบก่อนจัด (ปกติ)',
        bg: GANTT_EXCEL_COLORS.healthyGreenBg,
        fg: GANTT_EXCEL_COLORS.healthyGreenText,
      },
    ];
    let cCursor = LEFT_COLS + 1;
    for (const lb of legendBlocks) {
      const span = Math.min(4, lastTimelineCol - cCursor + 1);
      if (span <= 0) break;
      if (span > 1) {
        ws.mergeCells(4, cCursor, 4, cCursor + span - 1);
      }
      for (let c = cCursor; c < cCursor + span; c++) {
        const cell = ws.getCell(4, c);
        cell.fill = solidFill(lb.bg);
        cell.border = {
          top: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
          bottom: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
          left: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
          right: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
        };
      }
      const firstCell = ws.getCell(4, cCursor);
      firstCell.value = lb.label;
      firstCell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: lb.fg } };
      firstCell.alignment = { vertical: 'middle', horizontal: 'center' };
      cCursor += span;
    }
  }

  // Row 5: Spacer
  ws.getRow(5).height = 8;

  // Row 6: Gantt Section Header
  addSectionTitle(
    ws,
    6,
    totalCols,
    `Gantt Timeline เปรียบเทียบงานเติม และ งานจัด — วันที่ ${day.dateDisplay}`,
    EXCEL_COLORS.indigo50,
    EXCEL_COLORS.indigo800,
    EXCEL_COLORS.indigo600
  );

  // Row 7: Shift Header Group
  const shiftHeaderRow = 7;
  ws.getRow(shiftHeaderRow).height = 20;
  ws.mergeCells(shiftHeaderRow, 1, shiftHeaderRow, LEFT_COLS);
  for (let c = 1; c <= LEFT_COLS; c++) {
    const cell = ws.getCell(shiftHeaderRow, c);
    cell.fill = solidFill(EXCEL_COLORS.slate800);
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      bottom: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      left: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      right: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
    };
  }
  const leftBannerCell = ws.getCell(shiftHeaderRow, 1);
  leftBannerCell.value = 'ข้อมูล Wave No. และ Cycle Time';
  leftBannerCell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.white } };
  leftBannerCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // Merge contiguous shift blocks in Row 7
  let sIdx = 0;
  while (sIdx < slots.length) {
    const firstSlot = slots[sIdx];
    let endIdx = sIdx;
    while (
      endIdx + 1 < slots.length &&
      slots[endIdx + 1].shiftHeaderLabel === firstSlot.shiftHeaderLabel
    ) {
      endIdx++;
    }
    const startCol = LEFT_COLS + 1 + sIdx;
    const endCol = LEFT_COLS + 1 + endIdx;
    if (endCol > startCol) {
      ws.mergeCells(shiftHeaderRow, startCol, shiftHeaderRow, endCol);
    }
    const isDay = firstSlot.shift === 'day';
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getCell(shiftHeaderRow, c);
      cell.fill = solidFill(isDay ? EXCEL_COLORS.amber100 : EXCEL_COLORS.indigo100);
      cell.border = {
        top: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
        bottom: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
        left: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } },
      };
    }
    const labelCell = ws.getCell(shiftHeaderRow, startCol);
    labelCell.value = firstSlot.shiftHeaderLabel;
    labelCell.font = {
      name: 'Segoe UI',
      size: 9,
      bold: true,
      color: { argb: isDay ? EXCEL_COLORS.amber800 : EXCEL_COLORS.indigo800 },
    };
    labelCell.alignment = { vertical: 'middle', horizontal: 'center' };
    sIdx = endIdx + 1;
  }

  // Row 8: Column headers + Time slots (HH:mm)
  const timeHeaderRow = 8;
  ws.getRow(timeHeaderRow).height = 22;
  const leftHeaders = [
    'Wave No.',
    'ประเภทงาน',
    'เวลาเริ่ม–จบ',
    'Cycle Time',
    'Cases / TASK',
    'สถานะจุดคอขวด',
  ];
  for (let c = 1; c <= LEFT_COLS; c++) {
    const cell = ws.getCell(timeHeaderRow, c);
    cell.value = leftHeaders[c - 1];
    cell.fill = solidFill(EXCEL_COLORS.navy900);
    cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      bottom: { style: 'medium', color: { argb: EXCEL_COLORS.slate600 } },
      left: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      right: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
    };
  }
  for (let i = 0; i < slots.length; i++) {
    const colNum = LEFT_COLS + 1 + i;
    const slot = slots[i];
    const cell = ws.getCell(timeHeaderRow, colNum);
    cell.value = slot.label;
    cell.fill = solidFill(EXCEL_COLORS.slate800);
    cell.font = { name: 'Consolas', size: 8.5, bold: true, color: { argb: EXCEL_COLORS.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      bottom: { style: 'medium', color: { argb: EXCEL_COLORS.slate600 } },
      left: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
      right: { style: 'thin', color: { argb: EXCEL_COLORS.slate700 } },
    };
  }

  // Gantt Wave Rows (3 rows per Wave: Row0=งานเติม, Row1=งานจัด, Row2=แถบแสดงโซนคอขวด/ส่งต่อ)
  let ganttRow = timeHeaderRow + 1;
  for (const w of sortedWaves) {
    const rowRepl = ganttRow;
    const rowPick = ganttRow + 1;
    const rowZone = ganttRow + 2;

    ws.getRow(rowRepl).height = 18;
    ws.getRow(rowPick).height = 18;
    ws.getRow(rowZone).height = 11;

    const isHealthy = w.severity === 'healthy';
    const isCritical = w.severity === 'critical';
    const isWarning = w.severity === 'warning';

    const statusFill = isHealthy
      ? GANTT_EXCEL_COLORS.healthyGreenBg
      : isCritical
      ? GANTT_EXCEL_COLORS.criticalRedSoft
      : isWarning
      ? GANTT_EXCEL_COLORS.warningAmberBg
      : EXCEL_COLORS.slate100;
    const statusText = isHealthy
      ? GANTT_EXCEL_COLORS.healthyGreenText
      : isCritical
      ? GANTT_EXCEL_COLORS.criticalText
      : isWarning
      ? GANTT_EXCEL_COLORS.warningAmberText
      : EXCEL_COLORS.slate700;

    // Col A: Wave No. (merged across 3 rows of wave)
    ws.mergeCells(rowRepl, 1, rowZone, 1);
    for (let r = rowRepl; r <= rowZone; r++) {
      const cA = ws.getCell(r, 1);
      cA.fill = solidFill(isHealthy ? GANTT_EXCEL_COLORS.healthyGreenBg : EXCEL_COLORS.white);
      cA.border = {
        top: r === rowRepl ? { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } } : undefined,
        bottom: r === rowZone ? { style: 'medium', color: { argb: EXCEL_COLORS.slate400 } } : undefined,
        left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      };
    }
    const waveCell = ws.getCell(rowRepl, 1);
    waveCell.value = w.waveNo;
    waveCell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      color: { argb: isHealthy ? GANTT_EXCEL_COLORS.healthyGreenText : EXCEL_COLORS.navy900 },
    };
    waveCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Col F: Status (merged across 3 rows of wave)
    ws.mergeCells(rowRepl, 6, rowZone, 6);
    for (let r = rowRepl; r <= rowZone; r++) {
      const cF = ws.getCell(r, 6);
      cF.fill = solidFill(statusFill);
      cF.border = {
        top: r === rowRepl ? { style: 'thin', color: { argb: EXCEL_COLORS.borderMedium } } : undefined,
        bottom: r === rowZone ? { style: 'medium', color: { argb: EXCEL_COLORS.slate400 } } : undefined,
        left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'medium', color: { argb: EXCEL_COLORS.slate400 } },
      };
    }
    const statusCell = ws.getCell(rowRepl, 6);
    statusCell.value = w.bottleneckLabel;
    statusCell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: statusText } };
    statusCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    // Row0 (งานเติม) left cols B..E
    const replTimeStr =
      w.replenishStart && w.replenishEnd
        ? `${formatCompactHM(w.replenishStart)}–${formatCompactHM(w.replenishEnd)}`
        : '—';
    const replVals: (string | number)[] = [
      'งานเติม (RP20)',
      replTimeStr,
      w.hasReplenish ? formatDurationThai(w.replenishDurationMs) : '—',
      w.replenishCases,
    ];
    for (let idx = 0; idx < 4; idx++) {
      const col = 2 + idx;
      const cell = ws.getCell(rowRepl, col);
      cell.value = replVals[idx];
      cell.fill = solidFill(EXCEL_COLORS.teal50);
      cell.font = {
        name: 'Segoe UI',
        size: 9,
        bold: idx === 0 || idx === 3,
        color: { argb: EXCEL_COLORS.teal800 },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: idx === 3 ? 'right' : 'center',
      };
      if (idx === 3) cell.numFmt = '#,##0';
      cell.border = {
        top: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
        bottom: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      };
    }

    // Row1 (งานจัด) left cols B..E
    const pickTimeStr =
      w.pickingStart && w.pickingEnd
        ? `${formatCompactHM(w.pickingStart)}–${formatCompactHM(w.pickingEnd)}`
        : '—';
    const pickVals: (string | number)[] = [
      'งานจัด (Picking)',
      pickTimeStr,
      w.hasPicking ? formatDurationThai(w.pickingDurationMs) : '—',
      w.pickingCases,
    ];
    for (let idx = 0; idx < 4; idx++) {
      const col = 2 + idx;
      const cell = ws.getCell(rowPick, col);
      cell.value = pickVals[idx];
      cell.fill = solidFill(EXCEL_COLORS.violet50);
      cell.font = {
        name: 'Segoe UI',
        size: 9,
        bold: idx === 0 || idx === 3,
        color: { argb: EXCEL_COLORS.violet700 },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: idx === 3 ? 'right' : 'center',
      };
      if (idx === 3) cell.numFmt = '#,##0';
      cell.border = {
        top: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        bottom: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      };
    }

    // Row2 (โซนคอขวด / ช่วงส่งต่อ) left cols B..E
    ws.mergeCells(rowZone, 2, rowZone, 5);
    for (let col = 2; col <= 5; col++) {
      const cell = ws.getCell(rowZone, col);
      cell.fill = solidFill(
        isCritical
          ? GANTT_EXCEL_COLORS.criticalRedSoft
          : isHealthy
          ? EXCEL_COLORS.emerald50
          : EXCEL_COLORS.slate50
      );
      cell.border = {
        bottom: { style: 'medium', color: { argb: EXCEL_COLORS.slate400 } },
        left: col === 2 ? { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } } : undefined,
        right: col === 5 ? { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } } : undefined,
      };
    }
    const zoneLabelCell = ws.getCell(rowZone, 2);
    zoneLabelCell.value = isCritical
      ? `จุดคอขวดรุนแรง (เริ่มจัด ${w.pickingStart ? formatCompactHM(w.pickingStart) : '—'} ↔ จบเติม ${w.replenishEnd ? formatCompactHM(w.replenishEnd) : '—'})`
      : w.bottleneckDetail;
    zoneLabelCell.font = {
      name: 'Segoe UI',
      size: 8,
      italic: !isCritical,
      bold: isCritical,
      color: { argb: isCritical ? GANTT_EXCEL_COLORS.criticalText : EXCEL_COLORS.slate600 },
    };
    zoneLabelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Critical Red Zone Bounds (between เวลาจบของเติม and เวลาเริ่มของจัด)
    const hasRedBounds = isCritical && Boolean(w.replenishEnd && w.pickingStart);
    const redMinTs = hasRedBounds
      ? Math.min(w.replenishEnd!.getTime(), w.pickingStart!.getTime())
      : 0;
    const redMaxTs = hasRedBounds
      ? Math.max(w.replenishEnd!.getTime(), w.pickingStart!.getTime())
      : 0;

    // Healthy handoff buffer bounds (between เวลาจบเติม and เวลาเริ่มจัด)
    const hasHealthyGap =
      isHealthy &&
      Boolean(w.replenishEnd && w.pickingStart) &&
      w.pickingStart!.getTime() > w.replenishEnd!.getTime();

    // Paint Timeline Cells across all slots
    for (let i = 0; i < slots.length; i++) {
      const col = LEFT_COLS + 1 + i;
      const slot = slots[i];
      const baseShiftBg =
        slot.shift === 'day'
          ? GANTT_EXCEL_COLORS.dayBandBg
          : GANTT_EXCEL_COLORS.nightBandBg;

      const inRepl =
        w.replenishStart !== null &&
        w.replenishEnd !== null &&
        w.replenishStart.getTime() < slot.endTs &&
        w.replenishEnd.getTime() >= slot.startTs;

      const inPick =
        w.pickingStart !== null &&
        w.pickingEnd !== null &&
        w.pickingStart.getTime() < slot.endTs &&
        w.pickingEnd.getTime() >= slot.startTs;

      const inCriticalZone =
        hasRedBounds &&
        (redMaxTs === redMinTs
          ? redMinTs >= slot.startTs && redMinTs < slot.endTs
          : redMinTs < slot.endTs && redMaxTs >= slot.startTs);

      const inHealthyBuffer =
        hasHealthyGap &&
        w.replenishEnd!.getTime() < slot.endTs &&
        w.pickingStart!.getTime() >= slot.startTs;

      // Row 0: Replenish bar cell
      const cRepl = ws.getCell(rowRepl, col);
      cRepl.fill = solidFill(
        inRepl
          ? GANTT_EXCEL_COLORS.replenishBar
          : inCriticalZone
          ? GANTT_EXCEL_COLORS.criticalRedSoft
          : baseShiftBg
      );
      cRepl.border = {
        top: {
          style: inCriticalZone ? 'thin' : 'thin',
          color: {
            argb: inCriticalZone
              ? GANTT_EXCEL_COLORS.criticalRedBorder
              : EXCEL_COLORS.borderLight,
          },
        },
        bottom: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        left: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
      };

      // Row 1: Picking bar cell (closely stacked right below Replenish)
      const cPick = ws.getCell(rowPick, col);
      cPick.fill = solidFill(
        inPick
          ? GANTT_EXCEL_COLORS.pickingBar
          : inCriticalZone
          ? GANTT_EXCEL_COLORS.criticalRedSoft
          : baseShiftBg
      );
      cPick.border = {
        top: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        bottom: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        left: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
      };

      // Row 2: Critical bottleneck red highlight strip (or healthy buffer strip)
      const cZone = ws.getCell(rowZone, col);
      cZone.fill = solidFill(
        inCriticalZone
          ? GANTT_EXCEL_COLORS.criticalRedBg
          : inHealthyBuffer
          ? GANTT_EXCEL_COLORS.healthyGreenBg
          : baseShiftBg
      );
      cZone.border = {
        top: inCriticalZone
          ? { style: 'thin', color: { argb: GANTT_EXCEL_COLORS.criticalRedBorder } }
          : undefined,
        bottom: {
          style: 'medium',
          color: {
            argb: inCriticalZone
              ? GANTT_EXCEL_COLORS.criticalRedBorder
              : EXCEL_COLORS.slate400,
          },
        },
        left: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
        right: { style: 'hair', color: { argb: EXCEL_COLORS.borderLight } },
      };
    }

    ganttRow += 3;
  }

  // Blank spacer then detailed wave comparison table below Gantt
  ganttRow += 1;
  addSectionTitle(
    ws,
    ganttRow,
    totalCols,
    `ตารางข้อมูลเปรียบเทียบรายเวฟ — วันที่ ${day.dateDisplay}`,
    EXCEL_COLORS.slate100,
    EXCEL_COLORS.navy900,
    EXCEL_COLORS.teal600
  );
  ganttRow += 1;

  addStyledExcelTable(ws, {
    allocator,
    tableNamePrefix: 'DailyWaves',
    startRow: ganttRow,
    headers: [
      'Wave No.',
      'วันที่ (DATA)',
      'เติม Start',
      'เติม End',
      'Cycle เติม',
      'เติม Cases',
      'จัด Start',
      'จัด End',
      'Cycle จัด',
      'จัด TASK',
      'เวลาซ้อนทับ',
      'ซ้อนทับ (%)',
      'สถานะคอขวด',
      'คำอธิบายจุดคอขวด',
    ],
    rows: sortedWaves.map((w) => [
      w.waveNo,
      w.pickingSheetName ? `${w.dateDisplay} (S.${w.pickingSheetName})` : w.dateDisplay,
      w.replenishStart ? formatTimeOnly(w.replenishStart) : '—',
      w.replenishEnd ? formatTimeOnly(w.replenishEnd) : '—',
      w.hasReplenish ? formatDurationThai(w.replenishDurationMs) : '—',
      w.replenishCases,
      w.pickingStart ? formatTimeOnly(w.pickingStart) : '—',
      w.pickingEnd ? formatTimeOnly(w.pickingEnd) : '—',
      w.hasPicking ? formatDurationThai(w.pickingDurationMs) : '—',
      w.pickingCases,
      w.overlapMs > 0 ? formatDurationThai(w.overlapMs) : '0 นาที',
      Number(w.overlapPercentOfPicking.toFixed(1)),
      w.bottleneckLabel,
      w.bottleneckDetail,
    ]),
    theme: 'TableStyleMedium2',
    headerFillArgb: EXCEL_COLORS.slate800,
    numFmts: [
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      '#,##0',
      undefined,
      undefined,
      undefined,
      '#,##0',
      undefined,
      '0.0',
      undefined,
      undefined,
    ],
    alignments: [
      'left',
      'center',
      'center',
      'center',
      'center',
      'right',
      'center',
      'center',
      'center',
      'right',
      'center',
      'right',
      'center',
      'left',
    ],
    styleHeaderCell: (cell, colIdx) => {
      if (colIdx >= 2 && colIdx <= 5) cell.fill = solidFill(EXCEL_COLORS.teal700);
      else if (colIdx >= 6 && colIdx <= 9) cell.fill = solidFill(EXCEL_COLORS.violet700);
      else if (colIdx >= 10 && colIdx <= 13) cell.fill = solidFill(EXCEL_COLORS.amber700);
    },
    styleBodyCell: (cell, rowIdx, colIdx) => {
      const w = sortedWaves[rowIdx];
      if (!w) return;
      if (colIdx === 0) {
        cell.font = {
          name: 'Segoe UI',
          size: 10,
          bold: true,
          color: {
            argb:
              w.severity === 'healthy'
                ? GANTT_EXCEL_COLORS.healthyGreenText
                : EXCEL_COLORS.navy900,
          },
        };
      } else if (colIdx === 5) {
        cell.fill = solidFill(EXCEL_COLORS.teal50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.teal800 } };
      } else if (colIdx === 9) {
        cell.fill = solidFill(EXCEL_COLORS.violet50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.violet700 } };
      } else if (colIdx === 12) {
        if (w.severity === 'critical') {
          cell.fill = solidFill(GANTT_EXCEL_COLORS.criticalRedSoft);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: GANTT_EXCEL_COLORS.criticalText } };
        } else if (w.severity === 'warning') {
          cell.fill = solidFill(EXCEL_COLORS.amber100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (w.severity === 'healthy') {
          cell.fill = solidFill(EXCEL_COLORS.emerald100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.emerald800 } };
        } else {
          cell.fill = solidFill(EXCEL_COLORS.slate100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.slate600 } };
        }
      }
    },
    footerRows: [
      {
        values: [
          `รวมประจำวัน (${sortedWaves.length} เวฟ)`,
          day.dateDisplay,
          '',
          '',
          day.metrics.avgReplenishCycleMs > 0
            ? formatDurationThai(day.metrics.avgReplenishCycleMs)
            : '—',
          day.metrics.totalReplenishCases,
          '',
          '',
          day.metrics.avgPickingCycleMs > 0
            ? formatDurationThai(day.metrics.avgPickingCycleMs)
            : '—',
          day.metrics.totalPickingCases,
          day.metrics.avgOverlapMs > 0 ? formatDurationThai(day.metrics.avgOverlapMs) : '0 นาที',
          '',
          `Critical ${day.metrics.criticalCount} / ปกติ ${day.metrics.healthyCount}`,
          '',
        ],
        fillArgb: EXCEL_COLORS.slate100,
        fontArgb: EXCEL_COLORS.navy900,
        numFmts: [
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          '#,##0',
          undefined,
          undefined,
          undefined,
          '#,##0',
        ],
      },
    ],
    colWidthTracker: widthTracker,
  });

  // Freeze Wave No..Status (A:F) + Banner & Time Header Rows (1..8)
  ws.views = [{ state: 'frozen', xSplit: LEFT_COLS, ySplit: timeHeaderRow }];
  applyTrackedColumnWidths(ws, widthTracker, 8, 44, fixedWidths);
}

export function buildGanttComparisonWorkbook(
  waves: ReplenishVsPickingWave[],
  metrics: GanttDashboardMetrics,
  options?: GanttExcelExportOptions
): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'RP20 Pulse';
  wb.created = new Date();
  const allocator = new ExcelTableIdAllocator();
  const categoryLabel = options?.categoryLabel || 'ทุกกลุ่มงาน';

  // Group waves chronologically by dateKey to build per-day Dashboard rows & separate daily Gantt sheets
  const usedSheetNames = new Set<string>(['dashboard']);
  const dayMap = new Map<string, ReplenishVsPickingWave[]>();
  for (const w of waves) {
    const arr = dayMap.get(w.dateKey);
    if (arr) arr.push(w);
    else dayMap.set(w.dateKey, [w]);
  }

  const dailyRows: DaySummaryRow[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, dayWaves]) => {
      const dateDisplay = dayWaves[0]?.dateDisplay || dateKey;
      const sheetName = sanitizeExcelSheetName(dateDisplay.replace(/\//g, '-'), usedSheetNames);
      return {
        dateKey,
        dateDisplay,
        sheetName,
        waves: dayWaves,
        metrics: computeGanttMetrics(dayWaves),
      };
    });

  // =========================================================================
  // SHEET 1: Dashboard (Overview KPIs + Daily Navigation + All Waves Table)
  // =========================================================================
  const wsDash = wb.addWorksheet('Dashboard', {
    properties: { tabColor: { argb: EXCEL_COLORS.navy900 } },
  });
  const dashWidths = new Map<number, number>();
  const DASH_COL_SPAN = 14;

  addSheetBanner(
    wsDash,
    1,
    DASH_COL_SPAN,
    `Dashboard · วิเคราะห์ Timeline, รอบเวลาทำงาน (Cycle Time), ปริมาณงาน (Cases) และจุดคอขวด (${categoryLabel})`,
    EXCEL_COLORS.navy900,
    undefined,
    `อัปเดต ${formatFullDateTime(new Date())}`
  );

  let cursorRow = 3;
  addSectionTitle(
    wsDash,
    cursorRow,
    DASH_COL_SPAN,
    `สรุปภาพรวมทั้งหมด (${dailyRows.length} วัน · ${metrics.totalWaves} เวฟ)`,
    EXCEL_COLORS.teal50,
    EXCEL_COLORS.teal800,
    EXCEL_COLORS.teal600
  );
  cursorRow += 1;

  cursorRow = addStyledExcelTable(wsDash, {
    allocator,
    tableNamePrefix: 'DashKPI',
    startRow: cursorRow,
    headers: ['ตัวชี้วัดหลัก (Dashboard KPI)', 'ค่าที่วัดได้', 'รายละเอียดเพิ่มเติม'],
    rows: [
      [
        'จำนวนวันและเวฟที่วิเคราะห์',
        `${dailyRows.length} วัน · ${metrics.matchedWaves} / ${metrics.totalWaves} เวฟจับคู่`,
        `เฉพาะเติม ${metrics.onlyReplenishWaves} เวฟ · เฉพาะจัด ${metrics.onlyPickingWaves} เวฟ · กลุ่มงาน: ${categoryLabel}`,
      ],
      [
        'ปริมาณงานรวม (Cases) เติม vs จัด (TASK)',
        `${metrics.totalReplenishCases.toLocaleString()} vs ${metrics.totalPickingCases.toLocaleString()}`,
        'เปรียบเทียบงานเติม (RP20) กับงานจัด (Picking TASK)',
      ],
      [
        'Avg. Cycle Time งานเติม vs งานจัด',
        `${formatDurationThai(metrics.avgReplenishCycleMs)} vs ${formatDurationThai(metrics.avgPickingCycleMs)}`,
        `End-to-End เฉลี่ย ${formatDurationThai(metrics.avgEndToEndCycleMs)} · Overlap เฉลี่ย ${formatDurationThai(metrics.avgOverlapMs)}`,
      ],
      [
        'สรุปจุดคอขวด (Critical / Warning / เติมจบก่อนจัด)',
        `${metrics.criticalCount} รุนแรง / ${metrics.warningCount} เฝ้าระวัง / ${metrics.healthyCount} ปกติ`,
        metrics.topBottleneckWave
          ? `คอขวดเด่นสุด: ${metrics.topBottleneckWave.waveNo} (${metrics.topBottleneckWave.dateDisplay}) — ${metrics.topBottleneckWave.bottleneckLabel}`
          : 'ทุกเวฟที่จับคู่ไหลลื่นปกติ',
      ],
    ],
    theme: 'TableStyleMedium7',
    headerFillArgb: EXCEL_COLORS.teal700,
    alignments: ['left', 'center', 'left'],
    colWidthTracker: dashWidths,
  });

  // Daily Breakdown + Internal Hyperlinks to Each Day's Gantt Sheet
  cursorRow += 1;
  addSectionTitle(
    wsDash,
    cursorRow,
    DASH_COL_SPAN,
    'สรุปรายวัน & ลิงก์เปิดหน้า Gantt Timeline ของแต่ละวัน (แยก Sheet เป็นวัน)',
    EXCEL_COLORS.sky50,
    EXCEL_COLORS.sky800,
    EXCEL_COLORS.sky600
  );
  cursorRow += 1;

  const dailyTableStartRow = cursorRow;
  cursorRow = addStyledExcelTable(wsDash, {
    allocator,
    tableNamePrefix: 'DashDaily',
    startRow: dailyTableStartRow,
    headers: [
      'วันที่ (DATA)',
      'เปิด Gantt Timeline รายวัน',
      'เวฟทั้งหมด',
      'จับคู่สำเร็จ',
      'เติม Cases',
      'จัด TASK',
      'Avg. Cycle เติม',
      'Avg. Cycle จัด',
      'Avg. End-to-End',
      'คอขวดรุนแรง',
      'เฝ้าระวัง',
      'เติมจบก่อนจัด (ปกติ)',
      'เวฟคอขวดสูงสุดประจำวัน',
    ],
    rows: dailyRows.map((d) => [
      d.dateDisplay,
      `ดู Gantt (${d.sheetName}) →`,
      d.metrics.totalWaves,
      d.metrics.matchedWaves,
      d.metrics.totalReplenishCases,
      d.metrics.totalPickingCases,
      d.metrics.avgReplenishCycleMs > 0 ? formatDurationThai(d.metrics.avgReplenishCycleMs) : '—',
      d.metrics.avgPickingCycleMs > 0 ? formatDurationThai(d.metrics.avgPickingCycleMs) : '—',
      d.metrics.avgEndToEndCycleMs > 0 ? formatDurationThai(d.metrics.avgEndToEndCycleMs) : '—',
      d.metrics.criticalCount,
      d.metrics.warningCount,
      d.metrics.healthyCount,
      d.metrics.topBottleneckWave
        ? `${d.metrics.topBottleneckWave.waveNo} · ${d.metrics.topBottleneckWave.bottleneckLabel}`
        : d.metrics.matchedWaves > 0
        ? 'ปกติทุกเวฟ'
        : 'รอจับคู่',
    ]),
    theme: 'TableStyleMedium2',
    headerFillArgb: EXCEL_COLORS.slate800,
    numFmts: [
      undefined,
      undefined,
      '#,##0',
      '#,##0',
      '#,##0',
      '#,##0',
      undefined,
      undefined,
      undefined,
      '#,##0',
      '#,##0',
      '#,##0',
      undefined,
    ],
    alignments: [
      'center',
      'center',
      'right',
      'right',
      'right',
      'right',
      'center',
      'center',
      'center',
      'right',
      'right',
      'right',
      'left',
    ],
    styleBodyCell: (cell, rowIdx, colIdx) => {
      const d = dailyRows[rowIdx];
      if (!d) return;
      if (colIdx === 9 && d.metrics.criticalCount > 0) {
        cell.fill = solidFill(GANTT_EXCEL_COLORS.criticalRedSoft);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: GANTT_EXCEL_COLORS.criticalText } };
      } else if (colIdx === 10 && d.metrics.warningCount > 0) {
        cell.fill = solidFill(EXCEL_COLORS.amber100);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
      } else if (colIdx === 11 && d.metrics.healthyCount > 0) {
        cell.fill = solidFill(EXCEL_COLORS.emerald100);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.emerald800 } };
      }
    },
    footerRows: [
      {
        values: [
          `รวม (${dailyRows.length} วัน)`,
          '',
          metrics.totalWaves,
          metrics.matchedWaves,
          metrics.totalReplenishCases,
          metrics.totalPickingCases,
          metrics.avgReplenishCycleMs > 0 ? formatDurationThai(metrics.avgReplenishCycleMs) : '—',
          metrics.avgPickingCycleMs > 0 ? formatDurationThai(metrics.avgPickingCycleMs) : '—',
          metrics.avgEndToEndCycleMs > 0 ? formatDurationThai(metrics.avgEndToEndCycleMs) : '—',
          metrics.criticalCount,
          metrics.warningCount,
          metrics.healthyCount,
          metrics.topBottleneckWave ? metrics.topBottleneckWave.waveNo : '—',
        ],
        fillArgb: EXCEL_COLORS.slate100,
        fontArgb: EXCEL_COLORS.navy900,
        numFmts: [
          undefined,
          undefined,
          '#,##0',
          '#,##0',
          '#,##0',
          '#,##0',
          undefined,
          undefined,
          undefined,
          '#,##0',
          '#,##0',
          '#,##0',
        ],
      },
    ],
    colWidthTracker: dashWidths,
  });

  // Attach real clickable internal hyperlinks to Col B of Daily Summary table
  for (let i = 0; i < dailyRows.length; i++) {
    const d = dailyRows[i];
    const rowNum = dailyTableStartRow + 1 + i;
    const cell = wsDash.getCell(rowNum, 2);
    const escaped = d.sheetName.replace(/'/g, "''");
    cell.value = {
      text: `เปิด Gantt ${d.sheetName} →`,
      hyperlink: `'${escaped}'!A1`,
      tooltip: `คลิกเพื่อเปิด Sheet Gantt Timeline วันที่ ${d.dateDisplay}`,
    };
    cell.fill = solidFill(EXCEL_COLORS.sky50);
    cell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      underline: true,
      color: { argb: EXCEL_COLORS.sky700 },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  // Full All-Waves Summary Table on Dashboard
  cursorRow += 1;
  addSectionTitle(
    wsDash,
    cursorRow,
    DASH_COL_SPAN,
    'ตารางเปรียบเทียบทุกเวฟทั้งหมด (งานเติม vs งานจัด)',
    EXCEL_COLORS.indigo50,
    EXCEL_COLORS.indigo800,
    EXCEL_COLORS.indigo600
  );
  cursorRow += 1;

  addStyledExcelTable(wsDash, {
    allocator,
    tableNamePrefix: 'DashAllWaves',
    startRow: cursorRow,
    headers: [
      'Wave No.',
      'วันที่ (DATA)',
      'เติม Start',
      'เติม End',
      'เติม Cycle Time',
      'เติม Cases',
      'จัด Start',
      'จัด End',
      'จัด Cycle Time',
      'จัด Cases (TASK)',
      'เวลาซ้อนทับ (Overlap)',
      'ซ้อนทับ (%)',
      'สถานะคอขวด',
      'คำอธิบายจุดคอขวด',
    ],
    rows: waves.map((w) => [
      w.waveNo,
      w.pickingSheetName ? `${w.dateDisplay} (S.${w.pickingSheetName})` : w.dateDisplay,
      w.replenishStart ? formatTimeOnly(w.replenishStart) : '—',
      w.replenishEnd ? formatTimeOnly(w.replenishEnd) : '—',
      w.hasReplenish ? formatDurationThai(w.replenishDurationMs) : '—',
      w.replenishCases,
      w.pickingStart ? formatTimeOnly(w.pickingStart) : '—',
      w.pickingEnd ? formatTimeOnly(w.pickingEnd) : '—',
      w.hasPicking ? formatDurationThai(w.pickingDurationMs) : '—',
      w.pickingCases,
      w.overlapMs > 0 ? formatDurationThai(w.overlapMs) : '0 นาที',
      Number(w.overlapPercentOfPicking.toFixed(1)),
      w.bottleneckLabel,
      w.bottleneckDetail,
    ]),
    theme: 'TableStyleMedium2',
    headerFillArgb: EXCEL_COLORS.slate800,
    numFmts: [
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      '#,##0',
      undefined,
      undefined,
      undefined,
      '#,##0',
      undefined,
      '0.0',
      undefined,
      undefined,
    ],
    alignments: [
      'left',
      'center',
      'center',
      'center',
      'center',
      'right',
      'center',
      'center',
      'center',
      'right',
      'center',
      'right',
      'center',
      'left',
    ],
    styleHeaderCell: (cell, colIdx) => {
      if (colIdx >= 2 && colIdx <= 5) cell.fill = solidFill(EXCEL_COLORS.teal700);
      else if (colIdx >= 6 && colIdx <= 9) cell.fill = solidFill(EXCEL_COLORS.violet700);
      else if (colIdx >= 10 && colIdx <= 13) cell.fill = solidFill(EXCEL_COLORS.amber700);
    },
    styleBodyCell: (cell, rowIdx, colIdx) => {
      const w = waves[rowIdx];
      if (!w) return;
      if (colIdx === 0) {
        cell.font = {
          name: 'Segoe UI',
          size: 10,
          bold: true,
          color: {
            argb:
              w.severity === 'healthy'
                ? GANTT_EXCEL_COLORS.healthyGreenText
                : EXCEL_COLORS.navy900,
          },
        };
      } else if (colIdx === 5) {
        cell.fill = solidFill(EXCEL_COLORS.teal50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.teal800 } };
      } else if (colIdx === 9) {
        cell.fill = solidFill(EXCEL_COLORS.violet50);
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.violet700 } };
      } else if (colIdx === 12) {
        if (w.severity === 'critical') {
          cell.fill = solidFill(GANTT_EXCEL_COLORS.criticalRedSoft);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: GANTT_EXCEL_COLORS.criticalText } };
        } else if (w.severity === 'warning') {
          cell.fill = solidFill(EXCEL_COLORS.amber100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (w.severity === 'healthy') {
          cell.fill = solidFill(EXCEL_COLORS.emerald100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.emerald800 } };
        } else {
          cell.fill = solidFill(EXCEL_COLORS.slate100);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.slate600 } };
        }
      }
    },
    colWidthTracker: dashWidths,
  });

  wsDash.views = [{ state: 'frozen', ySplit: 1 }];
  applyTrackedColumnWidths(wsDash, dashWidths, 12, 48);

  // =========================================================================
  // SHEETS 2..N: Per-Day Gantt Timeline + Detailed Daily Table
  // =========================================================================
  for (const day of dailyRows) {
    addDailyGanttWorksheet(wb, allocator, day, categoryLabel);
  }

  return wb;
}

export async function exportGanttComparisonToExcel(
  waves: ReplenishVsPickingWave[],
  metrics: GanttDashboardMetrics,
  options?: GanttExcelExportOptions
): Promise<void> {
  const wb = buildGanttComparisonWorkbook(waves, metrics, options);
  const stamp = new Date().toISOString().slice(0, 10);
  await downloadWorkbookBuffer(wb, `RP20-Dashboard-Gantt-Daily-${stamp}.xlsx`);
}
