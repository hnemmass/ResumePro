-- Usage rows outlive the account, so that limits and costs are not erased by it.
-- AlterTable
ALTER TABLE "usage_event" ADD COLUMN     "quotaKey" TEXT,
ALTER COLUMN "userId" DROP NOT NULL;

-- DropForeignKey
ALTER TABLE "usage_event" DROP CONSTRAINT "usage_event_userId_fkey";

-- AddForeignKey
ALTER TABLE "usage_event" ADD CONSTRAINT "usage_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "usage_event_quotaKey_createdAt_idx" ON "usage_event"("quotaKey", "createdAt");

-- CreateIndex
CREATE INDEX "usage_event_purpose_createdAt_idx" ON "usage_event"("purpose", "createdAt");
