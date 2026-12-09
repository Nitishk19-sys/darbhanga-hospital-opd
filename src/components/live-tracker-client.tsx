'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  PauseCircle,
  QrCode,
  RefreshCw,
  Stethoscope,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { HospitalNavbar } from '@/components/hospital-navbar';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useQueueRealtime } from '@/hooks/use-queue-realtime';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import { STATUS_LABELS } from '@/lib/i18n';
import { downloadDigitalPrescriptionPdf, generateQrDataUrl } from '@/lib/pdf-purja';
import type { AppointmentDetailed, PublicTrackData } from '@/types/hospital';

interface LiveTrackerClientProps {
  initialData: PublicTrackData;
}

export function LiveTrackerClient({ initialData }: LiveTrackerClientProps) {
  const { locale, t } = useLanguage();
  const [data, setData] = useState<PublicTrackData>(initialData);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(initialData.eta_minutes * 60);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const fetchLatest = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`/api/public/track/${encodeURIComponent(data.reference_no)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const latest = (await res.json()) as PublicTrackData;
        setData(latest);
        setCountdownSeconds(latest.eta_minutes * 60);
      }
    } catch (err) {
      console.error('Tracker refresh error:', err);
    } finally {
      setRefreshing(false);
    }
  }, [data.reference_no]);

  const { status: realtimeStatus } = useQueueRealtime({
    roomNo: data.room_no,
    onQueueEvent: () => {
      void fetchLatest();
    },
  });

  useEffect(() => {
    generateQrDataUrl(data.reference_no)
      .then(setQrUrl)
      .catch((err) => console.error('QR generation failed', err));
  }, [data.reference_no]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const mins = Math.floor(countdownSeconds / 60);
  const secs = countdownSeconds % 60;
  const statusMeta = STATUS_LABELS[data.status] || STATUS_LABELS.WAITING;

  const handleDownloadRx = async () => {
    if (!data.prescription) return;
    const apptLike: AppointmentDetailed = {
      id: data.prescription.appointment_id,
      reference_no: data.reference_no,
      patient_id: data.prescription.patient_id,
      doctor_id: data.doctor.id,
      department_id: data.prescription.department_id,
      room_no: data.room_no,
      appointment_date: data.appointment_date,
      token_number: data.token_number,
      visit_type: data.visit_type,
      parent_appointment_id: null,
      chief_complaint: data.chief_complaint,
      symptom_tags: data.symptom_tags,
      status: data.status,
      fee_amount: data.fee_amount,
      payment_mode: data.payment_mode,
      payment_status: data.payment_status,
      razorpay_order_id: null,
      razorpay_payment_id: null,
      dpdpa_consent: data.dpdpa_consent,
      dpdpa_consent_at: data.created_at,
      eta_minutes: data.eta_minutes,
      called_at: null,
      consult_started_at: null,
      completed_at: null,
      consult_duration_seconds: null,
      created_at: data.created_at,
      updated_at: data.created_at,
      patient: {
        id: data.prescription.patient_id,
        family_account_id: '',
        uhid: data.patient.uhid,
        abha_id: data.patient.abha_id,
        full_name: data.patient.full_name,
        age: data.patient.age,
        gender: data.patient.gender,
        blood_group: null,
        allergies: null,
        created_at: data.created_at,
      },
      doctor: {
        id: data.doctor.id,
        full_name: data.doctor.full_name,
        full_name_hi: data.doctor.full_name_hi,
        qualification: data.doctor.qualification,
        registration_no: data.doctor.registration_no,
        room_no: data.room_no,
        avatar_url: null,
        opd_timings: data.doctor.opd_timings,
      },
      department: {
        id: data.prescription.department_id,
        slug: '',
        name_en: data.department.name_en,
        name_hi: data.department.name_hi,
      },
      vitals: null,
      medical_record: data.prescription,
    };
    await downloadDigitalPrescriptionPdf(apptLike, data.prescription);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <HospitalNavbar />

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline">
            <ArrowLeft className="h-4 w-4" />
            Back to Darbhanga Hospital Home
          </Link>

          <div className="flex items-center gap-2">
            <Badge
              variant={realtimeStatus === 'CONNECTED' ? 'success' : 'warning'}
              className="flex items-center gap-1.5 px-3 py-1"
              data-testid="realtime-status-badge"
            >
              {realtimeStatus === 'CONNECTED' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {realtimeStatus === 'CONNECTED' ? t.liveStatusConnected : t.liveStatusReconnecting}
            </Badge>
            <Button type="button" variant="outline" size="sm" onClick={() => void fetchLatest()}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {data.is_paused && (
          <div className="flex items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950">
            <PauseCircle className="h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">{t.queuePausedBanner}</p>
              <p className="text-xs text-amber-800">
                Doctor has paused consultation for ~{data.pause_minutes} mins. Downstream ETAs adjusted automatically.
              </p>
            </div>
          </div>
        )}

        {/* Prominent 30-Minute Triage Instruction Banner */}
        <div className="flex items-start gap-3 rounded-2xl border-2 border-teal-300 bg-teal-50 p-4 text-teal-950">
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
          <p className="text-sm font-semibold leading-relaxed">{t.triageWarningBilingual}</p>
        </div>

        {/* Main Bilingual Queue Comparison Card */}
        <Card className="overflow-hidden border-2 border-teal-200 shadow-lg">
          <CardHeader className="border-b bg-gradient-to-r from-teal-900 to-teal-800 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-200">
                  Reference: <span className="font-mono text-white">{data.reference_no}</span> • Room{' '}
                  {data.room_no}
                </p>
                <CardTitle className="mt-1 text-xl sm:text-2xl">
                  {locale === 'hi' ? data.department.name_hi : data.department.name_en} —{' '}
                  {data.doctor.full_name}
                </CardTitle>
              </div>
              <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}>
                {locale === 'hi' ? statusMeta.hi : statusMeta.en}
              </span>
            </div>
          </CardHeader>

          <CardContent className="grid gap-6 p-6 md:grid-cols-3">
            <div className="rounded-2xl border-2 border-teal-500 bg-teal-50/70 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-teal-900">
                {t.queueTokenLabelBilingual}
              </p>
              <p
                className="mt-2 text-5xl font-black text-teal-950"
                data-testid="tracker-your-token"
              >
                #{data.token_number}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                {data.patient.full_name} ({data.patient.age}Y)
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {t.currentServingBilingual}
              </p>
              <p
                className="mt-2 text-5xl font-black text-indigo-700"
                data-testid="tracker-current-serving"
              >
                #{data.current_serving_token}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                {data.patients_ahead} patient(s) ahead • Avg {data.rolling_avg_minutes} min/patient
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                {t.estimatedWaitBilingual}
              </p>
              <p
                className="mt-2 flex items-center justify-center gap-1.5 text-4xl font-black text-emerald-900"
                data-testid="tracker-eta-countdown"
              >
                <Clock className="h-7 w-7 text-emerald-700" />
                {data.status === 'IN_CONSULT'
                  ? 'NOW'
                  : data.status === 'COMPLETED'
                  ? 'DONE'
                  : `${mins}m ${String(secs).padStart(2, '0')}s`}
              </p>
              <p className="mt-2 text-xs text-emerald-800">
                {data.has_vitals
                  ? '✓ Vitals Verified at Triage / ट्राइएज पूर्ण'
                  : '⏳ Please report to Nurse Triage Desk'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Purja Details + QR + Digital Rx */}
        <div className="grid gap-5 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Stethoscope className="h-4 w-4 text-teal-700" />
                Digital Purja & Visit Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Patient & UHID</p>
                <p className="font-semibold">{data.patient.full_name}</p>
                <p className="font-mono text-xs text-slate-600">{data.patient.uhid}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Hospital Address</p>
                <p className="text-xs font-medium text-slate-700">{HOSPITAL_INFO.addressEn}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Consultant Doctor</p>
                <p className="font-semibold">{data.doctor.full_name}</p>
                <p className="text-xs text-slate-500">{data.doctor.registration_no}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Chief Complaint & Fee</p>
                <p className="font-medium">{data.chief_complaint}</p>
                <p className="text-xs text-emerald-700">
                  Paid ₹{data.fee_amount} ({data.payment_mode})
                </p>
              </div>

              {data.prescription && (
                <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4" />
                      Digital Prescription (Rx) Ready
                    </div>
                    <Button type="button" size="sm" onClick={handleDownloadRx}>
                      <FileText className="h-4 w-4" />
                      Download Digital Rx PDF
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    Diagnosis: <strong>{data.prescription.diagnosis}</strong>
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="flex flex-col items-center justify-center p-5 text-center">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              Triage QR Code
            </p>
            {qrUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrUrl}
                alt={`Purja QR ${data.reference_no}`}
                className="h-36 w-36 rounded-xl border p-1.5"
              />
            ) : (
              <div className="flex h-36 w-36 items-center justify-center rounded-xl border bg-slate-100">
                <QrCode className="h-10 w-10 text-slate-400" />
              </div>
            )}
            <p className="mt-2 text-xs text-slate-600">
              Show this QR at Nurse Triage Desk before entering Room {data.room_no}.
            </p>
            <Link href={`/tv/${data.room_no}`} className="mt-3 text-xs font-semibold text-teal-700 underline">
              Open Room {data.room_no} Lounge TV Display
            </Link>
          </Card>
        </div>

        {data.status === 'SKIPPED' && (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            Your token was temporarily moved to buffer because you were unavailable when called. Please report to Nurse Triage / Room {data.room_no} counter.
          </div>
        )}
      </main>
    </div>
  );
}
