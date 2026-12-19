# Primary O2C database security review

No database was contacted. The source evidence is deploy/Code.gs and the December audit in docs/technical-audit-ai-bi.md. That audit reports 14 exposed operational tables and three executable counter functions. The current catalog, schema owners, RLS policies, effective grants, API keys and function signatures have not been verified. No separate Refrasynth project is covered.

## Approval gates

1. Obtain approval for an inventory on a disposable clone. Run pr04_inventory.sql with a catalog reviewer. Compare the results with the primary project's exposed schemas and migration history. Capture a secure schema-only backup including existing policies, grants, role memberships and defaults. Check table owners, view owners, foreign keys, partitions, sequences, function search paths and PUBLIC grants. Do not export customer data or secrets into the repository.
2. Verify every target and the exact schema-qualified identity signatures of the counter functions. The adapter references 11 reporting sources. Add every confirmed affected relation to the inventory including private login, backup and counter tables where present. Never grant the reporting role access to USER. Review any tables missing from the historic inventory. Stop if counts or identifiers differ until the DBA reconciles them.
3. Map all existing O2C writers and readers. The draft revokes direct anon and authenticated access to the reviewed targets and counters. This will interrupt clients that rely on those privileges. Prepare and test a separate least-privilege writer path or approved tenant policies first. FMS Login users do not establish a Supabase auth.uid() relationship. No such mapping is assumed.
4. Review all public views and security-definer functions for indirect table access. Review and remove unintended future default grants for each confirmed object creator. The draft targets existing tables and named functions only. Review unexpected grants through PUBLIC or other memberships before approval. Do not deploy with unresolved indirect write or read access.
5. Only in a dedicated, approved clone session, provide the following session settings before the rehearsal. Use the reviewed catalog values, not sample identifiers.
   - fms.reviewed_tables holds a JSON array of actual public relation names, with exact case and no schema prefix.
   - fms.reviewed_counters holds a JSON array of public function signatures including argument types.
   - fms.approved_change must match the draft's explicit cutover gate.
6. Run pr04_hardening.sql in that same session. It aborts on missing inputs, inherited privileges or a pre-existing reporting role. The checked-in version ends with ROLLBACK. Rehearse the full change and role tests on a clone before preparing a separately approved release migration. Never apply this file blindly to the live project.

## Reader boundary

The proposed fms_o2c_reader is a server-only, non-login reporting role. Its SELECT policies cover all rows of the listed reporting sources. Individual firm and salesperson checks run in Apps Script. This is not per-user database isolation. Anyone with a valid reader token could read those sources. Keep the token exclusively in protected Script Properties, restrict editor access, and use an approved issuer, short lifetime, rotation and revocation process. Never give the reader signing keys. Do not use a Supabase service-role or secret API key.

Use O2C_SUPABASE_URL, O2C_SUPABASE_KEY (publishable or legacy anon) and O2C_READER_JWT (approved role token) in Apps Script. Supabase must validate signature, audience, expiration and role. The client checks role shape to reject configuration mistakes. Without a reader JWT, the existing legacy anon connection can only work while those database grants still exist. After hardening, missing or expired credentials must result in unavailable data. Confirm PostgREST supports the approved role and review API rate limits.

## Acceptance and rollback

- Test that anon and ordinary authenticated API roles have no direct access to protected tables or counters. Test both column and table privileges. Confirm the reader cannot modify rows, invoke mutating RPCs, access login data or bypass RLS.
- Verify approved O2C application writes, existing policies, scheduled jobs and reports on a clone. Reconcile authorized weekly reports, order lines, dispatch quantities, bill totals and PI records with canonical fixtures. Confirm no matching by unverified PO or DO text in restricted paths.
- Check the API returns errors on revoked reader credentials. Check cross-firm and duplicate-ID tests after each configuration change.
- Before commit, any failed check requires ROLLBACK. After a separately approved production cutover, stop affected jobs and revoke the new reader token if needed. Restore the prior server build and the reviewed grants/policies from the secured snapshot under DBA control. Do not reintroduce broad public grants as an automatic rollback. Validate access and reconcile business operations before reopening.

References: [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api) and [API keys](https://supabase.com/docs/guides/api/api-keys).
