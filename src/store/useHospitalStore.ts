import { useSyncExternalStore, useMemo } from 'react';
import {
  Hospital,
  Department,
  DiagnosticTest,
  Counter,
  Patient,
  QueueToken,
  ClinicalReport,
  CurrentUser,
  UserRole,
  Language,
  ClinicalMetric,
  DoctorPortalView,
  DoctorPriority,
  Prescription,
  PharmacyDispenseRecord,
  MedicationItem,
  IssueMedicationInput,
  UpdatePatientVisitPayload,
  QueueRoutingPlan,
  ArchivedVisitRecord
} from '../types';
import {
  DEFAULT_HOSPITAL,
  REGISTERED_HOSPITALS,
  findHospitalByQuery,
  INITIAL_DEPARTMENTS,
  INITIAL_TESTS,
  INITIAL_COUNTERS,
  DEMO_SCENARIO_PATIENT,
  DEMO_SCENARIO_PATIENTS_LIST,
  DEMO_SCENARIO_TOKENS,
  createCanonicalDemoDataset,
  getDepartmentsForHospital,
  getCountersForHospital
} from '../data/mockHospitalData';
import { calculateOptimalQueueRoute } from '../engine/queueRouter';
import { hospitalAudio } from '../engine/chimeAudio';
import { sanitizeString, validatePatientName, validatePatientAge, validatePatientPhone, evaluateMetricFlag } from '../engine/sanitizer';
import { clearTokens } from '../api/client';
import {
  hasPendingSync,
  syncDischargePatient,
  syncExternalPatientReport,
  syncLabReportCreate,
  syncNewPatientCheckup,
  syncPatientRegister,
  syncPharmacyDispense,
  syncPrescriptionCreate,
  syncPublicNextTest,
  syncTokenStatus,
  syncVerifyReport,
  syncVisitUpdate,
} from '../api/syncBridge';

export interface NavigationHistoryEntry {
  role: UserRole;
  selectedPatientId: string | null;
  currentUser: CurrentUser | null;
  activeBayDepartmentId?: string;
  viewTitle?: string;
}

interface HospitalStoreState {
  currentHospital: Hospital;
  departments: Department[];
  tests: DiagnosticTest[];
  counters: Counter[];
  patients: Patient[];
  queueTokens: QueueToken[];
  clinicalReports: ClinicalReport[];
  prescriptions: Prescription[];
  dispenseRecords: PharmacyDispenseRecord[];
  archivedVisits: ArchivedVisitRecord[];
  stateVersion: number;
  updatedAtMs: number;
  lastQueueSyncAt?: string;
  currentUser: CurrentUser | null;
  activeRole: UserRole;
  doctorView: DoctorPortalView;
  doctorSidebarExpanded: boolean;
  mobileSidebarOpen: boolean;
  mobileSidebarBadgeCount: number;
  activeLanguage: Language;
  selectedPatientId: string | null;
  activeBayDepartmentId: string;
  navigationHistory: NavigationHistoryEntry[];
  callingAlert: {
    tokenNumber: string;
    patientId?: string;
    patientName: string;
    roomNo: string;
    counterName: string;
  } | null;
  toastNotification: string | null;
  prefilledWalkinData: {
    name: string;
    age: string;
    gender: 'Male' | 'Female' | 'Other';
    contact: string;
    chiefComplaint: string;
    testIds?: string[];
  } | null;
  isSearchModalOpen: boolean;
}

const STORAGE_KEY = 'qcare_v2_app_store_state';
const SESSION_KEY = 'qcare_auth_session';
const DOCTOR_UI_KEY = 'qcare_doctor_tab_nav';
const VALID_DOCTOR_VIEWS: readonly DoctorPortalView[] = [
  'dashboard',
  'walkin',
  'queue',
  'reports',
  'records'
];

function isValidDoctorView(value: unknown): value is DoctorPortalView {
  return typeof value === 'string' && (VALID_DOCTOR_VIEWS as readonly string[]).includes(value);
}

function persistDoctorTabNav(
  doctorView: DoctorPortalView,
  doctorSidebarExpanded: boolean,
  selectedPatientId: string | null
) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      DOCTOR_UI_KEY,
      JSON.stringify({ doctorView, doctorSidebarExpanded, selectedPatientId })
    );
  } catch {
    // Ignore storage quota errors
  }
}

// Initial default state (ZERO FAKE DATA, ZERO PRE-SEEDED DOCTORS/PATIENTS)
let state: HospitalStoreState = {
  currentHospital: DEFAULT_HOSPITAL,
  departments: INITIAL_DEPARTMENTS,
  tests: INITIAL_TESTS,
  counters: INITIAL_COUNTERS,
  patients: [],
  queueTokens: [],
  clinicalReports: [],
  prescriptions: [],
  dispenseRecords: [],
  archivedVisits: [],
  stateVersion: 0,
  updatedAtMs: 0,
  currentUser: null,
  activeRole: 'doctor',
  doctorView: 'dashboard',
  doctorSidebarExpanded: false,
  mobileSidebarOpen: false,
  mobileSidebarBadgeCount: 0,
  activeLanguage: 'en',
  selectedPatientId: null,
  activeBayDepartmentId: 'dept-pathology',
  navigationHistory: [],
  callingAlert: null,
  toastNotification: null,
  prefilledWalkinData: null,
  isSearchModalOpen: false
};

// Hydrate auth session & persistent store from localStorage + per-tab sessionStorage on startup / refresh
if (typeof window !== 'undefined') {
  try {
    const legacySession = localStorage.getItem(SESSION_KEY);
    const savedSessionStr = sessionStorage.getItem(SESSION_KEY) ?? legacySession;
    if (legacySession && savedSessionStr) {
      sessionStorage.setItem(SESSION_KEY, savedSessionStr);
      localStorage.removeItem(SESSION_KEY);
    }
    const savedStateStr = localStorage.getItem(STORAGE_KEY);
    const savedTabNavStr = sessionStorage.getItem(DOCTOR_UI_KEY);

    let hydratedUser: CurrentUser | null = null;
    let hydratedHosp = DEFAULT_HOSPITAL;
    let hydratedRole: UserRole = 'doctor';
    let hydratedBay = state.activeBayDepartmentId;
    let hydratedLanguage: Language | undefined;
    let hydratedPatientId: string | null = null;
    let hydratedDoctorView: DoctorPortalView | null = null;
    let hydratedSidebarExpanded: boolean | null = null;

    if (savedSessionStr) {
      const sess = JSON.parse(savedSessionStr);
      if (sess && sess.currentUser) {
        hydratedUser = sess.currentUser;
        hydratedHosp = sess.currentHospital || DEFAULT_HOSPITAL;
        hydratedBay = sess.activeBayDepartmentId || sess.currentUser.assignedBayDepartmentId || hydratedBay;
        hydratedLanguage = sess.activeLanguage;
        hydratedRole = sess.activeRole || 'doctor';
        hydratedPatientId = sess.selectedPatientId || null;
        if (isValidDoctorView(sess.doctorView)) {
          hydratedDoctorView = sess.doctorView;
        }
        if (typeof sess.doctorSidebarExpanded === 'boolean') {
          hydratedSidebarExpanded = sess.doctorSidebarExpanded;
        }
      }
    }

    if (savedTabNavStr && hydratedRole === 'doctor') {
      try {
        const tabNav = JSON.parse(savedTabNavStr);
        if (isValidDoctorView(tabNav?.doctorView)) {
          hydratedDoctorView = tabNav.doctorView;
        }
        if (typeof tabNav?.doctorSidebarExpanded === 'boolean') {
          hydratedSidebarExpanded = tabNav.doctorSidebarExpanded;
        }
        if (typeof tabNav?.selectedPatientId === 'string' || tabNav?.selectedPatientId === null) {
          if (tabNav.selectedPatientId) {
            hydratedPatientId = tabNav.selectedPatientId;
          }
        }
      } catch {
        // Ignore corrupt tab navigation JSON
      }
    }

    if (savedStateStr) {
      const parsed = JSON.parse(savedStateStr);
      const effectiveHosp = hydratedHosp || parsed.currentHospital || DEFAULT_HOSPITAL;
      const resolvedDoctorView =
        hydratedDoctorView ||
        (isValidDoctorView(parsed.doctorView) ? parsed.doctorView : 'dashboard');
      const resolvedSidebarExpanded =
        hydratedSidebarExpanded ??
        (typeof parsed.doctorSidebarExpanded === 'boolean' ? parsed.doctorSidebarExpanded : false);

      state = {
        ...state,
        ...parsed,
        patients: Array.isArray(parsed.patients) ? parsed.patients : [],
        queueTokens: Array.isArray(parsed.queueTokens) ? parsed.queueTokens : [],
        clinicalReports: Array.isArray(parsed.clinicalReports) ? parsed.clinicalReports : [],
        prescriptions: Array.isArray(parsed.prescriptions) ? parsed.prescriptions : [],
        dispenseRecords: Array.isArray(parsed.dispenseRecords) ? parsed.dispenseRecords : [],
        archivedVisits: Array.isArray(parsed.archivedVisits) ? parsed.archivedVisits : [],
        navigationHistory: Array.isArray(parsed.navigationHistory) ? parsed.navigationHistory : [],
        stateVersion: typeof parsed.stateVersion === 'number' ? parsed.stateVersion : 0,
        updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : 0,
        currentUser: hydratedUser || null,
        currentHospital: effectiveHosp,
        activeBayDepartmentId: hydratedBay,
        activeLanguage: hydratedLanguage || state.activeLanguage,
        activeRole: hydratedUser ? hydratedRole : 'doctor',
        doctorView: resolvedDoctorView,
        doctorSidebarExpanded: resolvedSidebarExpanded,
        selectedPatientId: hydratedPatientId || parsed.selectedPatientId || null,
        departments: getDepartmentsForHospital(effectiveHosp.code || effectiveHosp.id),
        tests: INITIAL_TESTS,
        counters: getCountersForHospital(effectiveHosp.code || effectiveHosp.id),
        callingAlert: null,
        toastNotification: null
      };
    } else {
      const effectiveHosp = hydratedHosp || DEFAULT_HOSPITAL;
      const isVitest = Boolean((import.meta as any).vitest) || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent));
      const shouldSeedDefaultHospital =
        !isVitest &&
        (effectiveHosp.id === DEFAULT_HOSPITAL.id ||
          effectiveHosp.code.toUpperCase() === DEFAULT_HOSPITAL.code.toUpperCase());
      const initialDemo = shouldSeedDefaultHospital
        ? createCanonicalDemoDataset(DEFAULT_HOSPITAL, hydratedUser)
        : null;
      state = {
        ...state,
        ...(initialDemo ? {
          patients: initialDemo.patients.map(p => ({ ...p, hospitalId: DEFAULT_HOSPITAL.id, hospitalCode: DEFAULT_HOSPITAL.code })),
          queueTokens: initialDemo.queueTokens.map(t => ({ ...t, hospitalId: DEFAULT_HOSPITAL.id, hospitalCode: DEFAULT_HOSPITAL.code })),
          clinicalReports: initialDemo.clinicalReports.map(r => ({ ...r, hospitalId: DEFAULT_HOSPITAL.id, hospitalCode: DEFAULT_HOSPITAL.code })),
          prescriptions: initialDemo.prescriptions.map(rx => ({ ...rx, hospitalId: DEFAULT_HOSPITAL.id, hospitalCode: DEFAULT_HOSPITAL.code })),
        } : {}),
        ...(hydratedUser ? {
          currentUser: hydratedUser,
          activeRole: hydratedRole,
          doctorView: hydratedDoctorView || 'dashboard',
          doctorSidebarExpanded: hydratedSidebarExpanded ?? false,
          selectedPatientId: hydratedPatientId,
        } : {}),
        currentHospital: effectiveHosp,
        activeBayDepartmentId: hydratedBay,
        activeLanguage: hydratedLanguage || state.activeLanguage,
        departments: getDepartmentsForHospital(effectiveHosp.code || effectiveHosp.id),
        counters: getCountersForHospital(effectiveHosp.code || effectiveHosp.id)
      };
    }
  } catch {
    // Ignore hydration failure
  }
}

const listeners = new Set<() => void>();

function shouldAcceptIncomingSync(incoming: Partial<HospitalStoreState>, current: HospitalStoreState): boolean {
  const incomingVersion = typeof incoming.stateVersion === 'number' ? incoming.stateVersion : 0;
  const currentVersion = current.stateVersion || 0;
  const incomingUpdatedAt = typeof incoming.updatedAtMs === 'number' ? incoming.updatedAtMs : 0;
  const currentUpdatedAt = current.updatedAtMs || 0;

  if (incomingVersion < currentVersion) return false;
  if (incomingVersion === currentVersion && incomingUpdatedAt <= currentUpdatedAt) return false;
  return true;
}

function applySyncedState(incoming: Partial<HospitalStoreState>) {
  if (!shouldAcceptIncomingSync(incoming, state)) return;

  state = {
    ...state,
    patients: incoming.patients ?? state.patients,
    queueTokens: incoming.queueTokens ?? state.queueTokens,
    clinicalReports: incoming.clinicalReports ?? state.clinicalReports,
    prescriptions: incoming.prescriptions ?? state.prescriptions,
    dispenseRecords: incoming.dispenseRecords ?? state.dispenseRecords,
    archivedVisits: incoming.archivedVisits ?? state.archivedVisits,
    stateVersion: incoming.stateVersion ?? state.stateVersion,
    updatedAtMs: incoming.updatedAtMs ?? state.updatedAtMs,
    callingAlert: incoming.callingAlert !== undefined ? incoming.callingAlert : state.callingAlert
  };
  listeners.forEach(listener => listener());
}

export const applyExternalSyncAction = applySyncedState;

// Real-time Cross-Tab Synchronization Channel
let broadcastChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    broadcastChannel = new BroadcastChannel('qcare_v2_sync_channel');
    broadcastChannel.onmessage = (event) => {
      if (event.data?.type === 'SYNC_STATE' && event.data?.payload) {
        applySyncedState(event.data.payload);
      }
    };
  } catch {
    // Fallback if BroadcastChannel blocked by browser security
  }
}

// Storage event listener fallback for cross-tab sync
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue);
        applySyncedState(parsed);
      } catch {
        // Safe catch
      }
    }
  });
}

let _emitThrottleTimer: ReturnType<typeof setTimeout> | null = null;

let clinicalDataDirty = false;

function flushSyncPersistence() {
  const syncPayload = {
    patients: state.patients,
    queueTokens: state.queueTokens,
    clinicalReports: state.clinicalReports,
    prescriptions: state.prescriptions,
    dispenseRecords: state.dispenseRecords,
    archivedVisits: state.archivedVisits,
    stateVersion: state.stateVersion,
    updatedAtMs: state.updatedAtMs,
    callingAlert: state.callingAlert
  };

  if (typeof window !== 'undefined') {
    try {
      if (clinicalDataDirty) localStorage.setItem(STORAGE_KEY, JSON.stringify(syncPayload));
      if (state.currentUser) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
          currentUser: state.currentUser,
          currentHospital: state.currentHospital,
          activeBayDepartmentId: state.activeBayDepartmentId,
          activeLanguage: state.activeLanguage,
          activeRole: state.activeRole,
          doctorView: state.doctorView,
          doctorSidebarExpanded: state.doctorSidebarExpanded,
          selectedPatientId: state.selectedPatientId
        }));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  if (clinicalDataDirty && broadcastChannel) {
    try {
      broadcastChannel.postMessage({ type: 'SYNC_STATE', payload: syncPayload });
    } catch {
      // Ignore broadcast errors
    }
  }
  clinicalDataDirty = false;
}

function emitChange(immediate: boolean = false) {
  // Always notify React subscribers immediately (cheap — just setState)
  listeners.forEach(listener => listener());

  if (immediate) {
    if (_emitThrottleTimer) {
      clearTimeout(_emitThrottleTimer);
      _emitThrottleTimer = null;
    }
    flushSyncPersistence();
    return;
  }

  // Throttle expensive localStorage + BroadcastChannel writes to max once per 300ms
  if (_emitThrottleTimer) return;
  _emitThrottleTimer = setTimeout(() => {
    _emitThrottleTimer = null;
    flushSyncPersistence();
  }, 300);
}

function updateState(
  updater: (prev: HospitalStoreState) => HospitalStoreState,
  immediate: boolean = false,
  skipCrossTabSync: boolean = false
) {
  const next = updater(state);
  if (next === state) return;
  const changed = !skipSyncEqual(next, state);
  clinicalDataDirty ||= !skipCrossTabSync && changed;
  state = changed ? { ...next, stateVersion: state.stateVersion + 1, updatedAtMs: Date.now() } : next;
  immediate ||= changed;
  emitChange(immediate);
}

function skipSyncEqual(next: HospitalStoreState, prev: HospitalStoreState): boolean {
  return (
    next.patients === prev.patients &&
    next.queueTokens === prev.queueTokens &&
    next.prescriptions === prev.prescriptions &&
    next.clinicalReports === prev.clinicalReports &&
    next.dispenseRecords === prev.dispenseRecords &&
    next.callingAlert === prev.callingAlert
  );
}

let _atomicSeq = 0;
const RESERVED_DEMO_SERIALS = new Set([9408, 9409, 9410, 9411, 9412]);

/**
 * Token statuses that still occupy a diagnostic bay queue.
 * Discharging a patient must release all of these so no ghost rows are left behind.
 */
const OPEN_QUEUE_TOKEN_STATUSES: ReadonlySet<QueueToken['status']> = new Set<QueueToken['status']>([
  'waiting',
  'called',
  'on_hold',
  'in_progress'
]);

function nextAtomicSeq(): number {
  _atomicSeq += 1;
  return _atomicSeq;
}

