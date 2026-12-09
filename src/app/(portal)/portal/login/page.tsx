'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isSupabaseBackendActive } from '@/lib/auth-client-check';
import { HOSPITAL_INFO } from '@/lib/hospital-config';

const DEMO_ACCOUNTS = [
  {
    role: 'Doctor (Cardiology - Room 101)',
    email: 'dr.verma@darbhangahospital.in',
    pass: 'DoctorOpd@2026',
  },
  {
    role: 'Doctor (Gen Med - Room 104)',
    email: 'dr.mishra@darbhangahospital.in',
    pass: 'DoctorOpd@2026',
  },
  {
    role: 'Nurse (Triage Desk)',
    email: 'nurse.anita@darbhangahospital.in',
    pass: 'NurseTriage@2026',
  },
  {
    role: 'Reception (Walk-In Desk)',
    email: 'desk@darbhangahospital.in',
    pass: 'DeskOpd@2026',
  },
  {
    role: 'Hospital Superadmin',
    email: 'admin@darbhangahospital.in',
    pass: 'HospitalAdmin@2026',
  },
];

export default function PortalLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }
      router.push(data.redirect_to || '/portal/doctor');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  const showDemoPanel = !isSupabaseBackendActive();

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-950 via-slate-900 to-teal-900 p-4">
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center py-8">
        <div className="mb-6 flex w-full items-center justify-between text-teal-100">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            Public OPD Home
          </Link>
          <span className="text-xs font-medium text-teal-300">
            Darbhanga, Bihar - {HOSPITAL_INFO.pinCode}
          </span>
        </div>

        <div className={`grid w-full gap-6 ${showDemoPanel ? 'md:grid-cols-12' : 'max-w-lg'}`}>
          <Card className={`border-0 shadow-2xl ${showDemoPanel ? 'md:col-span-7' : ''}`}>
            <CardHeader className="space-y-2 border-b bg-slate-50/70">
              <div className="flex items-center gap-3">
                <Image
                  src="/logo.png"
                  alt={HOSPITAL_INFO.nameEn}
                  width={44}
                  height={44}
                  className="h-11 w-11 rounded-xl border bg-white p-1 object-contain"
                />
                <div>
                  <CardTitle className="text-xl text-teal-950">Hospital Staff Portal</CardTitle>
                  <CardDescription>
                    Role-Based Secure EMR Access • {HOSPITAL_INFO.nameEn}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-6">
              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-email">Hospital Staff Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="staff-email"
                      data-testid="login-email-input"
                      type="email"
                      required
                      placeholder="doctor@darbhangahospital.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="staff-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="staff-password"
                      data-testid="login-password-input"
                      type="password"
                      required
                      placeholder="Enter staff password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={loading}
                  data-testid="login-submit-btn"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Sign In to Clinical Portal
                </Button>
              </form>
            </CardContent>
          </Card>

          {showDemoPanel && (
            <Card className="border-teal-700/40 bg-slate-900/80 text-white shadow-xl backdrop-blur md:col-span-5">
              <CardHeader>
                <CardTitle className="text-base text-teal-300">Demo Evaluation Credentials</CardTitle>
                <CardDescription className="text-xs text-slate-300">
                  Click any staff role below to pre-fill seeded hospital credentials (local evaluation mode).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError(null);
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 text-left text-xs transition hover:border-teal-400 hover:bg-slate-800"
                  >
                    <p className="font-bold text-teal-200">{acc.role}</p>
                    <p className="font-mono text-[11px] text-slate-300">{acc.email}</p>
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
