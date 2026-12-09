import { getPglite } from '@/lib/db/pglite-client';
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
import { createRazorpayOrder, verifyRazorpaySignature } from '@/lib/razorpay';
import {
  assertCanReadMedicalHistory,
  assertDoctorCanWritePrescription,
  assertDoctorRoomAccess,
  assertRoles,
} from '@/lib/rbac';
import { verifyPassword } from '@/lib/auth';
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

async function getAppointmentDetailedById(appointmentId: string): Promise<AppointmentDetailed> {
  const db = await getPglite();
  const res = await db.query<{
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
    p_family_account_id: string;
    p_uhid: string;
    p_abha_id: string | null;
    p_full_name: string;
    p_age: number;
    p_gender: Patient['gender'];
    p_blood_group: string | null;
    p_allergies: string | null;
    p_created_at: string;
    fa_phone: string;
    d_full_name: string;
    d_full_name_hi: string | null;
    d_qualification: string | null;
    d_registration_no: string | null;
    d_room_no: string | null;
    d_avatar_url: string | null;
    d_opd_timings: string | null;
    dept_slug: string;
    dept_name_en: string;
    dept_name_hi: string;
  }>(
    `SELECT a.id, a.reference_no, a.patient_id, a.doctor_id, a.department_id, a.room_no,
            a.appointment_date::text AS appointment_date, a.token_number, a.visit_type,
            a.parent_appointment_id, a.chief_complaint, a.symptom_tags, a.status,
            a.fee_amount, a.payment_mode, a.payment_status, a.razorpay_order_id, a.razorpay_payment_id,
            a.dpdpa_consent, a.dpdpa_consent_at::text, a.eta_minutes,
            a.called_at::text, a.consult_started_at::text, a.completed_at::text,
            a.consult_duration_seconds, a.created_at::text, a.updated_at::text,
            p.family_account_id AS p_family_account_id, p.uhid AS p_uhid, p.abha_id AS p_abha_id,
            p.full_name AS p_full_name, p.age AS p_age, p.gender AS p_gender,
            p.blood_group AS p_blood_group, p.allergies AS p_allergies, p.created_at::text AS p_created_at,
            fa.phone AS fa_phone,
            doc.full_name AS d_full_name, doc.full_name_hi AS d_full_name_hi,
            doc.qualification AS d_qualification, doc.registration_no AS d_registration_no,
            doc.room_no AS d_room_no, doc.avatar_url AS d_avatar_url, doc.opd_timings AS d_opd_timings,
            dept.slug AS dept_slug, dept.name_en AS dept_name_en, dept.name_hi AS dept_name_hi
       FROM public.appointments a
       JOIN public.patients p ON p.id = a.patient_id
       JOIN public.family_accounts fa ON fa.id = p.family_account_id
       JOIN public.profiles doc ON doc.id = a.doctor_id
       JOIN public.departments dept ON dept.id = a.department_id
      WHERE a.id = $1
      LIMIT 1`,
    [appointmentId]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError('Appointment not found', 404, 'NOT_FOUND');
  }

  const vitalsRes = await db.query<Vitals>(
    `SELECT id, appointment_id, patient_id, recorded_by, bp_systolic, bp_diastolic,
            pulse_bpm, temp_f::float AS temp_f, spo2, weight_kg::float AS weight_kg,
            height_cm::float AS height_cm, triage_notes, recorded_at::text AS recorded_at
       FROM public.vitals WHERE appointment_id = $1 LIMIT 1`,
    [appointmentId]
  );

  const mrRes = await db.query<MedicalRecord>(
    `SELECT id, appointment_id, patient_id, doctor_id, department_id, diagnosis,
            illness_tags, clinical_notes, medications, lab_tests,
            follow_up_date::text AS follow_up_date, doctor_name_snapshot,
            doctor_reg_snapshot, hospital_address_snapshot, created_at::text AS created_at
       FROM public.medical_records WHERE appointment_id = $1 LIMIT 1`,
    [appointmentId]
  );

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
      id: row.patient_id,
      family_account_id: row.p_family_account_id,
      uhid: row.p_uhid,
      abha_id: row.p_abha_id,
      full_name: row.p_full_name,
      age: row.p_age,
      gender: row.p_gender,
      blood_group: row.p_blood_group,
      allergies: row.p_allergies,
      created_at: row.p_created_at,
      phone: row.fa_phone,
    },
    doctor: {
      id: row.doctor_id,
      full_name: row.d_full_name,
      full_name_hi: row.d_full_name_hi,
      qualification: row.d_qualification,
      registration_no: row.d_registration_no,
      room_no: row.d_room_no,
      avatar_url: row.d_avatar_url,
      opd_timings: row.d_opd_timings,
    },
    department: {
      id: row.department_id,
      slug: row.dept_slug,
      name_en: row.dept_name_en,
      name_hi: row.dept_name_hi,
    },
    vitals: vitalsRes.rows[0] ?? null,
    medical_record: mrRes.rows[0] ?? null,
  };
}

