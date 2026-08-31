import type { NextFunction, Request, Response } from 'express'
import { User } from '../models/User.js'
import { HttpError } from '../utils/http.js'
import { verifyToken, type JwtPayload, type TokenRole } from '../utils/token.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: JwtPayload
    }
  }
}

/**
 * Requires a valid `Authorization: Bearer <token>` header.
 *
 * The account is confirmed to still exist on every request. A signed token
 * outlives the row it was issued for — and since a workspace can now be
 * deleted outright, without this check a deleted owner would keep a working
 * session, pointing at an organization that is no longer there.
 *
 * Only *missing* accounts are rejected. An offboarded tenant is marked
 * inactive rather than deleted and keeps read access to their own history,
 * which is deliberate.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Authentication required.'))
  }

  let payload: JwtPayload
  try {
    payload = verifyToken(header.slice(7))
  } catch {
    return next(new HttpError(401, 'Session expired or invalid. Please sign in again.'))
  }

  // Express 4 does not catch a rejected promise from middleware, so the async
  // work is kept inside and every outcome — including failure — is handed to
  // next() explicitly. Throwing out of an async middleware here would take the
  // whole process down rather than returning a 401.
  User.exists({ _id: payload.sub })
    .then((exists) => {
      if (!exists) {
        return next(new HttpError(401, 'This account no longer exists. Please sign in again.'))
      }
      req.auth = payload
      next()
    })
    .catch(next)
}

/** Requires the authenticated user to hold one of the given roles. */
export function requireRole(...roles: TokenRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      throw new HttpError(403, 'You do not have access to this resource.')
    }
    next()
  }
}
