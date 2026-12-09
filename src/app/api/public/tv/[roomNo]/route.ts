import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomNo: string }> }
) {
  try {
    const { roomNo } = await context.params;
    const repo = getHospitalRepository();
    const data = await repo.getRoomTvState(roomNo);
    return NextResponse.json(data);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
