import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  FileSpreadsheet,
  Layers,
  Moon,
  PackageCheck,
  Search,
  Sparkles,
  Square,
  Sun,
} from 'lucide-react';
import { OperatorRankItem, RP20Record, TaskCategoryKey } from '../types/rp20';
import {
  exportDashboardToExcel,
  getAvailableExportSheets,
} from '../utils/analytics';
import { getShiftForHour } from '../utils/rp20Parser';

interface OperatorHourMatrixProps {
  operators: OperatorRankItem[];
  records: RP20Record[];
  onSelectUser: (user: string) => void;
  selectedUser: string;
}

interface HoveredPutawayTooltip {
  user: string;
  hour: number;
  putawayCount: number;
  replenishCount: number;
  totalCount: number;
  detail: Record<TaskCategoryKey, number>;
  x: number;
  y: number;
}

export const OperatorHourMatrix: React.FC<OperatorHourMatrixProps> = ({
  operators,
  records,
  onSelectUser,
  selectedUser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredPutawayTooltip | null>(
    null
  );

  const searchableRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => r.byUser.toLowerCase().includes(q));
  }, [records, searchQuery]);

  const availableSheets = useMemo(
    () => getAvailableExportSheets(searchableRecords),
    [searchableRecords]
  );

  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(
    () => new Set(availableSheets.map((s) => s.id))
  );

  useEffect(() => {
    setSelectedExportIds(new Set(availableSheets.map((s) => s.id)));
  }, [availableSheets]);

  const filteredOperators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? operators.filter((op) => op.user.toLowerCase().includes(q))
      : operators;
  }, [operators, searchQuery]);

  const summaryRows = useMemo(() => {
    const hourlyTotal = new Array<number>(24).fill(0);
    const hourlyPutaway = new Array<number>(24).fill(0);
    const hourlyReplenish = new Array<number>(24).fill(0);

    let putawayDay = 0;
    let putawayNight = 0;
    let putawayAll = 0;
    let replenishDay = 0;
    let replenishNight = 0;
    let replenishAll = 0;
    let totalDay = 0;
    let totalNight = 0;
    let grandTotal = 0;

    for (const op of filteredOperators) {
      for (let h = 0; h < 24; h++) {
        hourlyTotal[h] += op.hourlyCounts[h];
        hourlyPutaway[h] += op.hourlyPutawayCounts[h];
        hourlyReplenish[h] += op.hourlyReplenishCounts[h];
      }
      putawayDay += op.putawayDay;
      putawayNight += op.putawayNight;
      putawayAll += op.putawayTotal;
      replenishDay += op.replenishDay;
      replenishNight += op.replenishNight;
      replenishAll += op.replenishTotal;
      totalDay += op.dayCount;
      totalNight += op.nightCount;
      grandTotal += op.total;
    }

    return {
      hourlyTotal,
      hourlyPutaway,
      hourlyReplenish,
      putawayDay,
      putawayNight,
      putawayAll,
      replenishDay,
      replenishNight,
      replenishAll,
      totalDay,
      totalNight,
      grandTotal,
    };
  }, [filteredOperators]);

  const maxCellValue = useMemo(() => {
    let maxVal = 1;
    for (const op of filteredOperators) {
      for (const c of op.hourlyCounts) {
        if (c > maxVal) maxVal = c;
      }
    }
    return maxVal;
  }, [filteredOperators]);

  const toggleExportSheet = (id: string) => {
    setSelectedExportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportDashboardToExcel(searchableRecords, Array.from(selectedExportIds));
    } finally {
      setIsExporting(false);
    }
  };

  const handlePutawayHover = (
    e: React.MouseEvent<HTMLElement>,
    op: OperatorRankItem,
    hour: number
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      user: op.user,
      hour,
      putawayCount: op.hourlyPutawayCounts[hour],
      replenishCount: op.hourlyReplenishCounts[hour],
      totalCount: op.hourlyCounts[hour],
      detail: op.hourlyCategoryDetail[hour],
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  return (
    <section className="liquid-glass rounded-3xl p-6 space-y-5 relative">
      {/* Header & Export Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
            ตาราง Matrix (พนักงาน × ชั่วโมง)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
            <span>สรุปแยกแถวงานเก็บ (Putaway) และงานเติม (Replenish)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              <span>สัญลักษณ์พิเศษ = ชั่วโมงที่มีงาน Putaway ร่วมกับงานอื่น (ชี้เมาส์เพื่อดูรายละเอียด)</span>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อในตาราง..."
              className="pl-9 pr-3 py-2 rounded-xl bg-white/85 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-44"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsExportMenuOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isExportMenuOpen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white/85 text-slate-800 border-slate-200/90 hover:bg-white'
            }`}
          >
            เลือก Sheets ส่งออก ({selectedExportIds.size}/{availableSheets.length})
          </button>

          <button
            type="button"
            disabled={isExporting || searchableRecords.length === 0 || selectedExportIds.size === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>ส่งออกไฟล์ Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Expandable Sheet Selection Panel for Excel Export */}
      {isExportMenuOpen && (
        <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              เลือก Sheets ที่ต้องการรวมในไฟล์ Excel (.xlsx):
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedExportIds(new Set(availableSheets.map((s) => s.id)))
                }
                className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
              >
                เลือกทั้งหมด
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setSelectedExportIds(new Set(['dashboard']))}
                className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
              >
                เฉพาะ Dashboard
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {availableSheets.map((sheet) => {
              const checked = selectedExportIds.has(sheet.id);
              return (
                <button
                  key={sheet.id}
                  type="button"
                  onClick={() => toggleExportSheet(sheet.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    checked
                      ? 'bg-white/95 border-sky-400 text-slate-900 shadow-2xs'
                      : 'bg-white/40 border-slate-200/80 text-slate-500 hover:bg-white/70'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span>{sheet.sheetName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Matrix Table */}
      {filteredOperators.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">
          ไม่พบข้อมูลพนักงานที่ตรงกับคำค้นหา
        </div>
      ) : (
        <div className="overflow-x-auto glass-scroll rounded-2xl border border-slate-200/75 bg-white/60">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-white/85 text-slate-700">
                <th className="sticky left-0 z-20 bg-white/95 backdrop-blur-md text-left px-3.5 py-2.5 font-semibold min-w-[165px] border-r border-slate-200/70">
                  By User ({filteredOperators.length})
                </th>
                {Array.from({ length: 24 }, (_, h) => {
                  const isDay = getShiftForHour(h) === 'day';
                  return (
                    <th
                      key={h}
                      className={`px-2 py-2 text-center font-mono-tabular min-w-[48px] ${
                        isDay ? 'bg-amber-50/45' : 'bg-indigo-50/45'
                      }`}
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        {isDay ? (
                          <Sun className="w-3 h-3 text-amber-500" />
                        ) : (
                          <Moon className="w-3 h-3 text-indigo-500" />
                        )}
                        <span className="font-semibold text-slate-800">
                          {String(h).padStart(2, '0')}
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th className="px-2.5 py-2 text-right font-semibold bg-amber-50/60 text-amber-900 border-l border-slate-200/70 min-w-[58px]">
                  เช้า
                </th>
                <th className="px-2.5 py-2 text-right font-semibold bg-indigo-50/60 text-indigo-900 min-w-[58px]">
                  ดึก
                </th>
                <th className="sticky right-0 z-20 bg-white/95 backdrop-blur-md px-3.5 py-2 text-right font-bold text-slate-900 border-l border-slate-200/70 min-w-[70px]">
                  รวม
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {filteredOperators.map((op) => {
                const isSelected = selectedUser === op.user;
                return (
                  <tr
                    key={op.user}
                    onClick={() => onSelectUser(isSelected ? 'all' : op.user)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/85' : 'hover:bg-white/85'
                    }`}
                  >
                    <td className="sticky left-0 z-10 bg-white/90 backdrop-blur-sm px-3.5 py-2 font-medium text-slate-900 border-r border-slate-200/70 whitespace-nowrap">
                      {op.user}
                    </td>
                    {op.hourlyCounts.map((count, h) => {
                      const intensity =
                        count > 0 ? Math.min(0.42, 0.08 + (count / maxCellValue) * 0.34) : 0;
                      const isDay = getShiftForHour(h) === 'day';
                      const putawayCount = op.hourlyPutawayCounts[h];
                      const hasPutawayWithOther = putawayCount > 0 && count > putawayCount;

                      return (
                        <td
                          key={h}
                          className="px-1.5 py-2 text-center font-mono-tabular relative"
                          style={
                            count > 0
                              ? {
                                  backgroundColor: isDay
                                    ? `rgba(245, 158, 11, ${intensity})`
                                    : `rgba(99, 102, 241, ${intensity})`,
                                }
                              : undefined
                          }
                        >
                          {count > 0 ? (
                            <span className="inline-flex items-center justify-center gap-0.5">
                              <span className="font-semibold text-slate-900">{count}</span>
                              {hasPutawayWithOther && (
                                <span
                                  onMouseEnter={(e) => handlePutawayHover(e, op, h)}
                                  onMouseLeave={() => setHoveredTooltip(null)}
                                  className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-sky-500 text-white shadow-2xs cursor-help hover:scale-110 transition-transform"
                                  aria-label={`Putaway ${putawayCount} งาน และงานอื่น ${count - putawayCount} งาน`}
                                >
                                  <Sparkles className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-300">·</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2.5 py-2 text-right font-mono-tabular text-amber-800 bg-amber-50/30 border-l border-slate-200/70">
                      {op.dayCount.toLocaleString()}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-tabular text-indigo-800 bg-indigo-50/30">
                      {op.nightCount.toLocaleString()}
                    </td>
                    <td className="sticky right-0 z-10 bg-white/90 backdrop-blur-sm px-3.5 py-2 text-right font-mono-tabular font-bold text-slate-950 border-l border-slate-200/70">
                      {op.total.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {/* Row 1: Putaway Summary Row */}
              <tr className="border-t-2 border-slate-300/80 bg-sky-50/85 font-semibold text-sky-950">
                <td className="sticky left-0 z-10 bg-sky-50/95 px-3.5 py-2 border-r border-slate-200/80 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-sky-600" />
                    <span>งานเก็บ (Putaway)</span>
                  </span>
                </td>
                {summaryRows.hourlyPutaway.map((val, h) => (
                  <td
                    key={h}
                    className="px-1.5 py-2 text-center font-mono-tabular text-sky-900"
                  >
                    {val > 0 ? val.toLocaleString() : '0'}
                  </td>
                ))}
                <td className="px-2.5 py-2 text-right font-mono-tabular text-sky-900 border-l border-slate-200/80">
                  {summaryRows.putawayDay.toLocaleString()}
                </td>
                <td className="px-2.5 py-2 text-right font-mono-tabular text-sky-900">
                  {summaryRows.putawayNight.toLocaleString()}
                </td>
                <td className="sticky right-0 z-10 bg-sky-50/95 px-3.5 py-2 text-right font-mono-tabular font-bold text-sky-950 border-l border-slate-200/80">
                  {summaryRows.putawayAll.toLocaleString()}
                </td>
              </tr>

              {/* Row 2: Replenish Summary Row */}
              <tr className="border-t border-slate-200/80 bg-teal-50/80 font-semibold text-teal-950">
                <td className="sticky left-0 z-10 bg-teal-50/95 px-3.5 py-2 border-r border-slate-200/80 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-teal-600" />
                    <span>งานเติม (Replenish)</span>
                  </span>
                </td>
                {summaryRows.hourlyReplenish.map((val, h) => (
                  <td
                    key={h}
                    className="px-1.5 py-2 text-center font-mono-tabular text-teal-900"
                  >
                    {val > 0 ? val.toLocaleString() : '0'}
                  </td>
                ))}
                <td className="px-2.5 py-2 text-right font-mono-tabular text-teal-900 border-l border-slate-200/80">
                  {summaryRows.replenishDay.toLocaleString()}
                </td>
                <td className="px-2.5 py-2 text-right font-mono-tabular text-teal-900">
                  {summaryRows.replenishNight.toLocaleString()}
                </td>
                <td className="sticky right-0 z-10 bg-teal-50/95 px-3.5 py-2 text-right font-mono-tabular font-bold text-teal-950 border-l border-slate-200/80">
                  {summaryRows.replenishAll.toLocaleString()}
                </td>
              </tr>

              {/* Row 3: Grand Total Summary Row */}
              <tr className="border-t border-slate-300/80 bg-slate-100/90 font-bold text-slate-900">
                <td className="sticky left-0 z-10 bg-slate-100/95 px-3.5 py-2.5 border-r border-slate-200/80">
                  รวมทั้งหมด (Total)
                </td>
                {summaryRows.hourlyTotal.map((val, h) => (
                  <td
                    key={h}
                    className="px-1.5 py-2.5 text-center font-mono-tabular text-slate-900"
                  >
                    {val > 0 ? val.toLocaleString() : '0'}
                  </td>
                ))}
                <td className="px-2.5 py-2.5 text-right font-mono-tabular text-amber-900 border-l border-slate-200/80">
                  {summaryRows.totalDay.toLocaleString()}
                </td>
                <td className="px-2.5 py-2.5 text-right font-mono-tabular text-indigo-900">
                  {summaryRows.totalNight.toLocaleString()}
                </td>
                <td className="sticky right-0 z-10 bg-slate-100/95 px-3.5 py-2.5 text-right font-mono-tabular text-slate-950 border-l border-slate-200/80">
                  {summaryRows.grandTotal.toLocaleString()}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Fixed Viewport Floating Tooltip for Putaway Special Symbol (never clipped by scroll) */}
      {hoveredTooltip && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full pb-2"
          style={{
            left: hoveredTooltip.x,
            top: hoveredTooltip.y,
          }}
        >
          <div className="bg-white border border-slate-200 shadow-2xl rounded-2xl p-3.5 w-60 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
              <span className="font-bold text-slate-900 truncate">
                {hoveredTooltip.user}
              </span>
              <span className="font-mono-tabular font-semibold text-sky-700 shrink-0">
                {String(hoveredTooltip.hour).padStart(2, '0')}:00 น.
              </span>
            </div>

            <div className="space-y-1 font-mono-tabular">
              <div className="flex items-center justify-between text-sky-800 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <span>งานเก็บ (Putaway)</span>
                </span>
                <span>{hoveredTooltip.putawayCount.toLocaleString()} งาน</span>
              </div>

              <div className="flex items-center justify-between text-teal-800 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-teal-500" />
                  <span>งานเติม (Replenish)</span>
                </span>
                <span>{hoveredTooltip.replenishCount.toLocaleString()} งาน</span>
              </div>

              {hoveredTooltip.replenishCount > 0 && (
                <div className="pl-5 pt-0.5 text-[11px] text-slate-500 space-y-0.5">
                  {hoveredTooltip.detail.OVF > 0 && (
                    <div className="flex justify-between">
                      <span>OVF</span>
                      <span>{hoveredTooltip.detail.OVF}</span>
                    </div>
                  )}
                  {hoveredTooltip.detail['FULL CASE'] > 0 && (
                    <div className="flex justify-between">
                      <span>FULL CASE</span>
                      <span>{hoveredTooltip.detail['FULL CASE']}</span>
                    </div>
                  )}
                  {hoveredTooltip.detail['BREAK CASE'] > 0 && (
                    <div className="flex justify-between">
                      <span>BREAK CASE</span>
                      <span>{hoveredTooltip.detail['BREAK CASE']}</span>
                    </div>
                  )}
                  {hoveredTooltip.detail.BULK > 0 && (
                    <div className="flex justify-between">
                      <span>BULK</span>
                      <span>{hoveredTooltip.detail.BULK}</span>
                    </div>
                  )}
                  {hoveredTooltip.detail.Other > 0 && (
                    <div className="flex justify-between">
                      <span>งานอื่นๆ (Other)</span>
                      <span>{hoveredTooltip.detail.Other}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between font-mono-tabular font-bold text-slate-900">
              <span>รวมชั่วโมงนี้</span>
              <span>{hoveredTooltip.totalCount.toLocaleString()} งาน</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
