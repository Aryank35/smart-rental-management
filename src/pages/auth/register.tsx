import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Mail,
  Phone,
  TriangleAlert,
  User,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { FormField } from '@/components/ui/form-field'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/use-auth'
import { useLanding } from '@/features/platform/queries'
import { registerSchema, type RegisterInput } from '@/features/auth/schemas'
import { cn } from '@/lib/utils'

const rise = (seconds: number) => ({ '--delay': `${seconds}s` }) as CSSProperties

/**
 * Two steps rather than one long form: who you are, then the workspace. Seven
 * fields in a single card reads as a wall, and the split also lets the first
 * step be validated before anyone reaches the password.
 */
const STEPS = [
  { title: 'About you', caption: 'How your tenants will reach you.' },
  { title: 'Your workspace', caption: 'Name the business and secure the account.' },
] as const

/** Fields that must be valid before the second step opens. */
const STEP_ONE_FIELDS = ['name', 'email', 'phone'] as const

export function RegisterPage() {
  const { data: landing } = useLanding()
  const inviteOnly = (landing?.settings.signupMode ?? 'invite-only') === 'invite-only'

  const { register: registerAction } = useAuth()
  const [step, setStep] = useState<0 | 1>(0)
  const [capsLock, setCapsLock] = useState(false)
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    trigger,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
  })

  const next = async () => {
    if (await trigger([...STEP_ONE_FIELDS])) setStep(1)
  }

  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState?.('CapsLock') ?? false)

  const current = STEPS[step]

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="auth-rise flex items-center justify-between" style={rise(0.06)}>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </p>
          {step === 1 && (
            <button
              type="button"
              onClick={() => setStep(0)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Back
            </button>
          )}
        </div>

        {/* Progress — the fill slides rather than jumping. */}
        <div className="auth-rise flex gap-1.5" style={rise(0.1)}>
          {STEPS.map((s, index) => (
            <span key={s.title} className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  'block h-full rounded-full bg-gradient-to-r from-primary to-primary/70 transition-transform duration-500 ease-out',
                  index <= step ? 'translate-x-0' : '-translate-x-full'
                )}
              />
            </span>
          ))}
        </div>

        <div key={step} className="animate-in space-y-1 pt-1 fade-in slide-in-from-right-3 duration-300">
          <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">
            {current.title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{current.caption}</p>
        </div>
      </div>

      {inviteOnly && (
        <div className="mb-5 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
          <p className="font-medium">Workspaces are set up by our team</p>
          <p className="mt-1 text-muted-foreground">
            We configure your properties, rates and tenants before handing the login over, so
            self-registration is closed.{' '}
            <Link to="/#contact" className="font-medium text-primary underline-offset-4 hover:underline">
              Tell us what you run
            </Link>{' '}
            and we will have it ready.
          </p>
        </div>
      )}

      <form
        className="space-y-4"
        onSubmit={handleSubmit(
          (d) => registerAction.mutate(d),
          // If anything on the first step is invalid, go back to it — an error
          // the user cannot see is an error they cannot fix.
          (invalid) => {
            if (STEP_ONE_FIELDS.some((field) => invalid[field])) setStep(0)
          }
        )}
        noValidate
      >
        {/* Keying on the step replays the entrance as the panels change. */}
        <div key={step} className="animate-in space-y-4 fade-in slide-in-from-right-4 duration-300">
          {step === 0 ? (
            <>
              <FormField label="Your name" htmlFor="name" required error={errors.name?.message}>
                <Input
                  id="name"
                  placeholder="Aarav Sharma"
                  leadingIcon={<User />}
                  autoComplete="name"
                  error={!!errors.name}
                  className="auth-field h-11"
                  {...register('name')}
                />
              </FormField>

              <FormField label="Email" htmlFor="email" required error={errors.email?.message}>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  leadingIcon={<Mail />}
                  autoComplete="email"
                  error={!!errors.email}
                  className="auth-field h-11"
                  {...register('email')}
                />
              </FormField>

              <FormField
                label="Phone"
                htmlFor="phone"
                required
                error={errors.phone?.message}
                hint="10-digit Indian mobile number"
              >
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="9876543210"
                  leadingIcon={<Phone />}
                  autoComplete="tel"
                  error={!!errors.phone}
                  className="auth-field h-11"
                  {...register('phone')}
                />
              </FormField>
            </>
          ) : (
            <>
              <FormField
                label="Business / organization name"
                htmlFor="orgName"
                required
                error={errors.orgName?.message}
                hint="Shown to your tenants — e.g. Greenwood Properties"
              >
                <Input
                  id="orgName"
                  placeholder="Greenwood Properties"
                  leadingIcon={<Building2 />}
                  autoComplete="organization"
                  error={!!errors.orgName}
                  className="auth-field h-11"
                  {...register('orgName')}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Password"
                  htmlFor="password"
                  required
                  error={errors.password?.message}
                >
                  <PasswordInput
                    id="password"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    error={!!errors.password}
                    className="auth-field h-11"
                    onKeyUp={trackCapsLock}
                    onKeyDown={trackCapsLock}
                    {...register('password')}
                  />
                </FormField>
                <FormField
                  label="Confirm"
                  htmlFor="confirmPassword"
                  required
                  error={errors.confirmPassword?.message}
                >
                  <PasswordInput
                    id="confirmPassword"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    error={!!errors.confirmPassword}
                    className="auth-field h-11"
                    onKeyUp={trackCapsLock}
                    onKeyDown={trackCapsLock}
                    {...register('confirmPassword')}
                  />
                </FormField>
              </div>

              {capsLock && (
                <p className="flex animate-in items-center gap-1.5 text-xs font-medium text-warning fade-in slide-in-from-top-1">
                  <TriangleAlert className="size-3.5" />
                  Caps Lock is on
                </p>
              )}

              <div className="space-y-1 rounded-lg border border-border/60 bg-muted/30 p-3">
                <Label className="flex cursor-pointer items-start gap-2.5 font-normal text-muted-foreground">
                  <Checkbox
                    className="mt-0.5"
                    checked={watch('acceptTerms') ?? false}
                    onCheckedChange={(v) =>
                      setValue('acceptTerms', v === true, { shouldValidate: true })
                    }
                  />
                  <span className="text-xs leading-relaxed">
                    I agree to the{' '}
                    <Link to="#" className="font-medium text-primary hover:underline">
                      Terms
                    </Link>{' '}
                    and{' '}
                    <Link to="#" className="font-medium text-primary hover:underline">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </Label>
                {errors.acceptTerms && (
                  <p className="animate-in text-xs font-medium text-destructive fade-in slide-in-from-top-1">
                    {errors.acceptTerms.message}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {step === 0 ? (
          <Button
            type="button"
            onClick={next}
            className="auth-sweep group relative w-full overflow-hidden bg-gradient-to-r from-primary to-primary/85 shadow-lg shadow-primary/25 transition-all duration-200 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.985]"
            size="lg"
          >
            Continue
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Button>
        ) : (
          <Button
            type="submit"
            className="auth-sweep group relative w-full overflow-hidden bg-gradient-to-r from-primary to-primary/85 shadow-lg shadow-primary/25 transition-all duration-200 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.985]"
            size="lg"
            loading={registerAction.isPending}
            disabled={registerAction.isSuccess}
          >
            {registerAction.isSuccess ? (
              <>
                <Check className="size-4 animate-in zoom-in" />
                Workspace ready
              </>
            ) : (
              <>
                Create account
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </>
            )}
          </Button>
        )}
      </form>

      <p className="border-t border-border/60 pt-5 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
