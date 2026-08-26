# Utility Billing Module — Analysis, Design & Plan

Electricity (one or more main meters + tenant sub-meters), water and common
charges for the Smart Rent Management System (TenantFlow).

---

## 1. What already exists

| Area | Current state | Relevance |
| --- | --- | --- |
| Auth | JWT, `requireAuth` + `requireRole('admin'\|'tenant')`, everything scoped to `org` | Reused as-is |
| Property / Unit | `Property` → `Unit` (label, floor, rent, status, `currentTenancy`) | Sub-meters attach to units |
| Tenancy | One per tenant user, denormalizes `propertyName`/`roomNumber`/`floor`, holds rent + deposit | Bill target |
| Bill | `{user, org, type: rent\|electricity\|water\|penalty, period, amount, dueDate, paidOn, method, status, receiptNo}` | **Payment ledger** — reused |
| Payments | Derived from paid `Bill`s (`markBillPaid`) | Utility bills flow into it |
| Documents | `Document` (base64 dataUrl, `category`, `audience: all\|tenant`, `tenant`) | Aadhaar storage |
| Frontend | React + Vite + TS, react-query (`adminKeys`), RHF + zod, shadcn-style UI kit, `PageContainer` pages under `src/pages/{admin,tenant}` | New screens follow it |

### Conflicts found

1. **`Bill.type` has no `common`.** Utility totals must land in the existing
   ledger so dues/payments/dashboards keep working. → add `common` to the enum
   (additive, no migration needed).
2. **`generateRent` and manual `createBill` can already create an
   `electricity`/`water` bill** for a tenant-period. That would double-charge
   next to a finalized utility run. → utility-generated bills are tagged
   (`source: 'utility'`, `utilityBill` ref); finalization refuses if a finalized
   run already exists for the property-period, and the manual bill list shows
   utility-sourced bills as locked (they can only be changed by reopening the run).
3. **No per-property configuration store exists** — `Organization.settings` is
   org-wide. Billing method is a per-property decision (a PG and a shop block bill
   differently). → new `UtilityConfig` collection keyed by property, seeded from
   defaults on first read.
4. **`Bill.period` is a free-text label** ("August 2026"). Utility records need a
   sortable canonical key. → utility records store both `period` (`YYYY-MM`) and
   `periodLabel`, and write the label into `Bill.period` so existing screens are
   unchanged.

### Assumptions (called out because the spec leaves them open)

- Billing configuration is **per property**, not per tenant or per org.
- A **draft** run follows the property's live configuration (owners commonly open
  the month, then set water/common up). **Finalizing** is what freezes it — from
  then on the run keeps the configuration it was billed with.
- One **billing run per property per period**; it produces one **utility bill per
  active tenancy** in that property.
- Water metered mode splits the property water amount **equally**, unless tenants
  have water sub-meters and allocation is set to `submeter` (then by consumption).
- With several water/common connections, their amounts are **added up** first and
  the total is then split by the configured rule.
- Common metered mode always splits **equally** across every tenant — that is what
  common meters are for. Several common meters are summed first, then split.
- Rounding: 2 decimals; the equal-split remainder goes to the last tenant so the
  parts always sum exactly to the total.
- A finalized run can be **reopened** only while none of its bills are paid. A payment
  recorded by mistake can be reversed (**Mark unpaid**, reason required and audited),
  which then allows the period to be reopened.

---

## 2. Domain model

```text
Organization
└── Property ──── UtilityConfig        (1:1, how this property bills)
      ├── Meter (scope: main|sub, kind: electricity|water|common)
      │     └── MeterReading (period, previous, current, consumption)
      ├── Unit ── Tenancy ── User
      └── BillingRun (period, draft|finalized)
            └── UtilityBill (one per tenancy — immutable after finalize)
                  └── Bill[]  (existing ledger rows: electricity / water / common)
```

### Collections

**`Meter`** — `org, property, kind, scope, label, unit?, parentMeter?,
initialReading, initialReadingDate, lastReading, lastReadingDate, status, notes`.
`lastReading` is the carry-forward source: next period's *previous* reading is
`lastReading ?? initialReading`. The owner never types a previous reading.

A property may have **any number of main meters** per utility — one per provider
connection — and a unit may have **any number of sub-meters**. A sub-meter's
`parentMeter` names the connection that feeds it, and its units are billed at
**that connection's own rate** (`amount ÷ units`) — never a property average.
With a single connection the link is implied; with several it is required, and a
sub-meter left unassigned blocks the run rather than being priced at a blended
rate. The blended figure is still reported, for display only.

**A tenant is responsible for every meter fitted to their unit.** A room and a
shop on separate meters are two lines on one bill, each priced by its own
connection. Only **common** meters (also any number of them) are divided across
all tenants.

**`MeterReading`** — `org, meter, property, tenancy?, period, periodLabel,
previousReading, currentReading, consumption, readingDate, status,
overrideReason?, billingRun?, recordedBy`. Unique on `(meter, period)`.

