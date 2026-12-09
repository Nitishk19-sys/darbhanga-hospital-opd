import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ referenceNo: string }> }
) {
  try {
    const { referenceNo } = await context.params;
    const repo = getHospitalRepository();
    const data = await repo.getPublicTrackByReference(referenceNo);
    return NextResponse.json(data);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