async function resolveOrCreatePatientLocal(params: {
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
}): Promise<{ patientId: string; patientName: string }> {
  const db = await getPglite();

  const familyRes = await db.query<{ id: string }>(
    `SELECT id FROM public.family_accounts WHERE phone = $1 LIMIT 1`,
    [params.phone]
  );

  let familyId = familyRes.rows[0]?.id;
  if (!familyId) {
    const contactName =
      params.new_patient?.primary_contact_name || params.new_patient?.full_name || 'OPD Family';
    const createdFam = await db.query<{ id: string }>(
      `INSERT INTO public.family_accounts (phone, primary_contact_name)
       VALUES ($1, $2)
       ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
       RETURNING id`,
      [params.phone, contactName]
    );
    familyId = createdFam.rows[0].id;
  }

  if (params.patient_id) {
    const patRes = await db.query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM public.patients WHERE id = $1 AND family_account_id = $2 LIMIT 1`,
      [params.patient_id, familyId]
    );
    if (!patRes.rows[0]) {
      throw new AppError('Selected patient does not belong to this mobile number.', 400, 'INVALID_PATIENT');
    }
    return { patientId: patRes.rows[0].id, patientName: patRes.rows[0].full_name };
  }

  if (!params.new_patient) {
    throw new AppError('Provide either an existing patient_id or new_patient details.', 400, 'PATIENT_REQUIRED');
  }

  const countRes = await db.query<{ count: string }>(`SELECT count(*)::text AS count FROM public.patients`);
  const uhid = generateUhid(Number(countRes.rows[0]?.count || '0') + 1);
  const createdPat = await db.query<{ id: string; full_name: string }>(
    `INSERT INTO public.patients (
       family_account_id, uhid, abha_id, full_name, age, gender, blood_group, allergies
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, full_name`,
    [
      familyId,
      uhid,
      params.new_patient.abha_id || null,
      params.new_patient.full_name,
      params.new_patient.age,
      params.new_patient.gender,
      params.new_patient.blood_group || null,
      params.new_patient.allergies || null,
    ]
  );

  return { patientId: createdPat.rows[0].id, patientName: createdPat.rows[0].full_name };
}

async function recalculateRoomEtasLocal(roomNo: string, doctorId: string): Promise<RoomQueueState> {
  const db = await getPglite();
  const today = getTodayIstDateString();

  // Compute rolling average of last 3-5 completed consultations
  const completedRes = await db.query<{ consult_duration_seconds: number }>(
    `SELECT consult_duration_seconds
       FROM public.appointments
      WHERE doctor_id = $1
        AND status = 'COMPLETED'
        AND consult_duration_seconds IS NOT NULL
      ORDER BY completed_at DESC NULLS LAST
      LIMIT 5`,
    [doctorId]
  );

  const profileRes = await db.query<{ avg_consult_minutes: number }>(
    `SELECT avg_consult_minutes::float AS avg_consult_minutes FROM public.profiles WHERE id = $1`,
    [doctorId]
  );

  const rollingAvg = calculateRollingAvgMinutes(
    completedRes.rows.map((r) => r.consult_duration_seconds),
    profileRes.rows[0]?.avg_consult_minutes ?? 8
  );

  const stateRes = await db.query<RoomQueueState>(
    `UPDATE public.room_queue_state
        SET rolling_avg_minutes = $1,
            updated_at = now()
      WHERE room_no = $2
      RETURNING room_no, doctor_id, department_id, current_serving_token, current_appointment_id,
                is_paused, pause_minutes, pause_until::text AS pause_until,
                rolling_avg_minutes::float AS rolling_avg_minutes, updated_at::text AS updated_at`,
    [rollingAvg, roomNo]
  );

  const state = stateRes.rows[0];
  if (!state) {
    throw new AppError(`Room queue state not found for Room ${roomNo}`, 404, 'ROOM_NOT_FOUND');
  }

  const waitingAppts = await db.query<{ id: string; token_number: number }>(
    `SELECT id, token_number
       FROM public.appointments
      WHERE room_no = $1
        AND appointment_date = $2
        AND status IN ('WAITING', 'VITALS_DONE', 'HOLD', 'SKIPPED')`,
    [roomNo, today]
  );

  for (const appt of waitingAppts.rows) {
    const newEta = calculatePatientEtaMinutes({
      patientToken: appt.token_number,
      currentServingToken: state.current_serving_token,
      rollingAvgMinutes: state.rolling_avg_minutes,
      isPaused: state.is_paused,
      pauseMinutes: state.pause_minutes,
      pauseUntilIso: state.pause_until,
    });
    await db.query(`UPDATE public.appointments SET eta_minutes = $1 WHERE id = $2`, [newEta, appt.id]);
  }

  return state;
}

export const localHospitalRepository: HospitalRepository = {
  async getPublicHospitalDirectory() {
    const db = await getPglite();
    const today = getTodayIstDateString();

    const deptRes = await db.query<Department>(
      `SELECT id, slug, name_en, name_hi, description_en, description_hi, base_fee, active
         FROM public.departments
        WHERE active = true
        ORDER BY name_en ASC`
    );

    const docRes = await db.query<PublicDoctorSummary>(
      `SELECT p.id, p.full_name, p.full_name_hi, p.department_id,
              d.name_en AS department_name_en, d.name_hi AS department_name_hi, d.slug AS department_slug,
              coalesce(p.room_no, '101') AS room_no, p.qualification, p.registration_no,
              p.consultation_fee, p.opd_timings, p.avatar_url,
              p.avg_consult_minutes::float AS avg_consult_minutes,
              coalesce(r.current_serving_token, 0) AS current_serving_token,
              coalesce(r.rolling_avg_minutes::float, p.avg_consult_minutes::float, 8.0) AS rolling_avg_minutes,
              coalesce(r.is_paused, false) AS is_paused,
              (
                SELECT count(*)::int
                  FROM public.appointments a
                 WHERE a.doctor_id = p.id
                   AND a.appointment_date = $1
                   AND a.status IN ('WAITING', 'VITALS_DONE', 'HOLD')
              ) AS waiting_count
         FROM public.profiles p
         JOIN public.departments d ON d.id = p.department_id
         LEFT JOIN public.room_queue_state r ON r.doctor_id = p.id
        WHERE p.role = 'DOCTOR' AND p.active = true
        ORDER BY p.room_no ASC`,
      [today]
    );

    return {
      departments: deptRes.rows,
      doctors: docRes.rows,
    };
  },

  async lookupFamilyByPhone(phone: string, includeRecentVisits = false): Promise<FamilyLookupResult> {
    const db = await getPglite();
    const famRes = await db.query<{ id: string; primary_contact_name: string | null }>(
      `SELECT id, primary_contact_name FROM public.family_accounts WHERE phone = $1 LIMIT 1`,
      [phone]
    );

    const family = famRes.rows[0];
    if (!family) {
      return {
        found: false,
        phone,
        family_account_id: null,
        primary_contact_name: null,
        patients: [],
        recent_visits: [],
      };
    }

    const patRes = await db.query<Patient>(
      `SELECT id, family_account_id, uhid, abha_id, full_name, age, gender,
              blood_group, allergies, created_at::text AS created_at
         FROM public.patients
        WHERE family_account_id = $1
        ORDER BY created_at ASC`,
      [family.id]
    );

    let recentVisits: FamilyLookupResult['recent_visits'] = undefined;
    if (includeRecentVisits && patRes.rows.length > 0) {
      const patIds = patRes.rows.map((p) => p.id);
      const visitsRes = await db.query<{
        appointment_id: string;
        reference_no: string;
        appointment_date: string;
        doctor_id: string;
        doctor_name: string;
        department_name: string;
        chief_complaint: string;
        illness_tags: string[];
        patient_id: string;
      }>(
        `SELECT a.id AS appointment_id, a.reference_no, a.appointment_date::text AS appointment_date,
                a.doctor_id, doc.full_name AS doctor_name, dept.name_en AS department_name,
                a.chief_complaint, coalesce(mr.illness_tags, a.symptom_tags) AS illness_tags,
                a.patient_id
           FROM public.appointments a
           JOIN public.profiles doc ON doc.id = a.doctor_id
           JOIN public.departments dept ON dept.id = a.department_id
           LEFT JOIN public.medical_records mr ON mr.appointment_id = a.id
          WHERE a.patient_id = ANY($1::uuid[])
          ORDER BY a.created_at DESC
          LIMIT 10`,
        [patIds]
      );
      recentVisits = visitsRes.rows;
    }

    return {
      found: true,
      phone,
      family_account_id: family.id,
      primary_contact_name: family.primary_contact_name,
      patients: patRes.rows,
      recent_visits: recentVisits,
    };
  },

  async createPendingOnlineOrder(input: CreateOnlineOrderInput): Promise<PendingOrderResponse> {
    const db = await getPglite();

    // Idempotency guard: return existing transaction / appointment if already created
    const existingTx = await db.query<{
      id: string;
      status: string;
      razorpay_order_id: string | null;
      appointment_id: string | null;
      amount_paise: number;
      payload: Record<string, unknown>;
    }>(
      `SELECT id, status, razorpay_order_id, appointment_id, amount_paise, payload
         FROM public.payment_transactions
        WHERE idempotency_key = $1
        LIMIT 1`,
      [input.idempotency_key]
    );

    if (existingTx.rows[0]) {
      const tx = existingTx.rows[0];
      if (tx.status === 'VERIFIED' && tx.appointment_id) {
        const appt = await getAppointmentDetailedById(tx.appointment_id);
        return { already_paid: true, appointment: appt };
      }
      if (tx.razorpay_order_id) {
        const { keyId, isTestSimulatorMode } = await import('@/lib/razorpay').then((m) =>
          m.getRazorpayConfigStatus()
        );
        return {
          already_paid: false,
          order: {
            order_id: tx.razorpay_order_id,
            amount_paise: tx.amount_paise,
            currency: 'INR',
            key_id: keyId,
            is_test_simulator_mode: isTestSimulatorMode,
            doctor_name: String(tx.payload?.doctor_name || 'OPD Doctor'),
            patient_name: String(tx.payload?.patient_name || 'Patient'),
          },
        };
      }
    }

    const docRes = await db.query<{
      id: string;
      full_name: string;
      consultation_fee: number;
      room_no: string;
      active: boolean;
    }>(
      `SELECT id, full_name, consultation_fee, coalesce(room_no, '101') AS room_no, active
         FROM public.profiles
        WHERE id = $1 AND role = 'DOCTOR'
        LIMIT 1`,
      [input.doctor_id]
    );

    const doctor = docRes.rows[0];
    if (!doctor || !doctor.active) {
      throw new AppError('Selected doctor is currently unavailable.', 404, 'DOCTOR_UNAVAILABLE');
    }

    const { patientId, patientName } = await resolveOrCreatePatientLocal({
      phone: input.phone,
      patient_id: input.patient_id,
      new_patient: input.new_patient,
    });

    const order = await createRazorpayOrder({
      amountInr: doctor.consultation_fee,
      receipt: input.idempotency_key,
      notes: {
        patient_id: patientId,
        doctor_id: doctor.id,
        hospital: HOSPITAL_INFO.abdmFacilityId,
      },
    });

    const pendingPayload = {
      patient_id: patientId,
      patient_name: patientName,
      doctor_id: doctor.id,
      doctor_name: doctor.full_name,
      department_id: input.department_id,
      room_no: doctor.room_no,
      fee_amount: doctor.consultation_fee,
      chief_complaint: input.chief_complaint,
      symptom_tags: input.symptom_tags,
      dpdpa_consent: input.dpdpa_consent,
    };

    await db.query(
      `INSERT INTO public.payment_transactions (
         idempotency_key, razorpay_order_id, amount_paise, currency, status, payload
       ) VALUES ($1, $2, $3, 'INR', 'CREATED', $4::jsonb)`,
      [input.idempotency_key, order.orderId, order.amountPaise, JSON.stringify(pendingPayload)]
    );

    return {
      already_paid: false,
      order: {
        order_id: order.orderId,
        amount_paise: order.amountPaise,
        currency: 'INR',
        key_id: order.keyId,
        is_test_simulator_mode: order.isTestSimulatorMode,
        doctor_name: doctor.full_name,
        patient_name: patientName,
      },
    };
  },

  async verifyRazorpayAndFinalizeAppointment(input: VerifyRazorpayInput): Promise<AppointmentDetailed> {
    const isValidSignature = verifyRazorpaySignature({
      orderId: input.razorpay_order_id,
      paymentId: input.razorpay_payment_id,
      signature: input.razorpay_signature,
    });

    if (!isValidSignature) {
      throw new AppError(
        'Payment signature verification failed (HMAC-SHA256 mismatch).',
        401,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    const db = await getPglite();

    // Check existing transaction + idempotency
    const txRes = await db.query<{
      id: string;
      status: string;
      appointment_id: string | null;
      payload: {
        patient_id: string;
        doctor_id: string;
        department_id: string;
        room_no: string;
        fee_amount: number;
        chief_complaint: string;
        symptom_tags: string[];
        dpdpa_consent: boolean;
      };
    }>(
      `SELECT id, status, appointment_id, payload
         FROM public.payment_transactions
        WHERE razorpay_order_id = $1
        LIMIT 1`,
      [input.razorpay_order_id]
    );

    const tx = txRes.rows[0];
    if (!tx) {
      throw new AppError('Payment order record not found.', 404, 'ORDER_NOT_FOUND');
    }

    // Strict idempotency: never issue a duplicate token if already finalized
    if (tx.status === 'VERIFIED' && tx.appointment_id) {
      return getAppointmentDetailedById(tx.appointment_id);
    }

    const existingByPayment = await db.query<{ id: string }>(
      `SELECT id FROM public.appointments WHERE razorpay_payment_id = $1 LIMIT 1`,
      [input.razorpay_payment_id]
    );
    if (existingByPayment.rows[0]) {
      return getAppointmentDetailedById(existingByPayment.rows[0].id);
    }

    const today = getTodayIstDateString();
    const tokenRes = await db.query<{ assign_next_token: number }>(
      `SELECT public.assign_next_token($1, $2::date) AS assign_next_token`,
      [tx.payload.doctor_id, today]
    );
    const tokenNumber = tokenRes.rows[0].assign_next_token;
    const referenceNo = generateReferenceNo(tokenNumber);

    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, current_serving_token, rolling_avg_minutes::float AS rolling_avg_minutes,
              is_paused, pause_minutes, pause_until::text AS pause_until
         FROM public.room_queue_state
        WHERE room_no = $1 LIMIT 1`,
      [tx.payload.room_no]
    );
    const roomState = stateRes.rows[0];
    const etaMinutes = calculatePatientEtaMinutes({
      patientToken: tokenNumber,
      currentServingToken: roomState?.current_serving_token ?? 0,
      rollingAvgMinutes: roomState?.rolling_avg_minutes ?? 8,
      isPaused: roomState?.is_paused,
      pauseMinutes: roomState?.pause_minutes,
      pauseUntilIso: roomState?.pause_until,
    });

    const createdAppt = await db.query<{ id: string }>(
      `INSERT INTO public.appointments (
         reference_no, patient_id, doctor_id, department_id, room_no,
         appointment_date, token_number, visit_type, chief_complaint, symptom_tags,
         status, fee_amount, payment_mode, payment_status,
         razorpay_order_id, razorpay_payment_id, razorpay_signature,
         dpdpa_consent, dpdpa_consent_at, eta_minutes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'ONLINE',$8,$9,'WAITING',$10,'RAZORPAY','PAID',$11,$12,$13,$14,now(),$15)
       RETURNING id`,
      [
        referenceNo,
        tx.payload.patient_id,
        tx.payload.doctor_id,
        tx.payload.department_id,
        tx.payload.room_no,
        today,
        tokenNumber,
        tx.payload.chief_complaint,
        tx.payload.symptom_tags || [],
        tx.payload.fee_amount,
        input.razorpay_order_id,
        input.razorpay_payment_id,
        input.razorpay_signature,
        Boolean(tx.payload.dpdpa_consent),
        etaMinutes,
      ]
    );

    const appointmentId = createdAppt.rows[0].id;
    await db.query(
      `UPDATE public.payment_transactions
          SET status = 'VERIFIED',
              razorpay_payment_id = $1,
              appointment_id = $2,
              verified_at = now()
        WHERE id = $3`,
      [input.razorpay_payment_id, appointmentId, tx.id]
    );

    const detailed = await getAppointmentDetailedById(appointmentId);
    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: detailed.room_no,
      doctor_id: detailed.doctor_id,
      current_serving_token: roomState?.current_serving_token ?? 0,
      rolling_avg_minutes: roomState?.rolling_avg_minutes ?? 8,
      is_paused: roomState?.is_paused ?? false,
      pause_minutes: roomState?.pause_minutes ?? 0,
      pause_until: roomState?.pause_until ?? null,
      triggered_by_action: 'NEW_TOKEN',
      appointment_id: detailed.id,
      reference_no: detailed.reference_no,
      timestamp: new Date().toISOString(),
    });

    return detailed;
  },

  async createWalkInAppointment(input: WalkInInput, actor: AuthSessionUser): Promise<AppointmentDetailed> {
    assertRoles(actor, ['RECEPTIONIST', 'ADMIN']);
    const db = await getPglite();

    const docRes = await db.query<{
      id: string;
      consultation_fee: number;
      room_no: string;
      active: boolean;
    }>(
      `SELECT id, consultation_fee, coalesce(room_no, '101') AS room_no, active
         FROM public.profiles
        WHERE id = $1 AND role = 'DOCTOR'
        LIMIT 1`,
      [input.doctor_id]
    );
    const doctor = docRes.rows[0];
    if (!doctor || !doctor.active) {
      throw new AppError('Selected doctor is inactive or not found.', 404, 'DOCTOR_UNAVAILABLE');
    }

    const { patientId } = await resolveOrCreatePatientLocal({
      phone: input.phone,
      patient_id: input.patient_id,
      new_patient: input.new_patient,
    });

    const today = getTodayIstDateString();
    const tokenRes = await db.query<{ assign_next_token: number }>(
      `SELECT public.assign_next_token($1, $2::date) AS assign_next_token`,
      [doctor.id, today]
    );
    const tokenNumber = tokenRes.rows[0].assign_next_token;
    const referenceNo = generateReferenceNo(tokenNumber);

    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, current_serving_token, rolling_avg_minutes::float AS rolling_avg_minutes,
              is_paused, pause_minutes, pause_until::text AS pause_until
         FROM public.room_queue_state
        WHERE room_no = $1 LIMIT 1`,
      [doctor.room_no]
    );
    const roomState = stateRes.rows[0];
    const etaMinutes = calculatePatientEtaMinutes({
      patientToken: tokenNumber,
      currentServingToken: roomState?.current_serving_token ?? 0,
      rollingAvgMinutes: roomState?.rolling_avg_minutes ?? 8,
      isPaused: roomState?.is_paused,
      pauseMinutes: roomState?.pause_minutes,
      pauseUntilIso: roomState?.pause_until,
    });

    const created = await db.query<{ id: string }>(
      `INSERT INTO public.appointments (
         reference_no, patient_id, doctor_id, department_id, room_no,
         appointment_date, token_number, visit_type, parent_appointment_id,
         chief_complaint, symptom_tags, status, fee_amount,
         payment_mode, payment_status, dpdpa_consent, dpdpa_consent_at,
         eta_minutes, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'WAITING',$12,$13,'PAID',$14,now(),$15,$16)
       RETURNING id`,
      [
        referenceNo,
        patientId,
        doctor.id,
        input.department_id,
        doctor.room_no,
        today,
        tokenNumber,
        input.visit_type,
        input.parent_appointment_id || null,
        input.chief_complaint,
        input.symptom_tags || [],
        doctor.consultation_fee,
        input.payment_mode,
        input.dpdpa_consent,
        etaMinutes,
        actor.id,
      ]
    );

    const detailed = await getAppointmentDetailedById(created.rows[0].id);
    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: detailed.room_no,
      doctor_id: detailed.doctor_id,
      current_serving_token: roomState?.current_serving_token ?? 0,
      rolling_avg_minutes: roomState?.rolling_avg_minutes ?? 8,
      is_paused: roomState?.is_paused ?? false,
      pause_minutes: roomState?.pause_minutes ?? 0,
      pause_until: roomState?.pause_until ?? null,
      triggered_by_action: 'NEW_TOKEN',
      appointment_id: detailed.id,
      reference_no: detailed.reference_no,
      timestamp: new Date().toISOString(),
    });

    return detailed;
  },

  async getPublicTrackByReference(referenceNo: string): Promise<PublicTrackData> {
    const db = await getPglite();
    const cleanedRef = referenceNo.trim().toUpperCase();
    const res = await db.query<{ id: string }>(
      `SELECT id FROM public.appointments WHERE upper(reference_no) = $1 LIMIT 1`,
      [cleanedRef]
    );
    if (!res.rows[0]) {
      throw new AppError(`No OPD token found for reference ${cleanedRef}`, 404, 'REFERENCE_NOT_FOUND');
    }
    const appt = await getAppointmentDetailedById(res.rows[0].id);

    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, doctor_id, department_id, current_serving_token, current_appointment_id,
              is_paused, pause_minutes, pause_until::text AS pause_until,
              rolling_avg_minutes::float AS rolling_avg_minutes, updated_at::text AS updated_at
         FROM public.room_queue_state
        WHERE room_no = $1 LIMIT 1`,
      [appt.room_no]
    );
    const roomState = stateRes.rows[0];
    const currentServing = roomState?.current_serving_token ?? 0;
    const rollingAvg = roomState?.rolling_avg_minutes ?? 8;

    const liveEta =
      appt.status === 'COMPLETED' || appt.status === 'IN_CONSULT' || appt.status === 'CANCELLED'
        ? 0
        : calculatePatientEtaMinutes({
            patientToken: appt.token_number,
            currentServingToken: currentServing,
            rollingAvgMinutes: rollingAvg,
            isPaused: roomState?.is_paused,
            pauseMinutes: roomState?.pause_minutes,
            pauseUntilIso: roomState?.pause_until,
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
      is_paused: roomState?.is_paused ?? false,
      pause_minutes: roomState?.pause_minutes ?? 0,
      pause_until: roomState?.pause_until ?? null,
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
    const db = await getPglite();
    const today = getTodayIstDateString();

    const stateRes = await db.query<
      RoomQueueState & {
        d_full_name: string;
        d_full_name_hi: string | null;
        d_qualification: string | null;
        d_avatar_url: string | null;
        d_opd_timings: string | null;
        dept_name_en: string;
        dept_name_hi: string;
      }
    >(
      `SELECT r.room_no, r.doctor_id, r.department_id, r.current_serving_token, r.current_appointment_id,
              r.is_paused, r.pause_minutes, r.pause_until::text AS pause_until,
              r.rolling_avg_minutes::float AS rolling_avg_minutes, r.updated_at::text AS updated_at,
              p.full_name AS d_full_name, p.full_name_hi AS d_full_name_hi,
              p.qualification AS d_qualification, p.avatar_url AS d_avatar_url, p.opd_timings AS d_opd_timings,
              d.name_en AS dept_name_en, d.name_hi AS dept_name_hi
         FROM public.room_queue_state r
         JOIN public.profiles p ON p.id = r.doctor_id
         JOIN public.departments d ON d.id = r.department_id
        WHERE r.room_no = $1
        LIMIT 1`,
      [roomNo]
    );

    const row = stateRes.rows[0];
    if (!row) {
      throw new AppError(`Room ${roomNo} display queue not found.`, 404, 'ROOM_NOT_FOUND');
    }

    const apptsRes = await db.query<{
      id: string;
      token_number: number;
      reference_no: string;
      status: AppointmentStatus;
      eta_minutes: number;
      full_name: string;
    }>(
      `SELECT a.id, a.token_number, a.reference_no, a.status, a.eta_minutes, pat.full_name
         FROM public.appointments a
         JOIN public.patients pat ON pat.id = a.patient_id
        WHERE a.room_no = $1
          AND a.appointment_date = $2
          AND a.status IN ('IN_CONSULT', 'VITALS_DONE', 'WAITING', 'HOLD')
        ORDER BY
          CASE WHEN a.status = 'IN_CONSULT' THEN 0
               WHEN a.status = 'VITALS_DONE' THEN 1
               WHEN a.status = 'WAITING' THEN 2
               ELSE 3 END,
          a.token_number ASC`,
      [roomNo, today]
    );

    const serving =
      apptsRes.rows.find((a) => a.status === 'IN_CONSULT') ||
      apptsRes.rows.find((a) => a.token_number === row.current_serving_token) ||
      null;

    const upcoming = apptsRes.rows
      .filter((a) => a.status !== 'IN_CONSULT' && a.id !== serving?.id)
      .slice(0, 3)
      .map((a) => ({
        token_number: a.token_number,
        reference_no: a.reference_no,
        patient_initials: getPatientInitials(a.full_name),
        status: a.status,
        eta_minutes: calculatePatientEtaMinutes({
          patientToken: a.token_number,
          currentServingToken: row.current_serving_token,
          rollingAvgMinutes: row.rolling_avg_minutes,
          isPaused: row.is_paused,
          pauseMinutes: row.pause_minutes,
          pauseUntilIso: row.pause_until,
        }),
      }));

    const waitingCount = apptsRes.rows.filter((a) =>
      ['VITALS_DONE', 'WAITING', 'HOLD'].includes(a.status)
    ).length;

    return {
      room_no: row.room_no,
      doctor: {
        id: row.doctor_id,
        full_name: row.d_full_name,
        full_name_hi: row.d_full_name_hi,
        qualification: row.d_qualification,
        avatar_url: row.d_avatar_url,
        opd_timings: row.d_opd_timings,
      },
      department: {
        name_en: row.dept_name_en,
        name_hi: row.dept_name_hi,
      },
      queue_state: {
        room_no: row.room_no,
        doctor_id: row.doctor_id,
        department_id: row.department_id,
        current_serving_token: row.current_serving_token,
        current_appointment_id: row.current_appointment_id,
        is_paused: row.is_paused,
        pause_minutes: row.pause_minutes,
        pause_until: row.pause_until,
        rolling_avg_minutes: row.rolling_avg_minutes,
        updated_at: row.updated_at,
      },
      currently_serving: serving
        ? {
            token_number: serving.token_number,
            reference_no: serving.reference_no,
            patient_initials: getPatientInitials(serving.full_name),
            status: serving.status,
          }
        : row.current_serving_token > 0
        ? {
            token_number: row.current_serving_token,
            reference_no: `TOKEN-${row.current_serving_token}`,
            patient_initials: 'OPD',
            status: 'COMPLETED',
          }
        : null,
      upcoming_tokens: upcoming,
      waiting_count: waitingCount,
    };
  },

  async findAppointmentForTriage(qrOrRef: string): Promise<AppointmentDetailed> {
    const db = await getPglite();
    const { referenceNo, appointmentId } = parseQrOrReference(qrOrRef);

    let res;
    if (appointmentId) {
      res = await db.query<{ id: string }>(`SELECT id FROM public.appointments WHERE id = $1 LIMIT 1`, [
        appointmentId,
      ]);
    } else if (referenceNo) {
      res = await db.query<{ id: string }>(
        `SELECT id FROM public.appointments WHERE upper(reference_no) = $1 LIMIT 1`,
        [referenceNo]
      );
    }

    if (!res?.rows[0]) {
      throw new AppError('Could not locate purja / appointment for this QR or reference number.', 404, 'NOT_FOUND');
    }

    return getAppointmentDetailedById(res.rows[0].id);
  },

  async submitTriageVitals(input: VitalsInput, nurseUser: AuthSessionUser) {
    assertRoles(nurseUser, ['NURSE', 'ADMIN']);
    const db = await getPglite();

    const appt = await getAppointmentDetailedById(input.appointment_id);

    const vitalsRes = await db.query<Vitals>(
      `INSERT INTO public.vitals (
         appointment_id, patient_id, recorded_by, bp_systolic, bp_diastolic,
         pulse_bpm, temp_f, spo2, weight_kg, height_cm, triage_notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (appointment_id) DO UPDATE SET
         recorded_by = EXCLUDED.recorded_by,
         bp_systolic = EXCLUDED.bp_systolic,
         bp_diastolic = EXCLUDED.bp_diastolic,
         pulse_bpm = EXCLUDED.pulse_bpm,
         temp_f = EXCLUDED.temp_f,
         spo2 = EXCLUDED.spo2,
         weight_kg = EXCLUDED.weight_kg,
         height_cm = EXCLUDED.height_cm,
         triage_notes = EXCLUDED.triage_notes,
         recorded_at = now()
       RETURNING id, appointment_id, patient_id, recorded_by, bp_systolic, bp_diastolic,
                 pulse_bpm, temp_f::float AS temp_f, spo2, weight_kg::float AS weight_kg,
                 height_cm::float AS height_cm, triage_notes, recorded_at::text AS recorded_at`,
      [
        appt.id,
        appt.patient_id,
        nurseUser.id,
        input.bp_systolic,
        input.bp_diastolic,
        input.pulse_bpm,
        input.temp_f,
        input.spo2,
        input.weight_kg,
        input.height_cm ?? null,
        input.triage_notes || null,
      ]
    );

    if (appt.status === 'WAITING' || appt.status === 'SKIPPED') {
      await db.query(`UPDATE public.appointments SET status = 'VITALS_DONE' WHERE id = $1`, [appt.id]);
    }

    const updatedAppt = await getAppointmentDetailedById(appt.id);
    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, current_serving_token, rolling_avg_minutes::float AS rolling_avg_minutes,
              is_paused, pause_minutes, pause_until::text AS pause_until
         FROM public.room_queue_state WHERE room_no = $1 LIMIT 1`,
      [updatedAppt.room_no]
    );
    const rs = stateRes.rows[0];

    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: updatedAppt.room_no,
      doctor_id: updatedAppt.doctor_id,
      current_serving_token: rs?.current_serving_token ?? 0,
      rolling_avg_minutes: rs?.rolling_avg_minutes ?? 8,
      is_paused: rs?.is_paused ?? false,
      pause_minutes: rs?.pause_minutes ?? 0,
      pause_until: rs?.pause_until ?? null,
      triggered_by_action: 'VITALS_DONE',
      appointment_id: updatedAppt.id,
      reference_no: updatedAppt.reference_no,
      timestamp: new Date().toISOString(),
    });

    return { appointment: updatedAppt, vitals: vitalsRes.rows[0] };
  },

  async getDoctorConsoleData(doctorUser: AuthSessionUser, date?: string): Promise<DoctorConsoleData> {
    assertRoles(doctorUser, ['DOCTOR', 'ADMIN']);
    const db = await getPglite();
    const targetDate = date || getTodayIstDateString();

    const docRes = await db.query<StaffProfile>(
      `SELECT p.id, p.email, p.full_name, p.full_name_hi, p.role, p.department_id,
              d.name_en AS department_name_en, d.name_hi AS department_name_hi,
              p.room_no, p.qualification, p.registration_no, p.consultation_fee,
              p.opd_timings, p.avatar_url, p.avg_consult_minutes::float AS avg_consult_minutes, p.active
         FROM public.profiles p
         LEFT JOIN public.departments d ON d.id = p.department_id
        WHERE p.id = $1 AND p.role = 'DOCTOR'
        LIMIT 1`,
      [doctorUser.role === 'DOCTOR' ? doctorUser.id : '22222222-2222-4222-8222-222222222201']
    );

    const doctor = docRes.rows[0];
    if (!doctor) {
      throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
    }

    assertDoctorRoomAccess(doctorUser, doctor.room_no || '101', doctor.id);

    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, doctor_id, department_id, current_serving_token, current_appointment_id,
              is_paused, pause_minutes, pause_until::text AS pause_until,
              rolling_avg_minutes::float AS rolling_avg_minutes, updated_at::text AS updated_at
         FROM public.room_queue_state WHERE doctor_id = $1 LIMIT 1`,
      [doctor.id]
    );
    const roomState = stateRes.rows[0];

    const apptIdsRes = await db.query<{ id: string }>(
      `SELECT id FROM public.appointments
        WHERE doctor_id = $1 AND appointment_date = $2
        ORDER BY token_number ASC`,
      [doctor.id, targetDate]
    );

    const appointments = await Promise.all(
      apptIdsRes.rows.map((r) => getAppointmentDetailedById(r.id))
    );

    const activePatient =
      appointments.find((a) => a.status === 'IN_CONSULT') ||
      appointments.find((a) => a.status === 'VITALS_DONE') ||
      appointments.find((a) => a.status === 'WAITING') ||
      null;

    let activeHistory: MedicalRecord[] = [];
    if (activePatient) {
      activeHistory = await this.searchPatientMedicalHistory(activePatient.patient_id, '', doctorUser);
    }

    return {
      doctor,
      room_state: roomState,
      appointments,
      active_patient_history: activeHistory,
    };
  },

  async performDoctorQueueAction(input: QueueActionInput, doctorUser: AuthSessionUser) {
    assertRoles(doctorUser, ['DOCTOR', 'ADMIN']);
    const db = await getPglite();
    const today = getTodayIstDateString();

    const stateRes = await db.query<RoomQueueState>(
      `SELECT room_no, doctor_id, department_id, current_serving_token, current_appointment_id,
              is_paused, pause_minutes, pause_until::text AS pause_until,
              rolling_avg_minutes::float AS rolling_avg_minutes, updated_at::text AS updated_at
         FROM public.room_queue_state WHERE room_no = $1 LIMIT 1`,
      [input.room_no]
    );
    const currentState = stateRes.rows[0];
    if (!currentState) {
      throw new AppError(`Room ${input.room_no} not found.`, 404, 'ROOM_NOT_FOUND');
    }

    assertDoctorRoomAccess(doctorUser, currentState.room_no, currentState.doctor_id);

    let triggeredAction: 'CALL_NEXT' | 'SKIP' | 'HOLD' | 'PAUSE' | 'RESUME' | 'COMPLETED' = 'CALL_NEXT';

    if (input.action === 'CALL_NEXT' || input.action === 'CALL_SPECIFIC') {
      // Complete any currently IN_CONSULT patient for this room
      const activeRes = await db.query<{ id: string; consult_started_at: string | null }>(
        `SELECT id, consult_started_at::text AS consult_started_at
           FROM public.appointments
          WHERE room_no = $1 AND appointment_date = $2 AND status = 'IN_CONSULT'`,
        [input.room_no, today]
      );

      for (const act of activeRes.rows) {
        const elapsed = act.consult_started_at
          ? Math.max(120, Math.round((Date.now() - new Date(act.consult_started_at).getTime()) / 1000))
          : 480;
        await db.query(
          `UPDATE public.appointments
              SET status = 'COMPLETED',
                  completed_at = now(),
                  consult_duration_seconds = coalesce(consult_duration_seconds, $1),
                  eta_minutes = 0
            WHERE id = $2`,
          [elapsed, act.id]
        );
      }

      let nextRes;
      if (input.action === 'CALL_SPECIFIC' && input.appointment_id) {
        nextRes = await db.query<{ id: string; token_number: number }>(
          `SELECT id, token_number FROM public.appointments
            WHERE id = $1 AND room_no = $2 AND status IN ('WAITING', 'VITALS_DONE', 'HOLD', 'SKIPPED')
            LIMIT 1`,
          [input.appointment_id, input.room_no]
        );
      } else {
        // Call next in unified queue: prioritize VITALS_DONE tokens in order, else WAITING tokens in order
        nextRes = await db.query<{ id: string; token_number: number }>(
          `SELECT id, token_number FROM public.appointments
            WHERE room_no = $1
              AND appointment_date = $2
              AND status IN ('VITALS_DONE', 'WAITING')
            ORDER BY
              CASE WHEN status = 'VITALS_DONE' THEN 0 ELSE 1 END,
              token_number ASC
            LIMIT 1`,
          [input.room_no, today]
        );
      }

      const nextAppt = nextRes.rows[0];
      if (nextAppt) {
        await db.query(
          `UPDATE public.appointments
              SET status = 'IN_CONSULT',
                  called_at = now(),
                  consult_started_at = now(),
                  eta_minutes = 0
            WHERE id = $1`,
          [nextAppt.id]
        );
        await db.query(
          `UPDATE public.room_queue_state
              SET current_serving_token = $1,
                  current_appointment_id = $2,
                  is_paused = false,
                  pause_minutes = 0,
                  pause_until = NULL
            WHERE room_no = $3`,
          [nextAppt.token_number, nextAppt.id, input.room_no]
        );
      } else {
        await db.query(
          `UPDATE public.room_queue_state SET current_appointment_id = NULL WHERE room_no = $1`,
          [input.room_no]
        );
      }
      triggeredAction = 'CALL_NEXT';
    } else if (input.action === 'SKIP' || input.action === 'HOLD' || input.action === 'COMPLETE') {
      if (!input.appointment_id) {
        throw new AppError('appointment_id is required for this action.', 400, 'APPOINTMENT_REQUIRED');
      }
      const nextStatus: AppointmentStatus =
        input.action === 'SKIP' ? 'SKIPPED' : input.action === 'HOLD' ? 'HOLD' : 'COMPLETED';
      triggeredAction = input.action === 'SKIP' ? 'SKIP' : input.action === 'HOLD' ? 'HOLD' : 'COMPLETED';

      if (nextStatus === 'COMPLETED') {
        await db.query(
          `UPDATE public.appointments
              SET status = 'COMPLETED',
                  completed_at = now(),
                  consult_duration_seconds = coalesce(
                    consult_duration_seconds,
                    GREATEST(120, EXTRACT(EPOCH FROM (now() - coalesce(consult_started_at, now() - interval '8 minutes')))::int)
                  ),
                  eta_minutes = 0
            WHERE id = $1 AND room_no = $2`,
          [input.appointment_id, input.room_no]
        );
      } else {
        await db.query(
          `UPDATE public.appointments SET status = $1 WHERE id = $2 AND room_no = $3`,
          [nextStatus, input.appointment_id, input.room_no]
        );
      }
    } else if (input.action === 'PAUSE') {
      const mins = input.pause_minutes || 10;
      const until = new Date(Date.now() + mins * 60_000).toISOString();
      await db.query(
        `UPDATE public.room_queue_state
            SET is_paused = true, pause_minutes = $1, pause_until = $2::timestamptz
          WHERE room_no = $3`,
        [mins, until, input.room_no]
      );
      triggeredAction = 'PAUSE';
    } else if (input.action === 'RESUME') {
      await db.query(
        `UPDATE public.room_queue_state
            SET is_paused = false, pause_minutes = 0, pause_until = NULL
          WHERE room_no = $1`,
        [input.room_no]
      );
      triggeredAction = 'RESUME';
    }

    const updatedState = await recalculateRoomEtasLocal(input.room_no, currentState.doctor_id);
    const apptIdsRes = await db.query<{ id: string }>(
      `SELECT id FROM public.appointments
        WHERE doctor_id = $1 AND appointment_date = $2
        ORDER BY token_number ASC`,
      [currentState.doctor_id, today]
    );
    const appointments = await Promise.all(apptIdsRes.rows.map((r) => getAppointmentDetailedById(r.id)));

    await broadcastQueueUpdate({
      type: 'QUEUE_UPDATED',
      room_no: updatedState.room_no,
      doctor_id: updatedState.doctor_id,
      current_serving_token: updatedState.current_serving_token,
      rolling_avg_minutes: updatedState.rolling_avg_minutes,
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
    const db = await getPglite();
    const appt = await getAppointmentDetailedById(input.appointment_id);
    assertDoctorCanWritePrescription(doctorUser, appt.doctor_id, appt.department_id);

    const doctorProfileRes = await db.query<{ full_name: string; registration_no: string | null }>(
      `SELECT full_name, registration_no FROM public.profiles WHERE id = $1 LIMIT 1`,
      [doctorUser.id]
    );
    const docSnap = doctorProfileRes.rows[0];

    const mrRes = await db.query<MedicalRecord>(
      `INSERT INTO public.medical_records (
         appointment_id, patient_id, doctor_id, department_id,
         diagnosis, illness_tags, clinical_notes, medications, lab_tests, follow_up_date,
         doctor_name_snapshot, doctor_reg_snapshot, hospital_address_snapshot
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10::date,$11,$12,$13)
       ON CONFLICT (appointment_id) DO UPDATE SET
         diagnosis = EXCLUDED.diagnosis,
         illness_tags = EXCLUDED.illness_tags,
         clinical_notes = EXCLUDED.clinical_notes,
         medications = EXCLUDED.medications,
         lab_tests = EXCLUDED.lab_tests,
         follow_up_date = EXCLUDED.follow_up_date
       RETURNING id, appointment_id, patient_id, doctor_id, department_id, diagnosis,
                 illness_tags, clinical_notes, medications, lab_tests,
                 follow_up_date::text AS follow_up_date, doctor_name_snapshot,
                 doctor_reg_snapshot, hospital_address_snapshot, created_at::text AS created_at`,
      [
        appt.id,
        appt.patient_id,
        doctorUser.id,
        appt.department_id,
        input.diagnosis,
        input.illness_tags,
        input.clinical_notes || null,
        JSON.stringify(input.medications),
        input.lab_tests,
        input.follow_up_date || null,
        docSnap?.full_name || appt.doctor.full_name,
        docSnap?.registration_no || appt.doctor.registration_no || HOSPITAL_INFO.stateRegNo,
        `${HOSPITAL_INFO.nameEn}, ${HOSPITAL_INFO.addressEn}`,
      ]
    );

    if (input.complete_appointment) {
      const elapsed = appt.consult_started_at
        ? Math.max(120, Math.round((Date.now() - new Date(appt.consult_started_at).getTime()) / 1000))
        : 480;
      await db.query(
        `UPDATE public.appointments
            SET status = 'COMPLETED',
                completed_at = now(),
                consult_duration_seconds = coalesce(consult_duration_seconds, $1),
                eta_minutes = 0
          WHERE id = $2`,
        [elapsed, appt.id]
      );
      const updatedState = await recalculateRoomEtasLocal(appt.room_no, appt.doctor_id);
      await broadcastQueueUpdate({
        type: 'QUEUE_UPDATED',
        room_no: updatedState.room_no,
        doctor_id: updatedState.doctor_id,
        current_serving_token: updatedState.current_serving_token,
        rolling_avg_minutes: updatedState.rolling_avg_minutes,
        is_paused: updatedState.is_paused,
        pause_minutes: updatedState.pause_minutes,
        pause_until: updatedState.pause_until,
        triggered_by_action: 'COMPLETED',
        appointment_id: appt.id,
        reference_no: appt.reference_no,
        timestamp: new Date().toISOString(),
      });
    }

    const updatedAppt = await getAppointmentDetailedById(appt.id);
    return { record: mrRes.rows[0], appointment: updatedAppt };
  },

  async searchPatientMedicalHistory(
    patientId: string,
    query: string,
    actorUser: AuthSessionUser
  ): Promise<MedicalRecord[]> {
    assertCanReadMedicalHistory(actorUser);
    const db = await getPglite();
    const cleaned = query.trim();

    // Strict Department / Doctor Isolation for DOCTOR role:
    // Doctors cannot view medical records outside their department or own consultations
    const deptFilterSql =
      actorUser.role === 'DOCTOR'
        ? `AND (mr.doctor_id = $2 OR mr.department_id = $3)`
        : '';

    if (!cleaned) {
      const params =
        actorUser.role === 'DOCTOR'
          ? [patientId, actorUser.id, actorUser.department_id]
          : [patientId];
      const res = await db.query<MedicalRecord>(
        `SELECT mr.id, mr.appointment_id, mr.patient_id, mr.doctor_id, mr.department_id,
                mr.diagnosis, mr.illness_tags, mr.clinical_notes, mr.medications, mr.lab_tests,
                mr.follow_up_date::text AS follow_up_date, mr.doctor_name_snapshot,
                mr.doctor_reg_snapshot, mr.hospital_address_snapshot,
                mr.created_at::text AS created_at, a.chief_complaint, a.appointment_date::text AS appointment_date
           FROM public.medical_records mr
           JOIN public.appointments a ON a.id = mr.appointment_id
          WHERE mr.patient_id = $1 ${deptFilterSql}
          ORDER BY mr.created_at DESC
          LIMIT 30`,
        params
      );
      return res.rows;
    }

    const qParamIdx = actorUser.role === 'DOCTOR' ? 4 : 2;
    const likeParamIdx = qParamIdx + 1;
    const params =
      actorUser.role === 'DOCTOR'
        ? [patientId, actorUser.id, actorUser.department_id, cleaned, `%${cleaned}%`]
        : [patientId, cleaned, `%${cleaned}%`];

    const res = await db.query<MedicalRecord>(
      `SELECT mr.id, mr.appointment_id, mr.patient_id, mr.doctor_id, mr.department_id,
              mr.diagnosis, mr.illness_tags, mr.clinical_notes, mr.medications, mr.lab_tests,
              mr.follow_up_date::text AS follow_up_date, mr.doctor_name_snapshot,
              mr.doctor_reg_snapshot, mr.hospital_address_snapshot,
              mr.created_at::text AS created_at, a.chief_complaint, a.appointment_date::text AS appointment_date
         FROM public.medical_records mr
         JOIN public.appointments a ON a.id = mr.appointment_id
        WHERE mr.patient_id = $1
          ${deptFilterSql}
          AND (
            mr.search_vector @@ websearch_to_tsquery('english', $${qParamIdx})
            OR mr.search_vector @@ plainto_tsquery('english', $${qParamIdx})
            OR mr.diagnosis ILIKE $${likeParamIdx}
            OR coalesce(mr.clinical_notes, '') ILIKE $${likeParamIdx}
            OR mr.search_text ILIKE $${likeParamIdx}
          )
        ORDER BY
          ts_rank(mr.search_vector, plainto_tsquery('english', $${qParamIdx})) DESC,
          mr.created_at DESC
        LIMIT 30`,
      params
    );

    return res.rows;
  },

  async getAdminAnalytics(date: string, adminUser: AuthSessionUser): Promise<AdminAnalyticsData> {
    assertRoles(adminUser, ['ADMIN']);
    const db = await getPglite();

    const apptsRes = await db.query<{
      id: string;
      visit_type: string;
      status: string;
      fee_amount: number;
      payment_mode: PaymentMode;
      payment_status: string;
      consult_duration_seconds: number | null;
      department_id: string;
      doctor_id: string;
    }>(
      `SELECT id, visit_type, status, fee_amount, payment_mode, payment_status,
              consult_duration_seconds, department_id, doctor_id
         FROM public.appointments
        WHERE appointment_date = $1`,
      [date]
    );

    const rows = apptsRes.rows;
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
        revenue_inr: matched.reduce((s, r) => s + r.fee_amount, 0),
      };
    });

    const deptRes = await db.query<Department>(
      `SELECT id, slug, name_en, name_hi, description_en, description_hi, base_fee, active
         FROM public.departments ORDER BY name_en ASC`
    );

    const byDepartment = deptRes.rows.map((d) => {
      const deptAppts = rows.filter((r) => r.department_id === d.id);
      return {
        department_id: d.id,
        name_en: d.name_en,
        name_hi: d.name_hi,
        total_patients: deptAppts.length,
        completed: deptAppts.filter((r) => r.status === 'COMPLETED').length,
        revenue_inr: deptAppts
          .filter((r) => r.payment_status === 'PAID')
          .reduce((s, r) => s + r.fee_amount, 0),
      };
    });

    const docMetricsRes = await db.query<{
      doctor_id: string;
      full_name: string;
      room_no: string;
      department_name: string;
      current_serving_token: number;
      rolling_avg_minutes: number;
      is_paused: boolean;
      active: boolean;
      consultation_fee: number;
      opd_timings: string | null;
    }>(
      `SELECT p.id AS doctor_id, p.full_name, coalesce(p.room_no, '101') AS room_no,
              d.name_en AS department_name, coalesce(r.current_serving_token, 0) AS current_serving_token,
              coalesce(r.rolling_avg_minutes::float, p.avg_consult_minutes::float) AS rolling_avg_minutes,
              coalesce(r.is_paused, false) AS is_paused, p.active, p.consultation_fee, p.opd_timings
         FROM public.profiles p
         JOIN public.departments d ON d.id = p.department_id
         LEFT JOIN public.room_queue_state r ON r.doctor_id = p.id
        WHERE p.role = 'DOCTOR'
        ORDER BY p.room_no ASC`
    );

    const doctorMetrics = docMetricsRes.rows.map((doc) => {
      const docAppts = rows.filter((r) => r.doctor_id === doc.doctor_id);
      return {
        ...doc,
        total_tokens: docAppts.length,
        completed_tokens: docAppts.filter((r) => r.status === 'COMPLETED').length,
        revenue_inr: docAppts
          .filter((r) => r.payment_status === 'PAID')
          .reduce((s, r) => s + r.fee_amount, 0),
      };
    });

    const onlineRev = paidRows
      .filter((r) => r.payment_mode === 'RAZORPAY')
      .reduce((s, r) => s + r.fee_amount, 0);
    const totalRev = paidRows.reduce((s, r) => s + r.fee_amount, 0);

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
    const db = await getPglite();

    const current = await db.query<StaffProfile>(
      `SELECT id, email, full_name, full_name_hi, role, department_id, room_no,
              qualification, registration_no, consultation_fee, opd_timings, avatar_url,
              avg_consult_minutes::float AS avg_consult_minutes, active
         FROM public.profiles WHERE id = $1 AND role = 'DOCTOR' LIMIT 1`,
      [doctorId]
    );
    if (!current.rows[0]) {
      throw new AppError('Doctor not found.', 404, 'DOCTOR_NOT_FOUND');
    }

    const updated = await db.query<StaffProfile>(
      `UPDATE public.profiles
          SET consultation_fee = coalesce($1, consultation_fee),
              opd_timings = coalesce($2, opd_timings),
              active = coalesce($3, active)
        WHERE id = $4
        RETURNING id, email, full_name, full_name_hi, role, department_id, room_no,
                  qualification, registration_no, consultation_fee, opd_timings, avatar_url,
                  avg_consult_minutes::float AS avg_consult_minutes, active`,
      [updates.consultation_fee ?? null, updates.opd_timings ?? null, updates.active ?? null, doctorId]
    );
    return updated.rows[0];
  },

  async authenticateStaff(email: string, password: string) {
    const db = await getPglite();
    const cleanedEmail = email.trim().toLowerCase();
    const res = await db.query<{
      id: string;
      email: string;
      full_name: string;
      role: AuthSessionUser['role'];
      department_id: string | null;
      room_no: string | null;
      active: boolean;
      password_hash: string;
    }>(
      `SELECT p.id, p.email, p.full_name, p.role, p.department_id, p.room_no, p.active, c.password_hash
         FROM public.profiles p
         JOIN public.local_auth_credentials c ON c.profile_id = p.id
        WHERE lower(p.email) = $1
        LIMIT 1`,
      [cleanedEmail]
    );

    const row = res.rows[0];
    if (!row || !row.active || !verifyPassword(password, row.password_hash)) {
      throw new AppError('Invalid hospital email or password.', 401, 'INVALID_CREDENTIALS');
    }

    return {
      user: {
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        role: row.role,
        department_id: row.department_id,
        room_no: row.room_no,
      },
    };
  },

  async getStaffProfileById(id: string): Promise<AuthSessionUser | null> {
    const db = await getPglite();
    const res = await db.query<AuthSessionUser & { active: boolean }>(
      `SELECT id, email, full_name, role, department_id, room_no, active
         FROM public.profiles WHERE id = $1 LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    if (!row || !row.active) return null;
    return {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      department_id: row.department_id,
      room_no: row.room_no,
    };
  },
};
