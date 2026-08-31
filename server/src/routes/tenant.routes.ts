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
import {
  declineMyAgreement,
  getMyAgreement,
  listMyAgreements,
  signMyAgreement,
} from '../controllers/agreement.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { requireActiveWorkspace } from '../middleware/entitlements.js'
import { asyncHandler } from '../utils/http.js'

export const tenantRouter = Router()

// A tenant's access follows their landlord's: if the workspace is frozen,
// they can still read their own records but nothing can be changed.
tenantRouter.use(requireAuth, requireRole('tenant'), requireActiveWorkspace())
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

// Online rental agreements — read and sign the landlord's document.
tenantRouter.get('/agreements', asyncHandler(listMyAgreements))
tenantRouter.get('/agreements/:id', asyncHandler(getMyAgreement))
tenantRouter.post('/agreements/:id/sign', asyncHandler(signMyAgreement))
tenantRouter.post('/agreements/:id/decline', asyncHandler(declineMyAgreement))
