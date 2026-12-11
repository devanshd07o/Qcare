import React from 'react';
import {
  MapPin,
  CheckCircle2,
  Check,
  AlertCircle,
  FileText,
  Compass,
  Stethoscope,
  Users,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  Patient,
  QueueRoutingPlan,
  RouteStep,
  QueueToken,
  Counter,
  Department,
  DiagnosticTest,
} from '../../types';
import {
  calculateDepartmentCurrentWait,
  calculateOptimalQueueRoute,
  formatWaitRange,
} from '../../engine/queueRouter';
import { useHospitalStore } from '../../store/useHospitalStore';
import { Badge, BadgeVariant } from '../ui/badge';
import { ProgressBar, ProgressVariant } from '../ui/progress-bar';

interface ClinicalBoardingPassProps {
  patient: Patient;
  routingPlan: QueueRoutingPlan;
  upNextStep?: RouteStep;
  upNextToken?: QueueToken;
  calledToken?: QueueToken;
  inProgressToken?: QueueToken;
  allCompleted: boolean;
  activeCounter?: Counter;
  activeDept?: Department;
  waitingAheadCount: number;
  bloodLabWaitingCount?: number;
  lastUpdatedLabel?: string;
  language?: 'en' | 'hi';
  tests?: DiagnosticTest[];
  departments?: Department[];
  counters?: Counter[];
  queueTokens?: QueueToken[];
  selectedManualTestId?: string | null;
  onSelectManualTest?: (testId: string | null) => void;
  onViewReports?: (testId?: string) => void;
  onOpenUploadReport?: (testId?: string, testName?: string) => void;
  onOpenRadar?: () => void;
  onPrintSlip?: () => void;
  hideProfileStrip?: boolean;
}

function getQueueLoadMeta(
  waitingCount: number,
  isClosed: boolean,
  hi: boolean
): {
  label: string;
  badgeVariant: BadgeVariant;
  progressVariant: ProgressVariant;
  loadValue: number;
} {
  if (isClosed) {
    return {
      label: hi ? 'काउंटर बंद' : 'Closed',
      badgeVariant: 'error',
      progressVariant: 'warning',
      loadValue: 100,
    };
  }
  if (waitingCount === 0) {
    return {
      label: hi ? 'कोई भीड़ नहीं · तुरंत बारी' : 'No line · Immediate',
      badgeVariant: 'success',
      progressVariant: 'success',
      loadValue: 8,
    };
  }
  if (waitingCount <= 2) {
    return {
      label: hi ? 'हल्की कतार' : 'Short line',
      badgeVariant: 'default',
      progressVariant: 'default',
      loadValue: Math.min(45, waitingCount * 18),
    };
  }
  return {
    label: hi ? 'व्यस्त कतार' : 'Busy queue',
    badgeVariant: 'warning',
    progressVariant: 'warning',
    loadValue: Math.min(100, 35 + waitingCount * 12),
  };
}

