import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  Award,
  BookOpen,
  Clock,
  DollarSign,
  Megaphone,
  UserCircle,
  LogOut,
  Menu,
  X,
  Download,
  Printer,
  FileText,
  Check,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import type { AnnouncementItem, AuthUser, ReceiptData, ReportCardData, SchoolSettings } from '../types';
import { apiRequest, formatCurrency, formatDate } from '../api';
import { Avatar, SchoolBrandMark } from './ui/Media';
import { ReportCardPrint } from './ui/ReportCardPrint';
import { ReceiptPrint } from './ui/ReceiptPrint';

interface StudentDashboardData {
  profile: {
    id: number; student_code: string; full_name: string; username: string; email: string;
    phone: string; photo_url: string; gender: string; dob: string; address: string;
    class_name: string; section_name: string; class_room: string;
    parent_name: string; parent_phone: string; academic_year_name: string; semester: string;
  };
  subjects: Array<{ id: number; name: string; code: string; credits: number; teacher_name: string }>;
  attendance: Array<{ date: string; status: string; remarks: string }>;
  attendanceSummary: { Present: number; Absent: number; Late: number; totalDays: number; rate: number };
  marks: Array<{ exam_id: number; exam_name: string; subject_name: string; subject_code: string; marks_obtained: number; max_marks: number; percentage: number; grade: string; remark: string; remarks: string }>;
  reportCards: Array<{
    exam_id: number; exam_name: string; term: string; start_date: string; status: string;
    subjects: Array<{ subject_name: string; subject_code: string; marks_obtained: number; max_marks: number; percentage: number; grade: string; remark: string; remarks: string }>;
    totalObtained: number; totalMax: number; percentage: number; grade: string; remark: string;
  }>;
  overallAverage: number;
  overallGrade: string;
  assignments: Array<{ id: number; title: string; description: string; subject_name: string; teacher_name: string; due_date: string; type: string; attachment_name: string; attachment_url: string }>;
  timetable: Array<{ id: number; day_of_week: string; start_time: string; end_time: string; subject_name: string; teacher_name: string; room: string }>;
  fees: Array<{ id: number; title: string; category: string; amount: number; paid_amount: number; balance: number; due_date: string; status: string }>;
  payments: Array<{ id: number; receipt_number: string; payment_date: string; amount_paid: number; method: string; notes: string; fee_title: string; category: string }>;
  feeSummary: { totalFees: number; totalPaid: number; outstandingBalance: number };
  announcements: AnnouncementItem[];
}

type StudentTab = 'overview' | 'attendance' | 'results' | 'homework' | 'timetable' | 'fees' | 'announcements' | 'profile';

const NAV_ITEMS: Array<{ key: StudentTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { key: 'results', label: 'Marks & Results', icon: Award },
  { key: 'homework', label: 'Homework & Materials', icon: BookOpen },
  { key: 'timetable', label: 'Class Timetable', icon: Clock },
  { key: 'fees', label: 'Fees & Receipts', icon: DollarSign },
  { key: 'announcements', label: 'Announcements', icon: Megaphone },
  { key: 'profile', label: 'Profile & Password', icon: UserCircle },
];

