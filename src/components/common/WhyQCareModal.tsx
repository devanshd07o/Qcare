import React from 'react';
import {
  X,
  ArrowLeft,
  Phone,
  Clock,
  MapPin,
  Footprints,
  FlaskConical,
  HeartPulse,
  Upload,
} from 'lucide-react';
import { useHospitalStore } from '../../store/useHospitalStore';
import { getHospitalCampusMeta } from '../../data/mockHospitalData';

interface PatientVisitGuideProps {
  onBack?: () => void;
  language?: 'en' | 'hi';
}

export const PatientVisitGuide: React.FC<PatientVisitGuideProps> = ({
  onBack,
  language: propLanguage,
}) => {
  const { currentHospital, language: storeLanguage } = useHospitalStore();
  const hi = (propLanguage ?? storeLanguage) === 'hi';
  const campusMeta = getHospitalCampusMeta(currentHospital);
  const doctorName = currentHospital.doctorName || (hi ? 'आपका डॉक्टर' : 'Attending Doctor');
  const doctorRoom = currentHospital.doctorRoom || (hi ? 'परामर्श कक्ष' : 'Consultation Room');
  const helpPhone = currentHospital.helpdeskPhone || currentHospital.contactNumber;

  const queueSteps = hi
    ? [
        {
          step: '1',
          title: 'हर लैब की लाइव कतार अपने आप चेक होती है',
          detail:
            'जब डॉक्टर 2 या 5 जांच लिखते हैं, तो QCare हर संबंधित लैब में लाइन में लगे मरीजों की संख्या देखकर सबसे कम प्रतीक्षा वाला कमरा पहले दिखाता है (खाली पेट या फुल ब्लैडर वाली जांच को प्राथमिकता देते हुए)।',
        },
        {
          step: '2',
          title: 'आप अपनी मर्ज़ी से दूसरा कमरा भी चुन सकते हैं',
          detail:
            '“कहाँ जाएँ” पेज पर हर बाकी जांच के साथ लाइव कतार और अनुमानित समय दिखता है। अगर आप किसी दूसरे कमरे में पहले जाना चाहें, तो “पहले यहाँ जाएं” दबाएं।',
        },
        {
          step: '3',
          title: 'टोकन पुकारे जाने तक बाहर प्रतीक्षा करें',
          detail:
            '2D फ्लोर प्लान में कमरे का रास्ता देखें। सभी जांचें पूरी होते ही अपनी रिपोर्ट के साथ वापस डॉक्टर के कक्ष में लौटें।',
        },
      ]
    : [
        {
          step: '1',
          title: 'Live Queue Checking Across Hospital Labs',
          detail:
            'When multiple tests are prescribed, Where to Go reads active tokens (waiting, called, and in progress) across each lab and puts the shortest queue first — unless fasting or full-bladder timing requires an earlier test.',
        },
        {
          step: '2',
          title: 'Switch Your Next Room Anytime',
          detail:
            'Every remaining test lists how many patients are ahead and the estimated wait. Tap Go here next to pick another order, or tap Use fastest room instead to return to the shortest wait.',
        },
        {
          step: '3',
          title: 'Follow Tokens & Floor Directions',
          detail:
            'Open 2D Hospital Floor Plan from the menu for entrance gates, lifts, and walking directions. Once tests finish, return to consultation with your reports.',
        },
      ];

  const prepGuides = hi
    ? [
        {
          Icon: FlaskConical,
          title: 'खाली पेट जांच (Blood Sugar Fasting / Lipid)',
          text: 'जांच से 8–12 घंटे पहले चाय, कॉफी या भोजन न लें। सादा पानी सामान्यतः पिया जा सकता है।',
        },
        {
          Icon: HeartPulse,
          title: 'ECG और हृदय जांच',
          text: 'कमरे में जाने से पहले 5 मिनट शांत बैठें। लीड लगाने से पहले घड़ी, सिक्के और धातु की वस्तुएं उतार दें।',
        },
        {
          Icon: Footprints,
          title: 'पेट का अल्ट्रासाउंड (Ultrasound)',
          text: 'जांच से 45 मिनट पहले 3–4 गिलास पानी पिएं और स्कैन से तुरंत पहले यूरिन पास न करें।',
        },
        {
          Icon: Upload,
          title: 'पहले से बाहर की रिपोर्ट उपलब्ध है?',
          text: '“जांच रिपोर्ट्स” में “Upload Outside Report” से अपनी रिपोर्ट जोड़ें ताकि डॉक्टर यहीं देख सकें और आपको दोबारा लाइन में न लगना पड़े।',
        },
      ]
    : [
        {
          Icon: FlaskConical,
          title: 'Fasting Blood Tests (FBS / Lipid Panel)',
          text: 'Avoid tea, coffee, milk, and food for 8–12 hours before sample collection. Plain drinking water is normally allowed.',
        },
        {
          Icon: HeartPulse,
          title: 'ECG & Cardiac Rhythm Checks',
          text: 'Sit calmly for 5 minutes prior to testing. Remove metal watches, belts, coins, and mobile phones before electrode placement.',
        },
        {
          Icon: Footprints,
          title: 'Abdominal & Pelvic Ultrasound',
          text: 'Drink 3–4 glasses of water about 45 minutes beforehand and hold urine until the sonography exam is complete.',
        },
        {
          Icon: Upload,
          title: 'Already Completed a Test Outside?',
          text: 'Open Lab Reports and add outside test values or upload the summary so your doctor can review everything without re-queuing you.',
        },
      ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {onBack && (
        <div>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{hi ? 'कहाँ जाएँ पर वापस जाएं' : 'Back to Where to Go'}</span>
          </button>
        </div>
      )}

      {/* Main Guide Surface */}
      <section
        aria-label={hi ? 'मरीज विज़िट गाइड' : 'Patient visit guide'}
        className="bg-[var(--bg-surface)] rounded-[10px] border border-[var(--border-default)] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-6"
      >
        <header className="border-b border-[var(--border-subtle)] pb-4 space-y-1.5">
          <h2 className="text-[20px] sm:text-[22px] font-bold text-[var(--text-primary)] tracking-[-0.015em] leading-[1.2] text-balance">
            {hi ? 'मरीज और विज़िटर गाइड' : 'Patient & Visitor Help Guide'}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-[1.55] max-w-prose">
            {hi
              ? `${currentHospital.name} में कतार प्रणाली, जांच की तैयारी और सहायता डेस्क की व्यावहारिक जानकारी।`
              : `Practical information for navigating queues, lab preparation, and OPD support at ${currentHospital.name}.`}
          </p>
        </header>

        {/* 1. How Live Queue Routing Works */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-[1.3]">
            {hi ? 'कतार और कमरे की सलाह कैसे काम करती है' : 'How QCare Orders Your Labs'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {queueSteps.map(item => (
              <div
                key={item.step}
                className="p-4 rounded-[8px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[var(--sidebar-bg)] text-white text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                    {item.step}
                  </span>
                  <h4 className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] leading-[1.35]">
                    {item.title}
                  </h4>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-[1.55] max-w-prose">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Pre-Test Preparation Guidelines */}
        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-[1.3]">
            {hi ? 'जांच से पहले ध्यान रखने योग्य बातें' : 'Lab Preparation & Outside Reports'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {prepGuides.map(guide => {
              const IconComp = guide.Icon;
              return (
                <div
                  key={guide.title}
                  className="p-4 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-[8px] bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <IconComp className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h4 className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] leading-[1.35]">
                      {guide.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] leading-[1.55] max-w-prose">
                      {guide.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Active Hospital Desk, Timings & Campus Information */}
        <div className="rounded-[8px] bg-[var(--bg-surface-subtle)] border border-[var(--border-default)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--accent-primary)]">
                {hi ? 'सक्रिय अस्पताल सहायता डेस्क' : 'Active Hospital OPD Desk'}
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-[1.3] mt-0.5">
                {currentHospital.name}
              </h3>
            </div>
            {helpPhone && (
              <a
                href={`tel:${helpPhone.replace(/[^\d+]/g, '')}`}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 tabular-nums transition-colors duration-150 shrink-0 self-start sm:self-center"
              >
                <Phone className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{helpPhone}</span>
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-[var(--text-secondary)] leading-[1.5]">
              <MapPin className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
              <div className="max-w-prose">
                <strong className="font-semibold text-[var(--text-primary)] block">
                  {campusMeta.entryGateLabel}
                </strong>
                <span>{currentHospital.address}</span>
                <p className="mt-1 text-[var(--text-secondary)]">{campusMeta.campusOverview}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-[var(--text-secondary)] leading-[1.5]">
              <Clock className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
              <div className="space-y-1 tabular-nums">
                <div>
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {hi ? 'OPD समय: ' : 'OPD Hours: '}
                  </strong>
                  <span>{currentHospital.opdTimings}</span>
                </div>
                <div>
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {hi ? 'मुख्य परामर्श: ' : 'Primary OPD: '}
                  </strong>
                  <span>
                    {doctorName} · {doctorRoom}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

interface WhyQCareModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WhyQCareModal: React.FC<WhyQCareModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#102A43]/[0.16] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Patient visit guide"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--bg-surface)] rounded-[12px] border border-[var(--border-default)] shadow-[0_12px_32px_rgba(15,23,42,0.12)] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex items-center justify-between shrink-0">
          <span className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
            QCare Patient Visit Guide
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-h-[36px] min-w-[36px] rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          <PatientVisitGuide />
        </div>

        <div className="px-4 sm:px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 rounded-[8px] bg-[var(--sidebar-bg)] hover:opacity-95 text-white font-semibold text-xs transition-opacity duration-150 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
