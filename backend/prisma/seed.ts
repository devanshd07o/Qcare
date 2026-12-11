import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const HOSPITAL_DEFINITIONS = [
  {
    code: 'MAX-01',
    name: 'Max Super Speciality Hospital, Saket',
    shortName: 'Max Saket',
    tagline: 'Tertiary Care & Smart Diagnostic Network',
    address: '1-2, Press Enclave Marg, Saket, New Delhi, Delhi 110017',
    city: 'New Delhi',
    contactNumber: '+91 11 2651 5050',
    helpdeskPhone: '+91 11 2651 5050',
    opdTimings: 'Mon – Sat: 08:30 AM – 04:30 PM',
    website: 'https://www.maxhealthcare.in/hospital-network/max-super-speciality-hospital-saket',
    doctorName: 'Dr. Ananya Sen',
    doctorRoom: 'Chamber 204',
    doctorSpeciality: 'Senior Consultant · Internal Medicine, MD',
    doctorGender: 'Female',
    doctorAvatar: '/doctors/doctor_female_1.jpg',
    rooms: {
      BLD: { name: 'Phlebotomy & Blood Lab', room: 'Room 12', wing: 'East Wing', floor: 'Ground Floor', tech: 'Sunil Kumar', counter: 'Phlebotomy Bay Alpha' },
      BIO: { name: 'Biochemistry & Metabolic Lab', room: 'Room 14', wing: 'East Wing', floor: 'Ground Floor', tech: 'Anita Sen', counter: 'Biochemistry Counter 1' },
      ECG: { name: 'Cardiology Diagnostic Suite', room: 'Room 104', wing: 'Heart Institute Wing', floor: '1st Floor', tech: 'Vikram Das', counter: 'Cardiac Rhythm Station 1' },
      RAD: { name: 'Radiology & Digital Imaging', room: 'Room B-08', wing: 'Imaging Block', floor: 'Basement 1', tech: 'Pooja Mehta', counter: 'Digital X-Ray Console' },
      USG: { name: 'Ultrasonography & Doppler Suite', room: 'Room 10', wing: 'Sonography Wing', floor: 'Ground Floor', tech: 'Dr. K. Sharma', counter: 'Sonography Console A' },
      EYE: { name: 'Ophthalmology & Retina Clinic', room: 'Room 218', wing: 'Speciality OPD Wing', floor: '2nd Floor', tech: 'Dr. Vivek Nair', counter: 'Ophthalmic OCT Desk' },
      ENT: { name: 'ENT & Audiology Testing Suite', room: 'Room 120', wing: 'Speech & Hearing Bay', floor: '1st Floor', tech: 'Megha Sen', counter: 'Audiometric Chamber' },
      NEU: { name: 'Neuro-Electrophysiology Lab', room: 'Room 224', wing: 'Neurosciences Suite', floor: '2nd Floor', tech: 'Rajeev Pillai', counter: 'Neuro-Physiology Console 1' },
      PFT: { name: 'Pulmonary Function & Spirometry Lab', room: 'Room 116', wing: 'Respiratory OPD', floor: 'Ground Floor', tech: 'Farhan Ali', counter: 'Spirometry Cabin' },
      DEX: { name: 'Bone Mineral Densitometry Suite', room: 'Room B-22', wing: 'Bone & Joint Imaging', floor: 'Basement 1', tech: 'Geeta Kumari', counter: 'DEXA Unit A' },
    },
  },
  {
    code: 'APOLLO-02',
    name: 'Indraprastha Apollo Hospitals',
    shortName: 'Apollo Delhi',
    tagline: 'Advanced Outpatient Flow & Multi-Speciality Diagnostics',
    address: 'NH-19, Jasola Vihar, New Delhi, Delhi 110020',
    city: 'New Delhi',
    contactNumber: '+91 11 7179 1090',
    helpdeskPhone: '+91 11 7179 1090',
    opdTimings: 'Mon – Sat: 08:00 AM – 05:00 PM',
    website: 'https://www.apollohospitals.com/hospitals/apollo-hospitals-delhi',
    doctorName: 'Dr. Rajesh Verma',
    doctorRoom: 'Chamber 101',
    doctorSpeciality: 'Senior Consultant · Cardiology, DM',
    doctorGender: 'Male',
    doctorAvatar: '/doctors/doctor_male_1.jpg',
  },
  {
    code: 'AIIMS-03',
    name: 'All India Institute of Medical Sciences, New Delhi',
    shortName: 'AIIMS Delhi',
    tagline: 'Premier Autonomous Institute & Smart Referral Queue',
    address: 'Sri Aurobindo Marg, Ansari Nagar East, New Delhi, Delhi 110029',
    city: 'New Delhi',
    contactNumber: '+91 11 2658 8500',
    helpdeskPhone: '+91 11 2658 8500',
    opdTimings: 'Mon – Sat: 08:00 AM – 01:00 PM',
    website: 'https://www.aiims.edu/',
    doctorName: 'Dr. R. K. Singhal',
    doctorRoom: 'Chamber 12',
    doctorSpeciality: 'Professor & Head · General Medicine',
    doctorGender: 'Male',
    doctorAvatar: '/doctors/doctor_male_2.jpg',
  },
  {
    code: 'SAFDARJUNG-04',
    name: 'Vardhman Mahavir Medical College and Safdarjung Hospital',
    shortName: 'Safdarjung Hospital',
    tagline: 'Central OPD & Multi-Laboratory Diagnostic Services',
    address: 'Ansari Nagar West, New Delhi, Delhi 110029',
    city: 'New Delhi',
    contactNumber: '+91 11 2616 5060',
    helpdeskPhone: '+91 11 2616 5060',
    opdTimings: 'Mon – Sat: 08:30 AM – 01:30 PM',
    website: 'https://vmmc-sjh.mohfw.gov.in/',
    doctorName: 'Dr. Sunita Batra',
    doctorRoom: 'Room 108',
    doctorSpeciality: 'Consultant Physician · OPD Medicine',
    doctorGender: 'Female',
    doctorAvatar: '/doctors/doctor_female_2.jpg',
  },
  {
    code: 'RML-05',
    name: 'Atal Bihari Vajpayee Institute of Medical Sciences and Dr. Ram Manohar Lohia Hospital',
    shortName: 'RML Hospital',
    tagline: 'Comprehensive Central Government Clinical & Diagnostic Wing',
    address: 'Baba Kharak Singh Road, New Delhi, Delhi 110001',
    city: 'New Delhi',
    contactNumber: '+91 11 2336 5525',
    helpdeskPhone: '+91 11 2336 5525',
    opdTimings: 'Mon – Sat: 08:30 AM – 01:00 PM',
    website: 'https://rmlh.mohfw.gov.in/',
    doctorName: 'Dr. Arvind Joshi',
    doctorRoom: 'Room 205',
    doctorSpeciality: 'Senior Specialist · General Medicine',
    doctorGender: 'Male',
    doctorAvatar: '/doctors/doctor_male_1.jpg',
  },
  {
    code: 'LNJP-06',
    name: 'Lok Nayak Hospital',
    shortName: 'LNJP Hospital',
    tagline: 'Tertiary Diagnostic & Trauma Care Flow Center',
    address: 'Jawaharlal Nehru Marg, Delhi Gate, New Delhi, Delhi 110002',
    city: 'New Delhi',
    contactNumber: '+91 11 2323 3000',
    helpdeskPhone: '+91 11 2323 3000',
    opdTimings: 'Mon – Sat: 08:00 AM – 02:00 PM',
    website: 'https://lnjp.delhi.gov.in/',
    doctorName: 'Dr. Meenakshi Sundaram',
    doctorRoom: 'Chamber 14',
    doctorSpeciality: 'Senior Consultant · Paediatrics & OPD',
    doctorGender: 'Female',
    doctorAvatar: '/doctors/doctor_female_1.jpg',
  },
] as const;

