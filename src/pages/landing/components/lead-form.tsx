import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useSubmitLead } from '@/features/platform/queries'
import type { Plan } from '@/features/platform/types'

/**
 * The enquiry form.
 *
 * Six fields, because every extra one costs replies. What it captures is
 * exactly what is needed to open a deal on the other side — so an enquiry
 * arrives as a draft quote rather than as a message someone has to re-type.
 */
export function LeadForm({
  plans,
  salesEmail,
  supportPhone,
}: {
  plans: Plan[]
  salesEmail: string
  supportPhone: string
}) {
  const [form, setForm] = useState({
    name: '',
    business: '',
    email: '',
    phone: '',
    unitCount: '',
    planSlug: '',
    message: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reference, setReference] = useState<string | null>(null)

  const submit = useSubmitLead((r) => setReference(r.reference))

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const send = () => {
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Tell us who you are'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    submit.mutate({
      name: form.name.trim(),
      business: form.business.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      unitCount: Number(form.unitCount) || 0,
      planSlug: form.planSlug,
      message: form.message.trim(),
    })
  }

  if (reference) {
    return (
      <Card className="mx-auto max-w-xl border-success/30">
        <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-success/10 text-success">
            <CheckCircle2 className="size-6" />
          </span>
          <h3 className="text-lg font-bold tracking-tight">We have it</h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            Your enquiry is logged as{' '}
            <span className="font-mono font-medium text-foreground">{reference}</span>. We will come
            back with a plan and a price, usually within a working day.
          </p>
          {salesEmail && (
            <p className="text-xs text-muted-foreground">
              Need us sooner? Write to{' '}
              <a href={`mailto:${salesEmail}`} className="underline underline-offset-2">
                {salesEmail}
              </a>
              {supportPhone && ` or call ${supportPhone}`}.
            </p>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="mx-auto max-w-xl">
      <CardContent className="space-y-4 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Your name" required error={errors.name}>
            <Input
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Suresh Patnaik"
              error={!!errors.name}
            />
          </FormField>
          <FormField label="Business name">
            <Input
              value={form.business}
              onChange={(e) => set('business', e.target.value)}
              placeholder="Patnaik Properties"
            />
          </FormField>
          <FormField label="Email" required error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="you@example.com"
              error={!!errors.email}
            />
          </FormField>
          <FormField label="Phone">
            <Input
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              placeholder="9876543210"
            />
          </FormField>
          <FormField label="How many units?">
            <Input
              type="number"
              min={0}
              value={form.unitCount}
              onChange={(e) => set('unitCount', e.target.value)}
              placeholder="24"
            />
          </FormField>
          <FormField label="Plan you have in mind">
            <Select
              value={form.planSlug || 'unsure'}
              onValueChange={(v) => set('planSlug', v === 'unsure' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Not sure yet" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unsure">Not sure yet</SelectItem>
                {plans
                  .filter((p) => p.isPublic && p.status === 'active')
                  .map((p) => (
                    <SelectItem key={p.id} value={p.slug}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-message">Anything we should know?</Label>
          <Textarea
            id="lead-message"
            rows={3}
            value={form.message}
            onChange={(e) => set('message', e.target.value)}
            placeholder="What you run today, what is not working, what you need it to do."
          />
        </div>

        <Button className="w-full" onClick={send} loading={submit.isPending}>
          Send enquiry
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          A real person reads this. No newsletter, no drip campaign.
        </p>
      </CardContent>
    </Card>
  )
}
