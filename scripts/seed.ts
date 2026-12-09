import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseBackendActive } from '@/lib/auth';
import { resetAndSeedPglite } from '@/lib/db/pglite-client';
import { getTodayIstDateString } from '@/lib/queue-engine';
import {
  SEED_DEPARTMENTS,
  SEED_FAMILIES,
  SEED_PAST_APPOINTMENTS_AND_RECORDS,
  SEED_PATIENTS,
  SEED_STAFF,
  SEED_TODAY_QUEUE,
} from '@/lib/seed-data';

function loadLocalEnvFiles() {
  for (const fileName of ['.env.local', '.env']) {
    const fullPath = path.join(process.cwd(), fileName);
    if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
      try {
        process.loadEnvFile(fullPath);
      } catch {
        // Ignore parse issues on optional local env file
      }
    }
  }
}

loadLocalEnvFiles();

async function seedSupabaseCloud(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const today = getTodayIstDateString();

  console.log('[Seed] Seeding departments...');
  for (const dept of SEED_DEPARTMENTS) {
    const { error } = await supabase.from('departments').upsert(dept, { onConflict: 'id' });
    if (error) throw error;
  }

  console.log('[Seed] Creating Auth users & staff profiles...');
  for (const staff of SEED_STAFF) {
    const { data: usersPage } = await supabase.auth.admin.listUsers({ perPage: 200 });
    const existing = usersPage?.users.find((u) => u.email?.toLowerCase() === staff.email.toLowerCase());

    let userId = existing?.id || staff.id;
    if (!existing) {
      const { data: createdUser, error: userErr } = await supabase.auth.admin.createUser({
        id: staff.id,
        email: staff.email,
        password: staff.password,
        email_confirm: true,
        user_metadata: { full_name: staff.full_name, role: staff.role },
      });
      if (userErr) throw userErr;
      userId = createdUser.user.id;
    }

    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: userId,
        email: staff.email,
        full_name: staff.full_name,
        full_name_hi: staff.full_name_hi,
        role: staff.role,
        department_id: staff.department_id,
        room_no: staff.room_no,
        qualification: staff.qualification,
        registration_no: staff.registration_no,
        consultation_fee: staff.consultation_fee,
        opd_timings: staff.opd_timings,
        avatar_url: staff.avatar_url,
        avg_consult_minutes: staff.avg_consult_minutes,
        active: true,
      },
      { onConflict: 'id' }
    );
    if (profErr) throw profErr;

    if (staff.role === 'DOCTOR' && staff.room_no && staff.department_id) {
      const { error: rsErr } = await supabase.from('room_queue_state').upsert(
        {
          room_no: staff.room_no,
          doctor_id: userId,
          department_id: staff.department_id,
          current_serving_token: staff.room_no === '101' ? 4 : 0,
          rolling_avg_minutes: staff.avg_consult_minutes,
        },
        { onConflict: 'room_no' }
      );
      if (rsErr) throw rsErr;
    }
  }

  console.log('[Seed] Seeding family accounts & patients...');
  for (const fam of SEED_FAMILIES) {
    const { error } = await supabase.from('family_accounts').upsert(fam, { onConflict: 'id' });
    if (error) throw error;
  }
  for (const pat of SEED_PATIENTS) {
    const { error } = await supabase.from('patients').upsert(pat, { onConflict: 'id' });
    if (error) throw error;
  }

  console.log('[Seed] Seeding historical medical records...');
  for (let idx = 0; idx < SEED_PAST_APPOINTMENTS_AND_RECORDS.length; idx++) {
    const rec = SEED_PAST_APPOINTMENTS_AND_RECORDS[idx];
    const doc = SEED_STAFF.find((s) => s.id === rec.doctor_id)!;
    const pastIso = new Date(Date.now() - rec.days_ago * 86_400_000).toISOString();
    const { error: pastApptErr } = await supabase.from('appointments').upsert(
      {
        id: rec.appointment_id,
        reference_no: `DBH-HIST-${idx + 101}`,
        patient_id: rec.patient_id,
        doctor_id: rec.doctor_id,
        department_id: rec.department_id,
        room_no: doc.room_no || '101',
        appointment_date: pastIso.slice(0, 10),
        token_number: idx + 1,
        visit_type: 'ONLINE',
        chief_complaint: rec.chief_complaint,
        symptom_tags: rec.illness_tags,
        status: 'COMPLETED',
        fee_amount: doc.consultation_fee,
        payment_mode: 'RAZORPAY',
        payment_status: 'PAID',
        dpdpa_consent: true,
        dpdpa_consent_at: pastIso,
        eta_minutes: 0,
        completed_at: pastIso,
        consult_duration_seconds: 480,
      },
      { onConflict: 'id' }
    );
    if (pastApptErr) throw pastApptErr;

    const { error: pastMrErr } = await supabase.from('medical_records').upsert(
      {
        id: rec.id,
        appointment_id: rec.appointment_id,
        patient_id: rec.patient_id,
        doctor_id: rec.doctor_id,
        department_id: rec.department_id,
        diagnosis: rec.diagnosis,
        illness_tags: rec.illness_tags,
        clinical_notes: rec.clinical_notes,
        medications: rec.medications,
        lab_tests: rec.lab_tests,
        doctor_name_snapshot: doc.full_name,
        doctor_reg_snapshot: doc.registration_no || 'BMC-REG',
        created_at: pastIso,
      },
      { onConflict: 'id' }
    );
    if (pastMrErr) throw pastMrErr;
  }

  console.log('[Seed] Seeding today active OPD queue & triage vitals...');
  for (const item of SEED_TODAY_QUEUE) {
    const { error: todayApptErr } = await supabase.from('appointments').upsert(
      {
        id: item.id,
        reference_no: item.reference_no,
        patient_id: item.patient_id,
        doctor_id: item.doctor_id,
        department_id: item.department_id,
        room_no: item.room_no,
        appointment_date: today,
        token_number: item.token_number,
        visit_type: item.visit_type,
        chief_complaint: item.chief_complaint,
        symptom_tags: item.symptom_tags,
        status: item.status,
        fee_amount: item.fee_amount,
        payment_mode: item.payment_mode,
        payment_status: item.payment_status,
        dpdpa_consent: true,
        dpdpa_consent_at: new Date().toISOString(),
        eta_minutes: item.status === 'COMPLETED' || item.status === 'IN_CONSULT' ? 0 : (item.token_number - 4) * 8,
        consult_duration_seconds: item.consult_duration_seconds,
      },
      { onConflict: 'id' }
    );
    if (todayApptErr) throw todayApptErr;

    if (item.with_vitals) {
      const { error: vitalsErr } = await supabase.from('vitals').upsert(
        {
          appointment_id: item.id,
          patient_id: item.patient_id,
          recorded_by: '22222222-2222-4222-8222-222222222205',
          ...item.with_vitals,
        },
        { onConflict: 'appointment_id' }
      );
      if (vitalsErr) throw vitalsErr;
    }
  }

  const { error: roomLinkErr } = await supabase
    .from('room_queue_state')
    .update({
      current_serving_token: 4,
      current_appointment_id: '55555555-5555-4555-8555-555555555504',
      rolling_avg_minutes: 8.0,
    })
    .eq('room_no', '101');
  if (roomLinkErr) throw roomLinkErr;
}

async function main() {
  if (isSupabaseBackendActive()) {
    console.log('[Seed] Supabase cloud configuration detected. Seeding Supabase PostgreSQL...');
    await seedSupabaseCloud();
  } else {
    console.log('[Seed] Standalone local PostgreSQL (PGlite) mode. Resetting & seeding...');
    await resetAndSeedPglite();
  }
  console.log('[Seed] Completed successfully for Darbhanga Multi-Speciality Hospital!');
  process.exit(0);
}

main().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
