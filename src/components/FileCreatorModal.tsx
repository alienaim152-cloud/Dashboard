import React, { useState } from 'react';
import {
  CheckSquare,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RP20Record, TaskCategoryKey } from '../types/rp20';
import {
  createBlankRP20TemplateArray,
  createCustomRP20WorkbookArray,
} from '../utils/rp20Parser';
import { exportDashboardToExcel, formatFullDateTime } from '../utils/analytics';

interface FileCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadGeneratedFiles: (files: File[]) => void;
  records: RP20Record[];
}

type CreatorTab = 'custom-rp20' | 'template' | 'report';

const ALL_CATS: TaskCategoryKey[] = [
  'Putaway',
  'OVF',
  'FULL CASE',
  'BREAK CASE',
  'BULK',
];

const TASK_DESC_CHOICES = [
  'Putaway to Reserve',
  'Replenish Active Cherry  Pick  Prty 40',
  'Replenish Active Cherry  Pick  Prty 50',
  'Replenish Case Pick from Reserve Prty 40',
  'Replenish Case Pick from Reserve Prty 50',
  'Replenish Full iLPN to Active Prty 40',
  'Replenish Full iLPN to Active Prty 50',
  'Replenishment Dynamic Bulk Prty 50',
  'Replenishment Dynamic Bulk Prty 40',
];

const LPN_CHOICES = [
  'Putaway',
  'Case consumed to active',
  'Case consumed to case pick',
  'Consumed',
];

