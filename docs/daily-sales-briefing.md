# Daily sales briefing

Local draft only. Leave BRIEF_ENABLED unset. No trigger is installed. No template has been submitted or approved.

## Preview

In My Daily Plan, an active Admin can expand WhatsApp daily briefing and select Run preview. The preview reads current Login and Daily Plan data. It ignores client-supplied recipients and delivery flags. Ready indicates that the daily log has no blocking event. It does not certify the sender, approval or scheduler.

## Proposed Script Properties

| Setting | Meaning |
| --- | --- |
| BRIEF_APP_URL | HTTPS application base with trailing slash. The static button adds #daily-plan and uses the existing login. Never include credentials or a session token. |
| BRIEF_TIME | HH:mm in IST, default 09:00. Choose a time before 23:30 for a full 30-minute window. |
| BRIEF_RECIPIENTS | JSON array, default empty. Use the example below only with synthetic data. |
| BRIEF_TEMPLATE | Default daily_sales_plan_v1. The draft assumes English and a static URL button. |
| BRIEF_APPROVED_TEMPLATE | Leave unset until a reviewer confirms the exact approved template, language and URL. Expected format name\|en\|https://example.org/#daily-plan with the real values. This is an operator assertion. |
| BRIEF_ENABLED | Disabled unless the exact string true is supplied. Requires separate explicit approval. |
| BRIEF_APP_SECRET | For signature validation only. Keep in protected Script Properties. |

```json
[{"username":"sam","person":"Sam","number":"919999999999","verified":true,"optIn":true}]
```

An administrator must independently confirm number ownership and specific briefing consent before adding a grant. Remove it immediately on withdrawal. Use a unique lowercase login, a single matching Sales Person, and the full WhatsApp number with country code and digits only. The existing Login number normalizer assumes India for ten local digits. Inactive, ambiguous, multi-person or multi-number accounts are skipped. Existing login permissions still apply.

## Delivery prerequisites

The draft file daily-sales-plan.template.json uses synthetic examples and a placeholder URL. Replace the URL before requesting review. Meta determines the final category and approval. Variables 1–6 are IST date, overdue, due today, hot leads, pending offers and scheduled visits. Variables 7–11 are ranked actions. A dash fills an unused priority slot. Outside scope indicates a metric unavailable under the user's module permissions. Incomplete or failed reads suppress the briefing.

After separate approval, the proposed scheduler is a five-minute Apps Script time trigger for dailyBriefingTick. The window begins at BRIEF_TIME and ends 30 minutes later or at IST midnight. The shared sender requires WA_TOKEN, WA_PHONE_ID, English WA_LANG and no WA_TEST_TO override. Do not change shared settings without reviewing existing automations.

The existing WhatsApp Log must already exist with its original headers. Visit No. holds plan:IST-date:username. Type is Daily sales briefing. Details holds a provider message ID or the earliest retry time in epoch milliseconds. A script lock protects the reservation. Only an explicit HTTP 429 allows one retry after ten minutes within the original window. Reserved, Unknown and Accepted block resends. Review uncertain outcomes manually. Retain the log and avoid renaming accounts during the delivery window.

## Receipt routing prerequisite

The default Apps Script webhook does not provide the signature header to the handler. A separate trusted relay is required for delivery confirmation. Preserve the existing inbound message route. Forward a copy of status events directly to Apps Script with action briefingReceipt, raw containing the exact original UTF-8 JSON string and signature containing the original X-Hub-Signature-256 header. Do not parse and reserialize the signed string. The handler checks the signature, sender ID and accepted message ID. Only enabled briefings accept updates. Events arriving before acceptance is logged cannot be reconciled automatically. Without verified receipts, Accepted means the API returned a message ID. It does not prove delivery.
