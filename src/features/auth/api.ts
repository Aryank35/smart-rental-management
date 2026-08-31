import { api } from '@/lib/api-client'
import type { AuthSession, Entitlements, User } from './types'
import type { LoginInput, ProfileSetupInput, RegisterInput } from './schemas'

/** Auth API calls against the TenantFlow backend (MongoDB-backed). */

export function login(input: LoginInput): Promise<AuthSession> {
  return api.post<AuthSession>(
    '/auth/login',
    { identifier: input.identifier, password: input.password },
    { auth: false }
  )
}

export function register(input: RegisterInput): Promise<AuthSession> {
  return api.post<AuthSession>(
    '/auth/register',
    {
      name: input.name,
      orgName: input.orgName,
      email: input.email,
      phone: input.phone,
      password: input.password,
    },
    { auth: false }
  )
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.put('/auth/password', { currentPassword, newPassword })
}

export async function requestPasswordReset(email: string): Promise<void> {
  await api.post('/auth/forgot-password', { email }, { auth: false })
}

export async function completeProfile(
  input: ProfileSetupInput,
  avatarUrl?: string
): Promise<User> {
  const { user } = await api.put<{ user: User }>('/auth/profile', { ...input, avatarUrl })
  return user
}

/** Update your own login details (name, email, phone). */
export async function updateAccount(input: {
  name: string
  email: string
  phone: string
}): Promise<User> {
  const { user } = await api.put<{ user: User }>('/auth/account', input)
  return user
}

export async function getMe(): Promise<{ user: User; entitlements: Entitlements | null }> {
  return api.get<{ user: User; entitlements: Entitlements | null }>('/auth/me')
}

/** Re-read what the plan allows, without disturbing the rest of the session. */
export async function getEntitlements(): Promise<Entitlements | null> {
  const { entitlements } = await api.get<{ entitlements: Entitlements | null }>(
    '/auth/entitlements'
  )
  return entitlements
}
