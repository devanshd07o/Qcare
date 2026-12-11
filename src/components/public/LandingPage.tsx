import React, { useMemo, useRef, useState } from 'react';
import { MapPin, Menu, X } from 'lucide-react';
import { useGlobalShortcuts, isEditableEventTarget } from '../../utils/keyboardShortcuts';
import {
  REGISTERED_HOSPITALS,
  extractHospitalCities,
  searchHospitalsDirectory,
} from '../../data/mockHospitalData';
import { Hospital } from '../../types';
import { useHospitalStore, upsertPublicPatientPassAction } from '../../store/useHospitalStore';
import { workspaceApi } from '../../api/client';
import { ContactHospitalForm } from './ContactHospitalModal';
import { QCareHospitalSearchBar } from './HospitalSearchBar';
import { QCareVisitWalkthrough } from './ClinicalWalkthrough';
import { PublicInfoRoute } from './PublicInfoPages';
import {
  GalleryFrameItem,
  QCareBlurFade,
  QCareBorderBeam,
  QCareCapsuleSlideButton,
  QCareDotPattern,
  QCareInteractiveHoverButton,
  QCareMagicCard,
  QCarePhotoGallery,
  QCareShimmerButton,
  QCareShinyText,
  QCareSwipeButton,
  QCareTextEffect,
} from './AnimatedControls';

/**
 * QCare Hospital Service Portal (/)
 * Structure focused cleanly on Patient & Hospital Staff entry (scales cleanly from 6 to 1,800+ hospitals):
 * Header -> Hero & Pass Tracking -> Searchable Hospital Finder -> Interactive Flow Preview -> Hospital Setup -> Footer
 *
 * Adapted from curated MIT templates in D:\LetsCode\UI_COMPONENTS:
 * - kokonutui\action-search-bar.tsx, boarding-pass.tsx
 * - magicui\magic-card.tsx, dot-pattern.tsx, interactive-hover-button.tsx, shimmer-button.tsx, border-beam.tsx
 * - motion-primitives\text-effect.tsx, transition-panel.tsx
 * - uiverse-galaxy\Buttons (cssbuttons-io_friendly-dragon-76, adamgiebl_new-bird-34, abrahamcalsin_sour-donkey-65)
 */

export interface NavigateToLoginOptions {
  tab?: 'staff' | 'lab' | 'pharmacy' | 'patient';
  patientMode?: 'lookup' | 'register';
  hospitalCode?: string;
}

