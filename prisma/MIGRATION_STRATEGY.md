# Legacy Prisma Migration Notes

Prisma is not used by the current application. The active database access layer is Postgres.js in the NestJS API, and reviewed SQL migrations are stored under `supabase/migrations/`.

The Prisma schema, legacy migrations, and prior migration instructions are retained as historical artifacts only. Do not use Prisma commands to deploy or modify a current environment. See the [deployment readiness guide](../DEPLOYMENT_READINESS.md) and [operations/recovery runbook](../docs/OPERATIONS_AND_RECOVERY.md) for current database procedures.
