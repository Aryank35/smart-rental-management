import { Router } from 'express'
import { createLead, getLanding } from '../controllers/public.controller.js'
import { asyncHandler } from '../utils/http.js'

/** Unauthenticated — everything the marketing site reads and writes. */
export const publicRouter = Router()

publicRouter.get('/landing', asyncHandler(getLanding))
publicRouter.post('/leads', asyncHandler(createLead))