function generateUniquePatientSerial(existingPatients: Patient[]): number {
  const usedSerials = new Set<number>(RESERVED_DEMO_SERIALS);
  for (const p of existingPatients) {
    const uhidTail = parseInt((p.uhid || '').split('-').pop() || '', 10);
    if (Number.isFinite(uhidTail)) usedSerials.add(uhidTail);
    const qrTail = parseInt((p.qrSessionId || '').split('-').pop() || '', 10);
    if (Number.isFinite(qrTail)) usedSerials.add(qrTail);
  }

  const seed = Math.floor(1000 + Math.random() * 9000);
  if (!usedSerials.has(seed)) return seed;

  for (let offset = 1; offset < 9000; offset++) {
    const candidate = 1000 + ((seed - 1000 + offset) % 9000);
    if (!usedSerials.has(candidate)) return candidate;
  }

  return 10000 + nextAtomicSeq();
}

const RESERVED_DEMO_OPD_NUMBERS = new Set([11, 12, 13, 14, 15]);

function generateUniqueOpdToken(existingPatients: Patient[]): string {
  const usedTokens = new Set(existingPatients.map(p => (p.opdTokenNumber || '').toUpperCase()));
  let maxNum = 15;
  for (const p of existingPatients) {
    const parsed = parseInt((p.opdTokenNumber || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  let nextNum = maxNum + 1;
  while (RESERVED_DEMO_OPD_NUMBERS.has(nextNum) || usedTokens.has(`OPD-${nextNum}`)) {
    nextNum += 1;
  }
  return `OPD-${nextNum}`;
}

export function belongsToHospital(
  record: { hospitalId?: string; hospitalCode?: string },
  hospital: Hospital
): boolean {
  if (!record.hospitalId && !record.hospitalCode) return true;
  if (record.hospitalId && record.hospitalId === hospital.id) return true;
  if (record.hospitalCode && record.hospitalCode.toUpperCase() === hospital.code.toUpperCase()) return true;
  return false;
}

export function resolveSelectedPatient(
  patients: Patient[],
  selectedPatientId: string | null,
  activeRole: UserRole,
  currentHospital?: Hospital
): Patient | null {
  const scoped = currentHospital
    ? patients.filter(p => belongsToHospital(p, currentHospital))
    : patients;

  if (selectedPatientId) {
    const exact = scoped.find(p => p.id === selectedPatientId);
    if (exact) return exact;
    if (activeRole === 'patient') return null;
  }

  if (activeRole === 'patient') return null;
  return scoped[0] || null;
}

/**
 * Mint official atomic bay token
 */
function mintBayTokenNumber(deptCategory: string, count: number): string {
  const prefixMap: Record<string, string> = {
    pathology: 'BLD',
    biochemistry: 'B',
    cardiology: 'E',
    radiology: 'X',
    ultrasound: 'U',
    ophthalmology: 'EYE',
    ent: 'ENT',
    neurology: 'NEU',
    pulmonary: 'PFT',
    orthopedics: 'DEX'
  };
  const prefix = prefixMap[deptCategory] || 'T';
  return `${prefix}-${count + 10}`;
}

function generateUniqueBayToken(deptCategory: string, existingTokens: QueueToken[], deptId: string): string {
  const usedTokenNumbers = new Set(existingTokens.map(t => t.tokenNumber));
  let offset = existingTokens.filter(t => t.departmentId === deptId).length;
  let candidate = mintBayTokenNumber(deptCategory, offset);
  while (usedTokenNumbers.has(candidate)) {
    offset += 1;
    candidate = mintBayTokenNumber(deptCategory, offset);
  }
  return candidate;
}

// -------------------------------------------------------------
// NAVIGATION HISTORY ENGINE (SPA Trapping & Back Flow)
// -------------------------------------------------------------

let isInternalNavBack = false;

export function isInternalNavigationBack(): boolean {
  return isInternalNavBack;
}

export function setInternalNavigationBack(val: boolean) {
  isInternalNavBack = val;
}

export function pushNavigationHistory(title?: string): NavigationHistoryEntry[] {
  const currentEntry: NavigationHistoryEntry = {
    role: state.activeRole,
    selectedPatientId: state.selectedPatientId,
    currentUser: state.currentUser,
    activeBayDepartmentId: state.activeBayDepartmentId,
    viewTitle: title || (
      state.activeRole === 'doctor'
        ? 'Doctor Chamber'
        : state.activeRole === 'lab_tech'
          ? 'Lab Workstation'
          : state.activeRole === 'pharmacist'
            ? 'Pharmacy Workstation'
            : 'Patient Pass'
    )
  };

  const nextHistory = [...(state.navigationHistory || []).slice(-19), currentEntry];

  if (typeof window !== 'undefined' && window.history) {
    try {
      window.history.pushState({ qcare: true, depth: nextHistory.length }, '');
    } catch {
      // Safe catch for sandbox / iframe
    }
  }

  return nextHistory;
}

export function navigateBackAction(fromPopState: boolean = false): boolean {
  // 1. If quick search modal is open, close it first
  if (state.isSearchModalOpen) {
    closeSearchModalAction();
    return true;
  }

  // 2. If we have internal navigation history, pop and restore previous view
  if (state.navigationHistory && state.navigationHistory.length > 0) {
    const nextHistory = [...state.navigationHistory];
    const target = nextHistory.pop()!;

    updateState(prev => ({
      ...prev,
      navigationHistory: nextHistory,
      activeRole: target.role,
      selectedPatientId: target.selectedPatientId,
      currentUser: target.currentUser,
      activeBayDepartmentId: target.activeBayDepartmentId || prev.activeBayDepartmentId,
      callingAlert: null,
      toastNotification: target.viewTitle ? `Returned to ${target.viewTitle}` : null
    }));

    if (!fromPopState && typeof window !== 'undefined' && window.history) {
      isInternalNavBack = true;
      try {
        window.history.back();
      } catch {}
      setTimeout(() => {
        isInternalNavBack = false;
      }, 150);
    }
    return true;
  }

  // 3. If history is empty but user is currently logged in, sign out safely to Auth Gate
  // (never escalate non-doctor sessions to doctor role without explicit login)
  if (state.currentUser !== null) {
    signOutAction();
    if (!fromPopState && typeof window !== 'undefined' && window.history) {
      isInternalNavBack = true;
      try {
        window.history.back();
      } catch {}
      setTimeout(() => {
        isInternalNavBack = false;
      }, 150);
    }
    return true;
  }

  // 4. Already at AuthScreen with 0 history.
  // Re-push a state so browser doesn't close on further back presses
  if (fromPopState && typeof window !== 'undefined' && window.history) {
    try {
      window.history.pushState({ qcare: true, depth: 1 }, '');
    } catch {}
  }

  return false;
}

// -------------------------------------------------------------
// STORE ACTIONS
// -------------------------------------------------------------

export function setRoleAction(role: UserRole) {
  const nextHistory = role !== state.activeRole ? pushNavigationHistory() : state.navigationHistory;
  updateState(prev => {
    let currentUser: CurrentUser | null = prev.currentUser;
    if (role === 'doctor') {
      currentUser = {
        id: 'doc-verma',
        role: 'doctor',
        name: prev.currentHospital.doctorName || 'Dr. Ananya Sen',
        identifier: prev.currentHospital.doctorRoom || 'Chamber 204',
        designation: prev.currentHospital.doctorDesignation || 'Consultant Physician',
        subtitle: `${prev.currentHospital.name} (${prev.currentHospital.code})`,
        avatar: prev.currentHospital.doctorAvatar || '/doctors/doctor_female_1.jpg',
        gender: prev.currentHospital.doctorGender || 'Female'
      };
    } else if (role === 'patient') {
      const activePat = resolveSelectedPatient(prev.patients, prev.selectedPatientId, 'doctor', prev.currentHospital);
      currentUser = activePat ? {
        id: activePat.id,
        role: 'patient',
        name: activePat.name,
        identifier: activePat.uhid,
        subtitle: activePat.qrSessionId
      } : null;
    } else if (role === 'lab_tech') {
      const activeDept = prev.departments.find(d => d.id === prev.activeBayDepartmentId) || prev.departments[0];
      const counter = prev.counters.find(c => c.departmentId === activeDept.id);
      currentUser = {
        id: counter?.id || 'tech-01',
        role: 'lab_tech',
        name: counter?.technicianName || 'Lab Technician',
        identifier: activeDept.location.room,
        subtitle: activeDept.name,
        assignedBayDepartmentId: activeDept.id
      };
    } else if (role === 'pharmacist') {
      currentUser = prev.currentUser?.role === 'pharmacist'
        ? prev.currentUser
        : {
            id: `pharm-${prev.currentHospital.code.toLowerCase()}`,
            role: 'pharmacist',
            name: 'Duty Pharmacist',
            identifier: `${prev.currentHospital.shortName} Pharmacy`,
            subtitle: `${prev.currentHospital.name} (${prev.currentHospital.code})`
          };
    }
    return {
      ...prev,
      activeRole: role,
      ...(role === 'patient' ? { selectedPatientId: currentUser?.id ?? null } : {}),
      ...(role === 'doctor' ? { doctorView: 'dashboard' as DoctorPortalView } : {}),
      currentUser,
      navigationHistory: nextHistory
    };
  }, true);
  if (role === 'doctor') {
    persistDoctorTabNav(state.doctorView, state.doctorSidebarExpanded, state.selectedPatientId);
  }
}

export function setDoctorViewAction(view: DoctorPortalView) {
  updateState(prev => (prev.doctorView === view ? prev : { ...prev, doctorView: view }));
  persistDoctorTabNav(state.doctorView, state.doctorSidebarExpanded, state.selectedPatientId);
}

export function toggleDoctorSidebarAction() {
  updateState(prev => ({ ...prev, doctorSidebarExpanded: !prev.doctorSidebarExpanded }));
  persistDoctorTabNav(state.doctorView, state.doctorSidebarExpanded, state.selectedPatientId);
}

export function setMobileSidebarOpenAction(open: boolean) {
  updateState(prev => (prev.mobileSidebarOpen === open ? prev : { ...prev, mobileSidebarOpen: open }));
}

export function toggleMobileSidebarAction() {
  updateState(prev => ({ ...prev, mobileSidebarOpen: !prev.mobileSidebarOpen }));
}

export function setMobileSidebarBadgeCountAction(count: number) {
  updateState(prev =>
    prev.mobileSidebarBadgeCount === count ? prev : { ...prev, mobileSidebarBadgeCount: count }
  );
}

export function setLanguageAction(lang: Language) {
  updateState(prev => ({ ...prev, activeLanguage: lang }));
}

export function setSelectedPatientIdAction(patientId: string | null) {
  updateState(prev => ({ ...prev, selectedPatientId: patientId }));
  persistDoctorTabNav(state.doctorView, state.doctorSidebarExpanded, state.selectedPatientId);
}

export function setActiveBayDepartmentIdAction(deptId: string) {
  updateState(prev => {
    const dept = prev.departments.find(d => d.id === deptId);
    const counter = prev.counters.find(c => c.departmentId === deptId);
    return {
      ...prev,
      activeBayDepartmentId: deptId,
      currentUser: prev.activeRole === 'lab_tech' ? {
        id: counter?.id || 'tech-01',
        role: 'lab_tech',
        name: counter?.technicianName || 'Lab Technician',
        identifier: dept?.location.room || 'Room 12',
        subtitle: dept?.name,
        assignedBayDepartmentId: deptId
      } : prev.currentUser
    };
  });
}

export function dismissCallingAlertAction() {
  updateState(prev => ({ ...prev, callingAlert: null }));
}

export function showToastAction(message: string) {
  updateState(prev => ({ ...prev, toastNotification: message }));
}

export function dismissToastAction() {
  updateState(prev => ({ ...prev, toastNotification: null }));
}

/**
 * Register a new walk-in patient
 */
interface RegistrationInput {
  name: string;
  age: number | string;
  gender: 'Male' | 'Female' | 'Other';
  contact: string;
  email?: string;
  chiefComplaint?: string;
  priority?: 'standard' | 'emergency';
}

function buildPatient(data: RegistrationInput, snapshot: HospitalStoreState): Patient {
  const nameVal = validatePatientName(data.name);
  if (!nameVal.isValid) throw new Error(nameVal.error || 'Invalid patient name');

  const ageVal = validatePatientAge(data.age);
  if (!ageVal.isValid) throw new Error(ageVal.error || 'Invalid patient age');

  const phoneVal = validatePatientPhone(data.contact);
  if (!phoneVal.isValid) throw new Error(phoneVal.error || 'Invalid mobile number');
  const cleanPhone = phoneVal.value;

  const serial = generateUniquePatientSerial(snapshot.patients);
  const opdTokenNumber = generateUniqueOpdToken(snapshot.patients);
  const now = new Date();
  const nowMs = now.getTime();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const isSenior = ageVal.value >= 60;
  const calculatedPriority = data.priority === 'emergency' ? 'emergency' : (isSenior ? 'senior' : 'standard');
  const activeDoctor = snapshot.currentUser?.role === 'doctor' ? snapshot.currentUser : null;

  const newPatient: Patient = {
    id: `pat-${nowMs}-${nextAtomicSeq()}-${serial}`,
    hospitalId: snapshot.currentHospital.id,
    hospitalCode: snapshot.currentHospital.code,
    uhid: `QC-2026-${serial}`,
    qrSessionId: `QC-${serial}`,
    name: nameVal.value,
    age: ageVal.value,
    gender: data.gender,
    contact: cleanPhone,
    email: data.email ? sanitizeString(data.email).toLowerCase() : undefined,
    priority: calculatedPriority,
    doctorPriority: data.priority === 'emergency' ? 'urgent' : 'normal',
    prescribedDoctorId: activeDoctor?.id || 'doc-on-duty',
    prescribedDoctorName: activeDoctor?.name || snapshot.currentHospital.doctorName || 'Attending Physician',
    prescribedDoctorRoom: activeDoctor?.identifier || snapshot.currentHospital.doctorRoom || 'Room 101',
    chiefComplaint: sanitizeString(data.chiefComplaint || 'Walk-in consultation'),
    symptoms: sanitizeString(data.chiefComplaint || 'Walk-in consultation'),
    prescribedTests: [],
    prescribedTestItems: [],
    completedTests: [],
    activeTokenIds: {},
    status: 'registered',
    assignedSmartRoute: [],
    registrationTime: timeStr,
    registeredAtMs: nowMs,
    opdTokenNumber,
    doctorReviewStatus: 'awaiting_prescription'
  };

  return newPatient;
}

export function registerPatientAction(data: RegistrationInput): Patient {
  const newPatient = buildPatient(data, state);
  updateState(prev => ({
    ...prev,
    patients: [newPatient, ...prev.patients],
    selectedPatientId: newPatient.id,
    toastNotification: `Patient registered: ${newPatient.name} (${newPatient.opdTokenNumber})`
  }), true);

  syncPatientRegister(newPatient, [], msg => showToastAction(`DB sync warning: ${msg}`));
  return newPatient;
}

export function importVisitsAction(input: unknown) {
  if (!Array.isArray(input) || !input.length || input.length > 500) {
    throw new Error('Choose a JSON array containing 1–500 visits.');
  }
  let next = state;
  let imported = 0;
  for (const [index, row] of input.entries()) {
    try {
      if (!row || typeof row.visitId !== 'string' || !row.visitId.trim() ||
          typeof row.name !== 'string' || !Number.isInteger(row.age) ||
          !['Female', 'Male', 'Other'].includes(row.gender) || typeof row.contact !== 'string' ||
          (row.chiefComplaint !== undefined && typeof row.chiefComplaint !== 'string')) {
        throw new Error('Check visitId, name, age, gender, contact and chiefComplaint.');
      }
      const testIds = row.testIds ?? [];
      if (!Array.isArray(testIds) || testIds.some(id => !next.tests.some(test => test.id === id))) {
        throw new Error('Unknown diagnostic test ID.');
      }
      const visitId = row.visitId.trim();
      if (next.patients.some(p => belongsToHospital(p, next.currentHospital) && p.importVisitId === visitId)) continue;
      const patient = { ...buildPatient(row, next), importVisitId: visitId };
      next = { ...next, patients: [patient, ...next.patients] };
      if (testIds.length) next = reconcilePatientVisitInternal(next, patient.id, { testIds }).nextState;
      imported++;
    } catch (error) {
      throw new Error(`Visit ${index + 1}: ${error instanceof Error ? error.message : 'Invalid row'}`);
    }
  }
  updateState(() => next, true);
  return { imported, skipped: input.length - imported };
}

function reconcilePatientVisitInternal(
  prev: HospitalStoreState,
  patientId: string,
  updates: UpdatePatientVisitPayload
): { nextState: HospitalStoreState; updatedPatient: Patient | null } {
  const patientIndex = prev.patients.findIndex(p => p.id === patientId);
  if (patientIndex === -1) return { nextState: prev, updatedPatient: null };

  const patient = prev.patients[patientIndex];

  let nextName = patient.name;
  if (updates.name !== undefined) {
    const nameVal = validatePatientName(updates.name);
    if (!nameVal.isValid) throw new Error(nameVal.error || 'Invalid patient name');
    nextName = nameVal.value;
  }

  let nextAge = patient.age;
  if (updates.age !== undefined) {
    const ageVal = validatePatientAge(updates.age);
    if (!ageVal.isValid) throw new Error(ageVal.error || 'Invalid patient age');
    nextAge = ageVal.value;
  }

  let nextContact = patient.contact;
  if (updates.contact !== undefined) {
    const phoneVal = validatePatientPhone(updates.contact);
    if (!phoneVal.isValid) throw new Error(phoneVal.error || 'Invalid mobile number');
    nextContact = phoneVal.value;
  }

  const nextGender = updates.gender ?? patient.gender;
  const isPreservedSenior = nextAge >= 60 || (patient.priority === 'senior' && updates.priority !== 'emergency');
  const nextPriority: Patient['priority'] = updates.priority
    ? (updates.priority === 'emergency' ? 'emergency' : (isPreservedSenior ? 'senior' : 'standard'))
    : (updates.age !== undefined ? (patient.priority === 'emergency' ? 'emergency' : (isPreservedSenior ? 'senior' : 'standard')) : patient.priority);
  const nextDoctorPriority: DoctorPriority = updates.doctorPriority ?? (updates.priority === 'emergency' ? 'urgent' : (patient.doctorPriority || 'normal'));
  const nextComplaint = updates.chiefComplaint !== undefined ? sanitizeString(updates.chiefComplaint) : patient.chiefComplaint;
  const nextNotes = updates.notes !== undefined ? sanitizeString(updates.notes) : patient.notes;

  const existingCompleted = patient.completedTests || [];
  const completedSet = new Set(existingCompleted);
  const finalPrescribedTests = Array.from(new Set([...existingCompleted, ...updates.testIds]));
  const finalSet = new Set(finalPrescribedTests);

  const cancelledTokenNumbers = new Set<string>();
  const updatedTokens = prev.queueTokens.map(t => {
    if (t.patientId !== patientId) return t;
    if (!completedSet.has(t.testId) && !finalSet.has(t.testId) && t.status !== 'completed' && t.status !== 'cancelled') {
      cancelledTokenNumbers.add(t.tokenNumber);
      return { ...t, status: 'cancelled' as const };
    }
    if (finalSet.has(t.testId) && t.status !== 'cancelled') {
      return {
        ...t,
        patientName: nextName,
        patientAge: nextAge,
        patientGender: nextGender,
        priority: nextPriority,
        doctorPriority: nextDoctorPriority
      };
    }
    return t;
  });

  const activeTokenIdsMap: Record<string, string> = {};
  const newTokens: QueueToken[] = [];
  const accumulatedTokens = [...updatedTokens];
  const nowMs = Date.now();
  const issuedTimeStr = new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  for (const tId of finalPrescribedTests) {
    const existingTok = accumulatedTokens.find(
      t => t.patientId === patientId && t.testId === tId && t.status !== 'cancelled'
    );
    if (existingTok) {
      activeTokenIdsMap[tId] = existingTok.id;
      continue;
    }
    if (completedSet.has(tId)) {
      if (patient.activeTokenIds?.[tId]) {
        activeTokenIdsMap[tId] = patient.activeTokenIds[tId];
      }
      continue;
    }

    const test = prev.tests.find(t => t.id === tId);
    const dept = prev.departments.find(d => d.id === test?.departmentId);
    const existingInDept = accumulatedTokens.filter(
      t => t.departmentId === dept?.id && t.status !== 'cancelled' && t.status !== 'completed'
    ).length;
    const bayTokenNum = generateUniqueBayToken(dept?.category || 'pathology', accumulatedTokens, dept?.id || '');
    const activeDeptCounters = prev.counters.filter(c => c.departmentId === dept?.id && c.status === 'active');
    const counter = activeDeptCounters[0] || prev.counters.find(c => c.departmentId === dept?.id);

    const tokenObj: QueueToken = {
      id: `tok-${nowMs}-${nextAtomicSeq()}-${tId}`,
      hospitalId: prev.currentHospital.id,
      hospitalCode: prev.currentHospital.code,
      tokenNumber: bayTokenNum,
      patientId: patient.id,
      patientName: nextName,
      patientUhid: patient.uhid,
      patientAge: nextAge,
      patientGender: nextGender,
      testId: tId,
      testName: test?.name || 'Diagnostic Test',
      departmentId: dept?.id || '',
      counterId: counter?.id,
      roomNo: dept?.location.room,
      priority: nextPriority,
      doctorPriority: nextDoctorPriority,
      status: 'waiting',
      issuedAt: issuedTimeStr,
      issuedAtMs: nowMs,
      queuePosition: existingInDept + 1,
      estimatedWaitMinutes: (existingInDept + 1) * (counter?.averageServiceMinutes || 6)
    };

    newTokens.push(tokenObj);
    accumulatedTokens.push(tokenObj);
    activeTokenIdsMap[tId] = tokenObj.id;
  }

  const nextQueueTokens = [...newTokens, ...updatedTokens];
  const canKeepLock =
    Boolean(patient.currentLockedDestinationTestId) &&
    finalSet.has(patient.currentLockedDestinationTestId!) &&
    !completedSet.has(patient.currentLockedDestinationTestId!);

  const tempPatientForRoute: Patient = {
    ...patient,
    name: nextName,
    age: nextAge,
    gender: nextGender,
    contact: nextContact,
    priority: nextPriority,
    doctorPriority: nextDoctorPriority,
    chiefComplaint: nextComplaint,
    symptoms: nextComplaint,
    prescribedTests: finalPrescribedTests,
    completedTests: existingCompleted,
    currentLockedDestinationTestId: canKeepLock ? patient.currentLockedDestinationTestId : undefined,
    notes: nextNotes
  };

  const plan = calculateOptimalQueueRoute(
    tempPatientForRoute,
    prev.tests,
    prev.departments,
    nextQueueTokens,
    prev.counters
  );

  const smartOrderedIds = plan.smartRouteSteps.map(s => s.testId);
  const firstLockedTestId = canKeepLock
    ? patient.currentLockedDestinationTestId
    : (plan.recommendedNextTestId || smartOrderedIds.find(id => !completedSet.has(id)));

  const prescribedTestItems = finalPrescribedTests.map(tId => {
    const test = prev.tests.find(t => t.id === tId);
    const existingItem = (patient.prescribedTestItems || []).find(i => i.testId === tId);
    if (completedSet.has(tId)) {
      return existingItem
        ? { ...existingItem, status: 'completed' as const }
        : {
            testId: tId,
            testName: test?.name || 'Test',
            technicalName: test?.technicalName,
            priority: nextDoctorPriority,
            status: 'completed' as const,
            preparationInstructions: test?.preparationNotes
          };
    }
    return {
      testId: tId,
      testName: test?.name || existingItem?.testName || 'Test',
      technicalName: test?.technicalName || existingItem?.technicalName,
      priority: nextDoctorPriority,
      status: existingItem?.status === 'in_progress' ? ('in_progress' as const) : ('waiting' as const),
      preparationInstructions: test?.preparationNotes || existingItem?.preparationInstructions
    };
  });

  const pendingTestsRemaining = finalPrescribedTests.some(id => !completedSet.has(id));
  const nextStatus: Patient['status'] = finalPrescribedTests.length === 0
    ? (patient.status === 'discharged' ? 'discharged' : 'registered')
    : (pendingTestsRemaining ? 'in_transit' : (patient.status === 'discharged' ? 'discharged' : 'all_completed'));
  const nextDocStatus: Patient['doctorReviewStatus'] = finalPrescribedTests.length === 0
    ? (patient.doctorReviewStatus === 'completed' ? 'completed' : 'awaiting_prescription')
    : (pendingTestsRemaining ? 'awaiting_lab_reports' : (patient.doctorReviewStatus === 'completed' ? 'completed' : 'reports_ready'));

  const fullyUpdatedPatient: Patient = {
    ...tempPatientForRoute,
    assignedSmartRoute: smartOrderedIds,
    currentLockedDestinationTestId: firstLockedTestId,
    activeTokenIds: activeTokenIdsMap,
    prescribedTestItems,
    status: nextStatus,
    doctorReviewStatus: nextDocStatus
  };

  const nextPatients = [...prev.patients];
  nextPatients[patientIndex] = fullyUpdatedPatient;

  const firstPendingStep = plan.smartRouteSteps.find(s => s.status !== 'completed');
  const nextCallingAlert =
    prev.callingAlert && cancelledTokenNumbers.has(prev.callingAlert.tokenNumber)
      ? null
      : prev.callingAlert;

  return {
    updatedPatient: fullyUpdatedPatient,
    nextState: {
      ...prev,
      patients: nextPatients,
      queueTokens: nextQueueTokens,
      callingAlert: nextCallingAlert,
      toastNotification: firstPendingStep
        ? `Investigations updated for ${fullyUpdatedPatient.name}. Next stop: ${firstPendingStep.location.room} (${firstPendingStep.testName})`
        : `Visit details updated for ${fullyUpdatedPatient.name}`
    }
  };
}

/**
 * In-place patient visit & investigation reconciliation (prevents duplicate patient records on edit)
 */
export function updatePatientVisitAndTestsAction(
  patientId: string,
  updates: UpdatePatientVisitPayload
): Patient | null {
  let resultPatient: Patient | null = null;
  let resultTokens: QueueToken[] = [];
  updateState(prev => {
    const res = reconcilePatientVisitInternal(prev, patientId, updates);
    resultPatient = res.updatedPatient;
    if (res.updatedPatient) {
      resultTokens = res.nextState.queueTokens.filter(t => t.patientId === res.updatedPatient!.id);
    }
    return res.nextState;
  }, true);
  if (resultPatient) {
    syncVisitUpdate(resultPatient, resultTokens, msg => showToastAction(`DB sync warning: ${msg}`));
  }
  return resultPatient;
}

export const reconcilePatientVisitAction = updatePatientVisitAndTestsAction;

/**
 * Doctor prescribes tests:
 * 1. Computes optimal lowest-wait route
 * 2. Mints atomic bay tokens for each prescribed test (idempotent/reconciling if already prescribed)
 * 3. Locks first destination (Stability Lock)
 * 4. Updates patient status to in_transit
 */
export function prescribeTestsAction(
  patientId: string,
  testIds: string[],
  doctorPriority: 'normal' | 'priority' | 'urgent' = 'normal',
  notes?: string
) {
  const target = state.patients.find(p => p.id === patientId);
  if (!target) return;
  if (testIds.length === 0 && target.prescribedTests.length === 0) return;

  let syncedPatient: Patient | null = null;
  let syncedTokens: QueueToken[] = [];
  updateState(prev => {
    const res = reconcilePatientVisitInternal(prev, patientId, {
      testIds,
      doctorPriority,
      notes
    });
    syncedPatient = res.updatedPatient;
    if (res.updatedPatient) {
      syncedTokens = res.nextState.queueTokens.filter(t => t.patientId === res.updatedPatient!.id);
    }
    return res.nextState;
  }, true);
  if (syncedPatient) {
    syncVisitUpdate(syncedPatient, syncedTokens, msg => showToastAction(`DB sync warning: ${msg}`));
  }
}

/**
 * Technician calls patient token:
 * 1. Plays 880Hz -> 440Hz dual chime
 * 2. Speaks dual-lingual English + Hindi broadcast
 * 3. Triggers pulsing green calling banner
 */
export function callPatientAction(tokenId: string) {
  const token = state.queueTokens.find(t => t.id === tokenId);
  if (!token) return;

  const dept = state.departments.find(d => d.id === token.departmentId);
  const counter = state.counters.find(c => c.id === token.counterId);
  const roomNo = token.roomNo || dept?.location.room || 'Room 12';
  const counterName = counter?.name || 'Diagnostic Station';

  hospitalAudio.announceToken(token.tokenNumber, counterName, roomNo, token.patientName);

  updateState(prev => {
    const nowMs = Date.now();
    const updatedTokens = prev.queueTokens.map(t =>
      t.id === tokenId ? { ...t, status: 'called' as const, calledAt: new Date(nowMs).toLocaleTimeString(), calledAtMs: nowMs } : t
    );

    return {
      ...prev,
      queueTokens: updatedTokens,
      callingAlert: {
        tokenNumber: token.tokenNumber,
        patientId: token.patientId,
        patientName: token.patientName || 'Patient',
        roomNo,
        counterName
      },
      toastNotification: `📢 Calling Token ${token.tokenNumber} (${token.patientName}) to ${roomNo}`
    };
  }, true);
  syncTokenStatus(tokenId, 'called', msg => showToastAction(`DB sync warning: ${msg}`));
}

/**
 * Put patient on hold (no show)
 */
export function putTokenOnHoldAction(tokenId: string) {
  let changed = false;
  updateState(prev => {
    const token = prev.queueTokens.find(t => t.id === tokenId);
    if (!token) return prev;
    changed = true;

    // Parking a token must also retract the live announcement banner that points at it,
    // otherwise the patient keeps being told to walk to a bay they were just removed from.
    const isAlertForThisToken =
      prev.callingAlert !== null && prev.callingAlert.tokenNumber === token.tokenNumber;

    return {
      ...prev,
      queueTokens: prev.queueTokens.map(t =>
        t.id === tokenId ? { ...t, status: 'on_hold' as const } : t
      ),
      callingAlert: isAlertForThisToken ? null : prev.callingAlert,
      toastNotification: `Token put on-hold.`
    };
  });
  if (changed) {
    syncTokenStatus(tokenId, 'on_hold', msg => showToastAction(`DB sync warning: ${msg}`));
  }
}

/**
 * Recall token from hold
 */
export function recallTokenFromHoldAction(tokenId: string) {
  updateState(prev => ({
    ...prev,
    queueTokens: prev.queueTokens.map(t =>
      t.id === tokenId ? { ...t, status: 'waiting' as const } : t
    )
  }));
  callPatientAction(tokenId);
}

/**
 * Lab Technician completes test and uploads clinical report:
 * 1. Validates metric values against reference ranges and sets flags
 * 2. Unlocks stability lock
 * 3. Dynamically calculates next lowest-wait route for remaining tests
 * 4. If all tests done, marks patient reports_ready
 */
export function completeTestAndUploadReportAction(
  tokenId: string,
  metricValues: Record<string, string>,
  technicianNotes: string = ''
) {
  const token = state.queueTokens.find(t => t.id === tokenId);
  if (!token) return;

  // Idempotency guard: a token that is already completed (or was cancelled) must never
  // mint a second ClinicalReport, double-count the counter, or re-fold the TAT average.
  if (token.status === 'completed' || token.status === 'cancelled') return;

  const test = state.tests.find(t => t.id === token.testId);
  const dept = state.departments.find(d => d.id === token.departmentId);
  const counter = state.counters.find(c => c.id === token.counterId);

  // Compute metrics with flags
  const metrics: ClinicalMetric[] = (test?.metricTemplates || []).filter(tmpl => metricValues[tmpl.label]?.trim()).map(tmpl => {
    const rawVal = metricValues[tmpl.label].trim();
    const flag = evaluateMetricFlag(rawVal, tmpl.normalRange);
    return {
      label: tmpl.label,
      value: rawVal,
      unit: tmpl.unit,
      normalRange: tmpl.normalRange,
      flag
    };
  });

  const isCritical = metrics.some(m => m.flag === 'critical');
  const now = new Date();
  const nowMs = now.getTime();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const baselineMins = test?.averageDurationMinutes || counter?.averageServiceMinutes || 6;
  const elapsedRawMins = token.calledAtMs
    ? (nowMs - token.calledAtMs) / 60000
    : token.issuedAtMs
      ? (nowMs - token.issuedAtMs) / 60000
      : NaN;
  const observedTurnaroundMins =
    Number.isFinite(elapsedRawMins) && elapsedRawMins >= 1.5 && elapsedRawMins <= 60
      ? Number(elapsedRawMins.toFixed(1))
      : baselineMins;

  // Explicitly record the authenticated lab technician's identity for clinical audit
  const loggedInTech = (state.currentUser?.role === 'lab_tech' && state.currentUser.name)
    ? state.currentUser.name
    : (counter?.technicianName || 'Technician');

  const newReport: ClinicalReport = {
    id: `rep-${nowMs}-${nextAtomicSeq()}`,
    hospitalId: state.currentHospital.id,
    hospitalCode: state.currentHospital.code,
    testId: token.testId,
    testName: test?.name || 'Diagnostic Investigation',
    technicalName: test?.technicalName,
    patientId: token.patientId,
    patientUhid: token.patientUhid || '',
    patientName: token.patientName || '',
    technicianName: loggedInTech,
    counterId: counter?.id || '',
    roomNo: token.roomNo || dept?.location.room || 'Room 12',
    timestamp: timeStr,
    createdAtMs: nowMs,
    actualTurnaroundMinutes: observedTurnaroundMins,
    status: 'uploaded',
    summary: `${test?.name} completed successfully. Findings documented.`,
    metrics,
    technicianNotes: sanitizeString(technicianNotes),
    isCritical
  };

  updateState(prev => {
    const updatedTokens = prev.queueTokens.map(t =>
      t.id === tokenId ? { ...t, status: 'completed' as const, completedAt: timeStr, completedAtMs: nowMs } : t
    );

    const patientIndex = prev.patients.findIndex(p => p.id === token.patientId);
    let updatedPatients = [...prev.patients];

    if (patientIndex !== -1) {
      const patient = prev.patients[patientIndex];
      const completedTests = Array.from(new Set([...(patient.completedTests || []), token.testId]));

      const allDone = patient.prescribedTests.length > 0 &&
        patient.prescribedTests.every(tId => completedTests.includes(tId));

      // Calculate new dynamic lowest-wait route for remaining tests!
      const tempPatient: Patient = {
        ...patient,
        completedTests,
        currentLockedDestinationTestId: undefined // Unlock stability lock
      };

      const newPlan = calculateOptimalQueueRoute(
        tempPatient,
        prev.tests,
        prev.departments,
        updatedTokens,
        prev.counters
      );

      const nextSmartRoute = newPlan.smartRouteSteps.map(s => s.testId);
      const nextLockedDestination = newPlan.recommendedNextTestId;

      const updatedPrescribedItems = (patient.prescribedTestItems || []).map(item =>
        item.testId === token.testId
          ? { ...item, status: 'completed' as const, completedAt: timeStr, completedByStaff: loggedInTech }
          : item
      );

      updatedPatients[patientIndex] = {
        ...patient,
        completedTests,
        assignedSmartRoute: nextSmartRoute,
        currentLockedDestinationTestId: nextLockedDestination,
        status: allDone ? 'all_completed' : 'in_transit',
        doctorReviewStatus: allDone ? 'reports_ready' : 'awaiting_lab_reports',
        prescribedTestItems: updatedPrescribedItems
      };
    }

    // Increment counter served count and dynamically adapt averageServiceMinutes via bounded EMA
    const updatedCounters = prev.counters.map(c => {
      if (c.id !== counter?.id) return c;
      const oldAvg = c.averageServiceMinutes || baselineMins;
      const blended = Math.max(2, Math.min(45, Number((0.8 * oldAvg + 0.2 * observedTurnaroundMins).toFixed(1))));
      return {
        ...c,
        servedCountToday: c.servedCountToday + 1,
        averageServiceMinutes: blended
      };
    });

    return {
      ...prev,
      queueTokens: updatedTokens,
      clinicalReports: [newReport, ...prev.clinicalReports],
      patients: updatedPatients,
      counters: updatedCounters,
      callingAlert: null,
      toastNotification: `✅ Test completed: ${test?.name} for ${token.patientName}. Next lowest-wait route updated!`
    };
  }, true);

  const createdRep = state.clinicalReports[0];
  if (createdRep && createdRep.patientId === token.patientId && createdRep.testId === token.testId) {
    syncLabReportCreate(tokenId, createdRep, msg => showToastAction(`DB sync warning: ${msg}`));
  }
}

/**
 * Manual next test switcher / override (pass null to return to fastest auto-route)
 */
export function manuallySwitchNextTestAction(patientId: string, newNextTestId: string | null) {
  let syncedQrSession = '';
  let syncedHospitalCode = '';
  let didUpdate = false;

  updateState(prev => {
    const patIdx = prev.patients.findIndex(p => p.id === patientId);
    if (patIdx === -1) return prev;

    const patient = prev.patients[patIdx];
    const remaining = patient.prescribedTests.filter(t => !patient.completedTests.includes(t));
    if (newNextTestId && !remaining.includes(newNextTestId)) return prev;

    const tempPatient: Patient = {
      ...patient,
      currentLockedDestinationTestId: newNextTestId || undefined
    };

    const newPlan = calculateOptimalQueueRoute(
      tempPatient,
      prev.tests,
      prev.departments,
      prev.queueTokens,
      prev.counters
    );

    const newSmartRoute = newPlan.smartRouteSteps.map(s => s.testId);

    const updatedPatients = [...prev.patients];
    updatedPatients[patIdx] = {
      ...patient,
      currentLockedDestinationTestId: newNextTestId || undefined,
      assignedSmartRoute: newSmartRoute
    };

    didUpdate = true;
    syncedQrSession = patient.qrSessionId;
    syncedHospitalCode = patient.hospitalCode || prev.currentHospital.code;

    const test = newNextTestId ? prev.tests.find(t => t.id === newNextTestId) : undefined;
    return {
      ...prev,
      patients: updatedPatients,
      toastNotification: newNextTestId
        ? `Next destination switched to ${test?.name || newNextTestId}.`
        : 'Switched back to fastest recommended lab.'
    };
  }, true);

  if (didUpdate && syncedQrSession) {
    syncPublicNextTest(syncedQrSession, newNextTestId, syncedHospitalCode);
  }
}

/**
 * Mark a test as already completed (holds external report or sampled earlier).
 * 1. Appends testId to patient.completedTests
 * 2. Marks any matching queue token as completed
 * 3. Adds an uploaded ClinicalReport acknowledging prior completion
 * 4. Unlocks stability lock and dynamically reroutes remaining tests
 * 5. Updates patient and queue state
 */
export function markTestAlreadyDoneAction(
  patientId: string,
  testId: string,
  notes: string = 'Patient already had test done earlier / holds external report.'
) {
  updateState(prev => {
    const patIdx = prev.patients.findIndex(p => p.id === patientId);
    if (patIdx === -1) return prev;

    const patient = prev.patients[patIdx];
    if (patient.completedTests.includes(testId)) return prev;

    const test = prev.tests.find(t => t.id === testId);
    const dept = prev.departments.find(d => d.id === test?.departmentId);
    const completedTests = Array.from(new Set([...(patient.completedTests || []), testId]));
    const now = new Date();
    const nowMs = now.getTime();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Mark corresponding token as completed
    const updatedTokens = prev.queueTokens.map(t =>
      t.patientId === patientId && t.testId === testId && t.status !== 'cancelled'
        ? { ...t, status: 'completed' as const, completedAt: timeStr, completedAtMs: nowMs }
        : t
    );

    const allDone = patient.prescribedTests.length > 0 &&
      patient.prescribedTests.every(tId => completedTests.includes(tId));

    // Dynamic reroute without stability lock
    const tempPatient: Patient = {
      ...patient,
      completedTests,
      currentLockedDestinationTestId: undefined
    };

    const newPlan = calculateOptimalQueueRoute(
      tempPatient,
      prev.tests,
      prev.departments,
      updatedTokens,
      prev.counters
    );

    const nextSmartRoute = newPlan.smartRouteSteps.map(s => s.testId);
    const nextLockedDestination = newPlan.recommendedNextTestId;

    const updatedPrescribedItems = (patient.prescribedTestItems || []).map(item =>
      item.testId === testId
        ? { ...item, status: 'completed' as const, completedAt: timeStr }
        : item
    );

    const updatedPatient: Patient = {
      ...patient,
      completedTests,
      assignedSmartRoute: nextSmartRoute,
      currentLockedDestinationTestId: nextLockedDestination,
      status: allDone ? 'all_completed' : 'in_transit',
      doctorReviewStatus: allDone ? 'reports_ready' : 'awaiting_lab_reports',
      prescribedTestItems: updatedPrescribedItems
    };

    const nextPatients = [...prev.patients];
    nextPatients[patIdx] = updatedPatient;

    // Create clinical report entry acknowledging prior/external completion
    const newReport: ClinicalReport = {
      id: `rep-ext-${nowMs}-${nextAtomicSeq()}-${testId}`,
      hospitalId: prev.currentHospital.id,
      hospitalCode: prev.currentHospital.code,
      testId,
      testName: test?.name || 'Diagnostic Investigation',
      technicalName: test?.technicalName,
      patientId: patient.id,
      patientUhid: patient.uhid,
      patientName: patient.name,
      technicianName: 'Reported external test',
      counterId: 'external',
      roomNo: dept?.location.room || 'Room 12',
      timestamp: timeStr,
      createdAtMs: nowMs,
      status: 'uploaded',
      summary: `${test?.name || 'Test'} reported as completed elsewhere. Results were not supplied.`,
      metrics: [],
      technicianNotes: sanitizeString(notes),
      isCritical: false
    };

    return {
      ...prev,
      patients: nextPatients,
      queueTokens: updatedTokens,
      clinicalReports: [newReport, ...prev.clinicalReports],
      toastNotification: `✓ ${test?.name || 'Investigation'} marked as already done. Next route updated!`
    };
  }, true);

  const syncedPat = state.patients.find(p => p.id === patientId);
  if (syncedPat) {
    syncVisitUpdate(
      syncedPat,
      state.queueTokens.filter(t => t.patientId === patientId),
      msg => showToastAction(`DB sync warning: ${msg}`)
    );
  }
}

export interface UploadExternalPatientReportInput {
  patientId: string;
  testId?: string;
  testName: string;
  labName?: string;
  summary: string;
  notes?: string;
  metrics?: {
    label: string;
    value: string;
    unit?: string;
    normalRange?: string;
    flag?: 'normal' | 'high' | 'low' | 'critical';
  }[];
}

/**
 * Patient uploads / logs an outside diagnostic report into their QCare Health Record.
 * Generates an official formatted ClinicalReport entry matching hospital report structure
 * and persists it to SQLite when backend is active.
 */
export function uploadExternalPatientReportAction(input: UploadExternalPatientReportInput) {
  let targetPatient: Patient | undefined;
  const cleanTestName = sanitizeString(input.testName) || 'Diagnostic Report';
  const cleanLabName = sanitizeString(input.labName || '') || 'Outside Diagnostic Lab';
  const cleanSummary = sanitizeString(input.summary) || `${cleanTestName} uploaded by patient.`;
  const cleanNotes = sanitizeString(input.notes || '');
  const cleanMetrics: ClinicalMetric[] = (input.metrics || [])
    .filter(m => m.label.trim() && m.value.trim())
    .map(m => ({
      label: sanitizeString(m.label),
      value: sanitizeString(m.value),
      unit: sanitizeString(m.unit || ''),
      normalRange: sanitizeString(m.normalRange || ''),
      flag: m.flag || 'normal',
    }));

  updateState(prev => {
    const patIdx = prev.patients.findIndex(p => p.id === input.patientId);
    if (patIdx === -1) return prev;
    const patient = prev.patients[patIdx];
    targetPatient = patient;

    const testId = input.testId && input.testId.trim() ? input.testId.trim() : 'external-upload';
    const isPrescribed = testId !== 'external-upload' && patient.prescribedTests.includes(testId);
    const completedTests = isPrescribed
      ? Array.from(new Set([...(patient.completedTests || []), testId]))
      : patient.completedTests;

    const now = new Date();
    const nowMs = now.getTime();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const updatedTokens = isPrescribed
      ? prev.queueTokens.map(t =>
          t.patientId === patient.id && t.testId === testId && t.status !== 'cancelled'
            ? { ...t, status: 'completed' as const, completedAt: timeStr, completedAtMs: nowMs }
            : t
        )
      : prev.queueTokens;

    let nextPatients = prev.patients;
    if (isPrescribed) {
      const allDone =
        patient.prescribedTests.length > 0 &&
        patient.prescribedTests.every(id => completedTests.includes(id));
      const tempPatient: Patient = {
        ...patient,
        completedTests,
        currentLockedDestinationTestId: undefined,
      };
      const newPlan = calculateOptimalQueueRoute(
        tempPatient,
        prev.tests,
        prev.departments,
        updatedTokens,
        prev.counters
      );
      const updatedPatient: Patient = {
        ...patient,
        completedTests,
        assignedSmartRoute: newPlan.smartRouteSteps.map(s => s.testId),
        currentLockedDestinationTestId: newPlan.recommendedNextTestId,
        status: allDone ? 'all_completed' : 'in_transit',
        doctorReviewStatus: allDone ? 'reports_ready' : 'awaiting_lab_reports',
        prescribedTestItems: (patient.prescribedTestItems || []).map(item =>
          item.testId === testId ? { ...item, status: 'completed' as const, completedAt: timeStr } : item
        ),
      };
      nextPatients = [...prev.patients];
      nextPatients[patIdx] = updatedPatient;
      targetPatient = updatedPatient;
    }

    const catalogTest = isPrescribed ? prev.tests.find(t => t.id === testId) : undefined;
    const isCritical = cleanMetrics.some(m => m.flag === 'critical');

    const newReport: ClinicalReport = {
      id: `rep-ext-${nowMs}-${nextAtomicSeq()}`,
      hospitalId: prev.currentHospital.id,
      hospitalCode: prev.currentHospital.code,
      testId,
      testName: cleanTestName,
      technicalName: catalogTest?.technicalName,
      patientId: patient.id,
      patientUhid: patient.uhid,
      patientName: patient.name,
      technicianName: `Patient Upload · ${cleanLabName}`,
      counterId: 'external',
      roomNo: cleanLabName,
      timestamp: timeStr,
      createdAtMs: nowMs,
      status: 'uploaded',
      summary: cleanSummary,
      metrics: cleanMetrics,
      technicianNotes: cleanNotes || undefined,
      isCritical,
    };

    return {
      ...prev,
      patients: nextPatients,
      queueTokens: updatedTokens,
      clinicalReports: [newReport, ...prev.clinicalReports],
      toastNotification: `✓ ${cleanTestName} added to your reports`,
    };
  }, true);

  const isJsDom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const passQuery = targetPatient?.qrSessionId || targetPatient?.uhid;
  if (!isJsDom && passQuery) {
    syncExternalPatientReport(
      passQuery,
      {
        hospitalCode: state.currentHospital.code,
        testId: input.testId || 'external-upload',
        testName: cleanTestName,
        labName: cleanLabName,
        summary: cleanSummary,
        notes: cleanNotes,
        metrics: cleanMetrics,
      },
      remote => {
        upsertPublicPatientPassAction({ ...remote, isRefresh: true });
      },
      msg => showToastAction(`Report saved locally (${msg})`)
    );
  }
}

/**
 * Technician skips current token in queue:
 * Moves this token to the back of the waiting queue for this department,
 * allowing the next waiting patient to be served immediately.
 */
export function skipTokenAction(tokenId: string) {
  updateState(prev => {
    const token = prev.queueTokens.find(t => t.id === tokenId);
    if (!token) return prev;

    const deptTokens = prev.queueTokens.filter(
      t => t.departmentId === token.departmentId && (t.status === 'waiting' || t.status === 'called')
    );

    if (deptTokens.length <= 1) {
      return {
        ...prev,
        queueTokens: prev.queueTokens.map(t =>
          t.id === tokenId ? { ...t, status: 'waiting' as const, calledAt: undefined, calledAtMs: undefined } : t
        ),
        callingAlert: prev.callingAlert?.tokenNumber === token.tokenNumber ? null : prev.callingAlert,
        toastNotification: `Token ${token.tokenNumber} is the only token in queue.`
      };
    }

    const otherTokens = prev.queueTokens.filter(t => t.id !== tokenId);
    const remainingWaitingIds = otherTokens
      .filter(t => t.departmentId === token.departmentId && (t.status === 'waiting' || t.status === 'called'))
      .map(t => t.id);
    const reindexedOther = otherTokens.map(t => {
      const idx = remainingWaitingIds.indexOf(t.id);
      return idx >= 0 ? { ...t, queuePosition: idx + 1 } : t;
    });

    const updatedToken: QueueToken = {
      ...token,
      status: 'waiting',
      calledAt: undefined,
      calledAtMs: undefined,
      queuePosition: remainingWaitingIds.length + 1
    };

    return {
      ...prev,
      queueTokens: [...reindexedOther, updatedToken],
      callingAlert: prev.callingAlert?.tokenNumber === token.tokenNumber ? null : prev.callingAlert,
      toastNotification: `⏭️ Skipped token ${token.tokenNumber}. Serving next in queue.`
    };
  });
  syncTokenStatus(tokenId, 'waiting', msg => showToastAction(`DB sync warning: ${msg}`));
}

/**
 * Doctor verifies a single lab report without necessarily discharging the entire OPD visit yet
 */
export function verifyLabReportAction(reportId: string, doctorNotes: string = '') {
  let verifiedNotes = '';
  let verifiedSig = '';
  updateState(prev => {
    const target = prev.clinicalReports.find(r => r.id === reportId);
    if (!target) return prev;

    const cleanNotes = doctorNotes ? sanitizeString(doctorNotes) : target.doctorNotes;
    const signature = prev.currentUser?.name || prev.currentHospital.doctorName || 'Attending Physician';
    verifiedNotes = cleanNotes || '';
    verifiedSig = signature;

    const updatedReports = prev.clinicalReports.map(r =>
      r.id === reportId
        ? {
            ...r,
            status: 'verified_by_doctor' as const,
            doctorNotes: cleanNotes,
            doctorSignature: signature
          }
        : r
    );

    return {
      ...prev,
      clinicalReports: updatedReports,
      toastNotification: `Report verified: ${target.testName} (${target.patientName})`
    };
  }, true);
  if (verifiedSig) {
    syncVerifyReport(reportId, verifiedNotes, verifiedSig, msg => showToastAction(`DB sync warning: ${msg}`));
  }
}

/**
 * Doctor verifies reports and discharges patient (duplicate sign-off guarded)
 */
export function verifyAndDischargePatientAction(
  patientId: string,
  doctorConclusionNotes: string = '',
  options?: {
    publishFinalReport?: boolean;
    followUpDate?: string;
    handwrittenImage?: string;
    allowFollowUpUpdate?: boolean;
  }
) {
  let discharged = false;
  let sig = '';
  let resolvedMedsSummary = '';
  const cleanNotes = sanitizeString(doctorConclusionNotes);
  const cleanFollowUp = options?.followUpDate ? sanitizeString(options.followUpDate) : '';
  const cleanHandwritten = options?.handwrittenImage || '';

  updateState(prev => {
    const patIdx = prev.patients.findIndex(p => p.id === patientId);
    if (patIdx === -1) return prev;

    const patient = prev.patients[patIdx];
    if (
      !options?.allowFollowUpUpdate &&
      patient.status === 'discharged' &&
      patient.doctorReviewStatus === 'completed'
    ) {
      return prev;
    }

    discharged = true;
    const signature = prev.currentUser?.name || prev.currentHospital.doctorName || 'Attending Physician';
    sig = signature;
    const updatedPatients = [...prev.patients];
    updatedPatients[patIdx] = {
      ...patient,
      status: 'discharged',
      doctorReviewStatus: 'completed',
      notes: cleanNotes || patient.notes || ''
    };

    const verifiedExistingReports = prev.clinicalReports.map(r =>
      r.patientId === patientId
        ? {
            ...r,
            status: 'verified_by_doctor' as const,
            doctorNotes: cleanNotes || r.doctorNotes,
            doctorSignature: r.doctorSignature || signature
          }
        : r
    );

    const updatedPrescriptions =
      cleanFollowUp || cleanHandwritten
        ? prev.prescriptions.map((rx, idx) => {
            const firstMatchIdx = prev.prescriptions.findIndex(item => item.patientId === patientId);
            if (idx !== firstMatchIdx) return rx;
            return {
              ...rx,
              ...(cleanFollowUp ? { followUpDate: cleanFollowUp } : {}),
              ...(cleanHandwritten ? { handwrittenImage: cleanHandwritten } : {})
            };
          })
        : prev.prescriptions;

    const patRxList = updatedPrescriptions.filter(rx => rx.patientId === patientId);
    resolvedMedsSummary =
      patRxList
        .flatMap(rx => rx.medications.map(m => `${m.drugName} (${m.dose}, ${m.frequency} × ${m.duration})`))
        .join('; ') || 'No medicines prescribed';

    let finalReportsList = verifiedExistingReports;
    if (options?.publishFinalReport) {
      const individualPatReports = verifiedExistingReports.filter(
        r => r.patientId === patientId && r.testId !== 'final-lab-report'
      );
      const hasCriticalFinding = individualPatReports.some(
        r => r.isCritical || r.metrics.some(m => m.flag === 'critical')
      );
      const followUpDisplay = cleanFollowUp || patRxList[0]?.followUpDate || 'As advised by doctor';
      const baseFinalId = `rep-final-${patientId}`;
      const existingFinal = verifiedExistingReports.find(
        r => r.patientId === patientId && r.testId === 'final-lab-report'
      );
      const idUsedInArchive = prev.archivedVisits.some(
        v => v.patientId === patientId && v.reports.some(r => r.id === baseFinalId)
      );
      const resolvedFinalId = existingFinal?.id || (idUsedInArchive ? `${baseFinalId}-${Date.now().toString(36)}` : baseFinalId);
      const attachedPhoto = cleanHandwritten || existingFinal?.handwrittenImage || patRxList[0]?.handwrittenImage || '';

      const finalSummary = [
        cleanNotes || patient.notes || 'Clinical consultation and diagnostic review completed.',
        followUpDisplay && followUpDisplay !== 'As advised by doctor' ? `Follow-up: ${followUpDisplay}` : '',
        resolvedMedsSummary !== 'No medicines prescribed' ? `Medicines: ${resolvedMedsSummary}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      const finalReport: ClinicalReport = {
        id: resolvedFinalId,
        hospitalId: patient.hospitalId || prev.currentHospital.id,
        hospitalCode: patient.hospitalCode || prev.currentHospital.code,
        testId: 'final-lab-report',
        testName: 'Final Lab Report',
        technicalName: 'Doctor Follow-Up Summary & Prescribed Medicines',
        patientId: patient.id,
        patientUhid: patient.uhid,
        patientName: patient.name,
        technicianName: signature,
        counterId: 'opd-final',
        roomNo: patient.prescribedDoctorRoom || 'OPD Consultation',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: Date.now(),
        status: 'verified_by_doctor',
        summary: finalSummary,
        metrics: [
          {
            label: 'Diagnostic Reports Reviewed',
            value: `${individualPatReports.length}`,
            unit: 'report(s)',
            normalRange: 'Doctor Reviewed',
            flag: hasCriticalFinding ? 'high' : 'normal'
          },
          {
            label: 'Follow-Up Visit',
            value: followUpDisplay,
            unit: '',
            normalRange: 'OPD Schedule',
            flag: 'normal'
          },
          {
            label: 'Prescribed Medicines',
            value: resolvedMedsSummary.slice(0, 180),
            unit: '',
            normalRange: 'Hospital Medical / Outside Pharmacy',
            flag: 'normal'
          }
        ],
        technicianNotes: followUpDisplay ? `Next Follow-Up: ${followUpDisplay}` : undefined,
        isCritical: hasCriticalFinding,
        doctorNotes: cleanNotes || patient.notes || 'All lab findings reviewed & signed off.',
        doctorSignature: signature,
        followUpDate: cleanFollowUp || patRxList[0]?.followUpDate,
        handwrittenImage: attachedPhoto || undefined
      };

      finalReportsList = [
        finalReport,
        ...verifiedExistingReports.filter(r => r.id !== finalReport.id)
      ];
    }

    // A discharged patient must not keep occupying any diagnostic bay queue.
    // Release every still-open token so lab workstations drop the ghost row immediately.
    const cancelledTokenNumbers = new Set<string>();
    const updatedQueueTokens = prev.queueTokens.map(t => {
      if (t.patientId !== patientId || !OPEN_QUEUE_TOKEN_STATUSES.has(t.status)) return t;
      cancelledTokenNumbers.add(t.tokenNumber);
      return { ...t, status: 'cancelled' as const };
    });

    const nextCallingAlert =
      prev.callingAlert && cancelledTokenNumbers.has(prev.callingAlert.tokenNumber)
        ? null
        : prev.callingAlert;

    return {
      ...prev,
      patients: updatedPatients,
      clinicalReports: finalReportsList,
      prescriptions: updatedPrescriptions,
      queueTokens: updatedQueueTokens,
      callingAlert: nextCallingAlert,
      toastNotification: options?.publishFinalReport
        ? `Final Lab Report & medicines sent for ${patient.name}`
        : `Patient ${patient.name} (${patient.opdTokenNumber}) verified and discharged!`
    };
  }, true);
  if (discharged) {
    syncDischargePatient(
      patientId,
      cleanNotes,
      sig,
      msg => showToastAction(`DB sync warning: ${msg}`),
      {
        followUpDate: cleanFollowUp,
        handwrittenImage: cleanHandwritten,
        medicationsSummary: resolvedMedsSummary,
        publishFinalReport: Boolean(options?.publishFinalReport)
      }
    );
  }
}

/**
 * Archive completed checkup (reports, prescriptions, dispenses) into Visit History and reset patient for a brand-new checkup.
 */
export function startNewCheckupAction(
  patientId: string,
  newChiefComplaint?: string
): { success: boolean; error?: string; opdTokenNumber?: string } {
  const cleanComplaint = sanitizeString(newChiefComplaint || '').trim() || 'Follow-up / New Checkup';
  let result: { success: boolean; error?: string; opdTokenNumber?: string } = {
    success: false,
    error: 'Patient not found.',
  };
  let targetQrSession = '';
  let targetHospitalCode = '';

  updateState(prev => {
    const patIdx = prev.patients.findIndex(p => p.id === patientId);
    if (patIdx === -1) return prev;

    const target = prev.patients[patIdx];
    const isCompleted =
      target.status === 'discharged' || target.doctorReviewStatus === 'completed';
    if (!isCompleted) {
      result = {
        success: false,
        error: 'Complete the current checkup before starting a new checkup.',
      };
      return prev;
    }

    targetQrSession = target.qrSessionId;
    targetHospitalCode = target.hospitalCode || prev.currentHospital.code;
    const archiveId = `arch-${target.opdTokenNumber || 'OPD'}-${Date.now().toString(36)}`;
    const patReports = prev.clinicalReports
      .filter(r => r.patientId === patientId)
      .sort((a, b) => (a.testId === 'final-lab-report' ? 0 : 1) - (b.testId === 'final-lab-report' ? 0 : 1))
      .map(r => ({ ...r, visitArchiveId: archiveId }));
    const patRx = prev.prescriptions
      .filter(rx => rx.patientId === patientId || rx.patientUhid.toUpperCase() === target.uhid.toUpperCase())
      .map(rx => ({ ...rx, visitArchiveId: archiveId }));
    const patDisp = prev.dispenseRecords.filter(
      d => d.patientId === patientId || d.patientUhid.toUpperCase() === target.uhid.toUpperCase()
    );

    const activeFinalReport = patReports.find(r => r.testId === 'final-lab-report');
    const latestRx = patRx[0];
    const followUpDate = activeFinalReport?.followUpDate || latestRx?.followUpDate || '';

    const archivedEntry: ArchivedVisitRecord = {
      archiveId,
      patientId: target.id,
      patientUhid: target.uhid,
      patientName: target.name,
      hospitalId: target.hospitalId || prev.currentHospital.id,
      hospitalCode: targetHospitalCode,
      opdTokenNumber: target.opdTokenNumber || `OPD-${target.uhid.slice(-3)}`,
      completedAt: new Date().toISOString(),
      chiefComplaint: target.chiefComplaint || 'OPD Consultation',
      doctorName: target.prescribedDoctorName || prev.currentHospital.doctorName || 'Attending Physician',
      doctorRoom: target.prescribedDoctorRoom || prev.currentHospital.doctorRoom || '',
      doctorNotes: activeFinalReport?.doctorNotes || target.notes || '',
      followUpDate,
      diagnosis: latestRx?.diagnosis || '',
      prescribedTests: [...(target.prescribedTests || [])],
      reports: patReports,
      prescriptions: patRx,
      dispenses: patDisp,
    };

    const existingArchForPatient = prev.archivedVisits.filter(a => a.patientId === patientId).length;
    const hospPatientsCount = prev.patients.filter(p => belongsToHospital(p, prev.currentHospital)).length;
    const nextOpdToken = `OPD-${hospPatientsCount + existingArchForPatient + 20}`;

    const updatedPatients = [...prev.patients];
    updatedPatients[patIdx] = {
      ...target,
      status: 'registered',
      doctorReviewStatus: 'awaiting_prescription',
      opdTokenNumber: nextOpdToken,
      chiefComplaint: cleanComplaint,
      symptoms: cleanComplaint,
      notes: '',
      prescribedTests: [],
      prescribedTestItems: [],
      completedTests: [],
      assignedSmartRoute: [],
      activeTokenIds: {},
      currentLockedDestinationTestId: undefined,
      registrationTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    result = { success: true, opdTokenNumber: nextOpdToken };

    return {
      ...prev,
      patients: updatedPatients,
      clinicalReports: prev.clinicalReports.filter(r => r.patientId !== patientId),
      prescriptions: prev.prescriptions.filter(
        rx => rx.patientId !== patientId && rx.patientUhid.toUpperCase() !== target.uhid.toUpperCase()
      ),
      dispenseRecords: prev.dispenseRecords.filter(
        d => d.patientId !== patientId && d.patientUhid.toUpperCase() !== target.uhid.toUpperCase()
      ),
      queueTokens: prev.queueTokens.filter(t => t.patientId !== patientId),
      archivedVisits: [archivedEntry, ...prev.archivedVisits],
      callingAlert:
        prev.callingAlert?.patientId === patientId ? null : prev.callingAlert,
      toastNotification: `Previous checkup moved to History · Fresh checkup ${nextOpdToken} ready!`,
    };
  }, true);

  if (result.success) {
    syncNewPatientCheckup(
      targetQrSession,
      patientId,
      targetHospitalCode,
      cleanComplaint,
      remote => {
        upsertPublicPatientPassAction({ ...remote, isRefresh: true });
      },
      msg => showToastAction(`DB sync warning: ${msg}`)
    );
  }

  return result;
}

function buildScopedDemoDataset(
  targetHosp: Hospital,
  currentUser: Parameters<typeof createCanonicalDemoDataset>[1]
) {
  const dataset = createCanonicalDemoDataset(targetHosp, currentUser);
  const isDefault =
    targetHosp.id === DEFAULT_HOSPITAL.id ||
    targetHosp.code.toUpperCase() === DEFAULT_HOSPITAL.code.toUpperCase();
  const slug = targetHosp.code.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const nsId = (rawId: string) => (isDefault ? rawId : `${slug}__${rawId}`);

  const scopedDemoPatients = dataset.patients.map(p => {
    const mappedActiveTokens: Record<string, string> = {};
    Object.entries(p.activeTokenIds || {}).forEach(([testId, tokId]) => {
      mappedActiveTokens[testId] = nsId(tokId);
    });
    return {
      ...p,
      id: nsId(p.id),
      uhid: isDefault ? p.uhid : `${p.uhid}-${targetHosp.code}`,
      qrSessionId: isDefault ? p.qrSessionId : `${p.qrSessionId}-${targetHosp.code}`,
      activeTokenIds: mappedActiveTokens,
      hospitalId: targetHosp.id,
      hospitalCode: targetHosp.code
    };
  });

  const scopedDemoTokens = dataset.queueTokens.map(t => ({
    ...t,
    id: nsId(t.id),
    patientId: nsId(t.patientId),
    patientUhid: isDefault ? t.patientUhid : `${t.patientUhid}-${targetHosp.code}`,
    hospitalId: targetHosp.id,
    hospitalCode: targetHosp.code
  }));

  const scopedDemoReports = dataset.clinicalReports.map(r => ({
    ...r,
    id: nsId(r.id),
    patientId: nsId(r.patientId),
    patientUhid: isDefault ? r.patientUhid : `${r.patientUhid}-${targetHosp.code}`,
    hospitalId: targetHosp.id,
    hospitalCode: targetHosp.code
  }));

  const scopedDemoPrescriptions = dataset.prescriptions.map(rx => ({
    ...rx,
    id: nsId(rx.id),
    patientId: nsId(rx.patientId),
    patientUhid: isDefault ? rx.patientUhid : `${rx.patientUhid}-${targetHosp.code}`,
    hospitalId: targetHosp.id,
    hospitalCode: targetHosp.code
  }));

  return {
    demoPatIds: new Set(scopedDemoPatients.map(p => p.id)),
    demoTokIds: new Set(scopedDemoTokens.map(t => t.id)),
    demoRepIds: new Set(scopedDemoReports.map(r => r.id)),
    demoRxIds: new Set(scopedDemoPrescriptions.map(rx => rx.id)),
    scopedDemoPatients,
    scopedDemoTokens,
    scopedDemoReports,
    scopedDemoPrescriptions,
  };
}

/**
 * Load Demo Scenario (Rameshwar Sharma) — isolated to DEFAULT_HOSPITAL (MAX-01)
 */
export function loadDemoScenarioAction() {
  const nextHistory = pushNavigationHistory('Previous View');
  updateState(prev => {
    const targetHosp = DEFAULT_HOSPITAL;
    const {
      demoPatIds,
      demoTokIds,
      demoRepIds,
      demoRxIds,
      scopedDemoPatients,
      scopedDemoTokens,
      scopedDemoReports,
      scopedDemoPrescriptions,
    } = buildScopedDemoDataset(targetHosp, prev.currentUser);

    const dynamicPatients = prev.patients.filter(p => !belongsToHospital(p, targetHosp) || !demoPatIds.has(p.id));
    const dynamicTokens = prev.queueTokens.filter(t => !belongsToHospital(t, targetHosp) || !demoTokIds.has(t.id));
    const dynamicReports = prev.clinicalReports.filter(r => !belongsToHospital(r, targetHosp) || !demoRepIds.has(r.id));
    const dynamicPrescriptions = prev.prescriptions.filter(rx => !belongsToHospital(rx, targetHosp) || !demoRxIds.has(rx.id));
    const rameshwar = scopedDemoPatients.find(p => p.id === 'pat-rameshwar') || scopedDemoPatients[0];

    return {
      ...prev,
      navigationHistory: nextHistory,
      currentHospital: targetHosp,
      departments: getDepartmentsForHospital(targetHosp.code || targetHosp.id),
      counters: getCountersForHospital(targetHosp.code || targetHosp.id),
      patients: [...scopedDemoPatients, ...dynamicPatients],
      queueTokens: [...scopedDemoTokens, ...dynamicTokens],
      clinicalReports: [...scopedDemoReports, ...dynamicReports],
      prescriptions: [...scopedDemoPrescriptions, ...dynamicPrescriptions],
      selectedPatientId: rameshwar.id,
      activeRole: 'patient',
      currentUser: {
        id: rameshwar.id,
        role: 'patient',
        name: rameshwar.name,
        identifier: rameshwar.uhid,
        subtitle: rameshwar.qrSessionId
      },
      toastNotification: 'Demo Scenario Loaded: Rameshwar Sharma (QC-9411) active on Live Boarding Pass!'
    };
  }, true);
}

function hospitalTokenSignature(tokens: QueueToken[]): string {
  return tokens
    .map(t => `${t.id}:${t.departmentId}:${t.status}:${t.queuePosition ?? ''}:${t.counterId || ''}:${t.roomNo || ''}`)
    .sort()
    .join('|');
}

function hospitalPatientSignature(patients: Patient[]): string {
  return patients
    .map(p => `${p.id}:${p.status}:${p.doctorReviewStatus}:${p.prescribedTests.join(',')}:${p.completedTests.join(',')}:${p.currentLockedDestinationTestId || ''}`)
    .sort()
    .join('|');
}

export function hydrateHospitalWorkspaceAction(snapshot: {
  patients: Patient[];
  queueTokens: QueueToken[];
  clinicalReports: ClinicalReport[];
  prescriptions: Prescription[];
  dispenseRecords: PharmacyDispenseRecord[];
  archivedVisits?: ArchivedVisitRecord[];
}) {
  if (hasPendingSync()) return;
  updateState(prev => {
    const activeHosp = prev.currentHospital;
    const prevScopedPatients = prev.patients.filter(p => belongsToHospital(p, activeHosp));
    const prevScopedTokens = prev.queueTokens.filter(t => belongsToHospital(t, activeHosp));
    const prevScopedReports = prev.clinicalReports.filter(r => belongsToHospital(r, activeHosp));
    const prevScopedRx = prev.prescriptions.filter(rx => belongsToHospital(rx, activeHosp));
    const prevScopedDisp = prev.dispenseRecords.filter(d => belongsToHospital(d, activeHosp));
    const prevScopedArchived = prev.archivedVisits.filter(a => belongsToHospital(a, activeHosp));
    const incomingArchived = snapshot.archivedVisits ?? prevScopedArchived;

    const prevRxSig = prevScopedRx.map(rx => `${rx.id}:${rx.status}:${rx.medications.map(m => `${m.id}:${Boolean(m.dispensed)}`).join(',')}`).sort().join('|');
    const nextRxSig = snapshot.prescriptions.map(rx => `${rx.id}:${rx.status}:${rx.medications.map(m => `${m.id}:${Boolean(m.dispensed)}`).join(',')}`).sort().join('|');
    const prevArchSig = prevScopedArchived.map(a => a.archiveId).sort().join('|');
    const nextArchSig = incomingArchived.map(a => a.archiveId).sort().join('|');

    if (
      hospitalPatientSignature(prevScopedPatients) === hospitalPatientSignature(snapshot.patients) &&
      hospitalTokenSignature(prevScopedTokens) === hospitalTokenSignature(snapshot.queueTokens) &&
      prevScopedReports.map(r => `${r.id}:${r.status}`).sort().join('|') === snapshot.clinicalReports.map(r => `${r.id}:${r.status}`).sort().join('|') &&
      prevRxSig === nextRxSig &&
      prevScopedDisp.length === snapshot.dispenseRecords.length &&
      prevArchSig === nextArchSig
    ) {
      return prev;
    }

    const otherPatients = prev.patients.filter(p => !belongsToHospital(p, activeHosp));
    const otherTokens = prev.queueTokens.filter(t => !belongsToHospital(t, activeHosp));
    const otherReports = prev.clinicalReports.filter(r => !belongsToHospital(r, activeHosp));
    const otherPrescriptions = prev.prescriptions.filter(rx => !belongsToHospital(rx, activeHosp));
    const otherDispenses = prev.dispenseRecords.filter(d => !belongsToHospital(d, activeHosp));
    const otherArchived = prev.archivedVisits.filter(a => !belongsToHospital(a, activeHosp));

    return {
      ...prev,
      patients: [...snapshot.patients, ...otherPatients],
      queueTokens: [...snapshot.queueTokens, ...otherTokens],
      clinicalReports: [...snapshot.clinicalReports, ...otherReports],
      prescriptions: [...snapshot.prescriptions, ...otherPrescriptions],
      dispenseRecords: [...snapshot.dispenseRecords, ...otherDispenses],
      archivedVisits: [...incomingArchived, ...otherArchived],
    };
  }, true, true);
}

export function upsertPublicPatientPassAction(payload: {
  hospitalCode?: string;
  fetchedAt?: string;
  patient: Patient;
  tokens: QueueToken[];
  hospitalActiveTokens?: QueueToken[];
  reports: ClinicalReport[];
  prescriptions: Prescription[];
  dispenses: PharmacyDispenseRecord[];
  archivedVisits?: ArchivedVisitRecord[];
  isRefresh?: boolean;
}) {
  if (payload.hospitalCode && !payload.isRefresh) {
    setHospitalByCodeAction(payload.hospitalCode);
  }
  const nextHistory = payload.isRefresh ? state.navigationHistory : pushNavigationHistory('Sign In Gate');
  updateState(prev => {
    const p = payload.patient;
    const targetHospRef: Hospital = payload.hospitalCode
      ? { ...prev.currentHospital, id: p.hospitalId || prev.currentHospital.id, code: payload.hospitalCode }
      : prev.currentHospital;

    const sameHospitalCheck = (rec: { hospitalId?: string; hospitalCode?: string }) =>
      belongsToHospital(rec, prev.currentHospital) || belongsToHospital(rec, targetHospRef);

    const otherHospitalTokens = prev.queueTokens.filter(
      t => t.patientId !== p.id && !sameHospitalCheck(t)
    );
    const activeHospitalPeerTokens = Array.isArray(payload.hospitalActiveTokens)
      ? payload.hospitalActiveTokens
      : prev.queueTokens.filter(t => t.patientId !== p.id && sameHospitalCheck(t));

    // Deduplicate strictly by token id so peer/self tokens never double-count
    const seenTokIds = new Set<string>();
    const dedupedHospitalTokens = [...payload.tokens, ...activeHospitalPeerTokens].filter(t => {
      if (seenTokIds.has(t.id)) return false;
      seenTokIds.add(t.id);
      return true;
    });
    const nextTokens = [...dedupedHospitalTokens, ...otherHospitalTokens];

    // If periodic background poll has zero clinical/queue changes, avoid mutating array identity or broadcasting across tabs
    if (payload.isRefresh) {
      const existingPatient = prev.patients.find(x => x.id === p.id || x.uhid === p.uhid);
      const prevHospTokens = prev.queueTokens.filter(t => t.patientId === p.id || sameHospitalCheck(t));
      const prevPatientReports = prev.clinicalReports.filter(r => r.patientId === p.id);
      const prevPatientRx = prev.prescriptions.filter(rx => rx.patientId === p.id);
      const prevPatientDisp = prev.dispenseRecords.filter(d => d.patientId === p.id);
      const prevPatientArch = prev.archivedVisits.filter(a => a.patientId === p.id);
      const incomingArchList = payload.archivedVisits ?? prevPatientArch;

      const patientUnchanged =
        Boolean(existingPatient) &&
        hospitalPatientSignature([existingPatient!]) === hospitalPatientSignature([p]);
      const tokensUnchanged =
        hospitalTokenSignature(prevHospTokens) === hospitalTokenSignature(dedupedHospitalTokens);
      const reportsUnchanged =
        prevPatientReports.map(r => `${r.id}:${r.status}`).sort().join('|') ===
        payload.reports.map(r => `${r.id}:${r.status}`).sort().join('|');
      const rxUnchanged =
        prevPatientRx.map(rx => `${rx.id}:${rx.status}:${rx.medications.map(m => `${m.id}:${Boolean(m.dispensed)}`).join(',')}`).sort().join('|') ===
        payload.prescriptions.map(rx => `${rx.id}:${rx.status}:${rx.medications.map(m => `${m.id}:${Boolean(m.dispensed)}`).join(',')}`).sort().join('|');
      const dispUnchanged = prevPatientDisp.length === payload.dispenses.length;
      const archUnchanged =
        prevPatientArch.map(a => a.archiveId).sort().join('|') ===
        incomingArchList.map(a => a.archiveId).sort().join('|');

      if (patientUnchanged && tokensUnchanged && reportsUnchanged && rxUnchanged && dispUnchanged && archUnchanged) {
        return prev;
      }
    }

    const nextPatients = [p, ...prev.patients.filter(x => x.id !== p.id && x.uhid !== p.uhid)];
    const nextReports = [...payload.reports, ...prev.clinicalReports.filter(r => r.patientId !== p.id)];
    const nextRx = [...payload.prescriptions, ...prev.prescriptions.filter(rx => rx.patientId !== p.id)];
    const nextDisp = [...payload.dispenses, ...prev.dispenseRecords.filter(d => d.patientId !== p.id)];
    const nextArchived =
      payload.archivedVisits !== undefined
        ? [...payload.archivedVisits, ...prev.archivedVisits.filter(a => a.patientId !== p.id)]
        : prev.archivedVisits;

    const parsedFetchedMs = payload.fetchedAt ? Date.parse(payload.fetchedAt) : NaN;
    const nextUpdatedMs = Number.isFinite(parsedFetchedMs) ? parsedFetchedMs : Date.now();

    const calledTok = payload.tokens.find(t => t.status === 'called');
    const dept = calledTok ? prev.departments.find(d => d.id === calledTok.departmentId) : undefined;
    const counter = calledTok ? prev.counters.find(c => c.id === calledTok.counterId) : undefined;

    return {
      ...prev,
      updatedAtMs: nextUpdatedMs,
      lastQueueSyncAt: payload.fetchedAt || new Date().toISOString(),
      navigationHistory: nextHistory,
      patients: nextPatients,
      queueTokens: nextTokens,
      clinicalReports: nextReports,
      prescriptions: nextRx,
      dispenseRecords: nextDisp,
      archivedVisits: nextArchived,
      selectedPatientId: p.id,
      activeRole: 'patient',
      callingAlert: calledTok
        ? {
            tokenNumber: calledTok.tokenNumber,
            patientId: p.id,
            patientName: p.name,
            roomNo: calledTok.roomNo || dept?.location.room || '',
            counterName: counter?.name || dept?.name || 'Diagnostic Station',
          }
        : prev.callingAlert?.patientId === p.id
          ? null
          : prev.callingAlert,
      currentUser: {
        id: p.id,
        role: 'patient',
        name: p.name,
        identifier: p.uhid,
        subtitle: p.qrSessionId,
      },
      ...(payload.isRefresh ? {} : { toastNotification: `Live pass loaded: ${p.name} (${p.uhid})` }),
    };
  }, true, true);
}

/**
 * Local fallback / offline registration when patient registers for a chosen hospital
 */
export function registerPublicPatientAction(data: {
  hospitalCode: string;
  name: string;
  email: string;
  contact: string;
  age: number | string;
  gender: 'Male' | 'Female' | 'Other';
  chiefComplaint?: string;
}): Patient {
  const cleanEmail = sanitizeString(data.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address');
  }

  const targetHospital = findHospitalByQuery(data.hospitalCode) || state.currentHospital;
  const scopedSnapshot: HospitalStoreState = {
    ...state,
    currentHospital: targetHospital,
    currentUser: null,
  };
  const newPatient = buildPatient(
    {
      name: data.name,
      age: data.age,
      gender: data.gender,
      contact: data.contact,
      email: cleanEmail,
      chiefComplaint: data.chiefComplaint || 'OPD Consultation',
    },
    scopedSnapshot
  );

  const nextHistory = pushNavigationHistory('Sign In Gate');
  updateState(prev => ({
    ...prev,
    currentHospital: targetHospital,
    departments: getDepartmentsForHospital(targetHospital.code || targetHospital.id),
    counters: getCountersForHospital(targetHospital.code || targetHospital.id),
    navigationHistory: nextHistory,
    patients: [newPatient, ...prev.patients],
    selectedPatientId: newPatient.id,
    activeRole: 'patient',
    currentUser: {
      id: newPatient.id,
      role: 'patient',
      name: newPatient.name,
      identifier: newPatient.uhid,
      subtitle: newPatient.qrSessionId,
    },
    toastNotification: `Registered at ${targetHospital.shortName} · Token ${newPatient.opdTokenNumber}`,
  }), true);

  return newPatient;
}

/**
 * Load Doctor OPD Demo Queue via canonical dataset factory (non-destructive for dynamic patients)
 */
export function loadDoctorDemoPatientsAction() {
  updateState(prev => {
    const activeHosp = prev.currentHospital;
    const {
      demoPatIds,
      demoTokIds,
      demoRepIds,
      demoRxIds,
      scopedDemoPatients,
      scopedDemoTokens,
      scopedDemoReports,
      scopedDemoPrescriptions,
    } = buildScopedDemoDataset(activeHosp, prev.currentUser);

    const dynamicPatients = prev.patients.filter(p => !belongsToHospital(p, activeHosp) || !demoPatIds.has(p.id));
    const dynamicTokens = prev.queueTokens.filter(t => !belongsToHospital(t, activeHosp) || !demoTokIds.has(t.id));
    const dynamicReports = prev.clinicalReports.filter(r => !belongsToHospital(r, activeHosp) || !demoRepIds.has(r.id));
    const dynamicPrescriptions = prev.prescriptions.filter(rx => !belongsToHospital(rx, activeHosp) || !demoRxIds.has(rx.id));

    return {
      ...prev,
      patients: [...scopedDemoPatients, ...dynamicPatients],
      queueTokens: [...scopedDemoTokens, ...dynamicTokens],
      clinicalReports: [...scopedDemoReports, ...dynamicReports],
      prescriptions: [...scopedDemoPrescriptions, ...dynamicPrescriptions],
      selectedPatientId: scopedDemoPatients[0]?.id || null,
      toastNotification: `Sample OPD queue loaded with ${scopedDemoPatients.length} canonical clinical cases.`
    };
  }, true);
}

/**
 * Reset to pristine clean slate
 */
export function resetToCleanSlateAction() {
  updateState(prev => ({
    ...prev,
    patients: [],
    queueTokens: [],
    clinicalReports: [],
    prescriptions: [],
    dispenseRecords: [],
    archivedVisits: [],
    selectedPatientId: null,
    activeRole: 'doctor',
    navigationHistory: [],
    callingAlert: null,
    currentUser: {
      id: 'doc-verma',
      role: 'doctor',
      name: 'Dr. Rajesh Verma',
      identifier: 'Room 104',
      subtitle: 'Cardiologist & General Physician'
    },
    toastNotification: 'Clean slate restored. Zero walk-ins.'
  }), true);
}

/**
 * Resolve and switch hospital tenant by hospital ID
 */
export function setHospitalByIdAction(hospitalId: string) {
  const found = findHospitalByQuery(hospitalId) || REGISTERED_HOSPITALS.find(
    h => h.id === hospitalId || h.code.toUpperCase() === hospitalId.toUpperCase()
  );
  if (found) {
    updateState(prev => {
      let updatedUser = prev.currentUser;
      if (prev.currentUser && prev.currentUser.role === 'doctor') {
        const resolvedGender = found.doctorGender || 'Female';
        const resolvedAvatar = found.doctorAvatar || resolveIndianDoctorAvatar(found.doctorName, resolvedGender);
        updatedUser = {
          ...prev.currentUser,
          name: found.doctorName || 'Attending Physician',
          identifier: found.doctorRoom || 'Chamber 101',
          subtitle: `${found.name} (${found.code})`,
          avatar: resolvedAvatar,
          gender: resolvedGender
        };
      }
      return {
        ...prev,
        currentHospital: found,
        currentUser: updatedUser,
        departments: getDepartmentsForHospital(found.code || found.id),
        counters: getCountersForHospital(found.code || found.id)
      };
    }, true);
  }
}

/**
 * Resolve and switch hospital tenant by hospital code (URL or first visit)
 */
export function setHospitalByCodeAction(code: string) {
  const clean = code.trim();
  const found = findHospitalByQuery(clean);
  const targetHosp = found || {
    ...DEFAULT_HOSPITAL,
    id: `hosp-${clean.toLowerCase().replace(/[\s-]+/g, '')}`,
    code: clean.toUpperCase(),
    name: DEFAULT_HOSPITAL.name,
    shortName: DEFAULT_HOSPITAL.shortName
  };
  updateState(prev => {
    let updatedUser = prev.currentUser;
    if (prev.currentUser && prev.currentUser.role === 'doctor') {
      const resolvedGender = targetHosp.doctorGender || 'Female';
      const resolvedAvatar = targetHosp.doctorAvatar || resolveIndianDoctorAvatar(targetHosp.doctorName, resolvedGender);
      updatedUser = {
        ...prev.currentUser,
        name: targetHosp.doctorName || 'Attending Physician',
        identifier: targetHosp.doctorRoom || 'Chamber 101',
        subtitle: `${targetHosp.name} (${targetHosp.code})`,
        avatar: resolvedAvatar,
        gender: resolvedGender
      };
    }
    return {
      ...prev,
      currentHospital: targetHosp,
      currentUser: updatedUser,
      selectedPatientId: resolveSelectedPatient(prev.patients, prev.selectedPatientId, prev.activeRole, targetHosp)?.id ?? null,
      callingAlert: null,
      departments: getDepartmentsForHospital(targetHosp.code || targetHosp.id),
      counters: getCountersForHospital(targetHosp.code || targetHosp.id)
    };
  }, true);
}

/**
 * Doctor / Staff authentication
 */
/**
 * Resolves authentic photorealistic Indian doctor profile avatar
 */
export function resolveIndianDoctorAvatar(docName?: string, gender?: string): string {
  const name = (docName || '').toLowerCase();
  const isFemale = gender === 'Female' || /ananya|sunita|meenakshi|pooja|priya|neha|dr\.\s*(mrs|ms|miss)/i.test(name);
  const isSeniorMale = /singhal|sharma|kumar|verma|joshi|gupta|sen/i.test(name) && /r\.?\s*k|senior|distinguished|prof/i.test(name);
  
  if (isFemale) {
    return /sunita|resident|young/i.test(name) ? '/doctors/doctor_female_2.jpg' : '/doctors/doctor_female_1.jpg';
  }
  return isSeniorMale ? '/doctors/doctor_male_2.jpg' : '/doctors/doctor_male_1.jpg';
}

export function loginDoctorAction(
  doctorName: string,
  clinicName?: string,
  roomNo?: string,
  mobile?: string,
  assistantName?: string,
  pin?: string,
  hospitalId?: string,
  options?: { preserveBackendSession?: boolean }
): { success: boolean; error?: string } {
  if (pin !== undefined && pin.trim() !== '' && pin.trim() !== '1234') {
    return { success: false, error: 'Invalid PIN. Please try again.' };
  }

  const targetHosp = hospitalId
    ? (findHospitalByQuery(hospitalId) || REGISTERED_HOSPITALS.find(h => h.id === hospitalId || h.code.toUpperCase() === hospitalId.toUpperCase()) || state.currentHospital)
    : state.currentHospital;

  const cleanDoc = doctorName.trim() || targetHosp.doctorName || 'Attending Physician';
  const cleanClinic = targetHosp.name;
  const cleanRoom = roomNo?.trim() || targetHosp.doctorRoom || 'Chamber 101';
  const displayName = assistantName?.trim()
    ? `${cleanDoc} (Asst: ${assistantName.trim()})`
    : cleanDoc;

  const resolvedGender = (targetHosp.doctorName === cleanDoc && targetHosp.doctorGender)
    ? targetHosp.doctorGender
    : (/ananya|sunita|meenakshi|pooja|priya|neha/i.test(cleanDoc) ? 'Female' : 'Male');
  const resolvedAvatar = (targetHosp.doctorName === cleanDoc && targetHosp.doctorAvatar)
    ? targetHosp.doctorAvatar
    : resolveIndianDoctorAvatar(cleanDoc, resolvedGender);
  
  const nextHistory = pushNavigationHistory('Sign In Gate');
  if (!options?.preserveBackendSession) clearTokens();

  updateState(prev => ({
    ...prev,
    navigationHistory: nextHistory,
    currentHospital: targetHosp,
    departments: getDepartmentsForHospital(targetHosp.code || targetHosp.id),
    counters: getCountersForHospital(targetHosp.code || targetHosp.id),
    selectedPatientId: resolveSelectedPatient(prev.patients, null, 'doctor', targetHosp)?.id ?? null,
    callingAlert: null,
    currentUser: {
      id: `doc-${Date.now()}`,
      role: 'doctor',
      name: displayName,
      identifier: cleanRoom,
      designation: targetHosp.doctorDesignation || 'Consultant Physician',
      subtitle: `${cleanClinic} (${targetHosp.code})`,
      avatar: resolvedAvatar,
      gender: resolvedGender
    },
    activeRole: 'doctor',
    doctorView: 'dashboard',
    toastNotification: `Signed in: ${displayName} • ${targetHosp.shortName}`
  }), true);

  persistDoctorTabNav('dashboard', state.doctorSidebarExpanded, state.selectedPatientId);

  return { success: true };
}

/**
 * Explicit Diagnostic Bay / Lab Technician Sign In
 */
export function loginLabTechAction(
  techName: string,
  departmentId: string,
  pin?: string,
  hospitalId?: string,
  options?: { preserveBackendSession?: boolean }
): { success: boolean; error?: string } {
  if (pin !== undefined && pin.trim() !== '' && pin.trim() !== '1234') {
    return { success: false, error: 'Invalid PIN. Please try again.' };
  }

  const targetHosp = hospitalId
    ? (findHospitalByQuery(hospitalId) || REGISTERED_HOSPITALS.find(h => h.id === hospitalId || h.code.toUpperCase() === hospitalId.toUpperCase()) || state.currentHospital)
    : state.currentHospital;

  const cleanTech = techName.trim() || 'Lab Technician';
  const targetDepts = getDepartmentsForHospital(targetHosp.code || targetHosp.id);
  const targetCounters = getCountersForHospital(targetHosp.code || targetHosp.id);
  const dept = targetDepts.find(d => d.id === departmentId) || targetDepts[0];
  const counter = targetCounters.find(c => c.departmentId === dept.id);

  const nextHistory = pushNavigationHistory('Sign In Gate');
  if (!options?.preserveBackendSession) clearTokens();

  updateState(prev => ({
    ...prev,
    navigationHistory: nextHistory,
    currentHospital: targetHosp,
    departments: targetDepts,
    counters: targetCounters,
    selectedPatientId: resolveSelectedPatient(prev.patients, null, 'doctor', targetHosp)?.id ?? null,
    callingAlert: null,
    activeBayDepartmentId: dept.id,
    currentUser: {
      id: counter?.id || `tech-${Date.now()}`,
      role: 'lab_tech',
      name: cleanTech,
      identifier: dept.location.room,
      subtitle: `${dept.name} • ${targetHosp.shortName}`,
      assignedBayDepartmentId: dept.id
    },
    activeRole: 'lab_tech',
    toastNotification: `Workstation Active: ${cleanTech} (${dept.name}) • ${targetHosp.shortName}`
  }), true);

  return { success: true };
}

/**
 * Explicit Pharmacist Sign In
 */
export function loginPharmacistAction(
  pharmacistName: string,
  pharmacyName: string = 'Hospital Pharmacy',
  pin?: string,
  hospitalId?: string,
  options?: { preserveBackendSession?: boolean }
): { success: boolean; error?: string } {
  if (pin !== undefined && pin.trim() !== '' && pin.trim() !== '1234') {
    return { success: false, error: 'Invalid PIN. Please try again.' };
  }

  const targetHosp = hospitalId
    ? (findHospitalByQuery(hospitalId) || REGISTERED_HOSPITALS.find(h => h.id === hospitalId || h.code.toUpperCase() === hospitalId.toUpperCase()) || state.currentHospital)
    : state.currentHospital;

  const cleanPharmacist = sanitizeString(pharmacistName) || 'Duty Pharmacist';
  const cleanPharmacy = sanitizeString(pharmacyName) || `${targetHosp.shortName} Pharmacy`;
  const nextHistory = pushNavigationHistory('Sign In Gate');
  if (!options?.preserveBackendSession) clearTokens();

  updateState(prev => ({
    ...prev,
    navigationHistory: nextHistory,
    currentHospital: targetHosp,
    departments: getDepartmentsForHospital(targetHosp.code || targetHosp.id),
    counters: getCountersForHospital(targetHosp.code || targetHosp.id),
    selectedPatientId: resolveSelectedPatient(prev.patients, null, 'doctor', targetHosp)?.id ?? null,
    callingAlert: null,
    currentUser: {
      id: `pharm-${Date.now()}-${nextAtomicSeq()}`,
      role: 'pharmacist',
      name: cleanPharmacist,
      identifier: cleanPharmacy,
      subtitle: `${cleanPharmacy} • ${targetHosp.shortName}`
    },
    activeRole: 'pharmacist',
    toastNotification: `Pharmacy Active: ${cleanPharmacist} (${cleanPharmacy})`
  }), true);

  return { success: true };
}

function buildMedicationFingerprint(medications: IssueMedicationInput[]): string {
  return medications
    .map(m => `${(m.drugName || '').trim().toLowerCase()}|${(m.dose || '').trim().toLowerCase()}|${(m.frequency || '').trim().toLowerCase()}|${(m.duration || '').trim().toLowerCase()}`)
    .join(';');
}

/**
 * Doctor issues a structured digital prescription for a patient (duplicate-submit protected)
 */
export function issuePrescriptionAction(
  patientId: string,
  medications: IssueMedicationInput[],
  clinicalNotes: string = '',
  diagnosis?: string,
  followUpDate?: string,
  handwrittenImage?: string
): Prescription | null {
  if (!medications || medications.length === 0) return null;
  const targetPatient = state.patients.find(p => p.id === patientId);
  if (!targetPatient) return null;

  const nowMs = Date.now();
  const cleanNotes = clinicalNotes ? sanitizeString(clinicalNotes) : '';
  const cleanDiagnosis = diagnosis ? sanitizeString(diagnosis) : targetPatient.chiefComplaint;
  const fingerprint = buildMedicationFingerprint(medications);

  // Duplicate-submission protection: reject rapid identical double-submit within 3s
  const recentSamePatientRx = state.prescriptions.find(rx => rx.patientId === patientId);
  if (recentSamePatientRx) {
    const issuedMs = Date.parse(recentSamePatientRx.issuedAt);
    if (
      Number.isFinite(issuedMs) &&
      nowMs - issuedMs < 3000 &&
      buildMedicationFingerprint(recentSamePatientRx.medications) === fingerprint &&
      (recentSamePatientRx.clinicalNotes || '') === cleanNotes &&
      (recentSamePatientRx.diagnosis || '') === (cleanDiagnosis || '')
    ) {
      return recentSamePatientRx;
    }
  }

  let createdRx: Prescription | null = null;
  updateState(prev => {
    const pat = prev.patients.find(p => p.id === patientId);
    if (!pat) return prev;

    const docId = prev.currentUser?.role === 'doctor' ? prev.currentUser.id : pat.prescribedDoctorId;
    const docName = prev.currentUser?.role === 'doctor' ? prev.currentUser.name : pat.prescribedDoctorName;
    const seq = nextAtomicSeq();

    const structuredMeds: MedicationItem[] = medications.map((m, idx) => ({
      id: m.id || `med-${nowMs}-${seq}-${idx + 1}`,
      drugName: sanitizeString(m.drugName),
      genericName: m.genericName ? sanitizeString(m.genericName) : undefined,
      dose: sanitizeString(m.dose),
      frequency: sanitizeString(m.frequency),
      duration: sanitizeString(m.duration),
      route: sanitizeString(m.route || 'Oral'),
      instructions: m.instructions ? sanitizeString(m.instructions) : undefined,
      quantity: m.quantity ? sanitizeString(m.quantity) : undefined,
      dispensed: Boolean(m.dispensed),
      dispensedAt: m.dispensedAt
    }));

    const newRx: Prescription = {
      id: `RX-${pat.uhid.replace('QC-', '')}-${seq}`,
      patientId: pat.id,
      patientName: pat.name,
      patientUhid: pat.uhid,
      doctorId: docId || 'doc-on-duty',
      doctorName: docName || prev.currentHospital.doctorName || 'Attending Physician',
      hospitalId: prev.currentHospital.id,
      hospitalCode: prev.currentHospital.code,
      issuedAt: new Date(nowMs).toISOString(),
      validUntil: new Date(nowMs + 30 * 24 * 60 * 60_000).toISOString(),
      medications: structuredMeds,
      clinicalNotes: cleanNotes || undefined,
      diagnosis: cleanDiagnosis,
      followUpDate: followUpDate ? sanitizeString(followUpDate) : undefined,
      handwrittenImage: handwrittenImage || undefined,
      status: structuredMeds.every(m => m.dispensed)
        ? 'fully_dispensed'
        : structuredMeds.some(m => m.dispensed)
          ? 'partially_dispensed'
          : 'active'
    };

    createdRx = newRx;
    return {
      ...prev,
      prescriptions: [newRx, ...prev.prescriptions],
      toastNotification: `Digital prescription ${newRx.id} issued for ${pat.name}`
    };
  }, true);

  if (createdRx) {
    syncPrescriptionCreate(createdRx, msg => showToastAction(`DB sync warning: ${msg}`));
  }
  return createdRx;
}

/**
 * Pharmacist dispenses selected medications for a prescription (duplicate-dispense guarded)
 */
export function dispenseMedicationsAction(
  prescriptionId: string,
  medicationIds: string[],
  pharmacistName?: string,
  pharmacyName?: string,
  notes?: string
): PharmacyDispenseRecord | null {
  if (!medicationIds || medicationIds.length === 0) return null;

  let createdRecord: PharmacyDispenseRecord | null = null;
  let syncedPharmacyName = `${state.currentHospital.shortName} Pharmacy`;
  updateState(prev => {
    const rxIdx = prev.prescriptions.findIndex(rx => rx.id === prescriptionId);
    if (rxIdx === -1) return prev;

    const rx = prev.prescriptions[rxIdx];
    const nowMs = Date.now();
    const validUntilMs = rx.validUntil ? Date.parse(rx.validUntil) : NaN;
    const isExpired = rx.status === 'expired' || (Number.isFinite(validUntilMs) && validUntilMs < nowMs);
    if (rx.status === 'fully_dispensed' || isExpired) {
      if (isExpired && rx.status !== 'expired') {
        const expiredList = [...prev.prescriptions];
        expiredList[rxIdx] = { ...rx, status: 'expired' };
        return {
          ...prev,
          prescriptions: expiredList,
          toastNotification: `Prescription ${rx.id} has expired and cannot be dispensed.`
        };
      }
      return prev;
    }

    const requestedSet = new Set(medicationIds);
    const newlyDispensedMeds = rx.medications.filter(m => requestedSet.has(m.id) && !m.dispensed);
    if (newlyDispensedMeds.length === 0) return prev;

    const nowIso = new Date(nowMs).toISOString();
    const resolvedPharmacist = sanitizeString(
      pharmacistName ||
      (prev.currentUser?.role === 'pharmacist' ? prev.currentUser.name : 'Duty Pharmacist')
    );
    const resolvedPharmacy = sanitizeString(
      pharmacyName ||
      (prev.currentUser?.role === 'pharmacist' ? prev.currentUser.identifier : `${prev.currentHospital.shortName} Pharmacy`)
    );

    const newlyDispensedIds = new Set(newlyDispensedMeds.map(m => m.id));
    const updatedMedications = rx.medications.map(m =>
      newlyDispensedIds.has(m.id) ? { ...m, dispensed: true, dispensedAt: nowIso } : m
    );

    const allDispensed = updatedMedications.every(m => Boolean(m.dispensed));
    const someDispensed = updatedMedications.some(m => Boolean(m.dispensed));
    const nextRxStatus: Prescription['status'] = allDispensed
      ? 'fully_dispensed'
      : someDispensed
        ? 'partially_dispensed'
        : 'active';

    const updatedRx: Prescription = {
      ...rx,
      medications: updatedMedications,
      status: nextRxStatus,
      dispensedAt: nowIso,
      dispensedBy: resolvedPharmacist,
      dispensedPharmacy: resolvedPharmacy
    };

    const nextPrescriptions = [...prev.prescriptions];
    nextPrescriptions[rxIdx] = updatedRx;

    const record: PharmacyDispenseRecord = {
      id: `disp-${nowMs}-${nextAtomicSeq()}`,
      prescriptionId: rx.id,
      patientId: rx.patientId,
      patientName: rx.patientName,
      patientUhid: rx.patientUhid,
      hospitalId: rx.hospitalId || prev.currentHospital.id,
      hospitalCode: rx.hospitalCode || prev.currentHospital.code,
      pharmacistName: resolvedPharmacist,
      pharmacyName: resolvedPharmacy,
      dispensedAt: nowIso,
      medicationsDispensed: newlyDispensedMeds.map(m => `${m.drugName} (${m.dose})`),
      notes: notes ? sanitizeString(notes) : undefined
    };

    createdRecord = record;
    syncedPharmacyName = resolvedPharmacy;
    return {
      ...prev,
      prescriptions: nextPrescriptions,
      dispenseRecords: [record, ...prev.dispenseRecords],
      toastNotification: `Dispensed ${newlyDispensedMeds.length} medication(s) for ${rx.patientName} (${nextRxStatus.replace('_', ' ')})`
    };
  }, true);

  if (createdRecord) {
    syncPharmacyDispense(
      prescriptionId,
      syncedPharmacyName,
      medicationIds,
      notes || '',
      msg => showToastAction(`DB sync warning: ${msg}`)
    );
  }
  return createdRecord;
}

function matchPatientByQuery(p: Patient, q: string, digitsOnly: string): boolean {
  const nameMatch = p.name.toLowerCase().includes(q);
  const uhidMatch = p.uhid.toLowerCase().includes(q);
  const tokenMatch = p.opdTokenNumber?.toLowerCase().includes(q);
  const qrMatch = p.qrSessionId?.toLowerCase().includes(q);
  const isCodeOrAlphaQuery = q.startsWith('qc-') || q.startsWith('opd-') || /[a-z]/i.test(q);
  const phoneMatch = !isCodeOrAlphaQuery && digitsOnly.length >= 3 && p.contact.replace(/\D/g, '').includes(digitsOnly);
  return Boolean(nameMatch || uhidMatch || tokenMatch || qrMatch || phoneMatch);
}

/**
 * Search Pre-registered Patients across UHID, Name, Token, QR, or Contact (strictly current hospital)
 */
export function searchPreRegisteredPatientsAction(query: string): Patient[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const digitsOnly = q.replace(/\D/g, '');

  return state.patients.filter(p => belongsToHospital(p, state.currentHospital) && matchPatientByQuery(p, q, digitsOnly));
}

/**
 * Directly authenticate and open a pre-registered patient's pass (isolates hospital if pass belongs elsewhere)
 */
export function selectAndLoginPatientAction(patientId: string): boolean {
  const pat =
    state.patients.find(p => p.id === patientId && belongsToHospital(p, state.currentHospital)) ||
    state.patients.find(p => p.id === patientId);
  if (!pat) return false;

  const targetHosp =
    (pat.hospitalCode ? findHospitalByQuery(pat.hospitalCode) : undefined) ||
    (pat.hospitalId ? REGISTERED_HOSPITALS.find(h => h.id === pat.hospitalId) : undefined) ||
    state.currentHospital;

  const nextHistory = pushNavigationHistory(state.currentUser?.role === 'doctor' ? 'Doctor Workstation' : 'Diagnostic Workstation');

  updateState(prev => ({
    ...prev,
    navigationHistory: nextHistory,
    currentHospital: targetHosp,
    departments: getDepartmentsForHospital(targetHosp.code || targetHosp.id),
    counters: getCountersForHospital(targetHosp.code || targetHosp.id),
    selectedPatientId: pat.id,
    callingAlert: null,
    currentUser: {
      id: pat.id,
      role: 'patient',
      name: pat.name,
      identifier: pat.uhid,
      subtitle: pat.opdTokenNumber
    },
    activeRole: 'patient',
    toastNotification: `Patient pass verified for ${pat.name}`
  }), true);
  return true;
}

/**
 * Explicit Patient Search / Pass Lookup (hospital-isolated, with clean cross-hospital switch for direct pass lookup)
 */
export function loginPatientLookupAction(query: string): { success: boolean; error?: string; patients?: Patient[] } {
  const clean = query.trim();
  if (!clean) return { success: false, error: 'Please enter a valid Token, UHID, Name, or Mobile number' };

  const matches = searchPreRegisteredPatientsAction(clean);
  if (matches.length === 1) {
    selectAndLoginPatientAction(matches[0].id);
    return { success: true, patients: matches };
  }
  if (matches.length > 1) {
    return { success: true, patients: matches };
  }

  const q = clean.toLowerCase();
  const digitsOnly = q.replace(/\D/g, '');
  const crossHospitalMatches = state.patients.filter(p => matchPatientByQuery(p, q, digitsOnly));
  if (crossHospitalMatches.length === 1) {
    selectAndLoginPatientAction(crossHospitalMatches[0].id);
    return { success: true, patients: crossHospitalMatches };
  }
  if (crossHospitalMatches.length > 1) {
    return { success: true, patients: crossHospitalMatches };
  }

  // Only allow explicit canonical demo key inside DEFAULT_HOSPITAL (MAX-01) when it has no patients yet
  const upper = clean.toUpperCase();
  const defaultHospPatients = state.patients.filter(p => belongsToHospital(p, DEFAULT_HOSPITAL));
  if (defaultHospPatients.length === 0 && (upper === 'QC-9411' || upper === 'QC-2026-9411')) {
    loadDemoScenarioAction();
    const demoPat = state.patients.find(p => p.id === 'pat-rameshwar' && belongsToHospital(p, DEFAULT_HOSPITAL));
    if (demoPat) {
      return { success: true, patients: [demoPat] };
    }
  }

  return {
    success: false,
    error: 'Patient record not found. Verify your Token, UHID, Name, or Mobile number.'
  };
}

/**
 * Sign Out to Auth Gate Screen
 */
export function signOutAction() {
  clearTokens();
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(DOCTOR_UI_KEY);
      sessionStorage.removeItem('qcare_doctor_report_patient');
      sessionStorage.removeItem('qcare_doctor_queue_filter');
    } catch {}
  }
  updateState(prev => ({
    ...prev,
    currentUser: null,
    doctorView: 'dashboard',
    selectedPatientId: null,
    callingAlert: null,
    navigationHistory: [],
    toastNotification: 'Signed out successfully'
  }), true);
}

function parseAndValidateQrPayload(
  payloadBase64: string,
  expectedSessionClean: string,
  currentHospital: Hospital
): Record<string, unknown> | null {
  try {
    const decoded = JSON.parse(atob(decodeURIComponent(payloadBase64)));
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return null;
    if (typeof decoded.uhid !== 'string' || decoded.uhid.trim().length < 3) return null;
    if (typeof decoded.name !== 'string' || decoded.name.trim().length < 2) return null;
    if (
      decoded.tests !== undefined &&
      (!Array.isArray(decoded.tests) || !decoded.tests.every((t: unknown) => typeof t === 'string'))
    ) {
      return null;
    }
    if (
      decoded.completed !== undefined &&
      (!Array.isArray(decoded.completed) || !decoded.completed.every((t: unknown) => typeof t === 'string'))
    ) {
      return null;
    }
    if (
      typeof decoded.qrSessionId === 'string' &&
      decoded.qrSessionId.trim().toUpperCase() !== expectedSessionClean
    ) {
      return null;
    }
    if (typeof decoded.hospitalCode === 'string' && decoded.hospitalCode.trim()) {
      const resolved = findHospitalByQuery(decoded.hospitalCode);
      const codeMatches = decoded.hospitalCode.trim().toUpperCase() === currentHospital.code.toUpperCase();
      if (!codeMatches && resolved?.id !== currentHospital.id) {
        return null;
      }
    }
    return decoded as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Login/Resolve patient directly from QR scan URL session or schema-validated QR payload
 */
export function loginAsPatientWithSessionAction(sessionIdOrUhid: string, payloadBase64?: string): boolean {
  const clean = sessionIdOrUhid.trim().toUpperCase();
  if (!clean) return false;

  let patient = state.patients.find(
    p => belongsToHospital(p, state.currentHospital) && (p.qrSessionId.toUpperCase() === clean || p.uhid.toUpperCase() === clean)
  );

  if (!patient && !payloadBase64) {
    patient = state.patients.find(
      p => p.qrSessionId.toUpperCase() === clean || p.uhid.toUpperCase() === clean || p.opdTokenNumber?.toUpperCase() === clean
    );
  }

  if (!patient) {
    if (payloadBase64) {
      const decoded = parseAndValidateQrPayload(payloadBase64, clean, state.currentHospital);
      if (decoded) {
        const tests = Array.isArray(decoded.tests) ? (decoded.tests as string[]) : [];
        const completed = Array.isArray(decoded.completed) ? (decoded.completed as string[]) : [];
        const restoredPat: Patient = {
          id: typeof decoded.id === 'string' && decoded.id ? decoded.id : `pat-${clean.toLowerCase()}-${nextAtomicSeq()}`,
          hospitalId: state.currentHospital.id,
          hospitalCode: typeof decoded.hospitalCode === 'string' ? decoded.hospitalCode : state.currentHospital.code,
          uhid: String(decoded.uhid),
          qrSessionId: clean,
          name: sanitizeString(String(decoded.name)),
          age: typeof decoded.age === 'number' && decoded.age > 0 && decoded.age <= 120 ? decoded.age : 45,
          gender: decoded.gender === 'Female' || decoded.gender === 'Other' ? decoded.gender : 'Male',
          contact: typeof decoded.contact === 'string' ? decoded.contact : '',
          priority: decoded.priority === 'emergency' || decoded.priority === 'senior' ? decoded.priority : 'standard',
          doctorPriority: decoded.doctorPriority === 'urgent' || decoded.doctorPriority === 'priority' ? decoded.doctorPriority : 'normal',
          prescribedDoctorId: typeof decoded.prescribedDoctorId === 'string' ? decoded.prescribedDoctorId : 'doc-on-duty',
          prescribedDoctorName: typeof decoded.prescribedDoctorName === 'string' ? decoded.prescribedDoctorName : (state.currentHospital.doctorName || 'Attending Physician'),
          prescribedDoctorRoom: typeof decoded.prescribedDoctorRoom === 'string' ? decoded.prescribedDoctorRoom : (state.currentHospital.doctorRoom || 'Chamber 101'),
          chiefComplaint: typeof decoded.chiefComplaint === 'string' ? sanitizeString(decoded.chiefComplaint) : 'Consultation',
          symptoms: typeof decoded.symptoms === 'string' ? sanitizeString(decoded.symptoms) : '',
          prescribedTests: tests,
          prescribedTestItems: [],
          completedTests: completed,
          activeTokenIds: {},
          status: (decoded.status as Patient['status']) || 'in_transit',
          assignedSmartRoute: Array.isArray(decoded.route) ? (decoded.route as string[]) : tests,
          currentLockedDestinationTestId: typeof decoded.locked === 'string' ? decoded.locked : tests[0],
          registrationTime: typeof decoded.regTime === 'string' ? decoded.regTime : 'Today',
          opdTokenNumber: typeof decoded.token === 'string' ? decoded.token : `OPD-${clean}`,
          doctorReviewStatus: (decoded.docStatus as Patient['doctorReviewStatus']) || 'awaiting_lab_reports'
        };
        if (state.patients.some(p => p.id === restoredPat.id || p.uhid.toUpperCase() === restoredPat.uhid.toUpperCase())) return false;
        updateState(prev => ({ ...prev, patients: [restoredPat, ...prev.patients] }), true);
        patient = restoredPat;
      }
    } else if (clean === 'QC-9411' || clean === 'QC-2026-9411') {
      loadDemoScenarioAction();
      patient = state.patients.find(p => p.qrSessionId === 'QC-9411' && belongsToHospital(p, DEFAULT_HOSPITAL));
    }
  }

  if (patient) {
    const patHospital =
      (patient.hospitalCode ? findHospitalByQuery(patient.hospitalCode) : undefined) ||
      (patient.hospitalId ? REGISTERED_HOSPITALS.find(h => h.id === patient.hospitalId) : undefined) ||
      state.currentHospital;
    clearTokens();
    const nextHistory = pushNavigationHistory('Sign In Gate');
    updateState(prev => ({
      ...prev,
      navigationHistory: nextHistory,
      currentHospital: patHospital,
      departments: getDepartmentsForHospital(patHospital.code || patHospital.id),
      counters: getCountersForHospital(patHospital.code || patHospital.id),
      selectedPatientId: patient!.id,
      callingAlert: null,
      activeRole: 'patient',
      currentUser: {
        id: patient!.id,
        role: 'patient',
        name: patient!.name,
        identifier: patient!.uhid,
        subtitle: patient!.qrSessionId
      },
      toastNotification: `📱 Boarding pass opened for ${patient!.name}`
    }), true);
    return true;
  }
  return false;
}

const DEMO_AI_PATIENT_PROFILES = [
  {
    name: 'Amitabh Saxena',
    age: '54',
    gender: 'Male' as const,
    contact: '9810423912',
    chiefComplaint: 'Substernal chest tightness radiating to left shoulder, palpitations on exertion since 2 days',
    testIds: ['test-ecg', 'test-cbc', 'test-xray-chest']
  },
  {
    name: 'Sangeeta Pillai',
    age: '49',
    gender: 'Female' as const,
    contact: '9820541289',
    chiefComplaint: 'Uncontrolled polydipsia, excessive fatigue, blurred vision and suspected diabetic neuropathy',
    testIds: ['test-fbs', 'test-ppbs', 'test-lipid', 'test-retina-oct']
  },
  {
    name: 'Vikramaditya Rao',
    age: '62',
    gender: 'Male' as const,
    contact: '9845019842',
    chiefComplaint: 'Bilateral knee crepitation, lower lumbar back stiffness, difficulty walking unassisted',
    testIds: ['test-dexa', 'test-cbc']
  },
  {
    name: 'Pooja Chawla',
    age: '32',
    gender: 'Female' as const,
    contact: '9811234908',
    chiefComplaint: 'Persistent dry cough with nocturnal breathlessness, allergic bronchial wheeze for 3 weeks',
    testIds: ['test-spirometry', 'test-xray-chest', 'test-cbc']
  },
  {
    name: 'Mohammed Farooq',
    age: '41',
    gender: 'Male' as const,
    contact: '9833098712',
    chiefComplaint: 'Unilateral tinnitus in left ear, muffled hearing after viral upper respiratory tract infection',
    testIds: ['test-audiometry', 'test-tympanometry']
  },
  {
    name: 'Harshvardhan Joshi',
    age: '28',
    gender: 'Male' as const,
    contact: '9890123456',
    chiefComplaint: 'Episodic morning headaches with aura, transient limb tingling sensation and sensory numbness',
    testIds: ['test-eeg', 'test-ncs']
  },
  {
    name: 'Sunita Kapoor',
    age: '57',
    gender: 'Female' as const,
    contact: '9811987654',
    chiefComplaint: 'Progressive visual blurring while reading, ocular pressure feeling and night driving halos',
    testIds: ['test-retina-oct', 'test-visual-acuity']
  }
];

export function setPrefilledWalkinDataAction(data: HospitalStoreState['prefilledWalkinData']) {
  updateState(prev => ({ ...prev, prefilledWalkinData: data }));
}

export function openSearchModalAction() {
  updateState(prev => ({ ...prev, isSearchModalOpen: true }));
}

export function closeSearchModalAction() {
  updateState(prev => ({ ...prev, isSearchModalOpen: false }));
}

export function generateAiDemoPatientAction(): { name: string; uhid: string } {
  const randomIndex = Math.floor(Math.random() * DEMO_AI_PATIENT_PROFILES.length);
  const sample = DEMO_AI_PATIENT_PROFILES[randomIndex];
  const randNum = Math.floor(1000 + Math.random() * 9000);
  const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;

  const generated = {
    ...sample,
    contact: phone
  };

  updateState(prev => ({
    ...prev,
    prefilledWalkinData: generated,
    isSearchModalOpen: false,
    toastNotification: `🎲 AI Generated & Loaded: ${generated.name} (${generated.age}Y/${generated.gender})`
  }));

  return { name: generated.name, uhid: `QC-2026-${randNum}` };
}

/**
 * Getter for current store state (non-hook access for tests and background workers)
 */
export function getHospitalState(): HospitalStoreState {
  return state;
}

// -------------------------------------------------------------
// REACT HOOK
// -------------------------------------------------------------

const EMPTY_ROUTING_PLAN: QueueRoutingPlan = {
  patientId: '',
  calculatedAt: '',
  smartRouteSteps: [],
  smartTotalTimeMinutes: 0,
  naiveTotalTimeMinutes: 0,
  timeSavedMinutes: 0,
  percentageSaved: 0,
  bottlenecksAvoided: [],
  fastingSatisfied: true,
  transitTotalMinutes: 0
};

interface RoutingPlanCacheKey {
  patient: Patient;
  tests: DiagnosticTest[];
  departments: Department[];
  queueTokens: QueueToken[];
  counters: Counter[];
}

let _routingPlanCache: { key: RoutingPlanCacheKey; plan: QueueRoutingPlan } | null = null;

/**
 * Identity-keyed memo for the diagnostic route plan.
 *
 * calculateOptimalQueueRoute enumerates up to 7! test permutations per prescribed order, so it
 * must never be paid on unrelated re-renders (keystrokes in the walk-in form, toast banners,
 * telemetry ticks). The store replaces arrays immutably on every mutation, therefore reference
 * equality over these five inputs is a sound cache key: a real queue/patient change always
 * yields a new reference and forces recomputation.
 */
export function getMemoizedRoutingPlan(
  patient: Patient | null,
  tests: DiagnosticTest[],
  departments: Department[],
  queueTokens: QueueToken[],
  counters: Counter[]
): QueueRoutingPlan {
  if (!patient) return EMPTY_ROUTING_PLAN;

  const cached = _routingPlanCache;
  if (
    cached &&
    cached.key.patient === patient &&
    cached.key.tests === tests &&
    cached.key.departments === departments &&
    cached.key.queueTokens === queueTokens &&
    cached.key.counters === counters
  ) {
    return cached.plan;
  }

  const plan: QueueRoutingPlan = calculateOptimalQueueRoute(
    patient,
    tests,
    departments,
    queueTokens,
    counters
  );

  _routingPlanCache = {
    key: { patient, tests, departments, queueTokens, counters },
    plan
  };

  return plan;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useHospitalStore() {
  const snapshot = useSyncExternalStore(subscribe, getHospitalState, getHospitalState);

  const selectedPatient = resolveSelectedPatient(
    snapshot.patients,
    snapshot.activeRole === 'patient' ? snapshot.currentUser?.id ?? null : snapshot.selectedPatientId,
    snapshot.activeRole,
    snapshot.currentHospital
  );

  // Memoized on patient identity + live queue references only, so re-renders that do not
  // touch patient/queue data (typing, hover tooltips, clock ticks) reuse the previous plan
  // instead of re-running the permutation search.
  const currentRoutingPlan = useMemo(
    () =>
      getMemoizedRoutingPlan(
        selectedPatient,
        snapshot.tests,
        snapshot.departments,
        snapshot.queueTokens,
        snapshot.counters
      ),
    [selectedPatient, snapshot.tests, snapshot.departments, snapshot.queueTokens, snapshot.counters]
  );

  return {
    ...snapshot,
    selectedPatient,
    currentRoutingPlan,
    language: snapshot.activeLanguage,
    sidebarExpanded: snapshot.doctorSidebarExpanded,
    toggleSidebar: toggleDoctorSidebarAction,
    setMobileSidebarOpen: setMobileSidebarOpenAction,
    toggleMobileSidebar: toggleMobileSidebarAction,
    setMobileSidebarBadgeCount: setMobileSidebarBadgeCountAction,
    setRole: setRoleAction,
    setDoctorView: setDoctorViewAction,
    toggleDoctorSidebar: toggleDoctorSidebarAction,
    hydrateHospitalWorkspace: hydrateHospitalWorkspaceAction,
    upsertPublicPatientPass: upsertPublicPatientPassAction,
    registerPublicPatient: registerPublicPatientAction,
    setLanguage: setLanguageAction,
    setSelectedPatientId: setSelectedPatientIdAction,
    setActiveBayDepartmentId: setActiveBayDepartmentIdAction,
    dismissCallingAlert: dismissCallingAlertAction,
    showToast: showToastAction,
    dismissToast: dismissToastAction,
    registerPatient: registerPatientAction,
    updatePatientVisitAndTests: updatePatientVisitAndTestsAction,
    reconcilePatientVisit: updatePatientVisitAndTestsAction,
    prescribeTests: prescribeTestsAction,
    callPatient: callPatientAction,
    putOnHold: putTokenOnHoldAction,
    recallFromHold: recallTokenFromHoldAction,
    completeTestAndUploadReport: completeTestAndUploadReportAction,
    manuallySwitchNextTest: manuallySwitchNextTestAction,
    markTestAlreadyDone: markTestAlreadyDoneAction,
    markTestCompletedByPatient: markTestAlreadyDoneAction,
    uploadExternalPatientReport: uploadExternalPatientReportAction,
    skipToken: skipTokenAction,
    verifyLabReport: verifyLabReportAction,
    verifyAndDischargePatient: verifyAndDischargePatientAction,
    startNewCheckup: startNewCheckupAction,
    issuePrescription: issuePrescriptionAction,
    dispenseMedications: dispenseMedicationsAction,
    loadDemoScenario: loadDemoScenarioAction,
    loadDoctorDemoPatients: loadDoctorDemoPatientsAction,
    resetToCleanSlate: resetToCleanSlateAction,
    loginAsPatientWithSession: loginAsPatientWithSessionAction,
    loginDoctor: loginDoctorAction,
    loginLabTech: loginLabTechAction,
    loginPharmacist: loginPharmacistAction,
    loginPatientLookup: loginPatientLookupAction,
    searchPreRegisteredPatients: searchPreRegisteredPatientsAction,
    selectAndLoginPatient: selectAndLoginPatientAction,
    setHospitalByCode: setHospitalByCodeAction,
    setHospitalById: setHospitalByIdAction,
    setPrefilledWalkinData: setPrefilledWalkinDataAction,
    openSearchModal: openSearchModalAction,
    closeSearchModal: closeSearchModalAction,
    canGoBack: (snapshot.navigationHistory && snapshot.navigationHistory.length > 0) || snapshot.currentUser !== null,
    navigateBack: () => navigateBackAction(false),
    navigateBackAction,
    generateAiDemoPatient: generateAiDemoPatientAction,
    signOut: signOutAction
  };
}
