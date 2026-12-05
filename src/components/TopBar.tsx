import React, { useState } from 'react';
import { FileSpreadsheet, LogIn, LogOut, UserCheck } from 'lucide-react';
import { ContainerWidth } from '../types/theme';

export type NavSection =
  | 'overview'
  | 'charts'
  | 'matrix'
  | 'waves'
  | 'gantt'
  | 'categories';

export interface TopBarAccountUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface TopBarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenUpload: () => void;
  hasData: boolean;
  containerWidth?: ContainerWidth;
  authReady?: boolean;
  user?: TopBarAccountUser | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
  isAuthBusy?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onNavigate,
  onOpenUpload,
  hasData,
  containerWidth = 'standard',
  authReady = true,
  user = null,
  onSignIn,
  onSignOut,
  isAuthBusy = false,
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const navItems: { id: NavSection; label: string }[] = [
    { id: 'overview', label: 'ภาพรวมรายชั่วโมง' },
    { id: 'charts', label: 'กราฟสะสม & อันดับ' },
    { id: 'matrix', label: 'ตาราง Matrix' },
    { id: 'waves', label: 'วิเคราะห์ Wave' },
    { id: 'gantt', label: 'Timeline เติม–จัด (Gantt)' },
    { id: 'categories', label: 'แยกประเภทงาน' },
  ];

  const userInitial = (
    user?.displayName?.[0] ||
    user?.email?.[0] ||
    'U'
  ).toUpperCase();

  return (
    <header className="sticky top-0 z-40 liquid-glass-header">
      <div
        className={`${
          containerWidth === 'full' ? 'max-w-full' : 'max-w-[1440px]'
        } mx-auto px-6 py-3.5 flex items-center justify-between gap-6 transition-all`}
      >
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity cursor-pointer"
        >
          RP20 Pulse
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!hasData && item.id !== 'overview' && item.id !== 'gantt'}
                onClick={() => onNavigate(item.id)}
                style={
                  isActive
                    ? { borderBottomColor: 'var(--ui-accent)' }
                    : undefined
                }
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isActive
                    ? 'text-slate-950 font-semibold border-b-2'
                    : 'text-slate-600 hover:text-slate-950 border-b-2 border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 flex items-center gap-2.5">
          {authReady && (
            <div className="relative">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200/80 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    title={user.email || user.displayName || 'บัญชีผู้ใช้'}
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'User'}
                        className="w-5 h-5 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 font-bold text-[11px] flex items-center justify-center">
                        {userInitial}
                      </span>
                    )}
                    <span className="hidden sm:inline max-w-[120px] truncate">
                      {user.displayName || user.email || 'บัญชีของฉัน'}
                    </span>
                  </button>

                  {accountMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setAccountMenuOpen(false)}
                      />
                      <div className="absolute right-0 mt-2 w-60 z-50 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 space-y-2.5">
                        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
                          <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                            <UserCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {user.displayName || 'ผู้ใช้งาน'}
                            </p>
                            {user.email && (
                              <p className="text-[11px] text-slate-500 truncate">
                                {user.email}
                              </p>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          ข้อมูลไฟล์ Excel และการตั้งค่าจะถูกซิงค์ไปยังบัญชีนี้แบบ Real-time
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onSignOut?.();
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>ออกจากระบบ</span>
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={isAuthBusy}
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/80 hover:bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5 text-sky-600" />
                  <span className="hidden sm:inline">ซิงค์บัญชี Google</span>
                  <span className="sm:hidden">เข้าสู่ระบบ</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenUpload}
            style={{
              background:
                'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-medium text-white hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{hasData ? 'เพิ่มไฟล์ Excel' : 'อัปโหลด Excel'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
