import { Router } from 'express'
import {
  acceptDeal,
  createDeal,
  createInvoice,
  createOwner,
  createPlan,
  deleteDealWithReason,
  deleteInvoice,
  deleteOrg,
  deletePlanWithReason,
  duplicatePlan,
  generateInvoiceForOrg,
  getCatalog,
  getOrg,
  getOrgDeletionImpact,
  getOverview,
  getSettings,
  listAudit,
  listDeals,
  listInvoices,
  listOrgs,
  listPlans,
  markInvoicePaid,
  previewEntitlements,
  resetOwnerPassword,
  reopenDeal,
  restoreOrg,
  reverseInvoicePayment,
  suspendOrg,
  updateDeal,
  updateInvoice,
  updateOrg,
  updatePlan,
  updateSettings,
  updateSubscription,
  voidInvoice,
} from '../controllers/platform.controller.js'
import {
  createExpense,
  deleteExpense,
  getFinanceOverview,
  listExpenses,
  pruneAudit,
  resetLanding,
  updateExpense,
} from '../controllers/platform-finance.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { asyncHandler } from '../utils/http.js'

/** The super-admin console. Nothing here is reachable by an owner or tenant. */
export const platformRouter = Router()

platformRouter.use(requireAuth, requireRole('superadmin'))

platformRouter.get('/overview', asyncHandler(getOverview))
platformRouter.get('/catalog', asyncHandler(getCatalog))

// Plans
platformRouter.get('/plans', asyncHandler(listPlans))
platformRouter.post('/plans', asyncHandler(createPlan))
platformRouter.put('/plans/:id', asyncHandler(updatePlan))
platformRouter.post('/plans/:id/duplicate', asyncHandler(duplicatePlan))
platformRouter.delete('/plans/:id', asyncHandler(deletePlanWithReason))

// Organizations (customers)
platformRouter.get('/orgs', asyncHandler(listOrgs))
platformRouter.post('/orgs', asyncHandler(createOwner))
platformRouter.get('/orgs/:id', asyncHandler(getOrg))
platformRouter.put('/orgs/:id', asyncHandler(updateOrg))
platformRouter.get('/orgs/:id/deletion-impact', asyncHandler(getOrgDeletionImpact))
platformRouter.delete('/orgs/:id', asyncHandler(deleteOrg))
platformRouter.post('/orgs/:id/suspend', asyncHandler(suspendOrg))
platformRouter.post('/orgs/:id/restore', asyncHandler(restoreOrg))
platformRouter.post('/orgs/:id/owner-password', asyncHandler(resetOwnerPassword))
platformRouter.put('/orgs/:id/subscription', asyncHandler(updateSubscription))
platformRouter.post('/orgs/:id/invoice', asyncHandler(generateInvoiceForOrg))

// Deals
platformRouter.get('/deals', asyncHandler(listDeals))
platformRouter.post('/deals', asyncHandler(createDeal))
platformRouter.put('/deals/:id', asyncHandler(updateDeal))
platformRouter.delete('/deals/:id', asyncHandler(deleteDealWithReason))
platformRouter.post('/deals/:id/reopen', asyncHandler(reopenDeal))
platformRouter.post('/deals/:id/accept', asyncHandler(acceptDeal))

// Invoices
platformRouter.get('/invoices', asyncHandler(listInvoices))
platformRouter.post('/invoices', asyncHandler(createInvoice))
platformRouter.put('/invoices/:id', asyncHandler(updateInvoice))
platformRouter.post('/invoices/:id/paid', asyncHandler(markInvoicePaid))
platformRouter.post('/invoices/:id/reverse', asyncHandler(reverseInvoicePayment))
platformRouter.post('/invoices/:id/void', asyncHandler(voidInvoice))
platformRouter.delete('/invoices/:id', asyncHandler(deleteInvoice))

// Finance planning — the software business's own P&L
platformRouter.get('/finance/overview', asyncHandler(getFinanceOverview))
platformRouter.get('/finance/expenses', asyncHandler(listExpenses))
platformRouter.post('/finance/expenses', asyncHandler(createExpense))
platformRouter.put('/finance/expenses/:id', asyncHandler(updateExpense))
platformRouter.delete('/finance/expenses/:id', asyncHandler(deleteExpense))

// Platform configuration + audit
platformRouter.get('/settings', asyncHandler(getSettings))
platformRouter.put('/settings', asyncHandler(updateSettings))
platformRouter.get('/audit', asyncHandler(listAudit))
platformRouter.post('/entitlements/preview', asyncHandler(previewEntitlements))
platformRouter.post('/audit/prune', asyncHandler(pruneAudit))
platformRouter.post('/settings/reset-landing', asyncHandler(resetLanding))
