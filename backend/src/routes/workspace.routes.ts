import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../config/prisma';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { generateQRSessionId, generatePrescriptionId, addDays } from '../utils/auth';
import {
  DEPT_ID_TO_CODE,
  TEST_CATALOG_META,
  findHospitalByCodeOrAlias,
  formatTimeLabel,
  resolveFrontendDeptId,
  safeJsonArray,
  safeJsonRecord,
} from '../utils/hospitalMapping';

const router = Router();

async function buildHospitalMaps(hospitalId: string) {
  const departments = await prisma.department.findMany({
    where: { hospitalId, isActive: true },
    include: { counters: { where: { isActive: true } } },
  });
  const byId = new Map(departments.map(d => [d.id, d]));
  const byCode = new Map(departments.map(d => [d.code.toUpperCase(), d]));
  const byFrontendId = new Map<string, (typeof departments)[number]>();
  for (const d of departments) {
    const fId = resolveFrontendDeptId(d.code, byId);
    byFrontendId.set(fId, d);
  }
  return { departments, byId, byCode, byFrontendId };
}

const PATIENT_FULL_INCLUDE = {
  hospital: true,
  queueTokens: { orderBy: { issuedAt: 'asc' as const } },
  labReports: { include: { metrics: true }, orderBy: { createdAt: 'desc' as const } },
  prescriptions: {
    include: { medications: true, doctor: { select: { name: true } } },
    orderBy: { issuedAt: 'desc' as const },
  },
  dispenseRecords: {
    include: {
      pharmacist: { select: { name: true } },
      prescription: { include: { medications: true } },
    },
    orderBy: { dispensedAt: 'desc' as const },
  },
  medicalHistory: {
    where: { type: 'completed_visit' },
    orderBy: { date: 'desc' as const },
  },
};

