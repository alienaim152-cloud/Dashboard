import * as XLSX from 'xlsx';
import {
  ColumnMapping,
  ParseResult,
  RP20Record,
  ShiftType,
  TaskCategoryKey,
} from '../types/rp20';

export const CATEGORY_DEFINITIONS: {
  key: TaskCategoryKey;
  label: string;
  subtitle: string;
  patterns: string[];
  accentHex: string;
}[] = [
  {
    key: 'Putaway',
    label: 'Putaway',
    subtitle: 'การจัดเก็บสินค้าเข้าตำแหน่งสำรอง',
    patterns: ['Putaway to Reserve'],
    accentHex: '#0284c7',
  },
  {
    key: 'OVF',
    label: 'OVF',
    subtitle: 'เติมสินค้าโซน Active Cherry Pick',
    patterns: [
      'Replenish Active Cherry  Pick  Prty 40',
      'Replenish Active Cherry  Pick  Prty 50',
    ],
    accentHex: '#0d9488',
  },
  {
    key: 'FULL CASE',
    label: 'FULL CASE',
    subtitle: 'เติมสินค้าแบบเต็มลัง (Case Pick)',
    patterns: [
      'Replenish Case Pick from Reserve Prty 40',
      'Replenish Case Pick from Reserve Prty 50',
    ],
    accentHex: '#4f46e5',
  },
  {
    key: 'BREAK CASE',
    label: 'BREAK CASE',
    subtitle: 'เติมสินค้าเต็ม iLPN ไปยัง Active',
    patterns: [
      'Replenish Full iLPN to Active Prty 40',
      'Replenish Full iLPN to Active Prty 50',
    ],
    accentHex: '#d97706',
  },
  {
    key: 'BULK',
    label: 'BULK',
    subtitle: 'เติมสินค้าโซน Dynamic Bulk',
    patterns: [
      'Replenishment Dynamic Bulk Prty 50',
      'Replenishment Dynamic Bulk Prty 40',
    ],
    accentHex: '#059669',
  },
];

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function categorizeTaskDescription(desc: string): TaskCategoryKey {
  const norm = normalizeText(desc).toLowerCase();
  if (!norm) return 'Other';

  if (norm === 'putaway to reserve' || norm.startsWith('putaway to reserve')) {
    return 'Putaway';
  }
  if (
    norm === 'replenish active cherry pick prty 40' ||
    norm === 'replenish active cherry pick prty 50' ||
    norm.includes('replenish active cherry pick') ||
    norm.includes('cherry pick') ||
    /\bovf\b/i.test(norm)
  ) {
    return 'OVF';
  }
  if (
    norm === 'replenish case pick from reserve prty 40' ||
    norm === 'replenish case pick from reserve prty 50' ||
    norm.includes('replenish case pick from reserve')
  ) {
    return 'FULL CASE';
  }
  if (
    norm === 'replenish full ilpn to active prty 40' ||
    norm === 'replenish full ilpn to active prty 50' ||
    norm.includes('replenish full ilpn to active')
  ) {
    return 'BREAK CASE';
  }
  if (
    norm === 'replenishment dynamic bulk prty 50' ||
    norm === 'replenishment dynamic bulk prty 40' ||
    norm.includes('replenishment dynamic bulk')
  ) {
    return 'BULK';
  }

  return 'Other';
}

export function getShiftForHour(hour: number): ShiftType {
  // Day shift: 05:00 - 16:59, Night shift: 17:00 - 04:59
  return hour >= 5 && hour <= 16 ? 'day' : 'night';
}

