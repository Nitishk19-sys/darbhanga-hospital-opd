import { NextResponse } from 'next/server';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';
import { verifyRazorpayPaymentSchema } from '@/lib/validators';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifyRazorpayPaymentSchema.parse(body);

    const repo = getHospitalRepository();
    const appointment = await repo.verifyRazorpayAndFinalizeAppointment(parsed);
    return NextResponse.json({ appointment });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
