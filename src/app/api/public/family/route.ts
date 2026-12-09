import { NextResponse, type NextRequest } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';
import { phoneSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const phoneParam = request.nextUrl.searchParams.get('phone') || '';
    const phone = phoneSchema.parse(phoneParam);

    const repo = getHospitalRepository();
    const result = await repo.lookupFamilyByPhone(phone, false);

    // Privacy safeguard: sanitize ABHA ID on public unauthenticated phone lookup
    return NextResponse.json({
      ...result,
      patients: result.patients.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        age: p.age,
        gender: p.gender,
        uhid: p.uhid,
        abha_id: p.abha_id ? `**********${p.abha_id.slice(-4)}` : null,
      })),
    });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
