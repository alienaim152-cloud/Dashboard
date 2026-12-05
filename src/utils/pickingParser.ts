import * as XLSX from 'xlsx';
import { RP20Record, WaveSummary } from '../types/rp20';
import type {
  ExactDateParts,
  PickingFileInfo as GanttPickingFileInfo,
  RawPickingWaveEntry as GanttRawPickingWaveEntry,
  ResolvedPickingWave as GanttResolvedPickingWave,
} from '../types/gantt';

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const THAI_MONTH_MAP: Record<string, number> = {
  'ม.ค.': 1,
  มกราคม: 1,
  'ก.พ.': 2,
  กุมภาพันธ์: 2,
  'มี.ค.': 3,
  มีนาคม: 3,
  'เม.ย.': 4,
  เมษายน: 4,
  'พ.ค.': 5,
  พฤษภาคม: 5,
  'มิ.ย.': 6,
  มิถุนายน: 6,
  'ก.ค.': 7,
  กรกฎาคม: 7,
  'ส.ค.': 8,
  สิงหาคม: 8,
  'ก.ย.': 9,
  กันยายน: 9,
  'ต.ค.': 10,
  ตุลาคม: 10,
  'พ.ย.': 11,
  พฤศจิกายน: 11,
  'ธ.ค.': 12,
  ธันวาคม: 12,
};

const ENG_MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function normalizeYear(yr: number): number {
  let y = yr;
  if (y < 100) y += 2000;
  if (y >= 2400) y -= 543;
  return y;
}

function isValidDateParts(y: number, m: number, d: number): boolean {
  return y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

/**
 * Extracts day-of-month (1-31) from Excel sheet name.
 * Supports: "1", "01", "31", "วันที่ 15", "Day 5", "D12", "15-11", "15.11.2026", etc.
 */
export function parseSheetDayNumber(sheetName: string): number | null {
  const clean = normalizeText(sheetName);
  if (!clean) return null;

  // Exact integer 1..31 or 01..31
  if (/^0?[1-9]$|^[12]\d$|^3[01]$/.test(clean)) {
    const num = parseInt(clean, 10);
    return num >= 1 && num <= 31 ? num : null;
  }

  // Leading number like "15-11-2026" or "15_พย" or "15 พ.ย."
  const leading = clean.match(/^0?([1-9]|[12]\d|3[01])(?=\D|$)/);
  if (leading) {
    const num = parseInt(leading[1], 10);
    if (num >= 1 && num <= 31) return num;
  }

  // Patterns like "วันที่ 15", "วัน 15", "Day 15", "D15"
  const labeled = clean.match(/^(?:วันที่|วัน|day|d)\s*[-_:]?\s*0?([1-9]|[12]\d|3[01])$/i);
  if (labeled) {
    const num = parseInt(labeled[1], 10);
    if (num >= 1 && num <= 31) return num;
  }

  return null;
}

/**
 * Extracts month/year hint from filename (e.g. "Picking_12_2026.xlsx", "2026-11", "Dec 2026", "ธ.ค. 2569")
 */
export function extractYearMonthFromFilename(
  fileName: string
): { year: number; month: number } | null {
  const clean = normalizeText(fileName);
  if (!clean) return null;

  // YYYY-MM or YYYY_MM
  const ym = clean.match(/(?:^|\D)(20\d{2}|25\d{2})[\-_\.\s/](0?[1-9]|1[0-2])(?:\D|$)/);
  if (ym) {
    const year = normalizeYear(parseInt(ym[1], 10));
    const month = parseInt(ym[2], 10);
    if (month >= 1 && month <= 12) return { year, month };
  }

  // MM-YYYY or MM_YYYY
  const my = clean.match(/(?:^|\D)(0?[1-9]|1[0-2])[\-_\.\s/](20\d{2}|25\d{2})(?:\D|$)/);
  if (my) {
    const month = parseInt(my[1], 10);
    const year = normalizeYear(parseInt(my[2], 10));
    if (month >= 1 && month <= 12) return { year, month };
  }

  // Month name + year (Eng or Thai)
  const lower = clean.toLowerCase();
  const yrMatch = lower.match(/(20\d{2}|25\d{2})/);
  if (yrMatch) {
    const year = normalizeYear(parseInt(yrMatch[1], 10));
    for (const [token, m] of Object.entries(ENG_MONTH_MAP)) {
      if (new RegExp(`(?:^|[^a-z])${token}(?:[^a-z]|$)`, 'i').test(lower)) {
        return { year, month: m };
      }
    }
    for (const [token, m] of Object.entries(THAI_MONTH_MAP)) {
      if (clean.includes(token)) {
        return { year, month: m };
      }
    }
  }

  return null;
}

function parseExcelSerialParts(serial: number): {
  y: number;
  m: number;
  d: number;
  H: number;
  M: number;
  S: number;
} | null {
  if (!Number.isFinite(serial)) return null;
  if (XLSX?.SSF?.parse_date_code) {
    const p = XLSX.SSF.parse_date_code(serial);
    if (p) return p;
  }
  const intPart = Math.floor(serial);
  const fracPart = serial - intPart;
  const totalSec = Math.round(fracPart * 86400);
  const clampedSec = ((totalSec % 86400) + 86400) % 86400;
  const H = Math.floor(clampedSec / 3600);
  const M = Math.floor((clampedSec % 3600) / 60);
  const S = clampedSec % 60;
  if (intPart <= 0) {
    return { y: 1899, m: 12, d: 30, H, M, S };
  }
  const adjustedDays = intPart > 60 ? intPart : intPart + 1;
  const utcMs = Date.UTC(1899, 11, 30) + adjustedDays * 86_400_000;
  const dt = new Date(utcMs);
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
    H,
    M,
    S,
  };
}

