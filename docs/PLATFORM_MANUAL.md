# TenantFlow — Super Admin Manual

The business side of the product: how you package it, price it, sell it and hand it over.

> **Super admin login:** `owner@tenantflow.app` / `SuperAdmin@2026`
> Change this password immediately after the first sign-in (Settings → your account).

---

## 1. The three roles

| Role | Sees | Created by |
| --- | --- | --- |
| **superadmin** (you) | `/platform` — the whole business | The platform seed |
| **admin** (landlord) | `/admin` — their own workspace only | You, from the console |
| **tenant** | `/app` — their own rent and bills | Their landlord |

A super admin belongs to no organization and therefore has no tenants, no properties and no
rent. They run the platform; they are not a customer of it.

---

## 2. First-time setup

```bash
cd server
npm run seed:platform     # super admin + four starting plans + marketing copy
```

Safe to re-run: it upserts plans by slug, never touches an existing customer, and only
back-fills a subscription for a workspace that has none.

Then sign in at `/login` with the super-admin credentials — you land on `/platform`.

---

## 3. What you sell: the catalog

Every capability the product can switch on is defined once, on the server, in
[`server/src/config/catalog.ts`](../server/src/config/catalog.ts). Adding a module there makes it
immediately available to every plan, every deal and every per-customer override — the plan
builder, the pricing page comparison table and the entitlement checks all read from that one list.

Modules are grouped as **Core**, **Money**, **Operations**, **Growth** and **Platform**. A few are
marked `always: true` — they are in every plan and cannot be switched off, because the product
does not function without them.

Alongside features there are six **limits**: properties, units, tenants, staff, admin seats and
document storage. A limit of `-1` means unlimited, everywhere in the system.

Browse the whole thing, plan by plan, under **Feature catalog**.

---

## 4. Plans

**Platform → Plans.** A plan is a price, a set of modules and a set of ceilings.

- **Billing model** — flat (one price per workspace), per-unit or per-tenant (a base price plus a
  rate multiplied by how much they run).
- **Monthly / yearly price** — the gap between the yearly price and twelve monthlies is the saving
  shown on your pricing page. Leave yearly at 0 to charge exactly 12×.
- **Features** — tick what the plan includes.
- **Limits** — how far a customer can grow before they need the next tier.
- **Presentation** — badge (`Most popular`), accent colour, marketing highlights, sort order.
- **List publicly** — turn this off for a plan you only ever quote inside a deal.
- **Default plan** — where self-serve signups land, and the fallback when provisioning.

Plans are never edited for one customer. Everything bespoke lives on that customer's
subscription as an override, so the catalog stays clean and comparable.

**Duplicate** a plan to draft a variant. A plan with live customers cannot be deleted — archive it
instead, which hides it from the pricing page while leaving existing customers untouched.

---

## 5. Selling: deals

**Platform → Deals.** A deal is the sales artefact — who it is for, what they get, what they pay,
and until when.

Every enquiry from your public site lands here automatically as a **draft**, with the prospect's
details already filled in.

Build the terms across three tabs:

- **Terms** — plan, cycle, and how it is priced: list price, a percentage off, a flat amount off,
  or a custom number you struck by hand. Plus setup fee, how many months the discount holds
  (0 = forever), trial length and an expiry date for the offer.
- **Who** — an existing customer, or a new prospect. Portfolio size drives the price on metered plans.
- **Sweeteners** — modules thrown in on top of the plan, modules deliberately held back, and any
  ceilings raised for this customer alone.

Move it `Draft → Sent`, then **Accept**. Accepting is what turns terms into access:

- For a **prospect**, it creates their workspace, their owner login and their subscription in one
  step, and shows you the credentials once so you can hand them over.
- For an **existing customer**, it rewrites their subscription to exactly the agreed terms.

Accepted deals cannot be edited or deleted — they are the record of what was agreed.

---

## 6. Customers

**Platform → Customers.** Every workspace, what it is worth, and the door into each one.

**Add owner** provisions everything at once: workspace, owner login, subscription. The password is
shown once, on screen, for you to pass on — it is stored only as a hash and cannot be shown again.

Clicking a customer opens their own page at `/platform/customers/:id`. A header carries the facts
every tab needs — status, what they pay, how many modules they hold, units and tenants against
their ceilings — and below it are five tabs:

