import { HomeLandingClient } from '@/components/home-landing-client';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function PublicHomePage() {
  const repo = getHospitalRepository();
  const { departments, doctors } = await repo.getPublicHospitalDirectory();

  return <HomeLandingClient departments={departments} doctors={doctors} />;
}
