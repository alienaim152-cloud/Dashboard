import React, { useState } from 'react';
import {
  ArrowUpRight,
  Boxes,
  Clock,
  Layers,
  Moon,
  PackageCheck,
  PackageOpen,
  Sparkles,
  Sun,
  Warehouse,
  X,
} from 'lucide-react';
import { CategorySummary, TaskCategoryKey } from '../types/rp20';
import { formatFullDateTime, formatTimeOnly } from '../utils/analytics';
import { CATEGORY_DEFINITIONS } from '../utils/rp20Parser';

interface CategoryWindowProps {
  categories: CategorySummary[];
  selectedCategories: TaskCategoryKey[];
  onToggleCategory: (category: TaskCategoryKey) => void;
  onClearCategories: () => void;
}

const CATEGORY_THEMES: Record<
  TaskCategoryKey,
  {
    accentHex: string;
    cardGradient: string;
    iconBg: string;
    iconText: string;
    buttonActive: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  Putaway: {
    accentHex: '#0ea5e9',
    cardGradient: 'from-sky-50/75 via-white/55 to-cyan-50/50',
    iconBg: 'bg-sky-500/15',
    iconText: 'text-sky-700',
    buttonActive: 'bg-sky-600 text-white shadow-sm',
    Icon: PackageCheck,
  },
  OVF: {
    accentHex: '#14b8a6',
    cardGradient: 'from-teal-50/75 via-white/55 to-emerald-50/50',
    iconBg: 'bg-teal-500/15',
    iconText: 'text-teal-700',
    buttonActive: 'bg-teal-600 text-white shadow-sm',
    Icon: Sparkles,
  },
  'FULL CASE': {
    accentHex: '#6366f1',
    cardGradient: 'from-indigo-50/75 via-white/55 to-violet-50/50',
    iconBg: 'bg-indigo-500/15',
    iconText: 'text-indigo-700',
    buttonActive: 'bg-indigo-600 text-white shadow-sm',
    Icon: Boxes,
  },
  'BREAK CASE': {
    accentHex: '#f59e0b',
    cardGradient: 'from-amber-50/75 via-white/55 to-orange-50/50',
    iconBg: 'bg-amber-500/15',
    iconText: 'text-amber-700',
    buttonActive: 'bg-amber-600 text-white shadow-sm',
    Icon: PackageOpen,
  },
  BULK: {
    accentHex: '#10b981',
    cardGradient: 'from-emerald-50/75 via-white/55 to-lime-50/50',
    iconBg: 'bg-emerald-500/15',
    iconText: 'text-emerald-700',
    buttonActive: 'bg-emerald-600 text-white shadow-sm',
    Icon: Warehouse,
  },
  Other: {
    accentHex: '#64748b',
    cardGradient: 'from-slate-50/75 via-white/55 to-slate-100/50',
    iconBg: 'bg-slate-500/15',
    iconText: 'text-slate-700',
    buttonActive: 'bg-slate-700 text-white',
    Icon: Layers,
  },
};

