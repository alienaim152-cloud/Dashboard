import React, { useMemo, useState } from 'react';
import { CalendarRange, Layers, PackageCheck } from 'lucide-react';
import { MonthlyBucket, RP20Record } from '../types/rp20';
import { computeMonthlyBuckets } from '../utils/analytics';

interface MonthlyCumulativeChartProps {
  records: RP20Record[];
}

export const MonthlyCumulativeChart: React.FC<MonthlyCumulativeChartProps> = ({
  records,
}) => {
  const [mode, setMode] = useState<'year' | 'active'>('year');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const monthlyData: MonthlyBucket[] = useMemo(
    () => computeMonthlyBuckets(records, mode),
    [records, mode]
  );

  const maxCumulative = Math.max(1, ...monthlyData.map((m) => m.cumulative));
  const hoveredBucket =
    hoveredKey !== null
      ? monthlyData.find((m) => m.monthKey === hoveredKey) || null
      : null;

  const totalAll = monthlyData[monthlyData.length - 1]?.cumulative || 0;

  return (
    <section className="liquid-glass rounded-3xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-100 to-sky-100 text-indigo-700 flex items-center justify-center shrink-0 shadow-2xs">
            <CalendarRange className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              กราฟแท่งแสดงยอดสะสมรายเดือน (Monthly Cumulative)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              แสดงยอดงาน Complete สะสมต่อเนื่องในแต่ละเดือน พร้อมตัวเลขกำกับบนทุกแท่ง
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/75 border border-white shadow-2xs">
          <button
            type="button"
            onClick={() => setMode('year')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              mode === 'year'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            12 เดือนทั้งปี
          </button>
          <button
            type="button"
            onClick={() => setMode('active')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
              mode === 'active'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เฉพาะเดือนที่มีข้อมูล
          </button>
        </div>
      </div>

      {/* Hover Info Bar */}
      <div className="min-h-[34px] mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredBucket ? (
          <div className="liquid-glass-subtle rounded-2xl px-3.5 py-1.5 flex flex-wrap items-center gap-3">
            <span className="font-bold text-slate-900">{hoveredBucket.fullLabel}</span>
            <span className="font-mono-tabular text-sky-700 font-semibold">
              เฉพาะเดือนนี้ +{hoveredBucket.count.toLocaleString()} งาน
            </span>
            <span className="font-mono-tabular font-bold text-indigo-800">
              สะสมรวม {hoveredBucket.cumulative.toLocaleString()} งาน
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-mono-tabular">
              <PackageCheck className="w-3.5 h-3.5 text-sky-600" />
              Putaway {hoveredBucket.putawayCount.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-mono-tabular">
              <Layers className="w-3.5 h-3.5 text-teal-600" />
              งานเติม {hoveredBucket.replenishCount.toLocaleString()}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">
            ชี้ที่แท่งรายเดือนเพื่อดูยอดงานเก็บ (Putaway) และงานเติม (Replenish) ประจำเดือนนั้น
          </span>
        )}
        <span className="font-mono-tabular text-slate-700 font-semibold">
          ยอดสะสมปลายงวด: {totalAll.toLocaleString()} งาน
        </span>
      </div>

      {/* Monthly Bars */}
      <div className="overflow-x-auto glass-scroll pb-1">
        <div
          className="min-w-[560px] grid gap-2.5 items-end h-56 pt-8 px-2 border-b border-slate-200/80"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, monthlyData.length)}, minmax(0, 1fr))`,
          }}
        >
          {monthlyData.map((m) => {
            const heightPct =
              m.cumulative > 0 ? Math.max(5, (m.cumulative / maxCumulative) * 100) : 0;
            const isHovered = hoveredKey === m.monthKey;
            const hasActivityInMonth = m.count > 0;

            return (
              <div
                key={m.monthKey}
                onMouseEnter={() => setHoveredKey(m.monthKey)}
                onMouseLeave={() => setHoveredKey(null)}
                className="h-full flex flex-col items-center justify-end cursor-pointer group"
              >
                <span
                  className={`font-mono-tabular text-[11px] mb-1.5 select-none whitespace-nowrap transition-all ${
                    m.cumulative > 0
                      ? isHovered
                        ? 'text-indigo-900 font-bold scale-105'
                        : 'text-slate-700 font-semibold'
                      : 'text-slate-300'
                  }`}
                >
                  {m.cumulative.toLocaleString()}
                </span>

                <div
                  className={`w-full max-w-[44px] rounded-t-xl transition-all duration-200 relative overflow-hidden ${
                    hasActivityInMonth
                      ? isHovered
                        ? 'shadow-md brightness-110'
                        : 'opacity-90'
                      : m.cumulative > 0
                      ? isHovered
                        ? 'bg-slate-400/70'
                        : 'bg-slate-300/65'
                      : 'bg-slate-200/60'
                  }`}
                  style={{
                    height: m.cumulative > 0 ? `${heightPct}%` : '3px',
                    background: hasActivityInMonth
                      ? 'linear-gradient(to top, var(--ui-accent-2), var(--ui-cum-color))'
                      : undefined,
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Month Labels */}
        <div
          className="min-w-[560px] grid gap-2.5 px-2 pt-2.5"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, monthlyData.length)}, minmax(0, 1fr))`,
          }}
        >
          {monthlyData.map((m) => (
            <div key={m.monthKey} className="text-center">
              <p
                className={`text-xs font-medium ${
                  m.count > 0 ? 'text-slate-900 font-bold' : 'text-slate-500'
                }`}
              >
                {m.shortLabel}
              </p>
              {m.count > 0 && (
                <p className="font-mono-tabular text-[10px] text-sky-700 font-semibold">
                  +{m.count.toLocaleString()}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
