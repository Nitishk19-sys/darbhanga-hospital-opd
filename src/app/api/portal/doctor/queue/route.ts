import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';
import { queueActionSchema } from '@/lib/validators';

export async function POST(request: Request) {
  try {
    const doctorUser = assertRoles(await getCurrentStaffSessionUser(), ['DOCTOR', 'ADMIN']);
    const body = await request.json();
    const parsed = queueActionSchema.parse(body);

    const repo = getHospitalRepository();
    const result = await repo.performDoctorQueueAction(parsed, doctorUser);
    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
