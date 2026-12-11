import React, { useState } from 'react';
import {
  Building2,
  ChevronDown,
  Clock,
  Globe,
  LogIn,
  MapPin,
  Menu,
  QrCode,
  Stethoscope,
  UserPlus,
  X,
} from 'lucide-react';
import { REGISTERED_HOSPITALS } from '../../data/mockHospitalData';
import { useHospitalStore, upsertPublicPatientPassAction } from '../../store/useHospitalStore';
import { workspaceApi } from '../../api/client';
import { ContactHospitalForm } from './ContactHospitalModal';
import {
  GalleryFrameItem,
  QCareBorderBeam,
  QCareCapsuleSlideButton,
  QCareInteractiveHoverButton,
  QCarePhotoGallery,
  QCareShimmerButton,
  QCareSwipeButton,
} from './AnimatedControls';

/**
 * QCare Hospital Service Portal (/)
 * Structure & copy focused directly on Patient & Reception actions:
 * Header -> Hero & Pass Tracking -> Hospital Selection -> Compact Workflow -> Collapsible Hospital Setup Request -> Footer
 *
 * Adapted from curated MIT templates in D:\LetsCode\UI_COMPONENTS:
 * - uiverse-galaxy\Buttons\adamgiebl_new-bird-34.html (QCareCapsuleSlideButton)
 * - uiverse-galaxy\Buttons\abrahamcalsin_sour-donkey-65.html (QCareSwipeButton)
 * - uiverse-galaxy\Inputs\adamgiebl_hot-cat-14.html (Animated underline focus field)
 * - magicui\interactive-hover-button.tsx, shimmer-button.tsx, border-beam.tsx
 */

export interface NavigateToLoginOptions {
  tab?: 'staff' | 'lab' | 'pharmacy' | 'patient';
  patientMode?: 'lookup' | 'register';
  hospitalCode?: string;
}

interface LandingPageProps {
  onNavigateLogin: (opts?: NavigateToLoginOptions) => void;
}

const GALLERY_FRAMES: GalleryFrameItem[] = [
  {
    src: '/carousel/carousel_1.jpg',
    label: { en: '1. OPD Registration & Patient Pass', hi: '1. OPD पंजीकरण और मरीज़ पास' },
    caption: {
      en: 'Register at the hospital and receive your patient ID, OPD token and QR pass.',
      hi: 'अस्पताल में पंजीकरण करें और अपनी ID, OPD टोकन और QR पास प्राप्त करें।',
    },
  },
  {
    src: '/carousel/carousel_2.jpg',
    label: { en: '2. Find the Shortest Test Queue', hi: '2. सबसे छोटी जाँच कतार देखें' },
    caption: {
      en: 'QCare suggests the test room with the fewest people waiting.',
      hi: 'जहाँ सबसे कम मरीज़ प्रतीक्षा में हों, QCare वही जाँच कक्ष सुझाता है।',
    },
  },
  {
    src: '/carousel/carousel_3.jpg',
    label: { en: '3. View Your Lab Test Results', hi: '3. अपनी जाँच रिपोर्ट देखें' },
    caption: {
      en: 'Lab staff enter test results for patients and doctors to view.',
      hi: 'लैब स्टाफ जाँच परिणाम दर्ज करते हैं जिन्हें मरीज़ और डॉक्टर देख सकते हैं।',
    },
  },
  {
    src: '/carousel/carousel_4.jpg',
    label: { en: '4. Collect Your Prescribed Medicines', hi: '4. दवाइयाँ प्राप्त करें' },
    caption: {
      en: 'Pharmacy staff check signed prescriptions and record medicines given to patients.',
      hi: 'फार्मेसी स्टाफ डॉक्टर की पर्ची देखकर दवाइयाँ प्रदान करते हैं।',
    },
  },
];

