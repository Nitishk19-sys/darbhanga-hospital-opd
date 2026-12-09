import type { Department, GenderType, MedicationItem, PaymentMode, PaymentStatus, UserRole, VisitType } from '@/types/hospital';

export const SEED_DEPARTMENTS: Department[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'cardiology',
    name_en: 'Cardiology',
    name_hi: 'हृदय रोग विभाग',
    description_en: 'ECG, hypertension, chest pain, heart failure & preventive cardiac care.',
    description_hi: 'ईसीजी, उच्च रक्तचाप, सीने में दर्द एवं हृदय रोग परामर्श।',
    base_fee: 500,
    active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    slug: 'gynaecology',
    name_en: 'Gynaecology & Obstetrics',
    name_hi: 'स्त्री एवं प्रसूति रोग',
    description_en: 'Antenatal checkups, women wellness, PCOS & maternal care.',
    description_hi: 'गर्भावस्था जांच, महिला स्वास्थ्य एवं प्रसूति परामर्श।',
    base_fee: 450,
    active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'orthopedics',
    name_en: 'Orthopedics',
    name_hi: 'हड्डी एवं जोड़ रोग',
    description_en: 'Joint pain, arthritis, fracture follow-up, spine & sports injuries.',
    description_hi: 'जोड़ों का दर्द, गठिया, फ्रैक्चर एवं कमर दर्द उपचार।',
    base_fee: 450,
    active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    slug: 'general-medicine',
    name_en: 'General Medicine',
    name_hi: 'सामान्य चिकित्सा (फिजिशियन)',
    description_en: 'Fever, infections, abdominal pain, diabetes, thyroid & skin allergies.',
    description_hi: 'बुखार, पेट दर्द, मधुमेह, थायरॉइड एवं एलर्जी उपचार।',
    base_fee: 350,
    active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    slug: 'pediatrics',
    name_en: 'Pediatrics & Child Care',
    name_hi: 'बाल एवं शिशु रोग',
    description_en: 'Childhood fever, immunization advice, nutrition & respiratory care.',
    description_hi: 'शिशु एवं बच्चों के बुखार, टीकाकरण एवं पोषण परामर्श।',
    base_fee: 350,
    active: true,
  },
];

export interface SeedStaffItem {
  id: string;
  email: string;
  password: string;
  full_name: string;
  full_name_hi: string;
  role: UserRole;
  department_id: string | null;
  room_no: string | null;
  qualification: string | null;
  registration_no: string | null;
  consultation_fee: number;
  opd_timings: string | null;
  avatar_url: string | null;
  avg_consult_minutes: number;
}

