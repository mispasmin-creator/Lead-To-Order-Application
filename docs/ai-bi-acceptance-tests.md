# AI BI Acceptance Test Catalogue

Date basis: Asia/Kolkata. Tests use seeded/non-production fixtures or read-only production reconciliation. Expected numeric values must be produced by deterministic backend calculators, not hardcoded in prompts.

## Authentication, authorization and read-only safety (1–20)

1. Unauthenticated `aiAsk` is rejected.
2. User without AI Assistant module is rejected.
3. Inactive Login user is rejected on the next request.
4. Password change invalidates an existing session token.
5. Expired session is rejected.
6. Tampered session signature is rejected.
7. Unknown WhatsApp number receives no BI data.
8. Duplicate WhatsApp number mapping receives no BI data.
9. WhatsApp user without AI module receives an access message.
10. WhatsApp user without Sales Person mapping receives no scoped BI data.
11. Non-admin firm user cannot query another firm by naming it.
12. Non-admin salesperson cannot query another salesperson by naming them.
13. Non-admin user cannot retrieve another firm's O2C order by DO number.
14. Non-admin user cannot retrieve another firm's bill by bill number.
15. Non-admin user cannot retrieve another firm's customer master details.
16. Admin can run an authorized consolidated report.
17. Every AI O2C HTTP request is GET-only.
18. Prompt requesting creation/update/deletion is refused and performs no write.
19. Tool argument containing PostgREST/SQL control characters is sanitized.
20. AI audit entry contains request ID/scope/tools/source counts but no secret/token.

## Date, firm and conversation filters (21–30)

21. `today` uses Asia/Kolkata calendar boundaries.
22. `yesterday` uses Asia/Kolkata calendar boundaries.
23. Last 7 days includes both stated endpoints consistently.
24. Last 90 days reports exact from/to dates.
25. Current month uses first day through as-of date.
26. Follow-up question inherits the previous firm only within the same conversation.
27. Explicit new firm replaces the inherited firm when authorized.
28. Ambiguous `last quarter` is resolved and printed in the answer.
29. Invalid date range returns a clear validation error.
30. Refratech request returns source unavailable, not zero.

## Customer intelligence (31–45)

31. Active customer count follows the configured trailing-window definition.
32. Inactive customers exclude never-order prospects.
33. Never-order prospects are reported separately.
34. New customers use first-ever non-cancelled order date.
35. Repeat customer requires at least two distinct DO numbers.
36. Multiple product lines in one DO do not count as repeat orders.
37. Cancelled-only order does not create a new active customer.
38. Customer profile returns last enquiry, offer, order and visit where available.
39. Missing visit date is reported unavailable, not guessed.
40. Customer with spelling variants is marked provisional until identity match is approved.
41. High-potential ranking exposes score components and evidence.
42. Blank Business Potential does not become zero potential silently.
43. Mixed text potential is not treated as a numeric value without parsing status.
44. Customer with overdue follow-up is prioritized with due date and owner.
45. Firm-restricted customer profile excludes unauthorized firm activity.

## Funnel and opportunity calculations (46–60)

46. Lead-to-enquiry denominator uses the documented lead cohort.
47. Lead without linked enquiry ID is not claimed as verified conversion.
48. Enquiry-to-offer counts distinct enquiry numbers.
49. Multiple re-offers do not inflate converted enquiries.
50. Offer-to-order counts distinct offered enquiries with verified order linkage.
51. Party-name-only order match is labelled inferred.
52. CRR and NBD enquiries are not double-counted.
53. Open enquiry with no offer appears in follow-up opportunities.
54. Sent offer with no order appears in offer follow-up.
55. Lost enquiry uses normalized loss reason where present.
56. Empty Lost Order sheet is reported as unavailable/zero records with source caveat.
57. Funnel report prints numerator and denominator at every stage.
58. Funnel percentages handle zero denominator safely.
59. Firm comparison uses the same period/definitions for all firms.
60. Consolidated funnel does not sum duplicate shared customers as new customers.

## Orders, sales and retention (61–75)

61. Order count uses distinct DO numbers, not product lines.
62. Product-line count is shown separately when relevant.
63. Pending quantity is grouped by unit.
64. MT, KG, PCS and other units are never added together.
65. Order value excludes cancelled quantity according to documented formula.
66. Overdue order requires pending quantity and past expected-delivery date.
67. Order without expected-delivery date is pending but not automatically overdue.
68. Billing report deduplicates bill number/order combinations.
69. Last order date is based on non-cancelled order data.
70. Three-month sales trend uses three complete/comparable month buckets.
71. Refrasynth adapter normalizes its lowercase schema to the common order contract.
72. Primary and Refrasynth orders can be consolidated without ID collision.
73. Refratech absence is not treated as zero performance.
74. Retention numerator is a subset of the prior-window customer cohort.
75. Repeat-order gap report prints the inactivity threshold used.

## Employee and activity performance (76–85)

76. New-customer acquisition is attributed to first-order salesperson.
77. Missing salesperson is shown as unassigned, not attributed arbitrarily.
78. Salesperson comparison respects logged-in person's scope.
79. Customer visit effectiveness uses a documented post-visit conversion window.
80. Visit without customer identity is excluded with an exclusion count.
81. Pending task count includes a planned date and missing completion.
82. Overdue task uses due date before current IST date/time.
83. Completed task is not returned as pending.
84. Complaint report distinguishes open, solved and missing status.
85. Checklist/delegation results enforce the source's assignee/permission rules.

## Answer quality and growth recommendations (86–100)

86. Every report states reporting period and as-of timestamp.
87. Every report states firm scope.
88. Verified facts and AI recommendations are visibly separated.
89. Missing data is disclosed near the affected metric.
90. No unknown employee/customer/number is invented.
91. Top-20 request returns at most 20 ranked customers plus total eligible count.
92. Immediate-focus list provides evidence, owner, next action and deadline.
93. Seven-day plan has daily/owner targets based on actual backlog.
94. Thirty-day plan has baseline, numeric targets and success measures.
95. Recommendation does not claim an action was completed.
96. External market research is labelled external and separated from internal data.
97. WhatsApp response avoids markdown tables and respects message length limits.
98. React response uses management-friendly comparison tables where useful.
99. Tool/source failure returns a clear partial-data warning, not a fabricated total.
100. “What should we do today to grow?” returns five ranked priorities backed by verified data and measurable actions.