interface LandingPageProps {
  onNavigateLogin: (opts?: NavigateToLoginOptions) => void;
  onNavigateInfo?: (page: PublicInfoRoute) => void;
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

const MAX_HOSPITAL_RESULTS = 48;

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigateLogin, onNavigateInfo }) => {
  const { activeLanguage: lang, setLanguage, loginPatientLookup } = useHospitalStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickPassInput, setQuickPassInput] = useState('');
  const [quickPassLoading, setQuickPassLoading] = useState(false);
  const [quickPassError, setQuickPassError] = useState('');
  const [setupExpanded, setSetupExpanded] = useState(false);

  // Scalable Hospital Directory State (shows 6 comfortably, internal scroll for more + search across full directory)
  const [hospitalSearch, setHospitalSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [pickedHospital, setPickedHospital] = useState<Hospital | null>(null);
  const quickPassInputRef = useRef<HTMLInputElement>(null);

  useGlobalShortcuts((e) => {
    if (e.key === 'Escape' && mobileMenuOpen) {
      e.preventDefault();
      setMobileMenuOpen(false);
    } else if (e.key === '/' && !isEditableEventTarget(e.target)) {
      e.preventDefault();
      quickPassInputRef.current?.focus();
    }
  });

  const areaFilters = useMemo(() => extractHospitalCities().slice(0, 6), []);
  const directoryResult = useMemo(
    () =>
      searchHospitalsDirectory(hospitalSearch, {
        city: cityFilter,
        limit: MAX_HOSPITAL_RESULTS,
      }),
    [hospitalSearch, cityFilter]
  );
  const displayedHospitals = pickedHospital ? [pickedHospital] : directoryResult.items;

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
          archivedVisits: remote.archivedVisits || [],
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
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas-tinted)] text-[var(--text-primary)] font-sans selection:bg-[var(--accent-primary)] selection:text-white">
      {/* ========================================================
          1. STICKY PILL HEADER (Seamlessly flows into expanded rounded Hero canopy)
         ======================================================== */}
      <header className="qc-sticky-header sticky top-0 z-[70]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-[64px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-full px-1.5 py-1 transition-transform duration-200 hover:-translate-y-0.5"
            aria-label="QCare Home"
          >
            <img src="/logo-glossy.png" alt="QCare" className="h-10 sm:h-[46px] w-auto object-contain select-none" />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1"
          >
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="qc-header-pill"
            >
              {lang === 'hi' ? 'अस्पताल' : 'Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="qc-header-pill"
            >
              {lang === 'hi' ? 'प्रक्रिया' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="qc-header-pill"
            >
              {lang === 'hi' ? 'हमारे बारे में' : 'About Us'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateInfo?.('contact')}
              className="qc-header-pill"
            >
              {lang === 'hi' ? 'संपर्क' : 'Contact'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('add-hospital', true)}
              className="qc-header-pill"
            >
              {lang === 'hi' ? 'अस्पताल जोड़ें' : 'Add Your Hospital'}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(lang === 'en' ? 'hi' : 'en')}
              aria-label="Switch display language"
              className="qc-header-pill !min-h-[44px] !bg-[var(--bg-page)] !border-[var(--border-subtle)] !px-3.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>

            <button
              type="button"
              onClick={() => onNavigateLogin({ tab: 'staff' })}
              className="qc-header-pill-primary !px-4 sm:!px-5 text-xs sm:text-sm shrink-0"
            >
              {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-sm"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-2">
            <button
              type="button"
              onClick={() => scrollToSection('hospitals')}
              className="qc-header-pill w-full !justify-start !bg-[var(--bg-page)] !border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'अस्पताल चुनें' : 'Hospitals'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="qc-header-pill w-full !justify-start !bg-[var(--bg-page)] !border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'यह कैसे काम करता है' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="qc-header-pill w-full !justify-start !bg-[var(--bg-page)] !border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'हमारे बारे में' : 'About Us'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateInfo?.('contact');
              }}
              className="qc-header-pill w-full !justify-start !bg-[var(--bg-page)] !border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'संपर्क करें' : 'Contact Us'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateLogin({ tab: 'patient', patientMode: 'register' });
              }}
              className="qc-header-pill w-full !justify-start !bg-[var(--accent-subtle)] !border-[var(--accent-primary)]/25 text-sm font-semibold text-[var(--accent-primary)]"
            >
              {lang === 'hi' ? 'पंजीकरण करें' : 'New Patient Registration'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('add-hospital', true)}
              className="qc-header-pill w-full !justify-start !bg-[var(--bg-page)] !border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ========================================================
            2. EXPANDED HERO CANOPY (Rounded bottom over tinted hospital subsection)
           ======================================================== */}
        <section className="relative z-10 overflow-hidden bg-[var(--bg-surface)] rounded-b-[2rem] sm:rounded-b-[3rem] border-b border-[var(--border-tint)] shadow-[0_20px_48px_-24px_rgba(8,124,128,0.18)]">
          <QCareDotPattern
            width={22}
            height={22}
            cr={1.1}
            className="opacity-65 [mask-image:radial-gradient(ellipse_at_72%_35%,white_15%,transparent_76%)]"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-8 sm:pt-7 sm:pb-10 lg:pt-8 lg:pb-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-4 sm:space-y-5 min-w-0">
                <div className="space-y-2.5">
                  <QCareShinyText className="text-xs">
                    {lang === 'hi' ? 'अस्पताल OPD एवं जाँच सेवाएँ' : 'Hospital OPD & Lab Services'}
                  </QCareShinyText>

                  <QCareTextEffect
                    key={`hero-title-${lang}`}
                    as="h1"
                    className="text-[2rem] sm:text-[2.65rem] lg:text-[2.95rem] font-bold tracking-tight leading-[1.08] text-[var(--text-primary)] text-balance"
                  >
                    {lang === 'hi' ? 'आपकी अस्पताल विज़िट, हर कदम स्पष्ट।' : 'Your hospital visit, step by step.'}
                  </QCareTextEffect>

                  <QCareBlurFade delay={0.12}>
                    <p className="text-sm sm:text-base leading-[1.55] text-[var(--text-secondary)] max-w-[46ch]">
                      {lang === 'hi'
                        ? 'OPD के लिए पंजीकरण करें, अपना टोकन देखें, जाँच कक्ष खोजें और रिपोर्ट देखें।'
                        : 'Register for OPD, check your token, find test rooms and view your reports.'}
                    </p>
                  </QCareBlurFade>
                </div>

                {/* Primary Animated Buttons */}
                <QCareBlurFade delay={0.2}>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3.5 pt-1">
                    <QCareCapsuleSlideButton
                      onClick={() => onNavigateLogin({ tab: 'patient', patientMode: 'register' })}
                    >
                      {lang === 'hi' ? 'पंजीकरण करें' : 'New Patient Registration'}
                    </QCareCapsuleSlideButton>

                    <QCareInteractiveHoverButton
                      onClick={() => onNavigateLogin({ tab: 'staff' })}
                    >
                      {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
                    </QCareInteractiveHoverButton>
                  </div>
                </QCareBlurFade>

                {/* Prioritized Quick Pass Tracker with BorderBeam + Animated Focus Bar */}
                <QCareBlurFade delay={0.28}>
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      {lang === 'hi' ? 'पहले से पंजीकृत हैं? अपना पास खोलें:' : 'Already registered?'}
                    </div>

                    <form
                      onSubmit={handleQuickPassSubmit}
                      className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 overflow-hidden"
                    >
                      <QCareBorderBeam size={72} duration={6} />

                      <div className="qc-underline-wrap relative flex items-center px-3.5 flex-1 min-w-0 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
                        <input
                          ref={quickPassInputRef}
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
                </QCareBlurFade>
              </div>

              {/* Right Interactive Photo Gallery (Adapted from kokonutui/card-stack + motion-primitives) */}
              <div className="lg:col-span-6 min-w-0">
                <QCarePhotoGallery frames={GALLERY_FRAMES} lang={lang} />
              </div>
          </div>
          </div>
        </section>

        {/* ========================================================
            3. SCALABLE HOSPITAL FINDER (Built cleanly for 6 to 1,800+ hospitals)
           ======================================================== */}
        <section id="hospitals" className="scroll-mt-24 py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'hi' ? 'अपना अस्पताल खोजें' : 'Find Your Hospital'}
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-prose">
                  {lang === 'hi'
                    ? 'OPD पंजीकरण या स्टाफ पोर्टल के लिए अस्पताल का नाम, शहर, विभाग या कोड खोजें।'
                    : 'Search by hospital name, area, speciality, or code for visit registration and staff login.'}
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

            {/* Unified Command Search + Quick Area Filter Bar */}
            <div className="rounded-2xl border border-[var(--border-tint)] bg-[var(--bg-surface)]/85 p-3.5 sm:p-4 space-y-3 shadow-[0_8px_24px_-16px_rgba(16,42,67,0.12)]">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <QCareHospitalSearchBar
                    showDropdown={false}
                    selectedHospital={pickedHospital}
                    controlledQuery={hospitalSearch}
                    onQueryChange={(val) => {
                      setHospitalSearch(val);
                      if (pickedHospital && val !== pickedHospital.code) {
                        setPickedHospital(null);
                      }
                    }}
                    onSelectHospital={(hosp) => {
                      setPickedHospital(hosp);
                    }}
                    onClear={() => {
                      setPickedHospital(null);
                      setHospitalSearch('');
                    }}
                    cityFilter={cityFilter}
                    lang={lang}
                  />
                </div>

                <div className="flex items-center justify-between lg:justify-end gap-3 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0 px-1">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                    <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    {cityFilter === 'all'
                      ? lang === 'hi'
                        ? 'आस-पास · दिल्ली NCR'
                        : 'Near You · Delhi NCR'
                      : cityFilter}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    {pickedHospital
                      ? lang === 'hi'
                        ? `चयनित: ${pickedHospital.code}`
                        : `Selected: ${pickedHospital.code}`
                      : lang === 'hi'
                        ? `${displayedHospitals.length} अस्पताल`
                        : `${displayedHospitals.length} ${displayedHospitals.length === 1 ? 'hospital' : 'hospitals'}`}
                  </span>
                  {pickedHospital && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickedHospital(null);
                        setHospitalSearch('');
                      }}
                      className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      {lang === 'hi' ? 'सभी देखें' : 'Show list'}
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Locality Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5" role="group" aria-label="Filter hospitals by area">
                <button
                  type="button"
                  onClick={() => {
                    setCityFilter('all');
                    setPickedHospital(null);
                  }}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    cityFilter === 'all'
                      ? 'bg-[var(--sidebar-bg)] text-white'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lang === 'hi' ? `सभी क्षेत्र (${REGISTERED_HOSPITALS.length})` : `All Areas (${REGISTERED_HOSPITALS.length})`}
                </button>
                {areaFilters.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => {
                      setCityFilter(area);
                      setPickedHospital(null);
                    }}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      cityFilter === area
                        ? 'bg-[var(--sidebar-bg)] text-white'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            {/* Max 6 Hospitals Comfortably Visible; Internal Vertical Scroll When More Match */}
            {displayedHospitals.length > 0 ? (
              <div
                className={
                  displayedHospitals.length > 6
                    ? 'max-h-[480px] overflow-y-auto overscroll-auto pr-1.5 rounded-2xl'
                    : ''
                }
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {displayedHospitals.map((hosp) => {
                    const deptCount = hosp.departmentsList?.length || 0;
                    const topDepts = (hosp.departmentsList || []).slice(0, 3);
                    const diagCount = hosp.diagnosticServicesList?.length || 0;

                    return (
                      <QCareMagicCard key={hosp.id} className="min-w-0 p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-3 min-w-0">
                          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[var(--border-subtle)]">
                            <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--accent-primary)] tabular-nums">
                              {hosp.code}
                            </span>
                            <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                              {hosp.locality ? `${hosp.locality}, ${hosp.city}` : hosp.city}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)] leading-snug">
                              {hosp.shortName}
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                              {hosp.name}
                            </p>
                          </div>

                          {/* Honest Hospital Capabilities (Zero Single-Doctor Absurdity, Clean Spatial Density) */}
                          <div className="space-y-2 pt-0.5 text-xs">
                            <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)] tabular-nums">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {deptCount > 0 ? `${deptCount} ${lang === 'hi' ? 'OPD विभाग' : 'OPD Departments'}` : 'Multi-Speciality OPD'}
                                {diagCount > 0 ? ` · ${diagCount} ${lang === 'hi' ? 'जाँच सेवाएँ' : 'Labs & Imaging'}` : ''}
                              </span>
                            </div>
                            {topDepts.length > 0 && (
                              <p className="text-xs text-[var(--text-secondary)] truncate">
                                {topDepts.join(' · ')}
                                {deptCount > 3 ? ` +${deptCount - 3}` : ''}
                              </p>
                            )}
                            <div className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                              {hosp.opdTimings || 'Mon–Sat · 08:30 AM – 02:00 PM'}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-subtle)]/70">
                          <QCareSwipeButton
                            onClick={() =>
                              onNavigateLogin({
                                tab: 'patient',
                                patientMode: 'register',
                                hospitalCode: hosp.code,
                              })
                            }
                            className="text-xs px-3"
                          >
                            {lang === 'hi' ? 'पंजीकरण करें' : 'Register Visit'}
                          </QCareSwipeButton>

                          <QCareInteractiveHoverButton
                            compact
                            onClick={() =>
                              onNavigateLogin({
                                tab: 'staff',
                                hospitalCode: hosp.code,
                              })
                            }
                            className="px-3"
                          >
                            {lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login'}
                          </QCareInteractiveHoverButton>
                        </div>
                      </QCareMagicCard>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {lang === 'hi' ? 'इस खोज के अनुसार कोई अस्पताल नहीं मिला।' : 'No matching hospitals found for this filter.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setHospitalSearch('');
                    setCityFilter('all');
                    setPickedHospital(null);
                  }}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  {lang === 'hi' ? 'खोज रीसेट करें' : 'Reset search filters'}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ========================================================
            4. INTERACTIVE VISIT WALKTHROUGH (Auto-Cycling Simplified Preview)
           ======================================================== */}
        <section id="how-it-works" className="scroll-mt-24 pb-12 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {lang === 'hi' ? 'लाइव पास, लैब और दवा काउंटर' : 'Live Pass, Lab & Pharmacy Preview'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-prose">
                {lang === 'hi'
                  ? 'OPD टोकन से जाँच कक्ष, रिपोर्ट और दवा काउंटर तक वास्तविक स्क्रीन देखें।'
                  : 'Preview the actual patient pass, test room queue, lab reports, and pharmacy view.'}
              </p>
            </div>

            <QCareVisitWalkthrough lang={lang} />
          </div>
        </section>

        {/* ========================================================
            5. ABOUT QCARE (Authentic Platform Purpose & Clinical Coordination)
           ======================================================== */}
        <section id="about" className="scroll-mt-24 pb-12 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-[var(--border-tint)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="space-y-1.5 max-w-prose">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                    {lang === 'hi' ? 'हमारे बारे में' : 'About QCare'}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {lang === 'hi'
                      ? 'OPD से जाँच कक्ष और दवा काउंटर तक एक स्पष्ट रास्ता'
                      : 'Built to remove guesswork from hospital OPD visits'}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lang === 'hi'
                      ? 'QCare अस्पतालों में मरीज़ों, डॉक्टरों, लैब स्टाफ और फार्मेसी के बीच कतार और रिपोर्ट समन्वय को सरल बनाता है ताकि किसी को बार-बार पूछताछ काउंटर पर खड़ा न रहना पड़े।'
                      : 'QCare connects OPD registration, lab queues, test reports, and pharmacy dispensing in one workspace so patients know which room to visit next and staff stay aligned.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateInfo?.('contact')}
                  className="qc-header-pill !min-h-[44px] !bg-[var(--bg-page)] !border-[var(--border-subtle)] !px-4 text-xs sm:text-sm font-semibold text-[var(--text-primary)] self-start md:self-auto shrink-0"
                >
                  {lang === 'hi' ? 'हमारी टीम से संपर्क करें' : 'Contact Support Team'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {lang === 'hi' ? 'लाइव कतार पारदर्शिता' : 'Live Queue Visibility'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lang === 'hi'
                      ? 'प्रत्येक जाँच कक्ष के बाहर प्रतीक्षा कर रहे मरीज़ों की संख्या पहले से दिखती है।'
                      : 'Shows current patient counts at each lab and scan counter before you walk to another floor.'}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {lang === 'hi' ? 'एकीकृत क्लिनिकल पोर्टल' : 'Connected Hospital Staff Desks'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lang === 'hi'
                      ? 'डॉक्टर OPD, लैब काउंटर और फार्मेसी सीधे एक ही अस्पताल कोड से जुड़े रहते हैं।'
                      : 'Doctor OPD, diagnostic labs, and pharmacy counters update the same visit record cleanly without paper slips.'}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {lang === 'hi' ? 'मोबाइल और हिंदी-प्रथम डिज़ाइन' : 'Clear Mobile & Hindi Experience'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lang === 'hi'
                      ? 'तेज़ लोड होने वाली छवियों और सरल भाषा के साथ हर मरीज़ के लिए आसान उपयोग।'
                      : 'Accessible English and Hindi labels with crisp hospital maps, progressive photo loading, and direct QR pass access.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================
            6. COLLAPSIBLE HOSPITAL SETUP REQUEST (Admin Only — Clean By Default)
           ======================================================== */}
        <section id="add-hospital" className="scroll-mt-24 pb-12 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                    {lang === 'hi' ? 'अस्पताल पंजीकरण' : 'Hospital Onboarding'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mt-1">
                    {lang === 'hi' ? 'अपने अस्पताल के लिए QCare अनुरोध करें' : 'Request QCare for Your Hospital'}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-0.5 max-w-prose">
                    {lang === 'hi'
                      ? 'स्टाफ खाते बनाने से पहले जांच के लिए अपने अस्पताल का विवरण भेजें।'
                      : 'Send your hospital details for review before we set up staff accounts.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSetupExpanded((prev) => !prev)}
                  aria-expanded={setupExpanded}
                  className="qc-header-pill !min-h-[44px] !bg-[var(--bg-page)] !border-[var(--border-subtle)] !px-4 text-sm font-semibold text-[var(--text-primary)] shrink-0"
                >
                  <span>{setupExpanded ? (lang === 'hi' ? 'फॉर्म छुपाएं' : 'Hide Form') : (lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital')}</span>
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
          7. STRUCTURED CLINICAL FOOTER (No Featured Hospital Codes Clutter)
         ======================================================== */}
      <footer className="bg-[var(--footer-bg)] text-[var(--footer-text)] border-t border-[var(--footer-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="inline-flex h-11 items-center rounded-xl bg-white px-3">
                <img src="/logo-glossy.png" alt="QCare" className="h-7 w-auto object-contain" />
              </div>
              <p className="text-sm text-[var(--footer-muted)] leading-relaxed max-w-prose">
                {lang === 'hi'
                  ? 'अस्पताल विज़िट पंजीकरण करें, OPD टोकन देखें, जाँच कक्ष खोजें और रिपोर्ट देखें।'
                  : 'Register for hospital visits, track OPD tokens, find test rooms and view reports.'}
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--footer-muted)]">
                {lang === 'hi' ? 'पोर्टल लिंक' : 'Portal Access'}
              </div>
              <ul className="space-y-2.5 text-sm">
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
                {lang === 'hi' ? 'जानकारी एवं नीतियाँ' : 'Information & Legal'}
              </div>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('about')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'हमारे बारे में' : 'About QCare'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('how-it-works')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'विज़िट प्रक्रिया' : 'How It Works'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateInfo?.('contact')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'संपर्क करें' : 'Contact Us'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateInfo?.('privacy')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateInfo?.('terms')}
                    className="text-[var(--footer-text)] hover:text-[var(--footer-accent)] cursor-pointer transition-colors duration-150"
                  >
                    {lang === 'hi' ? 'सेवा की शर्तें' : 'Terms of Service'}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[var(--footer-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[var(--footer-muted)]">
            <span>© 2026 QCare. All rights reserved.</span>
            <span>support@qcare.in · onboarding@qcare.in</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
