ALTER TABLE "Patient" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "HospitalInquiry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "hospitalName" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT '',
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "HospitalInquiry_status_createdAt_idx" ON "HospitalInquiry"("status", "createdAt");
