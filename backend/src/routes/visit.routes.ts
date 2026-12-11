import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../config/prisma';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { generateQRSessionId, readVisitPass } from '../utils/auth';
import { DEPT_ID_TO_CODE, TEST_CATALOG_META, formatTimeLabel } from '../utils/hospitalMapping';

const router = Router();
const order = z.object({ departmentCode: z.string().trim().min(1), testName: z.string().trim().min(1).max(150) });
const visits = z.array(z.object({
  visitId: z.string().trim().min(1).max(100),
  name: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  contact: z.string().trim().min(6).max(20),
  chiefComplaint: z.string().trim().max(300).optional().default('Imported OPD Visit'),
  priority: z.enum(['standard', 'senior', 'emergency']).optional().default('standard'),
  opdTokenNumber: z.string().trim().max(40).optional(),
  orders: z.array(order).max(25).optional(),
  testIds: z.array(z.string().trim().min(1)).max(25).optional(),
})).min(1).max(100);

router.post('/', requireAuth, requireRole('doctor'), async (req: AuthRequest, res) => {
  const result = visits.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ') });
    return;
  }

  const hospitalId = req.hospitalId!;
  const departments = await prisma.department.findMany({
    where: { hospitalId, isActive: true },
    include: { counters: { where: { isActive: true } } },
  });
  const byCode = new Map(departments.map(dept => [dept.code.toUpperCase(), dept]));
  const doctor = await prisma.user.findUnique({ where: { id: req.userId! }, select: { id: true, name: true, identifier: true } });

  // Validate all rows atomically before inserting any record
  for (let idx = 0; idx < result.data.length; idx++) {
    const row = result.data[idx]!;
    if (row.orders) {
      for (const o of row.orders) {
        if (!byCode.has(o.departmentCode.toUpperCase())) {
          res.status(400).json({ error: 'Unknown department code for this hospital.' });
          return;
        }
      }
    }
    if (row.testIds) {
      for (const tid of row.testIds) {
        const meta = TEST_CATALOG_META[tid];
        if (!meta) {
          res.status(400).json({ error: `Visit ${idx + 1}: Unknown test ID "${tid}".` });
          return;
        }
        const code = DEPT_ID_TO_CODE[meta.departmentId] || meta.deptCode;
        if (!byCode.has(code)) {
          res.status(400).json({ error: `Visit ${idx + 1}: Department "${code}" not active in this hospital.` });
          return;
        }
      }
    }
  }

  const imported = await prisma.$transaction(async tx => {
    let count = 0;
    const basePatCount = await tx.patient.count({ where: { hospitalId } });

    for (let idx = 0; idx < result.data.length; idx++) {
      const row = result.data[idx]!;
      const importVisitId = row.visitId;
      const existing = await tx.patient.findUnique({
        where: { hospitalId_importVisitId: { hospitalId, importVisitId } },
      });
      if (existing) continue;

      const resolvedTestIds: string[] = [];
      const orderItems: Array<{ testId: string; testName: string; dept: (typeof departments)[number] }> = [];

      for (const o of row.orders ?? []) {
        const dept = byCode.get(o.departmentCode.toUpperCase())!;
        orderItems.push({ testId: randomUUID(), testName: o.testName, dept });
      }
      for (const tid of row.testIds ?? []) {
        const meta = TEST_CATALOG_META[tid]!;
        const dept = byCode.get((DEPT_ID_TO_CODE[meta.departmentId] || meta.deptCode).toUpperCase())!;
        resolvedTestIds.push(tid);
        orderItems.push({ testId: tid, testName: meta.name, dept });
      }

      const activeTokenIds: Record<string, string> = {};
      const hasOrders = orderItems.length > 0;
      const opdTokenNumber = row.opdTokenNumber || `OPD-${basePatCount + count + 20}`;

      const patient = await tx.patient.create({
        data: {
          hospitalId,
          importVisitId,
          name: row.name,
          age: row.age,
          gender: row.gender,
          contact: row.contact,
          priority: row.priority,
          chiefComplaint: row.chiefComplaint,
          opdTokenNumber,
          prescribedDoctorId: doctor?.id || '',
          prescribedDoctorName: doctor?.name || 'Attending Physician',
          prescribedDoctorRoom: doctor?.identifier || 'Chamber 204',
          prescribedTestsJson: JSON.stringify(resolvedTestIds),
          assignedSmartRouteJson: JSON.stringify(resolvedTestIds),
          currentLockedDestinationTestId: resolvedTestIds[0] || '',
          status: hasOrders ? 'in_transit' : 'registered',
          doctorReviewStatus: hasOrders ? 'awaiting_lab_reports' : 'awaiting_prescription',
          registrationTime: formatTimeLabel(new Date()),
          uhid: `QC-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`,
          qrSessionId: generateQRSessionId(),
          medicalHistory: {
            create: { type: 'visit', title: 'Patient registered', summary: row.chiefComplaint || 'Outpatient visit' },
          },
        },
      });

      for (const item of orderItems) {
        const previous = await tx.queueToken.count({ where: { departmentId: item.dept.id } });
        const waiting = await tx.queueToken.count({
          where: { departmentId: item.dept.id, status: { in: ['waiting', 'called', 'in_progress'] } },
        });
        const tok = await tx.queueToken.create({
          data: {
            hospitalId,
            patientId: patient.id,
            testId: item.testId,
            testName: item.testName,
            departmentId: item.dept.id,
            counterId: item.dept.counters?.[0]?.id || '',
            roomNo: item.dept.room,
            priority: row.priority,
            tokenNumber: `${item.dept.code}-${previous + 1}`,
            queuePosition: waiting + 1,
            estimatedWaitMinutes: (waiting + 1) * 6,
          },
        });
        activeTokenIds[item.testId] = tok.id;
      }

      if (hasOrders) {
        await tx.patient.update({
          where: { id: patient.id },
          data: { activeTokenIdsJson: JSON.stringify(activeTokenIds) },
        });
      }

      count++;
    }
    return count;
  }, { timeout: 30000 });

  res.status(201).json({ imported, skipped: result.data.length - imported });
});

// Only high-entropy passes issued by the server can open this patient-only projection.
router.get('/pass', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const pass = req.get('X-QR-Session');
  const id = pass && readVisitPass(pass);
  if (!id) { res.status(401).json({ error: 'Invalid or expired visit pass' }); return; }
  const patient = await prisma.patient.findUnique({ where: { id }, select: {
    name: true, uhid: true, hospital: { select: { name: true } },
    queueTokens: { select: { id: true, tokenNumber: true, testName: true, roomNo: true, status: true }, orderBy: { issuedAt: 'asc' } },
    labReports: { select: { id: true, testName: true, summary: true, status: true, doctorNotes: true, metrics: true }, orderBy: { createdAt: 'desc' } }
  } });
  if (!patient) { res.status(404).json({ error: 'Visit pass not found' }); return; }
  res.json({ patient });
});

export default router;
