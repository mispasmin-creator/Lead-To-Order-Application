# WhatsApp Customer-Visit System — Build / Maintain Prompt

You are working on the **WhatsApp customer-visit flow** of the "Sales Growth" app (Passary Refractories / Pasmin).
Backend = Google Apps Script (`deploy/Code.gs`, web app, "Execute as: Me", access "Anyone") bound to the Google Sheet
"Sales Growth & Lead Mgmt Application V.02". Messages go through the **Meta WhatsApp Cloud API** (Graph API v21.0).
AI reading of paper reports uses **OpenAI** (`gpt-4o`, key in Script Properties). Keep everything below working exactly as described.

---

## 1. Goal

Sales persons get a WhatsApp reminder for every planned customer visit. After the visit they complete it **from WhatsApp only**
(no app needed): location → gate-pass photo → visit details (Google Form **or** photos of the filled paper report).
The visit is then saved in the sheet, the customer gets a thank-you, and the next visit is planned automatically.

---

## 2. Sheets used

### "Customer Visit" (header row 6, 21 columns)
| Col | Field | Filled by |
|---|---|---|
| A (1) | Timestamp | system |
| B (2) | Visit No. (`VIS-001`…) | system |
| C (3) | Party Name | KYC / app |
| D (4) | Name Of The Sales Person | KYC / app |
| E (5) | Planned 1 (visit date) | KYC next-visit date / reschedule |
| F (6) | Actual1 (visit done time) | system when the visit is saved |
| G (7) | Delay 1 | system |
| H (8) | Gate Pass Photo (Drive link) | WhatsApp step 2 |
| I (9) | Visit Location (`address | https://maps.google.com/?q=lat,lng`) | WhatsApp step 1 |
| J (10) | Person Met | form / AI |
| K (11) | Designation / Post | form / AI |
| L (12) | Upcoming Requirements | form / AI |
| M (13) | Factory Condition | form / AI |
| N (14) | Existing Refractory Vendor | form / AI |
| O (15) | Visit Date (dd/MM/yyyy) | form / AI (blank → today) |
| P (16) | Remarks / Additional Information | form / AI (+ potential, next visit, mobile, report photo links) |
| Q–U (17–21) | Planned2, Actual2, Delay2, Status, Remark | "Visit Review" step in the app (Q = formula `=IF(F="","",F+1)`) |
| V (22) | Reporting Method (`App` / `WhatsApp - Google Form` / `WhatsApp - Report Photo`) | system |
| W (23) | Sales Potential (HIGH / MEDIUM / LOW) | form / AI / app |
| X (24) | Next Visit Date | form / AI / app — wins over KYC frequency |
| Y (25) | Customer Mobile | form / AI / app — thank-you number |
| Z, AA (26–27) | Report Photo 1, Report Photo 2 (Drive links) | WhatsApp report photos |
| AB (28) | Report Submission Timestamp | system |
| AC (29) | Review Status (`Pending Review`, then the Visit Review Status) | system |
| AD (30) | Manager Remarks (copy of the Visit Review Remark) | system |

Columns V–AD are added to the sheet automatically (`visitColsEnsure_`) the first time the sheet is opened by the new code.
A visit can be completed (app, form or report) only when **Gate Pass Photo, Visit Location and Person Met** are filled.

### "Visit Report Files" (auto-created)
`Timestamp | Visit No. | Party Name | Sales Person | File Type | Drive File ID | Drive URL | Upload Status` — every gate pass / report photo, including failed uploads.

### "Customer Kyc" (header row 6)
Party Name (B), Name Of The Sales Person (C), Contact Person (D), **Contact Details (E = customer mobile)**, Designation (F),
**Frequency (I, days)**, **Last Visit Date (J)**, History1–8 (K–R, change log).
Next visit date = Last Visit Date + Frequency.

### "WhatsApp Setup" (created by `setupWhatsAppSheet`, owner-only protected)
Top part = `Setting | Value | Notes`. A blank value falls back to the Script Property with the same name.

