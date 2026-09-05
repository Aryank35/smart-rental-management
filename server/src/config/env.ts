import dotenv from 'dotenv'

dotenv.config()

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

/** Placeholder secret — fine for local dev, refused in production (see below). */
const DEV_JWT_SECRET = 'dev-insecure-secret-change-me'

const isProd = process.env.NODE_ENV === 'production'
const jwtSecret = required('JWT_SECRET', DEV_JWT_SECRET)

// A deploy that silently falls back to the dev secret would let anyone forge
// tokens, so fail fast at boot instead of serving with it.
if (isProd && jwtSecret === DEV_JWT_SECRET) {
  throw new Error(
    'JWT_SECRET must be set to a long random value in production. Generate one with:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
  )
}

export const env = {
  mongoUri: required('MONGODB_URI', 'mongodb://127.0.0.1:27017/tenantflow'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  port: Number(process.env.PORT ?? 4000),
  /** Allowed CORS origins — comma-separated, e.g. "http://localhost:5173,https://app.vercel.app". */
  clientUrls: (process.env.CLIENT_URL ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  /** Allow any *.vercel.app origin (handy for Vercel preview deployments). */
  allowVercelPreviews: process.env.ALLOW_VERCEL_PREVIEWS === 'true',
  isProd,
  /**
   * Optional comma-separated DNS servers (e.g. "8.8.8.8,1.1.1.1").
   * Fixes `querySrv ECONNREFUSED` on routers/ISPs whose DNS refuses Node's
   * SRV lookups for mongodb+srv:// URIs.
   */
  dnsServers: (process.env.DNS_SERVERS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
}
