import React from 'react';
import { CheckCircle2, Moon, Sparkles, Sun, Users } from 'lucide-react';
import { HourlyBucket, OperatorRankItem, RP20Record } from '../types/rp20';
import { CustomDashboardWidget } from '../types/theme';

interface KpiOverviewProps {
  records: RP20Record[];
  totalCompleteAllFiles: number;
  hourlyBuckets: HourlyBucket[];
  operators: OperatorRankItem[];
  dateLabel: string;
  customWidgets?: CustomDashboardWidget[];
}

export const KpiOverview: React.FC<KpiOverviewProps> = ({
  records,
  totalCompleteAllFiles,
  hourlyBuckets,
  operators,
  dateLabel,
  customWidgets = [],
}) => {
  const total = records.length;
  const dayCount = records.filter((r) => r.shift === 'day').length;
  const nightCount = records.filter((r) => r.shift === 'night').length;
  const dayPct = total > 0 ? ((dayCount / total) * 100).toFixed(1) : '0.0';
  const nightPct = total > 0 ? ((nightCount / total) * 100).toFixed(1) : '0.0';

  const peakBucket = hourlyBuckets.reduce<HourlyBucket | null>(
    (best, curr) => (!best || curr.count > best.count ? curr : best),
    null
  );

  const avgPerOperator = operators.length > 0 ? total / operators.length : 0;

  return (
    <section
      aria-label="สรุปภาพรวม"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {/* Total Complete */}
      <div className="rounded-3xl p-5 bg-gradient-to-br from-sky-50/90 via-white/75 to-cyan-50/70 backdrop-blur-xl border border-white/90 shadow-sm flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-700">
              ยอดงาน Complete ทั้งหมด
            </span>
            <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
              {dateLabel}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-sky-100/90 text-sky-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 tracking-tight">
            {total.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            จากข้อมูล Complete รวม {totalCompleteAllFiles.toLocaleString()} งาน
          </p>
        </div>
      </div>

      {/* Day Shift */}
      <div className="rounded-3xl p-5 bg-gradient-to-br from-amber-50/90 via-white/75 to-orange-50/65 backdrop-blur-xl border border-white/90 shadow-sm flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-700">
              กะเช้า (Day Shift)
            </span>
            <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
              05:00 – 16:59 น.
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-amber-100/90 text-amber-500 flex items-center justify-center shrink-0">
            <Sun className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline gap-2.5">
            <p className="font-mono-tabular text-3xl font-bold text-slate-900 tracking-tight">
              {dayCount.toLocaleString()}
            </p>
            <span className="font-mono-tabular text-sm font-bold text-amber-700">
              {dayPct}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-white/85 p-0.5 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${dayPct}%`,
                backgroundColor: 'var(--ui-day-color)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Night Shift */}
      <div className="rounded-3xl p-5 bg-gradient-to-br from-indigo-50/90 via-white/75 to-violet-50/70 backdrop-blur-xl border border-white/90 shadow-sm flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-700">
              กะดึก (Night Shift)
            </span>
            <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
              17:00 – 04:59 น.
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-indigo-100/90 text-indigo-600 flex items-center justify-center shrink-0">
            <Moon className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline gap-2.5">
            <p className="font-mono-tabular text-3xl font-bold text-slate-900 tracking-tight">
              {nightCount.toLocaleString()}
            </p>
            <span className="font-mono-tabular text-sm font-bold text-indigo-700">
              {nightPct}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-white/85 p-0.5 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${nightPct}%`,
                backgroundColor: 'var(--ui-night-color)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Operators & Peak Hour */}
      <div className="rounded-3xl p-5 bg-gradient-to-br from-emerald-50/90 via-white/75 to-teal-50/70 backdrop-blur-xl border border-white/90 shadow-sm flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-700">
              พนักงาน (By User)
            </span>
            <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
              Peak {peakBucket && peakBucket.count > 0 ? peakBucket.label : '—'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-100/90 text-emerald-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline gap-2">
            <p className="font-mono-tabular text-3xl font-bold text-slate-900 tracking-tight">
              {operators.length.toLocaleString()}
            </p>
            <span className="text-xs text-slate-600 font-medium">คน</span>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            เฉลี่ย {avgPerOperator.toFixed(1)} งาน/คน · สูงสุด{' '}
            {peakBucket ? peakBucket.count.toLocaleString() : 0} งาน/ชม.
          </p>
        </div>
      </div>
      {/* Custom User-Added KPI Cards */}
      {customWidgets.map((w) => (
        <div
          key={w.id}
          className="liquid-glass rounded-3xl p-5 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-slate-700 truncate block">
                {w.title}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                ข้อมูลเพิ่มเติม
              </p>
            </div>
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-xs"
              style={{ backgroundColor: w.accentColor || 'var(--ui-accent)' }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 tracking-tight truncate">
              {w.value}
            </p>
            {w.subtitle && (
              <p className="text-xs text-slate-500 mt-1 truncate">{w.subtitle}</p>
            )}
          </div>
        </div>
      ))}
    </section>
  );
};
