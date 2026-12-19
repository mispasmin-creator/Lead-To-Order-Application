-- Evidence collection only. Execute separately in an approved database.
BEGIN READ ONLY;
SELECT n.nspname, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) AS owner, r.rolname, p.privilege
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN pg_roles r
CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(privilege)
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
  AND r.rolname IN ('anon','authenticated','service_role','fms_o2c_reader')
  AND has_table_privilege(r.oid,c.oid,p.privilege)
ORDER BY 2,7,8;
SELECT * FROM pg_policies WHERE schemaname='public';
SELECT grantee,table_name,column_name,privilege_type FROM information_schema.column_privileges
WHERE table_schema='public' AND grantee IN ('anon','authenticated','PUBLIC','fms_o2c_reader');
SELECT p.oid::regprocedure AS signature,p.prosecdef AS security_definer,
       pg_get_userbyid(p.proowner) AS owner,p.proacl,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f';
SELECT rolname,rolsuper,rolbypassrls,rolcanlogin FROM pg_roles
WHERE rolname IN ('anon','authenticated','service_role','authenticator','fms_o2c_reader');
SELECT * FROM pg_default_acl;
SELECT conrelid::regclass AS child,confrelid::regclass AS parent,convalidated,pg_get_constraintdef(oid)
FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace;
ROLLBACK;