export const SEED_STAFF: SeedStaffItem[] = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    email: 'dr.verma@darbhangahospital.in',
    password: 'DoctorOpd@2026',
    full_name: 'Dr. Rajesh Kumar Verma',
    full_name_hi: 'डॉ. राजेश कुमार वर्मा',
    role: 'DOCTOR',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    qualification: 'MBBS, MD (Med), DM (Cardiology)',
    registration_no: 'BMC-48291 (Bihar Medical Council)',
    consultation_fee: 500,
    opd_timings: '09:00 AM - 02:00 PM',
    avatar_url: '/doctors/dr-verma.jpg',
    avg_consult_minutes: 9.0,
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    email: 'dr.sharma@darbhangahospital.in',
    password: 'DoctorOpd@2026',
    full_name: 'Dr. Priya Sharma',
    full_name_hi: 'डॉ. प्रिया शर्मा',
    role: 'DOCTOR',
    department_id: '11111111-1111-4111-8111-111111111102',
    room_no: '102',
    qualification: 'MBBS, MS (Obs & Gynae), DGO',
    registration_no: 'BMC-53104 (Bihar Medical Council)',
    consultation_fee: 450,
    opd_timings: '09:30 AM - 02:30 PM',
    avatar_url: '/doctors/dr-sharma.jpg',
    avg_consult_minutes: 8.5,
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    email: 'dr.khan@darbhangahospital.in',
    password: 'DoctorOpd@2026',
    full_name: 'Dr. Tariq Ahmad Khan',
    full_name_hi: 'डॉ. तारिक अहमद खान',
    role: 'DOCTOR',
    department_id: '11111111-1111-4111-8111-111111111103',
    room_no: '103',
    qualification: 'MBBS, MS (Orthopedics), FIJR',
    registration_no: 'BMC-50922 (Bihar Medical Council)',
    consultation_fee: 450,
    opd_timings: '10:00 AM - 03:00 PM',
    avatar_url: '/doctors/dr-khan.jpg',
    avg_consult_minutes: 8.0,
  },
  {
    id: '22222222-2222-4222-8222-222222222204',
    email: 'dr.mishra@darbhangahospital.in',
    password: 'DoctorOpd@2026',
    full_name: 'Dr. Anand Mohan Mishra',
    full_name_hi: 'डॉ. आनंद मोहन मिश्रा',
    role: 'DOCTOR',
    department_id: '11111111-1111-4111-8111-111111111104',
    room_no: '104',
    qualification: 'MBBS, MD (General Medicine), DCH (Pediatrics)',
    registration_no: 'BMC-39412 (Bihar Medical Council)',
    consultation_fee: 350,
    opd_timings: '08:30 AM - 02:00 PM',
    avatar_url: '/doctors/dr-mishra.jpg',
    avg_consult_minutes: 7.0,
  },
  {
    id: '22222222-2222-4222-8222-222222222205',
    email: 'nurse.anita@darbhangahospital.in',
    password: 'NurseTriage@2026',
    full_name: 'Sister Anita Kumari',
    full_name_hi: 'सिस्टर अनीता कुमारी',
    role: 'NURSE',
    department_id: null,
    room_no: 'TRIAGE-1',
    qualification: 'B.Sc Nursing (BNRC Patna)',
    registration_no: 'BNRC-19842',
    consultation_fee: 0,
    opd_timings: '08:00 AM - 04:00 PM',
    avatar_url: null,
    avg_consult_minutes: 0,
  },
  {
    id: '22222222-2222-4222-8222-222222222206',
    email: 'desk@darbhangahospital.in',
    password: 'DeskOpd@2026',
    full_name: 'Ramesh Thakur (OPD Desk)',
    full_name_hi: 'रमेश ठाकुर (पंजीकरण काउंटर)',
    role: 'RECEPTIONIST',
    department_id: null,
    room_no: 'DESK-A',
    qualification: 'Hospital Operations Executive',
    registration_no: 'DBH-STAFF-102',
    consultation_fee: 0,
    opd_timings: '07:30 AM - 03:30 PM',
    avatar_url: null,
    avg_consult_minutes: 0,
  },
  {
    id: '22222222-2222-4222-8222-222222222207',
    email: 'admin@darbhangahospital.in',
    password: 'HospitalAdmin@2026',
    full_name: 'Dr. S. N. Jha (Medical Superintendent)',
    full_name_hi: 'डॉ. एस. एन. झा (चिकित्सा अधीक्षक)',
    role: 'ADMIN',
    department_id: null,
    room_no: 'ADMIN',
    qualification: 'MBBS, MHA',
    registration_no: 'BMC-31008',
    consultation_fee: 0,
    opd_timings: '09:00 AM - 06:00 PM',
    avatar_url: null,
    avg_consult_minutes: 0,
  },
];

export const SEED_FAMILIES = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    phone: '9835011223',
    primary_contact_name: 'Suresh Jha',
    address: 'Donar Chowk, Darbhanga, Bihar - 846004',
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    phone: '9431022445',
    primary_contact_name: 'Farida Khatoon',
    address: 'Laheriasarai, Darbhanga, Bihar - 846001',
  },
  {
    id: '33333333-3333-4333-8333-333333333303',
    phone: '9934055667',
    primary_contact_name: 'Manoj Mandal',
    address: 'Mirzapur, Darbhanga, Bihar - 846004',
  },
];

