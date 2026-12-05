import React from 'react';
import {
  Calendar,
  FilePlus2,
  Layers,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ShiftType, TaskCategoryKey, UploadedFileInfo } from '../types/rp20';
import { MiniCalendarPicker } from './MiniCalendarPicker';
import { CategoryMultiSelect } from './CategoryMultiSelect';

export interface FilterState {
  dateKey: string;
  user: string;
  userSearch: string;
  taskDescription: string;
  categories: TaskCategoryKey[];
  waveNo: string;
  shift: 'all' | ShiftType;
}

interface FilterToolbarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  dates: { key: string; display: string; count: number }[];
  users: string[];
  taskDescriptions: string[];
  waves: string[];
  uploadedFiles: UploadedFileInfo[];
  onOpenUpload: () => void;
  onOpenFileCreator: () => void;
  onOpenCustomizer: () => void;
  onClearAll: () => void;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  filters,
  onChange,
  onReset,
  dates,
  users,
  taskDescriptions,
  waves,
  uploadedFiles,
  onOpenUpload,
  onOpenFileCreator,
  onOpenCustomizer,
  onClearAll,
}) => {
  const hasActiveFilter =
    filters.dateKey !== 'all' ||
    filters.user !== 'all' ||
    filters.userSearch.trim() !== '' ||
    filters.taskDescription !== 'all' ||
    filters.categories.length > 0 ||
    filters.waveNo !== 'all' ||
    filters.shift !== 'all';

  return (
    <section
      aria-label="ตัวกรองข้อมูล"
      className="liquid-glass rounded-2xl p-4 md:p-5 space-y-4 relative z-30"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">แหล่งข้อมูล RP20:</span>
          <span className="font-mono-tabular">{uploadedFiles.length} ไฟล์</span>
          <span aria-hidden="true">·</span>
          <span className="truncate max-w-[320px]">
            {uploadedFiles.map((f) => f.name).join(', ')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5" style={{ color: 'var(--ui-accent)' }} />
            <span>ปรับแต่งสี &amp; UI</span>
          </button>

          <button
            type="button"
            onClick={onOpenFileCreator}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>สร้างไฟล์</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-sky-600" />
            <span>เพิ่มไฟล์ Excel</span>
          </button>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/70 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ตตัวกรอง</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-rose-50 text-xs font-medium text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>ล้างข้อมูล</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        {/* Compact Mini Calendar Date Picker */}
        <div>
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span>วันที่ (ปฏิทิน)</span>
          </span>
          <MiniCalendarPicker
            selectedDateKey={filters.dateKey}
            onSelectDate={(dateKey) => onChange({ ...filters, dateKey })}
            availableDates={dates}
          />
        </div>

        {/* Search User Name Input */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <span>ค้นหาชื่อพนักงาน</span>
          </label>
          <div className="relative">
            <input
              type="text"
              value={filters.userSearch}
              onChange={(e) =>
                onChange({ ...filters, userSearch: e.target.value })
              }
              placeholder="พิมพ์ชื่อพนักงาน..."
              className="w-full pl-3 pr-7 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {filters.userSearch && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, userSearch: '' })}
                aria-label="ล้างคำค้นหาชื่อ"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* By User Dropdown */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <User className="w-3.5 h-3.5 text-slate-500" />
            <span>เลือกพนักงาน (By User)</span>
          </label>
          <select
            value={
              filters.user === 'all' || users.includes(filters.user)
                ? filters.user
                : 'all'
            }
            onChange={(e) => onChange({ ...filters, user: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">
              {filters.categories.length > 0
                ? `พนักงานในกลุ่มงาน (${users.length} คน)`
                : `พนักงานทั้งหมด (${users.length} คน)`}
            </option>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        {/* Multi-Select Category Dropdown */}
        <div>
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            <span>กลุ่มงาน (เลือกได้หลายหัวข้อ)</span>
          </span>
          <CategoryMultiSelect
            selectedCategories={filters.categories}
            onChange={(categories) => onChange({ ...filters, categories })}
          />
        </div>

        {/* Task Description Dropdown */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Task Description
          </label>
          <select
            value={filters.taskDescription}
            onChange={(e) =>
              onChange({ ...filters, taskDescription: e.target.value })
            }
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">
              ทุก Task Description ({taskDescriptions.length})
            </option>
            {taskDescriptions.map((td) => (
              <option key={td} value={td}>
                {td}
              </option>
            ))}
          </select>
        </div>

        {/* Wave No. Dropdown */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Wave No.
          </label>
          <select
            value={filters.waveNo}
            onChange={(e) => onChange({ ...filters, waveNo: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono-tabular"
          >
            <option value="all">ทุก Wave ({waves.length})</option>
            {waves.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>

        {/* Shift Segmented Selector */}
        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1">
            กะการทำงาน (Shift)
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/65 border border-slate-200/80">
            <button
              type="button"
              onClick={() => onChange({ ...filters, shift: 'all' })}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filters.shift === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filters, shift: 'day' })}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filters.shift === 'day'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="กะเช้า 05:00 - 16:59"
            >
              <Sun className="w-3.5 h-3.5" />
              <span>เช้า</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filters, shift: 'night' })}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filters.shift === 'night'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="กะดึก 17:00 - 04:59"
            >
              <Moon className="w-3.5 h-3.5" />
              <span>ดึก</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