export const ClinicalBoardingPass: React.FC<ClinicalBoardingPassProps> = ({
  patient,
  routingPlan,
  upNextStep,
  upNextToken,
  calledToken,
  inProgressToken,
  allCompleted,
  activeDept,
  waitingAheadCount,
  lastUpdatedLabel,
  language = 'en',
  tests,
  departments,
  counters,
  queueTokens,
  selectedManualTestId,
  onSelectManualTest,
  onViewReports,
  onOpenUploadReport,
  onOpenRadar,
}) => {
  const { clinicalReports, currentHospital } = useHospitalStore();
  const hi = language === 'hi';
  const doctorName = patient.prescribedDoctorName || currentHospital.doctorName || (hi ? 'डॉक्टर' : 'Attending Doctor');
  const doctorRoom = patient.prescribedDoctorRoom || currentHospital.doctorRoom || 'Consultation Room';
  const isDischarged = patient.status === 'discharged' || patient.doctorReviewStatus === 'completed';

  const [internalManualTestId, setInternalManualTestId] = React.useState<string | null>(null);
  const activeManualTestId = selectedManualTestId !== undefined ? selectedManualTestId : internalManualTestId;

  const handleSelectManual = (testId: string | null) => {
    if (onSelectManualTest) {
      onSelectManualTest(testId);
    } else {
      setInternalManualTestId(testId);
    }
  };

  // Compute unconstrained fastest recommendation so we know when user manually chose a slower room
  const autoFastestPlan = React.useMemo(() => {
    if (!tests || !departments || !counters || !queueTokens) return null;
    return calculateOptimalQueueRoute(
      { ...patient, currentLockedDestinationTestId: undefined },
      tests,
      departments,
      queueTokens,
      counters
    );
  }, [patient, tests, departments, counters, queueTokens]);

  const isLocalManualActive =
    !!activeManualTestId && !patient.completedTests.includes(activeManualTestId);
  const manualSelectedStep = isLocalManualActive
    ? routingPlan.smartRouteSteps.find(s => s.testId === activeManualTestId)
    : undefined;

  const effectiveStep = manualSelectedStep || upNextStep;
  const effectiveTest = tests?.find(t => t.id === effectiveStep?.testId);
  const effectiveDept =
    departments?.find(d => d.id === (effectiveStep?.departmentId || effectiveTest?.departmentId)) || activeDept;

  // True if current #1 room differs from the unconstrained shortest-queue recommendation
  const isManualOverride = Boolean(
    effectiveStep &&
      !allCompleted &&
      !isDischarged &&
      (isLocalManualActive ||
        (patient.currentLockedDestinationTestId &&
          autoFastestPlan?.recommendedNextTestId &&
          effectiveStep.testId !== autoFastestPlan.recommendedNextTestId))
  );

  // Unified live queue calculation straight from QCare's core router (single source of truth)
  const effectiveWaitStats =
    effectiveDept?.id && queueTokens && counters
      ? calculateDepartmentCurrentWait(effectiveDept.id, queueTokens, counters, patient.id, departments)
      : {
          waitMinutes: waitingAheadCount === 0 ? 0 : waitingAheadCount * 6,
          waitingCount: waitingAheadCount,
          activeCountersCount: 1,
          avgService: 6,
          isClosed:
            effectiveDept?.availabilityStatus === 'unavailable' ||
            (effectiveDept?.activeMachines !== undefined && effectiveDept.activeMachines <= 0),
        };

  const calculatedPatientsAhead = effectiveWaitStats.waitingCount;
  const isDeptClosed = effectiveWaitStats.isClosed;
  const calculatedWaitMinutes = effectiveWaitStats.waitMinutes;
  const effectiveWaitRange = isDeptClosed
    ? hi
      ? 'अस्थायी रूप से बंद'
      : 'Closed right now'
    : formatWaitRange(calculatedWaitMinutes);

  const unavailablePrescriptions = patient.prescribedTests
    .filter(tId => !patient.completedTests.includes(tId))
    .map(tId => {
      const test = tests?.find(t => t.id === tId);
      const dept = departments?.find(d => d.id === test?.departmentId);
      const isUnavailable =
        dept?.availabilityStatus === 'unavailable' ||
        (dept?.activeMachines !== undefined && dept.activeMachines <= 0);
      return isUnavailable ? { test, dept } : null;
    })
    .filter(Boolean) as { test?: DiagnosticTest; dept?: Department }[];

  const remainingSteps = routingPlan.smartRouteSteps.filter(
    s => !patient.completedTests.includes(s.testId)
  );
  const completedSteps = routingPlan.smartRouteSteps.filter(
    s => patient.completedTests.includes(s.testId)
  );
  const extraPendingSteps = remainingSteps.filter(s => s.testId !== effectiveStep?.testId);

  const activeTokenObj =
    calledToken ||
    inProgressToken ||
    (effectiveStep ? queueTokens?.find(t => t.patientId === patient.id && t.testId === effectiveStep.testId) : undefined) ||
    upNextToken;
  const activeTokenNumber = isDischarged
    ? `${patient.opdTokenNumber || 'OPD'}`
    : activeTokenObj?.tokenNumber || patient.opdTokenNumber || 'OPD';

  const patientReports = clinicalReports.filter(
    r => r.patientId === patient.id || r.patientUhid.toUpperCase() === patient.uhid.toUpperCase()
  );

  // Format clear test label so no test name is ever confused for a person's name
  const formatTestTitle = (name: string, testId?: string) => {
    const code = tests?.find(t => t.id === testId)?.code;
    const base = /test/i.test(name) ? name : `${name} Test`;
    return code && !base.toUpperCase().includes(code.toUpperCase()) ? `${base} (${code})` : base;
  };

  // Hero Directive: Lead with the literal DOOR NUMBER / PLACE TO WALK, followed by clear purpose
  let badgeLabel = hi ? 'अगला कदम · सुझाया गया' : 'NEXT STEP · RECOMMENDED';
  let badgeToneClass = 'bg-[var(--accent-primary)] text-white';
  let mainActionHeading = '';
  let plainPurposeLine = '';
  let floorLocationLine = '';

  if (isDischarged) {
    badgeLabel = hi ? 'यात्रा पूर्ण' : 'VISIT COMPLETE';
    badgeToneClass = 'bg-[var(--status-success)] text-white';
    mainActionHeading = hi ? 'आज की सभी जांच व परामर्श पूर्ण' : 'All Checkups Completed';
    plainPurposeLine = hi
      ? `${doctorName} ने परामर्श पूरा कर दिया है।`
      : `Doctor visit with ${doctorName} is finished. View Medicines & Reports in the menu.`;
    floorLocationLine = `${currentHospital.shortName} · ${doctorRoom}`;
  } else if (calledToken) {
    const room = activeDept?.location.room || 'Counter';
    const testLabel = formatTestTitle(
      calledToken.testName || effectiveStep?.testName || 'Diagnostic Test',
      calledToken.testId
    );
    badgeLabel = hi ? 'आपकी बारी आ गई है' : 'YOUR TURN NOW';
    badgeToneClass = 'bg-[var(--status-warning)] text-white';
    mainActionHeading = hi ? `तुरंत ${room} में जाएं` : `Go Inside ${room} Now`;
    plainPurposeLine = hi ? `जांच: ${testLabel}` : `For: ${testLabel}`;
    floorLocationLine = [currentHospital.shortName, activeDept?.location.floor, activeDept?.location.wing, room]
      .filter(Boolean)
      .join(' · ');
  } else if (inProgressToken) {
    const room = activeDept?.location.room || 'Test Room';
    const testLabel = formatTestTitle(inProgressToken.testName || effectiveStep?.testName || 'Test', inProgressToken.testId);
    badgeLabel = hi ? 'जांच चल रही है' : 'TEST UNDERWAY';
    badgeToneClass = 'bg-[var(--sidebar-bg)] text-white';
    mainActionHeading = hi ? `${room} के अंदर जांच जारी` : `Currently Inside ${room}`;
    plainPurposeLine = hi ? `जांच: ${testLabel}` : `For: ${testLabel}`;
    floorLocationLine = [currentHospital.shortName, activeDept?.location.floor, activeDept?.location.wing, room]
      .filter(Boolean)
      .join(' · ');
  } else if (allCompleted) {
    badgeLabel = hi ? 'सभी जांचें पूरी · डॉक्टर से मिलें' : 'NEXT · SEE DOCTOR';
    badgeToneClass = 'bg-[var(--status-success)] text-white';
    mainActionHeading = hi ? `${doctorRoom} में वापस जाएं` : `Go to ${doctorRoom}`;
    plainPurposeLine = hi
      ? `सभी जांचें पूरी हो गई हैं — अब ${doctorName} से मिलें।`
      : `Return to ${doctorName} with your completed reports`;
    floorLocationLine = `${currentHospital.shortName} · ${doctorRoom}`;
  } else if (patient.prescribedTests.length === 0) {
    badgeLabel = hi ? 'पहला कदम · डॉक्टर से मिलें' : 'NEXT · SEE DOCTOR';
    badgeToneClass = 'bg-[var(--sidebar-bg)] text-white';
    mainActionHeading = hi ? `${doctorRoom} में जाएं` : `Go to ${doctorRoom}`;
    plainPurposeLine = hi
      ? `${doctorName} से जांच व परामर्श के लिए मिलें।`
      : `Meet ${doctorName} for consultation`;
    floorLocationLine = `${currentHospital.shortName} · ${doctorRoom}`;
  } else if (effectiveStep) {
    const testLabel = formatTestTitle(effectiveStep.testName, effectiveStep.testId);
    badgeLabel = isManualOverride
      ? hi
        ? 'चुना गया कमरा'
        : 'SELECTED'
      : hi
        ? 'अगला कदम'
        : 'NEXT STEP';
    badgeToneClass = isManualOverride ? 'bg-[var(--sidebar-bg)] text-white' : 'bg-[var(--accent-primary)] text-white';
    mainActionHeading = hi ? `${effectiveStep.location.room} में जाएं` : `Go to ${effectiveStep.location.room}`;
    plainPurposeLine = hi ? `जांच: ${testLabel}` : `For: ${testLabel}`;
    floorLocationLine = [
      currentHospital.shortName,
      effectiveStep.location.floor,
      effectiveStep.location.wing,
      effectiveStep.location.room,
    ]
      .filter(Boolean)
      .join(' · ');
  } else {
    badgeLabel = 'STANDBY';
    badgeToneClass = 'bg-[var(--text-secondary)] text-white';
    mainActionHeading = 'Check at Reception Desk';
    plainPurposeLine = `Consultation with ${doctorName}`;
    floorLocationLine = currentHospital.shortName;
  }

  const syncStamp = lastUpdatedLabel || routingPlan.calculatedAt || 'Live';
  const heroQueueMeta = getQueueLoadMeta(calculatedPatientsAhead, Boolean(isDeptClosed), hi);
  const showActiveQueueTelemetry =
    Boolean(effectiveStep) && !allCompleted && !isDischarged && patient.prescribedTests.length > 0;

  const peopleAheadSentence =
    calculatedPatientsAhead === 0
      ? hi
        ? '0 मरीज कतार में'
        : '0 patients in line'
      : calculatedPatientsAhead === 1
        ? hi
          ? '1 मरीज कतार में'
          : '1 patient in line'
        : hi
          ? `${calculatedPatientsAhead} मरीज कतार में`
          : `${calculatedPatientsAhead} patients in line`;

  const fastestOtherStep =
    isManualOverride && autoFastestPlan?.recommendedNextTestId
      ? routingPlan.smartRouteSteps.find(s => s.testId === autoFastestPlan.recommendedNextTestId)
      : undefined;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Urgent Priority Banner */}
      {patient.doctorPriority === 'urgent' && (
        <div className="p-4 rounded-[10px] bg-[var(--danger-bg)] border border-[var(--danger-border)]/30 text-[var(--danger)] flex items-start gap-3 text-xs leading-[1.5]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="max-w-prose">
            <strong>{hi ? 'प्राथमिकता जांच:' : 'Priority Visit:'}</strong>{' '}
            {hi
              ? 'काउंटर पर आपको सामान्य कतार से पहले बुलाया जाएगा।'
              : 'Diagnostic counters will call you ahead of regular wait queues.'}
          </div>
        </div>
      )}

      {/* Closed Counter Warning */}
      {unavailablePrescriptions.length > 0 && (
        <div className="p-4 rounded-[10px] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning)] flex items-start gap-3 text-xs leading-[1.5]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="max-w-prose">
            <strong>{unavailablePrescriptions.map(u => u.dept?.name || u.test?.name).join(', ')}</strong>{' '}
            {hi
              ? 'अभी बंद है। हमने आपका अगला कमरा अपने आप बदल दिया है।'
              : 'is currently closed. We updated your next room automatically.'}
          </div>
        </div>
      )}

      {/* 1. HERO ACTION CARD: Room First + Live Queue Telemetry + Recommendation Reason */}
      <section
        aria-label="Current destination and live queue status"
        className="bg-[var(--bg-surface)] rounded-[10px] border border-[var(--border-default)] border-l-4 border-l-[var(--accent-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.05)] p-4 sm:p-6 space-y-3 sm:space-y-4"
      >
        {/* Top Metadata Row: Fits cleanly on ONE single horizontal line on 320px–1440px screens */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-[6px] text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.04em] leading-[1.2] whitespace-nowrap shrink-0 ${badgeToneClass}`}
            >
              {badgeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] tabular-nums whitespace-nowrap min-w-0 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-success)] shrink-0" />
              <span className="min-[360px]:hidden">{syncStamp}</span>
              <span className="hidden min-[360px]:inline sm:hidden">{hi ? syncStamp : `Live · ${syncStamp}`}</span>
              <span className="hidden sm:inline">{hi ? `लाइव · ${syncStamp}` : `Live · Updated ${syncStamp}`}</span>
            </span>
          </div>

          <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-[6px] text-[11px] sm:text-xs font-semibold bg-[var(--bg-surface-subtle)] text-[var(--sidebar-bg)] border border-[var(--border-subtle)] tabular-nums whitespace-nowrap shrink-0">
            <span className="hidden min-[360px]:inline">Token </span>#{activeTokenNumber}
          </span>
        </div>

        {/* Crystal-Clear Door Directive */}
        <div className="space-y-1">
          <h2 className="text-[22px] sm:text-[26px] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.2] text-balance">
            {mainActionHeading}
          </h2>
          <p className="text-[14px] sm:text-[15px] font-semibold text-[var(--accent-primary)] leading-[1.4]">
            {plainPurposeLine}
          </p>
        </div>

        {/* Location + Live Queue Radar Box (Flat Inset — Zero Card-in-Card Shadow Slop) */}
        <div className="rounded-[8px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[var(--text-primary)]">
            <MapPin className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" strokeWidth={1.75} />
            <span className="font-medium leading-[1.45]">{floorLocationLine}</span>
          </div>

          {showActiveQueueTelemetry && effectiveStep ? (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span>{hi ? 'अभी लाइन में मरीज' : 'Waiting ahead in line'}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] font-bold text-[var(--text-primary)] tabular-nums">
                      {peopleAheadSentence}
                    </span>
                    <Badge variant={heroQueueMeta.badgeVariant}>{heroQueueMeta.label}</Badge>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span>{hi ? 'अनुमानित समय' : 'Estimated wait'}</span>
                  </div>
                  <div className="text-[15px] font-bold text-[var(--text-primary)] tabular-nums">
                    {calledToken
                      ? hi
                        ? 'अभी अंदर जाएं'
                        : 'Enter room immediately'
                      : inProgressToken
                        ? hi
                          ? 'जांच जारी'
                          : 'Test in progress'
                        : effectiveWaitRange}
                  </div>
                </div>
              </div>

              <ProgressBar
                value={heroQueueMeta.loadValue}
                variant={heroQueueMeta.progressVariant}
                aria-label="Live queue crowd meter"
              />

              <div className="flex items-start justify-between gap-3 flex-wrap text-xs text-[var(--text-secondary)] leading-[1.5]">
                <div className="flex items-start gap-1.5 max-w-prose">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-[var(--text-primary)]">
                      {isManualOverride
                        ? hi
                          ? 'आपकी पसंद:'
                          : 'Your choice:'
                        : hi
                          ? 'यह लैब पहले क्यों:'
                          : 'Why recommended first:'}
                    </strong>{' '}
                    {isManualOverride
                      ? fastestOtherStep
                        ? hi
                          ? `${fastestOtherStep.testName} में अभी और कम इंतजार है, लेकिन आपने यह कमरा चुना है।`
                          : `You chose this lab manually (${fastestOtherStep.testName} currently has a shorter wait).`
                        : hi
                          ? 'आपने यह कमरा मैन्युअल चुना है।'
                          : 'You manually switched to this room.'
                      : effectiveStep.reasonForSequence || routingPlan.recommendationReason}
                  </span>
                </div>

                {isManualOverride && (
                  <button
                    type="button"
                    onClick={() => handleSelectManual(null)}
                    className="min-h-[36px] px-3 py-1 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-primary)] shrink-0 transition-colors duration-150 cursor-pointer"
                  >
                    {hi ? 'सबसे खाली लैब चुनें' : 'Use fastest room instead'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="pt-2.5 border-t border-[var(--border-subtle)] text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] leading-[1.5]">
              {isDischarged
                ? hi
                  ? 'पूर्ण — रिपोर्ट और दवाइयाँ मेनू में उपलब्ध हैं।'
                  : 'Visit complete — view Medicines & Lab Reports in the menu.'
                : allCompleted
                  ? hi
                    ? 'आपकी सभी रिपोर्ट तैयार हैं। अब डॉक्टर से मिलें।'
                    : 'All test reports ready for doctor review.'
                  : hi
                    ? `टोकन #${patient.opdTokenNumber || 'OPD'} · परामर्श कक्ष के पास प्रतीक्षा करें।`
                    : `Wait near ${doctorRoom} with your Token #${patient.opdTokenNumber || 'OPD'}.`}
            </div>
          )}
        </div>

        {/* Ergonomic Actions Row (>=44px mobile touch targets) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          {onOpenRadar && (
            <button
              type="button"
              onClick={onOpenRadar}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Compass className="w-4 h-4" strokeWidth={1.75} />
              <span>{hi ? 'मैप पर कमरा देखें' : 'Show on Hospital Map'}</span>
            </button>
          )}

          {effectiveStep && !allCompleted && !isDischarged && onOpenUploadReport && (
            <button
              type="button"
              onClick={() => onOpenUploadReport(effectiveStep.testId, effectiveStep.testName)}
              className="min-h-[44px] px-3 py-2 rounded-[8px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] underline underline-offset-4 transition-colors duration-150 cursor-pointer"
            >
              {hi ? 'बाहर से रिपोर्ट है? यहाँ डालें' : 'Already have this report? Upload'}
            </button>
          )}
        </div>
      </section>

      {/* 2. ALL LABS LIVE QUEUE & CHECKLIST (Patient compares waiting count at EVERY prescribed lab) */}
      {(routingPlan.smartRouteSteps.length > 0 || !isDischarged) && (
        <section
          aria-label="Live queue status across all prescribed labs"
          className="bg-[var(--bg-surface)] rounded-[10px] border border-[var(--border-default)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-[1.3]">
                {hi ? 'सभी लैब की लाइव कतार और आपके कदम' : 'All Labs Live Queue & Your Steps'}
              </h3>
              {remainingSteps.length > 1 && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-[1.4]">
                  {hi
                    ? 'कम भीड़ वाली लैब सबसे ऊपर रखी गई है — आप चाहें तो दूसरी लैब चुन सकते हैं।'
                    : 'Ordered by shortest live queue & prep rules — switch any pending room below.'}
                </p>
              )}
            </div>
            {routingPlan.smartRouteSteps.length > 0 && (
              <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                {completedSteps.length} of {routingPlan.smartRouteSteps.length} {hi ? 'पूर्ण' : 'tests done'}
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {/* Step 1: Active Destination */}
            {effectiveStep && !allCompleted && !isDischarged && (
              <div className="p-4 sm:px-5 bg-[var(--accent-subtle)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-full bg-[var(--accent-primary)] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    1
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[var(--text-primary)] leading-[1.35]">
                        {formatTestTitle(effectiveStep.testName, effectiveStep.testId)}
                      </span>
                      <Badge variant={heroQueueMeta.badgeVariant} className="tabular-nums">
                        {calculatedPatientsAhead === 0
                          ? hi
                            ? '0 कतार में'
                            : '0 waiting'
                          : hi
                            ? `${calculatedPatientsAhead} कतार में`
                            : `${calculatedPatientsAhead} waiting`}
                      </Badge>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] tabular-nums leading-[1.4]">
                      {effectiveStep.location.room} · {effectiveStep.location.floor} · Token #{activeTokenNumber} ·{' '}
                      <span className="font-medium text-[var(--text-primary)]">{effectiveWaitRange}</span>
                    </div>
                  </div>
                </div>

                <span className="self-start sm:self-center px-2.5 py-1 rounded-[6px] text-[11px] font-semibold bg-[var(--accent-primary)] text-white shrink-0">
                  {isManualOverride ? (hi ? 'चुना गया' : 'Selected') : hi ? 'अभी जाएं' : 'Go now'}
                </span>
              </div>
            )}

            {/* Extra Pending Labs — Every Room Shows Exact Waiting Patient Count & Wait Estimate */}
            {extraPendingSteps.map((step, idx) => {
              const tok = queueTokens?.find(
                t => t.patientId === patient.id && t.testId === step.testId && t.status !== 'cancelled'
              );
              const stepWaitStats =
                queueTokens && counters
                  ? calculateDepartmentCurrentWait(step.departmentId, queueTokens, counters, patient.id, departments)
                  : {
                      waitMinutes: step.estimatedWaitMinutes,
                      waitingCount: 0,
                      activeCountersCount: 1,
                      avgService: 6,
                      isClosed: false,
                    };
              const stepQueueMeta = getQueueLoadMeta(stepWaitStats.waitingCount, stepWaitStats.isClosed, hi);
              const stepWaitText = stepWaitStats.isClosed
                ? hi
                  ? 'बंद'
                  : 'Closed'
                : formatWaitRange(stepWaitStats.waitMinutes);

              return (
                <div
                  key={step.testId}
                  className="p-4 sm:px-5 bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="w-6 h-6 rounded-full bg-[var(--bg-surface-subtle)] border border-[var(--border-input)] text-[var(--text-secondary)] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 2}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[var(--text-primary)] leading-[1.35]">
                          {formatTestTitle(step.testName, step.testId)}
                        </span>
                        <Badge variant={stepQueueMeta.badgeVariant} className="tabular-nums">
                          {stepWaitStats.waitingCount === 0
                            ? hi
                              ? '0 कतार में'
                              : '0 waiting'
                            : hi
                              ? `${stepWaitStats.waitingCount} कतार में`
                              : `${stepWaitStats.waitingCount} waiting`}
                        </Badge>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] tabular-nums leading-[1.4]">
                        {step.location.room} · {step.location.floor}
                        {tok?.tokenNumber ? ` · Token #${tok.tokenNumber}` : ''} · {stepWaitText}
                      </div>
                      <div className="max-w-[240px]">
                        <ProgressBar value={stepQueueMeta.loadValue} variant={stepQueueMeta.progressVariant} />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectManual(step.testId)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-[8px] border border-[var(--border-default)] hover:border-[var(--accent-primary)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] shrink-0 self-start sm:self-center transition-colors duration-150 cursor-pointer"
                  >
                    {hi ? 'पहले यहाँ जाएं' : 'Go here next'}
                  </button>
                </div>
              );
            })}

            {/* Final Step: Doctor Review */}
            {!isDischarged && (
              <div className="p-4 sm:px-5 bg-[var(--bg-surface)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      allCompleted
                        ? 'bg-[var(--status-success)] text-white'
                        : 'bg-[var(--bg-surface-subtle)] border border-[var(--border-input)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                      {hi ? `${doctorName} से मिलें` : `See ${doctorName}`}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {doctorRoom} · {allCompleted ? (hi ? 'रिपोर्ट तैयार' : 'Ready now') : hi ? 'जांच के बाद' : 'After tests finish'}
                    </div>
                  </div>
                </div>
                <Badge variant={allCompleted ? 'success' : 'neutral'}>
                  {allCompleted ? (hi ? 'तैयार' : 'Ready') : hi ? 'अंतिम' : 'Last'}
                </Badge>
              </div>
            )}

            {/* Completed Steps Quietly at Bottom */}
            {completedSteps.map(step => {
              const hasReport = patientReports.some(r => r.testId === step.testId);
              return (
                <div
                  key={step.testId}
                  className="p-4 sm:px-5 bg-[var(--bg-surface-subtle)]/70 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success)] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-[var(--text-secondary)] truncate">
                        {formatTestTitle(step.testName, step.testId)}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {hi ? 'पूर्ण' : 'Completed'} · {step.location.room}
                      </div>
                    </div>
                  </div>

                  {hasReport && onViewReports ? (
                    <button
                      type="button"
                      onClick={() => onViewReports(step.testId)}
                      className="min-h-[36px] px-3 py-1 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-primary)] inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{hi ? 'रिपोर्ट' : 'Report'}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-success)] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{hi ? 'पूर्ण' : 'Done'}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