/**
 * Parses a full date (year, month, day) from the DATA / Date column or formatted cell string.
 */
export function parseDataColumnDate(
  raw: unknown,
  formattedRaw?: unknown
): ExactDateParts | null {
  const candidates = [raw, formattedRaw];

  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;

    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      const year = normalizeYear(val.getFullYear());
      const month = val.getMonth() + 1;
      const day = val.getDate();
      if (isValidDateParts(year, month, day)) return { year, month, day };
    }

    if (typeof val === 'number' && Number.isFinite(val) && val >= 20000 && val <= 100000) {
      const parsed = parseExcelSerialParts(val);
      if (parsed && parsed.y >= 1900) {
        const year = normalizeYear(parsed.y);
        if (isValidDateParts(year, parsed.m, parsed.d)) {
          return { year, month: parsed.m, day: parsed.d };
        }
      }
    }

    const str = normalizeText(val);
    if (!str) continue;

    // Pure Excel serial number string (e.g. "46360")
    if (/^\d{5}(\.\d+)?$/.test(str)) {
      const num = Number(str);
      if (num >= 20000 && num <= 100000) {
        const parsed = parseExcelSerialParts(num);
        if (parsed && parsed.y >= 1900) {
          const year = normalizeYear(parsed.y);
          if (isValidDateParts(year, parsed.m, parsed.d)) {
            return { year, month: parsed.m, day: parsed.d };
          }
        }
      }
    }

    // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
    const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:\D|$)/);
    if (ymdMatch) {
      const year = normalizeYear(parseInt(ymdMatch[1], 10));
      const month = parseInt(ymdMatch[2], 10);
      const day = parseInt(ymdMatch[3], 10);
      if (isValidDateParts(year, month, day)) return { year, month, day };
    }

    // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (and MM/DD/YYYY when middle > 12)
    const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})(?:\D|$)/);
    if (dmyMatch) {
      const p1 = parseInt(dmyMatch[1], 10);
      const p2 = parseInt(dmyMatch[2], 10);
      const year = normalizeYear(parseInt(dmyMatch[3], 10));
      let day = p1;
      let month = p2;
      if (p2 > 12 && p1 <= 12) {
        month = p1;
        day = p2;
      }
      if (isValidDateParts(year, month, day)) return { year, month, day };
    }

    // DD Mon YYYY / DD-MMM-YY (English months)
    const dMonY = str.match(/^(\d{1,2})[\s\-\.]([A-Za-z]{3,9})[\s\-\.](\d{2,4})(?:\D|$)/);
    if (dMonY) {
      const day = parseInt(dMonY[1], 10);
      const month = ENG_MONTH_MAP[dMonY[2].toLowerCase()];
      const year = normalizeYear(parseInt(dMonY[3], 10));
      if (month && isValidDateParts(year, month, day)) {
        return { year, month, day };
      }
    }

    // DD เดือน YYYY (Thai months)
    const thaiMatch = str.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{2,4})/);
    if (thaiMatch) {
      const day = parseInt(thaiMatch[1], 10);
      const month = THAI_MONTH_MAP[thaiMatch[2]];
      const year = normalizeYear(parseInt(thaiMatch[3], 10));
      if (month && isValidDateParts(year, month, day)) {
        return { year, month, day };
      }
    }
  }

  return null;
}

