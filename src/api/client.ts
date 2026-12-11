// QCare API Client — Frontend ↔ Backend bridge
// All API calls go through here. Handles auth tokens, refresh, errors.

export function resolveApiBase(configuredOverride?: string, hostnameOverride?: string): string {
  const envApiUrl =
    typeof import.meta.env !== 'undefined' ? (import.meta.env.VITE_API_URL ?? '') : '';
  const configured = String(configuredOverride ?? envApiUrl).trim();
  if (!configured) return '/api';
  const isConfiguredLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configured);
  const activeHostname =
    hostnameOverride ??
    (typeof window !== 'undefined' ? window.location.hostname : '');
  if (
    isConfiguredLocal &&
    activeHostname &&
    activeHostname !== 'localhost' &&
    activeHostname !== '127.0.0.1'
  ) {
    return '/api';
  }
  return configured.replace(/\/+$/, '');
}

const API_BASE = resolveApiBase();

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' && typeof sessionStorage?.getItem === 'function'
      ? sessionStorage.getItem(key)
      : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && typeof sessionStorage?.setItem === 'function') {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage unavailability
  }
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && typeof sessionStorage?.removeItem === 'function') {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage unavailability
  }
}

// ── Token storage (memory + sessionStorage)
let accessToken: string | null = safeGetStorage('qcare_access_token');
let refreshTokenValue: string | null = safeGetStorage('qcare_refresh_token');

export function setTokens(at: string, rt: string): void {
  accessToken = at;
  refreshTokenValue = rt;
  safeSetStorage('qcare_access_token', at);
  safeSetStorage('qcare_refresh_token', rt);
}

export function clearTokens(): void {
  accessToken = null;
  refreshTokenValue = null;
  safeRemoveStorage('qcare_access_token');
  safeRemoveStorage('qcare_refresh_token');
}

export function getAccessToken(): string | null {
  return accessToken;
}

let refreshInFlight: Promise<void> | null = null;

async function refreshSession(token: string) {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: token }),
  });
  if (refreshTokenValue !== token) throw new Error('Staff session changed.');
  if (!response.ok) {
    if (response.status === 401) {
      clearTokens();
      window.dispatchEvent(new CustomEvent('qcare:session-expired'));
    }
    throw new Error('Could not renew the staff session.');
  }
  const result = await response.json();
  if (refreshTokenValue === token) setTokens(result.accessToken, result.refreshToken);
}

export async function endStaffSession() {
  const refreshToken = refreshTokenValue;
  try {
    if (refreshToken) await authApi.logout(refreshToken);
  } finally { clearTokens(); }
}

