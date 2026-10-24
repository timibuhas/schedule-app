-- AlterTable
ALTER TABLE "Service" DROP COLUMN "cancelled";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "inRotation";

-- CreateTable
CREATE TABLE "ScheduleMonth" (
    "key" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduleMonth_pkey" PRIMARY KEY ("key")
);


-- Months that already have programmes keep them as they are (no regeneration).
INSERT INTO "ScheduleMonth" ("key") SELECT DISTINCT to_char("date", 'YYYY-MM') FROM "Service";