interface ParsedTimeParts {
  hour: number;
  minute: number;
  second: number;
  explicitFullDate?: ExactDateParts | null;
  explicitDateHint?: { year: number; month: number } | null;
}

function parseTimeOfDaySingle(raw: unknown): ParsedTimeParts | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const yr = raw.getFullYear();
    const normYr = yr >= 1990 ? normalizeYear(yr) : null;
    const explicitFullDate = normYr
      ? { year: normYr, month: raw.getMonth() + 1, day: raw.getDate() }
      : null;
    const explicitDateHint = explicitFullDate
      ? { year: explicitFullDate.year, month: explicitFullDate.month }
      : null;
    return {
      hour: raw.getHours(),
      minute: raw.getMinutes(),
      second: raw.getSeconds(),
      explicitFullDate,
      explicitDateHint,
    };
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw >= 0 && raw < 1) {
      const totalSec = Math.round(raw * 86400);
      const clamped = ((totalSec % 86400) + 86400) % 86400;
      const hour = Math.floor(clamped / 3600);
      const minute = Math.floor((clamped % 3600) / 60);
      const second = clamped % 60;
      return { hour, minute, second, explicitFullDate: null, explicitDateHint: null };
    }
    const parsed = parseExcelSerialParts(raw);
    if (parsed) {
      const yr = parsed.y >= 1990 ? normalizeYear(parsed.y) : null;
      const explicitFullDate =
        yr && isValidDateParts(yr, parsed.m, parsed.d)
          ? { year: yr, month: parsed.m, day: parsed.d }
          : null;
      const explicitDateHint = explicitFullDate
        ? { year: explicitFullDate.year, month: explicitFullDate.month }
        : null;
      return {
        hour: parsed.H || 0,
        minute: parsed.M || 0,
        second: Math.floor(parsed.S || 0),
        explicitFullDate,
        explicitDateHint,
      };
    }
  }

  const str = normalizeText(raw);
  if (!str) return null;

  const explicitFullDate = parseDataColumnDate(str);
  const explicitDateHint = explicitFullDate
    ? { year: explicitFullDate.year, month: explicitFullDate.month }
    : null;

  // Match HH:mm(:ss)? (AM|PM)? or HH.mm(.ss)? น.
  const timeMatch = str.match(
    /(?:^|\s|T)(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM|น\.?))?/i
  );
  if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10);
    const minute = parseInt(timeMatch[2], 10);
    const second = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
    const ampm = timeMatch[4]?.toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59) {
      return { hour, minute, second, explicitFullDate, explicitDateHint };
    }
  }

  // Fallback compact 4-digit HHmm e.g. "0830"
  const compactMatch = str.match(/^([01]?\d|2[0-3])([0-5]\d)$/);
  if (compactMatch) {
    return {
      hour: parseInt(compactMatch[1], 10),
      minute: parseInt(compactMatch[2], 10),
      second: 0,
      explicitFullDate,
      explicitDateHint,
    };
  }

  return null;
}

function parseTimeOfDay(raw: unknown, formattedRaw?: unknown): ParsedTimeParts | null {
  return parseTimeOfDaySingle(raw) || parseTimeOfDaySingle(formattedRaw);
}

function parseNumericCases(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw >= 0 ? raw : 0;
  }
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function findColumnIndex(
  headers: string[],
  candidates: string[],
  excludeIndices: number[] = []
): number {
  const excluded = new Set(excludeIndices);
  const normalized = headers.map((h, idx) => ({
    idx,
    raw: h,
    clean: normalizeText(h).toLowerCase().replace(/[^a-z0-9ก-๙]/g, ''),
  }));

  for (const cand of candidates) {
    const cleanCand = cand.toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
    const exact = normalized.find(
      (h) => !excluded.has(h.idx) && h.clean === cleanCand
    );
    if (exact) return exact.idx;
  }
  for (const cand of candidates) {
    const cleanCand = cand.toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
    if (cleanCand.length < 3) continue;
    const partial = normalized.find(
      (h) => !excluded.has(h.idx) && h.clean.includes(cleanCand)
    );
    if (partial) return partial.idx;
  }
  return -1;
}