| Tab | What it controls |
| --- | --- |
| **Plan & price** | Their plan, status, cycle and trial end, plus how the price is arrived at: list price, a percentage off, an amount off, or a custom figure. What they actually pay is shown at the top, live, as you change it |
| **Access** | One row per module with a three-way control — **Plan** (follow the package), **On** (granted on top), **Off** (withheld) — and the resolved answer at the end of each row. Below it, every limit with its current usage in the same row |
| **Account** | Workspace name, tags, contact details, internal notes. Owner password reset and the suspend / restore switch sit in their own cards at the bottom |
| **Branding** | White-label name, logo and colours — picked from a swatch, not typed as an HSL triple — with a live preview of their tenants' portal beside the form |
| **Invoices** | Their platform invoices and a button to raise the current period |

Each tab saves on its own. A bar appears along the bottom only once something has changed, with
**Discard** next to **Save**; edits survive switching tabs, so checking a limit never costs you a
half-typed price. The tab is in the URL, so a link can point at the exact screen someone should
look at.

### How access is resolved

Three layers stack: the plan's features, then the subscription's grants and blocks, then the
catalog's always-on modules which nothing can remove. **Blocks beat grants** — a module in both
lists stays off, so a deliberate withholding is never undone by a stale sweetener.

Limits work the same way: the plan supplies a value, and a non-null override on the subscription
replaces it.

### Suspending

Suspending freezes a workspace for the owner *and every one of their tenants*. Reads still work;
every write is refused. Nothing is deleted, and restoring returns everyone to exactly where they
left off.

---

## 7. Finance planning

**Platform → Finance.** Your own profit and loss, separate from the rent ledger a landlord sees.

Revenue here is money **collected**, never money merely invoiced — an unpaid invoice is not income.
Against it sit your **running costs**: servers, tools, contractors, ads, anything you pay to keep
the platform going. Each cost is one-off, monthly or yearly; a yearly cost is spread across twelve
months so a single annual invoice does not read as the month the business collapsed.

From those two numbers the page derives:

| Figure | What it means |
| --- | --- |
| **Burn** | What the platform costs to run in an average month |
| **Net** | MRR minus burn — profit or loss |
| **Runway** | Months of reserve left at the current loss. Reads *Profitable* when you are not losing money, because a runway number there would be meaningless |
| **Break-even customers** | How many customers, at today's average price, would cover the burn |

The projection is a straight line drawn from the average growth of the last six months, held against
today's costs, and is labelled as an estimate on the page. It is not a forecast and does not pretend
to be one.

---

## 8. Revenue

**Platform → Revenue.** Your own receivables — separate from the rent ledger a landlord sees.

- **Raise this period** on a customer generates an invoice straight from their subscription, so the
  amount billed always matches the amount agreed. The setup fee only ever appears on their first
  invoice.
- **New invoice** creates a one-off charge — onboarding work, a migration, a custom period.
- A `due` invoice past its date reads as **overdue** automatically; recording payment on one clears
  a `past_due` subscription back to active.

Numbering, tax rate and grace period come from **Platform → Settings**.

### Correcting an invoice

Click any invoice to open it. What you can do depends on where it is:

| State | What is possible |
| --- | --- |
| **Outstanding** | Edit the lines, period, discount, tax, due date and notes. Record a payment. Void it. |
| **Paid** | **Correct** the payment — method, reference or date — leaving it settled. Or **reverse** it, which needs a reason and puts it back to outstanding, where it becomes fully editable again. |
| **Void** | Read-only. Reissue instead. |

A paid invoice cannot be edited directly, on purpose: changing the amount of something already
reported as settled would leave the record and the money disagreeing with no trace of which was
right. Reversing first makes that step explicit and recorded.

Every one of those changes is kept on the invoice itself and shown as a **History** list at the
bottom of the panel — who did it, when, what changed, and for a reversal, why. Corrected invoices
are flagged in the list so a changed figure is never a silent one. The same events also land in
**Platform → Activity**.

---

## 9. Your storefront

**Platform → Storefront** edits the public site at `/` without a deploy: headline, sub-headline,
button labels, an announcement bar, the three headline numbers, testimonials and the FAQ.

