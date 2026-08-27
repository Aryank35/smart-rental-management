import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getDebts,
  getFinanceCategories,
  getFinanceOverview,
  getFinanceReports,
  getPlannedExpenses,
  getPot,
  getPots,
  getTransactions,
  transactionQueryString,
  type TransactionFilters,
} from './api'

export const financeKeys = {
  all: ['finance'] as const,
  overview: (month?: string) => [...financeKeys.all, 'overview', month ?? 'current'] as const,
  reports: (months: number, month?: string) =>
    [...financeKeys.all, 'reports', months, month ?? 'current'] as const,
  pots: () => [...financeKeys.all, 'pots'] as const,
  pot: (id: string) => [...financeKeys.all, 'pot', id] as const,
  transactions: (filters: TransactionFilters) =>
    [...financeKeys.all, 'transactions', transactionQueryString(filters)] as const,
  categories: () => [...financeKeys.all, 'categories'] as const,
  debts: () => [...financeKeys.all, 'debts'] as const,
  planned: () => [...financeKeys.all, 'planned'] as const,
}

export const useFinanceOverview = (month?: string) =>
  useQuery({ queryKey: financeKeys.overview(month), queryFn: () => getFinanceOverview(month) })

export const useFinanceReports = (months = 6, month?: string) =>
  useQuery({
    queryKey: financeKeys.reports(months, month),
    queryFn: () => getFinanceReports({ months, month }),
  })

export const usePots = () => useQuery({ queryKey: financeKeys.pots(), queryFn: getPots })

export const usePot = (id: string | null) =>
  useQuery({
    queryKey: financeKeys.pot(id ?? ''),
    queryFn: () => getPot(id as string),
    enabled: !!id,
  })

export const useTransactions = (filters: TransactionFilters) =>
  useQuery({
    queryKey: financeKeys.transactions(filters),
    queryFn: () => getTransactions(filters),
    // Keeps the table on screen while a filter change loads the next page.
    placeholderData: (previous) => previous,
  })

export const useFinanceCategories = () =>
  useQuery({
    queryKey: financeKeys.categories(),
    queryFn: getFinanceCategories,
    staleTime: 5 * 60 * 1000, // Categories change rarely.
  })

export const useDebts = () => useQuery({ queryKey: financeKeys.debts(), queryFn: getDebts })

export const usePlannedExpenses = () =>
  useQuery({ queryKey: financeKeys.planned(), queryFn: getPlannedExpenses })

/**
 * Refresh every Finance figure at once.
 *
 * Money moves in one place and shows up in several — a pot balance, the house
 * summary, the ledger, the charts. Refetching the whole namespace after a
 * mutation is what stops one screen showing a number the others have moved on
 * from.
 */
export function useRefreshFinance() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: financeKeys.all })
}
