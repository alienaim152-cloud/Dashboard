import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { RP20Record, TaskCategoryKey, UploadedFileInfo } from '../types/rp20';
import { PickingFileInfo, RawPickingWaveEntry } from '../types/gantt';
import { FilterState } from '../components/FilterToolbar';
import { NavSection } from '../components/TopBar';
import { GanttStatusFilterValue } from './localIdbCache';

const CHUNK_SIZE = 350;

export interface WorkspacePreferencesPayload {
  filters: FilterState;
  pickingYearMonthOverride: { year: number; month: number } | null;
  ganttSelectedCategories: TaskCategoryKey[];
  ganttSelectedDateKey: string;
  ganttStatusFilter: GanttStatusFilterValue;
  activeSection: NavSection;
}

interface FirestoreRP20RecordItem {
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

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function sanitizeFiltersForFirestore(f: FilterState): FilterState {
  const validShift =
    f.shift === 'day' || f.shift === 'night' ? f.shift : 'all';
  return {
    dateKey: clampStr(f.dateKey || 'all', 32),
    user: clampStr(f.user || 'all', 160),
    userSearch: clampStr(f.userSearch || '', 160),
    taskDescription: clampStr(f.taskDescription || 'all', 240),
    categories: (f.categories || []).slice(0, 10).map((c) => String(c)) as TaskCategoryKey[],
    waveNo: clampStr(f.waveNo || 'all', 120),
    shift: validShift,
  };
}

function sanitizeYearMonthOverride(
  ym: { year: number; month: number } | null
): { year: number; month: number } | null {
  if (!ym) return null;
  const year = Math.min(2100, Math.max(2000, Math.trunc(ym.year)));
  const month = Math.min(12, Math.max(1, Math.trunc(ym.month)));
  return { year, month };
}

export async function ensureUserWorkspaceDoc(
  user: User,
  prefs: WorkspacePreferencesPayload
): Promise<boolean> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampStr(user.displayName || 'Warehouse User', 120),
        email: clampStr(user.email || '', 200),
        filters: sanitizeFiltersForFirestore(prefs.filters),
        pickingYearMonthOverride: sanitizeYearMonthOverride(
          prefs.pickingYearMonthOverride
        ),
        ganttSelectedCategories: (prefs.ganttSelectedCategories || []).slice(0, 10),
        ganttSelectedDateKey: clampStr(prefs.ganttSelectedDateKey || 'all', 32),
        ganttStatusFilter: prefs.ganttStatusFilter || 'all',
        activeSection: prefs.activeSection || 'overview',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWorkspacePrefsToFirestore(
  user: User,
  prefs: WorkspacePreferencesPayload
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    await updateDoc(ref, {
      displayName: clampStr(user.displayName || 'Warehouse User', 120),
      email: clampStr(user.email || '', 200),
      filters: sanitizeFiltersForFirestore(prefs.filters),
      pickingYearMonthOverride: sanitizeYearMonthOverride(
        prefs.pickingYearMonthOverride
      ),
      ganttSelectedCategories: (prefs.ganttSelectedCategories || []).slice(0, 10),
      ganttSelectedDateKey: clampStr(prefs.ganttSelectedDateKey || 'all', 32),
      ganttStatusFilter: prefs.ganttStatusFilter || 'all',
      activeSection: prefs.activeSection || 'overview',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadRP20FileToFirestore(
  uid: string,
  fileInfo: UploadedFileInfo,
  fileRecords: RP20Record[]
): Promise<void> {
  const filePath = `users/${uid}/rp20Files/${fileInfo.id}`;
  try {
    const totalChunks = Math.ceil(fileRecords.length / CHUNK_SIZE);
    const parentRef = doc(db, 'users', uid, 'rp20Files', fileInfo.id);

    const serializedRecords: FirestoreRP20RecordItem[] = fileRecords.map(
      (r) => ({
        id: r.id,
        sourceFile: clampStr(r.sourceFile, 260),
        taskDescription: clampStr(r.taskDescription, 240),
        category: r.category,
        byUser: clampStr(r.byUser, 160),
        taskStatus: clampStr(r.taskStatus, 64),
        lpnFacilityStatus: clampStr(r.lpnFacilityStatus, 120),
        waveNo: clampStr(r.waveNo, 120),
        updateDateMs:
          r.updateDate instanceof Date ? r.updateDate.getTime() : Date.now(),
        dateKey: clampStr(r.dateKey, 32),
        dateDisplay: clampStr(r.dateDisplay, 32),
        hour: Math.trunc(r.hour),
        shift: r.shift,
      })
    );

    const parentData = {
      ownerId: uid,
      fileId: clampStr(fileInfo.id, 128),
      name: clampStr(fileInfo.name || 'RP20.xlsx', 260),
      size: Math.max(0, Math.trunc(fileInfo.size || 0)),
      totalRows: Math.max(0, Math.trunc(fileInfo.totalRows || 0)),
      completeRows: Math.max(0, Math.trunc(fileInfo.completeRows || 0)),
      skippedInvalidDate: Math.max(
        0,
        Math.trunc(fileInfo.skippedInvalidDate || 0)
      ),
      uploadedAtMs:
        fileInfo.uploadedAt instanceof Date
          ? fileInfo.uploadedAt.getTime()
          : Date.now(),
      chunkCount: totalChunks,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (totalChunks + 1 <= 450) {
      const batch = writeBatch(db);
      batch.set(parentRef, parentData);
      for (let i = 0; i < totalChunks; i++) {
        const chunkSlice = serializedRecords.slice(
          i * CHUNK_SIZE,
          (i + 1) * CHUNK_SIZE
        );
        const chunkRef = doc(
          db,
          'users',
          uid,
          'rp20Files',
          fileInfo.id,
          'chunks',
          `chunk-${i}`
        );
        batch.set(chunkRef, {
          ownerId: uid,
          fileId: clampStr(fileInfo.id, 128),
          chunkIndex: i,
          records: chunkSlice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      await setDoc(parentRef, parentData);
      for (let start = 0; start < totalChunks; start += 400) {
        const batch = writeBatch(db);
        const end = Math.min(totalChunks, start + 400);
        for (let i = start; i < end; i++) {
          const chunkSlice = serializedRecords.slice(
            i * CHUNK_SIZE,
            (i + 1) * CHUNK_SIZE
          );
          const chunkRef = doc(
            db,
            'users',
            uid,
            'rp20Files',
            fileInfo.id,
            'chunks',
            `chunk-${i}`
          );
          batch.set(chunkRef, {
            ownerId: uid,
            fileId: clampStr(fileInfo.id, 128),
            chunkIndex: i,
            records: chunkSlice,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, filePath);
  }
}

export async function fetchRP20FileRecordsFromFirestore(
  uid: string,
  fileId: string
): Promise<RP20Record[]> {
  const path = `users/${uid}/rp20Files/${fileId}/chunks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'rp20Files', fileId, 'chunks'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const docs = snap.docs
      .map((d) => d.data() as { chunkIndex: number; records: FirestoreRP20RecordItem[] })
      .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));

    const result: RP20Record[] = [];
    for (const chunk of docs) {
      for (const r of chunk.records || []) {
        result.push({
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
        });
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteRP20FileFromFirestore(
  uid: string,
  fileId: string
): Promise<void> {
  const path = `users/${uid}/rp20Files/${fileId}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'rp20Files', fileId, 'chunks'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'rp20Files', fileId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadPickingFileToFirestore(
  uid: string,
  fileInfo: PickingFileInfo,
  fileEntries: RawPickingWaveEntry[]
): Promise<void> {
  const filePath = `users/${uid}/pickingFiles/${fileInfo.id}`;
  try {
    const totalChunks = Math.ceil(fileEntries.length / CHUNK_SIZE);
    const parentRef = doc(db, 'users', uid, 'pickingFiles', fileInfo.id);

    const parentData: Record<string, unknown> = {
      ownerId: uid,
      fileId: clampStr(fileInfo.id, 128),
      name: clampStr(fileInfo.name || 'Picking.xlsx', 260),
      size: Math.max(0, Math.trunc(fileInfo.size || 0)),
      sheetCount: Math.max(0, Math.trunc(fileInfo.sheetCount || 0)),
      parsedSheets: (fileInfo.parsedSheets || [])
        .slice(0, 200)
        .map((s) => clampStr(s, 100)),
      waveCount: Math.max(0, Math.trunc(fileInfo.waveCount || 0)),
      totalCases: Math.max(0, Number(fileInfo.totalCases || 0)),
      hasDataDateCol: Boolean(fileInfo.hasDataDateCol),
      detectedDates: (fileInfo.detectedDates || [])
        .slice(0, 400)
        .map((d) => clampStr(d, 32)),
      detectedYear: fileInfo.detectedYearMonth
        ? Math.trunc(fileInfo.detectedYearMonth.year)
        : null,
      detectedMonth: fileInfo.detectedYearMonth
        ? Math.trunc(fileInfo.detectedYearMonth.month)
        : null,
      uploadedAtMs:
        fileInfo.uploadedAt instanceof Date
          ? fileInfo.uploadedAt.getTime()
          : Date.now(),
      chunkCount: totalChunks,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(parentRef, parentData);
    for (let i = 0; i < totalChunks; i++) {
      const chunkSlice = fileEntries.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const chunkRef = doc(
        db,
        'users',
        uid,
        'pickingFiles',
        fileInfo.id,
        'chunks',
        `chunk-${i}`
      );
      batch.set(chunkRef, {
        ownerId: uid,
        fileId: clampStr(fileInfo.id, 128),
        chunkIndex: i,
        entries: chunkSlice,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, filePath);
  }
}

export async function fetchPickingFileEntriesFromFirestore(
  uid: string,
  fileId: string
): Promise<RawPickingWaveEntry[]> {
  const path = `users/${uid}/pickingFiles/${fileId}/chunks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'pickingFiles', fileId, 'chunks'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const docs = snap.docs
      .map((d) => d.data() as { chunkIndex: number; entries: RawPickingWaveEntry[] })
      .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));

    const result: RawPickingWaveEntry[] = [];
    for (const chunk of docs) {
      for (const e of chunk.entries || []) {
        result.push(e);
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deletePickingFileFromFirestore(
  uid: string,
  fileId: string
): Promise<void> {
  const path = `users/${uid}/pickingFiles/${fileId}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'pickingFiles', fileId, 'chunks'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'pickingFiles', fileId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface RemoteWorkspaceDoc {
  filters?: FilterState;
  pickingYearMonthOverride?: { year: number; month: number } | null;
  ganttSelectedCategories?: TaskCategoryKey[];
  ganttSelectedDateKey?: string;
  ganttStatusFilter?: GanttStatusFilterValue;
  activeSection?: NavSection;
}

export function subscribeWorkspaceRealtime(
  uid: string,
  handlers: {
    onWorkspaceDoc: (data: RemoteWorkspaceDoc | null) => void;
    onRP20FilesChange: (files: UploadedFileInfo[]) => void;
    onPickingFilesChange: (files: PickingFileInfo[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const userDocPath = `users/${uid}`;
  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        handlers.onWorkspaceDoc(null);
        return;
      }
      handlers.onWorkspaceDoc(snap.data() as RemoteWorkspaceDoc);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userDocPath);
      } catch (e) {
        handlers.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const rp20Path = `users/${uid}/rp20Files`;
  const rp20Query = query(
    collection(db, 'users', uid, 'rp20Files'),
    where('ownerId', '==', uid),
    limit(100)
  );
  const unsubRP20 = onSnapshot(
    rp20Query,
    (snap) => {
      const files: UploadedFileInfo[] = snap.docs
        .map((d) => {
          const data = d.data() as {
            fileId: string;
            name: string;
            size: number;
            totalRows: number;
            completeRows: number;
            skippedInvalidDate: number;
            uploadedAtMs: number;
          };
          return {
            id: data.fileId || d.id,
            name: data.name,
            size: data.size,
            totalRows: data.totalRows,
            completeRows: data.completeRows,
            skippedInvalidDate: data.skippedInvalidDate,
            uploadedAt: new Date(data.uploadedAtMs || Date.now()),
          };
        })
        .sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime());
      handlers.onRP20FilesChange(files);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, rp20Path);
      } catch (e) {
        handlers.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const pickingPath = `users/${uid}/pickingFiles`;
  const pickingQuery = query(
    collection(db, 'users', uid, 'pickingFiles'),
    where('ownerId', '==', uid),
    limit(100)
  );
  const unsubPicking = onSnapshot(
    pickingQuery,
    (snap) => {
      const files: PickingFileInfo[] = snap.docs
        .map((d) => {
          const data = d.data() as {
            fileId: string;
            name: string;
            size: number;
            sheetCount: number;
            parsedSheets?: string[];
            waveCount: number;
            totalCases: number;
            hasDataDateCol?: boolean;
            detectedDates?: string[];
            detectedYear?: number | null;
            detectedMonth?: number | null;
            uploadedAtMs: number;
          };
          return {
            id: data.fileId || d.id,
            name: data.name,
            size: data.size,
            sheetCount: data.sheetCount,
            parsedSheets: data.parsedSheets || [],
            waveCount: data.waveCount,
            totalCases: data.totalCases,
            hasDataDateCol: data.hasDataDateCol,
            detectedDates: data.detectedDates,
            detectedYearMonth:
              data.detectedYear && data.detectedMonth
                ? { year: data.detectedYear, month: data.detectedMonth }
                : null,
            uploadedAt: new Date(data.uploadedAtMs || Date.now()),
          };
        })
        .sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime());
      handlers.onPickingFilesChange(files);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, pickingPath);
      } catch (e) {
        handlers.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  return () => {
    unsubUser();
    unsubRP20();
    unsubPicking();
  };
}
