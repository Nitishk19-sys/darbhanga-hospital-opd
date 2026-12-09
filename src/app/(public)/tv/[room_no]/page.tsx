import Link from 'next/link';
import { TvDisplayClient } from '@/components/tv-display-client';
import { Button } from '@/components/ui/button';
import { getHospitalRepository } from '@/lib/db/hospital-service';

export const dynamic = 'force-dynamic';

export default async function RoomTvDisplayPage({
  params,
}: {
  params: Promise<{ room_no: string }>;
}) {
  const { room_no } = await params;
  const repo = getHospitalRepository();

  try {
    const initialData = await repo.getRoomTvState(decodeURIComponent(room_no));
    return <TvDisplayClient initialData={initialData} />;
  } catch {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <h1 className="text-2xl font-bold">Room {room_no} Queue Display Not Found</h1>
        <p className="mt-2 text-sm text-slate-400">Active OPD rooms: 101, 102, 103, 104.</p>
        <Link href="/tv/101" className="mt-4">
          <Button>Open Room 101 TV Display</Button>
        </Link>
      </div>
    );
  }
}
