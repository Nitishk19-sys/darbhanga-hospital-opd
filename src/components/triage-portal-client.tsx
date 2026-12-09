'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  QrCode,
  Search,
  Thermometer,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { STATUS_LABELS } from '@/lib/i18n';
import type { AppointmentDetailed } from '@/types/hospital';

export function TriagePortalClient() {
  const [scanInput, setScanInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [appointment, setAppointment] = useState<AppointmentDetailed | null>(null);

  const [bpSystolic, setBpSystolic] = useState('120');
  const [bpDiastolic, setBpDiastolic] = useState('80');
  const [pulseBpm, setPulseBpm] = useState('78');
  const [tempF, setTempF] = useState('98.6');
  const [spo2, setSpo2] = useState('98');
  const [weightKg, setWeightKg] = useState('65');
  const [heightCm, setHeightCm] = useState('168');
  const [triageNotes, setTriageNotes] = useState('');

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const lookupAppointment = async (query: string) => {
    setError(null);
    setSuccessMsg(null);
    if (!query.trim()) {
      setError('Enter or scan a Purja Reference Number (e.g., DBH-2026-0106).');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch(`/api/portal/triage?q=${encodeURIComponent(query.trim())}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Purja not found');

      const appt = data.appointment as AppointmentDetailed;
      setAppointment(appt);
      if (appt.vitals) {
        setBpSystolic(String(appt.vitals.bp_systolic ?? 120));
        setBpDiastolic(String(appt.vitals.bp_diastolic ?? 80));
        setPulseBpm(String(appt.vitals.pulse_bpm ?? 78));
        setTempF(String(appt.vitals.temp_f ?? 98.6));
        setSpo2(String(appt.vitals.spo2 ?? 98));
        setWeightKg(String(appt.vitals.weight_kg ?? 65));
        setHeightCm(String(appt.vitals.height_cm ?? 168));
        setTriageNotes(appt.vitals.triage_notes ?? '');
      } else {
        setTriageNotes('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setLookupLoading(false);
    }
  };

  const stopCamera = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        scannerRef.current.clear();
        scannerRef.current = null;
      }
    } catch {
      // Ignore stop error
    } finally {
      setCameraActive(false);
    }
  };

  const startCameraScanner = async () => {
    setCameraError(null);
    setCameraActive(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('triage-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          setScanInput(decodedText);
          void stopCamera();
          void lookupAppointment(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use barcode/reference lookup below.`
          : 'Camera unavailable. Use manual Purja Ref lookup.'
      );
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const handleSubmitVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointment) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/portal/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_id: appointment.id,
          bp_systolic: Number(bpSystolic),
          bp_diastolic: Number(bpDiastolic),
          pulse_bpm: Number(pulseBpm),
          temp_f: Number(tempF),
          spo2: Number(spo2),
          weight_kg: Number(weightKg),
          height_cm: heightCm ? Number(heightCm) : null,
          triage_notes: triageNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save vitals');

      setAppointment(data.appointment);
      setSuccessMsg(
        `Vitals recorded! Token #${data.appointment.token_number} (${data.appointment.reference_no}) marked VITALS_DONE and pushed to Dr. ${data.appointment.doctor.full_name}'s screen.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vitals save failed');
    } finally {
      setSubmitting(false);
    }
  };

  const highFever = Number(tempF) >= 100.4;
  const lowSpo2 = Number(spo2) < 94;
  const highBp = Number(bpSystolic) >= 140 || Number(bpDiastolic) >= 90;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: QR Scanner + Lookup */}
      <Card className="lg:col-span-5">
        <CardHeader className="border-b bg-teal-50/70">
          <CardTitle className="flex items-center gap-2 text-teal-950">
            <QrCode className="h-5 w-5 text-teal-700" />
            Nurse Triage QR Scanner
          </CardTitle>
          <CardDescription>
            Scan patient OPD Purja QR code or enter Reference No to capture vitals
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input
                placeholder="Purja Ref or QR JSON (e.g., DBH-2026-0106)"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void lookupAppointment(scanInput);
                  }
                }}
                className="font-mono"
                data-testid="triage-ref-input"
              />
              <Button
                type="button"
                onClick={() => void lookupAppointment(scanInput)}
                disabled={lookupLoading}
                data-testid="triage-fetch-btn"
              >
                {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Fetch
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>Quick test token:</span>
              <button
                type="button"
                className="font-mono font-semibold text-teal-700 underline"
                onClick={() => {
                  setScanInput('DBH-2026-0106');
                  void lookupAppointment('DBH-2026-0106');
                }}
              >
                DBH-2026-0106 (Room 101 Waiting)
              </button>
            </div>
          </div>

          <div className="rounded-xl border bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Camera QR Scanner (html5-qrcode)</span>
              {!cameraActive ? (
                <Button type="button" size="sm" variant="outline" onClick={() => void startCameraScanner()}>
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </Button>
              ) : (
                <Button type="button" size="sm" variant="destructive" onClick={() => void stopCamera()}>
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </Button>
              )}
            </div>
            <div
              id="triage-qr-reader"
              className="min-h-[160px] overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white"
            />
            {cameraError && <p className="mt-2 text-xs text-amber-700">{cameraError}</p>}
          </div>
        </CardContent>
      </Card>

      {/* Right: Vitals Capture Form */}
      <Card className="lg:col-span-7">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-teal-700" />
            Patient Triage & Vitals Capture
          </CardTitle>
          <CardDescription>
            Submitting vitals updates queue status to VITALS_DONE in real time
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900"
              data-testid="triage-success-banner"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              <span>{successMsg}</span>
            </div>
          )}

          {!appointment ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed bg-slate-50/70 p-6 text-center text-slate-500">
              <Thermometer className="mb-2 h-10 w-10 text-teal-600/60" />
              <p className="font-bold text-slate-700">No Purja Loaded</p>
              <p className="mt-1 text-xs">
                Scan a patient QR code or enter a Purja Reference Number on the left to record vitals.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitVitals} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-teal-900">Token #{appointment.token_number}</Badge>
                    <span className="font-mono text-xs font-bold text-slate-700">
                      {appointment.reference_no}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                        (STATUS_LABELS[appointment.status] || STATUS_LABELS.WAITING).badgeClass
                      }`}
                      data-testid="triage-appointment-status"
                    >
                      {appointment.status}
                    </span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {appointment.patient.full_name} ({appointment.patient.age}Y / {appointment.patient.gender})
                  </p>
                  <p className="text-xs text-slate-600">
                    {appointment.doctor.full_name} (Room {appointment.room_no}) • Complaint:{' '}
                    {appointment.chief_complaint}
                  </p>
                </div>
              </div>

              {(highFever || lowSpo2 || highBp) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
                  Clinical Alert:{' '}
                  {[
                    highFever && 'Fever >= 100.4°F',
                    lowSpo2 && 'Low SpO2 (<94%)',
                    highBp && 'Elevated BP (>=140/90)',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="vitals-sys">BP Systolic (mmHg)</Label>
                  <Input
                    id="vitals-sys"
                    data-testid="vitals-sys-input"
                    type="number"
                    required
                    value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vitals-dia">BP Diastolic (mmHg)</Label>
                  <Input
                    id="vitals-dia"
                    data-testid="vitals-dia-input"
                    type="number"
                    required
                    value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vitals-pulse">Pulse (bpm)</Label>
                  <Input
                    id="vitals-pulse"
                    data-testid="vitals-pulse-input"
                    type="number"
                    required
                    value={pulseBpm}
                    onChange={(e) => setPulseBpm(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vitals-temp">Temp (°F)</Label>
                  <Input
                    id="vitals-temp"
                    data-testid="vitals-temp-input"
                    type="number"
                    step="0.1"
                    required
                    value={tempF}
                    onChange={(e) => setTempF(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vitals-spo2">SPO2 (%)</Label>
                  <Input
                    id="vitals-spo2"
                    data-testid="vitals-spo2-input"
                    type="number"
                    required
                    value={spo2}
                    onChange={(e) => setSpo2(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vitals-weight">Weight (kg)</Label>
                  <Input
                    id="vitals-weight"
                    data-testid="vitals-weight-input"
                    type="number"
                    step="0.1"
                    required
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="vitals-notes">Triage Observations (Nurse Notes)</Label>
                  <Textarea
                    id="vitals-notes"
                    data-testid="vitals-notes-input"
                    placeholder="Patient alert, hydrated, allergy notes..."
                    value={triageNotes}
                    onChange={(e) => setTriageNotes(e.target.value)}
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting}
                data-testid="vitals-submit-btn"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save Vitals & Mark Ready (VITALS_DONE)
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
