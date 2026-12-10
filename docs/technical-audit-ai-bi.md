# Passary AI Business Intelligence — Technical Audit

Audit date: 10 December 2026 (Asia/Kolkata)

Scope: existing React application, Google Apps Script backend, Google Sheets data, WhatsApp integration, and connected Supabase order systems. All production inspection was read-only. No business record was changed.

## Executive conclusion

The existing application can be extended safely; it should not be rebuilt. The React UI already uses a server-side proxy, Apps Script already centralizes authentication/module access, and the AI already uses read-only tools for Google Sheets and the primary Order-to-Collection (O2C) database.

The product is not yet a reliable five-firm BI system for four reasons:

1. The current AI does not expose deterministic customer/funnel/retention metrics.
2. Customer identity is based on free-text party names; there is no shared `customer_id` across leads, enquiries, offers, visits and orders.
3. Refrasynth has a separate Supabase schema that is not connected to the chatbot, and no verified Refratech source was found.
4. The primary O2C Supabase project has a critical database-permission gap: RLS is disabled on the operational tables and the anonymous/authenticated roles have write privileges. In addition, existing AI O2C tools do not consistently apply the logged-in user's firm/person scope.

## Existing architecture

```text
React/Vite UI
  -> POST /api (Vercel function in production; Vite proxy in development)
     -> allowlisted action + token
        -> Google Apps Script web app
           -> Google Sheets (sales-growth modules, users, chat logs)
           -> Supabase: New_Order_To_Collection (PMMPL/PURAB/RKL/MAHANADI)
           -> Supabase: Refrasynth O2C (separate schema; not yet wired to chatbot)
           -> separate Google Sheet (checklists/delegations)
           -> OpenAI Chat Completions (server-side key, tool calls)
           -> Meta WhatsApp Cloud API/webhook
```

### Frontend and API

- React/Vite is retained. The AI screen is `frontend/src/components/AiAssistant.jsx`.
- `frontend/api/index.js` is a server-side proxy. It validates the action allowlist and forwards `{action, payload, token}` to Apps Script.
- The Apps Script URL is server configuration; OpenAI and WhatsApp secrets are not exposed in React.
- The backend action map is explicit. Unknown actions are rejected.

### Authentication and authorization

- Login users are stored in the `Login` sheet.
- Passwords saved from the app use salted SHA-256; legacy plain-text passwords are still accepted.
- Session tokens are HMAC-signed and valid for 30 days, with daily sliding renewal. Users are re-read on every request, and a password change invalidates existing tokens.
- Module access uses `canSheet_()`.
- Google Sheet row access uses configured firm and sales-person columns through `recordOk_()` / `aiRows_()`.
- WhatsApp questions are accepted only when the sender number maps to exactly one active Login user. The same application permissions are then used. The limit is 30 questions per number per hour.
- Apps Script is deployed as `ANYONE_ANONYMOUS`; security therefore depends on action authentication and webhook/form secrets. The WhatsApp webhook payload path is processed before session authentication, which is normal for Meta webhooks but must be protected by signature verification (currently missing).

## Verified data sources and current coverage

Counts below are an audit snapshot, not permanent KPIs.

| Source | Coverage verified | Snapshot |
|---|---|---:|
| Lead | PMMPL, RKL, PURAB | 222 rows; 165 distinct party strings |
| CRR enquiries | PMMPL, RKL | 117 rows; 61 distinct party strings |
| NBD enquiries | PMMPL, RKL, PURAB | 76 rows; 65 distinct party strings |
| Offers | PMMPL, RKL, PURAB | 73 rows; 72/73 have an enquiry number |
| Customer KYC | no firm column | 205 rows; 191 distinct party strings |
| Customer visits | no firm column | 65 rows; 50 distinct party strings |
| Lost orders | firm column exists | 0 current data rows |
| Complaint tracker | PMMPL current data | 1 row |
| Field visits | PMMPL/RKL/PURAB plus inconsistent `PMMPL (II)` | 15 rows |
| Primary O2C Supabase | PMMPL, RKL, PURAB, MAHANADI | 826 distinct DOs; 1,279 product lines |
| Refrasynth O2C Supabase | REFRASYNTH | 37 orders; 6 distinct customer strings |
| Refratech | not found in verified sources | source/configuration required |

