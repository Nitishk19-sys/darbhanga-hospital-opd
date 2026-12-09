import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { assertRoles } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const historyQuerySchema = z.object({
  patient_id: z.string().uuid('Valid patient_id UUID is required'),
  q: z.string().max(120).optional().default(''),
});

export async function GET(request: NextRequest) {
  try {
    const actorUser = assertRoles(await getCurrentStaffSessionUser(), ['DOCTOR', 'ADMIN']);
    const parsed = historyQuerySchema.parse({
      patient_id: request.nextUrl.searchParams.get('patient_id') || '',
      q: request.nextUrl.searchParams.get('q') || '',
    });

    const repo = getHospitalRepository();
    const records = await repo.searchPatientMedicalHistory(parsed.patient_id, parsed.q, actorUser);
    return NextResponse.json({ records });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
