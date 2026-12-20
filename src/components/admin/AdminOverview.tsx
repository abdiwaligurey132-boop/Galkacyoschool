import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../api';
import type { AnnouncementItem } from '../../types';
import { Avatar } from '../ui/Media';

interface OverviewData {
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number;
    totalSubjects: number;
    attendanceRate: number;
    presentToday: number;
    absentCountToday: number;
    lateToday: number;
    totalExpected: number;
    totalCollected: number;
    outstandingBalance: number;
  };
  absentToday: Array<{
    id: number;
    student_id: number;
    full_name: string;
    photo_url: string;
    student_code: string;
    class_name: string;
    section_name: string;
    parent_name: string;
    parent_phone: string;
    remarks: string;
  }>;
  attendanceTrend: Array<{ date: string; present: number; late: number; absent: number }>;
  feeByCategory: Array<{ category: string; collected: number }>;
  classDistribution: Array<{ name: string; students: number }>;
  announcements: AnnouncementItem[];
  today: string;
}

interface AdminOverviewProps {
  onNavigate: (tab: string) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ onNavigate }) => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<OverviewData>('/api/admin/overview')
      .then(setData)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load overview.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
        {error || 'Unable to load dashboard summary.'}
      </div>
    );
  }

  const s = data.stats;

  return (
    <div className="space-y-6">
      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <p className="text-xs text-slate-500">Enrolled Students</p>
          <p className="font-display font-bold text-3xl text-slate-900 mt-1 tabular-nums">{s.totalStudents}</p>
          <p className="text-xs text-slate-500 mt-2">{s.totalClasses} classes active</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('teachers')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <p className="text-xs text-slate-500">Faculty & Teachers</p>
          <p className="font-display font-bold text-3xl text-slate-900 mt-1 tabular-nums">{s.totalTeachers}</p>
          <p className="text-xs text-slate-500 mt-2">{s.totalSubjects} subjects offered</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <p className="text-xs text-slate-500">Today’s Attendance</p>
          <p className="font-display font-bold text-3xl text-slate-900 mt-1 tabular-nums">{s.attendanceRate}%</p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {s.presentToday} present · {s.lateToday} late · {s.absentCountToday} absent
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fees')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <p className="text-xs text-slate-500">Fees Collected</p>
          <p className="font-display font-bold text-3xl text-slate-900 mt-1 font-mono-num">
            {formatCurrency(s.totalCollected)}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-mono-num">
            {formatCurrency(s.outstandingBalance)} outstanding
          </p>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">Daily Attendance Trend</h2>
              <p className="text-xs text-slate-500">Present, late, and absent counts over recent school days</p>
            </div>
          </div>
          {data.attendanceTrend.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              No attendance records logged yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.attendanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={d => String(d).slice(5)} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="present" name="Present" stackId="1" stroke="#1d4ed8" fill="#bfdbfe" />
                  <Area type="monotone" dataKey="late" name="Late" stackId="1" stroke="#d97706" fill="#fde68a" />
                  <Area type="monotone" dataKey="absent" name="Absent" stackId="1" stroke="#dc2626" fill="#fecaca" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display font-semibold text-base text-slate-900">Enrollment by Class</h2>
          <p className="text-xs text-slate-500 mb-4">Registered students across active grades</p>
          {data.classDistribution.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Add classes and students to see distribution.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.classDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="students" name="Students" fill="#0f2942" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Absent Students Today + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <h2 className="font-display font-semibold text-base text-slate-900">
                Absent Students Today
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">({formatDate(data.today)})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium school-primary-text hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Manage Attendance
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {data.absentToday.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              No absent students recorded for today.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.absentToday.map(st => (
                <div key={st.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={st.photo_url} name={st.full_name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{st.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {st.class_name}{st.section_name ? ` ${st.section_name}` : ''} · {st.student_code}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-red-700">Absent</p>
                    <p className="text-xs text-slate-500 tabular-nums">{st.parent_phone || st.parent_name || '—'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display font-semibold text-base text-slate-900">Recent Announcements</h2>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="text-xs font-medium school-primary-text hover:underline whitespace-nowrap"
            >
              View All
            </button>
          </div>
          {data.announcements.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              No announcements posted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.announcements.map(a => (
                <div key={a.id} className="px-5 py-3.5">
                  <p className="text-xs text-slate-500 capitalize">
                    {a.audience}{a.class_name ? ` (${a.class_name})` : ''} · {formatDate(a.created_at)}
                  </p>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
