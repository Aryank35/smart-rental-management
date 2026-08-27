import { Router } from 'express'
import {
  addCollectionEntry,
  createBill,
  createCollection,
  createDocument,
  createNotice,
  createProperty,
  createStaff,
  createTenant,
  createUnit,
  deleteBill,
  deleteCollection,
  deleteCollectionEntry,
  deleteDocument,
  deleteNotice,
  deleteProperty,
  deleteStaff,
  deleteUnit,
  downloadDocument,
  generateRent,
  getCollection,
  getDashboard,
  getProperty,
  getSettings,
  getTenant,
  listBills,
  listCollections,
  listComplaints,
  listDocuments,
  listNotices,
  listPayments,
  listProperties,
  listStaff,
  listTenants,
  listVacantUnits,
  markBillPaid,
  markBillUnpaid,
  offboardTenant,
  restoreTenant,
  tenantOptions,
  updateBill,
  updateCollection,
  updateCollectionEntry,
  updateComplaint,
  updateDocument,
  updateNotice,
  updateProperty,
  updateSettings,
  updateStaff,
  updateTenant,
  updateUnit,
} from '../controllers/admin.controller.js'
import {
  createMeter,
  deleteMeter,
  finalizeBillingRun,
  getBillingRun,
  getUtilityBill,
  getUtilityConfig,
  listBillingRuns,
  listMeters,
  listUtilityBills,
  openBillingRun,
  previewBillingRun,
  reopenBillingRun,
  saveBillingRun,
  updateMeter,
  updateUtilityConfig,
} from '../controllers/utility.controller.js'
import {
  allocateMoney,
  createCategory,
  createDebt,
  createExpense,
  createIncome,
  createPlannedExpense,
  createPot,
  createWithdrawal,
  deletePlannedExpense,
  deletePot,
  getFinanceOverview,
  getFinanceReports,
  getPot,
  listCategories,
  listDebts,
  listPlannedExpenses,
  listPots,
  listTransactions,
  setOpeningBalance,
  settleDebt,
  setupDefaultPots,
  updateCategory,
  updateDebt,
  updatePlannedExpense,
  updatePot,
  updateTransaction,
  voidTransaction,
} from '../controllers/finance.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { asyncHandler } from '../utils/http.js'

export const adminRouter = Router()

adminRouter.use(requireAuth, requireRole('admin'))

adminRouter.get('/dashboard', asyncHandler(getDashboard))

// Properties + units
adminRouter.get('/properties', asyncHandler(listProperties))
adminRouter.post('/properties', asyncHandler(createProperty))
adminRouter.get('/properties/:id', asyncHandler(getProperty))
adminRouter.patch('/properties/:id', asyncHandler(updateProperty))
adminRouter.delete('/properties/:id', asyncHandler(deleteProperty))
adminRouter.post('/properties/:id/units', asyncHandler(createUnit))
adminRouter.patch('/units/:id', asyncHandler(updateUnit))
adminRouter.delete('/units/:id', asyncHandler(deleteUnit))

// Tenants
adminRouter.get('/tenants', asyncHandler(listTenants))
adminRouter.post('/tenants', asyncHandler(createTenant))
adminRouter.get('/tenant-options', asyncHandler(tenantOptions))
adminRouter.get('/vacant-units', asyncHandler(listVacantUnits))
adminRouter.get('/tenants/:id', asyncHandler(getTenant))
adminRouter.patch('/tenants/:id', asyncHandler(updateTenant))
adminRouter.post('/tenants/:id/offboard', asyncHandler(offboardTenant))
adminRouter.post('/tenants/:id/restore', asyncHandler(restoreTenant))

// Staff directory
adminRouter.get('/staff', asyncHandler(listStaff))
adminRouter.post('/staff', asyncHandler(createStaff))
adminRouter.patch('/staff/:id', asyncHandler(updateStaff))
adminRouter.delete('/staff/:id', asyncHandler(deleteStaff))

// Billing + payments
adminRouter.get('/bills', asyncHandler(listBills))
adminRouter.post('/bills', asyncHandler(createBill))
adminRouter.post('/bills/generate-rent', asyncHandler(generateRent))
adminRouter.patch('/bills/:id', asyncHandler(updateBill))
adminRouter.post('/bills/:id/mark-paid', asyncHandler(markBillPaid))
adminRouter.post('/bills/:id/mark-unpaid', asyncHandler(markBillUnpaid))
adminRouter.delete('/bills/:id', asyncHandler(deleteBill))
adminRouter.get('/payments', asyncHandler(listPayments))

// Complaints
adminRouter.get('/complaints', asyncHandler(listComplaints))
adminRouter.patch('/complaints/:id', asyncHandler(updateComplaint))

// Notices
adminRouter.get('/notices', asyncHandler(listNotices))
adminRouter.post('/notices', asyncHandler(createNotice))
adminRouter.patch('/notices/:id', asyncHandler(updateNotice))
adminRouter.delete('/notices/:id', asyncHandler(deleteNotice))

