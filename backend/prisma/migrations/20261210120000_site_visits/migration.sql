-- Storefront page views for the dashboard's Visitors page.
-- IF NOT EXISTS: safe to run again if it was applied by hand first.
CREATE TABLE IF NOT EXISTS "site_visits" (
    "id" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "source" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "browser" TEXT,
    "os" TEXT,
    "country" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "site_visits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "site_visits_createdAt_idx" ON "site_visits"("createdAt");
CREATE INDEX IF NOT EXISTS "site_visits_visitorId_idx" ON "site_visits"("visitorId");
CREATE INDEX IF NOT EXISTS "site_visits_sessionId_idx" ON "site_visits"("sessionId");
