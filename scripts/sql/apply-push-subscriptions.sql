-- Devices (browsers and installed apps) that agreed to receive push notifications.
-- Only the server reads or writes this table, with the service role: RLS is on and no policies exist,
-- matching every other public table (see scripts/check-rls.ts).
-- Idempotent so it can also be pasted into the Supabase SQL editor.
CREATE TABLE IF NOT EXISTS "PushSubscription" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX IF NOT EXISTS "PushSubscription_userId_idx" ON "PushSubscription"("userId");

ALTER TABLE "PushSubscription" ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';

-- Record the migration as applied so `prisma migrate deploy` does not try to run it again later.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '20261215000000_push_subscriptions') THEN
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '6a19d699fec50b23ab268cd5e7a7544c0f990a2d0ca58b716e5e8156efa4e5d8',
            '20261215000000_push_subscriptions', now(), now(), 1);
  END IF;
END $$;

-- Check: should return one row with rowsecurity = true.
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'PushSubscription';