function detectPickingHeaderRow(matrix: unknown[][]): {
  headerRowIdx: number;
  headers: string[];
  waveIdx: number;
  startIdx: number;
  endIdx: number;
  casesIdx: number;
  dateIdx: number;
} | null {
  const maxScan = Math.min(matrix.length, 25);
  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const headers = row.map((cell) => normalizeText(cell));
    const waveIdx = findColumnIndex(headers, [
      'Wave.No',
      'Wave No.',
      'Wave No',
      'WaveNo',
      'Wave_No',
      'Wave Number',
      'Wave',
      'เวฟ',
    ]);
    const startIdx = findColumnIndex(
      headers,
      [
        'Start',
        'Start Time',
        'StartTime',
        'Start Wave',
        'เริ่มเวฟ',
        'เวลาเริ่ม',
        'เวลาเริ่มเวฟ',
        'เริ่ม',
      ],
      [waveIdx]
    );
    const endIdx = findColumnIndex(
      headers,
      [
        'End',
        'End Time',
        'EndTime',
        'End Wave',
        'Finish',
        'Finish Time',
        'จบเวฟ',
        'เวลาจบ',
        'เวลาจบเวฟ',
        'จบ',
      ],
      [waveIdx, startIdx]
    );

    if (waveIdx !== -1 && startIdx !== -1 && endIdx !== -1) {
      const casesIdx = findColumnIndex(
        headers,
        [
          'TASK',
          'TASKS',
          'Task',
          'Total Task',
          'Pick Task',
          'Cases',
          'Case',
          'Total Cases',
          'Pick Cases',
          'Qty',
          'Quantity',
          'Units',
          'Cartons',
          'ปริมาณงาน',
          'จำนวนลัง',
          'จำนวน',
        ],
        [waveIdx, startIdx, endIdx]
      );

      const dateIdx = findColumnIndex(
        headers,
        [
          'DATA',
          'Data',
          'DATE',
          'Date',
          'Picking Date',
          'Work Date',
          'Task Date',
          'Wave Date',
          'วันที่',
          'วัน',
        ],
        [waveIdx, startIdx, endIdx, casesIdx]
      );

      return {
        headerRowIdx: r,
        headers,
        waveIdx,
        startIdx,
        endIdx,
        casesIdx,
        dateIdx,
      };
    }
  }
  return null;
}

function timeSecOfDay(t: ParsedTimeParts): number {
  return t.hour * 3600 + t.minute * 60 + t.second;
}

export interface PickingParseOutput {
  fileInfo: GanttPickingFileInfo;
  entries: GanttRawPickingWaveEntry[];
  skippedSheets: string[];
}

