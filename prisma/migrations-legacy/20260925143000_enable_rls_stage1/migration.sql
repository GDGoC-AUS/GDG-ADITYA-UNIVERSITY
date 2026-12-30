-- Enable Row Level Security (RLS) on Stage 1 backend-only tables
-- These tables are only accessed by the NestJS backend via Prisma (postgres role).
-- No policies are created for anon/authenticated roles, effectively blocking PostgREST access.

ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "otp_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "system_health" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_events" ENABLE ROW LEVEL SECURITY;
