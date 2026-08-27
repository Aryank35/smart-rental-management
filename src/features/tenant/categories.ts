import {
  ArrowDownLeft,
  Bell,
  CalendarClock,
  Download,
  Droplets,
  MessageSquareWarning,
  Receipt,
  ReceiptText,
  ShieldCheck,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

/**
 * What each box on the tenant's dashboard *is*, expressed visually.
 *
 * Every box belongs to a category, and the category decides its colour, its
 * icon and the accent that sweeps across it as the page settles. The point is
 * that the tenant learns the palette without being taught it: money owed is
 * always red, money paid is always green, electricity is always amber — so
 * after a week they can read the dashboard at a glance rather than reading
 * every label.
 *
 * Class names are written out in full rather than composed from fragments,
 * because Tailwind only keeps the classes it can see in the source.
 */

export type TenantCategory =
  | 'rent'
  | 'electricity'
  | 'water'
  | 'dues'
  | 'deposit'
  | 'upcoming'
  | 'notice'
  | 'paid'
  | 'complaint'
  | 'document'

export interface CategoryStyle {
  /** Plain-language name of the category, for screen readers. */
  label: string
  icon: LucideIcon
  /** The rounded icon square. */
  chip: string
  /** The solid accent — the bar that sweeps in along the top of a card. */
  bar: string
  /** A faint wash behind the card, so the colour reads even without the bar. */
  wash: string
  /** Border colour once the card is hovered or focused. */
  hoverBorder: string
  /** For the figure itself, when the category is worth colouring. */
  text: string
}

export const categoryStyles: Record<TenantCategory, CategoryStyle> = {
  rent: {
    label: 'Rent',
    icon: Wallet,
    chip: 'bg-primary/10 text-primary',
    bar: 'bg-primary',
    wash: 'from-primary/[0.07]',
    hoverBorder: 'hover:border-primary/40',
    text: 'text-primary',
  },
  electricity: {
    label: 'Electricity',
    icon: ReceiptText,
    chip: 'bg-warning/10 text-warning',
    bar: 'bg-warning',
    wash: 'from-warning/[0.07]',
    hoverBorder: 'hover:border-warning/40',
    text: 'text-warning',
  },
  water: {
    label: 'Water',
    icon: Droplets,
    chip: 'bg-info/10 text-info',
    bar: 'bg-info',
    wash: 'from-info/[0.07]',
    hoverBorder: 'hover:border-info/40',
    text: 'text-info',
  },
  dues: {
    label: 'Outstanding dues',
    icon: TriangleAlert,
    chip: 'bg-destructive/10 text-destructive',
    bar: 'bg-destructive',
    wash: 'from-destructive/[0.07]',
    hoverBorder: 'hover:border-destructive/40',
    text: 'text-destructive',
  },
  deposit: {
    label: 'Security deposit',
    icon: ShieldCheck,
    chip: 'bg-success/10 text-success',
    bar: 'bg-success',
    wash: 'from-success/[0.07]',
    hoverBorder: 'hover:border-success/40',
    text: 'text-success',
  },
  upcoming: {
    label: 'Upcoming payments',
    icon: CalendarClock,
    chip: 'bg-warning/10 text-warning',
    bar: 'bg-warning',
    wash: 'from-warning/[0.07]',
    hoverBorder: 'hover:border-warning/40',
    text: 'text-warning',
  },
  notice: {
    label: 'Notices',
    icon: Bell,
    chip: 'bg-info/10 text-info',
    bar: 'bg-info',
    wash: 'from-info/[0.07]',
    hoverBorder: 'hover:border-info/40',
    text: 'text-info',
  },
  paid: {
    label: 'Payments made',
    icon: ArrowDownLeft,
    chip: 'bg-success/10 text-success',
    bar: 'bg-success',
    wash: 'from-success/[0.07]',
    hoverBorder: 'hover:border-success/40',
    text: 'text-success',
  },
  complaint: {
    label: 'Complaints',
    icon: MessageSquareWarning,
    chip: 'bg-info/10 text-info',
    bar: 'bg-info',
    wash: 'from-info/[0.07]',
    hoverBorder: 'hover:border-info/40',
    text: 'text-info',
  },
  document: {
    label: 'Documents',
    icon: Download,
    chip: 'bg-success/10 text-success',
    bar: 'bg-success',
    wash: 'from-success/[0.07]',
    hoverBorder: 'hover:border-success/40',
    text: 'text-success',
  },
}

/** Falls back to the rent palette rather than rendering an uncoloured box. */
export const styleOf = (category: TenantCategory) => categoryStyles[category] ?? categoryStyles.rent

/** The bills category icon, used where a generic receipt is wanted. */
export const receiptIcon = Receipt
