import { NextResponse } from 'next/server';
import { isSupabaseBackendActive } from '@/lib/auth';
import { getHospitalRepository } from '@/lib/db/hospital-service';
import { jsonErrorResponse } from '@/lib/db/errors';

export async function GET() {
  try {
    const repo = getHospitalRepository();
    const { departments, doctors } = await repo.getPublicHospitalDirectory();
    return NextResponse.json({
      status: 'ok',
      hospital: 'Darbhanga Multi-Speciality Hospital (PIN: 846004)',
      backend: isSupabaseBackendActive() ? 'supabase' : 'local-postgres',
      departments_count: departments.length,
      doctors_count: doctors.length,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
