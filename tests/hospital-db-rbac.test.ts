import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPglite } from '@/lib/db/pglite-client';
import { localHospitalRepository } from '@/lib/db/local-service';
import { computeRazorpaySignature } from '@/lib/razorpay';
import type { AuthSessionUser } from '@/types/hospital';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbh-test-pg-'));
process.env.PGLITE_DATA_DIR = tempDir;

const drVerma: AuthSessionUser = {
  id: '22222222-2222-4222-8222-222222222201',
  email: 'dr.verma@darbhangahospital.in',
  full_name: 'Dr. Rajesh Kumar Verma',
  role: 'DOCTOR',
  department_id: '11111111-1111-4111-8111-111111111101',
  room_no: '101',
};

const drMishra: AuthSessionUser = {
  id: '22222222-2222-4222-8222-222222222204',
  email: 'dr.mishra@darbhangahospital.in',
  full_name: 'Dr. Anand Mohan Mishra',
  role: 'DOCTOR',
  department_id: '11111111-1111-4111-8111-111111111104',
  room_no: '104',
};

const nurseAnita: AuthSessionUser = {
  id: '22222222-2222-4222-8222-222222222205',
  email: 'nurse.anita@darbhangahospital.in',
  full_name: 'Sister Anita Kumari',
  role: 'NURSE',
  department_id: null,
  room_no: 'TRIAGE-1',
};

const deskUser: AuthSessionUser = {
  id: '22222222-2222-4222-8222-222222222206',
  email: 'desk@darbhangahospital.in',
  full_name: 'Ramesh Thakur',
  role: 'RECEPTIONIST',
  department_id: null,
  room_no: 'DESK-A',
};

