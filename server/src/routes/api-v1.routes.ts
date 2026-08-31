import { Router } from 'express'
import {
  apiBills,
  apiIndex,
  apiProperties,
  apiSummary,
  apiTenants,
  apiUnits,
  requireApiKey,
} from '../controllers/api.controller.js'
import { asyncHandler } from '../utils/http.js'

/**
 * The public, read-only API a customer's own systems talk to.
 *
 * Authenticated by an API key rather than a session, and deliberately read-only
 * — an integration that can only read cannot corrupt a landlord's ledger while
 * nobody is watching.
 */
export const apiV1Router = Router()

apiV1Router.use(requireApiKey)

apiV1Router.get('/', asyncHandler(apiIndex))
apiV1Router.get('/properties', asyncHandler(apiProperties))
apiV1Router.get('/units', asyncHandler(apiUnits))
apiV1Router.get('/tenants', asyncHandler(apiTenants))
apiV1Router.get('/bills', asyncHandler(apiBills))
apiV1Router.get('/summary', asyncHandler(apiSummary))
