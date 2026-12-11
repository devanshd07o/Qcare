import React, { useState } from 'react';
import { 
  FileText, 
  Radio, 
  Footprints, 
  X, 
  Printer, 
  Languages, 
  ArrowLeft,
  Compass,
  Info,
  Pill,
  Activity,
  QrCode,
  Droplet,
  RotateCcw
} from 'lucide-react';
import { PortalSidebar } from '../common/PortalSidebar';
import { belongsToHospital, useHospitalStore } from '../../store/useHospitalStore';
import { ClinicalBoardingPass } from './ClinicalBoardingPass';
import { HospitalFloorRadar } from '../map/HospitalFloorRadar';
import { ClinicalReportSheet } from './ClinicalReportSheet';
import { QBieCompanion } from './QBieCompanion';
import { PatientVisitGuide } from '../common/WhyQCareModal';
import { PrintableSlip } from '../common/PrintableSlip';
import { PatientPrescriptionView } from './PatientPrescriptionView';
import { PatientHealthCardModal } from './PatientHealthCardModal';
import { PatientHistoryTimeline } from './PatientHistoryTimeline';
import { calculateDepartmentCurrentWait } from '../../engine/queueRouter';
import { RouteStep } from '../../types';
import { useGlobalShortcuts, isEditableEventTarget } from '../../utils/keyboardShortcuts';

