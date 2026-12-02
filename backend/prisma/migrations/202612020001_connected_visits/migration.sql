ALTER TABLE "Patient" ADD COLUMN "importVisitId" TEXT;
CREATE UNIQUE INDEX "Patient_hospitalId_importVisitId_key" ON "Patient"("hospitalId", "importVisitId");
ALTER TABLE "LabReport" ADD COLUMN "queueTokenId" TEXT;
CREATE UNIQUE INDEX "LabReport_queueTokenId_key" ON "LabReport"("queueTokenId");
