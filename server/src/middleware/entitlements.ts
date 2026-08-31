import type { NextFunction, Request, Response } from 'express'
import { getEntitlements } from '../services/entitlements.js'
import { HttpError } from '../utils/http.js'

/**
 * Gate a group of routes on the workspace's plan.
 *
 * The client already hides what it cannot use; this is what makes that a rule
 * rather than a suggestion. It answers 402 rather than 403 so the difference
 * between "you may not" and "you have not paid for this" survives to the UI.
 */
export function requireFeature(feature: string) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const org = req.auth?.org
      if (!org) throw new HttpError(401, 'No organization on this session.')

      const entitlements = await getEntitlements(org)
      if (!entitlements.active) {
        throw new HttpError(402, entitlements.lockReason ?? 'This workspace is not active.')
      }
      if (!entitlements.features.includes(feature)) {
        throw new HttpError(402, 'That part of TenantFlow is not included in your plan.')
      }
      next()
    } catch (err) {
      next(err)
    }
  }
}

/**
 * Block every write while a workspace is suspended or lapsed, but let reads
 * through — an owner who has fallen behind should still be able to see their
 * own data while they sort it out.
 */
export function requireActiveWorkspace() {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (req.method === 'GET' || !req.auth?.org) return next()
      const entitlements = await getEntitlements(req.auth.org)
      if (!entitlements.active) {
        throw new HttpError(402, entitlements.lockReason ?? 'This workspace is not active.')
      }
      next()
    } catch (err) {
      next(err)
    }
  }
}
