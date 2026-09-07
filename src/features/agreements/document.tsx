import { formatCurrency, formatDate, pdfCurrency, pdfText } from '@/lib/utils'
import type { Agreement } from './types'

/**
 * The agreement as a readable document.
 *
 * One renderer used by the landlord's screen, the tenant's screen and the PDF,
 * so all three say exactly the same thing — the surest way to make a signed
 * document and its copy disagree is to draw them twice.
 */
export function AgreementDocument({ agreement }: { agreement: Agreement }) {
  const t = agreement.terms

  return (
    <article className="space-y-6 text-sm leading-relaxed">
      <header className="border-b border-border pb-4 text-center">
        <h1 className="text-lg font-bold tracking-tight">RENTAL AGREEMENT</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">{agreement.reference}</p>
      </header>

      <section>
        <p>
          This agreement is made between{' '}
          <strong>{agreement.landlordBusiness || agreement.landlordName || 'the landlord'}</strong>
          {agreement.landlordName && agreement.landlordBusiness
            ? ` (represented by ${agreement.landlordName})`
            : ''}
          , referred to as the <strong>Landlord</strong>, and{' '}
          <strong>{agreement.tenantName}</strong>, referred to as the <strong>Tenant</strong>.
        </p>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">1. The premises</h2>
        <p>
          {agreement.propertyName}
          {agreement.unitLabel ? `, unit ${agreement.unitLabel}` : ''}
          {agreement.address ? `, ${agreement.address}` : ''}. Permitted use:{' '}
          {t.permittedUse.toLowerCase()}.
        </p>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">2. Term and rent</h2>
        <dl className="divide-y divide-border overflow-hidden rounded-md border border-border">
          <Row label="Monthly rent" value={formatCurrency(t.monthlyRent)} />
          <Row label="Security deposit" value={formatCurrency(t.securityDeposit)} />
          <Row label="Term begins" value={t.startDate ? formatDate(t.startDate) : '—'} />
          <Row label="Term ends" value={t.endDate ? formatDate(t.endDate) : '—'} />
          <Row label="Rent due" value={`Day ${t.dueDayOfMonth} of each month`} />
          <Row label="Notice period" value={`${t.noticePeriodDays} days`} />
          {t.lockInMonths > 0 && (
            <Row label="Lock-in period" value={`${t.lockInMonths} months`} />
          )}
          {t.escalationPercent > 0 && (
            <Row label="Annual increase" value={`${t.escalationPercent}% on renewal`} />
          )}
          <Row
            label="Electricity"
            value={t.electricityBorneBy === 'owner' ? 'Borne by the landlord' : 'Borne by the tenant'}
          />
          <Row
            label="Maintenance"
            value={t.maintenanceIncluded ? 'Included in the rent' : 'Charged separately'}
          />
        </dl>
      </section>

      {agreement.clauses.map((clause, i) => (
        <section key={i}>
          <h2 className="mb-2 font-semibold">
            {i + 3}. {clause.heading}
          </h2>
          <p className="whitespace-pre-line">{clause.body}</p>
        </section>
      ))}

      <section className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <SignatureBlock
          role="Landlord"
          name={agreement.ownerSignature.name}
          signedAt={agreement.ownerSignature.signedAt}
          expected={agreement.landlordName}
        />
        <SignatureBlock
          role="Tenant"
          name={agreement.tenantSignature.name}
          signedAt={agreement.tenantSignature.signedAt}
          expected={agreement.tenantName}
        />
      </section>

      <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
        Accepted electronically. Each party&rsquo;s typed name, the date and time of acceptance and
        the network address it was submitted from are recorded against this agreement. Stamping and
        registration, where local law requires them, remain the responsibility of the parties.
      </footer>
    </article>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}

function SignatureBlock({
  role,
  name,
  signedAt,
  expected,
}: {
  role: string
  name: string
  signedAt: string | null
  expected: string
}) {
  return (
    <div className="rounded-md border border-border p-3">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{role}</p>
      {signedAt ? (
        <>
          <p className="mt-1 font-[cursive] text-lg leading-tight">{name}</p>
          <p className="mt-1 text-xs text-muted-foreground">Signed {formatDate(signedAt)}</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-base text-muted-foreground/50">{expected || '—'}</p>
          <p className="mt-1 text-xs text-muted-foreground">Not yet signed</p>
        </>
      )}
    </div>
  )
}

/* ---------------------------------- PDF ---------------------------------- */

/**
 * The same document as a PDF, laid out by hand rather than by a table library,
 * because an agreement is prose with a table in the middle, not a spreadsheet.
 */
export async function downloadAgreementPDF(agreement: Agreement) {
  // jsPDF is fetched on the download, not with the screen: a tenant reading
  // their agreement on a phone should not wait for a PDF writer they may never
  // use. The same document is already on screen without it.
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })

  /**
   * Every string bound for the page goes through `put` or `wrap`, never
   * `doc.text` directly, so a glyph the built-in fonts cannot draw — a rupee
   * sign, most of all — cannot reach the page through a call site that forgot
   * to sanitise it. `wrap` sanitises before measuring, so line breaks are
   * computed on the text that actually gets drawn.
   */
  const put = (text: string, x: number, y: number, opts?: Parameters<typeof doc.text>[3]) =>
    doc.text(pdfText(text), x, y, opts)
  const wrap = (text: string, w: number) => doc.splitTextToSize(pdfText(text), w) as string[]

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const left = 56
  const width = pageWidth - left * 2
  let y = 64

  const room = (needed: number) => {
    if (y + needed > pageHeight - 64) {
      doc.addPage()
      y = 64
    }
  }

  const heading = (text: string, size = 11) => {
    room(30)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(size)
    doc.setTextColor(15, 23, 42)
    put(text, left, y)
    y += size + 8
  }

  const paragraph = (text: string) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(51, 65, 85)
    const lines = wrap(text, width)
    for (const line of lines) {
      room(16)
      put(line, left, y)
      y += 14
    }
    y += 6
  }

  const t = agreement.terms

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(15, 23, 42)
  put('RENTAL AGREEMENT', pageWidth / 2, y, { align: 'center' })
  y += 20
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  put(agreement.reference, pageWidth / 2, y, { align: 'center' })
  y += 28

  paragraph(
    `This agreement is made between ${
      agreement.landlordBusiness || agreement.landlordName || 'the landlord'
    }${agreement.landlordName && agreement.landlordBusiness ? ` (represented by ${agreement.landlordName})` : ''}, referred to as the Landlord, and ${agreement.tenantName}, referred to as the Tenant.`
  )

  heading('1. The premises')
  paragraph(
    `${agreement.propertyName}${agreement.unitLabel ? `, unit ${agreement.unitLabel}` : ''}${
      agreement.address ? `, ${agreement.address}` : ''
    }. Permitted use: ${t.permittedUse.toLowerCase()}.`
  )

  heading('2. Term and rent')
  const rows: [string, string][] = [
    ['Monthly rent', pdfCurrency(t.monthlyRent)],
    ['Security deposit', pdfCurrency(t.securityDeposit)],
    ['Term begins', t.startDate ? formatDate(t.startDate) : '—'],
    ['Term ends', t.endDate ? formatDate(t.endDate) : '—'],
    ['Rent due', `Day ${t.dueDayOfMonth} of each month`],
    ['Notice period', `${t.noticePeriodDays} days`],
  ]
  if (t.lockInMonths > 0) rows.push(['Lock-in period', `${t.lockInMonths} months`])
  if (t.escalationPercent > 0) rows.push(['Annual increase', `${t.escalationPercent}% on renewal`])
  rows.push([
    'Electricity',
    t.electricityBorneBy === 'owner' ? 'Borne by the landlord' : 'Borne by the tenant',
  ])
  rows.push(['Maintenance', t.maintenanceIncluded ? 'Included in the rent' : 'Charged separately'])

  doc.setFontSize(10)
  for (const [label, value] of rows) {
    room(18)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(100, 116, 139)
    put(label, left, y)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    put(value, left + width, y, { align: 'right' })
    y += 16
  }
  y += 10

  agreement.clauses.forEach((clause, i) => {
    heading(`${i + 3}. ${clause.heading}`)
    paragraph(clause.body)
  })

  // Signatures, kept together on one page rather than split across a break.
  room(120)
  y += 10
  doc.setDrawColor(226, 232, 240)
  doc.line(left, y, left + width, y)
  y += 24

  const signature = (x: number, role: string, name: string, at: string | null, expected: string) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    put(role.toUpperCase(), x, y)
    doc.setFontSize(13)
    doc.setTextColor(at ? 15 : 148, at ? 23 : 163, at ? 42 : 184)
    doc.setFont('helvetica', at ? 'bolditalic' : 'normal')
    put(name || expected || '—', x, y + 20)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    put(at ? `Signed ${formatDate(at)}` : 'Not yet signed', x, y + 36)
  }

  signature(
    left,
    'Landlord',
    agreement.ownerSignature.name,
    agreement.ownerSignature.signedAt,
    agreement.landlordName
  )
  signature(
    left + width / 2,
    'Tenant',
    agreement.tenantSignature.name,
    agreement.tenantSignature.signedAt,
    agreement.tenantName
  )
  y += 60

  room(50)
  doc.setFontSize(7.5)
  doc.setTextColor(148, 163, 184)
  const note = wrap(
    'Accepted electronically. Each party’s typed name, the date and time of acceptance and the network address it was submitted from are recorded against this agreement. Stamping and registration, where local law requires them, remain the responsibility of the parties.',
    width
  )
  for (const line of note) {
    put(line, left, y)
    y += 10
  }

  doc.save(`${agreement.reference}-${agreement.tenantName.replace(/\s+/g, '-')}.pdf`)
}