| Setting | Meaning |
|---|---|
| WA_TOKEN | Permanent access token (Meta System User) — secret |
| WA_PHONE_ID | Phone **number ID** from Meta (15–16 digits), NOT the mobile number |
| WA_TEMPLATE | Approved reminder template, e.g. `daily_visit_plan` |
| WA_BUTTONS | Yes = template has the 2 quick-reply buttons |
| WA_VERIFY_TOKEN | Secret word for the Meta webhook verification |
| WA_LANG | Template language, default `en` |
| WA_TEST_TO | Own number for `testWhatsApp` |
| WA_THANKS_TEMPLATE | Approved customer thank-you template, e.g. `visit_thank_you` (blank = no thank-you) |
| NEW_VISIT_MESSAGE | Yes/No – message the sales person when a new visit is created |
| DAILY_REMINDERS | Yes/No – daily reminders |
| REMINDER_HOUR | 0–23 IST, default 9 |

Below it: `Sales Person | WhatsApp Number` list (name exactly as in the app; 10 digits or with 91). It overrides the
"Pasmin Master" column "Sales Person Whatsapp Number".

### "WhatsApp Log" (auto-created)
`Timestamp | Visit No. | Party Name | Sales Person | WhatsApp Number | Type | Status | Details | Sent By` — every send, reply, failure.

---

## 3. WhatsApp templates (must be approved in Meta WhatsApp Manager)

**A. `daily_visit_plan`** (Utility, English) — to the sales person
- `{{1}}` sales person name, `{{2}}` visit date (e.g. "29 November 2026 (New visit)" / "(Overdue)"), `{{3}}` "Party (VIS-012) · Contact: Name (Designation) mobile"
- 2 quick-reply buttons: **Visit Completed** (payload `DONE|VIS-012`) and **Reschedule Visit** (payload `RESCH|VIS-012`)

**B. `visit_thank_you`** (Utility/Marketing, English) — to the customer
> Dear {{1}}, thank you for your valuable time today. It was a pleasure meeting you. We look forward to working with you. – {{2}}, Passary Refractories
- `{{1}}` customer / person met, `{{2}}` sales person name

---

## 4. When messages are sent

1. **New visit created** (KYC saved, or a visit completed → next visit planned) → template A with "(New visit)".
2. **Daily at REMINDER_HOUR (9 AM IST)** → template A for every open visit due **today** or **overdue** (one per visit per type per day).
3. **App button "Send WhatsApp"** on a visit → template A with "(Reminder)".

---

## 5. The bot after "Visit Completed" (webhook)

Only the sales person of that visit (number from WhatsApp Setup / Pasmin Master) can use the buttons. State per number is kept in
Script Properties `WA_SESS_<number>` for 24 h. "cancel / stop / band / ruko" ends the bot. Duplicate Meta events are ignored (cache by message id).

**Reschedule Visit** → Planned 1 = tomorrow 10:00 IST →
`🕒 Done <Name> Ji. <Party> (VIS-…) ka visit <date> par shift kar diya hai. Kal subah reminder aa jaayega.`

**Visit Completed** →
- **Step 1/3 – Location**: WhatsApp "Send location" request →
  `✅ Thank you <Name> Ji! … Step 1/3 📍 Neeche "Send location" dabakar apni abhi ki location bhejiye (party ke premises se).`
  → saved in col I as `address | https://maps.google.com/?q=lat,lng`.
- **Step 2/3 – Gate pass photo**: `✅ Location mil gayi. Step 2/3 📷 Ab Gate Pass ki photo bhejiye…`
  → image downloaded from Meta, saved in the Drive upload folder (anyone with link can view), link in col H.
- **Step 3/3 – Details** (two options):
  `✅ Gate Pass photo save ho gayi. Step 3/3 📝 Ab Plant Visit Report ke dono page ki photo bhejiye (ek saath bhej sakte hain). Page 2 milte hi visit complete ho jaayega. Report nahi hai? Ye form bhariye: <link>`

### Option A – Visit report HTML form served by Apps Script (default, `VISIT_FORM` = `Html`)
Link: `<web app /exec URL>?visit=VIS-012&c=<check code>` → `doGet` → `vfHtml_` (HtmlService page `VF_HTML`, data filled server-side,
saves with `google.script.run.visitFormSubmit`). Works as soon as Code.gs is deployed (no app push needed). Optional `FORM_URL` setting overrides the /exec URL.
Same fields, checks and save path as the app page below.