function safeParseObject(raw: string): Record<string, any> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function serializePatientRecord(
  p: any,
  dbDeptsById: Map<string, { id: string; code: string }>,
  hospitalCode: string
) {
  const tokens = Array.isArray(p.queueTokens)
    ? p.queueTokens.filter((t: any) => t.status !== 'cancelled')
    : [];
  const parsedPrescribedTests = safeJsonArray<string>(p.prescribedTestsJson);
  const tokenTestIds = tokens.map((t: any) => String(t.testId || '')).filter(Boolean);
  const prescribedTests: string[] =
    parsedPrescribedTests.length > 0 ? parsedPrescribedTests : Array.from(new Set<string>(tokenTestIds));

  const parsedCompleted = safeJsonArray<string>(p.completedTestsJson);
  const completedFromTokens = tokens
    .filter((t: any) => t.status === 'completed')
    .map((t: any) => String(t.testId || ''))
    .filter(Boolean);
  const completedTests: string[] =
    parsedCompleted.length > 0 ? parsedCompleted : Array.from(new Set<string>(completedFromTokens));

  const activeTokenIds = { ...safeJsonRecord(p.activeTokenIdsJson) };
  for (const t of tokens) {
    if (t.testId && !activeTokenIds[t.testId]) {
      activeTokenIds[t.testId] = t.id;
    }
  }

  const parsedSmartRoute = safeJsonArray<string>(p.assignedSmartRouteJson);
  const assignedSmartRoute = parsedSmartRoute.length > 0 ? parsedSmartRoute : prescribedTests;

  const parsedTestItems = safeJsonArray<any>(p.prescribedTestItemsJson);
  const prescribedTestItems =
    parsedTestItems.length > 0
      ? parsedTestItems
      : tokens.map((t: any) => ({
          testId: t.testId,
          testName: t.testName || TEST_CATALOG_META[t.testId]?.name || t.testId,
          technicalName: TEST_CATALOG_META[t.testId]?.technicalName || t.testName || '',
          priority: t.doctorPriority || 'normal',
          status: t.status === 'completed' ? 'completed' : t.status === 'in_progress' || t.status === 'called' ? 'in_progress' : 'waiting',
        }));

  const serializedTokens = tokens.map((t: any) => ({
    id: t.id,
    tokenNumber: t.tokenNumber,
    patientId: p.id,
    hospitalId: p.hospitalId,
    hospitalCode,
    patientName: p.name,
    patientUhid: p.uhid,
    patientAge: p.age,
    patientGender: p.gender,
    testId: t.testId,
    testName: t.testName || TEST_CATALOG_META[t.testId]?.name || t.testId,
    departmentId: resolveFrontendDeptId(t.departmentId, dbDeptsById),
    counterId: t.counterId || '',
    roomNo: t.roomNo || '',
    priority: (t.priority || 'standard') as 'standard' | 'senior' | 'emergency',
    doctorPriority: (t.doctorPriority || 'normal') as 'normal' | 'priority' | 'urgent',
    status: t.status,
    issuedAt: formatTimeLabel(new Date(t.issuedAt)),
    calledAtMs: t.calledAt ? new Date(t.calledAt).getTime() : undefined,
    completedAt: t.completedAt ? formatTimeLabel(new Date(t.completedAt)) : undefined,
    queuePosition: t.queuePosition,
    estimatedWaitMinutes: t.estimatedWaitMinutes,
  }));

  const allSerializedReports = (p.labReports || []).map((r: any) => {
    const techNotes = typeof r.technicianNotes === 'string' ? r.technicianNotes : '';
    const derivedFollowUp = techNotes.startsWith('Next Follow-Up: ')
      ? techNotes.replace('Next Follow-Up: ', '').trim()
      : undefined;
    return {
      id: r.id,
      testId: r.testId,
      testName: r.testName,
      technicalName: r.technicalName || undefined,
      patientId: p.id,
      hospitalId: p.hospitalId,
      hospitalCode,
      patientUhid: p.uhid,
      patientName: p.name,
      technicianName: r.technicianName || 'Lab Technician',
      counterId: r.counterId || '',
      roomNo: r.roomNo || '',
      timestamp: formatTimeLabel(new Date(r.createdAt)),
      createdAtMs: new Date(r.createdAt).getTime(),
      actualTurnaroundMinutes: r.actualTurnaroundMinutes ?? undefined,
      status: r.status,
      summary: r.summary || '',
      metrics: (r.metrics || []).map((m: any) => ({
        label: m.label,
        value: m.value,
        unit: m.unit,
        normalRange: m.normalRange,
        flag: m.flag || 'normal',
      })),
      technicianNotes: techNotes || undefined,
      doctorNotes: r.doctorNotes || undefined,
      doctorSignature: r.doctorSignature || undefined,
      handwrittenImage: r.handwrittenImage || undefined,
      followUpDate: derivedFollowUp,
      visitArchiveId: r.visitArchiveId || undefined,
      isCritical: Boolean(r.isCritical),
    };
  });

  const allSerializedPrescriptions = (p.prescriptions || []).map((rx: any) => ({
    id: rx.id,
    patientId: p.id,
    patientName: p.name,
    patientUhid: p.uhid,
    doctorId: rx.doctorId,
    doctorName: rx.doctor?.name || p.prescribedDoctorName || 'Attending Physician',
    hospitalId: p.hospitalId,
    hospitalCode,
    issuedAt: new Date(rx.issuedAt).toISOString(),
    validUntil: new Date(rx.validUntil).toISOString(),
    diagnosis: rx.diagnosis || '',
    clinicalNotes: rx.clinicalNotes || '',
    followUpDate: rx.followUpDate || '',
    handwrittenImage: rx.handwrittenImage || undefined,
    visitArchiveId: rx.visitArchiveId || undefined,
    status: rx.status,
    dispensedAt: rx.dispensedAt ? new Date(rx.dispensedAt).toISOString() : undefined,
    dispensedBy: rx.dispensedBy || undefined,
    dispensedPharmacy: rx.dispensedPharmacy || undefined,
    medications: (rx.medications || []).map((m: any) => ({
      id: m.id,
      drugName: m.drugName,
      genericName: m.genericName || undefined,
      dose: m.dose,
      frequency: m.frequency,
      duration: m.duration,
      route: m.route,
      instructions: m.instructions || '',
      quantity: m.quantity || '',
      dispensed: Boolean(m.dispensed),
      dispensedAt: m.dispensedAt ? new Date(m.dispensedAt).toISOString() : undefined,
    })),
  }));

  const allSerializedDispenses = (p.dispenseRecords || []).map((d: any) => ({
    id: d.id,
    prescriptionId: d.prescriptionId,
    patientId: p.id,
    patientName: p.name,
    patientUhid: p.uhid,
    hospitalId: p.hospitalId,
    hospitalCode,
    pharmacistName: d.pharmacist?.name || 'Duty Pharmacist',
    pharmacyName: d.pharmacyName,
    medicationsDispensed: (d.prescription?.medications || [])
      .filter((m: any) => m.dispensed)
      .map((m: any) => m.drugName),
    dispensedAt: new Date(d.dispensedAt).toISOString(),
    notes: d.notes || undefined,
    _visitArchiveId: d.prescription?.visitArchiveId || '',
  }));

  const serializedReports = allSerializedReports.filter((r: any) => !r.visitArchiveId);
  const serializedPrescriptions = allSerializedPrescriptions.filter((rx: any) => !rx.visitArchiveId);
  const serializedDispenses = allSerializedDispenses
    .filter((d: any) => !d._visitArchiveId)
    .map(({ _visitArchiveId, ...rest }: any) => rest);
  const activeTokens = serializedTokens.filter((t: any) => t.status !== 'cancelled');

  // Build compiled archived visits timeline from completed_visit history + archived rows
  const archiveMetaMap = new Map<string, Record<string, any>>();
  for (const h of p.medicalHistory || []) {
    if (h.type === 'completed_visit') {
      const meta = safeParseObject(h.summary || '');
      if (meta?.archiveId) {
        archiveMetaMap.set(meta.archiveId, { ...meta, completedAt: meta.completedAt || new Date(h.date).toISOString() });
      }
    }
  }
  for (const r of allSerializedReports) {
    if (r.visitArchiveId && !archiveMetaMap.has(r.visitArchiveId)) {
      archiveMetaMap.set(r.visitArchiveId, { archiveId: r.visitArchiveId, completedAt: new Date(r.createdAtMs || Date.now()).toISOString() });
    }
  }
  for (const rx of allSerializedPrescriptions) {
    if (rx.visitArchiveId && !archiveMetaMap.has(rx.visitArchiveId)) {
      archiveMetaMap.set(rx.visitArchiveId, { archiveId: rx.visitArchiveId, completedAt: rx.issuedAt });
    }
  }

  const archivedVisits = Array.from(archiveMetaMap.entries())
    .map(([archiveId, meta]) => {
      const vReports = allSerializedReports
        .filter((r: any) => r.visitArchiveId === archiveId)
        .sort((a: any, b: any) => (a.testId === 'final-lab-report' ? 0 : 1) - (b.testId === 'final-lab-report' ? 0 : 1));
      const vRx = allSerializedPrescriptions.filter((rx: any) => rx.visitArchiveId === archiveId);
      const vDisp = allSerializedDispenses
        .filter((d: any) => d._visitArchiveId === archiveId)
        .map(({ _visitArchiveId, ...rest }: any) => rest);
      return {
        archiveId,
        patientId: p.id,
        patientUhid: p.uhid,
        patientName: p.name,
        hospitalId: p.hospitalId,
        hospitalCode,
        opdTokenNumber: meta.opdTokenNumber || '',
        completedAt: meta.completedAt || new Date().toISOString(),
        chiefComplaint: meta.chiefComplaint || 'OPD Consultation',
        doctorName: meta.doctorName || p.prescribedDoctorName || 'Attending Physician',
        doctorRoom: meta.doctorRoom || p.prescribedDoctorRoom || '',
        doctorNotes: meta.doctorNotes || '',
        followUpDate: meta.followUpDate || '',
        diagnosis: meta.diagnosis || vRx[0]?.diagnosis || '',
        prescribedTests: Array.isArray(meta.prescribedTests) ? meta.prescribedTests : [],
        reports: vReports,
        prescriptions: vRx,
        dispenses: vDisp,
      };
    })
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));

  const hasUploadedReports = serializedReports.some((r: any) => r.status === 'uploaded');
  const allPrescribedCompleted =
    prescribedTests.length > 0 && prescribedTests.every((tId: string) => completedTests.includes(tId));
  const derivedDoctorReviewStatus =
    p.doctorReviewStatus && p.doctorReviewStatus !== 'awaiting_prescription'
      ? p.doctorReviewStatus
      : allPrescribedCompleted && hasUploadedReports
        ? 'reports_ready'
        : prescribedTests.length > 0
          ? 'awaiting_lab_reports'
          : 'awaiting_prescription';

  const patient = {
    id: p.id,
    uhid: p.uhid,
    qrSessionId: p.qrSessionId,
    hospitalId: p.hospitalId,
    hospitalCode,
    name: p.name,
    age: p.age,
    gender: p.gender as 'Male' | 'Female' | 'Other',
    contact: p.contact,
    email: p.email || undefined,
    bloodGroup: p.bloodGroup || undefined,
    priority: (p.priority || 'standard') as 'standard' | 'senior' | 'emergency',
    doctorPriority: 'normal' as const,
    prescribedDoctorId: p.prescribedDoctorId || undefined,
    prescribedDoctorName: p.prescribedDoctorName || undefined,
    prescribedDoctorRoom: p.prescribedDoctorRoom || undefined,
    chiefComplaint: p.chiefComplaint || 'OPD Consultation',
    symptoms: p.symptoms || undefined,
    prescribedTests,
    prescribedTestItems,
    completedTests,
    currentLockedDestinationTestId: p.currentLockedDestinationTestId || undefined,
    activeTokenIds,
    status: p.status || (prescribedTests.length > 0 ? 'in_transit' : 'registered'),
    assignedSmartRoute,
    registrationTime: p.registrationTime || formatTimeLabel(new Date(p.createdAt)),
    registeredAtMs: new Date(p.createdAt).getTime(),
    opdTokenNumber: p.opdTokenNumber || `OPD-${p.uhid.slice(-3)}`,
    doctorReviewStatus: derivedDoctorReviewStatus,
    notes: p.notes || undefined,
  };

  return {
    patient,
    tokens: activeTokens,
    reports: serializedReports,
    prescriptions: serializedPrescriptions,
    dispenses: serializedDispenses,
    archivedVisits,
  };
}

async function serializeHospitalWorkspace(hospitalId: string) {
  const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
  if (!hospital) return null;

  const { byId } = await buildHospitalMaps(hospitalId);
  const rawPatients = await prisma.patient.findMany({
    where: { hospitalId, isActive: true },
    orderBy: { createdAt: 'desc' },
    include: PATIENT_FULL_INCLUDE,
  });

  const patients: any[] = [];
  const queueTokens: any[] = [];
  const clinicalReports: any[] = [];
  const prescriptions: any[] = [];
  const dispenseRecords: any[] = [];
  const archivedVisits: any[] = [];

  for (const row of rawPatients) {
    const s = serializePatientRecord(row, byId, hospital.code);
    patients.push(s.patient);
    queueTokens.push(...s.tokens);
    clinicalReports.push(...s.reports);
    prescriptions.push(...s.prescriptions);
    dispenseRecords.push(...s.dispenses);
    archivedVisits.push(...s.archivedVisits);
  }

  clinicalReports.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  archivedVisits.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));

  return { hospital, patients, queueTokens, clinicalReports, prescriptions, dispenseRecords, archivedVisits };
}

// GET /api/workspace/:hospitalCode — full authenticated snapshot for hospital
router.get('/:hospitalCode', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const codeParam = String(req.params['hospitalCode'] ?? '');
  const hospital = await findHospitalByCodeOrAlias(codeParam);
  if (!hospital || hospital.id !== req.hospitalId) {
    res.status(404).json({ error: 'Hospital workspace not found or unauthorized.' });
    return;
  }

  const snapshot = await serializeHospitalWorkspace(hospital.id);
  res.set('Cache-Control', 'no-store').json(snapshot);
});

