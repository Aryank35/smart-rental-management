import { useQuery } from '@tanstack/react-query'
import {
  getBillingRun,
  getBillingRuns,
  getMeters,
  getMyUtilityBill,
  getMyUtilityBills,
  getUtilityBill,
  getUtilityBills,
  getUtilityConfig,
} from './api'

export const utilityKeys = {
  all: ['utility'] as const,
  config: (propertyId: string) => [...utilityKeys.all, 'config', propertyId] as const,
  meters: (propertyId?: string) => [...utilityKeys.all, 'meters', propertyId ?? 'all'] as const,
  runs: (propertyId?: string) => [...utilityKeys.all, 'runs', propertyId ?? 'all'] as const,
  run: (id: string) => [...utilityKeys.all, 'run', id] as const,
  bills: (period?: string) => [...utilityKeys.all, 'bills', period ?? 'all'] as const,
  bill: (id: string) => [...utilityKeys.all, 'bill', id] as const,
  myBills: () => [...utilityKeys.all, 'my-bills'] as const,
  myBill: (id: string) => [...utilityKeys.all, 'my-bill', id] as const,
}

export const useUtilityConfig = (propertyId: string) =>
  useQuery({
    queryKey: utilityKeys.config(propertyId),
    queryFn: () => getUtilityConfig(propertyId),
    enabled: !!propertyId,
  })

export const useMeters = (propertyId?: string) =>
  useQuery({
    queryKey: utilityKeys.meters(propertyId),
    queryFn: () => getMeters(propertyId),
    enabled: propertyId === undefined || !!propertyId,
  })

export const useBillingRuns = (propertyId?: string) =>
  useQuery({
    queryKey: utilityKeys.runs(propertyId),
    queryFn: () => getBillingRuns(propertyId),
    enabled: propertyId === undefined || !!propertyId,
  })

export const useBillingRun = (id: string | null) =>
  useQuery({
    queryKey: utilityKeys.run(id ?? ''),
    queryFn: () => getBillingRun(id as string),
    enabled: !!id,
  })

export const useUtilityBillsList = (period?: string) =>
  useQuery({ queryKey: utilityKeys.bills(period), queryFn: () => getUtilityBills(period) })

export const useUtilityBillDetail = (id: string | null) =>
  useQuery({
    queryKey: utilityKeys.bill(id ?? ''),
    queryFn: () => getUtilityBill(id as string),
    enabled: !!id,
  })

export const useMyUtilityBills = () =>
  useQuery({ queryKey: utilityKeys.myBills(), queryFn: getMyUtilityBills })

export const useMyUtilityBill = (id: string | null) =>
  useQuery({
    queryKey: utilityKeys.myBill(id ?? ''),
    queryFn: () => getMyUtilityBill(id as string),
    enabled: !!id,
  })
