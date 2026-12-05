import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface DateOption {
  key: string; // YYYY-MM-DD
  display: string; // DD/MM/YYYY
  count: number;
}

interface MiniCalendarPickerProps {
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  availableDates: DateOption[];
}

const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export const MiniCalendarPicker: React.FC<MiniCalendarPickerProps> = ({
  selectedDateKey,
  onSelectDate,
  availableDates,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const dateMap = useMemo(() => {
    const map = new Map<string, DateOption>();
    for (const d of availableDates) {
      map.set(d.key, d);
    }
    return map;
  }, [availableDates]);

  const initialYearMonth = useMemo(() => {
    const refKey =
      selectedDateKey !== 'all'
        ? selectedDateKey
        : availableDates[0]?.key || new Date().toISOString().slice(0, 10);
    const [y, m] = refKey.split('-').map(Number);
    return { year: y || 2026, month: (m || 1) - 1 };
  }, [selectedDateKey, availableDates]);

  const [viewYear, setViewYear] = useState(initialYearMonth.year);
  const [viewMonth, setViewMonth] = useState(initialYearMonth.month);

  useEffect(() => {
    if (isOpen) {
      setViewYear(initialYearMonth.year);
      setViewMonth(initialYearMonth.month);
    }
  }, [isOpen, initialYearMonth.year, initialYearMonth.month]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedLabel =
    selectedDateKey === 'all'
      ? `ทุกวันที่ (${availableDates.length} วัน)`
      : dateMap.get(selectedDateKey)?.display || selectedDateKey;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 flex items-center justify-between gap-2 cursor-pointer font-mono-tabular hover:bg-white transition-colors"
      >
        <span className="truncate">{selectedLabel}</span>
        <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 z-50 w-64 bg-white rounded-2xl p-3 border border-slate-200 shadow-2xl">
          {/* Header Month Nav */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="เดือนก่อนหน้า"
              className="p-1 rounded-lg hover:bg-white/80 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-900 font-mono-tabular">
              {THAI_MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="เดือนถัดไป"
              className="p-1 rounded-lg hover:bg-white/80 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="text-[10px] font-semibold text-slate-500 py-0.5"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarDays.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(
                day
              ).padStart(2, '0')}`;
              const info = dateMap.get(key);
              const isSelected = selectedDateKey === key;
              const hasData = Boolean(info);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onSelectDate(isSelected ? 'all' : key);
                    setIsOpen(false);
                  }}
                  title={info ? `${info.display} (${info.count.toLocaleString()} งาน)` : key}
                  className={`h-7 rounded-lg text-[11px] font-mono-tabular flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                    isSelected
                      ? 'bg-slate-900 text-white font-bold shadow-xs'
                      : hasData
                      ? 'bg-sky-500/15 text-sky-900 font-semibold hover:bg-sky-500/25'
                      : 'text-slate-400 hover:bg-white/60 hover:text-slate-700'
                  }`}
                >
                  <span>{day}</span>
                  {hasData && !isSelected && (
                    <span className="w-1 h-1 rounded-full bg-sky-600 absolute bottom-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Reset */}
          <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500">
              มีข้อมูล {availableDates.length} วัน
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectDate('all');
                setIsOpen(false);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                selectedDateKey === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              แสดงทุกวันที่
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
