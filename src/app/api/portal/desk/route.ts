import { NextResponse, type NextRequest } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';
import { phoneSchema, walkInAppointmentSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = assertRoles(await getCurrentStaffSessionUser(), ['RECEPTIONIST', 'ADMIN']);
    void user;

    const phone = phoneSchema.parse(request.nextUrl.searchParams.get('phone') || '');
    const repo = getHospitalRepository();
    const result = await repo.lookupFamilyByPhone(phone, true);
    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = assertRoles(await getCurrentStaffSessionUser(), ['RECEPTIONIST', 'ADMIN']);
    const body = await request.json();
    const parsed = walkInAppointmentSchema.parse(body);

    const repo = getHospitalRepository();
    const appointment = await repo.createWalkInAppointment(parsed, actor);
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
