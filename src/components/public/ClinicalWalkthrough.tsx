import React, { useState } from 'react';
import { QrCode, Activity, FileCheck2, Pill, ArrowRight, Clock } from 'lucide-react';
import { QCareMagicCard, QCareTransitionPanel } from './AnimatedControls';

/**
 * Interactive QCare Clinical Walkthrough & Notched Patient Pass Preview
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
    enTitle: 'Register and Receive Pass',
    hiTitle: 'पंजीकरण करें और पास पाएं',
    enDesc: 'Complete OPD intake once to get a single hospital token and QR pass.',
    hiDesc: 'ऑनलाइन या रिसेप्शन पर पंजीकरण कर एक ही डिजिटल टोकन व QR पास प्राप्त करें।',
    tag: { en: 'Digital OPD Pass', hi: 'डिजिटल OPD पास' },
  },
  {
    id: 1,
    num: '02',
    enTitle: 'Follow Shortest Test Queue',
    hiTitle: 'सबसे छोटी जाँच कतार चुनें',
    enDesc: 'Live queue counts highlight the fastest open diagnostic room next.',
    hiDesc: 'लाइव कतार संख्या देखकर सबसे खाली जाँच कक्ष में पहले जाएं।',
    tag: { en: 'Queue Routing', hi: 'लाइव कतार मार्गदर्शन' },
  },
  {
    id: 2,
    num: '03',
    enTitle: 'Track Completed Lab Reports',
    hiTitle: 'लैब जाँच रिपोर्ट देखें',
    enDesc: 'Published lab values appear neatly organized without confusing codes.',
    hiDesc: 'जाँच पूरी होते ही साफ-सुथरी रिपोर्ट सीधे मोबाइल पास पर खुलती है।',
    tag: { en: 'Structured Results', hi: 'तैयार जाँच रिपोर्ट' },
  },
  {
    id: 3,
    num: '04',
    enTitle: 'Collect Prescribed Medicines',
    hiTitle: 'फार्मेसी से दवा लें',
    enDesc: 'Signed digital prescriptions go straight to hospital pharmacy counters.',
    hiDesc: 'डॉक्टर द्वारा स्वीकृत डिजिटल पर्ची पर अस्पताल फार्मेसी से दवा प्राप्त करें।',
    tag: { en: 'Pharmacy Desk', hi: 'फार्मेसी वितरण' },
  },
];

export const QCareVisitWalkthrough: React.FC<{ lang: 'en' | 'hi' }> = ({ lang }) => {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
      {/* Left Interactive Step Selector */}
      <div className="lg:col-span-6 space-y-2.5">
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
