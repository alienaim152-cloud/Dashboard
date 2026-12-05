import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ColumnMapping, ParseResult } from '../types/rp20';

interface ColumnMappingModalProps {
  pendingResult: ParseResult;
  onConfirm: (mapping: ColumnMapping) => void;
  onCancel: () => void;
}

export const ColumnMappingModal: React.FC<ColumnMappingModalProps> = ({
  pendingResult,
  onConfirm,
  onCancel,
}) => {
  const [mapping, setMapping] = useState<ColumnMapping>(pendingResult.detectedMapping);

  const fields: { key: keyof ColumnMapping; label: string; required: boolean }[] = [
    { key: 'taskDescription', label: 'Task Description (รายละเอียดงาน)', required: true },
    { key: 'byUser', label: 'By User (ชื่อพนักงาน)', required: true },
    { key: 'taskStatus', label: 'Task Status (สถานะงาน)', required: true },
    {
      key: 'lpnFacilityStatus',
      label: 'LPN Facility Status (สำหรับ Putaway to Reserve)',
      required: false,
    },
    { key: 'latestUpdateDate', label: 'Latest Task Update Date (วัน-เวลาเสร็จ)', required: true },
    { key: 'waveNo', label: 'Wave No. (หมายเลขเวฟ)', required: false },
  ];

  const isValid =
    mapping.taskDescription &&
    mapping.byUser &&
    mapping.taskStatus &&
    mapping.latestUpdateDate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              จับคู่คอลัมน์จากไฟล์ Excel
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              ไฟล์: <span className="font-medium text-slate-800">{pendingResult.fileInfo.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 my-5">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {f.label} {f.required && <span className="text-rose-600">*</span>}
              </label>
              <select
                value={mapping[f.key]}
                onChange={(e) =>
                  setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="">{f.required ? '-- เลือกคอลัมน์ --' : '-- ไม่มี / ข้าม --'}</option>
                {pendingResult.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/70">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-white/70 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={!isValid}
            onClick={() => onConfirm(mapping)}
            className="px-5 py-2 rounded-xl text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            ยืนยันการจับคู่
          </button>
        </div>
      </div>
    </div>
  );
};
