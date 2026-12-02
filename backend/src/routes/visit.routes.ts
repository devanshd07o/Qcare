import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../config/prisma';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { generateQRSessionId, readVisitPass } from '../utils/auth';

const router = Router();
const order = z.object({ departmentCode: z.string().trim().min(1), testName: z.string().trim().min(1).max(150) });
const visits = z.array(z.object({
  visitId: z.string().trim().min(1).max(100),
  name: z.string().trim().min(2).max(100),
  age: z.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  contact: z.string().trim().min(6).max(20),
  orders: z.array(order).max(25),
})).min(1).max(100);

router.post('/', requireAuth, requireRole('doctor'), async (req: AuthRequest, res) => {
  const result = visits.safeParse(req.body);
  if (!result.success) { res.status(400).json({ error: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ') }); return; }
  const hospitalId = req.hospitalId!;
  const departments = await prisma.department.findMany({ where: { hospitalId, isActive: true } });
  const byCode = new Map(departments.map(dept => [dept.code, dept]));
  if (result.data.some(row => row.orders.some(o => !byCode.has(o.departmentCode)))) {
    res.status(400).json({ error: 'Unknown department code for this hospital.' }); return;
  }
  const imported = await prisma.$transaction(async tx => {
    let count = 0;
    for (const row of result.data) {
      const importVisitId = row.visitId;
      const existing = await tx.patient.findUnique({ where: { hospitalId_importVisitId: { hospitalId, importVisitId } } });
      if (existing) continue;
      const patient = await tx.patient.create({ data: {
        hospitalId, importVisitId, name: row.name, age: row.age, gender: row.gender, contact: row.contact,
        uhid: `QC-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`, qrSessionId: generateQRSessionId(),
        medicalHistory: { create: { type: 'visit', title: 'Patient registered', summary: 'Outpatient visit' } },
      } });
      for (const item of row.orders) {
        const dept = byCode.get(item.departmentCode)!;
        const previous = await tx.queueToken.count({ where: { departmentId: dept.id } });
        const waiting = await tx.queueToken.count({ where: { departmentId: dept.id, status: { in: ['waiting', 'called', 'in_progress'] } } });
        await tx.queueToken.create({ data: {
          hospitalId, patientId: patient.id, testId: randomUUID(), testName: item.testName,
          departmentId: dept.id, roomNo: dept.room, tokenNumber: `${dept.code}-${previous + 1}`, queuePosition: waiting + 1,
        } });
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
