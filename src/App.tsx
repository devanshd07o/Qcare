import React, { useEffect, lazy, Suspense } from 'react';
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
import { AuthScreen } from './components/auth/AuthScreen';
import { Header } from './components/common/Header';
import { GlobalTooltip } from './components/common/GlobalTooltip';
import { SiteFooter } from './components/common/SiteFooter';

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
    doctorSidebarExpanded,
    currentHospital,
    selectedPatient,
    toastNotification,
    dismissToast,
    loginAsPatientWithSession
  } = useHospitalStore();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__hospitalStore = useHospitalStore;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      if (!window.history.state || !window.history.state.qcare) {
        window.history.replaceState({ qcare: true, root: true, depth: 0 }, '');
        window.history.pushState({ qcare: true, depth: 1 }, '');
      }
    } catch {}

    const handlePopState = () => {
      if (isInternalNavigationBack()) {
        return;
      }

      const handled = navigateBackAction(true);
      if (!handled) {
        try {
          window.history.pushState({ qcare: true, depth: 1 }, '');
        } catch {}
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
                dispenses: remote.dispenses || []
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
    return <AuthScreen />;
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
