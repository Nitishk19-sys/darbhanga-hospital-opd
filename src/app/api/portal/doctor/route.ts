import { NextResponse, type NextRequest } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const doctorUser = assertRoles(await getCurrentStaffSessionUser(), ['DOCTOR', 'ADMIN']);
    const date = request.nextUrl.searchParams.get('date') || undefined;
    const repo = getHospitalRepository();
    const data = await repo.getDoctorConsoleData(doctorUser, date);
    return NextResponse.json(data);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
