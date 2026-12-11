import {
  authApi,
  clearTokens,
  getAccessToken,
  pharmacyApi,
  prescriptionApi,
  setTokens,
  workspaceApi,
} from './client';
import type {
  ArchivedVisitRecord,
  ClinicalReport,
  Patient,
  PharmacyDispenseRecord,
  Prescription,
  QueueToken,
} from '../types';

let syncQueue: Promise<void> = Promise.resolve();
let inFlightCount = 0;

function isTestRuntime(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return true;
  return Boolean((import.meta as any).vitest);
}

export function canSyncBackend(): boolean {
  return !isTestRuntime() && Boolean(getAccessToken());
}

export function hasPendingSync(): boolean {
  return inFlightCount > 0;
}

export function enqueueBackendSync(
  task: () => Promise<void>,
  onError?: (message: string) => void,
  requireStaffAuth = true
): void {
  if (isTestRuntime()) return;
  if (requireStaffAuth && !getAccessToken()) return;
  inFlightCount += 1;
  syncQueue = syncQueue
    .then(task)
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Database sync failed.';
      console.warn('[QCare Sync]', msg);
      onError?.(msg);
    })
    .finally(() => {
      inFlightCount = Math.max(0, inFlightCount - 1);
    });
}

export async function waitForPendingSync(): Promise<void> {
  await syncQueue;
}

export async function authenticateStationBackend(
  hospitalCode: string,
  role: 'doctor' | 'lab_tech' | 'pharmacist',
  pin: string
): Promise<{ ok: true } | { ok: false; unreachable: boolean; error: string }> {
  if (isTestRuntime()) {
    return { ok: false, unreachable: true, error: 'Test runtime' };
  }
  try {
    const res = await authApi.stationLogin(hospitalCode, role, pin);
    setTokens(res.accessToken, res.refreshToken);
    return { ok: true };
  } catch (err: unknown) {
    const isNetworkErr =
      err instanceof TypeError ||
      err instanceof SyntaxError ||
      (err instanceof Error && /failed to fetch|networkerror|load failed|non-json|backend api unavailable|unexpected token|<!doctype/i.test(err.message));
    if (isNetworkErr) {
      clearTokens();
      return { ok: false, unreachable: true, error: 'Backend API unavailable.' };
    }
    return {
      ok: false,
      unreachable: false,
      error: err instanceof Error ? err.message : 'Authentication failed.',
    };
  }
}

export async function fetchHospitalSnapshotFromBackend(hospitalCode: string): Promise<{
  patients: Patient[];
  queueTokens: QueueToken[];
  clinicalReports: ClinicalReport[];
  prescriptions: Prescription[];
  dispenseRecords: PharmacyDispenseRecord[];
  archivedVisits?: ArchivedVisitRecord[];
} | null> {
  if (!canSyncBackend() || hasPendingSync()) return null;
  const snap = await workspaceApi.getSnapshot(hospitalCode);
  return {
    patients: snap.patients as Patient[],
    queueTokens: snap.queueTokens as QueueToken[],
    clinicalReports: snap.clinicalReports as ClinicalReport[],
    prescriptions: snap.prescriptions as Prescription[],
    dispenseRecords: snap.dispenseRecords as PharmacyDispenseRecord[],
    archivedVisits: (snap.archivedVisits || []) as ArchivedVisitRecord[],
  };
}

