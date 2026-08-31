import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@/hooks/use-toast'
import * as platformApi from './api'

export const platformKeys = {
  all: ['platform'] as const,
  overview: () => [...platformKeys.all, 'overview'] as const,
  catalog: () => [...platformKeys.all, 'catalog'] as const,
  plans: () => [...platformKeys.all, 'plans'] as const,
  orgs: () => [...platformKeys.all, 'orgs'] as const,
  org: (id: string) => [...platformKeys.all, 'org', id] as const,
  deals: () => [...platformKeys.all, 'deals'] as const,
  invoices: () => [...platformKeys.all, 'invoices'] as const,
  settings: () => [...platformKeys.all, 'settings'] as const,
  audit: (filter: string) => [...platformKeys.all, 'audit', filter] as const,
  landing: () => ['landing'] as const,
}

/* --------------------------------- reads --------------------------------- */

export const useOverview = () =>
  useQuery({ queryKey: platformKeys.overview(), queryFn: platformApi.getOverview })

/** The catalog barely changes — hold it for the session. */
export const useCatalog = () =>
  useQuery({
    queryKey: platformKeys.catalog(),
    queryFn: platformApi.getCatalog,
    staleTime: Infinity,
  })

export const usePlans = () =>
  useQuery({ queryKey: platformKeys.plans(), queryFn: platformApi.getPlans })

export const useOrgs = () =>
  useQuery({ queryKey: platformKeys.orgs(), queryFn: platformApi.getOrgs })

export const useOrg = (id: string | null) =>
  useQuery({
    queryKey: platformKeys.org(id ?? ''),
    queryFn: () => platformApi.getOrg(id as string),
    enabled: !!id,
  })

export const useDeals = () =>
  useQuery({ queryKey: platformKeys.deals(), queryFn: platformApi.getDeals })

export const useInvoices = () =>
  useQuery({ queryKey: platformKeys.invoices(), queryFn: platformApi.getInvoices })

export const usePlatformSettings = () =>
  useQuery({ queryKey: platformKeys.settings(), queryFn: platformApi.getSettings })

export const useAudit = (filter: { action?: string; orgId?: string } = {}) =>
  useQuery({
    queryKey: platformKeys.audit(`${filter.action ?? ''}:${filter.orgId ?? ''}`),
    queryFn: () => platformApi.getAudit(filter),
  })

export const useLanding = () =>
  useQuery({
    queryKey: platformKeys.landing(),
    queryFn: platformApi.getLanding,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

/* ------------------------------- mutations ------------------------------- */

/** Shared success/error plumbing: invalidate, toast, done. */
function usePlatformMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  options: {
    invalidate?: readonly (readonly unknown[])[]
    success?: string
    onDone?: (result: TResult) => void
  }
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      for (const key of options.invalidate ?? []) qc.invalidateQueries({ queryKey: key })
      if (options.success) toast.success(options.success)
      options.onDone?.(result)
    },
    onError: (err: Error) => toast.error(err.message, 'That did not work'),
  })
}

export const useCreatePlan = (onDone?: () => void) =>
  usePlatformMutation(platformApi.createPlan, {
    invalidate: [platformKeys.plans(), platformKeys.overview()],
    success: 'Plan created.',
    onDone,
  })

export const useUpdatePlan = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Parameters<typeof platformApi.updatePlan>[1] }) =>
      platformApi.updatePlan(id, input),
    {
      invalidate: [platformKeys.plans(), platformKeys.overview(), platformKeys.landing()],
      success: 'Plan updated.',
      onDone,
    }
  )

export const useDuplicatePlan = () =>
  usePlatformMutation(platformApi.duplicatePlan, {
    invalidate: [platformKeys.plans()],
    success: 'Plan duplicated — edit the copy before publishing it.',
  })

export const useDeletePlan = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.deletePlan(id, reason),
    { invalidate: [platformKeys.all], success: 'Plan deleted.', onDone }
  )

export const useCreateOwner = (onDone?: (r: Awaited<ReturnType<typeof platformApi.createOwner>>) => void) =>
  usePlatformMutation(platformApi.createOwner, {
    invalidate: [platformKeys.orgs(), platformKeys.overview(), platformKeys.deals()],
    onDone,
  })

export const useUpdateOrg = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Record<string, unknown> }) =>
      platformApi.updateOrg(id, input),
    { invalidate: [platformKeys.all], success: 'Account updated.', onDone }
  )

export const useSuspendOrg = () =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.suspendOrg(id, reason),
    { invalidate: [platformKeys.all], success: 'Workspace suspended.' }
  )

export const useRestoreOrg = () =>
  usePlatformMutation(platformApi.restoreOrg, {
    invalidate: [platformKeys.all],
    success: 'Access restored.',
  })

export const useResetOwnerPassword = (
  onDone?: (r: Awaited<ReturnType<typeof platformApi.resetOwnerPassword>>) => void
) =>
  usePlatformMutation(
    ({ id, password }: { id: string; password: string }) =>
      platformApi.resetOwnerPassword(id, password),
    { onDone }
  )

export const useUpdateSubscription = (onDone?: () => void) =>
  usePlatformMutation(
    ({ orgId, input }: { orgId: string; input: platformApi.SubscriptionInput }) =>
      platformApi.updateSubscription(orgId, input),
    { invalidate: [platformKeys.all], success: 'Subscription updated.', onDone }
  )