describe('End-to-End DB Flow, RBAC & PostgreSQL RLS Policies', () => {
  beforeAll(async () => {
    await getPglite();
  }, 45000);

  afterAll(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup locks on windows
    }
  });

  it('completes idempotent online booking -> walk-in consecutive token -> triage -> doctor call next -> Rx -> FTS search', async () => {
    // 1. Online booking via Razorpay order + HMAC verify
    const idempKey = 'test_idemp_online_001';
    const orderRes = await localHospitalRepository.createPendingOnlineOrder({
      phone: '9876543210',
      new_patient: {
        full_name: 'Vikash Kumar',
        age: 29,
        gender: 'MALE',
        abha_id: '91223344556677',
      },
      doctor_id: drVerma.id,
      department_id: '11111111-1111-4111-8111-111111111101',
      chief_complaint: 'Seene me Dard and allergy rash',
      symptom_tags: ['Seene me Dard', 'Allergy'],
      dpdpa_consent: true,
      idempotency_key: idempKey,
    });

    expect(orderRes.already_paid).toBe(false);
    expect(orderRes.order).toBeDefined();

    const orderId = orderRes.order!.order_id;
    const paymentId = 'pay_dbh_test_001';
    const sig = computeRazorpaySignature(orderId, paymentId);

    const onlineAppt = await localHospitalRepository.verifyRazorpayAndFinalizeAppointment({
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sig,
    });
    expect(onlineAppt.token_number).toBe(7); // Seeded Room 101 had tokens 1..6

    // Re-verifying same payment is strictly idempotent and issues NO duplicate token
    const idempotentRepeat = await localHospitalRepository.verifyRazorpayAndFinalizeAppointment({
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sig,
    });
    expect(idempotentRepeat.id).toBe(onlineAppt.id);
    expect(idempotentRepeat.token_number).toBe(7);

    // 2. Reception Walk-In desk produces consecutive token #8
    const walkInAppt = await localHospitalRepository.createWalkInAppointment(
      {
        phone: '9123456789',
        new_patient: {
          full_name: 'Sunita Devi',
          age: 44,
          gender: 'FEMALE',
          abha_id: null,
        },
        doctor_id: drVerma.id,
        department_id: '11111111-1111-4111-8111-111111111101',
        visit_type: 'WALK_IN',
        chief_complaint: 'High BP checkup',
        symptom_tags: ['BP / Sugar'],
        payment_mode: 'CASH',
        dpdpa_consent: true,
      },
      deskUser
    );
    expect(walkInAppt.token_number).toBe(8);

    // 3. Nurse Triage lookup + vitals transitions status to VITALS_DONE
    const foundForTriage = await localHospitalRepository.findAppointmentForTriage(
      onlineAppt.reference_no
    );
    expect(foundForTriage.id).toBe(onlineAppt.id);

    const triaged = await localHospitalRepository.submitTriageVitals(
      {
        appointment_id: onlineAppt.id,
        bp_systolic: 128,
        bp_diastolic: 84,
        pulse_bpm: 82,
        temp_f: 98.8,
        spo2: 99,
        weight_kg: 71,
        triage_notes: 'Triage verified',
      },
      nurseAnita
    );
    expect(triaged.appointment.status).toBe('VITALS_DONE');

    // 4. Doctor calls next patient twice (advances #5 -> then #7 since #6 hasn't done triage)
    await localHospitalRepository.performDoctorQueueAction(
      { action: 'CALL_NEXT', room_no: '101' },
      drVerma
    );
    const tvAfterCall = await localHospitalRepository.getRoomTvState('101');
    expect(tvAfterCall.queue_state.current_serving_token).toBe(5);

    // 5. Save consultation prescription for token #5 and verify FTS search
    const activeConsole = await localHospitalRepository.getDoctorConsoleData(drVerma);
    const activeAppt = activeConsole.appointments.find((a) => a.status === 'IN_CONSULT')!;

    await localHospitalRepository.saveMedicalRecordPrescription(
      {
        appointment_id: activeAppt.id,
        diagnosis: 'Seasonal Allergy with Mild Pet dard',
        illness_tags: ['Allergy', 'Pet dard'],
        clinical_notes: 'Avoid dust and spicy food',
        medications: [
          {
            name: 'Cetirizine (Okacet 10mg)',
            form: 'Tablet',
            dosage: '10 mg',
            frequency: '0-0-1',
            duration: '5 Days',
          },
        ],
        lab_tests: ['CBC (Complete Blood Count)'],
        complete_appointment: true,
      },
      drVerma
    );

    const allergyHits = await localHospitalRepository.searchPatientMedicalHistory(
      activeAppt.patient_id,
      'Allergy',
      drVerma
    );
    expect(allergyHits.length).toBeGreaterThanOrEqual(1);
    expect(allergyHits[0].diagnosis).toContain('Allergy');

    const petDardHits = await localHospitalRepository.searchPatientMedicalHistory(
      activeAppt.patient_id,
      'Pet dard',
      drVerma
    );
    expect(petDardHits.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces RBAC isolation: nurses cannot write Rx & doctors cannot access other departments', async () => {
    const consoleData = await localHospitalRepository.getDoctorConsoleData(drVerma);
    const room101Appt = consoleData.appointments[0];

    // Nurse blocked from writing Rx
    await expect(
      localHospitalRepository.saveMedicalRecordPrescription(
        {
          appointment_id: room101Appt.id,
          diagnosis: 'Unauthorized Nurse Rx',
          illness_tags: [],
          medications: [
            { name: 'Paracetamol', form: 'Tablet', dosage: '500mg', frequency: '1-0-1', duration: '3d' },
          ],
          lab_tests: [],
          complete_appointment: false,
        },
        nurseAnita
      )
    ).rejects.toThrow(/not permitted to author prescriptions/i);

    // Nurse blocked from reading historical EMR prescriptions
    await expect(
      localHospitalRepository.searchPatientMedicalHistory(room101Appt.patient_id, 'Allergy', nurseAnita)
    ).rejects.toThrow(/cannot read historical EMR/i);

    // Dr. Mishra (Room 104 / General Medicine) blocked from controlling Room 101 queue
    await expect(
      localHospitalRepository.performDoctorQueueAction(
        { action: 'CALL_NEXT', room_no: '101' },
        drMishra
      )
    ).rejects.toThrow(/outside their assigned room/i);

    // Dr. Mishra cannot read Dr. Verma's Cardiology medical_records for Suresh Jha, only Gen Med records
    const sureshId = '44444444-4444-4444-8444-444444444401';
    const mishraView = await localHospitalRepository.searchPatientMedicalHistory(sureshId, '', drMishra);
    expect(mishraView.every((r) => r.department_id === drMishra.department_id)).toBe(true);
    expect(mishraView.some((r) => r.diagnosis.includes('Essential Hypertension'))).toBe(false);
  });

  it('verifies PostgreSQL Row-Level Security policies directly via non-superuser role', async () => {
    const db = await getPglite();

    await db.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_authenticated') THEN
          CREATE ROLE app_authenticated NOLOGIN;
        END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO app_authenticated;
      GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO app_authenticated;
    `);

    // Simulate Nurse session in PostgreSQL RLS
    await db.exec(`BEGIN; SET LOCAL ROLE app_authenticated;`);
    await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [nurseAnita.id]);

    // Nurse selecting medical_records returns 0 rows due to RLS
    const nurseMrRead = await db.query(`SELECT id FROM public.medical_records`);
    expect(nurseMrRead.rows.length).toBe(0);

    // Nurse attempting INSERT into medical_records fails RLS check
    await expect(
      db.query(
        `INSERT INTO public.medical_records (
           appointment_id, patient_id, doctor_id, department_id,
           diagnosis, doctor_name_snapshot, doctor_reg_snapshot
         ) VALUES (
           '55555555-5555-4555-8555-555555555501',
           '44444444-4444-4444-8444-444444444404',
           $1,
           '11111111-1111-4111-8111-111111111101',
           'Blocked RLS Test', 'Nurse', 'N/A'
         )`,
        [nurseAnita.id]
      )
    ).rejects.toThrow(/row-level security/i);
    await db.exec(`ROLLBACK;`);
  });
});
