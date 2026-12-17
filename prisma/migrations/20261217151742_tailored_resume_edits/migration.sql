-- AlterTable
ALTER TABLE "tailored_resume" ADD COLUMN     "edits" JSONB,
ADD COLUMN     "editsAt" TIMESTAMP(3),
ADD COLUMN     "editsWriterId" TEXT,
ADD COLUMN     "editsWriterSeq" INTEGER;
