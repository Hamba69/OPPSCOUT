import { Prisma, PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import { databaseSecurityProblems, type SecuritySnapshot } from "./lib/rls-check";

loadEnvConfig(process.cwd());
const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Read-only queries. A missing relation or denied query fails verification.
  const tables = await prisma.$queryRaw<SecuritySnapshot["tables"]>`
    SELECT c.relname AS table_name, c.relrowsecurity AS row_security_enabled
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname`;
  const policies = await prisma.$queryRaw<SecuritySnapshot["policies"]>`
    SELECT tablename AS table_name, policyname AS policy_name FROM pg_policies WHERE schemaname = 'public'`;
  const storagePolicies = await prisma.$queryRaw<SecuritySnapshot["storagePolicies"]>`
    SELECT policyname AS policy_name, roles FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'`;
  const buckets = await prisma.$queryRaw<SecuritySnapshot["buckets"]>`
    SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'profile-documents'`;
  const exposedViews = await prisma.$queryRaw<SecuritySnapshot["exposedViews"]>`
    SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm') AND
      (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT'))`;
  const exposedDefiners = await prisma.$queryRaw<SecuritySnapshot["exposedDefiners"]>`
    SELECT p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef AND
      (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))`;
  const problems = databaseSecurityProblems({ tables, policies, storagePolicies, buckets, exposedViews, exposedDefiners }, Object.values(Prisma.ModelName));
  if (problems.length) {
    console.error(`Database security check failed: ${problems.join("; ")}.`);
    process.exitCode = 1;
    return;
  }
  console.log(`RLS checked on ${tables.length} public tables; model inventory, private document bucket and browser access checks passed.`);
}

main().catch(() => {
  // Driver exceptions can contain connection details; do not print raw diagnostics.
  console.error("Database security verification failed. Check connectivity and query permissions before release.");
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
