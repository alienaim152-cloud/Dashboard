import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { TaskCategoryKey } from '../types/rp20';

export type ExcelTableTheme = NonNullable<ExcelJS.TableStyleProperties['theme']>;

export const EXCEL_COLORS = {
  navy900: 'FF0F172A',
  slate800: 'FF1E293B',
  slate700: 'FF334155',
  slate600: 'FF475569',
  slate400: 'FF94A3B8',
  slate200: 'FFE2E8F0',
  slate100: 'FFF1F5F9',
  slate50: 'FFF8FAFC',
  white: 'FFFFFFFF',
  borderLight: 'FFCBD5E1',
  borderMedium: 'FF94A3B8',

  // Day shift (Amber / Warm Gold)
  amber700: 'FFB45309',
  amber800: 'FF92400E',
  amber900: 'FF78350F',
  amber600: 'FFD97706',
  amber300: 'FFFCD34D',
  amber200: 'FFFDE68A',
  amber100: 'FFFEF3C7',
  amber50: 'FFFFFBEB',
  amberTint: 'FFFFFDF4',

  // Night shift (Indigo)
  indigo900: 'FF312E81',
  indigo800: 'FF3730A3',
  indigo700: 'FF4338CA',
  indigo600: 'FF4F46E5',
  indigo300: 'FFA5B4FC',
  indigo200: 'FFC7D2FE',
  indigo100: 'FFE0E7FF',
  indigo50: 'FFEEF2FF',
  indigoTint: 'FFF6F7FF',

  // Putaway (Sky)
  sky800: 'FF075985',
  sky700: 'FF0369A1',
  sky600: 'FF0284C7',
  sky300: 'FF7DD3FC',
  sky100: 'FFE0F2FE',
  sky50: 'FFF0F9FF',

  // Replenish / OVF (Teal)
  teal800: 'FF115E59',
  teal700: 'FF0F766E',
  teal600: 'FF0D9488',
  teal300: 'FF5EEAD4',
  teal100: 'FFCCFBF1',
  teal50: 'FFF0FDFA',

  // Bulk / Emerald
  emerald800: 'FF065F46',
  emerald700: 'FF047857',
  emerald600: 'FF059669',
  emerald100: 'FFD1FAE5',
  emerald50: 'FFECFDF5',

  // Wave (Violet)
  violet700: 'FF6D28D9',
  violet600: 'FF7C3AED',
  violet100: 'FFEDE9FE',
  violet50: 'FFF5F3FF',

  // Top 3 rank highlights
  goldBg: 'FFFEF08A',
  goldText: 'FF854D0E',
  silverBg: 'FFE2E8F0',
  silverText: 'FF334155',
  bronzeBg: 'FFFED7AA',
  bronzeText: 'FF9A3412',
} as const;

export interface CategoryExcelPalette {
  bannerBg: string;
  badgeBg: string;
  badgeText: string;
  theme: ExcelTableTheme;
}

export function getCategoryExcelPalette(
  categoryOrLabel: string
): CategoryExcelPalette {
  const upper = categoryOrLabel.toUpperCase();
  if (upper.includes('PUTAWAY')) {
    return {
      bannerBg: EXCEL_COLORS.sky700,
      badgeBg: EXCEL_COLORS.sky100,
      badgeText: EXCEL_COLORS.sky700,
      theme: 'TableStyleMedium2',
    };
  }
  if (upper.includes('OVF')) {
    return {
      bannerBg: EXCEL_COLORS.teal700,
      badgeBg: EXCEL_COLORS.teal100,
      badgeText: EXCEL_COLORS.teal700,
      theme: 'TableStyleMedium7',
    };
  }
  if (upper.includes('FULL CASE')) {
    return {
      bannerBg: EXCEL_COLORS.indigo700,
      badgeBg: EXCEL_COLORS.indigo100,
      badgeText: EXCEL_COLORS.indigo800,
      theme: 'TableStyleMedium9',
    };
  }
  if (upper.includes('BREAK CASE')) {
    return {
      bannerBg: EXCEL_COLORS.amber600,
      badgeBg: EXCEL_COLORS.amber100,
      badgeText: EXCEL_COLORS.amber800,
      theme: 'TableStyleMedium5',
    };
  }
  if (upper.includes('BULK')) {
    return {
      bannerBg: EXCEL_COLORS.emerald700,
      badgeBg: EXCEL_COLORS.emerald100,
      badgeText: EXCEL_COLORS.emerald800,
      theme: 'TableStyleMedium7',
    };
  }
  return {
    bannerBg: EXCEL_COLORS.slate700,
    badgeBg: EXCEL_COLORS.slate100,
    badgeText: EXCEL_COLORS.slate700,
    theme: 'TableStyleMedium1',
  };
}

