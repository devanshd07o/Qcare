import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, 
  Radio, 
  Footprints, 
  X, 
  Printer, 
  Languages, 
  ArrowLeft,
  Compass,
  Pill,
  Activity,
  QrCode,
  Droplet,
  User,
  Clock
} from 'lucide-react';
import { PortalNavigation } from '../common/PortalNavigation';
import { belongsToHospital, useHospitalStore } from '../../store/useHospitalStore';
import { ClinicalBoardingPass } from './ClinicalBoardingPass';
import { HospitalFloorRadar } from '../map/HospitalFloorRadar';
import { ClinicalReportSheet } from './ClinicalReportSheet';
import { PrintableSlip } from '../common/PrintableSlip';
import { PatientPrescriptionView } from './PatientPrescriptionView';
import { PatientHealthCardModal } from './PatientHealthCardModal';
import { PatientHistoryTimeline } from './PatientHistoryTimeline';
import { PrescribedTestsNavigationPanel } from './PrescribedTestsNavigationPanel';
import { RouteStep } from '../../types';

export const PatientView: React.FC = () => {
  const {
    selectedPatient,
    currentHospital,
    currentRoutingPlan,
    clinicalReports,
    prescriptions,
    queueTokens: allTokens,
    departments,
    counters,
    tests,
    language,
    setLanguage,
    callingAlert,
    dismissCallingAlert
  } = useHospitalStore();

  const [activeTab, setActiveTab] = useState<'journey' | 'prescriptions' | 'reports' | 'map' | 'history'>('journey');
  const [showRadarModal, setShowRadarModal] = useState<boolean>(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [showHealthCard, setShowHealthCard] = useState(false);
  const [selectedManualTestId, setSelectedManualTestId] = useState<string | null>(null);
  // Live refresh tick — fires every 2 minutes, triggers re-render of queue stats
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number>(() => Date.now());
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    refreshTimerRef.current = setInterval(() => {
      setLastRefreshedAt(Date.now());
    }, 120_000); // 2 minutes
    return () => {
      if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
    };
  }, []);

  if (!selectedPatient) {
    return (
      <div className="p-12 text-center text-slate-500 bg-white rounded-3xl border border-slate-200 shadow-sm font-sans">
        <p className="max-w-prose mx-auto leading-relaxed">
          No patient profile active. Please sign in via the clinical portal reception gate.
        </p>
      </div>
    );
  }

  const queueTokens = allTokens.filter(t => belongsToHospital(t, currentHospital));

  // Reports belonging to this patient
  const patientReports = clinicalReports.filter(r => belongsToHospital(r, currentHospital) && r.patientId === selectedPatient.id);

  // Prescriptions belonging to this patient
  const patientPrescriptions = prescriptions.filter(
    rx => belongsToHospital(rx, currentHospital) && (rx.patientId === selectedPatient.id || rx.patientUhid.toUpperCase() === selectedPatient.uhid.toUpperCase())
  );

  // Patient tokens
  const patientTokens = queueTokens.filter(t => t.patientId === selectedPatient.id);

  // Active called or in-progress token
  const calledToken = patientTokens.find(t => t.status === 'called');
  const inProgressToken = patientTokens.find(t => t.status === 'in_progress');

  // Find next uncompleted step in the optimized route
  const upNextStep = currentRoutingPlan.smartRouteSteps.find(
    (s: RouteStep) => !selectedPatient.completedTests.includes(s.testId)
  );

  const upNextToken = upNextStep
    ? patientTokens.find(t => t.testId === upNextStep.testId)
    : undefined;

  const bloodLabWaitingCount = queueTokens.filter(
    t => t.departmentId === 'dept-pathology' && t.status === 'waiting'
  ).length;

  const allCompleted = selectedPatient.completedTests.length > 0 && 
    selectedPatient.prescribedTests.every((id: string) => selectedPatient.completedTests.includes(id));

  // Determine current active counter details if called or up next
  const activeCounterId = calledToken?.counterId || upNextStep?.recommendedCounterId;
  const activeCounter = counters.find(c => c.id === activeCounterId);
  const activeDept = departments.find(d => d.id === (calledToken?.departmentId || upNextStep?.departmentId));

  const waitingAheadCount = upNextStep
    ? queueTokens.filter(t => t.departmentId === upNextStep.departmentId && t.status === 'waiting' && t.patientId !== selectedPatient.id).length
    : 0;

  return (
    <PortalNavigation title={language === 'hi' ? 'रोगी पोर्टल' : 'Patient portal'} context={selectedPatient.name}
      active={activeTab} onSelect={id => setActiveTab(id as typeof activeTab)}
      items={[
        { id: 'journey', label: language === 'hi' ? 'कतार एवं यात्रा' : 'Queue & journey', icon: <Footprints size={17} />, detail: selectedPatient.opdTokenNumber },
        { id: 'prescriptions', label: language === 'hi' ? 'दवाइयाँ' : 'Prescriptions', icon: <Pill size={17} />, count: patientPrescriptions.length },
        { id: 'reports', label: language === 'hi' ? 'लैब रिपोर्ट्स' : 'Lab reports', icon: <FileText size={17} />, count: patientReports.length },
        { id: 'map', label: language === 'hi' ? 'अस्पताल नक्शा' : 'Floor map', icon: <Compass size={17} /> },
        { id: 'history', label: language === 'hi' ? 'इतिहास व वाइटल्स' : 'Vitals & history', icon: <Activity size={17} /> }
      ]}>
    <div className="space-y-4 pb-12 font-sans">
      {/* Live Calling Alert Banner */}
      {callingAlert &&
        (callingAlert.patientId
          ? callingAlert.patientId === selectedPatient.id
          : callingAlert.patientName === selectedPatient.name || !callingAlert.patientName) && (
        <div className="bg-teal-800 text-white p-4 rounded-2xl border border-teal-900 flex items-center justify-between gap-3 shadow-md animate-bounce">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-amber-300 animate-pulse" />
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-teal-200">
                Token Called Now · टोकन बुलाया गया
              </p>
              <p className="font-extrabold text-sm sm:text-base text-white">
                Please proceed immediately to {callingAlert.roomNo} ({callingAlert.counterName})
              </p>
            </div>
          </div>
          {dismissCallingAlert && (
            <button
              onClick={dismissCallingAlert}
              className="px-3.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Top Patient Identity & Digital Health Pass Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center font-bold text-base shrink-0 shadow-2xs">
            <User className="w-5 h-5 text-teal-700" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate text-balance leading-tight">
                {selectedPatient.name}
              </h2>
              <span className="text-xs font-medium tabular-nums text-slate-600">
                {selectedPatient.uhid}
              </span>
              <span className="text-xs tabular-nums text-slate-500">
                {selectedPatient.age}Y • {selectedPatient.gender}
              </span>
              {Boolean((selectedPatient as typeof selectedPatient & { bloodGroup?: string }).bloodGroup) && (
                <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 flex items-center gap-1">
                  <Droplet className="w-3 h-3 fill-current" />
                  <span>{(selectedPatient as typeof selectedPatient & { bloodGroup?: string }).bloodGroup}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1 tabular-nums leading-normal">
              Physician: <strong className="text-slate-800">{selectedPatient.prescribedDoctorName}</strong> ({selectedPatient.prescribedDoctorRoom || currentHospital.doctorRoom || 'Consultation Room'}) • Token <strong className="text-teal-800">#{selectedPatient.opdTokenNumber || 'OPD'}</strong>
            </p>
          </div>
        </div>

        {/* Quick Action Badges */}
        <div className="flex items-center gap-2 flex-wrap border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
          <button
            type="button"
            onClick={() => setShowHealthCard(true)}
            className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 transition-[background-color,transform] duration-150 shadow-xs cursor-pointer active:scale-95"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Digital Health Card</span>
          </button>

          <button
            type="button"
            onClick={() => setIsReceiptOpen(true)}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>{language === 'hi' ? 'पर्ची' : 'QR Slip'}</span>
          </button>

          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-teal-700" />
            <span>{language === 'en' ? 'हिंदी' : 'English'}</span>
          </button>


        </div>
      </div>
      
      {/* TAB 1: Live Journey & Boarding Pass + Inline Floor Map Outside! */}
      {activeTab === 'journey' && (
        <div className="space-y-8">
          {/* Live "Where To Go" Navigation Panel — refreshes every 2 mins, reshuffles on test completion */}
          {selectedPatient.prescribedTests.length > 0 && (
            <div className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5">
              <PrescribedTestsNavigationPanel
                patient={selectedPatient}
                tests={tests}
                departments={departments}
                counters={counters}
                queueTokens={queueTokens}
                routeSteps={currentRoutingPlan.smartRouteSteps}
                lastRefreshedAt={lastRefreshedAt}
                language={language}
                onViewReports={() => setActiveTab('reports')}
              />
            </div>
          )}

          <ClinicalBoardingPass
            patient={selectedPatient}
            routingPlan={currentRoutingPlan}
            upNextStep={upNextStep}
            upNextToken={upNextToken}
            calledToken={calledToken}
            inProgressToken={inProgressToken}
            allCompleted={allCompleted}
            activeCounter={activeCounter}
            activeDept={activeDept}
            waitingAheadCount={waitingAheadCount}
            bloodLabWaitingCount={bloodLabWaitingCount}
            language={language}
            tests={tests}
            departments={departments}
            counters={counters}
            queueTokens={queueTokens}
            selectedManualTestId={selectedManualTestId}
            onSelectManualTest={setSelectedManualTestId}
            onViewReports={() => setActiveTab('reports')}
            onOpenRadar={() => {
              const el = document.getElementById('indoor-floor-map');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
              else setShowRadarModal(true);
            }}
            onPrintSlip={() => setIsReceiptOpen(true)}
            hideProfileStrip
          />

          {/* Hospital Floor Blueprint & Live Radar - RENDERED OUTSIDE ON THE MAIN PAGE */}
          <div id="indoor-floor-map" className="space-y-3 pt-4">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center font-bold shadow-2xs">
                  <Compass className="w-5 h-5 text-teal-700" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 tracking-tight leading-tight text-balance">
                    {language === 'hi' ? 'अस्पताल फ्लोर मैप व लाइव नेविगेशन' : 'Hospital Indoor Navigation & Blueprint'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-prose leading-relaxed">
                    {language === 'hi' ? 'अपनी मंजिल व सभी जांच कमरों का लाइव ब्लूप्रिंट देखें' : 'Architectural floor plan with active room queues, walking routes, and live wayfinding.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRadarModal(true)}
                className="text-xs font-bold text-teal-800 hover:text-teal-950 bg-white hover:bg-slate-50 px-3.5 py-1.5 rounded-xl border border-slate-200 transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Full Screen</span>
                <span className="text-slate-400">↗</span>
              </button>
            </div>
            <HospitalFloorRadar />
          </div>
        </div>
      )}

      {/* TAB 2: Digital Prescriptions & Medications View */}
      {activeTab === 'prescriptions' && (
        <PatientPrescriptionView 
          patient={selectedPatient}
          onShowHealthCard={() => setShowHealthCard(true)}
        />
      )}

      {/* TAB 3: Diagnostic Lab Reports (PHR) */}
      {activeTab === 'reports' && (
        <ClinicalReportSheet
          reports={patientReports}
          patientUhid={selectedPatient.uhid}
          patientName={selectedPatient.name}
          onBack={() => setActiveTab('journey')}
        />
      )}

      {/* TAB 4: Dedicated Full Map Tab */}
      {activeTab === 'map' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setActiveTab('journey')}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Journey</span>
            </button>
            <span className="text-xs text-slate-500 font-medium">
              Floor navigation
            </span>
          </div>
          <HospitalFloorRadar />
        </div>
      )}

      {/* TAB 5: Vitals & History Timeline */}
      {activeTab === 'history' && (
        <PatientHistoryTimeline
          patient={selectedPatient}
          reports={patientReports}
          onViewReports={() => setActiveTab('reports')}
          onViewPrescriptions={() => setActiveTab('prescriptions')}
        />
      )}

      {/* Digital Health Pass Modal */}
      {showHealthCard && (
        <PatientHealthCardModal
          patient={selectedPatient}
          hospital={currentHospital}
          onClose={() => setShowHealthCard(false)}
        />
      )}

      {/* Thermal Receipt Modal */}
      {isReceiptOpen && (
        <PrintableSlip
          patient={selectedPatient}
          tests={tests}
          departments={departments}
          onClose={() => setIsReceiptOpen(false)}
        />
      )}

      {/* Radar Map Fullscreen Modal */}
      {showRadarModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scaleUp">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-teal-700" />
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  {language === 'hi' ? 'अस्पताल फ्लोर नेविगेशन नक्शा' : 'Hospital Floor Navigation Map'}
                </h3>
              </div>
              <button
                onClick={() => setShowRadarModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <HospitalFloorRadar onClose={() => setShowRadarModal(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
    </PortalNavigation>
  );
};
