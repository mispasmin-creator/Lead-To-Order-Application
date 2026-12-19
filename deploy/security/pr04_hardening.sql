-- REVIEW DRAFT. No default activation. Only for a reviewed primary O2C project.
-- Provide session settings from the approved inventory. See README.md.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=pg_catalog;
DO $migration$
DECLARE
  -- Least privilege reporting allowlist derived from Code.gs, excluding USER.
  sources text[] := ARRAY['ORDER RECEIPT','DISPATCH','DELIVERY','POST DELIVERY',
    'Material Return','po_pi_records','po_retention_records','MASTER',
    'po_logistics_plans','po_logistics_splits','SALE FORM 3'];
  targets text[] := ARRAY(SELECT jsonb_array_elements_text(current_setting('fms.reviewed_tables',true)::jsonb));
  counters text[] := ARRAY(SELECT jsonb_array_elements_text(current_setting('fms.reviewed_counters',true)::jsonb));
  t text;
  signature text;
  fn regprocedure;
  relation regclass;
  actor text;
  col_list text;
BEGIN
  IF current_setting('fms.approved_change',true) IS DISTINCT FROM 'PR04-reviewed-cutover'
    OR cardinality(targets)<14 OR NOT sources <@ targets
    OR cardinality(counters)<3
    OR cardinality(targets)<>(SELECT count(DISTINCT x) FROM unnest(targets) x)
    OR cardinality(counters)<>(SELECT count(DISTINCT x::regprocedure) FROM unnest(counters) x)
  THEN RAISE EXCEPTION 'Missing approved table/function inventory or cutover approval'; END IF;

  -- A pre-existing role may inherit unintended privileges. Require manual review.
  CREATE ROLE fms_o2c_reader NOLOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  GRANT fms_o2c_reader TO authenticator;
  GRANT USAGE ON SCHEMA public TO fms_o2c_reader;
  FOREACH t IN ARRAY targets LOOP
    relation := to_regclass(format('public.%I',t));
    IF relation IS NULL OR NOT EXISTS (
      SELECT 1 FROM pg_class WHERE oid=relation AND relkind IN ('r','p')
    ) THEN RAISE EXCEPTION 'Unknown reviewed table: %',t; END IF;
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY',relation);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC, anon, authenticated',relation);
    SELECT string_agg(quote_ident(attname),',') INTO col_list FROM pg_attribute
      WHERE attrelid=relation AND attnum>0 AND NOT attisdropped;
    EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON TABLE %s FROM PUBLIC, anon, authenticated',col_list,relation);
    IF t=ANY(sources) THEN
      EXECUTE format('GRANT SELECT ON TABLE %s TO fms_o2c_reader',relation);
      -- Dedicated server reader only. Apps Script enforces individual user scope.
      EXECUTE format('CREATE POLICY fms_o2c_read ON %s FOR SELECT TO fms_o2c_reader USING (true)',relation);
    END IF;
    FOREACH actor IN ARRAY ARRAY['anon','authenticated','fms_o2c_reader'] LOOP
      IF has_table_privilege(actor,relation,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         OR has_any_column_privilege(actor,relation,'INSERT,UPDATE,REFERENCES')
         OR ((actor<>'fms_o2c_reader' OR NOT t=ANY(sources)) AND has_any_column_privilege(actor,relation,'SELECT'))
      THEN RAISE EXCEPTION 'Unexpected inherited privileges: %, %',actor,t; END IF;
    END LOOP;
  END LOOP;
  FOREACH signature IN ARRAY counters LOOP
    fn:=to_regprocedure(signature);
    IF fn IS NULL OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=fn AND pronamespace='public'::regnamespace AND prokind='f')
    THEN RAISE EXCEPTION 'Expected reviewed public function: %',signature; END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated, fms_o2c_reader',fn);
    IF has_function_privilege('anon',fn,'EXECUTE') OR has_function_privilege('authenticated',fn,'EXECUTE')
      OR has_function_privilege('fms_o2c_reader',fn,'EXECUTE')
    THEN RAISE EXCEPTION 'Function still executable: %',signature; END IF;
  END LOOP;
END;
$migration$;
-- Rehearsal only. An approved release copy must explicitly replace this rollback.
ROLLBACK;
