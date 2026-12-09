import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { getTodayIstDateString } from '@/lib/queue-engine';
import { assertRoles } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const updateDoctorSchema = z.object({
  doctor_id: z.string().uuid(),
  consultation_fee: z.coerce.number().int().min(0).max(10000).optional(),
  opd_timings: z.string().trim().min(3).max(80).optional(),
  active: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const adminUser = assertRoles(await getCurrentStaffSessionUser(), ['ADMIN']);
    const date = request.nextUrl.searchParams.get('date') || getTodayIstDateString();
    const repo = getHospitalRepository();
    const analytics = await repo.getAdminAnalytics(date, adminUser);
    return NextResponse.json(analytics);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const adminUser = assertRoles(await getCurrentStaffSessionUser(), ['ADMIN']);
    const body = await request.json();
    const parsed = updateDoctorSchema.parse(body);

    const repo = getHospitalRepository();
    const updated = await repo.updateDoctorConfig(
      parsed.doctor_id,
      {
        consultation_fee: parsed.consultation_fee,
        opd_timings: parsed.opd_timings,
        active: parsed.active,
      },
      adminUser
    );
    return NextResponse.json({ doctor: updated });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