const COMPACT_STEPS = [
  {
    num: '1',
    enTitle: 'Register and Get Your Pass',
    hiTitle: 'पंजीकरण करें और पास पाएं',
    enDesc: 'Register online or at the reception to receive your OPD token and QR pass.',
    hiDesc: 'ऑनलाइन या रिसेप्शन पर पंजीकरण करें और अपना OPD टोकन व पास लें।',
  },
  {
    num: '2',
    enTitle: 'Find Your Next Test Room',
    hiTitle: 'अगला जाँच कक्ष खोजें',
    enDesc: 'Check waiting counts and go to the suggested test room first.',
    hiDesc: 'प्रतीक्षा संख्या देखें और बताए गए जाँच कक्ष में पहले जाएं।',
  },
  {
    num: '3',
    enTitle: 'Complete Tests and View Reports',
    hiTitle: 'जाँच कराएं और रिपोर्ट देखें',
    enDesc: 'Follow room directions, wait for your token and view completed test reports.',
    hiDesc: 'कक्ष दिशा देखें, अपना टोकन आने दें और जाँच रिपोर्ट डाउनलोड करें।',
  },
  {
    num: '4',
    enTitle: 'Get Your Prescription and Medicines',
    hiTitle: 'पर्ची और दवाइयाँ प्राप्त करें',
    enDesc: 'Your doctor reviews reports and issues a prescription for the hospital pharmacy.',
    hiDesc: 'डॉक्टर रिपोर्ट देखकर दवा लिखते हैं जो फार्मेसी काउंटर पर मिलती है।',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigateLogin }) => {
  const { activeLanguage: lang, setLanguage, loginPatientLookup } = useHospitalStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickPassInput, setQuickPassInput] = useState('');
  const [quickPassLoading, setQuickPassLoading] = useState(false);
  const [quickPassError, setQuickPassError] = useState('');
  const [setupExpanded, setSetupExpanded] = useState(false);

  const handleQuickPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickPassError('');
    const query = quickPassInput.trim();
    if (!query) {
      setQuickPassError(
        lang === 'hi' ? 'अपना पास ID, UHID या मोबाइल नंबर लिखें।' : 'Enter Pass ID, UHID or mobile number.'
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
      // Fallback cleanly to local client store lookup when offline
    } finally {
      setQuickPassLoading(false);
    }

    const localRes = loginPatientLookup(query);
    if (!localRes.success) {
      setQuickPassError(
        localRes.error ||
          (lang === 'hi'
            ? 'कोई पास नहीं मिला — सही कोड लिखें या नया पंजीकरण करें।'
            : 'No pass found with that ID or mobile number.')
      );
    }
  };

  const scrollToSection = (id: string, expandSetup = false) => {
    setMobileMenuOpen(false);
    if (expandSetup) {
      setSetupExpanded(true);
    }
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)] font-sans selection:bg-[var(--accent-primary)] selection:text-white">
      {/* ========================================================
          1. SIMPLIFIED HEADER (Single clean CTA + Clear Links)
         ======================================================== */}
      <header className="sticky top-0 z-40 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg p-1"
            aria-label="QCare Home"
          >
            <img src="/logo-glossy.png" alt="QCare" className="h-8 sm:h-9 w-auto object-contain select-none" />
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'अस्पताल' : 'Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'यह कैसे काम करता है' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('add-hospital', true)}
              className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-[var(--status-neutral)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors duration-150"
            >
              {lang === 'hi' ? 'संपर्क' : 'Contact'}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(lang === 'en' ? 'hi' : 'en')}
              aria-label="Switch display language"
              className="min-h-[44px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
            >
              <Globe className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{lang === 'hi' ? 'English' : 'हिंदी'}</span>
            </button>

            <QCareSwipeButton
              onClick={() => onNavigateLogin({ tab: 'staff' })}
              className="whitespace-nowrap px-3 sm:px-5 text-xs sm:text-sm shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>{lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}</span>
            </QCareSwipeButton>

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

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-1.5">
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'अस्पताल चुनें' : 'Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'यह कैसे काम करता है' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateLogin({ tab: 'patient', patientMode: 'register' });
              }}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'पंजीकरण करें' : 'New Patient Registration'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('add-hospital', true)}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            >
              {lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ========================================================
            2. HERO & PASS TRACKING (Priority Actions First)
           ======================================================== */}
        <section className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 lg:py-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-5 min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                  {lang === 'hi' ? 'अस्पताल OPD एवं जाँच सेवाएँ' : 'Hospital OPD & Lab Services'}
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.12] text-[var(--text-primary)] text-balance">
                  {lang === 'hi' ? 'आपकी अस्पताल विज़िट, हर कदम स्पष्ट।' : 'Your hospital visit, step by step.'}
                </h1>

                <p className="text-base sm:text-[1.0625rem] leading-[1.55] text-[var(--status-neutral)] max-w-prose">
                  {lang === 'hi'
                    ? 'OPD के लिए पंजीकरण करें, अपना टोकन देखें, जाँच कक्ष खोजें और रिपोर्ट देखें।'
                    : 'Register for OPD, check your token, find test rooms and view your reports.'}
                </p>

                {/* Primary Animated Buttons */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1">
                  <QCareCapsuleSlideButton
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register' })}
                    icon={<UserPlus className="w-4 h-4 stroke-[2.25]" />}
                  >
                    {lang === 'hi' ? 'पंजीकरण करें' : 'New Patient Registration'}
                  </QCareCapsuleSlideButton>

                  <QCareInteractiveHoverButton
                    onClick={() => onNavigateLogin({ tab: 'staff' })}
                  >
                    {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
                  </QCareInteractiveHoverButton>
                </div>

                {/* Prioritized Quick Pass Tracker with BorderBeam + Animated Focus Bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    {lang === 'hi' ? 'पहले से पंजीकृत हैं? अपना पास खोलें:' : 'Already registered?'}
                  </div>

                  <form
                    onSubmit={handleQuickPassSubmit}
                    className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 overflow-hidden"
                  >
                    <QCareBorderBeam size={72} duration={6} />

                    <div className="qc-underline-wrap relative flex items-center gap-2.5 px-2.5 flex-1 min-w-0 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)]">
                      <QrCode className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                      <input
                        type="text"
                        value={quickPassInput}
                        onChange={(e) => {
                          setQuickPassInput(e.target.value.toUpperCase());
                          if (quickPassError) setQuickPassError('');
                        }}
                        placeholder={
                          lang === 'hi'
                            ? 'पास ID, UHID या मोबाइल नंबर (उदा. QC-9411)'
                            : 'Enter Pass ID, UHID or mobile number'
                        }
                        aria-label="Enter Pass ID, UHID or mobile number"
                        className="w-full min-h-[44px] bg-transparent text-base md:text-sm tabular-nums font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none"
                      />
                      <span className="qc-underline-bar" />
                    </div>

                    <QCareShimmerButton type="submit" disabled={quickPassLoading} className="shrink-0">
                      {quickPassLoading ? (
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span>{lang === 'hi' ? 'अपना पास देखें' : 'Track My Pass'}</span>
                      )}
                    </QCareShimmerButton>
                  </form>

                  {quickPassError && (
                    <p className="text-xs font-medium text-[var(--danger)]">{quickPassError}</p>
                  )}
                </div>
              </div>

              {/* Right Interactive Photo Gallery (Adapted from uiverse joe-watson-sbf_rude-shrimp-21 + kokonutui) */}
              <div className="lg:col-span-6 min-w-0">
                <QCarePhotoGallery frames={GALLERY_FRAMES} lang={lang} />
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================
            3. CHOOSE YOUR HOSPITAL (Moved Up Directly Below Hero)
           ======================================================== */}
        <section id="hospitals" className="py-10 sm:py-12 border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'hi' ? 'शुरू करने के लिए अपना अस्पताल चुनें' : 'Choose Your Hospital to Begin'}
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-prose">
                  {lang === 'hi'
                    ? 'OPD पंजीकरण करने या स्टाफ लॉगिन के लिए अपना अस्पताल चुनें।'
                    : 'Select your hospital to register for an OPD visit or log in as staff.'}
                </p>
              </div>

              <QCareInteractiveHoverButton
                compact
                onClick={() => scrollToSection('add-hospital', true)}
                className="self-start sm:self-auto"
              >
                {lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
              </QCareInteractiveHoverButton>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {REGISTERED_HOSPITALS.map((hosp) => (
                <article
                  key={hosp.id}
                  className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-primary)] hover:-translate-y-0.5 transition-[border-color,transform] duration-200"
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
                      <span className="shrink-0 px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
                        {hosp.code}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs text-[var(--status-neutral)] pt-2 border-t border-[var(--border-subtle)]">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                        <span className="truncate">{hosp.locality ? `${hosp.locality}, ${hosp.city}` : hosp.city}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Stethoscope className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        <span className="truncate">
                          {hosp.doctorName || 'Doctor'} · {hosp.doctorRoom || 'OPD Room'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        <span className="tabular-nums truncate">{hosp.opdTimings || 'Mon–Sat · 08:30 AM – 02:00 PM'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <QCareSwipeButton
                      onClick={() =>
                        onNavigateLogin({
                          tab: 'patient',
                          patientMode: 'register',
                          hospitalCode: hosp.code,
                        })
                      }
                      className="text-xs px-2.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'पंजीकरण करें' : 'Register Visit'}</span>
                    </QCareSwipeButton>

                    <QCareInteractiveHoverButton
                      compact
                      onClick={() =>
                        onNavigateLogin({
                          tab: 'staff',
                          hospitalCode: hosp.code,
                        })
                      }
                      className="px-2.5"
                    >
                      {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
                    </QCareInteractiveHoverButton>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================
            4. COMPACT 4-STEP VISIT FLOW (Single Strip — Zero Repeat Clutter)
           ======================================================== */}
        <section id="how-it-works" className="py-8 sm:py-10 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {lang === 'hi' ? 'अस्पताल विज़िट कैसे काम करती है' : 'How Your Hospital Visit Works'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5 max-w-prose">
                {lang === 'hi'
                  ? 'OPD पंजीकरण से लेकर दवा प्राप्त करने तक के 4 आसान चरण।'
                  : 'Follow these steps from OPD registration to collecting your prescribed medicines.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {COMPACT_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 flex items-start gap-3"
                >
                  <span className="w-7 h-7 rounded-lg bg-[var(--accent-primary)] text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                      {lang === 'hi' ? step.hiTitle : step.enTitle}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {lang === 'hi' ? step.hiDesc : step.enDesc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================
            5. COLLAPSIBLE HOSPITAL SETUP REQUEST (Admin Only — Clean By Default)
           ======================================================== */}
        <section id="add-hospital" className="py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                      {lang === 'hi' ? 'अपने अस्पताल के लिए QCare अनुरोध करें' : 'Request QCare for Your Hospital'}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-0.5 max-w-prose">
                      {lang === 'hi'
                        ? 'स्टाफ खाते बनाने से पहले जांच के लिए अपने अस्पताल का विवरण भेजें।'
                        : 'Send your hospital details for review before we set up staff accounts.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSetupExpanded((prev) => !prev)}
                  aria-expanded={setupExpanded}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-surface-subtle)] text-sm font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors duration-150"
                >
                  <span>{setupExpanded ? (lang === 'hi' ? 'फॉर्म छुपाएं' : 'Hide Form') : (lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital')}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${setupExpanded ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {setupExpanded && (
                <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      {lang === 'hi' ? 'आपके अस्पताल के लिए शामिल सुविधाएँ' : "What's Included for Your Hospital"}
                    </div>
                    <ul className="space-y-2 text-xs sm:text-sm text-[var(--status-neutral)] list-disc pl-4 leading-relaxed">
                      <li>
                        {lang === 'hi'
                          ? 'डॉक्टर, लैब और फार्मेसी के लिए अलग अस्पताल कोड व स्टाफ खाते।'
                          : 'Separate hospital code and staff accounts for doctors, labs and pharmacy.'}
                      </li>
                      <li>
                        {lang === 'hi'
                          ? 'मरीज़ की दिशा के लिए कक्ष विवरण, जाँच समय और अस्पताल नक्शा।'
                          : 'Room details, test timings and a floor map for patient directions.'}
                      </li>
                      <li>
                        {lang === 'hi'
                          ? 'ऑनलाइन मरीज़ पंजीकरण, OPD टोकन और लाइव कतार पास।'
                          : 'Online patient registration, OPD tokens and QR passes with queue updates.'}
                      </li>
                    </ul>
                  </div>

                  <div className="lg:col-span-7 min-w-0">
                    <ContactHospitalForm lang={lang} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ========================================================
          6. SIMPLIFIED FOOTER
         ======================================================== */}
      <footer className="bg-[var(--footer-bg)] text-[var(--footer-text)] border-t border-[var(--footer-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-7">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="inline-flex h-9 items-center rounded-lg bg-white px-2.5">
                <img src="/logo-glossy.png" alt="QCare" className="h-5 w-auto object-contain" />
              </div>
              <p className="text-sm text-[var(--footer-muted)] leading-relaxed max-w-prose">
                {lang === 'hi'
                  ? 'अस्पताल विज़िट पंजीकरण करें, OPD टोकन देखें, जाँच कक्ष खोजें और रिपोर्ट देखें।'
                  : 'Register for hospital visits, track OPD tokens, find test rooms and view reports.'}
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--footer-muted)]">
                {lang === 'hi' ? 'त्वरित लिंक' : 'Quick Links'}
              </div>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'मरीज़ पंजीकरण' : 'Patient Registration'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'lookup' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'अपना पास देखें' : 'Track My Pass'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin({ tab: 'staff' })}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('add-hospital', true)}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--footer-muted)]">
                {lang === 'hi' ? 'अस्पताल कोड' : 'Hospital Codes'}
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
            <span>© 2026 QCare. All rights reserved.</span>
            <span>onboarding@qcare.in</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