const registerVisitSchema = z.object({
  id: z.string().optional(),
  uhid: z.string().optional(),
  qrSessionId: z.string().optional(),
  opdTokenNumber: z.string().optional(),
  name: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  contact: z.string().trim().min(6).max(20),
  email: z.string().trim().max(120).optional().default(''),
  bloodGroup: z.string().optional(),
  priority: z.enum(['standard', 'senior', 'emergency']).optional().default('standard'),
  doctorPriority: z.enum(['normal', 'priority', 'urgent']).optional().default('normal'),
  chiefComplaint: z.string().optional().default('OPD Consultation'),
  symptoms: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  prescribedDoctorId: z.string().optional().default(''),
  prescribedDoctorName: z.string().optional().default(''),
  prescribedDoctorRoom: z.string().optional().default(''),
  registrationTime: z.string().optional().default(''),
  prescribedTests: z.array(z.string()).optional().default([]),
  prescribedTestItems: z.array(z.any()).optional().default([]),
  assignedSmartRoute: z.array(z.string()).optional().default([]),
  tokens: z.array(z.object({
    id: z.string().optional(),
    tokenNumber: z.string().optional(),
    testId: z.string().min(1),
    testName: z.string().min(1),
    departmentId: z.string().min(1),
    counterId: z.string().optional().default(''),
    roomNo: z.string().optional().default(''),
    priority: z.enum(['standard', 'senior', 'emergency']).optional().default('standard'),
    doctorPriority: z.enum(['normal', 'priority', 'urgent']).optional().default('normal'),
    queuePosition: z.number().optional(),
    estimatedWaitMinutes: z.number().optional(),
  })).optional().default([]),
});

