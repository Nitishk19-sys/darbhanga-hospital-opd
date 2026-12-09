import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/lib/db/errors';
import type {
  CreateOnlineOrderInput,
  DoctorConsoleData,
  FamilyLookupResult,
  HospitalRepository,
  PendingOrderResponse,
  PrescriptionInput,
  PublicDoctorSummary,
  QueueActionInput,
  VerifyRazorpayInput,
  VitalsInput,
  WalkInInput,
} from '@/lib/db/repository-types';
import { getSupabaseServiceClient, getSupabaseUserClient } from '@/lib/db/supabase-client';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import {
  calculatePatientEtaMinutes,
  calculateRollingAvgMinutes,
  generateReferenceNo,
  generateUhid,
  getPatientInitials,
  getTodayIstDateString,
  maskPhoneNumber,
  parseQrOrReference,
} from '@/lib/queue-engine';
import { createRazorpayOrder, getRazorpayConfigStatus, verifyRazorpaySignature } from '@/lib/razorpay';
import {
  assertCanReadMedicalHistory,
  assertDoctorCanWritePrescription,
  assertDoctorRoomAccess,
  assertRoles,
} from '@/lib/rbac';
import { broadcastQueueUpdate } from '@/lib/realtime';
import type {
  AdminAnalyticsData,
  AppointmentDetailed,
  AppointmentStatus,
  AuthSessionUser,
  Department,
  MedicalRecord,
  Patient,
  PaymentMode,
  PublicTrackData,
  RoomQueueState,
  RoomTVData,
  StaffProfile,
  Vitals,
} from '@/types/hospital';

interface RawAppointmentRow {
  id: string;
  reference_no: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  room_no: string;
  appointment_date: string;
  token_number: number;
  visit_type: AppointmentDetailed['visit_type'];
  parent_appointment_id: string | null;
  chief_complaint: string;
  symptom_tags: string[];
  status: AppointmentStatus;
  fee_amount: number;
  payment_mode: PaymentMode;
  payment_status: AppointmentDetailed['payment_status'];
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
  patient: Patient & { family_accounts?: { phone: string } | null };
  doctor: Pick<
    StaffProfile,
    'id' | 'full_name' | 'full_name_hi' | 'qualification' | 'registration_no' | 'room_no' | 'avatar_url' | 'opd_timings'
  >;
  department: Pick<Department, 'id' | 'slug' | 'name_en' | 'name_hi'>;
}

async function fetchAppointmentDetailed(
  client: SupabaseClient,
  appointmentId: string
): Promise<AppointmentDetailed> {
  const { data, error } = await client
    .from('appointments')
    .select(
      `
      id, reference_no, patient_id, doctor_id, department_id, room_no,
      appointment_date, token_number, visit_type, parent_appointment_id,
      chief_complaint, symptom_tags, status, fee_amount, payment_mode, payment_status,
      razorpay_order_id, razorpay_payment_id, dpdpa_consent, dpdpa_consent_at,
      eta_minutes, called_at, consult_started_at, completed_at, consult_duration_seconds,
      created_at, updated_at,
      patient:patients!appointments_patient_id_fkey (
        id, family_account_id, uhid, abha_id, full_name, age, gender, blood_group, allergies, created_at,
        family_accounts!patients_family_account_id_fkey ( phone )
      ),
      doctor:profiles!appointments_doctor_id_fkey (
        id, full_name, full_name_hi, qualification, registration_no, room_no, avatar_url, opd_timings
      ),
      department:departments!appointments_department_id_fkey (
        id, slug, name_en, name_hi
      )
    `
    )
    .eq('id', appointmentId)
    .single();

  if (error || !data) {
    throw new AppError(error?.message || 'Appointment not found', 404, 'NOT_FOUND');
  }

  const row = data as unknown as RawAppointmentRow;
  const { data: vitalsData } = await client
    .from('vitals')
    .select('*')
    .eq('appointment_id', appointmentId)
    .maybeSingle();

  const { data: mrData } = await client
    .from('medical_records')
    .select('*')
    .eq('appointment_id', appointmentId)
    .maybeSingle();

  return {
    id: row.id,
    reference_no: row.reference_no,
    patient_id: row.patient_id,
    doctor_id: row.doctor_id,
    department_id: row.department_id,
    room_no: row.room_no,
    appointment_date: row.appointment_date,
    token_number: row.token_number,
    visit_type: row.visit_type,
    parent_appointment_id: row.parent_appointment_id,
    chief_complaint: row.chief_complaint,
    symptom_tags: row.symptom_tags || [],
    status: row.status,
    fee_amount: row.fee_amount,
    payment_mode: row.payment_mode,
    payment_status: row.payment_status,
    razorpay_order_id: row.razorpay_order_id,
    razorpay_payment_id: row.razorpay_payment_id,
    dpdpa_consent: row.dpdpa_consent,
    dpdpa_consent_at: row.dpdpa_consent_at,
    eta_minutes: row.eta_minutes,
    called_at: row.called_at,
    consult_started_at: row.consult_started_at,
    completed_at: row.completed_at,
    consult_duration_seconds: row.consult_duration_seconds,
    created_at: row.created_at,
    updated_at: row.updated_at,
    patient: {
      id: row.patient.id,
      family_account_id: row.patient.family_account_id,
      uhid: row.patient.uhid,
      abha_id: row.patient.abha_id,
      full_name: row.patient.full_name,
      age: row.patient.age,
      gender: row.patient.gender,
      blood_group: row.patient.blood_group,
      allergies: row.patient.allergies,
      created_at: row.patient.created_at,
      phone: row.patient.family_accounts?.phone,
    },
    doctor: row.doctor,
    department: row.department,
    vitals: (vitalsData as Vitals | null) ?? null,
    medical_record: (mrData as MedicalRecord | null) ?? null,
  };
}

async function resolveOrCreatePatientSupabase(
  client: SupabaseClient,
  params: {
    phone: string;
    patient_id?: string;
    new_patient?: {
      full_name: string;
      age: number;
      gender: Patient['gender'];
      abha_id?: string | null;
      blood_group?: string | null;
      allergies?: string | null;
      primary_contact_name?: string;
    };
  }
): Promise<{ patientId: string; patientName: string }> {
  const { data: existingFamily } = await client
    .from('family_accounts')
    .select('id')
    .eq('phone', params.phone)
    .maybeSingle();

  let familyId = existingFamily?.id as string | undefined;
  if (!familyId) {
    const { data: createdFamily, error: famErr } = await client
      .from('family_accounts')
      .insert({
        phone: params.phone,
        primary_contact_name:
          params.new_patient?.primary_contact_name || params.new_patient?.full_name || 'OPD Family',
      })
      .select('id')
      .single();

    if (famErr || !createdFamily) {
      throw new AppError(famErr?.message || 'Failed to register family account', 500, 'DB_ERROR');
    }
    familyId = createdFamily.id as string;
  }

  if (params.patient_id) {
    const { data: pat } = await client
      .from('patients')
      .select('id, full_name')
      .eq('id', params.patient_id)
      .eq('family_account_id', familyId)
      .maybeSingle();

    if (!pat) {
      throw new AppError('Selected patient does not belong to this mobile number.', 400, 'INVALID_PATIENT');
    }
    return { patientId: pat.id as string, patientName: pat.full_name as string };
  }

  if (!params.new_patient) {
    throw new AppError('Provide either patient_id or new_patient details.', 400, 'PATIENT_REQUIRED');
  }

  const { count } = await client.from('patients').select('id', { count: 'exact', head: true });
  const uhid = generateUhid((count ?? 0) + 1);

  const { data: createdPat, error: patErr } = await client
    .from('patients')
    .insert({
      family_account_id: familyId,
      uhid,
      abha_id: params.new_patient.abha_id || null,
      full_name: params.new_patient.full_name,
      age: params.new_patient.age,
      gender: params.new_patient.gender,
      blood_group: params.new_patient.blood_group || null,
      allergies: params.new_patient.allergies || null,
    })
    .select('id, full_name')
    .single();

  if (patErr || !createdPat) {
    throw new AppError(patErr?.message || 'Failed to create patient record', 500, 'DB_ERROR');
  }

  return { patientId: createdPat.id as string, patientName: createdPat.full_name as string };
}

