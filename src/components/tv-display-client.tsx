'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PauseCircle, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useQueueRealtime } from '@/hooks/use-queue-realtime';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import { STATUS_LABELS } from '@/lib/i18n';
import type { RoomTVData } from '@/types/hospital';

interface TvDisplayClientProps {
  initialData: RoomTVData;
}

function playHospitalChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 pleasant clinical chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.5);
    });
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

export function TvDisplayClient({ initialData }: TvDisplayClientProps) {
  const [data, setData] = useState<RoomTVData>(initialData);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [chimeFlash, setChimeFlash] = useState(false);
  const prevTokenRef = useRef<number>(initialData.queue_state.current_serving_token);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/tv/${encodeURIComponent(data.room_no)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const latest = (await res.json()) as RoomTVData;
        const newToken = latest.queue_state.current_serving_token;
        if (newToken !== prevTokenRef.current && newToken > 0) {
          prevTokenRef.current = newToken;
          setChimeFlash(true);
          if (soundEnabled) playHospitalChime();
          setTimeout(() => setChimeFlash(false), 3000);
        }
        setData(latest);
      }
    } catch (err) {
      console.error('TV sync error:', err);
    }
  }, [data.room_no, soundEnabled]);

  const { status: realtimeStatus } = useQueueRealtime({
    roomNo: data.room_no,
    onQueueEvent: () => {
      void fetchLatest();
    },
  });

  useEffect(() => {
    prevTokenRef.current = initialData.queue_state.current_serving_token;
  }, [initialData.queue_state.current_serving_token]);

  const rooms = ['101', '102', '103', '104'];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Top Hospital Signage Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.png"
              alt={HOSPITAL_INFO.nameEn}
              width={48}
              height={48}
              className="h-12 w-12 rounded-xl bg-white p-1 object-contain"
            />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-2xl">
                {HOSPITAL_INFO.nameEn}
              </h1>
              <p className="text-xs text-teal-300">
                {HOSPITAL_INFO.nameHi} • {HOSPITAL_INFO.addressEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rooms.map((r) => (
              <Link key={r} href={`/tv/${r}`}>
                <Button
                  size="sm"
                  variant={r === data.room_no ? 'default' : 'outline'}
                  className={r === data.room_no ? 'bg-teal-600' : 'border-slate-700 bg-slate-800 text-slate-200'}
                >
                  Room {r}
                </Button>
              </Link>
            ))}

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-slate-700 bg-slate-800 text-slate-100"
              onClick={() => {
                setSoundEnabled((v) => !v);
                playHospitalChime();
              }}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4" />}
              <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
            </Button>

            <Badge
              variant={realtimeStatus === 'CONNECTED' ? 'success' : 'warning'}
              className="px-3 py-1"
              data-testid="tv-realtime-badge"
            >
              {realtimeStatus === 'CONNECTED' ? (
                <Wifi className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <WifiOff className="mr-1.5 h-3.5 w-3.5" />
              )}
              {realtimeStatus}
            </Badge>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {data.queue_state.is_paused && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-950/80 p-4 text-amber-100">
            <PauseCircle className="h-7 w-7 text-amber-400" />
            <span className="text-lg font-bold">
              OPD Queue Temporarily Paused (~{data.queue_state.pause_minutes} Mins) / ओपीडी कतार अस्थायी रूप से रुकी है
            </span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Now Serving Mega Board */}
          <div
            className={`rounded-3xl border-2 p-8 transition-all duration-500 lg:col-span-7 ${
              chimeFlash
                ? 'border-emerald-400 bg-gradient-to-br from-emerald-900 to-teal-950 shadow-[0_0_50px_rgba(16,185,129,0.4)]'
                : 'border-teal-700/70 bg-gradient-to-br from-slate-900 to-teal-950/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-teal-300">
                  OPD ROOM {data.room_no} • {data.department.name_en} ({data.department.name_hi})
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                  {data.doctor.full_name}
                </h2>
                <p className="text-sm text-slate-300">{data.doctor.qualification}</p>
              </div>
              {data.doctor.avatar_url && (
                <Image
                  src={data.doctor.avatar_url}
                  alt={data.doctor.full_name}
                  width={76}
                  height={96}
                  className="h-24 w-20 rounded-2xl border-2 border-teal-400/50 object-cover object-top"
                />
              )}
            </div>

            <div className="py-10 text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-emerald-300">
                NOW SERVING / अभी चल रहा टोकन
              </p>
              <div
                className="mt-4 text-8xl font-black tracking-tight text-white sm:text-9xl"
                data-testid="tv-serving-token"
              >
                #{data.queue_state.current_serving_token}
              </div>
              {data.currently_serving && (
                <p className="mt-4 text-lg font-semibold text-teal-200">
                  Patient: {data.currently_serving.patient_initials} • Ref:{' '}
                  <span className="font-mono">{data.currently_serving.reference_no}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-4 text-center text-sm">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-slate-400">Rolling Avg Consult</p>
                <p className="text-xl font-bold text-teal-300">
                  {data.queue_state.rolling_avg_minutes} mins
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-slate-400">Waiting in Queue</p>
                <p className="text-xl font-bold text-emerald-300">{data.waiting_count} patients</p>
              </div>
            </div>
          </div>

          {/* Right: Next 3 Upcoming Tokens */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900 p-6 lg:col-span-5">
            <div>
              <h3 className="text-lg font-extrabold uppercase tracking-wider text-teal-300">
                Next Upcoming / अगले 3 टोकन
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                कृपया टोकन आने से पहले नर्स ट्राइएज डेस्क पर जांच करा लें।
              </p>

              <div className="mt-5 space-y-4">
                {data.upcoming_tokens.length === 0 ? (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-8 text-center text-slate-400">
                    No upcoming tokens waiting in Room {data.room_no}.
                  </div>
                ) : (
                  data.upcoming_tokens.map((tok, idx) => {
                    const st = STATUS_LABELS[tok.status] || STATUS_LABELS.WAITING;
                    return (
                      <div
                        key={tok.reference_no}
                        className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/80 p-4"
                        data-testid={`tv-upcoming-${idx}`}
                      >
                        <div className="flex items-center gap-4">
                          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-900/80 text-3xl font-black text-white">
                            #{tok.token_number}
                          </span>
                          <div>
                            <p className="font-mono text-sm font-bold text-slate-200">
                              {tok.reference_no} ({tok.patient_initials})
                            </p>
                            <span className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.badgeClass}`}>
                              {st.en}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-slate-400">ETA</p>
                          <p className="text-lg font-bold text-emerald-300">~{tok.eta_minutes}m</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-teal-900 bg-teal-950/50 p-4 text-center text-xs text-teal-200">
              Book OPD Purja Online at Home • Emergency: {HOSPITAL_INFO.emergency}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
