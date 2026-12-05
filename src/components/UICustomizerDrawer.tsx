import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChartLayoutMode,
  ContainerWidth,
  CustomDashboardWidget,
  DashboardSectionId,
  DensityScale,
  FontScale,
  RadiusScale,
  SavedUIPreset,
  SurfaceStyle,
  UIThemeConfig,
} from '../types/theme';
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  DEFAULT_THEME_CONFIG,
  SECTION_LABELS,
} from '../utils/themeConfig';

interface UICustomizerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  config: UIThemeConfig;
  onChange: (next: UIThemeConfig) => void;
  onReset: () => void;
  savedPresets: SavedUIPreset[];
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

type StudioTab = 'colors' | 'layout' | 'sections' | 'presets';

const QUICK_THEME_PRESETS: {
  id: string;
  name: string;
  desc: string;
  swatch: string;
  patch: Partial<UIThemeConfig>;
}[] = [
  {
    id: 'default-aurora',
    name: 'Aurora Glass (ค่าเริ่มต้น)',
    desc: 'ฟ้าพาสเทลละมุนตา กระจกโปร่งแสง',
    swatch: 'linear-gradient(135deg, #0284c7, #a7f3d0)',
    patch: {
      accentPresetId: 'ocean-sky',
      useCustomAccent: false,
      backgroundPresetId: 'aurora-pastel',
      useCustomBg: false,
      dayShiftColor: '#f59e0b',
      nightShiftColor: '#4f46e5',
      cumulativeColor: '#0284c7',
      surfaceStyle: 'glass',
      glassOpacity: 74,
      glassBlur: 28,
    },
  },
  {
    id: 'emerald-ops',
    name: 'Emerald Warehouse',
    desc: 'เขียวมิ้นต์สดใส โฟกัสความแม่นยำ',
    swatch: 'linear-gradient(135deg, #059669, #14b8a6)',
    patch: {
      accentPresetId: 'emerald-mint',
      useCustomAccent: false,
      backgroundPresetId: 'mint-breeze',
      useCustomBg: false,
      dayShiftColor: '#f59e0b',
      nightShiftColor: '#0f766e',
      cumulativeColor: '#059669',
      surfaceStyle: 'tinted',
      glassOpacity: 78,
      glassBlur: 24,
    },
  },
  {
    id: 'midnight-glass',
    name: 'Midnight Luminous Glass',
    desc: 'พื้นหลังกลางคืนเข้ม การ์ดกระจกสว่างเด่น',
    swatch: 'linear-gradient(135deg, #0f172a, #4f46e5)',
    patch: {
      accentPresetId: 'royal-indigo',
      useCustomAccent: false,
      backgroundPresetId: 'midnight-indigo',
      useCustomBg: false,
      dayShiftColor: '#fbbf24',
      nightShiftColor: '#6366f1',
      cumulativeColor: '#38bdf8',
      surfaceStyle: 'glass',
      glassOpacity: 88,
      glassBlur: 26,
    },
  },
  {
    id: 'sunset-coral',
    name: 'Warm Coral & Amber',
    desc: 'โทนอุ่นชมพู-ส้ม สดใสมีพลัง',
    swatch: 'linear-gradient(135deg, #e11d48, #f59e0b)',
    patch: {
      accentPresetId: 'rose-coral',
      useCustomAccent: false,
      backgroundPresetId: 'lavender-rose',
      useCustomBg: false,
      dayShiftColor: '#f97316',
      nightShiftColor: '#7c3aed',
      cumulativeColor: '#e11d48',
      surfaceStyle: 'tinted',
      glassOpacity: 76,
      glassBlur: 26,
    },
  },
  {
    id: 'crisp-solid',
    name: 'High-Contrast Solid',
    desc: 'พื้นหลังเรียบ การ์ดขาวคมชัด อ่านง่ายที่สุด',
    swatch: 'linear-gradient(135deg, #334155, #e2e8f0)',
    patch: {
      accentPresetId: 'slate-graphite',
      useCustomAccent: false,
      backgroundPresetId: 'pure-minimal',
      useCustomBg: false,
      dayShiftColor: '#d97706',
      nightShiftColor: '#334155',
      cumulativeColor: '#0284c7',
      surfaceStyle: 'solid',
      glassOpacity: 95,
      glassBlur: 0,
    },
  },
];

