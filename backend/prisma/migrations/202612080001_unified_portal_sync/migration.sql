ALTER TABLE "User" ADD COLUMN "pinHash" TEXT NOT NULL DEFAULT '';

ALTER TABLE "Patient" ADD COLUMN "chiefComplaint" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "symptoms" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "opdTokenNumber" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "prescribedDoctorId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "prescribedDoctorName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "prescribedDoctorRoom" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "prescribedTestsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Patient" ADD COLUMN "prescribedTestItemsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Patient" ADD COLUMN "completedTestsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Patient" ADD COLUMN "assignedSmartRouteJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Patient" ADD COLUMN "currentLockedDestinationTestId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "activeTokenIdsJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Patient" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'registered';
ALTER TABLE "Patient" ADD COLUMN "doctorReviewStatus" TEXT NOT NULL DEFAULT 'awaiting_prescription';
ALTER TABLE "Patient" ADD COLUMN "notes" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Patient" ADD COLUMN "registrationTime" TEXT NOT NULL DEFAULT '';

ALTER TABLE "LabReport" ADD COLUMN "technicianNotes" TEXT NOT NULL DEFAULT '';
ALTER TABLE "LabReport" ADD COLUMN "actualTurnaroundMinutes" REAL;
