import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Award,
  BookOpen,
  Megaphone,
  UserCircle,
  LogOut,
  Menu,
  X,
  Upload,
  Check,
  Trash2,
  Download,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import type { AnnouncementItem, AuthUser, SchoolSettings } from '../types';
import { apiRequest, formatDate, uploadFile } from '../api';
import { Avatar, SchoolBrandMark } from './ui/Media';

interface TeacherOverviewData {
  profile: {
    id: number; employee_code: string; full_name: string; email: string; phone: string;
    photo_url: string; gender: string; address: string; qualification: string;
  };
  assignments: Array<{ class_id: number; subject_id: number; class_name: string; subject_name: string; subject_code: string; student_count: number }>;
  classes: Array<{ id: number; name: string; grade_level: string; room_number: string; student_count: number }>;
  subjects: Array<{ id: number; name: string; code: string }>;
  totalStudents: number;
  homeworkCount: number;
  timetable: Array<{ id: number; class_name: string; subject_name: string; day_of_week: string; start_time: string; end_time: string; room: string }>;
  announcements: AnnouncementItem[];
  classPerformance: Array<{ class_name: string; subject_name: string; avg_percentage: number }>;
  exams: Array<{ id: number; name: string; term: string; max_marks: number }>;
}

interface TeacherPortalProps {
  user: AuthUser;
  settings: SchoolSettings;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
}

type TeacherTab = 'overview' | 'classes' | 'attendance' | 'marks' | 'assignments' | 'announcements' | 'profile';

const NAV_ITEMS: Array<{ key: TeacherTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'classes', label: 'My Classes', icon: Users },
  { key: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { key: 'marks', label: 'Marks & Grades', icon: Award },
  { key: 'assignments', label: 'Homework & Materials', icon: BookOpen },
  { key: 'announcements', label: 'Announcements', icon: Megaphone },
  { key: 'profile', label: 'Profile & Password', icon: UserCircle },
];