// ── Core fetch wrapper with auto-refresh
export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retry && refreshTokenValue && !path.startsWith('/auth/')) {
    if (headers.Authorization === `Bearer ${accessToken}`) {
      refreshInFlight ??= refreshSession(refreshTokenValue).finally(() => { refreshInFlight = null; });
      await refreshInFlight;
    }
    return apiFetch<T>(path, options, false);
  }

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.toLowerCase().includes('application/json');

  if (res.status !== 204 && !isJson) {
    throw new Error('Backend API unavailable (non-JSON response).');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` })) as { error?: string };
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ── Auth API
export const authApi = {
  login: (email: string, password: string) =>
    apiFetch<{ user: ApiUser; hospital: ApiHospital; accessToken: string; refreshToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  stationLogin: (hospitalCode: string, role: 'doctor' | 'lab_tech' | 'pharmacist', pin: string) =>
    apiFetch<{ user: ApiUser; hospital: ApiHospital; accessToken: string; refreshToken: string }>('/auth/station-login', {
      method: 'POST',
      body: JSON.stringify({ hospitalCode, role, pin }),
    }),

  register: (data: RegisterPayload) =>
    apiFetch<{ user: ApiUser; accessToken: string; refreshToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: (rt: string) =>
    apiFetch<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: rt }),
    }),

  me: () => apiFetch<{ user: ApiUser }>('/auth/me'),
};

// ── Hospitals API
export const hospitalApi = {
  list: () => apiFetch<{ hospitals: ApiHospital[] }>('/hospitals'),
  get: (code: string) => apiFetch<{ hospital: ApiHospital }>(`/hospitals/${code}`),
  getDoctors: (code: string) => apiFetch<{ doctors: ApiDoctor[] }>(`/hospitals/${code}/doctors`),
  getAnalytics: (code: string) => apiFetch<{ analytics: ApiAnalytics }>(`/hospitals/${code}/analytics`),
};

// ── Patients API
export const patientApi = {
  list: (query?: string, page = 1) =>
    apiFetch<{ patients: ApiPatientSummary[]; total: number; pages: number }>(
      `/patients?q=${encodeURIComponent(query ?? '')}&page=${page}`
    ),

  get: (id: string) => apiFetch<{ patient: ApiPatient }>(`/patients/${id}`),

  getByQR: (sessionId: string) => apiFetch<{ patient: ApiPatient }>(`/patients/qr/${sessionId}`),

  register: (data: RegisterPatientPayload) =>
    apiFetch<{ patient: ApiPatient }>('/patients', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ── Prescriptions API
export const prescriptionApi = {
  create: (data: CreatePrescriptionPayload) =>
    apiFetch<{ prescription: ApiPrescription }>('/prescriptions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  listForPatient: (patientId: string) =>
    apiFetch<{ prescriptions: ApiPrescription[] }>(`/prescriptions/patient/${patientId}`),

  get: (id: string) => apiFetch<{ prescription: ApiPrescription }>(`/prescriptions/${id}`),
};

// ── Pharmacy API
export const pharmacyApi = {
  scanQR: (sessionId: string) =>
    apiFetch<{ patient: ApiPatientSummary; prescriptions: ApiPrescription[]; reports?: ApiLabReport[] }>(`/pharmacy/scan/${sessionId}`),

  dispense: (data: DispensePayload) =>
    apiFetch<{ dispenseRecord: ApiDispenseRecord }>('/pharmacy/dispense', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  history: (patientId: string) =>
    apiFetch<{ records: ApiDispenseRecord[] }>(`/pharmacy/dispense-history/${patientId}`),
};

// ── Appointments API
export const appointmentApi = {
  book: (data: BookAppointmentPayload) =>
    apiFetch<{ appointment: ApiAppointment }>('/appointments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  doctorAppts: (doctorId: string, date?: string) =>
    apiFetch<{ appointments: ApiAppointment[] }>(`/appointments/doctor/${doctorId}${date ? `?date=${date}` : ''}`),

  patientAppts: (patientId: string) =>
    apiFetch<{ appointments: ApiAppointment[] }>(`/appointments/patient/${patientId}`),

  getSlots: (doctorId: string, date: string) =>
    apiFetch<{ slots: { time: string; available: boolean }[] }>(`/appointments/slots/${doctorId}/${date}`),

  updateStatus: (id: string, status: string) =>
    apiFetch<{ appointment: ApiAppointment }>(`/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

// ── Lab API
export const labApi = {
  uploadReport: (data: CreateLabReportPayload) =>
    apiFetch<{ report: ApiLabReport }>('/lab/reports', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  patientReports: (patientId: string) =>
    apiFetch<{ reports: ApiLabReport[] }>(`/lab/reports/patient/${patientId}`),

  getReport: (id: string) => apiFetch<{ report: ApiLabReport }>(`/lab/reports/${id}`),

  getQueue: () => apiFetch<{ tokens: ApiQueueToken[] }>('/lab/queue'),

  updateTokenStatus: (tokenId: string, status: string) =>
    apiFetch<{ token: ApiQueueToken }>(`/lab/queue/${tokenId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

// ── Queue API
export const queueApi = {
  getTokens: (departmentId?: string) =>
    apiFetch<{ tokens: ApiQueueToken[] }>(`/queue/tokens${departmentId ? `?departmentId=${departmentId}` : ''}`),

  issueToken: (data: IssueTokenPayload) =>
    apiFetch<{ token: ApiQueueToken }>('/queue/tokens', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateToken: (id: string, status: string) =>
    apiFetch<{ token: ApiQueueToken }>(`/queue/tokens/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  patientTokens: (patientId: string) =>
    apiFetch<{ tokens: ApiQueueToken[] }>(`/queue/patient/${patientId}`),
};

// ── API Type Definitions
export interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: 'doctor' | 'lab_tech' | 'pharmacist' | 'admin';
  identifier: string;
  speciality?: string;
  gender?: string;
  avatar?: string;
  hospitalId: string;
}

export interface ApiDoctor {
  id: string;
  name: string;
  speciality: string;
  gender: string;
  avatar: string;
  identifier: string;
}

export interface ApiHospital {
  id: string;
  name: string;
  code: string;
  shortName: string;
  tagline: string;
  address: string;
  city: string;
  contactNumber: string;
  opdTimings?: string;
  departments?: ApiDepartment[];
}

export interface ApiDepartment {
  id: string;
  name: string;
  code: string;
  category: string;
  wing: string;
  floor: string;
  room: string;
  accentColor: string;
  counters?: ApiCounter[];
}

export interface ApiCounter {
  id: string;
  code: string;
  name: string;
  roomNo: string;
  status: string;
}

export interface ApiPatientSummary {
  id: string;
  uhid: string;
  qrSessionId: string;
  name: string;
  age: number;
  gender: string;
  contact: string;
  priority: string;
  createdAt: string;
}

export interface ApiPatient extends ApiPatientSummary {
  visitPass?: string;
  bloodGroup: string;
  address: string;
  allergies: string;
  chronicConditions: string;
  emergencyContact: string;
  prescriptions: ApiPrescription[];
  labReports: ApiLabReport[];
  appointments: ApiAppointment[];
  medicalHistory: ApiMedicalHistoryEntry[];
  queueTokens?: ApiQueueToken[];
}

export interface ApiMedication {
  id: string;
  drugName: string;
  genericName: string;
  dose: string;
  frequency: string;
  duration: string;
  route: string;
  instructions: string;
  quantity: string;
  dispensed: boolean;
  dispensedAt?: string;
}

export interface ApiPrescription {
  id: string;
  patientId: string;
  patientName?: string;
  patientUhid?: string;
  diagnosis: string;
  clinicalNotes: string;
  followUpDate: string;
  handwrittenImage?: string;
  status: string;
  issuedAt: string;
  validUntil: string;
  dispensedAt?: string;
  dispensedBy?: string;
  dispensedPharmacy?: string;
  medications: ApiMedication[];
  doctor?: { name: string; speciality: string };
  patient?: { name: string; uhid: string; age: number; gender: string; allergies: string };
  hospital?: { name: string; address: string; contactNumber: string };
}

export interface ApiLabMetric {
  id: string;
  label: string;
  value: string;
  unit: string;
  normalRange: string;
  flag: string;
}

export interface ApiLabReport {
  id: string;
  testId: string;
  testName: string;
  technicalName: string;
  departmentId: string;
  status: string;
  summary: string;
  isCritical: boolean;
  doctorNotes: string;
  doctorSignature?: string;
  handwrittenImage?: string;
  followUpDate?: string;
  timestamp?: string;
  technicianNotes?: string;
  technicianName: string;
  createdAt: string;
  metrics: ApiLabMetric[];
  patient?: { name: string; uhid: string; age: number; gender: string };
  technician?: { name: string };
}

export interface ApiAppointment {
  id: string;
  patientId: string;
  scheduledDate: string;
  scheduledTime: string;
  type: string;
  status: string;
  chiefComplaint: string;
  notes: string;
  createdAt: string;
  doctor?: { name: string; speciality: string; gender?: string };
  patient?: { id: string; name: string; uhid: string; age: number; gender: string; contact: string };
  hospital?: { name: string; code: string };
}

export interface ApiDispenseRecord {
  id: string;
  pharmacyName: string;
  dispensedAt: string;
  notes: string;
  prescription?: ApiPrescription;
}

export interface ApiQueueToken {
  id: string;
  tokenNumber: string;
  patientId: string;
  testId: string;
  testName: string;
  departmentId: string;
  counterId: string;
  roomNo: string;
  priority: string;
  status: string;
  queuePosition: number;
  estimatedWaitMinutes: number;
  issuedAt: string;
  calledAt?: string;
  completedAt?: string;
  patient?: { name: string; uhid: string; age: number; gender: string; priority: string };
}

export interface ApiMedicalHistoryEntry {
  id: string;
  date: string;
  type: string;
  title: string;
  summary: string;
}

export interface ApiAnalytics {
  totalPatients: number;
  todayPatients: number;
  totalPrescriptions: number;
  todayPrescriptions: number;
  activeTokens: number;
  totalReports: number;
}

export interface WorkspaceSnapshot {
  hospital: ApiHospital;
  patients: any[];
  queueTokens: any[];
  clinicalReports: any[];
  prescriptions: any[];
  dispenseRecords: any[];
  archivedVisits?: any[];
}

export const workspaceApi = {
  getSnapshot: (hospitalCode: string) =>
    apiFetch<WorkspaceSnapshot>(`/workspace/${encodeURIComponent(hospitalCode)}`, { cache: 'no-store' }),

  registerPatient: (payload: Record<string, unknown>) =>
    apiFetch<{ patient: any; tokens: any[] }>('/workspace/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVisit: (patientId: string, payload: Record<string, unknown>) =>
    apiFetch<{ patient: any; tokens: any[] }>(`/workspace/patients/${encodeURIComponent(patientId)}/visit`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  dischargePatient: (patientId: string, payload: Record<string, unknown>) =>
    apiFetch<{ discharged: boolean; prescription: any | null }>(`/workspace/patients/${encodeURIComponent(patientId)}/discharge`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTokenStatus: (tokenId: string, status: string) =>
    apiFetch<{ token: ApiQueueToken }>(`/workspace/tokens/${encodeURIComponent(tokenId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  submitLabReport: (payload: Record<string, unknown>) =>
    apiFetch<{ report: ApiLabReport }>('/workspace/lab-report', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyReport: (reportId: string, doctorNotes: string, doctorSignature: string) =>
    apiFetch<{ report: ApiLabReport }>(`/lab/reports/${encodeURIComponent(reportId)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ doctorNotes, doctorSignature }),
    }),

  publicPassLookup: (query: string, hospitalCode?: string) =>
    apiFetch<{
      matches?: Array<{ id: string; name: string; uhid: string; qrSessionId: string; opdTokenNumber: string; hospitalCode: string }>;
      hospital?: ApiHospital;
      fetchedAt?: string;
      patient?: any;
      tokens?: any[];
      hospitalActiveTokens?: any[];
      reports?: any[];
      prescriptions?: any[];
      dispenses?: any[];
      archivedVisits?: any[];
    }>(`/workspace/public-pass/${encodeURIComponent(query)}${hospitalCode ? `?hospital=${encodeURIComponent(hospitalCode)}` : ''}`, {
      cache: 'no-store',
    }, false),

  submitExternalPatientReport: (
    query: string,
    data: {
      hospitalCode?: string;
      testId?: string;
      testName: string;
      labName?: string;
      summary: string;
      notes?: string;
      metrics?: { label: string; value: string; unit?: string; normalRange?: string; flag?: 'normal' | 'high' | 'low' | 'critical' }[];
    }
  ) =>
    apiFetch<{
      hospital?: ApiHospital;
      patient?: any;
      tokens?: any[];
      reports?: any[];
      prescriptions?: any[];
      dispenses?: any[];
    }>(`/workspace/public-pass/${encodeURIComponent(query)}/external-report`, {
      method: 'POST',
      body: JSON.stringify(data),
    }, false),

  updatePublicPassNextTest: (query: string, testId: string | null, hospitalCode?: string) =>
    apiFetch<{
      patientId: string;
      currentLockedDestinationTestId: string;
    }>(`/workspace/public-pass/${encodeURIComponent(query)}/next-test`, {
      method: 'PUT',
      body: JSON.stringify({ testId, hospitalCode }),
    }, false),

  publicRegisterPatient: (data: PublicPatientRegistrationPayload) =>
    apiFetch<{
      hospital?: ApiHospital;
      fetchedAt?: string;
      patient?: any;
      tokens?: any[];
      hospitalActiveTokens?: any[];
      reports?: any[];
      prescriptions?: any[];
      dispenses?: any[];
      archivedVisits?: any[];
    }>('/workspace/public-register', {
      method: 'POST',
      body: JSON.stringify(data),
    }, false),

  startPublicNewCheckup: (
    query: string,
    data?: { hospitalCode?: string; chiefComplaint?: string }
  ) =>
    apiFetch<{
      hospital?: ApiHospital;
      fetchedAt?: string;
      patient?: any;
      tokens?: any[];
      hospitalActiveTokens?: any[];
      reports?: any[];
      prescriptions?: any[];
      dispenses?: any[];
      archivedVisits?: any[];
    }>(`/workspace/public-pass/${encodeURIComponent(query)}/new-checkup`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }, false),

  startPatientNewCheckup: (patientId: string, chiefComplaint?: string) =>
    apiFetch<{
      patient: any;
      tokens: any[];
      reports: any[];
      prescriptions: any[];
      dispenses: any[];
      archivedVisits?: any[];
    }>(`/workspace/patients/${encodeURIComponent(patientId)}/new-checkup`, {
      method: 'POST',
      body: JSON.stringify({ chiefComplaint: chiefComplaint || '' }),
    }),
};

// ── Hospital Onboarding Contact API
export const contactApi = {
  submitInquiry: (data: HospitalInquiryPayload) =>
    apiFetch<{
      id: string;
      hospitalName: string;
      contactName: string;
      email: string;
      status: string;
      submittedAt: string;
      supportEmail?: string;
    }>('/contact', {
      method: 'POST',
      body: JSON.stringify(data),
    }, false),
};

export interface PublicPatientRegistrationPayload {
  hospitalCode: string;
  name: string;
  email: string;
  contact: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  chiefComplaint?: string;
}

export interface HospitalInquiryPayload {
  hospitalName: string;
  city?: string;
  contactName: string;
  email: string;
  phone?: string;
  message: string;
}

// ── Payload types
export interface RegisterPayload {
  hospitalCode: string;
  role: 'doctor' | 'lab_tech' | 'pharmacist' | 'admin';
  name: string;
  email: string;
  password: string;
  identifier: string;
  speciality?: string;
  gender?: string;
}

export interface RegisterPatientPayload {
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  contact: string;
  bloodGroup?: string;
  address?: string;
  allergies?: string;
  chronicConditions?: string;
  emergencyContact?: string;
  priority?: 'standard' | 'senior' | 'emergency';
}

export interface CreatePrescriptionPayload {
  patientId: string;
  diagnosis?: string;
  clinicalNotes?: string;
  followUpDate?: string;
  validDays?: number;
  medications: {
    drugName: string;
    genericName?: string;
    dose: string;
    frequency: string;
    duration: string;
    route: string;
    instructions?: string;
    quantity?: string;
  }[];
}

export interface DispensePayload {
  prescriptionId: string;
  pharmacyName: string;
  medicationIds: string[];
  notes?: string;
}

export interface BookAppointmentPayload {
  patientId: string;
  doctorId: string;
  scheduledDate: string;
  scheduledTime: string;
  type?: 'consultation' | 'follow_up' | 'emergency';
  chiefComplaint?: string;
  notes?: string;
}

export interface CreateLabReportPayload {
  queueTokenId?: string;
  patientId: string;
  testId: string;
  testName: string;
  technicalName?: string;
  departmentId: string;
  counterId?: string;
  roomNo?: string;
  summary?: string;
  isCritical?: boolean;
  metrics?: { label: string; value: string; unit: string; normalRange: string; flag?: string }[];
}

export interface IssueTokenPayload {
  patientId: string;
  testId: string;
  testName: string;
  departmentId: string;
  counterId?: string;
  roomNo?: string;
  priority?: 'standard' | 'senior' | 'emergency';
  doctorPriority?: 'normal' | 'priority' | 'urgent';
}
