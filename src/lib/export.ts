/*
 * The spreadsheet and PDF writers are imported where they are used, not here.
 * Between them xlsx-js-style, jsPDF and its table plugin are over a megabyte
 * of JavaScript that exists to build a file the user has not asked for yet, and
 * at the top of this module every one of them lands in the bundle a phone has
 * to download before it can show a rent figure. Loaded on the tap instead, they
 * cost a few hundred milliseconds once, to the one person in ten who exports.
 */

/**
 * One description of a table, four ways out of it.
 *
 * Every exportable screen declares its columns once; CSV, Excel, PDF and the
 * Google Sheets hand-off all render from that same declaration. The alternative
 * — each screen formatting its own download — is how exports quietly drift out
 * of step with the table they claim to represent.
 */

export interface ExportColumn<T> {
  /** Header text, used verbatim in every format. */
  header: string
  /** Pull the cell value out of a row. Return a primitive, not a React node. */
  value: (row: T) => string | number | null | undefined
  /** Right-align and treat as a number in Excel. */
  numeric?: boolean
  /** Column width in characters, for Excel and PDF. */
  width?: number
}

export interface ExportMeta {
  /** Base filename, without an extension. */
  filename: string
  /** Shown as the PDF heading and the Excel sheet name. */
  title: string
  /** A line under the title — filters applied, date range, totals. */
  subtitle?: string
}

const cell = <T>(row: T, column: ExportColumn<T>) => {
  const raw = column.value(row)
  return raw === null || raw === undefined ? '' : raw
}

/* ---------------------------------- CSV ---------------------------------- */

/** RFC-4180 quoting: wrap in quotes and double any quote inside. */
function csvEscape(value: string | number) {
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCSV<T>(columns: ExportColumn<T>[], rows: T[]) {
  const head = columns.map((c) => csvEscape(c.header)).join(',')
  const body = rows.map((row) => columns.map((c) => csvEscape(cell(row, c))).join(','))
  return [head, ...body].join('\r\n')
}

/** Tab-separated — what Google Sheets and Excel accept from the clipboard. */
export function toTSV<T>(columns: ExportColumn<T>[], rows: T[]) {
  const clean = (v: string | number) => String(v).replace(/[\t\n\r]/g, ' ')
  return [
    columns.map((c) => clean(c.header)).join('\t'),
    ...rows.map((row) => columns.map((c) => clean(cell(row, c))).join('\t')),
  ].join('\n')
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoking immediately can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportCSV<T>(meta: ExportMeta, columns: ExportColumn<T>[], rows: T[]) {
  // The BOM is what makes Excel read UTF-8 rather than the system codepage —
  // without it, every ₹ in the file arrives as mojibake.
  const blob = new Blob(['﻿' + toCSV(columns, rows)], {
    type: 'text/csv;charset=utf-8;',
  })
  download(blob, `${meta.filename}.csv`)
}

/* --------------------------------- Excel --------------------------------- */

export async function exportXLSX<T>(meta: ExportMeta, columns: ExportColumn<T>[], rows: T[]) {
  const { utils, write } = await import('xlsx-js-style')

  const header = columns.map((c) => c.header)
  const body = rows.map((row) =>
    columns.map((c) => {
      const raw = cell(row, c)
      if (!c.numeric) return String(raw)
      const n = Number(String(raw).replace(/[^0-9.-]/g, ''))
      return Number.isFinite(n) ? n : String(raw)
    })
  )

  const sheet = utils.aoa_to_sheet([header, ...body])

  // Style the header row and freeze it, so a long export stays readable.
  header.forEach((_, i) => {
    const ref = utils.encode_cell({ r: 0, c: i })
    const target = sheet[ref] as { s?: unknown } | undefined
    if (!target) return
    target.s = {
      font: { bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '2563EB' } },
      alignment: { vertical: 'center' },
    }
  })
  sheet['!cols'] = columns.map((c) => ({
    wch: c.width ?? Math.max(12, Math.min(40, c.header.length + 6)),
  }))
  sheet['!freeze'] = { xSplit: 0, ySplit: 1 }

  const book = utils.book_new()
  // Excel refuses sheet names over 31 chars or containing []:*?/\
  const sheetName = meta.title.replace(/[[\]:*?/\\]/g, '').slice(0, 31) || 'Sheet1'
  utils.book_append_sheet(book, sheet, sheetName)

  const out = write(book, { bookType: 'xlsx', type: 'array' })
  download(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `${meta.filename}.xlsx`
  )
}

/* ---------------------------------- PDF ---------------------------------- */

export async function exportPDF<T>(meta: ExportMeta, columns: ExportColumn<T>[], rows: T[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  // Landscape once a table is wide enough that portrait would crush it.
  const landscape = columns.length > 5
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt' })
  const width = doc.internal.pageSize.getWidth()

  doc.setFontSize(16)
  doc.setTextColor(15, 23, 42)
  doc.text(meta.title, 40, 44)

  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  const stamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  if (meta.subtitle) doc.text(meta.subtitle, 40, 60)
  doc.text(`${rows.length} rows · exported ${stamp}`, 40, meta.subtitle ? 74 : 60)

  autoTable(doc, {
    startY: meta.subtitle ? 88 : 74,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) => columns.map((c) => String(cell(row, c)))),
    styles: { fontSize: 8, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: Object.fromEntries(
      columns.map((c, i) => [i, { halign: c.numeric ? 'right' : 'left' }])
    ),
    margin: { left: 40, right: 40 },
    didDrawPage: () => {
      const page = doc.getNumberOfPages()
      doc.setFontSize(8)
      doc.setTextColor(148, 163, 184)
      doc.text(`Page ${page}`, width - 40, doc.internal.pageSize.getHeight() - 20, {
        align: 'right',
      })
    },
  })

  doc.save(`${meta.filename}.pdf`)
}

/* ----------------------------- Google Sheets ----------------------------- */

export type SheetsResult = 'copied' | 'downloaded'

/**
 * Hand the data to Google Sheets.
 *
 * There is no Google account connected to this app, so this does not push rows
 * through the Sheets API — it copies the table as TSV and opens a blank sheet,
 * where a single paste lands it in the right cells. If Google OAuth is ever
 * configured, this is the one function that would change.
 *
 * Returns what actually happened: clipboard access is blocked on insecure
 * origins and by some browser settings, and the caller needs to say so rather
 * than claim a copy that never occurred.
 */
export async function exportToGoogleSheets<T>(
  meta: ExportMeta,
  columns: ExportColumn<T>[],
  rows: T[]
): Promise<SheetsResult> {
  const tsv = toTSV(columns, rows)
  try {
    await navigator.clipboard.writeText(tsv)
    window.open('https://sheets.new', '_blank', 'noopener,noreferrer')
    return 'copied'
  } catch {
    // Fall back to a file Google Sheets can import directly.
    exportCSV(meta, columns, rows)
    return 'downloaded'
  }
}

/* -------------------------------- helpers -------------------------------- */

/** A filename-safe slug with today's date appended. */
export function exportFilename(base: string) {
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${slug}-${new Date().toISOString().slice(0, 10)}`
}

/** Plain number for spreadsheets — no symbol, no separators, no rounding loss. */
export function numeric(value: number | null | undefined) {
  return value === null || value === undefined ? '' : value
}

/** ISO date, which every spreadsheet parses without guessing a locale. */
export function isoDate(value: string | Date | null | undefined) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
