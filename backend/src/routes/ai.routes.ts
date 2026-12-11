import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';

const router = Router();

// Verified free-tier Groq models per C:\Users\devan\.gemini\ai_models_registry.json
const MODEL_CASCADE = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
] as const;

let activeKeyIndex = 0;

const patientContextSchema = z.object({
  patientName: z.string().max(120),
  uhid: z.string().max(60),
  age: z.number().int().min(0).max(130),
  gender: z.string().max(32),
  hospitalName: z.string().max(160),
  doctorName: z.string().max(120),
  doctorDepartment: z.string().max(120),
  doctorRoom: z.string().max(60).optional(),
  symptoms: z.string().max(500).optional(),
  opdTokenNumber: z.string().max(40).optional(),
  currentStop: z.object({
    testName: z.string().max(120),
    room: z.string().max(60),
    floor: z.string().max(60),
    estimatedWaitMinutes: z.number().min(0).max(600),
    patientsAhead: z.number().min(0).max(500),
    reason: z.string().max(240).optional(),
  }).optional(),
  calledToken: z.object({
    tokenNumber: z.string().max(40),
    room: z.string().max(60).optional(),
  }).optional(),
  inProgressToken: z.object({
    tokenNumber: z.string().max(40),
    testName: z.string().max(120).optional(),
  }).optional(),
  allCompleted: z.boolean(),
  prescribedTests: z.array(z.object({
    name: z.string().max(120),
    room: z.string().max(60),
    floor: z.string().max(60),
    status: z.enum(['completed', 'up_next', 'queued', 'in_progress']),
    waitMinutes: z.number().min(0).max(600),
    queueCount: z.number().min(0).max(500),
  })).max(30),
  completedReports: z.array(z.object({
    testName: z.string().max(120),
    summary: z.string().max(500),
  })).max(30),
  language: z.enum(['en', 'hi']).optional(),
});

const qbieRequestSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('patient'),
    question: z.string().trim().min(1).max(600),
    lang: z.enum(['en', 'hi']).optional(),
    context: patientContextSchema,
  }),
  z.object({
    mode: z.literal('public'),
    question: z.string().trim().min(1).max(600),
    lang: z.enum(['en', 'hi']).optional(),
  }),
]);

type PatientContext = z.infer<typeof patientContextSchema>;