export const useGenerateInvoice = () =>
  usePlatformMutation(platformApi.generateInvoice, {
    invalidate: [platformKeys.all],
    success: 'Invoice raised.',
  })

export const useCreateDeal = (onDone?: () => void) =>
  usePlatformMutation(platformApi.createDeal, {
    invalidate: [platformKeys.deals(), platformKeys.overview()],
    success: 'Deal created.',
    onDone,
  })

export const useUpdateDeal = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Parameters<typeof platformApi.updateDeal>[1] }) =>
      platformApi.updateDeal(id, input),
    { invalidate: [platformKeys.deals()], success: 'Deal updated.', onDone }
  )

export const useDeleteDeal = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.deleteDeal(id, reason),
    { invalidate: [platformKeys.all], success: 'Deal deleted.', onDone }
  )

export const useAcceptDeal = (
  onDone?: (r: Awaited<ReturnType<typeof platformApi.acceptDeal>>) => void
) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: platformApi.AcceptDealInput }) =>
      platformApi.acceptDeal(id, input),
    {
      invalidate: [platformKeys.deals(), platformKeys.orgs(), platformKeys.overview()],
      onDone,
    }
  )

export const useCreateInvoice = (onDone?: () => void) =>
  usePlatformMutation(platformApi.createInvoice, {
    invalidate: [platformKeys.invoices(), platformKeys.overview()],
    success: 'Invoice created.',
    onDone,
  })

export const useMarkInvoicePaid = () =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Parameters<typeof platformApi.markInvoicePaid>[1] }) =>
      platformApi.markInvoicePaid(id, input),
    { invalidate: [platformKeys.all], success: 'Payment recorded.' }
  )

export const useUpdateInvoice = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Parameters<typeof platformApi.updateInvoice>[1] }) =>
      platformApi.updateInvoice(id, input),
    { invalidate: [platformKeys.all], success: 'Invoice updated.', onDone }
  )

export const useReverseInvoicePayment = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      platformApi.reverseInvoicePayment(id, reason),
    { invalidate: [platformKeys.all], success: 'Payment reversed.', onDone }
  )

export const useVoidInvoice = () =>
  usePlatformMutation(platformApi.voidInvoice, {
    invalidate: [platformKeys.invoices(), platformKeys.overview()],
    success: 'Invoice voided.',
  })

export const useUpdateSettings = (onDone?: () => void) =>
  usePlatformMutation(platformApi.updateSettings, {
    invalidate: [platformKeys.settings(), platformKeys.landing()],
    success: 'Settings saved.',
    onDone,
  })


/* ---------------------------- platform finance --------------------------- */

export const useFinanceOverview = (months = 12) =>
  useQuery({
    queryKey: [...platformKeys.all, 'finance', months] as const,
    queryFn: () => platformApi.getFinanceOverview(months),
  })

export const useExpenses = () =>
  useQuery({
    queryKey: [...platformKeys.all, 'expenses'] as const,
    queryFn: platformApi.getExpenses,
  })

export const useCreateExpense = (onDone?: () => void) =>
  usePlatformMutation(platformApi.createExpense, {
    invalidate: [platformKeys.all],
    success: 'Cost added.',
    onDone,
  })

export const useUpdateExpense = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, input }: { id: string; input: Partial<platformApi.ExpenseInput> }) =>
      platformApi.updateExpense(id, input),
    { invalidate: [platformKeys.all], success: 'Cost updated.', onDone }
  )

export const useDeleteExpense = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.deleteExpense(id, reason),
    { invalidate: [platformKeys.all], success: 'Cost deleted.', onDone }
  )

/* ------------------------- deletion & reopening -------------------------- */

export const useOrgDeletionImpact = (id: string | null) =>
  useQuery({
    queryKey: [...platformKeys.all, 'deletion-impact', id ?? ''] as const,
    queryFn: () => platformApi.getOrgDeletionImpact(id as string),
    enabled: !!id,
  })

export const useDeleteOrg = (onDone?: (r: { name: string; summary: string }) => void) =>
  usePlatformMutation(
    ({ id, reason, confirmName }: { id: string; reason: string; confirmName: string }) =>
      platformApi.deleteOrg(id, { reason, confirmName }),
    { invalidate: [platformKeys.all], onDone }
  )

export const useReopenDeal = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.reopenDeal(id, reason),
    { invalidate: [platformKeys.all], success: 'Deal reopened for editing.', onDone }
  )

export const useDeleteInvoice = (onDone?: () => void) =>
  usePlatformMutation(
    ({ id, reason }: { id: string; reason: string }) => platformApi.deleteInvoice(id, reason),
    { invalidate: [platformKeys.all], success: 'Invoice deleted.', onDone }
  )

export const usePruneAudit = (onDone?: (r: { removed: number }) => void) =>
  usePlatformMutation(platformApi.pruneAudit, {
    invalidate: [platformKeys.all],
    onDone,
  })

export const useResetLanding = (onDone?: () => void) =>
  usePlatformMutation(platformApi.resetLanding, {
    invalidate: [platformKeys.all, platformKeys.landing()],
    success: 'Storefront copy reset to defaults.',
    onDone,
  })

export const useSubmitLead = (onDone?: (r: { reference: string }) => void) =>
  useMutation({
    mutationFn: platformApi.submitLead,
    onSuccess: (r) => onDone?.(r),
    onError: (err: Error) => toast.error(err.message, 'Could not send that'),
  })
