# TenantFlow — Admin (Landlord) Manual

A plain-language guide to running your property business in TenantFlow. This is for
the **admin / property manager** — the person who owns properties and manages tenants.

> **Demo login:** `admin@tenantflow.app` / `TenantFlow@2026`

---

## 1. What the admin portal is

TenantFlow gives every landlord their own private **workspace** (organization). Inside it
you manage everything about your rentals:

- **Properties & units** — your buildings and the rooms/flats inside them
- **Tenants** — the people renting your units, and their logins
- **Billing & payments** — rent, electricity, water, penalties, and what's been collected
- **Complaints** — maintenance requests from tenants
- **Notices** — announcements you send to tenants
- **Documents** — files (agreements, receipts) you share with tenants

Everything you create is visible **only to you**. Other landlords on the same system never
see your data.

---

## 2. Getting started

### Create your workspace (first time)
1. Open the app and click **Create one** on the login screen.
2. Enter your name, a **business/organization name** (your tenants will see this), email,
   phone, and a password.
3. You're taken straight to your **admin dashboard**. Your workspace starts empty — the
   next steps fill it in.

### Sign in (returning)
- Go to **Sign in**, enter your email (or phone) and password.

---

## 3. The Dashboard

Your home screen shows the health of your business at a glance:

| Card | Meaning |
| --- | --- |
| **Collected this month** | Total payments received since the 1st |
| **Outstanding dues** | Money tenants still owe (with overdue amount highlighted) |
| **Occupancy** | % of units that are occupied |
| **Open complaints** | Requests still needing attention |
| **Properties / Tenants / Vacant units** | Portfolio counts |

You also get a **6-month collections chart** and a **recent payments** list.

---

## 4. Properties & Units

Think of it as: **Property** (a building) → contains **Units** (rooms/flats you rent out).

### Add a property
1. Sidebar → **Properties** → **Add property**.
2. Fill in name, type (apartment / house / PG / commercial), and address → **Add property**.

### Add units to a property
1. On the **Properties** page, click a property card to open it.
2. Click **Add unit** → set the unit label (e.g. "101"), floor, bedrooms, and the
   **monthly rent** + **deposit** → **Add unit**.
3. New units start as **Vacant**. A unit becomes **Occupied** automatically when you assign
   a tenant to it.

**Unit statuses:** 🟢 Occupied · 🟡 Vacant · ⚪ Maintenance.

> You can only delete a **vacant** unit or property. Offboard the tenant first (see below).

---

## 5. Tenants

### Onboard a new tenant
1. Sidebar → **Tenants** → **Add tenant**.
2. Enter their name, email, phone, and a **temporary password** (share this with them).
   Any password is accepted — there are no length or character rules.
3. Pick a **vacant unit** to assign them to. (Rent defaults to the unit's rent — you can
   override it.) Set the agreement length in months.
   - Optionally record their **electricity sub-meter** number and its **initial reading**.
     That reading is the baseline for their first bill — it is never charged as consumption.
   - Optionally attach their **Aadhaar / ID proof**. Leaving it out is fine: the tenant can
     upload it later from their own portal, and their panel shows whether it is on file.
4. Click **Add tenant**. This automatically:
   - creates their **login**,
   - marks the unit **Occupied**,
   - generates their **first month's rent bill**.
5. Give the tenant their email + temporary password. They can change the password later.

### Reference name — what *you* call them

Every tenant can carry an optional **reference name**: the name you actually think in —
"Sharma ji", "the corner shop", "101 uncle" — rather than the one on their ID.

- Set it when you add a tenant, or later from **Edit details**. Leave it blank if you do not want one.
- It shows as a chip beside their real name in the Tenants list, and comes first in every picker
  where you choose a tenant (raising a bill, adding someone to a collection), with their legal
  name in brackets so the right person is never in doubt.
- **Searching finds it** — type "Sharma" and the tenant comes up.
- It is included in the Tenants export, and in the tenant import sheet as a `referenceName` column.

