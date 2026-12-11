import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Globe,
  LogIn,
  MapPin,
  Menu,
  Pill,
  QrCode,
  Route,
  Stethoscope,
  UserPlus,
  X,
} from 'lucide-react';
import { REGISTERED_HOSPITALS } from '../../data/mockHospitalData';
import { useHospitalStore, upsertPublicPatientPassAction } from '../../store/useHospitalStore';
import { workspaceApi } from '../../api/client';
import { ContactHospitalForm } from './ContactHospitalModal';

/**
 * QCare Public Homepage
 * Strictly adapted & re-themed from curated MIT templates:
 * - D:\LetsCode\UI_COMPONENTS\hyperui\public\examples\marketing\headers\1.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\hyperui\public\examples\marketing\sections\1.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\hyperui\public\examples\marketing\feature-grids\1.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\hyperui\public\examples\marketing\footers\1.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Buttons\Manish-Tamang_spicy-panther-59.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Buttons\0x3ther_heavy-dragon-56.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Cards\Manish-Tamang_cuddly-rabbit-84.html (MIT)
 *
 * Strictly enforced QCare tokens (--bg-page #F5F7FA, --bg-surface #FFFFFF, --accent-primary #087C80,
 * --sidebar-bg #102A43), zero fake counters, zero bluish pills, zero transition-all, smooth mobile scrolling.
 */

export interface NavigateToLoginOptions {
  tab?: 'staff' | 'lab' | 'pharmacy' | 'patient';
  patientMode?: 'lookup' | 'register';
  hospitalCode?: string;
}

interface LandingPageProps {
  onNavigateLogin: (opts?: NavigateToLoginOptions) => void;
}

interface GalleryItem {
  src: string;
  label: { en: string; hi: string };
  caption: { en: string; hi: string };
}

