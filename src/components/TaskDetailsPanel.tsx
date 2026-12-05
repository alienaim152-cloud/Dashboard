import React, { useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  Moon,
  Search,
  Sun,
  Tag,
  User,
  Waves,
  X,
} from 'lucide-react';
import { RP20Record, TaskCategoryKey, UploadedFileInfo } from '../types/rp20';
import {
  formatDurationThai,
  formatFullDateTime,
  formatTimeOnly,
  isReplenishCategory,
} from '../utils/analytics';
import {
  EXCEL_COLORS,
  ExcelTableIdAllocator,
  addSheetBanner,
  addStyledExcelTable,
  applyTrackedColumnWidths,
  downloadWorkbookBuffer,
  getCategoryKeyPalette,
  solidFill,
} from '../utils/excelExport';

interface TaskDetailsPanelProps {
  records: RP20Record[];
  uploadedFiles: UploadedFileInfo[];
  selectedTaskDescription: string;
  selectedUser: string;
  selectedWave: string;
  onSelectTaskDescription: (desc: string) => void;
  onSelectUser: (user: string) => void;
  onSelectWave: (waveNo: string) => void;
}

type DetailTab = 'summary' | 'log' | 'lpn';
type SummarySortKey =
  | 'category'
  | 'taskDescription'
  | 'startTime'
  | 'endTime'
  | 'durationMs'
  | 'uniqueUsers'
  | 'ratePerHour'
  | 'count';
type LogSortKey =
  | 'updateDate'
  | 'category'
  | 'taskDescription'
  | 'byUser'
  | 'waveNo'
  | 'lpnFacilityStatus';

const CATEGORY_DOT_COLORS: Record<TaskCategoryKey, string> = {
  Putaway: '#0284c7',
  OVF: '#0d9488',
  'FULL CASE': '#4f46e5',
  'BREAK CASE': '#d97706',
  BULK: '#059669',
  Other: '#64748b',
};

interface TaskDescriptionRow {
  taskDescription: string;
  category: TaskCategoryKey;
  count: number;
  sharePercent: number;
  dayCount: number;
  nightCount: number;
  uniqueUsers: number;
  uniqueWaves: number;
  startTime: Date;
  endTime: Date;
  durationMs: number;
  ratePerHour: number;
  lpnStatuses: { status: string; count: number }[];
}

