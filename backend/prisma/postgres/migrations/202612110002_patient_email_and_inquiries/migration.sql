-- AlterTable
ALTER TABLE "Patient" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "HospitalInquiry" (
    "id" TEXT NOT NULL,
    "hospitalName" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT '',
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HospitalInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HospitalInquiry_status_createdAt_idx" ON "HospitalInquiry"("status", "createdAt");
