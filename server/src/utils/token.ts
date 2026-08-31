import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

export type TokenRole = 'tenant' | 'admin' | 'superadmin'

export interface JwtPayload {
  sub: string
  role: TokenRole
  /** Organization the user belongs to. Present on all tokens post-multi-org. */
  org?: string
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions)
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.jwtSecret) as JwtPayload
}