export const CategoryWindow: React.FC<CategoryWindowProps> = ({
  categories,
  selectedCategories,
  onToggleCategory,
  onClearCategories,
}) => {
  const [inspectKey, setInspectKey] = useState<TaskCategoryKey | null>(null);

  // Exclude 'Other' (งานอื่นๆ) from Operational Task Groups window
  const visibleCategories = categories.filter((c) => c.key !== 'Other');

  const inspectedCategory =
    inspectKey !== null
      ? visibleCategories.find((c) => c.key === inspectKey) || null
      : null;

  const getSubtitle = (key: TaskCategoryKey) => {
    const found = CATEGORY_DEFINITIONS.find((d) => d.key === key);
    return found ? found.subtitle : '';
  };

  return (
    <section className="liquid-glass rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-sky-700" />
            <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
              หน้าต่างแยกงานแต่ละประเภท (Operational Task Groups)
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            จัดกลุ่มงานหลัก Putaway · OVF · FULL CASE · BREAK CASE · BULK พร้อมเวลาเริ่มและเวลาจบของแต่ละประเภทงาน
          </p>
        </div>

        {selectedCategories.length > 0 && (
          <button
            type="button"
            onClick={onClearCategories}
            className="px-3.5 py-1.5 rounded-xl bg-white/85 border border-slate-200 text-xs font-medium text-sky-700 hover:bg-white cursor-pointer whitespace-nowrap"
          >
            แสดงทุกประเภทงาน ({selectedCategories.length} ที่เลือก)
          </button>
        )}
      </div>

      {/* Glassmorphism Category Cards (5 core operational groups) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleCategories.map((cat) => {
          const theme = CATEGORY_THEMES[cat.key];
          const IconComponent = theme.Icon;
          const isFiltered = selectedCategories.includes(cat.key);
          const dayPct = cat.total > 0 ? (cat.dayCount / cat.total) * 100 : 0;
          const maxHourly = Math.max(1, ...cat.hourlyCounts);

          return (
            <div
              key={cat.key}
              className={`rounded-3xl p-5 bg-gradient-to-br ${theme.cardGradient} backdrop-blur-2xl border transition-all duration-200 flex flex-col justify-between shadow-[0_10px_30px_-14px_rgba(30,41,59,0.12)] hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-14px_rgba(30,41,59,0.16)] ${
                isFiltered
                  ? 'border-sky-500 ring-2 ring-sky-400/40'
                  : 'border-white/85'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl ${theme.iconBg} ${theme.iconText} flex items-center justify-center shrink-0 backdrop-blur-md border border-white/70`}
                    >
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 truncate">
                        {cat.label}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {getSubtitle(cat.key)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectKey(cat.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/80 border border-white text-xs font-medium text-slate-700 hover:text-slate-950 hover:bg-white shadow-2xs cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                  >
                    <span>เจาะลึก</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Count & Percentage */}
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-tabular text-3xl font-bold text-slate-900 tracking-tight">
                      {cat.total.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-500">งาน</span>
                  </div>
                  <span
                    className="font-mono-tabular text-sm font-bold px-2.5 py-0.5 rounded-xl bg-white/80 border border-white"
                    style={{ color: theme.accentHex }}
                  >
                    {cat.sharePercent.toFixed(1)}%
                  </span>
                </div>

                {/* Start & End Time for Category */}
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-white/55 border border-white/80 px-3 py-2">
                  <div>
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-600" />
                      <span>เวลาเริ่ม</span>
                    </span>
                    <p
                      className="font-mono-tabular text-xs font-bold text-slate-900 mt-0.5"
                      title={cat.startTime ? formatFullDateTime(cat.startTime) : undefined}
                    >
                      {cat.startTime ? formatTimeOnly(cat.startTime) : '—'}
                    </p>
                  </div>
                  <div className="border-l border-slate-200/60 pl-2.5">
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-indigo-600" />
                      <span>เวลาจบ</span>
                    </span>
                    <p
                      className="font-mono-tabular text-xs font-bold text-slate-900 mt-0.5"
                      title={cat.endTime ? formatFullDateTime(cat.endTime) : undefined}
                    >
                      {cat.endTime ? formatTimeOnly(cat.endTime) : '—'}
                    </p>
                  </div>
                </div>

                {/* Day / Night Shift Split */}
                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 font-mono-tabular">
                  <span className="inline-flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    เช้า {cat.dayCount.toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5 text-indigo-600" />
                    ดึก {cat.nightCount.toLocaleString()}
                  </span>
                  <span>{cat.uniqueUsers} คน</span>
                </div>

                <div className="mt-1.5 h-2 w-full rounded-full bg-white/80 overflow-hidden flex p-0.5">
                  {cat.dayCount > 0 && (
                    <div
                      className="h-full rounded-l-full bg-amber-400"
                      style={{ width: `${dayPct}%` }}
                    />
                  )}
                  {cat.nightCount > 0 && (
                    <div
                      className="h-full rounded-r-full bg-indigo-500"
                      style={{ width: `${100 - dayPct}%` }}
                    />
                  )}
                </div>

                {/* Mini 24h Sparkline */}
                <div className="mt-4 pt-3 border-t border-slate-200/50">
                  <div className="grid grid-cols-24 gap-0.5 items-end h-10">
                    {cat.hourlyCounts.map((c, h) => (
                      <div
                        key={h}
                        title={`${String(h).padStart(2, '0')}:00 — ${c} งาน`}
                        className="w-full rounded-full transition-all"
                        style={{
                          height: c > 0 ? `${Math.max(16, (c / maxHourly) * 100)}%` : '3px',
                          backgroundColor: c > 0 ? theme.accentHex : '#cbd5e1',
                          opacity: c > 0 ? 0.85 : 0.35,
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Sub-descriptions (Prty 40 / Prty 50) */}
                <div className="mt-3 pt-3 border-t border-slate-200/50 space-y-1.5">
                  {cat.subDescriptions.length > 0 ? (
                    cat.subDescriptions.slice(0, 3).map((sd) => (
                      <div
                        key={sd.description}
                        className="flex items-center justify-between gap-2 text-[11px] bg-white/55 border border-white/75 rounded-lg px-2.5 py-1"
                      >
                        <span className="text-slate-700 truncate" title={sd.description}>
                          {sd.description}
                        </span>
                        <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                          {sd.count.toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      เงื่อนไข: {cat.descriptionRules.join(' / ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/50">
                <button
                  type="button"
                  onClick={() => onToggleCategory(cat.key)}
                  className={`w-full py-2 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                    isFiltered
                      ? theme.buttonActive
                      : 'bg-white/80 hover:bg-white text-slate-800 border border-white shadow-2xs'
                  }`}
                >
                  {isFiltered
                    ? 'เลือกกลุ่มงานนี้อยู่ (คลิกเพื่อเอาออก)'
                    : `เลือกกรอง ${cat.label}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dedicated Detail Window Modal */}
      {inspectedCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm overflow-y-auto"
          onClick={() => setInspectKey(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass rounded-3xl p-6 md:p-8 max-w-3xl w-full my-8 space-y-6"
          >
            {(() => {
              const modalTheme = CATEGORY_THEMES[inspectedCategory.key];
              const ModalIcon = modalTheme.Icon;
              return (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-12 h-12 rounded-2xl ${modalTheme.iconBg} ${modalTheme.iconText} flex items-center justify-center shrink-0 border border-white/80`}
                      >
                        <ModalIcon className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-sky-700">
                          หน้าต่างรายละเอียดกลุ่มงาน (Task Category Window)
                        </p>
                        <h3 className="font-display text-2xl font-bold text-slate-900">
                          {inspectedCategory.label}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {getSubtitle(inspectedCategory.key)} · เกณฑ์:{' '}
                          <span className="font-mono-tabular text-slate-800">
                            {inspectedCategory.descriptionRules.join(' , ')}
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectKey(null)}
                      aria-label="ปิดหน้าต่าง"
                      className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/70 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Summary Strip including Start & End Time */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600">งาน Complete</span>
                      <p className="font-mono-tabular text-xl font-bold text-slate-900 mt-1">
                        {inspectedCategory.total.toLocaleString()}
                      </p>
                    </div>
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600">เวลาเริ่ม</span>
                      <p className="font-mono-tabular text-lg font-bold text-emerald-700 mt-1">
                        {inspectedCategory.startTime
                          ? formatTimeOnly(inspectedCategory.startTime)
                          : '—'}
                      </p>
                    </div>
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600">เวลาจบ</span>
                      <p className="font-mono-tabular text-lg font-bold text-indigo-700 mt-1">
                        {inspectedCategory.endTime
                          ? formatTimeOnly(inspectedCategory.endTime)
                          : '—'}
                      </p>
                    </div>
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600 flex items-center gap-1">
                        <Sun className="w-3 h-3 text-amber-500" /> กะเช้า
                      </span>
                      <p className="font-mono-tabular text-xl font-bold text-amber-700 mt-1">
                        {inspectedCategory.dayCount.toLocaleString()}
                      </p>
                    </div>
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600 flex items-center gap-1">
                        <Moon className="w-3 h-3 text-indigo-600" /> กะดึก
                      </span>
                      <p className="font-mono-tabular text-xl font-bold text-indigo-700 mt-1">
                        {inspectedCategory.nightCount.toLocaleString()}
                      </p>
                    </div>
                    <div className="liquid-glass-subtle rounded-2xl p-3.5">
                      <span className="text-[11px] text-slate-600">พนักงาน</span>
                      <p className="font-mono-tabular text-xl font-bold text-slate-900 mt-1">
                        {inspectedCategory.uniqueUsers.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Sub-descriptions table with Start / End Times */}
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                      แยกตาม Task Description (Priority)
                    </h4>
                    {inspectedCategory.subDescriptions.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3">
                        ยังไม่มีรายการงานในกลุ่มนี้ตามตัวกรองปัจจุบัน
                      </p>
                    ) : (
                      <div className="rounded-2xl border border-slate-200/80 bg-white/65 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/70 bg-white/80 text-slate-600">
                              <th className="text-left px-4 py-2.5 font-semibold">
                                Task Description
                              </th>
                              <th className="text-left px-3 py-2.5 font-semibold">เวลาเริ่ม</th>
                              <th className="text-left px-3 py-2.5 font-semibold">เวลาจบ</th>
                              <th className="text-right px-3 py-2.5 font-semibold">กะเช้า</th>
                              <th className="text-right px-3 py-2.5 font-semibold">กะดึก</th>
                              <th className="text-right px-4 py-2.5 font-semibold">รวม</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60">
                            {inspectedCategory.subDescriptions.map((sd) => (
                              <tr key={sd.description}>
                                <td className="px-4 py-2.5 font-medium text-slate-800">
                                  {sd.description}
                                </td>
                                <td className="px-3 py-2.5 font-mono-tabular text-emerald-700 whitespace-nowrap">
                                  {sd.startTime ? formatTimeOnly(sd.startTime) : '—'}
                                </td>
                                <td className="px-3 py-2.5 font-mono-tabular text-indigo-700 whitespace-nowrap">
                                  {sd.endTime ? formatTimeOnly(sd.endTime) : '—'}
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
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Top Operators in this Category */}
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                      พนักงานที่ทำยอดสูงสุดในกลุ่ม {inspectedCategory.label}
                    </h4>
                    {inspectedCategory.topOperators.length === 0 ? (
                      <p className="text-xs text-slate-500">ไม่มีข้อมูลพนักงาน</p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {inspectedCategory.topOperators.map((op, i) => (
                          <div
                            key={op.user}
                            className="liquid-glass-subtle rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-slate-800">
                              {i + 1}. {op.user}
                            </span>
                            <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                              {op.count.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedCategories.includes(inspectedCategory.key)) {
                          onToggleCategory(inspectedCategory.key);
                        }
                        setInspectKey(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                    >
                      เลือกกรอง {inspectedCategory.label}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </section>
  );
};
