import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';

const router = Router();

const inquirySchema = z.object({
  hospitalName: z.string().trim().min(2, 'Hospital or clinic name is required').max(120),
  city: z.string().trim().max(80).optional().default(''),
  contactName: z.string().trim().min(2, 'Contact person name is required').max(100),
  email: z.string().trim().email('Valid work email is required').max(120),
  phone: z.string().trim().max(20).optional().default(''),
  message: z.string().trim().min(5, 'Please describe your OPD / lab onboarding needs').max(1500),
});

// POST /api/contact — submit onboarding inquiry from hospital administrator (no self-serve signup)
router.post('/', async (req: Request, res: Response): Promise<void> => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map(i => i.message).join(', '),
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const data = parsed.data;
  const digits = data.phone.replace(/\D/g, '');
  if (data.phone && digits.length < 7) {
    res.status(400).json({ error: 'Phone number must contain at least 7 digits when provided.' });
    return;
  }

  const created = await prisma.hospitalInquiry.create({
    data: {
      hospitalName: data.hospitalName,
      city: data.city,
      contactName: data.contactName,
      email: data.email.toLowerCase(),
      phone: digits || '',
      message: data.message,
      status: 'new',
    },
  });

  res.status(201).json({
    id: created.id,
    hospitalName: created.hospitalName,
    contactName: created.contactName,
    email: created.email,
    status: 'received',
    submittedAt: created.createdAt.toISOString(),
    supportEmail: 'onboarding@qcare.in',
  });
});

export default router;