export const SEED_PATIENTS: Array<{
  id: string;
  family_account_id: string;
  uhid: string;
  abha_id: string | null;
  full_name: string;
  age: number;
  gender: GenderType;
  blood_group: string | null;
  allergies: string | null;
}> = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    family_account_id: '33333333-3333-4333-8333-333333333301',
    uhid: 'DBH-UHID-2026-0001',
    abha_id: '24118956234011',
    full_name: 'Suresh Jha',
    age: 54,
    gender: 'MALE',
    blood_group: 'B+',
    allergies: 'Sulfa drugs',
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    family_account_id: '33333333-3333-4333-8333-333333333301',
    uhid: 'DBH-UHID-2026-0002',
    abha_id: '24118956234012',
    full_name: 'Meena Devi',
    age: 49,
    gender: 'FEMALE',
    blood_group: 'O+',
    allergies: 'Dust Allergy',
  },
  {
    id: '44444444-4444-4444-8444-444444444403',
    family_account_id: '33333333-3333-4333-8333-333333333302',
    uhid: 'DBH-UHID-2026-0003',
    abha_id: '91345678901234',
    full_name: 'Farida Khatoon',
    age: 34,
    gender: 'FEMALE',
    blood_group: 'A+',
    allergies: null,
  },
  {
    id: '44444444-4444-4444-8444-444444444404',
    family_account_id: '33333333-3333-4333-8333-333333333303',
    uhid: 'DBH-UHID-2026-0004',
    abha_id: null,
    full_name: 'Manoj Mandal',
    age: 42,
    gender: 'MALE',
    blood_group: 'AB+',
    allergies: 'Penicillin',
  },
  {
    id: '44444444-4444-4444-8444-444444444405',
    family_account_id: '33333333-3333-4333-8333-333333333303',
    uhid: 'DBH-UHID-2026-0005',
    abha_id: null,
    full_name: 'Aarav Mandal',
    age: 7,
    gender: 'MALE',
    blood_group: 'B+',
    allergies: null,
  },
];

export interface SeedMedicalHistoryItem {
  id: string;
  appointment_id: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  diagnosis: string;
  illness_tags: string[];
  clinical_notes: string;
  medications: MedicationItem[];
  lab_tests: string[];
  days_ago: number;
  chief_complaint: string;
}