// POST /api/workspace/patients — register walk-in patient (+ optional tests & queue tokens) atomically
router.post('/patients', requireAuth, requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = registerVisitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ') });
    return;
  }

  const data = parsed.data;
  const hospitalId = req.hospitalId!;
  const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
  if (!hospital) { res.status(404).json({ error: 'Hospital not found' }); return; }

  const { byId, byCode, byFrontendId } = await buildHospitalMaps(hospitalId);

  const result = await prisma.$transaction(async tx => {
    const uhid = data.uhid?.trim() || `QC-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const qrSessionId = data.qrSessionId?.trim() || generateQRSessionId();

    const existing = await tx.patient.findFirst({
      where: { hospitalId, OR: [{ uhid }, { qrSessionId }, ...(data.id ? [{ id: data.id }] : [])] },
    });
    if (existing) {
      return existing;
    }

    const activeTokenIds: Record<string, string> = {};
    const route = data.assignedSmartRoute.length > 0 ? data.assignedSmartRoute : data.prescribedTests;
    const hasTests = data.prescribedTests.length > 0;

    const patient = await tx.patient.create({
      data: {
        ...(data.id ? { id: data.id } : {}),
        uhid,
        qrSessionId,
        hospitalId,
        name: data.name,
        age: data.age,
        gender: data.gender,
        contact: data.contact,
        email: data.email ?? '',
        bloodGroup: data.bloodGroup ?? '',
        priority: data.priority,
        chiefComplaint: data.chiefComplaint,
        symptoms: data.symptoms,
        opdTokenNumber: data.opdTokenNumber || '',
        prescribedDoctorId: data.prescribedDoctorId || req.userId || '',
        prescribedDoctorName: data.prescribedDoctorName,
        prescribedDoctorRoom: data.prescribedDoctorRoom,
        prescribedTestsJson: JSON.stringify(data.prescribedTests),
        prescribedTestItemsJson: JSON.stringify(data.prescribedTestItems),
        completedTestsJson: '[]',
        assignedSmartRouteJson: JSON.stringify(route),
        currentLockedDestinationTestId: route[0] ?? '',
        status: hasTests ? 'in_transit' : 'registered',
        doctorReviewStatus: hasTests ? 'awaiting_lab_reports' : 'awaiting_prescription',
        notes: data.notes,
        registrationTime: data.registrationTime || formatTimeLabel(new Date()),
      },
    });

    for (const tok of data.tokens) {
      const deptCode = DEPT_ID_TO_CODE[tok.departmentId] || tok.departmentId.toUpperCase();
      const dbDept = byFrontendId.get(tok.departmentId) || byCode.get(deptCode) || byId.get(tok.departmentId);
      const deptIdForDb = dbDept?.id || tok.departmentId;
      const roomNo = tok.roomNo || dbDept?.room || '';
      const counterId = tok.counterId || dbDept?.counters?.[0]?.id || '';
      const existingCount = await tx.queueToken.count({ where: { hospitalId, departmentId: deptIdForDb } });
      const waitingCount = await tx.queueToken.count({
        where: { hospitalId, departmentId: deptIdForDb, status: { in: ['waiting', 'called', 'in_progress'] } },
      });

      const createdToken = await tx.queueToken.create({
        data: {
          ...(tok.id ? { id: tok.id } : {}),
          tokenNumber: tok.tokenNumber || `${dbDept?.code || deptCode}-${existingCount + 1}`,
          patientId: patient.id,
          hospitalId,
          testId: tok.testId,
          testName: tok.testName,
          departmentId: deptIdForDb,
          counterId,
          roomNo,
          priority: tok.priority,
          doctorPriority: tok.doctorPriority,
          status: 'waiting',
          queuePosition: Math.round(tok.queuePosition ?? waitingCount + 1),
          estimatedWaitMinutes: Math.round(tok.estimatedWaitMinutes ?? (waitingCount + 1) * 8),
        },
      });
      activeTokenIds[tok.testId] = createdToken.id;
    }

    const updated = await tx.patient.update({
      where: { id: patient.id },
      data: { activeTokenIdsJson: JSON.stringify(activeTokenIds) },
      include: {
        queueTokens: { orderBy: { issuedAt: 'asc' } },
        labReports: { include: { metrics: true } },
        prescriptions: { include: { medications: true, doctor: { select: { name: true } } } },
        dispenseRecords: { include: { pharmacist: { select: { name: true } }, prescription: { include: { medications: true } } } },
      },
    });

    await tx.medicalHistoryEntry.create({
      data: {
        patientId: patient.id,
        type: 'visit',
        title: 'OPD Visit Registered',
        summary: `${data.chiefComplaint} · UHID ${uhid}`,
      },
    });

    return updated;
  });

  const full = await prisma.patient.findUnique({
    where: { id: result.id },
    include: PATIENT_FULL_INCLUDE,
  });

  res.status(201).json(serializePatientRecord(full, byId, hospital.code));
});

const updateVisitSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  age: z.number().int().min(0).max(130).optional(),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  contact: z.string().trim().min(6).max(20).optional(),
  chiefComplaint: z.string().optional(),
  symptoms: z.string().optional(),
  priority: z.enum(['standard', 'senior', 'emergency']).optional(),
  doctorPriority: z.enum(['normal', 'priority', 'urgent']).optional(),
  notes: z.string().optional(),
  prescribedTests: z.array(z.string()).optional(),
  prescribedTestItems: z.array(z.any()).optional(),
  assignedSmartRoute: z.array(z.string()).optional(),
  status: z.string().optional(),
  doctorReviewStatus: z.string().optional(),
  tokens: z.array(z.object({
    id: z.string().optional(),
    tokenNumber: z.string().optional(),
    testId: z.string().min(1),
    testName: z.string().min(1),
    departmentId: z.string().min(1),
    counterId: z.string().optional().default(''),
    roomNo: z.string().optional().default(''),
    priority: z.enum(['standard', 'senior', 'emergency']).optional().default('standard'),
    doctorPriority: z.enum(['normal', 'priority', 'urgent']).optional().default('normal'),
    status: z.string().optional(),
    queuePosition: z.number().optional(),
    estimatedWaitMinutes: z.number().optional(),
  })).optional(),
});

// PUT /api/workspace/patients/:patientId/visit — reconcile prescribed tests & visit details
router.put('/patients/:patientId/visit', requireAuth, requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  const patientId = String(req.params['patientId'] ?? '');
  const parsed = updateVisitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ') });
    return;
  }

  const hospitalId = req.hospitalId!;
  const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
  if (!hospital) { res.status(404).json({ error: 'Hospital not found' }); return; }

  const existing = await prisma.patient.findFirst({
    where: { id: patientId, hospitalId },
    include: { queueTokens: true },
  });
  if (!existing) { res.status(404).json({ error: 'Patient not found' }); return; }

  const data = parsed.data;
  const { byId, byCode, byFrontendId } = await buildHospitalMaps(hospitalId);

  await prisma.$transaction(async tx => {
    const activeTokenIds = { ...safeJsonRecord(existing.activeTokenIdsJson) };
    const nextPrescribed = data.prescribedTests ?? safeJsonArray<string>(existing.prescribedTestsJson);

    if (data.prescribedTests) {
      const targetSet = new Set(data.prescribedTests);
      for (const tok of existing.queueTokens) {
        if (!targetSet.has(tok.testId) && tok.status === 'waiting') {
          await tx.queueToken.update({ where: { id: tok.id }, data: { status: 'cancelled' } });
          delete activeTokenIds[tok.testId];
        }
      }
    }

    if (data.tokens) {
      for (const tok of data.tokens) {
        const already = existing.queueTokens.find(
          t => (tok.id && t.id === tok.id) || (t.testId === tok.testId && t.status !== 'cancelled')
        );
        if (already) {
          activeTokenIds[tok.testId] = already.id;
          continue;
        }
        const deptCode = DEPT_ID_TO_CODE[tok.departmentId] || tok.departmentId.toUpperCase();
        const dbDept = byFrontendId.get(tok.departmentId) || byCode.get(deptCode) || byId.get(tok.departmentId);
        const deptIdForDb = dbDept?.id || tok.departmentId;
        const waitingCount = await tx.queueToken.count({
          where: { hospitalId, departmentId: deptIdForDb, status: { in: ['waiting', 'called', 'in_progress'] } },
        });
        const created = await tx.queueToken.create({
          data: {
            ...(tok.id ? { id: tok.id } : {}),
            tokenNumber: tok.tokenNumber || `${dbDept?.code || deptCode}-${waitingCount + 1}`,
            patientId: existing.id,
            hospitalId,
            testId: tok.testId,
            testName: tok.testName,
            departmentId: deptIdForDb,
            counterId: tok.counterId || dbDept?.counters?.[0]?.id || '',
            roomNo: tok.roomNo || dbDept?.room || '',
            priority: tok.priority,
            doctorPriority: tok.doctorPriority,
            status: 'waiting',
            queuePosition: Math.round(tok.queuePosition ?? waitingCount + 1),
            estimatedWaitMinutes: Math.round(tok.estimatedWaitMinutes ?? (waitingCount + 1) * 8),
          },
        });
        activeTokenIds[tok.testId] = created.id;
      }
    }

    const route = data.assignedSmartRoute ?? nextPrescribed;
    const completed = safeJsonArray<string>(existing.completedTestsJson);
    const nextLocked = route.find(id => !completed.includes(id)) ?? '';

    await tx.patient.update({
      where: { id: existing.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.age !== undefined ? { age: data.age } : {}),
        ...(data.gender ? { gender: data.gender } : {}),
        ...(data.contact ? { contact: data.contact } : {}),
        ...(data.chiefComplaint !== undefined ? { chiefComplaint: data.chiefComplaint } : {}),
        ...(data.symptoms !== undefined ? { symptoms: data.symptoms } : {}),
        ...(data.priority ? { priority: data.priority } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        prescribedTestsJson: JSON.stringify(nextPrescribed),
        ...(data.prescribedTestItems ? { prescribedTestItemsJson: JSON.stringify(data.prescribedTestItems) } : {}),
        assignedSmartRouteJson: JSON.stringify(route),
        currentLockedDestinationTestId: nextLocked,
        activeTokenIdsJson: JSON.stringify(activeTokenIds),
        ...(data.status ? { status: data.status } : {}),
        ...(data.doctorReviewStatus ? { doctorReviewStatus: data.doctorReviewStatus } : {}),
      },
    });
  });

  const refreshed = await prisma.patient.findUnique({
    where: { id: existing.id },
    include: PATIENT_FULL_INCLUDE,
  });

  res.json(serializePatientRecord(refreshed, byId, hospital.code));
});

const optionalHandwrittenImageSchema = z
  .string()
  .max(600_000)
  .refine(
    (val) => !val || /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Invalid image attachment'
  )
  .optional()
  .default('');

const dischargeSchema = z.object({
  doctorNotes: z.string().optional().default(''),
  doctorSignature: z.string().optional().default(''),
  followUpDate: z.string().max(40).optional().default(''),
  handwrittenImage: optionalHandwrittenImageSchema,
  medicationsSummary: z.string().max(2000).optional().default(''),
  publishFinalReport: z.boolean().optional().default(false),
  prescription: z.object({
    diagnosis: z.string().optional().default(''),
    clinicalNotes: z.string().optional().default(''),
    followUpDate: z.string().optional().default(''),
    handwrittenImage: optionalHandwrittenImageSchema,
    medications: z.array(z.object({
      drugName: z.string().min(1),
      genericName: z.string().optional().default(''),
      dose: z.string().min(1),
      frequency: z.string().min(1),
      duration: z.string().min(1),
      route: z.string().optional().default('Oral'),
      instructions: z.string().optional().default(''),
      quantity: z.string().optional().default(''),
    })),
  }).optional(),
});

// POST /api/workspace/patients/:patientId/discharge — verify reports, close queue, optional Rx + Final Lab Report
router.post('/patients/:patientId/discharge', requireAuth, requireRole('doctor'), async (req: AuthRequest, res: Response): Promise<void> => {
  const patientId = String(req.params['patientId'] ?? '');
  const parsed = dischargeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid discharge payload' });
    return;
  }

  const hospitalId = req.hospitalId!;
  const patient = await prisma.patient.findFirst({ where: { id: patientId, hospitalId } });
  if (!patient) { res.status(404).json({ error: 'Patient not found' }); return; }

  const doctor = await prisma.user.findUnique({ where: { id: req.userId! }, select: { name: true } });
  const {
    doctorNotes,
    doctorSignature,
    followUpDate,
    handwrittenImage,
    medicationsSummary,
    publishFinalReport,
    prescription,
  } = parsed.data;
  const resolvedDoctorName = doctorSignature || doctor?.name || patient.prescribedDoctorName || 'Attending Physician';

  const { createdRx, createdFinalReport } = await prisma.$transaction(async tx => {
    let newlyCreatedFinalReport = null;
    await tx.labReport.updateMany({
      where: { patientId, hospitalId, status: { not: 'verified_by_doctor' } },
      data: {
        status: 'verified_by_doctor',
        doctorNotes: doctorNotes || undefined,
        doctorSignature: resolvedDoctorName,
      },
    });

    await tx.queueToken.updateMany({
      where: { patientId, hospitalId, status: { in: ['waiting', 'called', 'in_progress', 'on_hold'] } },
      data: { status: 'cancelled' },
    });

    await tx.patient.update({
      where: { id: patientId },
      data: {
        status: 'discharged',
        doctorReviewStatus: 'completed',
        notes: doctorNotes || patient.notes,
        currentLockedDestinationTestId: '',
      },
    });

    let newlyCreatedRx = null;
    if (prescription && prescription.medications.length > 0) {
      newlyCreatedRx = await tx.prescription.create({
        data: {
          id: generatePrescriptionId(),
          patientId,
          doctorId: req.userId!,
          hospitalId,
          diagnosis: prescription.diagnosis,
          clinicalNotes: prescription.clinicalNotes,
          followUpDate: prescription.followUpDate || followUpDate,
          handwrittenImage: prescription.handwrittenImage || handwrittenImage || '',
          validUntil: addDays(new Date(), 30),
          medications: {
            create: prescription.medications.map(m => ({
              drugName: m.drugName,
              genericName: m.genericName ?? '',
              dose: m.dose,
              frequency: m.frequency,
              duration: m.duration,
              route: m.route ?? 'Oral',
              instructions: m.instructions ?? '',
              quantity: m.quantity ?? '',
            })),
          },
        },
        include: { medications: true },
      });
    } else if (handwrittenImage || followUpDate) {
      const latestRx = await tx.prescription.findFirst({
        where: { patientId, hospitalId },
        orderBy: { issuedAt: 'desc' },
      });
      if (latestRx) {
        await tx.prescription.update({
          where: { id: latestRx.id },
          data: {
            ...(followUpDate ? { followUpDate } : {}),
            ...(handwrittenImage ? { handwrittenImage } : {}),
          },
        });
      }
    }

    if (publishFinalReport) {
      const existingReports = await tx.labReport.findMany({
        where: { patientId, hospitalId, visitArchiveId: '', NOT: { testId: 'final-lab-report' } },
        include: { metrics: true },
      });
      const existingRxList = await tx.prescription.findMany({
        where: { patientId, hospitalId, visitArchiveId: '' },
        include: { medications: true },
        orderBy: { issuedAt: 'desc' },
      });
      const resolvedMedSummary =
        medicationsSummary ||
        existingRxList
          .flatMap(r => r.medications.map(m => `${m.drugName} (${m.dose}, ${m.frequency} × ${m.duration})`))
          .join('; ') ||
        'No medicines prescribed';
      const hasCriticalFinding = existingReports.some(r => r.isCritical || r.metrics.some(m => m.flag === 'critical'));
      const followUpLabel = followUpDate || existingRxList[0]?.followUpDate || 'As advised by doctor';
      const finalSummary = [
        doctorNotes || patient.notes || 'Clinical consultation and diagnostic review completed.',
        followUpLabel && followUpLabel !== 'As advised by doctor' ? `Follow-up: ${followUpLabel}` : '',
        resolvedMedSummary !== 'No medicines prescribed' ? `Medicines: ${resolvedMedSummary}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const activeFinal = await tx.labReport.findFirst({
        where: { patientId, hospitalId, testId: 'final-lab-report', visitArchiveId: '' },
      });
      const baseFinalId = `rep-final-${patientId}`;
      const existingBaseFinal = activeFinal
        ? null
        : await tx.labReport.findUnique({ where: { id: baseFinalId }, select: { id: true } });
      const targetFinalId = activeFinal
        ? activeFinal.id
        : existingBaseFinal
          ? `${baseFinalId}-${Date.now().toString(36)}`
          : baseFinalId;

      newlyCreatedFinalReport = await tx.labReport.upsert({
        where: { id: targetFinalId },
        update: {
          status: 'verified_by_doctor',
          summary: finalSummary,
          doctorNotes: doctorNotes || patient.notes || 'All lab findings reviewed & signed off.',
          doctorSignature: resolvedDoctorName,
          technicianName: resolvedDoctorName,
          technicianNotes: followUpLabel ? `Next Follow-Up: ${followUpLabel}` : '',
          ...(handwrittenImage ? { handwrittenImage } : {}),
          isCritical: hasCriticalFinding,
          metrics: {
            deleteMany: {},
            create: [
              {
                label: 'Diagnostic Reports Reviewed',
                value: `${existingReports.length}`,
                unit: 'report(s)',
                normalRange: 'Doctor Reviewed',
                flag: hasCriticalFinding ? 'high' : 'normal',
              },
              {
                label: 'Follow-Up Visit',
                value: followUpLabel,
                unit: '',
                normalRange: 'OPD Schedule',
                flag: 'normal',
              },
              {
                label: 'Prescribed Medicines',
                value: resolvedMedSummary.slice(0, 180),
                unit: '',
                normalRange: 'Hospital Medical / Outside Pharmacy',
                flag: 'normal',
              },
            ],
          },
        },
        create: {
          id: targetFinalId,
          patientId,
          hospitalId,
          testId: 'final-lab-report',
          testName: 'Final Lab Report',
          technicalName: 'Doctor Follow-Up Summary & Prescribed Medicines',
          departmentId: 'dept-opd',
          counterId: 'opd-final',
          roomNo: patient.prescribedDoctorRoom || 'OPD Consultation',
          technicianName: resolvedDoctorName,
          status: 'verified_by_doctor',
          summary: finalSummary,
          isCritical: hasCriticalFinding,
          doctorNotes: doctorNotes || patient.notes || 'All lab findings reviewed & signed off.',
          doctorSignature: resolvedDoctorName,
          technicianNotes: followUpLabel ? `Next Follow-Up: ${followUpLabel}` : '',
          handwrittenImage: handwrittenImage || '',
          metrics: {
            create: [
              {
                label: 'Diagnostic Reports Reviewed',
                value: `${existingReports.length}`,
                unit: 'report(s)',
                normalRange: 'Doctor Reviewed',
                flag: hasCriticalFinding ? 'high' : 'normal',
              },
              {
                label: 'Follow-Up Visit',
                value: followUpLabel,
                unit: '',
                normalRange: 'OPD Schedule',
                flag: 'normal',
              },
              {
                label: 'Prescribed Medicines',
                value: resolvedMedSummary.slice(0, 180),
                unit: '',
                normalRange: 'Hospital Medical / Outside Pharmacy',
                flag: 'normal',
              },
            ],
          },
        },
        include: { metrics: true },
      });
    }

    return { createdRx: newlyCreatedRx, createdFinalReport: newlyCreatedFinalReport };
  });

  res.json({ discharged: true, prescription: createdRx, finalReport: createdFinalReport });
});

