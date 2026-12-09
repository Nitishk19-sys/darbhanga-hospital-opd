export type UserRole = 'ADMIN' | 'DOCTOR' | 'NURSE' | 'RECEPTIONIST';

export type AppointmentStatus =
  | 'WAITING'
  | 'VITALS_DONE'
  | 'IN_CONSULT'
  | 'HOLD'
  | 'SKIPPED'
  | 'COMPLETED'
  | 'CANCELLED';

export type VisitType = 'ONLINE' | 'WALK_IN' | 'FOLLOW_UP';

export type PaymentMode = 'RAZORPAY' | 'CASH' | 'UPI_COUNTER' | 'CARD_COUNTER';

export type PaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED' | 'FAILED';

export type GenderType = 'MALE' | 'FEMALE' | 'OTHER';

export interface Department {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  description_en: string | null;
  description_hi: string | null;
  base_fee: number;
  active: boolean;
}

export interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  full_name_hi: string | null;
  role: UserRole;
  department_id: string | null;
  department_name_en?: string;
  department_name_hi?: string;
  room_no: string | null;
  qualification: string | null;
  registration_no: string | null;
  consultation_fee: number;
  opd_timings: string | null;
  avatar_url: string | null;
  avg_consult_minutes: number;
  active: boolean;
}

export interface FamilyAccount {
  id: string;
  phone: string;
  primary_contact_name: string | null;
  address: string;
  created_at: string;
}

export interface Patient {
  id: string;
  family_account_id: string;
  uhid: string;
  abha_id: string | null;
  full_name: string;
  age: number;
  gender: GenderType;
  blood_group: string | null;
  allergies: string | null;
  created_at: string;
}

export interface Vitals {
  id: string;
  appointment_id: string;
  patient_id: string;
  recorded_by: string | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  pulse_bpm: number | null;
  temp_f: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  triage_notes: string | null;
  recorded_at: string;
}

export interface MedicationItem {
  name: string;
  form: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Cream/Gel' | 'Drops' | 'Inhaler';
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface MedicalRecord {
  id: string;
  appointment_id: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  diagnosis: string;
  illness_tags: string[];
  clinical_notes: string | null;
  medications: MedicationItem[];
  lab_tests: string[];
  follow_up_date: string | null;
  doctor_name_snapshot: string;
  doctor_reg_snapshot: string;
  hospital_address_snapshot: string;
  created_at: string;
  chief_complaint?: string;
  appointment_date?: string;
}

export interface Appointment {
  id: string;
  reference_no: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  room_no: string;
  appointment_date: string;
  token_number: number;
  visit_type: VisitType;
  parent_appointment_id: string | null;
  chief_complaint: string;
  symptom_tags: string[];
  status: AppointmentStatus;
  fee_amount: number;
  payment_mode: PaymentMode;
  payment_status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  dpdpa_consent: boolean;
  dpdpa_consent_at: string | null;
  eta_minutes: number;
  called_at: string | null;
  consult_started_at: string | null;
  completed_at: string | null;
  consult_duration_seconds: number | null;
  created_at: string;
  updated_at: string;
}

export interface AppointmentDetailed extends Appointment {
  patient: Patient & { phone?: string };
  doctor: Pick<StaffProfile, 'id' | 'full_name' | 'full_name_hi' | 'qualification' | 'registration_no' | 'room_no' | 'avatar_url' | 'opd_timings'>;
  department: Pick<Department, 'id' | 'slug' | 'name_en' | 'name_hi'>;
  vitals: Vitals | null;
  medical_record: MedicalRecord | null;
}

export interface RoomQueueState {
  room_no: string;
  doctor_id: string;
  department_id: string;
  current_serving_token: number;
  current_appointment_id: string | null;
  is_paused: boolean;
  pause_minutes: number;
  pause_until: string | null;
  rolling_avg_minutes: number;
  updated_at: string;
}

export interface QueueBroadcastEvent {
  type: 'QUEUE_UPDATED';
  room_no: string;
  doctor_id: string;
  current_serving_token: number;
  rolling_avg_minutes: number;
  is_paused: boolean;
  pause_minutes: number;
  pause_until: string | null;
  triggered_by_action: 'CALL_NEXT' | 'SKIP' | 'HOLD' | 'PAUSE' | 'RESUME' | 'VITALS_DONE' | 'NEW_TOKEN' | 'COMPLETED';
  appointment_id?: string;
  reference_no?: string;
  timestamp: string;
}

export interface PublicTrackData {
  reference_no: string;
  appointment_date: string;
  token_number: number;
  status: AppointmentStatus;
  visit_type: VisitType;
  room_no: string;
  fee_amount: number;
  payment_mode: PaymentMode;
  payment_status: PaymentStatus;
  chief_complaint: string;
  symptom_tags: string[];
  dpdpa_consent: boolean;
  eta_minutes: number;
  patients_ahead: number;
  current_serving_token: number;
  rolling_avg_minutes: number;
  is_paused: boolean;
  pause_minutes: number;
  pause_until: string | null;
  patient: {
    full_name: string;
    age: number;
    gender: GenderType;
    uhid: string;
    abha_id: string | null;
    phone_masked: string;
  };
  doctor: {
    id: string;
    full_name: string;
    full_name_hi: string | null;
    qualification: string | null;
    registration_no: string | null;
    opd_timings: string | null;
  };
  department: {
    name_en: string;
    name_hi: string;
  };
  has_vitals: boolean;
  has_prescription: boolean;
  prescription: MedicalRecord | null;
  created_at: string;
}

export interface RoomTVData {
  room_no: string;
  doctor: {
    id: string;
    full_name: string;
    full_name_hi: string | null;
    qualification: string | null;
    avatar_url: string | null;
    opd_timings: string | null;
  };
  department: {
    name_en: string;
    name_hi: string;
  };
  queue_state: RoomQueueState;
  currently_serving: {
    token_number: number;
    reference_no: string;
    patient_initials: string;
    status: AppointmentStatus;
  } | null;
  upcoming_tokens: Array<{
    token_number: number;
    reference_no: string;
    patient_initials: string;
    status: AppointmentStatus;
    eta_minutes: number;
  }>;
  waiting_count: number;
}

export interface AdminAnalyticsData {
  date: string;
  summary: {
    total_appointments: number;
    online_bookings: number;
    walk_in_bookings: number;
    completed_consults: number;
    vitals_done_waiting: number;
    total_revenue_inr: number;
    online_revenue_inr: number;
    counter_revenue_inr: number;
    avg_consult_minutes: number;
  };
  by_payment_mode: Array<{
    payment_mode: PaymentMode;
    count: number;
    revenue_inr: number;
  }>;
  by_department: Array<{
    department_id: string;
    name_en: string;
    name_hi: string;
    total_patients: number;
    completed: number;
    revenue_inr: number;
  }>;
  doctor_metrics: Array<{
    doctor_id: string;
    full_name: string;
    room_no: string;
    department_name: string;
    current_serving_token: number;
    total_tokens: number;
    completed_tokens: number;
    rolling_avg_minutes: number;
    revenue_inr: number;
    is_paused: boolean;
    active: boolean;
    consultation_fee: number;
    opd_timings: string | null;
  }>;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department_id: string | null;
  room_no: string | null;
}
