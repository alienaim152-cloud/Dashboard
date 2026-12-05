import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  ListFilter,
  Moon,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  CategorySummary,
  RP20Record,
  TaskCategoryKey,
} from '../types/rp20';
import {
  formatDurationThai,
  formatFullDateTime,
  formatTimeOnly,
} from '../utils/analytics';
import { CATEGORY_DEFINITIONS } from '../utils/rp20Parser';

interface AllTaskGroupsDetailWindowProps {
  categories: CategorySummary[];
  records: RP20Record[];
}

type DetailViewMode = 'breakdown' | 'records';
type GroupTabKey = 'all' | TaskCategoryKey;
type RecordSortKey =
  | 'updateDate'
  | 'category'
  | 'taskDescription'
  | 'byUser'
  | 'lpnFacilityStatus'
  | 'waveNo'
  | 'shift';

const CATEGORY_ACCENT: Record<
  TaskCategoryKey,
  { accentHex: string; dotBg: string; softBg: string; textClass: string }
> = {
  Putaway: {
    accentHex: '#0284c7',
    dotBg: 'bg-sky-500',
    softBg: 'bg-sky-500/10',
    textClass: 'text-sky-700',
  },
  OVF: {
    accentHex: '#0d9488',
    dotBg: 'bg-teal-500',
    softBg: 'bg-teal-500/10',
    textClass: 'text-teal-700',
  },
  'FULL CASE': {
    accentHex: '#4f46e5',
    dotBg: 'bg-indigo-500',
    softBg: 'bg-indigo-500/10',
    textClass: 'text-indigo-700',
  },
  'BREAK CASE': {
    accentHex: '#d97706',
    dotBg: 'bg-amber-500',
    softBg: 'bg-amber-500/10',
    textClass: 'text-amber-700',
  },
  BULK: {
    accentHex: '#059669',
    dotBg: 'bg-emerald-500',
    softBg: 'bg-emerald-500/10',
    textClass: 'text-emerald-700',
  },
  Other: {
    accentHex: '#64748b',
    dotBg: 'bg-slate-500',
    softBg: 'bg-slate-500/10',
    textClass: 'text-slate-700',
  },
};

const PAGE_SIZE = 25;

