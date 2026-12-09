import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import type { AppointmentDetailed, MedicalRecord } from '@/types/hospital';

export async function generateQrDataUrl(referenceNo: string, appointmentId?: string): Promise<string> {
  const payload = JSON.stringify({
    reference_no: referenceNo,
    ...(appointmentId ? { appointment_id: appointmentId } : {}),
  });
  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export async function downloadDigitalPurjaPdf(appt: AppointmentDetailed): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 148, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(HOSPITAL_INFO.nameEn, 10, 11);
  doc.setFontSize(8);
  doc.text(HOSPITAL_INFO.addressEn, 10, 17);
  doc.text(`Helpline: ${HOSPITAL_INFO.helpline} | ABDM Facility: ${HOSPITAL_INFO.abdmFacilityId}`, 10, 22);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('DIGITAL OPD PURJA / CONSULTATION TOKEN', 10, 36);

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(10, 40, 128, 30, 2, 2);
  doc.setFontSize(10);
  doc.text(`Reference No: ${appt.reference_no}`, 14, 48);
  doc.setFontSize(22);
  doc.setTextColor(15, 118, 110);
  doc.text(`TOKEN #${appt.token_number}`, 14, 60);
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Room No: ${appt.room_no}`, 82, 50);
  doc.text(`ETA: ~${appt.eta_minutes} mins`, 82, 58);
  doc.text(`Date: ${appt.appointment_date}`, 82, 65);

  const qrUrl = await generateQrDataUrl(appt.reference_no, appt.id);
  doc.addImage(qrUrl, 'PNG', 102, 74, 34, 34);

  doc.setFontSize(9.5);
  doc.text(`Patient: ${appt.patient.full_name} (${appt.patient.age}Y / ${appt.patient.gender})`, 10, 80);
  doc.text(`UHID: ${appt.patient.uhid}`, 10, 86);
  if (appt.patient.abha_id) {
    doc.text(`ABHA ID: ${appt.patient.abha_id}`, 10, 92);
  }
  doc.text(`Doctor: ${appt.doctor.full_name}`, 10, 99);
  doc.text(`Reg No: ${appt.doctor.registration_no || HOSPITAL_INFO.stateRegNo}`, 10, 105);
  doc.text(`Department: ${appt.department.name_en}`, 10, 111);
  doc.text(`Chief Complaint: ${appt.chief_complaint.slice(0, 48)}`, 10, 117);
  doc.text(`Fee Paid: INR ${appt.fee_amount} (${appt.payment_mode})`, 10, 123);

  doc.setFillColor(240, 253, 250);
  doc.rect(10, 132, 128, 22, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 118, 110);
  doc.text('IMPORTANT TRIAGE INSTRUCTION:', 13, 139);
  doc.setTextColor(30, 41, 59);
  doc.text('Please reach Triage Room 30 minutes before your scheduled ETA.', 13, 145);
  doc.text('DPDPA 2023 Consent Recorded | Scan QR at Nurse Triage Desk.', 13, 151);

  doc.save(`${appt.reference_no}-OPD-Purja.pdf`);
}

export async function downloadDigitalPrescriptionPdf(
  appt: AppointmentDetailed,
  record: MedicalRecord
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(HOSPITAL_INFO.nameEn, 14, 12);
  doc.setFontSize(9);
  doc.text(HOSPITAL_INFO.addressEn, 14, 19);
  doc.text(
    `Tel: ${HOSPITAL_INFO.helpline} | ABDM Facility ID: ${HOSPITAL_INFO.abdmFacilityId} | Reg: ${HOSPITAL_INFO.stateRegNo}`,
    14,
    25
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(`Dr. ${record.doctor_name_snapshot.replace(/^Dr\.?\s*/i, '')}`, 14, 42);
  doc.setFontSize(9);
  doc.text(`Reg No: ${record.doctor_reg_snapshot} | Dept: ${appt.department.name_en} (Room ${appt.room_no})`, 14, 48);
  doc.text(`Date: ${new Date(record.created_at).toLocaleString('en-IN')}`, 140, 42);
  doc.text(`Purja Ref: ${appt.reference_no}`, 140, 48);

  doc.line(14, 52, 196, 52);

  doc.setFontSize(10);
  doc.text(
    `Patient: ${appt.patient.full_name}  |  Age/Sex: ${appt.patient.age}Y / ${appt.patient.gender}  |  UHID: ${appt.patient.uhid}`,
    14,
    60
  );
  if (appt.vitals) {
    doc.setFontSize(9);
    doc.text(
      `Vitals: BP ${appt.vitals.bp_systolic}/${appt.vitals.bp_diastolic} mmHg | Pulse ${appt.vitals.pulse_bpm} bpm | Temp ${appt.vitals.temp_f} F | SPO2 ${appt.vitals.spo2}% | Wt ${appt.vitals.weight_kg} kg`,
      14,
      67
    );
  }

  doc.setFontSize(11);
  doc.setTextColor(15, 118, 110);
  doc.text('Clinical Diagnosis:', 14, 77);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(record.diagnosis, 14, 83, { maxWidth: 180 });

  let y = 95;
  doc.setFontSize(12);
  doc.setTextColor(15, 118, 110);
  doc.text('Rx (Prescribed Medications):', 14, y);
  y += 7;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  record.medications.forEach((med, index) => {
    doc.text(
      `${index + 1}. [${med.form}] ${med.name} — ${med.dosage} | ${med.frequency} | ${med.duration}`,
      16,
      y
    );
    y += 6;
    if (med.instructions) {
      doc.setFontSize(8.5);
      doc.text(`   Note: ${med.instructions}`, 18, y);
      doc.setFontSize(9.5);
      y += 5;
    }
  });

  if (record.lab_tests.length > 0) {
    y += 5;
    doc.setFontSize(10.5);
    doc.setTextColor(15, 118, 110);
    doc.text('Advised Lab Investigations:', 14, y);
    y += 6;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    doc.text(record.lab_tests.join(', '), 16, y, { maxWidth: 178 });
    y += 10;
  }

  if (record.clinical_notes) {
    y += 4;
    doc.setFontSize(10);
    doc.text(`Advice / Notes: ${record.clinical_notes}`, 14, y, { maxWidth: 180 });
    y += 12;
  }

  if (record.follow_up_date) {
    doc.text(`Follow-up Date: ${record.follow_up_date}`, 14, y + 4);
  }

  doc.line(14, 270, 196, 270);
  doc.setFontSize(8);
  doc.text(
    `Digitally Signed by ${record.doctor_name_snapshot} (${record.doctor_reg_snapshot}) | ${record.hospital_address_snapshot}`,
    14,
    277
  );

  doc.save(`${appt.reference_no}-Digital-Rx.pdf`);
}
