/**
 * Compare labels the way people read them: "2" before "10", "A-2" before
 * "A-10". Unit numbers and meter serials are mostly numeric, so a plain string
 * sort puts "10" ahead of "2" and looks broken.
 */
export function compareNatural(a: string, b: string): number {
  return (a ?? '').localeCompare(b ?? '', undefined, { numeric: true, sensitivity: 'base' })
}

/** Sort a copy of `items` by a natural-ordered key. */
export function sortNaturally<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareNatural(key(a), key(b)))
}