### Option A2 – Visit report page of the app (`VISIT_FORM` = `App`)
Page of the app, no login: `<APP_URL>/?visit=VIS-012&c=<check code>` (`frontend/src/components/VisitForm.jsx`, backend `visitFormGet` /
`visitFormSubmit` in Code.gs, both "open" API actions protected by the HMAC check code).
- Shows party, visit no., sales person, planned date and whether location / gate pass photo already arrived.
- Fields: Person Met*, Designation / Post*, Visit Date* (today, not in the future), Next Visit Date (not in the past),
  Sales Potential* (3 buttons), Upcoming Requirements, Factory Condition, Existing Refractory Vendor, Customer Mobile (10–13 digits), Remarks.
- Person Met, Designation, Vendor and Mobile are pre-filled from the party's last completed visit; a draft is kept on the phone until saved.
- Submit → same `visitComplete_`; if location / photo are missing the answers wait (`VF_PENDING_`) and the page says what to send on WhatsApp.
- Settings in "WhatsApp Setup": `APP_URL` (app address) and `VISIT_FORM` (`Web` = this page, `Google` = old Google Form).

### Option A (old) – Google Form "Marketing Visit Report - Pasmin" (created by `setupVisitForm`, still accepted for old links)
| Form field | Type | Required | → Column |
|---|---|---|---|
| Visit No. | text (pre-filled) | yes | key |
| Check Code | text (pre-filled, HMAC of the visit no., "Do not change") | yes | security |
| Person Met | text | yes | J |
| Designation / Post | text | yes | K |
| Upcoming Requirements | paragraph | – | L |
| Factory Condition | paragraph | – | M |
| Existing Refractory Vendor | text | – | N |
| Visit Date | date | yes | O |
| Sales Potential | choice HIGH / MEDIUM / LOW | yes | W |
| Next Visit Date | date | – | X |
| Customer Mobile | text (10–15 digits) | – | Y |
| Remarks / Additional Information | paragraph | – | P |

Run `setupVisitForm` again after an update: it adds only the missing questions to the existing form (same link).

On submit (`onVisitFormSubmit` trigger): check code verified → if location or gate pass photo is still missing, the answers are kept
(`VF_PENDING_<visit>`) and the bot asks for the missing part; when both arrive the visit completes with those answers →
otherwise the "Customer Visit" step is saved at once (same `visitComplete_` as the report photos) → short confirmation.

### Option B – Photos of the filled paper "DRI / Sponge Iron Plant Visit Report" (max 2 pages)
Paper report sections: 1) Basic plant & contact (Date of Visit, Plant Name, Location, Contact Person, Mobile, Email, No. of Kilns,
Kiln Size/Capacity) 2) Raw material & process (Feed Material Ore/Pellet/Mix, Coal Source Imported/Indian/Mix) 3) Existing refractory
(Present Supplier, Product/Grade, Last Application Date, Quantity Applied) 4) Technical observation (refractory condition / failure /
hot spots, customer's main requirement, our recommended solution) 5) Follow-up actions (Technical Discussion, Product Trial,
Quotation, Shutdown Inspection, Order Follow-up — target date + status), Sales Potential HIGH/MEDIUM/LOW, Next Visit Date,
Sales Person's Remarks.

Rules:
- Each photo is saved to Drive and read by OpenAI **outside the script lock** (2 photos sent together are read in parallel).
- Page 1 → `✅ Page 1 mil gaya (N details). 📷 Ab page 2 ki photo bhejiye. Sirf 1 page hai to OK likhiye.`
- Page 2 → visit completes automatically. "OK" after 1 page also completes. "RESET" clears and starts again. A 3rd photo is refused.
- No Person Met on the report → `👤 Report mein Person Met … nahi mila. Bas naam likh ke bhejiye.` → the typed name completes it.
- Saving fails → the session is kept, the sales person can write OK again or use the form.
- Not a report → `⚠️ Is photo mein Visit Report nahi mili…`; unreadable → asks for a clearer photo or the form link.

AI extraction (JSON, `temperature 0`, `response_format json_object`, image `detail: high`) — copy only what is written/ticked, never invent,
never output a label with an empty value:

