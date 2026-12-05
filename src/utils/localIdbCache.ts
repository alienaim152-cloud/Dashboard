import { RP20Record, TaskCategoryKey, UploadedFileInfo } from '../types/rp20';
import { PickingFileInfo, RawPickingWaveEntry } from '../types/gantt';
import { FilterState } from '../components/FilterToolbar';
import { NavSection } from '../components/TopBar';

export type GanttStatusFilterValue =
  | 'all'
  | 'bottlenecks'
  | 'matched'
  | 'unmatched';

export interface PersistedWorkspaceSnapshot {
  uploadedFiles: UploadedFileInfo[];
  records: RP20Record[];
  pickingFiles: PickingFileInfo[];
  rawPickingEntries: RawPickingWaveEntry[];
  filters: FilterState;
  pickingYearMonthOverride: { year: number; month: number } | null;
  ganttSelectedCategories: TaskCategoryKey[];
  ganttSelectedDateKey: string;
  ganttStatusFilter: GanttStatusFilterValue;
  activeSection: NavSection;
  updatedAtMs: number;
}

interface SerializedRP20Record {
  id: string;
  sourceFile: string;
  taskDescription: string;
  category: TaskCategoryKey;
  byUser: string;
  taskStatus: string;
  lpnFacilityStatus: string;
  waveNo: string;
  updateDateMs: number;
  dateKey: string;
  dateDisplay: string;
  hour: number;
  shift: 'day' | 'night';
}

interface SerializedUploadedFileInfo {
  id: string;
  name: string;
  size: number;
  totalRows: number;
  completeRows: number;
  skippedInvalidDate: number;
  uploadedAtMs: number;
}

interface SerializedPickingFileInfo {
  id: string;
  name: string;
  size: number;
  sheetCount: number;
  parsedSheets: string[];
  waveCount: number;
  totalCases: number;
  hasDataDateCol?: boolean;
  detectedDates?: string[];
  detectedYearMonth?: { year: number; month: number } | null;
  uploadedAtMs: number;
}

interface SerializedWorkspacePayload {
  uploadedFiles: SerializedUploadedFileInfo[];
  records: SerializedRP20Record[];
  pickingFiles: SerializedPickingFileInfo[];
  rawPickingEntries: RawPickingWaveEntry[];
  filters: FilterState;
  pickingYearMonthOverride: { year: number; month: number } | null;
  ganttSelectedCategories: TaskCategoryKey[];
  ganttSelectedDateKey: string;
  ganttStatusFilter: GanttStatusFilterValue;
  activeSection: NavSection;
  updatedAtMs: number;
}

const DB_NAME = 'rp20_pulse_realtime_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const CACHE_KEY = 'latest';

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

function serializeSnapshot(
  snapshot: PersistedWorkspaceSnapshot
): SerializedWorkspacePayload {
  return {
    uploadedFiles: snapshot.uploadedFiles.map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size,
      totalRows: f.totalRows,
      completeRows: f.completeRows,
      skippedInvalidDate: f.skippedInvalidDate,
      uploadedAtMs:
        f.uploadedAt instanceof Date ? f.uploadedAt.getTime() : Date.now(),
    })),
    records: snapshot.records.map((r) => ({
      id: r.id,
      sourceFile: r.sourceFile,
      taskDescription: r.taskDescription,
      category: r.category,
      byUser: r.byUser,
      taskStatus: r.taskStatus,
      lpnFacilityStatus: r.lpnFacilityStatus,
      waveNo: r.waveNo,
      updateDateMs:
        r.updateDate instanceof Date ? r.updateDate.getTime() : Date.now(),
      dateKey: r.dateKey,
      dateDisplay: r.dateDisplay,
      hour: r.hour,
      shift: r.shift,
    })),
    pickingFiles: snapshot.pickingFiles.map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size,
      sheetCount: f.sheetCount,
      parsedSheets: f.parsedSheets,
      waveCount: f.waveCount,
      totalCases: f.totalCases,
      hasDataDateCol: f.hasDataDateCol,
      detectedDates: f.detectedDates,
      detectedYearMonth: f.detectedYearMonth ?? null,
      uploadedAtMs:
        f.uploadedAt instanceof Date ? f.uploadedAt.getTime() : Date.now(),
    })),
    rawPickingEntries: snapshot.rawPickingEntries,
    filters: snapshot.filters,
    pickingYearMonthOverride: snapshot.pickingYearMonthOverride,
    ganttSelectedCategories: snapshot.ganttSelectedCategories,
    ganttSelectedDateKey: snapshot.ganttSelectedDateKey,
    ganttStatusFilter: snapshot.ganttStatusFilter,
    activeSection: snapshot.activeSection,
    updatedAtMs: snapshot.updatedAtMs,
  };
}

function deserializePayload(
  raw: SerializedWorkspacePayload
): PersistedWorkspaceSnapshot {
  return {
    uploadedFiles: (raw.uploadedFiles || []).map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size,
      totalRows: f.totalRows,
      completeRows: f.completeRows,
      skippedInvalidDate: f.skippedInvalidDate,
      uploadedAt: new Date(f.uploadedAtMs || Date.now()),
    })),
    records: (raw.records || []).map((r) => ({
      id: r.id,
      sourceFile: r.sourceFile,
      taskDescription: r.taskDescription,
      category: r.category,
      byUser: r.byUser,
      taskStatus: r.taskStatus,
      lpnFacilityStatus: r.lpnFacilityStatus,
      waveNo: r.waveNo,
      updateDate: new Date(r.updateDateMs),
      dateKey: r.dateKey,
      dateDisplay: r.dateDisplay,
      hour: r.hour,
      shift: r.shift,
    })),
    pickingFiles: (raw.pickingFiles || []).map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size,
      sheetCount: f.sheetCount,
      parsedSheets: f.parsedSheets || [],
      waveCount: f.waveCount,
      totalCases: f.totalCases,
      hasDataDateCol: f.hasDataDateCol,
      detectedDates: f.detectedDates,
      detectedYearMonth: f.detectedYearMonth ?? null,
      uploadedAt: new Date(f.uploadedAtMs || Date.now()),
    })),
    rawPickingEntries: raw.rawPickingEntries || [],
    filters: raw.filters,
    pickingYearMonthOverride: raw.pickingYearMonthOverride ?? null,
    ganttSelectedCategories: raw.ganttSelectedCategories || [],
    ganttSelectedDateKey: raw.ganttSelectedDateKey || 'all',
    ganttStatusFilter: raw.ganttStatusFilter || 'all',
    activeSection: raw.activeSection || 'overview',
    updatedAtMs: raw.updatedAtMs || Date.now(),
  };
}

export async function loadLocalWorkspaceCache(): Promise<PersistedWorkspaceSnapshot | null> {
  try {
    const db = await openCacheDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result as SerializedWorkspacePayload | undefined;
        resolve(val ? deserializePayload(val) : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveLocalWorkspaceCache(
  snapshot: PersistedWorkspaceSnapshot
): Promise<void> {
  try {
    const db = await openCacheDb();
    const serialized = serializeSnapshot(snapshot);
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(serialized, CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore storage failures safely
  }
}

export async function clearLocalWorkspaceCache(): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore storage failures safely
  }
}