function triggerBytesDownload(bytes: Uint8Array, fileName: string) {
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const FileCreatorModal: React.FC<FileCreatorModalProps> = ({
  isOpen,
  onClose,
  onLoadGeneratedFiles,
  records,
}) => {
  const [activeTab, setActiveTab] = useState<CreatorTab>('custom-rp20');
  const [fileName, setFileName] = useState('RP20_Generated_Report');
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [days, setDays] = useState(2);
  const [wavesPerDay, setWavesPerDay] = useState(3);
  const [tasksPerWave, setTasksPerWave] = useState(80);
  const [selectedCats, setSelectedCats] = useState<TaskCategoryKey[]>([...ALL_CATS]);
  const [operatorsInput, setOperatorsInput] = useState(
    'SOMCHAI.K, NATTAPONG.P, SUPAPORN.T, WORAWUT.S, KANOKWAN.M, PONGSAK.R'
  );

  // Manual row builder state for Template tab
  const [manualRows, setManualRows] = useState<
    {
      taskId: string;
      waveNo: string;
      taskDescription: string;
      taskStatus: string;
      lpnFacilityStatus: string;
      byUser: string;
      latestUpdateDate: string;
    }[]
  >([]);
  const [rowWave, setRowWave] = useState('WV-261129-01');
  const [rowDesc, setRowDesc] = useState('Putaway to Reserve');
  const [rowLpn, setRowLpn] = useState('Putaway');
  const [rowUser, setRowUser] = useState('SOMCHAI.K');
  const [rowDate, setRowDate] = useState(() => formatFullDateTime(new Date()));

  if (!isOpen) return null;

  const toggleCat = (cat: TaskCategoryKey) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const buildCustomBytes = () => {
    const operatorNames = operatorsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return createCustomRP20WorkbookArray({
      startDate,
      days,
      wavesPerDay,
      tasksPerWave,
      operatorNames,
      categories: selectedCats,
    });
  };

  const handleDownloadCustom = () => {
    const bytes = buildCustomBytes();
    triggerBytesDownload(bytes, fileName || 'RP20_Generated_Report');
  };

  const handleCreateAndLoadToApp = () => {
    const bytes = buildCustomBytes();
    const safeName = (fileName || 'RP20_Generated_Report').endsWith('.xlsx')
      ? fileName
      : `${fileName || 'RP20_Generated_Report'}.xlsx`;
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const file = new File([blob], safeName, { type: blob.type });
    onLoadGeneratedFiles([file]);
    onClose();
  };

  const handleAddManualRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rowUser.trim()) return;
    setManualRows((prev) => [
      ...prev,
      {
        taskId: `TSK-${10001 + prev.length}`,
        waveNo: rowWave.trim(),
        taskDescription: rowDesc,
        taskStatus: 'Complete',
        lpnFacilityStatus: rowLpn,
        byUser: rowUser.trim(),
        latestUpdateDate: rowDate.trim() || formatFullDateTime(new Date()),
      },
    ]);
  };

  const handleDownloadTemplate = () => {
    const bytes = createBlankRP20TemplateArray(manualRows);
    triggerBytesDownload(
      bytes,
      manualRows.length > 0 ? 'RP20_Manual_Data' : 'RP20_Blank_Template'
    );
  };

  const handleLoadManualToApp = () => {
    const bytes = createBlankRP20TemplateArray(manualRows);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const file = new File([blob], 'RP20_Manual_Data.xlsx', { type: blob.type });
    onLoadGeneratedFiles([file]);
    onClose();
  };

  const handleDownloadCsvReport = () => {
    if (records.length === 0) return;
    const headers = [
      'Latest Task Update Date',
      'Category',
      'Task Description',
      'By User',
      'Wave No.',
      'LPN Facility Status',
      'Task Status',
      'Shift',
      'Source File',
    ];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...records.map((r) =>
        [
          formatFullDateTime(r.updateDate),
          r.category,
          r.taskDescription,
          r.byUser,
          r.waveNo || '',
          r.lpnFacilityStatus || '',
          r.taskStatus,
          r.shift === 'day' ? 'Day' : 'Night',
          r.sourceFile,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RP20-Records-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const estimatedTotalRows = days * wavesPerDay * tasksPerWave;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass rounded-3xl p-6 md:p-7 max-w-2xl w-full my-8 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-xs"
              style={{
                background:
                  'linear-gradient(135deg, var(--ui-accent), var(--ui-accent-2))',
              }}
            >
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
                สร้างไฟล์ Excel &amp; รายงาน RP20 (.xlsx / .csv)
              </h2>
              <p className="text-xs text-slate-600">
                สร้างไฟล์ข้อมูล RP20 แบบกำหนดเอง, ไฟล์ Template เปล่า, หรือส่งออกรายงานสรุปได้ทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างสร้างไฟล์"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-white/70 border border-slate-200/80">
          <button
            type="button"
            onClick={() => setActiveTab('custom-rp20')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'custom-rp20'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สร้างไฟล์ข้อมูล RP20 (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('template')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'template'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สร้าง Template / กรอกแถวเอง
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'report'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สร้างไฟล์รายงานสรุป
          </button>
        </div>

        {/* TAB 1: Custom RP20 File Generator */}
        {activeTab === 'custom-rp20' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อไฟล์ (.xlsx)
                </label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันที่เริ่มต้น
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  จำนวนวัน
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={days}
                  onChange={(e) => setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Wave / วัน
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={wavesPerDay}
                  onChange={(e) =>
                    setWavesPerDay(Math.max(1, Math.min(8, Number(e.target.value) || 1)))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  งาน / Wave
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={tasksPerWave}
                  onChange={(e) =>
                    setTasksPerWave(Math.max(10, Math.min(300, Number(e.target.value) || 10)))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                กลุ่มงานที่ต้องการสร้างในไฟล์
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_CATS.map((cat) => {
                  const checked = selectedCats.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCat(cat)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'bg-sky-50 border-sky-300 text-slate-900'
                          : 'bg-white/60 border-slate-200 text-slate-500'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 text-sky-600" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รายชื่อพนักงาน (คั่นด้วยเครื่องหมายจุลภาค ,)
              </label>
              <input
                type="text"
                value={operatorsInput}
                onChange={(e) => setOperatorsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-mono-tabular text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
              <span className="text-xs font-mono-tabular text-slate-600">
                จำนวนแถวที่จะสร้าง: <strong>{estimatedTotalRows.toLocaleString()}</strong> แถว Complete
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCustom}
                  disabled={selectedCats.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs font-semibold text-slate-900 hover:bg-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>สร้าง &amp; ดาวน์โหลด .xlsx</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateAndLoadToApp}
                  disabled={selectedCats.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  style={{
                    background:
                      'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>สร้าง &amp; นำเข้า Dashboard ทันที</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Template & Manual Row Builder */}
        {activeTab === 'template' && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddManualRow}
              className="liquid-glass-subtle rounded-2xl p-4 space-y-3"
            >
              <p className="text-xs font-semibold text-slate-800">
                เพิ่มรายการงานทีละแถว (หรือไม่เพิ่มเพื่อดาวน์โหลดไฟล์ Template เปล่า)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={rowDesc}
                  onChange={(e) => setRowDesc(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                >
                  {TASK_DESC_CHOICES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={rowLpn}
                  onChange={(e) => setRowLpn(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                >
                  {LPN_CHOICES.map((l) => (
                    <option key={l} value={l}>
                      LPN: {l}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={rowUser}
                  onChange={(e) => setRowUser(e.target.value)}
                  placeholder="By User"
                  className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={rowWave}
                  onChange={(e) => setRowWave(e.target.value)}
                  placeholder="Wave No."
                  className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={rowDate}
                  onChange={(e) => setRowDate(e.target.value)}
                  placeholder="DD/MM/YYYY HH:mm:ss"
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono-tabular text-slate-900"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มแถว</span>
                </button>
              </div>
            </form>

            {manualRows.length > 0 && (
              <div className="max-h-40 overflow-y-auto glass-scroll rounded-xl border border-slate-200/80 bg-white/75 divide-y divide-slate-200/60 text-xs">
                {manualRows.map((r, i) => (
                  <div
                    key={r.taskId}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-slate-800">
                      {i + 1}. {r.byUser} · {r.taskDescription} · {r.waveNo}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setManualRows((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-rose-600 hover:text-rose-800 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {manualRows.length > 0
                    ? `ดาวน์โหลดไฟล์ที่สร้าง (${manualRows.length} แถว) .xlsx`
                    : 'ดาวน์โหลด Template เปล่า (.xlsx)'}
                </span>
              </button>
              {manualRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleLoadManualToApp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  style={{
                    background:
                      'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>นำเข้า Dashboard</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Export Summary Reports */}
        {activeTab === 'report' && (
          <div className="space-y-3">
            {records.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                ยังไม่มีข้อมูลใน Dashboard กรุณานำเข้าหรือสร้างไฟล์ข้อมูล RP20 ก่อนส่งออกรายงานสรุป
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => exportDashboardToExcel(records)}
                  className="p-4 rounded-2xl border border-slate-200 bg-white/80 hover:bg-white text-left space-y-1.5 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>สร้างไฟล์รายงานรวม (Multi-Sheet .xlsx)</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    รวมหน้า Dashboard พร้อมลิงก์ Sheet รายวัน, ตาราง Matrix และแยกตามกลุ่มงาน ({records.length.toLocaleString()} รายการ)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsvReport}
                  className="p-4 rounded-2xl border border-slate-200 bg-white/80 hover:bg-white text-left space-y-1.5 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-sky-700 font-bold text-xs">
                    <Download className="w-4 h-4" />
                    <span>สร้างไฟล์รายการงาน (.csv UTF-8)</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    ส่งออกข้อมูลงาน Complete ทั้งหมดตามตัวกรองปัจจุบันเป็นไฟล์ CSV เปิดใน Excel ได้ทันที
                  </p>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