export function getCategoryKeyPalette(key: TaskCategoryKey): CategoryExcelPalette {
  return getCategoryExcelPalette(key);
}

export function colNumToLetter(col: number): string {
  let temp = col;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter || 'A';
}

export function solidFill(argb: string): ExcelJS.FillPattern {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

export function thinBorders(argb: string = EXCEL_COLORS.borderLight): Partial<ExcelJS.Borders> {
  const side: Partial<ExcelJS.Border> = { style: 'thin', color: { argb } };
  return { top: side, left: side, bottom: side, right: side };
}

export function visualTextLength(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const raw =
    typeof value === 'object' && value !== null && 'text' in value
      ? String((value as { text: unknown }).text ?? '')
      : String(value);
  // Thai combining marks have zero display width
  const stripped = raw.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '');
  return stripped.length;
}

export class ExcelTableIdAllocator {
  private counter = 0;

  next(prefix: string): string {
    this.counter += 1;
    const safePrefix = prefix.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z_]/, 'T');
    return `Tbl_${this.counter}_${safePrefix.slice(0, 18) || 'Data'}`;
  }
}

export interface FooterRowConfig {
  values: (string | number)[];
  fillArgb: string;
  fontArgb: string;
  borderArgb?: string;
  topBorderStyle?: ExcelJS.BorderStyle;
  bottomBorderStyle?: ExcelJS.BorderStyle;
  numFmts?: (string | undefined)[];
}

export interface StyledExcelTableOptions {
  allocator: ExcelTableIdAllocator;
  tableNamePrefix: string;
  startRow: number;
  startCol?: number;
  headers: string[];
  rows: (string | number)[][];
  theme?: ExcelTableTheme;
  headerFillArgb?: string;
  headerFontArgb?: string;
  stripeEvenArgb?: string;
  stripeOddArgb?: string;
  numFmts?: (string | undefined)[];
  alignments?: (ExcelJS.Alignment['horizontal'] | undefined)[];
  styleHeaderCell?: (cell: ExcelJS.Cell, colIdx: number, headerText: string) => void;
  styleBodyCell?: (
    cell: ExcelJS.Cell,
    rowIdx: number,
    colIdx: number,
    value: string | number
  ) => void;
  footerRows?: FooterRowConfig[];
  colWidthTracker?: Map<number, number>;
}

/**
 * Adds a banner row at `rowIdx` with optional `← กลับหน้า Dashboard` internal link in Col A.
 */
export function addSheetBanner(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  colSpan: number,
  title: string,
  bannerFillArgb: string,
  dashboardSheetName?: string,
  subtitleRight?: string
): void {
  const row = ws.getRow(rowIdx);
  row.height = 30;

  let titleStartCol = 1;
  if (dashboardSheetName) {
    titleStartCol = 2;
    const backCell = ws.getCell(rowIdx, 1);
    const escaped = dashboardSheetName.replace(/'/g, "''");
    backCell.value = {
      text: '← กลับหน้า Dashboard',
      hyperlink: `'${escaped}'!A1`,
      tooltip: 'คลิกเพื่อกลับไปยังหน้า Dashboard',
    };
    backCell.fill = solidFill(EXCEL_COLORS.sky100);
    backCell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      underline: true,
      color: { argb: EXCEL_COLORS.sky700 },
    };
    backCell.alignment = { vertical: 'middle', horizontal: 'center' };
    backCell.border = thinBorders(EXCEL_COLORS.sky300);
  }

  const endTitleCol = subtitleRight ? Math.max(titleStartCol, colSpan - 1) : colSpan;
  if (endTitleCol > titleStartCol) {
    ws.mergeCells(rowIdx, titleStartCol, rowIdx, endTitleCol);
  }
  const titleCell = ws.getCell(rowIdx, titleStartCol);
  titleCell.value = title;
  for (let c = titleStartCol; c <= endTitleCol; c++) {
    const cell = ws.getCell(rowIdx, c);
    cell.fill = solidFill(bannerFillArgb);
    cell.font = {
      name: 'Segoe UI',
      size: 13,
      bold: true,
      color: { argb: EXCEL_COLORS.white },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cell.border = thinBorders(bannerFillArgb);
  }

  if (subtitleRight && colSpan > endTitleCol) {
    const subCell = ws.getCell(rowIdx, colSpan);
    subCell.value = subtitleRight;
    subCell.fill = solidFill(EXCEL_COLORS.slate800);
    subCell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.white },
    };
    subCell.alignment = { vertical: 'middle', horizontal: 'center' };
    subCell.border = thinBorders(bannerFillArgb);
  }
}

