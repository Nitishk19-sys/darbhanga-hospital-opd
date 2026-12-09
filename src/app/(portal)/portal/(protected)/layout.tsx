import { redirect } from 'next/navigation';
import { PortalShell } from '@/components/portal-shell';
import { getCurrentStaffSessionUser } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function ProtectedPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentStaffSessionUser();
  if (!user) {
    redirect('/portal/login');
  }

  return <PortalShell user={user}>{children}</PortalShell>;
}