export function parseExcelDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return raw;
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y >= 1900) {
      const year = parsed.y >= 2400 ? parsed.y - 543 : parsed.y;
      return new Date(
        year,
        parsed.m - 1,
        parsed.d,
        parsed.H || 0,
        parsed.M || 0,
        Math.floor(parsed.S || 0)
      );
    }
  }

  const str = normalizeText(raw);
  if (!str) return null;

  // Match DD/MM/YYYY HH:mm(:ss)? (AM|PM)? or DD-MM-YYYY ...
  const dmyMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i
  );
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += 2000;
    if (year >= 2400) year -= 543;

    // Heuristic: if p2 > 12, it's MM/DD/YYYY; otherwise assume DD/MM/YYYY (standard Thailand / WMS)
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }

    let hour = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
    const min = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const sec = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
    const ampm = dmyMatch[7]?.toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    const dt = new Date(year, month - 1, day, hour, min, sec);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  // Match YYYY-MM-DD HH:mm(:ss)?
  const ymdMatch = str.match(
    /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?/i
  );
  if (ymdMatch) {
    let year = parseInt(ymdMatch[1], 10);
    if (year >= 2400) year -= 543;
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    let hour = ymdMatch[4] ? parseInt(ymdMatch[4], 10) : 0;
    const min = ymdMatch[5] ? parseInt(ymdMatch[5], 10) : 0;
    const sec = ymdMatch[6] ? parseInt(ymdMatch[6], 10) : 0;
    const ampm = ymdMatch[7]?.toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    const dt = new Date(year, month - 1, day, hour, min, sec);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime())) {
    if (fallback.getFullYear() >= 2400) {
      fallback.setFullYear(fallback.getFullYear() - 543);
    }
    return fallback;
  }

  return null;
}

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateDisplay(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const y = d.getFullYear();
  return `${day}/${m}/${y}`;
}

function findHeaderMatch(headers: string[], candidates: string[]): string {
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    clean: normalizeText(h).toLowerCase().replace(/[^a-z0-9]/g, ''),
  }));

  for (const cand of candidates) {
    const cleanCand = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exact = normalizedHeaders.find((h) => h.clean === cleanCand);
    if (exact) return exact.original;
  }

  for (const cand of candidates) {
    const cleanCand = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const partial = normalizedHeaders.find((h) => h.clean.includes(cleanCand));
    if (partial) return partial.original;
  }

  return '';
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  return {
    taskDescription: findHeaderMatch(headers, [
      'Task Description',
      'Task Desc',
      'TaskDescription',
      'Description',
    ]),
    byUser: findHeaderMatch(headers, [
      'By User',
      'ByUser',
      'User',
      'Completed By',
      'Operator',
    ]),
    taskStatus: findHeaderMatch(headers, [
      'Task Status',
      'TaskStatus',
      'Status',
    ]),
    lpnFacilityStatus: findHeaderMatch(headers, [
      'LPN Facility Status',
      'LPNFacilityStatus',
      'Facility Status',
      'LPN Status',
    ]),
    latestUpdateDate: findHeaderMatch(headers, [
      'Latest Task Update Date',
      'LatestTaskUpdateDate',
      'Last Task Update Date',
      'Task Update Date',
      'Latest Update Date',
      'Update Date',
      'Completed Date',
    ]),
    waveNo: findHeaderMatch(headers, [
      'Wave No.',
      'Wave No',
      'WaveNo',
      'Wave Number',
      'Wave',
    ]),
  };
}

