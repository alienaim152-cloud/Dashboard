import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, ChevronDown, Square } from 'lucide-react';
import { TaskCategoryKey } from '../types/rp20';

interface CategoryMultiSelectProps {
  selectedCategories: TaskCategoryKey[];
  onChange: (next: TaskCategoryKey[]) => void;
}

const ALL_CATEGORY_OPTIONS: { value: TaskCategoryKey; label: string; dotColor: string }[] = [
  { value: 'Putaway', label: 'Putaway', dotColor: '#0ea5e9' },
  { value: 'OVF', label: 'OVF', dotColor: '#14b8a6' },
  { value: 'FULL CASE', label: 'FULL CASE', dotColor: '#6366f1' },
  { value: 'BREAK CASE', label: 'BREAK CASE', dotColor: '#f59e0b' },
  { value: 'BULK', label: 'BULK', dotColor: '#10b981' },
  { value: 'Other', label: 'อื่นๆ (Other)', dotColor: '#64748b' },
];

export const CategoryMultiSelect: React.FC<CategoryMultiSelectProps> = ({
  selectedCategories,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const toggleItem = (key: TaskCategoryKey) => {
    if (selectedCategories.includes(key)) {
      onChange(selectedCategories.filter((c) => c !== key));
    } else {
      onChange([...selectedCategories, key]);
    }
  };

  const buttonText =
    selectedCategories.length === 0
      ? 'ทุกกลุ่มงาน (ทั้งหมด)'
      : selectedCategories.length === 1
      ? ALL_CATEGORY_OPTIONS.find((o) => o.value === selectedCategories[0])?.label ||
        selectedCategories[0]
      : `เลือก ${selectedCategories.length} กลุ่มงาน`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 flex items-center justify-between gap-2 cursor-pointer hover:bg-white transition-colors"
      >
        <span className="truncate">{buttonText}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 z-50 w-60 bg-white rounded-2xl p-2.5 border border-slate-200 shadow-2xl space-y-1.5">
          <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-100 text-[11px]">
            <span className="font-semibold text-slate-700">เลือกได้หลายกลุ่มงาน</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange(ALL_CATEGORY_OPTIONS.map((o) => o.value))}
                className="text-sky-700 hover:underline font-medium cursor-pointer"
              >
                ทั้งหมด
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
              >
                ล้าง
              </button>
            </div>
          </div>

          <div className="space-y-0.5">
            {ALL_CATEGORY_OPTIONS.map((opt) => {
              const checked = selectedCategories.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleItem(opt.value)}
                  className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer ${
                    checked
                      ? 'bg-sky-50 text-slate-950 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-sky-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: opt.dotColor }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
