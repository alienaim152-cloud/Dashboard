import React, { useState } from 'react';
import { CategorySummary, TaskCategoryKey } from '../types/rp20';

interface CategoryDonutChartProps {
  categories: CategorySummary[];
  selectedCategories: TaskCategoryKey[];
  onToggleCategory: (category: TaskCategoryKey) => void;
  onClearCategories: () => void;
}

const CATEGORY_COLORS: Record<TaskCategoryKey, string> = {
  Putaway: '#0ea5e9',
  OVF: '#14b8a6',
  'FULL CASE': '#6366f1',
  'BREAK CASE': '#f59e0b',
  BULK: '#10b981',
  Other: '#94a3b8',
};

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  categories,
  selectedCategories,
  onToggleCategory,
  onClearCategories,
}) => {
  const [hoveredKey, setHoveredKey] = useState<TaskCategoryKey | null>(null);

  const total = categories.reduce((s, c) => s + c.total, 0);
  const activeSlices = categories.filter((c) => c.total > 0);

  const size = 196;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const segments = activeSlices.map((cat) => {
    const fraction = total > 0 ? cat.total / total : 0;
    const dashLength = fraction * circumference;
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += dashLength;
    return {
      ...cat,
      color: CATEGORY_COLORS[cat.key],
      dashLength,
      dashOffset,
    };
  });

  const hasSelection = selectedCategories.length > 0;
  const focusedSlice =
    hoveredKey !== null
      ? categories.find((c) => c.key === hoveredKey) || null
      : selectedCategories.length === 1
      ? categories.find((c) => c.key === selectedCategories[0]) || null
      : null;

  return (
    <section className="liquid-glass rounded-3xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            สรุปสัดส่วนงานแยกตามกลุ่มงาน (Category %)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            แผนภูมิโดนัทแสดง % ของแต่ละประเภทงาน — คลิกเลือกได้หลายกลุ่มงานพร้อมกัน
          </p>
        </div>
        {hasSelection && (
          <button
            type="button"
            onClick={onClearCategories}
            className="text-xs font-medium text-sky-700 hover:underline cursor-pointer whitespace-nowrap"
          >
            แสดงทุกกลุ่มงาน
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Donut SVG */}
        <div className="md:col-span-5 flex items-center justify-center">
          <div className="relative w-[196px] h-[196px]">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="-rotate-90"
              role="img"
              aria-label="แผนภูมิโดนัทสัดส่วนกลุ่มงาน"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="rgba(226, 232, 240, 0.7)"
                strokeWidth={strokeWidth}
              />
              {segments.map((seg) => {
                const isHovered = hoveredKey === seg.key;
                const isSelected = selectedCategories.includes(seg.key);
                const dimmed =
                  (hoveredKey !== null && !isHovered) ||
                  (hoveredKey === null && hasSelection && !isSelected);

                return (
                  <circle
                    key={seg.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered || isSelected ? strokeWidth + 5 : strokeWidth}
                    strokeDasharray={`${Math.max(0, seg.dashLength - 1.5)} ${circumference}`}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="butt"
                    opacity={dimmed ? 0.35 : 1}
                    className="transition-all duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onToggleCategory(seg.key)}
                  />
                );
              })}
            </svg>

            {/* Center Label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {focusedSlice ? (
                <>
                  <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[110px]">
                    {focusedSlice.label}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900 leading-tight mt-0.5">
                    {focusedSlice.sharePercent.toFixed(1)}%
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {focusedSlice.total.toLocaleString()} งาน
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-medium text-slate-500">
                    {hasSelection ? `เลือก ${selectedCategories.length} กลุ่ม` : 'งานทั้งหมด'}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900 leading-tight mt-0.5">
                    {total.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-slate-500">Complete</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Category Breakdown Legend Table */}
        <div className="md:col-span-7 space-y-2">
          {categories.map((cat) => {
            const color = CATEGORY_COLORS[cat.key];
            const isSelected = selectedCategories.includes(cat.key);
            const isHovered = hoveredKey === cat.key;

            return (
              <button
                key={cat.key}
                type="button"
                onMouseEnter={() => setHoveredKey(cat.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onToggleCategory(cat.key)}
                className={`w-full rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all cursor-pointer text-left ${
                  isSelected
                    ? 'bg-white/95 ring-1 ring-sky-500 shadow-xs'
                    : isHovered
                    ? 'bg-white/80'
                    : 'bg-white/45 hover:bg-white/75'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {cat.label}
                  </span>
                </div>

                <div className="flex items-center gap-4 shrink-0 font-mono-tabular">
                  <div className="w-24 hidden sm:block h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, cat.sharePercent)}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                  <span className="text-xs text-slate-600 w-16 text-right">
                    {cat.total.toLocaleString()} งาน
                  </span>
                  <span className="text-xs font-bold text-slate-900 w-12 text-right">
                    {cat.sharePercent.toFixed(1)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
