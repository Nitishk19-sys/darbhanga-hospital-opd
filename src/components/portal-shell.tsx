'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  ClipboardList,
  LogOut,
  MonitorPlay,
  Stethoscope,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HOSPITAL_INFO } from '@/lib/hospital-config';
import type { AuthSessionUser } from '@/types/hospital';

interface PortalShellProps {
  user: AuthSessionUser;
  children: React.ReactNode;
}

export function PortalShell({ user, children }: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/portal/login');
    router.refresh();
  };

  const navItems = [
    { href: '/portal/desk', label: 'Reception Desk', roles: ['RECEPTIONIST', 'ADMIN'], icon: ClipboardList },
    { href: '/portal/triage', label: 'Nurse Triage', roles: ['NURSE', 'ADMIN'], icon: Activity },
    { href: '/portal/doctor', label: 'Doctor Console', roles: ['DOCTOR', 'ADMIN'], icon: Stethoscope },
    { href: '/portal/admin', label: 'Hospital Admin', roles: ['ADMIN'], icon: BarChart3 },
  ].filter((item) => item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="no-print sticky top-0 z-30 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <Image
                src="/logo.png"
                alt={HOSPITAL_INFO.nameEn}
                width={36}
                height={36}
                className="h-9 w-9 rounded-lg border object-contain"
              />
              <div>
                <p className="text-sm font-extrabold text-teal-950">{HOSPITAL_INFO.nameEn}</p>
                <p className="text-[11px] text-slate-500">Darbhanga, Bihar - {HOSPITAL_INFO.pinCode}</p>
              </div>
            </Link>

            <nav className="ml-2 hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link key={item.href} href={item.href}>
                    <Button size="sm" variant={active ? 'default' : 'ghost'}>
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Button>
                  </Link>
                );
              })}
              <Link href={`/tv/${user.room_no && /^\d+$/.test(user.room_no) ? user.room_no : '101'}`}>
                <Button size="sm" variant="ghost">
                  <MonitorPlay className="h-4 w-4 text-teal-700" />
                  Lounge TV
                </Button>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="text-right text-xs">
              <p className="font-bold text-slate-900">{user.full_name}</p>
              <div className="flex items-center justify-end gap-1.5">
                <Badge variant="secondary" className="text-[10px]">
                  {user.role}
                </Badge>
                {user.room_no && (
                  <span className="text-[11px] text-slate-500">Room {user.room_no}</span>
                )}
              </div>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={handleLogout} data-testid="portal-logout-btn">
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>
    </div>
  );
}
