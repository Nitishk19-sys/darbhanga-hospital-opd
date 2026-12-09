'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  ClipboardPlus,
  History,
  Loader2,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react';
import { DigitalPurjaCard } from '@/components/digital-purja-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { FamilyLookupResult, PublicDoctorSummary } from '@/lib/db/repository-types';
import { QUICK_SYMPTOM_CHIPS } from '@/lib/hospital-config';
import type { AppointmentDetailed, Department, GenderType, PaymentMode } from '@/types/hospital';

interface DeskPortalClientProps {
  departments: Department[];
  doctors: PublicDoctorSummary[];
}

export function DeskPortalClient({ departments, doctors }: DeskPortalClientProps) {
  const phoneInputRef = useRef<HTMLInputElement>(null);

  const [phone, setPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [familyData, setFamilyData] = useState<FamilyLookupResult | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [addingNew, setAddingNew] = useState(true);

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('35');
  const [gender, setGender] = useState<GenderType>('MALE');
  const [abhaId, setAbhaId] = useState('');

  const [selectedDeptId, setSelectedDeptId] = useState<string>(departments[0]?.id || '');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || '');
  const [visitType, setVisitType] = useState<'WALK_IN' | 'FOLLOW_UP'>('WALK_IN');
  const [parentApptId, setParentApptId] = useState<string>('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [symptomTags, setSymptomTags] = useState<string[]>([]);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI_COUNTER' | 'CARD_COUNTER'>('CASH');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedPurja, setIssuedPurja] = useState<AppointmentDetailed | null>(null);

  const handlePhoneLookup = async () => {
    setError(null);
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch(`/api/portal/desk?phone=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed');
      setFamilyData(data);
      if (data.patients?.length > 0) {
        setSelectedPatientId(data.patients[0].id);
        setAddingNew(false);
      } else {
        setSelectedPatientId('');
        setAddingNew(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup error');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSelectPreviousVisit = (visit: NonNullable<FamilyLookupResult['recent_visits']>[number]) => {
    setVisitType('FOLLOW_UP');
    setParentApptId(visit.appointment_id);
    setSelectedPatientId(visit.patient_id);
    setAddingNew(false);
    setSelectedDoctorId(visit.doctor_id);
    const doc = doctors.find((d) => d.id === visit.doctor_id);
    if (doc?.department_id) setSelectedDeptId(doc.department_id);
    setChiefComplaint(`Follow-up: ${visit.chief_complaint}`);
    setSymptomTags(visit.illness_tags || []);
  };

  const handleIssueWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Enter valid 10-digit phone number.');
      return;
    }
    if (addingNew && fullName.trim().length < 2) {
      setError('Patient full name is required.');
      return;
    }
    if (!addingNew && !selectedPatientId) {
      setError('Select an existing patient or enter new member details.');
      return;
    }
    if (chiefComplaint.trim().length < 2) {
      setError('Enter chief complaint.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        phone: cleaned,
        ...(addingNew
          ? {
              new_patient: {
                full_name: fullName.trim(),
                age: Number(age),
                gender,
                abha_id: abhaId.trim() || null,
              },
            }
          : { patient_id: selectedPatientId }),
        doctor_id: selectedDoctorId,
        department_id: selectedDeptId,
        visit_type: visitType,
        parent_appointment_id: parentApptId || null,
        chief_complaint: chiefComplaint.trim(),
        symptom_tags: symptomTags,
        payment_mode: paymentMode,
        dpdpa_consent: true,
      };

      const res = await fetch('/api/portal/desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register walk-in token');
      setIssuedPurja(data.appointment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Walk-in submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetNextPatient = () => {
    setIssuedPurja(null);
    setPhone('');
    setFamilyData(null);
    setFullName('');
    setAge('35');
    setAbhaId('');
    setChiefComplaint('');
    setSymptomTags([]);
    setVisitType('WALK_IN');
    setParentApptId('');
    setAddingNew(true);
    phoneInputRef.current?.focus();
  };

  const activeDoc = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Fast Keyboard-First Entry Counter */}
      <Card className="no-print lg:col-span-7">
        <CardHeader className="border-b bg-teal-50/70">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-teal-950">
                <ClipboardPlus className="h-5 w-5 text-teal-700" />
                Reception Walk-In & Counter Cash Desk
              </CardTitle>
              <CardDescription>
                Sub-60s rapid registration • Unified online + counter token sequence
              </CardDescription>
            </div>
            <Badge variant="success">80mm Print Ready</Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleIssueWalkIn} className="space-y-4">
            {/* Step A: Phone Lookup */}
            <div className="space-y-1.5">
              <Label htmlFor="desk-phone">1. Patient Mobile Number (Press Verify / Enter)</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    ref={phoneInputRef}
                    id="desk-phone"
                    data-testid="desk-phone-input"
                    autoFocus
                    maxLength={10}
                    placeholder="10-digit mobile (e.g., 9835011223)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && phone.length === 10) {
                        e.preventDefault();
                        void handlePhoneLookup();
                      }
                    }}
                    className="pl-9 font-mono text-base"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handlePhoneLookup()}
                  disabled={lookupLoading}
                  data-testid="desk-lookup-btn"
                >
                  {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Lookup Family
                </Button>
              </div>
            </div>

            {/* Existing Family & Previous Visit Matcher */}
            {familyData && familyData.patients.length > 0 && (
              <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-teal-900">
                    Registered Family Members ({familyData.patients.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAddingNew((v) => !v)}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {addingNew ? 'Pick Existing' : '+ Add New Member'}
                  </Button>
                </div>

                {!addingNew && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {familyData.patients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPatientId(p.id)}
                        className={`rounded-lg border p-2.5 text-left text-xs ${
                          selectedPatientId === p.id
                            ? 'border-teal-600 bg-white ring-2 ring-teal-500/20'
                            : 'border-slate-200 bg-white/70'
                        }`}
                      >
                        <p className="font-bold text-slate-900">{p.full_name}</p>
                        <p className="text-slate-600">
                          {p.age}Y / {p.gender} • {p.uhid}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {familyData.recent_visits && familyData.recent_visits.length > 0 && (
                  <div className="space-y-1.5 border-t border-teal-200/70 pt-2">
                    <p className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                      <History className="h-3.5 w-3.5 text-teal-700" />
                      Link as Follow-up to Previous Visit (1-Click):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {familyData.recent_visits.slice(0, 4).map((v) => (
                        <button
                          key={v.appointment_id}
                          type="button"
                          onClick={() => handleSelectPreviousVisit(v)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            parentApptId === v.appointment_id
                              ? 'border-teal-600 bg-teal-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                          }`}
                        >
                          {v.appointment_date}: {v.chief_complaint.slice(0, 28)} ({v.doctor_name.split(' ').slice(-1)[0]})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* New Member Entry */}
            {addingNew && (
              <div className="grid gap-3 rounded-xl border bg-slate-50 p-3.5 sm:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="desk-name">Patient Name</Label>
                  <Input
                    id="desk-name"
                    data-testid="desk-name-input"
                    placeholder="Full Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="desk-age">Age</Label>
                  <Input
                    id="desk-age"
                    data-testid="desk-age-input"
                    type="number"
                    min={0}
                    max={130}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="desk-gender">Gender</Label>
                  <select
                    id="desk-gender"
                    data-testid="desk-gender-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-4">
                  <Label htmlFor="desk-abha">14-Digit ABHA ID (Optional)</Label>
                  <Input
                    id="desk-abha"
                    maxLength={14}
                    placeholder="Optional 14-digit ABDM ABHA number"
                    value={abhaId}
                    onChange={(e) => setAbhaId(e.target.value.replace(/\D/g, '').slice(0, 14))}
                  />
                </div>
              </div>
            )}

            {/* Doctor & Visit Selection */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="desk-doctor">2. OPD Specialist & Room</Label>
                <select
                  id="desk-doctor"
                  data-testid="desk-doctor-select"
                  value={selectedDoctorId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedDoctorId(id);
                    const doc = doctors.find((d) => d.id === id);
                    if (doc?.department_id) setSelectedDeptId(doc.department_id);
                  }}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  {doctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      Rm {doc.room_no} — {doc.full_name} (₹{doc.consultation_fee})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="desk-department">Department</Label>
                <select
                  id="desk-department"
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name_en} ({d.name_hi})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Quick Symptom Tags</Label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SYMPTOM_CHIPS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSymptomTags((p) => (p.includes(c.tag) ? p : [...p, c.tag]));
                      setChiefComplaint((prev) => (prev ? `${prev}, ${c.tag}` : c.tag));
                    }}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium hover:border-teal-500"
                  >
                    + {c.labelEn}
                  </button>
                ))}
              </div>
              <Textarea
                id="desk-complaint"
                data-testid="desk-complaint-input"
                placeholder="Chief complaint / symptoms..."
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
              />
            </div>

            {/* Cash / Counter Payment */}
            <div className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>3. Counter Payment Mode</Label>
                <div className="flex gap-2">
                  {(['CASH', 'UPI_COUNTER', 'CARD_COUNTER'] as const satisfies PaymentMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMode(m)}
                      className={`flex-1 rounded-lg border px-2 py-2 text-xs font-bold ${
                        paymentMode === m
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {m.replace('_COUNTER', '')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white px-4 py-2 border">
                <span className="text-xs font-semibold text-slate-600">OPD Fee Collected</span>
                <span className="text-2xl font-black text-teal-900">
                  ₹{activeDoc?.consultation_fee || 400}
                </span>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting}
              data-testid="desk-submit-btn"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
              Collect Fee & Issue Unified Token + 80mm Purja
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Right: 80mm Thermal Purja Print Preview */}
      <div className="lg:col-span-5">
        {issuedPurja ? (
          <div className="space-y-4">
            <div className="no-print flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Token #{issuedPurja.token_number} Generated!
              </span>
              <Button type="button" size="sm" variant="outline" onClick={handleResetNextPatient}>
                Next Walk-In Patient
              </Button>
            </div>
            <DigitalPurjaCard appointment={issuedPurja} thermalMode />
          </div>
        ) : (
          <Card className="no-print border-dashed border-2 border-slate-300 bg-white/70">
            <CardContent className="flex min-h-[380px] flex-col items-center justify-center p-8 text-center text-slate-500">
              <ClipboardPlus className="mb-3 h-10 w-10 text-teal-600/60" />
              <p className="font-bold text-slate-700">80mm Thermal Purja Print Preview</p>
              <p className="mt-1 max-w-xs text-xs">
                Register a walk-in patient on the left to generate a unified queue token and scannable triage QR receipt.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
