'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, Printer, QrCode, ShieldCheck } from 'lucide-react';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import { downloadDigitalPurjaPdf, generateQrDataUrl } from '@/lib/pdf-purja';
import { formatIstDateTime } from '@/lib/utils';
import type { AppointmentDetailed } from '@/types/hospital';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface DigitalPurjaCardProps {
  appointment: AppointmentDetailed;
  thermalMode?: boolean;
}

export function DigitalPurjaCard({ appointment, thermalMode = false }: DigitalPurjaCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrDataUrl(appointment.reference_no, appointment.id)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('QR generation failed', err));
    return () => {
      active = false;
    };
  }, [appointment.reference_no, appointment.id]);

  const handleThermalPrint = () => {
    document.body.classList.add('print-thermal');
    window.print();
    setTimeout(() => document.body.classList.remove('print-thermal'), 500);
  };

  return (
    <div className="space-y-4">
      <div
        className={
          thermalMode
            ? 'thermal-receipt-sheet rounded-xl border-2 border-dashed border-slate-400 p-4 shadow-sm'
            : 'thermal-receipt-sheet mx-auto w-full max-w-md rounded-2xl border-2 border-teal-200 bg-white p-5 shadow-md'
        }
        data-testid="digital-purja-card"
      >
        <div className="border-b border-dashed border-slate-300 pb-3 text-center">
          <p className="text-sm font-extrabold uppercase tracking-wide text-teal-950">
            {HOSPITAL_INFO.nameEn}
          </p>
          <p className="text-[11px] font-semibold text-teal-800">{HOSPITAL_INFO.nameHi}</p>
          <p className="mt-1 text-[10px] leading-snug text-slate-600">
            {HOSPITAL_INFO.addressEn}
          </p>
          <p className="text-[10px] text-slate-600">
            Helpline: {HOSPITAL_INFO.helpline} | ABDM: {HOSPITAL_INFO.abdmFacilityId}
          </p>
        </div>

        <div className="my-3 rounded-xl bg-teal-50 p-3 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
            लाइन में आपका नंबर / Your Queue Token
          </p>
          <div className="mt-1 flex items-center justify-center gap-4">
            <span className="text-4xl font-black text-teal-900" data-testid="purja-token-number">
              #{appointment.token_number}
            </span>
            <div className="text-left text-xs">
              <p className="font-bold text-slate-800">Room {appointment.room_no}</p>
              <p className="text-slate-600">ETA: ~{appointment.eta_minutes} mins</p>
              <Badge variant="outline" className="mt-1 border-teal-300 bg-white text-[10px]">
                {appointment.visit_type}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-dashed border-slate-300 pb-3 text-xs">
          <div className="space-y-1">
            <p>
              <span className="font-semibold text-slate-500">Ref:</span>{' '}
              <span className="font-mono font-bold text-slate-900" data-testid="purja-reference-no">
                {appointment.reference_no}
              </span>
            </p>
            <p>
              <span className="font-semibold text-slate-500">Patient:</span>{' '}
              <span className="font-bold">{appointment.patient.full_name}</span> ({appointment.patient.age}Y/
              {appointment.patient.gender[0]})
            </p>
            <p>
              <span className="font-semibold text-slate-500">UHID:</span> {appointment.patient.uhid}
            </p>
            {appointment.patient.abha_id && (
              <p>
                <span className="font-semibold text-slate-500">ABHA:</span> {appointment.patient.abha_id}
              </p>
            )}
            <p>
              <span className="font-semibold text-slate-500">Doctor:</span> {appointment.doctor.full_name}
            </p>
            <p className="text-[10px] text-slate-600">
              Reg: {appointment.doctor.registration_no || HOSPITAL_INFO.stateRegNo}
            </p>
            <p>
              <span className="font-semibold text-slate-500">Dept:</span> {appointment.department.name_en}
            </p>
            <p>
              <span className="font-semibold text-slate-500">Complaint:</span> {appointment.chief_complaint}
            </p>
            <p>
              <span className="font-semibold text-slate-500">Fee Paid:</span> ₹{appointment.fee_amount} (
              {appointment.payment_mode})
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-lg border bg-white p-1.5">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`QR Code for ${appointment.reference_no}`}
                className="h-24 w-24 object-contain"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center bg-slate-100">
                <QrCode className="h-8 w-8 text-slate-400" />
              </div>
            )}
            <span className="mt-1 text-[9px] font-semibold text-slate-600">Scan at Triage</span>
          </div>
        </div>

        <div className="mt-3 space-y-1 text-center text-[10px] text-slate-700">
          <p className="font-bold text-amber-800">
            Please reach Triage Room 30 mins before ETA / कृपया अनुमानित समय से 30 मिनट पहले ट्राइएज पहुँचें।
          </p>
          <p className="flex items-center justify-center gap-1 text-emerald-700">
            <ShieldCheck className="h-3 w-3" /> DPDPA 2023 Consent Verified •{' '}
            {formatIstDateTime(appointment.created_at)}
          </p>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={handleThermalPrint}>
          <Printer className="h-4 w-4" />
          Print 80mm Purja
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => downloadDigitalPurjaPdf(appointment)}
        >
          <Download className="h-4 w-4" />
          Download PDF Purja
        </Button>
        <Link href={`/track/${appointment.reference_no}`}>
          <Button type="button" size="sm">
            <ExternalLink className="h-4 w-4" />
            Live Queue Tracker
          </Button>
        </Link>
      </div>
    </div>
  );
}
