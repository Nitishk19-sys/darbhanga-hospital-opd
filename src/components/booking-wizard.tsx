'use client';

import React, { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Phone,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { useLanguage } from '@/components/providers/language-provider';
import { DigitalPurjaCard } from '@/components/digital-purja-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { PublicDoctorSummary } from '@/lib/db/repository-types';
import { QUICK_SYMPTOM_CHIPS } from '@/lib/hospital-config';
import type { AppointmentDetailed, Department, GenderType } from '@/types/hospital';

interface BookingWizardProps {
  departments: Department[];
  doctors: PublicDoctorSummary[];
  selectedDoctorId: string;
  onSelectDoctorId: (id: string) => void;
}

interface LookupPatient {
  id: string;
  full_name: string;
  age: number;
  gender: GenderType;
  uhid: string;
  abha_id: string | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BookingWizard({
  departments,
  doctors,
  selectedDoctorId,
  onSelectDoctorId,
}: BookingWizardProps) {
  const { locale, t } = useLanguage();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phone, setPhone] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [familyPatients, setFamilyPatients] = useState<LookupPatient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [addingNewMember, setAddingNewMember] = useState(true);

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('32');
  const [gender, setGender] = useState<GenderType>('MALE');
  const [abhaId, setAbhaId] = useState('');

  const [selectedDeptId, setSelectedDeptId] = useState<string>(departments[0]?.id || '');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [symptomTags, setSymptomTags] = useState<string[]>([]);
  const [dpdpaConsent, setDpdpaConsent] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `ord_${crypto.randomUUID()}`
      : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sandboxOrder, setSandboxOrder] = useState<{
    order_id: string;
    amount_paise: number;
    doctor_name: string;
    patient_name: string;
  } | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<AppointmentDetailed | null>(null);

  const filteredDoctors = useMemo(() => {
    const selectedDept = departments.find((d) => d.id === selectedDeptId);
    if (!selectedDept) return doctors;
    const direct = doctors.filter((d) => d.department_id === selectedDept.id);
    if (direct.length > 0) return direct;
    // Pediatrics shares Dr. Mishra (General Medicine & Pediatrics DCH) in Room 104
    if (selectedDept.slug === 'pediatrics') {
      return doctors.filter((d) => d.department_slug === 'general-medicine');
    }
    return doctors;
  }, [departments, doctors, selectedDeptId]);

  const activeDoctor = useMemo(
    () =>
      doctors.find((d) => d.id === selectedDoctorId) ||
      filteredDoctors[0] ||
      doctors[0],
    [doctors, filteredDoctors, selectedDoctorId]
  );

  const handleLookupPhone = async () => {
    setError(null);
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch(`/api/public/family?phone=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to verify mobile number');
      }
      setPhone(cleaned);
      setPhoneVerified(true);
      setFamilyPatients(data.patients || []);
      if (data.patients?.length > 0) {
        setSelectedPatientId(data.patients[0].id);
        setAddingNewMember(false);
      } else {
        setSelectedPatientId('');
        setAddingNewMember(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify phone');
    } finally {
      setLookupLoading(false);
    }
  };

  const toggleSymptomTag = (tag: string) => {
    setSymptomTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
    if (!chiefComplaint.toLowerCase().includes(tag.toLowerCase())) {
      setChiefComplaint((prev) => (prev.trim() ? `${prev.trim()}, ${tag}` : tag));
    }
  };

  const handleProceedToStep2 = () => {
    setError(null);
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (addingNewMember) {
      if (fullName.trim().length < 2) {
        setError('Patient full name is required.');
        return;
      }
      const parsedAge = Number(age);
      if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 130) {
        setError('Enter a valid age between 0 and 130.');
        return;
      }
      if (abhaId.trim() && !/^\d{14}$/.test(abhaId.trim())) {
        setError('ABHA ID must be exactly 14 digits (or leave empty).');
        return;
      }
    } else if (!selectedPatientId) {
      setError('Select a family member or add a new patient.');
      return;
    }
    setStep(2);
  };

  const finalizePaymentVerification = async (payload: RazorpaySuccessResponse) => {
    const verifyRes = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok) {
      throw new Error(verifyData.error || 'Payment signature verification failed');
    }
    setSandboxOrder(null);
    setConfirmedAppointment(verifyData.appointment);
    setStep(3);
    confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
  };

  const handleCreateOrderAndPay = async () => {
    setError(null);
    if (!activeDoctor) {
      setError('Please select a specialist doctor.');
      return;
    }
    if (chiefComplaint.trim().length < 2) {
      setError('Please enter your chief complaint or select a symptom chip.');
      return;
    }
    if (!dpdpaConsent) {
      setError('DPDPA 2023 explicit patient consent is mandatory before booking.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanedPhone = phone.replace(/\D/g, '');
      const bodyPayload = {
        phone: cleanedPhone,
        ...(addingNewMember
          ? {
              new_patient: {
                full_name: fullName.trim(),
                age: Number(age),
                gender,
                abha_id: abhaId.trim() || null,
              },
            }
          : { patient_id: selectedPatientId }),
        doctor_id: activeDoctor.id,
        department_id: selectedDeptId || activeDoctor.department_id,
        chief_complaint: chiefComplaint.trim(),
        symptom_tags: symptomTags,
        dpdpa_consent: true,
        idempotency_key: idempotencyKey,
      };

      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initiate OPD payment order');
      }

      if (data.already_paid && data.appointment) {
        setConfirmedAppointment(data.appointment);
        setStep(3);
        return;
      }

      const order = data.order;
      if (order.is_test_simulator_mode) {
        setSandboxOrder({
          order_id: order.order_id,
          amount_paise: order.amount_paise,
          doctor_name: order.doctor_name,
          patient_name: order.patient_name,
        });
        setStep(3);
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const rzp = new window.Razorpay({
        key: order.key_id,
        amount: order.amount_paise,
        currency: 'INR',
        name: 'Darbhanga Multi-Speciality Hospital',
        description: `OPD Token - ${order.doctor_name}`,
        order_id: order.order_id,
        prefill: {
          name: order.patient_name,
          contact: cleanedPhone,
        },
        theme: { color: '#0F766E' },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            setSubmitting(true);
            await finalizePaymentVerification(response);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment verification failed');
          } finally {
            setSubmitting(false);
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteSandboxRazorpayPayment = async () => {
    if (!sandboxOrder) return;
    setError(null);
    setSubmitting(true);
    try {
      const simRes = await fetch('/api/payments/test-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ razorpay_order_id: sandboxOrder.order_id }),
      });
      const simData = await simRes.json();
      if (!simRes.ok) {
        throw new Error(simData.error || 'Test checkout signing failed');
      }
      await finalizePaymentVerification(simData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAnother = () => {
    setConfirmedAppointment(null);
    setSandboxOrder(null);
    setChiefComplaint('');
    setSymptomTags([]);
    setDpdpaConsent(false);
    setIdempotencyKey(`ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    setStep(1);
  };

  return (
    <Card id="book-opd" className="border-2 border-teal-200/80 bg-white shadow-lg">
      <CardHeader className="border-b bg-gradient-to-r from-teal-50 via-white to-emerald-50/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xl text-teal-950 sm:text-2xl">{t.bookingTitle}</CardTitle>
            <CardDescription className="mt-1">{t.bookingSubtitle}</CardDescription>
          </div>
          <Badge variant="success" className="px-3 py-1">
            ABDM & DPDPA 2023 Compliant
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 text-xs font-semibold sm:grid-cols-3 sm:text-sm">
          {[
            { id: 1, label: t.step1Title },
            { id: 2, label: t.step2Title },
            { id: 3, label: t.step3Title },
          ].map((s) => (
            <div
              key={s.id}
              className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                step === s.id
                  ? 'border-teal-600 bg-teal-700 text-white'
                  : step > s.id
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="booking-phone">{t.phoneLabel}</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="booking-phone"
                    data-testid="booking-phone-input"
                    type="tel"
                    maxLength={10}
                    placeholder={t.phonePlaceholder}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setPhoneVerified(false);
                    }}
                    className="pl-9"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleLookupPhone}
                  disabled={lookupLoading}
                  data-testid="verify-phone-btn"
                >
                  {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                  {t.lookupFamilyBtn}
                </Button>
              </div>
              {phoneVerified && (
                <p className="text-xs font-medium text-emerald-700">
                  {familyPatients.length > 0
                    ? `Found ${familyPatients.length} registered family member(s) for +91 ${phone}.`
                    : `New family mobile +91 ${phone} — please enter patient details below.`}
                </p>
              )}
            </div>

            {familyPatients.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t.selectPatientLabel}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAddingNewMember((v) => !v)}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {addingNewMember ? 'Select Existing Member' : t.addNewMemberBtn}
                  </Button>
                </div>

                {!addingNewMember && (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {familyPatients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPatientId(p.id)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          selectedPatientId === p.id
                            ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-500/20'
                            : 'border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">{p.full_name}</span>
                          <Badge variant="outline">
                            {p.age}Y / {p.gender[0]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">UHID: {p.uhid}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(addingNewMember || familyPatients.length === 0) && (
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="patient-name">{t.fullNameLabel}</Label>
                  <Input
                    id="patient-name"
                    data-testid="booking-patient-name"
                    placeholder="e.g., Ramesh Kumar Jha"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="patient-age">{t.ageLabel}</Label>
                  <Input
                    id="patient-age"
                    data-testid="booking-patient-age"
                    type="number"
                    min={0}
                    max={130}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="patient-gender">{t.genderLabel}</Label>
                  <select
                    id="patient-gender"
                    data-testid="booking-patient-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="MALE">Male / पुरुष</option>
                    <option value="FEMALE">Female / महिला</option>
                    <option value="OTHER">Other / अन्य</option>
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="patient-abha">{t.abhaLabel}</Label>
                  <Input
                    id="patient-abha"
                    data-testid="booking-patient-abha"
                    maxLength={14}
                    placeholder="14 digits (e.g., 91223344556677)"
                    value={abhaId}
                    onChange={(e) => setAbhaId(e.target.value.replace(/\D/g, '').slice(0, 14))}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="button" size="lg" onClick={handleProceedToStep2} data-testid="step1-next-btn">
                Continue to Doctor & Symptoms
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dept-select">{t.selectDeptLabel}</Label>
                <select
                  id="dept-select"
                  data-testid="booking-dept-select"
                  value={selectedDeptId}
                  onChange={(e) => {
                    const deptId = e.target.value;
                    setSelectedDeptId(deptId);
                    const dept = departments.find((d) => d.id === deptId);
                    const match =
                      doctors.find((d) => d.department_id === deptId) ||
                      (dept?.slug === 'pediatrics'
                        ? doctors.find((d) => d.department_slug === 'general-medicine')
                        : undefined);
                    if (match) onSelectDoctorId(match.id);
                  }}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {locale === 'hi' ? `${d.name_hi} (${d.name_en})` : `${d.name_en} — ₹${d.base_fee}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doctor-select">{t.selectDoctorLabel}</Label>
                <select
                  id="doctor-select"
                  data-testid="booking-doctor-select"
                  value={activeDoctor?.id || ''}
                  onChange={(e) => onSelectDoctorId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  {filteredDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.full_name} (Room {doc.room_no}) — ₹{doc.consultation_fee}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeDoctor && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-sm">
                <div className="flex items-center gap-2.5">
                  <Stethoscope className="h-5 w-5 text-teal-700" />
                  <div>
                    <p className="font-bold text-teal-950">{activeDoctor.full_name}</p>
                    <p className="text-xs text-slate-600">
                      Room {activeDoctor.room_no} • {activeDoctor.opd_timings} • Serving Token #
                      {activeDoctor.current_serving_token}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">{t.consultFee}</p>
                  <p className="text-lg font-extrabold text-teal-900">₹{activeDoctor.consultation_fee}</p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t.quickSymptomsLabel}</Label>
              <div className="flex flex-wrap gap-2">
                {QUICK_SYMPTOM_CHIPS.map((chip) => {
                  const selected = symptomTags.includes(chip.tag);
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => toggleSymptomTag(chip.tag)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                        selected
                          ? 'border-teal-600 bg-teal-700 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                      }`}
                    >
                      {locale === 'hi' ? chip.labelHi : chip.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chief-complaint">{t.complaintLabel}</Label>
              <Textarea
                id="chief-complaint"
                data-testid="booking-complaint-input"
                placeholder={t.complaintPlaceholder}
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
              />
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <Checkbox
                id="dpdpa-consent"
                data-testid="dpdpa-consent-checkbox"
                checked={dpdpaConsent}
                onCheckedChange={(checked) => setDpdpaConsent(checked === true)}
                className="mt-0.5"
              />
              <label htmlFor="dpdpa-consent" className="cursor-pointer text-xs leading-relaxed text-slate-700">
                <span className="mb-0.5 flex items-center gap-1 font-bold text-emerald-900">
                  <ShieldCheck className="h-3.5 w-3.5" /> DPDPA 2023 Explicit Consent (अनिवार्य सहमति)
                </span>
                {t.dpdpaConsentText}
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={handleCreateOrderAndPay}
                disabled={submitting}
                data-testid="pay-and-book-btn"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                {t.payAndBookBtn} (₹{activeDoctor?.consultation_fee || 400})
              </Button>
            </div>
          </div>
        )}

        {step === 3 && sandboxOrder && !confirmedAppointment && (
          <div className="mx-auto max-w-md space-y-4 rounded-2xl border-2 border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <Badge variant="outline" className="border-indigo-300 bg-white text-indigo-800">
                  Razorpay Checkout (UPI / Cards / Netbanking)
                </Badge>
                <h4 className="mt-2 text-lg font-bold text-slate-900">
                  Darbhanga Multi-Speciality Hospital
                </h4>
                <p className="text-xs text-slate-600">
                  Order: <span className="font-mono">{sandboxOrder.order_id}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Payable</p>
                <p className="text-2xl font-black text-indigo-900">
                  ₹{Math.round(sandboxOrder.amount_paise / 100)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3 text-xs text-slate-700 space-y-1">
              <p>
                <strong>Patient:</strong> {sandboxOrder.patient_name}
              </p>
              <p>
                <strong>Doctor:</strong> {sandboxOrder.doctor_name}
              </p>
              <p className="text-slate-500">
                Payment uses server-side HMAC-SHA256 verification and idempotent token assignment.
              </p>
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full bg-indigo-700 hover:bg-indigo-800"
              onClick={handleCompleteSandboxRazorpayPayment}
              disabled={submitting}
              data-testid="razorpay-confirm-btn"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Complete UPI / Card Payment & Verify Signature
            </Button>
          </div>
        )}

        {step === 3 && confirmedAppointment && (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              <Sparkles className="h-4 w-4 text-emerald-700" />
              OPD Purja Confirmed! Token #{confirmedAppointment.token_number} issued cleanly.
            </div>

            <DigitalPurjaCard appointment={confirmedAppointment} />

            <div className="flex justify-center pt-2">
              <Button type="button" variant="outline" size="sm" onClick={handleBookAnother}>
                Book Another Family Member
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