// PATCH /api/workspace/tokens/:tokenId — call / hold / recall / skip token
router.patch('/tokens/:tokenId', requireAuth, requireRole('lab_tech', 'doctor', 'admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  const tokenId = String(req.params['tokenId'] ?? '');
  const { status } = req.body as { status?: string };
  if (!status || !['waiting', 'called', 'in_progress', 'on_hold', 'skipped', 'completed'].includes(status)) {
    res.status(400).json({ error: 'Valid token status required' });
    return;
  }

  const existing = await prisma.queueToken.findFirst({ where: { id: tokenId, hospitalId: req.hospitalId } });
  if (!existing) { res.status(404).json({ error: 'Token not found' }); return; }

  const token = await prisma.$transaction(async tx => {
    const updated = await tx.queueToken.update({
      where: { id: tokenId },
      data: {
        status,
        ...(status === 'called' ? { calledAt: new Date() } : {}),
        ...(status === 'completed' ? { completedAt: new Date() } : {}),
      },
    });
    if (status === 'called' || status === 'in_progress') {
      await tx.patient.update({ where: { id: existing.patientId }, data: { status: 'in_test' } });
    }
    return updated;
  });

  res.json({ token });
});

const workspaceLabReportSchema = z.object({
  queueTokenId: z.string().min(1),
  summary: z.string().optional().default(''),
  technicianNotes: z.string().optional().default(''),
  isCritical: z.boolean().optional().default(false),
  actualTurnaroundMinutes: z.number().optional(),
  metrics: z.array(z.object({
    label: z.string().min(1),
    value: z.string().min(1),
    unit: z.string().default(''),
    normalRange: z.string().default(''),
    flag: z.enum(['normal', 'high', 'low', 'critical']).default('normal'),
  })).default([]),
});