export const SEED_PAST_APPOINTMENTS_AND_RECORDS: SeedMedicalHistoryItem[] = [
  {
    id: '66666666-6666-4666-8666-666666666601',
    appointment_id: '55555555-5555-4555-8555-555555555591',
    patient_id: '44444444-4444-4444-8444-444444444401',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    diagnosis: 'Essential Hypertension Stage 1 with Mild Dyslipidemia',
    illness_tags: ['Hypertension', 'BP', 'Cardiac'],
    clinical_notes: 'Salt restriction advised (<5g/day). Morning walk 30 mins. Monitor BP twice weekly.',
    medications: [
      { name: 'Telmisartan (Telma 40)', form: 'Tablet', dosage: '40 mg', frequency: '1-0-0 (Morning)', duration: '30 Days' },
      { name: 'Atorvastatin (Atorva 10)', form: 'Tablet', dosage: '10 mg', frequency: '0-0-1 (Night)', duration: '30 Days' },
    ],
    lab_tests: ['Lipid Profile', 'ECG (12-Lead)', 'KFT (Kidney Function Test)'],
    days_ago: 28,
    chief_complaint: 'BP check and mild occipital headache',
  },
  {
    id: '66666666-6666-4666-8666-666666666602',
    appointment_id: '55555555-5555-4555-8555-555555555592',
    patient_id: '44444444-4444-4444-8444-444444444401',
    doctor_id: '22222222-2222-4222-8222-222222222204',
    department_id: '11111111-1111-4111-8111-111111111104',
    diagnosis: 'Acute Gastritis & Pet Dard (Epigastric Tenderness) + Skin Fungal Allergy',
    illness_tags: ['Pet dard', 'Allergy', 'Fungal', 'Gastritis'],
    clinical_notes: 'Complained of Pet dard after spicy meal and seasonal fungal rash / allergy on forearm. Avoid oily foods.',
    medications: [
      { name: 'Pantoprazole (Pan-40)', form: 'Tablet', dosage: '40 mg', frequency: '1-0-0 (Before Breakfast)', duration: '14 Days' },
      { name: 'Dicyclomine + Mefenamic Acid (Meftal-Spas)', form: 'Tablet', dosage: '10/250 mg', frequency: '1-0-1 (After Food)', duration: '5 Days' },
      { name: 'Levocetirizine + Montelukast (Montair LC)', form: 'Tablet', dosage: '5/10 mg', frequency: '0-0-1 (HS)', duration: '10 Days' },
      { name: 'Ketoconazole Cream 2%', form: 'Cream/Gel', dosage: 'Topical', frequency: 'Apply Twice Daily', duration: '14 Days' },
    ],
    lab_tests: ['LFT (Liver Function Test)', 'USG Whole Abdomen'],
    days_ago: 14,
    chief_complaint: 'Pet dard and skin allergy rash',
  },
  {
    id: '66666666-6666-4666-8666-666666666603',
    appointment_id: '55555555-5555-4555-8555-555555555593',
    patient_id: '44444444-4444-4444-8444-444444444404',
    doctor_id: '22222222-2222-4222-8222-222222222204',
    department_id: '11111111-1111-4111-8111-111111111104',
    diagnosis: 'Allergic Rhinitis & Seasonal Allergy',
    illness_tags: ['Allergy', 'Khansi', 'Rhinitis'],
    clinical_notes: 'Allergy triggered by dust exposure. Steam inhalation twice daily.',
    medications: [
      { name: 'Cetirizine (Okacet 10mg)', form: 'Tablet', dosage: '10 mg', frequency: '0-0-1 (Bedtime)', duration: '7 Days' },
    ],
    lab_tests: ['CBC (Complete Blood Count)'],
    days_ago: 10,
    chief_complaint: 'Sneezing, nasal allergy and mild cough',
  },
];

export interface SeedTodayQueueItem {
  id: string;
  reference_no: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  room_no: string;
  token_number: number;
  visit_type: VisitType;
  chief_complaint: string;
  symptom_tags: string[];
  status: 'WAITING' | 'VITALS_DONE' | 'IN_CONSULT' | 'COMPLETED' | 'HOLD' | 'SKIPPED';
  fee_amount: number;
  payment_mode: PaymentMode;
  payment_status: PaymentStatus;
  consult_duration_seconds: number | null;
  with_vitals?: {
    bp_systolic: number;
    bp_diastolic: number;
    pulse_bpm: number;
    temp_f: number;
    spo2: number;
    weight_kg: number;
    height_cm: number;
    triage_notes: string;
  };
}