async function recalculateRoomEtasSupabase(
  client: SupabaseClient,
  roomNo: string,
  doctorId: string
): Promise<RoomQueueState> {
  const today = getTodayIstDateString();
  const { data: completed } = await client
    .from('appointments')
    .select('consult_duration_seconds')
    .eq('doctor_id', doctorId)
    .eq('status', 'COMPLETED')
    .not('consult_duration_seconds', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(5);

  const { data: doc } = await client
    .from('profiles')
    .select('avg_consult_minutes')
    .eq('id', doctorId)
    .single();

  const rollingAvg = calculateRollingAvgMinutes(
    (completed || []).map((r) => Number(r.consult_duration_seconds)),
    Number(doc?.avg_consult_minutes ?? 8)
  );

  const { data: state, error: stateErr } = await client
    .from('room_queue_state')
    .update({ rolling_avg_minutes: rollingAvg })
    .eq('room_no', roomNo)
    .select('*')
    .single();

  if (stateErr || !state) {
    throw new AppError(stateErr?.message || `Room ${roomNo} state missing`, 404, 'ROOM_NOT_FOUND');
  }

  const typedState = state as RoomQueueState;
  const { data: waitingAppts } = await client
    .from('appointments')
    .select('id, token_number')
    .eq('room_no', roomNo)
    .eq('appointment_date', today)
    .in('status', ['WAITING', 'VITALS_DONE', 'HOLD', 'SKIPPED']);

  for (const appt of waitingAppts || []) {
    const newEta = calculatePatientEtaMinutes({
      patientToken: Number(appt.token_number),
      currentServingToken: typedState.current_serving_token,
      rollingAvgMinutes: Number(typedState.rolling_avg_minutes),
      isPaused: typedState.is_paused,
      pauseMinutes: typedState.pause_minutes,
      pauseUntilIso: typedState.pause_until,
    });
    await client.from('appointments').update({ eta_minutes: newEta }).eq('id', appt.id);
  }

  return typedState;
}

export const supabaseHospitalRepository: HospitalRepository = {
  async getPublicHospitalDirectory() {
    const svc = getSupabaseServiceClient();
    const today = getTodayIstDateString();

    const { data: departments } = await svc
      .from('departments')
      .select('id, slug, name_en, name_hi, description_en, description_hi, base_fee, active')
      .eq('active', true)
      .order('name_en', { ascending: true });

    const { data: doctors } = await svc
      .from('profiles')
      .select(
        `
        id, full_name, full_name_hi, department_id, room_no, qualification, registration_no,
        consultation_fee, opd_timings, avatar_url, avg_consult_minutes,
        department:departments!profiles_department_id_fkey ( name_en, name_hi, slug )
      `
      )
      .eq('role', 'DOCTOR')
      .eq('active', true)
      .order('room_no', { ascending: true });

    const { data: roomStates } = await svc.from('room_queue_state').select('*');
    const { data: activeToday } = await svc
      .from('appointments')
      .select('doctor_id')
      .eq('appointment_date', today)
      .in('status', ['WAITING', 'VITALS_DONE', 'HOLD']);

    const summaries: PublicDoctorSummary[] = (doctors || []).map((doc) => {
      const state = (roomStates || []).find((r) => r.doctor_id === doc.id);
      const dept = doc.department as unknown as { name_en: string; name_hi: string; slug: string } | null;
      return {
        id: doc.id as string,
        full_name: doc.full_name as string,
        full_name_hi: (doc.full_name_hi as string | null) ?? null,
        department_id: (doc.department_id as string | null) ?? null,
        department_name_en: dept?.name_en || 'General OPD',
        department_name_hi: dept?.name_hi || 'ओपीडी',
        department_slug: dept?.slug || 'general-medicine',
        room_no: (doc.room_no as string | null) || '101',
        qualification: (doc.qualification as string | null) ?? null,
        registration_no: (doc.registration_no as string | null) ?? null,
        consultation_fee: Number(doc.consultation_fee),
        opd_timings: (doc.opd_timings as string | null) ?? null,
        avatar_url: (doc.avatar_url as string | null) ?? null,
        avg_consult_minutes: Number(doc.avg_consult_minutes),
        current_serving_token: Number(state?.current_serving_token ?? 0),
        rolling_avg_minutes: Number(state?.rolling_avg_minutes ?? doc.avg_consult_minutes ?? 8),
        is_paused: Boolean(state?.is_paused ?? false),
        waiting_count: (activeToday || []).filter((a) => a.doctor_id === doc.id).length,
      };
    });

    return {
      departments: (departments as Department[]) || [],
      doctors: summaries,
    };
  },

  async lookupFamilyByPhone(phone: string, includeRecentVisits = false): Promise<FamilyLookupResult> {
    const client = includeRecentVisits ? await getSupabaseUserClient() : getSupabaseServiceClient();
    const { data: fam } = await client
      .from('family_accounts')
      .select('id, primary_contact_name')
      .eq('phone', phone)
      .maybeSingle();

    if (!fam) {
      return {
        found: false,
        phone,
        family_account_id: null,
        primary_contact_name: null,
        patients: [],
        recent_visits: [],
      };
    }

    const { data: patients } = await client
      .from('patients')
      .select('*')
      .eq('family_account_id', fam.id)
      .order('created_at', { ascending: true });

    let recentVisits: FamilyLookupResult['recent_visits'];
    if (includeRecentVisits && patients && patients.length > 0) {
      const patIds = patients.map((p) => p.id);
      const { data: appts } = await client
        .from('appointments')
        .select(
          `
          id, reference_no, appointment_date, doctor_id, chief_complaint, symptom_tags, patient_id,
          doctor:profiles!appointments_doctor_id_fkey ( full_name ),
          department:departments!appointments_department_id_fkey ( name_en )
        `
        )
        .in('patient_id', patIds)
        .order('created_at', { ascending: false })
        .limit(10);

      recentVisits = (appts || []).map((a) => ({
        appointment_id: a.id as string,
        reference_no: a.reference_no as string,
        appointment_date: a.appointment_date as string,
        doctor_id: a.doctor_id as string,
        doctor_name: (a.doctor as unknown as { full_name: string })?.full_name || 'OPD Doctor',
        department_name: (a.department as unknown as { name_en: string })?.name_en || 'OPD',
        chief_complaint: a.chief_complaint as string,
        illness_tags: (a.symptom_tags as string[]) || [],
        patient_id: a.patient_id as string,
      }));
    }

    return {
      found: true,
      phone,
      family_account_id: fam.id as string,
      primary_contact_name: (fam.primary_contact_name as string | null) ?? null,
      patients: (patients as Patient[]) || [],
      recent_visits: recentVisits,
    };
  },

  async createPendingOnlineOrder(input: CreateOnlineOrderInput): Promise<PendingOrderResponse> {
    const svc = getSupabaseServiceClient();

    const { data: existingTx } = await svc
      .from('payment_transactions')
      .select('*')
      .eq('idempotency_key', input.idempotency_key)
      .maybeSingle();

    if (existingTx) {
      if (existingTx.status === 'VERIFIED' && existingTx.appointment_id) {
        const appt = await fetchAppointmentDetailed(svc, existingTx.appointment_id as string);
        return { already_paid: true, appointment: appt };
      }
      if (existingTx.razorpay_order_id) {
        const cfg = getRazorpayConfigStatus();
        const payload = (existingTx.payload || {}) as Record<string, unknown>;
        return {
          already_paid: false,
          order: {
            order_id: existingTx.razorpay_order_id as string,
            amount_paise: Number(existingTx.amount_paise),
            currency: 'INR',
            key_id: cfg.keyId,
            is_test_simulator_mode: cfg.isTestSimulatorMode,
            doctor_name: String(payload.doctor_name || 'OPD Doctor'),
            patient_name: String(payload.patient_name || 'Patient'),
          },
        };
      }
    }

    const { data: doctor } = await svc
      .from('profiles')
      .select('id, full_name, consultation_fee, room_no, active')
      .eq('id', input.doctor_id)
      .eq('role', 'DOCTOR')
      .maybeSingle();

    if (!doctor || !doctor.active) {
      throw new AppError('Selected doctor is currently unavailable.', 404, 'DOCTOR_UNAVAILABLE');
    }

    const { patientId, patientName } = await resolveOrCreatePatientSupabase(svc, {
      phone: input.phone,
      patient_id: input.patient_id,
      new_patient: input.new_patient,
    });

    const fee = Number(doctor.consultation_fee);
    const order = await createRazorpayOrder({
      amountInr: fee,
      receipt: input.idempotency_key,
      notes: { patient_id: patientId, doctor_id: doctor.id as string, hospital: HOSPITAL_INFO.abdmFacilityId },
    });

    const payload = {
      patient_id: patientId,
      patient_name: patientName,
      doctor_id: doctor.id,
      doctor_name: doctor.full_name,
      department_id: input.department_id,
      room_no: (doctor.room_no as string | null) || '101',
      fee_amount: fee,
      chief_complaint: input.chief_complaint,
      symptom_tags: input.symptom_tags,
      dpdpa_consent: input.dpdpa_consent,
    };

    const { error: txErr } = await svc.from('payment_transactions').insert({
      idempotency_key: input.idempotency_key,
      razorpay_order_id: order.orderId,
      amount_paise: order.amountPaise,
      currency: 'INR',
      status: 'CREATED',
      payload,
    });

    if (txErr) {
      throw new AppError(txErr.message, 500, 'PAYMENT_TX_ERROR');
    }

    return {
      already_paid: false,
      order: {
        order_id: order.orderId,
        amount_paise: order.amountPaise,
        currency: 'INR',
        key_id: order.keyId,
        is_test_simulator_mode: order.isTestSimulatorMode,
        doctor_name: doctor.full_name as string,
        patient_name: patientName,
      },
    };
  },

  async verifyRazorpayAndFinalizeAppointment(input: VerifyRazorpayInput): Promise<AppointmentDetailed> {
    if (
      !verifyRazorpaySignature({
        orderId: input.razorpay_order_id,
        paymentId: input.razorpay_payment_id,
        signature: input.razorpay_signature,
      })
    ) {
      throw new AppError(
        'Payment signature verification failed (HMAC-SHA256 mismatch).',
        401,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    const svc = getSupabaseServiceClient();
    const { data: tx } = await svc
      .from('payment_transactions')
      .select('*')
      .eq('razorpay_order_id', input.razorpay_order_id)
      .maybeSingle();

    if (!tx) {
      throw new AppError('Payment order record not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (tx.status === 'VERIFIED' && tx.appointment_id) {
      return fetchAppointmentDetailed(svc, tx.appointment_id as string);
    }

    const { data: existingAppt } = await svc
      .from('appointments')
      .select('id')
      .eq('razorpay_payment_id', input.razorpay_payment_id)
      .maybeSingle();
    if (existingAppt) {
      return fetchAppointmentDetailed(svc, existingAppt.id as string);
    }

    const payload = tx.payload as {
      patient_id: string;
      doctor_id: string;
      department_id: string;
      room_no: string;
      fee_amount: number;
      chief_complaint: string;
      symptom_tags: string[];
      dpdpa_consent: boolean;
    };

    const today = getTodayIstDateString();
    const { data: tokenData, error: tokenErr } = await svc.rpc('assign_next_token', {
      p_doctor_id: payload.doctor_id,
      p_appointment_date: today,
    });
    if (tokenErr || typeof tokenData !== 'number') {
      throw new AppError(tokenErr?.message || 'Token assignment failed', 500, 'TOKEN_ERROR');
    }

    const { data: roomState } = await svc
      .from('room_queue_state')
      .select('*')
      .eq('room_no', payload.room_no)
      .maybeSingle();

    const etaMinutes = calculatePatientEtaMinutes({
      patientToken: tokenData,
      currentServingToken: Number(roomState?.current_serving_token ?? 0),
      rollingAvgMinutes: Number(roomState?.rolling_avg_minutes ?? 8),
      isPaused: Boolean(roomState?.is_paused),
      pauseMinutes: Number(roomState?.pause_minutes ?? 0),
      pauseUntilIso: (roomState?.pause_until as string | null) ?? null,
    });

    const referenceNo = generateReferenceNo(tokenData);
    const { data: createdAppt, error: apptErr } = await svc
      .from('appointments')
      .insert({
        reference_no: referenceNo,
        patient_id: payload.patient_id,
        doctor_id: payload.doctor_id,
        department_id: payload.department_id,
        room_no: payload.room_no,
        appointment_date: today,
        token_number: tokenData,
        visit_type: 'ONLINE',
        chief_complaint: payload.chief_complaint,
        symptom_tags: payload.symptom_tags || [],
        status: 'WAITING',
        fee_amount: payload.fee_amount,
        payment_mode: 'RAZORPAY',
        payment_status: 'PAID',
        razorpay_order_id: input.razorpay_order_id,
        razorpay_payment_id: input.razorpay_payment_id,
        razorpay_signature: input.razorpay_signature,
        dpdpa_consent: Boolean(payload.dpdpa_consent),
        dpdpa_consent_at: new Date().toISOString(),
        eta_minutes: etaMinutes,
      })
      .select('id')
      .single();

    if (apptErr || !createdAppt) {
      throw new AppError(apptErr?.message || 'Failed to issue appointment token', 500, 'APPT_ERROR');
    }

    await svc
      .from('payment_transactions')
      .update({
        status: 'VERIFIED',
        razorpay_payment_id: input.razorpay_payment_id,
        appointment_id: createdAppt.id,
        verified_at: new Date().toISOString(),
      })
      .eq('id', tx.id);

    const detailed = await fetchAppointmentDetailed(svc, createdAppt.id as string);
    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: detailed.room_no,
      doctor_id: detailed.doctor_id,
      current_serving_token: Number(roomState?.current_serving_token ?? 0),
      rolling_avg_minutes: Number(roomState?.rolling_avg_minutes ?? 8),
      is_paused: Boolean(roomState?.is_paused ?? false),
      pause_minutes: Number(roomState?.pause_minutes ?? 0),
      pause_until: (roomState?.pause_until as string | null) ?? null,
      triggered_by_action: 'NEW_TOKEN',
      appointment_id: detailed.id,
      reference_no: detailed.reference_no,
      timestamp: new Date().toISOString(),
    });

    return detailed;
  },

  async createWalkInAppointment(input: WalkInInput, actor: AuthSessionUser): Promise<AppointmentDetailed> {
    assertRoles(actor, ['RECEPTIONIST', 'ADMIN']);
    const userClient = await getSupabaseUserClient();
    const svc = getSupabaseServiceClient();

    const { data: doctor } = await userClient
      .from('profiles')
      .select('id, consultation_fee, room_no, active')
      .eq('id', input.doctor_id)
      .eq('role', 'DOCTOR')
      .maybeSingle();

    if (!doctor || !doctor.active) {
      throw new AppError('Selected doctor not found or inactive.', 404, 'DOCTOR_UNAVAILABLE');
    }

    const { patientId } = await resolveOrCreatePatientSupabase(userClient, {
      phone: input.phone,
      patient_id: input.patient_id,
      new_patient: input.new_patient,
    });

    const today = getTodayIstDateString();
    const { data: tokenNumber, error: tokenErr } = await svc.rpc('assign_next_token', {
      p_doctor_id: doctor.id,
      p_appointment_date: today,
    });
    if (tokenErr || typeof tokenNumber !== 'number') {
      throw new AppError(tokenErr?.message || 'Token generation error', 500, 'TOKEN_ERROR');
    }

    const roomNo = (doctor.room_no as string | null) || '101';
    const { data: roomState } = await svc
      .from('room_queue_state')
      .select('*')
      .eq('room_no', roomNo)
      .maybeSingle();

    const etaMinutes = calculatePatientEtaMinutes({
      patientToken: tokenNumber,
      currentServingToken: Number(roomState?.current_serving_token ?? 0),
      rollingAvgMinutes: Number(roomState?.rolling_avg_minutes ?? 8),
      isPaused: Boolean(roomState?.is_paused),
      pauseMinutes: Number(roomState?.pause_minutes ?? 0),
      pauseUntilIso: (roomState?.pause_until as string | null) ?? null,
    });

    const referenceNo = generateReferenceNo(tokenNumber);
    const { data: created, error: createErr } = await userClient
      .from('appointments')
      .insert({
        reference_no: referenceNo,
        patient_id: patientId,
        doctor_id: doctor.id,
        department_id: input.department_id,
        room_no: roomNo,
        appointment_date: today,
        token_number: tokenNumber,
        visit_type: input.visit_type,
        parent_appointment_id: input.parent_appointment_id || null,
        chief_complaint: input.chief_complaint,
        symptom_tags: input.symptom_tags || [],
        status: 'WAITING',
        fee_amount: Number(doctor.consultation_fee),
        payment_mode: input.payment_mode,
        payment_status: 'PAID',
        dpdpa_consent: input.dpdpa_consent,
        dpdpa_consent_at: new Date().toISOString(),
        eta_minutes: etaMinutes,
        created_by: actor.id,
      })
      .select('id')
      .single();

    if (createErr || !created) {
      throw new AppError(createErr?.message || 'Walk-in registration failed', 500, 'WALKIN_ERROR');
    }

    const detailed = await fetchAppointmentDetailed(userClient, created.id as string);
    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: detailed.room_no,
      doctor_id: detailed.doctor_id,
      current_serving_token: Number(roomState?.current_serving_token ?? 0),
      rolling_avg_minutes: Number(roomState?.rolling_avg_minutes ?? 8),
      is_paused: Boolean(roomState?.is_paused ?? false),
      pause_minutes: Number(roomState?.pause_minutes ?? 0),
      pause_until: (roomState?.pause_until as string | null) ?? null,
      triggered_by_action: 'NEW_TOKEN',
      appointment_id: detailed.id,
      reference_no: detailed.reference_no,
      timestamp: new Date().toISOString(),
    });

    return detailed;
  },

  async getPublicTrackByReference(referenceNo: string): Promise<PublicTrackData> {
    const svc = getSupabaseServiceClient();
    const cleanedRef = referenceNo.trim().toUpperCase();
    const { data: found } = await svc
      .from('appointments')
      .select('id')
      .ilike('reference_no', cleanedRef)
      .maybeSingle();

    if (!found) {
      throw new AppError(`No OPD token found for ${cleanedRef}`, 404, 'REFERENCE_NOT_FOUND');
    }

    const appt = await fetchAppointmentDetailed(svc, found.id as string);
    const { data: roomState } = await svc
      .from('room_queue_state')
      .select('*')
      .eq('room_no', appt.room_no)
      .maybeSingle();

    const currentServing = Number(roomState?.current_serving_token ?? 0);
    const rollingAvg = Number(roomState?.rolling_avg_minutes ?? 8);
    const liveEta =
      appt.status === 'COMPLETED' || appt.status === 'IN_CONSULT' || appt.status === 'CANCELLED'
        ? 0
        : calculatePatientEtaMinutes({
            patientToken: appt.token_number,
            currentServingToken: currentServing,
            rollingAvgMinutes: rollingAvg,
            isPaused: Boolean(roomState?.is_paused),
            pauseMinutes: Number(roomState?.pause_minutes ?? 0),
            pauseUntilIso: (roomState?.pause_until as string | null) ?? null,
          });

    return {
      reference_no: appt.reference_no,
      appointment_date: appt.appointment_date,
      token_number: appt.token_number,
      status: appt.status,
      visit_type: appt.visit_type,
      room_no: appt.room_no,
      fee_amount: appt.fee_amount,
      payment_mode: appt.payment_mode,
      payment_status: appt.payment_status,
      chief_complaint: appt.chief_complaint,
      symptom_tags: appt.symptom_tags,
      dpdpa_consent: appt.dpdpa_consent,
      eta_minutes: liveEta,
      patients_ahead: Math.max(0, appt.token_number - currentServing),
      current_serving_token: currentServing,
      rolling_avg_minutes: rollingAvg,
      is_paused: Boolean(roomState?.is_paused ?? false),
      pause_minutes: Number(roomState?.pause_minutes ?? 0),
      pause_until: (roomState?.pause_until as string | null) ?? null,
      patient: {
        full_name: appt.patient.full_name,
        age: appt.patient.age,
        gender: appt.patient.gender,
        uhid: appt.patient.uhid,
        abha_id: appt.patient.abha_id,
        phone_masked: maskPhoneNumber(appt.patient.phone || ''),
      },
      doctor: {
        id: appt.doctor.id,
        full_name: appt.doctor.full_name,
        full_name_hi: appt.doctor.full_name_hi,
        qualification: appt.doctor.qualification,
        registration_no: appt.doctor.registration_no,
        opd_timings: appt.doctor.opd_timings,
      },
      department: {
        name_en: appt.department.name_en,
        name_hi: appt.department.name_hi,
      },
      has_vitals: Boolean(appt.vitals),
      has_prescription: Boolean(appt.medical_record),
      prescription: appt.status === 'COMPLETED' ? appt.medical_record : null,
      created_at: appt.created_at,
    };
  },

  async getRoomTvState(roomNo: string): Promise<RoomTVData> {
    const svc = getSupabaseServiceClient();
    const today = getTodayIstDateString();

    const { data: state } = await svc
      .from('room_queue_state')
      .select(
        `
        *,
        doctor:profiles!room_queue_state_doctor_id_fkey (
          id, full_name, full_name_hi, qualification, avatar_url, opd_timings
        ),
        department:departments!room_queue_state_department_id_fkey ( name_en, name_hi )
      `
      )
      .eq('room_no', roomNo)
      .maybeSingle();

    if (!state) {
      throw new AppError(`Room ${roomNo} display queue not found.`, 404, 'ROOM_NOT_FOUND');
    }

    const { data: appts } = await svc
      .from('appointments')
      .select(
        `
        id, token_number, reference_no, status, eta_minutes,
        patient:patients!appointments_patient_id_fkey ( full_name )
      `
      )
      .eq('room_no', roomNo)
      .eq('appointment_date', today)
      .in('status', ['IN_CONSULT', 'VITALS_DONE', 'WAITING', 'HOLD'])
      .order('token_number', { ascending: true });

    const rows = (appts || []).map((a) => ({
      id: a.id as string,
      token_number: Number(a.token_number),
      reference_no: a.reference_no as string,
      status: a.status as AppointmentStatus,
      eta_minutes: Number(a.eta_minutes),
      full_name: (a.patient as unknown as { full_name: string })?.full_name || 'Patient',
    }));

    const currentServingToken = Number(state.current_serving_token ?? 0);
    const rollingAvg = Number(state.rolling_avg_minutes ?? 8);
    const serving =
      rows.find((a) => a.status === 'IN_CONSULT') ||
      rows.find((a) => a.token_number === currentServingToken) ||
      null;

    const upcoming = rows
      .filter((a) => a.status !== 'IN_CONSULT' && a.id !== serving?.id)
      .sort((a, b) => {
        const rank = (s: AppointmentStatus) => (s === 'VITALS_DONE' ? 0 : s === 'WAITING' ? 1 : 2);
        return rank(a.status) - rank(b.status) || a.token_number - b.token_number;
      })
      .slice(0, 3)
      .map((a) => ({
        token_number: a.token_number,
        reference_no: a.reference_no,
        patient_initials: getPatientInitials(a.full_name),
        status: a.status,
        eta_minutes: calculatePatientEtaMinutes({
          patientToken: a.token_number,
          currentServingToken,
          rollingAvgMinutes: rollingAvg,
          isPaused: Boolean(state.is_paused),
          pauseMinutes: Number(state.pause_minutes ?? 0),
          pauseUntilIso: (state.pause_until as string | null) ?? null,
        }),
      }));

    return {
      room_no: roomNo,
      doctor: state.doctor as unknown as RoomTVData['doctor'],
      department: state.department as unknown as RoomTVData['department'],
      queue_state: {
        room_no: state.room_no as string,
        doctor_id: state.doctor_id as string,
        department_id: state.department_id as string,
        current_serving_token: currentServingToken,
        current_appointment_id: (state.current_appointment_id as string | null) ?? null,
        is_paused: Boolean(state.is_paused),
        pause_minutes: Number(state.pause_minutes ?? 0),
        pause_until: (state.pause_until as string | null) ?? null,
        rolling_avg_minutes: rollingAvg,
        updated_at: state.updated_at as string,
      },
      currently_serving: serving
        ? {
            token_number: serving.token_number,
            reference_no: serving.reference_no,
            patient_initials: getPatientInitials(serving.full_name),
            status: serving.status,
          }
        : currentServingToken > 0
        ? {
            token_number: currentServingToken,
            reference_no: `TOKEN-${currentServingToken}`,
            patient_initials: 'OPD',
            status: 'COMPLETED',
          }
        : null,
      upcoming_tokens: upcoming,
      waiting_count: rows.filter((r) => ['VITALS_DONE', 'WAITING', 'HOLD'].includes(r.status)).length,
    };
  },

  async findAppointmentForTriage(qrOrRef: string): Promise<AppointmentDetailed> {
    const client = await getSupabaseUserClient();
    const { referenceNo, appointmentId } = parseQrOrReference(qrOrRef);

    let query = client.from('appointments').select('id');
    if (appointmentId) {
      query = query.eq('id', appointmentId);
    } else if (referenceNo) {
      query = query.ilike('reference_no', referenceNo);
    } else {
      throw new AppError('Invalid QR payload or reference number.', 400, 'INVALID_QR');
    }

    const { data } = await query.maybeSingle();
    if (!data) {
      throw new AppError('Purja / appointment not found.', 404, 'NOT_FOUND');
    }
    return fetchAppointmentDetailed(client, data.id as string);
  },

  async submitTriageVitals(input: VitalsInput, nurseUser: AuthSessionUser) {
    assertRoles(nurseUser, ['NURSE', 'ADMIN']);
    const client = await getSupabaseUserClient();
    const appt = await fetchAppointmentDetailed(client, input.appointment_id);

    const { data: vitals, error: vErr } = await client
      .from('vitals')
      .upsert(
        {
          appointment_id: appt.id,
          patient_id: appt.patient_id,
          recorded_by: nurseUser.id,
          bp_systolic: input.bp_systolic,
          bp_diastolic: input.bp_diastolic,
          pulse_bpm: input.pulse_bpm,
          temp_f: input.temp_f,
          spo2: input.spo2,
          weight_kg: input.weight_kg,
          height_cm: input.height_cm ?? null,
          triage_notes: input.triage_notes || null,
          recorded_at: new Date().toISOString(),
        },
        { onConflict: 'appointment_id' }
      )
      .select('*')
      .single();

    if (vErr || !vitals) {
      throw new AppError(vErr?.message || 'Failed to save vitals', 500, 'VITALS_ERROR');
    }

    if (appt.status === 'WAITING' || appt.status === 'SKIPPED') {
      await client.from('appointments').update({ status: 'VITALS_DONE' }).eq('id', appt.id);
    }

    const updatedAppt = await fetchAppointmentDetailed(client, appt.id);
    const { data: rs } = await client
      .from('room_queue_state')
      .select('*')
      .eq('room_no', updatedAppt.room_no)
      .maybeSingle();

    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: updatedAppt.room_no,
      doctor_id: updatedAppt.doctor_id,
      current_serving_token: Number(rs?.current_serving_token ?? 0),
      rolling_avg_minutes: Number(rs?.rolling_avg_minutes ?? 8),
      is_paused: Boolean(rs?.is_paused ?? false),
      pause_minutes: Number(rs?.pause_minutes ?? 0),
      pause_until: (rs?.pause_until as string | null) ?? null,
      triggered_by_action: 'VITALS_DONE',
      appointment_id: updatedAppt.id,
      reference_no: updatedAppt.reference_no,
      timestamp: new Date().toISOString(),
    });

    return { appointment: updatedAppt, vitals: vitals as Vitals };
  },

  async getDoctorConsoleData(doctorUser: AuthSessionUser, date?: string): Promise<DoctorConsoleData> {
    assertRoles(doctorUser, ['DOCTOR', 'ADMIN']);
    const client = await getSupabaseUserClient();
    const targetDate = date || getTodayIstDateString();

    const targetDocId =
      doctorUser.role === 'DOCTOR' ? doctorUser.id : '22222222-2222-4222-8222-222222222201';

    const { data: docData } = await client
      .from('profiles')
      .select(
        `
        *,
        department:departments!profiles_department_id_fkey ( name_en, name_hi )
      `
      )
      .eq('id', targetDocId)
      .eq('role', 'DOCTOR')
      .maybeSingle();

    if (!docData) {
      throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
    }

    const dept = docData.department as unknown as { name_en: string; name_hi: string } | null;
    const doctor: StaffProfile = {
      id: docData.id as string,
      email: docData.email as string,
      full_name: docData.full_name as string,
      full_name_hi: (docData.full_name_hi as string | null) ?? null,
      role: 'DOCTOR',
      department_id: (docData.department_id as string | null) ?? null,
      department_name_en: dept?.name_en,
      department_name_hi: dept?.name_hi,
      room_no: (docData.room_no as string | null) ?? null,
      qualification: (docData.qualification as string | null) ?? null,
      registration_no: (docData.registration_no as string | null) ?? null,
      consultation_fee: Number(docData.consultation_fee),
      opd_timings: (docData.opd_timings as string | null) ?? null,
      avatar_url: (docData.avatar_url as string | null) ?? null,
      avg_consult_minutes: Number(docData.avg_consult_minutes),
      active: Boolean(docData.active),
    };

    assertDoctorRoomAccess(doctorUser, doctor.room_no || '101', doctor.id);

    const { data: roomState } = await client
      .from('room_queue_state')
      .select('*')
      .eq('doctor_id', doctor.id)
      .single();

    const { data: apptRows } = await client
      .from('appointments')
      .select('id')
      .eq('doctor_id', doctor.id)
      .eq('appointment_date', targetDate)
      .order('token_number', { ascending: true });

    const appointments = await Promise.all(
      (apptRows || []).map((r) => fetchAppointmentDetailed(client, r.id as string))
    );

    const active =
      appointments.find((a) => a.status === 'IN_CONSULT') ||
      appointments.find((a) => a.status === 'VITALS_DONE') ||
      appointments.find((a) => a.status === 'WAITING') ||
      null;

    const history = active ? await this.searchPatientMedicalHistory(active.patient_id, '', doctorUser) : [];

    return {
      doctor,
      room_state: roomState as RoomQueueState,
      appointments,
      active_patient_history: history,
    };
  },

  async performDoctorQueueAction(input: QueueActionInput, doctorUser: AuthSessionUser) {
    assertRoles(doctorUser, ['DOCTOR', 'ADMIN']);
    const client = await getSupabaseUserClient();
    const today = getTodayIstDateString();

    const { data: currentState } = await client
      .from('room_queue_state')
      .select('*')
      .eq('room_no', input.room_no)
      .maybeSingle();

    if (!currentState) {
      throw new AppError(`Room ${input.room_no} not found.`, 404, 'ROOM_NOT_FOUND');
    }

    assertDoctorRoomAccess(doctorUser, currentState.room_no as string, currentState.doctor_id as string);

    let triggeredAction: 'CALL_NEXT' | 'SKIP' | 'HOLD' | 'PAUSE' | 'RESUME' | 'COMPLETED' = 'CALL_NEXT';

    if (input.action === 'CALL_NEXT' || input.action === 'CALL_SPECIFIC') {
      const { data: activeRows } = await client
        .from('appointments')
        .select('id, consult_started_at')
        .eq('room_no', input.room_no)
        .eq('appointment_date', today)
        .eq('status', 'IN_CONSULT');

      for (const act of activeRows || []) {
        const elapsed = act.consult_started_at
          ? Math.max(120, Math.round((Date.now() - new Date(act.consult_started_at as string).getTime()) / 1000))
          : 480;
        await client
          .from('appointments')
          .update({
            status: 'COMPLETED',
            completed_at: new Date().toISOString(),
            consult_duration_seconds: elapsed,
            eta_minutes: 0,
          })
          .eq('id', act.id);
      }

      let nextCandidate: { id: string; token_number: number } | null = null;
      if (input.action === 'CALL_SPECIFIC' && input.appointment_id) {
        const { data: spec } = await client
          .from('appointments')
          .select('id, token_number')
          .eq('id', input.appointment_id)
          .eq('room_no', input.room_no)
          .in('status', ['WAITING', 'VITALS_DONE', 'HOLD', 'SKIPPED'])
          .maybeSingle();
        if (spec) nextCandidate = { id: spec.id as string, token_number: Number(spec.token_number) };
      } else {
        const { data: candidates } = await client
          .from('appointments')
          .select('id, token_number, status')
          .eq('room_no', input.room_no)
          .eq('appointment_date', today)
          .in('status', ['VITALS_DONE', 'WAITING'])
          .order('token_number', { ascending: true });

        const sorted = (candidates || []).sort((a, b) => {
          const rank = (s: string) => (s === 'VITALS_DONE' ? 0 : 1);
          return rank(a.status as string) - rank(b.status as string) || Number(a.token_number) - Number(b.token_number);
        });
        if (sorted[0]) {
          nextCandidate = { id: sorted[0].id as string, token_number: Number(sorted[0].token_number) };
        }
      }

      if (nextCandidate) {
        const nowIso = new Date().toISOString();
        await client
          .from('appointments')
          .update({
            status: 'IN_CONSULT',
            called_at: nowIso,
            consult_started_at: nowIso,
            eta_minutes: 0,
          })
          .eq('id', nextCandidate.id);

        await client
          .from('room_queue_state')
          .update({
            current_serving_token: nextCandidate.token_number,
            current_appointment_id: nextCandidate.id,
            is_paused: false,
            pause_minutes: 0,
            pause_until: null,
          })
          .eq('room_no', input.room_no);
      } else {
        await client
          .from('room_queue_state')
          .update({ current_appointment_id: null })
          .eq('room_no', input.room_no);
      }
      triggeredAction = 'CALL_NEXT';
    } else if (input.action === 'SKIP' || input.action === 'HOLD' || input.action === 'COMPLETE') {
      if (!input.appointment_id) {
        throw new AppError('appointment_id is required', 400, 'APPOINTMENT_REQUIRED');
      }
      const nextStatus: AppointmentStatus =
        input.action === 'SKIP' ? 'SKIPPED' : input.action === 'HOLD' ? 'HOLD' : 'COMPLETED';
      triggeredAction = input.action === 'SKIP' ? 'SKIP' : input.action === 'HOLD' ? 'HOLD' : 'COMPLETED';

      if (nextStatus === 'COMPLETED') {
        await client
          .from('appointments')
          .update({
            status: 'COMPLETED',
            completed_at: new Date().toISOString(),
            consult_duration_seconds: 480,
            eta_minutes: 0,
          })
          .eq('id', input.appointment_id)
          .eq('room_no', input.room_no);
      } else {
        await client
          .from('appointments')
          .update({ status: nextStatus })
          .eq('id', input.appointment_id)
          .eq('room_no', input.room_no);
      }
    } else if (input.action === 'PAUSE') {
      const mins = input.pause_minutes || 10;
      await client
        .from('room_queue_state')
        .update({
          is_paused: true,
          pause_minutes: mins,
          pause_until: new Date(Date.now() + mins * 60_000).toISOString(),
        })
        .eq('room_no', input.room_no);
      triggeredAction = 'PAUSE';
    } else if (input.action === 'RESUME') {
      await client
        .from('room_queue_state')
        .update({ is_paused: false, pause_minutes: 0, pause_until: null })
        .eq('room_no', input.room_no);
      triggeredAction = 'RESUME';
    }

    const updatedState = await recalculateRoomEtasSupabase(
      client,
      input.room_no,
      currentState.doctor_id as string
    );

    const { data: apptIds } = await client
      .from('appointments')
      .select('id')
      .eq('doctor_id', currentState.doctor_id)
      .eq('appointment_date', today)
      .order('token_number', { ascending: true });

    const appointments = await Promise.all(
      (apptIds || []).map((r) => fetchAppointmentDetailed(client, r.id as string))
    );

    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: updatedState.room_no,
      doctor_id: updatedState.doctor_id,
      current_serving_token: updatedState.current_serving_token,
      rolling_avg_minutes: Number(updatedState.rolling_avg_minutes),
      is_paused: updatedState.is_paused,
      pause_minutes: updatedState.pause_minutes,
      pause_until: updatedState.pause_until,
      triggered_by_action: triggeredAction,
      appointment_id: updatedState.current_appointment_id || undefined,
      timestamp: new Date().toISOString(),
    });

    return { room_state: updatedState, appointments };
  },

  async saveMedicalRecordPrescription(input: PrescriptionInput, doctorUser: AuthSessionUser) {
    const client = await getSupabaseUserClient();
    const appt = await fetchAppointmentDetailed(client, input.appointment_id);
    assertDoctorCanWritePrescription(doctorUser, appt.doctor_id, appt.department_id);

    const { data: docSnap } = await client
      .from('profiles')
      .select('full_name, registration_no')
      .eq('id', doctorUser.id)
      .single();

    const { data: record, error: mrErr } = await client
      .from('medical_records')
      .upsert(
        {
          appointment_id: appt.id,
          patient_id: appt.patient_id,
          doctor_id: doctorUser.id,
          department_id: appt.department_id,
          diagnosis: input.diagnosis,
          illness_tags: input.illness_tags,
          clinical_notes: input.clinical_notes || null,
          medications: input.medications,
          lab_tests: input.lab_tests,
          follow_up_date: input.follow_up_date || null,
          doctor_name_snapshot: (docSnap?.full_name as string) || appt.doctor.full_name,
          doctor_reg_snapshot:
            (docSnap?.registration_no as string) || appt.doctor.registration_no || HOSPITAL_INFO.stateRegNo,
          hospital_address_snapshot: `${HOSPITAL_INFO.nameEn}, ${HOSPITAL_INFO.addressEn}`,
        },
        { onConflict: 'appointment_id' }
      )
      .select('*')
      .single();

    if (mrErr || !record) {
      throw new AppError(mrErr?.message || 'Failed to save prescription', 500, 'RX_SAVE_ERROR');
    }

    if (input.complete_appointment) {
      const elapsed = appt.consult_started_at
        ? Math.max(120, Math.round((Date.now() - new Date(appt.consult_started_at).getTime()) / 1000))
        : 480;
      await client
        .from('appointments')
        .update({
          status: 'COMPLETED',
          completed_at: new Date().toISOString(),
          consult_duration_seconds: elapsed,
          eta_minutes: 0,
        })
        .eq('id', appt.id);

      const updatedState = await recalculateRoomEtasSupabase(client, appt.room_no, appt.doctor_id);
      await broadcastQueueUpdate({
        type: 'QUEUE_UPDATED',
        room_no: updatedState.room_no,
        doctor_id: updatedState.doctor_id,
        current_serving_token: updatedState.current_serving_token,
        rolling_avg_minutes: Number(updatedState.rolling_avg_minutes),
        is_paused: updatedState.is_paused,
        pause_minutes: updatedState.pause_minutes,
        pause_until: updatedState.pause_until,
        triggered_by_action: 'COMPLETED',
        appointment_id: appt.id,
        reference_no: appt.reference_no,
        timestamp: new Date().toISOString(),
      });
    }

    const updatedAppt = await fetchAppointmentDetailed(client, appt.id);
    return { record: record as MedicalRecord, appointment: updatedAppt };
  },

  async searchPatientMedicalHistory(
    patientId: string,
    query: string,
    actorUser: AuthSessionUser
  ): Promise<MedicalRecord[]> {
    assertCanReadMedicalHistory(actorUser);
    const client = await getSupabaseUserClient();
    const cleaned = query.trim();

    let qb = client
      .from('medical_records')
      .select(
        `
        *,
        appointment:appointments!medical_records_appointment_id_fkey ( chief_complaint, appointment_date )
      `
      )
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (actorUser.role === 'DOCTOR') {
      if (actorUser.department_id) {
        qb = qb.or(`doctor_id.eq.${actorUser.id},department_id.eq.${actorUser.department_id}`);
      } else {
        qb = qb.eq('doctor_id', actorUser.id);
      }
    }

    if (cleaned) {
      qb = qb.textSearch('search_vector', cleaned, { type: 'websearch', config: 'english' });
    }

    const { data: initialData, error } = await qb;
    if (error) {
      throw new AppError(error.message, 500, 'HISTORY_SEARCH_ERROR');
    }
    let data = initialData;

    // Fallback partial substring match if FTS websearch yields 0 hits (e.g. partial word like "allerg")
    if (cleaned && (!data || data.length === 0)) {
      const safeLike = cleaned.replace(/[,()]/g, ' ').trim();
      if (safeLike) {
        let fallbackQb = client
          .from('medical_records')
          .select(
            `
            *,
            appointment:appointments!medical_records_appointment_id_fkey ( chief_complaint, appointment_date )
          `
          )
          .eq('patient_id', patientId)
          .or(
            `diagnosis.ilike.%${safeLike}%,clinical_notes.ilike.%${safeLike}%,search_text.ilike.%${safeLike}%`
          )
          .order('created_at', { ascending: false })
          .limit(30);

        if (actorUser.role === 'DOCTOR') {
          if (actorUser.department_id) {
            fallbackQb = fallbackQb.or(
              `doctor_id.eq.${actorUser.id},department_id.eq.${actorUser.department_id}`
            );
          } else {
            fallbackQb = fallbackQb.eq('doctor_id', actorUser.id);
          }
        }
        const fbRes = await fallbackQb;
        if (!fbRes.error && fbRes.data) {
          data = fbRes.data;
        }
      }
    }

    return (data || []).map((row) => {
      const apptMeta = row.appointment as unknown as { chief_complaint?: string; appointment_date?: string } | null;
      return {
        ...(row as MedicalRecord),
        chief_complaint: apptMeta?.chief_complaint,
        appointment_date: apptMeta?.appointment_date,
      };
    });
  },

  async getAdminAnalytics(date: string, adminUser: AuthSessionUser): Promise<AdminAnalyticsData> {
    assertRoles(adminUser, ['ADMIN']);
    const client = await getSupabaseUserClient();

    const { data: appts } = await client
      .from('appointments')
      .select(
        'id, visit_type, status, fee_amount, payment_mode, payment_status, consult_duration_seconds, department_id, doctor_id'
      )
      .eq('appointment_date', date);

    const rows = appts || [];
    const paidRows = rows.filter((r) => r.payment_status === 'PAID');
    const completedRows = rows.filter((r) => r.status === 'COMPLETED');
    const durations = completedRows
      .map((r) => r.consult_duration_seconds)
      .filter((v): v is number => typeof v === 'number' && v > 0);

    const avgConsultMinutes =
      durations.length > 0
        ? Number((durations.reduce((s, v) => s + v, 0) / durations.length / 60).toFixed(1))
        : 8.0;

    const paymentModes: PaymentMode[] = ['RAZORPAY', 'CASH', 'UPI_COUNTER', 'CARD_COUNTER'];
    const byPaymentMode = paymentModes.map((mode) => {
      const matched = paidRows.filter((r) => r.payment_mode === mode);
      return {
        payment_mode: mode,
        count: matched.length,
        revenue_inr: matched.reduce((s, r) => s + Number(r.fee_amount), 0),
      };
    });

    const { data: depts } = await client.from('departments').select('*').order('name_en', { ascending: true });
    const byDepartment = (depts || []).map((d) => {
      const deptAppts = rows.filter((r) => r.department_id === d.id);
      return {
        department_id: d.id as string,
        name_en: d.name_en as string,
        name_hi: d.name_hi as string,
        total_patients: deptAppts.length,
        completed: deptAppts.filter((r) => r.status === 'COMPLETED').length,
        revenue_inr: deptAppts
          .filter((r) => r.payment_status === 'PAID')
          .reduce((s, r) => s + Number(r.fee_amount), 0),
      };
    });

    const { data: docs } = await client
      .from('profiles')
      .select(
        `
        id, full_name, room_no, active, consultation_fee, opd_timings, avg_consult_minutes,
        department:departments!profiles_department_id_fkey ( name_en )
      `
      )
      .eq('role', 'DOCTOR')
      .order('room_no', { ascending: true });

    const { data: roomStates } = await client.from('room_queue_state').select('*');
    const doctorMetrics = (docs || []).map((doc) => {
      const docAppts = rows.filter((r) => r.doctor_id === doc.id);
      const rs = (roomStates || []).find((r) => r.doctor_id === doc.id);
      return {
        doctor_id: doc.id as string,
        full_name: doc.full_name as string,
        room_no: (doc.room_no as string) || '101',
        department_name: (doc.department as unknown as { name_en: string })?.name_en || 'OPD',
        current_serving_token: Number(rs?.current_serving_token ?? 0),
        total_tokens: docAppts.length,
        completed_tokens: docAppts.filter((r) => r.status === 'COMPLETED').length,
        rolling_avg_minutes: Number(rs?.rolling_avg_minutes ?? doc.avg_consult_minutes ?? 8),
        revenue_inr: docAppts
          .filter((r) => r.payment_status === 'PAID')
          .reduce((s, r) => s + Number(r.fee_amount), 0),
        is_paused: Boolean(rs?.is_paused ?? false),
        active: Boolean(doc.active),
        consultation_fee: Number(doc.consultation_fee),
        opd_timings: (doc.opd_timings as string | null) ?? null,
      };
    });

    const onlineRev = paidRows
      .filter((r) => r.payment_mode === 'RAZORPAY')
      .reduce((s, r) => s + Number(r.fee_amount), 0);
    const totalRev = paidRows.reduce((s, r) => s + Number(r.fee_amount), 0);

    return {
      date,
      summary: {
        total_appointments: rows.length,
        online_bookings: rows.filter((r) => r.visit_type === 'ONLINE').length,
        walk_in_bookings: rows.filter((r) => r.visit_type !== 'ONLINE').length,
        completed_consults: completedRows.length,
        vitals_done_waiting: rows.filter((r) => r.status === 'VITALS_DONE').length,
        total_revenue_inr: totalRev,
        online_revenue_inr: onlineRev,
        counter_revenue_inr: totalRev - onlineRev,
        avg_consult_minutes: avgConsultMinutes,
      },
      by_payment_mode: byPaymentMode,
      by_department: byDepartment,
      doctor_metrics: doctorMetrics,
    };
  },

  async updateDoctorConfig(
    doctorId: string,
    updates: { consultation_fee?: number; opd_timings?: string; active?: boolean },
    adminUser: AuthSessionUser
  ): Promise<StaffProfile> {
    assertRoles(adminUser, ['ADMIN']);
    const client = await getSupabaseUserClient();
    const { data, error } = await client
      .from('profiles')
      .update(updates)
      .eq('id', doctorId)
      .eq('role', 'DOCTOR')
      .select('*')
      .single();

    if (error || !data) {
      throw new AppError(error?.message || 'Doctor not found', 404, 'DOCTOR_NOT_FOUND');
    }
    return data as StaffProfile;
  },

  async authenticateStaff(email: string, password: string) {
    const client = await getSupabaseUserClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user || !data.session) {
      throw new AppError('Invalid hospital email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const profile = await this.getStaffProfileById(data.user.id);
    if (!profile) {
      throw new AppError('Staff account is inactive or missing profile.', 403, 'PROFILE_INACTIVE');
    }

    return {
      user: profile,
      supabaseSessionTokens: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
    };
  },

  async getStaffProfileById(id: string): Promise<AuthSessionUser | null> {
    const svc = getSupabaseServiceClient();
    const { data } = await svc
      .from('profiles')
      .select('id, email, full_name, role, department_id, room_no, active')
      .eq('id', id)
      .maybeSingle();

    if (!data || !data.active) return null;
    return {
      id: data.id as string,
      email: data.email as string,
      full_name: data.full_name as string,
      role: data.role as AuthSessionUser['role'],
      department_id: (data.department_id as string | null) ?? null,
      room_no: (data.room_no as string | null) ?? null,
    };
  },
};
