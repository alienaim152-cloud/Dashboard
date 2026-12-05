import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface CalendarDateOption {
  key: string; // YYYY-MM-DD
  display: string; // DD/MM/YYYY
  count: number;
  hasDataCol?: boolean;
  hasReplenish?: boolean;
}

interface GanttCalendarPickerProps {
  selectedDateKey: string; // 'all' | 'YYYY-MM-DD'
  onSelectDateKey: (dateKey: string) => void;
  dateOptions: CalendarDateOption[];
  activeYearMonth: { year: number; month: number };
  onChangeYearMonth: (ym: { year: number; month: number }) => void;
  totalWaveCount: number;
}

const THAI_MONTH_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const WEEKDAY_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export const GanttCalendarPicker: React.FC<GanttCalendarPickerProps> = ({
  selectedDateKey,
  onSelectDateKey,
  dateOptions,
  activeYearMonth,
  onChangeYearMonth,
  totalWaveCount,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(activeYearMonth.year);
  const [viewMonth, setViewMonth] = useState<number>(activeYearMonth.month);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync calendar month/year when activeYearMonth or selectedDateKey changes
  useEffect(() => {
    if (selectedDateKey !== 'all') {
      const parts = selectedDateKey.split('-').map(Number);
      if (parts.length === 3 && parts[0] >= 1990 && parts[1] >= 1 && parts[1] <= 12) {
        setViewYear(parts[0]);
        setViewMonth(parts[1]);
        return;
      }
    }
    setViewYear(activeYearMonth.year);
    setViewMonth(activeYearMonth.month);
  }, [activeYearMonth.year, activeYearMonth.month, selectedDateKey]);

  // Close popover on click outside or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const dateOptionMap = useMemo(() => {
    const map = new Map<string, CalendarDateOption>();
    for (const opt of dateOptions) {
      map.set(opt.key, opt);
    }
    return map;
  }, [dateOptions]);

  const yearChoices = useMemo(() => {
    const yrs = new Set<number>([activeYearMonth.year, viewYear, new Date().getFullYear()]);
    for (const opt of dateOptions) {
      const y = Number(opt.key.slice(0, 4));
      if (y >= 1990 && y <= 2100) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [dateOptions, activeYearMonth.year, viewYear]);

  const daysInViewMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();

  const calendarCells = useMemo(() => {
    const cells: ({ day: number; key: string; option: CalendarDateOption | null } | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInViewMonth; day++) {
      const mm = String(viewMonth).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const key = `${viewYear}-${mm}-${dd}`;
      cells.push({
        day,
        key,
        option: dateOptionMap.get(key) || null,
      });
    }
    return cells;
  }, [viewYear, viewMonth, daysInViewMonth, firstWeekday, dateOptionMap]);

  const currentDayValue = useMemo(() => {
    if (selectedDateKey === 'all') return 'all';
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    if (y === viewYear && m === viewMonth && d >= 1 && d <= daysInViewMonth) {
      return String(d);
    }
    return 'all';
  }, [selectedDateKey, viewYear, viewMonth, daysInViewMonth]);

  const handleSelectDay = (dayVal: string) => {
    if (dayVal === 'all') {
      onSelectDateKey('all');
      return;
    }
    const dayNum = Math.min(daysInViewMonth, Math.max(1, Number(dayVal)));
    const key = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    onSelectDateKey(key);
  };

  const handleMonthChange = (nextMonth: number) => {
    setViewMonth(nextMonth);
    onChangeYearMonth({ year: viewYear, month: nextMonth });
    if (selectedDateKey !== 'all') {
      const curDay = Number(selectedDateKey.slice(8, 10)) || 1;
      const maxD = new Date(viewYear, nextMonth, 0).getDate();
      const clampedDay = Math.min(curDay, maxD);
      onSelectDateKey(
        `${viewYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
      );
    }
  };

  const handleYearChange = (nextYear: number) => {
    setViewYear(nextYear);
    onChangeYearMonth({ year: nextYear, month: viewMonth });
    if (selectedDateKey !== 'all') {
      const curDay = Number(selectedDateKey.slice(8, 10)) || 1;
      const maxD = new Date(nextYear, viewMonth, 0).getDate();
      const clampedDay = Math.min(curDay, maxD);
      onSelectDateKey(
        `${nextYear}-${String(viewMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
      );
    }
  };

  const stepMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    const ny = dt.getFullYear();
    const nm = dt.getMonth() + 1;
    setViewYear(ny);
    setViewMonth(nm);
    onChangeYearMonth({ year: ny, month: nm });
  };

  const stepAvailableDate = (dir: -1 | 1) => {
    if (dateOptions.length === 0) return;
    if (selectedDateKey === 'all') {
      onSelectDateKey(dir > 0 ? dateOptions[0].key : dateOptions[dateOptions.length - 1].key);
      return;
    }
    const idx = dateOptions.findIndex((d) => d.key === selectedDateKey);
    if (idx === -1) {
      onSelectDateKey(dateOptions[0].key);
      return;
    }
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < dateOptions.length) {
      onSelectDateKey(dateOptions[nextIdx].key);
    }
  };

  const selectedLabel = useMemo(() => {
    if (selectedDateKey === 'all') {
      return `ทุกวันที่ (${totalWaveCount} เวฟ)`;
    }
    const opt = dateOptionMap.get(selectedDateKey);
    if (opt) {
      return `${opt.display} (${opt.count} เวฟ)`;
    }
    const [y, m, d] = selectedDateKey.split('-');
    return `${d}/${m}/${y} (0 เวฟ)`;
  }, [selectedDateKey, dateOptionMap, totalWaveCount]);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      {/* Compact Day / Month / Year Selectors + Calendar Popover Trigger */}
      <div className="inline-flex items-center rounded-xl bg-white/90 border border-slate-200/90 divide-x divide-slate-200/80 shadow-2xs">
        <button
          type="button"
          onClick={() => stepAvailableDate(-1)}
          disabled={dateOptions.length === 0}
          title="วันก่อนหน้า"
          aria-label="วันก่อนหน้า"
          className="px-2 py-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-l-xl disabled:opacity-35 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Day Dropdown */}
        <select
          aria-label="เลือกวัน"
          value={currentDayValue}
          onChange={(e) => handleSelectDay(e.target.value)}
          className="px-2 py-2 bg-transparent text-xs font-mono-tabular font-semibold text-slate-800 focus:outline-none cursor-pointer"
        >
          <option value="all">ทุกวัน</option>
          {Array.from({ length: daysInViewMonth }, (_, i) => i + 1).map((dayNum) => {
            const key = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const opt = dateOptionMap.get(key);
            return (
              <option key={dayNum} value={String(dayNum)}>
                วันที่ {String(dayNum).padStart(2, '0')}
                {opt ? ` (${opt.count})` : ''}
              </option>
            );
          })}
        </select>

        {/* Month Dropdown */}
        <select
          aria-label="เลือกเดือน"
          value={viewMonth}
          onChange={(e) => handleMonthChange(Number(e.target.value))}
          className="px-2 py-2 bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer"
        >
          {THAI_MONTH_FULL.map((mName, idx) => (
            <option key={idx + 1} value={idx + 1}>
              {mName}
            </option>
          ))}
        </select>

        {/* Year Dropdown */}
        <select
          aria-label="เลือกปี"
          value={viewYear}
          onChange={(e) => handleYearChange(Number(e.target.value))}
          className="px-2 py-2 bg-transparent text-xs font-mono-tabular font-semibold text-slate-800 focus:outline-none cursor-pointer"
        >
          {yearChoices.map((yr) => (
            <option key={yr} value={yr}>
              {yr} ({yr + 543})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => stepAvailableDate(1)}
          disabled={dateOptions.length === 0}
          title="วันถัดไป"
          aria-label="วันถัดไป"
          className="px-2 py-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-r-xl disabled:opacity-35 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Calendar Popover Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
          isOpen
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white/90 hover:bg-white text-slate-800 border-slate-200/90'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span className="font-mono-tabular">{selectedLabel}</span>
      </button>

      {selectedDateKey !== 'all' && (
        <button
          type="button"
          onClick={() => onSelectDateKey('all')}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200/90 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
        >
          <X className="w-3.5 h-3.5" />
          <span>ดูทุกวัน</span>
        </button>
      )}

      {/* Calendar Popover Grid */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 z-50 w-80 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/95 shadow-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="เดือนก่อนหน้า"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-xs font-bold text-slate-900 text-center">
              {THAI_MONTH_FULL[viewMonth - 1]} {viewYear}{' '}
              <span className="text-slate-500 font-normal">(พ.ศ. {viewYear + 543})</span>
            </div>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="เดือนถัดไป"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
            {WEEKDAY_SHORT.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const isSelected = selectedDateKey === cell.key;
              const hasData = Boolean(cell.option && cell.option.count > 0);
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    onSelectDateKey(isSelected ? 'all' : cell.key);
                    setIsOpen(false);
                  }}
                  title={
                    cell.option
                      ? `${cell.option.display} · ${cell.option.count} เวฟ`
                      : cell.key
                  }
                  className={`h-9 rounded-lg flex flex-col items-center justify-center text-xs font-mono-tabular transition-colors cursor-pointer relative ${
                    isSelected
                      ? 'bg-slate-900 text-white font-bold shadow-xs'
                      : hasData
                      ? 'bg-sky-50/90 hover:bg-sky-100 text-slate-900 font-semibold border border-sky-200/80'
                      : 'text-slate-400 hover:bg-slate-100/70'
                  }`}
                >
                  <span>{cell.day}</span>
                  {hasData && (
                    <span
                      className={`text-[9px] leading-none ${
                        isSelected ? 'text-sky-300' : 'text-sky-700'
                      }`}
                    >
                      {cell.option!.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {dateOptions.length > 0 && (
            <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500">
                วันที่พบข้อมูลจากคอลัมน์ DATA / RP20 ({dateOptions.length} วัน)
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto glass-scroll">
                {dateOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onSelectDateKey(opt.key);
                      setIsOpen(false);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                      selectedDateKey === opt.key
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {opt.display} ({opt.count})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