export const UICustomizerDrawer: React.FC<UICustomizerDrawerProps> = ({
  isOpen,
  onClose,
  config,
  onChange,
  onReset,
  savedPresets,
  onSavePreset,
  onDeletePreset,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('colors');
  const [presetName, setPresetName] = useState('');
  const [newWidgetTitle, setNewWidgetTitle] = useState('');
  const [newWidgetValue, setNewWidgetValue] = useState('');
  const [newWidgetSub, setNewWidgetSub] = useState('');
  const [newWidgetColor, setNewWidgetColor] = useState('#0284c7');

  if (!isOpen) return null;

  const moveSection = (id: DashboardSectionId, dir: -1 | 1) => {
    const idx = config.sectionOrder.indexOf(id);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= config.sectionOrder.length) return;
    const nextOrder = [...config.sectionOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    onChange({ ...config, sectionOrder: nextOrder });
  };

  const toggleSectionVisibility = (id: DashboardSectionId) => {
    const isHidden = config.hiddenSections.includes(id);
    onChange({
      ...config,
      hiddenSections: isHidden
        ? config.hiddenSections.filter((s) => s !== id)
        : [...config.hiddenSections, id],
    });
  };

  const handleAddWidget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWidgetTitle.trim() || !newWidgetValue.trim()) return;
    const widget: CustomDashboardWidget = {
      id: `cw-${Date.now()}`,
      title: newWidgetTitle.trim(),
      value: newWidgetValue.trim(),
      subtitle: newWidgetSub.trim(),
      accentColor: newWidgetColor,
    };
    onChange({
      ...config,
      customWidgets: [...config.customWidgets, widget],
    });
    setNewWidgetTitle('');
    setNewWidgetValue('');
    setNewWidgetSub('');
  };

  const handleRemoveWidget = (id: string) => {
    onChange({
      ...config,
      customWidgets: config.customWidgets.filter((w) => w.id !== id),
    });
  };

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    onSavePreset(presetName.trim());
    setPresetName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        aria-label="สตูดิโอปรับแต่งสีและหน้า UI"
        className="w-full max-w-md h-full bg-white/95 backdrop-blur-2xl border-l border-white shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs"
              style={{
                background:
                  'linear-gradient(135deg, var(--ui-accent), var(--ui-accent-2))',
              }}
            >
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                ปรับแต่งสี &amp; หน้าตา UI
              </h2>
              <p className="text-[11px] text-slate-500">
                เปลี่ยนสี ปรับรูปแบบการ์ด จัดเรียง และเพิ่มการ์ดได้อิสระ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างปรับแต่ง"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-200/70 bg-slate-50/70 grid grid-cols-4 gap-1">
          {(
            [
              { id: 'colors', label: 'สีสัน', Icon: Palette },
              { id: 'layout', label: 'รูปแบบ UI', Icon: Sliders },
              { id: 'sections', label: 'จัดเรียง/เพิ่ม', Icon: LayoutGrid },
              { id: 'presets', label: 'เทมเพลต', Icon: Sparkles },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeTab === id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto glass-scroll p-5 space-y-6">
          {/* TAB 1: COLORS */}
          {activeTab === 'colors' && (
            <>
              {/* Accent Color Palettes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800">
                    สีธีมหลัก (Accent Color)
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {config.useCustomAccent
                      ? config.customAccentHex
                      : ACCENT_PRESETS.find((p) => p.id === config.accentPresetId)?.name}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const active =
                      !config.useCustomAccent && config.accentPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...config,
                            accentPresetId: preset.id,
                            useCustomAccent: false,
                            cumulativeColor: preset.primary,
                          })
                        }
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          active
                            ? 'border-slate-900 bg-slate-50 font-semibold text-slate-950 shadow-2xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-4 h-4 rounded-md shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                            }}
                          />
                          <span className="truncate">{preset.name}</span>
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Accent Color Picker */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="text-xs font-medium text-slate-700">
                    เลือกสีธีมเองแบบอิสระ:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.customAccentHex}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          customAccentHex: e.target.value,
                          useCustomAccent: true,
                          cumulativeColor: e.target.value,
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={config.customAccentHex}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          customAccentHex: e.target.value,
                          useCustomAccent: true,
                        })
                      }
                      className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono-tabular text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Background Canvas Presets */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200/80">
                <h3 className="text-xs font-bold text-slate-800">
                  สีพื้นหลัง &amp; บรรยากาศ (Background Canvas)
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {BACKGROUND_PRESETS.map((bg) => {
                    const active =
                      !config.useCustomBg && config.backgroundPresetId === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...config,
                            backgroundPresetId: bg.id,
                            useCustomBg: false,
                          })
                        }
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          active
                            ? 'border-slate-900 bg-slate-50 font-semibold text-slate-950'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-5 h-5 rounded-md border border-slate-200 shrink-0"
                            style={{ background: bg.previewSwatch }}
                          />
                          <span className="truncate">{bg.name}</span>
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Background Color Picker */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="text-xs font-medium text-slate-700">
                    กำหนดสีพื้นหลังเอง:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.customBgHex}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          customBgHex: e.target.value,
                          useCustomBg: true,
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={config.customBgHex}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          customBgHex: e.target.value,
                          useCustomBg: true,
                        })
                      }
                      className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono-tabular text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Shift & Chart Colors */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200/80">
                <h3 className="text-xs font-bold text-slate-800">
                  สีกราฟ &amp; กะการทำงาน (Chart &amp; Shift Colors)
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-xs font-medium text-slate-700">
                      สีแท่งกะเช้า (Day Shift)
                    </span>
                    <div className="flex items-center gap-2">
                      {['#f59e0b', '#fb923c', '#eab308', '#10b981', '#0ea5e9'].map(
                        (hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onChange({ ...config, dayShiftColor: hex })}
                            className={`w-5 h-5 rounded-full cursor-pointer border ${
                              config.dayShiftColor === hex
                                ? 'ring-2 ring-slate-900 border-white'
                                : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`เลือกสีกะเช้า ${hex}`}
                          />
                        )
                      )}
                      <input
                        type="color"
                        value={config.dayShiftColor}
                        onChange={(e) =>
                          onChange({ ...config, dayShiftColor: e.target.value })
                        }
                        className="w-7 h-7 rounded-md border border-slate-300 cursor-pointer p-0"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-xs font-medium text-slate-700">
                      สีแท่งกะดึก (Night Shift)
                    </span>
                    <div className="flex items-center gap-2">
                      {['#4f46e5', '#7c3aed', '#0f766e', '#e11d48', '#334155'].map(
                        (hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onChange({ ...config, nightShiftColor: hex })}
                            className={`w-5 h-5 rounded-full cursor-pointer border ${
                              config.nightShiftColor === hex
                                ? 'ring-2 ring-slate-900 border-white'
                                : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`เลือกสีกะดึก ${hex}`}
                          />
                        )
                      )}
                      <input
                        type="color"
                        value={config.nightShiftColor}
                        onChange={(e) =>
                          onChange({ ...config, nightShiftColor: e.target.value })
                        }
                        className="w-7 h-7 rounded-md border border-slate-300 cursor-pointer p-0"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-xs font-medium text-slate-700">
                      สีกราฟยอดสะสม (Cumulative)
                    </span>
                    <div className="flex items-center gap-2">
                      {['#0284c7', '#059669', '#7c3aed', '#e11d48', '#d97706'].map(
                        (hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onChange({ ...config, cumulativeColor: hex })}
                            className={`w-5 h-5 rounded-full cursor-pointer border ${
                              config.cumulativeColor === hex
                                ? 'ring-2 ring-slate-900 border-white'
                                : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`เลือกสีกราฟยอดสะสม ${hex}`}
                          />
                        )
                      )}
                      <input
                        type="color"
                        value={config.cumulativeColor}
                        onChange={(e) =>
                          onChange({ ...config, cumulativeColor: e.target.value })
                        }
                        className="w-7 h-7 rounded-md border border-slate-300 cursor-pointer p-0"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: UI LAYOUT & STYLE */}
          {activeTab === 'layout' && (
            <>
              {/* Surface Style */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800">
                  รูปแบบพื้นผิวการ์ด (Surface Style)
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'glass', label: 'Liquid Glass', desc: 'โปร่งใสไล่แสง' },
                      { id: 'tinted', label: 'Tinted Glass', desc: 'กระจกย้อมสีธีม' },
                      { id: 'solid', label: 'Solid Crisp', desc: 'ทึบคมชัดพิเศษ' },
                      { id: 'minimal', label: 'Soft Minimal', desc: 'มินิมอลไร้ขอบ' },
                    ] as { id: SurfaceStyle; label: string; desc: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ ...config, surfaceStyle: item.id })}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        config.surfaceStyle === item.id
                          ? 'border-slate-900 bg-slate-50 shadow-2xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">{item.label}</p>
                      <p className="text-[11px] text-slate-500">{item.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Glass Opacity & Blur Sliders */}
              <div className="space-y-3 pt-4 border-t border-slate-200/80">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">ความทึบแสงการ์ด (Opacity)</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {config.glassOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={45}
                    max={95}
                    value={config.glassOpacity}
                    onChange={(e) =>
                      onChange({ ...config, glassOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">ความเบลอกระจก (Backdrop Blur)</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {config.glassBlur}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={config.glassBlur}
                    onChange={(e) =>
                      onChange({ ...config, glassBlur: Number(e.target.value) })
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>
              </div>

              {/* Corner Radius */}
              <div className="space-y-2 pt-4 border-t border-slate-200/80">
                <h3 className="text-xs font-bold text-slate-800">
                  ความโค้งมนของมุม (Border Radius)
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'compact', label: 'เหลี่ยมคม' },
                      { id: 'balanced', label: 'สมดุล' },
                      { id: 'rounded', label: 'โค้งมนมาก' },
                    ] as { id: RadiusScale; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...config, radiusScale: opt.id })}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                        config.radiusScale === opt.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Layout Density & Font Scale */}
              <div className="space-y-3 pt-4 border-t border-slate-200/80">
                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-2">
                    ความหนาแน่นของพื้นที่ (Density)
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'compact', label: 'กะทัดรัด' },
                        { id: 'comfortable', label: 'ปกติ' },
                        { id: 'spacious', label: 'โปร่งสบาย' },
                      ] as { id: DensityScale; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...config, densityScale: opt.id })}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                          config.densityScale === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-2">
                    ขนาดตัวอักษร (Font Scale)
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'sm', label: 'เล็ก (92%)' },
                        { id: 'md', label: 'ปกติ (100%)' },
                        { id: 'lg', label: 'ใหญ่ (108%)' },
                      ] as { id: FontScale; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...config, fontScale: opt.id })}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                          config.fontScale === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-2">
                    ความกว้างหน้าจอ &amp; การจัดวางกราฟ
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'standard', label: 'กว้างมาตรฐาน (1440px)' },
                        { id: 'full', label: 'เต็มความกว้างหน้าจอ' },
                      ] as { id: ContainerWidth; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...config, containerWidth: opt.id })}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                          config.containerWidth === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {(
                      [
                        { id: 'stacked', label: 'กราฟเรียงบน-ล่าง' },
                        { id: 'split', label: 'โดนัท+รายเดือน 2 คอลัมน์' },
                      ] as { id: ChartLayoutMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...config, chartLayoutMode: opt.id })}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                          config.chartLayoutMode === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 3: SECTIONS REORDER, TOGGLE & CUSTOM WIDGETS */}
          {activeTab === 'sections' && (
            <>
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800">
                  จัดลำดับ &amp; เปิด-ปิดส่วนแสดงผลบนหน้าเว็บ
                </h3>
                <p className="text-[11px] text-slate-500">
                  เลื่อนขึ้น/ลงเพื่อจัดเรียงหน้า UI ใหม่ได้ทันที หรือซ่อนส่วนที่ไม่ต้องการ
                </p>

                <div className="space-y-2">
                  {config.sectionOrder.map((secId, index) => {
                    const meta = SECTION_LABELS[secId];
                    const isHidden = config.hiddenSections.includes(secId);
                    return (
                      <div
                        key={secId}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${
                          isHidden
                            ? 'bg-slate-100/80 border-slate-200/70 opacity-65'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {index + 1}. {meta.title}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {meta.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveSection(secId, -1)}
                            aria-label="เลื่อนขึ้น"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === config.sectionOrder.length - 1}
                            onClick={() => moveSection(secId, 1)}
                            aria-label="เลื่อนลง"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSectionVisibility(secId)}
                            aria-label={isHidden ? 'แสดงส่วนนี้' : 'ซ่อนส่วนนี้'}
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              isHidden
                                ? 'bg-slate-200 border-slate-300 text-slate-600'
                                : 'bg-sky-50 border-sky-200 text-sky-700'
                            }`}
                          >
                            {isHidden ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Freely Add Custom KPI / Target Cards */}
              <div className="space-y-3 pt-4 border-t border-slate-200/80">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    เพิ่มการ์ดข้อมูลอิสระ (Custom Widgets)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    สร้างการ์ดเป้าหมายกะ หมายเหตุ หรือตัวเลขเพิ่มเติมแสดงบน KPI Overview
                  </p>
                </div>

                <form onSubmit={handleAddWidget} className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <input
                    type="text"
                    value={newWidgetTitle}
                    onChange={(e) => setNewWidgetTitle(e.target.value)}
                    placeholder="หัวข้อการ์ด (เช่น เป้าหมายยอดวันนี้)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newWidgetValue}
                      onChange={(e) => setNewWidgetValue(e.target.value)}
                      placeholder="ค่า/ตัวเลข (เช่น 1,500 งาน)"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                    />
                    <div className="flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 bg-white">
                      <span className="text-[11px] text-slate-600">สีไอคอน:</span>
                      <input
                        type="color"
                        value={newWidgetColor}
                        onChange={(e) => setNewWidgetColor(e.target.value)}
                        className="w-6 h-6 rounded border-0 p-0 cursor-pointer"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={newWidgetSub}
                    onChange={(e) => setNewWidgetSub(e.target.value)}
                    placeholder="ข้อความย่อยเพิ่มเติม (ไม่บังคับ)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={!newWidgetTitle.trim() || !newWidgetValue.trim()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มการ์ดลงหน้า Dashboard</span>
                  </button>
                </form>

                {config.customWidgets.length > 0 && (
                  <div className="space-y-1.5">
                    {config.customWidgets.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: w.accentColor }}
                          />
                          <span className="font-semibold text-slate-800 truncate">
                            {w.title}:
                          </span>
                          <span className="font-mono-tabular text-slate-600 truncate">
                            {w.value}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveWidget(w.id)}
                          aria-label="ลบการ์ด"
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 4: PRESETS */}
          {activeTab === 'presets' && (
            <>
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800">
                  เทมเพลตสำเร็จรูป (Quick Theme Presets)
                </h3>
                <div className="space-y-2">
                  {QUICK_THEME_PRESETS.map((qp) => (
                    <button
                      key={qp.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          ...qp.patch,
                        })
                      }
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-400 text-left transition-all cursor-pointer"
                    >
                      <span
                        className="w-9 h-9 rounded-xl shrink-0 border border-white shadow-xs"
                        style={{ background: qp.swatch }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {qp.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{qp.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-200/80">
                <h3 className="text-xs font-bold text-slate-800">
                  บันทึกชุดรูปแบบของคุณเอง (My Saved Presets)
                </h3>
                <form onSubmit={handleCreatePreset} className="flex gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="ตั้งชื่อชุดสี & UI..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={!presetName.trim()}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>บันทึก</span>
                  </button>
                </form>

                {savedPresets.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-2">
                    ยังไม่มีชุดรูปแบบที่บันทึกไว้ ปรับสี/UI แล้วกดบันทึกไว้ใช้งานภายหลังได้ทันที
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedPresets.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onChange(sp.config)}
                          className="flex-1 text-left font-semibold text-slate-900 hover:underline truncate cursor-pointer"
                        >
                          {sp.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(sp.id)}
                          aria-label="ลบเทมเพลต"
                          className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/90 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onReset();
            }}
            disabled={JSON.stringify(config) === JSON.stringify(DEFAULT_THEME_CONFIG)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่าเริ่มต้น</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{
              background:
                'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
            }}
          >
            เสร็จสิ้น
          </button>
        </div>
      </aside>
    </div>
  );
};
