import Link from 'next/link';
import { LiveTrackerClient } from '@/components/live-tracker-client';
import { HospitalNavbar } from '@/components/hospital-navbar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function TrackQueuePage({
  params,
}: {
  params: Promise<{ reference_no: string }>;
}) {
  const { reference_no } = await params;
  const repo = getHospitalRepository();

  try {
    const initialData = await repo.getPublicTrackByReference(decodeURIComponent(reference_no));
    return <LiveTrackerClient initialData={initialData} />;
  } catch {
    return (
      <div className="min-h-screen bg-slate-50">
        <HospitalNavbar />
        <main className="mx-auto max-w-lg px-4 py-16">
          <Card>
            <CardContent className="space-y-4 pt-6 text-center">
              <h1 className="text-xl font-bold text-slate-900">Purja Reference Not Found</h1>
              <p className="text-sm text-slate-600">
                No OPD appointment matched reference code{' '}
                <span className="font-mono font-bold">{reference_no}</span>.
              </p>
              <Link href="/">
                <Button>Return to OPD Home</Button>
              </Link>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }
}