export const PatientView: React.FC = () => {
  const {
    selectedPatient,
    currentHospital,
    currentRoutingPlan,
    clinicalReports,
    archivedVisits,
    prescriptions,
    queueTokens: allTokens,
    departments,
    counters,
    tests,
    language,
    setLanguage,
    callingAlert,
    dismissCallingAlert,
    sidebarExpanded,
    toggleSidebar,
    manuallySwitchNextTest,
    startNewCheckup,
    updatedAtMs,
    lastQueueSyncAt,
    signOut
  } = useHospitalStore();

  const [activeTab, setActiveTab] = useState<'journey' | 'prescriptions' | 'reports' | 'map' | 'history' | 'help'>('journey');
  const [showRadarModal, setShowRadarModal] = useState<boolean>(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [showHealthCard, setShowHealthCard] = useState(false);
  const [focusedReportTestId, setFocusedReportTestId] = useState<string | null>(null);
  const [prefillUploadTest, setPrefillUploadTest] = useState<{ testId: string; testName: string } | null>(null);
  const [newCheckupReason, setNewCheckupReason] = useState('');

  useGlobalShortcuts((e) => {
    if (e.key === 'Escape') {
      if (showRadarModal) { e.preventDefault(); setShowRadarModal(false); }
      else if (isReceiptOpen) { e.preventDefault(); setIsReceiptOpen(false); }
      else if (showHealthCard) { e.preventDefault(); setShowHealthCard(false); }
      else if (focusedReportTestId) { e.preventDefault(); setFocusedReportTestId(null); }
      return;
    }
    if (e.altKey && !isEditableEventTarget(e.target)) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); toggleSidebar(); }
      else if (k === '1') { e.preventDefault(); setActiveTab('journey'); }
      else if (k === '2') { e.preventDefault(); setActiveTab('prescriptions'); }
      else if (k === '3') { e.preventDefault(); setActiveTab('reports'); }
      else if (k === '4') { e.preventDefault(); setActiveTab('map'); }
      else if (k === '5') { e.preventDefault(); setActiveTab('history'); }
    }
  }, Boolean(selectedPatient));

  if (!selectedPatient) {
    return (
      <>
        <PortalSidebar
          title={language === 'hi' ? 'रोगी पोर्टल' : 'Patient Pass'}
          items={[
            { id: 'journey', label: language === 'hi' ? 'कतार एवं यात्रा' : 'Queue & Journey', Icon: Footprints }
          ]}
          activeId="journey"
          onSelect={() => {}}
          isExpanded={sidebarExpanded}
          onToggleExpand={toggleSidebar}
          onSignOut={signOut}
        />
        <div
          className={`min-h-[calc(100vh-4rem)] pb-12 transition-[padding-left] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            sidebarExpanded ? 'md:pl-[224px]' : 'md:pl-[68px]'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
            <div className="p-12 text-center text-slate-500 bg-white rounded-2xl border border-slate-200 shadow-sm font-sans">
              <p className="max-w-prose mx-auto leading-relaxed">
                No patient profile active. Please sign in via the clinical portal reception gate.
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  const queueTokens = allTokens.filter(t => belongsToHospital(t, currentHospital));

  // Reports belonging to this patient
  const patientReports = clinicalReports.filter(r => belongsToHospital(r, currentHospital) && r.patientId === selectedPatient.id);

  // Prescriptions belonging to this patient
  const patientPrescriptions = prescriptions.filter(
    rx => belongsToHospital(rx, currentHospital) && (rx.patientId === selectedPatient.id || rx.patientUhid.toUpperCase() === selectedPatient.uhid.toUpperCase())
  );

  // Archived completed checkups for this patient in this hospital
  const patientArchivedVisits = archivedVisits.filter(
    v =>
      belongsToHospital(v, currentHospital) &&
      (v.patientId === selectedPatient.id || v.patientUhid.toUpperCase() === selectedPatient.uhid.toUpperCase())
  );

  const isCheckupComplete =
    selectedPatient.status === 'discharged' || selectedPatient.doctorReviewStatus === 'completed';

  const handleStartNewCheckup = (overrideReason?: string) => {
    const res = startNewCheckup(selectedPatient.id, overrideReason ?? newCheckupReason);
    if (res.success) {
      setNewCheckupReason('');
      setFocusedReportTestId(null);
      setPrefillUploadTest(null);
      setActiveTab('journey');
    }
  };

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

  const targetDeptWait = upNextStep
    ? calculateDepartmentCurrentWait(
        upNextStep.departmentId,
        queueTokens,
        counters,
        selectedPatient.id,
        departments
      )
    : undefined;
  const waitingAheadCount = targetDeptWait?.waitingCount ?? 0;
  const syncTimestamp = lastQueueSyncAt ? Date.parse(lastQueueSyncAt) : updatedAtMs;
  const lastUpdatedLabel =
    syncTimestamp && Number.isFinite(syncTimestamp)
      ? new Date(syncTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F7FA] text-[#0F172A] font-sans">
      <PortalSidebar
        title={language === 'hi' ? 'रोगी मेनू' : 'Patient Menu'}
        activeId={activeTab}
        onSelect={id => setActiveTab(id as typeof activeTab)}
        isExpanded={sidebarExpanded}
        onToggleExpand={toggleSidebar}
        onSignOut={signOut}
        unreadBadgeCount={patientReports.length}
        mobileDrawerLabel="Patient portal navigation"
        desktopAriaLabel="Patient portal sidebar"
        navAriaLabel="Patient sections"
        items={[
          {
            id: 'journey',
            label: language === 'hi' ? 'कहाँ जाएँ (अभी)' : 'Where to Go',
            sublabel: selectedPatient.opdTokenNumber ? `Token ${selectedPatient.opdTokenNumber}` : undefined,
            Icon: Footprints,
            showCollapsedBadge: false
          },
          {
            id: 'prescriptions',
            label: language === 'hi' ? 'मेरी दवाइयाँ' : 'Medicines',
            Icon: Pill,
            count: patientPrescriptions.length,
            showCollapsedBadge: patientPrescriptions.length > 0
          },
          {
            id: 'reports',
            label: language === 'hi' ? 'जांच रिपोर्ट्स' : 'Lab Reports',
            Icon: FileText,
            count: patientReports.length,
            highlightNew: patientReports.length > 0,
            showCollapsedBadge: patientReports.length > 0
          },
          {
            id: 'map',
            label: language === 'hi' ? 'अस्पताल नक्शा' : 'Hospital Map',
            Icon: Compass,
            showCollapsedBadge: false
          },
          {
            id: 'history',
            label: language === 'hi' ? 'मेरा रिकॉर्ड' : 'Visit History',
            Icon: Activity,
            count: patientArchivedVisits.length,
            showCollapsedBadge: patientArchivedVisits.length > 0
          }
        ]}
        actionItems={[
          {
            id: 'health-card',
            label: language === 'hi' ? 'डिजिटल हेल्थ कार्ड' : 'Digital Health Card',
            Icon: QrCode,
            onClick: () => setShowHealthCard(true),
            accent: true
          },
          {
            id: 'qr-slip',
            label: language === 'hi' ? 'OPD स्लिप प्रिंट' : 'Print OPD Slip',
            Icon: Printer,
            onClick: () => setIsReceiptOpen(true)
          },
          {
            id: 'lang-toggle',
            label: language === 'en' ? 'हिंदी में देखें' : 'Switch to English',
            Icon: Languages,
            onClick: () => setLanguage(language === 'en' ? 'hi' : 'en')
          },
          {
            id: 'how-it-works',
            label: language === 'hi' ? 'मदद / गाइड' : 'Help & Guide',
            Icon: Info,
            onClick: () => setActiveTab('help')
          }
        ]}
      />

      <div
        className={`pb-20 transition-[padding-left] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          sidebarExpanded ? 'md:pl-[224px]' : 'md:pl-[68px]'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
      {/* Live Calling Alert Banner */}
      {callingAlert &&
        (callingAlert.patientId
          ? callingAlert.patientId === selectedPatient.id
          : callingAlert.patientName === selectedPatient.name || !callingAlert.patientName) && (
        <div className="bg-[#102A43] text-white p-4 rounded-[10px] border border-[#087C80] flex items-center justify-between gap-3 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[#087C80] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#99F6E4]">
                Token Called Now · टोकन बुलाया गया
              </p>
              <p className="font-semibold text-sm sm:text-base text-white">
                Please proceed immediately to {callingAlert.roomNo} ({callingAlert.counterName})
              </p>
            </div>
          </div>
          {dismissCallingAlert && (
            <button
              onClick={dismissCallingAlert}
              className="px-3.5 py-1.5 rounded-[8px] bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Simple Patient Identity Header */}
      <header className="pb-3.5 border-b border-[#E2E8F0]">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[#64748B]">
            <span className="hidden md:inline">{currentHospital.name} · </span>
            Visit Token #{selectedPatient.opdTokenNumber || 'OPD'}
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-0.5">
            <h1 className="text-[20px] sm:text-[23px] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">
              {selectedPatient.name}
            </h1>
            <span className="text-xs font-medium tabular-nums text-[#64748B]">
              · {selectedPatient.age}Y {selectedPatient.gender} · ID {selectedPatient.uhid}
            </span>
            {Boolean((selectedPatient as typeof selectedPatient & { bloodGroup?: string }).bloodGroup) && (
              <span className="text-[11px] font-semibold text-[#B91C1C] bg-[#FEF2F2] px-2 py-0.5 rounded-[6px] border border-[#FECACA] inline-flex items-center gap-1">
                <Droplet className="w-3 h-3 fill-current" />
                <span>{(selectedPatient as typeof selectedPatient & { bloodGroup?: string }).bloodGroup}</span>
              </span>
            )}
          </div>
          <p className="text-[13px] text-[#475569] mt-0.5 tabular-nums">
            Your Doctor:{' '}
            <strong className="font-semibold text-[#0F172A]">
              {selectedPatient.prescribedDoctorName || currentHospital.doctorName || 'Attending Doctor'}
            </strong>{' '}
            ({selectedPatient.prescribedDoctorRoom || currentHospital.doctorRoom || 'Consultation Room'})
          </p>
        </div>
      </header>

      {/* Top New Checkup Section (Appears immediately once checkup is completed — archives old reports into History & resets Dashboard) */}
      {isCheckupComplete && (
        <section
          aria-label="Start a new checkup"
          className="rounded-[10px] border border-[#087C80]/35 bg-[#F0FDFA] p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#087C80] text-white">
                {language === 'hi' ? 'जाँच पूर्ण' : 'Checkup Complete'}
              </span>
              <h2 className="text-sm font-bold text-[#0F172A]">
                {language === 'hi'
                  ? 'अगला या नया चेकअप शुरू करें'
                  : 'Need another checkup or follow-up visit?'}
              </h2>
            </div>
            <p className="text-xs text-[#334155] max-w-prose leading-relaxed">
              {language === 'hi'
                ? 'नया चेकअप शुरू करने पर इस विज़िट की सभी रिपोर्ट्स, फोटो और दवाइयाँ "मेरा रिकॉर्ड (History)" में सेव हो जाएंगी और आपका नया डैशबोर्ड खुल जाएगा।'
                : 'Starting a new checkup saves all current reports, medicines & handwritten notes to Visit History and opens a fresh checkup dashboard.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
            <input
              type="text"
              value={newCheckupReason}
              onChange={e => setNewCheckupReason(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'नए चेकअप का कारण (जैसे: फॉलो-अप, बुखार)'
                  : 'Reason for new checkup (optional)'
              }
              className="min-h-[44px] sm:min-h-[40px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-base sm:text-[13px] text-[#0F172A] placeholder:text-[#64748B] outline-none focus:border-[#087C80] w-full sm:w-64"
            />
            <button
              type="button"
              onClick={() => handleStartNewCheckup()}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {language === 'hi' ? 'नया चेकअप · डैशबोर्ड खोलें' : 'New Checkup · Open Dashboard'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* TAB 1: Clean 1-2-3 Visit Guide ("Where to Go Next" First — Map & Reports Live in Sidebar Tabs) */}
      {activeTab === 'journey' && (
        <div className="space-y-5">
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
            lastUpdatedLabel={lastUpdatedLabel}
            language={language}
            tests={tests}
            departments={departments}
            counters={counters}
            queueTokens={queueTokens}
            prescriptions={patientPrescriptions}
            onSelectManualTest={testId => manuallySwitchNextTest(selectedPatient.id, testId)}
            onViewPrescriptions={() => setActiveTab('prescriptions')}
            onViewReports={(testId) => {
              setFocusedReportTestId(testId || null);
              setPrefillUploadTest(null);
              setActiveTab('reports');
            }}
            onOpenUploadReport={(testId, testName) => {
              setFocusedReportTestId(null);
              setPrefillUploadTest(testId && testName ? { testId, testName } : null);
              setActiveTab('reports');
            }}
            onOpenRadar={() => setActiveTab('map')}
            onPrintSlip={() => setIsReceiptOpen(true)}
            hideProfileStrip
          />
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
          patient={selectedPatient}
          patientUhid={selectedPatient.uhid}
          patientName={selectedPatient.name}
          initialTestId={focusedReportTestId}
          prefillUploadTest={prefillUploadTest}
          archivedVisitsCount={patientArchivedVisits.length}
          onOpenHistory={() => setActiveTab('history')}
          onConsumePrefill={() => {
            setFocusedReportTestId(null);
            setPrefillUploadTest(null);
          }}
          onBack={() => {
            setFocusedReportTestId(null);
            setPrefillUploadTest(null);
            setActiveTab('journey');
          }}
        />
      )}

      {/* TAB 4: Dedicated Full Map Tab */}
      {activeTab === 'map' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('journey')}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{language === 'hi' ? 'कहाँ जाएँ पर वापस जाएं' : 'Back to Where to Go'}</span>
            </button>
          </div>
          <HospitalFloorRadar language={language} />
        </div>
      )}

      {/* TAB 5: Vitals & History Timeline */}
      {activeTab === 'history' && (
        <PatientHistoryTimeline
          patient={selectedPatient}
          reports={patientReports}
          onViewReports={() => setActiveTab('reports')}
          onViewPrescriptions={() => setActiveTab('prescriptions')}
          onStartNewCheckup={handleStartNewCheckup}
          language={language}
        />
      )}

      {/* TAB 6: Genuine Patient & Hospital Help Guide (Inline — zero black overlay over header) */}
      {activeTab === 'help' && (
        <PatientVisitGuide
          language={language}
          onBack={() => setActiveTab('journey')}
        />
      )}

      {/* Interactive Q-Bie AI Companion Mascot */}
      <QBieCompanion
        patient={selectedPatient}
        hospitalName={currentHospital.name}
        routingPlan={currentRoutingPlan}
        upNextStep={upNextStep}
        calledToken={calledToken}
        inProgressToken={inProgressToken}
        allCompleted={allCompleted}
        waitingAheadCount={waitingAheadCount}
        queueTokens={queueTokens}
        counters={counters}
        departments={departments}
        reports={patientReports}
        language={language}
      />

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
        <div className="fixed inset-0 z-[60] bg-[#102A43]/[0.16] flex items-center justify-center p-4">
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
      </div>
    </div>
  );
};
