/**
 * A CSV reader that survives real spreadsheets.
 *
 * Exports from Excel and Google Sheets carry quoted fields with commas and
 * newlines inside them, doubled quotes, a UTF-8 BOM and CRLF endings — a
 * `split(',')` mangles all five. This is small enough to read in one sitting
 * and handles each of them, which is why there is no dependency here.
 */
export function parseCSV(input: string): string[][] {
  // Strip the BOM Excel writes, or the first header arrives as "﻿Name".
  const text = input.replace(/^﻿/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]

    if (quoted) {
      if (char === '"') {
        // A doubled quote inside a quoted field is one literal quote.
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      // Treat CRLF as one break rather than two.
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }

  // Whatever is left when the string ends is the final field.
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // Drop trailing blank lines, which every spreadsheet leaves behind.
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

/**
 * Turn a sheet into objects keyed by the columns asked for.
 *
 * Headers are matched loosely — case, spaces and underscores are ignored — so
 * "Property Name", "property_name" and "propertyname" all find the same field
 * and nobody has to retype a header row to satisfy a parser.
 */
export function rowsToObjects(
  table: string[][],
  columns: { key: string; label: string }[]
): { rows: Record<string, string>[]; matched: string[]; missing: string[] } {
  if (table.length === 0) return { rows: [], matched: [], missing: columns.map((c) => c.key) }

  const normalise = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
  const header = table[0].map(normalise)

  const index = new Map<string, number>()
  for (const column of columns) {
    const wanted = normalise(column.key)
    const alt = normalise(column.label.split('(')[0])
    const at = header.findIndex((h) => h === wanted || h === alt)
    if (at >= 0) index.set(column.key, at)
  }

  const rows = table.slice(1).map((cells) => {
    const out: Record<string, string> = {}
    for (const [key, at] of index) out[key] = (cells[at] ?? '').trim()
    return out
  })

  return {
    rows,
    matched: [...index.keys()],
    missing: columns.filter((c) => !index.has(c.key)).map((c) => c.key),
  }
}

/** A blank sheet with the right headers, for someone starting from nothing. */
export function templateCSV(columns: { key: string; label: string }[]) {
  return columns.map((c) => c.key).join(',') + '\r\n'
}
