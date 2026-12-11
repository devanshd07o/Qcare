import React, { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import {
  useHospitalStore,
  setHospitalByCodeAction,
  navigateBackAction,
  isInternalNavigationBack,
  hydrateHospitalWorkspaceAction,
  upsertPublicPatientPassAction
} from './store/useHospitalStore';
import { canSyncBackend, fetchHospitalSnapshotFromBackend } from './api/syncBridge';
import { workspaceApi } from './api/client';
import { LandingPage, NavigateToLoginOptions } from './components/public/LandingPage';
import type { PublicInfoRoute } from './components/public/PublicInfoPages';
import { Header } from './components/common/Header';
import { GlobalTooltip } from './components/common/GlobalTooltip';
import { SiteFooter } from './components/common/SiteFooter';

const AuthScreen = lazy(() =>
  import('./components/auth/AuthScreen').then((m) => ({ default: m.AuthScreen }))
);
const PublicInfoPages = lazy(() =>
  import('./components/public/PublicInfoPages').then((m) => ({ default: m.PublicInfoPages }))
);

const DoctorPortal = lazy(() =>
  import('./components/doctor/DoctorPortal').then((m) => ({ default: m.DoctorPortal }))
);
const PatientPortal = lazy(() =>
  import('./components/patient/PatientPortal').then((m) => ({ default: m.PatientPortal }))
);
const LabPortal = lazy(() =>
  import('./components/lab/LabPortal').then((m) => ({ default: m.LabPortal }))
);
const PharmacyPortal = lazy(() =>
  import('./components/pharmacy/PharmacyPortal').then((m) => ({ default: m.PharmacyPortal }))
);

function PortalLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm text-sm font-medium text-slate-600">
        <span className="h-2.5 w-2.5 rounded-full bg-teal-600 animate-pulse" />
        <span>Loading portal workspace...</span>
      </div>
    </div>
  );
}