export function syncPatientRegister(patient: Patient, tokens: QueueToken[], onError?: (m: string) => void): void {
  enqueueBackendSync(async () => {
    await workspaceApi.registerPatient({
      id: patient.id,
      uhid: patient.uhid,
      qrSessionId: patient.qrSessionId,
      opdTokenNumber: patient.opdTokenNumber,
      name: patient.name,
      age: patient.age,
      gender: patient.gender,
      contact: patient.contact,
      bloodGroup: (patient as Patient & { bloodGroup?: string }).bloodGroup,
      priority: patient.priority,
      doctorPriority: patient.doctorPriority || 'normal',
      chiefComplaint: patient.chiefComplaint,
      symptoms: patient.symptoms || '',
      notes: patient.notes || '',
      prescribedDoctorId: patient.prescribedDoctorId || '',
      prescribedDoctorName: patient.prescribedDoctorName || '',
      prescribedDoctorRoom: patient.prescribedDoctorRoom || '',
      registrationTime: patient.registrationTime,
      prescribedTests: patient.prescribedTests,
      prescribedTestItems: patient.prescribedTestItems || [],
      assignedSmartRoute: patient.assignedSmartRoute,
      tokens: tokens.map(t => ({
        id: t.id,
        tokenNumber: t.tokenNumber,
        testId: t.testId,
        testName: t.testName,
        departmentId: t.departmentId,
        counterId: t.counterId,
        roomNo: t.roomNo,
        priority: t.priority,
        doctorPriority: t.doctorPriority || 'normal',
        queuePosition: t.queuePosition,
        estimatedWaitMinutes: t.estimatedWaitMinutes,
      })),
    });
  }, onError);
}

export function syncVisitUpdate(patient: Patient, tokens: QueueToken[], onError?: (m: string) => void): void {
  enqueueBackendSync(async () => {
    await workspaceApi.updateVisit(patient.id, {
      name: patient.name,
      age: patient.age,
      gender: patient.gender,
      contact: patient.contact,
      chiefComplaint: patient.chiefComplaint,
      symptoms: patient.symptoms || '',
      priority: patient.priority,
      doctorPriority: patient.doctorPriority || 'normal',
      notes: patient.notes || '',
      prescribedTests: patient.prescribedTests,
      prescribedTestItems: patient.prescribedTestItems || [],
      assignedSmartRoute: patient.assignedSmartRoute,
      status: patient.status,
      doctorReviewStatus: patient.doctorReviewStatus,
      tokens: tokens.map(t => ({
        id: t.id,
        tokenNumber: t.tokenNumber,
        testId: t.testId,
        testName: t.testName,
        departmentId: t.departmentId,
        counterId: t.counterId,
        roomNo: t.roomNo,
        priority: t.priority,
        doctorPriority: t.doctorPriority || 'normal',
        status: t.status,
        queuePosition: t.queuePosition,
        estimatedWaitMinutes: t.estimatedWaitMinutes,
      })),
    });
  }, onError);
}

export function syncTokenStatus(tokenId: string, status: string, onError?: (m: string) => void): void {
  enqueueBackendSync(async () => {
    await workspaceApi.updateTokenStatus(tokenId, status);
  }, onError);
}

export function syncLabReportCreate(
  queueTokenId: string,
  report: ClinicalReport,
  onError?: (m: string) => void
): void {
  enqueueBackendSync(async () => {
    await workspaceApi.submitLabReport({
      queueTokenId,
      summary: report.summary,
      technicianNotes: report.technicianNotes || '',
      isCritical: Boolean(report.isCritical),
      actualTurnaroundMinutes: report.actualTurnaroundMinutes,
      metrics: report.metrics.map(m => ({
        label: m.label,
        value: m.value,
        unit: m.unit || '',
        normalRange: m.normalRange || '',
        flag: m.flag || 'normal',
      })),
    });
  }, onError);
}

export function syncVerifyReport(
  reportId: string,
  doctorNotes: string,
  doctorSignature: string,
  onError?: (m: string) => void
): void {
  enqueueBackendSync(async () => {
    await workspaceApi.verifyReport(reportId, doctorNotes, doctorSignature);
  }, onError);
}

export function syncPrescriptionCreate(rx: Prescription, onError?: (m: string) => void): void {
  enqueueBackendSync(async () => {
    await prescriptionApi.create({
      id: rx.id,
      patientId: rx.patientId,
      diagnosis: rx.diagnosis,
      clinicalNotes: rx.clinicalNotes,
      followUpDate: rx.followUpDate,
      handwrittenImage: rx.handwrittenImage,
      medications: rx.medications.map(m => ({
        id: m.id,
        drugName: m.drugName,
        genericName: m.genericName,
        dose: m.dose,
        frequency: m.frequency,
        duration: m.duration,
        route: m.route || 'Oral',
        instructions: m.instructions,
        quantity: m.quantity,
      })),
    } as any);
  }, onError);
}

