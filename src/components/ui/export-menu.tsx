import { Download, FileSpreadsheet, FileText, Sheet, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/hooks/use-toast'
import {
  exportCSV,
  exportPDF,
  exportToGoogleSheets,
  exportXLSX,
  type ExportColumn,
  type ExportMeta,
} from '@/lib/export'

interface ExportMenuProps<T> {
  /** What is being exported — usually the filtered rows, not the whole set. */
  rows: T[]
  columns: ExportColumn<T>[]
  meta: ExportMeta
  size?: 'sm' | 'default'
  variant?: 'outline' | 'ghost' | 'secondary'
  label?: string
}

/**
 * The same four ways out of every table in the app.
 *
 * It exports what is on screen — the rows after filtering and searching — because
 * that is what someone means when they hit export while looking at a filtered
 * list. The row count is on the button so there is never any doubt about it.
 */
export function ExportMenu<T>({
  rows,
  columns,
  meta,
  size = 'sm',
  variant = 'outline',
  label = 'Export',
}: ExportMenuProps<T>) {
  const empty = rows.length === 0

  // Awaited, because the Excel and PDF writers are fetched on the tap: without
  // it the success toast would fire before the file existed, and a failure to
  // build one would escape the catch entirely.
  const run = async (fn: () => void | Promise<void>, format: string) => {
    if (empty) return
    try {
      await fn()
      toast.success(`${rows.length} row${rows.length === 1 ? '' : 's'} exported as ${format}.`)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'The file could not be generated.',
        'Export failed'
      )
    }
  }

  const toSheets = async () => {
    if (empty) return
    const result = await exportToGoogleSheets(meta, columns, rows)
    if (result === 'copied') {
      toast.success(
        'A blank Google Sheet is opening — press Ctrl+V (⌘V) to paste the rows in.',
        'Copied for Google Sheets'
      )
    } else {
      toast.success(
        'Your browser blocked the clipboard, so a CSV was downloaded instead — import it from Google Sheets via File → Import.',
        'CSV downloaded'
      )
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size={size} variant={variant} disabled={empty}>
          <Download /> {label}
          {!empty && <span className="text-xs text-muted-foreground">({rows.length})</span>}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Export {rows.length} rows</DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => run(() => exportXLSX(meta, columns, rows), 'Excel')}>
          <FileSpreadsheet /> Excel workbook
          <span className="ml-auto text-xs text-muted-foreground">.xlsx</span>
        </DropdownMenuItem>

        <DropdownMenuItem onClick={toSheets}>
          <Sheet /> Google Sheets
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => run(() => exportCSV(meta, columns, rows), 'CSV')}>
          <Table2 /> CSV
          <span className="ml-auto text-xs text-muted-foreground">.csv</span>
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => run(() => exportPDF(meta, columns, rows), 'PDF')}>
          <FileText /> PDF document
          <span className="ml-auto text-xs text-muted-foreground">.pdf</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
