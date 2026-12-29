-- Redacted deterministic content/constraint summaries for quiesced synthetic stage only.
\set ON_ERROR_STOP on
SELECT format('SELECT %L || chr(9) || count(*) || chr(9) || md5(coalesce(string_agg(to_jsonb(x)::text,chr(10) ORDER BY to_jsonb(x)::text),'''')) FROM %I.%I x',schemaname||'.'||tablename,schemaname,tablename)
 FROM pg_tables WHERE schemaname IN ('public','drizzle','phase2_migrations') ORDER BY schemaname,tablename
\gexec
SELECT 'constraint_summary'||chr(9)||count(*)||chr(9)||md5(coalesce(string_agg(n.nspname||'.'||r.relname||'.'||c.conname||':'||pg_get_constraintdef(c.oid),chr(10) ORDER BY n.nspname,r.relname,c.conname),''))
 FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname IN ('public','drizzle','phase2_migrations');
SELECT 'policy_summary'||chr(9)||count(*)||chr(9)||md5(coalesce(string_agg(to_jsonb(p)::text,chr(10) ORDER BY to_jsonb(p)::text),'')) FROM pg_policies p WHERE schemaname IN ('public','drizzle','phase2_migrations');
SELECT 'rls_summary'||chr(9)||count(*)||chr(9)||md5(coalesce(string_agg(n.nspname||'.'||c.relname||':'||c.relrowsecurity||':'||c.relforcerowsecurity,chr(10) ORDER BY n.nspname,c.relname),'')) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname IN ('public','drizzle','phase2_migrations');
SELECT 'sequence_summary'||chr(9)||count(*)||chr(9)||md5(coalesce(string_agg(to_jsonb(s)::text,chr(10) ORDER BY to_jsonb(s)::text),'')) FROM pg_sequences s WHERE schemaname IN ('public','drizzle','phase2_migrations');
