import { Router } from 'express'
import {
  listNotifications,
  markNotificationsRead,
} from '../controllers/notification.controller.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../utils/http.js'

/** Shared by both portals — the feed adapts to the signed-in user's role. */
export const notificationRouter = Router()

notificationRouter.use(requireAuth)
notificationRouter.get('/', asyncHandler(listNotifications))
notificationRouter.post('/read', asyncHandler(markNotificationsRead))