> **Only you ever see it.** It is stored against the tenancy rather than against their account,
> and no tenant-facing screen, no notification and no API response includes it — so whatever you
> call them privately stays private.

### View a tenant
- Click **View** on any tenant row to open a panel with their contact details, rent,
  deposit, agreement dates, **bills**, **complaints**, their **sub-meter** (and the reading
  their next bill starts from), and whether an **Aadhaar / ID proof** has been uploaded.
- **Edit details** changes anything captured at onboarding — including moving them to a
  different unit or resetting their password.

### Offboard (move out) a tenant
- In the tenant's panel, click **Offboard tenant**. This frees their unit (back to Vacant)
  and disables their login. Their history is kept.

---

---

## Online rental agreements

Sidebar → **Agreements**. Draft the agreement, sign it, and your tenant accepts it in their own
portal — no printing, no chasing a signature in person.

### Draft it
1. **New agreement** → pick the tenant. Their rent, deposit, dates and due day are filled in from
   their tenancy, so nothing is retyped.
2. Set the notice period, any lock-in, who pays the electricity and whether maintenance is included.
3. The **Clauses** tab arrives pre-written in plain words. Edit any of them, reorder them, add your
   own, or clear them all to start from scratch.

### Sign and send
Type your full name to sign as the landlord. The agreement then appears in the tenant's portal
under **Agreement**.

### What the tenant does
They read the whole document on screen — not behind a download — tick that they have read it, and
type their own full name to sign. The name has to match the one on the agreement. If something is
wrong they can **send it back** with a note instead, which returns it to you as a draft to revise.

### After signing
- Both parties can download a PDF at any time.
- A signed agreement is **locked** — end it and issue a new one rather than editing it, so the
  copy your tenant holds can never quietly differ from yours.
- **End agreement** needs a reason. The tenant keeps their signed copy either way; their tenancy,
  rent and bills are not affected.
- Every step — drafted, sent, edited, signed, ended — is listed in the agreement's history with who
  did it and when.

### What the signature is, honestly
It records the typed name, the date and time, and the network address it was submitted from. That
is the same standard as an online acceptance anywhere else, and the document says so on its face.
Stamping and registration, where your local law requires them, remain your responsibility.

---

## Exporting your data

Every list — tenants, bills, payments, properties, complaints, staff, notices, documents and
agreements — has an **Export** button offering **Excel**, **Google Sheets**, **CSV** and **PDF**.

It exports what you are looking at, after any search or filter you have applied. Amounts come out
as plain numbers and dates in `YYYY-MM-DD`, so your spreadsheet can total and sort them without a
fight.

Google Sheets copies the rows and opens a blank sheet — press Ctrl+V (⌘V) to paste them in.

---

## Importing an existing portfolio

Sidebar → **Import**. Bring a whole portfolio in from a spreadsheet rather than typing it.

Import in three passes, in this order — units attach to a property by name, and tenants attach to
a unit:

1. **Properties** 2. **Units** 3. **Tenants**

Download the template for each, or paste your columns straight from Excel or Google Sheets. Column
headers are matched loosely, so `Property Name`, `property_name` and `propertyname` all work.

**Nothing is written until you say so.** Check the rows first and every row reports its own
verdict: **New** (will be created), **Exists** (already there, left alone) or **Problem** (with the
reason). Bad rows are skipped and the rest still import, so you can fix them and run the same sheet
again without creating duplicates.

---

## API access

Sidebar → **API access**. Keys that let your own systems — accounting, a website, a spreadsheet
that refreshes itself — read this workspace.

Create a key and **copy it immediately**: only a fingerprint is stored, so it cannot be shown
again. If you lose one, revoke it and make another. Revoking takes effect instantly.

```bash
curl https://your-app/api/v1/summary -H "X-API-Key: tf_live_…"
```