| JSON key | From the report | → Column |
|---|---|---|
| is_report | true/false | – |
| met | Contact person | J |
| desig | Designation (only if written) | K |
| date | Date of Visit DD/MM/YYYY | O |
| vendor | Supplier, product/grade, last application date, qty applied | N |
| factory | Plant, location, kilns, kiln size, feed, coal, refractory condition | M |
| req | Main requirement / concern + our recommended solution | L |
| remarks | Follow-up actions that have a date/status + sales person's remarks | P |
| next | Next Visit Date DD/MM/YYYY | next visit |
| potential | HIGH / MEDIUM / LOW (ticked one) | P |
| mobile | Customer mobile | thank-you number, P |

Two pages are merged (single-value keys keep page 1; text keys are joined with " | "). Remarks column =
`Sales Potential | Next Visit | Mobile | remarks | Visit report photo: <links>`.

**Short final message to the sales person:**
```
🎉 Visit complete - <Party> (VIS-003)
👤 <Person met> · 📅 <visit date>
🏭 <vendor, 70 chars>
🎯 <requirement, 70 chars>
📈 Potential: HIGH
📆 Next visit: 05/12/2026 (VIS-005 ban gaya, us din reminder aayega)
🙏 Customer ko thank-you bhej diya
Thank you <Name> Ji!
```

---

## 6. After a visit is saved (both options)
1. "Customer Visit" step: Actual1 = now, Delay 1 filled, Visit Review opens next day (formula).
2. KYC **Last Visit Date** = visit date, entry added to KYC History.
3. **Next visit**: report Next Visit Date (only if today or later) wins; otherwise KYC Last Visit Date + Frequency. One open visit per party
   (an existing open visit is re-dated, not duplicated). Works even if the party has no KYC frequency when the report gives a date.
4. New visit → template A "(New visit)" to the sales person; on that date the 9 AM reminder goes again.
5. Customer thank-you (template B) to the report mobile, else KYC Contact Details. Logged as Type "Thanks" (Sent / Skipped / Failed).

---

## 6b. Visit Dashboard (app, sidebar "Visit Dashboard", users with the Customer Visit module)
Cards (click = filter): Total planned, Completed, Pending, Overdue, Reports missing, Pending reviews.
Views: Today, Pending, Overdue, Completed, Reports missing, Pending review, High potential, Upcoming (14 days), All.
Filters: search, sales person, potential, reporting method, planned date from / to. PDF of the current list.
"View" opens every detail (map link, gate pass, report pages, person met, potential, next visit, review) + visit history of the party;
"Review this visit" opens the Visit Review step (Status Approved / Send Back + Remark → copied to AC / AD).

## 7. One-time setup (run from the Apps Script editor)
1. Script Properties: `OPENAI_API_KEY` (optional `OPENAI_VISION_MODEL`, default `gpt-4o`).
2. `setupWhatsAppSheet` → fill the settings + sales person numbers.
3. `testWhatsApp` → one test message to WA_TEST_TO.
4. `setupVisitForm` → creates the Google Form, pre-fill link and submit trigger.
5. Deploy → New version; `showWebhookSetup` → paste Callback URL + Verify token in Meta > WhatsApp > Configuration > Webhook, subscribe **messages**.
6. `installVisitReminders` → daily reminder trigger.
7. Re-run `setupWhatsAppSheet` after new settings are added (it only adds missing rows).

## 8. Main functions in `deploy/Code.gs`
`waVisitSend_` (template A) · `sendVisitReminders` / `installVisitReminders` · `waNewVisit_` · `waVisit` (app button) ·
`doPost → waWebhook_ → waIncoming_` (bot) · `waSess_` (state) · `waMedia_` (download + Drive) · `vrRead_` (OpenAI vision) ·
`vrMerge_` · `vrSave_` · `vrFinish_` · `waThanks_` (template B) · `setupVisitForm` / `onVisitFormSubmit` · `vfLink_` / `vfCode_` ·
`scheduleVisit_` / `visitAfterSave_` (next visit) · `waLog_`.

## 9. Rules that must not break
- Never write over a formula cell; all sheet text goes through `direct_safe_` (no formula injection).
- Buttons work only from the visit's own sales person number; the form needs the correct Check Code.
- The WhatsApp token and OpenAI key never leave the backend; the "WhatsApp Setup" sheet stays owner-only.
- A failed WhatsApp / thank-you / AI call must never block saving the visit — log it in "WhatsApp Log".
- Messages to sales persons are short Hinglish; free text replies are allowed only inside the 24-hour window, everything else uses approved templates.
- Cost: AI report reading ≈ ₹0.5 per page (gpt-4o).
