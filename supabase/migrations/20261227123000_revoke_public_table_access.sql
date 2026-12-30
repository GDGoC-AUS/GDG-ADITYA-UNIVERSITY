-- Remove direct PostgREST table access from browser-facing roles.
-- The NestJS API uses its configured PostgreSQL role and is not affected.
-- Scope is deliberately limited to public tables; Supabase Storage schemas,
-- grants, policies, and RLS settings are unchanged.
--
-- Run as the postgres table-creating role. Review this migration before applying
-- it to production. This file is not executed by the application.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Prevent future public tables created by postgres from restoring those grants.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated;
