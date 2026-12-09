import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number starting with 6-9');

export const abhaIdSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val === '' || val === undefined ? null : val))
  .refine((val) => val === null || /^\d{14}$/.test(val), {
    message: 'ABHA ID must be exactly 14 digits',
  });

export const createPatientSchema = z.object({
  phone: phoneSchema,
  primary_contact_name: z.string().trim().min(2).max(100).optional(),
  full_name: z.string().trim().min(2, 'Patient name is required').max(120),
  age: z.coerce.number().int().min(0).max(130),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  abha_id: abhaIdSchema,
  blood_group: z.string().trim().max(10).optional().nullable(),
  allergies: z.string().trim().max(300).optional().nullable(),
});

export const createOnlineOrderSchema = z.object({
  phone: phoneSchema,
  patient_id: z.string().uuid().optional(),
  new_patient: createPatientSchema.omit({ phone: true }).optional(),
  doctor_id: z.string().uuid(),
  department_id: z.string().uuid(),
  chief_complaint: z.string().trim().min(2, 'Please enter chief complaint').max(500),
  symptom_tags: z.array(z.string().trim().max(50)).max(12).default([]),
  dpdpa_consent: z.literal(true, {
    errorMap: () => ({ message: 'DPDPA 2023 consent is mandatory to store medical records' }),
  }),
  idempotency_key: z.string().trim().min(8).max(128),
});

export const verifyRazorpayPaymentSchema = z.object({
  razorpay_order_id: z.string().min(6),
  razorpay_payment_id: z.string().min(6),
  razorpay_signature: z.string().min(16),
});

export const walkInAppointmentSchema = z.object({
  phone: phoneSchema,
  patient_id: z.string().uuid().optional(),
  new_patient: createPatientSchema.omit({ phone: true }).optional(),
  doctor_id: z.string().uuid(),
  department_id: z.string().uuid(),
  visit_type: z.enum(['WALK_IN', 'FOLLOW_UP']).default('WALK_IN'),
  parent_appointment_id: z.string().uuid().optional().nullable(),
  chief_complaint: z.string().trim().min(2).max(500),
  symptom_tags: z.array(z.string().trim().max(50)).max(12).default([]),
  payment_mode: z.enum(['CASH', 'UPI_COUNTER', 'CARD_COUNTER']),
  dpdpa_consent: z.boolean().default(true),
});

export const vitalsSchema = z.object({
  appointment_id: z.string().uuid(),
  bp_systolic: z.coerce.number().int().min(40).max(300),
  bp_diastolic: z.coerce.number().int().min(20).max(200),
  pulse_bpm: z.coerce.number().int().min(25).max(250),
  temp_f: z.coerce.number().min(85).max(115),
  spo2: z.coerce.number().int().min(40).max(100),
  weight_kg: z.coerce.number().min(0.5).max(350),
  height_cm: z.coerce.number().min(30).max(260).optional().nullable(),
  triage_notes: z.string().trim().max(500).optional().nullable(),
});

export const medicationItemSchema = z.object({
  name: z.string().trim().min(1).max(150),
  form: z.enum(['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream/Gel', 'Drops', 'Inhaler']),
  dosage: z.string().trim().min(1).max(60),
  frequency: z.string().trim().min(1).max(80),
  duration: z.string().trim().min(1).max(60),
  instructions: z.string().trim().max(150).optional(),
});

export const createPrescriptionSchema = z.object({
  appointment_id: z.string().uuid(),
  diagnosis: z.string().trim().min(2, 'Clinical diagnosis is required').max(500),
  illness_tags: z.array(z.string().trim().max(60)).max(15).default([]),
  clinical_notes: z.string().trim().max(2000).optional().nullable(),
  medications: z.array(medicationItemSchema).min(1, 'Add at least one medication or supportive item'),
  lab_tests: z.array(z.string().trim().max(100)).max(20).default([]),
  follow_up_date: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  complete_appointment: z.boolean().default(true),
});

export const queueActionSchema = z.object({
  action: z.enum(['CALL_NEXT', 'CALL_SPECIFIC', 'SKIP', 'HOLD', 'PAUSE', 'RESUME', 'COMPLETE']),
  room_no: z.string().trim().min(1).max(20),
  appointment_id: z.string().uuid().optional(),
  pause_minutes: z.coerce.number().int().min(1).max(120).optional(),
});
