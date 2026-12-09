import { redirect } from 'next/navigation';
import { AdminPortalClient } from '@/components/admin-portal-client';
import { getPortalHomeForRole, isRouteAllowedForRole } from '@/lib/auth';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';
import { getTodayIstDateString } from '@/lib/queue-engine';

export const dynamic = 'force-dynamic';

export default async function HospitalAdminPage() {
  const user = await getCurrentStaffSessionUser();
  if (!user) redirect('/portal/login');
  if (!isRouteAllowedForRole('/portal/admin', user.role)) {
    redirect(getPortalHomeForRole(user.role));
  }

  const repo = getHospitalRepository();
  const initialData = await repo.getAdminAnalytics(getTodayIstDateString(), user);

  return <AdminPortalClient initialData={initialData} />;
}
