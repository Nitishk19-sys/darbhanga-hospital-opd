import { NextResponse } from 'next/server';
import { getCurrentStaffSessionUser } from '@/lib/db/hospital-service';

export async function GET() {
  const user = await getCurrentStaffSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user });
}