export function addSectionTitle(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  colSpan: number,
  title: string,
  fillArgb: string = EXCEL_COLORS.slate100,
  fontArgb: string = EXCEL_COLORS.navy900,
  accentBorderArgb: string = EXCEL_COLORS.sky600
): void {
  const row = ws.getRow(rowIdx);
  row.height = 24;
  if (colSpan > 1) {
    ws.mergeCells(rowIdx, 1, rowIdx, colSpan);
  }
  const firstCell = ws.getCell(rowIdx, 1);
  firstCell.value = title;
  for (let c = 1; c <= colSpan; c++) {
    const cell = ws.getCell(rowIdx, c);
    cell.fill = solidFill(fillArgb);
    cell.font = {
      name: 'Segoe UI',
      size: 11,
      bold: true,
      color: { argb: fontArgb },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
      bottom: { style: 'medium', color: { argb: accentBorderArgb } },
      left:
        c === 1
          ? { style: 'thick', color: { argb: accentBorderArgb } }
          : undefined,
      right:
        c === colSpan
          ? { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } }
          : undefined,
    };
  }
}

function ensureUniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw, idx) => {
    const base = String(raw ?? '').trim() || `Column_${idx + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function trackWidth(
  tracker: Map<number, number> | undefined,
  colNumber: number,
  val: unknown,
  extra = 3
): void {
  if (!tracker) return;
  const len = visualTextLength(val) + extra;
  const cur = tracker.get(colNumber) || 6;
  if (len > cur) tracker.set(colNumber, len);
}

/**
 * Adds a real native Excel Table (`ws.addTable`) with full cell colors, borders, alignments,
 * number formats, optional per-cell overrides, and styled summary footer rows directly below.
 * Returns the next available row index (including 1 empty spacer row after the block).
 */
export function addStyledExcelTable(
  ws: ExcelJS.Worksheet,
  options: StyledExcelTableOptions
): number {
  const {
    allocator,
    tableNamePrefix,
    startRow,
    startCol = 1,
    headers: rawHeaders,
    rows: rawRows,
    theme = 'TableStyleMedium2',
    headerFillArgb = EXCEL_COLORS.slate800,
    headerFontArgb = EXCEL_COLORS.white,
    stripeEvenArgb = EXCEL_COLORS.white,
    stripeOddArgb = EXCEL_COLORS.slate50,
    numFmts = [],
    alignments = [],
    styleHeaderCell,
    styleBodyCell,
    footerRows = [],
    colWidthTracker,
  } = options;

  const uniqueHeaders = ensureUniqueHeaders(rawHeaders);
  const safeRows: (string | number)[][] =
    rawRows.length > 0
      ? rawRows.map((r) =>
          uniqueHeaders.map((_, cIdx) => (r[cIdx] !== undefined ? r[cIdx] : ''))
        )
      : [uniqueHeaders.map((_, cIdx) => (cIdx === 0 ? 'ไม่มีข้อมูล' : ''))];

  const tableName = allocator.next(tableNamePrefix);
  const ref = `${colNumToLetter(startCol)}${startRow}`;

  ws.addTable({
    name: tableName,
    displayName: tableName,
    ref,
    headerRow: true,
    totalsRow: false,
    style: {
      theme,
      showRowStripes: true,
      showFirstColumn: false,
      showLastColumn: false,
    },
    columns: uniqueHeaders.map((name) => ({
      name,
      filterButton: true,
    })),
    rows: safeRows,
  });

  // Style Header Row
  const headerExcelRow = ws.getRow(startRow);
  headerExcelRow.height = 26;
  for (let c = 0; c < uniqueHeaders.length; c++) {
    const colNum = startCol + c;
    const cell = ws.getCell(startRow, colNum);
    cell.fill = solidFill(headerFillArgb);
    cell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      color: { argb: headerFontArgb },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: alignments[c] || (c === 0 ? 'left' : 'center'),
      wrapText: false,
    };
    cell.border = thinBorders(EXCEL_COLORS.slate700);
    if (styleHeaderCell) {
      styleHeaderCell(cell, c, uniqueHeaders[c]);
    }
    trackWidth(colWidthTracker, colNum, uniqueHeaders[c], 5);
  }

  // Style Body Rows
  for (let r = 0; r < safeRows.length; r++) {
    const excelRowIdx = startRow + 1 + r;
    const rowObj = ws.getRow(excelRowIdx);
    rowObj.height = 20;
    const zebraFill = r % 2 === 0 ? stripeEvenArgb : stripeOddArgb;

    for (let c = 0; c < uniqueHeaders.length; c++) {
      const colNum = startCol + c;
      const val = safeRows[r][c];
      const cell = ws.getCell(excelRowIdx, colNum);

      cell.fill = solidFill(zebraFill);
      cell.font = {
        name: 'Segoe UI',
        size: 10,
        bold: false,
        color: { argb: EXCEL_COLORS.navy900 },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          alignments[c] ||
          (typeof val === 'number' ? 'right' : c === 0 ? 'left' : 'center'),
      };
      cell.border = thinBorders(EXCEL_COLORS.borderLight);

      const fmt = numFmts[c];
      if (fmt && typeof val === 'number') {
        cell.numFmt = fmt;
      }

      if (styleBodyCell) {
        styleBodyCell(cell, r, c, val);
      }

      trackWidth(colWidthTracker, colNum, val, 3);
    }
  }

  // Style Footer Rows (directly below Excel Table so table sort/filter stays clean)
  let currentRow = startRow + 1 + safeRows.length;
  for (const footer of footerRows) {
    const fRow = ws.getRow(currentRow);
    fRow.height = 22;
    const borderArgb = footer.borderArgb || EXCEL_COLORS.borderMedium;

    for (let c = 0; c < uniqueHeaders.length; c++) {
      const colNum = startCol + c;
      const val = footer.values[c] !== undefined ? footer.values[c] : '';
      const cell = ws.getCell(currentRow, colNum);
      cell.value = val;
      cell.fill = solidFill(footer.fillArgb);
      cell.font = {
        name: 'Segoe UI',
        size: 10,
        bold: true,
        color: { argb: footer.fontArgb },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          alignments[c] ||
          (typeof val === 'number' ? 'right' : c === 0 ? 'left' : 'center'),
      };
      cell.border = {
        top: { style: footer.topBorderStyle || 'thin', color: { argb: borderArgb } },
        bottom: {
          style: footer.bottomBorderStyle || 'thin',
          color: { argb: borderArgb },
        },
        left: { style: 'thin', color: { argb: borderArgb } },
        right: { style: 'thin', color: { argb: borderArgb } },
      };
      const fmt = footer.numFmts?.[c] ?? numFmts[c];
      if (fmt && typeof val === 'number') {
        cell.numFmt = fmt;
      }
      trackWidth(colWidthTracker, colNum, val, 3);
    }
    currentRow += 1;
  }

  return currentRow;
}

export function addBackToDashboardRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  dashboardSheetName: string
): number {
  const row = ws.getRow(rowIdx);
  row.height = 24;
  const escaped = dashboardSheetName.replace(/'/g, "''");
  const cell = ws.getCell(rowIdx, 1);
  cell.value = {
    text: '← กลับหน้า Dashboard',
    hyperlink: `'${escaped}'!A1`,
    tooltip: 'คลิกเพื่อกลับไปยังหน้า Dashboard',
  };
  cell.fill = solidFill(EXCEL_COLORS.sky100);
  cell.font = {
    name: 'Segoe UI',
    size: 10,
    bold: true,
    underline: true,
    color: { argb: EXCEL_COLORS.sky700 },
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  cell.border = thinBorders(EXCEL_COLORS.sky300);
  return rowIdx + 1;
}

export function applyTrackedColumnWidths(
  ws: ExcelJS.Worksheet,
  tracker: Map<number, number>,
  minWidth = 8,
  maxWidth = 46,
  fixedWidths?: Map<number, number>
): void {
  const maxCol = Math.max(
    1,
    ...Array.from(tracker.keys()),
    ...(fixedWidths ? Array.from(fixedWidths.keys()) : [1])
  );
  for (let c = 1; c <= maxCol; c++) {
    const fixed = fixedWidths?.get(c);
    const tracked = tracker.get(c);
    const width = fixed ?? Math.min(maxWidth, Math.max(minWidth, tracked || minWidth));
    ws.getColumn(c).width = width;
  }
}

/**
 * Strips ExcelJS's invalid external relationship (`r:id` + `TargetMode="External"`)
 * from in-workbook sheet links (`<hyperlink ... location="'Sheet'!A1" .../>`)
 * so Excel, Google Sheets, and LibreOffice open internal sheet links cleanly.
 */
export async function sanitizeInternalHyperlinks(
  rawBuffer: ArrayBuffer | Uint8Array
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(rawBuffer);
  const sheetPaths = Object.keys(zip.files).filter((p) =>
    /^xl\/worksheets\/sheet\d+\.xml$/i.test(p)
  );

  for (const sheetPath of sheetPaths) {
    const file = zip.file(sheetPath);
    if (!file) continue;
    const xml = await file.async('string');
    if (!xml.includes('<hyperlink ') || !xml.includes('location="')) continue;

    const removedRIds = new Set<string>();
    const updatedXml = xml.replace(
      /<hyperlink\b([^>]*?)\/>/g,
      (fullMatch, attrs: string) => {
        if (!/\blocation="[^"]+"/.test(attrs)) return fullMatch;
        const rIdMatch = attrs.match(/\br:id="([^"]+)"/);
        if (rIdMatch) {
          removedRIds.add(rIdMatch[1]);
        }
        const cleanedAttrs = attrs.replace(/\s*\br:id="[^"]+"/, '');
        return `<hyperlink${cleanedAttrs}/>`;
      }
    );

    if (updatedXml !== xml) {
      zip.file(sheetPath, updatedXml);
    }

    if (removedRIds.size > 0) {
      const relsPath = sheetPath.replace(
        /^xl\/worksheets\/(sheet\d+\.xml)$/i,
        'xl/worksheets/_rels/$1.rels'
      );
      const relsFile = zip.file(relsPath);
      if (relsFile) {
        const relsXml = await relsFile.async('string');
        const updatedRels = relsXml.replace(
          /<Relationship\b[^>]*?\/>/g,
          (relTag) => {
            const idMatch = relTag.match(/\bId="([^"]+)"/);
            if (idMatch && removedRIds.has(idMatch[1])) {
              return '';
            }
            return relTag;
          }
        );
        if (updatedRels !== relsXml) {
          if (/<Relationship\b/.test(updatedRels)) {
            zip.file(relsPath, updatedRels);
          } else {
            zip.remove(relsPath);
          }
        }
      }
    }
  }

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function buildSanitizedWorkbookBytes(
  workbook: ExcelJS.Workbook
): Promise<Uint8Array> {
  const rawBuffer = await workbook.xlsx.writeBuffer();
  return sanitizeInternalHyperlinks(rawBuffer as ArrayBuffer);
}

export async function downloadWorkbookBuffer(
  workbook: ExcelJS.Workbook,
  filename: string
): Promise<void> {
  const cleanBytes = await buildSanitizedWorkbookBytes(workbook);
  const copy = new Uint8Array(cleanBytes.byteLength);
  copy.set(cleanBytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
