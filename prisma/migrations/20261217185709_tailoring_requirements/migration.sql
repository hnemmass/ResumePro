-- AlterTable
ALTER TABLE "change" ADD COLUMN     "requirementIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "tailored_resume" ADD COLUMN     "requirements" JSONB,
ADD COLUMN     "shownIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
