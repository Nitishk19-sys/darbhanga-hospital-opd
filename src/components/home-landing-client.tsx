'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Clock,
  HeartPulse,
  MapPin,
  MonitorPlay,
  Phone,
  Search,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { BookingWizard } from '@/components/booking-wizard';
import { HospitalNavbar } from '@/components/hospital-navbar';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PublicDoctorSummary } from '@/lib/db/repository-types';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import type { Department } from '@/types/hospital';

interface HomeLandingClientProps {
  departments: Department[];
  doctors: PublicDoctorSummary[];
}

export function HomeLandingClient({ departments, doctors }: HomeLandingClientProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || '');
  const [trackRefInput, setTrackRefInput] = useState('');

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackRefInput.trim().toUpperCase();
    if (cleaned) {
      router.push(`/track/${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <HospitalNavbar />

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b bg-teal-950 text-white">
          <div className="absolute inset-0">
            <Image
              src="/hospital-banner.jpg"
              alt={HOSPITAL_INFO.nameEn}
              fill
              priority
              sizes="100vw"
              className="object-cover opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-teal-950/95 via-teal-950/85 to-teal-900/60" />
          </div>

          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:py-16 lg:grid-cols-12">
            <div className="min-w-0 space-y-5 lg:col-span-7">
              <Badge className="border-teal-400/40 bg-teal-800/80 text-teal-100">
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                {t.heroBadge}
              </Badge>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                {t.heroTitle}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-teal-100 sm:text-base">
                {t.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a href="#book-opd">
                  <Button size="lg" className="bg-emerald-500 text-slate-950 hover:bg-emerald-400">
                    {t.ctaBookNow}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </a>
                <Link href="/tv/101">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-teal-300/40 bg-white/10 text-white hover:bg-white/20"
                  >
                    <MonitorPlay className="h-4 w-4" />
                    {t.navTvDisplay} (Room 101)
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 text-xs sm:grid-cols-3 sm:text-sm">
                <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                  <p className="text-teal-200">Address / पता</p>
                  <p className="mt-0.5 font-semibold">Darbhanga, Bihar - 846004</p>
                </div>
                <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                  <p className="text-teal-200">24x7 Helpline</p>
                  <p className="mt-0.5 font-semibold">{HOSPITAL_INFO.helpline}</p>
                </div>
                <div className="col-span-2 rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm sm:col-span-1">
                  <p className="text-teal-200">ABDM Facility ID</p>
                  <p className="mt-0.5 font-mono font-semibold">{HOSPITAL_INFO.abdmFacilityId}</p>
                </div>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <Card className="border-white/20 bg-white/95 text-slate-900 shadow-2xl backdrop-blur">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-teal-950">
                    <Activity className="h-5 w-5 text-teal-700" />
                    {t.ctaTrackToken}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleTrackSubmit} className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="Enter Purja Ref (e.g., DBH-2026-0105)"
                        value={trackRefInput}
                        onChange={(e) => setTrackRefInput(e.target.value)}
                        className="pl-9 font-mono uppercase"
                        data-testid="quick-track-input"
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      Check Live Queue & ETA
                    </Button>
                  </form>

                  <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-xs text-slate-700">
                    <p className="font-bold text-teal-900">Sample Live Token (Demo):</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      <Link href="/track/DBH-2026-0105" className="font-mono font-semibold text-teal-700 underline">
                        DBH-2026-0105 (Room 101)
                      </Link>
                      <span>•</span>
                      <Link href="/track/DBH-2026-0401" className="font-mono font-semibold text-teal-700 underline">
                        DBH-2026-0401 (Room 104)
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Departments Section */}
        <section className="mx-auto max-w-7xl px-4 py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">{t.departmentsTitle}</h2>
              <p className="text-sm text-slate-600">{t.departmentsSubtitle}</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {departments.map((dept) => (
              <Card key={dept.id} className="border-slate-200 transition-shadow hover:shadow-md">
                <CardContent className="pt-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                      <HeartPulse className="h-5 w-5" />
                    </span>
                    <Badge variant="secondary">₹{dept.base_fee}</Badge>
                  </div>
                  <h3 className="font-bold text-slate-900">
                    {locale === 'hi' ? dept.name_hi : dept.name_en}
                  </h3>
                  <p className="text-xs font-medium text-teal-700">
                    {locale === 'hi' ? dept.name_en : dept.name_hi}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                    {locale === 'hi' ? dept.description_hi : dept.description_en}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Doctors Directory */}
        <section className="mx-auto max-w-7xl px-4 py-6">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold text-slate-900">{t.doctorsTitle}</h2>
            <p className="text-sm text-slate-600">{t.doctorsSubtitle}</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {doctors.map((doc) => (
              <Card
                key={doc.id}
                className={`overflow-hidden transition-all ${
                  selectedDoctorId === doc.id ? 'border-2 border-teal-600 shadow-md' : 'border-slate-200'
                }`}
              >
                <div className="relative aspect-[3/4] w-full bg-slate-100">
                  <Image
                    src={doc.avatar_url || '/doctors/dr-verma.jpg'}
                    alt={doc.full_name}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-top"
                  />
                  <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                    <Badge className="bg-teal-900/90 text-white">
                      {t.roomLabel} {doc.room_no}
                    </Badge>
                    <Badge variant="success">Serving #{doc.current_serving_token}</Badge>
                  </div>
                </div>
                <CardContent className="space-y-2.5 pt-4">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      {locale === 'hi' && doc.full_name_hi ? doc.full_name_hi : doc.full_name}
                    </h3>
                    <p className="text-xs font-semibold text-teal-700">
                      {locale === 'hi' ? doc.department_name_hi : doc.department_name_en}
                    </p>
                    <p className="text-[11px] text-slate-500">{doc.qualification}</p>
                    <p className="text-[11px] text-slate-500">Reg: {doc.registration_no}</p>
                  </div>
                  <div className="flex items-center justify-between border-t pt-2 text-xs">
                    <span className="flex items-center gap-1 text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-teal-700" />
                      {doc.opd_timings}
                    </span>
                    <span className="font-extrabold text-teal-900">₹{doc.consultation_fee}</span>
                  </div>
                  <a href="#book-opd" className="block">
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedDoctorId === doc.id ? 'default' : 'outline'}
                      className="w-full"
                      onClick={() => setSelectedDoctorId(doc.id)}
                    >
                      <Stethoscope className="h-3.5 w-3.5" />
                      Book Token ({doc.waiting_count} waiting)
                    </Button>
                  </a>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Booking Wizard */}
        <section className="mx-auto max-w-5xl px-4 py-10">
          <BookingWizard
            departments={departments}
            doctors={doctors}
            selectedDoctorId={selectedDoctorId}
            onSelectDoctorId={setSelectedDoctorId}
          />
        </section>
      </main>

      <footer className="border-t bg-slate-900 py-8 text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
          <div className="space-y-1 text-xs">
            <p className="text-sm font-bold text-white">{HOSPITAL_INFO.nameEn}</p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-teal-400" />
              {HOSPITAL_INFO.addressEn}
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-teal-400" />
              OPD: {HOSPITAL_INFO.helpline} | Emergency: {HOSPITAL_INFO.emergency}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <Link href="/portal/login" className="hover:text-white underline">
              Staff / Doctor Login
            </Link>
            <Link href="/tv/101" className="hover:text-white underline">
              Waiting Lounge TV
            </Link>
            <span className="text-slate-400">DPDPA 2023 & ABDM Ready</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