Primary O2C snapshot by firm:

| Firm value | Distinct orders | Distinct customers | Product lines | Verified date span |
|---|---:|---:|---:|---|
| PMMPL ORDER | 358 | 90 | 521 | 28 Apr–7 Dec 2026 |
| RKL ORDER | 357 | 63 | 583 | 27 Apr–7 Dec 2026 |
| PURAB ORDER | 109 | 37 | 173 | 28 Apr–4 Dec 2026 |
| MAHANADI ORDERS | 2 | 2 | 2 | 24–27 Nov 2026 |
| REFRASYNTH (separate project) | 37 | 6 | 37 | 3 Sep–8 Dec 2026 |

Deterministic customer-calculation reconciliation on 10 December 2026 (primary O2C only, normalized party name, non-cancelled orders): 180 total customers; 116 active in the trailing 90 days; 42 first seen in the trailing 90 days; 18 inactive using the 180-day rule; and 120 with at least two distinct DO numbers. These figures intentionally exclude the separate Refrasynth source and unavailable Refratech source.

## Module and schema mapping

| Business module | Physical source | Key identifiers | Firm | Sales person | Important status/date fields |
|---|---|---|---|---|---|
| Leads | `Lead` sheet | Lead No. | Our Firm Name | Name Of The Sales Person | Enquiry Received, Enquiry Type, Next Call Date |
| CRR enquiry | `Crr` sheet | Enquiry Number | Firm Name | Name Of The Sales Person | Status, actual dates, Order Received Parallelly |
| NBD enquiry | `Nbd Enquiry` | Enquiry No. | Firm Name | Name Of Sales Person | Tracker Status, Current Stage, Order Received |
| Offer | `Offer Fms` | Offer Number, Enquiry No. | Firm Name | Sale Person | workflow actual/status fields |
| NBD calls | `Nbd Call Log` / tracker | Enquiry No. | Firm Name | Sales Person | call date, outcome, next call |
| Lead calls | `Lead Call Log` | Lead No. | Firm Name | Sales Person | call date, outcome, next call |
| Customer KYC | `Customer Kyc` | KYC Id, Party Name | **missing** | Sales Person | Customer Status, Frequency, Last Visit Date |
| Customer visits | `Customer Visit` | Visit No., Party Name | **missing** | Sales Person | Visit Date, Next Visit Date, Review Status |
| Field visits | `Field Visit` | Visit No., Party Name | Firm Name | Sales Person | outcome, enquiry, order chance, next action/date |
| Complaints | `Complaint Tracker` | Complaint No. | Firm Name | assignee/receiver | solved status, next call |
| Lost orders | `Order Not Received` | Case ID, Enquiry No. | Firm Name | responsible fields | loss reason/category, management action |
| Orders/dispatch/billing | primary Supabase | DO, PO, line `id` | Firm Name | Marketing Manager | pending/delivered/cancelled, due dates, dispatch/bill/receipt |
| Refrasynth orders | separate Supabase | UUID, `do_number` | `firm_name` | `sales_person_name` | order/dispatch/shipment timestamps |
| Checklists/delegations | separate Google Sheet | task IDs/names | source dependent | assignee | pending/overdue fields |

## Relationship mapping

| From -> To | Current join | Quality |
|---|---|---|
| Offer -> CRR/NBD enquiry | `Enquiry No.` | strong for 72/73 current offers |
| Lead -> enquiry | party/company name + lead flags | weak; resulting enquiry ID is missing |
| Enquiry/offer -> O2C order | party name or optional reference | weak; no enforced shared ID |
| KYC -> activity/order | free-text Party Name | weak; spelling variants create duplicates |
| Dispatch -> primary order | `po_id` | strong |
| Refrasynth dispatch -> order | UUID `order_id` FK | strong |
| Visit -> customer/firm | party name; no firm on customer visit | ambiguous for cross-firm customers |