export const TaskDetailsPanel: React.FC<TaskDetailsPanelProps> = ({
  records,
  uploadedFiles,
  selectedTaskDescription,
  selectedUser,
  selectedWave,
  onSelectTaskDescription,
  onSelectUser,
  onSelectWave,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('summary');
  const [searchQuery, setSearchQuery] = useState('');
  const [lpnFilter, setLpnFilter] = useState<string>('all');
  const [summarySortKey, setSummarySortKey] = useState<SummarySortKey>('count');
  const [summarySortDir, setSummarySortDir] = useState<'asc' | 'desc'>('desc');
  const [logSortKey, setLogSortKey] = useState<LogSortKey>('updateDate');
  const [logSortDir, setLogSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [inspectedRecord, setInspectedRecord] = useState<RP20Record | null>(null);

  // Overall strip stats
  const overviewStats = useMemo(() => {
    const descCounts = new Map<string, number>();
    const lpnCounts = new Map<string, number>();
    const waveSet = new Set<string>();
    const fileSet = new Set<string>();
    let putawayCount = 0;
    let replenishCount = 0;
    let minTs = Infinity;
    let maxTs = -Infinity;

    for (const r of records) {
      descCounts.set(r.taskDescription, (descCounts.get(r.taskDescription) || 0) + 1);
      const lpn = (r.lpnFacilityStatus || '').trim() || 'ไม่ระบุ';
      lpnCounts.set(lpn, (lpnCounts.get(lpn) || 0) + 1);
      const w = (r.waveNo || '').trim();
      if (w && w.toLowerCase() !== 'unassigned') waveSet.add(w);
      fileSet.add(r.sourceFile);
      if (r.category === 'Putaway') putawayCount++;
      else if (isReplenishCategory(r.category)) replenishCount++;
      const ts = r.updateDate.getTime();
      if (ts < minTs) minTs = ts;
      if (ts > maxTs) maxTs = ts;
    }

    let topDesc = '—';
    let topDescCount = 0;
    for (const [d, c] of descCounts.entries()) {
      if (c > topDescCount) {
        topDesc = d;
        topDescCount = c;
      }
    }

    let topLpn = '—';
    let topLpnCount = 0;
    for (const [l, c] of lpnCounts.entries()) {
      if (c > topLpnCount) {
        topLpn = l;
        topLpnCount = c;
      }
    }

    const total = records.length || 1;
    return {
      total: records.length,
      distinctDescs: descCounts.size,
      topDesc,
      topDescCount,
      distinctLpns: lpnCounts.size,
      topLpn,
      topLpnCount,
      lpnList: Array.from(lpnCounts.entries())
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => b.count - a.count),
      putawayCount,
      putawayPct: (putawayCount / total) * 100,
      replenishCount,
      replenishPct: (replenishCount / total) * 100,
      startTime: Number.isFinite(minTs) ? new Date(minTs) : null,
      endTime: Number.isFinite(maxTs) ? new Date(maxTs) : null,
      spanMs: Number.isFinite(minTs) && Number.isFinite(maxTs) ? Math.max(0, maxTs - minTs) : 0,
      waveCount: waveSet.size,
      activeFileCount: fileSet.size,
    };
  }, [records]);

  // Task Description grouped rows
  const descriptionRows = useMemo<TaskDescriptionRow[]>(() => {
    const map = new Map<
      string,
      {
        category: TaskCategoryKey;
        count: number;
        dayCount: number;
        nightCount: number;
        users: Set<string>;
        waves: Set<string>;
        minTs: number;
        maxTs: number;
        lpnMap: Map<string, number>;
      }
    >();

    for (const r of records) {
      const ts = r.updateDate.getTime();
      let entry = map.get(r.taskDescription);
      if (!entry) {
        entry = {
          category: r.category,
          count: 0,
          dayCount: 0,
          nightCount: 0,
          users: new Set(),
          waves: new Set(),
          minTs: ts,
          maxTs: ts,
          lpnMap: new Map(),
        };
        map.set(r.taskDescription, entry);
      }
      entry.count++;
      if (r.shift === 'day') entry.dayCount++;
      else entry.nightCount++;
      entry.users.add(r.byUser);
      const w = (r.waveNo || '').trim();
      if (w && w.toLowerCase() !== 'unassigned') entry.waves.add(w);
      if (ts < entry.minTs) entry.minTs = ts;
      if (ts > entry.maxTs) entry.maxTs = ts;
      const lpn = (r.lpnFacilityStatus || '').trim() || 'ไม่ระบุ';
      entry.lpnMap.set(lpn, (entry.lpnMap.get(lpn) || 0) + 1);
    }

    const totalAll = records.length || 1;
    const q = searchQuery.trim().toLowerCase();

    const rows: TaskDescriptionRow[] = [];
    for (const [taskDescription, v] of map.entries()) {
      if (
        q &&
        !taskDescription.toLowerCase().includes(q) &&
        !v.category.toLowerCase().includes(q)
      ) {
        continue;
      }
      const durationMs = Math.max(0, v.maxTs - v.minTs);
      const durationHours = durationMs / (1000 * 60 * 60);
      const effectiveHours = durationHours > 0.016 ? durationHours : v.count > 1 ? 1 / 60 : 0;
      const ratePerHour = effectiveHours > 0 ? v.count / effectiveHours : v.count;

      rows.push({
        taskDescription,
        category: v.category,
        count: v.count,
        sharePercent: (v.count / totalAll) * 100,
        dayCount: v.dayCount,
        nightCount: v.nightCount,
        uniqueUsers: v.users.size,
        uniqueWaves: v.waves.size,
        startTime: new Date(v.minTs),
        endTime: new Date(v.maxTs),
        durationMs,
        ratePerHour,
        lpnStatuses: Array.from(v.lpnMap.entries())
          .map(([status, count]) => ({ status, count }))
          .sort((a, b) => b.count - a.count),
      });
    }

    rows.sort((a, b) => {
      let cmp = 0;
      switch (summarySortKey) {
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
        case 'taskDescription':
          cmp = a.taskDescription.localeCompare(b.taskDescription);
          break;
        case 'startTime':
          cmp = a.startTime.getTime() - b.startTime.getTime();
          break;
        case 'endTime':
          cmp = a.endTime.getTime() - b.endTime.getTime();
          break;
        case 'durationMs':
          cmp = a.durationMs - b.durationMs;
          break;
        case 'uniqueUsers':
          cmp = a.uniqueUsers - b.uniqueUsers;
          break;
        case 'ratePerHour':
          cmp = a.ratePerHour - b.ratePerHour;
          break;
        case 'count':
          cmp = a.count - b.count;
          break;
      }
      return summarySortDir === 'asc' ? cmp : -cmp;
    });

    return rows;
  }, [records, searchQuery, summarySortKey, summarySortDir]);

  // Filtered & sorted individual task records
  const logRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = records.filter((r) => {
      if (lpnFilter !== 'all') {
        const lpn = (r.lpnFacilityStatus || '').trim() || 'ไม่ระบุ';
        if (lpn !== lpnFilter) return false;
      }
      if (!q) return true;
      return (
        r.taskDescription.toLowerCase().includes(q) ||
        r.byUser.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.waveNo || '').toLowerCase().includes(q) ||
        (r.lpnFacilityStatus || '').toLowerCase().includes(q) ||
        r.sourceFile.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (logSortKey) {
        case 'updateDate':
          cmp = a.updateDate.getTime() - b.updateDate.getTime();
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
        case 'taskDescription':
          cmp = a.taskDescription.localeCompare(b.taskDescription);
          break;
        case 'byUser':
          cmp = a.byUser.localeCompare(b.byUser);
          break;
        case 'waveNo':
          cmp = (a.waveNo || '').localeCompare(b.waveNo || '');
          break;
        case 'lpnFacilityStatus':
          cmp = (a.lpnFacilityStatus || '').localeCompare(b.lpnFacilityStatus || '');
          break;
      }
      return logSortDir === 'asc' ? cmp : -cmp;
    });
  }, [records, searchQuery, lpnFilter, logSortKey, logSortDir]);

  // LPN & Source File details for Tab 3
  const lpnBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        dayCount: number;
        nightCount: number;
        users: Set<string>;
        categories: Map<TaskCategoryKey, number>;
        minTs: number;
        maxTs: number;
      }
    >();
    for (const r of records) {
      const lpn = (r.lpnFacilityStatus || '').trim() || 'ไม่ระบุ';
      const ts = r.updateDate.getTime();
      let entry = map.get(lpn);
      if (!entry) {
        entry = {
          count: 0,
          dayCount: 0,
          nightCount: 0,
          users: new Set(),
          categories: new Map(),
          minTs: ts,
          maxTs: ts,
        };
        map.set(lpn, entry);
      }
      entry.count++;
      if (r.shift === 'day') entry.dayCount++;
      else entry.nightCount++;
      entry.users.add(r.byUser);
      entry.categories.set(r.category, (entry.categories.get(r.category) || 0) + 1);
      if (ts < entry.minTs) entry.minTs = ts;
      if (ts > entry.maxTs) entry.maxTs = ts;
    }

    const total = records.length || 1;
    return Array.from(map.entries())
      .map(([status, v]) => ({
        status,
        count: v.count,
        sharePercent: (v.count / total) * 100,
        dayCount: v.dayCount,
        nightCount: v.nightCount,
        uniqueUsers: v.users.size,
        topCategory:
          Array.from(v.categories.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Other',
        startTime: new Date(v.minTs),
        endTime: new Date(v.maxTs),
      }))
      .sort((a, b) => b.count - a.count);
  }, [records]);

  const fileBreakdown = useMemo(() => {
    const filteredCountMap = new Map<
      string,
      { count: number; minTs: number; maxTs: number }
    >();
    for (const r of records) {
      const ts = r.updateDate.getTime();
      const cur = filteredCountMap.get(r.sourceFile);
      if (!cur) {
        filteredCountMap.set(r.sourceFile, { count: 1, minTs: ts, maxTs: ts });
      } else {
        cur.count++;
        if (ts < cur.minTs) cur.minTs = ts;
        if (ts > cur.maxTs) cur.maxTs = ts;
      }
    }
    return uploadedFiles.map((f) => {
      const match = filteredCountMap.get(f.name);
      return {
        ...f,
        filteredCount: match?.count || 0,
        startTime: match ? new Date(match.minTs) : null,
        endTime: match ? new Date(match.maxTs) : null,
      };
    });
  }, [uploadedFiles, records]);

  // Pagination clamp
  const totalPages = Math.max(1, Math.ceil(logRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return logRecords.slice(startIdx, startIdx + pageSize);
  }, [logRecords, safePage, pageSize]);

  const handleSummarySort = (key: SummarySortKey) => {
    if (summarySortKey === key) {
      setSummarySortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSummarySortKey(key);
      setSummarySortDir(key === 'taskDescription' || key === 'category' ? 'asc' : 'desc');
    }
  };

  const handleLogSort = (key: LogSortKey) => {
    if (logSortKey === key) {
      setLogSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setLogSortKey(key);
      setLogSortDir(key === 'updateDate' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const renderSummarySortIcon = (key: SummarySortKey) => {
    if (summarySortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return summarySortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600 shrink-0" />
    );
  };

  const renderLogSortIcon = (key: LogSortKey) => {
    if (logSortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return logSortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600 shrink-0" />
    );
  };

  const handleExportDetailsExcel = async () => {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'RP20 Pulse';
    wb.created = new Date();
    const allocator = new ExcelTableIdAllocator();

    // Sheet 1: สรุปตามหัวข้องาน
    const wsSummary = wb.addWorksheet('สรุปตามหัวข้องาน', {
      properties: { tabColor: { argb: EXCEL_COLORS.sky600 } },
    });
    const summaryWidthTracker = new Map<number, number>();
    addSheetBanner(
      wsSummary,
      1,
      12,
      'สรุปรายละเอียดข้อมูลงานตามหัวข้อ (Task Description Summary)',
      EXCEL_COLORS.sky700,
      undefined,
      `${descriptionRows.length} หัวข้องาน`
    );

    const totalTasks = descriptionRows.reduce((s, r) => s + r.count, 0);
    const totalDay = descriptionRows.reduce((s, r) => s + r.dayCount, 0);
    const totalNight = descriptionRows.reduce((s, r) => s + r.nightCount, 0);
    const totalUniqueUsers = new Set(records.map((r) => r.byUser)).size;

    addStyledExcelTable(wsSummary, {
      allocator,
      tableNamePrefix: 'TaskDescSummary',
      startRow: 3,
      headers: [
        'กลุ่มงาน (Category)',
        'Task Description',
        'จำนวนงาน',
        'สัดส่วน (%)',
        'เวลาเริ่ม',
        'เวลาจบ',
        'ระยะเวลา',
        'กะเช้า',
        'กะดึก',
        'พนักงาน (คน)',
        'เฉลี่ย (งาน/ชม.)',
        'สถานะ LPN ที่พบ',
      ],
      rows: descriptionRows.map((row) => [
        row.category,
        row.taskDescription,
        row.count,
        Number(row.sharePercent.toFixed(1)),
        formatFullDateTime(row.startTime),
        formatFullDateTime(row.endTime),
        formatDurationThai(row.durationMs),
        row.dayCount,
        row.nightCount,
        row.uniqueUsers,
        Number(row.ratePerHour.toFixed(1)),
        row.lpnStatuses.map((s) => `${s.status} (${s.count})`).join(', '),
      ]),
      theme: 'TableStyleMedium2',
      headerFillArgb: EXCEL_COLORS.sky700,
      numFmts: [
        undefined,
        undefined,
        '#,##0',
        '0.0',
        undefined,
        undefined,
        undefined,
        '#,##0',
        '#,##0',
        '#,##0',
        '#,##0.0',
        undefined,
      ],
      alignments: [
        'center',
        'left',
        'right',
        'right',
        'center',
        'center',
        'center',
        'right',
        'right',
        'right',
        'right',
        'left',
      ],
      styleHeaderCell: (cell, colIdx) => {
        if (colIdx === 7) cell.fill = solidFill(EXCEL_COLORS.amber600);
        else if (colIdx === 8) cell.fill = solidFill(EXCEL_COLORS.indigo700);
      },
      styleBodyCell: (cell, rowIdx, colIdx) => {
        const rowItem = descriptionRows[rowIdx];
        if (!rowItem) return;
        if (colIdx === 0) {
          const pal = getCategoryKeyPalette(rowItem.category);
          cell.fill = solidFill(pal.badgeBg);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: pal.badgeText } };
        } else if (colIdx === 1 || colIdx === 2) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        } else if (colIdx === 7) {
          cell.fill = solidFill(EXCEL_COLORS.amber50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.amber800 } };
        } else if (colIdx === 8) {
          cell.fill = solidFill(EXCEL_COLORS.indigo50);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.indigo800 } };
        }
      },
      footerRows: [
        {
          values: [
            'รวมทั้งหมด',
            `${descriptionRows.length} หัวข้อ`,
            totalTasks,
            totalTasks > 0 ? 100 : 0,
            '—',
            '—',
            '—',
            totalDay,
            totalNight,
            totalUniqueUsers,
            '—',
            '',
          ],
          fillArgb: EXCEL_COLORS.slate800,
          fontArgb: EXCEL_COLORS.white,
          borderArgb: EXCEL_COLORS.navy900,
          topBorderStyle: 'medium',
          bottomBorderStyle: 'medium',
          numFmts: [
            undefined,
            undefined,
            '#,##0',
            '0.0',
            undefined,
            undefined,
            undefined,
            '#,##0',
            '#,##0',
            '#,##0',
            undefined,
            undefined,
          ],
        },
      ],
      colWidthTracker: summaryWidthTracker,
    });
    wsSummary.views = [{ state: 'frozen', ySplit: 3 }];
    applyTrackedColumnWidths(wsSummary, summaryWidthTracker, 12, 48);

    // Sheet 2: รายการงานทั้งหมด
    const wsLog = wb.addWorksheet('รายการงานทั้งหมด', {
      properties: { tabColor: { argb: EXCEL_COLORS.indigo600 } },
    });
    const logWidthTracker = new Map<number, number>();
    addSheetBanner(
      wsLog,
      1,
      9,
      'รายการงานทั้งหมด (Task Execution Log)',
      EXCEL_COLORS.indigo700,
      undefined,
      `${logRecords.length.toLocaleString()} รายการ`
    );

    addStyledExcelTable(wsLog, {
      allocator,
      tableNamePrefix: 'TaskLogList',
      startRow: 3,
      headers: [
        'วัน-เวลาที่เสร็จงาน',
        'กลุ่มงาน',
        'Task Description',
        'By User',
        'Wave No.',
        'LPN Facility Status',
        'Task Status',
        'กะการทำงาน',
        'ไฟล์ต้นทาง',
      ],
      rows: logRecords.map((r) => [
        formatFullDateTime(r.updateDate),
        r.category,
        r.taskDescription,
        r.byUser,
        r.waveNo || '—',
        r.lpnFacilityStatus || '—',
        r.taskStatus,
        r.shift === 'day' ? 'กะเช้า' : 'กะดึก',
        r.sourceFile,
      ]),
      theme: 'TableStyleMedium9',
      headerFillArgb: EXCEL_COLORS.indigo700,
      alignments: [
        'center',
        'center',
        'left',
        'left',
        'center',
        'left',
        'center',
        'center',
        'left',
      ],
      styleBodyCell: (cell, rowIdx, colIdx) => {
        const rec = logRecords[rowIdx];
        if (!rec) return;
        if (colIdx === 1) {
          const pal = getCategoryKeyPalette(rec.category);
          cell.fill = solidFill(pal.badgeBg);
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: pal.badgeText } };
        } else if (colIdx === 3) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.navy900 } };
        } else if (colIdx === 7) {
          const isDay = rec.shift === 'day';
          cell.fill = solidFill(isDay ? EXCEL_COLORS.amber100 : EXCEL_COLORS.indigo100);
          cell.font = {
            name: 'Segoe UI',
            size: 10,
            bold: true,
            color: { argb: isDay ? EXCEL_COLORS.amber800 : EXCEL_COLORS.indigo800 },
          };
        }
      },
      colWidthTracker: logWidthTracker,
    });
    wsLog.views = [{ state: 'frozen', ySplit: 3 }];
    applyTrackedColumnWidths(wsLog, logWidthTracker, 12, 46);

    const stamp = new Date().toISOString().slice(0, 10);
    await downloadWorkbookBuffer(wb, `RP20-Task-Details-${stamp}.xlsx`);
  };

  return (
    <section
      aria-label="แถบรายละเอียดข้อมูลงานต่างๆ"
      className="liquid-glass rounded-3xl p-6 space-y-5"
    >
      {/* Top Title + Tab Bar + Export */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-sky-700" />
            <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
              แถบรายละเอียดข้อมูลงานต่างๆ (Task Details &amp; Log Explorer)
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            ตรวจสอบรายละเอียดงานแยกตามหัวข้อ Task Description · สถานะ LPN · พนักงาน · Wave No. และเวลาปฏิบัติงานจริงรายรายการ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setActiveTab('summary');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'summary'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              สรุปตามหัวข้องาน ({descriptionRows.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('log');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'log'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รายการงานทั้งหมด ({records.length.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lpn')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'lpn'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              สถานะ LPN &amp; ไฟล์ข้อมูล
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportDetailsExcel}
            disabled={records.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-xs font-semibold text-slate-800 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออกรายละเอียด (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Always-Visible Summary Strip (แถบสรุปข้อมูลงานต่างๆ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <span className="text-[11px] font-medium text-slate-600">
            หัวข้องาน (Task Description)
          </span>
          <p className="font-mono-tabular text-lg font-bold text-slate-900 mt-1">
            {overviewStats.distinctDescs} รูปแบบ
          </p>
          <p className="text-[11px] text-slate-600 truncate mt-0.5" title={overviewStats.topDesc}>
            สูงสุด: {overviewStats.topDesc} ({overviewStats.topDescCount.toLocaleString()})
          </p>
        </div>

        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <span className="text-[11px] font-medium text-slate-600">
            สถานะ LPN Facility Status
          </span>
          <p className="font-mono-tabular text-lg font-bold text-slate-900 mt-1">
            {overviewStats.distinctLpns} สถานะ
          </p>
          <p className="text-[11px] text-slate-600 truncate mt-0.5" title={overviewStats.topLpn}>
            หลัก: {overviewStats.topLpn} ({overviewStats.topLpnCount.toLocaleString()})
          </p>
        </div>

        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <span className="text-[11px] font-medium text-slate-600">
            ช่วงเวลาปฏิบัติงาน (Start – End)
          </span>
          <p className="font-mono-tabular text-base font-bold text-slate-900 mt-1.5">
            {overviewStats.startTime ? formatTimeOnly(overviewStats.startTime) : '—'} –{' '}
            {overviewStats.endTime ? formatTimeOnly(overviewStats.endTime) : '—'}
          </p>
          <p className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
            ระยะเวลาช่วงข้อมูล {formatDurationThai(overviewStats.spanMs)}
          </p>
        </div>

        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <span className="text-[11px] font-medium text-slate-600">
            งานเก็บ (Putaway) / งานเติม
          </span>
          <p className="font-mono-tabular text-base font-bold text-slate-900 mt-1.5">
            <span className="text-sky-700">{overviewStats.putawayCount.toLocaleString()}</span>
            <span className="text-slate-400 mx-1">/</span>
            <span className="text-teal-700">{overviewStats.replenishCount.toLocaleString()}</span>
          </p>
          <p className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
            เก็บ {overviewStats.putawayPct.toFixed(1)}% · เติม {overviewStats.replenishPct.toFixed(1)}%
          </p>
        </div>

        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <span className="text-[11px] font-medium text-slate-600">
            Wave &amp; แหล่งข้อมูล Excel
          </span>
          <p className="font-mono-tabular text-base font-bold text-slate-900 mt-1.5">
            {overviewStats.waveCount} Wave · {overviewStats.activeFileCount} ไฟล์
          </p>
          <p className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
            งานตามตัวกรอง {overviewStats.total.toLocaleString()} รายการ
          </p>
        </div>
      </div>

      {/* Filter & Search Sub-Bar for Tab 1 & Tab 2 */}
      {activeTab !== 'lpn' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  activeTab === 'summary'
                    ? 'ค้นหาหัวข้อ Task Description...'
                    : 'ค้นหา Task, พนักงาน, Wave, สถานะ LPN...'
                }
                className="pl-9 pr-8 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-64 sm:w-72"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {activeTab === 'log' && (
              <select
                value={lpnFilter}
                onChange={(e) => {
                  setLpnFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="all">
                  ทุก LPN Facility Status ({overviewStats.lpnList.length})
                </option>
                {overviewStats.lpnList.map((item) => (
                  <option key={item.status} value={item.status}>
                    {item.status} ({item.count.toLocaleString()})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {selectedTaskDescription !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectTaskDescription('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-medium hover:bg-sky-100 cursor-pointer whitespace-nowrap"
              >
                <span>Task: {selectedTaskDescription}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedUser !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectUser('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-medium hover:bg-sky-100 cursor-pointer whitespace-nowrap"
              >
                <span>พนักงาน: {selectedUser}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedWave !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectWave('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-medium hover:bg-sky-100 cursor-pointer whitespace-nowrap"
              >
                <span>Wave: {selectedWave}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Task Description Detailed Breakdown */}
      {activeTab === 'summary' && (
        <div className="overflow-x-auto glass-scroll rounded-2xl border border-slate-200/75 bg-white/60">
          {descriptionRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              ไม่พบข้อมูลหัวข้องานตามตัวกรองปัจจุบัน
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-white/85 text-slate-700">
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('category')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>กลุ่มงาน</span>
                      {renderSummarySortIcon('category')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-semibold min-w-[230px]">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('taskDescription')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>Task Description</span>
                      {renderSummarySortIcon('taskDescription')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-semibold min-w-[180px] whitespace-nowrap">
                    สถานะ LPN ที่พบ
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('startTime')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>เวลาเริ่ม</span>
                      {renderSummarySortIcon('startTime')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('endTime')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>เวลาจบ</span>
                      {renderSummarySortIcon('endTime')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('durationMs')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      <span>ระยะเวลา</span>
                      {renderSummarySortIcon('durationMs')}
                    </button>
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">
                    กะเช้า / กะดึก
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('uniqueUsers')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>พนักงาน</span>
                      {renderSummarySortIcon('uniqueUsers')}
                    </button>
                  </th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('ratePerHour')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>เฉลี่ย/ชม.</span>
                      {renderSummarySortIcon('ratePerHour')}
                    </button>
                  </th>
                  <th className="text-right px-4 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSummarySort('count')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>จำนวนงาน (%)</span>
                      {renderSummarySortIcon('count')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {descriptionRows.map((row) => {
                  const isSelected = selectedTaskDescription === row.taskDescription;
                  return (
                    <tr
                      key={row.taskDescription}
                      onClick={() =>
                        onSelectTaskDescription(isSelected ? 'all' : row.taskDescription)
                      }
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-sky-50/90' : 'hover:bg-white/90'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: CATEGORY_DOT_COLORS[row.category] }}
                            aria-hidden="true"
                          />
                          <span>{row.category}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-900">
                        {row.taskDescription}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        <span
                          className="line-clamp-2"
                          title={row.lpnStatuses
                            .map((s) => `${s.status}: ${s.count}`)
                            .join(' · ')}
                        >
                          {row.lpnStatuses
                            .slice(0, 3)
                            .map((s) => `${s.status} (${s.count})`)
                            .join(' · ')}
                          {row.lpnStatuses.length > 3
                            ? ` +${row.lpnStatuses.length - 3}`
                            : ''}
                        </span>
                      </td>
                      <td
                        className="px-3 py-3 font-mono-tabular text-emerald-700 font-medium whitespace-nowrap"
                        title={formatFullDateTime(row.startTime)}
                      >
                        {formatTimeOnly(row.startTime)}
                      </td>
                      <td
                        className="px-3 py-3 font-mono-tabular text-indigo-700 font-medium whitespace-nowrap"
                        title={formatFullDateTime(row.endTime)}
                      >
                        {formatTimeOnly(row.endTime)}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {formatDurationThai(row.durationMs)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular whitespace-nowrap text-slate-700">
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Sun className="w-3 h-3 text-amber-500" />
                          {row.dayCount.toLocaleString()}
                        </span>
                        <span className="text-slate-300 mx-1.5">/</span>
                        <span className="inline-flex items-center gap-1 text-indigo-700">
                          <Moon className="w-3 h-3 text-indigo-500" />
                          {row.nightCount.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-800 whitespace-nowrap">
                        {row.uniqueUsers} คน
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-medium text-sky-700 whitespace-nowrap">
                        {row.ratePerHour.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular whitespace-nowrap">
                        <span className="font-bold text-slate-950">
                          {row.count.toLocaleString()}
                        </span>
                        <span className="text-slate-500 ml-1.5">
                          ({row.sharePercent.toFixed(1)}%)
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 2: Detailed Individual Task Records Log */}
      {activeTab === 'log' && (
        <div className="space-y-3">
          <div className="overflow-x-auto glass-scroll rounded-2xl border border-slate-200/75 bg-white/60">
            {pagedRecords.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                ไม่พบรายการงานที่ตรงกับคำค้นหาและตัวกรองปัจจุบัน
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-white/85 text-slate-700">
                    <th className="text-left px-4 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLogSort('updateDate')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>วัน-เวลาเสร็จงาน</span>
                        {renderLogSortIcon('updateDate')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLogSort('category')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>กลุ่มงาน</span>
                        {renderLogSortIcon('category')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold min-w-[220px]">
                      <button
                        type="button"
                        onClick={() => handleLogSort('taskDescription')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>Task Description</span>
                        {renderLogSortIcon('taskDescription')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLogSort('byUser')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>By User</span>
                        {renderLogSortIcon('byUser')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLogSort('waveNo')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>Wave No.</span>
                        {renderLogSortIcon('waveNo')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLogSort('lpnFacilityStatus')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>LPN Facility Status</span>
                        {renderLogSortIcon('lpnFacilityStatus')}
                      </button>
                    </th>
                    <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">
                      กะ
                    </th>
                    <th className="text-right px-4 py-3 font-semibold whitespace-nowrap">
                      ข้อมูล
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {pagedRecords.map((r) => {
                    const cleanWave = (r.waveNo || '').trim();
                    const hasWave = cleanWave && cleanWave.toLowerCase() !== 'unassigned';
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setInspectedRecord(r)}
                        className="hover:bg-white/90 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-mono-tabular text-slate-800 whitespace-nowrap">
                          {formatFullDateTime(r.updateDate)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <span
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: CATEGORY_DOT_COLORS[r.category] }}
                              aria-hidden="true"
                            />
                            <span>{r.category}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {r.taskDescription}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectUser(selectedUser === r.byUser ? 'all' : r.byUser);
                            }}
                            className={`font-medium hover:underline cursor-pointer ${
                              selectedUser === r.byUser ? 'text-sky-700 font-bold' : 'text-slate-800'
                            }`}
                          >
                            {r.byUser}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap">
                          {hasWave ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectWave(selectedWave === cleanWave ? 'all' : cleanWave);
                              }}
                              className={`hover:underline cursor-pointer ${
                                selectedWave === cleanWave
                                  ? 'text-sky-700 font-bold'
                                  : 'text-slate-700'
                              }`}
                            >
                              {cleanWave}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                          {r.lpnFacilityStatus || '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            {r.shift === 'day' ? (
                              <>
                                <Sun className="w-3.5 h-3.5 text-amber-500" />
                                <span>เช้า</span>
                              </>
                            ) : (
                              <>
                                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                                <span>ดึก</span>
                              </>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedRecord(r);
                            }}
                            className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>ดู</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Controls */}
          {logRecords.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-mono-tabular">
                <span>
                  แสดง {((safePage - 1) * pageSize + 1).toLocaleString()}–
                  {Math.min(safePage * pageSize, logRecords.length).toLocaleString()} จาก{' '}
                  {logRecords.length.toLocaleString()} รายการ
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1 rounded-lg bg-white/80 border border-slate-200 text-xs text-slate-800"
                >
                  <option value={25}>25 แถว</option>
                  <option value={50}>50 แถว</option>
                  <option value={100}>100 แถว</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 border border-slate-200 text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>ก่อนหน้า</span>
                </button>
                <span className="px-2 font-mono-tabular font-semibold text-slate-800">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 border border-slate-200 text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LPN Facility Status & Uploaded Files Breakdown */}
      {activeTab === 'lpn' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* LPN Facility Status Table */}
          <div className="rounded-2xl border border-slate-200/75 bg-white/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 bg-white/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  สรุปตาม LPN Facility Status
                </h3>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {lpnBreakdown.length} สถานะ
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 bg-white/60 text-slate-600">
                    <th className="text-left px-4 py-2.5 font-semibold">สถานะ LPN</th>
                    <th className="text-left px-3 py-2.5 font-semibold">กลุ่มหลัก</th>
                    <th className="text-left px-3 py-2.5 font-semibold">ช่วงเวลา</th>
                    <th className="text-right px-3 py-2.5 font-semibold">เช้า / ดึก</th>
                    <th className="text-right px-4 py-2.5 font-semibold">จำนวน (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {lpnBreakdown.map((item) => (
                    <tr
                      key={item.status}
                      onClick={() => {
                        setLpnFilter(item.status);
                        setActiveTab('log');
                        setPage(1);
                      }}
                      className="hover:bg-white/90 transition-colors cursor-pointer"
                      title="คลิกเพื่อดูรายการงานของสถานะนี้"
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {item.status}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {item.topCategory}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {formatTimeOnly(item.startTime)} – {formatTimeOnly(item.endTime)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                        {item.dayCount.toLocaleString()} / {item.nightCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                        {item.count.toLocaleString()} ({item.sharePercent.toFixed(1)}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Uploaded Source Files Table */}
          <div className="rounded-2xl border border-slate-200/75 bg-white/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 bg-white/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  รายละเอียดไฟล์ Excel ที่นำเข้า
                </h3>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {fileBreakdown.length} ไฟล์
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 bg-white/60 text-slate-600">
                    <th className="text-left px-4 py-2.5 font-semibold">ชื่อไฟล์</th>
                    <th className="text-right px-3 py-2.5 font-semibold">แถวทั้งหมด</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Complete ที่ผ่านเกณฑ์</th>
                    <th className="text-right px-4 py-2.5 font-semibold">ตามตัวกรอง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {fileBreakdown.map((f) => (
                    <tr key={f.id} className="hover:bg-white/90 transition-colors">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900 truncate max-w-[240px]" title={f.name}>
                          {f.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                          {f.startTime && f.endTime
                            ? `${formatFullDateTime(f.startTime)} – ${formatTimeOnly(f.endTime)}`
                            : 'ไม่มีรายการที่ตรงกับตัวกรองปัจจุบัน'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700">
                        {f.totalRows.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-emerald-700">
                        {f.completeRows.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular font-bold text-slate-900">
                        {f.filteredCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Individual Task Record Inspection Modal */}
      {inspectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
          onClick={() => setInspectedRecord(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass rounded-3xl p-6 max-w-xl w-full space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-sky-700">
                  รายละเอียดข้อมูลงานรายรายการ
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {inspectedRecord.taskDescription}
                </h3>
                <p className="text-xs text-slate-600 mt-1 font-mono-tabular">
                  {inspectedRecord.category} · {formatFullDateTime(inspectedRecord.updateDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRecord(null)}
                aria-label="ปิดหน้าต่างรายละเอียด"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-200/70 rounded-2xl bg-white/70 border border-white px-4">
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>ผู้ปฏิบัติงาน (By User)</span>
                </span>
                <span className="font-semibold text-slate-900">{inspectedRecord.byUser}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  <span>กลุ่มงาน (Category)</span>
                </span>
                <span className="font-semibold text-slate-900">{inspectedRecord.category}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  <span>LPN Facility Status</span>
                </span>
                <span className="font-semibold text-slate-900">
                  {inspectedRecord.lpnFacilityStatus || '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-slate-400" />
                  <span>Wave No.</span>
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {inspectedRecord.waveNo || '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>เวลาบันทึกงานเสร็จ &amp; กะ</span>
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatFullDateTime(inspectedRecord.updateDate)} (
                  {inspectedRecord.shift === 'day' ? 'กะเช้า' : 'กะดึก'})
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
                  <span>Task Status · ไฟล์ต้นทาง</span>
                </span>
                <span className="text-slate-800 truncate max-w-[260px]" title={inspectedRecord.sourceFile}>
                  {inspectedRecord.taskStatus} · {inspectedRecord.sourceFile}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onSelectUser(inspectedRecord.byUser);
                  setInspectedRecord(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/85 border border-slate-200 text-xs font-medium text-slate-800 hover:bg-white cursor-pointer whitespace-nowrap"
              >
                กรองพนักงาน {inspectedRecord.byUser}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTaskDescription(inspectedRecord.taskDescription);
                  setInspectedRecord(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                กรองหัวข้องานนี้
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
