import React, { useEffect, useState } from 'react';
import { QrCode, Activity, FileCheck2, Pill, ArrowRight, Clock } from 'lucide-react';
import { QCareMagicCard, QCareTransitionPanel } from './AnimatedControls';

/**
 * Interactive Auto-Looping QCare Clinical Walkthrough
 * Adapted & re-themed to QCare tokens from:
 * - D:\LetsCode\UI_COMPONENTS\kokonutui\components\kokonutui\boarding-pass.tsx (MIT)
 * - D:\LetsCode\UI_COMPONENTS\motion-primitives\components\core\transition-panel.tsx (MIT)
 */

interface StepSpec {
  id: number;
  num: string;
  enTitle: string;
  hiTitle: string;
  enDesc: string;
  hiDesc: string;
  tag: { en: string; hi: string };
}

const WALKTHROUGH_STEPS: StepSpec[] = [
  {
    id: 0,
    num: '01',
    enTitle: 'Register and Get Your Token',
    hiTitle: 'पंजीकरण करें और टोकन लें',
    enDesc: 'Enter basic details once to get your OPD token and mobile pass.',
    hiDesc: 'एक बार नाम व मोबाइल भरें और अपना OPD टोकन व पास तुरंत पाएं।',
    tag: { en: 'Step 1 · OPD Pass', hi: 'चरण 1 · OPD पास' },
  },
  {
    id: 1,
    num: '02',
    enTitle: 'Go to the Shortest Line',
    hiTitle: 'सबसे खाली जाँच कमरे में जाएं',
    enDesc: 'See how many patients are waiting and walk to the fastest open room.',
    hiDesc: 'हर कमरे की लाइव लाइन देखें और जहाँ सबसे कम भीड़ हो, वहां पहले जाएं।',
    tag: { en: 'Step 2 · Live Queue', hi: 'चरण 2 · लाइव लाइन' },
  },
  {
    id: 2,
    num: '03',
    enTitle: 'Check Your Test Reports',
    hiTitle: 'मोबाइल पर रिपोर्ट देखें',
    enDesc: 'As soon as the lab enters results, your report opens cleanly on your phone.',
    hiDesc: 'जाँच पूरी होते ही साफ-सुथरी रिपोर्ट सीधे आपके फोन पर खुलती है।',
    tag: { en: 'Step 3 · Lab Reports', hi: 'चरण 3 · लैब रिपोर्ट' },
  },
  {
    id: 3,
    num: '04',
    enTitle: 'Pick Up Medicines',
    hiTitle: 'दवा काउंटर से दवा लें',
    enDesc: 'Show your pass at the hospital pharmacy counter to collect prescribed medicines.',
    hiDesc: 'डॉक्टर की पर्ची सीधे अस्पताल फार्मेसी में दिखती है—काउंटर से दवा प्राप्त करें।',
    tag: { en: 'Step 4 · Pharmacy', hi: 'चरण 4 · दवा काउंटर' },
  },
];

