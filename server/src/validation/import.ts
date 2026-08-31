import { z } from 'zod'

export const IMPORT_KINDS = ['properties', 'units', 'tenants'] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

/**
 * A parsed spreadsheet, as rows of strings.
 *
 * The CSV is parsed in the browser so the preview is instant and no file ever
 * has to be uploaded; the server still judges every row itself, because a
 * client is never the authority on what may be written.
 */
export const importSchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  rows: z
    .array(z.record(z.string(), z.union([z.string(), z.number(), z.null()])))
    .min(1, 'The file has no rows')
    .max(2000, 'Import at most 2000 rows at a time'),
})
