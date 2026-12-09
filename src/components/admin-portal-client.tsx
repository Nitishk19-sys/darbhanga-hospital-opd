'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Clock,
  IndianRupee,
  MonitorPlay,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatInr } from '@/lib/utils';
import type { AdminAnalyticsData } from '@/types/hospital';

interface AdminPortalClientProps {
  initialData: AdminAnalyticsData;
}

export function AdminPortalClient({ initialData }: AdminPortalClientProps) {
  const [data, setData] = useState<AdminAnalyticsData>(initialData);
  const [date, setDate] = useState(initialData.date);
  const [loading, setLoading] = useState(false);
  const [savingDoctorId, setSavingDoctorId] = useState<string | null>(null);

  const reload = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/portal/admin?date=${encodeURIComponent(targetDate)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        setData((await res.json()) as AdminAnalyticsData);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateDoctor = async (
    doctorId: string,
    updates: { consultation_fee?: number; active?: boolean }
  ) => {
    setSavingDoctorId(doctorId);
    try {
      const res = await fetch('/api/portal/admin', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctor_id: doctorId, ...updates }),
      });
      if (res.ok) {
        await reload();
      }
    } finally {
      setSavingDoctorId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Hospital Operations & Financial Audit
          </h1>
          <p className="text-sm text-slate-600">
            Darbhanga Multi-Speciality Hospital • Real-time OPD footfall, Razorpay vs Cash audit & doctor metrics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              void reload(e.target.value);
            }}
            className="w-44 bg-white"
          />
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold uppercase">Daily OPD Footfall</span>
              <Users className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-3xl font-black text-slate-900">{data.summary.total_appointments}</p>
            <p className="mt-1 text-xs text-slate-600">
              Online: {data.summary.online_bookings} • Walk-In: {data.summary.walk_in_bookings}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold uppercase">OPD Revenue Collected</span>
              <IndianRupee className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-3xl font-black text-emerald-800">
              {formatInr(data.summary.total_revenue_inr)}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Razorpay: {formatInr(data.summary.online_revenue_inr)} • Counter:{' '}
              {formatInr(data.summary.counter_revenue_inr)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold uppercase">Avg Consult Duration</span>
              <Clock className="h-4 w-4 text-indigo-700" />
            </div>
            <p className="mt-2 text-3xl font-black text-indigo-900">
              {data.summary.avg_consult_minutes} min
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Completed: {data.summary.completed_consults} visits
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold uppercase">Triage Ready Queue</span>
              <Activity className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-3xl font-black text-slate-900">
              {data.summary.vitals_done_waiting}
            </p>
            <p className="mt-1 text-xs text-slate-600">Patients cleared by Nurse Triage</p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Audit + Department Volume */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-teal-700" />
              Revenue Audit by Payment Mode
            </CardTitle>
            <CardDescription>Verified Razorpay vs Reception Counter collections</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.by_payment_mode.map((pm) => (
              <div
                key={pm.payment_mode}
                className="flex items-center justify-between rounded-xl border bg-slate-50 p-3 text-sm"
              >
                <div>
                  <p className="font-bold text-slate-900">{pm.payment_mode}</p>
                  <p className="text-xs text-slate-500">{pm.count} transactions</p>
                </div>
                <span className="text-lg font-extrabold text-teal-900">
                  {formatInr(pm.revenue_inr)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Department Volume Distribution</CardTitle>
            <CardDescription>Patient footfall & completion across 5 core departments</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.by_department.map((dept) => (
              <div key={dept.department_id} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-slate-800">{dept.name_en}</span>
                  <span className="text-xs font-bold text-slate-600">
                    {dept.total_patients} pts ({dept.completed} done) • {formatInr(dept.revenue_inr)}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-teal-700"
                    style={{
                      width: `${
                        data.summary.total_appointments > 0
                          ? Math.round((dept.total_patients / data.summary.total_appointments) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Doctor Metrics & Shift Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Doctor Performance & Shift Pricing Management</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-4">Doctor</th>
                <th className="py-2.5 pr-4">Room / Dept</th>
                <th className="py-2.5 pr-4">Serving</th>
                <th className="py-2.5 pr-4">Rolling Avg</th>
                <th className="py-2.5 pr-4">Volume</th>
                <th className="py-2.5 pr-4">Revenue</th>
                <th className="py-2.5 pr-4">OPD Fee</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.doctor_metrics.map((doc) => (
                <tr key={doc.doctor_id}>
                  <td className="py-3 pr-4">
                    <p className="font-bold text-slate-900">{doc.full_name}</p>
                    <p className="text-xs text-slate-500">{doc.opd_timings}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant="outline">Rm {doc.room_no}</Badge>
                    <p className="mt-0.5 text-xs text-slate-600">{doc.department_name}</p>
                  </td>
                  <td className="py-3 pr-4 font-bold text-teal-800">
                    #{doc.current_serving_token}
                    {doc.is_paused && (
                      <Badge variant="warning" className="ml-1.5 text-[10px]">
                        Paused
                      </Badge>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-semibold">{doc.rolling_avg_minutes} min</td>
                  <td className="py-3 pr-4">
                    {doc.completed_tokens} / {doc.total_tokens}
                  </td>
                  <td className="py-3 pr-4 font-bold text-emerald-800">
                    {formatInr(doc.revenue_inr)}
                  </td>
                  <td className="py-3 pr-4 font-semibold">₹{doc.consultation_fee}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      <Link href={`/tv/${doc.room_no}`}>
                        <Button size="sm" variant="outline">
                          <MonitorPlay className="h-3.5 w-3.5" />
                          TV
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant={doc.active ? 'secondary' : 'default'}
                        disabled={savingDoctorId === doc.doctor_id}
                        onClick={() =>
                          void handleUpdateDoctor(doc.doctor_id, { active: !doc.active })
                        }
                      >
                        {doc.active ? 'Active' : 'Inactive'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