**`UtilityConfig`** — `org, property (unique), method, electricity{mode, fixedAmount,
rateSource, manualRate}, water{mode, fixedAmount, allocation}, common{mode,
fixedAmount}`. The five named methods are **presets that write the three component
modes** — the engine only ever reads the components (architectural rule 1).

**`BillingRun`** — `org, property, period, periodLabel, status, dueDate,
configSnapshot, mains[], electricity{...}, water{...}, common{...}, totals,
audit[], createdBy, finalizedBy, finalizedAt`. Unique on `(org, property, period)`.
`mains[]` holds one entry per connection (`meter, kind, label, previousReading,
currentReading, units, amount, rate`); the `electricity`/`water`/`common` blocks
carry the property totals, which are the sum of those parts — or figures typed
directly when a utility has no meter recorded at all.

**`UtilityBill`** — the frozen, printable record: `run, tenancy, user, period,
billNo, tenantName/roomNumber/propertyName, electricity{...}, water{...},
common{...}, total, status, bills[]`. Historical bills are **never recomputed**
(architectural rule 3) — every number used at finalization is stored here.

---

## 3. Calculation engine

`server/src/services/billing-engine.ts` — pure functions, no DB, no Express, no
React. Input: config + main-bill inputs + per-tenant readings. Output: per-tenant
component results, totals, and a list of **issues** (blocking vs warning).

```text
calculateRun({ config, electricity, water, common, tenants })
  → { rate, tenants: [{ tenancyId, electricity, water, common, total }], totals, issues }
```

The API returns this structure to the client, which renders it. The frontend
never recomputes a charge (architectural rule 2). Finalization refuses while any
`blocking` issue is present.

Validation encoded in the engine: missing reading, `current < previous` without an
override reason, missing main bill amount for metered electricity, zero main units,
no tenants, and (as a warning) sub-meters reading higher than their main.

The engine also returns **allocation**: per connection, how many units its
sub-meters account for (`allocatedUnits`) and how many are left over
(`remainingUnits` — common-area use and line loss), plus a property-wide
`electricityAllocation` / `waterAllocation` summary. Consumption from sub-meters
not tied to any connection is reported as `unattributedUnits`, which only matters
when a property has more than one connection.

Unit labels, meter serials and room numbers are ordered **naturally** (2 before
10, A-2 before A-10) wherever they are listed.

---

## 4. API (follows the existing `/api/admin` + `/api/tenant` convention)

```text
GET   /admin/properties/:id/utility-config     PUT  /admin/properties/:id/utility-config
GET   /admin/meters?propertyId=                POST /admin/meters
PATCH /admin/meters/:id                        DELETE /admin/meters/:id
GET   /admin/billing-runs?propertyId=          POST /admin/billing-runs        (open draft)
GET   /admin/billing-runs/:id                  PATCH /admin/billing-runs/:id   (save draft)
POST  /admin/billing-runs/:id/preview          (recalculate unsaved figures, writes nothing)
POST  /admin/billing-runs/:id/finalize         POST /admin/billing-runs/:id/reopen
GET   /admin/utility-bills/:id
GET   /tenant/utility-bills                    GET  /tenant/utility-bills/:id
POST  /tenant/documents                        (tenant uploads their own Aadhaar later)
```

`GET /admin/billing-runs/:id` returns the saved draft **plus a live engine
preview**, so the wizard always shows server-computed numbers.

`POST /admin/billing-runs/:id/preview` recalculates over figures the owner is
still typing and saves nothing. The billing screen calls it 400 ms after the last
keystroke, which is how units, rates, per-tenant amounts and totals update as
fields are filled — without the frontend ever computing a charge (rule 2).
Finalizing saves the on-screen figures first, so what was previewed is what is
billed.

---

## 5. Phases

| Phase | Content | State |
| --- | --- | --- |
| 1 | Models: Meter, MeterReading, UtilityConfig, BillingRun, UtilityBill; `Bill.type += common`, `Bill.source` | done |
| 2 | Meter management: main + sub-meters, initial reading, carry-forward | done |
| 3 | Electricity: main bill entry, derived/manual rate, metered + fixed | done |
| 4 | Water: metered (equal / sub-meter allocation) + fixed | done |
| 5 | Common: fixed + metered, equal allocation | done |
| 6 | Configuration: 5 presets over one component model | done |
| 7 | Draft → preview → validate → finalize → immutable history (+ reopen with audit) | done |
| 8 | Tenant visibility: history, full breakdown, readings | done |
| 9 | Printing: A4 print view for owner and tenant | done |
| 10 | QA: engine unit tests (`npm test` in `server/`), edge cases | done |

Aadhaar (spec §5) rides along: optional at registration, uploadable later by
either side, status badge on the tenant record. It never blocks registration.
