import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { ContainerWidth } from '../types/theme';

export type NavSection =
  | 'overview'
  | 'charts'
  | 'matrix'
  | 'waves'
  | 'gantt'
  | 'categories';

interface TopBarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenUpload: () => void;
  hasData: boolean;
  containerWidth?: ContainerWidth;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onNavigate,
  onOpenUpload,
  hasData,
  containerWidth = 'standard',
}) => {
  const navItems: { id: NavSection; label: string }[] = [
    { id: 'overview', label: 'ภาพรวมรายชั่วโมง' },
    { id: 'charts', label: 'กราฟสะสม & อันดับ' },
    { id: 'matrix', label: 'ตาราง Matrix' },
    { id: 'waves', label: 'วิเคราะห์ Wave' },
    { id: 'gantt', label: 'Timeline เติม–จัด (Gantt)' },
    { id: 'categories', label: 'แยกประเภทงาน' },
  ];

  return (
    <header className="sticky top-0 z-40 liquid-glass-header">
      <div
        className={`${
          containerWidth === 'full' ? 'max-w-full' : 'max-w-[1440px]'
        } mx-auto px-6 py-3.5 flex items-center justify-between gap-8 transition-all`}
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
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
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

        <div className="shrink-0">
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
