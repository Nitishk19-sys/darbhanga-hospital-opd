import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';
import { createPrescriptionSchema } from '@/lib/validators';

export async function POST(request: Request) {
  try {
    // Strictly restricted to licensed DOCTOR role (Nurses/Reception/Admin cannot author Rx)
    const doctorUser = assertRoles(await getCurrentStaffSessionUser(), ['DOCTOR']);
    const body = await request.json();
    const parsed = createPrescriptionSchema.parse(body);

    const repo = getHospitalRepository();
    const result = await repo.saveMedicalRecordPrescription(parsed, doctorUser);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
