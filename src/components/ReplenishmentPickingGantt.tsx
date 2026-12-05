import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  GanttChartSquare,
  Maximize2,
  Minimize2,
  Package,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RP20Record, TaskCategoryKey, WaveSummary } from '../types/rp20';
import {
  BottleneckSeverity,
  PickingFileInfo,
  ReplenishVsPickingWave,
  ResolvedPickingWave,
} from '../types/gantt';
import {
  computeWaveSummaries,
  formatDurationThai,
  formatFullDateTime,
  formatTimeOnly,
} from '../utils/analytics';
import { CATEGORY_DEFINITIONS } from '../utils/rp20Parser';
import {
  buildReplenishVsPickingWaves,
  exportGanttComparisonToExcel,
} from '../utils/ganttAnalytics';
import { CalendarDateOption, GanttCalendarPicker } from './GanttCalendarPicker';

interface ReplenishmentPickingGanttProps {
  rp20Waves: WaveSummary[];
  rp20Records: RP20Record[];
  pickingWaves: ResolvedPickingWave[];
  pickingFiles: PickingFileInfo[];
  combinedWaves: ReplenishVsPickingWave[];
  pickingYearMonth: { year: number; month: number };
  onChangePickingYearMonth: (ym: { year: number; month: number }) => void;
  onPickingFilesSelected: (files: File[]) => Promise<void>;
  onLoadSamplePicking: () => Promise<void>;
  onDownloadSamplePicking: () => void;
  onRemovePickingFile: (fileId: string) => void;
  onClearPickingFiles: () => void;
  pickingError: string | null;
  isPickingProcessing: boolean;
  pickingWarnings: string[];
  selectedCategories?: TaskCategoryKey[];
  onSelectedCategoriesChange?: (categories: TaskCategoryKey[]) => void;
  selectedDateKey?: string;
  onSelectedDateKeyChange?: (dateKey: string) => void;
  statusFilter?: StatusFilter;
  onStatusFilterChange?: (status: StatusFilter) => void;
  isModalWindow?: boolean;
  onCloseModalWindow?: () => void;
}

type StatusFilter = 'all' | 'bottlenecks' | 'matched' | 'unmatched';
type GanttSortKey = 'startTime' | 'severity' | 'cycleTime' | 'cases' | 'waveNo';

interface HoveredWaveTooltip {
  wave: ReplenishVsPickingWave;
  x: number;
  y: number;
}

const ALL_CATEGORY_ITEMS: { key: TaskCategoryKey; label: string; accentHex: string }[] = [
  ...CATEGORY_DEFINITIONS.map((c) => ({
    key: c.key,
    label: c.label,
    accentHex: c.accentHex,
  })),
  { key: 'Other', label: 'Other', accentHex: '#64748b' },
];

const SEVERITY_ORDER: Record<BottleneckSeverity, number> = {
  critical: 4,
  warning: 3,
  missing_replenish: 2,
  missing_picking: 1,
  healthy: 0,
};

function getSeverityMeta(severity: BottleneckSeverity): {
  textClass: string;
  barPickColor: string;
  rowHighlight: string;
  leftCellBg: string;
  waveNoClass: string;
  icon: React.ReactNode;
} {
  switch (severity) {
    case 'critical':
      return {
        textClass: 'text-rose-700',
        barPickColor: '#7c3aed',
        rowHighlight: 'bg-rose-50/35',
        leftCellBg: 'bg-rose-50/75',
        waveNoClass: 'text-rose-900',
        icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />,
      };
    case 'warning':
      return {
        textClass: 'text-amber-700',
        barPickColor: '#7c3aed',
        rowHighlight: 'bg-amber-50/35',
        leftCellBg: 'bg-amber-50/65',
        waveNoClass: 'text-slate-900',
        icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
      };
    case 'healthy':
      return {
        textClass: 'text-emerald-700',
        barPickColor: '#7c3aed',
        rowHighlight: 'bg-emerald-50/20',
        leftCellBg: 'bg-emerald-50/85',
        waveNoClass: 'text-emerald-800',
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
      };
    default:
      return {
        textClass: 'text-slate-600',
        barPickColor: '#7c3aed',
        rowHighlight: '',
        leftCellBg: 'bg-white/95',
        waveNoClass: 'text-slate-900',
        icon: <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />,
      };
  }
}