## API mapping

| Boundary | Actions/use | Authorization |
|---|---|---|
| React -> Vercel/Vite proxy | allowlisted application actions | proxy validation; no business calculation |
| Proxy -> Apps Script | `action`, `payload`, `token` | HMAC session for protected actions |
| Apps Script -> Google Sheets | list/save/admin/calls/AI tools | module + row scope for configured sheets |
| Apps Script -> primary Supabase REST | GET-only O2C tools | module check; **firm/person enforcement incomplete** |
| Apps Script -> OpenAI | chat + read-only tool results | key in Script Properties; max six tool rounds |
| Meta -> Apps Script | WhatsApp webhook | phone-to-user mapping after webhook receipt; signature verification absent |

## Deterministic KPI definitions

The backend, not the model, must calculate these. Every result must include period, firm scope, numerator, denominator and exclusions.

| KPI | Definition |
|---|---|
| Lead -> enquiry | distinct eligible Lead Nos. with a verified linked enquiry / distinct eligible Lead Nos. created in cohort |
| Enquiry -> offer | distinct enquiry numbers with an Offer FMS record / distinct eligible CRR+NBD enquiry numbers |
| Offer -> order | distinct offered enquiry numbers linked to an O2C order / distinct offered enquiry numbers |
| Active customer | configurable rule; recommended: at least one non-cancelled O2C order in trailing 90 days |
| Inactive customer | previously ordered, but no non-cancelled order in trailing 180 days; never-order prospects reported separately |
| New customer | first-ever non-cancelled order falls in reporting period |
| Repeat customer | at least two distinct non-cancelled DO numbers; repeat in period means order after first-ever order |
| Retention | customers active in prior comparison window who ordered again in current window / prior-window active customers |
| Sales value | sum of backend order basic value; cancelled quantity/value excluded and units never combined |
| Pending follow-up | planned/next-action date exists, completion missing; overdue when due date is before today in IST |
| Opportunity score | deterministic weighted components with reasons; never an LLM-only number |

Lead-to-enquiry and offer-to-order cannot be reported as exact until the missing cross-module IDs are populated. Until then the assistant must label party-name matching as inferred and report match confidence.

## Missing or low-quality fields

Priority data additions (new nullable columns or bridge tables; do not rewrite historical records):

1. Canonical `customer_id` shared across KYC, Lead, CRR, NBD, Offer, Visit and O2C.
2. `source_lead_no` on CRR/NBD enquiry.
3. `source_enquiry_no` and `source_offer_no` on O2C order.
4. Firm on Customer KYC and Customer Visit, with an explicit `ALL/SHARED` option where appropriate.
5. KYC `created_at`, `updated_at`, normalized `industry_segment`, `referral_source` and owner.
6. Structured annual potential fields: amount, currency, unit/volume and confidence. Current Business Potential is mixed free text.
7. Normalized firm dictionary (`PMMPL (II)` must map explicitly, not by loose guessing).
8. Normalized loss reason and no-order reason.
9. Refratech data-source connection/configuration.
10. Data-quality status for unresolved customer-name matches.

## Security findings

### Critical

1. **Primary O2C database exposure.** RLS is disabled on 14 public operational tables. The `anon` and `authenticated` roles currently have SELECT, INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER and REFERENCES privileges on the inspected O2C tables. Three counter functions are executable by public API roles. The chatbot code only issues GET requests, but the underlying key is capable of writes if reused or leaked.
2. **O2C AI authorization gap.** The AI checks access to the O2C module, but several tools can query all firms/people when the model omits a filter. Firm/person restrictions must be injected by the backend and never accepted from the model as authority.

Do not enable RLS or revoke privileges directly in production without mapping the existing O2C application's write paths; doing so could stop order operations. Remediate through a staged migration and regression test.

### High

