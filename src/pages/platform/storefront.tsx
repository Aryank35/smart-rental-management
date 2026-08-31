import { useEffect, useState } from 'react'
import { ExternalLink, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageContainer } from '@/components/layout/page-container'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { usePlatformSettings, useUpdateSettings } from '@/features/platform/queries'
import type { PlatformSettings } from '@/features/platform/types'
import { Panel } from './components/platform-ui'

/**
 * The public site, editable.
 *
 * Everything a prospect reads before they ever speak to you lives here rather
 * than in code — so repositioning the product is an afternoon, not a release.
 */
export function PlatformStorefrontPage() {
  const { data, isLoading, isError, refetch } = usePlatformSettings()
  const [landing, setLanding] = useState<PlatformSettings['landing'] | null>(null)
  const update = useUpdateSettings()

  useEffect(() => {
    if (data && !landing) setLanding(data.landing)
  }, [data, landing])

  if (isError) {
    return (
      <PageContainer title="Storefront">
        <ErrorState onRetry={refetch} />
      </PageContainer>
    )
  }
  if (isLoading || !landing) {
    return (
      <PageContainer title="Storefront">
        <Skeleton className="h-96 rounded-lg" />
      </PageContainer>
    )
  }

  const set = <K extends keyof PlatformSettings['landing']>(
    key: K,
    value: PlatformSettings['landing'][K]
  ) => setLanding((l) => (l ? { ...l, [key]: value } : l))

  return (
    <PageContainer
      title="Storefront"
      description="The words on your public site — headline, proof, pricing and answers."
      actions={
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/" target="_blank">
              <ExternalLink /> View site
            </Link>
          </Button>
          <Button
            size="sm"
            loading={update.isPending}
            onClick={() => update.mutate({ landing })}
          >
            Save
          </Button>
        </div>
      }
    >
      <Tabs defaultValue="hero" className="space-y-4">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="hero">Hero</TabsTrigger>
          <TabsTrigger value="proof">Proof</TabsTrigger>
          <TabsTrigger value="voices">Voices</TabsTrigger>
          <TabsTrigger value="answers">Answers</TabsTrigger>
        </TabsList>

        <TabsContent value="hero">
          <Panel
            title="What they read first"
            description="The one sentence that decides whether anyone keeps reading."
          >
            <div className="space-y-3">
              <FormField label="Headline">
                <Textarea
                  rows={2}
                  value={landing.headline}
                  onChange={(e) => set('headline', e.target.value)}
                />
              </FormField>
              <FormField label="Sub-headline" hint="Two or three lines at most">
                <Textarea
                  rows={3}
                  value={landing.subheadline}
                  onChange={(e) => set('subheadline', e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Primary button">
                  <Input
                    value={landing.primaryCta}
                    onChange={(e) => set('primaryCta', e.target.value)}
                  />
                </FormField>
                <FormField label="Secondary button">
                  <Input
                    value={landing.secondaryCta}
                    onChange={(e) => set('secondaryCta', e.target.value)}
                  />
                </FormField>
              </div>
              <FormField
                label="Announcement bar"
                hint="Leave blank to hide it. Good for a launch or an offer."
              >
                <Input
                  value={landing.announcement}
                  onChange={(e) => set('announcement', e.target.value)}
                  placeholder="Onboarding is free until the end of the quarter"
                />
              </FormField>
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={landing.showPricing}
                  onCheckedChange={(v) => set('showPricing', v === true)}
                />
                <span className="text-sm">Show pricing publicly</span>
              </label>
              <p className="text-xs text-muted-foreground">
                Turn pricing off to sell entirely on enquiry — the plan cards are replaced by a
                single "talk to us" panel.
              </p>
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="proof">
          <Panel
            title="Headline numbers"
            description="Three claims a prospect can hold in their head. Shown under the hero."
            action={
              landing.stats.length < 6 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => set('stats', [...landing.stats, { label: '', value: '', suffix: '' }])}
                >
                  <Plus /> Add
                </Button>
              ) : undefined
            }
          >
            <div className="space-y-2">
              {landing.stats.length === 0 && (
                <p className="text-sm text-muted-foreground">No numbers yet.</p>
              )}
              {landing.stats.map((stat, i) => (
                <div key={i} className="grid grid-cols-[6rem_4rem_1fr_2.5rem] gap-2">
                  <Input
                    placeholder="98"
                    value={stat.value}
                    onChange={(e) =>
                      set(
                        'stats',
                        landing.stats.map((s, idx) =>
                          idx === i ? { ...s, value: e.target.value } : s
                        )
                      )
                    }
                  />
                  <Input
                    placeholder="%"
                    value={stat.suffix}
                    onChange={(e) =>
                      set(
                        'stats',
                        landing.stats.map((s, idx) =>
                          idx === i ? { ...s, suffix: e.target.value } : s
                        )
                      )
                    }
                  />
                  <Input
                    placeholder="Collection rate for owners on TenantFlow"
                    value={stat.label}
                    onChange={(e) =>
                      set(
                        'stats',
                        landing.stats.map((s, idx) =>
                          idx === i ? { ...s, label: e.target.value } : s
                        )
                      )
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => set('stats', landing.stats.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="voices">
          <Panel
            title="Customer voices"
            description="Specific beats glowing. A quote that names the job it replaced does more work than praise."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  set('testimonials', [
                    ...landing.testimonials,
                    { quote: '', name: '', role: '', location: '' },
                  ])
                }
              >
                <Plus /> Add
              </Button>
            }
          >
            <div className="space-y-4">
              {landing.testimonials.length === 0 && (
                <p className="text-sm text-muted-foreground">No testimonials yet.</p>
              )}
              {landing.testimonials.map((t, i) => (
                <div key={i} className="space-y-2 rounded-md border border-border p-3">
                  <Textarea
                    rows={2}
                    placeholder="What changed for them, in their words."
                    value={t.quote}
                    onChange={(e) =>
                      set(
                        'testimonials',
                        landing.testimonials.map((x, idx) =>
                          idx === i ? { ...x, quote: e.target.value } : x
                        )
                      )
                    }
                  />
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_2.5rem]">
                    <Input
                      placeholder="Name"
                      value={t.name}
                      onChange={(e) =>
                        set(
                          'testimonials',
                          landing.testimonials.map((x, idx) =>
                            idx === i ? { ...x, name: e.target.value } : x
                          )
                        )
                      }
                    />
                    <Input
                      placeholder="Owner, 3 buildings"
                      value={t.role}
                      onChange={(e) =>
                        set(
                          'testimonials',
                          landing.testimonials.map((x, idx) =>
                            idx === i ? { ...x, role: e.target.value } : x
                          )
                        )
                      }
                    />
                    <Input
                      placeholder="Bhubaneswar"
                      value={t.location}
                      onChange={(e) =>
                        set(
                          'testimonials',
                          landing.testimonials.map((x, idx) =>
                            idx === i ? { ...x, location: e.target.value } : x
                          )
                        )
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        set('testimonials', landing.testimonials.filter((_, idx) => idx !== i))
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="answers">
          <Panel
            title="Questions people actually ask"
            description="Answer the objection, not the easy version of it."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => set('faqs', [...landing.faqs, { question: '', answer: '' }])}
              >
                <Plus /> Add
              </Button>
            }
          >
            <div className="space-y-3">
              {landing.faqs.length === 0 && (
                <p className="text-sm text-muted-foreground">No questions yet.</p>
              )}
              {landing.faqs.map((faq, i) => (
                <div key={i} className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex gap-2">
                    <Input
                      placeholder="How do my tenants get access?"
                      value={faq.question}
                      onChange={(e) =>
                        set(
                          'faqs',
                          landing.faqs.map((x, idx) =>
                            idx === i ? { ...x, question: e.target.value } : x
                          )
                        )
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => set('faqs', landing.faqs.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="The answer, in plain words."
                    value={faq.answer}
                    onChange={(e) =>
                      set(
                        'faqs',
                        landing.faqs.map((x, idx) =>
                          idx === i ? { ...x, answer: e.target.value } : x
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </Panel>
        </TabsContent>
      </Tabs>
    </PageContainer>
  )
}