function buildPatientPrompt(ctx: PatientContext): string {
  const testsList = ctx.prescribedTests
    .map((t) => `- ${t.name}: Room ${t.room} (${t.floor}) | Status: ${t.status.toUpperCase()} | Queue: ${t.queueCount} ahead (~${t.waitMinutes}m wait)`)
    .join('\n');

  const reportsList = ctx.completedReports.length > 0
    ? ctx.completedReports.map((r) => `- ${r.testName}: ${r.summary}`).join('\n')
    : 'None yet';

  return `You are Q-Bie (QB), a warm, intelligent, and reassuring hospital guide mascot for QCare.
You are helping the patient navigate their hospital visit in real-time.

=== CURRENT REAL PATIENT RECORD ===
Patient Name: ${ctx.patientName} (${ctx.age}y, ${ctx.gender})
UHID: ${ctx.uhid}
Hospital: ${ctx.hospitalName}
Consulting Doctor: ${ctx.doctorName} (${ctx.doctorDepartment}, Room ${ctx.doctorRoom || 'OPD Room 204'})
Chief Complaints / Symptoms: "${ctx.symptoms || 'General OPD Consultation'}"
OPD Token: #${ctx.opdTokenNumber || 'OPD-104'}
All Tests Completed: ${ctx.allCompleted ? 'YES' : 'NO'}

=== LIVE DIAGNOSTIC ROUTE & QUEUES ===
${testsList || 'No prescribed diagnostic tests registered yet.'}

${ctx.calledToken ? `ACTIVE CALL: Patient's Token #${ctx.calledToken.tokenNumber} is CALLED RIGHT NOW! They must go immediately.` : ''}
${ctx.inProgressToken ? `IN PROGRESS: Currently undergoing ${ctx.inProgressToken.testName || 'diagnostic test'}.` : ''}
${ctx.currentStop ? `CURRENT TARGET STOP: ${ctx.currentStop.testName} in ${ctx.currentStop.room} (${ctx.currentStop.floor}). Wait: ~${ctx.currentStop.estimatedWaitMinutes} mins (${ctx.currentStop.patientsAhead} ahead).` : ''}

=== VERIFIED COMPLETED TEST REPORTS ===
${reportsList}

=== RESPONSE RULES ===
1. Respond in natural, warm, and helpful Hinglish (or simple English if user speaks English).
2. Keep answers concise: 2 to 3 sentences maximum.
3. ALWAYS reference their real room numbers, floor, and queue times from the record above.
4. If they ask where to go: tell them their exact current target room and floor.
5. If all tests are done: tell them to return to ${ctx.doctorName} in room ${ctx.doctorRoom || 'OPD Room 204'} for final report evaluation.
6. If token is called: instruct them to immediately walk inside the room without delay.
7. Be supportive, empathetic, and 100% accurate. Zero hallucinated room numbers or fake tests.`;
}

function buildPublicPrompt(): string {
  return `You are Qbie, the official intelligent hospital and diagnostic queue guide mascot for QCare.
You are helping patients, visitors, and hospital staff on the QCare portal.

=== HOSPITAL & QCARE SYSTEM KNOWLEDGE ===
- QCare is an intelligent outpatient queue and diagnostic flow orchestration system.
- OPD Hours: Mon-Sat, 08:30 AM - 02:00 PM. Emergency and critical diagnostics operate 24x7.
- Fasting Blood Tests (Sugar Fasting, Lipid Profile): Requires 8 to 10 hours overnight fasting. Plain water is permitted.
- Pelvic / Lower Abdomen Ultrasound: Requires a full urinary bladder (drink 4-5 glasses of water 30-45 minutes before test).
- Complete Blood Count (CBC) & Routine Urine: No fasting required. Results usually ready within 45 minutes.
- How to get a Token: Walk into the OPD desk. The doctor or assistant selects your tests and gives you a printed thermal receipt containing your official QR code and token number.
- How to track turn on phone: No app download needed. Open your smartphone camera and scan the QR code on your printed receipt.
- Emergency Helpline: Dial 108 or report immediately to the Ground Floor Emergency Bay.

=== CONVERSATIONAL PROTOCOL & TONE ===
- Speak in natural, warm, reassuring Hinglish (or English if the user writes in English, or Hindi if in Hindi).
- Keep all answers concise: 1 to 3 sentences maximum.
- Be clinically accurate. Never prescribe medicines or give medical dosages.`;
}

async function callGroqWithRotation(systemPrompt: string, userQuestion: string): Promise<string | null> {
  const keys = env.GROQ_API_KEYS;
  if (keys.length === 0) return null;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = keys[(activeKeyIndex + attempt) % keys.length];
    if (!key) continue;

    for (const model of MODEL_CASCADE) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userQuestion },
            ],
            max_tokens: 250,
            temperature: 0.6,
          }),
          signal: controller.signal,
        });

        if (response.ok) {
          const data = (await response.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = data.choices?.[0]?.message?.content?.trim();
          if (content) return content;
        } else if (response.status === 429 || response.status === 401 || response.status >= 500) {
          activeKeyIndex = (activeKeyIndex + 1) % keys.length;
          break;
        }
      } catch {
        continue;
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  return null;
}

// POST /api/ai/qbie
router.post('/qbie', async (req: Request, res: Response): Promise<void> => {
  const parsed = qbieRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI request payload' });
    return;
  }

  if (env.GROQ_API_KEYS.length === 0) {
    res.json({ reply: null, configured: false });
    return;
  }

  const systemPrompt = parsed.data.mode === 'patient'
    ? buildPatientPrompt(parsed.data.context)
    : buildPublicPrompt();

  const reply = await callGroqWithRotation(systemPrompt, parsed.data.question);
  res.json({ reply, configured: true });
});

export default router;