export function syncDischargePatient(
  patientId: string,
  doctorNotes: string,
  doctorSignature: string,
  onError?: (m: string) => void,
  options?: {
    followUpDate?: string;
    handwrittenImage?: string;
    medicationsSummary?: string;
    publishFinalReport?: boolean;
  }
): void {
  enqueueBackendSync(async () => {
    await workspaceApi.dischargePatient(patientId, {
      doctorNotes,
      doctorSignature,
      followUpDate: options?.followUpDate || '',
      handwrittenImage: options?.handwrittenImage || '',
      medicationsSummary: options?.medicationsSummary || '',
      publishFinalReport: Boolean(options?.publishFinalReport),
    });
  }, onError);
}

export function syncPharmacyDispense(
  prescriptionId: string,
  pharmacyName: string,
  medicationIds: string[],
  notes: string,
  onError?: (m: string) => void
): void {
  enqueueBackendSync(async () => {
    await pharmacyApi.dispense({
      prescriptionId,
      pharmacyName,
      medicationIds,
      notes,
    });
  }, onError);
}

export function syncExternalPatientReport(
  passQuery: string,
  payload: {
    hospitalCode?: string;
    testId?: string;
    testName: string;
    labName?: string;
    summary: string;
    notes?: string;
    metrics?: { label: string; value: string; unit?: string; normalRange?: string; flag?: 'normal' | 'high' | 'low' | 'critical' }[];
  },
  onSynced?: (remote: {
    hospitalCode?: string;
    patient: any;
    tokens: any[];
    reports: any[];
    prescriptions: any[];
    dispenses: any[];
  }) => void,
  onError?: (m: string) => void
): void {
  enqueueBackendSync(async () => {
    const res = await workspaceApi.submitExternalPatientReport(passQuery, payload);
    if (res.patient && onSynced) {
      onSynced({
        hospitalCode: res.hospital?.code || payload.hospitalCode,
        patient: res.patient,
        tokens: res.tokens || [],
        reports: res.reports || [],
        prescriptions: res.prescriptions || [],
        dispenses: res.dispenses || [],
      });
    }
  }, onError, false);
}

export function syncPublicNextTest(
  passQuery: string,
  testId: string | null,
  hospitalCode?: string,
  onError?: (m: string) => void
): void {
  enqueueBackendSync(async () => {
    await workspaceApi.updatePublicPassNextTest(passQuery, testId, hospitalCode);
  }, onError, false);
}

export function syncNewPatientCheckup(
  passQuery: string,
  patientId: string,
  hospitalCode?: string,
  chiefComplaint?: string,
  onSynced?: (remote: {
    hospitalCode?: string;
    fetchedAt?: string;
    patient: any;
    tokens: any[];
    hospitalActiveTokens?: any[];
    reports: any[];
    prescriptions: any[];
    dispenses: any[];
    archivedVisits?: any[];
  }) => void,
  onError?: (m: string) => void
): void {
  const useStaffAuth = Boolean(getAccessToken()) && !passQuery;
  enqueueBackendSync(async () => {
    if (getAccessToken() && patientId) {
      const res = await workspaceApi.startPatientNewCheckup(patientId, chiefComplaint);
      if (res.patient && onSynced) {
        onSynced({
          hospitalCode,
          patient: res.patient,
          tokens: res.tokens || [],
          reports: res.reports || [],
          prescriptions: res.prescriptions || [],
          dispenses: res.dispenses || [],
          archivedVisits: res.archivedVisits || [],
        });
      }
      return;
    }
    if (passQuery) {
      const res = await workspaceApi.startPublicNewCheckup(passQuery, {
        hospitalCode,
        chiefComplaint,
      });
      if (res.patient && onSynced) {
        onSynced({
          hospitalCode: res.hospital?.code || hospitalCode,
          fetchedAt: res.fetchedAt,
          patient: res.patient,
          tokens: res.tokens || [],
          hospitalActiveTokens: res.hospitalActiveTokens || [],
          reports: res.reports || [],
          prescriptions: res.prescriptions || [],
          dispenses: res.dispenses || [],
          archivedVisits: res.archivedVisits || [],
        });
      }
    }
  }, onError, useStaffAuth);
}
