-- CreateEnum
CREATE TYPE "AccessSource" AS ENUM ('MANUAL', 'CHECKOUT');

-- CreateTable
CREATE TABLE "paid_access" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "AccessSource" NOT NULL,
    "providerRef" TEXT,
    "plan" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "grantedBy" TEXT,
    "revokedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paid_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "paid_access_providerRef_key" ON "paid_access"("providerRef");

-- CreateIndex
CREATE INDEX "paid_access_userId_idx" ON "paid_access"("userId");

-- AddForeignKey
ALTER TABLE "paid_access" ADD CONSTRAINT "paid_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