// POST /api/workspace/lab-report — complete token, record lab report, advance patient queue state
router.post('/lab-report', requireAuth, requireRole('lab_tech', 'doctor'), async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = workspaceLabReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report payload' });
    return;
  }

  const { queueTokenId, summary, technicianNotes, isCritical, actualTurnaroundMinutes, metrics } = parsed.data;
  const hospitalId = req.hospitalId!;

  const token = await prisma.queueToken.findFirst({ where: { id: queueTokenId, hospitalId } });
  if (!token) { res.status(404).json({ error: 'Queue token not found' }); return; }
  if (token.status === 'completed' || token.status === 'cancelled') {
    res.status(409).json({ error: `Token is already ${token.status}` });
    return;
  }

  const tech = await prisma.user.findUnique({ where: { id: req.userId! }, select: { name: true } });

  const report = await prisma.$transaction(async tx => {
    await tx.queueToken.update({
      where: { id: token.id },
      data: { status: 'completed', completedAt: new Date() },
    });

    const created = await tx.labReport.create({
      data: {
        patientId: token.patientId,
        queueTokenId: token.id,
        technicianId: req.userId!,
        hospitalId,
        testId: token.testId,
        testName: token.testName,
        technicalName: TEST_CATALOG_META[token.testId]?.technicalName || token.testName,
        departmentId: token.departmentId,
        counterId: token.counterId,
        roomNo: token.roomNo,
        technicianName: tech?.name || 'Lab Technician',
        summary,
        technicianNotes,
        actualTurnaroundMinutes,
        isCritical,
        status: 'uploaded',
        metrics: {
          create: metrics.map(m => ({
            label: m.label,
            value: m.value,
            unit: m.unit,
            normalRange: m.normalRange,
            flag: m.flag,
          })),
        },
      },
      include: { metrics: true },
    });

    const pat = await tx.patient.findUniqueOrThrow({ where: { id: token.patientId } });
    const prescribed = safeJsonArray<string>(pat.prescribedTestsJson);
    const completed = Array.from(new Set([...safeJsonArray<string>(pat.completedTestsJson), token.testId]));
    const route = safeJsonArray<string>(pat.assignedSmartRouteJson, prescribed);
    const allDone = prescribed.length > 0 && prescribed.every(id => completed.includes(id));
    const nextTest = route.find(id => !completed.includes(id)) ?? '';

    await tx.patient.update({
      where: { id: pat.id },
      data: {
        completedTestsJson: JSON.stringify(completed),
        currentLockedDestinationTestId: nextTest,
        status: allDone ? 'all_completed' : 'in_transit',
        doctorReviewStatus: allDone ? 'reports_ready' : pat.doctorReviewStatus === 'completed' ? 'completed' : 'awaiting_lab_reports',
      },
    });

    await tx.medicalHistoryEntry.create({
      data: {
        patientId: pat.id,
        type: 'lab_report',
        title: `Lab report: ${token.testName}`,
        summary: summary || `${token.testName} uploaded.`,
        linkedReportId: created.id,
      },
    });

    return created;
  });

  res.status(201).json({ report });
});

// GET /api/workspace/public-pass/:query — scoped single-patient lookup for Patient Boarding Pass
router.get('/public-pass/:query', async (req: Request, res: Response): Promise<void> => {
  const rawQuery = String(req.params['query'] ?? '').trim();
  const hospCode = String(req.query['hospital'] ?? '').trim();
  if (!rawQuery) { res.status(400).json({ error: 'Search query required' }); return; }

  const hospital = hospCode ? await findHospitalByCodeOrAlias(hospCode) : null;
  const upper = rawQuery.toUpperCase();
  const digits = rawQuery.replace(/\D/g, '').slice(-10);

  const includeFull = PATIENT_FULL_INCLUDE;

  let matched: any[] = await prisma.patient.findMany({
    where: {
      isActive: true,
      ...(hospital ? { hospitalId: hospital.id } : {}),
      OR: [
        { qrSessionId: upper },
        { uhid: upper },
        { opdTokenNumber: upper },
      ],
    },
    include: includeFull,
    take: 5,
  });

  if (matched.length === 0 && digits.length >= 10) {
    const candidates = await prisma.patient.findMany({
      where: { isActive: true, ...(hospital ? { hospitalId: hospital.id } : {}) },
      include: includeFull,
    });
    matched = candidates.filter(p => p.contact.replace(/\D/g, '').endsWith(digits));
  }

  if (matched.length === 0) {
    res.status(404).json({ error: 'No patient pass found matching that token, UHID, or mobile number.' });
    return;
  }

  if (matched.length > 1) {
    res.json({
      matches: matched.map(p => ({
        id: p.id,
        name: p.name,
        uhid: p.uhid,
        qrSessionId: p.qrSessionId,
        opdTokenNumber: p.opdTokenNumber || `OPD-${p.uhid.slice(-3)}`,
        hospitalCode: p.hospital.code,
      })),
    });
    return;
  }

  const target = matched[0];
  res.set('Cache-Control', 'no-store').json(await buildPublicPassPayload(target));
});

async function buildPublicPassPayload(target: any) {
  const { byId } = await buildHospitalMaps(target.hospitalId);
  const serialized = serializePatientRecord(target, byId, target.hospital.code);

  // Anonymized active queue tokens across the same hospital so the patient portal
  // sees live waiting/called/in-progress counts at every lab without exposing peer PII.
  const otherActiveTokens = await prisma.queueToken.findMany({
    where: {
      hospitalId: target.hospitalId,
      patientId: { not: target.id },
      status: { in: ['waiting', 'called', 'in_progress'] },
      patient: { isActive: true },
    },
    orderBy: { issuedAt: 'asc' },
  });

  const hospitalActiveTokens = otherActiveTokens.map((t, idx) => ({
    id: t.id,
    tokenNumber: t.tokenNumber,
    patientId: `queue-peer-${idx + 1}`,
    hospitalId: target.hospitalId,
    hospitalCode: target.hospital.code,
    patientName: 'In Queue',
    patientUhid: '',
    patientAge: 0,
    patientGender: 'Other' as const,
    testId: t.testId,
    testName: t.testName || TEST_CATALOG_META[t.testId]?.name || t.testId,
    departmentId: resolveFrontendDeptId(t.departmentId, byId),
    counterId: t.counterId || '',
    roomNo: t.roomNo || '',
    priority: (t.priority || 'standard') as 'standard' | 'senior' | 'emergency',
    doctorPriority: (t.doctorPriority || 'normal') as 'normal' | 'priority' | 'urgent',
    status: t.status,
    issuedAt: formatTimeLabel(new Date(t.issuedAt)),
    calledAtMs: t.calledAt ? new Date(t.calledAt).getTime() : undefined,
    queuePosition: t.queuePosition,
    estimatedWaitMinutes: t.estimatedWaitMinutes,
  }));

  return {
    hospital: target.hospital,
    fetchedAt: new Date().toISOString(),
    hospitalActiveTokens,
    ...serialized,
  };
}

const publicRegisterSchema = z.object({
  hospitalCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required').max(120),
  contact: z.string().trim().min(6, 'Mobile number is required').max(20),
  age: z.coerce.number().int().min(0, 'Age must be 0 or above').max(130, 'Invalid age'),
  gender: z.enum(['Male', 'Female', 'Other']),
  chiefComplaint: z.string().trim().max(240).optional().default('OPD Consultation'),
});

