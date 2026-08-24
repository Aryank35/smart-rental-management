import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { createProperty, updateProperty } from '@/features/admin/api'
import { adminKeys } from '@/features/admin/queries'
import { propertySchema, type PropertyInput } from '@/features/admin/schemas'
import { propertyTypeLabels } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'

const EMPTY: PropertyInput = {
  name: '',
  type: 'apartment',
  addressLine: '',
  city: '',
  state: '',
  pincode: '',
  notes: '',
}

/**
 * Add a building, or edit one that already exists — pass `property` to edit.
 * Shared by the properties list and the property detail page.
 */
export function PropertyFormModal({
  open,
  onOpenChange,
  property,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  property?: (PropertyInput & { id: string }) | null
}) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PropertyInput>({
    resolver: zodResolver(propertySchema),
    defaultValues: EMPTY,
  })

  useEffect(() => {
    if (!open) return
    reset(
      property
        ? {
            name: property.name,
            type: property.type,
            addressLine: property.addressLine,
            city: property.city,
            state: property.state ?? '',
            pincode: property.pincode ?? '',
            notes: property.notes ?? '',
          }
        : EMPTY
    )
  }, [open, property, reset])

  const mutation = useMutation({
    mutationFn: (input: PropertyInput) =>
      property ? updateProperty(property.id, input) : createProperty(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.properties() })
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
      if (property) queryClient.invalidateQueries({ queryKey: adminKeys.property(property.id) })
      toast.success(property ? 'Property updated.' : 'Property added.')
      reset(EMPTY)
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>{property ? 'Edit property' : 'Add property'}</ModalTitle>
          <ModalDescription>
            {property
              ? 'Update this building’s name, type or address.'
              : 'Create a building. You’ll add units to it next.'}
          </ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <FormField label="Property name" htmlFor="name" required error={errors.name?.message}>
            <Input id="name" placeholder="Greenwood Residency" error={!!errors.name} {...register('name')} />
          </FormField>

          <FormField label="Type" required error={errors.type?.message}>
            <Select value={watch('type')} onValueChange={(v) => setValue('type', v as PropertyInput['type'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(propertyTypeLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Address" htmlFor="addressLine" required error={errors.addressLine?.message}>
            <Input id="addressLine" placeholder="12 MG Road" error={!!errors.addressLine} {...register('addressLine')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="City" htmlFor="city" required error={errors.city?.message}>
              <Input id="city" placeholder="Bengaluru" error={!!errors.city} {...register('city')} />
            </FormField>
            <FormField label="State" htmlFor="state" error={errors.state?.message}>
              <Input id="state" placeholder="Karnataka" {...register('state')} />
            </FormField>
            <FormField label="Pincode" htmlFor="pincode" error={errors.pincode?.message}>
              <Input id="pincode" placeholder="560001" {...register('pincode')} />
            </FormField>
          </div>

          <FormField label="Notes" htmlFor="notes" error={errors.notes?.message}>
            <Textarea id="notes" placeholder="Optional notes about this property" {...register('notes')} />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {property ? 'Save changes' : 'Add property'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