function extractSheetObjects(sheet: XLSX.WorkSheet): {
  headers: string[];
  rows: Record<string, unknown>[];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (!matrix.length) return { headers: [], rows: [] };

  // Find header row within first 15 rows by matching known RP20 keywords
  const keywords = [
    'task description',
    'task status',
    'lpn facility status',
    'by user',
    'latest task update date',
    'wave no',
  ];

  let headerRowIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < Math.min(15, matrix.length); i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map((c) => normalizeText(c).toLowerCase());
    let score = 0;
    for (const kw of keywords) {
      if (cells.some((c) => c.includes(kw))) score += 2;
    }
    const nonEmptyCount = cells.filter(Boolean).length;
    if (score > bestScore || (score === bestScore && score > 0 && nonEmptyCount > 0)) {
      bestScore = score;
      headerRowIdx = i;
    }
  }

  // Fallback: first row with >= 3 non-empty cells if no keywords matched
  if (bestScore <= 0) {
    for (let i = 0; i < Math.min(15, matrix.length); i++) {
      const row = matrix[i];
      if (Array.isArray(row) && row.filter((c) => normalizeText(c) !== '').length >= 3) {
        headerRowIdx = i;
        break;
      }
    }
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((h, idx) => {
    const clean = normalizeText(h);
    return clean || `Column_${idx + 1}`;
  });

  // Deduplicate header names
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) || 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r];
    if (!Array.isArray(rowArr)) continue;
    const hasValue = rowArr.some((v) => normalizeText(v) !== '');
    if (!hasValue) continue;

    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c] ?? '';
    }
    rows.push(obj);
  }

  return { headers, rows };
}

const ALLOWED_PUTAWAY_LPN_STATUSES = new Set([
  'putaway',
  'case consumed to active',
  'case consumed to case pick',
  'consumed',
]);

export function buildRecordsFromRows(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  fileName: string,
  fileSize: number,
  fileId: string,
  headers: string[]
): ParseResult {
  const records: RP20Record[] = [];
  let completeCount = 0;
  let skippedInvalidDate = 0;

  rows.forEach((row, idx) => {
    const statusRaw = normalizeText(row[mapping.taskStatus]);
    const statusLower = statusRaw.toLowerCase();
    // Filter strictly Task Status = Complete (allow "complete" or "completed")
    if (statusLower !== 'complete' && statusLower !== 'completed') {
      return;
    }

    const taskDescription = normalizeText(row[mapping.taskDescription]) || '(ไม่ระบุ Task Description)';
    const category = categorizeTaskDescription(taskDescription);
    const lpnFacilityStatusRaw = mapping.lpnFacilityStatus
      ? normalizeText(row[mapping.lpnFacilityStatus])
      : '';

    // Specifically for Putaway to Reserve: must match allowed LPN Facility Status values
    if (category === 'Putaway' && mapping.lpnFacilityStatus) {
      const lpnNorm = lpnFacilityStatusRaw.toLowerCase();
      if (!ALLOWED_PUTAWAY_LPN_STATUSES.has(lpnNorm)) {
        return;
      }
    }

    completeCount++;

    const parsedDate = parseExcelDate(row[mapping.latestUpdateDate]);
    if (!parsedDate) {
      skippedInvalidDate++;
      return;
    }

    const byUser = normalizeText(row[mapping.byUser]) || '(ไม่ระบุผู้ปฏิบัติงาน)';
    const waveNo = mapping.waveNo ? normalizeText(row[mapping.waveNo]) : '';
    const hour = parsedDate.getHours();

    records.push({
      id: `${fileId}-${idx}`,
      sourceFile: fileName,
      taskDescription,
      category,
      byUser,
      taskStatus: statusRaw || 'Complete',
      lpnFacilityStatus: lpnFacilityStatusRaw,
      waveNo: waveNo || '',
      updateDate: parsedDate,
      dateKey: formatDateKey(parsedDate),
      dateDisplay: formatDateDisplay(parsedDate),
      hour,
      shift: getShiftForHour(hour),
    });
  });

  return {
    fileInfo: {
      id: fileId,
      name: fileName,
      size: fileSize,
      totalRows: rows.length,
      completeRows: records.length,
      skippedInvalidDate,
      uploadedAt: new Date(),
    },
    records,
    headers,
    detectedMapping: mapping,
    missingRequired: [],
    rawSheetRows: rows,
  };
}