export default function App() {
  const {
    currentUser,
    activeRole,
    activeLanguage,
    setLanguage,
    doctorSidebarExpanded,
    currentHospital,
    selectedPatient,
    toastNotification,
    dismissToast,
    loginAsPatientWithSession
  } = useHospitalStore();

  type PublicView = 'home' | 'login' | PublicInfoRoute;

  const readPublicRouteFromUrl = (): PublicView => {
    if (typeof window === 'undefined') return 'home';
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const viewParam = (params.get('view') || '').toLowerCase();
    if (path === '/contact' || path.startsWith('/contact/') || viewParam === 'contact') return 'contact';
    if (path === '/privacy' || path.startsWith('/privacy/') || viewParam === 'privacy') return 'privacy';
    if (path === '/terms' || path.startsWith('/terms/') || viewParam === 'terms') return 'terms';
    if (path === '/login' || path.startsWith('/login/') || viewParam === 'login') {
      return 'login';
    }
    return 'home';
  };

  const readLoginOptsFromUrl = (): NavigateToLoginOptions => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    const rawTab = params.get('tab');
    const rawMode = params.get('mode');
    const rawHosp = params.get('hospital') || params.get('h') || undefined;
    const tab =
      rawTab === 'staff' || rawTab === 'lab' || rawTab === 'pharmacy' || rawTab === 'patient'
        ? rawTab
        : undefined;
    const patientMode = rawMode === 'register' || rawMode === 'lookup' ? rawMode : undefined;
    return { tab, patientMode, hospitalCode: rawHosp || undefined };
  };

  const [publicView, setPublicView] = useState<PublicView>(readPublicRouteFromUrl);
  const [loginRouteOpts, setLoginRouteOpts] = useState<NavigateToLoginOptions>(readLoginOptsFromUrl);

  const navigateToLogin = useCallback((opts?: NavigateToLoginOptions) => {
    setLoginRouteOpts(opts || {});
    setPublicView('login');
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams();
        if (opts?.tab) params.set('tab', opts.tab);
        if (opts?.patientMode) params.set('mode', opts.patientMode);
        if (opts?.hospitalCode) params.set('hospital', opts.hospitalCode);
        const query = params.toString();
        window.history.pushState({ qcare: true, view: 'login', opts: opts || {} }, '', `/login${query ? `?${query}` : ''}`);
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {}
    }
  }, []);

  const navigateToHome = useCallback(() => {
    setPublicView('home');
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({ qcare: true, view: 'home' }, '', '/');
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {}
    }
  }, []);

  const navigateToInfoPage = useCallback((page: PublicInfoRoute) => {
    setPublicView(page);
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({ qcare: true, view: page }, '', `/${page}`);
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__hospitalStore = useHospitalStore;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      if (isInternalNavigationBack()) {
        return;
      }

      const handled = navigateBackAction(true);
      if (!handled) {
        const nextPublic = readPublicRouteFromUrl();
        setPublicView(nextPublic);
        setLoginRouteOpts(readLoginOptsFromUrl());
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hospParam = urlParams.get('hospital') || urlParams.get('h');
      if (hospParam && hospParam.trim() && hospParam.trim().toUpperCase() !== currentHospital.code) {
        setHospitalByCodeAction(hospParam.trim());
      }
    } catch {}
  }, [currentHospital.code]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const session = urlParams.get('session') || urlParams.get('token') || urlParams.get('patient');
      const payload = urlParams.get('p') || urlParams.get('payload') || undefined;
      if (session) {
        loginAsPatientWithSession(session, payload);
        const hospParam = urlParams.get('hospital') || urlParams.get('h') || undefined;
        void workspaceApi
          .publicPassLookup(session, hospParam)
          .then(remote => {
            if (remote.patient) {
              upsertPublicPatientPassAction({
                hospitalCode: remote.hospital?.code || hospParam,
                fetchedAt: remote.fetchedAt,
                patient: remote.patient,
                tokens: remote.tokens || [],
                hospitalActiveTokens: remote.hospitalActiveTokens || [],
                reports: remote.reports || [],
                prescriptions: remote.prescriptions || [],
                dispenses: remote.dispenses || [],
                archivedVisits: remote.archivedVisits || []
              });
            }
          })
          .catch(() => {});
      }
    } catch {}
  }, [loginAsPatientWithSession]);

  // Periodic background synchronization with SQLite backend across portals
  useEffect(() => {
    if (!currentUser) return;
    const isTestEnv = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    if (isTestEnv) return;

    const timer = window.setInterval(async () => {
      try {
        if (activeRole === 'patient' && selectedPatient?.qrSessionId) {
          const remote = await workspaceApi.publicPassLookup(selectedPatient.qrSessionId, currentHospital.code);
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
              isRefresh: true
            });
          }
        } else if (canSyncBackend()) {
          const snap = await fetchHospitalSnapshotFromBackend(currentHospital.code);
          if (snap) hydrateHospitalWorkspaceAction(snap);
        }
      } catch {
        // Ignore transient offline polls cleanly
      }
    }, 8000);

    return () => window.clearInterval(timer);
  }, [currentUser, activeRole, currentHospital.code, selectedPatient?.qrSessionId]);

  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => {
      dismissToast();
    }, 4500);
    return () => clearTimeout(timer);
  }, [toastNotification, dismissToast]);

  if (!currentUser) {
    if (publicView === 'contact' || publicView === 'privacy' || publicView === 'terms') {
      return (
        <Suspense fallback={<PortalLoadingFallback />}>
          <PublicInfoPages
            page={publicView}
            lang={activeLanguage}
            onToggleLanguage={() => setLanguage(activeLanguage === 'en' ? 'hi' : 'en')}
            onBackHome={navigateToHome}
            onNavigatePage={navigateToInfoPage}
            onOpenLogin={() => navigateToLogin({ tab: 'patient', patientMode: 'lookup' })}
          />
        </Suspense>
      );
    }
    if (publicView === 'login') {
      return (
        <Suspense fallback={<PortalLoadingFallback />}>
          <AuthScreen
            initialTab={loginRouteOpts.tab}
            initialPatientMode={loginRouteOpts.patientMode}
            initialHospitalCode={loginRouteOpts.hospitalCode}
            onBackToHome={navigateToHome}
            onNavigateInfo={navigateToInfoPage}
          />
        </Suspense>
      );
    }
    return <LandingPage onNavigateLogin={navigateToLogin} onNavigateInfo={navigateToInfoPage} />;
  }

  return (
    <div className="min-h-screen text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white relative glass-page-bg">
      {/* Top Clinical Header Bar */}
      <Header />

      {/* Main Dedicated Portal Views — Unified Collapsible L-Shell Canvas */}
      <main className="flex-1 w-full pb-4 pt-[82px] md:pt-[64px] px-0">
        <Suspense fallback={<PortalLoadingFallback />}>
          {activeRole === 'doctor' && <DoctorPortal />}
          {activeRole === 'patient' && <PatientPortal />}
          {activeRole === 'lab_tech' && <LabPortal />}
          {activeRole === 'pharmacist' && currentUser && (
            <PharmacyPortal
              pharmacistName={currentUser.name}
              pharmacyName='QCare Pharmacy'
              onBack={() => window.history.back()}
            />
          )}
        </Suspense>
      </main>

      <GlobalTooltip />

      {/* Deep Brand-Matched Floating Rounded Footer Synced with Sidebar Width */}
      <SiteFooter
        activeRole={activeRole}
        hospital={currentHospital}
        doctorSidebarExpanded={doctorSidebarExpanded}
      />
    </div>
  );
}
