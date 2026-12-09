import type { MedicationItem } from '@/types/hospital';

export const HOSPITAL_INFO = {
  nameEn: 'Darbhanga Multi-Speciality Hospital',
  nameHi: 'दरभंगा मल्टी-स्पेशलिटी हॉस्पिटल',
  taglineEn: 'Smart Paperless OPD & Digital Health Center',
  taglineHi: 'स्मार्ट पेपरलेस ओपीडी एवं डिजिटल स्वास्थ्य केंद्र',
  addressEn: 'Laheriasarai - Tower Chowk Road, Near DMCH Chowk, Darbhanga, Bihar - 846004',
  addressHi: 'लहेरियासराय - टावर चौक रोड, डीएमसीएच चौक के पास, दरभंगा, बिहार - 846004',
  pinCode: '846004',
  city: 'Darbhanga',
  state: 'Bihar',
  helpline: '+91 6272 245000',
  emergency: '+91 6272 245911',
  email: 'opd@darbhangahospital.in',
  abdmFacilityId: 'BR-DBG-HOSP-846004',
  stateRegNo: 'BIHAR/DBG/CLINIC/2026/0842',
} as const;

export interface SymptomChip {
  id: string;
  tag: string;
  labelEn: string;
  labelHi: string;
}

export const QUICK_SYMPTOM_CHIPS: SymptomChip[] = [
  { id: 'fever', tag: 'Bukhar', labelEn: 'Bukhar / Fever', labelHi: 'बुखार (Fever)' },
  { id: 'pet_dard', tag: 'Pet dard', labelEn: 'Pet Dard / Abdominal Pain', labelHi: 'पेट दर्द (Abdominal Pain)' },
  { id: 'cough', tag: 'Khansi', labelEn: 'Khansi / Cough', labelHi: 'खांसी-जुकाम (Cough)' },
  { id: 'chest_pain', tag: 'Seene me Dard', labelEn: 'Seene me Dard / Chest Pain', labelHi: 'सीने में दर्द (Chest Pain)' },
  { id: 'headache', tag: 'Sar Dard', labelEn: 'Sar Dard / Headache', labelHi: 'सिरदर्द (Headache)' },
  { id: 'joint_pain', tag: 'Jodon me Dard', labelEn: 'Jodon me Dard / Joint Pain', labelHi: 'जोड़ों में दर्द (Joint Pain)' },
  { id: 'allergy', tag: 'Allergy', labelEn: 'Allergy / Skin Rash', labelHi: 'एलर्जी / खुजली (Allergy)' },
  { id: 'bp_check', tag: 'BP / Sugar', labelEn: 'BP / Sugar Follow-up', labelHi: 'बीपी / शुगर जांच' },
];

export const MEDICATION_CATALOG: Array<Omit<MedicationItem, 'instructions'> & { category: string }> = [
  { name: 'Paracetamol (Dolo 650)', form: 'Tablet', dosage: '650 mg', frequency: '1-0-1 (SOS Fever)', duration: '3 Days', category: 'Antipyretic' },
  { name: 'Pantoprazole (Pan-40)', form: 'Tablet', dosage: '40 mg', frequency: '1-0-0 (Before Breakfast)', duration: '5 Days', category: 'Gastro' },
  { name: 'Dicyclomine + Mefenamic Acid (Meftal-Spas)', form: 'Tablet', dosage: '10/250 mg', frequency: '1-0-1 (After Food)', duration: '3 Days', category: 'Antispasmodic' },
  { name: 'Azithromycin (Azee 500)', form: 'Tablet', dosage: '500 mg', frequency: '1-0-0 (OD)', duration: '5 Days', category: 'Antibiotic' },
  { name: 'Amoxicillin + Clavulanic Acid (Augmentin 625)', form: 'Tablet', dosage: '625 mg', frequency: '1-0-1 (BD)', duration: '5 Days', category: 'Antibiotic' },
  { name: 'Cetirizine (Okacet 10mg)', form: 'Tablet', dosage: '10 mg', frequency: '0-0-1 (Bedtime)', duration: '5 Days', category: 'Antihistamine' },
  { name: 'Levocetirizine + Montelukast (Montair LC)', form: 'Tablet', dosage: '5/10 mg', frequency: '0-0-1 (HS)', duration: '10 Days', category: 'Allergy' },
  { name: 'Fluconazole (Forcan 150)', form: 'Tablet', dosage: '150 mg', frequency: 'Once Weekly', duration: '4 Weeks', category: 'Antifungal' },
  { name: 'Ketoconazole Cream 2%', form: 'Cream/Gel', dosage: 'Topical', frequency: 'Apply Twice Daily', duration: '14 Days', category: 'Antifungal' },
  { name: 'Amlodipine (Amlong 5)', form: 'Tablet', dosage: '5 mg', frequency: '1-0-0 (Morning)', duration: '30 Days', category: 'Cardiac' },
  { name: 'Telmisartan (Telma 40)', form: 'Tablet', dosage: '40 mg', frequency: '1-0-0 (Morning)', duration: '30 Days', category: 'Cardiac' },
  { name: 'Atorvastatin (Atorva 10)', form: 'Tablet', dosage: '10 mg', frequency: '0-0-1 (Night)', duration: '30 Days', category: 'Cardiac' },
  { name: 'Metformin (Glycomet 500 SR)', form: 'Tablet', dosage: '500 mg', frequency: '1-0-1 (With Meals)', duration: '30 Days', category: 'Diabetes' },
  { name: 'Ondansetron (Emeset 4)', form: 'Tablet', dosage: '4 mg', frequency: '1-0-1 (Before Food)', duration: '3 Days', category: 'Antiemetic' },
  { name: 'ORS Electrolytes Sachet', form: 'Syrup', dosage: '1 Sachet in 1L Water', frequency: 'Sip Frequently', duration: '3 Days', category: 'Hydration' },
  { name: 'Aceclofenac + Paracetamol (Zerodol-P)', form: 'Tablet', dosage: '100/325 mg', frequency: '1-0-1 (After Food)', duration: '5 Days', category: 'Orthopedic' },
  { name: 'Diclofenac Gel (Voveran)', form: 'Cream/Gel', dosage: 'Topical', frequency: 'Apply 2-3 times daily', duration: '7 Days', category: 'Orthopedic' },
  { name: 'Calcium + Vitamin D3 (Shelcal 500)', form: 'Tablet', dosage: '500 mg', frequency: '0-1-0 (After Lunch)', duration: '30 Days', category: 'Supplement' },
  { name: 'Iron + Folic Acid (Orofer XT)', form: 'Tablet', dosage: '100 mg', frequency: '0-1-0 (After Lunch)', duration: '30 Days', category: 'Gynaecology' },
  { name: 'Paracetamol Pediatric Drops/Syrup (Calpol 250)', form: 'Syrup', dosage: '5 ml', frequency: 'SOS / TDS', duration: '3 Days', category: 'Pediatrics' },
];

export const LAB_TEST_CATALOG: string[] = [
  'CBC (Complete Blood Count)',
  'LFT (Liver Function Test)',
  'KFT (Kidney Function Test)',
  'Blood Sugar (Fasting & PP)',
  'HbA1c',
  'Lipid Profile',
  'ECG (12-Lead)',
  'X-Ray Chest PA View',
  'X-Ray Spine / Joint',
  'USG Whole Abdomen',
  'Thyroid Profile (T3, T4, TSH)',
  'Urine Routine & Microscopy',
  'Dengue / Malaria Antigen',
];

export const QUEUE_CHANNEL_NAME = 'queue-updates';