export const QCareVisitWalkthrough: React.FC<{ lang: 'en' | 'hi' }> = ({ lang }) => {
  const [activeStep, setActiveStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % WALKTHROUGH_STEPS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
    >
      {/* Mobile Direct Mode Bar (No verbose step stack on phones) */}
      <div className="lg:hidden grid grid-cols-4 gap-1.5" role="tablist" aria-label="Hospital Desk Preview">
        {[
          { idx: 0, en: 'OPD Pass', hi: 'OPD पास' },
          { idx: 1, en: 'Queues', hi: 'कतार' },
          { idx: 2, en: 'Reports', hi: 'रिपोर्ट' },
          { idx: 3, en: 'Pharmacy', hi: 'दवाइयाँ' },
        ].map((chip) => {
          const isActive = chip.idx === activeStep;
          return (
            <button
              key={chip.idx}
              type="button"
              onClick={() => setActiveStep(chip.idx)}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                isActive
                  ? 'bg-[var(--sidebar-bg)] text-white border-[var(--sidebar-bg)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {lang === 'hi' ? chip.hi : chip.en}
            </button>
          );
        })}
      </div>

      {/* Desktop Step Selector (Hidden on compact mobile viewports) */}
      <div className="hidden lg:block lg:col-span-6 space-y-2.5">
        {WALKTHROUGH_STEPS.map((step, idx) => {
          const isActive = idx === activeStep;
          return (
            <button
              key={step.num}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveStep(idx)}
              className={`w-full text-left p-4 rounded-2xl border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer flex items-start gap-3.5 ${
                isActive
                  ? 'bg-[var(--bg-surface)] border-[var(--accent-primary)] shadow-[0_12px_28px_-14px_rgba(8,124,128,0.28)]'
                  : 'bg-[var(--bg-surface)]/75 border-[var(--border-subtle)] hover:border-[var(--border-tint)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl text-xs font-bold tabular-nums flex items-center justify-center shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-canvas-tinted)] text-[var(--sidebar-bg)]'
                }`}
              >
                {step.num}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--sidebar-bg)] leading-snug">
                    {lang === 'hi' ? step.hiTitle : step.enTitle}
                  </h3>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 transition-[transform,opacity] duration-200 ${
                      isActive ? 'text-[var(--accent-primary)] opacity-100 translate-x-0' : 'opacity-0 -translate-x-1'
                    }`}
                  />
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-[1.55]">
                  {lang === 'hi' ? step.hiDesc : step.enDesc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Right Interactive Notched Preview Specimen */}
      <div className="lg:col-span-6 min-w-0">
        <QCareMagicCard className="rounded-3xl p-0 bg-[var(--bg-surface)] border-[var(--border-tint)] shadow-[0_16px_40px_-20px_rgba(16,42,67,0.16)]">
          <div className="px-5 py-3.5 bg-[var(--sidebar-bg)] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-teal-400" />
              <span className="text-xs font-bold tracking-wider uppercase tabular-nums">
                QCare · Step {WALKTHROUGH_STEPS[activeStep].num}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-teal-200">
              {WALKTHROUGH_STEPS[activeStep].tag[lang]}
            </span>
          </div>

          <QCareTransitionPanel activeIndex={activeStep} className="p-5 sm:p-6">
            {/* State 1: Digital OPD Pass */}
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                    {lang === 'hi' ? 'ओपीडी टोकन जारी' : 'OPD Token Issued'}
                  </span>
                  <div className="text-2xl font-extrabold text-[var(--sidebar-bg)] tabular-nums mt-0.5">
                    #OPD-14
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {lang === 'hi' ? 'सामान्य चिकित्सा एवं जांच विभाग' : 'Outpatient Intake · Counter A'}
                  </div>
                </div>
                <div className="w-12 h-12 rounded-xl border border-[var(--border-tint)] bg-[var(--bg-canvas-tinted)] flex items-center justify-center shrink-0">
                  <QrCode className="w-6 h-6 text-[var(--sidebar-bg)]" />
                </div>
              </div>

              {/* Ticket Notch Divider (kokonutui/boarding-pass.tsx pattern) */}
              <div className="relative flex items-center py-1">
                <span className="-ml-7 w-4 h-4 rounded-full bg-[var(--bg-canvas-tinted)] border border-[var(--border-tint)] shrink-0" />
                <div className="w-full border-t border-dashed border-[var(--border-tint)]" />
                <span className="-mr-7 w-4 h-4 rounded-full bg-[var(--bg-canvas-tinted)] border border-[var(--border-tint)] shrink-0" />
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Pass ID</div>
                  <div className="font-bold text-[var(--sidebar-bg)] mt-0.5">QC-9411</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Status</div>
                  <div className="font-bold text-[var(--accent-primary)] mt-0.5">Active</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Floor</div>
                  <div className="font-bold text-[var(--sidebar-bg)] mt-0.5">Ground OPD</div>
                </div>
              </div>
            </div>

            {/* State 2: Live Queue Room Recommendation */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                  <Activity className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'सबसे कम प्रतीक्षा वाला कक्ष' : 'Recommended Next Room'}</span>
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">Live</span>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--bg-canvas-tinted)] border border-[var(--accent-primary)]/35 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[var(--sidebar-bg)]">Room 104 · Heart Rhythm (ECG)</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">1st Floor · Wing B</div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="text-base font-extrabold text-[var(--accent-primary)]">1 waiting</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">~3 min wait</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 opacity-80">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">Room 108 · Blood Collection</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">Sample Lab · Visit after ECG</div>
                </div>
                <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums shrink-0">7 waiting</span>
              </div>
            </div>

            {/* State 3: Structured Test Results */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                <FileCheck2 className="w-4 h-4" />
                <span>{lang === 'hi' ? 'सत्यापित लैब रिपोर्ट' : 'Lab Results Published'}</span>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-xs tabular-nums">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Hemoglobin (CBC)</span>
                  <span className="font-bold text-[var(--sidebar-bg)]">13.8 g/dL · Normal</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Fasting Blood Glucose</span>
                  <span className="font-bold text-[var(--sidebar-bg)]">94 mg/dL · Normal</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">ECG Impression</span>
                  <span className="font-bold text-[var(--accent-primary)]">Verified & Attached</span>
                </div>
              </div>
            </div>

            {/* State 4: Pharmacy Slip */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                  <Pill className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'फार्मेसी काउंटर स्लिप' : 'Hospital Pharmacy Dispense'}</span>
                </div>
                <span className="text-[11px] font-bold text-[var(--accent-primary)]">Verified Rx</span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-[var(--sidebar-bg)]">
                  <span>1. Paracetamol 500mg (10 Tabs)</span>
                  <span className="tabular-nums text-[var(--accent-primary)]">Dispensed</span>
                </div>
                <div className="flex items-center justify-between font-semibold text-[var(--sidebar-bg)]">
                  <span>2. Vitamin D3 60K (4 Caps)</span>
                  <span className="tabular-nums text-[var(--accent-primary)]">Dispensed</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{lang === 'hi' ? 'डिजिटल रिकॉर्ड सेव — कोई पेपर खोने का डर नहीं।' : 'Digital visit summary saved under your Patient Pass.'}</span>
              </div>
            </div>
          </QCareTransitionPanel>
        </QCareMagicCard>
      </div>
    </div>
  );
};
