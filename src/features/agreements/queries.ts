import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { toast } from '@/hooks/use-toast'
import type { Agreement, AgreementInput, AgreementTarget } from './types'

/**
 * Rental agreements, from both sides.
 *
 * The owner's calls sit under /admin and the tenant's under /tenant, but they
 * read the same document — so they share one cache key and one invalidation,
 * which is what stops a landlord's screen and a tenant's screen disagreeing
 * about whether something has been signed.
 */
export const agreementKeys = {
  all: ['agreements'] as const,
  list: () => [...agreementKeys.all, 'list'] as const,
  one: (id: string) => [...agreementKeys.all, id] as const,
  targets: () => [...agreementKeys.all, 'targets'] as const,
  mine: () => [...agreementKeys.all, 'mine'] as const,
}

/* ------------------------------- owner side ------------------------------ */

const listAgreements = async () =>
  (await api.get<{ agreements: Agreement[] }>('/admin/agreements')).agreements

const getAgreement = async (id: string) =>
  (await api.get<{ agreement: Agreement }>(`/admin/agreements/${id}`)).agreement

const listTargets = async () =>
  (await api.get<{ targets: AgreementTarget[] }>('/admin/agreements/targets')).targets

export const useAgreements = () =>
  useQuery({ queryKey: agreementKeys.list(), queryFn: listAgreements })

export const useAgreement = (id: string | null) =>
  useQuery({
    queryKey: agreementKeys.one(id ?? ''),
    queryFn: () => getAgreement(id as string),
    enabled: !!id,
  })

export const useAgreementTargets = () =>
  useQuery({ queryKey: agreementKeys.targets(), queryFn: listTargets })

/* ------------------------------ tenant side ------------------------------ */

const listMyAgreements = async () =>
  (await api.get<{ agreements: Agreement[] }>('/tenant/agreements')).agreements

export const useMyAgreements = () =>
  useQuery({ queryKey: agreementKeys.mine(), queryFn: listMyAgreements })

/* ------------------------------- mutations ------------------------------- */

function useAgreementMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  options: { success?: string; onDone?: (result: TResult) => void }
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: agreementKeys.all })
      if (options.success) toast.success(options.success)
      options.onDone?.(result)
    },
    onError: (err: Error) => toast.error(err.message, 'That did not work'),
  })
}

export const useCreateAgreement = (onDone?: (a: Agreement) => void) =>
  useAgreementMutation(
    async (input: AgreementInput) =>
      (await api.post<{ agreement: Agreement }>('/admin/agreements', input)).agreement,
    { success: 'Agreement drafted.', onDone }
  )

export const useUpdateAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    async ({ id, input }: { id: string; input: AgreementInput }) =>
      (await api.patch<{ agreement: Agreement }>(`/admin/agreements/${id}`, input)).agreement,
    { success: 'Agreement updated.', onDone }
  )

export const useSendAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    async ({ id, signature }: { id: string; signature: string }) =>
      (await api.post<{ agreement: Agreement }>(`/admin/agreements/${id}/send`, { signature }))
        .agreement,
    { success: 'Signed and sent to the tenant.', onDone }
  )

export const useTerminateAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    async ({ id, reason }: { id: string; reason: string }) =>
      (await api.post<{ agreement: Agreement }>(`/admin/agreements/${id}/terminate`, { reason }))
        .agreement,
    { success: 'Agreement ended.', onDone }
  )

export const useDeleteAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      api.delete<{ ok: true }>(`/admin/agreements/${id}`, { body: { reason } }),
    { success: 'Agreement deleted.', onDone }
  )

/* --------------------------- tenant signing ------------------------------ */

export const useSignAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    async ({ id, signature }: { id: string; signature: string }) =>
      (await api.post<{ agreement: Agreement }>(`/tenant/agreements/${id}/sign`, { signature }))
        .agreement,
    { success: 'Signed. A copy stays in your portal.', onDone }
  )

export const useDeclineAgreement = (onDone?: () => void) =>
  useAgreementMutation(
    async ({ id, reason }: { id: string; reason: string }) =>
      (await api.post<{ agreement: Agreement }>(`/tenant/agreements/${id}/decline`, { reason }))
        .agreement,
    { success: 'Sent back to your landlord.', onDone }
  )