| Endpoint | Returns |
| --- | --- |
| `GET /api/v1/summary` | Portfolio totals and this month's collection |
| `GET /api/v1/properties` | Every property, with unit counts |
| `GET /api/v1/units` | Every unit and its occupancy |
| `GET /api/v1/tenants` | Active tenancies and their rent |
| `GET /api/v1/bills` | Bills — filter with `?status=`, `?from=`, `?to=` |

The API is **read-only**, deliberately. An integration that can only read cannot corrupt your
ledger at three in the morning while nobody is watching.

---

## Activity — the audit trail

Sidebar → **Activity**. Every correction ever made to a payment: what changed, who changed it,
when, and the reason they gave. Exports like every other list.

---

## 6. Billing

Sidebar → **Billing**. This is where you raise and track every charge.

### Generate monthly rent (fastest)
- Click **Generate rent**. TenantFlow creates this month's rent bill for **every active
  tenant** who doesn't already have one. Safe to click again — it won't duplicate.

### Create a one-off bill
- Click **Create bill** → pick the tenant, choose the type (rent / electricity / water /
  penalty), enter the amount, period (e.g. "August 2026"), and due date.

### Record a payment
- On any unpaid bill, click **Mark paid** to record an offline/cash payment. It moves to
  **Paid** and appears in the Payments ledger.
- Use the **All / Pending / Overdue / Paid** tabs to filter.

### Reverse a payment recorded by mistake
- On a paid bill, click **Mark unpaid** (also available from the **Payments** ledger).
- You must enter **why** — cheque bounced, wrong tenant, duplicate entry. The note is kept
  on the bill with your name and the time, and is shown beside the bill afterwards.
- The bill returns to **due** (or **overdue**), leaves the Payments ledger, and the tenant
  sees it as outstanding again.

> This is also how you unblock a utility period you need to correct: reopening a finalized
> utility bill is refused while any of its charges are paid, so reverse the payment first.

> Bills a tenant hasn't paid become **Overdue** automatically once the due date passes.

---

## 6b. Utilities — electricity, water & common charges

Sidebar → **Utilities**. Pick the property you are billing, then work in two tabs.

### Setup (once per property)
1. **Billing configuration** — choose how this property charges:
   - *Fixed amount* — every tenant pays the same electricity charge.
   - *Sub-meter based* — electricity from each tenant's meter.
   - *Sub-meter + water + common* — all three measured.
   - *Sub-meter + fixed water + fixed common* — metered power, flat water and common.
   - *Custom* — set electricity, water and common independently (each can be meter based,
     fixed, or not applicable).
   Only the fields your choice needs are shown. Changes apply to **future** periods and to
   any month still in **draft** — so you can start the month first and set water or common
   charges up afterwards; the draft picks them up. Finalized bills never change.
2. **Meters** — add a **main** meter for each provider connection (a property can have
   several), and one **sub-meter** per unit with its initial reading. The column
   *Next previous* shows the reading the next bill will start from; it advances by itself
   when you finalize a period.
   - On a sub-meter, set **Fed by which connection** — its units are billed at that
     connection's rate. With one connection it is implied; with several it is required.
   - A unit can have **more than one sub-meter** (a room and a shop, say). The tenant is
     billed for all of them, each at the rate of the connection feeding it.
   - **Common** meters (lift, pump, corridor lighting — any number of them) are the ones
     divided equally across every tenant.

### Monthly billing
1. Choose the **period** and click **Start billing for this month**. This opens a *draft* —
   nothing is charged yet.
2. Enter each connection's **current reading** and the **amount on its bill** — one row
   per main meter. Units and that connection's rate per unit are calculated for you, along
   with the blended rate across all connections.
3. Enter the **current reading** for each meter. Tenants with several meters get a row
   each, showing the connection, the rate and the amount per meter. Previous readings are
   filled in automatically.
