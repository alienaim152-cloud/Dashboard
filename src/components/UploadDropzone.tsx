import React, { useRef, useState } from 'react';
import { Download, FilePlus2, FileSpreadsheet, Plus, Sparkles, Upload, X } from 'lucide-react';
import { UploadedFileInfo } from '../types/rp20';

interface UploadDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  onLoadSampleData: () => void;
  onDownloadSampleTemplate: () => void;
  onOpenFileCreator?: () => void;
  isProcessing: boolean;
  errorMessage: string | null;
  uploadedFiles: UploadedFileInfo[];
  onRemoveFile?: (fileId: string) => void;
  isModal?: boolean;
  onCloseModal?: () => void;
}

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  onFilesSelected,
  onLoadSampleData,
  onDownloadSampleTemplate,
  onOpenFileCreator,
  isProcessing,
  errorMessage,
  uploadedFiles,
  onRemoveFile,
  isModal = false,
  onCloseModal,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      /\.(xlsx|xls|csv)$/i.test(f.name)
    );
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const content = (
    <div className="liquid-glass rounded-3xl p-8 md:p-10 w-full max-w-3xl mx-auto">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-sky-700 mb-1.5">
            Warehouse Productivity &amp; Wave Analytics
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            {isModal ? 'อัปโหลดไฟล์ RP20 / งานจัด Excel เพิ่มเติม' : 'นำเข้าไฟล์ RP20 หรือไฟล์งานจัด (Excel) เพื่อวิเคราะห์'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-xl">
            รองรับไฟล์ <span className="font-mono-tabular font-medium text-slate-800">.xlsx</span> และ{' '}
            <span className="font-mono-tabular font-medium text-slate-800">.xls</span> ระบบจะกรองสถานะ{' '}
            <span className="font-semibold text-slate-900">Complete</span> แยกรายชั่วโมง กะเช้า/กะดึก
            คำนวณ Wave No. และจัดกลุ่มงานให้อัตโนมัติ (หรือแยกไฟล์งานจัดเข้า Gantt Timeline ให้อัตโนมัติ)
          </p>
        </div>
        {isModal && onCloseModal && (
          <button
            type="button"
            onClick={onCloseModal}
            aria-label="ปิดหน้าต่าง"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={`rounded-2xl border-2 border-dashed p-8 md:p-10 text-center transition-all cursor-pointer ${
          isDragging
            ? 'border-sky-500 bg-sky-50/70 scale-[0.995]'
            : 'border-slate-300/80 bg-white/45 hover:bg-white/70 hover:border-sky-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="w-12 h-12 rounded-2xl bg-sky-600/10 text-sky-700 flex items-center justify-center mx-auto mb-4">
          {isModal ? <Plus className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
        </div>

        <p className="text-base font-semibold text-slate-900">
          {isProcessing ? 'กำลังประมวลผลไฟล์ Excel...' : 'ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์'}
        </p>
        <p className="text-xs text-slate-500 mt-1.5">
          เลือกได้หลายไฟล์พร้อมกัน · คอลัมน์หลัก: Task Description, By User, Task Status, Latest Task Update Date, Wave No.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>เลือกไฟล์ Excel (.xlsx / .xls)</span>
          </button>

          {!isModal && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={(e) => {
                e.stopPropagation();
                onLoadSampleData();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/80 text-slate-800 border border-slate-200 text-sm font-medium hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-sky-600" />
              <span>ทดสอบด้วยข้อมูลตัวอย่าง RP20</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDownloadSampleTemplate();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white/60 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>ดาวน์โหลดไฟล์ตัวอย่าง .xlsx</span>
          </button>

          {onOpenFileCreator && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFileCreator();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50/90 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>สร้างไฟล์ Excel ใหม่</span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 px-4 py-3 rounded-xl bg-rose-50/90 border border-rose-200 text-sm text-rose-800"
        >
          {errorMessage}
        </div>
      )}

      {uploadedFiles.length > 0 && (
        <div className="mt-6 pt-5 border-t border-slate-200/70">
          <p className="text-xs font-semibold text-slate-700 mb-3">
            ไฟล์ที่โหลดเข้าสู่ระบบแล้ว ({uploadedFiles.length} ไฟล์)
          </p>
          <div className="divide-y divide-slate-200/60">
            {uploadedFiles.map((file) => (
              <div
                key={file.id}
                className="py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">{file.name}</p>
                  <p className="text-xs text-slate-500 font-mono-tabular">
                    Complete {file.completeRows.toLocaleString()} รายการ · จากทั้งหมด{' '}
                    {file.totalRows.toLocaleString()} แถว
                  </p>
                </div>
                {onRemoveFile && (
                  <button
                    type="button"
                    onClick={() => onRemoveFile(file.id)}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  >
                    นำออก
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm overflow-y-auto"
        onClick={onCloseModal}
      >
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl my-8">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="py-10 px-4">
      {content}
    </div>
  );
};
