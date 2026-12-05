import { useEffect, useMemo, useRef, useState } from 'react';
import { Palette } from 'lucide-react';
import {
  ColumnMapping,
  ParseResult,
  RP20Record,
  TaskCategoryKey,
  UploadedFileInfo,
} from './types/rp20';
import { DashboardSectionId, SavedUIPreset, UIThemeConfig } from './types/theme';
import { PickingFileInfo, RawPickingWaveEntry } from './types/gantt';
import {
  buildRecordsFromRows,
  createSampleRP20WorkbookArray,
  parseRP20ExcelFile,
} from './utils/rp20Parser';
import {
  createSamplePickingWorkbookArray,
  inferPickingDefaultYearMonth,
  parsePickingExcelFile,
  resolvePickingWavesWithCalendar,
} from './utils/pickingParser';
import {
  computeCategorySummaries,
  computeHourlyBuckets,
  computeOperatorRankings,
  computeWaveSummaries,
} from './utils/analytics';
import { buildReplenishVsPickingWaves } from './utils/ganttAnalytics';
import {
  applyThemeToDocument,
  DEFAULT_THEME_CONFIG,
  loadSavedPresets,
  loadSavedThemeConfig,
  savePresets,
  saveThemeConfig,
} from './utils/themeConfig';
import { NavSection, TopBar } from './components/TopBar';
import { UploadDropzone } from './components/UploadDropzone';
import { ColumnMappingModal } from './components/ColumnMappingModal';
import { FilterState, FilterToolbar } from './components/FilterToolbar';
import { KpiOverview } from './components/KpiOverview';
import { HourlyCharts } from './components/HourlyCharts';
import { MonthlyCumulativeChart } from './components/MonthlyCumulativeChart';
import { OperatorHourMatrix } from './components/OperatorHourMatrix';
import { WaveAnalyticsPanel } from './components/WaveAnalyticsPanel';
import { ReplenishmentPickingGantt } from './components/ReplenishmentPickingGantt';
import { CategoryWindow } from './components/CategoryWindow';
import { CategoryDonutChart } from './components/CategoryDonutChart';
import { TaskDetailsPanel } from './components/TaskDetailsPanel';
import { UICustomizerDrawer } from './components/UICustomizerDrawer';
import { FileCreatorModal } from './components/FileCreatorModal';

const INITIAL_FILTERS: FilterState = {
  dateKey: 'all',
  user: 'all',
  userSearch: '',
  taskDescription: 'all',
  categories: [],
  waveNo: 'all',
  shift: 'all',
};

