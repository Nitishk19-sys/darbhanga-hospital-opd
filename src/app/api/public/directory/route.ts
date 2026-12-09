import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const repo = getHospitalRepository();
    const directory = await repo.getPublicHospitalDirectory();
    return NextResponse.json(directory);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