export const SEED_TODAY_QUEUE: SeedTodayQueueItem[] = [
  // Room 101 - Cardiology (Dr. Verma) - 3 completed (gives rolling avg), 1 IN_CONSULT (#4), 1 VITALS_DONE (#5), 1 WAITING (#6)
  {
    id: '55555555-5555-4555-8555-555555555501',
    reference_no: 'DBH-2026-0101',
    patient_id: '44444444-4444-4444-8444-444444444404',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 1,
    visit_type: 'ONLINE',
    chief_complaint: 'Routine cardiac review and BP check',
    symptom_tags: ['BP / Sugar'],
    status: 'COMPLETED',
    fee_amount: 500,
    payment_mode: 'RAZORPAY',
    payment_status: 'PAID',
    consult_duration_seconds: 480,
  },
  {
    id: '55555555-5555-4555-8555-555555555502',
    reference_no: 'DBH-2026-0102',
    patient_id: '44444444-4444-4444-8444-444444444402',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 2,
    visit_type: 'WALK_IN',
    chief_complaint: 'Mild palpitations since yesterday',
    symptom_tags: ['Seene me Dard'],
    status: 'COMPLETED',
    fee_amount: 500,
    payment_mode: 'CASH',
    payment_status: 'PAID',
    consult_duration_seconds: 540,
  },
  {
    id: '55555555-5555-4555-8555-555555555503',
    reference_no: 'DBH-2026-0103',
    patient_id: '44444444-4444-4444-8444-444444444403',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 3,
    visit_type: 'ONLINE',
    chief_complaint: 'ECG verification before dental procedure',
    symptom_tags: ['BP / Sugar'],
    status: 'COMPLETED',
    fee_amount: 500,
    payment_mode: 'RAZORPAY',
    payment_status: 'PAID',
    consult_duration_seconds: 420,
  },
  {
    id: '55555555-5555-4555-8555-555555555504',
    reference_no: 'DBH-2026-0104',
    patient_id: '44444444-4444-4444-8444-444444444401',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 4,
    visit_type: 'FOLLOW_UP',
    chief_complaint: 'Seene me Dard on brisk walk & BP review',
    symptom_tags: ['Seene me Dard', 'BP / Sugar'],
    status: 'IN_CONSULT',
    fee_amount: 500,
    payment_mode: 'UPI_COUNTER',
    payment_status: 'PAID',
    consult_duration_seconds: null,
    with_vitals: {
      bp_systolic: 146,
      bp_diastolic: 92,
      pulse_bpm: 84,
      temp_f: 98.4,
      spo2: 98,
      weight_kg: 74.5,
      height_cm: 171,
      triage_notes: 'Mild elevated BP recorded at triage; prior HTN history.',
    },
  },
  {
    id: '55555555-5555-4555-8555-555555555505',
    reference_no: 'DBH-2026-0105',
    patient_id: '44444444-4444-4444-8444-444444444402',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 5,
    visit_type: 'ONLINE',
    chief_complaint: 'Dizziness & fluctuating blood pressure',
    symptom_tags: ['BP / Sugar'],
    status: 'VITALS_DONE',
    fee_amount: 500,
    payment_mode: 'RAZORPAY',
    payment_status: 'PAID',
    consult_duration_seconds: null,
    with_vitals: {
      bp_systolic: 132,
      bp_diastolic: 84,
      pulse_bpm: 78,
      temp_f: 98.6,
      spo2: 99,
      weight_kg: 62.0,
      height_cm: 158,
      triage_notes: 'Ready for Room 101.',
    },
  },
  {
    id: '55555555-5555-4555-8555-555555555506',
    reference_no: 'DBH-2026-0106',
    patient_id: '44444444-4444-4444-8444-444444444404',
    doctor_id: '22222222-2222-4222-8222-222222222201',
    department_id: '11111111-1111-4111-8111-111111111101',
    room_no: '101',
    token_number: 6,
    visit_type: 'WALK_IN',
    chief_complaint: 'Annual cardiac wellness checkup',
    symptom_tags: ['BP / Sugar'],
    status: 'WAITING',
    fee_amount: 500,
    payment_mode: 'CASH',
    payment_status: 'PAID',
    consult_duration_seconds: null,
  },
  // Room 104 - General Medicine & Pediatrics (Dr. Mishra)
  {
    id: '55555555-5555-4555-8555-555555555507',
    reference_no: 'DBH-2026-0401',
    patient_id: '44444444-4444-4444-8444-444444444405',
    doctor_id: '22222222-2222-4222-8222-222222222204',
    department_id: '11111111-1111-4111-8111-111111111105',
    room_no: '104',
    token_number: 1,
    visit_type: 'ONLINE',
    chief_complaint: 'Bukhar and mild Khansi for 2 days',
    symptom_tags: ['Bukhar', 'Khansi'],
    status: 'VITALS_DONE',
    fee_amount: 350,
    payment_mode: 'RAZORPAY',
    payment_status: 'PAID',
    consult_duration_seconds: null,
    with_vitals: {
      bp_systolic: 102,
      bp_diastolic: 68,
      pulse_bpm: 98,
      temp_f: 101.2,
      spo2: 98,
      weight_kg: 23.4,
      height_cm: 121,
      triage_notes: 'Pediatric fever 101.2 F, hydrated.',
    },
  },
];