export const AllTaskGroupsDetailWindow: React.FC<AllTaskGroupsDetailWindowProps> = ({
  categories,
  records,
}) => {
  const [viewMode, setViewMode] = useState<DetailViewMode>('breakdown');
  const [activeGroup, setActiveGroup] = useState<GroupTabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<RecordSortKey>('updateDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const getSubtitle = (key: TaskCategoryKey) => {
    if (key === 'Other') {
      return 'งานนอกเหนือจาก 5 กลุ่มหลัก';
    }
    return CATEGORY_DEFINITIONS.find((d) => d.key === key)?.subtitle || '';
  };

  // Precompute LPN Facility Status & unique operators per Task Description for every group
  const groupExtraDetails = useMemo(() => {
    const map = new Map<
      TaskCategoryKey,
      {
        lpnCounts: { status: string; count: number; pct: number }[];
        descUserCounts: Map<string, number>;
        waveCount: number;
      }
    >();

    const temp = new Map<
      TaskCategoryKey,
      {
        total: number;
        lpnMap: Map<string, number>;
        descUsers: Map<string, Set<string>>;
        waves: Set<string>;
      }
    >();

    for (const r of records) {
      let entry = temp.get(r.category);
      if (!entry) {
        entry = {
          total: 0,
          lpnMap: new Map<string, number>(),
          descUsers: new Map<string, Set<string>>(),
          waves: new Set<string>(),
        };
        temp.set(r.category, entry);
      }
      entry.total++;

      const lpnLabel = (r.lpnFacilityStatus || '').trim() || '(ไม่ระบุ LPN Status)';
      entry.lpnMap.set(lpnLabel, (entry.lpnMap.get(lpnLabel) || 0) + 1);

      let uSet = entry.descUsers.get(r.taskDescription);
      if (!uSet) {
        uSet = new Set<string>();
        entry.descUsers.set(r.taskDescription, uSet);
      }
      uSet.add(r.byUser);

      const w = (r.waveNo || '').trim();
      if (w && w.toLowerCase() !== 'unassigned') {
        entry.waves.add(w);
      }
    }

    for (const [catKey, val] of temp.entries()) {
      const lpnCounts = Array.from(val.lpnMap.entries())
        .map(([status, count]) => ({
          status,
          count,
          pct: val.total > 0 ? (count / val.total) * 100 : 0,
        }))
        .sort((a, b) => b.count - a.count);

      const descUserCounts = new Map<string, number>();
      for (const [desc, uSet] of val.descUsers.entries()) {
        descUserCounts.set(desc, uSet.size);
      }

      map.set(catKey, {
        lpnCounts,
        descUserCounts,
        waveCount: val.waves.size,
      });
    }

    return map;
  }, [records]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Filtered categories for Breakdown view
  const visibleCategories = useMemo(() => {
    const base =
      activeGroup === 'all'
        ? categories
        : categories.filter((c) => c.key === activeGroup);

    if (!normalizedQuery) return base;

    return base.filter((cat) => {
      if (cat.label.toLowerCase().includes(normalizedQuery)) return true;
      if (
        cat.subDescriptions.some((sd) =>
          sd.description.toLowerCase().includes(normalizedQuery)
        )
      ) {
        return true;
      }
      if (
        cat.topOperators.some((op) =>
          op.user.toLowerCase().includes(normalizedQuery)
        )
      ) {
        return true;
      }
      const extra = groupExtraDetails.get(cat.key);
      if (
        extra?.lpnCounts.some((l) =>
          l.status.toLowerCase().includes(normalizedQuery)
        )
      ) {
        return true;
      }
      return false;
    });
  }, [categories, activeGroup, normalizedQuery, groupExtraDetails]);

  // Filtered & sorted individual records for Task Records view
  const filteredSortedRecords = useMemo(() => {
    const filtered = records.filter((r) => {
      if (activeGroup !== 'all' && r.category !== activeGroup) return false;
      if (!normalizedQuery) return true;
      return (
        r.taskDescription.toLowerCase().includes(normalizedQuery) ||
        r.byUser.toLowerCase().includes(normalizedQuery) ||
        r.category.toLowerCase().includes(normalizedQuery) ||
        r.lpnFacilityStatus.toLowerCase().includes(normalizedQuery) ||
        r.waveNo.toLowerCase().includes(normalizedQuery) ||
        r.sourceFile.toLowerCase().includes(normalizedQuery)
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    const copy = [...filtered];
    copy.sort((a, b) => {
      switch (sortKey) {
        case 'updateDate':
          return (a.updateDate.getTime() - b.updateDate.getTime()) * mult;
        case 'category':
          return a.category.localeCompare(b.category) * mult;
        case 'taskDescription':
          return a.taskDescription.localeCompare(b.taskDescription) * mult;
        case 'byUser':
          return a.byUser.localeCompare(b.byUser) * mult;
        case 'lpnFacilityStatus':
          return a.lpnFacilityStatus.localeCompare(b.lpnFacilityStatus) * mult;
        case 'waveNo':
          return (a.waveNo || '').localeCompare(b.waveNo || '') * mult;
        case 'shift':
          return a.shift.localeCompare(b.shift) * mult;
        default:
          return 0;
      }
    });
    return copy;
  }, [records, activeGroup, normalizedQuery, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSortedRecords.slice(start, start + PAGE_SIZE);
  }, [filteredSortedRecords, safePage]);

  const handleGroupChange = (grp: GroupTabKey) => {
    setActiveGroup(grp);
    setPage(1);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const handleSort = (key: RecordSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'updateDate' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const renderSortIcon = (key: RecordSortKey) => {
    if (sortKey !== key) {
      return <ArrowDownUp className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600 shrink-0" />
    );
  };

  const openRecordsForGroup = (catKey: TaskCategoryKey) => {
    setActiveGroup(catKey);
    setViewMode('records');
    setPage(1);
  };

  const openRecordsForOperator = (catKey: TaskCategoryKey, user: string) => {
    setActiveGroup(catKey);
    setSearchQuery(user);
    setViewMode('records');
    setPage(1);
  };

  return (
    <section
      aria-label="หน้าต่างรายละเอียดงานต่างๆ ทุกกลุ่มงาน"
      className="liquid-glass rounded-3xl p-6 space-y-5"
    >
      {/* Top Header & View Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-700" />
            <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
              หน้าต่างรายละเอียดงานต่างๆ ทุกกลุ่มงาน
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            รวมรายละเอียด Task Description, Priority, LPN Facility Status, ช่วงเวลาปฏิบัติงาน และรายชื่อผู้ปฏิบัติงานครบทุกกลุ่มงาน (รวมงานอื่นๆ)
          </p>
        </div>

        {/* View Mode Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/75 border border-white/90 shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode('breakdown')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'breakdown'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            <span>สรุปรายละเอียดรายกลุ่ม</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('records')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'records'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="font-mono-tabular">
              รายการงานทั้งหมด ({records.length.toLocaleString()})
            </span>
          </button>
        </div>
      </div>

      {/* Group Tabs + Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div
          role="tablist"
          aria-label="เลือกดูตามกลุ่มงาน"
          className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-white/65 border border-white/85"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === 'all'}
            onClick={() => handleGroupChange('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeGroup === 'all'
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-950 hover:bg-white/70'
            }`}
          >
            ทุกกลุ่มงาน ({records.length.toLocaleString()})
          </button>

          {categories.map((cat) => {
            const isSelected = activeGroup === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleGroupChange(cat.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 font-mono-tabular ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-white/70'
                }`}
              >
                {cat.label} ({cat.total.toLocaleString()})
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="ค้นหา Task, พนักงาน, Wave, LPN..."
            className="w-full pl-8 pr-8 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mode 1: Group-by-Group Detailed Breakdown */}
      {viewMode === 'breakdown' ? (
        visibleCategories.length === 0 ? (
          <div className="rounded-2xl bg-white/55 border border-white/80 p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              ไม่พบรายละเอียดกลุ่มงานที่ตรงกับเงื่อนไขการค้นหา
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveGroup('all');
                setSearchQuery('');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              แสดงทุกกลุ่มงาน
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70">
            {visibleCategories.map((cat, idx) => {
              const accent = CATEGORY_ACCENT[cat.key];
              const extra = groupExtraDetails.get(cat.key);
              const durationMs =
                cat.startTime && cat.endTime
                  ? Math.max(0, cat.endTime.getTime() - cat.startTime.getTime())
                  : 0;
              const filteredSubDescriptions = normalizedQuery
                ? cat.subDescriptions.filter((sd) =>
                    sd.description.toLowerCase().includes(normalizedQuery)
                  )
                : cat.subDescriptions;
              const subRows =
                filteredSubDescriptions.length > 0
                  ? filteredSubDescriptions
                  : cat.subDescriptions;

              return (
                <div
                  key={cat.key}
                  className={idx === 0 ? 'pb-6' : 'py-6 last:pb-1'}
                >
                  {/* Group Summary Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3
                          className="font-display text-base md:text-lg font-bold"
                          style={{ color: accent.accentHex }}
                        >
                          {cat.label}
                        </h3>
                        <span className="text-xs text-slate-500">·</span>
                        <span className="text-xs font-medium text-slate-700">
                          {getSubtitle(cat.key)}
                        </span>
                      </div>

                      {/* Unboxed Metadata Line */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono-tabular">
                        <span>
                          รวม{' '}
                          <strong className="text-slate-900">
                            {cat.total.toLocaleString()}
                          </strong>{' '}
                          งาน ({cat.sharePercent.toFixed(1)}%)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                          เช้า {cat.dayCount.toLocaleString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Moon className="w-3.5 h-3.5 text-indigo-600" />
                          ดึก {cat.nightCount.toLocaleString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          {cat.uniqueUsers} คน
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className="inline-flex items-center gap-1"
                          title={
                            cat.startTime && cat.endTime
                              ? `${formatFullDateTime(cat.startTime)} – ${formatFullDateTime(
                                  cat.endTime
                                )}`
                              : undefined
                          }
                        >
                          <Clock className="w-3.5 h-3.5 text-emerald-600" />
                          เริ่ม {cat.startTime ? formatTimeOnly(cat.startTime) : '—'}
                          {' – '}
                          จบ {cat.endTime ? formatTimeOnly(cat.endTime) : '—'}
                          {durationMs > 0 && ` (${formatDurationThai(durationMs)})`}
                        </span>
                        {extra && extra.waveCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{extra.waveCount} Wave</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openRecordsForGroup(cat.key)}
                      className="px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      ดูรายการงาน ({cat.total.toLocaleString()})
                    </button>
                  </div>

                  {/* Two-Part Detail Layout: Left Table (Task Descriptions) + Right Column (LPN Status & Top Users) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Task Description Breakdown Table */}
                    <div className="lg:col-span-8 rounded-2xl border border-slate-200/75 bg-white/65 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200/75 bg-white/75 text-slate-600">
                            <th className="text-left px-4 py-2.5 font-semibold">
                              Task Description
                            </th>
                            <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                              เวลาเริ่ม
                            </th>
                            <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                              เวลาจบ
                            </th>
                            <th className="text-right px-3 py-2.5 font-semibold whitespace-nowrap">
                              พนักงาน
                            </th>
                            <th className="text-right px-3 py-2.5 font-semibold whitespace-nowrap">
                              กะเช้า
                            </th>
                            <th className="text-right px-3 py-2.5 font-semibold whitespace-nowrap">
                              กะดึก
                            </th>
                            <th className="text-right px-4 py-2.5 font-semibold whitespace-nowrap">
                              รวม (งาน)
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/55">
                          {subRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="px-4 py-5 text-center text-slate-500"
                              >
                                ไม่มีรายการงานในกลุ่ม {cat.label} ตามตัวกรองปัจจุบัน
                                <span className="block text-[11px] text-slate-400 mt-0.5">
                                  เกณฑ์: {cat.descriptionRules.join(' / ')}
                                </span>
                              </td>
                            </tr>
                          ) : (
                            subRows.map((sd) => {
                              const descUsers =
                                extra?.descUserCounts.get(sd.description) || 0;
                              const pctInCat =
                                cat.total > 0 ? (sd.count / cat.total) * 100 : 0;
                              return (
                                <tr
                                  key={sd.description}
                                  className="hover:bg-white/75 transition-colors"
                                >
                                  <td className="px-4 py-2.5 font-medium text-slate-800">
                                    <div>{sd.description}</div>
                                    <div className="text-[11px] text-slate-500 font-mono-tabular">
                                      สัดส่วน {pctInCat.toFixed(1)}% ในกลุ่ม
                                    </div>
                                  </td>
                                  <td
                                    className="px-3 py-2.5 font-mono-tabular text-emerald-700 whitespace-nowrap"
                                    title={
                                      sd.startTime
                                        ? formatFullDateTime(sd.startTime)
                                        : undefined
                                    }
                                  >
                                    {sd.startTime ? formatTimeOnly(sd.startTime) : '—'}
                                  </td>
                                  <td
                                    className="px-3 py-2.5 font-mono-tabular text-indigo-700 whitespace-nowrap"
                                    title={
                                      sd.endTime
                                        ? formatFullDateTime(sd.endTime)
                                        : undefined
                                    }
                                  >
                                    {sd.endTime ? formatTimeOnly(sd.endTime) : '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700">
                                    {descUsers} คน
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono-tabular text-amber-800">
                                    {sd.dayCount.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono-tabular text-indigo-800">
                                    {sd.nightCount.toLocaleString()}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono-tabular font-bold text-slate-900">
                                    {sd.count.toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Side Breakdown: LPN Facility Status + Top Operators */}
                    <div className="lg:col-span-4 space-y-4 rounded-2xl border border-slate-200/75 bg-white/55 p-4">
                      <div>
                        <h4 className="text-xs font-semibold text-slate-800 mb-2">
                          LPN Facility Status ({cat.label})
                        </h4>
                        {!extra || extra.lpnCounts.length === 0 ? (
                          <p className="text-xs text-slate-400">ไม่มีข้อมูลสถานะ LPN</p>
                        ) : (
                          <div className="space-y-2">
                            {extra.lpnCounts.slice(0, 5).map((lpn) => (
                              <div key={lpn.status} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="text-slate-700 truncate" title={lpn.status}>
                                    {lpn.status}
                                  </span>
                                  <span className="font-mono-tabular text-slate-900 font-semibold shrink-0">
                                    {lpn.count.toLocaleString()} ({lpn.pct.toFixed(0)}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-200/70 overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.max(3, lpn.pct)}%`,
                                      backgroundColor: accent.accentHex,
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200/65">
                        <h4 className="text-xs font-semibold text-slate-800 mb-2">
                          ผู้ปฏิบัติงานหลัก (คลิกเพื่อดูรายการงาน)
                        </h4>
                        {cat.topOperators.length === 0 ? (
                          <p className="text-xs text-slate-400">ไม่มีข้อมูลพนักงาน</p>
                        ) : (
                          <div className="divide-y divide-slate-200/50">
                            {cat.topOperators.slice(0, 5).map((op, opIdx) => (
                              <button
                                key={op.user}
                                type="button"
                                onClick={() => openRecordsForOperator(cat.key, op.user)}
                                className="w-full py-1.5 flex items-center justify-between gap-2 text-xs text-left hover:text-sky-700 transition-colors cursor-pointer"
                              >
                                <span className="truncate font-medium text-slate-800">
                                  {opIdx + 1}. {op.user}
                                </span>
                                <span className="font-mono-tabular font-semibold text-slate-700 shrink-0">
                                  {op.count.toLocaleString()} งาน
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Mode 2: Individual Task Records Explorer */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-mono-tabular">
              พบทั้งหมด{' '}
              <strong className="text-slate-900">
                {filteredSortedRecords.length.toLocaleString()}
              </strong>{' '}
              รายการ
              {filteredSortedRecords.length > 0 &&
                ` · แสดง ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                  safePage * PAGE_SIZE,
                  filteredSortedRecords.length
                )}`}
            </span>
            {(activeGroup !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setActiveGroup('all');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="text-sky-700 hover:underline font-medium cursor-pointer"
              >
                ล้างตัวกรองในตาราง
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/70 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-white/85 text-slate-600">
                  <th className="text-left px-3.5 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('updateDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>เวลาอัปเดต</span>
                      {renderSortIcon('updateDate')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('category')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>กลุ่มงาน</span>
                      {renderSortIcon('category')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('taskDescription')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Task Description</span>
                      {renderSortIcon('taskDescription')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('byUser')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>By User</span>
                      {renderSortIcon('byUser')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('lpnFacilityStatus')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>LPN Facility Status</span>
                      {renderSortIcon('lpnFacilityStatus')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('waveNo')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Wave No.</span>
                      {renderSortIcon('waveNo')}
                    </button>
                  </th>
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('shift')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>กะ</span>
                      {renderSortIcon('shift')}
                    </button>
                  </th>
                  <th className="text-left px-3.5 py-2.5 font-semibold whitespace-nowrap">
                    Task Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/55">
                {pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      ไม่พบรายการงานที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  pagedRecords.map((rec) => {
                    const accent = CATEGORY_ACCENT[rec.category];
                    return (
                      <tr
                        key={rec.id}
                        className="hover:bg-white/80 transition-colors"
                      >
                        <td className="px-3.5 py-2 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {formatFullDateTime(rec.updateDate)}
                        </td>
                        <td
                          className="px-3 py-2 font-semibold whitespace-nowrap"
                          style={{ color: accent.accentHex }}
                        >
                          {rec.category === 'Other' ? 'อื่นๆ (Other)' : rec.category}
                        </td>
                        <td className="px-3 py-2 text-slate-800 max-w-[280px] truncate" title={rec.taskDescription}>
                          {rec.taskDescription}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                          {rec.byUser}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {rec.lpnFacilityStatus || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {rec.waveNo || '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            {rec.shift === 'day' ? (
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
                        <td className="px-3.5 py-2 text-emerald-700 font-medium whitespace-nowrap">
                          {rec.taskStatus}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-600 font-mono-tabular">
                หน้า {safePage} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>ก่อนหน้า</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
