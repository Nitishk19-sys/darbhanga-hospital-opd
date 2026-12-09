import { redirect } from 'next/navigation';
import { TriagePortalClient } from '@/components/triage-portal-client';
import { getPortalHomeForRole, isRouteAllowedForRole } from '@/lib/auth';
import { getCurrentStaffSessionUser } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function NurseTriagePage() {
  const user = await getCurrentStaffSessionUser();
  if (!user) redirect('/portal/login');
  if (!isRouteAllowedForRole('/portal/triage', user.role)) {
    redirect(getPortalHomeForRole(user.role));
  }

  return <TriagePortalClient />;
}
