import React, { useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { HourlyBucket, OperatorRankItem, RP20Record } from '../types/rp20';
import { computeHourlyBuckets } from '../utils/analytics';

interface HourlyChartsProps {
  records: RP20Record[];
  operators: OperatorRankItem[];
  onSelectUser: (user: string) => void;
  selectedUser: string;
}

export const HourlyCharts: React.FC<HourlyChartsProps> = ({
  records,
  operators,
  onSelectUser,
  selectedUser,
}) => {
  const [cumulativeOrder, setCumulativeOrder] = useState<'calendar' | 'shift'>('calendar');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [hoveredCumHour, setHoveredCumHour] = useState<number | null>(null);

  const hourlyData: HourlyBucket[] = useMemo(
    () => computeHourlyBuckets(records, 'calendar'),
    [records]
  );

  const cumulativeData: HourlyBucket[] = useMemo(
    () => computeHourlyBuckets(records, cumulativeOrder),
    [records, cumulativeOrder]
  );

  const maxHourly = Math.max(1, ...hourlyData.map((b) => b.count));
  const maxCumulative = Math.max(1, ...cumulativeData.map((b) => b.cumulative));

  const topOperators = operators.slice(0, 12);
  const maxOperatorTotal = Math.max(1, ...topOperators.map((o) => o.total));

  const activeHourlyTooltip =
    hoveredHour !== null ? hourlyData.find((h) => h.hour === hoveredHour) || null : null;

  const activeCumTooltip =
    hoveredCumHour !== null
      ? cumulativeData.find((h) => h.hour === hoveredCumHour) || null
      : null;

  return (
    <div className="space-y-6">
      {/* 1. Hourly Productivity Bar Chart (00:00 - 23:00) */}
      <section className="liquid-glass rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
              ยอดงานรายชั่วโมง (00:00 – 23:00 น.)
            </h2>
            <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>กะเช้า 05:00 – 16:59</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                <span>กะดึก 17:00 – 04:59</span>
              </span>
            </p>
          </div>

          <div className="min-h-[36px] flex items-center">
            {activeHourlyTooltip ? (
              <div className="liquid-glass-subtle rounded-xl px-3.5 py-1.5 text-xs flex items-center gap-3">
                <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-slate-900">
                  {activeHourlyTooltip.shift === 'day' ? (
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  )}
                  {activeHourlyTooltip.label}
                </span>
                <span className="font-mono-tabular font-bold text-sky-700">
                  {activeHourlyTooltip.count.toLocaleString()} งาน
                </span>
                <span className="text-slate-500 font-mono-tabular">
                  {activeHourlyTooltip.uniqueUsers} คน
                </span>
                {activeHourlyTooltip.topUser && (
                  <span className="text-slate-600 hidden sm:inline">
                    Top: {activeHourlyTooltip.topUser} ({activeHourlyTooltip.topUserCount})
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                ชี้ที่แท่งกราฟเพื่อดูรายละเอียดรายชั่วโมง
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto glass-scroll pb-2">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-24 gap-1.5 items-end h-60 pt-7 px-1 border-b border-slate-200/80">
              {hourlyData.map((b) => {
                const heightPct = b.count > 0 ? Math.max(4, (b.count / maxHourly) * 100) : 0;
                const isDay = b.shift === 'day';
                const isHovered = hoveredHour === b.hour;
                return (
                  <div
                    key={b.hour}
                    onMouseEnter={() => setHoveredHour(b.hour)}
                    onMouseLeave={() => setHoveredHour(null)}
                    className="h-full flex flex-col items-center justify-end group cursor-pointer"
                  >
                    <span
                      className={`font-mono-tabular text-[10px] mb-1 transition-colors ${
                        b.count > 0
                          ? isHovered
                            ? 'text-slate-950 font-bold'
                            : 'text-slate-600 font-medium'
                          : 'text-transparent'
                      }`}
                    >
                      {b.count > 0 ? b.count : '0'}
                    </span>
                    <div
                      className={`w-full rounded-t-lg transition-all duration-200 ${
                        isHovered ? 'shadow-md brightness-110' : ''
                      }`}
                      style={{
                        height: b.count > 0 ? `${heightPct}%` : '2px',
                        opacity: b.count > 0 ? (isHovered ? 1 : 0.88) : 0.25,
                        backgroundColor: isDay
                          ? 'var(--ui-day-color)'
                          : 'var(--ui-night-color)',
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* X-axis Hours + Shift Icons */}
            <div className="grid grid-cols-24 gap-1.5 px-1 pt-2">
              {hourlyData.map((b) => (
                <div
                  key={b.hour}
                  className="flex flex-col items-center gap-0.5 text-center"
                >
                  {b.shift === 'day' ? (
                    <Sun
                      className="w-3 h-3 text-amber-500"
                      aria-label="กะเช้า"
                    />
                  ) : (
                    <Moon
                      className="w-3 h-3 text-indigo-500"
                      aria-label="กะดึก"
                    />
                  )}
                  <span className="font-mono-tabular text-[11px] font-medium text-slate-700">
                    {String(b.hour).padStart(2, '0')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Cumulative Hourly Bar Chart with Exact Value Labels + Top Operators Ranking */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Cumulative Bar Chart (7 cols) */}
        <section className="xl:col-span-7 liquid-glass rounded-3xl p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                กราฟแท่งแสดงยอดสะสมรายชั่วโมง
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                แสดงตัวเลขยอดสะสมบนทุกแท่ง ({cumulativeOrder === 'calendar' ? '00:00 – 23:00' : 'รอบกะ 05:00 – 04:00'})
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/65 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setCumulativeOrder('calendar')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  cumulativeOrder === 'calendar'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                00:00 – 23:00
              </button>
              <button
                type="button"
                onClick={() => setCumulativeOrder('shift')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  cumulativeOrder === 'shift'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                รอบกะ 05:00 – 04:00
              </button>
            </div>
          </div>

          <div className="min-h-[24px] mb-2 text-xs text-slate-600 font-mono-tabular">
            {activeCumTooltip ? (
              <span>
                เวลา {activeCumTooltip.label} · ยอดชั่วโมงนี้ +{activeCumTooltip.count.toLocaleString()} ·{' '}
                <strong className="text-sky-800">
                  สะสม {activeCumTooltip.cumulative.toLocaleString()} งาน
                </strong>
              </span>
            ) : (
              <span>
                ยอดสะสมปลายรอบ: <strong className="text-slate-900">{records.length.toLocaleString()} งาน</strong>
              </span>
            )}
          </div>

          <div className="overflow-x-auto glass-scroll pb-1 flex-1 flex flex-col justify-end">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-24 gap-1 items-end h-60 pt-8 px-1 border-b border-slate-200/80">
                {cumulativeData.map((b) => {
                  const heightPct =
                    b.cumulative > 0 ? Math.max(4, (b.cumulative / maxCumulative) * 100) : 0;
                  const isHovered = hoveredCumHour === b.hour;
                  const isDay = b.shift === 'day';

                  return (
                    <div
                      key={b.hour}
                      onMouseEnter={() => setHoveredCumHour(b.hour)}
                      onMouseLeave={() => setHoveredCumHour(null)}
                      className="h-full flex flex-col items-center justify-end cursor-pointer"
                    >
                      <span
                        className={`font-mono-tabular text-[9px] leading-none mb-1.5 select-none whitespace-nowrap ${
                          b.cumulative > 0
                            ? isHovered
                              ? 'text-sky-900 font-bold scale-105'
                              : 'text-slate-700 font-semibold'
                            : 'text-slate-400'
                        }`}
                      >
                        {b.cumulative}
                      </span>
                      <div
                        className={`w-full rounded-t-md transition-all duration-200 ${
                          isHovered ? 'brightness-110 shadow-sm' : ''
                        }`}
                        style={{
                          height: b.cumulative > 0 ? `${heightPct}%` : '2px',
                          opacity: b.cumulative > 0 ? (isDay ? 0.92 : 0.72) : 0.2,
                          background: isDay
                            ? 'linear-gradient(to top, var(--ui-cum-color), var(--ui-accent-2))'
                            : 'linear-gradient(to top, var(--ui-night-color), var(--ui-cum-color))',
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-24 gap-1 px-1 pt-2">
                {cumulativeData.map((b) => (
                  <div key={b.hour} className="flex flex-col items-center gap-0.5">
                    {b.shift === 'day' ? (
                      <Sun className="w-2.5 h-2.5 text-amber-500" />
                    ) : (
                      <Moon className="w-2.5 h-2.5 text-indigo-500" />
                    )}
                    <span className="font-mono-tabular text-[10px] text-slate-600">
                      {String(b.hour).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Top Operators Ranking Chart (5 cols) */}
        <section className="xl:col-span-5 liquid-glass rounded-3xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                จัดอันดับท็อปพนักงาน (Top By User)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                คลิกชื่อพนักงานเพื่อกรองข้อมูลเฉพาะบุคคล ({operators.length} คน)
              </p>
            </div>
            {selectedUser !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectUser('all')}
                className="text-xs font-medium text-sky-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                ดูทุกคน
              </button>
            )}
          </div>

          {topOperators.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-slate-500">
              ไม่มีข้อมูลพนักงานตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {topOperators.map((op, index) => {
                const totalWidthPct = (op.total / maxOperatorTotal) * 100;
                const dayRatioPct = op.total > 0 ? (op.dayCount / op.total) * 100 : 0;
                const nightRatioPct = 100 - dayRatioPct;
                const isSelected = selectedUser === op.user;

                return (
                  <button
                    key={op.user}
                    type="button"
                    onClick={() =>
                      onSelectUser(isSelected ? 'all' : op.user)
                    }
                    className={`w-full text-left rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-500/15 ring-1 ring-sky-500/40'
                        : 'hover:bg-white/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular w-5 text-slate-400 font-semibold shrink-0">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {op.user}
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0 hidden sm:inline">
                          · {op.primaryCategory}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                        <span className="font-bold text-slate-900">
                          {op.total.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-slate-500 w-11 text-right">
                          {op.sharePercent.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden">
                      <div
                        className="h-full flex rounded-full overflow-hidden transition-all duration-300"
                        style={{ width: `${Math.max(2, totalWidthPct)}%` }}
                      >
                        {op.dayCount > 0 && (
                          <div
                            className="h-full"
                            style={{
                              width: `${dayRatioPct}%`,
                              backgroundColor: 'var(--ui-day-color)',
                            }}
                            title={`กะเช้า: ${op.dayCount}`}
                          />
                        )}
                        {op.nightCount > 0 && (
                          <div
                            className="h-full"
                            style={{
                              width: `${nightRatioPct}%`,
                              backgroundColor: 'var(--ui-night-color)',
                            }}
                            title={`กะดึก: ${op.nightCount}`}
                          />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