export async function parsePickingExcelFile(file: File): Promise<PickingParseOutput> {
  const buffer = await file.arrayBuffer();
  // Read without cellDates: true to preserve exact numeric Excel serial times without LMT timezone shift
  const workbook = XLSX.read(buffer, { type: 'array' });
  const fileId = `pick-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const fileYmHint = extractYearMonthFromFilename(file.name);

  const entries: GanttRawPickingWaveEntry[] = [];
  const parsedSheets: string[] = [];
  const skippedSheets: string[] = [];
  const detectedDatesSet = new Set<string>();
  let hasDataDateColOverall = false;

  for (const sheetName of workbook.SheetNames) {
    const sheetDayFromName = parseSheetDayNumber(sheetName);
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
    if (matrix.length === 0) continue;

    const formattedMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });

    const detected = detectPickingHeaderRow(matrix);
    if (!detected) {
      skippedSheets.push(`${sheetName} (ไม่พบคอลัมน์ Wave.No / Start / End)`);
      continue;
    }

    const { headerRowIdx, waveIdx, startIdx, endIdx, casesIdx, dateIdx } = detected;
    if (dateIdx !== -1) {
      hasDataDateColOverall = true;
    }

    // Aggregate rows with the same (Wave.No, Date) within the same sheet
    const waveMap = new Map<
      string,
      {
        waveNo: string;
        sheetDay: number;
        minStart: ParsedTimeParts;
        maxEnd: ParsedTimeParts;
        minStartSec: number;
        maxEndSec: number;
        cases: number;
        hasExplicitCasesCol: boolean;
        rowCount: number;
        explicitFullDate: ExactDateParts | null;
        explicitDateHint: { year: number; month: number } | null;
        dateSource: GanttRawPickingWaveEntry['dateSource'];
      }
    >();

    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const row = matrix[r];
      const fRow = formattedMatrix[r] || [];
      if (!Array.isArray(row)) continue;

      const waveNo = normalizeText(row[waveIdx] || fRow[waveIdx]);
      if (!waveNo || waveNo.toLowerCase() === 'total' || waveNo.includes('รวมทั้งหมด')) {
        continue;
      }

      const startParts = parseTimeOfDay(row[startIdx], fRow[startIdx]);
      const endParts = parseTimeOfDay(row[endIdx], fRow[endIdx]);
      if (!startParts || !endParts) continue;

      // Priority 1: Explicit date from DATA column
      const dataColDate =
        dateIdx !== -1 ? parseDataColumnDate(row[dateIdx], fRow[dateIdx]) : null;
      // Priority 2: Full datetime embedded in Start / End cell
      const cellFullDate =
        startParts.explicitFullDate || endParts.explicitFullDate || null;

      const rowFullDate = dataColDate || cellFullDate || null;
      const dateSource: GanttRawPickingWaveEntry['dateSource'] = dataColDate
        ? 'data_col'
        : cellFullDate
        ? 'cell_datetime'
        : sheetDayFromName !== null
        ? 'sheet_name'
        : 'fallback';

      const rowSheetDay = rowFullDate
        ? rowFullDate.day
        : sheetDayFromName !== null
        ? sheetDayFromName
        : 1;

      if (rowFullDate) {
        const y = rowFullDate.year;
        const m = String(rowFullDate.month).padStart(2, '0');
        const d = String(rowFullDate.day).padStart(2, '0');
        detectedDatesSet.add(`${y}-${m}-${d}`);
      }

      const startSec = timeSecOfDay(startParts);
      let endSec = timeSecOfDay(endParts);
      if (endSec < startSec) {
        endSec += 86400; // Crosses midnight
      }

      const explicitCases =
        casesIdx !== -1
          ? parseNumericCases(row[casesIdx]) ?? parseNumericCases(fRow[casesIdx])
          : null;
      const rowCases = explicitCases !== null ? explicitCases : 1;

      const fullDateKey = rowFullDate
        ? `${rowFullDate.year}-${String(rowFullDate.month).padStart(2, '0')}-${String(rowFullDate.day).padStart(2, '0')}`
        : `day-${rowSheetDay}`;
      const groupKey = `${waveNo.toLowerCase()}@@${fullDateKey}`;

      const rowYmHint = rowFullDate
        ? { year: rowFullDate.year, month: rowFullDate.month }
        : startParts.explicitDateHint || endParts.explicitDateHint || fileYmHint || null;

      const existing = waveMap.get(groupKey);
      if (!existing) {
        waveMap.set(groupKey, {
          waveNo,
          sheetDay: rowSheetDay,
          minStart: startParts,
          maxEnd: endParts,
          minStartSec: startSec,
          maxEndSec: endSec,
          cases: rowCases,
          hasExplicitCasesCol: explicitCases !== null,
          rowCount: 1,
          explicitFullDate: rowFullDate,
          explicitDateHint: rowYmHint,
          dateSource,
        });
      } else {
        if (startSec < existing.minStartSec) {
          existing.minStartSec = startSec;
          existing.minStart = startParts;
        }
        if (endSec > existing.maxEndSec) {
          existing.maxEndSec = endSec;
          existing.maxEnd = endParts;
        }
        existing.cases += rowCases;
        existing.rowCount += 1;
        existing.hasExplicitCasesCol =
          existing.hasExplicitCasesCol || explicitCases !== null;
        if (!existing.explicitFullDate && rowFullDate) {
          existing.explicitFullDate = rowFullDate;
          existing.sheetDay = rowFullDate.day;
          existing.dateSource = dateSource;
        }
        if (!existing.explicitDateHint && rowYmHint) {
          existing.explicitDateHint = rowYmHint;
        }
      }
    }

    if (waveMap.size > 0) {
      parsedSheets.push(sheetName);
      let idx = 0;
      for (const item of waveMap.values()) {
        entries.push({
          id: `${fileId}-${sheetName}-${idx++}`,
          sourceFile: file.name,
          fileId,
          sheetName,
          sheetDay: item.sheetDay,
          waveNo: item.waveNo,
          startHour: item.minStart.hour,
          startMinute: item.minStart.minute,
          startSecond: item.minStart.second,
          endHour: item.maxEnd.hour,
          endMinute: item.maxEnd.minute,
          endSecond: item.maxEnd.second,
          crossesMidnight: item.maxEndSec >= 86400,
          cases: item.cases,
          hasExplicitCasesCol: item.hasExplicitCasesCol,
          rowCount: item.rowCount,
          explicitFullDate: item.explicitFullDate,
          explicitDateHint: item.explicitDateHint,
          dateSource: item.dateSource,
        });
      }
    }
  }

  const totalCases = entries.reduce((sum, e) => sum + e.cases, 0);
  const detectedDates = Array.from(detectedDatesSet).sort();
  let detectedYearMonth: { year: number; month: number } | null = fileYmHint;
  if (detectedDates.length > 0) {
    const counts = new Map<string, number>();
    for (const d of detectedDates) {
      const ym = d.slice(0, 7);
      counts.set(ym, (counts.get(ym) || 0) + 1);
    }
    const topYm = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (topYm) {
      const [y, m] = topYm.split('-').map(Number);
      detectedYearMonth = { year: y, month: m };
    }
  }

  return {
    fileInfo: {
      id: fileId,
      name: file.name,
      size: file.size,
      sheetCount: workbook.SheetNames.length,
      parsedSheets,
      waveCount: entries.length,
      totalCases,
      hasDataDateCol: hasDataDateColOverall,
      detectedDates,
      detectedYearMonth,
      uploadedAt: new Date(),
    },
    entries,
    skippedSheets,
  };
}

/**
 * Infers default Year & Month (YYYY-MM):
 * Prioritizes explicit dates from imported Picking DATA column first,
 * then RP20 records, then filename/hint, then current month.
 */
export function inferPickingDefaultYearMonth(
  rp20Records: RP20Record[],
  rawPicking: GanttRawPickingWaveEntry[]
): { year: number; month: number } {
  const dataMonthCounts = new Map<string, number>();
  for (const e of rawPicking) {
    if (e.explicitFullDate) {
      const key = `${e.explicitFullDate.year}-${e.explicitFullDate.month}`;
      dataMonthCounts.set(key, (dataMonthCounts.get(key) || 0) + 1);
    }
  }
  if (dataMonthCounts.size > 0) {
    const top = Array.from(dataMonthCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const [y, m] = top[0].split('-').map(Number);
      return { year: y, month: m };
    }
  }

  if (rp20Records.length > 0) {
    const monthCounts = new Map<string, number>();
    for (const r of rp20Records) {
      const key = `${r.updateDate.getFullYear()}-${r.updateDate.getMonth() + 1}`;
      monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
    }
    const top = Array.from(monthCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const [y, m] = top[0].split('-').map(Number);
      return { year: y, month: m };
    }
  }

  for (const e of rawPicking) {
    if (e.explicitDateHint) return e.explicitDateHint;
  }

  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * Resolves each Picking wave entry to a concrete Date:
 * 1) Exact YYYY-MM-DD from column DATA (or datetime cell) takes top priority.
 * 2) Otherwise matches RP20 day-of-month if unambiguous, or file/calendar Year-Month.
 */
export function resolvePickingWavesWithCalendar(
  rawEntries: GanttRawPickingWaveEntry[],
  rp20Records: RP20Record[],
  fallbackYearMonth: { year: number; month: number }
): GanttResolvedPickingWave[] {
  const rp20DayToMonths = new Map<number, Set<string>>();
  for (const r of rp20Records) {
    const d = r.updateDate.getDate();
    const ym = `${r.updateDate.getFullYear()}-${r.updateDate.getMonth() + 1}`;
    let set = rp20DayToMonths.get(d);
    if (!set) {
      set = new Set();
      rp20DayToMonths.set(d, set);
    }
    set.add(ym);
  }

  return rawEntries.map((e) => {
    let year: number;
    let month: number;
    let safeDay: number;

    if (e.explicitFullDate) {
      year = e.explicitFullDate.year;
      month = e.explicitFullDate.month;
      const maxDaysInMonth = new Date(year, month, 0).getDate();
      safeDay = Math.min(e.explicitFullDate.day, maxDaysInMonth);
    } else {
      year = fallbackYearMonth.year;
      month = fallbackYearMonth.month;

      const candidateMonths = rp20DayToMonths.get(e.sheetDay);
      if (candidateMonths && candidateMonths.size === 1) {
        const [y, m] = Array.from(candidateMonths)[0].split('-').map(Number);
        year = y;
        month = m;
      } else if (e.explicitDateHint) {
        year = e.explicitDateHint.year;
        month = e.explicitDateHint.month;
      }

      const maxDaysInMonth = new Date(year, month, 0).getDate();
      safeDay = Math.min(e.sheetDay, maxDaysInMonth);
    }

    const startTime = new Date(
      year,
      month - 1,
      safeDay,
      e.startHour,
      e.startMinute,
      e.startSecond
    );
    const endDayOffset = e.crossesMidnight ? 1 : 0;
    const endTime = new Date(
      year,
      month - 1,
      safeDay + endDayOffset,
      e.endHour,
      e.endMinute,
      e.endSecond
    );
    if (endTime.getTime() < startTime.getTime()) {
      endTime.setDate(endTime.getDate() + 1);
    }

    const durationMs = Math.max(0, endTime.getTime() - startTime.getTime());
    const effHours =
      durationMs > 60_000 ? durationMs / 3_600_000 : e.cases > 0 ? 1 / 60 : 0;
    const ratePerHour = effHours > 0 ? e.cases / effHours : e.cases;

    const yyyy = startTime.getFullYear();
    const mm = String(startTime.getMonth() + 1).padStart(2, '0');
    const dd = String(startTime.getDate()).padStart(2, '0');

    return {
      id: e.id,
      sourceFile: e.sourceFile,
      sheetName: e.sheetName,
      sheetDay: safeDay,
      dateKey: `${yyyy}-${mm}-${dd}`,
      dateDisplay: `${dd}/${mm}/${yyyy}`,
      waveNo: e.waveNo,
      startTime,
      endTime,
      durationMs,
      cases: e.cases,
      ratePerHour,
      hasExplicitCasesCol: e.hasExplicitCasesCol,
      dateSource: e.dateSource,
    };
  });
}

function fmtHMS(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function fmtDMY(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Creates a sample Picking Excel workbook containing DATA, Wave.No, Start, End, and TASK columns
 * across day sheets 1-31 aligned to current RP20 waves (or defaults).
 */
export function createSamplePickingWorkbookArray(rp20Waves: WaveSummary[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const sheetsMap = new Map<
    string,
    { DATA: string; 'Wave.No': string; Start: string; End: string; TASK: number }[]
  >();

  if (rp20Waves.length > 0) {
    rp20Waves.forEach((w, idx) => {
      const dayNum = String(w.startTime.getDate());
      const offsetMinutes = idx % 3 === 0 ? -25 : idx % 3 === 1 ? 15 : 45;
      const pickStart = new Date(w.startTime.getTime() + offsetMinutes * 60_000);
      const pickDurationMs = Math.max(
        25 * 60_000,
        Math.round(w.durationMs * (idx % 2 === 0 ? 1.2 : 0.75))
      );
      const pickEnd = new Date(pickStart.getTime() + pickDurationMs);
      const taskQty = Math.max(20, Math.round(w.taskCount * (1.8 + (idx % 4) * 0.35)));

      const list = sheetsMap.get(dayNum) || [];
      list.push({
        DATA: fmtDMY(w.startTime),
        'Wave.No': w.waveNo,
        Start: fmtHMS(pickStart),
        End: fmtHMS(pickEnd),
        TASK: taskQty,
      });
      sheetsMap.set(dayNum, list);
    });
  } else {
    const now = new Date();
    const todayDay = String(now.getDate());
    const todayStr = fmtDMY(now);
    sheetsMap.set(todayDay, [
      { DATA: todayStr, 'Wave.No': 'WV-2401', Start: '08:15:00', End: '10:05:00', TASK: 185 },
      { DATA: todayStr, 'Wave.No': 'WV-2402', Start: '10:30:00', End: '12:40:00', TASK: 240 },
      { DATA: todayStr, 'Wave.No': 'WV-2403', Start: '13:45:00', End: '16:20:00', TASK: 310 },
      { DATA: todayStr, 'Wave.No': 'WV-2404', Start: '19:10:00', End: '21:55:00', TASK: 265 },
    ]);
  }

  const sortedSheetDays = Array.from(sheetsMap.keys()).sort(
    (a, b) => Number(a) - Number(b)
  );
  for (const dayName of sortedSheetDays) {
    const ws = XLSX.utils.json_to_sheet(sheetsMap.get(dayName)!);
    ws['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws, dayName);
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}