export const ReplenishmentPickingGantt: React.FC<ReplenishmentPickingGanttProps> = ({
  rp20Waves,
  rp20Records,
  pickingWaves,
  pickingFiles,
  pickingYearMonth,
  onChangePickingYearMonth,
  onPickingFilesSelected,
  onLoadSamplePicking,
  onDownloadSamplePicking,
  onRemovePickingFile,
  onClearPickingFiles,
  pickingError,
  isPickingProcessing,
  pickingWarnings,
  selectedCategories: controlledSelectedCategories,
  onSelectedCategoriesChange,
  selectedDateKey: controlledSelectedDateKey,
  onSelectedDateKeyChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  isModalWindow = false,
  onCloseModalWindow,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [localSelectedCategories, setLocalSelectedCategories] = useState<
    TaskCategoryKey[]
  >([]);
  const [localSelectedDateKey, setLocalSelectedDateKey] = useState<string>('all');
  const [localStatusFilter, setLocalStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<GanttSortKey>('startTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [zoomLevel, setZoomLevel] = useState<100 | 150 | 220>(100);
  const [selectedWaveKey, setSelectedWaveKey] = useState<string | null>(null);
  const [hoveredWave, setHoveredWave] = useState<HoveredWaveTooltip | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [showAllComparisonCards, setShowAllComparisonCards] = useState(false);

  const selectedCategories =
    controlledSelectedCategories ?? localSelectedCategories;
  const setSelectedCategories = (
    updater:
      | TaskCategoryKey[]
      | ((prev: TaskCategoryKey[]) => TaskCategoryKey[])
  ) => {
    const next =
      typeof updater === 'function' ? updater(selectedCategories) : updater;
    if (onSelectedCategoriesChange) {
      onSelectedCategoriesChange(next);
    } else {
      setLocalSelectedCategories(next);
    }
  };

  const selectedDateKey = controlledSelectedDateKey ?? localSelectedDateKey;
  const setSelectedDateKey = (next: string) => {
    if (onSelectedDateKeyChange) {
      onSelectedDateKeyChange(next);
    } else {
      setLocalSelectedDateKey(next);
    }
  };

  const statusFilter = controlledStatusFilter ?? localStatusFilter;
  const setStatusFilter = (next: StatusFilter) => {
    if (onStatusFilterChange) {
      onStatusFilterChange(next);
    } else {
      setLocalStatusFilter(next);
    }
  };

  // Auto-reset filters only in uncontrolled mode when new Picking files are appended
  const prevPickingCountRef = useRef<number>(pickingFiles.length);
  useEffect(() => {
    if (
      !onSelectedDateKeyChange &&
      pickingFiles.length > prevPickingCountRef.current
    ) {
      setLocalSelectedDateKey('all');
      setLocalStatusFilter('all');
      setSearchQuery('');
    }
    prevPickingCountRef.current = pickingFiles.length;
  }, [pickingFiles.length, onSelectedDateKeyChange]);

  // Task count per category for multi-select กลุ่มงาน buttons
  const categoryStats = useMemo(() => {
    const counts = new Map<TaskCategoryKey, number>();
    for (const r of rp20Records) {
      counts.set(r.category, (counts.get(r.category) || 0) + 1);
    }
    return ALL_CATEGORY_ITEMS.map((item) => ({
      ...item,
      count: counts.get(item.key) || 0,
    }));
  }, [rp20Records]);

  // Filter RP20 records by multi-selected กลุ่มงาน and recompute waves
  const activeRp20Waves = useMemo(() => {
    if (rp20Records.length === 0) {
      return selectedCategories.length === 0 ? rp20Waves : [];
    }
    const scopedRecords =
      selectedCategories.length === 0
        ? rp20Records
        : rp20Records.filter((r) => selectedCategories.includes(r.category));
    return computeWaveSummaries(scopedRecords);
  }, [rp20Records, rp20Waves, selectedCategories]);

  // Combine filtered replenishment waves with imported picking waves
  const activeCombinedWaves = useMemo(
    () => buildReplenishVsPickingWaves(activeRp20Waves, pickingWaves),
    [activeRp20Waves, pickingWaves]
  );

  // Date options driven primarily by Picking DATA column + RP20 dates
  const dateOptions = useMemo<CalendarDateOption[]>(() => {
    const map = new Map<
      string,
      { display: string; count: number; hasDataCol: boolean; hasReplenish: boolean }
    >();
    for (const w of activeCombinedWaves) {
      const cur = map.get(w.dateKey);
      const isDataCol = w.pickingDateSource === 'data_col';
      if (cur) {
        cur.count += 1;
        cur.hasDataCol = cur.hasDataCol || isDataCol;
        cur.hasReplenish = cur.hasReplenish || w.hasReplenish;
      } else {
        map.set(w.dateKey, {
          display: w.dateDisplay,
          count: 1,
          hasDataCol: isDataCol,
          hasReplenish: w.hasReplenish,
        });
      }
    }
    return Array.from(map.entries())
      .map(([key, v]) => ({
        key,
        display: v.display,
        count: v.count,
        hasDataCol: v.hasDataCol,
        hasReplenish: v.hasReplenish,
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [activeCombinedWaves]);

  // Reset selectedDateKey to 'all' if it disappears after changing category filter
  useEffect(() => {
    if (
      selectedDateKey !== 'all' &&
      dateOptions.length > 0 &&
      !dateOptions.some((d) => d.key === selectedDateKey)
    ) {
      setSelectedDateKey('all');
    }
  }, [dateOptions, selectedDateKey]);

  const toggleCategory = (cat: TaskCategoryKey) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const filteredWaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeCombinedWaves.filter((w) => {
      if (selectedDateKey !== 'all' && w.dateKey !== selectedDateKey) return false;
      if (q && !w.waveNo.toLowerCase().includes(q)) return false;
      if (statusFilter === 'bottlenecks') {
        return w.severity === 'critical' || w.severity === 'warning';
      }
      if (statusFilter === 'matched') {
        return w.hasReplenish && w.hasPicking;
      }
      if (statusFilter === 'unmatched') {
        return !w.hasReplenish || !w.hasPicking;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'startTime':
          cmp = a.combinedStart.getTime() - b.combinedStart.getTime();
          break;
        case 'severity':
          cmp =
            SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
            a.overlapPercentOfPicking - b.overlapPercentOfPicking;
          break;
        case 'cycleTime':
          cmp = a.endToEndCycleMs - b.endToEndCycleMs;
          break;
        case 'cases':
          cmp =
            a.replenishCases +
            a.pickingCases -
            (b.replenishCases + b.pickingCases);
          break;
        case 'waveNo':
          cmp = a.waveNo.localeCompare(b.waveNo);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [activeCombinedWaves, selectedDateKey, statusFilter, searchQuery, sortKey, sortDir]);

  // Scoped metrics for displayed waves
  const scopedMetrics = useMemo(() => {
    const matched = filteredWaves.filter((w) => w.hasReplenish && w.hasPicking);
    const onlyReplenish = filteredWaves.filter((w) => w.hasReplenish && !w.hasPicking);
    const onlyPicking = filteredWaves.filter((w) => !w.hasReplenish && w.hasPicking);
    const critical = matched.filter((w) => w.severity === 'critical');
    const warning = matched.filter((w) => w.severity === 'warning');
    const healthy = matched.filter((w) => w.severity === 'healthy');

    const withRepl = filteredWaves.filter((w) => w.hasReplenish);
    const withPick = filteredWaves.filter((w) => w.hasPicking);

    const totalReplenishCases = withRepl.reduce((s, w) => s + w.replenishCases, 0);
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

    const topBottleneckWave =
      [...matched]
        .filter((w) => w.severity === 'critical' || w.severity === 'warning')
        .sort(
          (a, b) =>
            SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity] ||
            b.overlapPercentOfPicking - a.overlapPercentOfPicking ||
            b.overlapMs - a.overlapMs
        )[0] || null;

    return {
      totalWaves: filteredWaves.length,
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
  }, [filteredWaves]);

  // Compute time window bounds for the Gantt chart
  const timeBounds = useMemo(() => {
    if (filteredWaves.length === 0) {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const end = new Date(start.getTime() + 24 * 3600_000);
      return { minTs: start.getTime(), maxTs: end.getTime(), spanMs: 24 * 3600_000 };
    }
    let minTs = Infinity;
    let maxTs = -Infinity;
    for (const w of filteredWaves) {
      if (w.combinedStart.getTime() < minTs) minTs = w.combinedStart.getTime();
      if (w.combinedEnd.getTime() > maxTs) maxTs = w.combinedEnd.getTime();
    }
    const pad = 15 * 60_000;
    const snappedMin = Math.floor((minTs - pad) / (30 * 60_000)) * (30 * 60_000);
    const snappedMax = Math.ceil((maxTs + pad) / (30 * 60_000)) * (30 * 60_000);
    const spanMs = Math.max(60 * 60_000, snappedMax - snappedMin);
    return { minTs: snappedMin, maxTs: snappedMin + spanMs, spanMs };
  }, [filteredWaves]);

  // Hourly axis ticks & shift background bands (bounded to prevent lag on multi-week spans)
  const axisData = useMemo(() => {
    const { minTs, maxTs, spanMs } = timeBounds;
    const totalHours = spanMs / 3_600_000;
    let stepHours =
      totalHours <= 14 ? 1 : totalHours <= 30 ? 2 : totalHours <= 72 ? 4 : 6;
    while (totalHours / stepHours > 48) {
      stepHours *= 2;
    }

    const startDate = new Date(minTs);
    const firstTick = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      startDate.getHours(),
      0,
      0,
      0
    );
    if (firstTick.getTime() < minTs) {
      firstTick.setHours(firstTick.getHours() + 1);
    }

    const ticks: { ts: number; pct: number; label: string; subLabel: string | null }[] = [];
    for (let ts = firstTick.getTime(); ts <= maxTs; ts += stepHours * 3_600_000) {
      const d = new Date(ts);
      const pct = ((ts - minTs) / spanMs) * 100;
      const hh = String(d.getHours()).padStart(2, '0');
      const isMidnightOrFirst = d.getHours() < stepHours || ticks.length === 0;
      const subLabel =
        totalHours > 26 && isMidnightOrFirst
          ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
          : null;
      ticks.push({ ts, pct, label: `${hh}:00`, subLabel });
    }

    // Shift bands (Day 05:00-17:00, Night 17:00-05:00) skipped when > 7 days for performance
    const bands: { leftPct: number; widthPct: number; shift: 'day' | 'night' }[] = [];
    if (totalHours <= 168) {
      const hourCursor = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate(),
        startDate.getHours(),
        0,
        0,
        0
      );
      let cursorTs = hourCursor.getTime();
      while (cursorTs < maxTs) {
        const d = new Date(cursorTs);
        const h = d.getHours();
        const shift: 'day' | 'night' = h >= 5 && h < 17 ? 'day' : 'night';
        const nextBoundary = new Date(d);
        if (shift === 'day') {
          nextBoundary.setHours(17, 0, 0, 0);
        } else {
          if (h >= 17) nextBoundary.setDate(nextBoundary.getDate() + 1);
          nextBoundary.setHours(5, 0, 0, 0);
        }
        const segStart = Math.max(minTs, cursorTs);
        const segEnd = Math.min(maxTs, nextBoundary.getTime());
        if (segEnd > segStart) {
          bands.push({
            leftPct: ((segStart - minTs) / spanMs) * 100,
            widthPct: ((segEnd - segStart) / spanMs) * 100,
            shift,
          });
        }
        cursorTs = nextBoundary.getTime();
      }
    }

    return { ticks, bands };
  }, [timeBounds]);

  const maxCasesInFiltered = useMemo(() => {
    let m = 1;
    for (const w of filteredWaves) {
      if (w.replenishCases > m) m = w.replenishCases;
      if (w.pickingCases > m) m = w.pickingCases;
    }
    return m;
  }, [filteredWaves]);

  const selectedWaveDetail = useMemo(
    () => filteredWaves.find((w) => w.key === selectedWaveKey) || null,
    [filteredWaves, selectedWaveKey]
  );

  const handleSort = (key: GanttSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'startTime' || key === 'waveNo' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: GanttSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600 shrink-0" />
    );
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      await onPickingFilesSelected(files);
    }
  };

  const handleImporterDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      /\.(xlsx|xls|csv)$/i.test(f.name)
    );
    if (files.length > 0) {
      await onPickingFilesSelected(files);
    }
  };

  const selectedCategoriesLabel =
    selectedCategories.length === 0
      ? 'ทุกกลุ่มงาน'
      : selectedCategories.join(', ');

  const handleExportExcel = async () => {
    if (isExporting || filteredWaves.length === 0) return;
    setIsExporting(true);
    try {
      await exportGanttComparisonToExcel(filteredWaves, scopedMetrics, {
        categoryLabel: selectedCategoriesLabel,
        dateLabel: selectedDateKey === 'all' ? 'ทุกวันที่' : selectedDateKey,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const containerClass =
    isModalWindow || isFullscreen
      ? 'fixed inset-0 z-50 overflow-y-auto bg-slate-900/45 backdrop-blur-md p-3 sm:p-6'
      : '';

  const innerCardClass =
    isModalWindow || isFullscreen
      ? 'max-w-[1520px] mx-auto liquid-glass rounded-3xl p-5 sm:p-6 space-y-6 shadow-2xl'
      : 'liquid-glass rounded-3xl p-6 space-y-6';

  const displayedComparisonCards = showAllComparisonCards
    ? filteredWaves
    : filteredWaves.slice(0, 12);

  return (
    <div className={containerClass}>
      <section
        aria-label="วิเคราะห์ Timeline, รอบเวลาทำงาน, ปริมาณงาน และจุดคอขวดระหว่างงานเติมและงานจัด"
        className={innerCardClass}
      >
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-4xl">
            <div className="flex items-center gap-2.5">
              <GanttChartSquare className="w-5 h-5 text-teal-700 shrink-0" />
              <h2 className="font-display text-lg md:text-xl font-bold text-slate-900 text-balance">
                วิเคราะห์ Timeline, รอบเวลาทำงาน (Cycle Time), ปริมาณงาน (Cases) และจุดคอขวดระหว่างงานเติม และ งานจัด
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              เปรียบเทียบแต่ละ Wave No. ระหว่างงานเติม ({selectedCategoriesLabel} · RP20) กับเวลาเริ่มจัด–จบจัดและปริมาณงาน (TASK) จากไฟล์งานจัดที่นำเข้า พร้อมปฏิทินอ้างอิงจากคอลัมน์ DATA
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting || filteredWaves.length === 0}
              title="ส่งออก Excel ที่มีหน้า Dashboard สรุปรวม และแยก Sheet เป็นวันพร้อม Gantt Timeline ในแต่ละวัน"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isExporting ? 'กำลังสร้าง Excel...' : 'ส่งออก Excel (Dashboard + Gantt รายวัน)'}</span>
            </button>

            {isModalWindow && onCloseModalWindow ? (
              <button
                type="button"
                onClick={onCloseModalWindow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <X className="w-4 h-4" />
                <span>ปิดหน้าต่าง</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>ย่อหน้าต่าง</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>ขยายหน้าต่างเต็มจอ</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Picking Excel Importer & Multi-Select กลุ่มงาน Bar */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={handleImporterDrop}
          className={`liquid-glass-subtle rounded-2xl p-4 space-y-3.5 transition-colors ${
            isDraggingOver ? 'ring-2 ring-violet-500 bg-violet-50/70' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-violet-700" />
                <span>นำเข้าไฟล์งานจัด (Picking Excel · คอลัมน์ DATA, Wave.No, Start, End, TASK)</span>
              </p>
              <p className="text-[11px] text-slate-500 font-mono-tabular">
                ลากไฟล์มาวางได้ · งานเติมที่กำลังแสดง {activeRp20Waves.length} เวฟ ({selectedCategoriesLabel}) · งานจัด {pickingWaves.length} เวฟ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
              />

              <button
                type="button"
                disabled={isPickingProcessing}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  background:
                    'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isPickingProcessing ? 'กำลังอ่านไฟล์...' : 'นำเข้าไฟล์งานจัด (.xlsx)'}</span>
              </button>

              <button
                type="button"
                onClick={onLoadSamplePicking}
                disabled={isPickingProcessing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                <span>โหลดตัวอย่างงานจัด</span>
              </button>

              <button
                type="button"
                onClick={onDownloadSamplePicking}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>เทมเพลต DATA / TASK</span>
              </button>
            </div>
          </div>

          {/* Multi-Select กลุ่มงาน Filter Row */}
          <div className="pt-3 border-t border-slate-200/60 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1 whitespace-nowrap">
              <Filter className="w-3.5 h-3.5 text-teal-700" />
              <span>กลุ่มงานเติม (เลือกได้หลายหัวข้อ):</span>
            </span>

            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategories.length === 0
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white/80 hover:bg-white text-slate-700 border border-slate-200/90'
              }`}
            >
              ทั้งหมด ({rp20Records.length.toLocaleString()})
            </button>

            {categoryStats.map((cat) => {
              const isSelected = selectedCategories.includes(cat.key);
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => toggleCategory(cat.key)}
                  style={
                    isSelected
                      ? { backgroundColor: cat.accentHex, borderColor: cat.accentHex }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'text-white shadow-xs border'
                      : 'bg-white/80 hover:bg-white text-slate-700 border border-slate-200/90'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 shrink-0" />}
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono-tabular text-[11px] ${
                      isSelected ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    ({cat.count.toLocaleString()})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Uploaded Picking files summary */}
          {pickingFiles.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/60">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                {pickingFiles.map((pf) => (
                  <div
                    key={pf.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/85 border border-slate-200/80"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                    <span className="font-medium text-slate-900">{pf.name}</span>
                    <span className="text-slate-500 font-mono-tabular">
                      {pf.hasDataDateCol && pf.detectedDates && pf.detectedDates.length > 0
                        ? `คอลัมน์ DATA (${pf.detectedDates.length} วัน)`
                        : `Sheets [${pf.parsedSheets.join(', ')}]`}
                      {' · '}
                      {pf.waveCount} เวฟ · {pf.totalCases.toLocaleString()} TASK
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemovePickingFile(pf.id)}
                      aria-label={`ลบไฟล์ ${pf.name}`}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onClearPickingFiles}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ล้างไฟล์งานจัด</span>
              </button>
            </div>
          )}

          {pickingError && (
            <p className="text-xs text-rose-700 font-medium">{pickingError}</p>
          )}
          {pickingWarnings.length > 0 && (
            <p className="text-[11px] text-amber-800">
              หมายเหตุ Sheet ที่ข้าม: {pickingWarnings.slice(0, 4).join(' · ')}
              {pickingWarnings.length > 4 ? ` (+${pickingWarnings.length - 4})` : ''}
            </p>
          )}
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="liquid-glass-subtle rounded-2xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-600">เวฟจับคู่ เติม vs จัด</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              {scopedMetrics.matchedWaves}
              <span className="text-sm font-medium text-slate-500 ml-1.5">
                / {scopedMetrics.totalWaves} เวฟ
              </span>
            </p>
            <p className="text-[11px] text-slate-500 font-mono-tabular">
              เฉพาะเติม {scopedMetrics.onlyReplenishWaves} · เฉพาะจัด {scopedMetrics.onlyPickingWaves}
            </p>
          </div>

          <div className="liquid-glass-subtle rounded-2xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-teal-600" />
              <span>ปริมาณงานรวม (Cases)</span>
            </p>
            <p className="font-mono-tabular text-xl font-bold text-slate-900">
              <span className="text-teal-700">
                {scopedMetrics.totalReplenishCases.toLocaleString()}
              </span>
              <span className="text-slate-400 mx-1.5 text-sm">vs</span>
              <span className="text-violet-700">
                {scopedMetrics.totalPickingCases.toLocaleString()}
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              งานเติม (Teal) เทียบกับงานจัด TASK (Violet)
            </p>
          </div>

          <div className="liquid-glass-subtle rounded-2xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              <span>Avg. Cycle Time (เติม / จัด)</span>
            </p>
            <p className="font-mono-tabular text-base font-bold text-slate-900 mt-1">
              <span className="text-teal-700">
                {scopedMetrics.avgReplenishCycleMs > 0
                  ? formatDurationThai(scopedMetrics.avgReplenishCycleMs)
                  : '—'}
              </span>
              <span className="text-slate-400 mx-1.5">/</span>
              <span className="text-violet-700">
                {scopedMetrics.avgPickingCycleMs > 0
                  ? formatDurationThai(scopedMetrics.avgPickingCycleMs)
                  : '—'}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 font-mono-tabular">
              End-to-End เฉลี่ย{' '}
              {scopedMetrics.avgEndToEndCycleMs > 0
                ? formatDurationThai(scopedMetrics.avgEndToEndCycleMs)
                : '—'}
            </p>
          </div>

          <div className="liquid-glass-subtle rounded-2xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>จุดคอขวด (Bottlenecks)</span>
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              <span className="text-rose-700">{scopedMetrics.criticalCount}</span>
              <span className="text-sm font-medium text-amber-700 ml-2">
                +{scopedMetrics.warningCount} เฝ้าระวัง
              </span>
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              {scopedMetrics.topBottleneckWave
                ? `หนักสุด: ${scopedMetrics.topBottleneckWave.waveNo} · ${scopedMetrics.topBottleneckWave.bottleneckLabel}`
                : scopedMetrics.matchedWaves > 0
                ? 'ทุกเวฟที่จับคู่ไหลลื่นปกติ'
                : 'รอจับคู่ข้อมูลเติม–จัด'}
            </p>
          </div>
        </div>

        {/* Calendar (DATA Column), Status Filter & Zoom Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Interactive Day/Month/Year Calendar driven by DATA column */}
            <GanttCalendarPicker
              selectedDateKey={selectedDateKey}
              onSelectDateKey={setSelectedDateKey}
              dateOptions={dateOptions}
              activeYearMonth={pickingYearMonth}
              onChangeYearMonth={onChangePickingYearMonth}
              totalWaveCount={activeCombinedWaves.length}
            />

            {/* Segmented Status Filter */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 border border-slate-200/80">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${activeCombinedWaves.length})` },
                  { id: 'bottlenecks', label: 'เฉพาะจุดคอขวด' },
                  { id: 'matched', label: 'จับคู่เติม–จัด' },
                  { id: 'unmatched', label: 'รอจับคู่' },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหา Wave No..."
                className="pl-8 pr-3 py-2 rounded-xl bg-white/85 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-36 font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="เรียงลำดับเวฟ"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as GanttSortKey)}
              className="px-3 py-2 rounded-xl bg-white/85 border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
            >
              <option value="startTime">เรียงตามเวลาเริ่มเวฟ</option>
              <option value="severity">เรียงตามความรุนแรงคอขวด</option>
              <option value="cycleTime">เรียงตาม Cycle Time รวม</option>
              <option value="cases">เรียงตามปริมาณ Cases</option>
              <option value="waveNo">เรียงตาม Wave No.</option>
            </select>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 border border-slate-200/80">
              {([100, 150, 220] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomLevel(z)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    zoomLevel === z
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {z}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Gantt Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 px-1">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
              <span>งานเติม (Replenishment · {selectedCategoriesLabel})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2.5 rounded-xs bg-violet-600 inline-block" />
              <span>งานจัด (Picking · จากไฟล์ที่นำเข้า)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2.5 rounded-xs bg-rose-200 border border-rose-500 inline-block" />
              <span>งานจัดติดคอขวดรุนแรง (พื้นหลังสีแดงอ่อน: เวลาเริ่มจัด ↔ เวลาจบเติม)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500 inline-block" />
              <span>เติมจบก่อนจัด (สีเขียว)</span>
            </span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono-tabular">
            พื้นหลังกะ: เช้า (05:00–17:00) · ดึก (17:00–05:00)
          </span>
        </div>

        {/* Dual-Track Interactive Gantt Chart */}
        {filteredWaves.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/50 py-14 px-6 text-center space-y-3">
            <GanttChartSquare className="w-9 h-9 text-slate-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                ยังไม่มีข้อมูล Timeline สำหรับเงื่อนไขที่เลือก
              </p>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                นำเข้าไฟล์งานจัดที่มีคอลัมน์ DATA, Wave.No, Start, End, TASK หรือเลือกวัน/กลุ่มงานอื่นจากตัวกรองด้านบน
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าไฟล์งานจัด</span>
              </button>
              <button
                type="button"
                onClick={onLoadSamplePicking}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                <span>โหลดตัวอย่างงานจัด</span>
              </button>
              {(selectedDateKey !== 'all' || selectedCategories.length > 0 || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDateKey('all');
                    setSelectedCategories([]);
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <span>รีเซ็ตตัวกรองทั้งหมด</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white/65 overflow-hidden">
            <div className="overflow-x-auto glass-scroll">
              <div
                style={{ minWidth: `${Math.max(880, 960 * (zoomLevel / 100))}px` }}
                className="divide-y divide-slate-200/70"
              >
                {/* Timeline Header Ruler (Removed "Cases (เติม/จัด)") */}
                <div className="flex items-stretch bg-white/95 border-b border-slate-200/90 sticky top-0 z-10">
                  <div className="w-60 sm:w-64 shrink-0 px-4 py-2.5 border-r border-slate-200/80 bg-white/95 sticky left-0 z-20 flex items-center text-xs font-semibold text-slate-700">
                    <span>Wave No. · สถานะ</span>
                  </div>
                  <div className="flex-1 relative h-11 overflow-hidden">
                    {axisData.ticks.map((t, idx) => (
                      <div
                        key={idx}
                        style={{ left: `${t.pct}%` }}
                        className="absolute top-0 bottom-0 border-l border-slate-200/80 pl-1.5 flex flex-col justify-center pointer-events-none"
                      >
                        <span className="font-mono-tabular text-[10px] font-semibold text-slate-600 leading-tight whitespace-nowrap">
                          {t.label}
                        </span>
                        {t.subLabel && (
                          <span className="font-mono-tabular text-[9px] text-sky-700 font-medium leading-tight whitespace-nowrap">
                            {t.subLabel}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Wave Gantt Rows */}
                {filteredWaves.map((w) => {
                  const meta = getSeverityMeta(w.severity);
                  const isSelected = selectedWaveKey === w.key;
                  const { minTs, spanMs } = timeBounds;

                  const replLeftPct =
                    w.replenishStart && w.replenishEnd
                      ? ((w.replenishStart.getTime() - minTs) / spanMs) * 100
                      : 0;
                  const replWidthPct =
                    w.replenishStart && w.replenishEnd
                      ? Math.max(
                          0.8,
                          ((w.replenishEnd.getTime() - w.replenishStart.getTime()) /
                            spanMs) *
                            100
                        )
                      : 0;

                  const pickLeftPct =
                    w.pickingStart && w.pickingEnd
                      ? ((w.pickingStart.getTime() - minTs) / spanMs) * 100
                      : 0;
                  const pickWidthPct =
                    w.pickingStart && w.pickingEnd
                      ? Math.max(
                          0.8,
                          ((w.pickingEnd.getTime() - w.pickingStart.getTime()) /
                            spanMs) *
                            100
                        )
                      : 0;

                  // Soft light-red zone for Critical Bottleneck spanning between เวลาจบของเติม and เวลาเริ่มของจัด
                  const hasCriticalRedZone =
                    w.severity === 'critical' &&
                    Boolean(w.replenishEnd && w.pickingStart);
                  const redZoneStartTs = hasCriticalRedZone
                    ? Math.min(w.replenishEnd!.getTime(), w.pickingStart!.getTime())
                    : 0;
                  const redZoneEndTs = hasCriticalRedZone
                    ? Math.max(w.replenishEnd!.getTime(), w.pickingStart!.getTime())
                    : 0;
                  const redZoneLeftPct = hasCriticalRedZone
                    ? ((redZoneStartTs - minTs) / spanMs) * 100
                    : 0;
                  const redZoneWidthPct = hasCriticalRedZone
                    ? Math.max(0.6, ((redZoneEndTs - redZoneStartTs) / spanMs) * 100)
                    : 0;

                  return (
                    <div
                      key={w.key}
                      onClick={() =>
                        setSelectedWaveKey(isSelected ? null : w.key)
                      }
                      onMouseMove={(e) =>
                        setHoveredWave({
                          wave: w,
                          x: e.clientX,
                          y: e.clientY,
                        })
                      }
                      onMouseLeave={() => setHoveredWave(null)}
                      className={`flex items-stretch transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50/90'
                          : meta.rowHighlight || 'hover:bg-white/90'
                      }`}
                    >
                      {/* Sticky Left Wave Info (Removed Cases เติม/จัด; Green highlight when healthy) */}
                      <div
                        className={`w-60 sm:w-64 shrink-0 px-4 py-2 border-r border-slate-200/80 sticky left-0 z-10 flex flex-col justify-center gap-0.5 ${
                          isSelected ? 'bg-sky-50/95' : meta.leftCellBg
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono-tabular text-xs font-bold truncate ${meta.waveNoClass}`}
                          >
                            {w.waveNo}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-slate-500 whitespace-nowrap">
                            {w.dateDisplay}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 truncate font-medium">
                            {meta.icon}
                            <span className={`${meta.textClass} truncate`}>
                              {w.bottleneckLabel}
                            </span>
                          </span>
                          {w.pickingSheetName && (
                            <span className="font-mono-tabular text-[10px] text-slate-400 whitespace-nowrap">
                              S.{w.pickingSheetName}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Dual-Track Timeline Area (Replenish & Picking stacked closely) */}
                      <div className="flex-1 relative py-1.5 min-h-[48px] flex flex-col justify-center gap-[2px]">
                        {/* Day/Night Background Bands */}
                        {axisData.bands.map((band, bIdx) => (
                          <div
                            key={bIdx}
                            style={{
                              left: `${band.leftPct}%`,
                              width: `${band.widthPct}%`,
                            }}
                            className={`absolute top-0 bottom-0 pointer-events-none ${
                              band.shift === 'day'
                                ? 'bg-amber-50/40'
                                : 'bg-indigo-50/40'
                            }`}
                          />
                        ))}

                        {/* Vertical Gridlines */}
                        {axisData.ticks.map((t, tIdx) => (
                          <div
                            key={tIdx}
                            style={{ left: `${t.pct}%` }}
                            className="absolute top-0 bottom-0 border-l border-slate-200/50 pointer-events-none"
                          />
                        ))}

                        {/* Soft Light-Red Background between เวลาจบของเติม and เวลาเริ่มของจัด for Critical Bottleneck */}
                        {hasCriticalRedZone && (
                          <div
                            style={{
                              left: `${redZoneLeftPct}%`,
                              width: `${redZoneWidthPct}%`,
                            }}
                            className="absolute top-0 bottom-0 bg-rose-200/80 border-x-2 border-rose-500/85 pointer-events-none z-0"
                          />
                        )}

                        {/* Track 1: Replenishment Bar (Teal) */}
                        <div className="relative h-4 flex items-center z-10">
                          {w.hasReplenish && w.replenishStart && w.replenishEnd ? (
                            <div
                              style={{
                                left: `${replLeftPct}%`,
                                width: `${replWidthPct}%`,
                              }}
                              className="absolute h-4 rounded-sm bg-teal-600 text-white text-[10px] font-mono-tabular font-semibold px-1.5 flex items-center justify-between overflow-hidden shadow-2xs"
                            >
                              <span className="truncate">
                                เติม {formatTimeOnly(w.replenishStart).slice(0, 5)}–
                                {formatTimeOnly(w.replenishEnd).slice(0, 5)} ({w.replenishCases})
                              </span>
                            </div>
                          ) : (
                            <span className="ml-2 text-[10px] text-slate-400 italic">
                              ไม่มีงานเติม
                            </span>
                          )}
                        </div>

                        {/* Track 2: Picking Bar (Violet - placed closely right below Teal bar) */}
                        <div className="relative h-4 flex items-center z-10">
                          {w.hasPicking && w.pickingStart && w.pickingEnd ? (
                            <div
                              style={{
                                left: `${pickLeftPct}%`,
                                width: `${pickWidthPct}%`,
                                backgroundColor: meta.barPickColor,
                              }}
                              className="absolute h-4 rounded-sm text-white text-[10px] font-mono-tabular font-semibold px-1.5 flex items-center justify-between overflow-hidden shadow-2xs"
                            >
                              <span className="truncate">
                                จัด {formatTimeOnly(w.pickingStart).slice(0, 5)}–
                                {formatTimeOnly(w.pickingEnd).slice(0, 5)} ({w.pickingCases})
                              </span>
                            </div>
                          ) : (
                            <span className="ml-2 text-[10px] text-slate-400 italic">
                              รอนำเข้างานจัด
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Selected Wave Detail Strip */}
        {selectedWaveDetail && (
          <div className="liquid-glass-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <span className="font-mono-tabular">{selectedWaveDetail.waveNo}</span>
                <span className="text-slate-400">·</span>
                <span className="text-xs font-medium text-slate-600">
                  วันที่ {selectedWaveDetail.dateDisplay}
                  {selectedWaveDetail.pickingSheetName
                    ? ` (Sheet ${selectedWaveDetail.pickingSheetName})`
                    : ''}
                </span>
              </div>
              <p className="text-xs text-slate-700">
                {selectedWaveDetail.bottleneckLabel} — {selectedWaveDetail.bottleneckDetail}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs font-mono-tabular">
              <div>
                <p className="text-[10px] text-slate-500">Cycle Time เติม</p>
                <p className="font-bold text-teal-700">
                  {selectedWaveDetail.hasReplenish
                    ? formatDurationThai(selectedWaveDetail.replenishDurationMs)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Cycle Time จัด</p>
                <p className="font-bold text-violet-700">
                  {selectedWaveDetail.hasPicking
                    ? formatDurationThai(selectedWaveDetail.pickingDurationMs)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">End-to-End</p>
                <p className="font-bold text-slate-900">
                  {formatDurationThai(selectedWaveDetail.endToEndCycleMs)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Overlap</p>
                <p className="font-bold text-rose-700">
                  {selectedWaveDetail.overlapMs > 0
                    ? `${formatDurationThai(selectedWaveDetail.overlapMs)} (${selectedWaveDetail.overlapPercentOfPicking.toFixed(0)}%)`
                    : '0 นาที'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Cycle Time & Cases Comparison Bar Strip */}
        {filteredWaves.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                เปรียบเทียบปริมาณงาน (Cases: งานเติม vs งานจัด TASK) และรอบเวลาทำงาน (Cycle Time)
              </h3>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  แสดง {displayedComparisonCards.length} / {filteredWaves.length} เวฟ
                </span>
                {filteredWaves.length > 12 && (
                  <button
                    type="button"
                    onClick={() => setShowAllComparisonCards((v) => !v)}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                  >
                    {showAllComparisonCards ? 'ย่อเหลือ 12 เวฟ' : `แสดงทั้งหมด (${filteredWaves.length})`}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {displayedComparisonCards.map((w) => {
                const replPct = (w.replenishCases / maxCasesInFiltered) * 100;
                const pickPct = (w.pickingCases / maxCasesInFiltered) * 100;
                const meta = getSeverityMeta(w.severity);
                return (
                  <div
                    key={w.key}
                    onClick={() =>
                      setSelectedWaveKey(selectedWaveKey === w.key ? null : w.key)
                    }
                    className="liquid-glass-subtle rounded-2xl p-3.5 space-y-2 cursor-pointer hover:bg-white/85 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-slate-900 truncate">
                        {w.waveNo}
                        <span className="ml-1.5 font-normal text-[10px] text-slate-500">
                          {w.dateDisplay}
                        </span>
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${meta.textClass}`}>
                        {meta.icon}
                        <span className="truncate max-w-[140px]">{w.bottleneckLabel}</span>
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px] font-mono-tabular">
                      <div>
                        <div className="flex justify-between text-slate-600 mb-0.5">
                          <span>เติม ({w.hasReplenish ? formatDurationThai(w.replenishDurationMs) : '—'})</span>
                          <span className="font-bold text-teal-700">{w.replenishCases.toLocaleString()}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${Math.max(w.replenishCases > 0 ? 4 : 0, replPct)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600 mb-0.5">
                          <span>จัด TASK ({w.hasPicking ? formatDurationThai(w.pickingDurationMs) : '—'})</span>
                          <span className="font-bold text-violet-700">{w.pickingCases.toLocaleString()}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-600"
                            style={{
                              width: `${Math.max(w.pickingCases > 0 ? 4 : 0, pickPct)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Detailed Cycle Time, Cases & Bottleneck Analysis Table */}
        {filteredWaves.length > 0 && (
          <div className="overflow-x-auto glass-scroll rounded-2xl border border-slate-200/80 bg-white/60">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-white/85 text-slate-700">
                  <th className="text-left px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort('waveNo')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>Wave No.</span>
                      {renderSortIcon('waveNo')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                    วันที่ (DATA)
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap text-teal-800">
                    งานเติม (Start–End)
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap text-teal-800">
                    Cycle เติม
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap text-teal-800">
                    เติม (Cases)
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap text-violet-800">
                    งานจัด (Start–End)
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap text-violet-800">
                    Cycle จัด
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap text-violet-800">
                    จัด (TASK)
                  </th>
                  <th className="text-right px-3 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort('cycleTime')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>End-to-End</span>
                      {renderSortIcon('cycleTime')}
                    </button>
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">
                    Overlap
                  </th>
                  <th className="text-left px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort('severity')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>จุดคอขวด (Bottleneck)</span>
                      {renderSortIcon('severity')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {filteredWaves.map((w) => {
                  const meta = getSeverityMeta(w.severity);
                  const isSelected = selectedWaveKey === w.key;
                  return (
                    <tr
                      key={w.key}
                      onClick={() => setSelectedWaveKey(isSelected ? null : w.key)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-sky-50/90' : meta.rowHighlight || 'hover:bg-white/90'
                      }`}
                    >
                      <td className={`px-4 py-2.5 font-mono-tabular font-bold whitespace-nowrap ${meta.waveNoClass}`}>
                        {w.waveNo}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {w.dateDisplay}
                        {w.pickingSheetName ? ` (S.${w.pickingSheetName})` : ''}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {w.replenishStart && w.replenishEnd
                          ? `${formatTimeOnly(w.replenishStart)} – ${formatTimeOnly(w.replenishEnd)}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-medium text-teal-700 whitespace-nowrap">
                        {w.hasReplenish ? formatDurationThai(w.replenishDurationMs) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-bold text-teal-800 whitespace-nowrap">
                        {w.replenishCases.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {w.pickingStart && w.pickingEnd
                          ? `${formatTimeOnly(w.pickingStart)} – ${formatTimeOnly(w.pickingEnd)}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-medium text-violet-700 whitespace-nowrap">
                        {w.hasPicking ? formatDurationThai(w.pickingDurationMs) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-bold text-violet-800 whitespace-nowrap">
                        {w.pickingCases.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatDurationThai(w.endToEndCycleMs)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                        {w.overlapMs > 0 ? (
                          <span className="text-rose-700 font-semibold">
                            {formatDurationThai(w.overlapMs)} ({w.overlapPercentOfPicking.toFixed(0)}%)
                          </span>
                        ) : (
                          '0 นาที'
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-start gap-1.5">
                          {meta.icon}
                          <div>
                            <p className={`font-semibold ${meta.textClass} whitespace-nowrap`}>
                              {w.bottleneckLabel}
                            </p>
                            <p className="text-[11px] text-slate-500 leading-snug">
                              {w.bottleneckDetail}
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Floating Hover Tooltip */}
      {hoveredWave && (
        <div
          style={{
            left: Math.min(window.innerWidth - 330, hoveredWave.x + 14),
            top: Math.max(12, Math.min(window.innerHeight - 230, hoveredWave.y - 20)),
          }}
          className="fixed z-50 w-80 pointer-events-none rounded-2xl bg-slate-900/95 text-white p-3.5 shadow-xl border border-white/15 space-y-2 text-xs"
        >
          <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
            <span className="font-mono-tabular font-bold text-sm">
              {hoveredWave.wave.waveNo}
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-300">
              {hoveredWave.wave.dateDisplay}
              {hoveredWave.wave.pickingSheetName
                ? ` · Sheet ${hoveredWave.wave.pickingSheetName}`
                : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
            <div>
              <p className="text-teal-300 font-semibold">งานเติม (Replenish)</p>
              <p>
                {hoveredWave.wave.replenishStart && hoveredWave.wave.replenishEnd
                  ? `${formatFullDateTime(hoveredWave.wave.replenishStart).slice(11)} – ${formatFullDateTime(hoveredWave.wave.replenishEnd).slice(11)}`
                  : 'ไม่มีข้อมูล'}
              </p>
              <p className="text-slate-300">
                {hoveredWave.wave.replenishCases.toLocaleString()} Cases ·{' '}
                {hoveredWave.wave.hasReplenish
                  ? formatDurationThai(hoveredWave.wave.replenishDurationMs)
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-violet-300 font-semibold">งานจัด (Picking)</p>
              <p>
                {hoveredWave.wave.pickingStart && hoveredWave.wave.pickingEnd
                  ? `${formatFullDateTime(hoveredWave.wave.pickingStart).slice(11)} – ${formatFullDateTime(hoveredWave.wave.pickingEnd).slice(11)}`
                  : 'ไม่มีข้อมูล'}
              </p>
              <p className="text-slate-300">
                {hoveredWave.wave.pickingCases.toLocaleString()} TASK ·{' '}
                {hoveredWave.wave.hasPicking
                  ? formatDurationThai(hoveredWave.wave.pickingDurationMs)
                  : '—'}
              </p>
            </div>
          </div>
          <div className="pt-1 border-t border-white/15 text-[11px] space-y-0.5">
            <p className="font-semibold text-amber-300">
              {hoveredWave.wave.bottleneckLabel}
            </p>
            <p className="text-slate-300">{hoveredWave.wave.bottleneckDetail}</p>
          </div>
        </div>
      )}
    </div>
  );
};