const DEFAULT_DEPARTMENTS = [
  { code: 'BLD', category: 'pathology', name: 'Phlebotomy & Blood Lab', room: 'Room 12', wing: 'East Wing', floor: 'Ground Floor', tech: 'Sunil Kumar', counter: 'Phlebotomy Bay Alpha', counterCode: 'B-01', accentColor: '#DC2626', iconName: 'Droplet' },
  { code: 'BIO', category: 'biochemistry', name: 'Biochemistry & Metabolic Lab', room: 'Room 14', wing: 'East Wing', floor: 'Ground Floor', tech: 'Anita Sen', counter: 'Biochemistry Counter 1', counterCode: 'BIO-01', accentColor: '#D97706', iconName: 'FlaskConical' },
  { code: 'ECG', category: 'cardiology', name: 'Cardiology Diagnostic Suite', room: 'Room 104', wing: 'Heart Institute Wing', floor: '1st Floor', tech: 'Vikram Das', counter: 'Cardiac Rhythm Station 1', counterCode: 'E-01', accentColor: '#2563EB', iconName: 'Activity' },
  { code: 'RAD', category: 'radiology', name: 'Radiology & Digital Imaging', room: 'Room B-08', wing: 'Imaging Block', floor: 'Basement 1', tech: 'Pooja Mehta', counter: 'Digital X-Ray Console', counterCode: 'X-01', accentColor: '#7C3AED', iconName: 'ScanLine' },
  { code: 'USG', category: 'ultrasound', name: 'Ultrasonography & Doppler Suite', room: 'Room 10', wing: 'Sonography Wing', floor: 'Ground Floor', tech: 'Dr. K. Sharma', counter: 'Sonography Console A', counterCode: 'U-01', accentColor: '#0D9488', iconName: 'Waves' },
  { code: 'EYE', category: 'ophthalmology', name: 'Ophthalmology & Retina Clinic', room: 'Room 218', wing: 'Speciality OPD Wing', floor: '2nd Floor', tech: 'Dr. Vivek Nair', counter: 'Ophthalmic OCT Desk', counterCode: 'EYE-01', accentColor: '#0284C7', iconName: 'Eye' },
  { code: 'ENT', category: 'ent', name: 'ENT & Audiology Testing Suite', room: 'Room 120', wing: 'Speech & Hearing Bay', floor: '1st Floor', tech: 'Megha Sen', counter: 'Audiometric Chamber', counterCode: 'ENT-01', accentColor: '#D97706', iconName: 'Volume2' },
  { code: 'NEU', category: 'neurology', name: 'Neuro-Electrophysiology Lab', room: 'Room 224', wing: 'Neurosciences Suite', floor: '2nd Floor', tech: 'Rajeev Pillai', counter: 'Neuro-Physiology Console 1', counterCode: 'NEU-01', accentColor: '#9333EA', iconName: 'Brain' },
  { code: 'PFT', category: 'pulmonary', name: 'Pulmonary Function & Spirometry Lab', room: 'Room 116', wing: 'Respiratory OPD', floor: 'Ground Floor', tech: 'Farhan Ali', counter: 'Spirometry Cabin', counterCode: 'PFT-01', accentColor: '#059669', iconName: 'Wind' },
  { code: 'DEX', category: 'orthopedics', name: 'Bone Mineral Densitometry Suite', room: 'Room B-22', wing: 'Bone & Joint Imaging', floor: 'Basement 1', tech: 'Geeta Kumari', counter: 'DEXA Unit A', counterCode: 'DEX-01', accentColor: '#E11D48', iconName: 'Bone' },
] as const;

