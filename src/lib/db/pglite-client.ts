import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { getTodayIstDateString } from '@/lib/queue-engine';
import { hashPassword } from '@/lib/auth';
import {
  SEED_DEPARTMENTS,
  SEED_FAMILIES,
  SEED_PAST_APPOINTMENTS_AND_RECORDS,
  SEED_PATIENTS,
  SEED_STAFF,
  SEED_TODAY_QUEUE,
} from '@/lib/seed-data';

declare global {
  var __dbhPglitePromise: Promise<PGlite> | undefined;
}

function getDataDirectory(): string {
  if (process.env.PGLITE_DATA_DIR) {
    return process.env.PGLITE_DATA_DIR;
  }
  return path.join(process.cwd(), '.data', 'pglite');
}

async function initPglite(): Promise<PGlite> {
  const dataDir = getDataDirectory();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const db = new PGlite(dataDir);
  await db.waitReady;

  // Provide Supabase-compatible auth.uid() & local credentials table in embedded Postgres
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY,
      email text UNIQUE NOT NULL
    );
    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
  `);

  const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS public.local_auth_credentials (
      profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
      email text UNIQUE NOT NULL,
      password_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  // Auto-seed if empty so standalone local runs and demo credentials work immediately
  const existingDepts = await db.query<{ count: string }>('SELECT count(*)::text AS count FROM public.departments');
  if (Number(existingDepts.rows[0]?.count || '0') === 0) {
    await seedPgliteDatabase(db);
  }

  return db;
}

export async function getPglite(): Promise<PGlite> {
  if (!globalThis.__dbhPglitePromise) {
    globalThis.__dbhPglitePromise = initPglite();
  }
  return globalThis.__dbhPglitePromise;
}

export async function resetAndSeedPglite(): Promise<void> {
  const db = await getPglite();
  await db.exec(`
    TRUNCATE TABLE
      public.payment_transactions,
      public.medical_records,
      public.vitals,
      public.room_queue_state,
      public.appointments,
      public.patients,
      public.family_accounts,
      public.local_auth_credentials,
      public.profiles,
      public.departments,
      auth.users
    CASCADE;
  `);
  await seedPgliteDatabase(db);
}

export async function seedPgliteDatabase(db: PGlite): Promise<void> {
  const today = getTodayIstDateString();

  for (const dept of SEED_DEPARTMENTS) {
    await db.query(
      `INSERT INTO public.departments (id, slug, name_en, name_hi, description_en, description_hi, base_fee, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       ON CONFLICT (id) DO NOTHING`,
      [dept.id, dept.slug, dept.name_en, dept.name_hi, dept.description_en, dept.description_hi, dept.base_fee]
    );
  }

  for (const staff of SEED_STAFF) {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`, [
      staff.id,
      staff.email,
    ]);
    await db.query(
      `INSERT INTO public.profiles (
         id, email, full_name, full_name_hi, role, department_id, room_no,
         qualification, registration_no, consultation_fee, opd_timings, avatar_url, avg_consult_minutes, active
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true)
       ON CONFLICT (id) DO NOTHING`,
      [
        staff.id,
        staff.email,
        staff.full_name,
        staff.full_name_hi,
        staff.role,
        staff.department_id,
        staff.room_no,
        staff.qualification,
        staff.registration_no,
        staff.consultation_fee,
        staff.opd_timings,
        staff.avatar_url,
        staff.avg_consult_minutes,
      ]
    );

    const pwdHash = hashPassword(staff.password);
    await db.query(
      `INSERT INTO public.local_auth_credentials (profile_id, email, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (profile_id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [staff.id, staff.email.toLowerCase(), pwdHash]
    );

    if (staff.role === 'DOCTOR' && staff.room_no && staff.department_id) {
      await db.query(
        `INSERT INTO public.room_queue_state (
           room_no, doctor_id, department_id, current_serving_token, rolling_avg_minutes
         ) VALUES ($1, $2, $3, 0, $4)
         ON CONFLICT (room_no) DO NOTHING`,
        [staff.room_no, staff.id, staff.department_id, staff.avg_consult_minutes]
      );
    }
  }

  for (const fam of SEED_FAMILIES) {
    await db.query(
      `INSERT INTO public.family_accounts (id, phone, primary_contact_name, address)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [fam.id, fam.phone, fam.primary_contact_name, fam.address]
    );
  }

  for (const pat of SEED_PATIENTS) {
    await db.query(
      `INSERT INTO public.patients (id, family_account_id, uhid, abha_id, full_name, age, gender, blood_group, allergies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [
        pat.id,
        pat.family_account_id,
        pat.uhid,
        pat.abha_id,
        pat.full_name,
        pat.age,
        pat.gender,
        pat.blood_group,
        pat.allergies,
      ]
    );
  }

  // Historical completed appointments + medical_records for FTS search verification
  for (let idx = 0; idx < SEED_PAST_APPOINTMENTS_AND_RECORDS.length; idx++) {
    const rec = SEED_PAST_APPOINTMENTS_AND_RECORDS[idx];
    const pastDate = new Date(Date.now() - rec.days_ago * 86_400_000).toISOString().slice(0, 10);
    const doc = SEED_STAFF.find((s) => s.id === rec.doctor_id)!;
    await db.query(
      `INSERT INTO public.appointments (
         id, reference_no, patient_id, doctor_id, department_id, room_no,
         appointment_date, token_number, visit_type, chief_complaint, symptom_tags,
         status, fee_amount, payment_mode, payment_status, dpdpa_consent, dpdpa_consent_at,
         eta_minutes, completed_at, consult_duration_seconds
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ONLINE',$9,$10,'COMPLETED',$11,'RAZORPAY','PAID',true,now(),0,$12,480)
       ON CONFLICT (id) DO NOTHING`,
      [
        rec.appointment_id,
        `DBH-HIST-${idx + 101}`,
        rec.patient_id,
        rec.doctor_id,
        rec.department_id,
        doc.room_no || '101',
        pastDate,
        idx + 1,
        rec.chief_complaint,
        rec.illness_tags,
        doc.consultation_fee,
        new Date(Date.now() - rec.days_ago * 86_400_000).toISOString(),
      ]
    );

    await db.query(
      `INSERT INTO public.medical_records (
         id, appointment_id, patient_id, doctor_id, department_id,
         diagnosis, illness_tags, clinical_notes, medications, lab_tests,
         doctor_name_snapshot, doctor_reg_snapshot, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13)
       ON CONFLICT (id) DO NOTHING`,
      [
        rec.id,
        rec.appointment_id,
        rec.patient_id,
        rec.doctor_id,
        rec.department_id,
        rec.diagnosis,
        rec.illness_tags,
        rec.clinical_notes,
        JSON.stringify(rec.medications),
        rec.lab_tests,
        doc.full_name,
        doc.registration_no || 'BMC-REG',
        new Date(Date.now() - rec.days_ago * 86_400_000).toISOString(),
      ]
    );
  }

  // Today's active OPD queue
  for (const item of SEED_TODAY_QUEUE) {
    const completedAt =
      item.status === 'COMPLETED'
        ? new Date(Date.now() - (10 - item.token_number) * 8 * 60_000).toISOString()
        : null;
    const calledAt =
      item.status === 'IN_CONSULT' || item.status === 'COMPLETED'
        ? new Date(Date.now() - 12 * 60_000).toISOString()
        : null;

    await db.query(
      `INSERT INTO public.appointments (
         id, reference_no, patient_id, doctor_id, department_id, room_no,
         appointment_date, token_number, visit_type, chief_complaint, symptom_tags,
         status, fee_amount, payment_mode, payment_status, dpdpa_consent, dpdpa_consent_at,
         eta_minutes, called_at, consult_started_at, completed_at, consult_duration_seconds
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,now(),$16,$17,$17,$18,$19)
       ON CONFLICT (id) DO NOTHING`,
      [
        item.id,
        item.reference_no,
        item.patient_id,
        item.doctor_id,
        item.department_id,
        item.room_no,
        today,
        item.token_number,
        item.visit_type,
        item.chief_complaint,
        item.symptom_tags,
        item.status,
        item.fee_amount,
        item.payment_mode,
        item.payment_status,
        item.status === 'COMPLETED' || item.status === 'IN_CONSULT' ? 0 : (item.token_number - 4) * 8,
        calledAt,
        completedAt,
        item.consult_duration_seconds,
      ]
    );

    if (item.with_vitals) {
      await db.query(
        `INSERT INTO public.vitals (
           appointment_id, patient_id, recorded_by, bp_systolic, bp_diastolic,
           pulse_bpm, temp_f, spo2, weight_kg, height_cm, triage_notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (appointment_id) DO NOTHING`,
        [
          item.id,
          item.patient_id,
          '22222222-2222-4222-8222-222222222205',
          item.with_vitals.bp_systolic,
          item.with_vitals.bp_diastolic,
          item.with_vitals.pulse_bpm,
          item.with_vitals.temp_f,
          item.with_vitals.spo2,
          item.with_vitals.weight_kg,
          item.with_vitals.height_cm,
          item.with_vitals.triage_notes,
        ]
      );
    }
  }

  // Room 101 serving token 4 with rolling avg 8.0 min
  await db.query(
    `UPDATE public.room_queue_state
        SET current_serving_token = 4,
            current_appointment_id = '55555555-5555-4555-8555-555555555504',
            rolling_avg_minutes = 8.0
      WHERE room_no = '101'`
  );
}
