-- Nothing has written a change outside tests, so the new columns need no default.

-- CreateEnum
CREATE TYPE "ChangeKind" AS ENUM ('REWRITE', 'ORDER_BULLETS', 'ORDER_SKILLS', 'ORDER_PROJECTS');

-- AlterTable
ALTER TABLE "change" ADD COLUMN     "kind" "ChangeKind" NOT NULL,
ADD COLUMN     "targetId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "free_resume" (
    "emailKey" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "free_resume_pkey" PRIMARY KEY ("emailKey")
);

-- CreateIndex
CREATE INDEX "free_resume_usedAt_idx" ON "free_resume"("usedAt");
