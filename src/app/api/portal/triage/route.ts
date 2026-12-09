import { NextResponse, type NextRequest } from 'next/server';
import { AppError, jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';
import { vitalsSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    assertRoles(await getCurrentStaffSessionUser(), ['NURSE', 'ADMIN']);
    const q = request.nextUrl.searchParams.get('q') || '';
    if (!q.trim()) {
      throw new AppError('Provide QR payload or reference number (?q=DBH-...)', 400, 'QUERY_REQUIRED');
    }

    const repo = getHospitalRepository();
    const appointment = await repo.findAppointmentForTriage(q);
    return NextResponse.json({ appointment });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const nurseUser = assertRoles(await getCurrentStaffSessionUser(), ['NURSE', 'ADMIN']);
    const body = await request.json();
    const parsed = vitalsSchema.parse(body);

    const repo = getHospitalRepository();
    const result = await repo.submitTriageVitals(parsed, nurseUser);
    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