export async function parseRP20ExcelFile(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

  // Pick the sheet with the most rows or first sheet matching RP20 headers
  let bestSheetName = workbook.SheetNames[0];
  let bestParsed = extractSheetObjects(workbook.Sheets[bestSheetName]);

  for (const name of workbook.SheetNames.slice(1)) {
    const candidate = extractSheetObjects(workbook.Sheets[name]);
    const candMap = detectColumnMapping(candidate.headers);
    const bestMap = detectColumnMapping(bestParsed.headers);
    const candScore = Object.values(candMap).filter(Boolean).length;
    const bestScore = Object.values(bestMap).filter(Boolean).length;

    if (
      candScore > bestScore ||
      (candScore === bestScore && candidate.rows.length > bestParsed.rows.length)
    ) {
      bestSheetName = name;
      bestParsed = candidate;
    }
  }

  const mapping = detectColumnMapping(bestParsed.headers);
  const missingRequired: (keyof ColumnMapping)[] = [];
  if (!mapping.taskDescription) missingRequired.push('taskDescription');
  if (!mapping.byUser) missingRequired.push('byUser');
  if (!mapping.taskStatus) missingRequired.push('taskStatus');
  if (!mapping.latestUpdateDate) missingRequired.push('latestUpdateDate');

  const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (missingRequired.length > 0) {
    return {
      fileInfo: {
        id: fileId,
        name: file.name,
        size: file.size,
        totalRows: bestParsed.rows.length,
        completeRows: 0,
        skippedInvalidDate: 0,
        uploadedAt: new Date(),
      },
      records: [],
      headers: bestParsed.headers,
      detectedMapping: mapping,
      missingRequired,
      rawSheetRows: bestParsed.rows,
    };
  }

  return buildRecordsFromRows(
    bestParsed.rows,
    mapping,
    file.name,
    file.size,
    fileId,
    bestParsed.headers
  );
}

