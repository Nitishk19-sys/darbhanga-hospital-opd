'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  FlaskConical,
  History,
  Loader2,
  PauseCircle,
  Play,
  Plus,
  Search,
  SkipForward,
  Stethoscope,
  Trash2,
  UserCheck,
  Wifi,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useQueueRealtime } from '@/hooks/use-queue-realtime';
import type { DoctorConsoleData } from '@/lib/db/repository-types';
import { HOSPITAL_INFO, LAB_TEST_CATALOG, MEDICATION_CATALOG } from '@/lib/hospital-config';
import { STATUS_LABELS } from '@/lib/i18n';
import { downloadDigitalPrescriptionPdf } from '@/lib/pdf-purja';
import type { AppointmentDetailed, MedicalRecord, MedicationItem } from '@/types/hospital';

interface DoctorPortalClientProps {
  initialData: DoctorConsoleData;
}

export function DoctorPortalClient({ initialData }: DoctorPortalClientProps) {
  const [data, setData] = useState<DoctorConsoleData>(initialData);
  const [selectedApptId, setSelectedApptId] = useState<string>(
    () =>
      initialData.appointments.find((a) => a.status === 'IN_CONSULT')?.id ||
      initialData.appointments.find((a) => a.status === 'VITALS_DONE')?.id ||
      initialData.appointments[0]?.id ||
      ''
  );
  const [activeTab, setActiveTab] = useState<'rx' | 'history'>('rx');
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Rx Form State
  const [diagnosis, setDiagnosis] = useState('');
  const [illnessTagsInput, setIllnessTagsInput] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [medications, setMedications] = useState<MedicationItem[]>([
    {
      name: 'Paracetamol (Dolo 650)',
      form: 'Tablet',
      dosage: '650 mg',
      frequency: '1-0-1 (After Food)',
      duration: '3 Days',
    },
  ]);
  const [selectedLabs, setSelectedLabs] = useState<string[]>([]);
  const [followUpDate, setFollowUpDate] = useState('');
  const [savingRx, setSavingRx] = useState(false);

  // Historical Record FTS Search State
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyRecords, setHistoryRecords] = useState<MedicalRecord[]>(
    initialData.active_patient_history
  );
  const [historyLoading, setHistoryLoading] = useState(false);

  const selectedAppt: AppointmentDetailed | null = useMemo(
    () => data.appointments.find((a) => a.id === selectedApptId) || data.appointments[0] || null,
    [data.appointments, selectedApptId]
  );

  const refreshConsole = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/doctor', { cache: 'no-store' });
      if (res.ok) {
        const latest = (await res.json()) as DoctorConsoleData;
        setData(latest);
      }
    } catch (err) {
      console.error('Doctor console sync error:', err);
    }
  }, []);

  const { status: realtimeStatus } = useQueueRealtime({
    roomNo: data.room_state.room_no,
    onQueueEvent: () => {
      void refreshConsole();
    },
  });

  // Load selected patient's medical history when patient or FTS search query changes
  const fetchPatientHistory = useCallback(async (patientId: string, q: string) => {
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `/api/portal/doctor/history?patient_id=${encodeURIComponent(patientId)}&q=${encodeURIComponent(q)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as { records: MedicalRecord[] };
        setHistoryRecords(json.records || []);
      }
    } catch (err) {
      console.error('History search failed', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedAppt?.patient_id) {
      void fetchPatientHistory(selectedAppt.patient_id, historyQuery);
    }
  }, [selectedAppt?.patient_id, historyQuery, fetchPatientHistory]);

  // Sync Rx builder when selecting an appointment that already has a saved medical record
  useEffect(() => {
    if (!selectedAppt) return;
    if (selectedAppt.medical_record) {
      setDiagnosis(selectedAppt.medical_record.diagnosis);
      setIllnessTagsInput((selectedAppt.medical_record.illness_tags || []).join(', '));
      setClinicalNotes(selectedAppt.medical_record.clinical_notes || '');
      setMedications(
        selectedAppt.medical_record.medications?.length > 0
          ? selectedAppt.medical_record.medications
          : []
      );
      setSelectedLabs(selectedAppt.medical_record.lab_tests || []);
      setFollowUpDate(selectedAppt.medical_record.follow_up_date || '');
    } else {
      setDiagnosis('');
      setIllnessTagsInput((selectedAppt.symptom_tags || []).join(', '));
      setClinicalNotes('');
      setSelectedLabs([]);
      setFollowUpDate('');
    }
  }, [selectedAppt]);

  const handleQueueAction = async (
    action: 'CALL_NEXT' | 'CALL_SPECIFIC' | 'SKIP' | 'HOLD' | 'PAUSE' | 'RESUME' | 'COMPLETE',
    appointmentId?: string
  ) => {
    setError(null);
    setToastMsg(null);

    // Optimistic UI update for immediate doctor tablet responsiveness
    const snapshot = data;
    if (action === 'PAUSE') {
      setData((prev) => ({
        ...prev,
        room_state: { ...prev.room_state, is_paused: true, pause_minutes: 10 },
      }));
    } else if (action === 'RESUME') {
      setData((prev) => ({
        ...prev,
        room_state: { ...prev.room_state, is_paused: false, pause_minutes: 0 },
      }));
    }

    setActionBusy(true);
    try {
      const res = await fetch('/api/portal/doctor/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          room_no: data.room_state.room_no,
          appointment_id: appointmentId,
          ...(action === 'PAUSE' ? { pause_minutes: 10 } : {}),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Queue action failed');

      setData((prev) => ({
        ...prev,
        room_state: result.room_state,
        appointments: result.appointments,
      }));

      const nextInConsult = (result.appointments as AppointmentDetailed[]).find(
        (a) => a.status === 'IN_CONSULT'
      );
      if (nextInConsult) {
        setSelectedApptId(nextInConsult.id);
      }

      setToastMsg(
        action === 'CALL_NEXT'
          ? `Called Token #${result.room_state.current_serving_token} — TV & Trackers updated in real time.`
          : `Queue action (${action}) completed.`
      );
    } catch (err) {
      setData(snapshot);
      setError(err instanceof Error ? err.message : 'Queue action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const filteredMedSuggestions = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return MEDICATION_CATALOG.slice(0, 6);
    return MEDICATION_CATALOG.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [medSearch]);

  const handleAddMedFromCatalog = (item: (typeof MEDICATION_CATALOG)[number]) => {
    setMedications((prev) => [
      ...prev,
      {
        name: item.name,
        form: item.form,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
      },
    ]);
    setMedSearch('');
  };

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppt) return;
    setError(null);
    setToastMsg(null);

    if (diagnosis.trim().length < 2) {
      setError('Enter clinical diagnosis before saving prescription.');
      return;
    }
    if (medications.length === 0) {
      setError('Add at least one medication.');
      return;
    }

    setSavingRx(true);
    try {
      const illnessTags = illnessTagsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/portal/doctor/prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_id: selectedAppt.id,
          diagnosis: diagnosis.trim(),
          illness_tags: illnessTags,
          clinical_notes: clinicalNotes.trim() || null,
          medications,
          lab_tests: selectedLabs,
          follow_up_date: followUpDate || null,
          complete_appointment: true,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to save prescription');

      setToastMsg(
        `Digital Rx saved & Token #${selectedAppt.token_number} marked COMPLETED! Searchable in Patient EMR.`
      );
      await refreshConsole();
      await fetchPatientHistory(selectedAppt.patient_id, historyQuery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rx save error');
    } finally {
      setSavingRx(false);
    }
  };

  const handleRepeatRx = (rec: MedicalRecord) => {
    setDiagnosis(rec.diagnosis);
    setIllnessTagsInput((rec.illness_tags || []).join(', '));
    setMedications(rec.medications || []);
    setSelectedLabs(rec.lab_tests || []);
    setClinicalNotes(rec.clinical_notes || '');
    setActiveTab('rx');
    setToastMsg('Copied previous effective Rx into current prescription builder!');
  };

  return (
    <div className="space-y-4">
      {/* Top Queue Control Deck */}
      <Card className="border-2 border-teal-200 bg-white">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-900 text-white">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold text-teal-950">{data.doctor.full_name}</h1>
                <Badge>Room {data.room_state.room_no}</Badge>
                <Badge variant="success">Serving #{data.room_state.current_serving_token}</Badge>
                <Badge variant="outline">
                  Rolling Avg: {data.room_state.rolling_avg_minutes} min
                </Badge>
                <Badge variant={realtimeStatus === 'CONNECTED' ? 'success' : 'warning'}>
                  <Wifi className="mr-1 h-3 w-3" />
                  {realtimeStatus}
                </Badge>
              </div>
              <p className="text-xs text-slate-600">
                {data.doctor.department_name_en} • Reg: {data.doctor.registration_no}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void handleQueueAction('CALL_NEXT')}
              disabled={actionBusy}
              data-testid="doctor-call-next-btn"
              className="bg-teal-700 hover:bg-teal-800"
            >
              {actionBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Call Next Patient
            </Button>

            {selectedAppt && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleQueueAction('HOLD', selectedAppt.id)}
                  disabled={actionBusy}
                  data-testid="doctor-hold-btn"
                >
                  <Clock className="h-4 w-4 text-purple-700" />
                  Hold / Lab Test
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleQueueAction('SKIP', selectedAppt.id)}
                  disabled={actionBusy}
                  data-testid="doctor-skip-btn"
                >
                  <SkipForward className="h-4 w-4 text-rose-600" />
                  Skip / Buffer
                </Button>
              </>
            )}

            {data.room_state.is_paused ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleQueueAction('RESUME')}
                disabled={actionBusy}
              >
                Resume Queue
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleQueueAction('PAUSE')}
                disabled={actionBusy}
                data-testid="doctor-pause-btn"
              >
                <PauseCircle className="h-4 w-4 text-amber-600" />
                Pause Queue (10m)
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {toastMsg && (
        <div
          className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900"
          data-testid="doctor-toast-banner"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Split-Screen Tablet Landscape Layout (Left Stream + Main Clinical Viewport) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Sidebar: Live Token Stream */}
        <Card className="lg:col-span-4">
          <CardHeader className="border-b py-3.5">
            <CardTitle className="text-base">Live OPD Queue ({data.appointments.length})</CardTitle>
            <CardDescription className="text-xs">
              Green = Nurse Vitals Recorded & Ready
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[680px] space-y-2.5 overflow-y-auto pt-4">
            {data.appointments.map((appt) => {
              const st = STATUS_LABELS[appt.status] || STATUS_LABELS.WAITING;
              const isSelected = selectedAppt?.id === appt.id;
              return (
                <div
                  key={appt.id}
                  onClick={() => setSelectedApptId(appt.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedApptId(appt.id);
                  }}
                  data-testid={`queue-item-token-${appt.token_number}`}
                  className={`cursor-pointer rounded-xl border p-3 transition-all ${
                    isSelected
                      ? 'border-2 border-teal-600 bg-teal-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-teal-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-black text-white">
                        #{appt.token_number}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{appt.patient.full_name}</p>
                        <p className="font-mono text-[10px] text-slate-500">{appt.reference_no}</p>
                      </div>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.badgeClass}`}>
                      {st.en}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-xs text-slate-600">{appt.chief_complaint}</p>
                  {appt.status !== 'COMPLETED' && appt.status !== 'IN_CONSULT' && (
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">ETA: ~{appt.eta_minutes}m</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleQueueAction('CALL_SPECIFIC', appt.id);
                        }}
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        Call Token
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Main Viewport */}
        <div className="space-y-4 lg:col-span-8">
          {!selectedAppt ? (
            <Card>
              <CardContent className="p-12 text-center text-slate-500">
                No patients queued for today.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Patient Header + Top Vitals Banner */}
              <Card className="border-teal-200">
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-teal-900 text-sm">Token #{selectedAppt.token_number}</Badge>
                        <h2 className="text-xl font-extrabold text-slate-900">
                          {selectedAppt.patient.full_name}
                        </h2>
                        <span className="text-sm text-slate-600">
                          ({selectedAppt.patient.age}Y / {selectedAppt.patient.gender})
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        UHID: <span className="font-mono font-semibold">{selectedAppt.patient.uhid}</span>
                        {selectedAppt.patient.abha_id && (
                          <>
                            {' '}
                            • ABHA: <span className="font-mono font-semibold">{selectedAppt.patient.abha_id}</span>
                          </>
                        )}
                        {selectedAppt.patient.allergies && (
                          <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800">
                            Allergy: {selectedAppt.patient.allergies}
                          </span>
                        )}
                      </p>
                    </div>
                    <Badge variant="outline" className="font-mono">
                      {selectedAppt.reference_no}
                    </Badge>
                  </div>

                  <div className="rounded-xl bg-slate-100 px-3 py-2 text-sm">
                    <span className="font-semibold text-slate-700">Chief Complaint:</span>{' '}
                    {selectedAppt.chief_complaint}
                  </div>

                  {/* Nurse Triage Vitals Banner */}
                  {selectedAppt.vitals ? (
                    <div
                      className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs sm:grid-cols-6"
                      data-testid="doctor-vitals-banner"
                    >
                      <div>
                        <p className="text-slate-500">BP (mmHg)</p>
                        <p className="font-extrabold text-slate-900">
                          {selectedAppt.vitals.bp_systolic}/{selectedAppt.vitals.bp_diastolic}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Pulse</p>
                        <p className="font-extrabold text-slate-900">{selectedAppt.vitals.pulse_bpm} bpm</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Temp</p>
                        <p className="font-extrabold text-slate-900">{selectedAppt.vitals.temp_f} °F</p>
                      </div>
                      <div>
                        <p className="text-slate-500">SPO2</p>
                        <p className="font-extrabold text-slate-900">{selectedAppt.vitals.spo2}%</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Weight</p>
                        <p className="font-extrabold text-slate-900">{selectedAppt.vitals.weight_kg} kg</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Nurse Note</p>
                        <p className="truncate font-semibold text-emerald-900" title={selectedAppt.vitals.triage_notes || ''}>
                          {selectedAppt.vitals.triage_notes || 'Cleared'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                      <Activity className="h-4 w-4" />
                      Pre-Triage: Nurse vitals not yet recorded for this token.
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Tabs: Rx Builder vs Historical EMR Search */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={activeTab === 'rx' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('rx')}
                  data-testid="tab-rx-builder"
                >
                  <FileText className="h-4 w-4" />
                  Digital Prescription (Rx)
                </Button>
                <Button
                  type="button"
                  variant={activeTab === 'history' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('history')}
                  data-testid="tab-emr-history"
                >
                  <History className="h-4 w-4" />
                  Historical Illness Search ({historyRecords.length})
                </Button>
              </div>

              {activeTab === 'rx' && (
                <Card>
                  <CardContent className="pt-5">
                    <form onSubmit={handleSavePrescription} className="space-y-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="rx-diagnosis">Clinical Diagnosis</Label>
                          <Input
                            id="rx-diagnosis"
                            data-testid="rx-diagnosis-input"
                            required
                            placeholder="e.g., Acute Gastritis / Viral Fever / Allergic Rhinitis"
                            value={diagnosis}
                            onChange={(e) => setDiagnosis(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="rx-tags">Illness Tags (comma-separated for instant FTS)</Label>
                          <Input
                            id="rx-tags"
                            data-testid="rx-tags-input"
                            placeholder="e.g., Pet dard, Allergy, Fever"
                            value={illnessTagsInput}
                            onChange={(e) => setIllnessTagsInput(e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Medication Autocomplete */}
                      <div className="space-y-2 rounded-xl border bg-slate-50 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label>Medications (Autocomplete Search + Custom)</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setMedications((p) => [
                                ...p,
                                {
                                  name: '',
                                  form: 'Tablet',
                                  dosage: '1 Tab',
                                  frequency: '1-0-1',
                                  duration: '5 Days',
                                },
                              ])
                            }
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Blank Row
                          </Button>
                        </div>

                        <div className="relative">
                          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                          <Input
                            placeholder="Search generic or brand medication (e.g., Paracetamol, Cetirizine, Pan-40)..."
                            value={medSearch}
                            onChange={(e) => setMedSearch(e.target.value)}
                            className="bg-white pl-9"
                            data-testid="rx-med-search"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {filteredMedSuggestions.map((m) => (
                            <button
                              key={m.name}
                              type="button"
                              onClick={() => handleAddMedFromCatalog(m)}
                              className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-50"
                            >
                              + {m.name}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2 pt-2">
                          {medications.map((med, idx) => (
                            <div
                              key={idx}
                              className="grid gap-2 rounded-lg border bg-white p-2.5 sm:grid-cols-12"
                            >
                              <Input
                                className="sm:col-span-4"
                                placeholder="Medicine Name"
                                value={med.name}
                                onChange={(e) => {
                                  const next = [...medications];
                                  next[idx] = { ...next[idx], name: e.target.value };
                                  setMedications(next);
                                }}
                              />
                              <select
                                className="h-10 rounded-lg border border-input bg-background px-2 text-xs sm:col-span-2"
                                value={med.form}
                                onChange={(e) => {
                                  const next = [...medications];
                                  next[idx] = {
                                    ...next[idx],
                                    form: e.target.value as MedicationItem['form'],
                                  };
                                  setMedications(next);
                                }}
                              >
                                <option value="Tablet">Tablet</option>
                                <option value="Capsule">Capsule</option>
                                <option value="Syrup">Syrup</option>
                                <option value="Injection">Injection</option>
                                <option value="Cream/Gel">Cream/Gel</option>
                                <option value="Drops">Drops</option>
                                <option value="Inhaler">Inhaler</option>
                              </select>
                              <Input
                                className="sm:col-span-2"
                                placeholder="Dosage"
                                value={med.dosage}
                                onChange={(e) => {
                                  const next = [...medications];
                                  next[idx] = { ...next[idx], dosage: e.target.value };
                                  setMedications(next);
                                }}
                              />
                              <Input
                                className="sm:col-span-2"
                                placeholder="Freq (1-0-1)"
                                value={med.frequency}
                                onChange={(e) => {
                                  const next = [...medications];
                                  next[idx] = { ...next[idx], frequency: e.target.value };
                                  setMedications(next);
                                }}
                              />
                              <div className="flex gap-1 sm:col-span-2">
                                <Input
                                  placeholder="Duration"
                                  value={med.duration}
                                  onChange={(e) => {
                                    const next = [...medications];
                                    next[idx] = { ...next[idx], duration: e.target.value };
                                    setMedications(next);
                                  }}
                                />
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() =>
                                    setMedications((p) => p.filter((_, i) => i !== idx))
                                  }
                                >
                                  <Trash2 className="h-4 w-4 text-rose-500" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Lab Tests Checklist */}
                      <div className="space-y-1.5">
                        <Label className="flex items-center gap-1.5">
                          <FlaskConical className="h-4 w-4 text-teal-700" />
                          Lab Investigations Checklist
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {LAB_TEST_CATALOG.map((lab) => {
                            const active = selectedLabs.includes(lab);
                            return (
                              <button
                                key={lab}
                                type="button"
                                onClick={() =>
                                  setSelectedLabs((p) =>
                                    p.includes(lab) ? p.filter((x) => x !== lab) : [...p, lab]
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                                  active
                                    ? 'border-teal-700 bg-teal-700 text-white'
                                    : 'border-slate-200 bg-white text-slate-700'
                                }`}
                              >
                                {lab}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor="rx-notes">Clinical Advice & Diet Notes</Label>
                          <Textarea
                            id="rx-notes"
                            placeholder="Follow-up instructions, diet advice..."
                            value={clinicalNotes}
                            onChange={(e) => setClinicalNotes(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="rx-followup">Follow-up Date</Label>
                          <Input
                            id="rx-followup"
                            type="date"
                            value={followUpDate}
                            onChange={(e) => setFollowUpDate(e.target.value)}
                          />
                          <p className="pt-1 text-[11px] text-slate-500">
                            Signed digitally with {data.doctor.registration_no} & {HOSPITAL_INFO.city} PIN{' '}
                            {HOSPITAL_INFO.pinCode} stamp.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        {selectedAppt.medical_record ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              void downloadDigitalPrescriptionPdf(
                                selectedAppt,
                                selectedAppt.medical_record!
                              )
                            }
                          >
                            <FileText className="h-4 w-4" />
                            Download Official Rx PDF
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Saving marks consultation COMPLETED and updates patient tracker.
                          </span>
                        )}

                        <Button
                          type="submit"
                          size="lg"
                          disabled={savingRx}
                          data-testid="rx-save-btn"
                        >
                          {savingRx ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserCheck className="h-4 w-4" />
                          )}
                          Save Digital Rx & Complete Visit
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}

              {activeTab === 'history' && (
                <Card>
                  <CardHeader className="border-b pb-4">
                    <CardTitle className="text-base">
                      PostgreSQL Full-Text EMR History Search
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Filter past episodes instantly by illness, Hindi keyword, or medication (e.g., &ldquo;Allergy&rdquo;, &ldquo;Pet dard&rdquo;, &ldquo;Fungal&rdquo;)
                    </CardDescription>
                    <div className="relative mt-2">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="Search historical illnesses (e.g., Allergy, Pet dard, Hypertension)..."
                        value={historyQuery}
                        onChange={(e) => setHistoryQuery(e.target.value)}
                        className="pl-9"
                        data-testid="doctor-history-search-input"
                      />
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-4">
                    {historyLoading ? (
                      <div className="flex items-center justify-center py-8 text-sm text-slate-500">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Searching indexed medical records...
                      </div>
                    ) : historyRecords.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">
                        No historical records matched &ldquo;{historyQuery}&rdquo; in your department.
                      </p>
                    ) : (
                      historyRecords.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                          data-testid="history-record-card"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-slate-900">{rec.diagnosis}</p>
                              <p className="text-xs text-slate-600">
                                {rec.appointment_date || rec.created_at.slice(0, 10)} •{' '}
                                {rec.doctor_name_snapshot} ({rec.doctor_reg_snapshot})
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleRepeatRx(rec)}
                              data-testid="repeat-rx-btn"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              1-Click Repeat Rx
                            </Button>
                          </div>

                          {rec.illness_tags?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {rec.illness_tags.map((tag) => (
                                <Badge key={tag} variant="outline" className="bg-white text-[11px]">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}

                          <ul className="mt-2.5 space-y-1 text-xs text-slate-700">
                            {rec.medications.map((m, idx) => (
                              <li key={idx}>
                                • <strong>{m.name}</strong> ({m.form}) — {m.dosage}, {m.frequency},{' '}
                                {m.duration}
                              </li>
                            ))}
                          </ul>

                          {rec.clinical_notes && (
                            <p className="mt-2 text-xs italic text-slate-600">
                              Notes: {rec.clinical_notes}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
