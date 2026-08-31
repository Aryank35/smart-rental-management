import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AuthSession, Entitlements, User } from '@/features/auth/types'

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  /**
   * What this account's plan allows. Persisted with the session so the very
   * first render already knows which parts of the app to show — a nav item
   * that appears and then vanishes reads as a bug, not as a paywall.
   */
  entitlements: Entitlements | null
  setSession: (session: AuthSession) => void
  setUser: (user: User) => void
  setEntitlements: (entitlements: Entitlements | null) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      entitlements: null,
      setSession: ({ user, token, entitlements }) =>
        set({ user, token, entitlements: entitlements ?? null, isAuthenticated: true }),
      setUser: (user) => set({ user }),
      setEntitlements: (entitlements) => set({ entitlements }),
      logout: () =>
        set({ user: null, token: null, entitlements: null, isAuthenticated: false }),
    }),
    {
      name: 'tenantflow-auth',
      partialize: (s) => ({
        user: s.user,
        token: s.token,
        entitlements: s.entitlements,
        isAuthenticated: s.isAuthenticated,
      }),
    }
  )
)

/** Default landing route for a given role. */
export function homePathForRole(role: User['role']) {
  if (role === 'superadmin') return '/platform'
  return role === 'admin' ? '/admin' : '/app'
}