interface StudentPortalProps {
  user: AuthUser;
  settings: SchoolSettings;
  onLogout: () => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ user, settings, onLogout }) => {
  const [tab, setTab] = useState<StudentTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<StudentDashboardData>('/api/student/dashboard')
      .then(setData)
      .catch(err => setError(err instanceof Error ? err.message : 'Unable to load student portal.'));
  }, []);

  const isLight = settings.sidebar_theme === 'light';
  const currentLabel = NAV_ITEMS.find(n => n.key === tab)?.label || 'Overview';

  const openReportCard = (card: StudentDashboardData['reportCards'][number]) => {
    if (!data) return;
    setReportCard({
      student: {
        id: data.profile.id,
        student_code: data.profile.student_code,
        full_name: data.profile.full_name,
        photo_url: data.profile.photo_url,
        class_name: data.profile.class_name,
        section_name: data.profile.section_name,
        parent_name: data.profile.parent_name,
        parent_phone: data.profile.parent_phone,
      },
      exam: {
        id: card.exam_id,
        name: card.exam_name,
        term: card.term,
        start_date: card.start_date,
      },
      subjects: card.subjects,
      summary: {
        totalObtained: card.totalObtained,
        totalMax: card.totalMax,
        percentage: card.percentage,
        grade: card.grade,
        remark: card.remark,
      },
    });
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className={`hidden lg:flex lg:flex-col w-64 shrink-0 school-sidebar no-print ${isLight ? 'border-r border-slate-200' : ''}`}>
        <div className={`h-16 px-5 flex items-center border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light={!isLight} size="sm" />
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => { setTab(item.key); setMessage(''); setError(''); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  tab === item.key
                    ? isLight ? 'bg-blue-50 school-primary-text' : 'bg-white/15 text-white'
                    : isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" /> <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className={`p-4 border-t ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <button type="button" onClick={onLogout} className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg ${isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[80vw] school-sidebar flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light size="sm" />
              <button type="button" onClick={() => setMobileOpen(false)} className="text-white p-1"><X className="w-5 h-5" /></button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map(item => {
                const Icon = item.icon;
                return (
                  <button key={item.key} type="button" onClick={() => { setTab(item.key); setMobileOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${tab === item.key ? 'bg-white/15 text-white' : 'text-slate-300'}`}>
                    <Icon className="w-4 h-4 shrink-0" /> {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button type="button" onClick={onLogout} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-200"><LogOut className="w-4 h-4" /> Sign Out</button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"><Menu className="w-5 h-5" /></button>
            <span className="text-sm"><span className="text-slate-400">Student Portal / </span><span className="font-display font-semibold text-slate-900">{currentLabel}</span></span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium text-slate-900 leading-tight">{user.full_name}</p>
              <p className="text-xs text-slate-500 font-mono-num">{data?.profile.student_code || 'Student'}</p>
            </div>
            <Avatar src={user.photo_url} name={user.full_name} size="sm" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2"><Check className="w-4 h-4" />{message}</div>}
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          {!data ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading your personal portal…</div>
          ) : tab === 'overview' ? (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar src={data.profile.photo_url} name={data.profile.full_name} size="lg" />
                  <div>
                    <h1 className="font-display font-bold text-xl text-slate-900">{data.profile.full_name}</h1>
                    <p className="text-sm text-slate-600 mt-0.5">
                      {data.profile.class_name || 'Unassigned'}{data.profile.section_name ? ` · Section ${data.profile.section_name}` : ''}
                      <span className="font-mono-num text-slate-400"> · {data.profile.student_code}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{data.profile.academic_year_name || 'Current Term'} {data.profile.semester ? `· ${data.profile.semester}` : ''}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.reportCards[0] && (
                    <button type="button" onClick={() => openReportCard(data.reportCards[0])} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg school-primary-bg whitespace-nowrap">
                      <FileText className="w-3.5 h-3.5" /> View Latest Report Card
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Attendance Rate</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.attendanceSummary.rate}%</p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">{data.attendanceSummary.Present} present · {data.attendanceSummary.Absent} absent</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Academic Average</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.overallAverage}%</p>
                  <p className="text-xs text-slate-500 mt-1">Grade: <strong className="text-slate-800">{data.overallGrade}</strong></p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Enrolled Subjects</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.subjects.length}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Outstanding Fees</p>
                  <p className="font-display font-bold text-2xl text-slate-900 font-mono-num mt-1">{formatCurrency(data.feeSummary.outstandingBalance)}</p>
                  <p className="text-xs text-slate-500 mt-1 font-mono-num">Paid: {formatCurrency(data.feeSummary.totalPaid)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                  <h2 className="font-display font-semibold text-base text-slate-900 mb-3">Subject Performance (%)</h2>
                  {data.marks.length === 0 ? (
                    <div className="h-56 flex items-center justify-center text-sm text-slate-400">No exam marks published yet.</div>
                  ) : (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.marks.slice(0, 8).map(m => ({ name: m.subject_name, score: m.percentage }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                          <Tooltip />
                          <Bar dataKey="score" name="Score %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 font-display font-semibold text-base text-slate-900">Enrolled Subjects</div>
                  <div className="divide-y divide-slate-100">
                    {data.subjects.map(s => (
                      <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium text-slate-900">{s.name}</p>
                          <p className="text-xs text-slate-500">{s.teacher_name || 'Faculty'}</p>
                        </div>
                        <span className="text-xs font-mono-num text-slate-500">{s.code}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'attendance' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-semibold text-base text-slate-900">My Daily Attendance</h2>
                <p className="text-xs text-slate-600 tabular-nums">
                  Rate: <strong>{data.attendanceSummary.rate}%</strong> · Present: {data.attendanceSummary.Present} · Late: {data.attendanceSummary.Late} · Absent: {data.attendanceSummary.Absent}
                </p>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Date</th>
                    <th className="text-left font-medium px-4 py-2.5">Status</th>
                    <th className="text-left font-medium px-4 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendance.map((a, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-mono-num text-xs text-slate-700">{formatDate(a.date)}</td>
                      <td className="px-4 py-2.5 text-xs font-semibold">
                        <span className={a.status === 'Present' ? 'text-emerald-700' : a.status === 'Late' ? 'text-amber-600' : 'text-red-600'}>{a.status}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{a.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'results' ? (
            <div className="space-y-5">
              {data.reportCards.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">No examination results available yet.</div>
              ) : data.reportCards.map(card => (
                <div key={card.exam_id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display font-semibold text-base text-slate-900">{card.exam_name}</h3>
                      <p className="text-xs text-slate-500">{card.term} · Overall: <strong>{card.percentage}% ({card.grade})</strong> · {card.remark}</p>
                    </div>
                    <button type="button" onClick={() => openReportCard(card)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white rounded-lg school-primary-bg">
                      <Printer className="w-3.5 h-3.5" /> Print Report Card
                    </button>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="text-left font-medium px-4 py-2.5">Subject</th>
                        <th className="text-right font-medium px-4 py-2.5">Marks</th>
                        <th className="text-right font-medium px-4 py-2.5">Percent</th>
                        <th className="text-center font-medium px-4 py-2.5">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {card.subjects.map((sub, i) => (
                        <tr key={i}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{sub.subject_name}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num">{sub.marks_obtained} / {sub.max_marks}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num">{sub.percentage}%</td>
                          <td className="px-4 py-2.5 text-center font-semibold">{sub.grade}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          ) : tab === 'homework' ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {data.assignments.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No homework or learning materials posted for your class.</div>
              ) : data.assignments.map(hw => (
                <div key={hw.id} className="p-5">
                  <p className="text-xs text-slate-500 capitalize">
                    {hw.type} · {hw.subject_name} · {hw.teacher_name}{hw.due_date ? ` · Due ${formatDate(hw.due_date)}` : ''}
                  </p>
                  <h3 className="font-medium text-slate-900 mt-1">{hw.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{hw.description}</p>
                  {hw.attachment_url && (
                    <a href={hw.attachment_url} download={hw.attachment_name} className="inline-flex items-center gap-1.5 text-xs font-medium school-primary-text hover:underline mt-2.5">
                      <Download className="w-3.5 h-3.5" /> {hw.attachment_name || 'Download Material'}
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : tab === 'timetable' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Day</th>
                    <th className="text-left font-medium px-4 py-2.5">Time</th>
                    <th className="text-left font-medium px-4 py-2.5">Subject</th>
                    <th className="text-left font-medium px-4 py-2.5">Teacher</th>
                    <th className="text-left font-medium px-4 py-2.5">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.timetable.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No timetable scheduled yet.</td></tr>
                  ) : data.timetable.map(t => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{t.day_of_week}</td>
                      <td className="px-4 py-2.5 font-mono-num text-xs text-slate-600">{t.start_time} – {t.end_time}</td>
                      <td className="px-4 py-2.5 text-slate-900">{t.subject_name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.teacher_name || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.room || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'fees' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total Assigned Fees</p>
                  <p className="font-display font-bold text-2xl font-mono-num mt-1">{formatCurrency(data.feeSummary.totalFees)}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total Paid</p>
                  <p className="font-display font-bold text-2xl text-emerald-700 font-mono-num mt-1">{formatCurrency(data.feeSummary.totalPaid)}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Balance Due</p>
                  <p className="font-display font-bold text-2xl text-red-700 font-mono-num mt-1">{formatCurrency(data.feeSummary.outstandingBalance)}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-slate-200 font-display font-semibold text-base text-slate-900">Fee Statements</div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-2.5">Fee</th>
                      <th className="text-left font-medium px-4 py-2.5">Due Date</th>
                      <th className="text-right font-medium px-4 py-2.5">Amount</th>
                      <th className="text-right font-medium px-4 py-2.5">Paid</th>
                      <th className="text-left font-medium px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.fees.map(f => (
                      <tr key={f.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{f.title} <span className="text-xs text-slate-500">· {f.category}</span></td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums">{formatDate(f.due_date)}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num">{formatCurrency(f.amount)}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-emerald-700">{formatCurrency(f.paid_amount)}</td>
                        <td className="px-4 py-2.5 text-xs font-semibold">
                          <span className={f.status === 'Paid' ? 'text-emerald-700' : f.status === 'Partial' ? 'text-amber-700' : 'text-red-700'}>{f.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-slate-200 font-display font-semibold text-base text-slate-900">Payment Receipts</div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-2.5">Receipt</th>
                      <th className="text-left font-medium px-4 py-2.5">Date</th>
                      <th className="text-left font-medium px-4 py-2.5">Description</th>
                      <th className="text-right font-medium px-4 py-2.5">Amount</th>
                      <th className="text-right font-medium px-4 py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.payments.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No payments recorded yet.</td></tr>
                    ) : data.payments.map(p => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-mono-num text-xs">{p.receipt_number}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums text-slate-600">{formatDate(p.payment_date)}</td>
                        <td className="px-4 py-2.5 text-slate-800">{p.fee_title} · {p.method}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-emerald-700">{formatCurrency(p.amount_paid)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setReceipt({
                              ...p,
                              student_name: data.profile.full_name,
                              student_code: data.profile.student_code,
                              class_name: data.profile.class_name,
                            })}
                            className="inline-flex items-center gap-1 text-xs font-medium school-primary-text hover:underline"
                          >
                            <Printer className="w-3.5 h-3.5" /> Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'announcements' ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {data.announcements.map(a => (
                <div key={a.id} className="p-5">
                  <p className="text-xs text-slate-500 capitalize">{a.audience}{a.class_name ? ` · ${a.class_name}` : ''} · {formatDate(a.created_at)}</p>
                  <h3 className="font-medium text-slate-900 mt-1">{a.title}</h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">{a.content}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display font-semibold text-lg text-slate-900">Student Profile</h2>
                <div className="flex items-center gap-4">
                  <Avatar src={data.profile.photo_url} name={data.profile.full_name} size="lg" />
                  <div>
                    <p className="font-semibold text-slate-900">{data.profile.full_name}</p>
                    <p className="text-xs font-mono-num text-slate-500">{data.profile.student_code}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-y-2.5 text-sm pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">Class</dt><dd className="text-slate-900 font-medium">{data.profile.class_name} {data.profile.section_name}</dd>
                  <dt className="text-slate-500">Gender</dt><dd className="text-slate-900">{data.profile.gender}</dd>
                  <dt className="text-slate-500">Date of Birth</dt><dd className="text-slate-900 tabular-nums">{data.profile.dob || '—'}</dd>
                  <dt className="text-slate-500">Email</dt><dd className="text-slate-900">{data.profile.email || '—'}</dd>
                  <dt className="text-slate-500">Guardian</dt><dd className="text-slate-900">{data.profile.parent_name || '—'}</dd>
                  <dt className="text-slate-500">Guardian Phone</dt><dd className="text-slate-900 tabular-nums">{data.profile.parent_phone || '—'}</dd>
                </dl>
              </div>

              <form
                onSubmit={async e => {
                  e.preventDefault();
                  setError('');
                  try {
                    await apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(pwForm) });
                    setPwForm({ currentPassword: '', newPassword: '' });
                    setMessage('Password updated successfully.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to update password.');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display font-semibold text-lg text-slate-900">Change Password</h2>
                <input type="password" required placeholder="Current Password" value={pwForm.currentPassword} onChange={e => setPwForm(p => ({ ...p, currentPassword: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input type="password" required minLength={8} placeholder="New Password (min 8 characters)" value={pwForm.newPassword} onChange={e => setPwForm(p => ({ ...p, newPassword: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg">Update Password</button>
              </form>
            </div>
          )}
        </main>
      </div>

      <ReportCardPrint data={reportCard} settings={settings} onClose={() => setReportCard(null)} />
      <ReceiptPrint data={receipt} settings={settings} onClose={() => setReceipt(null)} />
    </div>
  );
};
