import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { ArrowRight, AtSign, Check, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { FormField } from '@/components/ui/form-field'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/use-auth'
import { useLanding } from '@/features/platform/queries'
import { loginSchema, type LoginInput } from '@/features/auth/schemas'
import { cn } from '@/lib/utils'

/** Rows enter in sequence rather than all at once. */
const rise = (seconds: number) => ({ '--delay': `${seconds}s` }) as CSSProperties

export function LoginPage() {
  const { login } = useAuth()
  const { data: landing } = useLanding()
  // Default to invite-only while the setting loads: it is the safer of the two
  // to show, and it is also the product's default posture.
  const inviteOnly = (landing?.settings.signupMode ?? 'invite-only') === 'invite-only'
  const [shake, setShake] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '', remember: true },
  })

  // A rejected sign-in should be felt, not just read in a toast.
  useEffect(() => {
    if (!login.isError) return
    setShake(true)
    const timer = setTimeout(() => setShake(false), 500)
    return () => clearTimeout(timer)
  }, [login.isError, login.failureCount])

  // Caps lock is the quiet reason most "wrong password" attempts fail.
  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState?.('CapsLock') ?? false)

  return (
    <div className={cn('space-y-7', shake && 'auth-shake')}>
      <div className="space-y-2">
        <h1
          className="auth-rise text-[1.75rem] font-bold leading-tight tracking-tight"
          style={rise(0.08)}
        >
          Welcome back
        </h1>
        <p className="auth-rise text-sm leading-relaxed text-muted-foreground" style={rise(0.14)}>
          Sign in to pick up where you left off.
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit((d) => login.mutate(d))} noValidate>
        <div className="auth-rise" style={rise(0.2)}>
          <FormField
            label="Email or phone"
            htmlFor="identifier"
            required
            error={errors.identifier?.message}
          >
            <Input
              id="identifier"
              placeholder="you@example.com or 9876543210"
              leadingIcon={<AtSign />}
              autoComplete="username"
              error={!!errors.identifier}
              className="auth-field h-11"
              {...register('identifier')}
            />
          </FormField>
        </div>

        <div className="auth-rise" style={rise(0.26)}>
          <FormField label="Password" htmlFor="password" required error={errors.password?.message}>
            <PasswordInput
              id="password"
              placeholder="••••••••"
              autoComplete="current-password"
              error={!!errors.password}
              className="auth-field h-11"
              onKeyUp={trackCapsLock}
              onKeyDown={trackCapsLock}
              {...register('password')}
            />
          </FormField>
          {capsLock && (
            <p className="mt-1.5 flex animate-in items-center gap-1.5 text-xs font-medium text-warning fade-in slide-in-from-top-1">
              <TriangleAlert className="size-3.5" />
              Caps Lock is on
            </p>
          )}
        </div>

        <div className="auth-rise flex items-center justify-between pt-1" style={rise(0.32)}>
          <Label className="flex cursor-pointer items-center gap-2 font-normal text-muted-foreground transition-colors hover:text-foreground">
            <Checkbox
              checked={watch('remember')}
              onCheckedChange={(v) => setValue('remember', v === true)}
            />
            Remember me
          </Label>
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-primary underline-offset-4 transition-opacity hover:opacity-70 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <div className="auth-rise pt-1" style={rise(0.38)}>
          <Button
            type="submit"
            className="auth-sweep group relative w-full overflow-hidden bg-gradient-to-r from-primary to-primary/85 shadow-lg shadow-primary/25 transition-all duration-200 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.985]"
            size="lg"
            loading={login.isPending}
            disabled={login.isSuccess}
          >
            {login.isSuccess ? (
              <>
                <Check className="size-4 animate-in zoom-in" />
                Signed in
              </>
            ) : (
              <>
                Sign in
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Where new owners come from depends on how the platform is sold, so
          the invitation this page extends follows the signup mode. */}
      <p
        className="auth-rise border-t border-border/60 pt-5 text-center text-sm text-muted-foreground"
        style={rise(0.44)}
      >
        {inviteOnly ? (
          <>
            Do not have a workspace yet?{' '}
            <Link to="/#contact" className="font-semibold text-primary underline-offset-4 hover:underline">
              Talk to us and we will set one up
            </Link>
          </>
        ) : (
          <>
            New to TenantFlow?{' '}
            <Link
              to="/register"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </>
        )}
      </p>
    </div>
  )
}
