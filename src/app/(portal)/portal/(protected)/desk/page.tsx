import { redirect } from 'next/navigation';
import { DeskPortalClient } from '@/components/desk-portal-client';
import { getPortalHomeForRole, isRouteAllowedForRole } from '@/lib/auth';
import { getCurrentStaffSessionUser, getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function ReceptionDeskPage() {
  const user = await getCurrentStaffSessionUser();
  if (!user) redirect('/portal/login');
  if (!isRouteAllowedForRole('/portal/desk', user.role)) {
    redirect(getPortalHomeForRole(user.role));
  }

  const repo = getHospitalRepository();
  const { departments, doctors } = await repo.getPublicHospitalDirectory();

  return <DeskPortalClient departments={departments} doctors={doctors} />;
}