4. Enter the **water** and **common** figures if your configuration uses them.
5. Units, rates, each tenant's amount and the totals **update by themselves** a moment
   after you stop typing — there is no recalculate button to press. As you enter sub-meter
   readings, each connection row shows how many units the sub-meters account for and how
   many are **remaining** — the property's own use (common areas, pumps, lighting) plus
   line loss. If the sub-meters ever read *higher* than the main meter, the figure turns
   red so you can re-check before billing. Anything missing or
   suspicious — a reading below last month's, a tenant with no meter, a missing bill
   amount — is listed and blocks finalization until it is resolved.
   **Save draft** keeps your progress for later; you do not need it before finalizing.
6. A summary shows the **main meter units consumed**, the **total electricity bill**, the
   rate, and how much is metered to tenants versus common areas.
7. Review the **preview** — a row per tenant with their electricity, water and common
   charge and how each was worked out — then **Finalize & generate bills** and confirm.

Those building-level figures are printed on every tenant's bill too, so anyone can see
where their rate came from.

Finalizing creates one bill per tenant (visible to them immediately, added to their dues),
locks the readings, and carries them forward to next month.

### Correcting a finalized bill
Open the period and click **Reopen for correction**, giving a reason. The generated charges
are withdrawn and the readings unlock. This is only possible while **no tenant has paid**,
and every open/save/finalize/reopen is kept in the period's **audit trail**.

> Charges created this way appear in **Billing** marked *Utility*. They cannot be edited or
> deleted there — reopen the period instead, so the bill and its calculation stay in step.

---

## 7. Payments

Sidebar → **Payments** — a read-only ledger of every payment received (tenant self-pay or
your "mark paid"), with method, date, and receipt number. Includes totals and a
this-month figure.

---

## 8. Complaints

Sidebar → **Complaints** — the queue of maintenance requests your tenants raise.

1. Use the tabs to filter (Open / In progress / Resolved).
2. Click **Manage** on a complaint to:
   - change its **status**,
   - set who it's **assigned to** (e.g. "Maintenance team"),
   - add a **resolution note**.
3. Marking a complaint **Resolved** or **Closed** timestamps it and updates the tenant's view.

---

## 9. Notices

Sidebar → **Notices** — broadcast announcements to all your tenants.

1. Click **New notice** → set a title, category (maintenance / rent / community /
   emergency), a one-line summary, and optional details → **Publish**.
2. Tenants see it instantly in their portal. Each notice shows how many tenants have read it.
3. Delete a notice with the trash icon.

---

## 10. Documents

Sidebar → **Documents** — share files with tenants.

1. Click **Upload** → choose a file (up to **3 MB**), give it a title and category.
2. Choose **who sees it**: *All tenants* or *a specific tenant*.
3. Tenants download it from their **Documents** page. Use the download/trash icons to
   fetch or remove a file.

---

## 11. Settings

Sidebar → **Settings**:

- **Organization** — your business name and **billing defaults** (currency, rent due day,
  penalty per day, grace days, support contact). These defaults apply to new tenancies.
- **Change password** — update your admin login password.

---

## 11b. Notifications

The **bell** in the top bar shows what has happened in your workspace over the last 30
days, drawn from your real records:

- payments received (who paid, how much, by which method),
- complaints raised, with their priority,
- tenants onboarded,
- notices you published,
- a single line summarising anything **overdue**.

Click a notification to jump straight to the relevant screen; it is marked read as you
open it. **Mark all read** clears the badge. Read state is stored on your account, so it
survives a refresh and follows you to another device. The feed refreshes about once a
minute and whenever you return to the tab.

---

## 12. Tips & FAQ

**How do tenants get access?** You create them (Tenants → Add tenant) and share the
temporary password. Tenants cannot sign themselves up.

**A tenant forgot their password.** Ask them to use their current password to change it in
their Settings. (A full self-service reset flow can be added later.)

**Why can't I delete a unit/property?** It's occupied. Offboard the tenant first.

**Do "Generate rent" clicks pile up?** No — it skips tenants who already have this month's
rent bill.

**Is money actually charged?** Not in this version — payments are **recorded** (marked
paid) and receipts generated. A real payment gateway can be added later.

---

*See also: [USER_MANUAL.md](USER_MANUAL.md) for the tenant-facing guide.*
