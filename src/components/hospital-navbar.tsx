'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Globe, MonitorPlay, PhoneCall, ShieldCheck, TicketCheck } from 'lucide-react';
import { useLanguage } from '@/components/providers/language-provider';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import { Button } from '@/components/ui/button';

export function HospitalNavbar() {
  const { locale, toggleLocale, t } = useLanguage();

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="bg-teal-900 px-3 py-1.5 text-xs text-teal-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-1.5">
          <span className="min-w-0 max-w-full break-words font-medium sm:truncate">
            {locale === 'hi' ? HOSPITAL_INFO.addressHi : HOSPITAL_INFO.addressEn}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 font-semibold">
            <PhoneCall className="h-3.5 w-3.5" />
            {t.helplineLabel}: {HOSPITAL_INFO.helpline}
          </span>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <Image
            src="/logo.png"
            alt={HOSPITAL_INFO.nameEn}
            width={44}
            height={44}
            priority
            className="h-10 w-10 rounded-xl border border-teal-100 object-contain sm:h-11 sm:w-11"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight text-teal-950 sm:text-base">
              {t.hospitalName}
            </p>
            <p className="truncate text-[11px] font-medium text-teal-700 sm:text-xs">
              {t.hospitalTagline} • PIN {HOSPITAL_INFO.pinCode}
            </p>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link href="/#book-opd" className="hidden md:inline-flex">
            <Button variant="ghost" size="sm">
              {t.navBookOpd}
            </Button>
          </Link>
          <Link href="/track/DBH-2026-0105" className="hidden sm:inline-flex">
            <Button variant="ghost" size="sm">
              <TicketCheck className="h-4 w-4 text-teal-700" />
              {t.navTrackQueue}
            </Button>
          </Link>
          <Link href="/tv/101" className="hidden lg:inline-flex">
            <Button variant="ghost" size="sm">
              <MonitorPlay className="h-4 w-4 text-teal-700" />
              {t.navTvDisplay}
            </Button>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleLocale}
            aria-label="Toggle Hindi and English language"
            data-testid="language-toggle"
            className="border-teal-200 bg-teal-50/70 text-teal-900 hover:bg-teal-100"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{locale === 'en' ? 'हिंदी' : 'English'}</span>
          </Button>

          <Link href="/portal/login">
            <Button size="sm" variant="default">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.navStaffPortal}</span>
              <span className="sm:hidden">Staff</span>
            </Button>
          </Link>
        </nav>
      </div>
    </header>
  );
}