3. Meta webhook requests are not verified with the `X-Hub-Signature-256` application-secret signature. Phone mapping prevents ordinary unknown users from receiving BI answers, but spoofed payloads can still consume resources and interact with visit flows.
4. Apps Script has several intentionally open actions (`visitFormSubmit`, `offerMailPush`, setup/login). Each must have independent secret/nonce, expiry and rate limiting; this should be tested systematically.
5. Legacy plain-text Login passwords are accepted. Migrate them to salted hashes after a successful login or during a controlled admin process.

### Medium

6. AI source auditing is incomplete. WhatsApp messages are logged, but tool names, filters, row counts, source identifiers, model, latency and request ID are not recorded in a dedicated append-only audit log.
7. Session documentation says 12 hours while implementation is 30 days with sliding renewal. Documentation and risk policy must be aligned.
8. Supabase advisors report mutable `search_path` on 24 functions, four unindexed foreign keys, and a backup table without a primary key.

## Incremental implementation plan

### Phase 0 — safety baseline

- Add automated authorization tests for every AI tool.
- Inject allowed firm/person scope into every O2C query and derived join.
- Add an append-only AI audit log containing metadata only; redact secrets and limit stored question text.
- Add Meta webhook signature verification.
- Define a staged Supabase RLS/privilege migration with rollback and O2C application regression tests.

Exit criterion: a non-admin test user cannot retrieve another firm/person's record through any tool or prompt.

### Phase 1 — deterministic BI foundation

- Add a backend BI service/tool layer for customer counts, first/last order, repeat orders, funnels, overdue work and firm comparisons.
- Return calculation metadata: period, scope, numerator, denominator, exclusions, source and `as_of` timestamp.
- Build canonical firm mapping and customer-name normalization for provisional matching.
- Connect the Refrasynth schema through a second read-only adapter; keep schema-specific adapters behind one normalized order contract.
- Mark Refratech unavailable until its verified source is supplied.

Exit criterion: the core management questions produce reproducible totals that reconcile to source queries.

### Phase 2 — customer identity and growth

- Introduce a non-destructive customer bridge table and match-review workflow.
- Add deterministic segmentation and opportunity scoring with visible factors.
- Add acquisition, inactive, repeat, unconverted-enquiry and high-potential reports.
- Add 7-day and 30-day action plans sourced from ranked opportunities.

Exit criterion: every recommended customer includes evidence, owner, next action, deadline and measurable target.

### Phase 3 — conversation and management experience

- Preserve scoped conversation context including resolved period/firm/customer filters.
- Add report cards/export only after backend metrics stabilize.
- Add explicit labels: `Verified data`, `AI inference`, `Recommendation`, `Unavailable`.
- Add freshness timestamps and data-quality warnings.

### Phase 4 — rollout and monitoring

- Run the 100-case acceptance suite with Admin and restricted roles.
- Reconcile at least 20 sampled answers manually against Sheets/Supabase.
- Pilot with management, monitor audit logs and tune only presentation/recommendation logic—not KPI definitions.

## Initial acceptance criteria

- Read-only AI code has no create/update/delete business-data tool.
- Firm and salesperson scope is derived from the authenticated user on the backend.
- Consolidated reporting is Admin/authorized-user only.
- Every numeric answer states its period and data scope.
- Missing sources/fields produce an explicit unavailable message.
- Quantities with different units are never summed together.
- All important calculations are deterministic and independently testable.
- At least 100 business and security questions pass before production rollout.

## Increment completed with this audit

- Added backend-derived O2C firm and salesperson guards to reports and AI tools. User/model filters can narrow but cannot widen authenticated scope.
- Added a deterministic `customer_intelligence` AI tool for active/new/inactive/repeat-gap, last-order, firm-growth and three-month sales-trend reports. It returns definitions, scope, identity caveat and source coverage.
- Added append-only `AI Query Audit` metadata logging with request ID, user, channel, question, model, tool/filter/source summaries, status and duration. This is operational audit metadata, not a business-record update.
- Prepared the 100-case catalogue in `docs/ai-bi-acceptance-tests.md`.
- Verified Apps Script JavaScript syntax and the production React build. Live deployment and Supabase permission changes were not performed.
