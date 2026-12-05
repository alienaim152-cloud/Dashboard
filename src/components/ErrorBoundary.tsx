import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด';
    const isQuotaError =
      raw.includes('Quota exceeded') ||
      raw.includes('resource-exhausted') ||
      raw.includes('Free daily');
    return {
      hasError: true,
      message: raw,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
          <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {this.state.isQuotaError
                    ? 'โควต้าการใช้งานฐานข้อมูลรายวันเต็มแล้ว'
                    : 'เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล'}
                </h2>
                <p className="text-xs text-slate-500">
                  {this.state.isQuotaError
                    ? 'ระบบ Free Tier จะรีเซ็ตโควต้าใหม่ในวันถัดไป (Midnight Pacific) ข้อมูลในเครื่องของคุณยังถูกบันทึกไว้ใน Cache'
                    : 'กรุณารีเฟรชหน้าเว็บหรือเข้าสู่ระบบใหม่อีกครั้ง'}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] font-mono text-slate-600 break-words max-h-36 overflow-auto">
              {this.state.message}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>รีเฟรชหน้าเว็บ</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
