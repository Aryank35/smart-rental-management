import bcrypt from 'bcryptjs'
import type { Request, Response } from 'express'
import { User, toPublicUser, type UserDoc } from '../models/User.js'
import { Organization } from '../models/Organization.js'
import { Plan, planBasePrice } from '../models/Plan.js'
import { Subscription, advancePeriod } from '../models/Subscription.js'
import { getPlatformSettings } from '../models/PlatformSettings.js'
import { getEntitlements } from '../services/entitlements.js'
import { HttpError } from '../utils/http.js'
import { signToken } from '../utils/token.js'
import {
  accountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
} from '../validation/auth.js'

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const normalizePhone = (v: string) => v.replace(/^(\+91|0)/, '').replace(/\s|-/g, '')

/**
 * A session, plus what the account is entitled to.
 *
 * Entitlements ride along with the session rather than being fetched after it,
 * so the app never renders a navigation item the customer has not paid for and
 * then takes it away a moment later.
 */
async function sessionResponse(user: UserDoc) {
  const token = signToken({
    sub: user._id.toString(),
    role: user.role,
    org: user.org ? user.org.toString() : undefined,
  })
  const entitlements = user.org ? await getEntitlements(user.org, { withUsage: true }) : null
  return { token, user: toPublicUser(user), entitlements }
}

/**
 * Public registration creates a LANDLORD account: a new admin user plus the
 * organization they own. Tenants do not self-register — an admin creates them
 * (see admin.controller.createTenant).
 */
export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body)

  // Who may open an account is a business decision, held in platform settings.
  // On an invite-only platform the super admin creates every owner login.
  const settings = await getPlatformSettings()
  if (settings.signupMode === 'invite-only') {
    throw new HttpError(
      403,
      'TenantFlow accounts are set up by our team. Get in touch and we will have your workspace ready.'
    )
  }

  const existing = await User.findOne({
    $or: [{ email: input.email }, { phone: input.phone }],
  })
  if (existing) {
    throw new HttpError(409, 'An account with this email or phone already exists.')
  }

  const passwordHash = await bcrypt.hash(input.password, 10)

  // Create the admin first (org needs an owner), then the org, then link back.
  const user = await User.create({
    name: input.name,
    email: input.email,
    phone: input.phone,
    passwordHash,
    role: 'admin',
    profileComplete: true,
  })

  const org = await Organization.create({
    name: input.orgName,
    owner: user._id,
    ownerContact: { name: input.name, email: input.email, phone: input.phone },
  })
  user.org = org._id
  await user.save()

  // Self-serve signups land on the default plan, on a trial when one is set.
  const plan =
    (settings.defaultPlan ? await Plan.findById(settings.defaultPlan) : null) ??
    (await Plan.findOne({ isDefault: true })) ??
    (await Plan.findOne({ status: 'active', isPublic: true }).sort({ sortOrder: 1 }))

  if (plan) {
    const trialDays =
      settings.signupMode === 'trial' ? (plan.trialDays ?? settings.defaultTrialDays ?? 14) : 0
    const now = new Date()
    await Subscription.create({
      org: org._id,
      plan: plan._id,
      status: trialDays > 0 ? 'trialing' : 'active',
      billingCycle: 'monthly',
      currency: plan.currency ?? 'INR',
      basePrice: planBasePrice(plan, 'monthly', 0),
      startedAt: now,
      trialEndsAt: trialDays > 0 ? new Date(now.getTime() + trialDays * 86_400_000) : null,
      currentPeriodStart: now,
      currentPeriodEnd: advancePeriod(now, 'monthly'),
    })
  }

  res.status(201).json(await sessionResponse(user))
}

export async function login(req: Request, res: Response) {
  const { identifier, password } = loginSchema.parse(req.body)

  const query = emailRegex.test(identifier)
    ? { email: identifier.toLowerCase() }
    : { phone: normalizePhone(identifier) }

  const user = await User.findOne(query).select('+passwordHash')
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid credentials. Please check and try again.')
  }
  res.json(await sessionResponse(user))
}

export async function forgotPassword(req: Request, res: Response) {
  forgotPasswordSchema.parse(req.body)
  // Always succeed — don't disclose whether the email exists.
  // A real implementation would email a signed reset link here.
  res.json({ ok: true })
}

export async function me(req: Request, res: Response) {
  const user = await User.findById(req.auth!.sub)
  if (!user) throw new HttpError(404, 'User not found.')
  const entitlements = user.org ? await getEntitlements(user.org, { withUsage: true }) : null
  res.json({ user: toPublicUser(user), entitlements })
}

/** What this account can do right now — polled by the app to stay in step. */
export async function entitlements(req: Request, res: Response) {
  if (!req.auth?.org) {
    res.json({ entitlements: null })
    return
  }
  res.json({ entitlements: await getEntitlements(req.auth.org, { withUsage: true }) })
}

/** Edit your own account: name, email and phone — all changeable after signup. */
export async function updateAccount(req: Request, res: Response) {
  const input = accountSchema.parse(req.body)
  const user = await User.findById(req.auth!.sub)
  if (!user) throw new HttpError(404, 'User not found.')

  if (input.email !== user.email) {
    const taken = await User.findOne({ email: input.email, _id: { $ne: user._id } })
    if (taken) throw new HttpError(409, 'Another account already uses that email.')
    user.email = input.email
  }
  if (input.phone !== user.phone) {
    const taken = await User.findOne({ phone: input.phone, _id: { $ne: user._id } })
    if (taken) throw new HttpError(409, 'Another account already uses that phone number.')
    user.phone = input.phone
  }
  user.name = input.name
  await user.save()

  res.json({ user: toPublicUser(user) })
}

export async function updateProfile(req: Request, res: Response) {
  const input = profileSchema.parse(req.body)
  const user = await User.findById(req.auth!.sub)
  if (!user) throw new HttpError(404, 'User not found.')

  user.occupation = input.occupation
  user.avatarUrl = input.avatarUrl
  user.emergencyContact = {
    name: input.emergencyName,
    phone: input.emergencyPhone,
    relation: input.emergencyRelation,
  }
  user.profileComplete = true
  await user.save()

  res.json({ user: toPublicUser(user) })
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body)
  const user = await User.findById(req.auth!.sub).select('+passwordHash')
  if (!user) throw new HttpError(404, 'User not found.')

  const ok = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!ok) throw new HttpError(400, 'Your current password is incorrect.')

  user.passwordHash = await bcrypt.hash(newPassword, 10)
  await user.save()
  res.json({ ok: true })
}
