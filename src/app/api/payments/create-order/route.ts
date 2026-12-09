import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';
import { createOnlineOrderSchema } from '@/lib/validators';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createOnlineOrderSchema.parse(body);

    const repo = getHospitalRepository();
    const result = await repo.createPendingOnlineOrder(parsed);
    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