// POST /api/workspace/public-register — patient self-registration scoped to a registered hospital
router.post('/public-register', async (req: Request, res: Response): Promise<void> => {
  const parsed = publicRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map(i => i.message).join(', '),
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const data = parsed.data;
  const digits = data.contact.replace(/\D/g, '');
  if (digits.length < 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }
  const normalizedPhone = digits.slice(-10);

  const hospital = await findHospitalByCodeOrAlias(data.hospitalCode);
  if (!hospital || !hospital.isActive) {
    res.status(404).json({ error: 'Selected hospital was not found in the QCare network.' });
    return;
  }

  const createdRecord = await prisma.$transaction(async tx => {
    const attendingDoctor = await tx.user.findFirst({
      where: { hospitalId: hospital.id, role: 'doctor', isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    const existingHospitalPatients = await tx.patient.findMany({
      where: { hospitalId: hospital.id },
      select: { opdTokenNumber: true },
    });

    let maxOpdNum = 10;
    for (const row of existingHospitalPatients) {
      const m = /^OPD-(\d+)$/i.exec(row.opdTokenNumber || '');
      if (m) {
        maxOpdNum = Math.max(maxOpdNum, parseInt(m[1], 10));
      }
    }
    const opdTokenNumber = `OPD-${maxOpdNum + 1}`;

    const year = new Date().getFullYear();
    let uhid = '';
    let qrSessionId = '';
    for (let attempt = 0; attempt < 25; attempt++) {
      const serial = String(Math.floor(1000 + Math.random() * 9000));
      const candidateUhid = `QC-${year}-${serial}`;
      const candidateQr = `QC-${serial}`;
      const clash = await tx.patient.findFirst({
        where: { OR: [{ uhid: candidateUhid }, { qrSessionId: candidateQr }] },
        select: { id: true },
      });
      if (!clash) {
        uhid = candidateUhid;
        qrSessionId = candidateQr;
        break;
      }
    }
    if (!uhid || !qrSessionId) {
      const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
      uhid = `QC-${year}-${suffix}`;
      qrSessionId = `QC-${suffix}`;
    }

    const complaint = data.chiefComplaint.trim() || 'OPD Consultation';
    const created = await tx.patient.create({
      data: {
        uhid,
        qrSessionId,
        hospitalId: hospital.id,
        name: data.name,
        age: data.age,
        gender: data.gender,
        contact: normalizedPhone,
        email: data.email.toLowerCase(),
        priority: data.age >= 60 ? 'senior' : 'standard',
        chiefComplaint: complaint,
        symptoms: complaint,
        opdTokenNumber,
        prescribedDoctorId: attendingDoctor?.id || 'doc-on-duty',
        prescribedDoctorName: attendingDoctor?.name || 'Attending Physician',
        prescribedDoctorRoom: attendingDoctor?.identifier || 'OPD Desk',
        prescribedTestsJson: '[]',
        prescribedTestItemsJson: '[]',
        completedTestsJson: '[]',
        assignedSmartRouteJson: '[]',
        currentLockedDestinationTestId: '',
        activeTokenIdsJson: '{}',
        status: 'registered',
        doctorReviewStatus: 'awaiting_prescription',
        registrationTime: formatTimeLabel(new Date()),
      },
    });

    await tx.medicalHistoryEntry.create({
      data: {
        patientId: created.id,
        type: 'visit',
        title: `Self-registration · ${hospital.shortName}`,
        summary: `OPD token ${opdTokenNumber} · ${complaint}`,
      },
    });

    return tx.patient.findUniqueOrThrow({
      where: { id: created.id },
      include: {
        hospital: true,
        queueTokens: { orderBy: { issuedAt: 'asc' } },
        labReports: { include: { metrics: true }, orderBy: { createdAt: 'desc' } },
        prescriptions: {
          include: { medications: true, doctor: { select: { name: true } } },
          orderBy: { issuedAt: 'desc' },
        },
        dispenseRecords: {
          include: {
            pharmacist: { select: { name: true } },
            prescription: { include: { medications: true } },
          },
          orderBy: { dispensedAt: 'desc' },
        },
      },
    });
  });

  res.status(201).set('Cache-Control', 'no-store').json(await buildPublicPassPayload(createdRecord));
});

const externalPatientReportSchema = z.object({
  hospitalCode: z.string().optional(),
  testId: z.string().optional().default('external-upload'),
  testName: z.string().trim().min(2).max(120),
  labName: z.string().trim().max(120).optional().default('Outside Diagnostic Lab'),
  summary: z.string().trim().min(1).max(600),
  notes: z.string().trim().max(600).optional().default(''),
  metrics: z.array(z.object({
    label: z.string().trim().min(1).max(80),
    value: z.string().trim().min(1).max(60),
    unit: z.string().trim().max(30).optional().default(''),
    normalRange: z.string().trim().max(60).optional().default(''),
    flag: z.enum(['normal', 'high', 'low', 'critical']).optional().default('normal'),
  })).max(20).optional().default([]),
});

// POST /api/workspace/public-pass/:query/external-report — persist patient-uploaded outside report
router.post('/public-pass/:query/external-report', async (req: Request, res: Response): Promise<void> => {
  const rawQuery = String(req.params['query'] ?? '').trim().toUpperCase();
  if (!rawQuery) {
    res.status(400).json({ error: 'Patient pass code required' });
    return;
  }

  const parsed = externalPatientReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid external report payload', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const { hospitalCode, testId, testName, labName, summary, notes, metrics } = parsed.data;
  const hospital = hospitalCode ? await findHospitalByCodeOrAlias(hospitalCode) : null;

  const target = await prisma.patient.findFirst({
    where: {
      isActive: true,
      ...(hospital ? { hospitalId: hospital.id } : {}),
      OR: [{ qrSessionId: rawQuery }, { uhid: rawQuery }],
    },
    include: { queueTokens: true },
  });

  if (!target) {
    res.status(404).json({ error: 'Patient pass not found' });
    return;
  }

  const normalizedLab = labName || 'Outside Lab';
  const isCritical = metrics.some(m => m.flag === 'critical');

  const updatedRecord = await prisma.$transaction(async tx => {
    const activeTok = testId && testId !== 'external-upload'
      ? target.queueTokens.find(t => t.testId === testId && t.status !== 'cancelled' && t.status !== 'completed')
      : undefined;

    if (activeTok) {
      await tx.queueToken.update({
        where: { id: activeTok.id },
        data: { status: 'completed', completedAt: new Date() },
      });
    }

    const created = await tx.labReport.create({
      data: {
        patientId: target.id,
        hospitalId: target.hospitalId,
        ...(activeTok ? { queueTokenId: activeTok.id } : {}),
        testId: testId || 'external-upload',
        testName,
        technicalName: TEST_CATALOG_META[testId]?.technicalName || testName,
        departmentId: activeTok?.departmentId || 'dept-external',
        counterId: 'external',
        roomNo: normalizedLab,
        technicianName: `Patient Upload · ${normalizedLab}`,
        summary,
        technicianNotes: notes,
        isCritical,
        status: 'uploaded',
        metrics: {
          create: metrics.map(m => ({
            label: m.label,
            value: m.value,
            unit: m.unit,
            normalRange: m.normalRange,
            flag: m.flag,
          })),
        },
      },
    });

    const prescribed = safeJsonArray<string>(target.prescribedTestsJson);
    const existingCompleted = safeJsonArray<string>(target.completedTestsJson);
    const completed = testId && prescribed.includes(testId)
      ? Array.from(new Set([...existingCompleted, testId]))
      : existingCompleted;
    const route = safeJsonArray<string>(target.assignedSmartRouteJson, prescribed);
    const allDone = prescribed.length > 0 && prescribed.every(id => completed.includes(id));
    const nextLocked = route.find(id => !completed.includes(id)) ?? '';

    if (testId && prescribed.includes(testId)) {
      await tx.patient.update({
        where: { id: target.id },
        data: {
          completedTestsJson: JSON.stringify(completed),
          currentLockedDestinationTestId: nextLocked,
          status: allDone ? 'all_completed' : 'in_transit',
          doctorReviewStatus: allDone ? 'reports_ready' : target.doctorReviewStatus === 'completed' ? 'completed' : 'awaiting_lab_reports',
        },
      });
    }

    await tx.medicalHistoryEntry.create({
      data: {
        patientId: target.id,
        type: 'lab_report',
        title: `Patient uploaded report: ${testName}`,
        summary,
        linkedReportId: created.id,
      },
    });

    return prisma.patient.findUniqueOrThrow({
      where: { id: target.id },
      include: PATIENT_FULL_INCLUDE,
    });
  });

  const { byId } = await buildHospitalMaps(updatedRecord.hospitalId);
  const serialized = serializePatientRecord(updatedRecord, byId, updatedRecord.hospital.code);
  res.status(201).json({
    hospital: updatedRecord.hospital,
    ...serialized,
  });
});

const publicNextTestSchema = z.object({
  hospitalCode: z.string().optional(),
  testId: z.string().trim().min(1).max(80).nullable(),
});

// PUT /api/workspace/public-pass/:query/next-test — persist patient manual destination switch
router.put('/public-pass/:query/next-test', async (req: Request, res: Response): Promise<void> => {
  const rawQuery = String(req.params['query'] ?? '').trim().toUpperCase();
  if (!rawQuery) {
    res.status(400).json({ error: 'Patient pass code required' });
    return;
  }

  const parsed = publicNextTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid next-test payload' });
    return;
  }

  const hospital = parsed.data.hospitalCode ? await findHospitalByCodeOrAlias(parsed.data.hospitalCode) : null;
  const target = await prisma.patient.findFirst({
    where: {
      isActive: true,
      ...(hospital ? { hospitalId: hospital.id } : {}),
      OR: [{ qrSessionId: rawQuery }, { uhid: rawQuery }],
    },
  });

  if (!target) {
    res.status(404).json({ error: 'Patient pass not found' });
    return;
  }

  const prescribed = safeJsonArray<string>(target.prescribedTestsJson);
  const completed = safeJsonArray<string>(target.completedTestsJson);
  const nextTestId = parsed.data.testId;
  if (nextTestId && !prescribed.includes(nextTestId)) {
    res.status(400).json({ error: 'Requested test is not in prescribed list' });
    return;
  }
  if (nextTestId && completed.includes(nextTestId)) {
    res.status(400).json({ error: 'Requested test is already completed' });
    return;
  }

  const updated = await prisma.patient.update({
    where: { id: target.id },
    data: {
      currentLockedDestinationTestId: nextTestId || '',
    },
  });

  res.json({
    patientId: updated.id,
    currentLockedDestinationTestId: updated.currentLockedDestinationTestId,
  });
});

const newCheckupSchema = z.object({
  hospitalCode: z.string().optional(),
  chiefComplaint: z.string().trim().max(240).optional().default(''),
});

async function archiveCompletedVisitAndResetPatient(
  patientId: string,
  chiefComplaint?: string
) {
  return prisma.$transaction(async tx => {
    const existing = await tx.patient.findUnique({
      where: { id: patientId },
      include: {
        hospital: true,
        labReports: { where: { visitArchiveId: '' }, include: { metrics: true }, orderBy: { createdAt: 'desc' } },
        prescriptions: {
          where: { visitArchiveId: '' },
          include: { medications: true },
          orderBy: { issuedAt: 'desc' },
        },
      },
    });
    if (!existing) throw new Error('PATIENT_NOT_FOUND');
    if (existing.status !== 'discharged' && existing.doctorReviewStatus !== 'completed') {
      throw new Error('CHECKUP_NOT_COMPLETED');
    }

    const archiveId = `arch-${existing.opdTokenNumber || 'OPD'}-${Date.now().toString(36)}`;
    const activeFinalReport = existing.labReports.find((r: any) => r.testId === 'final-lab-report');
    const latestRx = existing.prescriptions[0];
    const followUpLabel =
      latestRx?.followUpDate ||
      (activeFinalReport?.technicianNotes?.startsWith('Next Follow-Up: ')
        ? activeFinalReport.technicianNotes.replace('Next Follow-Up: ', '').trim()
        : '');

    const archivedSummaryMeta = {
      archiveId,
      opdTokenNumber: existing.opdTokenNumber || `OPD-${existing.uhid.slice(-3)}`,
      chiefComplaint: existing.chiefComplaint || 'OPD Consultation',
      doctorName: existing.prescribedDoctorName || existing.hospital?.name || 'Attending Physician',
      doctorRoom: existing.prescribedDoctorRoom || '',
      doctorNotes: activeFinalReport?.doctorNotes || existing.notes || '',
      followUpDate: followUpLabel || '',
      diagnosis: latestRx?.diagnosis || '',
      prescribedTests: safeJsonArray<string>(existing.prescribedTestsJson),
      completedAt: new Date().toISOString(),
    };

    await tx.labReport.updateMany({
      where: { patientId: existing.id, hospitalId: existing.hospitalId, visitArchiveId: '' },
      data: { visitArchiveId: archiveId },
    });

    await tx.prescription.updateMany({
      where: { patientId: existing.id, hospitalId: existing.hospitalId, visitArchiveId: '' },
      data: { visitArchiveId: archiveId },
    });

    await tx.queueToken.updateMany({
      where: { patientId: existing.id, hospitalId: existing.hospitalId, status: { not: 'cancelled' } },
      data: { status: 'cancelled' },
    });

    await tx.medicalHistoryEntry.create({
      data: {
        patientId: existing.id,
        type: 'completed_visit',
        title: `Completed Checkup · ${archivedSummaryMeta.opdTokenNumber}`,
        summary: JSON.stringify(archivedSummaryMeta),
      },
    });

    const hospitalPatientCount = await tx.patient.count({ where: { hospitalId: existing.hospitalId } });
    const historyVisitCount = await tx.medicalHistoryEntry.count({
      where: { patientId: existing.id, type: 'completed_visit' },
    });
    const nextOpdToken = `OPD-${hospitalPatientCount + historyVisitCount + 20}`;
    const cleanNewComplaint = (chiefComplaint || '').trim() || 'Follow-up / New Checkup';

    return tx.patient.update({
      where: { id: existing.id },
      data: {
        status: 'registered',
        doctorReviewStatus: 'awaiting_prescription',
        opdTokenNumber: nextOpdToken,
        chiefComplaint: cleanNewComplaint,
        symptoms: cleanNewComplaint,
        notes: '',
        prescribedTestsJson: '[]',
        prescribedTestItemsJson: '[]',
        completedTestsJson: '[]',
        assignedSmartRouteJson: '[]',
        activeTokenIdsJson: '{}',
        currentLockedDestinationTestId: '',
        registrationTime: formatTimeLabel(new Date()),
      },
      include: PATIENT_FULL_INCLUDE,
    });
  });
}

// POST /api/workspace/public-pass/:query/new-checkup — archive completed visit to history & reset active checkup
router.post('/public-pass/:query/new-checkup', async (req: Request, res: Response): Promise<void> => {
  const rawQuery = String(req.params['query'] ?? '').trim().toUpperCase();
  if (!rawQuery) {
    res.status(400).json({ error: 'Patient pass code required' });
    return;
  }

  const parsed = newCheckupSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid new checkup payload' });
    return;
  }

  const hospital = parsed.data.hospitalCode ? await findHospitalByCodeOrAlias(parsed.data.hospitalCode) : null;
  const target = await prisma.patient.findFirst({
    where: {
      isActive: true,
      ...(hospital ? { hospitalId: hospital.id } : {}),
      OR: [{ qrSessionId: rawQuery }, { uhid: rawQuery }],
    },
  });

  if (!target) {
    res.status(404).json({ error: 'Patient pass not found' });
    return;
  }

  try {
    const updatedPatient = await archiveCompletedVisitAndResetPatient(target.id, parsed.data.chiefComplaint);
    res.set('Cache-Control', 'no-store').json(await buildPublicPassPayload(updatedPatient));
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'CHECKUP_NOT_COMPLETED') {
      res.status(400).json({ error: 'Complete the current checkup before starting a new checkup.' });
      return;
    }
    res.status(500).json({ error: 'Could not start a new checkup right now.' });
  }
});

// POST /api/workspace/patients/:patientId/new-checkup — staff-initiated archive & new checkup
router.post('/patients/:patientId/new-checkup', requireAuth, requireRole('doctor', 'admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  const patientId = String(req.params['patientId'] ?? '');
  const target = await prisma.patient.findFirst({ where: { id: patientId, hospitalId: req.hospitalId } });
  if (!target) {
    res.status(404).json({ error: 'Patient not found' });
    return;
  }

  const parsed = newCheckupSchema.safeParse(req.body ?? {});
  try {
    const updatedPatient = await archiveCompletedVisitAndResetPatient(
      target.id,
      parsed.success ? parsed.data.chiefComplaint : ''
    );
    const { byId } = await buildHospitalMaps(updatedPatient.hospitalId);
    res.json(serializePatientRecord(updatedPatient, byId, updatedPatient.hospital.code));
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'CHECKUP_NOT_COMPLETED') {
      res.status(400).json({ error: 'Complete the current checkup before starting a new checkup.' });
      return;
    }
    res.status(500).json({ error: 'Could not start a new checkup right now.' });
  }
});

export default router;
