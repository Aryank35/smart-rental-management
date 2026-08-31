export type UserRole = 'tenant' | 'admin' | 'superadmin'

/** What the signed-in account's organization is allowed to do. */
export interface Entitlements {
  orgId: string
  planId: string | null
  planName: string
  planSlug: string
  status: string
  /** False when the workspace is suspended, lapsed or out of trial. */
  active: boolean
  features: string[]
  limits: Record<string, number>
  usage: Record<string, number>
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  billingCycle: string
  price: number
  currency: string
  lockReason: string | null
  /** Present only when the plan includes WHITE_LABEL; null otherwise. */
  branding: {
    displayName: string
    logoUrl: string
    primaryColor: string
    accentColor: string
    supportNote: string
  } | null
}

export interface EmergencyContact {
  name: string
  phone: string
  relation?: string
}

export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: UserRole
  /** Organization the user belongs to (admin owns it; tenant is a member). */
  orgId?: string
  status?: 'active' | 'inactive'
  avatarUrl?: string
  occupation?: string
  emergencyContact?: EmergencyContact
  /** Whether the post-registration profile setup step is complete. */
  profileComplete: boolean
}

export interface AuthSession {
  user: User
  token: string
  /** Null for the super admin, who belongs to no organization. */
  entitlements: Entitlements | null
}