export const TeacherPortal: React.FC<TeacherPortalProps> = ({ user, settings, onUserUpdated, onLogout }) => {
  const [tab, setTab] = useState<TeacherTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState<TeacherOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Class students
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [classStudents, setClassStudents] = useState<Array<{ id: number; student_code: string; full_name: string; photo_url: string; section_name: string; gender: string; parent_name: string; parent_phone: string }>>([]);

  // Attendance
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attRecords, setAttRecords] = useState<Array<{ student_id: number; student_code: string; full_name: string; photo_url: string; status: string; remarks: string }>>([]);
  const [attDraft, setAttDraft] = useState<Record<number, { status: 'Present' | 'Absent' | 'Late'; remarks: string }>>({});

  // Marks
  const [markExamId, setMarkExamId] = useState<string>('');
  const [markAssignIdx, setMarkAssignIdx] = useState<number>(0);
  const [markStudents, setMarkStudents] = useState<Array<{ student_id: number; student_code: string; full_name: string; marks_obtained: number | null; max_marks: number; percentage: number | null; grade: string }>>([]);
  const [markDraft, setMarkDraft] = useState<Record<number, string>>({});

  // Assignments
  const [hwList, setHwList] = useState<Array<{ id: number; title: string; description: string; class_name: string; subject_name: string; due_date: string; type: string; attachment_name: string; attachment_url: string }>>([]);
  const [hwForm, setHwForm] = useState({ title: '', description: '', assignIdx: 0, due_date: '', type: 'homework', attachment_name: '', attachment_url: '' });
  const [uploading, setUploading] = useState(false);

  // Announcement
  const [annForm, setAnnForm] = useState({ title: '', content: '', class_id: '' });

  // Profile / password
  const [profileForm, setProfileForm] = useState({ phone: '', email: '', address: '', photo_url: '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<TeacherOverviewData>('/api/teacher/overview');
      setData(res);
      setProfileForm({
        phone: res.profile.phone || '',
        email: res.profile.email || '',
        address: res.profile.address || '',
        photo_url: res.profile.photo_url || '',
      });
      if (!selectedClassId && res.classes[0]) {
        setSelectedClassId(res.classes[0].id);
        setAnnForm(p => ({ ...p, class_id: String(res.classes[0].id) }));
      }
      if (!markExamId && res.exams[0]) {
        setMarkExamId(String(res.exams[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load teacher portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadOverview(); }, []);

  useEffect(() => {
    if (!selectedClassId || tab !== 'classes') return;
    apiRequest<{ students: typeof classStudents }>(`/api/teacher/classes/${selectedClassId}/students`)
      .then(r => setClassStudents(r.students))
      .catch(() => setClassStudents([]));
  }, [selectedClassId, tab]);

  useEffect(() => {
    if (!selectedClassId || tab !== 'attendance') return;
    apiRequest<{ records: typeof attRecords }>(`/api/teacher/attendance?class_id=${selectedClassId}&date=${attDate}`)
      .then(r => {
        setAttRecords(r.records);
        const map: Record<number, { status: 'Present' | 'Absent' | 'Late'; remarks: string }> = {};
        for (const rec of r.records) {
          map[rec.student_id] = {
            status: rec.status === 'Absent' || rec.status === 'Late' ? rec.status : 'Present',
            remarks: rec.remarks || '',
          };
        }
        setAttDraft(map);
      })
      .catch(() => setAttRecords([]));
  }, [selectedClassId, attDate, tab]);

  const loadMarkStudents = async () => {
    const assign = data?.assignments[markAssignIdx];
    if (!assign || !markExamId) return;
    try {
      const r = await apiRequest<{ students: typeof markStudents }>(
        `/api/teacher/marks?exam_id=${markExamId}&class_id=${assign.class_id}&subject_id=${assign.subject_id}`
      );
      setMarkStudents(r.students);
      const map: Record<number, string> = {};
      for (const s of r.students) {
        if (s.marks_obtained !== null) map[s.student_id] = String(s.marks_obtained);
      }
      setMarkDraft(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student marks.');
    }
  };

  useEffect(() => {
    if (tab === 'marks' && data?.assignments.length && markExamId) {
      loadMarkStudents();
    }
  }, [tab, markAssignIdx, markExamId, data?.assignments.length]);

  const loadHomework = () => {
    apiRequest<{ assignments: typeof hwList }>('/api/teacher/assignments')
      .then(r => setHwList(r.assignments))
      .catch(() => setHwList([]));
  };

  useEffect(() => {
    if (tab === 'assignments') loadHomework();
  }, [tab]);

  const isLight = settings.sidebar_theme === 'light';
  const currentLabel = NAV_ITEMS.find(n => n.key === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className={`hidden lg:flex lg:flex-col w-64 shrink-0 school-sidebar ${isLight ? 'border-r border-slate-200' : ''}`}>
        <div className={`h-16 px-5 flex items-center border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light={!isLight} size="sm" />
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => { setTab(item.key); setMessage(''); setError(''); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? isLight ? 'bg-blue-50 school-primary-text' : 'bg-white/15 text-white'
                    : isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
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
        <div className="fixed inset-0 z-50 lg:hidden flex">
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
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => { setTab(item.key); setMobileOpen(false); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${tab === item.key ? 'bg-white/15 text-white' : 'text-slate-300'}`}
                  >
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
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"><Menu className="w-5 h-5" /></button>
            <span className="text-sm"><span className="text-slate-400">Teacher Portal / </span><span className="font-display font-semibold text-slate-900">{currentLabel}</span></span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium text-slate-900 leading-tight">{user.full_name}</p>
              <p className="text-xs text-slate-500">Faculty</p>
            </div>
            <Avatar src={profileForm.photo_url || user.photo_url} name={user.full_name} size="sm" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2"><Check className="w-4 h-4" />{message}</div>}
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          {loading || !data ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading faculty workspace…</div>
          ) : tab === 'overview' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Assigned Classes</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.classes.length}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Students in My Classes</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.totalStudents}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Assigned Subjects</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.subjects.length}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Homework & Materials</p>
                  <p className="font-display font-bold text-3xl text-slate-900 tabular-nums mt-1">{data.homeworkCount}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                  <h2 className="font-display font-semibold text-base text-slate-900 mb-3">Class Performance (Average %)</h2>
                  {data.classPerformance.length === 0 ? (
                    <div className="h-56 flex items-center justify-center text-sm text-slate-400">No marks recorded yet.</div>
                  ) : (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.classPerformance.map(p => ({ name: `${p.class_name} · ${p.subject_name}`, avg: p.avg_percentage }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                          <Tooltip />
                          <Bar dataKey="avg" name="Avg %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
                    Teaching Timetable
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {data.timetable.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-400">No scheduled lessons assigned.</div>
                    ) : data.timetable.map(t => (
                      <div key={t.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium text-slate-900">{t.subject_name}</p>
                          <p className="text-xs text-slate-500">{t.class_name} · {t.room || '—'}</p>
                        </div>
                        <div className="text-right text-xs">
                          <p className="font-medium text-slate-800">{t.day_of_week}</p>
                          <p className="font-mono-num text-slate-500">{t.start_time}–{t.end_time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'classes' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {data.classes.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedClassId(c.id)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
                      selectedClassId === c.id ? 'school-primary-bg text-white border-transparent' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {c.name} ({c.student_count})
                  </button>
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">Student</th>
                      <th className="text-left font-medium px-4 py-3">Student ID</th>
                      <th className="text-left font-medium px-4 py-3">Section</th>
                      <th className="text-left font-medium px-4 py-3">Parent Contact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classStudents.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No students enrolled in this class.</td></tr>
                    ) : classStudents.map(st => (
                      <tr key={st.id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar src={st.photo_url} name={st.full_name} size="sm" />
                            <div><p className="font-medium text-slate-900">{st.full_name}</p><p className="text-xs text-slate-500">{st.gender}</p></div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs text-slate-700">{st.student_code}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{st.section_name || '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{st.parent_name} · <span className="tabular-nums">{st.parent_phone}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'attendance' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select value={selectedClassId ?? ''} onChange={e => setSelectedClassId(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!selectedClassId) return;
                    const entries = attRecords.map(r => ({
                      student_id: r.student_id,
                      status: attDraft[r.student_id]?.status || 'Present',
                      remarks: attDraft[r.student_id]?.remarks || '',
                    }));
                    await apiRequest('/api/teacher/attendance', { method: 'POST', body: JSON.stringify({ class_id: selectedClassId, date: attDate, entries }) });
                    setMessage(`Attendance recorded for ${formatDate(attDate)}.`);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg"
                >
                  Save Attendance
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Student</th>
                    <th className="text-left font-medium px-4 py-2.5">Status</th>
                    <th className="text-left font-medium px-4 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attRecords.map(r => {
                    const cur = attDraft[r.student_id] || { status: 'Present', remarks: '' };
                    return (
                      <tr key={r.student_id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.full_name} <span className="text-xs font-mono-num text-slate-400">· {r.student_code}</span></td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                            {(['Present', 'Absent', 'Late'] as const).map(st => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setAttDraft(p => ({ ...p, [r.student_id]: { ...cur, status: st } }))}
                                className={`px-3 py-1.5 text-xs font-medium ${
                                  cur.status === st
                                    ? st === 'Present' ? 'bg-emerald-600 text-white' : st === 'Absent' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <input value={cur.remarks} onChange={e => setAttDraft(p => ({ ...p, [r.student_id]: { ...cur, remarks: e.target.value } }))} placeholder="Note" className="w-full max-w-xs px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : tab === 'marks' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select value={markExamId} onChange={e => setMarkExamId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {data.exams.map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                  </select>
                  <select value={markAssignIdx} onChange={e => setMarkAssignIdx(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {data.assignments.map((a, i) => <option key={`${a.class_id}-${a.subject_id}`} value={i}>{a.class_name} — {a.subject_name}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const assign = data.assignments[markAssignIdx];
                    if (!assign || !markExamId) return;
                    const maxMarks = data.exams.find(e => String(e.id) === markExamId)?.max_marks || 100;
                    const entries = markStudents
                      .filter(s => markDraft[s.student_id] !== undefined && markDraft[s.student_id] !== '')
                      .map(s => ({ student_id: s.student_id, marks_obtained: Number(markDraft[s.student_id]), max_marks: maxMarks, remarks: '' }));
                    await apiRequest('/api/teacher/marks', {
                      method: 'POST',
                      body: JSON.stringify({ exam_id: Number(markExamId), class_id: assign.class_id, subject_id: assign.subject_id, entries }),
                    });
                    setMessage('Marks saved and grades recalculated.');
                    loadMarkStudents();
                  }}
                  className="px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg"
                >
                  Save Marks
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Student</th>
                    <th className="text-left font-medium px-4 py-2.5">Score</th>
                    <th className="text-right font-medium px-4 py-2.5">Percentage</th>
                    <th className="text-center font-medium px-4 py-2.5">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {markStudents.map(st => (
                    <tr key={st.student_id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{st.full_name} <span className="text-xs font-mono-num text-slate-400">· {st.student_code}</span></td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min={0}
                          max={st.max_marks}
                          step="0.5"
                          value={markDraft[st.student_id] ?? ''}
                          onChange={e => setMarkDraft(p => ({ ...p, [st.student_id]: e.target.value }))}
                          className="w-24 px-2.5 py-1.5 text-sm font-mono-num border border-slate-300 rounded-lg"
                        />
                        <span className="text-xs text-slate-400 ml-1.5 font-mono-num">/ {st.max_marks}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">{st.percentage !== null ? `${st.percentage}%` : '—'}</td>
                      <td className="px-4 py-2.5 text-center font-semibold text-slate-900">{st.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'assignments' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  const assign = data.assignments[hwForm.assignIdx];
                  if (!assign) return;
                  await apiRequest('/api/teacher/assignments', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: hwForm.title,
                      description: hwForm.description,
                      class_id: assign.class_id,
                      subject_id: assign.subject_id,
                      due_date: hwForm.due_date,
                      type: hwForm.type,
                      attachment_name: hwForm.attachment_name,
                      attachment_url: hwForm.attachment_url,
                    }),
                  });
                  setHwForm({ title: '', description: '', assignIdx: 0, due_date: '', type: 'homework', attachment_name: '', attachment_url: '' });
                  setMessage('Published to your class portal.');
                  loadHomework();
                }}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
              >
                <h2 className="font-display font-semibold text-base text-slate-900">Post Homework or Study Material</h2>
                <select value={hwForm.type} onChange={e => setHwForm(p => ({ ...p, type: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="homework">Homework Assignment</option>
                  <option value="material">Learning Material / Resource</option>
                </select>
                <select value={hwForm.assignIdx} onChange={e => setHwForm(p => ({ ...p, assignIdx: Number(e.target.value) }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {data.assignments.map((a, i) => <option key={`${a.class_id}-${a.subject_id}`} value={i}>{a.class_name} — {a.subject_name}</option>)}
                </select>
                <input required placeholder="Title" value={hwForm.title} onChange={e => setHwForm(p => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <textarea rows={3} placeholder="Instructions or description" value={hwForm.description} onChange={e => setHwForm(p => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                {hwForm.type === 'homework' && (
                  <input type="date" value={hwForm.due_date} onChange={e => setHwForm(p => ({ ...p, due_date: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                )}
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading…' : hwForm.attachment_name ? `Attached: ${hwForm.attachment_name}` : 'Attach File (PDF, DOC, TXT, Image)'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={async e => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploading(true);
                      try {
                        const res = await uploadFile(f, 'material');
                        setHwForm(p => ({ ...p, attachment_name: res.originalName, attachment_url: res.url }));
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Upload failed.');
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
                <button type="submit" className="w-full py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg">Publish</button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {hwList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">No homework or materials uploaded yet.</div>
                ) : hwList.map(hw => (
                  <div key={hw.id} className="p-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500 capitalize">
                        {hw.type} · {hw.class_name} · {hw.subject_name}{hw.due_date ? ` · Due ${formatDate(hw.due_date)}` : ''}
                      </p>
                      <h3 className="font-medium text-slate-900 mt-0.5">{hw.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{hw.description}</p>
                      {hw.attachment_url && (
                        <a href={hw.attachment_url} download={hw.attachment_name} className="inline-flex items-center gap-1 text-xs font-medium school-primary-text hover:underline mt-2">
                          <Download className="w-3.5 h-3.5" /> {hw.attachment_name || 'Download Attachment'}
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/teacher/assignments/${hw.id}`, { method: 'DELETE' });
                        loadHomework();
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'announcements' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  await apiRequest('/api/teacher/announcements', {
                    method: 'POST',
                    body: JSON.stringify({ title: annForm.title, content: annForm.content, class_id: Number(annForm.class_id) }),
                  });
                  setAnnForm(p => ({ ...p, title: '', content: '' }));
                  setMessage('Class announcement sent.');
                  loadOverview();
                }}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
              >
                <h2 className="font-display font-semibold text-base text-slate-900">Send Class Announcement</h2>
                <select required value={annForm.class_id} onChange={e => setAnnForm(p => ({ ...p, class_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input required placeholder="Title" value={annForm.title} onChange={e => setAnnForm(p => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <textarea required rows={4} placeholder="Message for students in this class…" value={annForm.content} onChange={e => setAnnForm(p => ({ ...p, content: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <button type="submit" className="w-full py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg">Send Notice</button>
              </form>
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {data.announcements.map(a => (
                  <div key={a.id} className="p-5">
                    <p className="text-xs text-slate-500 capitalize">{a.audience}{a.class_name ? ` · ${a.class_name}` : ''} · {formatDate(a.created_at)}</p>
                    <h3 className="font-medium text-slate-900 mt-0.5">{a.title}</h3>
                    <p className="text-sm text-slate-600 mt-1">{a.content}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  await apiRequest('/api/auth/profile', { method: 'PUT', body: JSON.stringify(profileForm) });
                  onUserUpdated({ ...user, phone: profileForm.phone, email: profileForm.email, photo_url: profileForm.photo_url });
                  setMessage('Profile updated.');
                }}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="font-display font-semibold text-lg text-slate-900">Personal Profile</h2>
                <div className="flex items-center gap-4">
                  <Avatar src={profileForm.photo_url} name={data.profile.full_name} size="lg" />
                  <div>
                    <p className="font-semibold text-slate-900">{data.profile.full_name}</p>
                    <p className="text-xs text-slate-500 font-mono-num">{data.profile.employee_code} · {data.profile.qualification}</p>
                  </div>
                </div>
                <input placeholder="Email" value={profileForm.email} onChange={e => setProfileForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Phone" value={profileForm.phone} onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Address" value={profileForm.address} onChange={e => setProfileForm(p => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">Update Profile</button>
              </form>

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
    </div>
  );
};