async function main() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const staffPassword = process.env['SEED_STAFF_PASSWORD'] || (isProd ? '' : 'QCare@123');
  const stationPin = process.env['SEED_STATION_PIN'] || (isProd ? '' : '1234');
  if (!staffPassword || !stationPin) {
    throw new Error('SEED_STAFF_PASSWORD and SEED_STATION_PIN must be set in production.');
  }

  console.log('Seeding QCare unified database...');
  const passwordHash = await bcrypt.hash(staffPassword, 12);
  const pinHash = await bcrypt.hash(stationPin, 10);

  let maxHospitalId = '';
  let maxDoctorId = '';
  let maxLabTechId = '';

  for (const hDef of HOSPITAL_DEFINITIONS) {
    const hosp = await prisma.hospital.upsert({
      where: { code: hDef.code },
      update: {
        name: hDef.name,
        shortName: hDef.shortName,
        tagline: hDef.tagline,
        address: hDef.address,
        city: hDef.city,
        contactNumber: hDef.contactNumber,
        helpdeskPhone: hDef.helpdeskPhone,
        opdTimings: hDef.opdTimings,
        website: hDef.website,
      },
      create: {
        code: hDef.code,
        name: hDef.name,
        shortName: hDef.shortName,
        tagline: hDef.tagline,
        address: hDef.address,
        city: hDef.city,
        contactNumber: hDef.contactNumber,
        helpdeskPhone: hDef.helpdeskPhone,
        opdTimings: hDef.opdTimings,
        website: hDef.website,
      },
    });

    for (const d of DEFAULT_DEPARTMENTS) {
      const override = 'rooms' in hDef ? hDef.rooms[d.code as keyof typeof hDef.rooms] : undefined;
      const room = override?.room ?? d.room;
      const name = override?.name ?? d.name;
      const wing = override?.wing ?? d.wing;
      const floor = override?.floor ?? d.floor;
      const tech = override?.tech ?? d.tech;
      const counterName = override?.counter ?? d.counter;

      const dept = await prisma.department.upsert({
        where: { hospitalId_code: { hospitalId: hosp.id, code: d.code } },
        update: { name, room, wing, floor },
        create: {
          hospitalId: hosp.id,
          code: d.code,
          name,
          category: d.category,
          wing,
          floor,
          room,
          accentColor: d.accentColor,
          iconName: d.iconName,
        },
      });

      await prisma.counter.upsert({
        where: { hospitalId_code: { hospitalId: hosp.id, code: d.counterCode } },
        update: { roomNo: room, technicianName: tech, name: counterName },
        create: {
          hospitalId: hosp.id,
          departmentId: dept.id,
          code: d.counterCode,
          name: counterName,
          roomNo: room,
          technicianName: tech,
          status: 'active',
          averageServiceMinutes: 6,
        },
      });
    }

    const slug = hDef.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const doc = await prisma.user.upsert({
      where: { email: `doctor@${slug}.qcare` },
      update: { name: hDef.doctorName, identifier: hDef.doctorRoom, speciality: hDef.doctorSpeciality, gender: hDef.doctorGender, avatar: hDef.doctorAvatar, pinHash },
      create: {
        hospitalId: hosp.id,
        role: 'doctor',
        name: hDef.doctorName,
        email: `doctor@${slug}.qcare`,
        passwordHash,
        pinHash,
        identifier: hDef.doctorRoom,
        speciality: hDef.doctorSpeciality,
        gender: hDef.doctorGender,
        avatar: hDef.doctorAvatar,
      },
    });

    const lab = await prisma.user.upsert({
      where: { email: `lab@${slug}.qcare` },
      update: { pinHash },
      create: {
        hospitalId: hosp.id,
        role: 'lab_tech',
        name: 'Sunil Kumar',
        email: `lab@${slug}.qcare`,
        passwordHash,
        pinHash,
        identifier: `LAB-${hDef.code}`,
        speciality: 'Diagnostic Services',
        gender: 'Male',
      },
    });

    await prisma.user.upsert({
      where: { email: `pharmacist@${slug}.qcare` },
      update: { pinHash },
      create: {
        hospitalId: hosp.id,
        role: 'pharmacist',
        name: 'Meera Kapoor',
        email: `pharmacist@${slug}.qcare`,
        passwordHash,
        pinHash,
        identifier: `${hDef.shortName} Dispensary`,
        speciality: 'Clinical Pharmacy',
        gender: 'Female',
      },
    });

    if (hDef.code === 'MAX-01') {
      maxHospitalId = hosp.id;
      maxDoctorId = doc.id;
      maxLabTechId = lab.id;
    }
  }

  // Seed canonical minimal MAX-01 demo dataset (5 cohesive clinical stages matching frontend)
  const maxDepts = await prisma.department.findMany({
    where: { hospitalId: maxHospitalId },
    include: { counters: true },
  });
  const deptByCode = new Map(maxDepts.map(d => [d.code, d]));
  const bio = deptByCode.get('BIO')!;
  const bld = deptByCode.get('BLD')!;
  const ecg = deptByCode.get('ECG')!;

  const canonicalPatients = [
    {
      id: 'pat-rameshwar',
      uhid: 'QC-2026-9411',
      qrSessionId: 'QC-9411',
      opdTokenNumber: 'OPD-11',
      name: 'Rameshwar Sharma',
      age: 52,
      gender: 'Male',
      contact: '+91 98765 43210',
      chiefComplaint: 'Chest pain, tightness and uneasiness since yesterday',
      symptoms: 'Substernal chest tightness radiating to left shoulder',
      prescribedTests: ['test-fbs', 'test-ecg'],
      completedTests: ['test-fbs'],
      route: ['test-fbs', 'test-ecg'],
      locked: 'test-ecg',
      status: 'in_transit',
      doctorReviewStatus: 'awaiting_lab_reports',
      registrationTime: '09:20 AM',
      notes: 'Fasting sample processed. Proceed to Cardiology Suite Room 104 for 12-Lead ECG.',
    },
    {
      id: 'pat-sunita',
      uhid: 'QC-2026-9412',
      qrSessionId: 'QC-9412',
      opdTokenNumber: 'OPD-12',
      name: 'Sunita Kapoor',
      age: 44,
      gender: 'Female',
      contact: '+91 98444 55667',
      chiefComplaint: 'Episodic dizziness and morning fatigue',
      symptoms: 'Occasional palpitations on exertion',
      prescribedTests: [],
      completedTests: [],
      route: [],
      locked: '',
      status: 'registered',
      doctorReviewStatus: 'awaiting_prescription',
      registrationTime: '09:42 AM',
      notes: 'Walk-in OPD consultation pending diagnostic order.',
    },
    {
      id: 'pat-bg-1',
      uhid: 'QC-2026-9408',
      qrSessionId: 'QC-9408',
      opdTokenNumber: 'OPD-13',
      name: 'Sita Devi',
      age: 48,
      gender: 'Female',
      contact: '+91 98111 22334',
      chiefComplaint: 'Routine diabetes checkup',
      symptoms: 'Overnight fasting confirmed',
      prescribedTests: ['test-fbs'],
      completedTests: [],
      route: ['test-fbs'],
      locked: 'test-fbs',
      status: 'in_test',
      doctorReviewStatus: 'awaiting_lab_reports',
      registrationTime: '09:30 AM',
      notes: '',
    },
    {
      id: 'pat-bg-2',
      uhid: 'QC-2026-9409',
      qrSessionId: 'QC-9409',
      opdTokenNumber: 'OPD-14',
      name: 'Vinod Kumar',
      age: 61,
      gender: 'Male',
      contact: '+91 98222 33445',
      chiefComplaint: 'Hypertension and dizziness',
      symptoms: 'Mild exertional lightheadedness',
      prescribedTests: ['test-cbc', 'test-ecg'],
      completedTests: ['test-cbc', 'test-ecg'],
      route: ['test-cbc', 'test-ecg'],
      locked: '',
      status: 'all_completed',
      doctorReviewStatus: 'reports_ready',
      registrationTime: '09:10 AM',
      notes: '',
    },
    {
      id: 'pat-bg-3',
      uhid: 'QC-2026-9410',
      qrSessionId: 'QC-9410',
      opdTokenNumber: 'OPD-15',
      name: 'Anita Singh',
      age: 35,
      gender: 'Female',
      contact: '+91 98333 44556',
      chiefComplaint: 'Heart flutter during work',
      symptoms: 'Benign sinus palpitations',
      prescribedTests: ['test-ecg'],
      completedTests: ['test-ecg'],
      route: ['test-ecg'],
      locked: '',
      status: 'discharged',
      doctorReviewStatus: 'completed',
      registrationTime: '08:50 AM',
      notes: 'Normal sinus rhythm. Oral hydration and supportive Rx issued.',
    },
  ];

  for (const p of canonicalPatients) {
    await prisma.patient.upsert({
      where: { uhid: p.uhid },
      update: {
        hospitalId: maxHospitalId,
        qrSessionId: p.qrSessionId,
        name: p.name,
        age: p.age,
        gender: p.gender,
        contact: p.contact,
        chiefComplaint: p.chiefComplaint,
        symptoms: p.symptoms,
        opdTokenNumber: p.opdTokenNumber,
        prescribedDoctorId: maxDoctorId,
        prescribedDoctorName: 'Dr. Ananya Sen',
        prescribedDoctorRoom: 'Chamber 204',
        prescribedTestsJson: JSON.stringify(p.prescribedTests),
        completedTestsJson: JSON.stringify(p.completedTests),
        assignedSmartRouteJson: JSON.stringify(p.route),
        currentLockedDestinationTestId: p.locked,
        status: p.status,
        doctorReviewStatus: p.doctorReviewStatus,
        notes: p.notes,
        registrationTime: p.registrationTime,
      },
      create: {
        id: p.id,
        uhid: p.uhid,
        qrSessionId: p.qrSessionId,
        hospitalId: maxHospitalId,
        name: p.name,
        age: p.age,
        gender: p.gender,
        contact: p.contact,
        chiefComplaint: p.chiefComplaint,
        symptoms: p.symptoms,
        opdTokenNumber: p.opdTokenNumber,
        prescribedDoctorId: maxDoctorId,
        prescribedDoctorName: 'Dr. Ananya Sen',
        prescribedDoctorRoom: 'Chamber 204',
        prescribedTestsJson: JSON.stringify(p.prescribedTests),
        completedTestsJson: JSON.stringify(p.completedTests),
        assignedSmartRouteJson: JSON.stringify(p.route),
        currentLockedDestinationTestId: p.locked,
        status: p.status,
        doctorReviewStatus: p.doctorReviewStatus,
        notes: p.notes,
        registrationTime: p.registrationTime,
      },
    });
  }

  // Upsert canonical tokens
  const tokenDefs = [
    { id: 'tok-rameshwar-fbs', tokenNumber: 'B-11', patientId: 'pat-rameshwar', testId: 'test-fbs', testName: 'Blood Sugar Fasting', dept: bio, status: 'completed', pos: 0, wait: 0 },
    { id: 'tok-rameshwar-ecg', tokenNumber: 'E-14', patientId: 'pat-rameshwar', testId: 'test-ecg', testName: 'Heart Rhythm', dept: ecg, status: 'waiting', pos: 1, wait: 5 },
    { id: 'tok-bg-bio-1', tokenNumber: 'B-12', patientId: 'pat-bg-1', testId: 'test-fbs', testName: 'Blood Sugar Fasting', dept: bio, status: 'in_progress', pos: 1, wait: 2 },
    { id: 'tok-vinod-cbc', tokenNumber: 'BLD-18', patientId: 'pat-bg-2', testId: 'test-cbc', testName: 'Blood Collection', dept: bld, status: 'completed', pos: 0, wait: 0 },
    { id: 'tok-vinod-ecg', tokenNumber: 'E-12', patientId: 'pat-bg-2', testId: 'test-ecg', testName: 'Heart Rhythm', dept: ecg, status: 'completed', pos: 0, wait: 0 },
    { id: 'tok-anita-ecg', tokenNumber: 'E-03', patientId: 'pat-bg-3', testId: 'test-ecg', testName: 'Heart Rhythm', dept: ecg, status: 'completed', pos: 0, wait: 0 },
  ];

  for (const t of tokenDefs) {
    await prisma.queueToken.upsert({
      where: { id: t.id },
      update: {
        status: t.status,
        roomNo: t.dept.room,
        departmentId: t.dept.id,
        counterId: t.dept.counters[0]?.id || '',
      },
      create: {
        id: t.id,
        tokenNumber: t.tokenNumber,
        patientId: t.patientId,
        hospitalId: maxHospitalId,
        testId: t.testId,
        testName: t.testName,
        departmentId: t.dept.id,
        counterId: t.dept.counters[0]?.id || '',
        roomNo: t.dept.room,
        priority: t.patientId === 'pat-bg-2' ? 'senior' : 'standard',
        status: t.status,
        queuePosition: t.pos,
        estimatedWaitMinutes: t.wait,
        ...(t.status === 'completed' ? { completedAt: new Date() } : {}),
      },
    });
  }

  // Upsert canonical reports
  const existingReports = await prisma.labReport.findMany({ where: { hospitalId: maxHospitalId } });
  const existingReportIds = new Set(existingReports.map(r => r.id));

  if (!existingReportIds.has('rep-rameshwar-fbs')) {
    await prisma.labReport.create({
      data: {
        id: 'rep-rameshwar-fbs',
        queueTokenId: 'tok-rameshwar-fbs',
        patientId: 'pat-rameshwar',
        technicianId: maxLabTechId,
        hospitalId: maxHospitalId,
        testId: 'test-fbs',
        testName: 'Blood Sugar Fasting',
        technicalName: 'Fasting Blood Glucose (FBG)',
        departmentId: bio.id,
        counterId: bio.counters[0]?.id || '',
        roomNo: bio.room,
        technicianName: 'Anita Sen',
        status: 'uploaded',
        summary: 'Borderline impaired fasting glucose (114 mg/dL). Proceed to Cardiology ECG.',
        technicianNotes: 'Overnight 9-hour fasting state confirmed.',
        actualTurnaroundMinutes: 6.0,
        metrics: {
          create: [{ label: 'Fasting Blood Glucose', value: '114', unit: 'mg/dL', normalRange: '70 - 99', flag: 'high' }],
        },
      },
    });
  }

  if (!existingReportIds.has('rep-vinod-1')) {
    await prisma.labReport.create({
      data: {
        id: 'rep-vinod-1',
        queueTokenId: 'tok-vinod-cbc',
        patientId: 'pat-bg-2',
        technicianId: maxLabTechId,
        hospitalId: maxHospitalId,
        testId: 'test-cbc',
        testName: 'Complete Blood Count (CBC)',
        technicalName: 'Automated Hematology Profile',
        departmentId: bld.id,
        counterId: bld.counters[0]?.id || '',
        roomNo: bld.room,
        technicianName: 'Sunil Kumar',
        status: 'uploaded',
        summary: 'Mild microcytic hypochromic picture (Hb 11.8 g/dL Low). Platelets adequate.',
        technicianNotes: 'Venipuncture performed smoothly.',
        actualTurnaroundMinutes: 6.5,
        metrics: {
          create: [
            { label: 'Hemoglobin (Hb)', value: '11.8', unit: 'g/dL', normalRange: '13.0 - 17.0', flag: 'low' },
            { label: 'Total Leukocyte Count (TLC)', value: '7400', unit: '/uL', normalRange: '4000 - 11000', flag: 'normal' },
            { label: 'Platelet Count', value: '265000', unit: '/uL', normalRange: '150000 - 450000', flag: 'normal' },
          ],
        },
      },
    });
  }

  if (!existingReportIds.has('rep-vinod-2')) {
    await prisma.labReport.create({
      data: {
        id: 'rep-vinod-2',
        queueTokenId: 'tok-vinod-ecg',
        patientId: 'pat-bg-2',
        technicianId: maxLabTechId,
        hospitalId: maxHospitalId,
        testId: 'test-ecg',
        testName: '12-Lead Electrocardiogram (ECG)',
        technicalName: 'Electrocardiography',
        departmentId: ecg.id,
        counterId: ecg.counters[0]?.id || '',
        roomNo: ecg.room,
        technicianName: 'Vikram Das',
        status: 'uploaded',
        summary: 'Normal sinus rhythm, heart rate 74 bpm, no acute ST-T changes.',
        technicianNotes: 'Baseline recording clean.',
        actualTurnaroundMinutes: 5.5,
        metrics: {
          create: [
            { label: 'Heart Rate', value: '74', unit: 'bpm', normalRange: '60 - 100', flag: 'normal' },
            { label: 'Rhythm', value: 'Sinus Rhythm', unit: '', normalRange: 'Sinus Rhythm', flag: 'normal' },
            { label: 'PR Interval', value: '152', unit: 'ms', normalRange: '120 - 200', flag: 'normal' },
          ],
        },
      },
    });
  }

  if (!existingReportIds.has('rep-anita-ecg')) {
    await prisma.labReport.create({
      data: {
        id: 'rep-anita-ecg',
        queueTokenId: 'tok-anita-ecg',
        patientId: 'pat-bg-3',
        technicianId: maxLabTechId,
        hospitalId: maxHospitalId,
        testId: 'test-ecg',
        testName: '12-Lead Electrocardiogram (ECG)',
        technicalName: 'Electrocardiography',
        departmentId: ecg.id,
        counterId: ecg.counters[0]?.id || '',
        roomNo: ecg.room,
        technicianName: 'Vikram Das',
        status: 'verified_by_doctor',
        summary: 'Sinus rhythm at 78 bpm, normal axis, no ST-T abnormalities.',
        technicianNotes: 'Resting 12-lead recording completed cleanly.',
        doctorNotes: 'Verified normal cardiac rhythm. No ischemic or arrhythmic findings.',
        doctorSignature: 'Dr. Ananya Sen',
        actualTurnaroundMinutes: 5.0,
        metrics: {
          create: [
            { label: 'Heart Rate', value: '78', unit: 'bpm', normalRange: '60 - 100', flag: 'normal' },
            { label: 'Rhythm', value: 'Sinus Rhythm', unit: '', normalRange: 'Sinus Rhythm', flag: 'normal' },
            { label: 'PR Interval', value: '158', unit: 'ms', normalRange: '120 - 200', flag: 'normal' },
          ],
        },
      },
    });
  }

  // Upsert canonical active prescription for Anita Singh (ready for Pharmacy Portal scan/dispense)
  const existingRx = await prisma.prescription.findUnique({ where: { id: 'RX-ANITA-01' } });
  if (!existingRx) {
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + 30);
    await prisma.prescription.create({
      data: {
        id: 'RX-ANITA-01',
        patientId: 'pat-bg-3',
        doctorId: maxDoctorId,
        hospitalId: maxHospitalId,
        diagnosis: 'Benign Sinus Palpitations with Mild Dyspepsia',
        clinicalNotes: '12-Lead ECG verified normal. Reassurance, adequate hydration, and 14-day supportive course advised.',
        followUpDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]!,
        status: 'active',
        validUntil,
        medications: {
          create: [
            { drugName: 'Omez / Pan', genericName: 'Omeprazole', dose: '20mg', frequency: 'Once daily (OD)', duration: '14 days', route: 'Oral', instructions: 'Before breakfast', quantity: '14 capsules' },
            { drugName: 'Becosules', genericName: 'Vitamin B-Complex + C', dose: '1 Cap', frequency: 'Once daily (OD)', duration: '30 days', route: 'Oral', instructions: 'After lunch with water', quantity: '30 capsules' },
          ],
        },
      },
    });
  }

  console.log('Seed complete: 6 hospitals + MAX-01 canonical 5-patient demo synced.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
