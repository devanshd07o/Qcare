export interface HistoricalPatientRecord {
  id: string;
  uhid: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  contact: string;
  visitDate: string;
  chiefComplaint: string;
  prescribedDoctorName: string;
  prescribedDoctorRoom: string;
  completedTests: string[];
  testNames: string[];
  status: 'completed';
  diagnosisNotes: string;
}

export const DEFAULT_ARCHIVE_DOCTOR_NAME = 'Attending OPD Physician';
export const DEFAULT_ARCHIVE_DOCTOR_ROOM = 'OPD Archive';

export const HISTORICAL_PATIENT_RECORDS: HistoricalPatientRecord[] = [
  {
    id: 'hist-001',
    uhid: 'QC-2026-8001',
    name: 'Harish Chandra Gupta',
    age: 58,
    gender: 'Male',
    contact: '+91 97101 22341',
    visitDate: '2026-08-12',
    chiefComplaint: 'Type-2 Diabetes quarterly review, morning dizziness',
    prescribedDoctorName: DEFAULT_ARCHIVE_DOCTOR_NAME,
    prescribedDoctorRoom: DEFAULT_ARCHIVE_DOCTOR_ROOM,
    completedTests: ['test-fbs', 'test-cbc'],
    testNames: ['Blood Sugar Fasting', 'Complete Blood Count (CBC)'],
    status: 'completed',
    diagnosisNotes: 'FBS 134 mg/dL. Controlled diabetic status. Continue Metformin 500mg BD.'
  },
  {
    id: 'hist-002',
    uhid: 'QC-2026-8002',
    name: 'Kamla Devi Sharma',
    age: 64,
    gender: 'Female',
    contact: '+91 97112 33452',
    visitDate: '2026-08-14',
    chiefComplaint: 'Bilateral knee stiffness while climbing stairs',
    prescribedDoctorName: DEFAULT_ARCHIVE_DOCTOR_NAME,
    prescribedDoctorRoom: DEFAULT_ARCHIVE_DOCTOR_ROOM,
    completedTests: ['test-cbc', 'test-xray-chest'],
    testNames: ['Complete Blood Count', 'Digital Chest Radiography'],
    status: 'completed',
    diagnosisNotes: 'Mild osteoarthritic changes. Vitamin D3 + calcium supplements prescribed.'
  },
  {
    id: 'hist-003',
    uhid: 'QC-2026-8003',
    name: 'Gurpreet Singh Anand',
    age: 42,
    gender: 'Male',
    contact: '+91 97711 44563',
    visitDate: '2026-08-16',
    chiefComplaint: 'Exertional breathlessness and palpitation after walking 500m',
    prescribedDoctorName: DEFAULT_ARCHIVE_DOCTOR_NAME,
    prescribedDoctorRoom: DEFAULT_ARCHIVE_DOCTOR_ROOM,
    completedTests: ['test-ecg', 'test-cbc'],
    testNames: ['12-Lead ECG', 'Complete Blood Count (CBC)'],
    status: 'completed',
    diagnosisNotes: 'Sinus tachycardia 96 bpm, no ischemic ST changes. Hb 14.2 g/dL.'
  }
];

/**
 * Returns historical archive records bound dynamically to a given hospital's attending doctor/room.
 */
export function getHistoricalPatientRecordsForHospital(hospital?: {
  doctorName?: string;
  doctorRoom?: string;
}): HistoricalPatientRecord[] {
  const doctorName = hospital?.doctorName || DEFAULT_ARCHIVE_DOCTOR_NAME;
  const doctorRoom = hospital?.doctorRoom || DEFAULT_ARCHIVE_DOCTOR_ROOM;
  return HISTORICAL_PATIENT_RECORDS.map(record => ({
    ...record,
    prescribedDoctorName: doctorName,
    prescribedDoctorRoom: doctorRoom
  }));
}
