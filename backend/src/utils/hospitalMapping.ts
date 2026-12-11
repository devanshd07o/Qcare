import { prisma } from '../config/prisma';

export const DEPT_CODE_TO_ID: Record<string, string> = {
  BLD: 'dept-pathology',
  PATH: 'dept-pathology',
  BIO: 'dept-biochem',
  ECG: 'dept-cardio',
  CARD: 'dept-cardio',
  RAD: 'dept-radiology',
  RADIO: 'dept-radiology',
  USG: 'dept-ultrasound',
  EYE: 'dept-ophthalmology',
  OPHTH: 'dept-ophthalmology',
  ENT: 'dept-ent',
  NEU: 'dept-neurology',
  NEURO: 'dept-neurology',
  PFT: 'dept-pulmonary',
  PULM: 'dept-pulmonary',
  DEX: 'dept-orthopedics',
  ORTHO: 'dept-orthopedics',
};

export const DEPT_ID_TO_CODE: Record<string, string> = {
  'dept-pathology': 'BLD',
  'dept-biochem': 'BIO',
  'dept-cardio': 'ECG',
  'dept-radiology': 'RAD',
  'dept-ultrasound': 'USG',
  'dept-ophthalmology': 'EYE',
  'dept-ent': 'ENT',
  'dept-neurology': 'NEU',
  'dept-pulmonary': 'PFT',
  'dept-orthopedics': 'DEX',
};

export const TEST_CATALOG_META: Record<string, { name: string; technicalName: string; departmentId: string; deptCode: string }> = {
  'test-fbs': { name: 'Blood Sugar Fasting', technicalName: 'Fasting Blood Glucose (FBG)', departmentId: 'dept-biochem', deptCode: 'BIO' },
  'test-cbc': { name: 'Blood Collection', technicalName: 'Complete Blood Count (CBC)', departmentId: 'dept-pathology', deptCode: 'BLD' },
  'test-ecg': { name: 'Heart Rhythm', technicalName: '12-Lead Electrocardiogram (ECG)', departmentId: 'dept-cardio', deptCode: 'ECG' },
  'test-xray-chest': { name: 'Chest X-Ray', technicalName: 'Digital Chest Radiography (PA View)', departmentId: 'dept-radiology', deptCode: 'RAD' },
  'test-usg-abdomen': { name: 'Abdominal Ultrasound', technicalName: 'Whole Abdomen Ultrasonography', departmentId: 'dept-ultrasound', deptCode: 'USG' },
  'test-lipid': { name: 'Lipid Profile', technicalName: 'Fasting Lipid Panel', departmentId: 'dept-biochem', deptCode: 'BIO' },
  'test-ppbs': { name: 'Blood Sugar Post-Meal (PP)', technicalName: 'Post-Prandial Blood Glucose (PPBS)', departmentId: 'dept-biochem', deptCode: 'BIO' },
  'test-urine': { name: 'Urine Routine', technicalName: 'Urinalysis & Physical-Chemical Microscopy', departmentId: 'dept-pathology', deptCode: 'BLD' },
  'test-retina-oct': { name: 'Retinal OCT Scan', technicalName: 'Optical Coherence Tomography (Macula & Optic Disc)', departmentId: 'dept-ophthalmology', deptCode: 'EYE' },
  'test-visual-acuity': { name: 'Visual Acuity & Refraction', technicalName: 'Automated Computerised Refraction & Slit Lamp Exam', departmentId: 'dept-ophthalmology', deptCode: 'EYE' },
  'test-audiometry': { name: 'Pure Tone Audiometry', technicalName: 'Pure Tone Audiometry (PTA) Air & Bone Conduction', departmentId: 'dept-ent', deptCode: 'ENT' },
  'test-tympanometry': { name: 'Tympanometry & Reflex', technicalName: 'Acoustic Immittance & Middle Ear Compliance', departmentId: 'dept-ent', deptCode: 'ENT' },
  'test-eeg': { name: '32-Channel Digital EEG', technicalName: '32-Channel Electroencephalogram with Hyperventilation', departmentId: 'dept-neurology', deptCode: 'NEU' },
  'test-ncs': { name: 'Nerve Conduction Study', technicalName: 'Electrophysiological Nerve Conduction Velocity (NCV/NCS)', departmentId: 'dept-neurology', deptCode: 'NEU' },
  'test-spirometry': { name: 'Pulmonary Function Test', technicalName: 'Pre & Post Bronchodilator Digital Spirometry', departmentId: 'dept-pulmonary', deptCode: 'PFT' },
  'test-dexa': { name: 'DEXA Bone Mineral Scan', technicalName: 'Dual-Energy X-Ray Absorptiometry (Spine & Hip)', departmentId: 'dept-orthopedics', deptCode: 'DEX' },
};

const HOSPITAL_CODE_ALIASES: Record<string, string> = {
  H001: 'MAX-01', MAX01: 'MAX-01', MAX: 'MAX-01', 'MAX-01': 'MAX-01',
  H002: 'APOLLO-02', APOLLO02: 'APOLLO-02', APOLLO: 'APOLLO-02', 'APOLLO-02': 'APOLLO-02',
  H003: 'AIIMS-03', AIIMS03: 'AIIMS-03', AIIMS: 'AIIMS-03', 'AIIMS-03': 'AIIMS-03',
  H004: 'SAFDARJUNG-04', SAFDARJUNG04: 'SAFDARJUNG-04', SAFDARJUNG: 'SAFDARJUNG-04', SJH: 'SAFDARJUNG-04', 'SAFDARJUNG-04': 'SAFDARJUNG-04',
  H005: 'RML-05', RML05: 'RML-05', RML: 'RML-05', 'RML-05': 'RML-05',
  H006: 'LNJP-06', LNJP06: 'LNJP-06', LNJP: 'LNJP-06', 'LNJP-06': 'LNJP-06',
  DEMO: 'DEMO',
};

export function normalizeHospitalCode(input: string): string {
  const clean = input.trim().toUpperCase().replace(/\s+/g, '-');
  return HOSPITAL_CODE_ALIASES[clean] ?? clean;
}

export async function findHospitalByCodeOrAlias(codeOrId: string) {
  const normalized = normalizeHospitalCode(codeOrId);
  return prisma.hospital.findFirst({
    where: {
      OR: [
        { code: normalized },
        { code: codeOrId.trim().toUpperCase() },
        { id: codeOrId.trim() },
      ],
    },
  });
}

export function safeJsonArray<T = string>(raw: string | null | undefined, fallback: T[] = []): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function safeJsonRecord(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export function formatTimeLabel(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function resolveFrontendDeptId(deptIdOrCode: string, dbDeptsById?: Map<string, { id: string; code: string }>): string {
  if (DEPT_ID_TO_CODE[deptIdOrCode]) return deptIdOrCode;
  const fromMap = dbDeptsById?.get(deptIdOrCode);
  if (fromMap && DEPT_CODE_TO_ID[fromMap.code]) return DEPT_CODE_TO_ID[fromMap.code];
  const upper = deptIdOrCode.toUpperCase();
  return DEPT_CODE_TO_ID[upper] ?? deptIdOrCode;
}
