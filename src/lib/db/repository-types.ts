import type {
  AdminAnalyticsData,
  AppointmentDetailed,
  AuthSessionUser,
  Department,
  MedicalRecord,
  Patient,
  PublicTrackData,
  RoomQueueState,
  RoomTVData,
  StaffProfile,
  Vitals,
} from '@/types/hospital';
import type {
  createOnlineOrderSchema,
  createPrescriptionSchema,
  queueActionSchema,
  verifyRazorpayPaymentSchema,
  vitalsSchema,
  walkInAppointmentSchema,
} from '@/lib/validators';
import type { z } from 'zod';

export type CreateOnlineOrderInput = z.infer<typeof createOnlineOrderSchema>;
export type VerifyRazorpayInput = z.infer<typeof verifyRazorpayPaymentSchema>;
export type WalkInInput = z.infer<typeof walkInAppointmentSchema>;
export type VitalsInput = z.infer<typeof vitalsSchema>;
export type PrescriptionInput = z.infer<typeof createPrescriptionSchema>;
export type QueueActionInput = z.infer<typeof queueActionSchema>;

export interface PublicDoctorSummary {
  id: string;
  full_name: string;
  full_name_hi: string | null;
  department_id: string | null;
  department_name_en: string;
  department_name_hi: string;
  department_slug: string;
  room_no: string;
  qualification: string | null;
  registration_no: string | null;
  consultation_fee: number;
  opd_timings: string | null;
  avatar_url: string | null;
  avg_consult_minutes: number;
  current_serving_token: number;
  rolling_avg_minutes: number;
  is_paused: boolean;
  waiting_count: number;
}

export interface FamilyLookupResult {
  found: boolean;
  phone: string;
  family_account_id: string | null;
  primary_contact_name: string | null;
  patients: Patient[];
  recent_visits?: Array<{
    appointment_id: string;
    reference_no: string;
    appointment_date: string;
    doctor_id: string;
    doctor_name: string;
    department_name: string;
    chief_complaint: string;
    illness_tags: string[];
    patient_id: string;
  }>;
}

export interface PendingOrderResponse {
  already_paid: boolean;
  appointment?: AppointmentDetailed;
  order?: {
    order_id: string;
    amount_paise: number;
    currency: 'INR';
    key_id: string;
    is_test_simulator_mode: boolean;
    doctor_name: string;
    patient_name: string;
  };
}

export interface DoctorConsoleData {
  doctor: StaffProfile;
  room_state: RoomQueueState;
  appointments: AppointmentDetailed[];
  active_patient_history: MedicalRecord[];
}

export interface HospitalRepository {
  getPublicHospitalDirectory(): Promise<{
    departments: Department[];
    doctors: PublicDoctorSummary[];
  }>;

  lookupFamilyByPhone(phone: string, includeRecentVisits?: boolean): Promise<FamilyLookupResult>;

  createPendingOnlineOrder(input: CreateOnlineOrderInput): Promise<PendingOrderResponse>;

  verifyRazorpayAndFinalizeAppointment(input: VerifyRazorpayInput): Promise<AppointmentDetailed>;

  createWalkInAppointment(input: WalkInInput, actor: AuthSessionUser): Promise<AppointmentDetailed>;

  getPublicTrackByReference(referenceNo: string): Promise<PublicTrackData>;

  getRoomTvState(roomNo: string): Promise<RoomTVData>;

  findAppointmentForTriage(qrOrRef: string): Promise<AppointmentDetailed>;

  submitTriageVitals(
    input: VitalsInput,
    nurseUser: AuthSessionUser
  ): Promise<{ appointment: AppointmentDetailed; vitals: Vitals }>;

  getDoctorConsoleData(doctorUser: AuthSessionUser, date?: string): Promise<DoctorConsoleData>;

  performDoctorQueueAction(
    input: QueueActionInput,
    doctorUser: AuthSessionUser
  ): Promise<{ room_state: RoomQueueState; appointments: AppointmentDetailed[] }>;

  saveMedicalRecordPrescription(
    input: PrescriptionInput,
    doctorUser: AuthSessionUser
  ): Promise<{ record: MedicalRecord; appointment: AppointmentDetailed }>;

  searchPatientMedicalHistory(
    patientId: string,
    query: string,
    actorUser: AuthSessionUser
  ): Promise<MedicalRecord[]>;

  getAdminAnalytics(date: string, adminUser: AuthSessionUser): Promise<AdminAnalyticsData>;

  updateDoctorConfig(
    doctorId: string,
    updates: { consultation_fee?: number; opd_timings?: string; active?: boolean },
    adminUser: AuthSessionUser
  ): Promise<StaffProfile>;

  authenticateStaff(email: string, password: string): Promise<{
    user: AuthSessionUser;
    supabaseSessionTokens?: { access_token: string; refresh_token: string };
  }>;

  getStaffProfileById(id: string): Promise<AuthSessionUser | null>;
}