export default function App() {
  const [records, setRecords] = useState<RP20Record[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileInfo[]>([]);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isFileCreatorOpen, setIsFileCreatorOpen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [themeConfig, setThemeConfig] = useState<UIThemeConfig>(() =>
    loadSavedThemeConfig()
  );
  const [savedPresets, setSavedPresets] = useState<SavedUIPreset[]>(() =>
    loadSavedPresets()
  );
  const [pendingMappingQueue, setPendingMappingQueue] = useState<ParseResult[]>([]);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');

  // Picking Excel files & Gantt Timeline state
  const [pickingFiles, setPickingFiles] = useState<PickingFileInfo[]>([]);
  const [rawPickingEntries, setRawPickingEntries] = useState<RawPickingWaveEntry[]>([]);
  const [pickingYearMonthOverride, setPickingYearMonthOverride] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const [isPickingProcessing, setIsPickingProcessing] = useState(false);
  const [pickingError, setPickingError] = useState<string | null>(null);
  const [pickingWarnings, setPickingWarnings] = useState<string[]>([]);
  const [isGanttModalOpen, setIsGanttModalOpen] = useState(false);

  useEffect(() => {
    applyThemeToDocument(themeConfig);
    saveThemeConfig(themeConfig);
  }, [themeConfig]);

  const handleSavePreset = (name: string) => {
    const newPreset: SavedUIPreset = {
      id: `preset-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      config: themeConfig,
    };
    const next = [newPreset, ...savedPresets];
    setSavedPresets(next);
    savePresets(next);
  };

  const handleDeletePreset = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    savePresets(next);
  };

  const overviewRef = useRef<HTMLDivElement>(null);
  const chartsRef = useRef<HTMLDivElement>(null);
  const matrixRef = useRef<HTMLDivElement>(null);
  const wavesRef = useRef<HTMLDivElement>(null);
  const ganttRef = useRef<HTMLDivElement>(null);
  const categoriesRef = useRef<HTMLDivElement>(null);

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    if (
      section === 'gantt' &&
      (records.length === 0 || themeConfig.hiddenSections.includes('gantt'))
    ) {
      setIsGanttModalOpen(true);
      return;
    }
    const refMap: Record<NavSection, React.RefObject<HTMLDivElement | null>> = {
      overview: overviewRef,
      charts: chartsRef,
      matrix: matrixRef,
      waves: wavesRef,
      gantt: ganttRef,
      categories: categoriesRef,
    };
    const target = refMap[section]?.current;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const applyParseResult = (result: ParseResult) => {
    setUploadedFiles((prev) => [...prev, result.fileInfo]);
    setRecords((prev) => [...prev, ...result.records]);
  };

  const handleFilesSelected = async (files: File[]) => {
    setIsProcessing(true);
    setErrorMessage(null);
    const needMapping: ParseResult[] = [];
    let addedCount = 0;
    let addedPickingCount = 0;

    try {
      for (const file of files) {
        const result = await parseRP20ExcelFile(file);
        if (result.missingRequired.length > 0) {
          // Check if the uploaded file is actually a Picking schedule file (Wave.No, Start, End, DATA/TASK)
          const pickRes = await parsePickingExcelFile(file);
          if (pickRes.entries.length > 0) {
            setPickingFiles((prev) => [...prev, pickRes.fileInfo]);
            setRawPickingEntries((prev) => [...prev, ...pickRes.entries]);
            if (pickRes.fileInfo.detectedYearMonth) {
              setPickingYearMonthOverride(null);
            }
            if (pickRes.skippedSheets.length > 0) {
              setPickingWarnings((prev) => [...prev, ...pickRes.skippedSheets]);
            }
            addedPickingCount++;
          } else {
            needMapping.push(result);
          }
        } else {
          applyParseResult(result);
          addedCount++;
        }
      }

      if (needMapping.length > 0) {
        setPendingMappingQueue((prev) => [...prev, ...needMapping]);
      }

      if ((addedCount > 0 || addedPickingCount > 0) && needMapping.length === 0) {
        setIsUploadModalOpen(false);
        if (addedPickingCount > 0 && addedCount === 0) {
          setActiveSection('gantt');
          if (records.length === 0 || themeConfig.hiddenSections.includes('gantt')) {
            setIsGanttModalOpen(true);
          } else {
            setTimeout(() => {
              ganttRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 80);
          }
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์ Excel ได้: ${err.message}`
          : 'เกิดข้อผิดพลาดในการอ่านไฟล์ Excel กรุณาตรวจสอบรูปแบบไฟล์'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmMapping = (mapping: ColumnMapping) => {
    const current = pendingMappingQueue[0];
    if (!current || !current.rawSheetRows) return;

    const rebuilt = buildRecordsFromRows(
      current.rawSheetRows,
      mapping,
      current.fileInfo.name,
      current.fileInfo.size,
      current.fileInfo.id,
      current.headers
    );
    applyParseResult(rebuilt);

    const remaining = pendingMappingQueue.slice(1);
    setPendingMappingQueue(remaining);
    if (remaining.length === 0) {
      setIsUploadModalOpen(false);
    }
  };

  const handleCancelMapping = () => {
    setPendingMappingQueue((prev) => prev.slice(1));
  };

  const handleLoadSampleData = async () => {
    const bytes = createSampleRP20WorkbookArray();
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const sampleFile = new File([blob], 'RP20_Sample_Warehouse_Report.xlsx', {
      type: blob.type,
    });
    await handleFilesSelected([sampleFile]);
  };

  const handleDownloadSampleTemplate = () => {
    const bytes = createSampleRP20WorkbookArray();
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'RP20_Template_Sample.xlsx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleRemoveFile = (fileId: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== fileId));
    setRecords((prev) => prev.filter((r) => !r.id.startsWith(`${fileId}-`)));
  };

  const handleClearAll = () => {
    setRecords([]);
    setUploadedFiles([]);
    setFilters(INITIAL_FILTERS);
    setErrorMessage(null);
  };

  const handlePickingFilesSelected = async (files: File[]) => {
    setIsPickingProcessing(true);
    setPickingError(null);
    const nextWarnings: string[] = [];

    try {
      for (const file of files) {
        const res = await parsePickingExcelFile(file);
        if (res.entries.length === 0) {
          nextWarnings.push(
            `${file.name}: ไม่พบคอลัมน์ Wave.No / Start / End ในไฟล์`
          );
        } else {
          setPickingFiles((prev) => [...prev, res.fileInfo]);
          setRawPickingEntries((prev) => [...prev, ...res.entries]);
          if (res.fileInfo.detectedYearMonth) {
            setPickingYearMonthOverride(null);
          }
        }
        if (res.skippedSheets.length > 0) {
          nextWarnings.push(...res.skippedSheets);
        }
      }
      setPickingWarnings(nextWarnings);
    } catch (err) {
      setPickingError(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์งานจัดได้: ${err.message}`
          : 'เกิดข้อผิดพลาดในการอ่านไฟล์ Excel งานจัด'
      );
    } finally {
      setIsPickingProcessing(false);
    }
  };

  const handleRemovePickingFile = (fileId: string) => {
    setPickingFiles((prev) => prev.filter((f) => f.id !== fileId));
    setRawPickingEntries((prev) => prev.filter((e) => e.fileId !== fileId));
  };

  const handleClearPickingFiles = () => {
    setPickingFiles([]);
    setRawPickingEntries([]);
    setPickingYearMonthOverride(null);
    setPickingError(null);
    setPickingWarnings([]);
  };

  // Unique dropdown options computed from all uploaded Complete records
  const filterOptions = useMemo(() => {
    const dateMap = new Map<string, { display: string; count: number }>();
    const descSet = new Set<string>();
    const waveSet = new Set<string>();

    for (const r of records) {
      const existing = dateMap.get(r.dateKey);
      if (existing) {
        existing.count++;
      } else {
        dateMap.set(r.dateKey, { display: r.dateDisplay, count: 1 });
      }
      descSet.add(r.taskDescription);
      const wClean = (r.waveNo || '').trim();
      if (wClean && wClean.toLowerCase() !== 'unassigned') {
        waveSet.add(wClean);
      }
    }

    const dates = Array.from(dateMap.entries())
      .map(([key, v]) => ({ key, display: v.display, count: v.count }))
      .sort((a, b) => b.key.localeCompare(a.key));

    return {
      dates,
      taskDescriptions: Array.from(descSet).sort((a, b) => a.localeCompare(b)),
      waves: Array.from(waveSet).sort((a, b) => b.localeCompare(a)),
    };
  }, [records]);

  // By User dropdown options scoped by selected กลุ่มงาน (Category)
  const usersForSelectedCategories = useMemo(() => {
    const userSet = new Set<string>();
    const hasCategories = filters.categories.length > 0;
    for (const r of records) {
      if (hasCategories && !filters.categories.includes(r.category)) continue;
      userSet.add(r.byUser);
    }
    return Array.from(userSet).sort((a, b) => a.localeCompare(b));
  }, [records, filters.categories]);

  const validateUserForCategories = (next: FilterState): FilterState => {
    if (next.user === 'all' || next.categories.length === 0) {
      return next;
    }
    const stillValid = records.some(
      (r) => r.byUser === next.user && next.categories.includes(r.category)
    );
    return stillValid ? next : { ...next, user: 'all' };
  };

  const handleFiltersChange = (next: FilterState) => {
    setFilters(validateUserForCategories(next));
  };

  const toggleCategoryFilter = (cat: TaskCategoryKey) => {
    setFilters((prev) => {
      const exists = prev.categories.includes(cat);
      const nextCategories = exists
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat];
      return validateUserForCategories({
        ...prev,
        categories: nextCategories,
      });
    });
  };

  const clearCategoriesFilter = () => {
    setFilters((prev) => ({ ...prev, categories: [] }));
  };

  const filteredRecords = useMemo(() => {
    const searchQ = filters.userSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (filters.dateKey !== 'all' && r.dateKey !== filters.dateKey) return false;
      if (filters.user !== 'all' && r.byUser !== filters.user) return false;
      if (searchQ && !r.byUser.toLowerCase().includes(searchQ)) return false;
      if (
        filters.taskDescription !== 'all' &&
        r.taskDescription !== filters.taskDescription
      )
        return false;
      if (
        filters.categories.length > 0 &&
        !filters.categories.includes(r.category)
      )
        return false;
      if (filters.waveNo !== 'all' && r.waveNo !== filters.waveNo) return false;
      if (filters.shift !== 'all' && r.shift !== filters.shift) return false;
      return true;
    });
  }, [records, filters]);

  const hourlyBuckets = useMemo(
    () => computeHourlyBuckets(filteredRecords, 'calendar'),
    [filteredRecords]
  );

  const operators = useMemo(
    () => computeOperatorRankings(filteredRecords),
    [filteredRecords]
  );

  const waves = useMemo(
    () => computeWaveSummaries(filteredRecords),
    [filteredRecords]
  );

  const allRp20Waves = useMemo(() => computeWaveSummaries(records), [records]);

  const inferredPickingYearMonth = useMemo(
    () => inferPickingDefaultYearMonth(records, rawPickingEntries),
    [records, rawPickingEntries]
  );

  const activePickingYearMonth =
    pickingYearMonthOverride || inferredPickingYearMonth;

  const resolvedPickingWaves = useMemo(
    () =>
      resolvePickingWavesWithCalendar(
        rawPickingEntries,
        records,
        activePickingYearMonth
      ),
    [rawPickingEntries, records, activePickingYearMonth]
  );

  const ganttCombinedWaves = useMemo(
    () => buildReplenishVsPickingWaves(waves, resolvedPickingWaves),
    [waves, resolvedPickingWaves]
  );

  const handleLoadSamplePicking = async () => {
    const bytes = createSamplePickingWorkbookArray(allRp20Waves);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const file = new File([blob], 'Picking_Waves_Sample_Sheets_1_31.xlsx', {
      type: blob.type,
    });
    await handlePickingFilesSelected([file]);
  };

  const handleDownloadSamplePicking = () => {
    const bytes = createSamplePickingWorkbookArray(allRp20Waves);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Picking_Waves_Template_Sheets_1_31.xlsx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const categories = useMemo(
    () => computeCategorySummaries(filteredRecords),
    [filteredRecords]
  );

  const selectedDateLabel = useMemo(() => {
    if (filters.dateKey === 'all') {
      if (filterOptions.dates.length === 0) return '—';
      if (filterOptions.dates.length === 1) return filterOptions.dates[0].display;
      const oldest = filterOptions.dates[filterOptions.dates.length - 1].display;
      const newest = filterOptions.dates[0].display;
      return `${oldest} – ${newest}`;
    }
    return (
      filterOptions.dates.find((d) => d.key === filters.dateKey)?.display ||
      filters.dateKey
    );
  }, [filters.dateKey, filterOptions.dates]);

  const hasData = records.length > 0;

  const visibleSectionOrder = useMemo(
    () =>
      themeConfig.sectionOrder.filter(
        (id) => !themeConfig.hiddenSections.includes(id)
      ),
    [themeConfig.sectionOrder, themeConfig.hiddenSections]
  );

  const renderSection = (secId: DashboardSectionId) => {
    switch (secId) {
      case 'kpi':
        return (
          <div key="kpi" ref={overviewRef} className="scroll-mt-20">
            <KpiOverview
              records={filteredRecords}
              totalCompleteAllFiles={records.length}
              hourlyBuckets={hourlyBuckets}
              operators={operators}
              dateLabel={selectedDateLabel}
              customWidgets={themeConfig.customWidgets}
            />
          </div>
        );
      case 'donut':
        return (
          <div key="donut" className="scroll-mt-20">
            <CategoryDonutChart
              categories={categories}
              selectedCategories={filters.categories}
              onToggleCategory={toggleCategoryFilter}
              onClearCategories={clearCategoriesFilter}
            />
          </div>
        );
      case 'hourly':
        return (
          <div key="hourly" ref={chartsRef} className="scroll-mt-20">
            <HourlyCharts
              records={filteredRecords}
              operators={operators}
              selectedUser={filters.user}
              onSelectUser={(user) => setFilters((prev) => ({ ...prev, user }))}
            />
          </div>
        );
      case 'monthly':
        return (
          <div key="monthly" className="scroll-mt-20">
            <MonthlyCumulativeChart records={filteredRecords} />
          </div>
        );
      case 'categories':
        return (
          <div key="categories" ref={categoriesRef} className="scroll-mt-20">
            <CategoryWindow
              categories={categories}
              selectedCategories={filters.categories}
              onToggleCategory={toggleCategoryFilter}
              onClearCategories={clearCategoriesFilter}
            />
          </div>
        );
      case 'details':
        return (
          <div key="details" className="scroll-mt-20">
            <TaskDetailsPanel
              records={filteredRecords}
              uploadedFiles={uploadedFiles}
              selectedTaskDescription={filters.taskDescription}
              selectedUser={filters.user}
              selectedWave={filters.waveNo}
              onSelectTaskDescription={(taskDescription) =>
                setFilters((prev) => ({ ...prev, taskDescription }))
              }
              onSelectUser={(user) =>
                setFilters((prev) => ({ ...prev, user }))
              }
              onSelectWave={(waveNo) =>
                setFilters((prev) => ({ ...prev, waveNo }))
              }
            />
          </div>
        );
      case 'waves':
        return (
          <div key="waves" ref={wavesRef} className="scroll-mt-20">
            <WaveAnalyticsPanel
              waves={waves}
              records={filteredRecords}
              selectedCategories={filters.categories}
              selectedWave={filters.waveNo}
              onSelectWave={(waveNo) =>
                setFilters((prev) => ({ ...prev, waveNo }))
              }
            />
          </div>
        );
      case 'gantt':
        return (
          <div key="gantt" ref={ganttRef} className="scroll-mt-20">
            <ReplenishmentPickingGantt
              rp20Waves={allRp20Waves}
              rp20Records={records}
              pickingWaves={resolvedPickingWaves}
              pickingFiles={pickingFiles}
              combinedWaves={ganttCombinedWaves}
              pickingYearMonth={activePickingYearMonth}
              onChangePickingYearMonth={setPickingYearMonthOverride}
              onPickingFilesSelected={handlePickingFilesSelected}
              onLoadSamplePicking={handleLoadSamplePicking}
              onDownloadSamplePicking={handleDownloadSamplePicking}
              onRemovePickingFile={handleRemovePickingFile}
              onClearPickingFiles={handleClearPickingFiles}
              pickingError={pickingError}
              isPickingProcessing={isPickingProcessing}
              pickingWarnings={pickingWarnings}
            />
          </div>
        );
      case 'matrix':
        return (
          <div key="matrix" ref={matrixRef} className="scroll-mt-20">
            <OperatorHourMatrix
              operators={operators}
              records={filteredRecords}
              selectedUser={filters.user}
              onSelectUser={(user) => setFilters((prev) => ({ ...prev, user }))}
            />
          </div>
        );
    }
  };

  const renderOrderedSections = () => {
    if (visibleSectionOrder.length === 0) {
      return (
        <div className="liquid-glass rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            ส่วนแสดงผลทั้งหมดถูกซ่อนอยู่
          </p>
          <button
            type="button"
            onClick={() => setIsCustomizerOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{
              background:
                'linear-gradient(to right, var(--ui-accent), var(--ui-accent-2))',
            }}
          >
            เปิดเมนูปรับแต่งเพื่อแสดงส่วนต่างๆ
          </button>
        </div>
      );
    }

    if (themeConfig.chartLayoutMode === 'split') {
      const nodes: React.ReactNode[] = [];
      let i = 0;
      while (i < visibleSectionOrder.length) {
        const curr = visibleSectionOrder[i];
        const next = visibleSectionOrder[i + 1];
        if (
          (curr === 'donut' && next === 'monthly') ||
          (curr === 'monthly' && next === 'donut')
        ) {
          nodes.push(
            <div
              key={`${curr}-${next}`}
              className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch"
            >
              {renderSection(curr)}
              {renderSection(next)}
            </div>
          );
          i += 2;
        } else {
          nodes.push(renderSection(curr));
          i += 1;
        }
      }
      return nodes;
    }

    return visibleSectionOrder.map((secId) => renderSection(secId));
  };

  const containerMaxClass =
    themeConfig.containerWidth === 'full' ? 'max-w-full' : 'max-w-[1440px]';

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenUpload={() => setIsUploadModalOpen(true)}
        hasData={hasData}
        containerWidth={themeConfig.containerWidth}
      />

      <main
        className={`flex-1 ${containerMaxClass} w-full mx-auto px-4 sm:px-6 py-6 space-y-6 transition-all`}
      >
        {!hasData ? (
          <UploadDropzone
            onFilesSelected={handleFilesSelected}
            onLoadSampleData={handleLoadSampleData}
            onDownloadSampleTemplate={handleDownloadSampleTemplate}
            onOpenFileCreator={() => setIsFileCreatorOpen(true)}
            isProcessing={isProcessing}
            errorMessage={errorMessage}
            uploadedFiles={uploadedFiles}
            onRemoveFile={handleRemoveFile}
          />
        ) : (
          <>
            <FilterToolbar
              filters={filters}
              onChange={handleFiltersChange}
              onReset={() => setFilters(INITIAL_FILTERS)}
              dates={filterOptions.dates}
              users={usersForSelectedCategories}
              taskDescriptions={filterOptions.taskDescriptions}
              waves={filterOptions.waves}
              uploadedFiles={uploadedFiles}
              onOpenUpload={() => setIsUploadModalOpen(true)}
              onOpenFileCreator={() => setIsFileCreatorOpen(true)}
              onOpenCustomizer={() => setIsCustomizerOpen(true)}
              onClearAll={handleClearAll}
            />

            {renderOrderedSections()}
          </>
        )}
      </main>

      <footer
        className={`${containerMaxClass} w-full mx-auto px-6 py-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 transition-all`}
      >
        <span>RP20 Pulse · Warehouse Task &amp; Wave Analytics</span>
        <span className="font-mono-tabular">
          กะเช้า 05:00–16:59 · กะดึก 17:00–04:59
        </span>
      </footer>

      {/* Always-accessible floating UI & Color Studio trigger */}
      <button
        type="button"
        onClick={() => setIsCustomizerOpen(true)}
        aria-label="ปรับแต่งสีและ UI"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold text-white shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
        style={{
          background:
            'linear-gradient(135deg, var(--ui-accent), var(--ui-accent-2))',
        }}
      >
        <Palette className="w-4 h-4" />
        <span>ปรับแต่งสี &amp; UI</span>
      </button>

      <UICustomizerDrawer
        isOpen={isCustomizerOpen}
        onClose={() => setIsCustomizerOpen(false)}
        config={themeConfig}
        onChange={setThemeConfig}
        onReset={() => setThemeConfig(DEFAULT_THEME_CONFIG)}
        savedPresets={savedPresets}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
      />

      {isUploadModalOpen && (
        <UploadDropzone
          isModal
          onCloseModal={() => setIsUploadModalOpen(false)}
          onFilesSelected={handleFilesSelected}
          onLoadSampleData={handleLoadSampleData}
          onDownloadSampleTemplate={handleDownloadSampleTemplate}
          onOpenFileCreator={() => {
            setIsUploadModalOpen(false);
            setIsFileCreatorOpen(true);
          }}
          isProcessing={isProcessing}
          errorMessage={errorMessage}
          uploadedFiles={uploadedFiles}
          onRemoveFile={handleRemoveFile}
        />
      )}

      <FileCreatorModal
        isOpen={isFileCreatorOpen}
        onClose={() => setIsFileCreatorOpen(false)}
        onLoadGeneratedFiles={handleFilesSelected}
        records={filteredRecords}
      />

      {pendingMappingQueue.length > 0 && (
        <ColumnMappingModal
          pendingResult={pendingMappingQueue[0]}
          onConfirm={handleConfirmMapping}
          onCancel={handleCancelMapping}
        />
      )}

      {isGanttModalOpen && (
        <ReplenishmentPickingGantt
          isModalWindow
          onCloseModalWindow={() => setIsGanttModalOpen(false)}
          rp20Waves={allRp20Waves}
          rp20Records={records}
          pickingWaves={resolvedPickingWaves}
          pickingFiles={pickingFiles}
          combinedWaves={ganttCombinedWaves}
          pickingYearMonth={activePickingYearMonth}
          onChangePickingYearMonth={setPickingYearMonthOverride}
          onPickingFilesSelected={handlePickingFilesSelected}
          onLoadSamplePicking={handleLoadSamplePicking}
          onDownloadSamplePicking={handleDownloadSamplePicking}
          onRemovePickingFile={handleRemovePickingFile}
          onClearPickingFiles={handleClearPickingFiles}
          pickingError={pickingError}
          isPickingProcessing={isPickingProcessing}
          pickingWarnings={pickingWarnings}
        />
      )}
    </div>
  );
}