const GALLERY_FRAMES: GalleryItem[] = [
  {
    src: '/carousel/carousel_1.jpg',
    label: { en: 'OPD Intake & Digital Pass', hi: 'ओपीडी पंजीकरण व डिजिटल पास' },
    caption: {
      en: 'Patient receives a unique UHID, OPD token number, and scannable boarding pass on arrival.',
      hi: 'आगमन पर मरीज को तुरंत UHID, OPD टोकन और लाइव बोर्डिंग पास मिलता है।',
    },
  },
  {
    src: '/carousel/carousel_2.jpg',
    label: { en: 'Shortest-Wait Diagnostic Routing', hi: 'सबसे कम प्रतीक्षा वाली जांच राउटिंग' },
    caption: {
      en: 'Patients are guided room-by-room to diagnostic counters with the shortest active queue.',
      hi: 'अस्पताल में जहां सबसे कम भीड़ हो, मरीज को पहले वहीं भेजा जाता है।',
    },
  },
  {
    src: '/carousel/carousel_3.jpg',
    label: { en: 'Structured Lab Reporting', hi: 'सुव्यवस्थित जांच रिपोर्ट' },
    caption: {
      en: 'Lab benches publish structured clinical values straight to the doctor and patient portal.',
      hi: 'लैब रिपोर्ट सीधे डॉक्टर और मरीज पोर्टल पर साफ प्रारूप में दिखाई देती है।',
    },
  },
  {
    src: '/carousel/carousel_4.jpg',
    label: { en: 'Connected Pharmacy Dispense', hi: 'जुड़ा हुआ फार्मेसी वितरण' },
    caption: {
      en: 'Signed prescriptions flow to the hospital dispensary for per-medication verification.',
      hi: 'डॉक्टर के ई-प्रिस्क्रिप्शन सीधे फार्मेसी काउंटर पर सत्यापन के लिए पहुंचते हैं।',
    },
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigateLogin }) => {
  const { activeLanguage: lang, setLanguage, loginPatientLookup } = useHospitalStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [quickPassInput, setQuickPassInput] = useState('');
  const [quickPassLoading, setQuickPassLoading] = useState(false);
  const [quickPassError, setQuickPassError] = useState('');

  const handleQuickPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickPassError('');
    const query = quickPassInput.trim();
    if (!query) {
      setQuickPassError(
        lang === 'hi' ? 'कृपया टोकन नंबर, UHID या मोबाइल लिखें।' : 'Enter a Receipt Token, UHID, or Mobile number.'
      );
      return;
    }

    setQuickPassLoading(true);
    try {
      const remote = await workspaceApi.publicPassLookup(query);
      if (remote.matches && remote.matches.length > 1) {
        onNavigateLogin({ tab: 'patient', patientMode: 'lookup' });
        return;
      }
      if (remote.patient) {
        upsertPublicPatientPassAction({
          hospitalCode: remote.hospital?.code,
          fetchedAt: remote.fetchedAt,
          patient: remote.patient,
          tokens: remote.tokens || [],
          hospitalActiveTokens: remote.hospitalActiveTokens || [],
          reports: remote.reports || [],
          prescriptions: remote.prescriptions || [],
          dispenses: remote.dispenses || [],
        });
        return;
      }
    } catch {
      // Fallback cleanly to local client store lookup
    } finally {
      setQuickPassLoading(false);
    }

    const localRes = loginPatientLookup(query);
    if (!localRes.success) {
      setQuickPassError(
        localRes.error ||
          (lang === 'hi'
            ? 'पास नहीं मिला — नया पंजीकरण करें या सही कोड दर्ज करें।'
            : 'No active pass found with that code. Check your receipt or register a new OPD visit.')
      );
    }
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    if (typeof document === 'undefined') return;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleLanguage = () => {
    setLanguage(lang === 'en' ? 'hi' : 'en');
  };

  const activePhoto = GALLERY_FRAMES[activePhotoIdx];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)] font-sans selection:bg-[var(--accent-primary)] selection:text-white">
      {/* ========================================================
          1. STICKY HEADER (Adapted from hyperui/headers/1.html + uiverse 0x3ther + Manish-Tamang)
         ======================================================== */}
      <header className="sticky top-0 z-40 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg p-1"
            aria-label="QCare Home"
          >
            <img src="/logo-glossy.png" alt="QCare" className="h-8 sm:h-9 w-auto object-contain select-none" />
          </button>

          {/* Desktop Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'कार्यप्रणाली' : 'How QCare Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'अस्पताल नेटवर्क' : 'Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'संपर्क करें' : 'Contact Us'}
            </button>
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label="Switch display language"
              className="min-h-[44px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
            >
              <Globe className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{lang === 'hi' ? 'English' : 'हिंदी'}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="hidden sm:inline-flex min-h-[44px] px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-sm font-semibold text-[var(--text-primary)] items-center gap-1.5 cursor-pointer transition-colors duration-150"
            >
              <span>{lang === 'hi' ? 'अस्पताल जोड़ें' : 'Contact Us'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'lookup' })}
              className="min-h-[44px] px-4 sm:px-5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{lang === 'hi' ? 'लॉगिन' : 'Login'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="md:hidden min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors duration-150"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-1.5">
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'कार्यप्रणाली' : 'How QCare Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'अस्पताल नेटवर्क (6)' : 'Connected Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateLogin({ tab: 'patient', patientMode: 'register' });
              }}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'नया मरीज पंजीकरण' : 'New Patient Registration'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'नया अस्पताल जोड़ने के लिए संपर्क करें' : 'Contact Us · Hospital Onboarding'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ========================================================
            2. HERO SECTION (Adapted from hyperui/sections/1.html + QCare Clinical Palette)
           ======================================================== */}
        <section className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Editorial Copy & Action Controls */}
              <div className="lg:col-span-6 space-y-5 min-w-0">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  <span>{lang === 'hi' ? 'ओपीडी और डायग्नोस्टिक कतार प्रणाली' : 'OPD & Diagnostic Flow System'}</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.15] text-[var(--text-primary)] text-balance">
                  {lang === 'hi'
                    ? 'अस्पताल में हर जांच कक्ष, कतार और रिपोर्ट — एक स्पष्ट डिजिटल पास में।'
                    : 'Every lab room, live queue, and clinical report in one clear patient pass.'}
                </h1>

                <p className="text-base sm:text-[1.0625rem] leading-[1.6] text-[var(--status-neutral)] max-w-prose">
                  {lang === 'hi'
                    ? 'QCare मरीजों को तुरंत सबसे कम प्रतीक्षा वाले जांच काउंटर की राह दिखाता है, जबकि डॉक्टर, लैब तकनीशियन और फार्मेसी एक ही समय पर अपडेटेड रहते हैं।'
                    : 'QCare routes outpatients room-by-room toward the shortest diagnostic queue while keeping doctors, lab benches, and pharmacy dispensaries synchronized.'}
                </p>

                {/* Primary Entry Buttons */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register' })}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'नया मरीज पंजीकरण' : 'Register as New Patient'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'staff' })}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2"
                  >
                    <LogIn className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span>{lang === 'hi' ? 'स्टाफ / डॉक्टर लॉगिन' : 'Staff & Portal Login'}</span>
                  </button>
                </div>

                {/* Quick Live Pass Lookup Box */}
                <div className="pt-2">
                  <form
                    onSubmit={handleQuickPassSubmit}
                    className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                  >
                    <div className="flex items-center gap-2.5 px-2.5 flex-1 min-w-0">
                      <QrCode className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                      <input
                        type="text"
                        value={quickPassInput}
                        onChange={(e) => {
                          setQuickPassInput(e.target.value.toUpperCase());
                          if (quickPassError) setQuickPassError('');
                        }}
                        placeholder={lang === 'hi' ? 'टोकन / UHID या मोबाइल (उदा. QC-9411)' : 'Enter Pass ID, UHID or Mobile (e.g. QC-9411)'}
                        aria-label="Enter receipt token, UHID, or mobile number"
                        className="w-full min-h-[44px] bg-transparent text-base md:text-sm tabular-nums font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={quickPassLoading}
                      className="min-h-[44px] px-4 rounded-lg bg-[#102A43] hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors duration-150"
                    >
                      {quickPassLoading ? (
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>{lang === 'hi' ? 'पास खोलें' : 'Track Pass'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                  {quickPassError && (
                    <p className="mt-2 text-xs font-medium text-[var(--danger)]">{quickPassError}</p>
                  )}
                </div>
              </div>

              {/* Right Panel: Authentic Hospital Workflow Showcase Photos */}
              <div className="lg:col-span-6 min-w-0 space-y-3">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-slate-900 overflow-hidden relative aspect-[16/10] sm:aspect-[16/10]">
                  <img
                    src={activePhoto.src}
                    alt={activePhoto.label[lang]}
                    className="w-full h-full object-cover"
                    loading="eager"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-300 tabular-nums">
                      0{activePhotoIdx + 1} / 0{GALLERY_FRAMES.length} · {activePhoto.label[lang]}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-100 mt-1 max-w-prose leading-relaxed">
                      {activePhoto.caption[lang]}
                    </p>
                  </div>

                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActivePhotoIdx((prev) => (prev - 1 + GALLERY_FRAMES.length) % GALLERY_FRAMES.length)}
                      aria-label="Previous hospital photo"
                      className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center border border-white/15 cursor-pointer transition-colors duration-150"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIdx((prev) => (prev + 1) % GALLERY_FRAMES.length)}
                      aria-label="Next hospital photo"
                      className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center border border-white/15 cursor-pointer transition-colors duration-150"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clean 4-Frame Selector Strip */}
                <div className="grid grid-cols-4 gap-2">
                  {GALLERY_FRAMES.map((frame, idx) => (
                    <button
                      key={frame.src}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`min-h-[44px] rounded-lg border overflow-hidden cursor-pointer text-left transition-colors duration-150 ${
                        idx === activePhotoIdx
                          ? 'border-[var(--accent-primary)] ring-2 ring-[var(--focus-ring)]'
                          : 'border-[var(--border-subtle)] opacity-80 hover:opacity-100'
                      }`}
                      aria-label={frame.label[lang]}
                    >
                      <img
                        src={frame.src}
                        alt=""
                        className="w-full h-12 sm:h-14 object-cover"
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================
            3. PLATFORM WORKFLOW MODULES (Adapted from hyperui/feature-grids/1.html)
           ======================================================== */}
        <section id="workflow" className="py-12 sm:py-16 border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                {lang === 'hi'
                  ? 'प्रत्येक विभाग के लिए एकीकृत कतार और रिपोर्ट प्रवाह'
                  : 'Four coordinated portals built around the OPD visit'}
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-prose">
                {lang === 'hi'
                  ? 'अस्पताल पंजीकरण से लेकर जांच रिपोर्ट और दवा वितरण तक कोई कागजी भ्रम नहीं।'
                  : 'Designed for hospital desks, busy corridors, and smartphones so patients know where to walk next without asking at three counters.'}
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {[
                {
                  icon: <QrCode className="w-5 h-5 text-[var(--accent-primary)]" />,
                  title: lang === 'hi' ? 'डिजिटल पास व पंजीकरण' : 'Patient Digital Boarding Pass',
                  desc:
                    lang === 'hi'
                      ? 'मरीज खुद ऑनलाइन या रिसेप्शन पर पंजीकरण कर तुरंत UHID और QR पास प्राप्त करते हैं।'
                      : 'Self-registration or front-desk intake issues an instant hospital-scoped UHID, OPD token, and QR boarding pass.',
                },
                {
                  icon: <Route className="w-5 h-5 text-[var(--accent-primary)]" />,
                  title: lang === 'hi' ? 'सबसे कम भीड़ वाला रास्ता' : 'Queue-Aware Lab Routing',
                  desc:
                    lang === 'hi'
                      ? 'ECG, रक्त जांच या X-Ray में जहां कम मरीज प्रतीक्षा कर रहे हों, पहले वहां मार्गदर्शन।'
                      : 'Evaluates active waiting counts at every diagnostic room and sends patients to the lowest-wait bay first.',
                },
                {
                  icon: <ClipboardCheck className="w-5 h-5 text-[var(--accent-primary)]" />,
                  title: lang === 'hi' ? 'लैब बेंच व फ़्लोर मैप' : 'Lab Bench & 2D Floor Map',
                  desc:
                    lang === 'hi'
                      ? 'टोकन कॉल, तुरंत रिपोर्ट प्रविष्टि और स्पष्ट अस्पताल नक्शा दिशा-निर्देश।'
                      : 'Technicians call tokens cleanly, upload structured clinical metrics, and patients view room directions on 2D floor maps.',
                },
                {
                  icon: <Pill className="w-5 h-5 text-[var(--accent-primary)]" />,
                  title: lang === 'hi' ? 'डॉक्टर व फार्मेसी समन्वय' : 'Doctor Sign-Off & Pharmacy',
                  desc:
                    lang === 'hi'
                      ? 'डॉक्टर जांच रिपोर्ट सत्यापित कर ई-प्रिस्क्रिप्शन लिखते हैं जो तुरंत फार्मेसी को दिखता है।'
                      : 'Attending physicians verify lab values, issue digital prescriptions, and hospital dispensaries log dispensed items.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col gap-3"
                >
                  <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================
            4. CONNECTED HOSPITALS NETWORK (All 6 Real Seeded Hospitals)
           ======================================================== */}
        <section id="hospitals" className="py-12 sm:py-16 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'hi' ? 'QCare से जुड़े 6 अस्पताल' : 'Connected Hospitals on QCare'}
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-prose">
                  {lang === 'hi'
                    ? 'नीचे दिए किसी भी अस्पताल के लिए नया मरीज पंजीकरण करें या स्टाफ पोर्टल खोलें।'
                    : 'Choose your hospital to register for an OPD pass or open the clinic staff sign-in terminal.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:bg-slate-100 text-xs sm:text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer transition-colors duration-150"
              >
                <Building2 className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{lang === 'hi' ? 'अस्पताल जोड़ना चाहते हैं?' : 'Onboard your hospital'}</span>
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {REGISTERED_HOSPITALS.map((hosp) => (
                <article
                  key={hosp.id}
                  className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-primary)] transition-colors duration-150"
                >
                  <div className="space-y-3 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">
                          {hosp.shortName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                          {hosp.name}
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
                        {hosp.code}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs text-[var(--status-neutral)] pt-1 border-t border-[var(--border-subtle)]">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                        <span className="truncate">{hosp.locality ? `${hosp.locality}, ${hosp.city}` : hosp.city}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Stethoscope className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        <span className="truncate">
                          {hosp.doctorName || 'OPD Physician'} · {hosp.doctorRoom || 'OPD Desk'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        <span className="tabular-nums truncate">{hosp.opdTimings || 'Mon–Sat · 08:30 AM – 02:00 PM'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateLogin({
                          tab: 'patient',
                          patientMode: 'register',
                          hospitalCode: hosp.code,
                        })
                      }
                      className="min-h-[44px] px-3 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'पंजीकरण' : 'Register Visit'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onNavigateLogin({
                          tab: 'staff',
                          hospitalCode: hosp.code,
                        })
                      }
                      className="min-h-[44px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
                    >
                      <LogIn className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>{lang === 'hi' ? 'लॉगिन' : 'Portal Login'}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================
            5. HOSPITAL ONBOARDING CONTACT US SECTION
           ======================================================== */}
        <section id="contact" className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              <div className="lg:col-span-5 space-y-4 min-w-0">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'hi' ? 'अस्पताल व क्लिनिक जोड़ने के लिए संपर्क करें' : 'Onboard a Hospital or Diagnostic Network'}
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-prose">
                  {lang === 'hi'
                    ? 'अस्पताल लॉगिन और स्टाफ कोड सुरक्षा कारणों से सीधे बनाए नहीं जाते। नया अस्पताल शुरू करने के लिए नीचे फॉर्म भरें — हमारी टीम आपके विभाग, कमरे और स्टाफ पिन कॉन्फ़िगर करेगी।'
                    : 'Hospital accounts are provisioned after clinical setup review rather than open self-signup. Submit your clinic details here so our team can map your OPD chambers, diagnostic labs, and staff station codes.'}
                </p>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-sm">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {lang === 'hi' ? 'प्रत्येक ऑनबोर्डिंग में शामिल:' : 'Included in hospital provisioning:'}
                  </div>
                  <ul className="space-y-1.5 text-xs text-[var(--status-neutral)] list-disc pl-4">
                    <li>{lang === 'hi' ? 'कस्टमाइज्ड अस्पताल कोड व स्टाफ पिन' : 'Isolated hospital code and Doctor / Lab / Pharmacy station logins'}</li>
                    <li>{lang === 'hi' ? '2D अस्पताल नक्शा व जांच काउंटर मैपिंग' : 'Department rooms, test turnaround mapping, and 2D floor guide'}</li>
                    <li>{lang === 'hi' ? 'मरीज स्व-पंजीकरण व QR बोर्डिंग पास' : 'Public patient self-registration and live QR pass portal'}</li>
                  </ul>
                </div>
              </div>

              <div className="lg:col-span-7 min-w-0">
                <ContactHospitalForm lang={lang} />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ========================================================
          6. EDITORIAL FOOTER (Consistent #102A43 Navy Chrome)
         ======================================================== */}
      <footer className="bg-[var(--footer-bg)] text-[var(--footer-text)] border-t border-[var(--footer-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="inline-flex h-9 items-center rounded-lg bg-white px-2.5">
                <img src="/logo-glossy.png" alt="QCare" className="h-5 w-auto object-contain" />
              </div>
              <p className="text-sm text-[var(--footer-muted)] leading-relaxed max-w-prose">
                {lang === 'hi'
                  ? 'अस्पताल ओपीडी, डायग्नोस्टिक कतार राउटिंग और डिजिटल बोर्डिंग पास प्लेटफ़ॉर्म।'
                  : 'Hospital outpatient coordination, shortest-wait lab queue routing, and digital clinical pass platform.'}
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--footer-muted)]">
                {lang === 'hi' ? 'त्वरित लिंक' : 'Portals'}
              </div>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'नया मरीज पंजीकरण' : 'Patient Registration'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'lookup' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'लाइव पास देखें' : 'Track Live Pass'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'staff' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'डॉक्टर / लैब / फार्मेसी लॉगिन' : 'Staff & Doctor Login'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('contact')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'अस्पताल ऑनबोर्डिंग संपर्क' : 'Hospital Onboarding'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--footer-muted)]">
                {lang === 'hi' ? 'सक्रिय अस्पताल कोड' : 'Registered Hospital Codes'}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                {REGISTERED_HOSPITALS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register', hospitalCode: h.code })}
                    className="px-2.5 py-2 rounded-lg bg-[var(--footer-surface)] hover:bg-[var(--footer-surface-hover)] text-left border border-[var(--footer-border)] cursor-pointer transition-colors duration-150"
                  >
                    <div className="font-bold text-white">{h.code}</div>
                    <div className="text-[11px] text-[var(--footer-muted)] truncate">{h.shortName}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-[var(--footer-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[var(--footer-muted)]">
            <span>© 2026 QCare Clinical Systems. Built for clear patient flow across outpatient &amp; diagnostic wards.</span>
            <span>Support: onboarding@qcare.in</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
