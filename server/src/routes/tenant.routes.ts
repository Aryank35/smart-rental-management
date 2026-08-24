import { Router } from 'express'
import {
  createComplaint,
  downloadDocument,
  getCollections,
  getComplaints,
  getDashboard,
  getDocuments,
  getNotices,
  getOutstandingBills,
  getPaymentHistory,
  getRentDetails,
  getRentHistory,
  getUtilityBills,
  markNoticeRead,
  payBills,
  uploadOwnDocument,
} from '../controllers/tenant.controller.js'
import {
  getMyUtilityBill,
  listMyUtilityBills,
} from '../controllers/utility.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { asyncHandler } from '../utils/http.js'

export const tenantRouter = Router()

tenantRouter.use(requireAuth, requireRole('tenant'))
tenantRouter.get('/dashboard', asyncHandler(getDashboard))
tenantRouter.get('/rent', asyncHandler(getRentDetails))
tenantRouter.get('/rent/history', asyncHandler(getRentHistory))
tenantRouter.post('/pay', asyncHandler(payBills))
tenantRouter.get('/bills', asyncHandler(getUtilityBills))
tenantRouter.get('/outstanding', asyncHandler(getOutstandingBills))
tenantRouter.get('/complaints', asyncHandler(getComplaints))
tenantRouter.post('/complaints', asyncHandler(createComplaint))
tenantRouter.get('/notices', asyncHandler(getNotices))
tenantRouter.post('/notices/:id/read', asyncHandler(markNoticeRead))
tenantRouter.get('/payments', asyncHandler(getPaymentHistory))
tenantRouter.get('/utility-bills', asyncHandler(listMyUtilityBills))
tenantRouter.get('/utility-bills/:id', asyncHandler(getMyUtilityBill))
tenantRouter.get('/documents', asyncHandler(getDocuments))
tenantRouter.post('/documents', asyncHandler(uploadOwnDocument))
tenantRouter.get('/documents/:id/download', asyncHandler(downloadDocument))
tenantRouter.get('/collections', asyncHandler(getCollections))