export function createSampleRP20WorkbookArray(): Uint8Array {
  const operators = [
    'SOMCHAI.K',
    'NATTAPONG.P',
    'SUPAPORN.T',
    'WORAWUT.S',
    'KANOKWAN.M',
    'PONGSAK.R',
    'SIRIPORN.W',
    'CHAIWAT.N',
    'AREE.J',
    'THANAKORN.B',
  ];

  const taskPool = [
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

  const waveConfigs = [
    { wave: 'WV-261126-01', date: '2026-11-26', startHour: 6, durationHours: 2.5, count: 95 },
    { wave: 'WV-261126-02', date: '2026-11-26', startHour: 9, durationHours: 3.2, count: 128 },
    { wave: 'WV-261126-03', date: '2026-11-26', startHour: 13, durationHours: 2.8, count: 110 },
    { wave: 'WV-261126-04', date: '2026-11-26', startHour: 18, durationHours: 3.5, count: 132 },
    { wave: 'WV-261126-05', date: '2026-11-26', startHour: 22, durationHours: 2.4, count: 84 },
    { wave: 'WV-261127-01', date: '2026-11-27', startHour: 1, durationHours: 2.8, count: 76 },
    { wave: 'WV-261127-02', date: '2026-11-27', startHour: 6, durationHours: 3.1, count: 145 },
    { wave: 'WV-261127-03', date: '2026-11-27', startHour: 10, durationHours: 2.7, count: 118 },
  ];

  const rows: Record<string, string | number>[] = [];
  let seq = 10001;

  waveConfigs.forEach((wc, wIdx) => {
    const [y, m, d] = wc.date.split('-').map(Number);
    const baseTime = new Date(y, m - 1, d, wc.startHour, 10, 0).getTime();

    for (let i = 0; i < wc.count; i++) {
      seq++;
      const progress = i / Math.max(1, wc.count - 1);
      const jitterMs = ((i * 7919 + wIdx * 104729) % 180) * 1000;
      const ts = new Date(baseTime + progress * wc.durationHours * 3600 * 1000 + jitterMs);

      const userIdx = (i * 3 + wIdx) % operators.length;
      const taskIdx = (i * 5 + wIdx * 2) % taskPool.length;
      const isIncomplete = (i + wIdx) % 19 === 0;

      const dd = String(ts.getDate()).padStart(2, '0');
      const mm = String(ts.getMonth() + 1).padStart(2, '0');
      const yyyy = ts.getFullYear();
      const hh = String(ts.getHours()).padStart(2, '0');
      const min = String(ts.getMinutes()).padStart(2, '0');
      const ss = String(ts.getSeconds()).padStart(2, '0');

      const lpnStatuses = [
        'Putaway',
        'Case consumed to active',
        'Case consumed to case pick',
        'Consumed',
        'In Transit',
      ];
      const taskDesc = taskPool[taskIdx];
      const lpnStatus =
        taskDesc === 'Putaway to Reserve'
          ? lpnStatuses[(i + wIdx) % lpnStatuses.length]
          : 'Putaway';

      rows.push({
        'Task ID': `TSK-${seq}`,
        'Wave No.': wc.wave,
        'Task Description': taskDesc,
        'Task Status': isIncomplete ? (i % 2 === 0 ? 'Released' : 'Cancelled') : 'Complete',
        'LPN Facility Status': lpnStatus,
        'By User': operators[userIdx],
        'Latest Task Update Date': `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`,
      });
    }
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RP20_Detail');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}

export interface CustomRP20FileOptions {
  startDate: string; // YYYY-MM-DD
  days: number;
  wavesPerDay: number;
  tasksPerWave: number;
  operatorNames: string[];
  categories: TaskCategoryKey[];
  manualRows?: {
    taskId: string;
    waveNo: string;
    taskDescription: string;
    taskStatus: string;
    lpnFacilityStatus: string;
    byUser: string;
    latestUpdateDate: string;
  }[];
}

export function createBlankRP20TemplateArray(
  manualRows?: CustomRP20FileOptions['manualRows']
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const dataRows =
    manualRows && manualRows.length > 0
      ? manualRows.map((r) => ({
          'Task ID': r.taskId,
          'Wave No.': r.waveNo,
          'Task Description': r.taskDescription,
          'Task Status': r.taskStatus,
          'LPN Facility Status': r.lpnFacilityStatus,
          'By User': r.byUser,
          'Latest Task Update Date': r.latestUpdateDate,
        }))
      : [
          {
            'Task ID': 'TSK-10001',
            'Wave No.': 'WV-261129-01',
            'Task Description': 'Putaway to Reserve',
            'Task Status': 'Complete',
            'LPN Facility Status': 'Putaway',
            'By User': 'SOMCHAI.K',
            'Latest Task Update Date': '29/11/2026 08:30:00',
          },
        ];

  const ws = XLSX.utils.json_to_sheet(dataRows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 42 },
    { wch: 14 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'RP20_Detail');

  const guideAoa = [
    ['คอลัมน์สำคัญสำหรับนำเข้า RP20 Pulse', 'คำอธิบาย / รูปแบบที่รองรับ'],
    ['Task Description', 'เช่น Putaway to Reserve, Replenish Active Cherry Pick Prty 40/50, Replenish Case Pick from Reserve Prty 40/50'],
    ['Task Status', 'ระบบจะนับเฉพาะแถวที่มีสถานะ Complete'],
    ['LPN Facility Status', 'สำหรับ Putaway to Reserve จะนับเฉพาะ Putaway, Case consumed to active, Case consumed to case pick, Consumed'],
    ['By User', 'ชื่อผู้ปฏิบัติงาน (เช่น SOMCHAI.K)'],
    ['Latest Task Update Date', 'DD/MM/YYYY HH:mm:ss (เช่น 29/11/2026 08:30:00)'],
    ['Wave No.', 'เลขเวฟงาน (เช่น WV-261129-01)'],
  ];
  const guideWs = XLSX.utils.aoa_to_sheet(guideAoa);
  guideWs['!cols'] = [{ wch: 28 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, guideWs, 'คำแนะนำการกรอก');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}

export function createCustomRP20WorkbookArray(
  options: CustomRP20FileOptions
): Uint8Array {
  const operators =
    options.operatorNames.length > 0
      ? options.operatorNames
      : ['SOMCHAI.K', 'NATTAPONG.P', 'SUPAPORN.T', 'WORAWUT.S', 'KANOKWAN.M'];

  const categoryTaskMap: Record<TaskCategoryKey, string[]> = {
    Putaway: ['Putaway to Reserve'],
    OVF: [
      'Replenish Active Cherry  Pick  Prty 40',
      'Replenish Active Cherry  Pick  Prty 50',
    ],
    'FULL CASE': [
      'Replenish Case Pick from Reserve Prty 40',
      'Replenish Case Pick from Reserve Prty 50',
    ],
    'BREAK CASE': [
      'Replenish Full iLPN to Active Prty 40',
      'Replenish Full iLPN to Active Prty 50',
    ],
    BULK: [
      'Replenishment Dynamic Bulk Prty 50',
      'Replenishment Dynamic Bulk Prty 40',
    ],
    Other: ['Cycle Count Verification'],
  };

  const selectedCats =
    options.categories.length > 0
      ? options.categories
      : (['Putaway', 'OVF', 'FULL CASE', 'BREAK CASE', 'BULK'] as TaskCategoryKey[]);

  const taskPool = selectedCats.flatMap((c) => categoryTaskMap[c] || []);
  const allowedPutawayLpns = [
    'Putaway',
    'Case consumed to active',
    'Case consumed to case pick',
    'Consumed',
  ];

  const [sy, sm, sd] = options.startDate.split('-').map(Number);
  const startBase = new Date(sy || 2026, (sm || 11) - 1, sd || 29);

  const rows: Record<string, string>[] = [];
  let seq = 20001;

  for (let d = 0; d < Math.max(1, options.days); d++) {
    const dayDate = new Date(startBase.getTime() + d * 86400000);
    const yy = String(dayDate.getFullYear()).slice(-2);
    const mmCode = String(dayDate.getMonth() + 1).padStart(2, '0');
    const ddCode = String(dayDate.getDate()).padStart(2, '0');

    for (let w = 0; w < Math.max(1, options.wavesPerDay); w++) {
      const waveNo = `WV-${yy}${mmCode}${ddCode}-${String(w + 1).padStart(2, '0')}`;
      const startHour = (6 + w * 4) % 24;
      const baseTs = new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        startHour,
        15,
        0
      ).getTime();

      for (let t = 0; t < Math.max(1, options.tasksPerWave); t++) {
        seq++;
        const progress = t / Math.max(1, options.tasksPerWave - 1);
        const ts = new Date(baseTs + progress * 2.5 * 3600 * 1000 + ((t * 17) % 55) * 1000);
        const taskDesc = taskPool[(t + w + d) % taskPool.length];
        const byUser = operators[(t * 3 + w + d) % operators.length];

        const dd = String(ts.getDate()).padStart(2, '0');
        const mm = String(ts.getMonth() + 1).padStart(2, '0');
        const yyyy = ts.getFullYear();
        const hh = String(ts.getHours()).padStart(2, '0');
        const min = String(ts.getMinutes()).padStart(2, '0');
        const ss = String(ts.getSeconds()).padStart(2, '0');

        rows.push({
          'Task ID': `TSK-${seq}`,
          'Wave No.': waveNo,
          'Task Description': taskDesc,
          'Task Status': 'Complete',
          'LPN Facility Status':
            taskDesc === 'Putaway to Reserve'
              ? allowedPutawayLpns[(t + w) % allowedPutawayLpns.length]
              : 'Putaway',
          'By User': byUser,
          'Latest Task Update Date': `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`,
        });
      }
    }
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 42 },
    { wch: 14 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RP20_Detail');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}
