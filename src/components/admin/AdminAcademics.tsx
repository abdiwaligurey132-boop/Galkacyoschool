import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest, formatDate } from '../../api';

interface AcademicsData {
  academic_years: Array<{ id: number; name: string; semester: string; start_date: string; end_date: string; is_current: number }>;
  departments: Array<{ id: number; name: string; code: string; head_name: string; description: string }>;
  classes: Array<{ id: number; name: string; grade_level: string; department_id: number | null; department_name: string; room_number: string; capacity: number; student_count: number }>;
  sections: Array<{ id: number; class_id: number; class_name: string; name: string; room_number: string }>;
  subjects: Array<{ id: number; name: string; code: string; department_name: string; credits: number; description: string }>;
  timetable: Array<{ id: number; class_id: number; class_name: string; section_name: string; subject_name: string; teacher_name: string; day_of_week: string; start_time: string; end_time: string; room: string }>;
}

const SUBTABS = ['classes', 'subjects', 'departments', 'years', 'timetable'] as const;
type SubTab = typeof SUBTABS[number];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const AdminAcademics: React.FC = () => {
  const [tab, setTab] = useState<SubTab>('classes');
  const [data, setData] = useState<AcademicsData | null>(null);
  const [teachers, setTeachers] = useState<Array<{ id: number; full_name: string }>>([]);
  const [error, setError] = useState('');

  // Form states
  const [yearForm, setYearForm] = useState({ name: '', semester: 'Semester 1', start_date: '', end_date: '', is_current: false });
  const [deptForm, setDeptForm] = useState({ name: '', code: '', head_name: '', description: '' });
  const [classForm, setClassForm] = useState({ name: '', grade_level: '', department_id: '', room_number: '', capacity: '35' });
  const [secForm, setSecForm] = useState({ class_id: '', name: '', room_number: '' });
  const [subjForm, setSubjForm] = useState({ name: '', code: '', department_id: '', credits: '3', description: '' });
  const [ttForm, setTtForm] = useState({ class_id: '', section_id: '', subject_id: '', teacher_id: '', day_of_week: 'Monday', start_time: '08:30', end_time: '09:30', room: '' });

  const load = async () => {
    try {
      const [acad, tch] = await Promise.all([
        apiRequest<AcademicsData>('/api/admin/academics'),
        apiRequest<{ teachers: Array<{ id: number; full_name: string }> }>('/api/admin/teachers'),
      ]);
      setData(acad);
      setTeachers(tch.teachers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load academic structure.');
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async (url: string, body: unknown, onReset: () => void) => {
    setError('');
    try {
      await apiRequest(url, { method: 'POST', body: JSON.stringify(body) });
      onReset();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  const remove = async (url: string) => {
    setError('');
    try {
      await apiRequest(url, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (!data) return <div className="p-8 text-sm text-slate-500">Loading academic structure…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        {([
          ['classes', 'Classes & Sections'],
          ['subjects', 'Subjects'],
          ['departments', 'Departments'],
          ['years', 'Academic Years'],
          ['timetable', 'Class Timetable'],
        ] as Array<[SubTab, string]>).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={e => {
                e.preventDefault();
                submit('/api/admin/classes', {
                  ...classForm,
                  department_id: classForm.department_id ? Number(classForm.department_id) : null,
                  capacity: Number(classForm.capacity || 35),
                }, () => setClassForm({ name: '', grade_level: '', department_id: '', room_number: '', capacity: '35' }));
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display font-semibold text-base text-slate-900">Add New Class</h3>
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Class name (e.g. Grade 12)" value={classForm.name} onChange={e => setClassForm(p => ({ ...p, name: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input required placeholder="Grade level (e.g. 12)" value={classForm.grade_level} onChange={e => setClassForm(p => ({ ...p, grade_level: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select value={classForm.department_id} onChange={e => setClassForm(p => ({ ...p, department_id: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="">Department</option>
                  {data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <input placeholder="Room" value={classForm.room_number} onChange={e => setClassForm(p => ({ ...p, room_number: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input type="number" min={1} placeholder="Capacity" value={classForm.capacity} onChange={e => setClassForm(p => ({ ...p, capacity: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
                <Plus className="w-4 h-4" /> Add Class
              </button>
            </form>

            <form
              onSubmit={e => {
                e.preventDefault();
                submit('/api/admin/sections', {
                  class_id: Number(secForm.class_id),
                  name: secForm.name,
                  room_number: secForm.room_number,
                }, () => setSecForm({ class_id: '', name: '', room_number: '' }));
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display font-semibold text-base text-slate-900">Add Section to Class</h3>
              <div className="grid grid-cols-3 gap-3">
                <select required value={secForm.class_id} onChange={e => setSecForm(p => ({ ...p, class_id: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="">Select Class</option>
                  {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input required placeholder="Section (e.g. C)" value={secForm.name} onChange={e => setSecForm(p => ({ ...p, name: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Room" value={secForm.room_number} onChange={e => setSecForm(p => ({ ...p, room_number: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg">
                <Plus className="w-4 h-4" /> Add Section
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
              Registered Classes & Sections
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Class</th>
                    <th className="text-left font-medium px-4 py-2.5">Department</th>
                    <th className="text-left font-medium px-4 py-2.5">Sections</th>
                    <th className="text-right font-medium px-4 py-2.5">Students</th>
                    <th className="text-right font-medium px-4 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.classes.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No classes created yet.</td></tr>
                  ) : data.classes.map(c => {
                    const cSecs = data.sections.filter(s => s.class_id === c.id);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {c.name}
                          <div className="text-xs text-slate-500 font-normal">Room {c.room_number || '—'} · Cap {c.capacity}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{c.department_name || '—'}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {cSecs.length === 0 ? '—' : cSecs.map(s => (
                            <span key={s.id} className="inline-flex items-center gap-1 mr-3 text-xs">
                              {s.name}
                              <button type="button" onClick={() => remove(`/api/admin/sections/${s.id}`)} className="text-slate-400 hover:text-red-600" aria-label={`Remove section ${s.name}`}>×</button>
                            </span>
                          ))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-900">{c.student_count}</td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => remove(`/api/admin/classes/${c.id}`)} className="p-1.5 text-slate-400 hover:text-red-600" aria-label="Delete class">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              submit('/api/admin/subjects', {
                ...subjForm,
                department_id: subjForm.department_id ? Number(subjForm.department_id) : null,
                credits: Number(subjForm.credits || 3),
              }, () => setSubjForm({ name: '', code: '', department_id: '', credits: '3', description: '' }));
            }}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display font-semibold text-base text-slate-900">Add Subject</h3>
            <input required placeholder="Subject Name" value={subjForm.name} onChange={e => setSubjForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Code (e.g. CHEM-101)" value={subjForm.code} onChange={e => setSubjForm(p => ({ ...p, code: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input type="number" min={1} max={12} placeholder="Credits" value={subjForm.credits} onChange={e => setSubjForm(p => ({ ...p, credits: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <select value={subjForm.department_id} onChange={e => setSubjForm(p => ({ ...p, department_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Select Department</option>
              {data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <textarea rows={2} placeholder="Short description" value={subjForm.description} onChange={e => setSubjForm(p => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
              <Plus className="w-4 h-4" /> Add Subject
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Code</th>
                  <th className="text-left font-medium px-4 py-2.5">Subject</th>
                  <th className="text-left font-medium px-4 py-2.5">Department</th>
                  <th className="text-right font-medium px-4 py-2.5">Credits</th>
                  <th className="text-right font-medium px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.subjects.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-600">{s.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.department_name || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-700">{s.credits}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => remove(`/api/admin/subjects/${s.id}`)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              submit('/api/admin/departments', deptForm, () => setDeptForm({ name: '', code: '', head_name: '', description: '' }));
            }}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display font-semibold text-base text-slate-900">Add Department</h3>
            <input required placeholder="Department Name" value={deptForm.name} onChange={e => setDeptForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input required placeholder="Code (e.g. ART)" value={deptForm.code} onChange={e => setDeptForm(p => ({ ...p, code: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input placeholder="Head of Department" value={deptForm.head_name} onChange={e => setDeptForm(p => ({ ...p, head_name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <textarea rows={2} placeholder="Description" value={deptForm.description} onChange={e => setDeptForm(p => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
              <Plus className="w-4 h-4" /> Add Department
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.departments.map(d => (
              <div key={d.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900">{d.name} <span className="text-xs font-mono-num text-slate-500">· {d.code}</span></p>
                  <p className="text-xs text-slate-500 mt-0.5">Head: {d.head_name || 'Unassigned'}</p>
                  {d.description && <p className="text-xs text-slate-600 mt-1">{d.description}</p>}
                </div>
                <button type="button" onClick={() => remove(`/api/admin/departments/${d.id}`)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              submit('/api/admin/academic-years', yearForm, () => setYearForm({ name: '', semester: 'Semester 1', start_date: '', end_date: '', is_current: false }));
            }}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display font-semibold text-base text-slate-900">Add Academic Year / Semester</h3>
            <input required placeholder="Year (e.g. 2027–2028)" value={yearForm.name} onChange={e => setYearForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input required placeholder="Semester (e.g. Semester 1)" value={yearForm.semester} onChange={e => setYearForm(p => ({ ...p, semester: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-slate-500">Start</label><input required type="date" value={yearForm.start_date} onChange={e => setYearForm(p => ({ ...p, start_date: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" /></div>
              <div><label className="text-xs text-slate-500">End</label><input required type="date" value={yearForm.end_date} onChange={e => setYearForm(p => ({ ...p, end_date: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" /></div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={yearForm.is_current} onChange={e => setYearForm(p => ({ ...p, is_current: e.target.checked }))} />
              Set as active term
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
              <Plus className="w-4 h-4" /> Save Term
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.academic_years.map(y => (
              <div key={y.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900">
                    {y.name} · {y.semester}
                    {y.is_current ? <span className="ml-2 text-xs font-semibold text-emerald-700">Active Term</span> : null}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">{formatDate(y.start_date)} – {formatDate(y.end_date)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!y.is_current && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/academic-years/${y.id}/current`, { method: 'PUT' });
                        load();
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      Set Active
                    </button>
                  )}
                  <button type="button" onClick={() => remove(`/api/admin/academic-years/${y.id}`)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'timetable' && (
        <div className="space-y-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              submit('/api/admin/timetable', {
                class_id: Number(ttForm.class_id),
                section_id: ttForm.section_id ? Number(ttForm.section_id) : null,
                subject_id: Number(ttForm.subject_id),
                teacher_id: ttForm.teacher_id ? Number(ttForm.teacher_id) : null,
                day_of_week: ttForm.day_of_week,
                start_time: ttForm.start_time,
                end_time: ttForm.end_time,
                room: ttForm.room,
              }, () => setTtForm(p => ({ ...p, room: '' })));
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end"
          >
            <div>
              <label className="block text-xs text-slate-500 mb-1">Class</label>
              <select required value={ttForm.class_id} onChange={e => setTtForm(p => ({ ...p, class_id: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Class</option>
                {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Subject</label>
              <select required value={ttForm.subject_id} onChange={e => setTtForm(p => ({ ...p, subject_id: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Subject</option>
                {data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Teacher</label>
              <select value={ttForm.teacher_id} onChange={e => setTtForm(p => ({ ...p, teacher_id: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Teacher</option>
                {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Day</label>
              <select value={ttForm.day_of_week} onChange={e => setTtForm(p => ({ ...p, day_of_week: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Start</label>
              <input type="time" required value={ttForm.start_time} onChange={e => setTtForm(p => ({ ...p, start_time: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">End</label>
              <input type="time" required value={ttForm.end_time} onChange={e => setTtForm(p => ({ ...p, end_time: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Room</label>
              <input placeholder="Room" value={ttForm.room} onChange={e => setTtForm(p => ({ ...p, room: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap">Add Slot</button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Day</th>
                  <th className="text-left font-medium px-4 py-2.5">Time</th>
                  <th className="text-left font-medium px-4 py-2.5">Class</th>
                  <th className="text-left font-medium px-4 py-2.5">Subject</th>
                  <th className="text-left font-medium px-4 py-2.5">Teacher</th>
                  <th className="text-left font-medium px-4 py-2.5">Room</th>
                  <th className="text-right font-medium px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.timetable.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No timetable entries scheduled.</td></tr>
                ) : data.timetable.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.day_of_week}</td>
                    <td className="px-4 py-2.5 font-mono-num text-xs text-slate-600">{row.start_time} – {row.end_time}</td>
                    <td className="px-4 py-2.5 text-slate-800">{row.class_name}</td>
                    <td className="px-4 py-2.5 text-slate-800">{row.subject_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{row.teacher_name || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{row.room || '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => remove(`/api/admin/timetable/${row.id}`)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