// Collections (community/event contributions)
adminRouter.get('/collections', asyncHandler(listCollections))
adminRouter.post('/collections', asyncHandler(createCollection))
adminRouter.get('/collections/:id', asyncHandler(getCollection))
adminRouter.patch('/collections/:id', asyncHandler(updateCollection))
adminRouter.delete('/collections/:id', asyncHandler(deleteCollection))
adminRouter.post('/collections/:id/entries', asyncHandler(addCollectionEntry))
adminRouter.patch('/collections/:id/entries/:entryId', asyncHandler(updateCollectionEntry))
adminRouter.delete('/collections/:id/entries/:entryId', asyncHandler(deleteCollectionEntry))

// Documents
adminRouter.get('/documents', asyncHandler(listDocuments))
adminRouter.post('/documents', asyncHandler(createDocument))
adminRouter.get('/documents/:id/download', asyncHandler(downloadDocument))
adminRouter.patch('/documents/:id', asyncHandler(updateDocument))
adminRouter.delete('/documents/:id', asyncHandler(deleteDocument))

// Utility billing — configuration, meters, monthly runs, generated bills
adminRouter.get('/properties/:id/utility-config', asyncHandler(getUtilityConfig))
adminRouter.put('/properties/:id/utility-config', asyncHandler(updateUtilityConfig))
adminRouter.get('/meters', asyncHandler(listMeters))
adminRouter.post('/meters', asyncHandler(createMeter))
adminRouter.patch('/meters/:id', asyncHandler(updateMeter))
adminRouter.delete('/meters/:id', asyncHandler(deleteMeter))
adminRouter.get('/billing-runs', asyncHandler(listBillingRuns))
adminRouter.post('/billing-runs', asyncHandler(openBillingRun))
adminRouter.get('/billing-runs/:id', asyncHandler(getBillingRun))
adminRouter.patch('/billing-runs/:id', asyncHandler(saveBillingRun))
adminRouter.post('/billing-runs/:id/preview', asyncHandler(previewBillingRun))
adminRouter.post('/billing-runs/:id/finalize', asyncHandler(finalizeBillingRun))
adminRouter.post('/billing-runs/:id/reopen', asyncHandler(reopenBillingRun))
adminRouter.get('/utility-bills', asyncHandler(listUtilityBills))
adminRouter.get('/utility-bills/:id', asyncHandler(getUtilityBill))

// House money — pots, the ledger, debts and plans
adminRouter.get('/finance/overview', asyncHandler(getFinanceOverview))
adminRouter.get('/finance/reports', asyncHandler(getFinanceReports))

adminRouter.get('/finance/pots', asyncHandler(listPots))
adminRouter.post('/finance/pots', asyncHandler(createPot))
// Before '/finance/pots/:id' so "setup-defaults" is never read as a pot id.
adminRouter.post('/finance/pots/setup-defaults', asyncHandler(setupDefaultPots))
adminRouter.get('/finance/pots/:id', asyncHandler(getPot))
adminRouter.patch('/finance/pots/:id', asyncHandler(updatePot))
adminRouter.delete('/finance/pots/:id', asyncHandler(deletePot))
adminRouter.post('/finance/allocate', asyncHandler(allocateMoney))

adminRouter.get('/finance/transactions', asyncHandler(listTransactions))
adminRouter.post('/finance/income', asyncHandler(createIncome))
adminRouter.post('/finance/expenses', asyncHandler(createExpense))
adminRouter.post('/finance/withdrawals', asyncHandler(createWithdrawal))
adminRouter.post('/finance/opening-balance', asyncHandler(setOpeningBalance))
adminRouter.patch('/finance/transactions/:id', asyncHandler(updateTransaction))
adminRouter.post('/finance/transactions/:id/void', asyncHandler(voidTransaction))

adminRouter.get('/finance/categories', asyncHandler(listCategories))
adminRouter.post('/finance/categories', asyncHandler(createCategory))
adminRouter.patch('/finance/categories/:id', asyncHandler(updateCategory))

adminRouter.get('/finance/debts', asyncHandler(listDebts))
adminRouter.post('/finance/debts', asyncHandler(createDebt))
adminRouter.patch('/finance/debts/:id', asyncHandler(updateDebt))
adminRouter.post('/finance/debts/:id/settle', asyncHandler(settleDebt))

adminRouter.get('/finance/planned', asyncHandler(listPlannedExpenses))
adminRouter.post('/finance/planned', asyncHandler(createPlannedExpense))
adminRouter.patch('/finance/planned/:id', asyncHandler(updatePlannedExpense))
adminRouter.delete('/finance/planned/:id', asyncHandler(deletePlannedExpense))

// Settings
adminRouter.get('/settings', asyncHandler(getSettings))
adminRouter.patch('/settings', asyncHandler(updateSettings))
