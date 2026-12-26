import { Prisma, PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import { databaseSecurityProblems, type SecuritySnapshot } from "./lib/rls-check";

loadEnvConfig(process.cwd());
const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Read-only queries. A missing relation or denied query fails verification.
  const tables = await prisma.$queryRaw<SecuritySnapshot["tables"]>`
    SELECT c.relname::text AS table_name, c.relrowsecurity AS row_security_enabled
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname`;
  const policies = await prisma.$queryRaw<SecuritySnapshot["policies"]>`
    SELECT tablename::text AS table_name, policyname::text AS policy_name FROM pg_policies WHERE schemaname = 'public'`;
  const storagePolicies = await prisma.$queryRaw<SecuritySnapshot["storagePolicies"]>`
    SELECT policyname::text AS policy_name, roles::text[] AS roles FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'`;
  const buckets = await prisma.$queryRaw<SecuritySnapshot["buckets"]>`
    SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'profile-documents'`;
  const exposedViews = await prisma.$queryRaw<SecuritySnapshot["exposedViews"]>`
    SELECT c.relname::text AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm') AND
      (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT'))`;
  const exposedDefiners = await prisma.$queryRaw<SecuritySnapshot["exposedDefiners"]>`
    SELECT p.proname::text AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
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

/** What went wrong, from the error's code alone: driver messages can contain connection details, so they are never printed. */
function reason(error: unknown): string {
  const { code, errorCode, meta } = (error ?? {}) as { code?: string; errorCode?: string; meta?: { code?: string } };
  const known = code ?? errorCode;
  // Some start-up failures carry no code. Match the known wordings, but print only our own.
  const text = error instanceof Error ? error.message : "";
  if (/tenant or user not found|ENOTFOUND.*tenant/i.test(text)) return "Supabase does not recognise the address in DATABASE_URL: the region or project name in it is wrong.";
  if (/authentication failed|password|SASL/i.test(text)) return "The database refused the password in DATABASE_URL.";
  if (/can't reach|timed out|timeout|ECONN|ENOTFOUND/i.test(text)) return "The database could not be reached. Try another network, then check the address in DATABASE_URL.";
  if (/query engine|could not locate|libquery|not been generated/i.test(text)) return "The database tool is incomplete on this computer. Run: npm rebuild @prisma/engines prisma @prisma/client && npx prisma generate";
  if (/circuit breaker|too many/i.test(text)) return "Supabase is refusing connections for now after several failed tries. Wait 10 minutes.";
  if (/paus/i.test(text)) return "The Supabase project is paused.";
  if (/tls|ssl|certificate/i.test(text)) return "The secure connection to the database failed.";
  if (/environment variable|validating datasource|invalid port|url must/i.test(text)) return "DATABASE_URL in .env.local is missing or not written correctly.";
  if (known === "P1000") return "The database refused the password in DATABASE_URL.";
  if (known === "P1001" || known === "P1002") return "The database could not be reached. Try another network, then check the address in DATABASE_URL.";
  if (known === "P2010") return `A check was refused by the database (code ${meta?.code ?? "unknown"}).`;
  return `Unexpected problem (${known ?? (error instanceof Error ? error.name : "unknown")}).`;
}

main().catch((error: unknown) => {
  console.error(`The check could not finish, so it says nothing about whether the data is safe. ${reason(error)}`);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