Turning **Show pricing publicly** off replaces the plan cards with a single "talk to us" panel —
useful if you would rather quote everything.

The public page also shows live figures pulled from the real database (workspaces, units, tenants,
rent processed), an interactive product explorer built from the catalog, and a savings calculator
that recommends a plan from the visitor's own portfolio size.

---

## 10. Who may open an account

**Platform → Settings → Signup mode** is the most consequential setting in the console:

| Mode | Behaviour |
| --- | --- |
| **Invite only** *(default)* | Public registration is refused. You create every owner login. |
| **Open with a trial** | Anyone may register; they land on the default plan, time-boxed. |
| **Open** | Anyone may register and goes straight onto the default plan. |

The login and registration pages follow this setting — on invite-only they point visitors at your
enquiry form instead of a signup form.

---

## 11. Activity log

**Platform → Activity.** Every provisioning, suspension, price change, plan edit and accepted deal,
with who did it and when. It exists for the awkward conversation six months from now.

---

## 12. What a landlord sees of all this

Almost nothing, deliberately. Their navigation is filtered to the modules their plan includes —
hidden, not disabled, so they see the product they bought rather than a wall of padlocks. Their
**Settings** page carries one "Your plan" card showing what they are on, what renews when, and how
much of each limit they have used, so an owner approaching a ceiling starts the upgrade
conversation themselves.

If their workspace is suspended or their trial has lapsed, the whole app is replaced by a single
clear message. Read-only screens would be more misleading than a clean stop.

---

## 13. Editing and deleting

Everything in the console can be edited and, where it makes sense, deleted — but destructive
actions ask **why**, and the answer is kept:

| Action | Gate |
| --- | --- |
| Delete a plan | A reason. Refused while any customer is on it — archive instead |
| Delete a deal | A reason. Accepted deals warn that they provisioned a live account |
| Reopen an accepted deal | A reason. Terms become editable; the customer's plan is untouched until you accept again |
| Delete an invoice | A reason. Refused on a paid invoice — reverse the payment or void it |
| Reverse a payment | A reason, kept on the invoice forever |
| Suspend a workspace | A reason, and a confirm step naming the tenant count affected |
| **Delete a workspace** | A reason of at least 8 characters, **and** the workspace name typed exactly. Shows a tally of everything that will be destroyed first |
| Delete a running cost | A reason. Historic profit figures change to match |

A deleted workspace takes every record with it — properties, units, tenancies, bills, meters,
documents, agreements, finance rows and logins — and the tally of what went is written to the
activity log before the organization row itself disappears. Any session belonging to a deleted
account is rejected on its next request rather than lingering until the token expires.

---

## 14. Exporting data

Every table in both portals carries an **Export** button covering four formats:

| Format | Notes |
| --- | --- |
| **Excel** (`.xlsx`) | A real workbook with a styled, frozen header row and sized columns |
| **Google Sheets** | Copies the rows and opens a blank sheet — one paste and they are in. See the note below |
| **CSV** | UTF-8 with a byte-order mark, so Excel reads `₹` correctly instead of mojibake |
| **PDF** | Titled, dated, paginated; landscape automatically once a table is wide |

Exports send **what is on screen** — the rows after your search and filters, with the row count on
the button so there is no doubt.

> **On Google Sheets:** there is no Google account connected to this app, so this does not push
> rows through the Sheets API. It copies the table and opens a blank sheet for you to paste into.
> If the browser blocks clipboard access it falls back to a CSV download and says so. Wiring the
> real Sheets API would need Google OAuth credentials — one function
> (`exportToGoogleSheets` in `src/lib/export.ts`) is the only thing that would change.

Money exports as a bare number and dates as ISO, because a spreadsheet can format those but cannot
un-format `₹12,000` or guess what `05/06/26` means.

---

## 15. Enforcement is real

The client hides what a plan excludes; the server refuses it. Feature gates sit on route prefixes
in [`admin.routes.ts`](../server/src/routes/admin.routes.ts), so a route added later under a gated
prefix is covered without anyone having to remember. Limits are checked *before* the write, never
after.

Refusals answer **402**, not 403 — the difference between "you may not" and "you have not paid for
this" survives all the way to the message the owner reads.
