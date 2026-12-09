import { redirect } from 'next/navigation';
import { DoctorPortalClient } from '@/components/doctor-portal-client';
import { getPortalHomeForRole, isRouteAllowedForRole } from '@/lib/auth';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function DoctorConsolePage() {
  const user = await getCurrentStaffSessionUser();
  if (!user) redirect('/portal/login');
  if (!isRouteAllowedForRole('/portal/doctor', user.role)) {
    redirect(getPortalHomeForRole(user.role));
  }

  const repo = getHospitalRepository();
  const initialData = await repo.getDoctorConsoleData(user);

  return <DoctorPortalClient initialData={initialData} />;
}
